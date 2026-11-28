import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, LoaderCircle, X } from 'lucide-react';
import type { PlayerStats } from '../../types/stats';
import { formatStat, ROLE_COLORS } from '../../utils/statsMetrics';
import { buildRadar, RADAR_MIN_MINUTES, topStrengths } from '../../utils/statsRadar';
import { downloadPlayerCard } from '../../utils/statsCard';
import { PercentileRadar, RadarLegend } from './PercentileRadar';
import { SimilarPlayers } from './SimilarPlayers';

type Props = { player: PlayerStats | null; players: PlayerStats[]; context: string; attribution: string; onClose: () => void; onError: (message: string) => void; onOpenPlayer?: (player: PlayerStats) => void };
export function PlayerProfileDialog({ player, players, context, attribution, onClose, onError, onOpenPlayer }: Props) {
  const dialog = useRef<HTMLDialogElement>(null), [busy, setBusy] = useState(false);
  useEffect(() => { if (player && !dialog.current?.open) dialog.current?.showModal(); else if (!player && dialog.current?.open) dialog.current.close(); }, [player]);
  const radar = useMemo(() => player ? buildRadar(player, players) : null, [player, players]);
  const download = async () => {
    if (!player || !radar) return;
    setBusy(true);
    try { await downloadPlayerCard({ player, radar, context, attribution }); } catch (e) { onError((e as Error).message); } finally { setBusy(false); }
  };
  return <dialog ref={dialog} className="stats-dialog stats-profile-dialog" onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === e.currentTarget) onClose(); }} aria-labelledby="stats-profile-title">
    {player && radar && <>
      <div className="stats-dialog-head"><div><span className="stats-overline">PERCENTILE PROFILE · {context}</span><h2 id="stats-profile-title">{player.name}</h2><p className="stats-player-club">{player.club} · <span style={{ color: ROLE_COLORS[player.role] }}>{player.role}</span> · {player.minutes.toLocaleString()} min</p></div><button className="stats-icon-button" onClick={onClose} aria-label="Close profile"><X size={18} /></button></div>
      <PercentileRadar radar={radar} />
      <RadarLegend radar={radar} />
      <p className="stats-helper">Per 90 percentiles against {radar.poolSize} {radar.roleLabel} with at least {RADAR_MIN_MINUTES} minutes{player.personal ? ' (benchmark players only)' : ''}. 50 is the middle of the group.{radar.lowMinutes ? ` ${player.name.split(' ')[0]} has fewer than ${RADAR_MIN_MINUTES} minutes, so treat this as an early read.` : ''}</p>
      <div className="stats-strengths">{topStrengths(radar).map(s => <div key={s.key}><strong style={{ color: s.color }}>{Math.round(s.percentile)}</strong><span>{s.label}</span><small>{formatStat(s.value, s.key)} per 90</small></div>)}</div>
      {onOpenPlayer && <SimilarPlayers key={player.id} player={player} radar={radar} players={players} onOpen={onOpenPlayer} />}
      <div className="stats-connect-row"><span className="stats-helper">1080×1350 PNG · ready for socials</span><button className="stats-button stats-button-primary" onClick={() => void download()} disabled={busy || !radar.slices.length}>{busy ? <LoaderCircle className="stats-spin" size={15} /> : <Download size={15} />} Download card</button></div>
    </>}
  </dialog>;
}
