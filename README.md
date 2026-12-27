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
- English, Simplified Chinese, Korean, Japanese and Spanish

## Languages

Choose **Language** in **Settings** to switch during play. The game uses
the browser language on the first visit and falls back to English. It stores
the choice under `donut-clicker:language`, separately from progress.
Serve the repository over HTTP so the browser can load the selected JSON
catalog from `locales/`.

English display strings are catalog keys. Keep building IDs, recipe names,
upgrade names and saved quest data in their original form. Use `GameText.text`
for labels, `GameText.attr` for accessible names and `GameText.message` for
sentences with numbered placeholders. `GameText.html` translates the text
in existing game templates after parsing. Escape dynamic values before
inserting them in HTML. Update all four catalogs together.

Run `node scripts/check-languages.cjs` with Playwright and Chrome to verify
catalog consistency, switching languages and loading saved progress.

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

## Factory press

Open an owned Factory and press the donut with a click, tap, Enter or
Space. Each press earns a regular manual click, even on an idle line.
The first five presses on the selected line's current order each finish
2% of its original work. For a standard 120-second Alloy order, that's up
to 12 seconds saved. The bonus stays with that order across saves.

The line runs unattended at its normal speed. Rush is a separate paid
speed boost. Expand **Rush options** to compare output and time before
activating it. **Recipe details** shows uses, input value and goal pinning.

## Version 1.8.0 · Industrial Evolution

Open the Factory image. **Growth** shows the next milestone, warehouse
and latest offline report. The milestones use the number of Factories
owned this run.

| Factories | Unlock |
| --- | --- |
| 1 / 5 | One processing line with two orders, then four orders per line |
| 10 | Opt-in stock targets and reserves in Automation |
| 15 / 50 | Second and third independent lines |
| 25 | High Speed, Efficiency and Mass Production |
| 30 | Butter, Reinforced Steel, Precision Parts, Energy Cell and Royal Glaze |
| 75 | Optional priority by lowest fraction of target in stock or scheduled |
| 100 | Mega Factory with 20% faster processing |

**Automation** starts a job on an empty line if the complete batch fits
under its target. All lines count scheduled output. They honor pinned inputs
and the highest applicable reserve. Idle lines retry every 30 production
seconds and after completions. Offline processing uses the existing 25%
base rate and 12-hour cap. Pausing preserves paid orders. Rush and festival
orders require manual activation. Prestige clears inventory and queues but
retains machine levels, Express dispatch and paused line settings.

**Production** offers four modes. Balanced uses the listed recipe.
High Speed spends one extra primary input for 35% more speed. Efficiency
makes five units for four sets of inputs at 75% speed. Mass Production
makes three units at 125% speed. The mode and work requirement are fixed
at order time. Each simultaneous Rush draws from one Factory.

**Machinery** includes six permanent machines. Upgrade the Assembly Robot
for larger targets, the Recycler for recovered materials and the Regulator
for a stronger processing power connection. Spend Precision Parts at
Dispatch for a permanent 45-second interval. Use Butter and Royal Glaze
for the Baker's Butter Brioche and Royal Ring specials.

## Version 1.7.0 · Factory

Click an owned Factory image to open its production line. The rest of the
store row still buys buildings. Orders spend inputs immediately. Cancel a
waiting order to refund its inputs if there is room. Rush speeds up the
current order by 50% at the cost of half of one Factory’s donut output
until completion. The next order starts at normal speed.

In Machinery, spend processed goods on permanent improvements. Industrial
Conveyor cuts new orders' work by 10%, Storage Racks add five slots per
product, and Precision Drive reduces the Rush cost to 30% of one Factory.

## Farm Sanctuary

[Farm roadmap and architecture decisions (Turkish)](FARM_ROADMAP.md)

Click an owned Farm image and buy an animal in Barn. Spend 3 unreserved
goods of its species to raise output by 25%, then 6 more to open a stall.
Stalls sell surplus at full storage while the herd is present. Pause sales to
save up for orders. Mastery 13 with 60 farms or an active QOL buff still
allows earlier sales at 80%. Automatic sales earn no manual XP or crates.

Produce 40 more units after opening a stall and select Discover in Barn.
Each of five companions adds 2% to the shared building production multiplier.
Choose one leader to multiply its species’ output by 1.5. Habitats, discovery
progress and companions survive prestige. Animals and goods reset.

## Production tools

Use the Baker recipe book, Mine workshop or the Logistic Center, Power Plant
and Portal images to access their tools. Specials consume real farm stock and Baker ingredients.
Process Cream and Alloy at the Factory, then use Alloy at the Mine Workshop.
Dispatch is opt-in. It replaces automatic Farm sales for the goods covered by
enabled rules. Pin a recipe, order or contract to protect its stock.

Power a building or the processing line. Start a ten-minute Festival Order
at the Portal. Dispatch and festival timers pause offline. Specials expire in
real time. Queued work advances at the existing offline production rate.
Equipment, the festival badge and paused dispatch preferences survive prestige.

The shared simulation lives in `production-network.js`. Factory recipes, upgrade costs, unlocks and save validation live in `factory-rules.js`. Views are in
`factory-panel.js` and `production-panel.js`.
The original simulation owns elapsed time, inventory, income and save writes.
Version 1.8 migrates old queues to line one and owned machines to level one.
Use a schema-4-aware build when rolling back. Keep a copy of the previous save
before testing a downgrade.

Run `node scripts/check-factory.cjs` for deterministic simulation checks.
With Playwright available to Node and Google Chrome installed, run the
integration suite with `node scripts/check-production.cjs`. Set `REFERENCE_DIR`
to a directory containing a prior release's HTML, CSS and JavaScript for a
real save upgrade test. For a 1.5.5 script alone use `REFERENCE_JS` instead.
The test uses an isolated profile and intercepts requests locally.

## Version 1.5.5

The store now uses five matching upgrade icons for each of Neural Network Bakery,
Portal and Capital Crest. Upgrade prices and unlock requirements stay unchanged.
A daily DonutCoin unlocks a permanent chocolate skin in Settings.

The game saves every 30 seconds during active play and when the page is hidden.
On browsers with Web Locks, only one tab can write a save. If another tab owns
the save, close it and reload the tab you want to use. The previous valid snapshot
is kept for recovery. Reset clears both snapshots.

AdSense and the Google Ads tag load unless a player previously opted out or
storage is unavailable. Google tag consent defaults to denied. Configure a
Google-certified consent management platform in AdSense for regions requiring
consent and verify its consent updates before publishing.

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
