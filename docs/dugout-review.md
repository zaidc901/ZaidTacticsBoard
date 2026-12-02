# The Dugout: design notes and reference

Reference: the Career Simulator on Copero (https://copero.com.ar/juegos/simulador-carrera). It was played through on 29 November 2026. The Dugout is an independent implementation built for managers rather than players. Copero's source, branding, artwork and layout are not reused, and the footer credits it as the inspiration, the same way The Stretford Gauntlet credits Kop Gauntlet.

## What the reference does

You create a player (name, number, nationality, position, foot) and choose a pace. After that, every decision is a choice between two or three cards: club offers, loans and contract endings, or events whose outcome odds are printed on the card. A stretch of seasons is then simulated and a row is added to a career table showing age, club, rating, appearances, goals and assists. At the end, a summary shows one column per club.

## What The Dugout keeps

- Card decisions with visible odds, followed by a simulated stretch of 1, 2 or 3 seasons (Intense, Normal or Express pace).
- A short career: about fifteen decisions at normal pace, from age 40 to 70 (the reference runs about ten, from age 16 to the mid-30s).
- Real competition names on trophies and offers. The reference shows official trophy images and crests; The Dugout draws its own league crests and trophies instead (`public/dugout/art.js`).
- The reward loop: after each decision the headline numbers count up (REP stands in for the player rating), trophies drop into a case, and the next row of an age-by-age career table fills in, with the empty future rows visible from the start.
- Offers from several countries at once, so careers travel.
- An end screen with one tile per club.
- A career that runs from your first job to retirement, with clubs moving between divisions through promotion and relegation.
- A national-team strand that runs alongside the club career.

## What is different

- **Quick setup on one screen:** name, nationality, style and pace, so a replay takes one click. Look and traits are random. Formation is picked during the career, where it changes how well each squad fits.
- **System fit:** every offer is rated against your philosophy, formation and instructions, and shows the board's target. Traits shift the odds on related events, and the card shows when they do.
- **Manager-only systems:** board trust, sackings, ultimatums, resigning, sabbaticals, assistant roles at big clubs, squad quality that drifts back to its natural level, formation changes during a career, and national-team tournaments.
- **Presentation:** a manager card with a bronze, silver or gold REP badge, board trust meter and wage. Decisions arrive as a paper desk memo with club tiles. Each stretch of seasons gets a generated newspaper headline. The end screen adds a legacy archetype and score, achievements and the tactics board hand-off.
- **Meta progression:** 18 achievements and a hall of fame ranked by legacy score, both kept in localStorage.
- **ZaidTacticsBoard integration:** the setup reads the board's current formation, and the legacy page sends your formation and best club's kit to the board.

## Balance

### Reference sample (Copero, 29 November 2026)

Four careers were played: two choosing the biggest league on offer each time, one with mixed choices, and one random.

| Run | Peak OVR | Trophies | National team |
|---|---|---|---|
| Ambitious, Argentina ST | 87 | ~11 (2 Champions League, 2 Premier League, Copa América) | 89 caps |
| Ambitious, England CB | 77 | 0 (an injury derailed it) | none |
| Mixed, England CAM | 78 | 3 | none |
| Random, Spain CM | 70 | 0 | none |

What it shows:
- Even ambitious play often ends in a solid career with no trophies.
- Big-club moves happen, but they don't guarantee greatness.
- World class is possible but uncommon.
- Individual awards never appeared.

### The Dugout targets and current results

Measured over 800 simulated careers per strategy, one season per decision, with squads, transfers and formation changes. "World class" means peak REP 88+ plus a top-five-league title or a Champions Cup. The smart player also switches to the best formation every season.

| Strategy | Median peak REP | Avg trophies | No trophies | 5+ trophies | Major trophy | Peak 85+ | World class |
|---|---|---|---|---|---|---|---|
| Random choices | 73 | 1.2 | 44% | 5% | 12% | 1% | 0% |
| Always the biggest club | 72 | 1.8 | 37% | 12% | 19% | 1% | 0–1% |
| Smart (quality, fit, stability, best shape) | 73 | 1.8 | 32% | 9% | 21% | 2% | 0–1% |

Great careers are meant to be rare so players keep going for one more run.

REP is reactive (`repEvent`, `repSwing`): from a mid-level REP a top-flight title is worth about +6, relegation about −5 and a sacking about −6, scaled by league prestige. Gains slow above `repEasy` (72) via `repCap`, and REP never falls more than `repFloor` below the peak. Big clubs (`pressureFrom`, `missCost`, `sackBar`) sack after about half of clearly bad seasons, normal clubs after about a fifth. Domestic cup odds use the country's top flight, so about 1% of cups go to lower-division clubs.

"Major trophy" means the Champions League or Libertadores, a top-five league title, or an international tournament. Compared with the Copero sample (two of four careers won nothing, one won major honours), most careers are modest, a big haul is uncommon and world class is rare. Titles outside the top five leagues need a little more dominance (`smallLeagueEdge`), regional tournaments are judged against a strong regional bar (`regionalTop`), and clubs with a squad of 85+ are down-weighted in offers and only call managers within `giantGap` REP of their level.

Career arc (random play): 66% of careers peak between 50 and 59, 26% at 60–64 and 1% after 65. Experience stops adding REP around 58, managers lose a little touch from 59, and REP fades through the 60s (`expEnd`, `touchAge`, `touchLoss`, `fadeAge`, `fade`).

A decent career is within reach of most players, while trophies and world class have to be earned, which matches the reference: ratings climb quickly, silverware does not.

Chasing the biggest job wins more trophies than random play but gets managers sacked more often. Picking clubs that fit your style and staying while trusted does best.

The knobs are in the `BAL` block at the top of `public/dugout/game.js`:
- `titleEdge` and `titleRace`: how hard it is to win a league.
- `cont` and `shield`: continental trophy chances.
- `cupMax` and `cupSlope`: domestic cup chances.
- `hireAbove` and `reach`: how far above your REP boards will hire you.
- `expGain`, `perfGain` and `trophyRep`: how REP grows.

`tests/dugout/game.test.cjs` fails if world class becomes common, trophyless careers vanish, or REP 99 becomes reachable.
