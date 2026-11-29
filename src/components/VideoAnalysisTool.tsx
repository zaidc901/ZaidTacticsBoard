import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent as ReactDragEvent } from 'react';
import Konva from 'konva';
import { ArrowLeft, CircleDashed, CircleUser, Download, Flashlight, Grid3x3, HelpCircle, Home, Keyboard, Minus, MousePointer2, MoveRight, Moon, Pause, Pentagon, Play, Redo2, SkipBack, SkipForward, Snowflake, Spline, StepBack, StepForward, Sun, Type, Undo2, Upload, Waypoints, X, type LucideIcon } from 'lucide-react';
import { Circle, Group, Layer, Line, Rect, Stage } from 'react-konva';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useStudioTheme } from '../hooks/useStudioTheme';
import { useElementSize } from '../hooks/useElementSize';
import type { VideoTool, GridMode, OverlayMotion, VideoClip, VideoAnnotation, FreezeSegment, VideoAnalysisToolProps, DrawingStyle, HistorySnapshot } from '../types/video';
import { buildTimelineSegments, timelineDuration, snapTimelineTime, timelineToSource, sourceToTimeline } from '../utils/videoTimeline';
import { cloneHistorySnapshot, makeHistorySnapshot } from '../utils/videoHistory';
import { recordVideoComposition } from '../utils/videoMedia';
import { DESIGN_WIDTH, FRAME_STEP_SECONDS, MIN_ANNOTATION_DURATION, annotationCenterAtTime, boundsFromPoints, buildAnnotation, clampRange, defaultStyle, designHeight, displaySize, downloadBlob, duplicateAnnotation, id, intersects, isAnnotationActive, makeConnectionLine, makeMapper, makePolygonArea, pointsAtTime, scaledSize, shiftAnnotationsForTrim, timeLabel, translatePoints, upsertKeyframe } from '../utils/videoOverlays';
import { drawCanvasAnnotation, drawCanvasGrid } from '../utils/videoOverlayCanvas';
import { StudioLogo } from './StudioLogo';
import { OverlayShape } from './video/OverlayShape';
import { EditorTimeline } from './video/EditorTimeline';
import { Inspector, type InspectorTab } from './video/Inspector';
import { useVideoThumbnails } from './video/useVideoThumbnails';

type ToolDef = { id: VideoTool; label: string; key: string; icon: LucideIcon; hint: string };
const TOOLS: ToolDef[] = [
  { id: 'select', label: 'Select', key: 'V', icon: MousePointer2, hint: 'Click an overlay to edit it, drag to move it, or drag over empty video to select several.' },
  { id: 'arrow', label: 'Pass', key: 'A', icon: MoveRight, hint: 'Drag from the passer to the receiver.' },
  { id: 'run', label: 'Run', key: 'R', icon: Spline, hint: 'Drag along the run. Change the curve with the middle handle afterwards.' },
  { id: 'dashed-line', label: 'Line', key: 'D', icon: Minus, hint: 'Drag to draw a dashed line, for a defensive line or a lane.' },
  { id: 'zone', label: 'Area', key: 'Z', icon: Pentagon, hint: 'Click to drop corners. Press Enter or right-click to close the area.' },
  { id: 'circle-zone', label: 'Circle', key: 'O', icon: CircleDashed, hint: 'Drag to draw a circle around a space.' },
  { id: 'player-circle', label: 'Player', key: 'P', icon: CircleUser, hint: 'Click under a player’s feet to ring them.' },
  { id: 'connection-line', label: 'Link', key: 'L', icon: Waypoints, hint: 'Click a player ring, then another, to link them. Keep clicking to chain. Esc to finish.' },
  { id: 'spotlight', label: 'Spotlight', key: 'S', icon: Flashlight, hint: 'Click a player to light them up.' },
  { id: 'text', label: 'Label', key: 'T', icon: Type, hint: 'Click where the label should go, then type it in the panel.' },
];
const toolByKey = new Map(TOOLS.map(tool => [tool.key.toLowerCase(), tool.id]));
const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5];
const ZOOMS = [1, 1.5, 2, 2.5];
type Workspace = HistorySnapshot & { playheadTime: number; playbackRate: number; undoStack: HistorySnapshot[]; redoStack: HistorySnapshot[] };
/** Undo snapshots: 'armed' takes one on the next change, then 'active' holds until the slider or field is let go. */
type Gesture = 'idle' | 'armed' | 'active';

function UploadScreen({ onFiles }: { onFiles: (files: FileList | File[]) => void }) {
  const [dragging, setDragging] = useState(false);
  return <main className="ve-upload">
    <label className={`ve-drop ${dragging ? 'is-dragging' : ''}`}
      onDragEnter={event => { event.preventDefault(); setDragging(true); }}
      onDragOver={event => { event.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={event => { event.preventDefault(); event.stopPropagation(); setDragging(false); onFiles(event.dataTransfer.files); }}>
      <span className="ve-drop-icon"><Upload size={26} /></span>
      <strong>Drop a match clip here</strong>
      <span>MP4 works best. Add several and switch between them.</span>
      <span className="ztb-button is-primary">Choose video</span>
      <input type="file" accept="video/mp4,video/*" multiple hidden onChange={event => { if (event.target.files) onFiles(event.target.files); event.currentTarget.value = ''; }} />
    </label>
    <ol className="ve-steps">
      <li><b>1</b><span><strong>Draw</strong>Passes, runs, areas, player rings, links and labels, right on the video.</span></li>
      <li><b>2</b><span><strong>Time it</strong>Trim the clip, freeze key moments and set when each drawing appears.</span></li>
      <li><b>3</b><span><strong>Export</strong>Download the clip with everything burned in, or save a single frame.</span></li>
    </ol>
    <p className="ztb-help">Clips stay on your device. Nothing is uploaded.</p>
  </main>;
}

export function VideoAnalysisTool({ onHome, onOpenBoard, active = true }: VideoAnalysisToolProps) {
  const touchLayout = useMediaQuery('(pointer: coarse), (max-width: 900px)');
  const { dark: darkMode, toggleTheme } = useStudioTheme();
  const [clips, setClips] = useState<VideoClip[]>([]);
  const [currentClipId, setCurrentClipId] = useState<string>();
  const [tool, setTool] = useState<VideoTool>('select');
  const [style, setStyle] = useState<DrawingStyle>(defaultStyle);
  const [annotations, setAnnotations] = useState<VideoAnnotation[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [draft, setDraft] = useState<{ start: number[]; current: number[] } | null>(null);
  const [selection, setSelection] = useState<{ start: number[]; current: number[] } | null>(null);
  const [polygonDraft, setPolygonDraft] = useState<number[][]>([]);
  const [polygonHover, setPolygonHover] = useState<number[] | null>(null);
  const [connectionDraftIds, setConnectionDraftIds] = useState<string[]>([]);
  const [connectionHover, setConnectionHover] = useState<number[] | null>(null);
  const [freezes, setFreezes] = useState<FreezeSegment[]>([]);
  const [freezeSeconds, setFreezeSeconds] = useState(3);
  const [currentTime, setCurrentTime] = useState(0);
  const [playheadTime, setPlayheadTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [gridMode, setGridMode] = useState<GridMode>('off');
  const [previewZoom, setPreviewZoom] = useState(1);
  const [helpOpen, setHelpOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('overlay');
  const [dropActive, setDropActive] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportError, setExportError] = useState<string>();
  const [videoError, setVideoError] = useState<string>();
  const [includeAudio, setIncludeAudio] = useState(true);
  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);
  const exportAbortRef = useRef<AbortController | null>(null);
  const clipWorkspaces = useRef(new Map<string, Workspace>());
  const gestureRef = useRef<Gesture>('idle');
  const trimOrigin = useRef<{ annotations: VideoAnnotation[]; trimStart: number } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const labelRef = useRef<HTMLInputElement | null>(null);
  const clipsRef = useRef<VideoClip[]>([]);
  const { ref: stageWrapRef, size: stageWrapSize } = useElementSize<HTMLDivElement>();

  const currentClip = clips.find(clip => clip.id === currentClipId);
  const duration = currentClip?.duration || 0;
  const safeTrimEnd = trimEnd || duration || 0;
  const timelineSegments = useMemo(() => buildTimelineSegments(trimStart, safeTrimEnd, freezes), [freezes, safeTrimEnd, trimStart]);
  const fullSegments = useMemo(() => buildTimelineSegments(0, duration || safeTrimEnd, freezes), [duration, freezes, safeTrimEnd]);
  const compositionDuration = useMemo(() => timelineDuration(timelineSegments), [timelineSegments]);
  const timelinePosition = useMemo(() => timelineToSource(timelineSegments, playheadTime), [playheadTime, timelineSegments]);
  const thumbnails = useVideoThumbnails(currentClip?.url, duration);
  const stageSize = displaySize(stageWrapSize, currentClip);
  const videoDisplaySize = scaledSize(stageSize, previewZoom);
  const design = useMemo(() => ({ width: DESIGN_WIDTH, height: designHeight(currentClip) }), [currentClip]);
  const stageScale = stageSize.width / design.width;
  const mapper = useMemo(() => makeMapper(design.width, design.height), [design]);
  const selectedAnnotation = annotations.find(annotation => annotation.id === selectedId) ?? annotations.find(annotation => selectedIds.includes(annotation.id));
  const visibleAnnotations = useMemo(() => annotations.slice().sort((a, b) => a.zIndex - b.zIndex), [annotations]);
  const activeTool = TOOLS.find(item => item.id === tool)!;
  const nextZ = () => Math.max(0, ...annotations.map(a => a.zIndex)) + 1;
  const connectionPreviewPoints = (() => {
    const source = annotations.find(annotation => annotation.id === connectionDraftIds.at(-1) && annotation.type === 'player-circle');
    if (!source || !connectionHover) return undefined;
    return [...annotationCenterAtTime(source, playheadTime), connectionHover[0], connectionHover[1]];
  })();
  const draftAnnotation = draft && tool !== 'zone' && tool !== 'connection-line' ? (() => {
    const annotation = buildAnnotation(tool, draft.start, draft.current, style, playheadTime, 0);
    return annotation ? { ...annotation, motion: 'none' as OverlayMotion } : null;
  })() : null;
  const selectionRect = selection ? {
    x: Math.min(selection.start[0], selection.current[0]), y: Math.min(selection.start[1], selection.current[1]),
    width: Math.abs(selection.current[0] - selection.start[0]), height: Math.abs(selection.current[1] - selection.start[1]),
  } : null;

  // ---------- selection ----------
  const setSingleSelection = (annotationId?: string) => { setSelectedId(annotationId); setSelectedIds(annotationId ? [annotationId] : []); };
  const selectAnnotation = (annotationId: string, additive = false) => {
    if (!additive) { setSingleSelection(annotationId); setInspectorTab('overlay'); return; }
    setSelectedIds(current => {
      const next = current.includes(annotationId) ? current.filter(value => value !== annotationId) : [...current, annotationId];
      setSelectedId(next.at(-1));
      return next;
    });
  };
  const clearConnectionDraft = () => { setConnectionDraftIds([]); setConnectionHover(null); };
  const chooseTool = (nextTool: VideoTool) => {
    setPlaying(false); videoRef.current?.pause();
    setTool(nextTool);
    if (nextTool !== 'select') setSingleSelection(undefined);
    clearConnectionDraft();
  };
  const returnToSelectTool = () => { setTool('select'); clearConnectionDraft(); };

  // ---------- history ----------
  const pushHistory = () => {
    if (gestureRef.current === 'active') return;
    if (gestureRef.current === 'armed') gestureRef.current = 'active';
    videoRef.current?.pause(); setPlaying(false);
    const snapshot = makeHistorySnapshot(annotations, freezes, trimStart, trimEnd);
    setUndoStack(current => [...current.slice(-79), snapshot]);
    setRedoStack([]);
  };
  const restoreHistorySnapshot = (snapshot: HistorySnapshot) => {
    const restored = cloneHistorySnapshot(snapshot);
    setAnnotations(restored.annotations); setFreezes(restored.freezes);
    setTrimStart(restored.trimStart); setTrimEnd(restored.trimEnd);
    setPlaying(false);
    const position = timelineToSource(buildTimelineSegments(restored.trimStart, restored.trimEnd || duration, restored.freezes), playheadTime);
    if (videoRef.current) videoRef.current.currentTime = position.sourceTime;
    setCurrentTime(position.sourceTime); setPlayheadTime(position.timelineTime);
    setSelectedIds(ids => ids.filter(value => restored.annotations.some(a => a.id === value)));
    setSelectedId(value => restored.annotations.some(a => a.id === value) ? value : undefined);
    setDraft(null); setSelection(null); setPolygonDraft([]); setPolygonHover(null); clearConnectionDraft();
  };
  const undoHistory = () => {
    const previous = undoStack.at(-1);
    if (!previous) return;
    setUndoStack(current => current.slice(0, -1));
    setRedoStack(current => [...current.slice(-79), makeHistorySnapshot(annotations, freezes, trimStart, trimEnd)]);
    restoreHistorySnapshot(previous);
  };
  const redoHistory = () => {
    const next = redoStack.at(-1);
    if (!next) return;
    setRedoStack(current => current.slice(0, -1));
    setUndoStack(current => [...current.slice(-79), makeHistorySnapshot(annotations, freezes, trimStart, trimEnd)]);
    restoreHistorySnapshot(next);
  };

  // ---------- lifecycle ----------
  useEffect(() => { clipsRef.current = clips; }, [clips]);
  useEffect(() => { if (!active) { videoRef.current?.pause(); setPlaying(false); exportAbortRef.current?.abort(); } }, [active]);
  useEffect(() => () => { clipsRef.current.forEach(clip => URL.revokeObjectURL(clip.url)); }, []);
  useEffect(() => { if (videoRef.current) videoRef.current.playbackRate = playbackRate; }, [playbackRate, currentClipId]);
  useEffect(() => {
    setDraft(null); setSelection(null); setPolygonDraft([]); setPolygonHover(null); clearConnectionDraft();
    const stage = stageRef.current;
    if (stage) stage.container().style.cursor = tool === 'select' ? 'default' : 'crosshair';
  }, [tool]);

  // Playback walks the edited timeline: video segments play the clip, freeze segments hold a frame.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !currentClip || !playing) { video?.pause(); return; }
    const total = Math.max(0.2, compositionDuration);
    let frame = 0;
    let virtualPlayhead = playheadTime >= total - 0.03 ? 0 : playheadTime;
    let activeSegmentId: string | undefined;
    let segmentStartedAt = performance.now();
    let segmentStartPlayhead = virtualPlayhead;
    const enterSegment = (nextPlayhead: number) => {
      const position = timelineToSource(timelineSegments, nextPlayhead);
      activeSegmentId = position.segment?.id;
      segmentStartedAt = performance.now();
      segmentStartPlayhead = nextPlayhead;
      video.playbackRate = playbackRate;
      if (!position.segment || position.segment.kind === 'freeze') {
        video.pause();
        if (Math.abs((video.currentTime || 0) - position.sourceTime) > 0.04) video.currentTime = position.sourceTime;
        return;
      }
      if (Math.abs((video.currentTime || 0) - position.sourceTime) > 0.08) video.currentTime = position.sourceTime;
      void video.play().catch(() => undefined);
    };
    enterSegment(virtualPlayhead);
    const tick = () => {
      const segment = timelineToSource(timelineSegments, virtualPlayhead).segment;
      if (!segment) { setPlaying(false); return; }
      if (segment.id !== activeSegmentId) enterSegment(virtualPlayhead);
      if (segment.kind === 'freeze') {
        video.pause();
        const elapsed = ((performance.now() - segmentStartedAt) / 1000) * playbackRate;
        virtualPlayhead = Math.min(segment.timelineStart + segment.duration, segmentStartPlayhead + elapsed);
      } else {
        if (video.paused) void video.play().catch(() => undefined);
        const sourceTime = clampRange(video.currentTime || segment.sourceStart, segment.sourceStart, segment.sourceEnd);
        virtualPlayhead = segment.timelineStart + (sourceTime - segment.sourceStart);
        if (sourceTime >= segment.sourceEnd - 0.025) { virtualPlayhead = segment.timelineStart + segment.duration; enterSegment(virtualPlayhead); }
      }
      const next = timelineToSource(timelineSegments, virtualPlayhead);
      setPlayheadTime(next.timelineTime); setCurrentTime(next.sourceTime);
      if (virtualPlayhead >= total - 0.001) { video.pause(); setPlaying(false); return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); video.pause(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compositionDuration, currentClip, playbackRate, playing, timelineSegments]);

  // ---------- clips ----------
  const addFiles = useCallback((files: FileList | File[]) => {
    const incoming = Array.from(files).filter(file => file.type.startsWith('video/') || /\.(mp4|m4v|mov|webm)$/i.test(file.name));
    if (!incoming.length) return;
    const nextClips = incoming.map(file => ({ id: id(), file, name: file.name, url: URL.createObjectURL(file), duration: 0, width: 1280, height: 720 }));
    setClips(current => [...current, ...nextClips]);
    setCurrentClipId(current => current ?? nextClips[0].id);
  }, []);

  const switchClip = (nextId?: string) => {
    if (exporting || nextId === currentClipId) return;
    videoRef.current?.pause();
    if (currentClipId) clipWorkspaces.current.set(currentClipId, { ...makeHistorySnapshot(annotations, freezes, trimStart, trimEnd), playheadTime, playbackRate, undoStack, redoStack });
    const saved = nextId ? clipWorkspaces.current.get(nextId) : undefined;
    setPlaying(false);
    setAnnotations(saved?.annotations ?? []); setFreezes(saved?.freezes ?? []);
    setTrimStart(saved?.trimStart ?? 0); setTrimEnd(saved?.trimEnd ?? 0);
    setPlayheadTime(saved?.playheadTime ?? 0); setPlaybackRate(saved?.playbackRate ?? 1);
    setUndoStack(saved?.undoStack ?? []); setRedoStack(saved?.redoStack ?? []);
    setCurrentTime(0); setSingleSelection(undefined);
    setDraft(null); setSelection(null); setPolygonDraft([]); clearConnectionDraft();
    setVideoError(undefined); setExportError(undefined); setPreviewZoom(1);
    setCurrentClipId(nextId);
  };
  const removeClip = (clipId: string) => {
    if (exporting) return;
    const clip = clips.find(item => item.id === clipId);
    const remaining = clips.filter(item => item.id !== clipId);
    if (currentClipId === clipId) switchClip(remaining[0]?.id);
    clipWorkspaces.current.delete(clipId);
    setClips(remaining);
    if (clip) URL.revokeObjectURL(clip.url);
  };
  const updateClipMetadata = (event: React.SyntheticEvent<HTMLVideoElement>) => {
    const video = event.currentTarget;
    if (video !== videoRef.current) return;
    const nextDuration = Number.isFinite(video.duration) ? video.duration : 0;
    if (!nextDuration) { setVideoError('This clip has no readable length. Try another video file.'); return; }
    setVideoError(undefined);
    setClips(current => current.map(clip => clip.id === currentClipId ? { ...clip, duration: nextDuration, width: video.videoWidth || clip.width, height: video.videoHeight || clip.height } : clip));
    const saved = currentClipId ? clipWorkspaces.current.get(currentClipId) : undefined;
    const start = saved?.trimStart ?? 0;
    const end = saved?.trimEnd || nextDuration;
    const position = timelineToSource(buildTimelineSegments(start, end, saved?.freezes ?? []), saved?.playheadTime ?? 0);
    setTrimStart(start); setTrimEnd(end);
    video.currentTime = position.sourceTime;
    setCurrentTime(position.sourceTime); setPlayheadTime(position.timelineTime);
  };

  // ---------- seeking ----------
  const selectAtTimeline = (time: number, snap = true) => {
    const snapped = snap ? snapTimelineTime(time, timelineSegments, 0.08) : time;
    const position = timelineToSource(timelineSegments, snapped);
    const video = videoRef.current;
    if (video) { video.pause(); video.currentTime = position.sourceTime; }
    setPlaying(false); setPlayheadTime(position.timelineTime); setCurrentTime(position.sourceTime);
  };
  const selectAtSource = (time: number) => selectAtTimeline(sourceToTimeline(timelineSegments, clampRange(time, trimStart, safeTrimEnd)), false);
  const stepFrames = (frames: number) => selectAtTimeline(clampRange(playheadTime + frames * FRAME_STEP_SECONDS, 0, compositionDuration), false);
  const togglePlayback = () => {
    if (!currentClip || !duration) return;
    const video = videoRef.current;
    setPlaying(current => {
      if (current) { video?.pause(); return false; }
      if (video) {
        const startPlayhead = playheadTime >= Math.max(0.2, compositionDuration) - 0.03 ? 0 : playheadTime;
        const position = timelineToSource(timelineSegments, startPlayhead);
        video.playbackRate = playbackRate;
        if (Math.abs((video.currentTime || 0) - position.sourceTime) > 0.08) video.currentTime = position.sourceTime;
        if (position.segment?.kind !== 'freeze') void video.play().catch(() => undefined);
      }
      return true;
    });
  };

  // ---------- drawing ----------
  const pointerRel = (stage: Konva.Stage) => {
    const pointer = stage.getPointerPosition() ?? { x: 0, y: 0 };
    return mapper.toRel(pointer.x / stageScale, pointer.y / stageScale);
  };
  const addAnnotation = (annotation: VideoAnnotation, keepTool = false) => {
    pushHistory();
    setAnnotations(current => [...current, annotation]);
    setSingleSelection(annotation.id); setInspectorTab('overlay');
    if (!keepTool) returnToSelectTool();
  };
  const pickConnectionDisc = (annotationId: string) => {
    const target = annotations.find(annotation => annotation.id === annotationId && annotation.type === 'player-circle');
    if (!target) return;
    const previousId = connectionDraftIds.at(-1);
    const previous = annotations.find(annotation => annotation.id === previousId && annotation.type === 'player-circle');
    if (!previous || previousId === annotationId) {
      setConnectionDraftIds([annotationId]); setConnectionHover(annotationCenterAtTime(target, playheadTime));
      return;
    }
    const exists = annotations.some(annotation => annotation.type === 'connection-line' && annotation.connectionIds?.length === 2 && annotation.connectionIds.includes(previous.id) && annotation.connectionIds.includes(annotationId));
    if (!exists) {
      const at = snapTimelineTime(playheadTime, timelineSegments, 0.12);
      const points = [...annotationCenterAtTime(previous, playheadTime), ...annotationCenterAtTime(target, playheadTime)];
      const line = {
        ...makeConnectionLine(points, style, at, Math.max(0, Math.min(previous.zIndex, target.zIndex) - 0.05), [previous.id, annotationId]),
        startTime: Math.max(previous.startTime, target.startTime),
        endTime: Math.max(Math.min(previous.endTime, target.endTime), Math.max(previous.startTime, target.startTime) + 0.5),
      };
      pushHistory();
      setAnnotations(current => [...current, line]);
    }
    // Chain from the player just linked, so a passing sequence is a run of clicks.
    setConnectionDraftIds([annotationId]); setConnectionHover(annotationCenterAtTime(target, playheadTime));
  };
  const finishPolygonDraft = () => {
    if (polygonDraft.length >= 3) addAnnotation(makePolygonArea(polygonDraft.flat(), style, snapTimelineTime(playheadTime, timelineSegments, 0.12), nextZ()));
    setPolygonDraft([]); setPolygonHover(null);
  };
  const beginDraft = (stage: Konva.Stage) => {
    const rel = pointerRel(stage);
    if (tool === 'select') { setSelection({ start: [rel.x, rel.y], current: [rel.x, rel.y] }); return; }
    if (tool === 'connection-line') { clearConnectionDraft(); return; }
    setSingleSelection(undefined);
    if (tool === 'zone') { setPolygonDraft(current => [...current, [rel.x, rel.y]]); setPolygonHover([rel.x, rel.y]); return; }
    setDraft({ start: [rel.x, rel.y], current: [rel.x, rel.y] });
  };
  const finishDraft = (stage: Konva.Stage) => {
    if (!draft || tool === 'select') return;
    const rel = pointerRel(stage);
    const annotation = buildAnnotation(tool, draft.start, [rel.x, rel.y], style, snapTimelineTime(playheadTime, timelineSegments, 0.12), nextZ());
    const distance = Math.hypot(rel.x - draft.start[0], rel.y - draft.start[1]);
    if (annotation && (distance > 0.006 || tool === 'text' || tool === 'spotlight' || tool === 'player-circle' || tool === 'circle-zone')) {
      if (tool === 'circle-zone' && distance <= 0.006) annotation.points = [draft.start[0] - 0.06, draft.start[1] - 0.08, draft.start[0] + 0.06, draft.start[1] + 0.08];
      addAnnotation(annotation, tool === 'player-circle');
      if (tool === 'text') window.setTimeout(() => { labelRef.current?.focus(); labelRef.current?.select(); }, 40);
    }
    setDraft(null);
  };
  const finishSelection = (stage: Konva.Stage) => {
    if (!selection) return;
    const rel = pointerRel(stage);
    const box = { x1: Math.min(selection.start[0], rel.x), y1: Math.min(selection.start[1], rel.y), x2: Math.max(selection.start[0], rel.x), y2: Math.max(selection.start[1], rel.y) };
    if (Math.hypot(box.x2 - box.x1, box.y2 - box.y1) <= 0.01) setSingleSelection(undefined);
    else {
      const ids = visibleAnnotations.filter(a => !a.hidden && isAnnotationActive(a, playheadTime) && intersects(box, boundsFromPoints(a.type, pointsAtTime(a, playheadTime)))).map(a => a.id);
      setSelectedIds(ids); setSelectedId(ids.at(-1));
      if (ids.length) setInspectorTab('overlay');
    }
    setSelection(null);
  };

  // ---------- editing ----------
  const widenTo = (annotation: VideoAnnotation) => ({ ...annotation, startTime: Math.min(annotation.startTime, playheadTime), endTime: Math.max(annotation.endTime, playheadTime + 0.25) });
  const moveAnnotationAtTime = (annotationId: string, points: number[]) => {
    setAnnotations(current => current.map(annotation => annotation.id === annotationId ? upsertKeyframe(widenTo(annotation), playheadTime, points) : annotation));
  };
  const translateAnnotationAtTime = (annotationId: string, dx: number, dy: number) => {
    const ids = selectedIds.includes(annotationId) && selectedIds.length ? selectedIds : [annotationId];
    setAnnotations(current => current.map(annotation => {
      if (!ids.includes(annotation.id) || annotation.locked || (annotation.type === 'connection-line' && annotation.connectionIds?.length)) return annotation;
      return upsertKeyframe(widenTo(annotation), playheadTime, translatePoints(annotation.type, pointsAtTime(annotation, playheadTime), dx, dy));
    }));
    setSelectedIds(ids); setSelectedId(annotationId);
  };
  const updateAnnotation = (annotationId: string, patch: Partial<VideoAnnotation>) => {
    pushHistory();
    setAnnotations(current => current.map(annotation => annotation.id === annotationId ? { ...annotation, ...patch } : annotation));
  };
  const updateSelected = (patch: Partial<VideoAnnotation>) => {
    const ids = selectedIds.length ? selectedIds : selectedId ? [selectedId] : [];
    if (!ids.length) return;
    pushHistory();
    setAnnotations(current => current.map(annotation => ids.includes(annotation.id) ? { ...annotation, ...patch } : annotation));
  };
  const editAnnotationText = (annotationId: string) => {
    setSingleSelection(annotationId); setInspectorTab('overlay');
    window.setTimeout(() => { labelRef.current?.focus(); labelRef.current?.select(); }, 40);
  };
  const setAnnotationBend = (annotationId: string, bend: number) => setAnnotations(current => current.map(annotation => annotation.id === annotationId ? { ...annotation, bend } : annotation));
  const clampTiming = (annotation: VideoAnnotation, patch: Partial<Pick<VideoAnnotation, 'startTime' | 'endTime'>>) => {
    const total = Math.max(MIN_ANNOTATION_DURATION, compositionDuration);
    const startTime = clampRange(patch.startTime ?? annotation.startTime, 0, Math.max(0, total - MIN_ANNOTATION_DURATION));
    const endTime = clampRange(patch.endTime ?? annotation.endTime, startTime + MIN_ANNOTATION_DURATION, total);
    return { ...annotation, startTime, endTime };
  };
  const updateAnnotationTiming = (annotationId: string, patch: Partial<Pick<VideoAnnotation, 'startTime' | 'endTime'>>) => {
    setAnnotations(current => current.map(annotation => annotation.id === annotationId ? clampTiming(annotation, patch) : annotation));
  };
  const updateSelectedTiming = (patch: Partial<Pick<VideoAnnotation, 'startTime' | 'endTime'>>) => {
    if (!selectedAnnotation) return;
    pushHistory();
    updateAnnotationTiming(selectedAnnotation.id, patch);
  };
  const pickFromList = (annotationId: string) => {
    const annotation = annotations.find(item => item.id === annotationId);
    setSingleSelection(annotationId);
    if (annotation && !isAnnotationActive(annotation, playheadTime)) selectAtTimeline(annotation.startTime);
  };
  const addKeyframe = () => {
    if (!selectedAnnotation) return;
    pushHistory();
    setAnnotations(current => current.map(annotation => annotation.id === selectedAnnotation.id ? upsertKeyframe(widenTo(annotation), playheadTime, pointsAtTime(annotation, playheadTime)) : annotation));
  };
  const deleteKeyframe = (keyframeId: string) => {
    if (!selectedAnnotation) return;
    pushHistory();
    setAnnotations(current => current.map(annotation => annotation.id === selectedAnnotation.id ? { ...annotation, keyframes: annotation.keyframes.filter(keyframe => keyframe.id !== keyframeId) } : annotation));
  };
  const deleteSelected = () => {
    const ids = selectedIds.length ? selectedIds : selectedId ? [selectedId] : [];
    if (!ids.length) return;
    pushHistory();
    // A link without both of its players has nothing to draw between.
    setAnnotations(current => current.filter(annotation => !ids.includes(annotation.id) && !(annotation.connectionIds?.some(linked => ids.includes(linked)))));
    setSingleSelection(undefined);
  };
  const duplicateSelected = () => {
    if (!selectedAnnotation) return;
    const copy = { ...duplicateAnnotation(selectedAnnotation, playheadTime), zIndex: nextZ() };
    pushHistory();
    setAnnotations(current => [...current, copy]);
    setSingleSelection(copy.id);
  };
  const moveLayer = (direction: 'front' | 'back') => {
    if (!selectedAnnotation) return;
    const zs = annotations.map(a => a.zIndex);
    updateSelected({ zIndex: direction === 'front' ? Math.max(...zs) + 1 : Math.min(...zs) - 1 });
  };

  // ---------- trim and freezes ----------
  const applyTrim = (nextStart: number, nextEnd: number, origin = trimOrigin.current ?? { annotations, trimStart }) => {
    if (!duration) return;
    const safeStart = clampRange(nextStart, 0, Math.max(0, Math.min(nextEnd, duration) - 0.2));
    const safeEnd = clampRange(nextEnd, safeStart + 0.2, duration);
    const segments = buildTimelineSegments(safeStart, safeEnd, freezes);
    const position = timelineToSource(segments, sourceToTimeline(segments, clampRange(currentTime, safeStart, safeEnd)));
    const video = videoRef.current;
    if (video) { video.pause(); video.currentTime = position.sourceTime; }
    setPlaying(false);
    setAnnotations(shiftAnnotationsForTrim(origin.annotations, origin.trimStart, safeStart, duration, freezes));
    setTrimStart(safeStart); setTrimEnd(safeEnd);
    setPlayheadTime(position.timelineTime); setCurrentTime(position.sourceTime);
  };
  const trimNow = (start: number, end: number) => { pushHistory(); trimOrigin.current = null; applyTrim(start, end); };
  const beginTimelineEdit = () => { pushHistory(); trimOrigin.current = { annotations, trimStart }; };
  const addFreeze = () => {
    if (!currentClip) return;
    const freeze: FreezeSegment = { id: id(), time: currentTime, duration: clampRange(freezeSeconds, 0.5, 10) };
    pushHistory();
    setFreezes(current => [...current.filter(item => Math.abs(item.time - currentTime) > 0.02), freeze].sort((a, b) => a.time - b.time));
  };
  const removeFreeze = (freezeId: string) => { pushHistory(); setFreezes(current => current.filter(item => item.id !== freezeId)); };
  const updateFreezeDuration = (freezeId: string, value: number) => setFreezes(current => current.map(freeze => freeze.id === freezeId ? { ...freeze, duration: clampRange(value, 0.5, 10) } : freeze));

  // ---------- export ----------
  const drawOverlays = (ctx: CanvasRenderingContext2D, time: number, width: number, height: number) => {
    ctx.save();
    ctx.scale(width / design.width, height / design.height);
    drawCanvasGrid(ctx, gridMode, design.width, design.height);
    visibleAnnotations.forEach(annotation => drawCanvasAnnotation(ctx, annotation, time, design.width, design.height, time, annotations));
    ctx.restore();
  };
  const exportSnapshot = async () => {
    const video = videoRef.current;
    if (!video || !currentClip) return;
    const canvas = document.createElement('canvas');
    canvas.width = currentClip.width || video.videoWidth || 1280;
    canvas.height = currentClip.height || video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    // A paused frame shows overlays at full strength, as in the editor.
    const still = annotations.map(annotation => isAnnotationActive(annotation, playheadTime) ? { ...annotation, motion: 'none' as OverlayMotion } : annotation);
    ctx.save(); ctx.scale(canvas.width / design.width, canvas.height / design.height);
    drawCanvasGrid(ctx, gridMode, design.width, design.height);
    still.slice().sort((a, b) => a.zIndex - b.zIndex).forEach(annotation => drawCanvasAnnotation(ctx, annotation, playheadTime, design.width, design.height, playheadTime, still));
    ctx.restore();
    await new Promise<void>(resolve => canvas.toBlob(blob => { if (blob) downloadBlob(blob, `${currentClip.name.replace(/\.[^.]+$/, '')}-${timeLabel(playheadTime).replace(':', 'm').replace('.', 's')}.png`); resolve(); }, 'image/png'));
  };
  const exportAnalysis = async () => {
    const previewVideo = videoRef.current;
    if (!previewVideo || !currentClip || !duration || exporting) return;
    const controller = new AbortController();
    exportAbortRef.current = controller;
    const sourceTime = previewVideo.currentTime;
    const originalPlayhead = playheadTime;
    previewVideo.pause(); setPlaying(false); setExporting(true); setExportProgress(0); setExportError(undefined); setInspectorTab('export');
    try {
      const blob = await recordVideoComposition({
        url: currentClip.url, width: currentClip.width || 1280, height: currentClip.height || 720,
        segments: timelineSegments, rate: playbackRate, audio: includeAudio, previewElement: previewVideo,
        signal: controller.signal, onProgress: setExportProgress, drawOverlay: drawOverlays,
      });
      downloadBlob(blob, `${currentClip.name.replace(/\.[^.]+$/, '')}-analysis.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`);
    } catch (error) {
      if (!controller.signal.aborted) setExportError(error instanceof Error ? error.message : 'Video export failed. Please try again.');
    } finally {
      exportAbortRef.current = null;
      if (videoRef.current === previewVideo) { previewVideo.currentTime = sourceTime; setCurrentTime(sourceTime); setPlayheadTime(originalPlayhead); }
      setExporting(false); setExportProgress(0);
    }
  };

  // ---------- keyboard ----------
  const chooseToolRef = useRef(chooseTool);
  chooseToolRef.current = chooseTool;
  const keys = useRef({ active, busy: exporting, run: {} as Record<string, () => void> });
  keys.current = { active, busy: exporting, run: {
    play: togglePlayback, undo: undoHistory, redo: redoHistory, del: deleteSelected, dup: duplicateSelected,
    back: () => stepFrames(-1), fwd: () => stepFrames(1), back1: () => stepFrames(-30), fwd1: () => stepFrames(30),
    home: () => selectAtTimeline(0, false), end: () => selectAtTimeline(compositionDuration, false),
    freeze: addFreeze, inPoint: () => trimNow(currentTime, safeTrimEnd), outPoint: () => trimNow(trimStart, currentTime),
    close: finishPolygonDraft, help: () => setHelpOpen(open => !open),
  } };
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      const k = keys.current;
      if (!k.active) return;
      if (event.key === 'Escape') {
        exportAbortRef.current?.abort(); setHelpOpen(false);
        setDraft(null); setSelection(null); setPolygonDraft([]); setPolygonHover(null); setConnectionDraftIds([]); setConnectionHover(null);
        setTool(current => { if (current === 'select') { setSelectedId(undefined); setSelectedIds([]); } return 'select'; });
        return;
      }
      if (k.busy || (event.target instanceof HTMLElement && event.target.closest('input,textarea,select,[contenteditable=true]'))) return;
      const command = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      const run = (name: string) => { event.preventDefault(); k.run[name](); };
      if (command && key === 'z') run(event.shiftKey ? 'redo' : 'undo');
      else if (command && key === 'y') run('redo');
      else if (command && key === 'd') run('dup');
      else if (command || event.altKey) return;
      else if (event.key === ' ') run('play');
      else if (event.key === 'ArrowLeft') run(event.shiftKey ? 'back1' : 'back');
      else if (event.key === 'ArrowRight') run(event.shiftKey ? 'fwd1' : 'fwd');
      else if (event.key === 'Home') run('home');
      else if (event.key === 'End') run('end');
      else if (event.key === 'Enter') run('close');
      else if (event.key === 'Delete' || event.key === 'Backspace') run('del');
      else if (event.key === '?') run('help');
      else if (key === 'f') run('freeze');
      else if (key === 'i') run('inPoint');
      else if (key === 'o' && event.shiftKey) run('outPoint');
      else if (toolByKey.has(key)) { event.preventDefault(); chooseToolRef.current(toolByKey.get(key)!); }
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, []);

  const onDrop = (event: ReactDragEvent) => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault(); setDropActive(false);
    addFiles(event.dataTransfer.files);
  };
  const canExport = Boolean(currentClip && duration && !exporting && !videoError);
  const inFreeze = timelinePosition.segment?.kind === 'freeze';

  return <div className={`tactics-shell ve-shell ${touchLayout ? 've-touch' : ''} ${darkMode ? 'tactics-dark' : ''}`}
    onDragOver={event => { if (clips.length && event.dataTransfer.types.includes('Files')) { event.preventDefault(); setDropActive(true); } }}
    onDragLeave={event => { if (event.currentTarget === event.target) setDropActive(false); }}
    onDrop={onDrop}>
    <header className="ve-header">
      <div className="ve-brand">
        <StudioLogo />
        <div><h1>Video Analysis</h1><p>{currentClip ? currentClip.name : 'Football clip studio'}</p></div>
      </div>
      <div className="ve-header-actions">
        {clips.length > 0 && <>
          <button type="button" className="ve-icon" title="Undo (Ctrl+Z)" aria-label="Undo" onClick={undoHistory} disabled={!undoStack.length}><Undo2 size={16} /></button>
          <button type="button" className="ve-icon" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" onClick={redoHistory} disabled={!redoStack.length}><Redo2 size={16} /></button>
          <span className="ve-divider" />
        </>}
        <button type="button" className="ve-icon" title="Shortcuts and help (?)" aria-label="Help" onClick={() => setHelpOpen(true)}><HelpCircle size={16} /></button>
        <button type="button" className="ve-icon" onClick={toggleTheme} aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'} title={darkMode ? 'Light mode' : 'Dark mode'}>{darkMode ? <Sun size={16} /> : <Moon size={16} />}</button>
        <button type="button" className="ve-icon" onClick={onHome} title="Studio home" aria-label="Studio home"><Home size={16} /></button>
        <button type="button" className="ztb-button" onClick={onOpenBoard} aria-label="Tactics board"><ArrowLeft size={14} /> <span className="ve-hide-small">Board</span></button>
        {clips.length > 0 && <button type="button" className="ztb-button is-primary" onClick={() => setInspectorTab('export')} disabled={!currentClip}><Download size={14} /> <span className="ve-hide-small">Export</span></button>}
      </div>
    </header>

    {!clips.length && <UploadScreen onFiles={addFiles} />}

    {clips.length > 0 && <main className="ve-main">
      <nav className="ve-rail" aria-label="Drawing tools">
        {TOOLS.map(({ id: toolId, label, key, icon: Icon }) => <button key={toolId} type="button" aria-pressed={tool === toolId} className={tool === toolId ? 'is-active' : ''} onClick={() => chooseTool(toolId)} title={`${label} (${key})`}>
          <Icon size={18} /><span>{label}</span>
        </button>)}
      </nav>

      <section className="ve-center">
        <div ref={stageWrapRef} className="ve-stage-wrap">
          <div className="ve-stage-center">
            <div className={`ve-preview ${tool !== 'select' ? 'is-drawing' : ''}`} style={{ width: videoDisplaySize.width, height: videoDisplaySize.height }}>
              <div className="ve-stage-layer" style={{ width: stageSize.width, height: stageSize.height, transform: `scale(${previewZoom})` }}>
                {currentClip && <video key={currentClip.id} ref={videoRef} src={currentClip.url} playsInline preload="auto" onLoadedMetadata={updateClipMetadata}
                  onError={() => setVideoError('This video could not be opened. Try an MP4 encoded with H.264.')} />}
                <Stage ref={stageRef} width={stageSize.width} height={stageSize.height} scaleX={stageScale} scaleY={stageScale} className="ve-konva"
                  onContextMenu={event => {
                    event.evt.preventDefault();
                    if (tool === 'zone' && polygonDraft.length) finishPolygonDraft();
                    else if (connectionDraftIds.length) clearConnectionDraft();
                  }}
                  onMouseDown={event => {
                    const stage = event.target.getStage();
                    if (!stage || event.evt.button === 2) return;
                    if (event.target !== stage && tool === 'select') return;
                    beginDraft(stage);
                  }}
                  onMouseMove={event => {
                    const stage = event.target.getStage();
                    if (!stage) return;
                    const rel = pointerRel(stage);
                    if (tool === 'zone' && polygonDraft.length) setPolygonHover([rel.x, rel.y]);
                    if (connectionDraftIds.length) setConnectionHover([rel.x, rel.y]);
                    if (selection) setSelection(current => current && { ...current, current: [rel.x, rel.y] });
                    if (draft) setDraft(current => current && { ...current, current: [rel.x, rel.y] });
                  }}
                  onMouseUp={event => { const stage = event.target.getStage(); if (!stage) return; if (selection) finishSelection(stage); else finishDraft(stage); }}
                  onTouchStart={event => { const stage = event.target.getStage(); if (!stage) return; if (event.target !== stage && tool === 'select') return; beginDraft(stage); }}
                  onTouchMove={event => {
                    const stage = event.target.getStage();
                    if (!stage) return;
                    const rel = pointerRel(stage);
                    if (tool === 'zone' && polygonDraft.length) setPolygonHover([rel.x, rel.y]);
                    setSelection(current => current && { ...current, current: [rel.x, rel.y] });
                    setDraft(current => current && { ...current, current: [rel.x, rel.y] });
                  }}
                  onTouchEnd={event => { const stage = event.target.getStage(); if (!stage) return; if (selection) finishSelection(stage); else finishDraft(stage); }}>
                  <Layer listening={false}>
                    {gridMode !== 'off' && <>
                      {(gridMode === 'thirds' ? [1 / 3, 2 / 3] : [0.18, 0.38, 0.62, 0.82]).map(value => <Line key={`v-${value}`} points={[design.width * value, 0, design.width * value, design.height]} stroke="#ffffff" strokeWidth={2} opacity={0.34} dash={[14, 14]} />)}
                      {(gridMode === 'thirds' ? [1 / 3, 2 / 3] : [0.2, 0.5, 0.8]).map(value => <Line key={`h-${value}`} points={[0, design.height * value, design.width, design.height * value]} stroke="#ffffff" strokeWidth={2} opacity={0.28} dash={[14, 14]} />)}
                    </>}
                  </Layer>
                  <Layer>
                    {connectionPreviewPoints && <Line points={[...mapper.toAbs(connectionPreviewPoints[0], connectionPreviewPoints[1]), ...mapper.toAbs(connectionPreviewPoints[2], connectionPreviewPoints[3])]} stroke="#e5e7eb" strokeWidth={Math.max(2.5, style.strokeWidth)} opacity={0.82} dash={[10, 8]} lineCap="round" listening={false} />}
                    {visibleAnnotations.map(annotation => <OverlayShape key={annotation.id} annotation={annotation} time={playheadTime} effectTime={playheadTime} mapper={mapper}
                      selected={selectedIds.includes(annotation.id) || connectionDraftIds.includes(annotation.id)}
                      shapeEditing={selectedIds.length === 1 && tool === 'select'} animate={playing}
                      linkedAnnotations={annotations} interactive={tool === 'select' || (tool === 'connection-line' && annotation.type === 'player-circle')} connectMode={tool === 'connection-line'} connectArmed={connectionDraftIds.length > 0}
                      onSelect={selectAnnotation} onMoveAtTime={moveAnnotationAtTime} onTranslateAtTime={translateAnnotationAtTime} onEditText={editAnnotationText}
                      onSetBend={setAnnotationBend} onConnectPick={pickConnectionDisc} onConnectCancel={clearConnectionDraft} onBeginEdit={pushHistory} />)}
                    {draftAnnotation && <OverlayShape annotation={draftAnnotation} time={playheadTime} mapper={mapper} selected={false} animate={false} linkedAnnotations={annotations} onSelect={() => undefined} onMoveAtTime={() => undefined} onTranslateAtTime={() => undefined} onEditText={() => undefined} onSetBend={() => undefined} />}
                    {tool === 'zone' && polygonDraft.length > 0 && <Group listening={false}>
                      <Line points={[...polygonDraft, polygonHover].filter(Boolean).flatMap(point => mapper.toAbs(point![0], point![1]))} closed={polygonDraft.length >= 3} fill={polygonDraft.length >= 3 ? style.fill : undefined} opacity={polygonDraft.length >= 3 ? Math.max(0.35, style.opacity) : 1} stroke={style.color} strokeWidth={Math.max(2, style.strokeWidth)} dash={[8, 8]} lineJoin="round" />
                      {polygonDraft.map((point, index) => { const [px, py] = mapper.toAbs(point[0], point[1]); return <Circle key={index} x={px} y={py} radius={index === 0 ? 7 : 5} fill="#ffffff" stroke={style.color} strokeWidth={2} />; })}
                    </Group>}
                    {selectionRect && <Rect x={selectionRect.x * mapper.width} y={selectionRect.y * mapper.height} width={selectionRect.width * mapper.width} height={selectionRect.height * mapper.height} fill="#38bdf8" opacity={0.12} stroke="#38bdf8" strokeWidth={1.5} dash={[8, 8]} cornerRadius={4} listening={false} />}
                  </Layer>
                </Stage>
              </div>
              {tool !== 'select' && <div className="ve-hint"><activeTool.icon size={14} /><span>{activeTool.hint}</span>
                {tool === 'zone' && polygonDraft.length > 0 && <button type="button" onClick={finishPolygonDraft} disabled={polygonDraft.length < 3}>Close area</button>}
                <button type="button" aria-label="Stop drawing" onClick={() => chooseTool('select')}><X size={13} /></button>
              </div>}
              {inFreeze && !playing && <span className="ve-freeze-badge"><Snowflake size={12} /> Freeze frame</span>}
              {(videoError || exportError) && <div role="alert" className="ve-alert">{videoError || exportError}<button type="button" onClick={() => { setVideoError(undefined); setExportError(undefined); }} aria-label="Dismiss"><X size={14} /></button></div>}
              {exporting && <div className="ve-export-veil"><div><strong>Exporting {Math.round(exportProgress * 100)}%</strong><div className="ve-progress-bar"><span style={{ width: `${Math.round(exportProgress * 100)}%` }} /></div><button type="button" className="ztb-button" onClick={() => exportAbortRef.current?.abort()}>Cancel</button></div></div>}
            </div>
          </div>
        </div>

        <div className="ve-transport">
          <div className="ve-transport-group">
            <button type="button" className="ve-icon" title="Go to start (Home)" aria-label="Go to start" onClick={() => selectAtTimeline(0, false)}><SkipBack size={15} /></button>
            <button type="button" className="ve-icon" title="Back one frame (←)" aria-label="Back one frame" onClick={() => stepFrames(-1)}><StepBack size={15} /></button>
            <button type="button" className="ve-play" aria-label={playing ? 'Pause' : 'Play'} title="Play / pause (Space)" onClick={togglePlayback} disabled={!duration || exporting || Boolean(videoError)}>{playing ? <Pause size={18} /> : <Play size={18} />}</button>
            <button type="button" className="ve-icon" title="Forward one frame (→)" aria-label="Forward one frame" onClick={() => stepFrames(1)}><StepForward size={15} /></button>
            <button type="button" className="ve-icon" title="Go to end (End)" aria-label="Go to end" onClick={() => selectAtTimeline(compositionDuration, false)}><SkipForward size={15} /></button>
            <span className="ve-clock"><b>{timeLabel(playheadTime)}</b> / {timeLabel(compositionDuration)}</span>
          </div>
          <div className="ve-transport-group">
            <button type="button" className="ztb-button" onClick={addFreeze} title="Freeze this frame (F)" disabled={!duration}><Snowflake size={14} /> <span className="ve-hide-small">Freeze</span></button>
            <label className="ve-select" title="Playback speed"><select value={playbackRate} onChange={event => setPlaybackRate(Number(event.target.value))} aria-label="Playback speed">{SPEEDS.map(rate => <option key={rate} value={rate}>{rate}×</option>)}</select></label>
            <label className="ve-select" title="Guides"><Grid3x3 size={14} /><select value={gridMode} onChange={event => setGridMode(event.target.value as GridMode)} aria-label="Guides"><option value="off">No guides</option><option value="thirds">Thirds</option><option value="lanes">Lanes</option></select></label>
            <label className="ve-select" title="Zoom the preview"><select value={previewZoom} onChange={event => setPreviewZoom(Number(event.target.value))} aria-label="Preview zoom">{ZOOMS.map(zoom => <option key={zoom} value={zoom}>{zoom === 1 ? 'Fit' : `${zoom * 100}%`}</option>)}</select></label>
          </div>
        </div>

        <EditorTimeline segments={timelineSegments} fullSegments={fullSegments} trimStart={trimStart} trimEnd={safeTrimEnd} playheadTime={playheadTime}
          annotations={annotations} selectedIds={selectedIds} thumbnails={thumbnails} disabled={exporting || !duration}
          onSeek={time => selectAtTimeline(time)} onEditBegin={beginTimelineEdit} onTrimChange={(start, end) => applyTrim(start, end)}
          onFreezeDuration={updateFreezeDuration} onFreezeRemove={removeFreeze}
          onSelect={(annotationId, additive) => { selectAnnotation(annotationId, additive); setInspectorTab('overlay'); }}
          onTimingChange={updateAnnotationTiming}
          onToggleHidden={annotationId => { const annotation = annotations.find(a => a.id === annotationId); if (annotation) updateAnnotation(annotationId, { hidden: !annotation.hidden }); }} />
      </section>

      <aside className="ve-side"
        onPointerDownCapture={event => {
          if (!(event.target instanceof HTMLInputElement) || event.target.type !== 'range') return;
          gestureRef.current = 'armed';
          const finish = () => { gestureRef.current = 'idle'; window.removeEventListener('pointerup', finish); window.removeEventListener('pointercancel', finish); };
          window.addEventListener('pointerup', finish); window.addEventListener('pointercancel', finish);
        }}
        onFocusCapture={event => { if (event.target instanceof HTMLInputElement && (event.target.type === 'text' || event.target.type === 'number')) gestureRef.current = 'armed'; }}
        onBlurCapture={event => { if (event.target instanceof HTMLInputElement && (event.target.type === 'text' || event.target.type === 'number')) gestureRef.current = 'idle'; }}>
        <Inspector tab={inspectorTab} onTab={setInspectorTab}
          selected={selectedAnnotation} selectionCount={selectedIds.length} annotations={annotations} playheadTime={playheadTime} compositionDuration={compositionDuration}
          style={style} onStyle={patch => setStyle(current => ({ ...current, ...patch }))}
          onUpdate={updateSelected} onTiming={updateSelectedTiming} onDuplicate={duplicateSelected} onDelete={deleteSelected}
          onDeleteAll={() => { pushHistory(); setAnnotations([]); setSingleSelection(undefined); clearConnectionDraft(); }}
          onLayer={moveLayer} onAddKeyframe={addKeyframe} onDeleteKeyframe={deleteKeyframe} onSeek={time => selectAtTimeline(time, false)} onPick={pickFromList}
          onToggle={(annotationId, key) => { const annotation = annotations.find(a => a.id === annotationId); if (annotation) updateAnnotation(annotationId, { [key]: !annotation[key] }); }}
          labelRef={labelRef}
          clips={clips} currentClipId={currentClipId} onSwitchClip={switchClip} onRemoveClip={removeClip} onAddFiles={addFiles}
          duration={duration} trimStart={trimStart} trimEnd={safeTrimEnd} currentTime={currentTime} onTrim={trimNow}
          freezes={freezes} freezeSeconds={freezeSeconds} onFreezeSeconds={setFreezeSeconds} onAddFreeze={addFreeze} onRemoveFreeze={removeFreeze} onSeekSource={selectAtSource}
          includeAudio={includeAudio} onIncludeAudio={setIncludeAudio} exporting={exporting} exportProgress={exportProgress} exportError={exportError}
          canExport={canExport} onExportVideo={() => void exportAnalysis()} onExportFrame={() => void exportSnapshot()} onCancelExport={() => exportAbortRef.current?.abort()}
          clip={currentClip} disabled={exporting} />
      </aside>
    </main>}

    {dropActive && <div className="ve-drop-veil"><Upload size={28} /><strong>Drop to add the clip</strong></div>}

    {helpOpen && <div className="ve-modal" role="dialog" aria-label="Shortcuts and help" onClick={() => setHelpOpen(false)}>
      <div className="ve-modal-card" onClick={event => event.stopPropagation()}>
        <div className="ztb-card-head"><div><p className="ztb-eyebrow">Video Analysis</p><h3><Keyboard size={16} /> Shortcuts</h3></div><button type="button" className="ztb-icon-button" aria-label="Close" onClick={() => setHelpOpen(false)}><X size={14} /></button></div>
        <div className="ve-help-grid">
          <div><p className="ztb-eyebrow">Tools</p>{TOOLS.map(item => <p key={item.id}><kbd>{item.key}</kbd>{item.label}</p>)}</div>
          <div><p className="ztb-eyebrow">Playback</p>
            <p><kbd>Space</kbd>Play / pause</p><p><kbd>←</kbd><kbd>→</kbd>One frame</p><p><kbd>Shift</kbd>+<kbd>←</kbd><kbd>→</kbd>One second</p><p><kbd>Home</kbd><kbd>End</kbd>Start / end</p>
            <p className="ztb-eyebrow ve-sub">Editing</p>
            <p><kbd>F</kbd>Freeze this frame</p><p><kbd>I</kbd>Set in point</p><p><kbd>Shift</kbd>+<kbd>O</kbd>Set out point</p><p><kbd>Ctrl</kbd>+<kbd>D</kbd>Duplicate</p><p><kbd>Del</kbd>Delete</p><p><kbd>Ctrl</kbd>+<kbd>Z</kbd>Undo</p><p><kbd>Esc</kbd>Stop drawing / deselect</p>
          </div>
        </div>
        <p className="ztb-help">Drawings start at the playhead. Drag one at a different moment and it moves smoothly between the two, which is how you follow a run. Shift-click to select several.</p>
      </div>
    </div>}
  </div>;
}
