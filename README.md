# Donut Clicker

A browser-based incremental / idle game built with vanilla JavaScript.

Donut Clicker is a long-running personal game project focused on progression, automation, offline earnings, save reliability, and keeping a relatively large game loop responsive without using a frontend framework.

**Live:** https://donutclicker.net

## Features

- 11 production buildings with upgrade progression
- Prestige and long-term progression
- Quest system with rewards and temporary boosts
- Baker crafting with ingredients and persistent recipe bonuses
- Mine resource generation and market mechanics
- Farm system with animals, goods, contracts, traits, mastery and crates
- Auto-buyer and combo / auto-catch systems
- Offline progression with capped background earnings
- Local save system with validation and backup recovery
- Responsive desktop and mobile interface

## Engineering

The game runs entirely in the browser and is built without a frontend framework.

Some of the main technical work in the project includes:

- Centralized production and click calculations
- Versioned `localStorage` saves
- Save validation and backup recovery
- Legacy save compatibility
- Active, background and offline time settlement
- Reduced rendering work while the page is hidden
- Cached production and building-price calculations
- Data-driven building and upgrade definitions
- Long-session performance optimizations
- Responsive UI behavior across desktop and mobile

## Version 1.5.5

The store now uses five matching upgrade icons for each of Neural Network Bakery,
Portal and Capital Crest. Upgrade prices and unlock requirements stay unchanged.
A daily DonutCoin unlocks a permanent chocolate skin in Settings.

The game saves every 30 seconds during active play and when the page is hidden.
On browsers with Web Locks, only one tab can write a save. If another tab owns
the save, close it and reload the tab you want to use. The previous valid snapshot
is kept for recovery. Reset clears both snapshots.
Google ads and measurement are opt-in through Settings.

## Optional private API

Browser play does not require the API. Serve it over HTTPS with unique random
bearer tokens. Configure `GAME_USER_TOKENS` as a JSON object mapping user IDs to
tokens and `GAME_ADMIN_TOKEN` as a separate analytics secret. Without credentials,
protected endpoints deny access. For cross-origin clients, configure an explicit
comma-separated list in `GAME_ORIGINS`. Keep credentials out of the static site
and version control. New syncs retain platform type without storing or forwarding IPs.

## Tech Stack

- JavaScript
- HTML
- CSS
- LocalStorage
- GitHub Pages
- Cloudflare

## Run Locally

No build step is required.

Clone the repository:

    git clone https://github.com/tokgozkerem/donut-clicker-game.git
    cd donut-clicker-game

Start any static HTTP server, for example:

    python3 -m http.server 8000

Then open:

    http://localhost:8000

## Live Version

https://donutclicker.net

## Authors

Built and maintained by **ktz**.
