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
    USA1: { name: 'MLS', c: 'USA', size: 29, games: 34, lo: 52, hi: 72 },
    BRA1: { name: 'Série A', c: 'BRA', size: 20, games: 38, lo: 58, hi: 80, cont: true },
    ARG1: { name: 'Liga Profesional', c: 'ARG', size: 28, games: 27, lo: 55, hi: 78, cont: true },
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
  const CLUBS = C.map(([name, short, league, q, p, s, profile], i) => ({ id: 'c' + i, name, short, league, q, p, s, profile }));

  // [code, name, strength, confederation]
  const NATIONS = [
    ['ARG', 'Argentina', 90], ['FRA', 'France', 90], ['ESP', 'Spain', 89], ['ENG', 'England', 88], ['BRA', 'Brazil', 87], ['POR', 'Portugal', 86], ['GER', 'Germany', 85],
    ['NED', 'Netherlands', 84], ['BEL', 'Belgium', 82], ['ITA', 'Italy', 83], ['CRO', 'Croatia', 81], ['URU', 'Uruguay', 80], ['COL', 'Colombia', 79], ['MAR', 'Morocco', 80],
    ['USA', 'United States', 77], ['MEX', 'Mexico', 76], ['JPN', 'Japan', 78], ['SUI', 'Switzerland', 78], ['DEN', 'Denmark', 78], ['SEN', 'Senegal', 77], ['TUR', 'Türkiye', 77],
    ['AUT', 'Austria', 77], ['KOR', 'South Korea', 75], ['NOR', 'Norway', 76], ['SCO', 'Scotland', 72], ['WAL', 'Wales', 71], ['IRL', 'Ireland', 70], ['NGA', 'Nigeria', 75],
    ['EGY', 'Egypt', 73], ['KSA', 'Saudi Arabia', 69], ['IRQ', 'Iraq', 68], ['AUS', 'Australia', 72], ['CAN', 'Canada', 74], ['ECU', 'Ecuador', 76], ['CHI', 'Chile', 72],
    ['GRE', 'Greece', 73], ['POL', 'Poland', 75], ['SRB', 'Serbia', 75], ['SWE', 'Sweden', 74], ['UKR', 'Ukraine', 75], ['GHA', 'Ghana', 72], ['CIV', "Côte d'Ivoire", 76],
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
      a: { label: 'Hire specialists', outs: [{ p: 0.8, e: { form: 2 }, t: '+2 form' }, { p: 0.2, e: {}, t: 'No change' }] },
      b: { label: 'Old-school hill runs', outs: [{ p: 0.5, e: { form: 4 }, t: 'Fittest squad +4' }, { p: 0.5, e: { form: -4 }, t: 'Injury crisis −4' }] } },
    { id: 'captain', title: 'Dressing room revolt', text: 'The captain is undermining you in front of the squad.', img: '⚡',
      a: { label: 'Strip the armband', outs: [{ p: 0.5, e: { form: 3, rep: 1 }, t: 'Authority +3' }, { p: 0.5, e: { trust: -25, form: -2 }, t: 'Players side with him' }] },
      b: { label: 'Make peace', outs: [{ p: 1, e: { form: -1 }, t: '−1 form' }] } },
    { id: 'tv', title: 'TV pundit offer', text: 'A broadcaster wants you on their big-match panel.', img: '📺',
      a: { label: 'Take the gig', outs: [{ p: 1, e: { rep: 2, form: -2 }, t: '+2 REP, −2 form' }] },
      b: { label: 'Focus on the job', outs: [{ p: 1, e: { form: 1 }, t: '+1 form' }] } },
    { id: 'wonderkid', title: 'The wonderkid gamble', text: 'Your scouts found a 17-year-old in a lower league. Or there is a proven veteran.', img: '🔭',
      a: { label: 'Gamble on the kid', outs: [{ p: 0.3, e: { q: 6, rep: 2 }, t: '+6 squad, +2 REP' }, { p: 0.7, e: {}, t: 'No change' }] },
      b: { label: 'Sign the veteran', outs: [{ p: 1, e: { q: 2 }, t: '+2 squad' }] } },
    { id: 'health', title: 'Health warning', text: 'Your doctor says the 18-hour days have to stop.', img: '🩺', minAge: 52,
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
      b: { label: 'Coach it yourself', outs: [{ p: 1, e: {}, t: 'No change' }] } },
    { id: 'loanarmy', title: 'The loan army', text: 'Twenty young players are out on loan. Bring the best back or cash in?', img: '🔁',
      a: { label: 'Recall the best', outs: [{ p: 0.6, e: { q: 3 }, t: '+3 squad' }, { p: 0.4, e: {}, t: 'Not ready yet' }] },
      b: { label: 'Sell them on', outs: [{ p: 1, e: { trust: 10, q: 1 }, t: 'Profit, board happy' }] } },
  );

  // Ultimatum is only drawn when board trust is low.
  const ULTIMATUM = { id: 'ultimatum', title: 'Board ultimatum', text: 'The chairman wants results by the end of the season — or you are gone.', img: '⏳',
    a: { label: 'Accept the challenge', outs: [{ p: 1, e: { form: 2, ultimatum: 1 }, t: 'All in · fail and you are out' }] },
    b: { label: 'Resign with dignity', outs: [{ p: 1, e: { resign: 1, rep: -1 }, t: 'Walk away, −1 REP' }] } };

  // Traits: two picked at setup. Effects are read by the engine.
  const TRAITS = {
    tactician: { name: 'Tactician', icon: '🧠', desc: 'A small match-strength edge every season.' },
    motivator: { name: 'Motivator', icon: '🔥', desc: 'Fast starts at every new club, and boards like you.' },
    youth: { name: 'Youth developer', icon: '🌱', desc: 'Squads improve faster under you.' },
    media: { name: 'Media darling', icon: '🎙️', desc: '+15% REP from success. Better odds with the press.' },
    disciplinarian: { name: 'Disciplinarian', icon: '📏', desc: 'Better odds in dressing-room rows. Boards start warier.' },
    dealer: { name: 'Wheeler-dealer', icon: '🤝', desc: 'Transfer gambles pay off more often and bigger.' },
    firefighter: { name: 'Firefighter', icon: '🧯', desc: '+2 strength at clubs expected to struggle.' },
    biggame: { name: 'Big-game coach', icon: '🎯', desc: '+35% chance in cups and continental runs.' },
    loyalist: { name: 'Loyalist', icon: '🏠', desc: 'Board trust and REP grow the longer you stay.' },
  };
  // Which events each trait tilts in your favour.
  const TRAIT_EVENTS = { media: ['press', 'doc', 'tv', 'derby', 'leak'], disciplinarian: ['captain', 'star', 'leak', 'contract'], dealer: ['budget', 'wonderkid', 'star', 'marquee', 'loanarmy', 'takeover'], youth: ['youth', 'injuries', 'wonderkid', 'loanarmy'], motivator: ['protest', 'derby', 'captain'] };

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
    ['silverware', 'Silverware', 'Win your first trophy'], ['champions', 'Champions', 'Win a league title'], ['continent', 'Kings of the Continent', 'Win the Champions Cup'],
    ['double', 'The Double', 'League and cup in the same season'], ['treble', 'The Treble', 'League, cup and Champions Cup in one season'], ['promoted', 'Going Up', 'Win promotion'],
    ['escape', 'Great Escape', 'Survive at a club tipped for relegation'], ['underdog', 'Fairytale', 'Win a title with a club expected to finish 5th or lower'], ['world', 'International Glory', 'Win a tournament with a national team'],
    ['globetrotter', 'Globetrotter', 'Manage in four different countries'], ['icon', 'One-Club Icon', 'Spend 10 seasons at one club'], ['survivor', 'Survivor', 'Get sacked three times and keep going'],
    ['centurion', 'Five Hundred', 'Win 500 games'], ['elite', 'Elite', 'Reach 80 REP'], ['legend', 'Living Legend', 'Reach 95 REP'],
    ['shapeshifter', 'Shape-shifter', 'Use four different formations'], ['home', 'Prophet at Home', 'Win a title in your own country'], ['marathon', 'Untouchable', 'Reach 70 without ever being sacked'],
  ].map(([id, name, desc]) => ({ id, name, desc }));

  window.DUGOUT_DATA = { FORMATIONS, PHILOSOPHIES, BACKGROUNDS, LEAGUES, CLUBS, NATIONS, EVENTS, NT_EVENT, ULTIMATUM, TRAITS, TRAIT_EVENTS, INSTRUCTIONS, IDEAL, LOOK, NICKNAMES, ACHIEVEMENTS };
})();
