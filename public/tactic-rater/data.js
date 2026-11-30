/* Tactic Rater FM27 — static data.
 * Role names, positions, behaviour tags, hard-coded player instructions and key attributes were
 * checked against the FM Sidekick role database (FM26 data, carried into FM27) and the in-game
 * lists quoted by FM27 guides. Instruction names and options follow FM26/FM27 guides.
 * Behaviour numbers (shift, press, risk...) are this tool's own model: SI publishes no engine maths. */
(function (root) {
  'use strict';

  var COLS = { L: 0.1, CL: 0.3, C: 0.5, CR: 0.7, R: 0.9 };
  var ROW_NAMES = ['GK', 'D', 'DM', 'M', 'AM', 'ST'];
  var SLOTS = {};
  function slot(id, row, col, group, label) {
    var side = col === 'L' ? 'L' : col === 'R' ? 'R' : 'C';
    SLOTS[id] = { id: id, row: row, col: col, x: COLS[col], group: group, side: side, label: label };
  }
  slot('GK', 0, 'C', 'GK', 'GK');
  slot('DL', 1, 'L', 'FB', 'D (L)'); slot('DCL', 1, 'CL', 'CB', 'D (CL)'); slot('DC', 1, 'C', 'CB', 'D (C)'); slot('DCR', 1, 'CR', 'CB', 'D (CR)'); slot('DR', 1, 'R', 'FB', 'D (R)');
  slot('WBL', 2, 'L', 'WB', 'WB (L)'); slot('DML', 2, 'CL', 'DM', 'DM (CL)'); slot('DM', 2, 'C', 'DM', 'DM (C)'); slot('DMR', 2, 'CR', 'DM', 'DM (CR)'); slot('WBR', 2, 'R', 'WB', 'WB (R)');
  slot('ML', 3, 'L', 'WM', 'M (L)'); slot('MCL', 3, 'CL', 'CM', 'M (CL)'); slot('MC', 3, 'C', 'CM', 'M (C)'); slot('MCR', 3, 'CR', 'CM', 'M (CR)'); slot('MR', 3, 'R', 'WM', 'M (R)');
  slot('AML', 4, 'L', 'W', 'AM (L)'); slot('AMCL', 4, 'CL', 'AM', 'AM (CL)'); slot('AMC', 4, 'C', 'AM', 'AM (C)'); slot('AMCR', 4, 'CR', 'AM', 'AM (CR)'); slot('AMR', 4, 'R', 'W', 'AM (R)');
  slot('STCL', 5, 'CL', 'ST', 'ST (CL)'); slot('STC', 5, 'C', 'ST', 'ST (C)'); slot('STCR', 5, 'CR', 'ST', 'ST (CR)');

  var FORMATIONS = [
    { name: '4-4-2', board: '4-4-2', slots: ['GK', 'DL', 'DCL', 'DCR', 'DR', 'ML', 'MCL', 'MCR', 'MR', 'STCL', 'STCR'] },
    { name: '4-4-1-1', board: '4-4-2', slots: ['GK', 'DL', 'DCL', 'DCR', 'DR', 'ML', 'MCL', 'MCR', 'MR', 'AMC', 'STC'] },
    { name: '4-4-2 Diamond Narrow', board: '4-4-2', slots: ['GK', 'DL', 'DCL', 'DCR', 'DR', 'DM', 'MCL', 'MCR', 'AMC', 'STCL', 'STCR'] },
    { name: '4-1-4-1 DM Wide', board: '4-1-4-1', slots: ['GK', 'DL', 'DCL', 'DCR', 'DR', 'DM', 'ML', 'MCL', 'MCR', 'MR', 'STC'] },
    { name: '4-2-3-1 DM Wide', board: '4-2-3-1', slots: ['GK', 'DL', 'DCL', 'DCR', 'DR', 'DML', 'DMR', 'AML', 'AMC', 'AMR', 'STC'] },
    { name: '4-2-3-1 Wide', board: '4-2-3-1', slots: ['GK', 'DL', 'DCL', 'DCR', 'DR', 'MCL', 'MCR', 'AML', 'AMC', 'AMR', 'STC'] },
    { name: '4-3-3 DM Wide', board: '4-3-3', slots: ['GK', 'DL', 'DCL', 'DCR', 'DR', 'DM', 'MCL', 'MCR', 'AML', 'AMR', 'STC'] },
    { name: '4-3-3 Wide', board: '4-3-3', slots: ['GK', 'DL', 'DCL', 'DCR', 'DR', 'MCL', 'MC', 'MCR', 'AML', 'AMR', 'STC'] },
    { name: '4-2-4 DM Wide', board: '4-4-2', slots: ['GK', 'DL', 'DCL', 'DCR', 'DR', 'DML', 'DMR', 'AML', 'AMR', 'STCL', 'STCR'] },
    { name: '4-2-2-2 DM Wide', board: '4-2-2-2', slots: ['GK', 'DL', 'DCL', 'DCR', 'DR', 'DML', 'DMR', 'ML', 'MR', 'STCL', 'STCR'] },
    { name: '4-2-2-2 DM Narrow', board: '4-2-2-2', slots: ['GK', 'DL', 'DCL', 'DCR', 'DR', 'DML', 'DMR', 'AMCL', 'AMCR', 'STCL', 'STCR'] },
    { name: '4-3-1-2 Narrow', board: '4-4-2', slots: ['GK', 'DL', 'DCL', 'DCR', 'DR', 'MCL', 'MC', 'MCR', 'AMC', 'STCL', 'STCR'] },
    { name: '4-3-2-1 Narrow', board: '4-3-2-1', slots: ['GK', 'DL', 'DCL', 'DCR', 'DR', 'MCL', 'MC', 'MCR', 'AMCL', 'AMCR', 'STC'] },
    { name: '4-1-2-3 DM AM Narrow', board: '4-3-3', slots: ['GK', 'DL', 'DCL', 'DCR', 'DR', 'DM', 'MCL', 'MCR', 'AMCL', 'AMCR', 'STC'] },
    { name: '4-4-1-1 2 DM', board: '4-2-3-1', slots: ['GK', 'DL', 'DCL', 'DCR', 'DR', 'DML', 'DMR', 'ML', 'MR', 'AMC', 'STC'] },
    { name: '4-1-4-1 DM', board: '4-1-4-1', slots: ['GK', 'DL', 'DCL', 'DCR', 'DR', 'DM', 'ML', 'MCL', 'MCR', 'MR', 'STC'] },
    { name: '3-4-3 DM Wide', board: '3-4-3', slots: ['GK', 'DCL', 'DC', 'DCR', 'WBL', 'DML', 'DMR', 'WBR', 'AML', 'AMR', 'STC'] },
    { name: '3-4-3 DM Narrow', board: '3-4-2-1', slots: ['GK', 'DCL', 'DC', 'DCR', 'WBL', 'DML', 'DMR', 'WBR', 'AMCL', 'AMCR', 'STC'] },
    { name: '3-4-3 Wide', board: '3-4-3', slots: ['GK', 'DCL', 'DC', 'DCR', 'ML', 'MCL', 'MCR', 'MR', 'AML', 'AMR', 'STC'] },
    { name: '3-5-2 WB', board: '3-5-2', slots: ['GK', 'DCL', 'DC', 'DCR', 'WBL', 'DM', 'MCL', 'MCR', 'WBR', 'STCL', 'STCR'] },
    { name: '3-4-1-2 DM WB', board: '3-5-2', slots: ['GK', 'DCL', 'DC', 'DCR', 'WBL', 'DML', 'DMR', 'WBR', 'AMC', 'STCL', 'STCR'] },
    { name: '5-2-1-2 DM WB', board: '5-3-2', slots: ['GK', 'DCL', 'DC', 'DCR', 'WBL', 'WBR', 'DML', 'DMR', 'AMC', 'STCL', 'STCR'] },
    { name: '5-1-2-2 DM WB', board: '5-3-2', slots: ['GK', 'DCL', 'DC', 'DCR', 'WBL', 'WBR', 'DM', 'MCL', 'MCR', 'STCL', 'STCR'] },
    { name: '5-3-2 WB', board: '5-3-2', slots: ['GK', 'DCL', 'DC', 'DCR', 'WBL', 'WBR', 'MCL', 'MC', 'MCR', 'STCL', 'STCR'] },
    { name: '5-2-3 DM WB', board: '3-4-3', slots: ['GK', 'DCL', 'DC', 'DCR', 'WBL', 'WBR', 'DML', 'DMR', 'AML', 'AMR', 'STC'] },
    { name: '5-4-1', board: '5-4-1', slots: ['GK', 'DL', 'DCL', 'DC', 'DCR', 'DR', 'ML', 'MCL', 'MCR', 'MR', 'STC'] },
    { name: '5-4-1 WB', board: '5-4-1', slots: ['GK', 'DCL', 'DC', 'DCR', 'WBL', 'WBR', 'ML', 'MCL', 'MCR', 'MR', 'STC'] },
    { name: '5-3-2', board: '5-3-2', slots: ['GK', 'DL', 'DCL', 'DC', 'DCR', 'DR', 'MCL', 'MC', 'MCR', 'STCL', 'STCR'] },
  ];

  /* In Possession roles.
   * shift: rows forward (+) or back (-) from the slot with the ball; number or { GROUP: n }.
   * lane:  'wide' touchline, 'in' half-space/centre, 'drift' centre to flank, 'free' roams, 'hold'.
   * move:  partnership movement: run (beyond), drop (comes short), hold, overlap (outside), inside, roam.
   * pen/sol/sup: adjustments to forward movement scores. risk: -1 safe .. 2 high.
   * resp: [zone, job, 'P'|'C', 'a' if atypical]. Zones: own, cd, cm, ca, flank.
   * tags: in-game behaviour tags. pi: hard-coded player instructions. attrs: key attributes. desc: summary. */
  var IP_ROLES = {
    gk:   { name: 'Goalkeeper', abbr: 'GK', groups: ['GK'], shift: 0, lane: 'hold', move: 'hold', resp: [['cd', 'safe', 'C']], risk: 0, tags: [], pi: [], attrs: ['Handling', 'Aerial Reach', 'Command Of Area', 'Communication', 'Positioning', 'Reflexes', 'Agility', 'Concentration'], desc: 'A standard keeper with balanced distribution and no special positional movement.' },
    bgk:  { name: 'Ball-Playing Goalkeeper', abbr: 'BGK', groups: ['GK'], shift: 0, lane: 'hold', move: 'hold', resp: [['cd', 'safe', 'P']], risk: 1, buildUp: 1, tags: ['Expressive', 'Roaming'], pi: ['Take More Risks'], attrs: ['Handling', 'Aerial Reach', 'Command Of Area', 'Communication', 'Kicking', 'Positioning', 'Reflexes', 'Agility'], desc: 'Leaves the line to act as an extra passing option and links the build-up from the back.' },
    nngk: { name: 'No-Nonsense Goalkeeper', abbr: 'NGK', groups: ['GK'], shift: 0, lane: 'hold', move: 'hold', resp: [], risk: -1, buildUp: -1, tags: ['Careful', 'Holds Position'], pi: ['Take Fewer Risks', 'Dribble Less Often'], attrs: ['Handling', 'Aerial Reach', 'Command Of Area', 'Communication', 'Positioning', 'Reflexes', 'Agility', 'Concentration'], desc: 'Stays near the line and avoids risky build-up, clearing the ball when in doubt.' },

    cb:   { name: 'Centre-Back', abbr: 'CB', groups: ['CB'], shift: 0, lane: 'hold', move: 'hold', resp: [['cd', 'rest', 'P'], ['cd', 'safe', 'C']], risk: 0, tags: ['Holds Position'], pi: ['Hold Position'], attrs: ['Heading', 'Marking', 'Tackling', 'Anticipation', 'Positioning', 'Strength', 'Jumping Reach'], desc: 'Stays anchored at the back to snuff out transitions and counter-attacks.' },
    bpcb: { name: 'Ball-Playing Centre-Back', abbr: 'BPCB', groups: ['CB'], shift: 0, lane: 'hold', move: 'hold', resp: [['cd', 'rest', 'P'], ['cd', 'safe', 'P'], ['cm', 'create', 'C', 'a']], risk: 1, buildUp: 1, tags: ['Expressive', 'Holds Position'], pi: ['Hold Position', 'Take More Risks'], attrs: ['Heading', 'Marking', 'Passing', 'Tackling', 'Anticipation', 'Positioning', 'Strength', 'Jumping Reach'], desc: 'Holds the line but looks for vertical, line-breaking passes from deep.' },
    nncb: { name: 'No-Nonsense Centre-Back', abbr: 'NCB', groups: ['CB'], shift: 0, lane: 'hold', move: 'hold', sol: 0.5, resp: [['cd', 'rest', 'P']], risk: -1, buildUp: -1, tags: ['Holds Position', 'Careful'], pi: ['Take Fewer Risks', 'Dribble Less Often', 'Hold Position'], attrs: ['Heading', 'Marking', 'Tackling', 'Anticipation', 'Positioning', 'Strength', 'Jumping Reach'], desc: 'Stays deep and keeps everything simple, moving the ball on with minimal risk.' },
    acb:  { name: 'Advanced Centre-Back', abbr: 'ACB', groups: ['CB'], shift: 1, lane: 'hold', move: 'run', resp: [['cm', 'safe', 'P', 'a'], ['cm', 'support', 'C', 'a'], ['cm', 'create', 'C', 'a'], ['cd', 'rest', 'C']], risk: 2, buildUp: 1, tags: ['Moves Up to DM', 'Expressive'], pi: [], attrs: ['Heading', 'Marking', 'Passing', 'Tackling', 'Anticipation', 'Decisions', 'Positioning', 'Technique'], desc: 'Steps up into defensive midfield with the ball, then has to recover into the back line when it is lost.' },

    fb:   { name: 'Full-Back', abbr: 'FB', groups: ['FB'], shift: 0, lane: 'wide', move: 'overlap', resp: [['flank', 'stretch', 'C'], ['flank', 'support', 'C'], ['flank', 'create', 'C'], ['cd', 'rest', 'C']], risk: 0, tags: ['Holds Position', 'Stays Wide'], pi: [], attrs: ['Marking', 'Tackling', 'Anticipation', 'Positioning', 'Teamwork', 'Acceleration', 'Concentration'], desc: 'Supports attacks down the flank while keeping a stable defensive shape.' },
    ifb:  { name: 'Inside Full-Back', abbr: 'IFB', groups: ['FB'], shift: 0, lane: 'in', move: 'hold', sol: 0.5, resp: [['cd', 'rest', 'P'], ['cd', 'safe', 'C']], risk: -1, tags: ['Holds Position', 'Moves Inside to CB'], pi: [], attrs: ['Heading', 'Marking', 'Tackling', 'Anticipation', 'Positioning', 'Strength'], desc: 'Tucks in beside the centre-backs to form a back three in possession.' },
    wb:   { name: 'Wing-Back', abbr: 'WB', groups: ['FB', 'WB'], shift: 1, lane: 'wide', move: 'overlap', resp: [['flank', 'stretch', 'P'], ['flank', 'support', 'P'], ['flank', 'create', 'C']], risk: 1, tags: ['Gets Further Forward', 'Stays Wide'], pi: ['Get Further Forward'], attrs: ['Crossing', 'Marking', 'Tackling', 'Teamwork', 'Work Rate', 'Acceleration', 'Stamina', 'Pace'], desc: 'Pushes on and is the main source of width on that side.' },
    iwb:  { name: 'Inside Wing-Back', abbr: 'IWB', groups: ['FB', 'WB'], shift: { FB: 1, WB: 0 }, lane: 'in', move: 'inside', resp: [['cm', 'safe', 'P'], ['cm', 'rest', 'P'], ['cm', 'support', 'C']], risk: 0, tags: ['Holds Position', 'Moves Inside to DM'], pi: [], attrs: ['Passing', 'Tackling', 'Anticipation', 'Decisions', 'Positioning', 'Teamwork', 'Acceleration', 'Composure'], desc: 'Rotates inside into defensive midfield to add a body centrally and guard against counters.' },
    pwb:  { name: 'Playmaking Wing-Back', abbr: 'PWB', groups: ['FB', 'WB'], shift: { FB: 1, WB: 0 }, lane: 'in', move: 'inside', resp: [['cm', 'create', 'P'], ['cm', 'safe', 'C'], ['cm', 'support', 'C']], risk: 1, buildUp: 1, tags: ['Moves Inside to DM', 'Expressive'], pi: ['Roam From Position'], attrs: ['Passing', 'Tackling', 'Vision', 'Decisions', 'First Touch', 'Technique', 'Teamwork', 'Acceleration'], desc: 'Drifts into central channels and becomes a passing hub for combinations.' },
    awb:  { name: 'Advanced Wing-Back', abbr: 'AWB', groups: ['WB'], shift: 2, lane: 'wide', move: 'overlap', pen: 0.5, resp: [['flank', 'stretch', 'P'], ['flank', 'create', 'P'], ['ca', 'score', 'C', 'a']], risk: 2, tags: ['Gets Further Forward', 'Stays Wide'], pi: ['Get Further Forward'], attrs: ['Crossing', 'Dribbling', 'Off The Ball', 'Technique', 'Teamwork', 'Work Rate', 'Acceleration', 'Stamina'], desc: 'Gets as high and wide as possible, effectively a winger in the final third.' },

    dm:   { name: 'Defensive Midfielder', abbr: 'DM', groups: ['DM'], shift: 0, lane: 'hold', move: 'hold', sol: 0.5, resp: [['cm', 'safe', 'P'], ['cm', 'rest', 'P']], risk: -1, tags: ['Holds Position', 'Careful'], pi: ['Hold Position'], attrs: ['Tackling', 'Anticipation', 'Positioning', 'Teamwork', 'Concentration'], desc: 'Shields the back line and keeps the structure stable against counters.' },
    dlp:  { name: 'Deep-Lying Playmaker', abbr: 'DLP', groups: ['DM'], shift: 0, lane: 'hold', move: 'hold', resp: [['cm', 'safe', 'P'], ['cm', 'create', 'C'], ['cm', 'rest', 'C']], risk: 1, buildUp: 1, tags: ['Holds Position', 'Expressive'], pi: ['Take More Risks'], attrs: ['Passing', 'Vision', 'Decisions', 'First Touch', 'Technique', 'Teamwork', 'Composure'], desc: 'Sits between defence and midfield and spreads expansive passes forward.' },
    hb:   { name: 'Half Back', abbr: 'HB', groups: ['DM'], shift: -1, lane: 'hold', move: 'drop', sol: 0.5, resp: [['cd', 'rest', 'P'], ['cd', 'safe', 'P']], risk: -1, buildUp: 1, tags: ['Moves Back to CB', 'Careful'], pi: [], attrs: ['Heading', 'Marking', 'Tackling', 'Anticipation', 'Positioning', 'Teamwork', 'Strength', 'Jumping Reach'], desc: 'Drops between the centre-backs as a third defender and helps the build-up.' },
    bbm:  { name: 'Box-to-Box Midfielder', abbr: 'BBM', groups: ['DM'], shift: 2, lane: 'hold', move: 'run', resp: [['cm', 'support', 'P'], ['ca', 'score', 'C']], risk: 1, stamina: 1, tags: ['Moves Up to AMC', 'Goal Threat'], pi: [], attrs: ['Off The Ball', 'Passing', 'Tackling', 'Teamwork', 'Work Rate', 'Stamina'], desc: 'Bursts forward to arrive in the final third, then gets back to defend.' },
    bbp:  { name: 'Box-to-Box Playmaker', abbr: 'BBP', groups: ['DM'], shift: 2, lane: 'hold', move: 'run', resp: [['cm', 'support', 'P'], ['ca', 'create', 'C'], ['cm', 'create', 'C']], risk: 1, stamina: 1, tags: ['Moves Up to AMC', 'Creative Threat'], pi: [], attrs: ['Off The Ball', 'Passing', 'Vision', 'Decisions', 'First Touch', 'Technique', 'Teamwork', 'Work Rate'], desc: 'Builds play from deep and also pushes up to create in the final third.' },

    cm:   { name: 'Central Midfielder', abbr: 'CM', groups: ['CM'], shift: 0, lane: 'hold', move: 'hold', resp: [['cm', 'support', 'P'], ['cm', 'safe', 'C'], ['cm', 'create', 'C'], ['cm', 'rest', 'C']], risk: 0, tags: [], pi: [], attrs: ['Passing', 'Tackling', 'Decisions', 'First Touch', 'Teamwork'], desc: 'Links defence and attack in the middle third, helping in both phases.' },
    mp:   { name: 'Midfield Playmaker', abbr: 'MP', groups: ['CM'], shift: 0, lane: 'hold', move: 'roam', resp: [['cm', 'create', 'P'], ['cm', 'safe', 'C']], risk: 1, buildUp: 1, tags: ['Expressive', 'Creative Threat'], pi: ['Take More Risks'], attrs: ['Off The Ball', 'Passing', 'Vision', 'Decisions', 'First Touch', 'Technique', 'Teamwork', 'Composure'], desc: 'The engine of the middle third, bridging the units with progressive and through passes.' },
    wcm:  { name: 'Wide Central Midfielder', abbr: 'WCM', groups: ['CM'], shift: 0, lane: 'drift', move: 'overlap', resp: [['flank', 'support', 'P'], ['flank', 'create', 'C'], ['flank', 'stretch', 'C']], risk: 0, tags: ['Drifts Wide'], pi: ['Stay Wider'], attrs: ['Passing', 'Tackling', 'Decisions', 'First Touch', 'Teamwork'], desc: 'Drifts towards the flank from a central slot to support the wide players.' },
    ap:   { name: 'Advanced Playmaker', abbr: 'AP', groups: ['CM', 'AM'], shift: { CM: 1, AM: 0 }, lane: 'hold', move: 'drop', resp: [['own', 'create', 'P'], ['cm', 'support', 'C']], risk: 1, tags: ['Finds Space Between Lines', 'Expressive'], pi: ['Take More Risks'], attrs: ['Off The Ball', 'Passing', 'Vision', 'Decisions', 'First Touch', 'Technique', 'Teamwork', 'Composure'], desc: 'Finds pockets between the opposition lines and is the creative link into attack.' },
    am:   { name: 'Attacking Midfielder', abbr: 'AM', groups: ['CM', 'AM'], shift: { CM: 1, AM: 0 }, lane: 'hold', move: 'run', pen: 0.5, resp: [['ca', 'score', 'C'], ['ca', 'create', 'C'], ['cm', 'support', 'P']], risk: 1, tags: ['Finds Space Between Lines', 'Goal Threat'], pi: [], attrs: ['Long Shots', 'Off The Ball', 'Passing', 'First Touch', 'Technique', 'Flair', 'Composure'], desc: 'Works between the lines and in the channels, looking to receive and shoot.' },
    chm:  { name: 'Channel Midfielder', abbr: 'CHM', groups: ['CM', 'AM'], shift: { CM: 1, AM: 0 }, lane: 'drift', move: 'run', pen: 0.5, resp: [['ca', 'stretch', 'P'], ['flank', 'stretch', 'C'], ['ca', 'create', 'C']], risk: 1, tags: ['Runs Into Channels', 'Creative Threat'], pi: ['Move Into Channels'], attrs: ['Crossing', 'Off The Ball', 'Passing', 'First Touch', 'Technique', 'Work Rate', 'Acceleration', 'Composure'], desc: 'Runs into the channels to support transitions and the wide forwards.' },
    fr:   { name: 'Free Role', abbr: 'FR', groups: ['AM'], shift: 0, lane: 'free', move: 'roam', resp: [['ca', 'create', 'P'], ['cm', 'create', 'C', 'a'], ['flank', 'create', 'C', 'a']], risk: 2, tags: ['Expressive', 'Creative Threat'], pi: ['Dribble More Often', 'Take More Risks'], attrs: ['Dribbling', 'Long Shots', 'Off The Ball', 'Passing', 'Vision', 'First Touch', 'Technique', 'Flair'], desc: 'Total freedom to drift across the final third, taking risks to create and score.' },
    ss:   { name: 'Second Striker', abbr: 'SS', groups: ['AM'], shift: 1, lane: 'hold', move: 'run', pen: 0.5, resp: [['ca', 'score', 'P'], ['ca', 'stretch', 'C']], risk: 1, tags: ['Moves Up to ST', 'Goal Threat'], pi: ['Get Further Forward'], attrs: ['Finishing', 'Off The Ball', 'Anticipation', 'First Touch', 'Acceleration', 'Composure'], desc: 'Moves up alongside the striker to take chances.' },

    wm:   { name: 'Wide Midfielder', abbr: 'WM', groups: ['WM'], shift: 0, lane: 'wide', move: 'hold', sup: 0.5, resp: [['flank', 'stretch', 'C'], ['flank', 'support', 'C'], ['flank', 'create', 'C']], risk: 0, tags: ['Holds Position', 'Stays Wide'], pi: [], attrs: ['Crossing', 'Passing', 'Decisions', 'Technique', 'Teamwork', 'Work Rate', 'Stamina', 'Pace'], desc: 'Starts deeper than a winger and creates through passing and crossing rather than dribbling.' },
    w:    { name: 'Winger', abbr: 'W', groups: ['WM', 'W'], shift: { WM: 1, W: 0 }, lane: 'wide', move: 'run', resp: [['flank', 'stretch', 'P'], ['flank', 'create', 'P']], risk: 1, tags: ['Stays Wide', 'Creative Threat'], pi: [], attrs: ['Crossing', 'Dribbling', 'Technique', 'Teamwork', 'Acceleration', 'Pace', 'Agility'], desc: 'Hugs the touchline to stretch the defence and delivers crosses and cut-backs.' },
    iw:   { name: 'Inside Winger', abbr: 'IW', groups: ['WM', 'W'], shift: { WM: 1, W: 0 }, lane: 'in', move: 'inside', resp: [['ca', 'create', 'P'], ['flank', 'create', 'C']], risk: 1, tags: ['Moves Inside', 'Creative Threat'], pi: [], attrs: ['Dribbling', 'First Touch', 'Technique', 'Teamwork', 'Acceleration', 'Agility', 'Composure'], desc: 'Cuts into the half-space to create, leaving the flank for an overlapping full-back.' },
    pw:   { name: 'Playmaking Winger', abbr: 'PW', groups: ['WM', 'W'], shift: 0, lane: 'in', move: 'drop', resp: [['cm', 'create', 'P'], ['flank', 'create', 'C']], risk: 1, tags: ['Moves Inside', 'Expressive'], pi: ['Take More Risks'], attrs: ['Crossing', 'Dribbling', 'Off The Ball', 'Passing', 'Vision', 'Decisions', 'First Touch', 'Technique'], desc: 'Starts wide, then comes inside to become the main playmaker.' },
    if:   { name: 'Inside Forward', abbr: 'IF', groups: ['W'], shift: 0, lane: 'in', move: 'inside', pen: 0.5, resp: [['ca', 'score', 'P'], ['ca', 'stretch', 'C']], risk: 1, tags: ['Moves Inside', 'Goal Threat'], pi: ['Get Further Forward'], attrs: ['Dribbling', 'Off The Ball', 'Anticipation', 'First Touch', 'Technique', 'Acceleration', 'Agility', 'Composure'], desc: 'Starts wide and cuts into the half-space to shoot, opening the flank for overlaps.' },
    wf:   { name: 'Wide Forward', abbr: 'WF', groups: ['W'], shift: 0, lane: 'wide', move: 'run', pen: 0.5, resp: [['flank', 'stretch', 'P'], ['ca', 'score', 'C']], risk: 1, tags: ['Stays Wide', 'Goal Threat'], pi: ['Get Further Forward'], attrs: ['Dribbling', 'Off The Ball', 'Anticipation', 'First Touch', 'Technique', 'Acceleration', 'Pace', 'Agility'], desc: 'Holds the width high up and attacks the space to score.' },

    cf:   { name: 'Centre Forward', abbr: 'CF', groups: ['ST'], shift: 0, lane: 'hold', move: 'run', resp: [['ca', 'score', 'P'], ['ca', 'stretch', 'C'], ['ca', 'create', 'C']], risk: 0, tags: ['Goal Threat'], pi: [], attrs: ['Finishing', 'Heading', 'Off The Ball', 'First Touch', 'Technique', 'Acceleration', 'Strength', 'Composure'], desc: 'The traditional focal point and main finisher.' },
    chf:  { name: 'Channel Forward', abbr: 'CHF', groups: ['ST'], shift: 0, lane: 'drift', move: 'run', resp: [['ca', 'stretch', 'P'], ['ca', 'score', 'C'], ['flank', 'stretch', 'C']], risk: 0, tags: ['Runs Into Channels', 'Goal Threat'], pi: ['Move Into Channels'], attrs: ['Dribbling', 'Finishing', 'Off The Ball', 'First Touch', 'Technique', 'Work Rate', 'Acceleration', 'Composure'], desc: 'Runs into the gaps between full-back and centre-back to receive through balls.' },
    dlf:  { name: 'Deep-Lying Forward', abbr: 'DLF', groups: ['ST'], shift: -0.5, lane: 'hold', move: 'drop', resp: [['ca', 'create', 'P'], ['ca', 'support', 'P'], ['ca', 'score', 'C']], risk: 0, tags: ['Drops Off Into Space', 'Links Play'], pi: ['Hold Up Ball'], attrs: ['Finishing', 'Off The Ball', 'First Touch', 'Technique', 'Strength', 'Composure'], desc: 'Drops between the lines to receive, then lays off or slips in a partner.' },
    f9:   { name: 'False Nine', abbr: 'F9', groups: ['ST'], shift: -1, lane: 'hold', move: 'drop', resp: [['ca', 'create', 'P'], ['cm', 'support', 'C', 'a']], risk: 1, tags: ['Moves Back to AMC', 'Links Play'], pi: ['Roam From Position'], attrs: ['Dribbling', 'Off The Ball', 'Passing', 'Vision', 'Decisions', 'First Touch', 'Technique', 'Teamwork'], desc: 'Drops into the pocket behind the opposition midfield and plays like a playmaker.' },
    po:   { name: 'Poacher', abbr: 'P', groups: ['ST'], shift: 0, lane: 'hold', move: 'run', pen: 0.5, sup: -0.5, resp: [['ca', 'score', 'P']], risk: 0, tags: ['Plays on Last Line', 'Goal Threat'], pi: ['Hold Position'], attrs: ['Finishing', 'Heading', 'Off The Ball', 'Anticipation', 'Acceleration', 'Composure', 'Concentration'], desc: 'Pins the defensive line and attacks the space behind it for chances.' },
    tf:   { name: 'Target Forward', abbr: 'TF', groups: ['ST'], shift: 0, lane: 'hold', move: 'hold', resp: [['ca', 'score', 'C'], ['ca', 'support', 'P'], ['ca', 'stretch', 'C']], risk: -1, aerial: 1, tags: ['Plays on Last Line', 'Links Play'], pi: ['Hold Position'], attrs: ['Finishing', 'Heading', 'Off The Ball', 'Strength', 'Jumping Reach', 'Balance', 'Bravery', 'Aggression'], desc: 'A physical, aerial target who wins long balls and brings others into play.' },
  };

  /* Out of Possession roles. press: 0 holds .. 2 aggressive. drop: rows back (+) or higher (-).
   * outlet: stays high instead of defending. */
  var OOP_ROLES = {
    gk:   { name: 'Goalkeeper', abbr: 'GK', groups: ['GK'], press: 0, resp: [], line: 0, tags: [], pi: [], attrs: ['Handling', 'Aerial Reach', 'Command Of Area', 'Communication', 'Positioning', 'Reflexes', 'Agility', 'Concentration'], desc: 'Guards the goal and deals with crosses.' },
    lhk:  { name: 'Line-Holding Keeper', abbr: 'LHK', groups: ['GK'], press: 0, resp: [], line: -1, tags: ['Stays On Line', 'Reactive'], pi: [], attrs: ['Handling', 'Aerial Reach', 'Command Of Area', 'Communication', 'Positioning', 'Reflexes', 'Agility', 'Concentration'], desc: 'Stays on the goal line and reacts rather than coming out.' },
    sk:   { name: 'Sweeper Keeper', abbr: 'SK', groups: ['GK'], press: 0, resp: [['cd', 'cover', 'P']], line: 1, tags: ['Comes Off Line', 'Proactive'], pi: [], attrs: ['Handling', 'Aerial Reach', 'Command Of Area', 'Communication', 'Anticipation', 'Decisions', 'One On Ones', 'Reflexes'], desc: 'Comes off the line to sweep up balls played in behind a high defence.' },

    cb:   { name: 'Centre-Back', abbr: 'CB', groups: ['CB'], press: 1, resp: [['cd', 'screen', 'P']], tags: [], pi: [], attrs: ['Heading', 'Marking', 'Tackling', 'Anticipation', 'Positioning', 'Strength', 'Jumping Reach'], desc: 'Defends the box, disrupts runs and clears danger.' },
    ccb:  { name: 'Covering Centre-Back', abbr: 'CCB', groups: ['CB'], press: 0, drop: 0.25, resp: [['cd', 'screen', 'P'], ['cd', 'cover', 'P']], tags: ['Holds Position', 'Cautious'], pi: ['Trigger Press Less Often'], attrs: ['Heading', 'Marking', 'Tackling', 'Anticipation', 'Decisions', 'Positioning', 'Strength', 'Pace'], desc: 'Sits a little deeper and reacts to runs in behind.' },
    scb:  { name: 'Stopping Centre-Back', abbr: 'SCB', groups: ['CB'], press: 2, drop: -0.25, risk: 1, resp: [['cd', 'screen', 'C'], ['cm', 'press', 'C', 'a']], tags: ['Steps Out', 'Assertive'], pi: ['Trigger Press Less Often'], attrs: ['Heading', 'Marking', 'Tackling', 'Anticipation', 'Positioning', 'Strength', 'Jumping Reach', 'Bravery'], desc: 'Steps out of the line to confront forwards who drop in front of it.' },

    fb:   { name: 'Full-Back', abbr: 'FB', groups: ['FB'], press: 1, resp: [['flank', 'track', 'P']], tags: [], pi: [], attrs: ['Marking', 'Tackling', 'Anticipation', 'Positioning', 'Teamwork', 'Acceleration'], desc: 'Holds the flank and keeps the back line together.' },
    hfb:  { name: 'Holding Full-Back', abbr: 'HFB', groups: ['FB'], press: 0, drop: 0.25, resp: [['flank', 'track', 'P'], ['cd', 'cover', 'C']], tags: ['Holds Position', 'Cautious'], pi: ['Trigger Press Less Often'], attrs: ['Marking', 'Tackling', 'Anticipation', 'Decisions', 'Positioning', 'Acceleration', 'Concentration'], desc: 'Stays on a deep line to protect against counters.' },
    pfb:  { name: 'Pressing Full-Back', abbr: 'PFB', groups: ['FB'], press: 2, drop: -0.25, risk: 1, resp: [['flank', 'press', 'P'], ['flank', 'track', 'C']], tags: ['Moves Up', 'Assertive'], pi: ['Trigger Press More Often'], attrs: ['Marking', 'Tackling', 'Anticipation', 'Positioning', 'Teamwork', 'Work Rate', 'Acceleration', 'Aggression'], desc: 'Pushes up the flank to close down the winger in a high press.' },

    wb:   { name: 'Wing-Back', abbr: 'WB', groups: ['WB'], press: 1, resp: [['flank', 'track', 'P'], ['flank', 'press', 'C']], tags: [], pi: [], attrs: ['Marking', 'Tackling', 'Anticipation', 'Positioning', 'Teamwork', 'Acceleration', 'Stamina'], desc: 'Holds the flank and marks the opposing winger.' },
    hwb:  { name: 'Holding Wing-Back', abbr: 'HWB', groups: ['WB'], press: 0, drop: 0.5, resp: [['flank', 'track', 'P'], ['cd', 'cover', 'C']], tags: ['Holds Position', 'Cautious'], pi: ['Trigger Press Less Often'], attrs: ['Marking', 'Tackling', 'Anticipation', 'Decisions', 'Positioning', 'Acceleration', 'Concentration'], desc: 'Drops into a deeper, disciplined line, often making a back five.' },
    prwb: { name: 'Pressing Wing-Back', abbr: 'PWB', groups: ['WB'], press: 2, drop: -0.25, risk: 1, resp: [['flank', 'press', 'P'], ['flank', 'track', 'C']], tags: ['Moves Up', 'Assertive'], pi: ['Trigger Press More Often'], attrs: ['Marking', 'Tackling', 'Anticipation', 'Positioning', 'Teamwork', 'Work Rate', 'Acceleration', 'Stamina'], desc: 'Moves up to close down wide attackers high up the pitch.' },

    dm:   { name: 'Defensive Midfielder', abbr: 'DM', groups: ['DM'], press: 1, resp: [['cm', 'screen', 'P'], ['cm', 'press', 'C']], tags: [], pi: [], attrs: ['Tackling', 'Anticipation', 'Decisions', 'Positioning', 'Teamwork', 'Work Rate'], desc: 'Anchors between midfield and defence and intercepts attacks.' },
    sdm:  { name: 'Screening Defensive Midfielder', abbr: 'SDM', groups: ['DM'], press: 0, resp: [['cm', 'screen', 'P'], ['cd', 'cover', 'C']], tags: ['Holds Position', 'Cautious'], pi: ['Trigger Press Less Often'], attrs: ['Marking', 'Tackling', 'Anticipation', 'Decisions', 'Positioning', 'Concentration'], desc: 'Holds a disciplined spot right in front of the centre-backs.' },
    ddm:  { name: 'Dropping Defensive Midfielder', abbr: 'DDM', groups: ['DM'], press: 0, drop: 1, resp: [['cd', 'screen', 'P'], ['cd', 'cover', 'P']], tags: ['Moves Back to CB'], pi: [], attrs: ['Marking', 'Tackling', 'Anticipation', 'Decisions', 'Positioning', 'Teamwork', 'Work Rate', 'Strength'], desc: 'Drops into the back line as an extra centre-back when the team is pinned back.' },
    wcdm: { name: 'Wide Covering Defensive Midfielder', abbr: 'WCDM', groups: ['DM'], press: 1, coversFlank: true, resp: [['flank', 'track', 'C', 'a'], ['cm', 'screen', 'C']], tags: ['Covers Flanks'], pi: ['Defend Channels'], attrs: ['Marking', 'Tackling', 'Anticipation', 'Decisions', 'Positioning', 'Teamwork', 'Work Rate', 'Stamina'], desc: 'Leaves the centre to track attackers in the wide channels.' },

    cm:   { name: 'Central Midfielder', abbr: 'CM', groups: ['CM'], press: 1, resp: [['cm', 'press', 'C'], ['cm', 'screen', 'C']], tags: [], pi: [], attrs: ['Tackling', 'Decisions', 'Teamwork', 'Work Rate'], desc: 'Patrols the centre, supports the press and intercepts passes.' },
    pcm:  { name: 'Pressing Central Midfielder', abbr: 'PCM', groups: ['CM'], press: 2, drop: -0.5, risk: 1, resp: [['cm', 'press', 'P']], tags: ['Moves Up', 'Assertive'], pi: ['Trigger Press More Often'], attrs: ['Tackling', 'Anticipation', 'Decisions', 'Teamwork', 'Work Rate', 'Stamina', 'Aggression'], desc: 'Leaves the midfield line to press high and force mistakes.' },
    scm:  { name: 'Screening Central Midfielder', abbr: 'SCM', groups: ['CM'], press: 0, drop: 0.25, resp: [['cm', 'screen', 'P']], tags: ['Holds Position', 'Cautious'], pi: ['Trigger Press Less Often'], attrs: ['Marking', 'Tackling', 'Decisions', 'Positioning', 'Concentration'], desc: 'Holds a disciplined central station and blocks passing lanes.' },
    wccm: { name: 'Wide Covering Central Midfielder', abbr: 'WCCM', groups: ['CM'], press: 1, coversFlank: true, resp: [['flank', 'track', 'C', 'a'], ['cm', 'screen', 'C']], tags: ['Covers Flanks'], pi: ['Defend Channels'], attrs: ['Marking', 'Tackling', 'Decisions', 'Teamwork', 'Work Rate', 'Stamina', 'Agility'], desc: 'Shifts across to help the wide defender and protect the flank.' },

    wm:   { name: 'Wide Midfielder', abbr: 'WM', groups: ['WM'], press: 1, resp: [['flank', 'track', 'P'], ['flank', 'press', 'C']], tags: [], pi: [], attrs: ['Decisions', 'Teamwork', 'Work Rate', 'Acceleration'], desc: 'Balances stopping attacks down the flank with staying ready to counter.' },
    twm:  { name: 'Tracking Wide Midfielder', abbr: 'TWM', groups: ['WM'], press: 1, drop: 1, stamina: 1, resp: [['flank', 'track', 'P'], ['flank', 'press', 'C']], tags: ['Tracks Back', 'Supports Defence'], pi: [], attrs: ['Anticipation', 'Decisions', 'Teamwork', 'Work Rate', 'Acceleration', 'Stamina', 'Aggression'], desc: 'Drops deep to help the back line, tucking in as an extra defender.' },
    wowm: { name: 'Wide Outlet Wide Midfielder', abbr: 'WOWM', groups: ['WM'], press: 0, drop: -0.5, outlet: true, resp: [['flank', 'outlet', 'P']], tags: ['Stays High', 'Counter-Attacks'], pi: [], attrs: ['Off The Ball', 'Anticipation', 'Decisions', 'Teamwork', 'Pace', 'Concentration'], desc: 'Does not drop back to help the full-back; stays as a counter-attacking outlet.' },

    w:    { name: 'Winger', abbr: 'W', groups: ['W'], press: 1, resp: [['flank', 'press', 'C'], ['flank', 'track', 'C']], tags: [], pi: [], attrs: ['Anticipation', 'Decisions', 'Teamwork', 'Work Rate', 'Acceleration'], desc: 'Switches between pressing high and dropping to shield the full-back.' },
    tw:   { name: 'Tracking Winger', abbr: 'TW', groups: ['W'], press: 1, drop: 1.5, stamina: 1, resp: [['flank', 'track', 'P'], ['flank', 'press', 'C']], tags: ['Tracks Back', 'Supports Defence'], pi: [], attrs: ['Anticipation', 'Decisions', 'Teamwork', 'Work Rate', 'Acceleration', 'Stamina', 'Aggression'], desc: 'Tracks the opposing full-back, sometimes tucking in to make a back five.' },
    wow:  { name: 'Wide Outlet Winger', abbr: 'WOW', groups: ['W'], press: 0, outlet: true, resp: [['flank', 'outlet', 'P']], tags: ['Stays High', 'Counter-Attacks'], pi: [], attrs: ['Off The Ball', 'Anticipation', 'Decisions', 'Teamwork', 'Pace', 'Concentration'], desc: 'Stays high and wide, ready to break the moment the ball is won.' },
    iow:  { name: 'Inside Outlet Winger', abbr: 'IOW', groups: ['W'], press: 0, outlet: true, resp: [['ca', 'outlet', 'P']], tags: ['Stays High', 'Counter-Attacks'], pi: [], attrs: ['Off The Ball', 'Anticipation', 'Decisions', 'Teamwork', 'Balance', 'Concentration'], desc: 'Stays high in the inside channel to lead counters, leaving the full-back alone.' },

    am:   { name: 'Attacking Midfielder', abbr: 'AM', groups: ['AM'], press: 1, resp: [['ca', 'press', 'C'], ['cm', 'screen', 'C']], tags: [], pi: [], attrs: ['Anticipation', 'Decisions', 'Work Rate'], desc: 'Protects the central corridor and blocks passes into the opposing holding midfielders.' },
    tam:  { name: 'Tracking Attacking Midfielder', abbr: 'TAM', groups: ['AM'], press: 1, drop: 1, stamina: 1, resp: [['cm', 'screen', 'P'], ['cm', 'press', 'C']], tags: ['Tracks Back', 'Supports Defence'], pi: [], attrs: ['Anticipation', 'Decisions', 'Teamwork', 'Work Rate', 'Stamina', 'Aggression'], desc: 'Drops into a deeper block to close gaps behind the midfield line.' },
    coam: { name: 'Central Outlet Attacking Midfielder', abbr: 'COAM', groups: ['AM'], press: 0, outlet: true, resp: [['ca', 'outlet', 'P']], tags: ['Stays High', 'Counter-Attacks'], pi: [], attrs: ['Off The Ball', 'Anticipation', 'Decisions', 'Teamwork', 'Balance', 'Concentration'], desc: 'Stays advanced in the centre as the pivot for counters.' },
    soam: { name: 'Splitting Outlet Attacking Midfielder', abbr: 'SOAM', groups: ['AM'], press: 0, outlet: true, resp: [['ca', 'outlet', 'P'], ['flank', 'outlet', 'C']], tags: ['Stays High', 'Counter-Attacks'], pi: [], attrs: ['Off The Ball', 'Anticipation', 'Decisions', 'Teamwork', 'Pace', 'Concentration'], desc: 'Stays high and splits wide as an outlet straight after a turnover.' },

    cf:   { name: 'Centre Forward', abbr: 'CF', groups: ['ST'], press: 1.5, resp: [['ca', 'press', 'P']], tags: [], pi: [], attrs: ['Anticipation', 'Decisions', 'Work Rate'], desc: 'Leads the press on the back line and blocks passes through the middle.' },
    cocf: { name: 'Central Outlet Centre Forward', abbr: 'COCF', groups: ['ST'], press: 0, outlet: true, resp: [['ca', 'outlet', 'P']], tags: ['Stays High', 'Counter-Attacks'], pi: [], attrs: ['Off The Ball', 'Anticipation', 'Decisions', 'Teamwork', 'Balance', 'Concentration'], desc: 'Stays up front as the central reference for counter-attacks.' },
    socf: { name: 'Splitting Outlet Centre Forward', abbr: 'SOCF', groups: ['ST'], press: 0, outlet: true, resp: [['ca', 'outlet', 'P'], ['flank', 'outlet', 'C']], tags: ['Stays High', 'Counter-Attacks'], pi: [], attrs: ['Off The Ball', 'Anticipation', 'Decisions', 'Teamwork', 'Pace', 'Concentration'], desc: 'Stays high and drifts into the channels to threaten on the break.' },
    tcf:  { name: 'Tracking Centre Forward', abbr: 'TCF', groups: ['ST'], press: 1, drop: 1, stamina: 1, resp: [['ca', 'press', 'P'], ['cm', 'screen', 'C', 'a']], tags: ['Tracks Back', 'Supports Defence'], pi: [], attrs: ['Anticipation', 'Decisions', 'Teamwork', 'Work Rate', 'Stamina', 'Aggression'], desc: 'Drops back when the opponent builds up to cover the midfield line.' },
  };

  var MENTALITIES = ['Very Defensive', 'Defensive', 'Cautious', 'Balanced', 'Positive', 'Attacking', 'Very Attacking'];

  /* Team instructions as grouped on the FM26/FM27 Team Instructions screen.
   * third: which pitch third the group belongs to (0 own third .. 2 final third, null = overview).
   * risk: per option [high, low] points. stam: stamina per option. */
  var INSTRUCTIONS = {
    ip: [
      { group: 'Overview', third: null, items: [
        { id: 'passing', name: 'Passing Directness', options: ['Much Shorter', 'Shorter', 'Balanced', 'More Direct', 'Much More Direct'], def: 2, risk: [[0, 2], [0, 1], [0, 0], [1, 0], [2, 0]], hint: 'Shorter keeps the ball but needs support near the ball carrier. Direct moves it forward fast but gives it away more.' },
        { id: 'tempo', name: 'Tempo', options: ['Lower', 'Standard', 'Higher'], def: 1, risk: [[0, 1], [0, 0], [1, 0]], stam: [-1, 0, 1], hint: 'Higher tempo forces quicker decisions and costs stamina.' },
        { id: 'width', name: 'Attacking Width', options: ['Much Narrower', 'Narrower', 'Standard', 'Wider', 'Much Wider'], def: 2, risk: [[0, 1], [0, 0], [0, 0], [0, 0], [1, 0]], hint: 'Wider stretches the opponent but spaces your own players out.' },
        { id: 'transition', name: 'Attacking Transition', options: ['Counter-Attack', 'Standard', 'Patient Build-Up'], def: 1, risk: [[1, 0], [0, 0], [0, 1]], hint: 'What the team does in the seconds after winning the ball.' },
        { id: 'freedom', name: 'Creative Freedom', options: ['More Disciplined', 'Balanced', 'More Expressive'], def: 1, risk: [[0, 1], [0, 0], [1, 0]], hint: 'Expressive needs players with flair, decisions and technique.' },
        { id: 'timewasting', name: 'Time Wasting', options: ['Less Often', 'Standard', 'More Often'], def: 1, risk: [[0, 0], [0, 0], [0, 1]], hint: 'Mainly for protecting a late lead.' },
        { id: 'setpieces', name: 'Play for Set Pieces', options: ['Keep Ball in Play', 'Standard'], def: 1, risk: [[0, 0], [0, 0]] },
      ] },
      { group: 'Build-Up', third: 0, items: [
        { id: 'buildup', name: 'Build-Up Strategy', options: ['Play Through Press', 'Mixed', 'Direct'], def: 1, risk: [[2, 0], [0, 0], [0, 1]], hint: 'Playing through the press needs composed defenders and a ball-playing keeper.' },
        { id: 'goalkicks', name: 'Goal Kicks', options: ['Short', 'Mixed', 'Long'], def: 1, risk: [[1, 0], [0, 0], [0, 1]] },
        { id: 'gkspeed', name: 'GK Distribution Speed', options: ['Slower', 'Balanced', 'Faster'], def: 1, risk: [[0, 1], [0, 0], [1, 0]] },
        { id: 'gktarget', name: 'GK Distribution Target', options: ['Any', 'Centre-Backs', 'Full-Backs', 'Midfielders', 'Forwards'], def: 0, risk: [[0, 0], [1, 0], [0, 0], [1, 0], [0, 1]] },
      ] },
      { group: 'Progression', third: 1, items: [
        { id: 'runs', name: 'Supporting Runs', options: ['Balanced', 'One Flank', 'Both Flanks'], def: 0, risk: [[0, 0], [0, 0], [1, 0]], hint: 'Asks wide defenders to support attacks down the flanks. It needs players on that flank whose movements combine.' },
        { id: 'through', name: 'Progress Through', options: ['Left', 'Balanced', 'Right'], def: 1, risk: [[0, 0], [0, 0], [0, 0]], hint: 'Focuses build-up down one side. That side needs a partnership that can break through.' },
        { id: 'reception', name: 'Pass Reception', options: ['Balanced', 'Pass to Feet', 'Pass into Space'], def: 0, risk: [[0, 0], [0, 1], [1, 0]], hint: 'Into space suits runners; to feet suits a possession game.' },
        { id: 'dribbling', name: 'Dribbling', options: ['Reduced', 'Balanced', 'Encouraged'], def: 1, risk: [[0, 1], [0, 0], [1, 0]] },
      ] },
      { group: 'Final Third', third: 2, items: [
        { id: 'patience', name: 'Patience', options: ['Work Ball Into Box', 'Balanced', 'Less Often'], def: 1, risk: [[0, 1], [0, 0], [1, 0]], hint: 'Working the ball into the box waits for a clear chance; less patience shoots and crosses earlier.' },
        { id: 'shots', name: 'Shots from Distance', options: ['Reduced', 'Balanced', 'Encouraged'], def: 1, risk: [[0, 1], [0, 0], [1, 0]] },
        { id: 'crossing', name: 'Crossing Style', options: ['Low Crosses', 'Balanced', 'High Crosses'], def: 1, risk: [[0, 0], [0, 0], [1, 0]] },
      ] },
    ],
    oop: [
      { group: 'Overview', third: null, items: [
        { id: 'loe', name: 'Line of Engagement', options: ['Low Block', 'Mid Block', 'High Press'], def: 1, risk: [[0, 1], [0, 0], [2, 0]], stam: [-1, 0, 2], hint: 'Where the team starts to engage. It should agree with the defensive line.' },
        { id: 'dline', name: 'Defensive Line', options: ['Deeper', 'Standard', 'Higher', 'Much Higher'], def: 1, risk: [[0, 1], [0, 0], [1, 0], [2, 0]] },
        { id: 'dlbehaviour', name: 'Defensive Line Behaviour', options: ['Balanced', 'Step Up', 'Offside Trap'], def: 0, risk: [[0, 0], [1, 0], [2, 0]] },
        { id: 'trigger', name: 'Trigger Press', options: ['Less Often', 'Balanced', 'More Often'], def: 1, risk: [[0, 1], [0, 0], [1, 0]], stam: [-1, 0, 1] },
        { id: 'dtransition', name: 'Defensive Transition', options: ['Regroup', 'Standard', 'Counter-Press'], def: 1, risk: [[0, 1], [0, 0], [1, 0]], stam: [-1, 0, 2], hint: 'What the team does in the seconds after losing the ball.' },
        { id: 'tackling', name: 'Tackling', options: ['Ease Off', 'Standard', 'Aggressive'], def: 1, risk: [[0, 1], [0, 0], [1, 0]], hint: 'Aggressive wins more ball but gives away more fouls and cards.' },
      ] },
      { group: 'High Press', third: 2, items: [
        { id: 'pressTrap', name: 'Pressing Trap', options: ['Balanced', 'Active'], def: 0, risk: [[0, 0], [1, 0]], hint: 'Shared with the Mid Block. Sets traps to win the ball in chosen areas.' },
        { id: 'preventShort', name: 'Prevent Short GK Distribution', options: ['No', 'Yes'], def: 0, risk: [[0, 0], [1, 0]], stam: [0, 1] },
      ] },
      { group: 'Mid Block', third: 1, items: [
        { id: 'crossEngage', name: 'Cross Engagement', options: ['Hold Position', 'Balanced', 'Contest'], def: 1, risk: [[0, 0], [0, 0], [1, 0]], hint: 'Shared with the Low Block. Contest closes down crossers; Hold Position protects the box.' },
      ] },
      { group: 'Low Block', third: 0, items: [] },
    ],
  };

  /* FM27 player instructions for attacking the box (new in FM27). M, AM and ST rows only. */
  var BOX_PI = {
    run: { name: 'Attacking the Box', options: ['Default', 'Arrive Late', 'Attack Defensive Line'] },
    target: { name: 'Box Target', options: ['Default', 'Near Post', 'Centre', 'Far Post'] },
  };

  /* Templates modelled on FM27's "Choose a Tactical Style" presets. Intensity, complexity and
   * default mentality follow the in-game style panel as quoted by FM27 guides; formations,
   * roles and instruction values are this tool's reconstruction. */
  var STYLES = [
    { id: 'clean', name: 'Clean Slate', intensity: '—', complexity: '—', mentality: 3, ip: '4-4-2', oop: '4-4-2', ipRoles: null, oopRoles: null, set: {} },
    { id: 'control', name: 'Control Possession', intensity: 'High', complexity: 'Average', mentality: 4, ip: '4-3-3 DM Wide', oop: '4-1-4-1 DM Wide',
      ipRoles: ['bgk', 'iwb', 'bpcb', 'cb', 'wb', 'dlp', 'mp', 'am', 'w', 'iw', 'cf'], oopRoles: ['sk', 'fb', 'cb', 'ccb', 'fb', 'sdm', 'wm', 'cm', 'pcm', 'wm', 'cf'],
      set: { passing: 1, tempo: 0, transition: 2, buildup: 0, goalkicks: 0, reception: 1, patience: 0, freedom: 2, loe: 1, dline: 2, dtransition: 2 } },
    { id: 'gegenpress', name: 'Gegenpress', intensity: 'Very High', complexity: 'High', mentality: 3, ip: '4-3-3 DM Wide', oop: '4-3-3 DM Wide',
      ipRoles: ['bgk', 'wb', 'bpcb', 'cb', 'fb', 'dm', 'cm', 'wcm', 'if', 'w', 'cf'], oopRoles: ['sk', 'fb', 'cb', 'scb', 'pfb', 'dm', 'pcm', 'cm', 'w', 'w', 'cf'],
      set: { passing: 3, tempo: 2, transition: 0, reception: 2, loe: 2, dline: 2, trigger: 2, dtransition: 2, tackling: 2, preventShort: 1 } },
    { id: 'tikitaka', name: 'Tiki-Taka', intensity: 'High', complexity: 'High', mentality: 4, ip: '4-3-3 DM Wide', oop: '4-1-4-1 DM Wide',
      ipRoles: ['bgk', 'ifb', 'bpcb', 'bpcb', 'wb', 'dlp', 'mp', 'ap', 'w', 'if', 'f9'], oopRoles: ['sk', 'fb', 'cb', 'cb', 'fb', 'dm', 'wm', 'pcm', 'cm', 'wm', 'cf'],
      set: { passing: 0, width: 1, transition: 2, buildup: 0, goalkicks: 0, reception: 1, patience: 0, freedom: 2, loe: 2, dline: 2, dtransition: 2 } },
    { id: 'verticaltiki', name: 'Vertical Tiki-Taka', intensity: 'High', complexity: 'High', mentality: 3, ip: '4-1-2-3 DM AM Narrow', oop: '4-1-2-3 DM AM Narrow',
      ipRoles: ['bgk', 'wb', 'bpcb', 'cb', 'wb', 'dlp', 'chm', 'chm', 'ap', 'am', 'cf'], oopRoles: ['sk', 'fb', 'cb', 'cb', 'fb', 'dm', 'pcm', 'cm', 'am', 'am', 'cf'],
      set: { passing: 1, tempo: 2, width: 1, buildup: 0, reception: 2, loe: 1, dline: 2, dtransition: 2 } },
    { id: 'wingplay', name: 'Wing Play', intensity: 'High', complexity: 'Low', mentality: 3, ip: '4-2-4 DM Wide', oop: '4-2-2-2 DM Wide',
      ipRoles: ['gk', 'wb', 'cb', 'cb', 'wb', 'dm', 'bbm', 'w', 'w', 'tf', 'cf'], oopRoles: ['gk', 'fb', 'cb', 'cb', 'fb', 'dm', 'dm', 'twm', 'twm', 'cf', 'cf'],
      set: { width: 4, runs: 2, crossing: 2, passing: 3, loe: 1 } },
    { id: 'routeone', name: 'Route One', intensity: 'High', complexity: 'Low', mentality: 3, ip: '4-4-2', oop: '4-4-2',
      ipRoles: ['nngk', 'fb', 'nncb', 'nncb', 'fb', 'wm', 'cm', 'cm', 'wm', 'tf', 'po'], oopRoles: ['gk', 'fb', 'cb', 'cb', 'fb', 'wm', 'cm', 'cm', 'wm', 'cf', 'cf'],
      set: { passing: 4, tempo: 2, buildup: 2, goalkicks: 2, gktarget: 4, reception: 2, crossing: 2, loe: 1, dline: 0 } },
    { id: 'fluidcounter', name: 'Fluid Counter-Attack', intensity: 'High', complexity: 'Average', mentality: 2, ip: '4-2-3-1 DM Wide', oop: '4-4-1-1 2 DM',
      ipRoles: ['gk', 'fb', 'cb', 'cb', 'wb', 'dlp', 'bbm', 'if', 'ap', 'w', 'chf'], oopRoles: ['gk', 'fb', 'cb', 'cb', 'fb', 'sdm', 'dm', 'twm', 'twm', 'am', 'cocf'],
      set: { passing: 3, transition: 0, reception: 2, dribbling: 2, loe: 0, dline: 0, dtransition: 0 } },
    { id: 'directcounter', name: 'Direct Counter-Attack', intensity: 'High', complexity: 'Low', mentality: 2, ip: '4-4-2', oop: '4-4-2',
      ipRoles: ['gk', 'fb', 'cb', 'cb', 'fb', 'w', 'cm', 'cm', 'w', 'chf', 'po'], oopRoles: ['gk', 'hfb', 'ccb', 'cb', 'hfb', 'twm', 'scm', 'cm', 'twm', 'socf', 'cocf'],
      set: { passing: 4, tempo: 2, transition: 0, reception: 2, buildup: 2, loe: 0, dline: 0, dtransition: 0 } },
    { id: 'catenaccio', name: 'Catenaccio', intensity: 'Medium', complexity: 'Average', mentality: 1, ip: '3-5-2 WB', oop: '5-3-2 WB',
      ipRoles: ['gk', 'cb', 'cb', 'cb', 'wb', 'dm', 'cm', 'ap', 'wb', 'dlf', 'po'], oopRoles: ['lhk', 'ccb', 'ccb', 'cb', 'hwb', 'hwb', 'cm', 'scm', 'cm', 'cf', 'cocf'],
      set: { passing: 3, transition: 0, loe: 0, dline: 0, dtransition: 0 } },
    { id: 'parkbus', name: 'Park the Bus', intensity: 'Low', complexity: 'Average', mentality: 1, ip: '5-4-1', oop: '5-4-1',
      ipRoles: ['nngk', 'fb', 'nncb', 'nncb', 'nncb', 'fb', 'wm', 'cm', 'cm', 'wm', 'tf'], oopRoles: ['lhk', 'hfb', 'ccb', 'ccb', 'ccb', 'hfb', 'twm', 'scm', 'scm', 'twm', 'tcf'],
      set: { passing: 4, timewasting: 2, buildup: 2, goalkicks: 2, loe: 0, dline: 0, dtransition: 0, crossEngage: 0 } },
  ];

  var STRENGTH = ['Much worse than opponent', 'Worse than opponent', 'About the same', 'Better than opponent', 'Much better than opponent'];

  root.TR_DATA = { SLOTS: SLOTS, ROW_NAMES: ROW_NAMES, FORMATIONS: FORMATIONS, IP_ROLES: IP_ROLES, OOP_ROLES: OOP_ROLES, MENTALITIES: MENTALITIES, INSTRUCTIONS: INSTRUCTIONS, BOX_PI: BOX_PI, STYLES: STYLES, STRENGTH: STRENGTH };
})(typeof window !== 'undefined' ? window : globalThis);
