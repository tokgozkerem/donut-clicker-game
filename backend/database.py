from sqlalchemy import create_engine, Column, String, DateTime, JSON
from sqlalchemy.orm import declarative_base
from sqlalchemy.orm import sessionmaker
from datetime import datetime, timezone
import os

# Render'a attığımızda burası gerçek Postgres adresi olacak.
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./test.db")

# Postgres düzeltmesi
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False} if "sqlite" in DATABASE_URL else {})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def utc_now():
    # Keep the existing naive UTC column format.
    return datetime.now(timezone.utc).replace(tzinfo=None)


class UserSave(Base):
    __tablename__ = "user_saves"

    user_id = Column(String, primary_key=True, index=True)
    save_data = Column(JSON)
    

    ip_address = Column(String, nullable=True)     
    user_agent = Column(String, nullable=True)     
    game_version = Column(String, nullable=True)  
    country = Column(String, nullable=True)        
    
    created_at = Column(DateTime, default=utc_now)
    last_updated = Column(DateTime, default=utc_now, onupdate=utc_now)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()