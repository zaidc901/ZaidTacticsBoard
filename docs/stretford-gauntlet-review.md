# Stretford Gauntlet mechanics and reliability review

Reference: https://kopgauntlet.com/ — public client inspected on 5 November 2026. This is an independent implementation using the existing United database. The reference's source, branding and artwork are not redistributed.

## Reference findings

The loop is manager selection, fourteen three-card draft offers with three skips, one optional elite wildcard, ten knockout matches and a shareable lineup. Draft assistance considers empty positions and familiar eras. Placement previews expose position and chemistry effects before committing. Familiar managers, shared playing time, heroes and partnerships affect ratings. Matches use weighted attack/defence, bounded scoring probabilities, extra time and shootouts. The reference also calibrates difficulty against simulated draft pools.

## Implementation decisions

- Preserve that loop and the United career ratings (70–94), with all placed ratings capped at 94.
- Unplaced cards show their base rating. Each target slot previews effective rating and chemistry; colour and text distinguish natural, related and poor positions.
- Ensure a candidate can fill a scarce empty natural position whenever one remains in the selected pool. Offer a familiar player in broader era pools when possible. Do not silently expand the normal draft's eras.
- Elite wildcard candidates remain 88+. Cancelling a selection and undoing a substitution are separate, working controls.
- Give a draft undo and two-click replacement confirmation. Reserve enough remaining picks to fill the XI.
- Chemistry estimates overlapping United seasons, with same-year endpoints excluded to avoid phantom links. It does not claim verified match-by-match teammate minutes, account for every loan, or model every second spell.
- Reduce the global shape penalty and cap it at ten points. Chemistry changes the base/position component from 93% to 105%, before manager and player bonuses.
- Preserve fixed hidden opponent strengths and sourced historical XIs. Opponents receive no player-card chemistry calculation. Key players remain visible, with the full lineup available on demand.
- Award one of three positive perks after each of the first nine wins; prefer perks that can currently help the squad.
- Generate match results once, save before playback, and resume them after reload. Lock reshaping after kickoff or full-time. Seed draft, wildcard, match and reward stages so undo/reload cannot simply reroll the same decisions.
- Use weighted attacking and defensive lines, a bounded attacking advantage, role-appropriate scorers and manager/opponent traits. Draws receive extra time and penalties. Goalkeeper strength affects opposing shootout conversion; attacking strength affects your conversion.
- Keep difficulty fixed rather than silently changing opponent strengths to suit each draft. The reference's adaptive pool calibration was not adopted; it would conflict with the requested fixed hidden team ratings.

## Interface

One stylesheet replaces competing design layers. The design uses warm ivory, dark green and muted United red, with readable manager cards, simple shirt illustrations, visible focus states, selection feedback, restrained transitions and reduced-motion support. On mobile, the pitch and sticky choice tray stay together. Match controls precede secondary ladder information. Results include a downloadable lineup image and the canonical public play URL.

## Verification

Automated: 63 era/formation combinations; base/placed ratings; previews; undo; wildcard select/cancel/replace/undo; home/resume; saved match replay; reshape lock; reward persistence; ten-round progression; final XI; deterministic daily outcomes; same-year chemistry boundaries; and 3,000 seeded match simulations.

Browser: a complete draft, wildcard cancel and undo, match playback, refresh/resume after a match, claiming a perk, defeat and final lineup rendering. Desktop and 390×844 mobile layouts were inspected; no browser errors appeared during that run. Native share-sheet destinations vary by browser and were not sent to third parties during testing.

To run the isolated test suite: `npm ci --prefix tests/stretford-gauntlet`, then `npm test --prefix tests/stretford-gauntlet`.
