import type { ReactNode, RefObject } from 'react';
import { ArrowDownToLine, ArrowUpToLine, ChevronLeft, ChevronRight, Copy, Download, Eye, EyeOff, Film, ImageDown, KeyRound, Lock, Plus, Snowflake, Trash2, Unlock, X } from 'lucide-react';
import type { DrawingStyle, FreezeSegment, OverlayMotion, OverlayPattern, VideoAnnotation, VideoClip } from '../../types/video';
import { annotationDuration, annotationLabelVisible, isAnnotationActive, MIN_ANNOTATION_DURATION, motionOptions, overlayName, patternOptions, secondsLabel, timeLabel } from '../../utils/videoOverlays';

export type InspectorTab = 'overlay' | 'clip' | 'export';

export const SWATCHES = ['#ffffff', '#facc15', '#f97316', '#ef4444', '#ec4899', '#a78bfa', '#38bdf8', '#22c55e', '#0b172a'];

const AREA_TYPES = new Set<VideoAnnotation['type']>(['zone', 'polygon-zone', 'circle-zone', 'player-circle', 'highlight', 'spotlight']);
const LABEL_TYPES = new Set<VideoAnnotation['type']>(['text', 'highlight', 'spotlight', 'player-circle']);
const LINE_TYPES = new Set<VideoAnnotation['type']>(['arrow', 'dashed-line', 'run']);

type Props = {
  tab: InspectorTab;
  onTab: (tab: InspectorTab) => void;
  // Overlay tab
  selected?: VideoAnnotation;
  selectionCount: number;
  annotations: VideoAnnotation[];
  playheadTime: number;
  compositionDuration: number;
  style: DrawingStyle;
  onStyle: (patch: Partial<DrawingStyle>) => void;
  onUpdate: (patch: Partial<VideoAnnotation>) => void;
  onTiming: (patch: Partial<Pick<VideoAnnotation, 'startTime' | 'endTime'>>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDeleteAll: () => void;
  onLayer: (direction: 'front' | 'back') => void;
  onAddKeyframe: () => void;
  onDeleteKeyframe: (id: string) => void;
  onSeek: (time: number) => void;
  onPick: (id: string) => void;
  onToggle: (id: string, key: 'hidden' | 'locked') => void;
  labelRef: RefObject<HTMLInputElement | null>;
  // Clip tab
  clips: VideoClip[];
  currentClipId?: string;
  onSwitchClip: (id: string) => void;
  onRemoveClip: (id: string) => void;
  onAddFiles: (files: FileList) => void;
  duration: number;
  trimStart: number;
  trimEnd: number;
  currentTime: number;
  onTrim: (start: number, end: number) => void;
  freezes: FreezeSegment[];
  freezeSeconds: number;
  onFreezeSeconds: (seconds: number) => void;
  onAddFreeze: () => void;
  onRemoveFreeze: (id: string) => void;
  onSeekSource: (time: number) => void;
  // Export tab
  includeAudio: boolean;
  onIncludeAudio: (value: boolean) => void;
  exporting: boolean;
  exportProgress: number;
  exportError?: string;
  canExport: boolean;
  onExportVideo: () => void;
  onExportFrame: () => void;
  onCancelExport: () => void;
  clip?: VideoClip;
  disabled?: boolean;
};

function Swatches({ value, onPick, label }: { value: string; onPick: (color: string) => void; label: string }) {
  return <div className="ve-swatches" role="group" aria-label={label}>
    {SWATCHES.map(color => <button key={color} type="button" aria-label={`${label} ${color}`} aria-pressed={value.toLowerCase() === color} className={value.toLowerCase() === color ? 'is-on' : ''} style={{ background: color }} onClick={() => onPick(color)} />)}
    <label className="ve-swatch-custom" title="Custom colour"><input type="color" value={value.startsWith('#') && value.length === 7 ? value : '#ffffff'} onChange={event => onPick(event.target.value)} aria-label={`${label} custom colour`} /><Plus size={12} /></label>
  </div>;
}

function Slider({ label, value, min, max, step, format, onChange }: { label: string; value: number; min: number; max: number; step: number; format: (value: number) => string; onChange: (value: number) => void }) {
  return <label className="ve-slider">
    <span><span>{label}</span><output>{format(value)}</output></span>
    <input type="range" min={min} max={max} step={step} value={value} onChange={event => onChange(Number(event.target.value))} />
  </label>;
}

function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return <section className="ve-section">
    <div className="ve-section-head"><p className="ztb-eyebrow">{title}</p>{aside}</div>
    {children}
  </section>;
}

const pct = (value: number) => `${Math.round(value * 100)}%`;

export function Inspector(props: Props) {
  const { tab, selected } = props;
  return <div className="ve-inspector">
    <div className="ztb-segmented ve-tabs" role="tablist">
      {([['overlay', 'Overlay'], ['clip', 'Clip'], ['export', 'Export']] as const).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'is-active' : ''} onClick={() => props.onTab(id)}>{label}</button>)}
    </div>
    <div className="ve-inspector-body">
      {tab === 'overlay' && (selected ? <OverlayProperties {...props} selected={selected} /> : <NoSelection {...props} />)}
      {tab === 'clip' && <ClipPanel {...props} />}
      {tab === 'export' && <ExportPanel {...props} />}
    </div>
  </div>;
}

function NoSelection(props: Props) {
  const { style, annotations, playheadTime } = props;
  const ordered = annotations.slice().sort((a, b) => b.zIndex - a.zIndex);
  return <>
    <Section title="New drawings">
      <Swatches label="Line colour" value={style.color} onPick={color => props.onStyle({ color })} />
      <Slider label="Line width" value={style.strokeWidth} min={1} max={10} step={0.5} format={v => `${v}px`} onChange={strokeWidth => props.onStyle({ strokeWidth })} />
      <p className="ztb-eyebrow ve-sub">Area fill</p>
      <Swatches label="Fill colour" value={style.fill} onPick={fill => props.onStyle({ fill })} />
      <Slider label="Fill strength" value={style.opacity} min={0} max={1} step={0.02} format={pct} onChange={opacity => props.onStyle({ opacity })} />
    </Section>
    <Section title={`Overlays${ordered.length ? ` · ${ordered.length}` : ''}`} aside={ordered.length ? <button type="button" className="ztb-link-button is-danger" onClick={props.onDeleteAll}>Clear all</button> : undefined}>
      {!ordered.length && <p className="ztb-help">Pick a tool on the left and draw on the video. Each drawing shows here and on the timeline, starting at the playhead.</p>}
      <div className="ve-layer-list">
        {ordered.map(annotation => <div key={annotation.id} className={`ve-layer ${isAnnotationActive(annotation, playheadTime) ? 'is-live' : ''} ${annotation.hidden ? 'is-hidden' : ''}`}>
          <button type="button" className="ve-layer-main" onClick={() => props.onPick(annotation.id)}>
            <span className="ve-tl-dot" style={{ background: annotation.color }} />
            <span className="ve-layer-name">{overlayName(annotation)}</span>
            <span className="ve-layer-time">{timeLabel(annotation.startTime)}</span>
          </button>
          <button type="button" className="ve-mini" aria-label={annotation.locked ? 'Unlock' : 'Lock'} onClick={() => props.onToggle(annotation.id, 'locked')}>{annotation.locked ? <Lock size={13} /> : <Unlock size={13} />}</button>
          <button type="button" className="ve-mini" aria-label={annotation.hidden ? 'Show' : 'Hide'} onClick={() => props.onToggle(annotation.id, 'hidden')}>{annotation.hidden ? <EyeOff size={13} /> : <Eye size={13} />}</button>
        </div>)}
      </div>
    </Section>
  </>;
}

function OverlayProperties(props: Props & { selected: VideoAnnotation }) {
  const { selected, selectionCount, playheadTime } = props;
  const area = AREA_TYPES.has(selected.type) || selected.type === 'polygon-zone';
  const hasLabel = LABEL_TYPES.has(selected.type);
  const line = LINE_TYPES.has(selected.type);
  const keyframes = selected.keyframes.slice().sort((a, b) => a.time - b.time);
  const prev = keyframes.filter(k => k.time < playheadTime - 0.04).at(-1);
  const next = keyframes.find(k => k.time > playheadTime + 0.04);
  return <>
    <div className="ve-selected-head">
      <span className="ve-tl-dot is-big" style={{ background: selected.color }} />
      <div>
        <p className="ztb-eyebrow">{selectionCount > 1 ? `${selectionCount} selected` : 'Selected'}</p>
        <h3>{overlayName(selected)}</h3>
      </div>
      <div className="ve-head-actions">
        <button type="button" className="ztb-icon-button" title="Duplicate (Ctrl+D)" aria-label="Duplicate" onClick={props.onDuplicate}><Copy size={14} /></button>
        <button type="button" className="ztb-icon-button" title={selected.hidden ? 'Show' : 'Hide'} aria-label={selected.hidden ? 'Show' : 'Hide'} onClick={() => props.onToggle(selected.id, 'hidden')}>{selected.hidden ? <EyeOff size={14} /> : <Eye size={14} />}</button>
        <button type="button" className="ztb-icon-button" title={selected.locked ? 'Unlock' : 'Lock'} aria-label={selected.locked ? 'Unlock' : 'Lock'} onClick={() => props.onToggle(selected.id, 'locked')}>{selected.locked ? <Lock size={14} /> : <Unlock size={14} />}</button>
        <button type="button" className="ztb-icon-button is-danger" title="Delete (Del)" aria-label="Delete" onClick={props.onDelete}><Trash2 size={14} /></button>
      </div>
    </div>

    {hasLabel && <Section title="Label">
      <input ref={props.labelRef} className="ve-input" value={selected.text ?? ''} placeholder={selected.type === 'text' ? 'Label text' : 'Player name'} onChange={event => props.onUpdate({ text: event.target.value, ...(selected.type !== 'text' && event.target.value ? { labelVisible: true } : {}) })} />
      {selected.type !== 'text' && <label className="ve-check"><input type="checkbox" checked={annotationLabelVisible(selected)} onChange={event => props.onUpdate({ labelVisible: event.target.checked, text: selected.text || 'Player' })} /> Show the name on the video</label>}
    </Section>}

    <Section title="Colour">
      <Swatches label="Line colour" value={selected.color} onPick={color => props.onUpdate({ color })} />
      {area && selected.type !== 'spotlight' && <><p className="ztb-eyebrow ve-sub">Fill</p><Swatches label="Fill colour" value={selected.fill} onPick={fill => props.onUpdate({ fill })} /></>}
      <Slider label={selected.type === 'text' ? 'Border' : 'Line width'} value={selected.strokeWidth} min={1} max={10} step={0.5} format={v => `${v}px`} onChange={strokeWidth => props.onUpdate({ strokeWidth })} />
      {area && <Slider label={selected.type === 'spotlight' ? 'Light' : 'Fill strength'} value={selected.opacity} min={0} max={1} step={0.02} format={pct} onChange={opacity => props.onUpdate({ opacity })} />}
      {(area || selected.type === 'connection-line') && <Slider label="Outline" value={selected.outlineOpacity} min={0} max={1} step={0.05} format={pct} onChange={outlineOpacity => props.onUpdate({ outlineOpacity })} />}
      {line && <Slider label="Curve" value={selected.bend} min={-0.55} max={0.55} step={0.01} format={v => v === 0 ? 'Straight' : `${Math.round(v * 100)}`} onChange={bend => props.onUpdate({ bend })} />}
      {(line || area) && <label className="ve-check"><input type="checkbox" checked={selected.dashed} onChange={event => props.onUpdate({ dashed: event.target.checked })} /> Dashed</label>}
    </Section>

    <Section title="Timing">
      <div className="ztb-field-grid">
        <label className="ztb-field"><span>Starts</span><input type="number" min="0" max={props.compositionDuration} step="0.05" value={Number(selected.startTime.toFixed(2))} onChange={event => props.onTiming({ startTime: Number(event.target.value) || 0 })} /></label>
        <label className="ztb-field"><span>Lasts (s)</span><input type="number" min={MIN_ANNOTATION_DURATION} max="60" step="0.05" value={Number(annotationDuration(selected).toFixed(2))} onChange={event => props.onTiming({ endTime: selected.startTime + Math.max(MIN_ANNOTATION_DURATION, Number(event.target.value) || MIN_ANNOTATION_DURATION) })} /></label>
      </div>
      <div className="ve-button-row">
        <button type="button" className="ztb-button" onClick={() => props.onTiming({ startTime: Math.min(playheadTime, selected.endTime - MIN_ANNOTATION_DURATION) })}>Start here</button>
        <button type="button" className="ztb-button" onClick={() => props.onTiming({ endTime: Math.max(playheadTime, selected.startTime + MIN_ANNOTATION_DURATION) })}>End here</button>
        <button type="button" className="ztb-button" onClick={() => props.onTiming({ startTime: 0, endTime: props.compositionDuration })}>Whole clip</button>
      </div>
      <p className="ztb-eyebrow ve-sub">Appears with</p>
      <div className="ztb-segmented is-small">
        {motionOptions.map(option => <button key={option.id} type="button" className={selected.motion === option.id ? 'is-active' : ''} onClick={() => props.onUpdate({ motion: option.id as OverlayMotion })}>{option.label}</button>)}
      </div>
      {area && selected.type !== 'spotlight' && <label className="ztb-field"><span>Fill effect</span><select value={selected.pattern === 'pulse-border' ? 'none' : selected.pattern} onChange={event => props.onUpdate({ pattern: event.target.value as OverlayPattern })}>{patternOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>}
    </Section>

    {selected.type !== 'connection-line' && <Section title="Movement" aside={<span className="ztb-tag">{keyframes.length} {keyframes.length === 1 ? 'key' : 'keys'}</span>}>
      <p className="ztb-help">Move the overlay at another moment on the timeline and it glides there. Each move adds a key.</p>
      <div className="ve-key-nav">
        <button type="button" className="ztb-icon-button" aria-label="Previous key" disabled={!prev} onClick={() => prev && props.onSeek(prev.time)}><ChevronLeft size={15} /></button>
        <button type="button" className="ztb-button is-wide" onClick={props.onAddKeyframe}><KeyRound size={14} /> Add key here</button>
        <button type="button" className="ztb-icon-button" aria-label="Next key" disabled={!next} onClick={() => next && props.onSeek(next.time)}><ChevronRight size={15} /></button>
      </div>
      {keyframes.length > 1 && <div className="ve-key-list">
        {keyframes.map(keyframe => <span key={keyframe.id} className={`ve-key-chip ${Math.abs(keyframe.time - playheadTime) < 0.05 ? 'is-on' : ''}`}>
          <button type="button" onClick={() => props.onSeek(keyframe.time)}>{timeLabel(keyframe.time)}</button>
          <button type="button" aria-label="Delete key" onClick={() => props.onDeleteKeyframe(keyframe.id)}><X size={11} /></button>
        </span>)}
      </div>}
    </Section>}

    <Section title="Layer">
      <div className="ve-button-row">
        <button type="button" className="ztb-button" onClick={() => props.onLayer('front')}><ArrowUpToLine size={14} /> To front</button>
        <button type="button" className="ztb-button" onClick={() => props.onLayer('back')}><ArrowDownToLine size={14} /> To back</button>
      </div>
    </Section>
  </>;
}

function ClipPanel(props: Props) {
  const { clips, currentClipId, duration, trimStart, trimEnd, currentTime, freezes } = props;
  return <>
    <Section title="Clips" aside={<label className="ztb-button ve-add-clip"><Plus size={14} /> Add<input type="file" accept="video/*" multiple hidden onChange={event => { if (event.target.files) props.onAddFiles(event.target.files); event.currentTarget.value = ''; }} /></label>}>
      <div className="ve-layer-list">
        {clips.map(clip => <div key={clip.id} className={`ve-layer ${clip.id === currentClipId ? 'is-current' : ''}`}>
          <button type="button" className="ve-layer-main" disabled={props.disabled} onClick={() => props.onSwitchClip(clip.id)}>
            <Film size={14} />
            <span className="ve-layer-name">{clip.name}</span>
            <span className="ve-layer-time">{clip.duration ? timeLabel(clip.duration).replace(/\.\d+$/, '') : '…'}</span>
          </button>
          <button type="button" className="ve-mini" aria-label={`Remove ${clip.name}`} disabled={props.disabled} onClick={() => props.onRemoveClip(clip.id)}><X size={13} /></button>
        </div>)}
      </div>
      {clips.length > 1 && <p className="ztb-help">Each clip keeps its own drawings, trim and freezes.</p>}
    </Section>

    <Section title="Trim">
      <div className="ztb-field-grid">
        <label className="ztb-field"><span>In (s)</span><input type="number" min="0" max={duration} step="0.1" value={Number(trimStart.toFixed(2))} onChange={event => props.onTrim(Number(event.target.value) || 0, trimEnd)} /></label>
        <label className="ztb-field"><span>Out (s)</span><input type="number" min="0" max={duration} step="0.1" value={Number(trimEnd.toFixed(2))} onChange={event => props.onTrim(trimStart, Number(event.target.value) || duration)} /></label>
      </div>
      <div className="ve-button-row">
        <button type="button" className="ztb-button" onClick={() => props.onTrim(currentTime, trimEnd)} title="Shortcut: I">Set in here</button>
        <button type="button" className="ztb-button" onClick={() => props.onTrim(trimStart, currentTime)} title="Shortcut: O">Set out here</button>
        <button type="button" className="ztb-button" disabled={trimStart <= 0 && trimEnd >= duration - 0.01} onClick={() => props.onTrim(0, duration)}>Reset</button>
      </div>
      <p className="ztb-help">Or drag the yellow handles at either end of the clip on the timeline. Drawings stay on the moment they were drawn.</p>
    </Section>

    <Section title="Freeze frames">
      <p className="ztb-help">Hold a frame so you can talk over it. The video pauses there, then carries on.</p>
      <div className="ve-freeze-add">
        <label className="ztb-field"><span>Hold for (s)</span><input type="number" min="0.5" max="10" step="0.5" value={props.freezeSeconds} onChange={event => props.onFreezeSeconds(Number(event.target.value) || 0.5)} /></label>
        <button type="button" className="ztb-button is-primary" onClick={props.onAddFreeze} title="Shortcut: F"><Snowflake size={14} /> Freeze here</button>
      </div>
      <div className="ve-layer-list">
        {freezes.map(freeze => <div key={freeze.id} className="ve-layer">
          <button type="button" className="ve-layer-main" onClick={() => props.onSeekSource(freeze.time)}><Snowflake size={13} /><span className="ve-layer-name">At {timeLabel(freeze.time)}</span><span className="ve-layer-time">{secondsLabel(freeze.duration)}</span></button>
          <button type="button" className="ve-mini" aria-label="Remove freeze" onClick={() => props.onRemoveFreeze(freeze.id)}><X size={13} /></button>
        </div>)}
      </div>
    </Section>
  </>;
}

function ExportPanel(props: Props) {
  const { clip, compositionDuration, exporting, exportProgress } = props;
  return <>
    <Section title="Export">
      <div className="ve-export-summary">
        <div><span>Length</span><strong>{timeLabel(compositionDuration).replace(/(\.\d)\d$/, '$1')}</strong></div>
        <div><span>Size</span><strong>{clip ? `${clip.width}×${clip.height}` : '—'}</strong></div>
        <div><span>Drawings</span><strong>{props.annotations.filter(a => !a.hidden).length}</strong></div>
      </div>
      <label className="ve-check"><input type="checkbox" checked={props.includeAudio} onChange={event => props.onIncludeAudio(event.target.checked)} /> Include the clip's sound</label>
      {exporting ? <div className="ve-progress">
        <div className="ve-progress-head"><span>Recording {pct(exportProgress)}</span><button type="button" className="ztb-link-button" onClick={props.onCancelExport}>Cancel</button></div>
        <div className="ve-progress-bar"><span style={{ width: pct(exportProgress) }} /></div>
        <p className="ztb-help">The export plays the edit in real time. Keep this tab open and visible until it finishes.</p>
      </div> : <div className="ve-export-buttons">
        <button type="button" className="ztb-button is-primary is-wide" disabled={!props.canExport} onClick={props.onExportVideo}><Download size={15} /> Export video</button>
        <button type="button" className="ztb-button is-wide" disabled={!props.canExport} onClick={props.onExportFrame}><ImageDown size={15} /> Save this frame</button>
      </div>}
      {props.exportError && <p className="ztb-error">{props.exportError}</p>}
      <p className="ztb-help">Video saves as MP4 where the browser supports it (otherwise WebM), with your trim, freezes and drawings burned in.</p>
    </Section>
  </>;
}
