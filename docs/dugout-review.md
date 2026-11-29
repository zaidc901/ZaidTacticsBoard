# The Dugout: design notes and reference

Reference: the Career Simulator on Copero (https://copero.com.ar/juegos/simulador-carrera). It was played through on 29 November 2026. The Dugout is an independent implementation built for managers rather than players. Copero's source, branding, artwork and layout are not reused, and the footer credits it as the inspiration, the same way The Stretford Gauntlet credits Kop Gauntlet.

## What the reference does

You create a player (name, number, nationality, position, foot) and choose a pace. After that, every decision is a choice between two or three cards: club offers, loans and contract endings, or events whose outcome odds are printed on the card. A stretch of seasons is then simulated and a row is added to a career table showing age, club, rating, appearances, goals and assists. At the end, a summary shows one column per club.

## What The Dugout keeps

- Card decisions with visible odds, followed by a simulated stretch of 1, 2 or 3 seasons (Intense, Normal or Express pace).
- A career that runs from your first job to retirement, with clubs moving between divisions through promotion and relegation.
- A national-team strand that runs alongside the club career.

## What is different

- **Manager builder in four steps:** a drawn SVG portrait (skin, hair, colour, facial hair, glasses, touchline outfit), first name and surname, nickname, starting age, nationality, background, philosophy, formation, three tactical instructions (tempo, defensive line, width) and two of nine traits.
- **System fit:** every offer is rated against your philosophy, formation and instructions, and shows the board's target. Traits shift the odds on related events, and the card shows when they do.
- **Manager-only systems:** board trust, sackings, ultimatums, resigning, sabbaticals, assistant roles at big clubs, squad quality that drifts back to its natural level, formation changes during a career, and national-team tournaments.
- **Presentation:** a dashboard header with a REP ring and career clock. Decisions arrive as a paper desk memo with rows of options. The career path is a newest-first feed of generated newspaper headlines with W/D/L bars and REP changes. The end screen is a legacy page with an archetype, a legacy score, honours, a journey track and achievements.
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

Measured over 1,200 simulated careers per strategy. "World class" means peak REP 88+ plus a top-five-league title or a Champions Cup.

| Strategy | Median peak REP | Median trophies | No trophies | World class | REP 98+ | Ever manage a squad of 85+ |
|---|---|---|---|---|---|---|
| Random choices | 63 | 2 | 24% | 1.3% | 0% | 5% |
| Always the biggest club | 60 | 2 | 24% | 3.3% | 0% | 10% |
| Smart (quality, fit, stability) | 66 | 3 | 14% | 7.9% | 0.3% | 15% |

Chasing the biggest job is not the best strategy: overreaching gets managers sacked (0.84 sackings per career). Picking clubs that fit your system and staying while trusted does better.

The knobs are in the `BAL` block at the top of `public/dugout/game.js`:
- `titleEdge` and `titleRace`: how hard it is to win a league.
- `cont` and `shield`: continental trophy chances.
- `cupMax` and `cupSlope`: domestic cup chances.
- `hireAbove` and `reach`: how far above your REP boards will hire you.
- `perfGain` and `trophyRep`: how REP grows.

`tests/dugout/game.test.cjs` fails if world class becomes common, trophyless careers vanish, or REP 99 becomes reachable.
