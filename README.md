# Tactical Studio

Tactical Studio is a polished React + TypeScript web application for creating, presenting, saving, and exporting football tactical-board analysis. It is designed around vertical 9:16 content while also supporting landscape, square, and custom board workflows.

## Highlights

- **Interactive tactical canvas** powered by React Konva.
- **Professional portrait pitch** with goals, penalty areas, six-yard boxes, centre circle, halfway line, penalty spots, corner geometry, grass bands, configurable colors, line thickness, and tactical grids.
- **Two editable teams** with squad lists, shirt numbers, player names, colors, starters/substitutes, and formation presets.
- **Drag-and-drop players and ball** directly on the board.
- **Drawing tools** for passes, runs, dashed arrows, zones, text notes, and tactical storytelling.
- **Scene timeline** for capturing tactical states, duplicating scenes, replay planning, and future keyframe animation.
- **Project persistence** through Zustand localStorage autosave.
- **Canvas-only exports** for PNG, JSON project files, and a WebM MediaRecorder export architecture.
- **Light-first studio home** with the tactics board as the main workspace and three WIP projects below it. The home page, board, and video editor share a light/dark switch; the choice is saved with the board for the current tab session.

## Tech Stack

- React
- TypeScript
- Vite
- Tailwind CSS
- Zustand
- Konva / React Konva
- Framer Motion
- Lucide React
- LocalStorage persistence
- Browser MediaRecorder for video export

## Project Structure

```txt
src/
  components/
    PitchCanvas.tsx   # Konva pitch, players, ball, drawings, canvas interaction
    Sidebar.tsx       # Team, squad, formation, styling, layer/export panels
    Timeline.tsx      # Scene capture and scene controls
    Toolbar.tsx       # Selection and drawing tool controls
  data/
    formations.ts     # Formation preset coordinates
  store/
    tacticsStore.ts   # Zustand project state and actions
  types/
    domain.ts         # TypeScript domain model
  utils/
    exporters.ts      # Image, JSON, and MediaRecorder export helpers
  App.tsx             # Workspace shell
  main.tsx            # React entry
  styles.css          # Tailwind and global styles
```

## Setup

```bash
npm install
npm run dev
```

Open the printed Vite URL in your browser.

## Build

```bash
npm run build
```

## Stretford Gauntlet

The home screen links to the standalone game in `public/stretfordgauntlet/`. Vite copies that folder into `dist/stretfordgauntlet/`, so GitHub Pages serves it at `https://zaidtacticsboard.com/stretfordgauntlet/`. Both the slash and no-slash URLs resolve to the game. Its own styles and scripts are isolated from the tactics board, and its header links back to the home screen.

## Breakthrough (WIP)

A football career game played in moments, in `public/breakthrough/` (served at `https://zaidtacticsboard.com/breakthrough/`). You create a player and pick an academy, then live the season month by month (eight blocks a season, or every match if you prefer): choose a training focus and an evening, answer phone messages whose choices show their odds, buy cars and houses, and keep a relationship going. Each month you play the biggest league match you're picked for, plus cup ties from the quarter-finals; the rest is simulated and written up as a back-page report. The squad group chat reacts to your form, and in January your agent may bring a pre-agreed summer move. In matches the clock runs and your chances arrive as short canvas scenes (`moments.js`): volleys, headers and snap-shots where you click the ball as it reaches you, penalties and free kicks with a sweeping arrow and a power bar, and one-on-ones. The league is a real round-robin table built from `public/dugout/data.js`, with cups, promotion, awards, international tournaments and transfer windows (`career.js`). Saves live in localStorage (`bt2:career`, `bt2:hof`). The look is a 2000s matchday programme: newsprint, ink, a ticket stub for the next match and an old handset for your messages. Online play is planned for later; the plan is in `docs/breakthrough-online.md`.

## The Dugout

A manager career simulator in `public/dugout/` (served at `https://zaidtacticsboard.com/dugout/`). It is inspired by the Career Simulator on Copero and credited in the page footer. See `docs/dugout-review.md` for what was kept and what was changed.

- **Quick setup:** one screen. Style, a mode (Intense plays out every big moment with interviews, team talks, shootouts, tournaments, phone calls and scenes; Simple is a quick sim where finals and tournaments resolve on their own). Every decision covers one season. Name, nationality and look are random unless you set them, with an optional look editor. Settings are remembered. Two traits are dealt at random. The first formation comes from an open tactics board session or a shape that suits the style, and it can be changed at any time during the career. After signing as head coach there is a pre-season tactics board: a pitch drawing the chosen shape in club colours, its match edge and unit ratings, and a grid of every formation with its edge (★ marks the best one). The first season only starts when you kick off.
- **Loop:** about seventeen to twenty decisions a career at normal pace (age 40 to 75). Retiring is an option from 60; from 64, health and family events can arrive, and pushing on risks a forced retirement. Job offers come from different countries and are rated for squad quality, style fit and board target; 55 events (many tied to your situation: big or small club, abroad, national team, lower league) print their odds, which traits can tilt. After each decision the seasons are simulated: the manager card counts up REP, age, wage, games and wins, trophies drop into the case, and a row fills in on the age-by-age career table.
- **Promotion play-offs:** real formats, played leg by leg on an animated knockout bracket (the Skip button speeds it up). Championship and League One: top two up, 3rd–6th in two-legged semis and a one-off final at Wembley; League Two: top three up, 4th–7th; Segunda: 3rd–6th with a two-legged final; Serie B: 3rd–8th with a preliminary round, draws going to the higher seed; 2. Bundesliga and 3. Liga: 3rd plays the 16th-placed side of the division above; Ligue 2: 4th v 5th, the winner at 3rd, then the 16th of Ligue 1; National: 3rd v 16th of Ligue 2; Série B: top four up. Winning an English play-off final puts the play-off trophy in your cabinet.
- **Systems:** REP, board trust, ultimatums, sackings, resigning, sabbaticals, assistant roles, promotion and relegation, cups and continental trophies, the national team, and squads that drift back to their natural level.
- **Competitions:** real competition names (Premier League, La Liga, FA Cup, Champions League, Copa Libertadores and so on) with original artwork in `public/dugout/art.js`: a crest per league, a distinct trophy shape per competition with ribbons in the league's colours, and country flags. No official logo is reproduced.
- **World of clubs:** 668 clubs across 47 leagues, including League Two, 3. Liga, Primera Federación, Serie C, National, Brazil's Série B, Czechia, and leagues in Austria, Switzerland, Scandinavia, Eastern Europe, Korea, Australia, North Africa and South America. Recently offered clubs are less likely to come up again, and the very biggest clubs (squad 85+) are rare and only call managers near their level.
- **Career variety:** your nationality decides where your career starts (nations without a league here start in the nearest football country). Each career gets a random route in: standard, club legend, abroad, academy promotion, caretaker, or rarely former translator, data analyst, PE teacher, scout or video-game prodigy. About one career in a hundred is a founder start: every offer is your own club (your last name plus FC) in the lowest league of one of three countries, and as the owner you can never be sacked there. Your club grows with you: the squad keeps climbing toward the top of each new division instead of sinking back, the owner reinvests after every promotion, and every other summer you pick a signing (+1, +2 or a +3 superstar). A founder who stays usually reaches the top flight; about one in six win it. Your lookalike evil twin (same face, arched brows, crooked grin) founds AFC <your name> in the same division, and stays your rival all career: his club goes up and down like yours, and he never leaves it. Assistants can stay on the staff and may get one caretaker call (a B grade or better, or a trophy, gets you offered the job for good), rich leagues sometimes make big-money offers, and some events offer a new style of play.
- **Squads and formations:** every club has a DEF/MID/ATT profile. A formation gains from leaning on the squad's strongest unit but pays for stripping any unit thin, so the best shape changes from squad to squad (no single meta formation). The bonus is shown on each formation, with the best one starred.
- **Rival manager:** every career has a rival from your own country who starts where you start: take a staff job and he joins the same staff (an interpreter beside you in the booth if you were a translator), take charge of a club and he gets a similar club in your league the same week (your old online gaming rival if you were a video-game sensation), or, about three times in ten, he cannot land a head job of his own and joins your staff as your assistant until a club gives him one. A cutscene shows the two of you: on the bench, in the interpreters' booth, on the sofa with controllers, or face to face in the press room. If the boss is sacked while you are both assistants, the board can hand him the caretaker job instead of you, and you work under your rival. He keeps turning up in fully drawn cutscenes through the career too: on your TV lifting a trophy, carrying his box out in the rain after a sacking, on the touchline when you meet in a title race or finish close in the same league, and in the press room when he lands a big job or takes over your old club. Every career has a rival, shown in a strip above the career table: their club, last league finish, trophies and REP against yours. Each rival has their own talent and peak age, so some fade and some keep climbing. They play a real season each year at a real club (a little better than an average manager), get poached after good seasons, sacked after bad ones, and now and then take over a club you just left. Each season report carries their news, says who finished higher when you share a league, and in Intense mode derbies and title deciders against them become events. Hover the strip (or tap it on phones) for a side-by-side card: REP, peak, trophies, league titles, continental and world honours, clubs, a season-by-season REP graph, both trophy cabinets and both career paths. The strip and card update after every season. The end screen compares your careers too.
- **Season grades:** every season gets a grade from A+ to F (finish against the board's target, trophies, promotion or relegation), shown in the table and the season report with the board's mood. The season report lists each latest season's position, points, target and grade.
- **Big moments:** interviews for big jobs, team-talk finals as well as shootouts, a phone call from the chairman when an ultimatum is decided, and simple cartoon scenes for being unveiled, trophy parades, award ceremonies and being sacked. A final still to play when you would be sacked becomes win-or-you're-out (win it and the next season can only end in the sack if it is a disaster); a cup final after a disastrous season does not save you. Older or struggling managers can be offered a staff job at a big club.
- **Season records:** every season stores the league position, points (W×3 + D) and league W/D/L, shown stacked per season in the career table.
- **Awards:** league Manager of the Year goes to the champion about three times in four, otherwise only to a promoted side or a top-four overachiever. World Manager of the Year mostly goes to the European champions' manager, occasionally to a Libertadores or World Cup winner or an elite league champion. International Manager of the Year goes to tournament winners. Awards are medals in the trophy case and table, and add a little REP.
- **National teams:** international jobs come late, as in real football. Smaller nations call from 45 once your REP fits; mid-ranking nations want 47+ and a trophy; the top nations want 50+, a trophy and REP close to their level. Your own country is more likely to call, and the job is held alongside your club job. Bigger nations can poach you later. Tournaments alternate between the World Cup and the regional championship (European Championship, Copa América, Africa Cup of Nations, Asian Cup, Gold Cup).
- **Online 1v1:** under the setup form, create an online game to get a 4-letter code and send it to a friend, who joins with it. Both of you play your own career in one shared world, and the other player is your rival. Each season waits for both players ("1/2 ready", then 2/2 and the season plays). League tables agree when you share a league, if you both take the same staff job you join the same bench, the head coach's season counts for both at one club, and club changes from either career show up in the other. Their trophies, sackings and big moves play as your rival cutscenes. Reach the same final in the same season (the same continental final, or your country's cup) and you play each other in it: both of you take your shootout or team talk, and if you both win (or both lose) your side of it, sudden death decides; on the staff or in Simple mode, your result follows theirs. Get sacked while the other player is a bigger name with a club of their own, and now and then the offers include a job on their staff. At the end, the online end screen puts both careers side by side: a head-to-head card (seasons, games, wins, win %, trophies, awards, peak REP, legacy, clubs, countries, finishes above each other), both trophy cabinets and both journeys. Online games save apart from your solo career and resume from the start screen. Rooms live in a free Firebase Realtime Database (`public/dugout/online.js`); without a database URL there it falls back to two windows in one browser for testing (`?online`), and `?tabs` lets two tabs in one browser play each other on the real server.
- **End screen and meta progression:** a hero banner in your best club's colours with the career title and a stat ribbon, a trophy cabinet, a REP-through-the-years chart with your rival's line, a head-to-head rival card, your international record, a journey timeline of every club, national-team record, a legacy score, a specific career title (for example "Premier League Dynasty", "Champions League Winner", "Feyenoord Legend") with up to two more "also known as" titles, 32 achievements with the season each was earned, and a hall of fame (all in localStorage). Share image exports a 1080×1350 PNG career card (portrait, title, peak REP medal, stat strip, trophy shelf, REP chart and journey badges) (shared as a file on phones, downloaded elsewhere).
- **Board hand-off:** "Open on Tactics Board" writes `ztb:dugout-handoff` to localStorage and opens `/#board`. `App.tsx` applies that formation, name and kit to the first team, then deletes the key.
- **Difficulty, REP and career arc:** REP is your reputation right now and reacts to results: titles, continental trophies and promotions send it up, relegations, sackings and flops send it down, scaled by the league's prestige. Giant-killing pays: a trophy won with a squad far below the usual winners (an FA Cup in the Championship or League One, a Champions League or Europa League with a mid-sized club, a league title as an outsider) adds up to about +10 REP on top. Gains slow above 73 so a legend reaches about 90, and REP never falls more than 15 below your peak, so progress sticks. REP matters on the pitch: a manager whose REP is above the squad's rating gets more out of it, and one far out of their depth at a giant gets less, so taking a job you have earned pays off. Young managers (under 52) gain REP faster. A well-played career peaks around 79; about 4 in 10 reach 80, about a fifth win nothing, and world class is about 3%. Boards are fairer: finishing one place short of the target is a B- (no trust lost), a C+ is a warning rather than part of a bad run, and a new manager gets a full first season unless it is a disaster (a D, an F or relegation). After a sacking the REP hit is smaller and offers come from clubs near your level, not two divisions down, and never from above it (not even a big club having a bad year), also after a year out straight after the sacking; about 60% of careers include a sacking, down from 90%. Staff (assistant) jobs only come from mid-sized clubs (squad 66–78), and a caretaker call only comes after the club has a poor season. Risky event choices (blood the kids, sign the superstar) pay off more often than before, and the deadline-day signing pick is always an upgrade (+1, +3 or a +5 superstar). Every season is played against the real clubs in your league (unnamed sides fill any gaps), and board targets come from where your squad ranks among them, so a club like Tottenham expects Europe and sacks quickly when you fall short. Domestic cups are judged against the country's top flight, so lower-division winners are rare. The knobs live in the `BAL` block in `game.js`.
- **Looks the same on every system:** Inter is loaded from Google Fonts, flags come from a bundled Twemoji flag font (`public/dugout/fonts/TwemojiCountryFlags.woff2`, Twemoji artwork CC-BY 4.0 via the MIT `country-flag-emoji-polyfill`) because Windows has no flag emoji, and scrollbars are styled thin and dark. Reveals, count-ups and scenes play even when the system asks for reduced motion (Windows often does by default); only confetti, shaking and looping decoration are dropped.
- **Tests:** `node --test tests/dugout/game.test.cjs` simulates thousands of careers headlessly and checks data integrity and difficulty targets.

## Tactic Rater (work in progress)

**Status: WIP.** A Football Manager 27 tactic analyser in `public/tactic-rater/` (served at `https://zaidtacticsboard.com/tactic-rater/`). The page carries a WIP ribbon and the home card is tagged "WIP · FM27". Scores, role data and feedback are still being tuned.

It is inspired by [Rate My Tactic](https://ratemytactic.web.app/en) (FM24) and credited in the page footer. It rebuilds that method for FM26/FM27, where duties are gone and every player has an In Possession and an Out of Possession role. See `docs/tactic-rater-review.md` for what was kept and what was changed.

- **Screen (laid out like FM26/FM27):** a slot bar with tactic name, Tactical Style and Mentality; a Team Shape screen with a positions list holding IP and OOP role dropdowns, Combined / In Possession / Out of Possession / Both pitch views, and a role card (tags, description, locked player instructions, key attributes, FM27 box-attacking instructions); a Team Instructions screen with a Visualiser split into thirds, instruction tiles per phase and an Overview list.
- **Role data:** 38 IP and 35 OOP roles. Names, positions, behaviour tags, locked instructions and key attributes were checked against the FM Sidekick role database (FM26 data) and FM27 guides.
- **Analysis:** forward movement scores with half-point colour bands, positional responsibilities in both phases with atypical caveats, partnerships (direct, overlapping, interchanging) checked against each zone's aim and the playing style, relative risk, transition consistency, defensive shape, passing lanes, intensity, Tactical Complexity, an overall mark, and stars (five only when there are no warnings).
- **Caveat:** Sports Interactive does not publish its match engine maths, so behaviour values and targets in `data.js` and `engine.js` are this tool's own model.
- **Sharing:** state is saved in localStorage; "Copy share link" encodes the tactic in the URL hash. "Open shape on Tactics Board" uses the same `ztb:dugout-handoff` key as The Dugout.
- **Tests:** `node --test tests/tactic-rater/engine.test.cjs`.

## Usage Guide

1. Use the right inspector to edit the pitch, squads, preset teams, selected players, scenes, and exports. You can also switch to a bottom menu or hide it.
2. Drag markers and the ball on the central pitch. Shift-click (or Ctrl/Cmd-click) to select multiple items; group moves preserve their spacing at the pitch boundaries.
3. Pick a tool from the left rail, or the horizontal tools row on mobile:
   - Select
   - Pass arrow
   - Long pass
   - Run / curved dashed arrow
   - Straight dashed line
   - Rectangle or circle area
   - Big or small goals and cones
   - Text
4. Upload a custom badge from the Edit tab, or hide preset flags from Page or Preset teams.
5. Select three or more players and use Style to create an area that follows them or stays fixed.
6. Use Scenes to capture, duplicate, delete, restore, preview, and export tactical states.

Portrait 100% is a close working view, 1.5 times the full-board overview; **Fit** shows the whole portrait board at about 67%. Portrait zoom ranges from 50% to 300%. Landscape keeps its full-board view at 100%, with an 80% to 300% range. Display transforms keep zoom responsive, then the canvas redraws at the displayed resolution after zooming settles, within a bounded memory budget. Undo, redo, selection actions, and zoom stay below the canvas while inspector settings scroll independently.

## Local verification

Run `npm test` for movement constraints, locked objects, group movement, undo/redo, linked areas, scene restoration, and transient-state persistence checks. Run `npm run build` for TypeScript and production-build validation. Before deploying UI changes, also verify dragging, drawing, bench transfers, zoom, export, and responsive layouts in the local preview. The deployment workflow runs the interaction tests before building.

## Video studio

The video preview fits landscape and portrait clips, with independent scroll and zoom. Each clip keeps its own overlays, freezes, trim range, undo history, and playhead while switching clips or returning from the board. Uploaded files remain in memory for the current tab session; reloading the page clears them.

Use Space to play/pause, Left/Right to step frames, Ctrl/Cmd+Z to undo, Shift+Ctrl/Cmd+Z to redo, Delete to remove selected overlays, and Escape to cancel the current tool or export. Text fields keep their usual keyboard behavior.

Video exports include source audio by default, with silence during freeze frames. Uncheck **Include source audio** for a silent export. Recording runs in real time: keep the editor visible until it finishes, or use **Cancel export**. The downloaded container follows the browser's supported recording formats (MP4 or WebM).

## Export Notes

- PNG export downloads the Konva stage only, excluding the editor UI.
- JSON export saves the full project model for re-use or import architecture.
- WebM export records the canvas stream with `MediaRecorder`.
- MP4 and GIF can be added by piping scene playback frames through FFmpeg.wasm; the current code keeps this as a clean browser-export extension point.

## Roadmap

The application is structured for staged delivery:

1. Pitch, player markers, formations, dragging, ball, and drawing tools.
2. Scene capture, duplication, timeline controls, local project saving, and exports.
3. Advanced animation interpolation, curved movement paths, camera crops, drawing reveals, and FFmpeg.wasm MP4/GIF rendering.
4. CSV/JSON squad import, advanced layer grouping, and collaborative template libraries.

## Stats Analysis / Data Hub

Open `#stats` from the home page. This light-first workspace has a shared dark-mode toggle, independently selectable scatter axes, quick views, player pins and spotlight, club/lineup-role/minutes/search filters, per-90 or total values, a sortable table with optional columns, CSV exports, SVG chart exports, and match-level action heatmaps.

**Bring your own key:** each visitor enters their own [PitchAPI key](https://pitchapi.dev/get-api-key) in **Connect your data**. The key and imported data live in the current tab's JavaScript memory only. Navigation within this application preserves that session; reload or **Disconnect** clears it. Visitor keys are never stored in localStorage, sessionStorage, URLs, project files, exports or source code. Never put a PitchAPI key in a `VITE_*` variable: anything prefixed `VITE_` is compiled into public JavaScript. The site's own key lives only in the `PITCHAPI_KEY` Actions secret (see below). The demo is explicitly fictional. CSV files are processed locally in the browser; column mapping supports totals and per-90 values, with minutes required to normalize comparisons.

Imports cover the chosen season's completed Premier League fixtures, optionally limited to the latest 10 or 30 league matches. Player totals are aggregated across those matches, not presented as a complete season when a limited sample is chosen. There are four requests per match (player stats, advanced stats, lineups, shot records), plus league/match discovery; heatmaps load on demand. Requests are limited to three concurrent matches, cancellable and cached only in memory for that connection. Provider errors preserve the previous dataset.

Missing metrics are never blindly zero-filled. Shooting metrics omitted from player summaries are cross-checked against complete first/second-half shot records; zero attempts establish a genuine zero, while unavailable shot-model values remain missing. A metric is unavailable if any of a player's appearances lacks it. Per-90 counts use the same sample's minutes; pass completion is weighted by attempted passes. Lineup roles are broad categories inferred from formation coordinates or substitute roles, weighted by minutes; they are not a definitive scouting position. Heatmaps show 16 × 12 match-level recorded ball-action density, not tracking positions or distance covered. Metric descriptions reflect PitchAPI definitions, which can differ from other providers.

### Daily Premier League snapshot (default data)

Every visitor sees the current Premier League season by default, with no key. The deploy workflow (`.github/workflows/deploy-pages.yml`) runs on every push to `main`, daily at 04:23 UTC and on demand. Before `npm run build` it runs `node --import tsx scripts/fetch-pl-stats.mjs`, which:

- reads the site-owned key **only** from the repository secret `PITCHAPI_KEY` (it never prints it or writes it to a file, and it is never a `VITE_` variable);
- fetches the Premier League's latest two seasons (current + previous) and, for each finished match, `/players`, `/advanced/players`, `/lineups`, `/shots`, `/momentum` and `/advanced/network`;
- keeps raw responses in `.cache/pitchapi`, carried between runs with `actions/cache`, so a normal day only costs the league + match-list calls plus 6 requests per new match. Analytics marked unavailable are retried for 14 days after the match. Requests are throttled to about 270/min and capped at 4,000 a run (limits: 600/min, 15,000/day). A cold cache rebuilds in about 3,000 requests;
- aggregates with `matchPlayers`/`aggregatePlayers` into `public/data/pl/`: `players.json` (latest season), `index.json` (seasons), and per season `<yyyy-yyyy>/players.json`, `matches.json` and `matches/<id>.json` (shots, momentum, pass network and lineups for the upcoming Match Centre).

The snapshot is generated in CI and is git-ignored, so `main` never receives bot commits. If the secret is missing, the script rebuilds from the cache or skips, and the site falls back to the fictional demo. If PitchAPI is down or rejects the key, the run shows a warning and deploys from the cache. To try it locally: `PITCHAPI_KEY=… node --import tsx scripts/fetch-pl-stats.mjs && npm run dev` (behind an HTTPS proxy, add `NODE_USE_ENV_PROXY=1`).

**Player radar and share card:** select a player, then open **Radar & share card** in the spotlight. Percentiles are per 90 (mid-rank for ties) against same-role players with at least 450 minutes, across 13 metrics in shooting, creation, progression and defending. **Download card** saves a 1080×1350 PNG.

### Match Centre, board link, similar players and daily game

- **Match Centre** (`#stats/matches`, `#stats/match/<id>`): fixtures by gameweek and club, then per match an xG race with goal markers, a shot map per team (bubble size = xG, fill = outcome, hover/focus/tap shows player, minute, xG and xGOT), a momentum wave (−100..100, positive = home) and pass networks (average positions, node size = passes made + received, line width = passes between the pair). Hovering a player highlights them across every chart; clicking opens their radar. Animations use framer-motion and respect `prefers-reduced-motion`. Data comes from the snapshot's `matches/<id>.json` bundles, or through the visitor's own key for imported leagues.
- **Open on board:** loads that team's XI onto the tactics board at their average positions, with names and shirt numbers from `/lineups` and, optionally, the strongest passing links as arrows (`loadMatchTeam` in `src/store/tacticsStore.ts`, mapping in `src/utils/networkToBoard.ts`). The other team moves to its bench; Undo restores the previous board.
- **Similar players:** in a player's profile, **Find similar players** ranks same-role players with at least 450 minutes by cosine similarity of their centred percentile vectors and overlays their radars (`src/utils/statsSimilarity.ts`).
- **Guess the player** (`#stats/daily`): a hidden radar from the built-in snapshot, chosen by rendezvous hashing on the UTC date and season, so everyone gets the same player and the daily data refresh doesn't change it. Five guesses with hints (role, club colours, minutes band, initial). Streaks live in `localStorage`; results share as an emoji grid.
- **Command palette:** ⌘K / Ctrl+K jumps to any player, club, match or section.
- **Your own key:** the data dialog now separates the built-in Premier League from **Use your own PitchAPI key**, with a step-by-step guide and FAQ. Any league and season the key covers can be imported. The relay additionally allows `/momentum`, `/advanced/network` and season strings like `2026`, `2026%2F2027` or `2026-2027`. **Redeploy the Cloudflare relay (`server/pitchapi-proxy.mjs`) after merging**, or Match Centre requests through a visitor key will be refused.

### Private relay and production setup

PitchAPI currently allows browser CORS requests only from its own website. `server/pitchapi-proxy.mjs` therefore provides a narrow, stateless relay: it accepts a visitor's key in a POST header, forwards it only to `https://api.pitchapi.dev`, disables redirects and caching, permits only the endpoints needed by the hub, and sanitizes upstream errors. The relay never logs or persists the key or payload. The same handler is mounted at `/api/pitchapi` during `npm run dev`.

**GitHub Pages serves the website; Cloudflare Workers runs the API relay.** The production relay is `https://zaid-pitchapi-relay.zaidtacticsboard.workers.dev`. The Pages workflow uses that public address by default; no visitor API key is configured on either host.

1. To update the relay, deploy `server/wrangler.toml` with the project's Cloudflare account (`npx wrangler deploy --config server/wrangler.toml`). A deployment token can be scoped to this Worker only. Do not add a PitchAPI key as a Worker secret.
2. To change the relay address, set the public URL as the GitHub repository variable `VITE_PITCHAPI_PROXY_URL`, overriding the workflow's default. For a manual build, use the same frontend environment variable (see `.env.example`). Rebuild after changing it. For a Worker routed at the site's `/api/pitchapi` path, set the variable explicitly to `/api/pitchapi`.
3. The allowed production origins are `https://zaidtacticsboard.com` and its `www` alias. Local origins are enabled only by the development plugin. Keep production request/trace logging disabled, including at any additional proxy layer.
4. Test a visitor's own key on the deployed site before announcing API availability. A missing relay shows an actionable message; CSV and demo mode continue to work.

Run `npm test` for aggregation, complete-sample missing values, weighted percentages, CSV validation/export, plotting edge cases, provider failures, key lifetime and relay restrictions. `npm run build` checks types and produces the production assets. No real key is needed by the automated tests.

### Personal players and custom datasets

Use **Add my data** in the Data Hub. **Add myself** accepts a player name, team, role, minutes, sample label and any known statistics. Choose totals or per-90 input; percentages remain percentages. Personal players use diamond markers and a **Yours** badge, stay visible while benchmark filters change, and can be edited or removed. Averages, correlation and percentile comparisons exclude personal markers from the benchmark. Heatmaps remain available only for actual PitchAPI players, never for personal profiles.

**Import a dataset** accepts a CSV upload or pasted CSV, detects familiar headers (including Squad, Min, PrgP and PrgC), and lets users map other headings. Units are chosen per statistic, supporting mixed totals and per-90 columns. Review validation and the first three rows before adding up to 50 personal comparison players or replacing the base table with up to 5,000 players. Namespaced import IDs keep separate imports distinct. Unknown figures remain missing; invalid numbers, duplicated mappings and unusable per-90 inputs are rejected. At least two available metrics select usable axes automatically.

Files and profiles stay in tab memory. **Save my players** downloads a totals CSV with sample labels for later re-import. CSV exports identify personal versus benchmark rows; chart exports include a personal-data caption. A personal player can be entered before connecting PitchAPI and remains available when the professional benchmark imports. Reload clears data and credentials; disconnect clears imported and personal session data. Per-90 comparisons adjust for minutes only, not competition strength or incompatible provider definitions.

### Personalization and motion

The palette button on the home page or Data Hub opens live appearance controls: five accents, light/dark mode, soft/crisp panels, comfortable/compact tables, role/accent player colors, marker size, chart height, grid visibility, and smooth/reduced motion. Appearance preferences are stored locally under `ztb.studio.appearance.v1`; named chart views under `ztb.stats.views.v1` store axes, units, benchmark filters, columns and display toggles only. Neither store contains player datasets or API keys. Up to eight named views can be saved, restored or removed. The existing board theme persistence is unchanged.

Home-page entrances and hover states, dialog entrances, percentile bars and scatter-point movement use short CSS transitions. Point movement is disabled above 500 plotted players. Both the personal reduced-motion preference and the operating system's `prefers-reduced-motion` setting suppress transitions. Pitch interaction mechanics are unaffected.

## Player hover cards

Hover a named player marker on the tactics board to see a small card with their team, role and stats.

- **Premier League presets** use the Stats Analysis snapshot (`public/data/pl/players.json`, refreshed daily by `scripts/fetch-pl-stats.mjs`). The card shows apps, minutes, goals and assists plus two role-specific numbers, and **Full stats** opens that player's profile in Stats Analysis (`#stats/player/<id>`).
- **Other teams**: paste a stats table per team in Squad → Stats (CSV or copied from a spreadsheet, header row required). Pasted stats also override the snapshot for that player.
- Turn cards off in the Pitch tab (Hover player cards). They are HTML overlays, so they never appear in PNG or video exports.
- Name matching ignores accents and never guesses between two candidates; see `src/utils/boardStatsImport.ts` and `tests/boardPlayerStats.test.ts`.

Also on the board: Export → Project file saves and reopens the whole board as `.json`, and Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z (or Ctrl+Y) and Delete/Backspace undo, redo and delete selected drawings.
