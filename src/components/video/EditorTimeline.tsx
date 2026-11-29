import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { Eye, EyeOff, Film, Lock, Snowflake, X } from 'lucide-react';
import type { TimelineSegment, VideoAnnotation } from '../../types/video';
import { snapTimelineTime, sourceToTimeline, timelineDuration, timelineToSource } from '../../utils/videoTimeline';
import { MIN_ANNOTATION_DURATION, clampRange, overlayName, secondsLabel, timeLabel } from '../../utils/videoOverlays';
import type { Thumbnail } from './useVideoThumbnails';

/**
 * One timeline for the whole edit. It is laid out on the untrimmed clip (every freeze included) so
 * the scale never jumps while trimming: the parts outside the in and out points are dimmed, and
 * overlays sit at their edited-timeline time plus the in point's offset.
 */
type Props = {
  segments: TimelineSegment[];
  fullSegments: TimelineSegment[];
  trimStart: number;
  trimEnd: number;
  playheadTime: number;
  annotations: VideoAnnotation[];
  selectedIds: string[];
  thumbnails: Thumbnail[];
  disabled?: boolean;
  onSeek: (time: number) => void;
  onEditBegin: () => void;
  onTrimChange: (start: number, end: number) => void;
  onFreezeDuration: (id: string, duration: number) => void;
  onFreezeRemove: (id: string) => void;
  onSelect: (id: string, additive: boolean) => void;
  onTimingChange: (id: string, patch: Partial<Pick<VideoAnnotation, 'startTime' | 'endTime'>>) => void;
  onToggleHidden: (id: string) => void;
};

const TICK_STEPS = [0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];

function drag(event: ReactPointerEvent, move: (clientX: number) => void, end?: () => void) {
  event.preventDefault();
  event.stopPropagation();
  move(event.clientX);
  const onMove = (next: PointerEvent) => move(next.clientX);
  const onUp = () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp); end?.(); };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
}

export function EditorTimeline(props: Props) {
  const { segments, fullSegments, trimStart, trimEnd, playheadTime, annotations, selectedIds, thumbnails, disabled } = props;
  const laneRef = useRef<HTMLDivElement | null>(null);
  const span = Math.max(0.2, timelineDuration(fullSegments));
  const total = Math.max(0.2, timelineDuration(segments));
  const offset = sourceToTimeline(fullSegments, trimStart);
  const sourceDuration = fullSegments.filter(s => s.kind === 'video').at(-1)?.sourceEnd ?? trimEnd;
  const pct = (displayTime: number) => `${clampRange(displayTime / span, 0, 1) * 100}%`;
  const width = (from: number, to: number) => `${Math.max(0, (to - from) / span) * 100}%`;
  const displayAt = (clientX: number) => {
    const rect = laneRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    return clampRange((clientX - rect.left) / Math.max(1, rect.width), 0, 1) * span;
  };
  const editTimeAt = (clientX: number, snap = true) => {
    const raw = clampRange(displayAt(clientX) - offset, 0, total);
    return snap ? snapTimelineTime(raw, segments, total * 0.006) : raw;
  };

  const scrub = (event: ReactPointerEvent) => { if (!disabled && event.button === 0) drag(event, x => props.onSeek(editTimeAt(x, false))); };

  const trim = (event: ReactPointerEvent, edge: 'start' | 'end') => {
    if (disabled) return;
    props.onEditBegin();
    drag(event, x => {
      const source = timelineToSource(fullSegments, displayAt(x)).sourceTime;
      if (edge === 'start') props.onTrimChange(clampRange(source, 0, trimEnd - 0.2), trimEnd);
      else props.onTrimChange(trimStart, clampRange(source, trimStart + 0.2, sourceDuration));
    });
  };

  const resizeFreeze = (event: ReactPointerEvent, segment: TimelineSegment) => {
    if (disabled || !segment.freezeId) return;
    props.onEditBegin();
    drag(event, x => props.onFreezeDuration(segment.freezeId!, clampRange(displayAt(x) - segment.timelineStart, 0.5, 10)));
  };

  const moveOverlay = (event: ReactPointerEvent, annotation: VideoAnnotation, edge: 'start' | 'end' | 'move') => {
    if (disabled || event.button !== 0) return;
    const additive = event.shiftKey || event.metaKey || event.ctrlKey;
    props.onSelect(annotation.id, additive);
    if (additive || annotation.locked) return;
    const grab = editTimeAt(event.clientX, false);
    const length = annotation.endTime - annotation.startTime;
    let began = false;
    drag(event, x => {
      const now = editTimeAt(x, false);
      if (!began) { if (Math.abs(now - grab) < total * 0.002) return; began = true; props.onEditBegin(); }
      if (edge === 'start') props.onTimingChange(annotation.id, { startTime: Math.min(annotation.endTime - MIN_ANNOTATION_DURATION, editTimeAt(x)) });
      else if (edge === 'end') props.onTimingChange(annotation.id, { endTime: Math.max(annotation.startTime + MIN_ANNOTATION_DURATION, editTimeAt(x)) });
      else {
        const start = snapTimelineTime(clampRange(annotation.startTime + now - grab, 0, Math.max(0, total - length)), segments, total * 0.006);
        props.onTimingChange(annotation.id, { startTime: start, endTime: start + length });
      }
    });
  };

  const step = TICK_STEPS.find(candidate => total / candidate <= 10) ?? 600;
  const ticks: number[] = [];
  for (let t = 0; t <= total + 1e-6; t += step) ticks.push(t);
  const playhead = pct(offset + clampRange(playheadTime, 0, total));
  const thumbStep = sourceDuration / Math.max(1, thumbnails.length);
  const ordered = annotations.slice().sort((a, b) => b.zIndex - a.zIndex);

  return <div className={`ve-timeline ${disabled ? 'is-disabled' : ''}`}>
    <div className="ve-tl-row ve-tl-ruler">
      <div className="ve-tl-gutter"><span className="ve-tl-time">{timeLabel(playheadTime)}</span></div>
      <div className="ve-tl-lane" ref={laneRef} onPointerDown={scrub}>
        {ticks.map(t => <span key={t} className="ve-tl-tick" style={{ left: pct(offset + t) }}><span>{t < 60 ? `${Number(t.toFixed(2))}s` : timeLabel(t).replace(/\.\d+$/, '')}</span></span>)}
        <span className="ve-tl-playhead-head" style={{ left: playhead }} />
        <span className="ve-tl-playhead" style={{ left: playhead }} />
      </div>
    </div>

    <div className="ve-tl-row ve-tl-video">
      <div className="ve-tl-gutter"><Film size={13} /><span>Clip</span></div>
      <div className="ve-tl-lane" onPointerDown={scrub}>
        <div className="ve-tl-film">
          {thumbnails.map(thumb => {
            const at = sourceToTimeline(fullSegments, thumb.time);
            return <img key={thumb.time} src={thumb.src} alt="" draggable={false} style={{ left: pct(at - thumbStep / 2), width: width(0, thumbStep) }} />;
          })}
        </div>
        {fullSegments.filter(s => s.kind === 'freeze').map(segment => <div key={segment.id} className="ve-tl-freeze" style={{ left: pct(segment.timelineStart), width: width(0, segment.duration) }} onPointerDown={event => { if (!disabled) drag(event, () => props.onSeek(clampRange(segment.timelineStart - offset, 0, total))); }} title="Freeze frame: drag the right edge to change its length">
          <Snowflake size={12} /><span>{secondsLabel(segment.duration)}</span>
          <button type="button" aria-label="Remove freeze" onPointerDown={event => event.stopPropagation()} onClick={() => segment.freezeId && props.onFreezeRemove(segment.freezeId)}><X size={11} /></button>
          <span className="ve-tl-freeze-edge" onPointerDown={event => resizeFreeze(event, segment)} />
        </div>)}
        <span className="ve-tl-mask" style={{ left: 0, width: pct(offset) }} />
        <span className="ve-tl-mask" style={{ left: pct(offset + total), right: 0 }} />
        <span className="ve-tl-trim is-start" style={{ left: pct(offset) }} onPointerDown={event => trim(event, 'start')} title="Drag to set the in point" />
        <span className="ve-tl-trim is-end" style={{ left: pct(offset + total) }} onPointerDown={event => trim(event, 'end')} title="Drag to set the out point" />
        <span className="ve-tl-playhead" style={{ left: playhead }} />
      </div>
    </div>

    <div className="ve-tl-tracks">
      {!ordered.length && <div className="ve-tl-row ve-tl-empty"><div className="ve-tl-gutter"><span>Overlays</span></div><div className="ve-tl-lane" onPointerDown={scrub}><span>Draw on the video and each overlay gets a track here.</span><span className="ve-tl-playhead" style={{ left: playhead }} /></div></div>}
      {ordered.map(annotation => {
        const selected = selectedIds.includes(annotation.id);
        const start = offset + clampRange(annotation.startTime, 0, total);
        const end = offset + clampRange(annotation.endTime, annotation.startTime, total);
        return <div key={annotation.id} className={`ve-tl-row ve-tl-track ${selected ? 'is-selected' : ''} ${annotation.hidden ? 'is-hidden' : ''}`}>
          <div className="ve-tl-gutter" onClick={event => props.onSelect(annotation.id, event.shiftKey || event.metaKey || event.ctrlKey)}>
            <span className="ve-tl-dot" style={{ background: annotation.color }} />
            <span className="ve-tl-name">{overlayName(annotation)}</span>
            {annotation.locked && <Lock size={11} />}
            <button type="button" aria-label={annotation.hidden ? 'Show overlay' : 'Hide overlay'} onClick={event => { event.stopPropagation(); props.onToggleHidden(annotation.id); }}>{annotation.hidden ? <EyeOff size={12} /> : <Eye size={12} />}</button>
          </div>
          <div className="ve-tl-lane" onPointerDown={scrub}>
            <div className="ve-tl-bar" style={{ left: pct(start), width: width(start, end), ['--bar' as string]: annotation.color }} onPointerDown={event => moveOverlay(event, annotation, 'move')}>
              <span className="ve-tl-bar-label">{secondsLabel(annotation.endTime - annotation.startTime)}</span>
              {annotation.keyframes.length > 1 && annotation.keyframes.map(keyframe => <span key={keyframe.id} className="ve-tl-key" style={{ left: `${clampRange((keyframe.time - annotation.startTime) / Math.max(0.001, annotation.endTime - annotation.startTime), 0, 1) * 100}%` }} />)}
              {!annotation.locked && <>
                <span className="ve-tl-edge is-start" onPointerDown={event => moveOverlay(event, annotation, 'start')} />
                <span className="ve-tl-edge is-end" onPointerDown={event => moveOverlay(event, annotation, 'end')} />
              </>}
            </div>
            <span className="ve-tl-playhead" style={{ left: playhead }} />
          </div>
        </div>;
      })}
    </div>
  </div>;
}
