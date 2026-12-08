# Breakthrough online: the plan

Breakthrough is single-player today. This note sets out how online play would be added, in the order it should be built. Each step can ship on its own.

## What we can reuse from The Dugout

The Dugout already runs online 1v1 rooms and a weekly world leaderboard on a free Firebase Realtime Database. It uses no SDK and no backend of our own (`public/dugout/online.js`):

- **Rooms:** a 4-letter code (no I or O), stored at `/rooms/<code>`. Each player writes only their own side.
- **Live updates:** plain `fetch` writes and an `EventSource` stream, with a slow poll as a fallback for phones that suspend the stream.
- **Weekly leaderboard:** `/weekly/<2026-W49>/<player id>`. Database rules allow each player id to write once, so everyone gets one try.
- **Local mode:** a localStorage backend makes two windows on one computer act as two players, for testing.

Breakthrough would use the same database under its own `/bt/` paths. The simplest version is a copy of `online.js` with the paths changed. The better version moves the shared code into `public/shared/net.js` so both games load it. GitHub Pages hosting stays as it is.

The one change needed inside the game: `moments.js` mostly uses `Math.random`. Online modes need every chance driven by a seed, meaning the cross, the keeper's reactions and the arrow speed. The seeded generator is already in the file (it draws the grass patches). The work is passing a generator into `Chance` instead of calling `Math.random` directly.

## Step 1: Chance of the week (asynchronous; build first)

Everyone in the world gets the same ten chances that week, in the same order: the same crosses, the same keeper, the same free-kick spot. You get one attempt. Your score is goals plus a small bonus for placement, and it goes on the weekly table.

- **Why first:** this is the cheapest step. It needs no matchmaking, no waiting for another player and no live sync, and it reuses the Dugout leaderboard code almost line for line.
- **Data:** `/bt/weekly/<week>/<pid> = { n: name, s: score, g: goals, k: kit colour, at }`.
- **Where it shows:** a "Chance of the week" panel on the title page, styled as the back-page league table, with your row in highlighter.
- **Cheating:** scores are sent by the client. To make faking harder, each entry also stores its inputs: the click times and positions for each chance, about 1 KB. Because the chances are seeded, anyone's client can replay an entry and check its score. Rows that fail the replay are hidden. This is honest-player security, which is fine for a free game.

## Step 2: Head-to-head penalty shoot-out (live 1v1)

You challenge a friend with a room code. Each round, one of you shoots and the other keeps goal, then you swap. It runs best of five, then sudden death.

- **Shooting:** the shooter plays the normal penalty, locking the arrow and setting the power, so skill still matters.
- **Keeping:** the keeper picks a dive (left, middle or right; high or low) before seeing the shot, inside a 5-second clock.
- **Stopping peeking:** anyone can read the database. So each player first writes a hash of their choice plus a random salt. Once both hashes are in, both reveal. If a reveal doesn't match its hash, that kick goes to the other player.
- **Data:** `/bt/rooms/<code> = { v, seed, host: { name, kit, ovr, picks[] }, guest: {...} }`. This is the same shape as The Dugout's rooms.
- **Career link:** your career player can come along, with your composure and shot power affecting the arrow speed and power bar. Quick-match players use a level 70 player, so nobody arrives with an unfair edge.

## Step 3: Mates' league (asynchronous, inside the career)

A group of friends join a league code. Each of your careers keeps running on its own, but they post a line after every season: club, goals, average rating, overall, trophies. The data comes from `BreakthroughOnline.exportSave()`, which already exists.

- **In the game:** your mates show up in your career as real names in the news: "Dan Ward (18) scores twice for Leeds." A season-end table ranks the group by legacy score.
- **Data:** `/bt/leagues/<code>/<pid>/<season> = { club, lg, goals, rating, ovr, honours[] }`. It is append-only, and each line is under 300 bytes.
- **No live sync:** nobody waits for anyone. Like the shared spreadsheet a group of mates used to keep, it works at any speed.

## Step 4: Saves on other devices (optional)

Careers live in localStorage. Two ways to move them:

1. **No server:** "Copy save code" turns the save into a compressed text code, and "Load save code" reads one back. This can ship any time.
2. **With an account:** Firebase anonymous sign-in plus an optional email link, saving to `/bt/saves/<uid>`. This is only worth doing if people actually ask for it, because accounts also bring privacy work (deletion, a data notice).

## Database rules (outline)

- `/bt/weekly/$week/$pid`: write once (`!data.exists()`), score between 0 and 100, entry under 4 KB.
- `/bt/rooms/$code`: a new room only if the code is free. Afterwards each side writes only its own branch, and rooms expire after 24 hours (a scheduled clean-up or a TTL check on read).
- `/bt/leagues/$code/$pid/$season`: write once, under 1 KB.
- Nothing is readable at the root, so nobody can list every room.

## Cost

Firebase's free plan allows 100 simultaneous connections, 1 GB stored and 10 GB of downloads a month. A weekly entry is about 1 KB and a full shoot-out is about 5 KB, so the free plan covers tens of thousands of games a month. A per-room limit stops one person from spamming.

## Order of work

1. Seed every chance in `moments.js` and add a test that replays a fixed set of inputs and checks the score.
2. Move the shared online code into `public/shared/net.js`, used by both The Dugout and Breakthrough.
3. Chance of the week, with its leaderboard and replay check.
4. Penalty shoot-out rooms with commit and reveal.
5. Mates' league.
6. Save codes.

The title page already shows "Online: next issue" in its contents list. Each step turns part of that on.
