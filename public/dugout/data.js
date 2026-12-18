/* The Dugout — data. Club names are used only to identify teams inside the simulation.
   Badges are generated shields from club colours; no real crests are bundled. */
(function () {
  // Formation coordinates mirror src/data/formations.ts so the board hand-off lines up.
  const line = (count, y, spread = 0.76) => Array.from({ length: count }, (_, i) => ({ x: 0.5 + (i - (count - 1) / 2) * (spread / Math.max(count - 1, 1)), y }));
  const FORMATIONS = {
    '4-3-3': [{ x: 0.5, y: 0.9 }, ...line(4, 0.73), ...line(3, 0.52, 0.52), ...line(3, 0.26, 0.58)],
    '4-2-3-1': [{ x: 0.5, y: 0.9 }, ...line(4, 0.73), ...line(2, 0.58, 0.34), ...line(3, 0.4, 0.58), { x: 0.5, y: 0.22 }],
    '4-4-2': [{ x: 0.5, y: 0.9 }, ...line(4, 0.72), ...line(4, 0.49), ...line(2, 0.25, 0.76 / 3)],
    '4-1-4-1': [{ x: 0.5, y: 0.9 }, ...line(4, 0.72), { x: 0.5, y: 0.59 }, ...line(4, 0.42), { x: 0.5, y: 0.22 }],
    '3-4-3': [{ x: 0.5, y: 0.9 }, ...line(3, 0.72, 0.5), ...line(4, 0.5), ...line(3, 0.25, 0.58)],
    '3-5-2': [{ x: 0.5, y: 0.9 }, ...line(3, 0.72, 0.5), ...line(5, 0.5), ...line(2, 0.24, 0.3)],
    '3-4-2-1': [{ x: 0.5, y: 0.9 }, ...line(3, 0.72, 0.5), ...line(4, 0.51), ...line(2, 0.35, 0.28), { x: 0.5, y: 0.2 }],
    '5-3-2': [{ x: 0.5, y: 0.9 }, ...line(5, 0.72), ...line(3, 0.5, 0.5), ...line(2, 0.24, 0.3)],
    '4-2-2-2': [{ x: 0.5, y: 0.9 }, ...line(4, 0.73), ...line(2, 0.57, 0.34), ...line(2, 0.39, 0.38), ...line(2, 0.23, 0.3)],
  };

  // Philosophy = the manager's "position". Each club has a squad profile that suits one.
  const PHILOSOPHIES = {
    possession: { name: 'Possession', short: 'POS', desc: 'Control the ball, control the game.', likes: ['4-3-3', '4-1-4-1', '3-4-2-1'] },
    press: { name: 'High press', short: 'PRS', desc: 'Win it back in seconds, high and fast.', likes: ['4-3-3', '4-2-3-1', '3-4-3'] },
    counter: { name: 'Counter-attack', short: 'CTR', desc: 'Sit compact, break with pace.', likes: ['4-2-3-1', '4-4-2', '3-5-2'] },
    direct: { name: 'Direct', short: 'DIR', desc: 'Win the second ball, hit the box.', likes: ['4-4-2', '4-2-2-2', '3-5-2'] },
    defensive: { name: 'Low block', short: 'BLK', desc: 'Clean sheets win titles.', likes: ['5-3-2', '4-1-4-1', '4-4-2'] },
  };

  // Background = the manager's origin story; replaces "preferred foot".
  const BACKGROUNDS = {
    legend: { name: 'Former star', desc: 'Big name, big doors. Boards expect quick results.', rep: 50, trust: -8, learn: 0.6 },
    journeyman: { name: 'Journeyman pro', desc: 'Knows every dressing room. Steady and trusted.', rep: 44, trust: 6, learn: 0.9 },
    academy: { name: 'Academy coach', desc: 'Develops players. Clubs improve under you.', rep: 40, trust: 4, learn: 1.0, develop: 1 },
    analyst: { name: 'Laptop analyst', desc: 'Never played. Learns fastest, tactics edge.', rep: 38, trust: 0, learn: 1.35, edge: 1 },
  };

  // lo/hi = strength band of the league (bottom club → champion). up/down = linked tiers.
  const LEAGUES = {
    ENG1: { name: 'Premier League', c: 'ENG', size: 20, games: 38, lo: 64, hi: 92, top: true, down: 'ENG2' },
    ENG2: { name: 'Championship', c: 'ENG', size: 24, games: 46, lo: 52, hi: 70, up: 'ENG1', down: 'ENG3' },
    ENG3: { name: 'League One', c: 'ENG', size: 24, games: 46, lo: 41, hi: 57, up: 'ENG2' },
    ESP1: { name: 'La Liga', c: 'ESP', size: 20, games: 38, lo: 61, hi: 93, top: true, down: 'ESP2' },
    ESP2: { name: 'Segunda División', c: 'ESP', size: 22, games: 42, lo: 49, hi: 64, up: 'ESP1' },
    ITA1: { name: 'Serie A', c: 'ITA', size: 20, games: 38, lo: 61, hi: 89, top: true, down: 'ITA2' },
    ITA2: { name: 'Serie B', c: 'ITA', size: 20, games: 38, lo: 48, hi: 63, up: 'ITA1' },
    GER1: { name: 'Bundesliga', c: 'GER', size: 18, games: 34, lo: 61, hi: 91, top: true, down: 'GER2' },
    GER2: { name: '2. Bundesliga', c: 'GER', size: 18, games: 34, lo: 50, hi: 65, up: 'GER1' },
    FRA1: { name: 'Ligue 1', c: 'FRA', size: 18, games: 34, lo: 57, hi: 90, top: true, down: 'FRA2' },
    FRA2: { name: 'Ligue 2', c: 'FRA', size: 18, games: 34, lo: 46, hi: 61, up: 'FRA1' },
    POR1: { name: 'Liga Portugal', c: 'POR', size: 18, games: 34, lo: 50, hi: 83, cont: true },
    NED1: { name: 'Eredivisie', c: 'NED', size: 18, games: 34, lo: 50, hi: 81, cont: true },
    TUR1: { name: 'Süper Lig', c: 'TUR', size: 19, games: 38, lo: 52, hi: 79, cont: true },
    SCO1: { name: 'Scottish Premiership', c: 'SCO', size: 12, games: 38, lo: 45, hi: 77, cont: true },
    BEL1: { name: 'Pro League', c: 'BEL', size: 16, games: 30, lo: 50, hi: 75, cont: true },
    GRE1: { name: 'Super League', c: 'GRE', size: 14, games: 30, lo: 48, hi: 74, cont: true },
    USA1: { name: 'MLS', c: 'USA', size: 30, games: 34, lo: 52, hi: 72 },
    BRA1: { name: 'Série A', c: 'BRA', size: 20, games: 38, lo: 58, hi: 80, cont: true },
    ARG1: { name: 'Liga Profesional', c: 'ARG', size: 30, games: 27, lo: 55, hi: 78, cont: true },
    MEX1: { name: 'Liga MX', c: 'MEX', size: 18, games: 34, lo: 55, hi: 74 },
    KSA1: { name: 'Saudi Pro League', c: 'KSA', size: 18, games: 34, lo: 50, hi: 80 },
    JPN1: { name: 'J1 League', c: 'JPN', size: 20, games: 38, lo: 50, hi: 70 },
  };

  // [name, short, league, quality, primary, secondary, profile]
  const C = [
    ['Manchester City', 'MCI', 'ENG1', 91, '#6cabdd', '#1c2c5b', 'possession'], ['Arsenal', 'ARS', 'ENG1', 89, '#ef0107', '#ffffff', 'possession'], ['Liverpool', 'LIV', 'ENG1', 89, '#c8102e', '#f6eb61', 'press'],
    ['Chelsea', 'CHE', 'ENG1', 85, '#034694', '#ffffff', 'possession'], ['Manchester United', 'MUN', 'ENG1', 83, '#da291c', '#fbe122', 'counter'], ['Tottenham', 'TOT', 'ENG1', 82, '#ffffff', '#132257', 'press'],
    ['Newcastle', 'NEW', 'ENG1', 82, '#241f20', '#ffffff', 'press'], ['Aston Villa', 'AVL', 'ENG1', 81, '#670e36', '#95bfe5', 'counter'], ['Brighton', 'BHA', 'ENG1', 77, '#0057b8', '#ffffff', 'possession'],
    ['West Ham', 'WHU', 'ENG1', 75, '#7a263a', '#1bb1e7', 'counter'], ['Crystal Palace', 'CRY', 'ENG1', 75, '#1b458f', '#c4122e', 'counter'], ['Everton', 'EVE', 'ENG1', 72, '#003399', '#ffffff', 'defensive'],
    ['Fulham', 'FUL', 'ENG1', 74, '#ffffff', '#000000', 'possession'], ['Brentford', 'BRE', 'ENG1', 73, '#e30613', '#ffffff', 'direct'], ['Wolves', 'WOL', 'ENG1', 71, '#fdb913', '#231f20', 'counter'],
    ['Nottingham Forest', 'NFO', 'ENG1', 74, '#dd0000', '#ffffff', 'counter'], ['Bournemouth', 'BOU', 'ENG1', 73, '#da291c', '#000000', 'press'], ['Burnley', 'BUR', 'ENG1', 66, '#6c1d45', '#99d6ea', 'defensive'],
    ['Leeds United', 'LEE', 'ENG2', 70, '#ffffff', '#1d428a', 'press'], ['Sunderland', 'SUN', 'ENG2', 68, '#eb172b', '#ffffff', 'counter'], ['Leicester City', 'LEI', 'ENG2', 69, '#003090', '#fdbe11', 'possession'],
    ['Sheffield United', 'SHU', 'ENG2', 65, '#ee2737', '#000000', 'direct'], ['Middlesbrough', 'MID', 'ENG2', 64, '#e11b22', '#ffffff', 'possession'], ['West Brom', 'WBA', 'ENG2', 63, '#122f67', '#ffffff', 'defensive'],
    ['Norwich City', 'NOR', 'ENG2', 62, '#fff200', '#00a650', 'possession'], ['Stoke City', 'STK', 'ENG2', 58, '#e03a3e', '#ffffff', 'direct'], ['Preston', 'PNE', 'ENG2', 57, '#ffffff', '#002f5f', 'direct'],
    ['Bristol City', 'BRC', 'ENG2', 59, '#e21b23', '#ffffff', 'counter'], ['Swansea City', 'SWA', 'ENG2', 58, '#ffffff', '#000000', 'possession'], ['Derby County', 'DER', 'ENG2', 56, '#ffffff', '#000000', 'direct'],
    ['Wrexham', 'WRX', 'ENG2', 60, '#e21b23', '#ffffff', 'direct'], ['Coventry City', 'COV', 'ENG2', 62, '#7cc4ec', '#ffffff', 'press'], ['Millwall', 'MIL', 'ENG2', 57, '#001d5e', '#ffffff', 'direct'],
    ['Bolton', 'BOL', 'ENG3', 54, '#ffffff', '#1a2a5a', 'counter'], ['Barnsley', 'BAR', 'ENG3', 50, '#e30613', '#ffffff', 'direct'], ['Wigan Athletic', 'WIG', 'ENG3', 49, '#1d59af', '#ffffff', 'counter'],
    ['Charlton', 'CHA', 'ENG3', 51, '#d4021d', '#ffffff', 'direct'], ['Reading', 'REA', 'ENG3', 48, '#004494', '#ffffff', 'possession'], ['Huddersfield', 'HUD', 'ENG3', 52, '#0e63ad', '#ffffff', 'press'],
    ['Blackpool', 'BLP', 'ENG3', 47, '#f68712', '#ffffff', 'direct'], ['Peterborough', 'PET', 'ENG3', 46, '#005090', '#ffffff', 'press'], ['Lincoln City', 'LIN', 'ENG3', 45, '#e20613', '#000000', 'defensive'],
    ['Real Madrid', 'RMA', 'ESP1', 93, '#ffffff', '#febe10', 'counter'], ['Barcelona', 'BAR', 'ESP1', 91, '#a50044', '#004d98', 'possession'], ['Atlético Madrid', 'ATM', 'ESP1', 86, '#cb3524', '#ffffff', 'defensive'],
    ['Athletic Club', 'ATH', 'ESP1', 80, '#ee2523', '#ffffff', 'press'], ['Real Sociedad', 'RSO', 'ESP1', 78, '#0067b1', '#ffffff', 'possession'], ['Villarreal', 'VIL', 'ESP1', 79, '#ffe667', '#005187', 'possession'],
    ['Real Betis', 'BET', 'ESP1', 78, '#00954c', '#ffffff', 'possession'], ['Sevilla', 'SEV', 'ESP1', 74, '#ffffff', '#d4001f', 'counter'], ['Valencia', 'VAL', 'ESP1', 72, '#ffffff', '#ee3524', 'counter'],
    ['Girona', 'GIR', 'ESP1', 73, '#cd2534', '#ffffff', 'possession'], ['Osasuna', 'OSA', 'ESP1', 68, '#d91a21', '#0a346f', 'direct'], ['Getafe', 'GET', 'ESP1', 65, '#005999', '#ffffff', 'defensive'],
    ['Real Zaragoza', 'ZAR', 'ESP2', 56, '#ffffff', '#1b4a96', 'direct'], ['Sporting Gijón', 'SPG', 'ESP2', 57, '#e2001a', '#ffffff', 'counter'], ['Racing Santander', 'RAC', 'ESP2', 58, '#ffffff', '#00843d', 'press'],
    ['Málaga', 'MAL', 'ESP2', 55, '#73b4e2', '#ffffff', 'counter'], ['Deportivo La Coruña', 'DEP', 'ESP2', 59, '#1f4ea1', '#ffffff', 'possession'],
    ['Inter', 'INT', 'ITA1', 88, '#010e80', '#000000', 'counter'], ['Napoli', 'NAP', 'ITA1', 85, '#12a0d7', '#ffffff', 'possession'], ['Juventus', 'JUV', 'ITA1', 85, '#ffffff', '#000000', 'defensive'],
    ['AC Milan', 'MIL', 'ITA1', 84, '#fb090b', '#000000', 'counter'], ['Atalanta', 'ATA', 'ITA1', 83, '#1e71b8', '#000000', 'press'], ['Roma', 'ROM', 'ITA1', 81, '#8e1f2f', '#f0bc42', 'defensive'],
    ['Lazio', 'LAZ', 'ITA1', 79, '#87d8f7', '#ffffff', 'possession'], ['Fiorentina', 'FIO', 'ITA1', 77, '#482e92', '#ffffff', 'possession'], ['Bologna', 'BOL', 'ITA1', 77, '#a21c26', '#1a2f48', 'press'],
    ['Torino', 'TOR', 'ITA1', 71, '#881f19', '#ffffff', 'direct'], ['Genoa', 'GEN', 'ITA1', 68, '#a50c2e', '#002f5f', 'defensive'], ['Como', 'COM', 'ITA1', 70, '#1d3d8f', '#ffffff', 'possession'],
    ['Sampdoria', 'SAM', 'ITA2', 58, '#1b5497', '#ffffff', 'counter'], ['Palermo', 'PAL', 'ITA2', 59, '#f5a0c5', '#000000', 'possession'], ['Bari', 'BAR', 'ITA2', 55, '#e30613', '#ffffff', 'direct'],
    ['Bayern Munich', 'FCB', 'GER1', 91, '#dc052d', '#ffffff', 'possession'], ['Bayer Leverkusen', 'B04', 'GER1', 85, '#e32221', '#000000', 'possession'], ['Borussia Dortmund', 'BVB', 'GER1', 84, '#fde100', '#000000', 'press'],
    ['RB Leipzig', 'RBL', 'GER1', 82, '#ffffff', '#dd0741', 'press'], ['Eintracht Frankfurt', 'SGE', 'GER1', 79, '#e1000f', '#000000', 'counter'], ['Stuttgart', 'VFB', 'GER1', 78, '#ffffff', '#e32219', 'press'],
    ['Freiburg', 'SCF', 'GER1', 74, '#e2001a', '#000000', 'defensive'], ['Wolfsburg', 'WOB', 'GER1', 72, '#65b32e', '#ffffff', 'counter'], ['Union Berlin', 'FCU', 'GER1', 70, '#eb1923', '#ffffff', 'defensive'],
    ['Borussia Mönchengladbach', 'BMG', 'GER1', 72, '#ffffff', '#000000', 'possession'], ['Werder Bremen', 'SVW', 'GER1', 71, '#1d9053', '#ffffff', 'counter'], ['St. Pauli', 'STP', 'GER1', 66, '#6a4e2c', '#ffffff', 'defensive'],
    ['Hamburger SV', 'HSV', 'GER2', 63, '#ffffff', '#0a3f86', 'possession'], ['Schalke 04', 'S04', 'GER2', 61, '#004d9d', '#ffffff', 'direct'], ['Hertha BSC', 'BSC', 'GER2', 60, '#005ca9', '#ffffff', 'counter'],
    ['Fortuna Düsseldorf', 'F95', 'GER2', 58, '#da251d', '#ffffff', 'direct'], ['Kaiserslautern', 'FCK', 'GER2', 57, '#e2001a', '#ffffff', 'direct'],
    ['Paris SG', 'PSG', 'FRA1', 90, '#004170', '#da291c', 'possession'], ['Marseille', 'OM', 'FRA1', 80, '#2faee0', '#ffffff', 'press'], ['Monaco', 'ASM', 'FRA1', 79, '#e2001a', '#ffffff', 'counter'],
    ['Lille', 'LIL', 'FRA1', 78, '#e01e13', '#20325f', 'counter'], ['Lyon', 'OL', 'FRA1', 77, '#ffffff', '#da0812', 'possession'], ['Nice', 'NIC', 'FRA1', 75, '#c8102e', '#000000', 'defensive'],
    ['Lens', 'RCL', 'FRA1', 76, '#ffd700', '#ec1c24', 'press'], ['Rennes', 'REN', 'FRA1', 72, '#e13327', '#000000', 'possession'], ['Strasbourg', 'RCS', 'FRA1', 71, '#009fe3', '#ffffff', 'counter'],
    ['Saint-Étienne', 'ASSE', 'FRA2', 58, '#00924a', '#ffffff', 'direct'], ['Bordeaux', 'FCGB', 'FRA2', 54, '#001b50', '#ffffff', 'counter'], ['Reims', 'SDR', 'FRA2', 57, '#e3001b', '#ffffff', 'press'],
    ['Benfica', 'SLB', 'POR1', 82, '#e83030', '#ffffff', 'possession'], ['Porto', 'FCP', 'POR1', 81, '#00428c', '#ffffff', 'press'], ['Sporting CP', 'SCP', 'POR1', 82, '#008057', '#ffffff', 'possession'],
    ['Braga', 'SCB', 'POR1', 74, '#e2231a', '#ffffff', 'counter'], ['Vitória SC', 'VSC', 'POR1', 67, '#ffffff', '#000000', 'direct'],
    ['PSV', 'PSV', 'NED1', 80, '#ed1c24', '#ffffff', 'possession'], ['Ajax', 'AJA', 'NED1', 78, '#ffffff', '#d2122e', 'possession'], ['Feyenoord', 'FEY', 'NED1', 79, '#ff0000', '#ffffff', 'press'],
    ['AZ Alkmaar', 'AZ', 'NED1', 72, '#db0021', '#ffffff', 'press'], ['Twente', 'TWE', 'NED1', 69, '#e20612', '#ffffff', 'counter'], ['Utrecht', 'UTR', 'NED1', 66, '#e2001a', '#ffffff', 'direct'],
    ['Galatasaray', 'GS', 'TUR1', 79, '#a90432', '#fdb912', 'counter'], ['Fenerbahçe', 'FB', 'TUR1', 78, '#163962', '#fff200', 'possession'], ['Beşiktaş', 'BJK', 'TUR1', 74, '#000000', '#ffffff', 'press'],
    ['Trabzonspor', 'TS', 'TUR1', 69, '#7a1e37', '#4ab3e5', 'direct'], ['Kocaelispor', 'KOC', 'TUR1', 56, '#00843d', '#000000', 'direct'],
    ['Celtic', 'CEL', 'SCO1', 76, '#018749', '#ffffff', 'possession'], ['Rangers', 'RAN', 'SCO1', 73, '#1b458f', '#ffffff', 'press'], ['Hearts', 'HEA', 'SCO1', 61, '#8c1d2b', '#ffffff', 'direct'],
    ['Aberdeen', 'ABE', 'SCO1', 60, '#e2231a', '#ffffff', 'counter'], ['Hibernian', 'HIB', 'SCO1', 58, '#00703c', '#ffffff', 'possession'],
    ['Club Brugge', 'CLB', 'BEL1', 75, '#0066b3', '#000000', 'press'], ['Anderlecht', 'AND', 'BEL1', 71, '#4f2d7f', '#ffffff', 'possession'], ['Genk', 'GNK', 'BEL1', 70, '#004a9e', '#ffffff', 'possession'],
    ['Standard Liège', 'STL', 'BEL1', 63, '#e2001a', '#ffffff', 'direct'], ['Union SG', 'USG', 'BEL1', 72, '#ffd100', '#003c86', 'counter'],
    ['Olympiacos', 'OLY', 'GRE1', 73, '#e2001a', '#ffffff', 'counter'], ['PAOK', 'PAO', 'GRE1', 71, '#000000', '#ffffff', 'press'], ['AEK Athens', 'AEK', 'GRE1', 71, '#ffd700', '#000000', 'counter'],
    ['Panathinaikos', 'PAN', 'GRE1', 69, '#007a33', '#ffffff', 'defensive'],
    ['Inter Miami', 'MIA', 'USA1', 70, '#f7b5cd', '#231f20', 'possession'], ['LA Galaxy', 'LAG', 'USA1', 67, '#00245d', '#ffd200', 'counter'], ['LAFC', 'LAF', 'USA1', 69, '#000000', '#c39e6d', 'press'],
    ['Columbus Crew', 'CLB', 'USA1', 67, '#fedd00', '#000000', 'possession'], ['Seattle Sounders', 'SEA', 'USA1', 64, '#5d9741', '#005595', 'counter'], ['Houston Dynamo', 'HOU', 'USA1', 58, '#ff6b00', '#101820', 'direct'],
    ['Flamengo', 'FLA', 'BRA1', 79, '#c4161c', '#000000', 'possession'], ['Palmeiras', 'PAL', 'BRA1', 79, '#006437', '#ffffff', 'counter'], ['São Paulo', 'SAO', 'BRA1', 72, '#ffffff', '#fe0000', 'possession'],
    ['Corinthians', 'COR', 'BRA1', 70, '#ffffff', '#000000', 'defensive'], ['Botafogo', 'BOT', 'BRA1', 74, '#000000', '#ffffff', 'press'], ['Grêmio', 'GRE', 'BRA1', 68, '#0d80bf', '#000000', 'counter'],
    ['River Plate', 'RIV', 'ARG1', 77, '#ffffff', '#eb192e', 'possession'], ['Boca Juniors', 'BOC', 'ARG1', 76, '#103f79', '#f3b229', 'counter'], ['Racing Club', 'RAC', 'ARG1', 71, '#6cace4', '#ffffff', 'press'],
    ['Independiente', 'IND', 'ARG1', 68, '#e2001a', '#ffffff', 'counter'], ["Newell's Old Boys", 'NOB', 'ARG1', 63, '#e2001a', '#000000', 'possession'], ['Estudiantes', 'EST', 'ARG1', 69, '#e2001a', '#ffffff', 'defensive'],
    ['Club América', 'AME', 'MEX1', 73, '#fff200', '#00205b', 'possession'], ['Monterrey', 'MTY', 'MEX1', 71, '#00205b', '#ffffff', 'counter'], ['Tigres', 'TIG', 'MEX1', 71, '#fdb913', '#00205b', 'press'],
    ['Al-Hilal', 'HIL', 'KSA1', 80, '#005ba9', '#ffffff', 'possession'], ['Al-Nassr', 'NAS', 'KSA1', 78, '#fcd116', '#003ea6', 'counter'], ['Al-Ittihad', 'ITT', 'KSA1', 77, '#fcd116', '#000000', 'direct'],
    ['Al-Ahli', 'AHL', 'KSA1', 76, '#007a33', '#ffffff', 'press'], ['Al-Ettifaq', 'ETT', 'KSA1', 66, '#00843d', '#e2001a', 'counter'],
    ['Vissel Kobe', 'VIS', 'JPN1', 68, '#8b0f2b', '#ffffff', 'possession'], ['Kawasaki Frontale', 'KAW', 'JPN1', 66, '#1e87d4', '#000000', 'possession'], ['Urawa Reds', 'URA', 'JPN1', 66, '#e60012', '#000000', 'press'],
  ];
  // More leagues: lower tiers and the rest of the football world.
  Object.assign(LEAGUES, {
    ENG4: { name: 'League Two', c: 'ENG', size: 24, games: 46, lo: 33, hi: 48, up: 'ENG3' },
    GER3: { name: '3. Liga', c: 'GER', size: 20, games: 38, lo: 40, hi: 54, up: 'GER2' },
    AUT1: { name: 'Austrian Bundesliga', c: 'AUT', size: 12, games: 32, lo: 50, hi: 76, cont: true },
    SUI1: { name: 'Swiss Super League', c: 'SUI', size: 12, games: 36, lo: 50, hi: 74, cont: true },
    DEN1: { name: 'Danish Superliga', c: 'DEN', size: 12, games: 32, lo: 50, hi: 74, cont: true },
    NOR1: { name: 'Eliteserien', c: 'NOR', size: 16, games: 30, lo: 46, hi: 72, cont: true },
    SWE1: { name: 'Allsvenskan', c: 'SWE', size: 16, games: 30, lo: 46, hi: 70, cont: true },
    POL1: { name: 'Ekstraklasa', c: 'POL', size: 18, games: 34, lo: 46, hi: 70, cont: true },
    CRO1: { name: 'HNL', c: 'CRO', size: 10, games: 36, lo: 46, hi: 72, cont: true },
    SRB1: { name: 'Serbian SuperLiga', c: 'SRB', size: 16, games: 37, lo: 44, hi: 70, cont: true },
    UKR1: { name: 'Ukrainian Premier League', c: 'UKR', size: 16, games: 30, lo: 46, hi: 70, cont: true },
    KOR1: { name: 'K League 1', c: 'KOR', size: 12, games: 38, lo: 48, hi: 66 },
    AUS1: { name: 'A-League', c: 'AUS', size: 12, games: 26, lo: 46, hi: 62 },
    EGY1: { name: 'Egyptian Premier League', c: 'EGY', size: 18, games: 34, lo: 46, hi: 70 },
    MAR1: { name: 'Botola Pro', c: 'MAR', size: 16, games: 30, lo: 46, hi: 66 },
    COL1: { name: 'Liga BetPlay', c: 'COL', size: 20, games: 38, lo: 48, hi: 68, cont: true },
    URU1: { name: 'Uruguayan Primera', c: 'URU', size: 16, games: 30, lo: 46, hi: 66, cont: true },
    CHI1: { name: 'Chilean Primera', c: 'CHI', size: 16, games: 30, lo: 46, hi: 64, cont: true },
    ECU1: { name: 'LigaPro', c: 'ECU', size: 16, games: 30, lo: 46, hi: 66, cont: true },
  });
  LEAGUES.ENG3.down = 'ENG4'; LEAGUES.GER2.down = 'GER3';
  const PROF = { po: 'possession', pr: 'press', co: 'counter', di: 'direct', de: 'defensive' };
  // "Name|SHT|quality|primary|secondary|profile" per league.
  const MORE = {
    ENG1: 'Ipswich Town|IPS|67|#0033a0|#ffffff|co',
    ENG2: 'Southampton|SOU|66|#d71920|#ffffff|po;Luton Town|LUT|60|#f78f1e|#002d62|di;Watford|WAT|59|#fbee23|#ed2127|di;Blackburn Rovers|BLB|58|#009ee0|#ffffff|co;Hull City|HUL|57|#f5a12d|#000000|co;Sheffield Wednesday|SHW|55|#0e00f7|#ffffff|di;QPR|QPR|56|#1d5ba4|#ffffff|po;Portsmouth|POR|55|#001489|#ffffff|di;Oxford United|OXF|53|#fff200|#001a4b|de;Plymouth Argyle|PLY|53|#00573f|#ffffff|co',
    ENG3: 'Birmingham City|BIR|56|#0000ff|#ffffff|di;Stockport County|STO|49|#005da4|#ffffff|pr;Wycombe|WYC|48|#7cb5e6|#00205b|di;Leyton Orient|LEY|47|#e2231a|#ffffff|po;Rotherham|ROT|47|#e2231a|#ffffff|di;Exeter City|EXE|45|#d71920|#ffffff|co;Bristol Rovers|BRR|45|#004a9f|#ffffff|di;Northampton|NOR|44|#7a1e2d|#ffffff|de;Mansfield Town|MAN|44|#fdb913|#003da5|pr;Burton Albion|BUR|43|#fdb913|#000000|de;Stevenage|STV|44|#e2231a|#ffffff|di;Cambridge United|CAM|43|#fdb913|#000000|co;Shrewsbury|SHR|42|#0033a0|#fdb913|de',
    ENG4: 'Notts County|NOT|46|#000000|#ffffff|po;Doncaster Rovers|DON|45|#e2231a|#ffffff|di;Bradford City|BRA|46|#7a1e2d|#fdb913|di;Port Vale|PVA|44|#ffffff|#000000|co;Gillingham|GIL|42|#0033a0|#ffffff|de;Crewe Alexandra|CRE|42|#e2231a|#ffffff|po;Swindon Town|SWI|42|#e2231a|#ffffff|co;MK Dons|MKD|44|#ffffff|#000000|po;Salford City|SAL|43|#e2231a|#ffffff|pr;Walsall|WAL|42|#e2231a|#ffffff|di;Tranmere Rovers|TRA|40|#ffffff|#002d62|de;Grimsby Town|GRI|41|#000000|#ffffff|di;Colchester United|COL|40|#0033a0|#ffffff|co;Barrow|BAR|39|#0033a0|#ffffff|de;Newport County|NEW|38|#f5a12d|#000000|di;Harrogate Town|HAR|37|#fdb913|#000000|de;Accrington Stanley|ACC|37|#e2231a|#ffffff|di;Fleetwood Town|FLE|39|#e2231a|#ffffff|co;AFC Wimbledon|WIM|42|#0033a0|#fdb913|pr;Chesterfield|CHE|41|#0033a0|#ffffff|po;Carlisle United|CAR|40|#0033a0|#ffffff|de;Cheltenham Town|CHL|38|#e2231a|#ffffff|co',
    ESP1: 'Celta Vigo|CEL|70|#8ac3ee|#ffffff|po;Rayo Vallecano|RAY|69|#ffffff|#e2231a|pr;Mallorca|MLL|68|#e2001a|#000000|de;Alavés|ALA|66|#0033a0|#ffffff|de;Espanyol|ESP|66|#0060ae|#ffffff|co;Las Palmas|LPA|65|#fff200|#0033a0|po;Leganés|LEG|64|#ffffff|#0033a0|de',
    ESP2: 'Levante|LEV|60|#004f9f|#a50044|po;Elche|ELC|60|#ffffff|#007a33|po;Almería|ALM|60|#e2001a|#ffffff|co;Valladolid|VLL|59|#7b2d8e|#ffffff|de;Cádiz|CAD|58|#fff200|#0033a0|de;Granada|GRA|58|#e2001a|#ffffff|co;Oviedo|OVI|57|#0033a0|#ffffff|di;Eibar|EIB|56|#003da5|#a50044|pr;Castellón|CAS|54|#000000|#ffffff|po;Tenerife|TEN|54|#ffffff|#0033a0|co;Huesca|HUE|54|#0033a0|#a50044|de;Córdoba|COR|53|#ffffff|#007a33|po;Mirandés|MIR|53|#e2001a|#000000|pr;Albacete|ALB|53|#ffffff|#e2001a|de;Burgos|BUR|52|#000000|#ffffff|de',
    ITA1: 'Udinese|UDI|70|#000000|#ffffff|di;Sassuolo|SAS|68|#00a752|#000000|po;Cagliari|CAG|67|#a50034|#003a70|de;Parma|PAR|67|#fff200|#0033a0|co;Lecce|LEC|66|#fff200|#e2001a|de;Verona|VER|66|#fff200|#003a70|pr;Monza|MON|66|#e2001a|#ffffff|po;Empoli|EMP|65|#0060ae|#ffffff|de',
    ITA2: 'Venezia|VEN|60|#000000|#f47b20|po;Cremonese|CRE|60|#e2001a|#a7a8aa|di;Pisa|PIS|59|#000000|#0033a0|co;Spezia|SPE|58|#ffffff|#000000|po;Salernitana|SAL|56|#7b2d26|#ffffff|de;Frosinone|FRO|56|#fff200|#0033a0|pr;Modena|MOD|55|#fff200|#0033a0|de;Brescia|BRE|55|#0033a0|#ffffff|co;Catanzaro|CTZ|54|#fff200|#e2001a|di;Cesena|CES|54|#000000|#ffffff|co;Reggiana|REG|53|#7b2d26|#ffffff|de;Südtirol|SUD|52|#ffffff|#e2001a|de',
    GER1: 'Mainz 05|MAI|72|#e2001a|#ffffff|pr;Hoffenheim|HOF|72|#1961b5|#ffffff|pr;Augsburg|AUG|70|#ba3733|#46714d|di;Heidenheim|HEI|68|#e2001a|#003a70|di;Bochum|BOC|66|#005ca9|#ffffff|de;Holstein Kiel|KIE|65|#0033a0|#ffffff|co',
    GER2: '1. FC Köln|KOE|64|#ffffff|#e2001a|di;Hannover 96|HAN|59|#000000|#00843d|co;Darmstadt 98|DAR|58|#004e9f|#ffffff|de;Karlsruher SC|KSC|57|#0033a0|#ffffff|po;Paderborn|PAD|57|#000000|#0033a0|pr;Nürnberg|NUR|57|#a50034|#000000|co;Magdeburg|MAG|56|#0033a0|#ffffff|po;Greuther Fürth|FUR|55|#00843d|#ffffff|po;Elversberg|ELV|55|#000000|#ffffff|pr;Preußen Münster|MUN|53|#00843d|#000000|de;Eintracht Braunschweig|BRA|53|#fff200|#0033a0|de',
    GER3: 'Dynamo Dresden|DYN|52|#fdd700|#000000|pr;Arminia Bielefeld|ARM|51|#000000|#ffffff|co;1860 Munich|TSV|50|#6cabdd|#ffffff|di;Hansa Rostock|HRO|50|#0033a0|#ffffff|di;Rot-Weiss Essen|RWE|48|#e2001a|#ffffff|di;Saarbrücken|SAA|48|#0033a0|#000000|co;Ingolstadt|ING|47|#000000|#e2001a|po;Wehen Wiesbaden|WEH|47|#e2001a|#000000|de;Osnabrück|OSN|47|#7b2d8e|#ffffff|de;Waldhof Mannheim|WAL|46|#0033a0|#000000|di;Erzgebirge Aue|AUE|46|#7b2d8e|#ffffff|de;Energie Cottbus|COT|46|#e2001a|#ffffff|co;Alemannia Aachen|AAC|46|#fff200|#000000|di;Viktoria Köln|VIK|44|#e2001a|#ffffff|po;SC Verl|VER|43|#000000|#ffffff|pr',
    FRA1: 'Brest|BRE|70|#e2001a|#ffffff|pr;Toulouse|TOU|70|#5b2b82|#ffffff|co;Nantes|NAN|69|#fcd116|#00843d|de;Montpellier|MON|66|#0033a0|#f47b20|di;Auxerre|AUX|66|#ffffff|#0033a0|co;Le Havre|HAV|64|#6cabdd|#00205b|de;Angers|ANG|64|#000000|#ffffff|de',
    FRA2: 'Lorient|LOR|59|#f47b20|#000000|po;Metz|MET|58|#7a1e2d|#ffffff|co;Paris FC|PFC|58|#0033a0|#ffffff|po;Troyes|TRO|55|#0033a0|#ffffff|de;Caen|CAE|55|#0033a0|#e2001a|co;Guingamp|GUI|55|#e2001a|#000000|di;Amiens|AMI|54|#ffffff|#000000|de;Bastia|BAS|53|#0033a0|#ffffff|di;Grenoble|GRE|53|#0033a0|#ffffff|de;Ajaccio|AJA|53|#e2001a|#ffffff|de;Rodez|ROD|52|#e2001a|#fff200|po;Pau|PAU|52|#fff200|#0033a0|co;Laval|LAV|52|#f47b20|#000000|de;Annecy|ANN|51|#e2001a|#ffffff|po',
    POR1: 'Famalicão|FAM|63|#0033a0|#ffffff|co;Estoril|EST|61|#fff200|#0033a0|po;Rio Ave|RAV|61|#00843d|#ffffff|de;Gil Vicente|GIL|60|#e2001a|#0033a0|co;Moreirense|MOR|60|#00843d|#ffffff|de;Santa Clara|SCL|60|#e2001a|#ffffff|de;Casa Pia|CPI|59|#000000|#ffffff|de;Arouca|ARO|58|#fff200|#0033a0|co;Boavista|BOA|58|#000000|#ffffff|di',
    NED1: 'Heerenveen|HEE|63|#0033a0|#ffffff|po;NEC Nijmegen|NEC|63|#e2001a|#00843d|pr;Go Ahead Eagles|GAE|62|#e2001a|#fff200|co;Sparta Rotterdam|SPA|61|#e2001a|#ffffff|de;Groningen|GRO|61|#00843d|#ffffff|po;Fortuna Sittard|FOR|60|#fff200|#00843d|co;PEC Zwolle|PEC|59|#0033a0|#ffffff|de;Heracles|HER|59|#000000|#ffffff|de',
    TUR1: 'Başakşehir|BAS|68|#f47b20|#003a70|po;Samsunspor|SAM|65|#e2001a|#ffffff|pr;Göztepe|GOZ|63|#e2001a|#fff200|co;Kasımpaşa|KAS|62|#0033a0|#ffffff|co;Antalyaspor|ANT|61|#e2001a|#ffffff|di;Konyaspor|KON|61|#00843d|#ffffff|de;Sivasspor|SIV|60|#e2001a|#ffffff|de;Rizespor|RIZ|60|#00843d|#0033a0|di',
    SCO1: 'Motherwell|MOT|56|#fdb913|#7a1e2d|di;Dundee United|DUU|56|#f47b20|#000000|co;St Mirren|STM|55|#000000|#ffffff|de;Kilmarnock|KIL|55|#0033a0|#ffffff|di;Dundee|DUN|53|#002d62|#ffffff|co;Ross County|ROS|52|#002d62|#e2001a|de;St Johnstone|STJ|51|#0033a0|#ffffff|de',
    BEL1: 'Antwerp|ANT|69|#e2001a|#ffffff|di;Gent|GNT|67|#0033a0|#ffffff|po;Cercle Brugge|CER|62|#00843d|#000000|co;Mechelen|MEC|62|#fff200|#e2001a|pr;Charleroi|CHA|61|#000000|#ffffff|de;OH Leuven|OHL|60|#ffffff|#e2001a|po;Westerlo|WES|59|#fff200|#0033a0|co;Sint-Truiden|STV|58|#fff200|#0033a0|de',
    GRE1: 'Aris|ARI|64|#fff200|#000000|co;OFI Crete|OFI|59|#000000|#ffffff|di;Asteras Tripolis|AST|58|#fff200|#000000|de;Atromitos|ATR|56|#0033a0|#ffffff|de;Volos|VOL|56|#e2001a|#0033a0|co;Panetolikos|PAN|55|#fff200|#0033a0|de',
    USA1: 'FC Cincinnati|CIN|66|#f05323|#263b80|pr;NYCFC|NYC|65|#6cace4|#041e42|po;Philadelphia Union|PHI|65|#071b2c|#b1872d|pr;Atlanta United|ATL|64|#80000a|#221f1f|po;Orlando City|ORL|64|#633492|#ffffff|co;New York Red Bulls|RBN|63|#ed1e36|#ffffff|pr;Nashville SC|NSH|63|#ece83a|#1f1646|de;Vancouver Whitecaps|VAN|63|#00245d|#9dc2ea|co;Portland Timbers|POR|62|#004812|#d69a00|di;Real Salt Lake|RSL|62|#b30838|#013a81|co;Minnesota United|MIN|61|#8cd2f4|#231f20|di;Toronto FC|TOR|60|#b81137|#ffffff|po;Austin FC|AUS|60|#00b140|#000000|po;Charlotte FC|CLT|60|#1a85c8|#000000|co;San Diego FC|SDF|60|#001f5b|#f05a28|po;Sporting KC|SKC|59|#a7c6ed|#0c2340|po',
    BRA1: 'Atlético Mineiro|CAM|72|#000000|#ffffff|di;Internacional|INT|71|#e2001a|#ffffff|co;Fluminense|FLU|70|#7a1e2d|#00843d|po;Cruzeiro|CRU|70|#0033a0|#ffffff|po;Bahia|BAH|68|#0033a0|#e2001a|po;Santos|SAN|68|#ffffff|#000000|po;Vasco da Gama|VAS|67|#000000|#ffffff|di;Fortaleza|FOR|67|#0033a0|#e2001a|co;Athletico Paranaense|CAP|66|#e2001a|#000000|pr;Red Bull Bragantino|RBB|66|#ffffff|#e2001a|pr;Vitória|VIT|63|#e2001a|#000000|di;Sport Recife|SPO|62|#e2001a|#000000|di;Juventude|JUV|61|#00843d|#ffffff|de',
    ARG1: 'Vélez Sarsfield|VEL|67|#ffffff|#0033a0|po;Talleres|TAL|67|#0033a0|#ffffff|pr;San Lorenzo|SLO|66|#0033a0|#e2001a|co;Lanús|LAN|65|#7a1e2d|#ffffff|po;Rosario Central|ROS|65|#fff200|#0033a0|di;Argentinos Juniors|ARG|64|#e2001a|#ffffff|po;Huracán|HUR|63|#ffffff|#e2001a|de;Defensa y Justicia|DYJ|63|#fff200|#00843d|pr;Godoy Cruz|GOD|62|#0033a0|#ffffff|co;Belgrano|BEL|62|#6cabdd|#ffffff|di;Banfield|BAN|60|#00843d|#ffffff|de;Gimnasia La Plata|GIM|60|#ffffff|#002d62|de;Unión|UNI|59|#e2001a|#ffffff|de;Tigre|TIG|59|#002d62|#e2001a|co',
    MEX1: 'Cruz Azul|CAZ|71|#0033a0|#ffffff|po;Guadalajara|GDL|69|#e2001a|#002d62|co;Toluca|TOL|69|#e2001a|#ffffff|pr;Pachuca|PAC|67|#002d62|#ffffff|po;Pumas UNAM|PUM|66|#002d62|#c8a24b|co;León|LEO|66|#00843d|#ffffff|po;Santos Laguna|SLA|63|#00843d|#ffffff|co;Atlas|ATS|62|#e2001a|#000000|di;Tijuana|TIJ|62|#e2001a|#000000|di;Necaxa|NEC|60|#e2001a|#ffffff|de;Puebla|PUE|59|#ffffff|#0033a0|de;Querétaro|QRO|58|#000000|#0033a0|de',
    KSA1: 'Al-Qadsiah|QAD|70|#e2001a|#fff200|po;Al-Shabab|SHB|68|#ffffff|#000000|co;Al-Taawoun|TAA|67|#fff200|#0033a0|co;Al-Fateh|FAT|64|#00843d|#ffffff|de;Al-Fayha|FAY|62|#f47b20|#0033a0|de;Al-Khaleej|KHA|61|#fff200|#00843d|de;Damac|DAM|60|#e2001a|#fff200|de;Al-Riyadh|RIY|58|#000000|#e2001a|de',
    JPN1: 'Sanfrecce Hiroshima|SAN|66|#5b2b82|#ffffff|pr;Kashima Antlers|KAS|66|#a50034|#002d62|co;Yokohama F. Marinos|YFM|65|#003da5|#ffffff|pr;FC Machida Zelvia|MAC|65|#002d62|#c8a24b|di;Gamba Osaka|GAM|64|#003da5|#000000|po;FC Tokyo|TOK|63|#003da5|#e2001a|co;Cerezo Osaka|CER|63|#e85298|#002d62|po;Nagoya Grampus|NAG|62|#e2001a|#f47b20|de;Kashiwa Reysol|KRE|61|#fff200|#000000|po;Albirex Niigata|ALB|59|#f47b20|#003da5|po;Shonan Bellmare|SHO|59|#00843d|#003da5|pr;Consadole Sapporo|SAP|58|#e2001a|#000000|co',
    AUT1: 'RB Salzburg|SAL|74|#ffffff|#e2001a|pr;Sturm Graz|STU|70|#000000|#ffffff|pr;Rapid Wien|RAP|66|#00843d|#ffffff|di;LASK|LAS|64|#000000|#ffffff|co;Austria Wien|AUS|64|#5b2b82|#ffffff|po;Wolfsberger AC|WAC|60|#000000|#f47b20|co;Hartberg|HAR|56|#0033a0|#ffffff|de;Altach|ALT|55|#000000|#fff200|de;Blau-Weiß Linz|BWL|54|#0033a0|#ffffff|de',
    SUI1: 'Young Boys|YB|70|#fff200|#000000|pr;Basel|BAS|68|#e2001a|#0033a0|po;Servette|SER|64|#a50034|#ffffff|po;Lugano|LUG|64|#000000|#ffffff|co;FC Zürich|ZUR|62|#ffffff|#0033a0|co;St. Gallen|STG|60|#00843d|#ffffff|pr;Luzern|LUZ|60|#0033a0|#ffffff|di;Grasshoppers|GCZ|57|#0033a0|#ffffff|po;Sion|SIO|57|#ffffff|#e2001a|de',
    DEN1: 'FC Copenhagen|FCK|70|#ffffff|#0033a0|po;Midtjylland|FCM|70|#000000|#e2001a|di;Brøndby|BIF|66|#fff200|#0033a0|pr;Nordsjælland|FCN|63|#e2001a|#fff200|po;AGF|AGF|62|#ffffff|#000000|co;Randers|RFC|58|#0033a0|#ffffff|de;Silkeborg|SIF|58|#e2001a|#ffffff|po;Viborg|VFF|57|#00843d|#ffffff|co',
    NOR1: 'Bodø/Glimt|BOD|70|#fff200|#000000|pr;Molde|MOL|64|#0033a0|#ffffff|po;Rosenborg|RBK|62|#ffffff|#000000|po;Brann|BRA|62|#e2001a|#ffffff|di;Viking|VIK|60|#002d62|#ffffff|co;Vålerenga|VIF|57|#002d62|#e2001a|co;Lillestrøm|LSK|56|#fff200|#000000|di;Tromsø|TIL|55|#e2001a|#ffffff|de',
    SWE1: 'Malmö FF|MFF|67|#6cabdd|#ffffff|po;Djurgården|DIF|62|#002d62|#6cabdd|pr;AIK|AIK|61|#000000|#fff200|di;Hammarby|HAM|61|#00843d|#ffffff|po;Häcken|HAC|60|#fff200|#000000|po;Elfsborg|ELF|60|#fff200|#000000|co;IFK Göteborg|IFK|58|#0033a0|#ffffff|di;Mjällby|MAI|56|#fff200|#000000|de',
    POL1: 'Legia Warsaw|LEG|65|#ffffff|#00843d|po;Lech Poznań|LPO|65|#0033a0|#ffffff|po;Raków|RAK|64|#e2001a|#0033a0|pr;Jagiellonia|JAG|62|#fff200|#e2001a|co;Pogoń Szczecin|POG|60|#002d62|#a50034|co;Górnik Zabrze|GOR|58|#0033a0|#e2001a|di;Wisła Kraków|WIS|57|#e2001a|#ffffff|di;Cracovia|CRA|57|#e2001a|#ffffff|de;Śląsk Wrocław|SLA|56|#00843d|#ffffff|de',
    CRO1: 'Dinamo Zagreb|DIN|70|#0033a0|#ffffff|po;Hajduk Split|HAJ|66|#ffffff|#0033a0|di;Rijeka|RIJ|63|#ffffff|#0033a0|co;Osijek|OSI|60|#0033a0|#ffffff|co;Lokomotiva|LOK|54|#0033a0|#ffffff|de;Varaždin|VAR|53|#fff200|#0033a0|de',
    SRB1: 'Red Star Belgrade|CZV|68|#e2001a|#ffffff|pr;Partizan|PAR|64|#000000|#ffffff|po;TSC|TSC|57|#0033a0|#ffffff|co;Vojvodina|VOJ|56|#e2001a|#ffffff|di;Čukarički|CUK|54|#000000|#fff200|de;Radnički Niš|RAD|50|#e2001a|#0033a0|de',
    UKR1: 'Shakhtar Donetsk|SHA|68|#f47b20|#000000|po;Dynamo Kyiv|DYK|67|#ffffff|#0033a0|po;Polissya Zhytomyr|POL|59|#00843d|#fff200|pr;Kryvbas|KRY|57|#e2001a|#ffffff|co;Oleksandriya|OLE|56|#fff200|#000000|de;Zorya Luhansk|ZOR|55|#000000|#ffffff|de;LNZ Cherkasy|LNZ|54|#fff200|#000000|de',
    KOR1: 'Ulsan HD|ULS|64|#0033a0|#fff200|po;Jeonbuk Hyundai|JEO|64|#00843d|#ffffff|di;FC Seoul|SEO|62|#e2001a|#000000|po;Pohang Steelers|POH|61|#e2001a|#000000|co;Gangwon FC|GAN|58|#f47b20|#00843d|pr;Gimcheon Sangmu|GIM|58|#e2001a|#002d62|pr;Suwon FC|SUW|56|#e2001a|#0033a0|di;Daegu FC|DAE|55|#6cabdd|#002d62|co;Incheon United|INC|54|#0033a0|#000000|de',
    AUS1: 'Melbourne City|MCY|60|#6cabdd|#ffffff|po;Sydney FC|SYD|59|#6cabdd|#002d62|po;Melbourne Victory|MVC|58|#002d62|#ffffff|di;Central Coast Mariners|CCM|57|#fff200|#002d62|pr;Western Sydney Wanderers|WSW|57|#e2001a|#000000|di;Adelaide United|ADL|55|#e2001a|#fff200|po;Wellington Phoenix|WEL|55|#fff200|#000000|co;Macarthur FC|MAC|54|#000000|#c8a24b|de;Brisbane Roar|BRI|52|#f47b20|#ffffff|co;Perth Glory|PER|51|#5b2b82|#f47b20|de',
    EGY1: 'Al Ahly|AHL|69|#e2001a|#ffffff|po;Pyramids FC|PYR|66|#002d62|#6cabdd|po;Zamalek|ZAM|65|#ffffff|#e2001a|co;Al Masry|MAS|58|#00843d|#ffffff|de;Future FC|FUT|57|#0033a0|#ffffff|po;Smouha|SMO|55|#0033a0|#ffffff|de;Ismaily|ISM|54|#fff200|#0033a0|co',
    MAR1: 'Wydad Casablanca|WAC|64|#e2001a|#ffffff|co;Raja Casablanca|RCA|63|#00843d|#ffffff|po;RS Berkane|RSB|63|#f47b20|#000000|pr;FAR Rabat|FAR|62|#000000|#e2001a|di;FUS Rabat|FUS|56|#e2001a|#0033a0|po;Maghreb Fès|MAS|54|#fff200|#000000|de',
    COL1: 'Atlético Nacional|NAC|66|#00843d|#ffffff|po;Millonarios|MIL|64|#0033a0|#ffffff|po;Junior|JUN|63|#e2001a|#ffffff|di;América de Cali|AME|62|#e2001a|#ffffff|co;Independiente Santa Fe|SFE|61|#e2001a|#ffffff|de;Independiente Medellín|DIM|61|#e2001a|#0033a0|co;Deportivo Cali|CAL|59|#00843d|#ffffff|po;Once Caldas|ONC|57|#ffffff|#000000|de',
    URU1: 'Peñarol|PEN|64|#fff200|#000000|di;Nacional|NAC|64|#ffffff|#0033a0|po;Defensor Sporting|DEF|58|#5b2b82|#ffffff|po;Liverpool Montevideo|LIV|57|#000000|#0033a0|co;Danubio|DAN|55|#ffffff|#000000|co;Montevideo Wanderers|MWA|54|#000000|#ffffff|de',
    CHI1: 'Colo-Colo|COL|63|#ffffff|#000000|po;Universidad de Chile|UCH|62|#0033a0|#e2001a|pr;Universidad Católica|UCA|61|#ffffff|#0033a0|po;Palestino|PAL|56|#00843d|#e2001a|co;Huachipato|HUA|55|#0033a0|#000000|de;Cobreloa|COB|52|#f47b20|#ffffff|de',
    ECU1: 'Independiente del Valle|IDV|65|#000000|#0033a0|pr;LDU Quito|LDU|64|#ffffff|#e2001a|po;Barcelona SC|BSC|62|#fff200|#000000|di;Emelec|EME|59|#0033a0|#ffffff|co;Aucas|AUC|56|#fff200|#e2001a|de;Deportivo Cuenca|CUE|54|#e2001a|#000000|de',
  };
  Object.entries(MORE).forEach(([league, list]) => list.split(';').forEach(row => { const [name, short, q, p, s, prof] = row.split('|'); C.push([name, short, league, +q, p, s, PROF[prof]]); }));
  // Third tiers, Brazil's second tier and the Czech league, plus fuller rosters.
  Object.assign(LEAGUES, {
    ESP3: { name: 'Primera Federación', c: 'ESP', size: 20, games: 38, lo: 36, hi: 50, up: 'ESP2' },
    ITA3: { name: 'Serie C', c: 'ITA', size: 20, games: 38, lo: 36, hi: 50, up: 'ITA2' },
    FRA3: { name: 'National', c: 'FRA', size: 18, games: 34, lo: 34, hi: 48, up: 'FRA2' },
    BRA2: { name: 'Série B', c: 'BRA', size: 20, games: 38, lo: 46, hi: 60, up: 'BRA1' },
    CZE1: { name: 'Czech First League', c: 'CZE', size: 16, games: 30, lo: 48, hi: 70, cont: true },
  });
  LEAGUES.ESP2.down = 'ESP3'; LEAGUES.ITA2.down = 'ITA3'; LEAGUES.FRA2.down = 'FRA3'; LEAGUES.BRA1.down = 'BRA2';
  Object.entries({
    ESP3: 'Real Murcia|MUR|48|#e2001a|#ffffff|di;Hércules|HER|47|#0033a0|#ffffff|co;Gimnàstic|NAS|47|#e2001a|#000000|de;Ponferradina|PON|46|#0033a0|#ffffff|di;Cultural Leonesa|CUL|46|#ffffff|#000000|po;Lugo|LUG|45|#e2001a|#ffffff|de;Alcorcón|ALC|45|#fff200|#0033a0|co;Recreativo Huelva|REC|44|#0033a0|#ffffff|di;Ibiza|IBI|45|#5b9bd5|#ffffff|po;Algeciras|ALG|43|#e2001a|#ffffff|de;Mérida|MER|42|#000000|#ffffff|de;Sabadell|SAB|43|#0033a0|#ffffff|co;Unionistas|UNI|41|#000000|#ffffff|pr;Atlético Baleares|ATB|42|#0033a0|#ffffff|di;Zamora|ZAM|41|#e2001a|#ffffff|de;Antequera|ANT|40|#00843d|#ffffff|co;Real Unión|RUN|41|#ffffff|#000000|de;Barakaldo|BKD|40|#e2001a|#ffffff|di;Fuenlabrada|FUE|41|#0033a0|#ffffff|co;Ourense CF|OUR|39|#e2001a|#0033a0|de',
    ITA3: 'Ternana|TER|48|#e2001a|#00843d|di;Perugia|PER|47|#e2001a|#ffffff|co;Vicenza|VIC|47|#e2001a|#ffffff|po;Padova|PAD|46|#ffffff|#e2001a|de;Avellino|AVE|46|#00843d|#ffffff|di;Benevento|BEN|47|#fff200|#e2001a|co;Triestina|TRI|44|#e2001a|#ffffff|de;Foggia|FOG|44|#e2001a|#000000|pr;Catania|CAT|46|#e2001a|#0033a0|di;Crotone|CRO|45|#0033a0|#e2001a|co;Pescara|PES|45|#5b9bd5|#ffffff|po;Ascoli|ASC|44|#000000|#ffffff|de;Trapani|TRA|43|#e2001a|#ffffff|di;Rimini|RIM|42|#e2001a|#ffffff|de;Lecco|LEC|42|#0033a0|#000000|co;Novara|NOV|42|#0033a0|#ffffff|de;Arezzo|ARE|43|#7a1e2d|#ffffff|co;Monopoli|MOP|41|#00843d|#ffffff|de;Juve Stabia|JST|46|#fff200|#0033a0|pr;Torres|TOR|40|#e2001a|#0033a0|de',
    FRA3: 'Nancy|NAN|47|#e2001a|#ffffff|po;Sochaux|SOC|46|#fff200|#0033a0|co;Valenciennes|VAL|45|#e2001a|#ffffff|de;Dijon|DIJ|45|#e2001a|#ffffff|co;Le Mans|LEM|44|#e2001a|#fff200|di;Nîmes|NIM|44|#e2001a|#ffffff|de;Orléans|ORL|43|#fff200|#e2001a|co;Rouen|ROU|42|#e2001a|#ffffff|di;Châteauroux|CHA|42|#0033a0|#ffffff|de;Versailles|VER|41|#0033a0|#ffffff|po;Concarneau|CON|40|#e2001a|#000000|de;Boulogne|BOU|40|#e2001a|#000000|di;Bourg-Péronnas|BPR|39|#e2001a|#ffffff|de;Quevilly-Rouen|QRM|41|#fff200|#e2001a|co;Aubagne|AUB|38|#0033a0|#ffffff|de;Villefranche|VIL|37|#0033a0|#ffffff|de;Paris 13 Atletico|P13|37|#e2001a|#0033a0|co',
    BRA2: 'Coritiba|CFC|58|#00843d|#ffffff|co;Goiás|GOI|57|#00843d|#ffffff|di;América Mineiro|AMG|57|#00843d|#000000|co;Chapecoense|CHA|54|#00843d|#ffffff|de;Avaí|AVA|53|#0033a0|#ffffff|de;Criciúma|CRI|55|#fff200|#000000|di;Guarani|GUA|52|#00843d|#ffffff|de;Paysandu|PAY|53|#5b9bd5|#ffffff|di;Remo|REM|53|#0033a0|#ffffff|di;Novorizontino|NOV|54|#fff200|#000000|co;CRB|CRB|52|#e2001a|#ffffff|de;Operário|OPE|51|#000000|#ffffff|de;Vila Nova|VNO|52|#e2001a|#ffffff|di;Atlético Goianiense|ACG|56|#e2001a|#000000|co;Cuiabá|CUI|55|#fff200|#00843d|de;Ceará|CEA|58|#000000|#ffffff|co;Mirassol|MIR|57|#fff200|#00843d|pr;Ferroviária|FER|50|#7a1e2d|#ffffff|de;Amazonas|AMA|50|#fff200|#000000|de',
    CZE1: 'Slavia Prague|SLA|69|#e2001a|#ffffff|pr;Sparta Prague|SPA|68|#7a1e2d|#ffffff|po;Viktoria Plzeň|PLZ|66|#e2001a|#0033a0|di;Baník Ostrava|BAN|60|#0033a0|#ffffff|di;Slovan Liberec|LIB|58|#0033a0|#ffffff|co;Sigma Olomouc|SIG|57|#0033a0|#ffffff|de;Mladá Boleslav|MBO|56|#0033a0|#ffffff|co;Bohemians 1905|BOH|54|#00843d|#ffffff|de',
    ESP2: 'Racing Ferrol|FER|52|#00843d|#ffffff|de;Cartagena|CAR|51|#ffffff|#000000|di',
    ITA2: 'Cittadella|CIT|52|#7a1e2d|#ffffff|de;Mantova|MAN|52|#e2001a|#ffffff|po;Carrarese|CAR|51|#fff200|#0033a0|de;Cosenza|COS|51|#e2001a|#0033a0|di',
    GER2: 'Jahn Regensburg|JAH|52|#e2001a|#ffffff|de;SSV Ulm|ULM|52|#000000|#ffffff|co',
    FRA2: 'Red Star|RSF|51|#00843d|#ffffff|co',
    POR1: 'Nacional|NAC|57|#000000|#ffffff|de;Estrela Amadora|EST|56|#e2001a|#00843d|de;AVS|AVS|55|#e2001a|#ffffff|co;Farense|FAR|55|#000000|#ffffff|de',
    NED1: 'NAC Breda|NAC|58|#fff200|#000000|co;Willem II|WIL|58|#e2001a|#0033a0|de;Almere City|ALM|56|#e2001a|#000000|de;RKC Waalwijk|RKC|55|#fff200|#0033a0|de',
    TUR1: 'Alanyaspor|ALA|60|#f47b20|#00843d|co;Kayserispor|KAY|58|#e2001a|#fff200|de;Gaziantep|GAZ|58|#e2001a|#000000|di;Eyüpspor|EYU|58|#5b2b82|#fff200|co;Hatayspor|HAT|56|#7a1e2d|#ffffff|de;Bodrum|BOD|55|#00843d|#ffffff|de',
    ARG1: 'Atlético Tucumán|ATU|59|#5b9bd5|#ffffff|di;Platense|PLA|58|#7a1e2d|#ffffff|de;Instituto|INS|58|#e2001a|#ffffff|co;Independiente Rivadavia|IRI|57|#0033a0|#ffffff|de;Barracas Central|BAR|57|#e2001a|#ffffff|de;Sarmiento|SAR|56|#00843d|#ffffff|de;Central Córdoba|CCO|56|#000000|#ffffff|di;Deportivo Riestra|RIE|55|#000000|#ffffff|de;Aldosivi|ALD|55|#fff200|#00843d|de',
  }).forEach(([league, list]) => list.split(';').forEach(row => { const [name, short, q, p, s, prof] = row.split('|'); C.push([name, short, league, +q, p, s, PROF[prof]]); }));
  // Filling every league with its real clubs (2025-26). New clubs go last: a club's id is its place in this list, so saves keep working.
  const FILL = {
    ENG3: 'Crawley Town|CRA|44|#e2001a|#ffffff|di;Cardiff City|CAR|53|#0070b5|#ffffff|di',
    ENG4: 'Barnet|BNT|37|#f5a12d|#000000|di;Oldham Athletic|OLD|39|#0033a0|#ffffff|di',
    ESP2: 'FC Andorra|AND|52|#002d72|#f2c500|po',
    ITA2: 'Virtus Entella|ENT|50|#5b9bd5|#ffffff|de',
    ARG1: 'San Martín de San Juan|SMJ|56|#00843d|#000000|di',
    FRA1: '',
    FRA2: 'Clermont Foot|CLE|55|#a50044|#0033a0|po;Dunkerque|DUN|51|#0033a0|#ffffff|pr',
    FRA3: 'Stade Briochin|BRI|37|#e2001a|#ffffff|di',
    BEL1: 'Dender|DEN|56|#0033a0|#ffffff|de;La Louvière|RAL|54|#00843d|#ffffff|di;Zulte Waregem|ZWA|57|#e2001a|#ffffff|co',
    GRE1: 'Levadiakos|LEV|54|#00843d|#ffffff|de;Kifisia|KIF|51|#ffffff|#0033a0|co;Panserraikos|PSR|50|#e2001a|#ffffff|de;AEL Larissa|AEL|52|#7a1e2d|#ffffff|di',
    USA1: 'CF Montréal|MTL|57|#000000|#0033a0|co;Chicago Fire|CHI|59|#e2001a|#0a174e|co;Colorado Rapids|COL|58|#862633|#8bb8e8|di;D.C. United|DCU|56|#000000|#e2001a|di;FC Dallas|DAL|59|#e2001a|#0033a0|po;New England Revolution|NER|57|#0a2240|#ce0e2d|co;San Jose Earthquakes|SJE|59|#0067b1|#000000|pr;St. Louis City SC|STL|58|#dd004a|#0a1e3c|pr',
    BRA2: 'Botafogo-SP|BSP|51|#e2001a|#ffffff|di;Volta Redonda|VRE|49|#fbee23|#000000|de',
    MEX1: 'FC Juárez|JUA|58|#e2001a|#00843d|co;Mazatlán|MAZ|56|#5b2a86|#ffffff|di;Atlético San Luis|ASL|58|#e2001a|#0033a0|pr',
    KSA1: 'Al-Kholood|KHO|56|#f5a12d|#000000|de;Al-Okhdood|OKH|54|#ffffff|#e2001a|de;Al-Hazem|HAZ|53|#fbee23|#000000|di;Al-Najma|NAJ|52|#0033a0|#ffffff|de;NEOM SC|NEO|58|#000000|#00b2a9|co',
    JPN1: 'Kyoto Sanga|KYO|61|#5b2a86|#e2001a|pr;Avispa Fukuoka|AVI|59|#0033a0|#ffffff|de;Fagiano Okayama|OKA|56|#7a1e2d|#ffffff|de;Shimizu S-Pulse|SHI|58|#f5a12d|#0033a0|co;Tokyo Verdy|VER|57|#00843d|#ffffff|po',
    GER3: 'MSV Duisburg|MSV|49|#0033a0|#ffffff|di;Schweinfurt|SCH|42|#00843d|#ffffff|de;TSV Havelse|HAV|41|#0033a0|#ffffff|de;SV Sandhausen|SAN|45|#000000|#ffffff|di;Unterhaching|UNT|43|#e2001a|#0033a0|co',
    AUT1: 'Grazer AK|GAK|53|#e2001a|#ffffff|de;WSG Tirol|WSG|55|#00843d|#ffffff|co;SV Ried|RIE|54|#000000|#00843d|di',
    SUI1: 'FC Thun|THU|58|#e2001a|#ffffff|di;Lausanne-Sport|LAU|58|#0033a0|#ffffff|po;Winterthur|WIN|54|#e2001a|#ffffff|de',
    DEN1: 'Sønderjyske|SJE|55|#0033a0|#ffffff|de;Vejle|VEJ|55|#e2001a|#ffffff|co;OB|OB|57|#0033a0|#ffffff|po;Fredericia|FRE|52|#e2001a|#ffffff|de',
    NOR1: 'Sarpsborg 08|SAR|55|#0033a0|#ffffff|di;Fredrikstad|FRE|55|#e2001a|#ffffff|co;KFUM Oslo|KFU|52|#000000|#e2001a|po;Sandefjord|SAN|53|#0033a0|#ffffff|co;HamKam|HAM|51|#00843d|#ffffff|de;Strømsgodset|SIF|54|#0033a0|#ffffff|po;Kristiansund|KBK|50|#0033a0|#ffffff|de;Bryne|BRY|49|#e2001a|#ffffff|de',
    SWE1: 'IK Sirius|SIR|54|#0033a0|#000000|po;GAIS|GAI|55|#00843d|#000000|co;IFK Norrköping|NOR|55|#ffffff|#0033a0|po;IFK Värnamo|VAR|51|#0033a0|#ffffff|de;Halmstads BK|HBK|51|#0033a0|#ffffff|de;Degerfors|DEG|50|#e2001a|#ffffff|de;Östers IF|OST|49|#e2001a|#ffffff|di;Brommapojkarna|BP|52|#e2001a|#000000|po',
    POL1: 'Widzew Łódź|WID|57|#e2001a|#ffffff|pr;Zagłębie Lubin|ZAG|55|#f5a12d|#00843d|co;Piast Gliwice|PIA|56|#0033a0|#e2001a|de;Korona Kielce|KOR|54|#fbee23|#e2001a|di;Radomiak Radom|RAD|54|#00843d|#ffffff|co;GKS Katowice|GKS|54|#fbee23|#00843d|di;Motor Lublin|MOT|54|#fbee23|#0033a0|pr;Arka Gdynia|ARK|52|#fbee23|#0033a0|di;Bruk-Bet Termalica|TER|50|#f5a12d|#000000|de',
    CRO1: 'HNK Gorica|GOR|52|#0033a0|#ffffff|de;Istra 1961|IST|52|#fbee23|#00843d|co;Slaven Belupo|SLB|51|#0033a0|#ffffff|de;Vukovar 1991|VUK|48|#0033a0|#ffffff|de',
    SRB1: 'Novi Pazar|NPA|50|#e2001a|#ffffff|di;Spartak Subotica|SPA|49|#0033a0|#ffffff|de;IMT|IMT|50|#e2001a|#0033a0|co;Radnik Surdulica|RSU|47|#e2001a|#0033a0|de;OFK Beograd|OFK|49|#0033a0|#ffffff|co;Železničar Pančevo|ZEL|50|#0033a0|#ffffff|co;Napredak Kruševac|NAP|48|#e2001a|#ffffff|de;Mladost Lučani|MLA|48|#e2001a|#ffffff|de;Javor Ivanjica|JAV|46|#0033a0|#ffffff|de;Radnički 1923|RKG|50|#e2001a|#ffffff|di',
    UKR1: 'Karpaty Lviv|KAR|56|#00843d|#ffffff|po;Kolos Kovalivka|KOL|54|#fbee23|#00843d|de;Rukh Lviv|RUK|52|#fbee23|#000000|co;Obolon Kyiv|OBO|50|#0033a0|#ffffff|de;Veres Rivne|VER|51|#00843d|#000000|de;Epitsentr|EPI|49|#fbee23|#0033a0|de;Metalist 1925|MET|54|#fbee23|#0033a0|co;Kudrivka|KUD|48|#00843d|#ffffff|de;Poltava|POL|47|#ffffff|#e2001a|de',
    KOR1: 'Daejeon Hana Citizen|DAE|58|#5b2a86|#00843d|co;Gwangju FC|GWA|57|#fbee23|#e2001a|pr;Jeju SK|JEJ|56|#f5a12d|#000000|co',
    AUS1: 'Newcastle Jets|NEW|51|#0033a0|#e2001a|co;Auckland FC|AUC|56|#000000|#00b2a9|de',
    EGY1: 'Ceramica Cleopatra|CER|57|#0033a0|#fbee23|co;ENPPI|ENP|53|#e2001a|#ffffff|de;El Gouna|GOU|50|#0033a0|#f5a12d|de;Ghazl El Mahalla|GHA|50|#e2001a|#ffffff|de;Haras El Hodoud|HAR|49|#0033a0|#ffffff|de;Ittihad Alexandria|ITT|54|#00843d|#ffffff|di;Modern Sport|MOD|53|#000000|#f5a12d|co;National Bank of Egypt|NBE|51|#e2001a|#000000|de;Pharco|PHA|50|#0033a0|#ffffff|de;Petrojet|PET|50|#fbee23|#000000|de;Talaea El Gaish|TAL|51|#e2001a|#ffffff|de',
    MAR1: 'Hassania Agadir|HUS|52|#e2001a|#00843d|di;Olympique Safi|OCS|52|#e2001a|#0033a0|co;Difaâ El Jadidi|DHJ|51|#00843d|#ffffff|de;Renaissance Zemamra|RCZ|49|#e2001a|#000000|de;Union Touarga|UTS|50|#e2001a|#0033a0|co;Ittihad Tanger|IRT|52|#0033a0|#ffffff|di;CODM Meknès|COD|51|#e2001a|#00843d|de;Kawkab Marrakech|KAC|50|#e2001a|#ffffff|di;Olympic Khouribga|OCK|49|#00843d|#ffffff|de;Yacoub El Mansour|YEM|48|#0033a0|#ffffff|de',
    COL1: 'Deportes Tolima|TOL|60|#7a1e2d|#fbee23|pr;Atlético Bucaramanga|BUC|59|#fbee23|#00843d|de;Deportivo Pasto|PAS|55|#e2001a|#0033a0|de;Envigado|ENV|51|#f5a12d|#00843d|co;Águilas Doradas|AGU|54|#fbee23|#000000|co;Alianza FC|ALI|52|#0033a0|#ffffff|de;Fortaleza CEIF|FOR|53|#e2001a|#000000|po;Boyacá Chicó|BOY|50|#0033a0|#ffffff|de;Llaneros|LLA|51|#e2001a|#ffffff|di;Internacional de Bogotá|IBO|52|#e2001a|#ffffff|co;Deportivo Pereira|PER|54|#e2001a|#fbee23|di;Unión Magdalena|UMA|52|#0033a0|#e2001a|di',
    URU1: 'Cerro Largo|CLA|52|#0033a0|#ffffff|de;Boston River|BOS|53|#00843d|#e2001a|co;Racing Montevideo|RMO|52|#00843d|#000000|po;River Plate Montevideo|RPM|52|#e2001a|#ffffff|co;Plaza Colonia|PLA|50|#00843d|#ffffff|de;Progreso|PRO|49|#e2001a|#fbee23|de;Cerro|CER|51|#5b9bd5|#e2001a|di;Juventud de Las Piedras|JLP|50|#0033a0|#ffffff|de;Miramar Misiones|MIR|47|#000000|#ffffff|de;Montevideo City Torque|MCT|53|#5b9bd5|#ffffff|po',
    CHI1: 'Audax Italiano|AUD|54|#00843d|#ffffff|co;Coquimbo Unido|COQ|56|#fbee23|#000000|pr;O’Higgins|OHI|54|#5b9bd5|#ffffff|co;Everton de Viña|EVV|52|#0033a0|#fbee23|di;Unión La Calera|ULC|52|#e2001a|#ffffff|de;Ñublense|NUB|51|#e2001a|#ffffff|de;Deportes Iquique|IQU|50|#5b9bd5|#ffffff|di;Deportes La Serena|SER|50|#e2001a|#ffffff|de;Deportes Limache|LIM|49|#e2001a|#000000|de;Unión Española|UES|52|#e2001a|#fbee23|co',
    ECU1: 'Orense|ORE|54|#00843d|#fbee23|co;Mushuc Runa|MUS|52|#e2001a|#0033a0|de;Técnico Universitario|TEC|51|#e2001a|#ffffff|de;Libertad FC|LIB|52|#0033a0|#fbee23|co;Macará|MAC|51|#5b9bd5|#ffffff|de;Delfín|DEL|52|#fbee23|#0033a0|di;Vinotinto|VIN|49|#7a1e2d|#ffffff|de;Manta FC|MAN|49|#0033a0|#ffffff|de;Católica del Ecuador|UCQ|55|#0033a0|#ffffff|po;El Nacional|NAC|52|#e2001a|#0033a0|di',
    CZE1: 'Hradec Králové|HRA|56|#000000|#fbee23|de;Teplice|TEP|53|#fbee23|#0033a0|de;Karviná|KAR|54|#00843d|#fbee23|co;Jablonec|JAB|55|#00843d|#000000|co;Zlín|ZLI|52|#fbee23|#e2001a|de;Pardubice|PAR|52|#e2001a|#ffffff|di;Slovácko|SLO|53|#e2001a|#0033a0|de;Dukla Prague|DUK|51|#fbee23|#e2001a|de',
  };
  Object.entries(FILL).forEach(([league, list]) => list && list.split(';').forEach(row => { const [name, short, q, p, s, prof] = row.split('|'); C.push([name, short, league, +q, p, s, PROF[prof]]); }));
  // Promoted and relegated in 2025: the same club, now in its 2025-26 division.
  const MOVES = { 'Leeds United': 'ENG1', 'Sunderland': 'ENG1', 'Ipswich Town': 'ENG2', 'Elche': 'ESP1', 'Levante': 'ESP1', 'Oviedo': 'ESP1', 'Las Palmas': 'ESP2', 'Leganés': 'ESP2', 'Cremonese': 'ITA1', 'Pisa': 'ITA1', 'Monza': 'ITA2', 'Empoli': 'ITA2', 'Hamburger SV': 'GER1', '1. FC Köln': 'GER1', 'Bochum': 'GER2', 'Holstein Kiel': 'GER2', 'Lorient': 'FRA1', 'Paris FC': 'FRA1', 'Metz': 'FRA1', 'Montpellier': 'FRA2', 'Mirassol': 'BRA1', 'Ceará': 'BRA1', 'Athletico Paranaense': 'BRA2' };
  // Their squads settle near the level of the new division.
  const MOVED = {}; // name -> [old league, old quality], so careers started before the move keep their world
  C.forEach(row => { if (MOVES[row[0]]) { MOVED[row[0]] = [row[2], row[3]]; const L = LEAGUES[(row[2] = MOVES[row[0]])]; row[3] = Math.min(Math.max(row[3], L.lo + 2), L.hi - 2); } });
  const CLUBS = C.map(([name, short, league, q, p, s, profile], i) => ({ id: 'c' + i, name, short, league, q, p, s, profile }));
  // Every style of play gets the same chances: in each league, clubs are taken five at a time by squad
  // quality and each five holds one squad built for each style (a club keeps its own style where it can).
  (() => {
    const styles = Object.keys(PHILOSOPHIES); let turn = 0;
    // Leagues from the strongest down, so the biggest leagues' biggest clubs each get a different style.
    Object.keys(LEAGUES).sort((a, b) => LEAGUES[b].hi - LEAGUES[a].hi).forEach((key, li) => {
      const list = CLUBS.filter(c => c.league === key).sort((a, b) => b.q - a.q);
      for (let g = 0; g < list.length; g += styles.length) {
        const group = list.slice(g, g + styles.length);
        group[0].profile = styles[(li + g / styles.length) % styles.length]; // the group's strongest club rotates through the styles
        const free = new Set(styles); free.delete(group[0].profile); const left = [];
        group.slice(1).forEach(c => { if (free.has(c.profile)) free.delete(c.profile); else left.push(c); });
        const pool = [...free].sort((a, b) => ((styles.indexOf(a) - turn + 50) % styles.length) - ((styles.indexOf(b) - turn + 50) % styles.length));
        left.forEach(c => { c.profile = pool.shift(); });
        turn += 1;
      }
    });
  })();

  // [code, name, strength, confederation]
  const NATIONS = [
    ['ARG', 'Argentina', 90], ['FRA', 'France', 90], ['ESP', 'Spain', 89], ['ENG', 'England', 88], ['BRA', 'Brazil', 87], ['POR', 'Portugal', 86], ['GER', 'Germany', 85],
    ['NED', 'Netherlands', 84], ['BEL', 'Belgium', 82], ['ITA', 'Italy', 83], ['CRO', 'Croatia', 81], ['URU', 'Uruguay', 80], ['COL', 'Colombia', 79], ['MAR', 'Morocco', 80],
    ['USA', 'United States', 77], ['MEX', 'Mexico', 76], ['JPN', 'Japan', 78], ['SUI', 'Switzerland', 78], ['DEN', 'Denmark', 78], ['SEN', 'Senegal', 77], ['TUR', 'Türkiye', 77],
    ['AUT', 'Austria', 77], ['KOR', 'South Korea', 75], ['NOR', 'Norway', 76], ['SCO', 'Scotland', 72], ['WAL', 'Wales', 71], ['IRL', 'Ireland', 70], ['NGA', 'Nigeria', 75],
    ['EGY', 'Egypt', 73], ['KSA', 'Saudi Arabia', 69], ['IRQ', 'Iraq', 68], ['AUS', 'Australia', 72], ['CAN', 'Canada', 74], ['ECU', 'Ecuador', 76], ['CHI', 'Chile', 72],
    ['GRE', 'Greece', 73], ['CZE', 'Czechia', 74], ['POL', 'Poland', 75], ['SRB', 'Serbia', 75], ['SWE', 'Sweden', 74], ['UKR', 'Ukraine', 75], ['GHA', 'Ghana', 72], ['CIV', "Côte d'Ivoire", 76],
  ].map(([code, name, q]) => ({ code, name, q }));

  // Event cards. Each option has outcomes with probability p and effects:
  // rep (permanent), form (next stretch only), q (club squad quality), trust (board), formation (switch), nt (national job)
  const EVENTS = [
    { id: 'star', title: 'Your star wants out', text: 'Your best player has handed in a transfer request.', img: '💼',
      a: { label: 'Cash in and rebuild', outs: [{ p: 0.55, e: { q: 3, trust: 6 }, t: '+3 squad' }, { p: 0.45, e: { form: -3 }, t: '−3 form' }] },
      b: { label: 'Block the move', outs: [{ p: 0.6, e: { form: 2 }, t: '+2 form' }, { p: 0.4, e: { form: -2, trust: -6 }, t: 'Sulking dressing room' }] } },
    { id: 'press', title: 'Heated press conference', text: 'A shocking refereeing call cost you the derby. The cameras are rolling.', img: '🎙️',
      a: { label: 'Blast the officials', outs: [{ p: 0.5, e: { form: 3 }, t: 'Siege mentality +3' }, { p: 0.5, e: { rep: -2, form: -1 }, t: 'Touchline ban −2 REP' }] },
      b: { label: 'Stay diplomatic', outs: [{ p: 1, e: { rep: 1 }, t: '+1 REP' }] } },
    { id: 'data', title: 'Analytics department', text: 'The owner offers a data team — but it means trusting the numbers over your eye.', img: '📊',
      a: { label: 'Go all-in on data', outs: [{ p: 0.7, e: { form: 3, rep: 1 }, t: '+3 form' }, { p: 0.3, e: { form: -1 }, t: 'Overthinking −1' }] },
      b: { label: 'Trust your gut', outs: [{ p: 1, e: { trust: 3 }, t: 'No change' }] } },
    { id: 'youth', title: 'Kids or veterans?', text: 'The academy has a golden generation knocking on the door.', img: '🌱',
      a: { label: 'Blood the kids', outs: [{ p: 0.45, e: { q: 5, rep: 2 }, t: '+5 squad, +2 REP' }, { p: 0.55, e: { form: -3 }, t: 'Growing pains −3' }] },
      b: { label: 'Back the veterans', outs: [{ p: 1, e: { form: 2, q: -2 }, t: '+2 form, −2 squad' }] } },
    { id: 'budget', title: 'Transfer budget row', text: 'The board slashed your budget the day before deadline day.', img: '💶',
      a: { label: 'Demand funds publicly', outs: [{ p: 0.5, e: { q: 5 }, t: '+5 squad' }, { p: 0.5, e: { trust: -30 }, t: 'Board furious' }] },
      b: { label: 'Accept the budget', outs: [{ p: 1, e: { trust: 10 }, t: 'Board trust up' }] } },
    { id: 'shape', title: 'Tactical revolution', text: 'Your shape has been figured out. Analysts suggest a new system.', img: '🧠', shape: true,
      a: { label: 'Switch formation', outs: [{ p: 0.6, e: { form: 3, formation: 1 }, t: 'New shape clicks +3' }, { p: 0.4, e: { form: -3, formation: 1 }, t: 'Teething trouble −3' }] },
      b: { label: 'Stick with your system', outs: [{ p: 1, e: { trust: 5 }, t: 'Board trust up' }] } },
    { id: 'doc', title: 'Documentary crew', text: 'A streaming giant wants all-access cameras for the season.', img: '🎬',
      a: { label: 'Let them in', outs: [{ p: 0.5, e: { rep: 3 }, t: '+3 REP' }, { p: 0.5, e: { form: -2 }, t: 'Distraction −2' }] },
      b: { label: 'Keep doors closed', outs: [{ p: 1, e: { form: 1 }, t: '+1 form' }] } },
    { id: 'science', title: 'Pre-season plan', text: 'Sports science wants a softer pre-season. Your instinct says run them hard.', img: '🏃',
      a: { label: 'Hire specialists', outs: [{ p: 0.8, e: { form: 2 }, t: '+2 form' }, { p: 0.2, e: { trust: -2 }, t: 'Pricey, no gain, −2 trust' }] },
      b: { label: 'Old-school hill runs', outs: [{ p: 0.5, e: { form: 4 }, t: 'Fittest squad +4' }, { p: 0.5, e: { form: -4 }, t: 'Injury crisis −4' }] } },
    { id: 'captain', title: 'Dressing room revolt', text: 'The captain is undermining you in front of the squad.', img: '⚡',
      a: { label: 'Strip the armband', outs: [{ p: 0.5, e: { form: 3, rep: 1 }, t: 'Authority +3' }, { p: 0.5, e: { trust: -25, form: -2 }, t: 'Players side with him' }] },
      b: { label: 'Make peace', outs: [{ p: 1, e: { form: -1 }, t: '−1 form' }] } },
    { id: 'tv', title: 'TV pundit offer', text: 'A broadcaster wants you on their big-match panel.', img: '📺',
      a: { label: 'Take the gig', outs: [{ p: 1, e: { rep: 2, form: -2 }, t: '+2 REP, −2 form' }] },
      b: { label: 'Focus on the job', outs: [{ p: 1, e: { form: 1 }, t: '+1 form' }] } },
    { id: 'wonderkid', title: 'The wonderkid gamble', text: 'Your scouts found a 17-year-old in a lower league. Or there is a proven veteran.', img: '🔭',
      a: { label: 'Gamble on the kid', outs: [{ p: 0.3, e: { q: 6, rep: 2 }, t: '+6 squad, +2 REP' }, { p: 0.7, e: { trust: -2 }, t: 'Not ready yet, −2 trust' }] },
      b: { label: 'Sign the veteran', outs: [{ p: 1, e: { q: 2 }, t: '+2 squad' }] } },
    { id: 'health', title: 'Health warning', text: 'Your doctor says the 18-hour days have to stop.', img: '🩺', minAge: 60,
      a: { label: 'Delegate more', outs: [{ p: 1, e: { form: -1 }, t: '−1 form' }] },
      b: { label: 'Push through', outs: [{ p: 0.7, e: { form: 1 }, t: '+1 form' }, { p: 0.3, e: { rep: -4 }, t: 'Burnout −4 REP' }] } },
    { id: 'rival', title: 'Rival job approach', text: 'A bitter rival tapped you up. Word has leaked.', img: '🕵️',
      a: { label: 'Use it for a new deal', outs: [{ p: 0.6, e: { q: 3, trust: 5 }, t: '+3 squad' }, { p: 0.4, e: { trust: -20 }, t: 'Board feels betrayed' }] },
      b: { label: 'Pledge loyalty', outs: [{ p: 1, e: { trust: 12 }, t: 'Board trust up' }] } },
  ];

  const NT_EVENT = { id: 'nt', title: 'National team calling', text: 'Your federation wants you to lead the country alongside your club job.', img: '🌍',
    a: { label: 'Take the dual role', outs: [{ p: 1, e: { nt: 1, form: -1 }, t: 'Lead your nation, −1 form' }] },
    b: { label: 'Club comes first', outs: [{ p: 1, e: { trust: 8 }, t: 'Board trust up' }] } };

  EVENTS.push(
    { id: 'takeover', title: 'New owners', text: 'A consortium has bought the club. Nobody knows what they want yet.', img: '🏦',
      a: { label: 'Pitch them your vision', outs: [{ p: 0.55, e: { q: 5, trust: 10 }, t: 'War chest +5 squad' }, { p: 0.45, e: { trust: -25 }, t: 'They want their own man' }] },
      b: { label: 'Keep your head down', outs: [{ p: 1, e: { trust: -5 }, t: 'Slight unease' }] } },
    { id: 'protest', title: 'Fans protest at the gates', text: 'Supporters are marching against ticket prices and the owner.', img: '📣',
      a: { label: 'Stand with the fans', outs: [{ p: 0.6, e: { rep: 2, form: 2 }, t: 'Crowd behind you +2' }, { p: 0.4, e: { trust: -20 }, t: 'Owner is livid' }] },
      b: { label: 'Stay out of it', outs: [{ p: 1, e: { form: -1 }, t: 'Toxic atmosphere −1' }] } },
    { id: 'marquee', title: 'Marquee signing', text: 'You can blow the budget on one superstar striker, or spread it across the squad.', img: '✍️',
      a: { label: 'Sign the superstar', outs: [{ p: 0.5, e: { q: 4, rep: 1 }, t: 'He delivers +4 squad' }, { p: 0.5, e: { form: -2 }, t: 'Flop, egos clash −2' }] },
      b: { label: 'Squad depth', outs: [{ p: 1, e: { q: 2 }, t: '+2 squad' }] } },
    { id: 'contract', title: 'Your contract talks', text: 'Your agent says you could double your wages if you play hardball.', img: '🖊️',
      a: { label: 'Play hardball', outs: [{ p: 0.6, e: { trust: -8, rep: 1 }, t: 'Pay rise, board grumbles' }, { p: 0.4, e: { trust: -22 }, t: 'Talks turn sour' }] },
      b: { label: 'Sign on their terms', outs: [{ p: 1, e: { trust: 12 }, t: 'Board trust up' }] } },
    { id: 'tour', title: 'Pre-season tour', text: 'The commercial team booked a money-spinning tour across three continents.', img: '✈️',
      a: { label: 'Go on tour', outs: [{ p: 1, e: { q: 2, form: -2 }, t: '+2 squad, −2 form' }] },
      b: { label: 'Training camp instead', outs: [{ p: 0.7, e: { form: 2 }, t: 'Sharp start +2' }, { p: 0.3, e: { trust: -8 }, t: 'Commercial team furious' }] } },
    { id: 'leak', title: 'Team sheet leak', text: 'Someone keeps leaking your line-up to the press before kick-off.', img: '🔒',
      a: { label: 'Hunt down the mole', outs: [{ p: 0.5, e: { form: 2 }, t: 'Mole found +2' }, { p: 0.5, e: { form: -3 }, t: 'Paranoia −3' }] },
      b: { label: 'Fake team sheets', outs: [{ p: 0.6, e: { form: 2, rep: 1 }, t: 'Mind games +2' }, { p: 0.4, e: { rep: -2 }, t: 'Mocked in the press' }] } },
    { id: 'derby', title: 'Derby day mind games', text: 'The rival manager mocked your tactics on live TV.', img: '🔥',
      a: { label: 'Fire back', outs: [{ p: 0.5, e: { form: 3, rep: 1 }, t: 'Derby won +3' }, { p: 0.5, e: { rep: -2 }, t: 'Lost and laughed at' }] },
      b: { label: 'Let football talk', outs: [{ p: 1, e: { form: 1 }, t: '+1 form' }] } },
    { id: 'injuries', title: 'Injury crisis', text: 'Five first-teamers are out for months. The medical team wants answers.', img: '🩹',
      a: { label: 'Promote academy kids', outs: [{ p: 0.5, e: { q: 3, rep: 1 }, t: 'A star is born +3' }, { p: 0.5, e: { form: -3 }, t: 'Overwhelmed −3' }] },
      b: { label: 'Emergency free agents', outs: [{ p: 1, e: { form: -1 }, t: 'Patched up −1' }] } },
    { id: 'setpiece', title: 'Set-piece guru', text: 'A specialist set-piece coach is available. He is expensive and eccentric.', img: '📐',
      a: { label: 'Hire him', outs: [{ p: 0.75, e: { form: 3 }, t: 'Corner king +3' }, { p: 0.25, e: { form: -1 }, t: 'Clashes with staff' }] },
      b: { label: 'Coach it yourself', outs: [{ p: 0.6, e: { form: 1 }, t: 'Your routines click, +1 form' }, { p: 0.4, e: { trust: 2 }, t: 'Saves money, +2 trust' }] } },
    { id: 'loanarmy', title: 'The loan army', text: 'Twenty young players are out on loan. Bring the best back or cash in?', img: '🔁',
      a: { label: 'Recall the best', outs: [{ p: 0.6, e: { q: 3 }, t: '+3 squad' }, { p: 0.4, e: { form: -1 }, t: 'Not ready yet, −1 form' }] },
      b: { label: 'Sell them on', outs: [{ p: 1, e: { trust: 10, q: 1 }, t: 'Profit, board happy' }] } },
  );

  // Ultimatum is only drawn when board trust is low.
  const ULTIMATUM = { id: 'ultimatum', title: 'Board ultimatum', text: 'The chairman wants results by the end of the season — or you are gone.', img: '⏳',
    a: { label: 'Accept the challenge', outs: [{ p: 1, e: { form: 2, ultimatum: 1 }, t: 'All in · fail and you are out' }] },
    b: { label: 'Resign with dignity', outs: [{ p: 1, e: { resign: 1, rep: -1 }, t: 'Walk away, −1 REP' }] } };

  // More events. Optional "when" limits an event to a situation: big, small, abroad, nt, lower, top.
  const ev = (id, stamp, img, title, text, a, b, extra = {}) => ({ id, stamp, img, title, text, a, b, ...extra });
  const o = (label, ...outs) => ({ label, outs: outs.map(([p, e, t]) => ({ p, e, t })) });
  EVENTS.push(
    ev('bus', 'Matchday', '🚌', 'The team bus breaks down', 'Two hours before kick-off, on the motorway, in the rain.', o('Rally the lads on the hard shoulder', [0.6, { form: 2 }, 'Siege mentality, +2 form'], [0.4, { form: -1 }, 'Arrive flat, −1 form']), o('Demand the game is postponed', [1, { trust: 3 }, 'Board backs you']),),
    ev('agent', 'Transfer window', '💼', 'The super-agent calls', 'He offers you his best client, as long as you take two of his fringe players too.', o('Do the deal', [1, { q: 3, trust: -4, rep: -1 }, '+3 squad, the press smell a rat']), o('Refuse', [1, { rep: 1 }, 'Respected, +1 REP'])),
    ev('betting', 'Integrity unit', '🎰', 'Betting scandal', 'A first-team player is under investigation for betting on matches.', o('Suspend him at once', [1, { q: -2, trust: 6 }, '−2 squad, board approves']), o('Stand by him', [0.5, { form: 1 }, 'He is cleared, +1 form'], [0.5, { rep: -3, trust: -10 }, 'He is banned, −3 REP'])),
    ev('viral', 'Media', '📱', 'Your rant goes viral', 'Your touchline meltdown is the most watched clip in the country.', o('Lean into it', [0.6, { rep: 2 }, 'Cult hero, +2 REP'], [0.4, { trust: -8 }, 'Board embarrassed']), o('Apologise publicly', [1, { trust: 4 }, 'Board trust up'])),
    ev('fixtures', 'Training ground', '📅', 'Fixture pile-up', 'Seven games in twenty days. The physios are worried.', o('Rotate heavily', [1, { q: 1, form: -1 }, 'Fresh legs, −1 form']), o('Ride your best XI', [0.6, { form: 2 }, '+2 form'], [0.4, { q: -3 }, 'Injuries, −3 squad'])),
    ev('legend', 'Boardroom', '🧓', 'A club legend wants in', 'A former great wants a coaching role on your staff.', o('Bring him in', [0.7, { trust: 8, form: 1 }, 'Fans love it, +1 form'], [0.3, { trust: -6 }, 'He undermines you']), o('Politely decline', [1, { trust: -3 }, 'A few grumbles'])),
    ev('investor', 'Boardroom', '🛥️', 'Mystery investor', 'A buyer nobody has heard of promises millions.', o('Back the takeover', [0.5, { q: 8, trust: 10 }, 'Money pours in, +8 squad'], [0.5, { trust: -15, q: -2 }, 'Deal collapses, chaos']), o('Urge caution', [1, { trust: 3 }, 'Board trust up']), { when: 'small' }),
    ev('youthcup', 'Academy', '🎓', 'The kids win the youth cup', 'Three academy players look ready.', o('Promote all three', [0.4, { q: 4, rep: 1 }, '+4 squad, +1 REP'], [0.6, { form: -1 }, 'Too soon, −1 form']), o('Loan them out first', [1, { q: 1 }, '+1 squad later'])),
    ev('deadline', 'Transfer window', '⏰', 'Deadline-day panic', 'A striker becomes available at 10:58 pm. Overpriced, but available.', o('Sign him', [0.5, { q: 3, trust: -3 }, '+3 squad, −3 trust'], [0.5, { trust: -6 }, 'Flop, −6 trust']), o('Hold your nerve', [1, { form: 1 }, 'Squad trusts you, +1 form'])),
    ev('drought', 'Dressing room', '🥅', 'Striker goal drought', 'Your number nine has not scored in eleven games.', o('Drop him', [0.6, { form: 2 }, 'Replacement fires, +2 form'], [0.4, { trust: -6 }, 'He sulks, −6 trust']), o('Back him publicly', [0.5, { form: 2 }, 'He scores a hat-trick'], [0.5, { form: -1 }, 'Still nothing'])),
    ev('camp', 'Training ground', '☀️', 'Warm-weather camp', 'The winter break is coming. Dubai has spare training pitches.', o('Book the camp', [1, { form: 1, trust: -2 }, '+1 form, the board winces at the bill']), o('Stay home and graft', [0.5, { form: 1 }, '+1 form'], [0.5, { trust: 2 }, 'Money saved, +2 trust'])),
    ev('referee', 'Media', '🟨', 'Refereeing howler', 'A clear penalty denied in the last minute. The cameras want you.', o('Blast the referee', [0.5, { rep: 1 }, 'Fans love it, +1 REP'], [0.5, { form: -2 }, 'Touchline ban, −2 form']), o('Bite your tongue', [1, { trust: 3 }, 'Dignified, board approves'])),
    ev('mentor', 'Personal', '🧠', 'Your old mentor calls', 'The coach who gave you your first chance has advice, if you want it.', o('Listen carefully', [1, { form: 1, rep: 1 }, '+1 form, +1 REP']), o('Trust your own ideas', [0.6, { rep: 2 }, 'Your way works, +2 REP'], [0.4, { trust: 1 }, 'Quietly respected, +1 trust']), { minAge: 48 }),
    ev('poach', 'Transfer window', '🧲', 'A giant wants your star', 'A top club has bid for your best player. He wants to go.', o('Sell and reinvest', [1, { q: -2, trust: 6 }, '−2 squad, big profit']), o('Refuse to sell', [0.6, { form: 1 }, 'He stays and delivers'], [0.4, { trust: -5, form: -1 }, 'He sulks all season']), { when: 'small' }),
    ev('song', 'Fans', '🎶', 'The fans write you a song', 'It is catchy, slightly rude and sung at every home game.', o('Join in on the touchline', [1, { rep: 1 }, '+1 REP']), o('Stay humble', [1, { trust: 3 }, 'Board trust up'])),
    ev('socials', 'Media', '📸', 'Social media storm', 'A player posted something very stupid at 2 am.', o('Fine him heavily', [1, { trust: 4, form: -1 }, 'Discipline, −1 form']), o('Deal with it privately', [0.6, { trust: 1 }, 'It blows over, +1 trust'], [0.4, { rep: -2 }, 'Story runs for weeks, −2 REP'])),
    ev('meddling', 'Boardroom', '👔', 'The owner picks the team', 'The owner has sent you his starting XI. Again.', o('Refuse point-blank', [0.5, { rep: 2 }, 'You win the power struggle'], [0.5, { trust: -14 }, 'Owner furious, −14 trust']), o('Quietly compromise', [1, { form: -2, trust: 6 }, '−2 form, +6 trust']), { when: 'big' }),
    ev('release', 'Federation', '🏳️', 'Club versus country', 'Your club and your national team both want the same injured star.', o('Side with the club', [1, { trust: 6, rep: -1 }, 'Club grateful, federation cool']), o('Side with the country', [1, { trust: -6, rep: 2 }, 'Patriot, +2 REP']), { when: 'nt' }),
    ev('language', 'Personal', '🗣️', 'Lost in translation', 'Half the dressing room does not understand your team talks.', o('Learn the language properly', [1, { form: 1, trust: 4 }, 'Players respect it, +1 form']), o('Rely on an interpreter', [0.6, { trust: -1 }, 'It mostly works, −1 trust'], [0.4, { form: -2 }, 'Messages get lost, −2 form']), { when: 'abroad' }),
    ev('homesick', 'Personal', '🏡', 'Your family is homesick', 'Life abroad is harder for them than for you.', o('Move them over properly', [1, { trust: 3, form: 1 }, 'Settled, +1 form']), o('Fly home every weekend', [0.7, { form: -1 }, 'Tired, −1 form'], [0.3, { rep: -1 }, 'Rumours you want out']), { when: 'abroad' }),
    ev('stadium', 'Boardroom', '🏚️', 'The stadium is crumbling', 'Safety inspectors have closed a stand.', o('Use the transfer budget for repairs', [1, { q: -2, trust: 6 }, '−2 squad, +6 trust']), o('Leave it to the board', [0.6, { trust: 2 }, 'They sort it out, +2 trust'], [0.4, { trust: -10 }, 'Points deduction threat']), { when: 'lower' }),
    ev('cuprun', 'Matchday', '🏟️', 'Giant-killing draw', 'You have drawn a giant in the cup. The whole town is buzzing.', o('Go for glory', [0.4, { rep: 3, form: 1 }, 'Giant killed, +3 REP'], [0.6, { form: -1 }, 'Brave defeat, −1 form']), o('Rest your best players', [1, { form: 1 }, 'League focus, +1 form']), { when: 'small' }),
    ev('heir', 'Boardroom', '🪑', 'Grooming a successor', 'The board wants you to mentor your eventual replacement.', o('Agree and plan ahead', [1, { trust: 10, rep: -1 }, '+10 trust']), o('Refuse, you are not done', [1, { trust: -6, form: 1 }, 'Point to prove, +1 form']), { minAge: 60 }),
    ev('tech', 'Analytics', '📡', 'Tracking technology', 'A start-up offers player-tracking vests and AI match analysis.', o('Invest in it', [0.5, { q: 2, form: 1 }, '+2 squad, +1 form'], [0.5, { trust: -4 }, 'Expensive gimmick']), o('Old-school coaching', [1, { form: 1 }, '+1 form'])),
    ev('psych', 'Training ground', '🧘', 'Penalty misery', 'Your side has lost three shootouts in a row.', o('Hire a sports psychologist', [0.6, { form: 2 }, '+2 form'], [0.4, { trust: -2 }, 'Money wasted, −2 trust']), o('Practise penalties for hours', [1, { form: 1 }, '+1 form'])),
    ev('brawl', 'Discipline', '🥊', 'Derby brawl', 'A 22-man brawl at full time. The league is investigating.', o('Take responsibility', [1, { trust: 5, rep: -1 }, 'Board respects it']), o('Blame the opposition', [0.5, { rep: 1 }, 'Fans love it'], [0.5, { form: -2 }, 'Suspensions, −2 form'])),
    ev('rushback', 'Medical', '🩹', 'Rush the star back?', 'Your best player could return early for the run-in. The physios say no.', o('Rush him back', [0.5, { form: 2 }, 'He wins the big games'], [0.5, { q: -3 }, 'Breaks down, −3 squad']), o('Protect him', [1, { form: -1 }, '−1 form'])),
    ev('pundit', 'Media', '📺', 'A pundit goes for you', 'A former player calls your tactics "embarrassing" on live TV.', o('Hit back in the press', [0.5, { rep: 2 }, 'You win the argument'], [0.5, { rep: -2 }, 'It backfires']), o('Ignore it', [1, { trust: 2 }, 'Calm, +2 trust'])),
    ev('audio', 'Media', '🎙️', 'Leaked dressing-room audio', 'Your half-time rant has been leaked to a newspaper.', o('Deny it', [0.5, { rep: -1 }, 'Story fades, −1 REP'], [0.5, { trust: -8 }, 'It is proven real']), o('Own it', [1, { rep: -1, form: 1 }, 'Players rally, +1 form'])),
    ev('bonus', 'Dressing room', '💰', 'Squad bonus row', 'The players want bigger bonuses for the run-in.', o('Pay up', [1, { trust: -6, form: 2 }, '+2 form, −6 trust']), o('Refuse', [0.6, { form: -1 }, 'Grumbling, −1 form'], [0.4, { trust: 3 }, 'They get on with it, +3 trust'])),
    ev('charity', 'Community', '🤝', 'Charity match invite', 'A legends game for a local hospital, in the middle of the season.', o('Play in it', [1, { rep: 1, form: -1 }, '+1 REP, −1 form']), o('Send a donation instead', [1, { trust: 1 }, 'Quietly respected'])),
    ev('affair', 'Tabloids', '💋', "The chairman's wife", 'She has been lingering after every home game, and the rumours have started. A photographer is always nearby.', o('Start an affair', [0.55, { trust: 20, form: 3, rep: 1 }, 'Never caught. She has the chairman’s ear: +20 trust, +3 form'], [0.45, { sack: 1, rep: -5 }, 'Caught. The chairman sacks you on the spot']), o('Keep it strictly professional', [1, { trust: 3 }, 'The chairman never knows how close it came, +3 trust']), { minAge: 40 }),
    ev('ownergoal', 'Boardroom', '🎯', 'The owner wants the title', 'A new five-year plan has become a one-year plan.', o('Promise the title', [0.4, { form: 2, rep: 1 }, 'Everyone buys in'], [0.6, { trust: -8 }, 'Expectations crush you']), o('Manage expectations', [1, { trust: 2 }, 'Sensible, +2 trust']), { when: 'top' }),
  );

  // Traits: two picked at setup. Effects are read by the engine.
  // Traits: two are dealt on a wheel at the start of every career. Each is worth about the same over a career.
  const TRAITS = {
    tactician: { name: 'Tactician', icon: '🧠', desc: 'A match-strength edge every season, wherever you are.' },
    motivator: { name: 'Motivator', icon: '🔥', desc: 'Flying starts: big form boost and extra board trust in your first season at every club.' },
    youth: { name: 'Youth developer', icon: '🌱', desc: 'Your squads get better every season you stay.' },
    media: { name: 'Media darling', icon: '🎙️', desc: 'More REP from every success, and better odds with the press.' },
    disciplinarian: { name: 'Disciplinarian', icon: '📏', desc: 'A drilled squad: a little stronger every season. Rows go your way, and setbacks never cost form.' },
    dealer: { name: 'Wheeler-dealer', icon: '🤝', desc: 'Every new club gets an instant squad upgrade. Better transfer deals and a bigger budget.' },
    firefighter: { name: 'Firefighter', icon: '🧯', desc: 'A big strength boost at clubs expected to struggle.' },
    biggame: { name: 'Big-game coach', icon: '🎯', desc: 'Far more cup and continental runs, and an edge in finals.' },
    loyalist: { name: 'Loyalist', icon: '🏠', desc: 'From your third season at a club, board trust and REP grow every year.' },
    thickskin: { name: 'Thick skin', icon: '🛡️', desc: 'Bad results cost much less board trust. Hard to sack.' },
    globetrotter: { name: 'Globetrotter', icon: '🌍', desc: 'Extra strength managing outside your own country.' },
    homehero: { name: 'Home hero', icon: '🏟️', desc: 'Extra strength managing in your own country, and your nation calls sooner.' },
    clutch: { name: 'Clutch', icon: '⏱️', desc: 'Title races go your way: you rarely get pipped, and the final day is easier.' },
    promoter: { name: 'Promotion specialist', icon: '🚀', desc: 'A huge strength boost in leagues with promotion, and double REP for going up.' },
    networker: { name: 'Networker', icon: '📇', desc: 'Boards trust you from day one, and a sacking never leaves you out in the cold.' },
  };
  // Which events each trait tilts in your favour.
  const TRAIT_EVENTS = { media: ['press', 'doc', 'tv', 'derby', 'leak', 'viral', 'referee', 'pundit', 'audio'], disciplinarian: ['captain', 'star', 'leak', 'contract', 'betting', 'socials', 'brawl', 'bonus'], dealer: ['budget', 'wonderkid', 'star', 'marquee', 'loanarmy', 'takeover', 'agent', 'deadline', 'poach', 'investor'], youth: ['youth', 'injuries', 'wonderkid', 'loanarmy', 'youthcup'], motivator: ['protest', 'derby', 'captain', 'bus', 'drought', 'psych', 'cuprun'] };

  // Tactical instructions: 0/1/2. Each philosophy has an ideal setting.
  const INSTRUCTIONS = {
    tempo: { name: 'Tempo', opts: ['Patient', 'Balanced', 'Fast'] },
    line: { name: 'Defensive line', opts: ['Deep', 'Mid', 'High'] },
    width: { name: 'Width', opts: ['Narrow', 'Balanced', 'Wide'] },
  };
  const IDEAL = { possession: { tempo: 0, line: 2, width: 2 }, press: { tempo: 2, line: 2, width: 1 }, counter: { tempo: 2, line: 0, width: 0 }, direct: { tempo: 2, line: 1, width: 2 }, defensive: { tempo: 0, line: 0, width: 0 } };

  // Portrait options (all drawn as SVG in game.js).
  const LOOK = {
    skin: ['#f6d7c3', '#eac09f', '#d39a72', '#b07650', '#8a5636', '#5e3a24'],
    hair: ['Bald', 'Buzz', 'Side part', 'Slicked', 'Curly', 'Long', 'Grey fox'],
    hairColor: ['#1b1411', '#4a2f1d', '#8b5a2b', '#c9a15a', '#9aa0a6', '#e8e4dc'],
    beard: ['None', 'Stubble', 'Moustache', 'Goatee', 'Full beard'],
    glasses: ['None', 'Round', 'Square'],
    outfit: ['Suit & tie', 'Tracksuit', 'Long coat', 'Gilet', 'Hoodie'],
    outfitColor: ['#111827', '#1e3a8a', '#7f1d1d', '#14532d', '#e5e7eb', '#6b21a8'],
  };
  const NICKNAMES = ['', 'The Professor', 'The Tinkerman', 'The Special One', 'The General', 'The Gaffer', 'The Alchemist', 'The Architect', 'Mr. Pragmatic', 'The Firestarter', 'The Philosopher'];

  // Achievements persist across careers.
  const ACHIEVEMENTS = [
    ['silverware', 'Silverware', 'Win your first trophy'], ['champions', 'Champions', 'Win a league title'], ['continent', 'Kings of the Continent', 'Win the Champions League or Libertadores'],
    ['double', 'The Double', 'League and cup in the same season'], ['treble', 'The Treble', 'League, cup and a continental trophy (either one) in the same season'], ['promoted', 'Going Up', 'Win promotion'],
    ['escape', 'Great Escape', 'Survive at a club tipped for relegation'], ['underdog', 'Fairytale', 'Win a title with a club expected to finish 5th or lower'], ['world', 'International Glory', 'Win a tournament with a national team'],
    ['globetrotter', 'Globetrotter', 'Manage in four different countries'], ['icon', 'One-Club Icon', 'Spend 10 seasons at one club'], ['survivor', 'Survivor', 'Get sacked three times and keep going'],
    ['centurion', 'Five Hundred', 'Win 500 games'], ['elite', 'Elite', 'Reach 80 REP'], ['legend', 'Living Legend', 'Reach 95 REP'],
    ['shapeshifter', 'Shape-shifter', 'Use four different formations'], ['home', 'Hometown Hero', 'Win a title in your own country'], ['marathon', 'Untouchable', 'Reach 75 without ever being sacked'],
    ['worldcup', 'World Champion', 'Win the World Cup'], ['shootout', 'Ice Cold', 'Win a final on penalties'], ['finalday', 'Squeaky Bum Time', 'Win the league on the final day'], ['allgoals', 'Mission Complete', 'Complete all three career goals'],
    ['moty', 'Manager of the Year', 'Win a league Manager of the Year award'], ['worldmoty', 'Best in the World', 'Win World Manager of the Year'], ['bigmoney', 'Show Me the Money', 'Take a big-money job'],
    ['rare', 'Unlikely Beginnings', 'Start your career from an unusual route'], ['seventyfive', 'Still Going at 75', 'Manage until 75'], ['outontop', 'Out on Top', 'Retire straight after winning a trophy'],
    ['continents', 'Three Continents', 'Manage clubs on three continents'], ['hundred', 'The Hundred Club', 'Reach 100 points in a league season'], ['invincible', 'Invincibles', 'Go a league season unbeaten'],
    ['thousand', 'A Thousand Games', 'Manage 1,000 games'], ['reinvent', 'Reinvented', 'Change your style of play mid-career'],
  ].map(([id, name, desc]) => ({ id, name, desc }));
  // Every league and every promotion, then the strange careers in between.
  const COUNTRY = c => { const n = NATIONS.find(x => x.code === c); return n ? n.name : c; };
  Object.entries(LEAGUES).forEach(([k, L]) => ACHIEVEMENTS.push({ id: 'lg_' + k, name: `${L.name === 'National' ? 'Championnat National' : L.name} champions`, desc: `Win the league title in ${L.name} (${COUNTRY(L.c)})`, group: 'league' }));
  Object.entries(LEAGUES).filter(([, L]) => L.up).forEach(([k, L]) => ACHIEVEMENTS.push({ id: 'up_' + k, name: `Up from ${L.name}`, desc: `Win promotion from ${L.name} (${COUNTRY(L.c)})`, group: 'promo' }));
  [
    ['bigfive', 'The Big Five', 'Win the league in England, Spain, Italy, Germany and France'], ['conquistador', 'Conquistador', 'Win league titles in three different countries'],
    ['fullclimb', 'The Full Climb', 'Take one club up from League One, up from the Championship, then win the Premier League'], ['uptochamps', 'Promoted to Champions', 'Win a top-flight title with a club you promoted'],
    ['miracle', '5000 to 1', 'Win a top-flight title with a club tipped to finish 10th or lower'], ['oldfirm', 'Break the Old Firm', 'Win the Scottish Premiership with anyone but Celtic or Rangers'],
    ['smallfish', 'Small Fish, Big Pond', 'Win the Champions League with a club from outside the big five leagues'], ['relegated', 'Going Down', 'Get relegated'],
    ['bottom', 'Wooden Spoon', 'Finish bottom of a league'], ['yoyo', 'Yo-Yo', 'Get relegated and promoted with the same club'],
    ['tentitles', 'Serial Winner', 'Win ten league titles'], ['threepeat', 'Three-Peat', 'Win the league three seasons in a row with the same club'],
    ['journeyman', 'Journeyman', 'Be head coach at ten different clubs'], ['younggun', 'Young Gun', 'Win a league title before you turn 43'],
    ['oldmaster', 'Never Too Old', 'Win a trophy at 70 or older'], ['cupsthree', 'Cup Collector', 'Win domestic cups in three different countries'],
    ['longshot', 'Against All Odds', 'Qualify for a tournament with less than a 35% chance'], ['dnq', 'Watching From Home', 'Fail to qualify for a tournament'],
    ['ntsacked', 'Thanks for Nothing', 'Get sacked by a national federation'], ['goldkid', 'Struck Gold', 'Sign an elite wonderkid'],
    ['flopkid', 'Never Kicked On', 'Sign a wonderkid who turns out to be a flop'], ['sixkids', 'Six Continents', 'Sign a wonderkid from every continent'],
    ['marquee', 'Marquee Man', 'Sign a marquee player'],
  ].forEach(([id, name, desc]) => ACHIEVEMENTS.push({ id, name, desc, group: 'odd' }));

  // Sorted into categories for the achievements panel.
  const ACH_CATS = [
    ['trophies', '🏆', 'Trophies', 'silverware champions continent double treble shootout finalday hundred invincible tentitles threepeat cupsthree bigfive conquistador home'],
    ['clubs', '🧭', 'Clubs and journeys', 'promoted escape underdog miracle uptochamps fullclimb oldfirm smallfish globetrotter continents journeyman icon bigmoney'],
    ['lows', '📉', 'Highs and lows', 'survivor relegated bottom yoyo marathon outontop'],
    ['career', '⏳', 'Career milestones', 'centurion thousand elite legend moty worldmoty allgoals younggun oldmaster seventyfive rare shapeshifter reinvent'],
    ['intl', '🌍', 'International', 'world worldcup longshot dnq ntsacked'],
    ['market', '✍', 'Transfers', 'goldkid flopkid sixkids marquee'],
    ['league', '🥇', 'Win every league', ''],
    ['promo', '⬆', 'Go up from every league', ''],
  ].map(([k, ico, name, ids]) => ({ k, ico, name, ids: ids.split(' ').filter(Boolean) }));
  ACHIEVEMENTS.forEach(a => { a.cat = a.group === 'league' || a.group === 'promo' ? a.group : (ACH_CATS.find(c => c.ids.includes(a.id)) || ACH_CATS[3]).k; });

  window.DUGOUT_DATA = { MOVED, FORMATIONS, PHILOSOPHIES, BACKGROUNDS, LEAGUES, CLUBS, NATIONS, EVENTS, NT_EVENT, ULTIMATUM, TRAITS, TRAIT_EVENTS, INSTRUCTIONS, IDEAL, LOOK, NICKNAMES, ACHIEVEMENTS, ACH_CATS };
})();
