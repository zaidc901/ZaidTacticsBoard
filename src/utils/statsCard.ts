import type { PlayerStats } from '../types/stats';
import { formatStat } from './statsMetrics';
import { labelAnchor, RADAR_GROUPS, topStrengths, type PlayerRadar } from './statsRadar';

export const CARD_WIDTH = 1080, CARD_HEIGHT = 1350;
const ACCENT = '#2de2a6';
const BG = '#090d12', INK = '#f2f5f7', MUTED = '#8b98a5', LINE = '#1f2a35';
// One accent hue; groups are told apart by lightness on the card.
const GROUP_TINTS = ['#2de2a6', '#7bf0c9', '#1fa57a', '#c3f8e6'];
const FONT = 'Inter, "Segoe UI", system-ui, Arial, sans-serif';

export type CardInput = { player: PlayerStats; radar: PlayerRadar; context: string; attribution: string };

function fitText(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, maxWidth: number) {
  let s = size;
  do { ctx.font = `${weight} ${s}px ${FONT}`; } while (ctx.measureText(text).width > maxWidth && (s -= 2) > 24);
  return s;
}
function sector(ctx: CanvasRenderingContext2D, cx: number, cy: number, inner: number, outer: number, start: number, end: number) {
  // Canvas angles start at 3 o'clock; ours start at 12 o'clock.
  const a = start - Math.PI / 2, b = end - Math.PI / 2;
  ctx.beginPath(); ctx.arc(cx, cy, outer, a, b); ctx.arc(cx, cy, inner, b, a, true); ctx.closePath();
}

export function drawPlayerCard(ctx: CanvasRenderingContext2D, { player, radar, context, attribution }: CardInput) {
  const W = CARD_WIDTH, H = CARD_HEIGHT, pad = 72;
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#111922'); bg.addColorStop(1, BG);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = ACCENT; ctx.fillRect(0, 0, W, 10);
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';

  ctx.fillStyle = ACCENT; ctx.font = `700 24px ${FONT}`;
  ctx.fillText(context.toUpperCase(), pad, 92);
  fitText(ctx, player.name, 800, 84, W - pad * 2);
  ctx.fillStyle = INK; ctx.fillText(player.name, pad, 186);
  ctx.fillStyle = MUTED; fitText(ctx, player.club, 500, 34, W - pad * 2); ctx.fillText(player.club, pad, 238);

  const chips = [player.role, `${Math.round(player.minutes).toLocaleString('en-GB')} min`, `${player.appearances} apps`];
  let x = pad; ctx.font = `700 24px ${FONT}`;
  for (const chip of chips) {
    const w = ctx.measureText(chip).width + 36;
    ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x, 268, w, 46, 23); ctx.stroke();
    ctx.fillStyle = INK; ctx.fillText(chip, x + 18, 299); x += w + 12;
  }

  // Radar
  const cx = W / 2, cy = 680, outer = 250, inner = 42, n = radar.slices.length, step = Math.PI * 2 / Math.max(n, 1), gap = n > 1 ? 0.022 : 0;
  ctx.strokeStyle = LINE; ctx.lineWidth = 2;
  for (const p of [25, 50, 75, 100]) { ctx.setLineDash(p === 100 ? [] : [4, 8]); ctx.beginPath(); ctx.arc(cx, cy, inner + (outer - inner) * p / 100, 0, Math.PI * 2); ctx.stroke(); }
  ctx.setLineDash([]);
  radar.slices.forEach((s, i) => {
    const start = i * step + gap, end = (i + 1) * step - gap, mid = (start + end) / 2;
    const tint = GROUP_TINTS[RADAR_GROUPS.findIndex(g => g.group === s.group)] ?? ACCENT;
    ctx.fillStyle = '#ffffff0d'; sector(ctx, cx, cy, inner, outer, start, end); ctx.fill();
    if (s.percentile !== null) {
      ctx.fillStyle = tint; sector(ctx, cx, cy, inner, inner + (outer - inner) * s.percentile / 100, start, end); ctx.fill();
    }
    const lr = outer + 26, lx = cx + lr * Math.sin(mid), ly = cy - lr * Math.cos(mid), anchor = labelAnchor(mid);
    // Top labels sit above the point, bottom ones below it, side ones centred on it.
    const top = Math.cos(mid) > 0.5 ? -46 : Math.cos(mid) < -0.5 ? 4 : -20;
    ctx.textAlign = anchor === 'start' ? 'left' : anchor === 'end' ? 'right' : 'center'; ctx.textBaseline = 'top';
    ctx.fillStyle = MUTED; ctx.font = `600 21px ${FONT}`; ctx.fillText(s.label, lx, ly + top);
    ctx.fillStyle = INK; ctx.font = `800 25px ${FONT}`; ctx.fillText(s.percentile === null ? '—' : String(Math.round(s.percentile)), lx, ly + top + 24);
  });
  ctx.fillStyle = BG; ctx.beginPath(); ctx.arc(cx, cy, inner - 4, 0, Math.PI * 2); ctx.fill(); ctx.textBaseline = 'alphabetic';

  // Group legend
  const groups = RADAR_GROUPS.filter(g => radar.slices.some(s => s.group === g.group));
  ctx.font = `600 22px ${FONT}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const widths = groups.map(g => ctx.measureText(g.group).width + 52);
  x = (W - widths.reduce((a, b) => a + b, 0)) / 2;
  groups.forEach((g, i) => {
    ctx.fillStyle = GROUP_TINTS[RADAR_GROUPS.indexOf(g)]; ctx.beginPath(); ctx.roundRect(x, 1041, 18, 18, 4); ctx.fill();
    ctx.fillStyle = MUTED; ctx.fillText(g.group, x + 28, 1051); x += widths[i];
  });

  // Strengths
  const strengths = topStrengths(radar);
  ctx.textBaseline = 'alphabetic'; ctx.fillStyle = MUTED; ctx.font = `700 20px ${FONT}`; ctx.fillText('TOP STRENGTHS', pad, 1118);
  const boxW = (W - pad * 2 - 32) / 3;
  strengths.forEach((s, i) => {
    const bx = pad + i * (boxW + 16);
    ctx.fillStyle = '#ffffff08'; ctx.beginPath(); ctx.roundRect(bx, 1136, boxW, 112, 14); ctx.fill();
    ctx.fillStyle = ACCENT; ctx.font = `800 46px ${FONT}`; ctx.fillText(String(Math.round(s.percentile)), bx + 22, 1192);
    ctx.fillStyle = INK; fitText(ctx, s.label, 700, 24, boxW - 44); ctx.fillText(s.label, bx + 22, 1226);
    ctx.fillStyle = MUTED; ctx.font = `500 18px ${FONT}`; ctx.textAlign = 'right';
    ctx.fillText(`${formatStat(s.value, s.key)} p90`, bx + boxW - 20, 1192); ctx.textAlign = 'left';
  });
  if (!strengths.length) { ctx.fillStyle = MUTED; ctx.font = `500 22px ${FONT}`; ctx.fillText('Not enough comparable data.', pad, 1190); }

  // Footer
  ctx.strokeStyle = LINE; ctx.beginPath(); ctx.moveTo(pad, 1276); ctx.lineTo(W - pad, 1276); ctx.stroke();
  ctx.font = `500 18px ${FONT}`; ctx.fillStyle = MUTED;
  ctx.fillText(`Percentile vs ${radar.poolSize} ${radar.roleLabel} · ≥450 min · per 90`, pad, 1312);
  ctx.textAlign = 'right'; ctx.fillStyle = INK; ctx.font = `700 22px ${FONT}`;
  ctx.fillText('zaidtacticsboard.com', W - pad, 1302);
  ctx.fillStyle = MUTED; ctx.font = `500 18px ${FONT}`; ctx.fillText(attribution, W - pad, 1328);
  ctx.textAlign = 'left';
}

export async function downloadPlayerCard(input: CardInput) {
  const canvas = document.createElement('canvas'); canvas.width = CARD_WIDTH; canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Your browser cannot draw the card.');
  await document.fonts?.ready;
  drawPlayerCard(ctx, input);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('The card could not be created.');
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = `${input.player.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'player'}-card.png`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
