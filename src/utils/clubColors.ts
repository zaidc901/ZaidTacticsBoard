import { premierLeagueTeams } from '../data/premierLeagueSquads';

export type ClubColors = { primary: string; secondary: string; presetId?: string };
const norm = (name: string) => name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/\b(fc|afc|cf|the|football club)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const ALIASES: Record<string, string> = { 'man utd': 'manchester united', 'man united': 'manchester united', 'man city': 'manchester city', spurs: 'tottenham hotspur', tottenham: 'tottenham hotspur', brighton: 'brighton and hove albion', 'nottm forest': 'nottingham forest', newcastle: 'newcastle united', bournemouth: 'bournemouth', leeds: 'leeds united', wolves: 'wolverhampton wanderers', 'west ham': 'west ham united' };
// Recent Premier League clubs that are not in this season's board presets.
const EXTRA: Record<string, [string, string]> = { 'wolverhampton wanderers': ['#fdb913', '#231f20'], 'west ham united': ['#7a263a', '#1bb1e7'], burnley: ['#6c1d45', '#99d6ea'], 'leicester city': ['#003090', '#fdbe11'], southampton: ['#d71920', '#ffffff'], 'luton town': ['#f78f1e', '#002d62'], 'sheffield united': ['#ee2737', '#000000'] };

/** Club colours for charts and hints. Matches board presets by name; unknown clubs get a stable colour. */
export function clubColors(name: string): ClubColors {
  const key = ALIASES[norm(name)] ?? norm(name);
  const team = premierLeagueTeams.find(t => norm(t.name) === key) ?? premierLeagueTeams.find(t => { const n = norm(t.name); return n.length > 4 && (key.startsWith(n) || n.startsWith(key)); });
  if (team) return { primary: team.primaryColor, secondary: team.secondaryColor, presetId: team.id };
  const extra = EXTRA[key];
  if (extra) return { primary: extra[0], secondary: extra[1] };
  let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { primary: `hsl(${h % 360} 62% 48%)`, secondary: '#ffffff' };
}
