# Tactic Rater review

Reference: Rate My Tactic (https://ratemytactic.web.app/en), the FM24-era tactic analyser. Its public client was inspected on 30 November 2026. The site says it is no longer developed, because the tactics system changed substantially from Football Manager 2026 onwards. The Tactic Rater is an independent implementation for FM26/FM27. Rate My Tactic's source, wording, branding and artwork are not reused, and the page footer credits it as the inspiration, the same way The Stretford Gauntlet credits Kop Gauntlet and The Dugout credits Copero. Rate My Tactic itself credits the guides at guidetofm.com and guidetofootball.com, and so does this tool.

## What was kept

The rating method and its sections:

- Forward movement scores (penetration, solidity, support), each with left and right sides, coloured by how far they sit above their target in half-point steps.
- Positional responsibilities per pitch zone (central attack, central midfield, both flanks, central defence), with players performing or contributing to each job and a caveat when a job is only covered atypically.
- Partnership types: low, medium and high-risk direct, medium and high-risk overlapping, overloading direct, and balanced or overloading interchanging, checked against each zone's aim and the playing style.
- Relative risk in and out of possession, compared with team strength against the opponent.
- Suggestions grouped by type, and five stars only when there are no warnings.

## What was changed for FM26/FM27

- **Roles:** duties are gone. Every player has an In Possession role and an Out of Possession role, each with its own position. Role names, positions, behaviour tags, locked instructions and key attributes were checked against the FM Sidekick role database (FM26 data) and FM27 guides.
- **Instructions:** the FM26/FM27 team instructions, grouped by phase (Overview, Build-Up, Progression, Final Third; Overview, High Press, Mid Block, Low Block), plus FM27's box-attacking player instructions.
- **Layout:** follows the official FM26/FM27 Tactics Planner screenshots on footballmanager.com, with the colours taken from those images. It has a green header with the tactic slot, Style and Mentality, Intensity and Complexity meters, and Team Shape / Team Instructions tabs. Team Shape has a green pitch panel with Combined / In Possession / Out of Possession / Both views and a selection table with position-coloured role pills. Team Instructions has a Visualiser split into thirds, instruction tiles and an Overview with Select buttons. Midfield's blue pill colour is a guess, because none of the screenshots shows a midfield-row pill.
- **Report:** a plain-English report replaces the dense panels. It has the grade and six part scores, a "Start here" list of the three biggest issues, each with a button that opens the screen where it can be fixed, and tabbed detail sections.
- **New analysis:** responsibilities out of possession, defensive shape, the distance each player travels between the two shapes, passing lanes (options, triangles, line-breaking lanes), Tactical Complexity and intensity.

## Limits

- Sports Interactive does not publish its match engine maths, and Rate My Tactic's numbers were its own model for FM24. Every value in `public/tactic-rater/data.js` and `engine.js` is this tool's own estimate.
- FM27's per-player role stars depend on player attributes and positional familiarity. This tool rates the tactic, not players, so it does not show them.
- The style templates rebuild FM27's Tactical Style presets. Only their intensity, complexity and default mentality come from the game.
