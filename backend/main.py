"""Private save API. Provision tokens on the server, never in the static site."""

import json
import os
import secrets
from collections import Counter

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from database import Base, engine, UserSave, get_db, utc_now

Base.metadata.create_all(bind=engine)
app = FastAPI(title="Donut Clicker Analytics API", version="1.3.0")
bearer = HTTPBearer(auto_error=False)
origins = [s.strip() for s in os.getenv("GAME_ORIGINS", "").split(",") if s.strip() and s.strip() != "*"]
if origins:
    app.add_middleware(
        CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "Content-Type"],
    )


class SaveDataSchema(BaseModel):
    user_id: str = Field(min_length=1, max_length=128)
    save_data: dict


def authorize(credentials, expected):
    if (not credentials or not expected or
            not secrets.compare_digest(credentials.credentials.encode(), expected.encode())):
        raise HTTPException(401, "Invalid credentials", headers={"WWW-Authenticate": "Bearer"})


def user_token(user_id):
    # Fail closed when secrets have not been provisioned.
    tokens = json.loads(os.getenv("GAME_USER_TOKENS", "{}"))
    token = tokens.get(user_id)
    if not isinstance(token, str) or token == os.getenv("GAME_ADMIN_TOKEN"):
        return None
    if sum(value == token for value in tokens.values()) != 1:
        return None
    return token


@app.get("/")
def read_root():
    return {"status": "active", "service": "Donut Clicker Analytics Backend"}


@app.post("/sync")
def sync_save(data: SaveDataSchema, request: Request,
              credentials: HTTPAuthorizationCredentials = Depends(bearer),
              db: Session = Depends(get_db)):
    authorize(credentials, user_token(data.user_id))
    version = data.save_data.get("gameVersion", "0.0.0")
    if not isinstance(version, str) or len(version) > 64:
        raise HTTPException(422, "Invalid game version")
    user = db.get(UserSave, data.user_id)
    if user is None:
        user = UserSave(user_id=data.user_id)
        db.add(user)
    user.save_data = data.save_data
    user.game_version = version
    user.last_updated = utc_now()
    # Keep only the platform needed for analytics. Never forward or persist IPs.
    ua = request.headers.get("user-agent", "").lower()
    user.user_agent = "mobile" if any(k in ua for k in ("mobile", "iphone", "android")) else "desktop"
    user.ip_address = None
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Concurrent save. Reload before retrying.")
    return {"status": "synced"}


@app.get("/load/{user_id}")
def load_save(user_id: str, credentials: HTTPAuthorizationCredentials = Depends(bearer),
              db: Session = Depends(get_db)):
    authorize(credentials, user_token(user_id))
    user = db.get(UserSave, user_id)
    if not user:
        raise HTTPException(404, "User not found")
    return user.save_data


@app.get("/dashboard/analytics")
def get_analytics(credentials: HTTPAuthorizationCredentials = Depends(bearer),
                  db: Session = Depends(get_db)):
    authorize(credentials, os.getenv("GAME_ADMIN_TOKEN"))
    platforms = Counter(mobile=0, desktop=0)
    versions = Counter()
    countries = Counter()
    rows = db.query(UserSave.user_agent, UserSave.game_version, UserSave.country,
                    func.count()).group_by(UserSave.user_agent, UserSave.game_version, UserSave.country)
    for agent, version, country, count in rows.yield_per(500):
        ua = (agent or "").lower()
        mobile = any(k in ua for k in ("mobile", "android", "iphone"))
        platforms["mobile" if mobile else "desktop"] += count
        versions[version or "unknown"] += count
        countries[country or "Unknown"] += count

    latest = db.query(UserSave).order_by(UserSave.last_updated.desc(), UserSave.user_id).limit(5)
    return {
        "total_players": sum(platforms.values()),
        "platform_distribution": platforms,
        "country_distribution": countries,
        "version_distribution": versions,
        "latest_active_users": [
            {"user_id": u.user_id, "country": u.country or "Unknown",
             "bakery": u.save_data.get("currentBakeryName"),
             "last_seen": u.last_updated, "donuts": u.save_data.get("donutCount", 0)}
            for u in latest
        ],
    }
