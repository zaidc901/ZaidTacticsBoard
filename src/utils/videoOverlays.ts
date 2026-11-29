import type { VideoTool, VideoAnnotationType, OverlayMotion, OverlayPattern, VideoClip, VideoAnnotation, Mapper, Bounds, DrawingStyle, FreezeSegment } from '../types/video';
import { buildTimelineSegments, sourceToTimeline } from './videoTimeline';

export const id = () => crypto.randomUUID();
export const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
export const clampRange = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
export const FRAME_STEP_SECONDS = 1 / 30;
export const MIN_ANNOTATION_DURATION = FRAME_STEP_SECONDS;
export const HIT_FILL = 'rgba(255,255,255,0.01)';
/**
 * Overlays are drawn in a fixed design space this wide (height follows the clip's aspect ratio) and
 * scaled to the preview and to the export, so line widths and labels look the same in both.
 */
export const DESIGN_WIDTH = 960;
export const designHeight = (clip?: { width: number; height: number }) => Math.round(DESIGN_WIDTH * ((clip?.height || 720) / (clip?.width || 1280)));

export const NAME_TAG_FONT = 14;
let measureContext: CanvasRenderingContext2D | null | undefined;
/** Name tag pill size, measured so the label sits centred in it. */
export function nameTagSize(text: string) {
  if (measureContext === undefined) measureContext = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  let textWidth = text.length * 8.2;
  if (measureContext) { measureContext.font = `bold ${NAME_TAG_FONT}px Inter, Arial, sans-serif`; textWidth = measureContext.measureText(text).width; }
  return { width: Math.max(44, Math.ceil(textWidth) + 26), height: 28 };
}

export const defaultStyle: DrawingStyle = {
  color: '#38bdf8',
  fill: '#22c55e',
  strokeWidth: 3,
  opacity: 0.3,
};

export const motionOptions: { id: OverlayMotion; label: string }[] = [
  { id: 'pop', label: 'Pop' },
  { id: 'fade', label: 'Fade' },
  { id: 'slide', label: 'Slide' },
  { id: 'none', label: 'None' },
];

export const patternOptions: { id: OverlayPattern; label: string }[] = [
  { id: 'diagonal', label: 'Moving lines' },
  { id: 'grid', label: 'Tactical grid' },
  { id: 'scan', label: 'Scanner sweep' },
  { id: 'shine', label: 'Static shine' },
  { id: 'none', label: 'None' },
];

export function defaultMotion(type: VideoAnnotationType): OverlayMotion {
  if (type === 'text') return 'fade';
  if (type === 'player-circle' || type === 'connection-line') return 'fade';
  if (type === 'arrow' || type === 'dashed-line' || type === 'run') return 'slide';
  return 'pop';
}

export function defaultPattern(type: VideoAnnotationType): OverlayPattern {
  if (type === 'zone' || type === 'polygon-zone' || type === 'circle-zone') return 'diagonal';
  return 'none';
}

export function timeLabel(seconds: number) {
  if (!Number.isFinite(seconds)) return '0:00.00';
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe - mins * 60;
  return `${mins}:${secs.toFixed(2).padStart(5, '0')}`;
}

export function secondsLabel(seconds: number) {
  const safe = Math.max(0, seconds);
  return `${safe < 1 ? safe.toFixed(2) : safe.toFixed(1)}s`;
}

export function makeMapper(width: number, height: number): Mapper {
  return {
    width,
    height,
    toAbs: (x, y) => [x * width, y * height],
    toRel: (x, y) => ({ x: clamp01(x / Math.max(1, width)), y: clamp01(y / Math.max(1, height)) }),
  };
}

export function displaySize(container: { width: number; height: number }, video: Pick<VideoClip, 'width' | 'height'> | undefined) {
  const ratio = Math.max(0.1, (video?.width || 1280) / (video?.height || 720));
  const availableWidth = Math.max(80, container.width - 24);
  const availableHeight = Math.max(80, container.height - 24);
  let targetWidth = Math.min(1152, availableWidth);
  let targetHeight = targetWidth / ratio;
  if (targetHeight > availableHeight) {
    targetHeight = availableHeight;
    targetWidth = targetHeight * ratio;
  }
  return { width: Math.round(targetWidth), height: Math.round(targetHeight) };
}

export function scaledSize(size: { width: number; height: number }, scale: number) {
  const safeScale = clampRange(scale || 1, 1, 2.5);
  return {
    width: Math.round(size.width * safeScale),
    height: Math.round(size.height * safeScale),
  };
}

export function downloadBlob(blob: Blob, filename: string) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
}
export function buildAnnotation(tool: VideoTool, start: number[], end: number[], style: DrawingStyle, time: number, zIndex: number): VideoAnnotation | null {
  if (tool === 'select') return null;
  const distance = Math.hypot(end[0] - start[0], end[1] - start[1]);
  const playerCircleTool = tool === 'player-circle';
  const spotlightTool = tool === 'spotlight';
  const ellipseTool = tool === 'highlight' || spotlightTool || playerCircleTool;
  const pointTool = tool === 'text' || ellipseTool;
  const defaultEnd = tool === 'text'
    ? [clamp01(start[0] + 0.11), clamp01(start[1] + 0.065)]
    : ellipseTool
      ? [clamp01(start[0] + (playerCircleTool ? 0.13 : spotlightTool ? 0.16 : 0.045)), clamp01(start[1] + (playerCircleTool ? 0.045 : spotlightTool ? 0.16 : 0.15))]
      : end;
  // A click (no drag) centres the default-sized ring or spotlight on the point clicked.
  const clicked = pointTool && distance < 0.006;
  if (clicked && ellipseTool) {
    const halfX = (defaultEnd[0] - start[0]) / 2, halfY = (defaultEnd[1] - start[1]) / 2;
    start = [clamp01(start[0] - halfX), clamp01(start[1] - halfY)];
    defaultEnd[0] = clamp01(start[0] + halfX * 2); defaultEnd[1] = clamp01(start[1] + halfY * 2);
  }
  const safeEnd = clicked ? defaultEnd : end;
  const x = Math.min(start[0], safeEnd[0]);
  const y = Math.min(start[1], safeEnd[1]);
  const width = Math.abs(safeEnd[0] - start[0]);
  const height = Math.abs(safeEnd[1] - start[1]);
  const type = tool;
  const points = type === 'zone'
    ? [x, y, width, height]
    : type === 'text'
      ? [start[0], start[1]]
      : [start[0], start[1], safeEnd[0], safeEnd[1]];
  const defaultDuration = tool === 'highlight' || tool === 'spotlight' || tool === 'player-circle' ? 4 : tool === 'connection-line' ? 3.5 : tool === 'text' ? 3 : 2.5;
  const annotation: VideoAnnotation = {
    id: id(),
    type,
    points,
    text: type === 'text' ? 'Press' : type === 'highlight' || type === 'spotlight' || type === 'player-circle' ? 'Player' : undefined,
    labelVisible: type === 'text' || type === 'highlight' || type === 'spotlight',
    color: type === 'player-circle' ? '#ffffff' : type === 'spotlight' ? '#dbeafe' : type === 'highlight' ? '#facc15' : style.color,
    fill: type === 'player-circle' ? '#f8fafc' : type === 'spotlight' ? '#dbeafe' : type === 'highlight' ? '#facc15' : style.fill,
    strokeWidth: type === 'player-circle' ? 2 : ellipseTool ? Math.max(2, Math.min(4.5, style.strokeWidth)) : style.strokeWidth,
    opacity: type === 'player-circle' ? 0.16 : type === 'spotlight' ? 0.78 : type === 'zone' || type === 'circle-zone' || ellipseTool ? style.opacity : 1,
    outlineOpacity: type === 'player-circle' || type === 'spotlight' ? 0 : 1,
    startTime: Math.max(0, time),
    endTime: Math.max(time + 0.5, time + defaultDuration),
    bend: type === 'run' ? 0.24 : 0,
    dashed: type === 'dashed-line' || type === 'run',
    locked: false,
    hidden: false,
    zIndex,
    motion: defaultMotion(type),
    pattern: defaultPattern(type),
    keyframes: [],
  };
  return upsertKeyframe(annotation, time, points);
}

export function upsertKeyframe(annotation: VideoAnnotation, time: number, points: number[]) {
  const rounded = Math.max(0, Number(time.toFixed(2)));
  const index = annotation.keyframes.findIndex(keyframe => Math.abs(keyframe.time - rounded) < 0.08);
  const nextKeyframe = { id: index >= 0 ? annotation.keyframes[index].id : id(), time: rounded, points: points.map(clamp01) };
  const keyframes = index >= 0
    ? annotation.keyframes.map((keyframe, keyframeIndex) => keyframeIndex === index ? nextKeyframe : keyframe)
    : [...annotation.keyframes, nextKeyframe];
  return { ...annotation, points: nextKeyframe.points, keyframes: keyframes.sort((a, b) => a.time - b.time) };
}

export function isAnnotationActive(annotation: VideoAnnotation, time: number) {
  return time >= annotation.startTime - 0.035 && time <= annotation.endTime + 0.035;
}

export function annotationDuration(annotation: VideoAnnotation) {
  return Math.max(MIN_ANNOTATION_DURATION, annotation.endTime - annotation.startTime);
}

export function annotationLabelVisible(annotation: VideoAnnotation) {
  if (annotation.type === 'player-circle') return annotation.labelVisible === true;
  return annotation.labelVisible !== false;
}

export function overlayVisualState(annotation: VideoAnnotation, time: number, forceVisible = false, animate = true) {
  if (annotation.motion === 'none') return { opacity: 1, scale: 1, slide: 0 };
  // Paused editing shows every live overlay at full strength; the motion plays back and exports.
  if (!animate && isAnnotationActive(annotation, time)) return { opacity: 1, scale: 1, slide: 0 };
  if (forceVisible && !isAnnotationActive(annotation, time)) return { opacity: 0.78, scale: 1, slide: 0 };
  const fadeWindow = Math.min(0.58, annotationDuration(annotation) / 2.05);
  const entering = clampRange((time - annotation.startTime) / Math.max(0.001, fadeWindow), 0, 1);
  const leaving = clampRange((annotation.endTime - time) / Math.max(0.001, fadeWindow), 0, 1);
  const progress = Math.min(entering, leaving);
  const eased = progress < 0.5
    ? 4 * progress * progress * progress
    : 1 - Math.pow(-2 * progress + 2, 3) / 2;
  const overshoot = annotation.motion === 'pop' && entering < 1 && leaving >= 0.98 ? Math.sin(entering * Math.PI) * 0.045 : 0;
  const visibleProgress = Math.max(0.18, eased);
  return {
    opacity: forceVisible ? Math.max(0.72, eased) : visibleProgress,
    scale: annotation.motion === 'pop' ? 0.88 + visibleProgress * 0.12 + overshoot : 1,
    slide: annotation.motion === 'slide' ? (1 - visibleProgress) * 0.055 : 0,
  };
}

export function interpolatePoints(start: number[], end: number[], progress: number) {
  const safeProgress = clampRange(progress, 0, 1);
  const length = Math.min(start.length, end.length);
  return Array.from({ length }, (_, index) => start[index] + (end[index] - start[index]) * safeProgress);
}

export function pointsAtTime(annotation: VideoAnnotation, time: number) {
  const keyframes = annotation.keyframes;
  if (!keyframes.length) return annotation.points;
  if (time <= keyframes[0].time) return keyframes[0].points;
  for (let index = 0; index < keyframes.length - 1; index += 1) {
    const from = keyframes[index];
    const to = keyframes[index + 1];
    if (time >= from.time && time <= to.time) {
      return interpolatePoints(from.points, to.points, (time - from.time) / Math.max(0.001, to.time - from.time));
    }
  }
  return keyframes[keyframes.length - 1].points;
}

export function annotationCenterAtTime(annotation: VideoAnnotation, time: number): [number, number] {
  const points = pointsAtTime(annotation, time);
  const bounds = boundsFromPoints(annotation.type, points);
  return [(bounds.x1 + bounds.x2) / 2, (bounds.y1 + bounds.y2) / 2];
}

export function linkedConnectionPoints(annotation: VideoAnnotation, time: number, annotations?: VideoAnnotation[]) {
  if (annotation.type !== 'connection-line' || !annotation.connectionIds?.length || !annotations?.length) return undefined;
  const points = annotation.connectionIds.flatMap(connectionId => {
    const linked = annotations.find(item => item.id === connectionId && item.type === 'player-circle');
    return linked ? annotationCenterAtTime(linked, time) : [];
  });
  return points.length >= 4 ? points : undefined;
}

export function resolvedPointsAtTime(annotation: VideoAnnotation, time: number, annotations?: VideoAnnotation[]) {
  return linkedConnectionPoints(annotation, time, annotations) ?? pointsAtTime(annotation, time);
}

export function translatePoints(type: VideoAnnotation['type'], points: number[], dx: number, dy: number) {
  if (type === 'zone') {
    const width = points[2] ?? 0;
    const height = points[3] ?? 0;
    return [
      clampRange(points[0] + dx, 0, Math.max(0, 1 - width)),
      clampRange(points[1] + dy, 0, Math.max(0, 1 - height)),
      width,
      height,
    ];
  }
  const xs = points.filter((_, index) => index % 2 === 0);
  const ys = points.filter((_, index) => index % 2 === 1);
  const safeDx = clampRange(dx, -Math.min(...xs), 1 - Math.max(...xs));
  const safeDy = clampRange(dy, -Math.min(...ys), 1 - Math.max(...ys));
  return points.map((point, index) => index % 2 === 0 ? point + safeDx : point + safeDy);
}

export function boundsFromPoints(type: VideoAnnotation['type'], points: number[]): Bounds {
  if (type === 'zone') {
    return { x1: points[0], y1: points[1], x2: points[0] + points[2], y2: points[1] + points[3] };
  }
  const xs = points.filter((_, index) => index % 2 === 0);
  const ys = points.filter((_, index) => index % 2 === 1);
  const pad = type === 'text' ? 0.04 : 0;
  return { x1: Math.min(...xs) - pad, y1: Math.min(...ys) - pad, x2: Math.max(...xs) + pad, y2: Math.max(...ys) + pad };
}

export function intersects(a: Bounds, b: Bounds) {
  return a.x1 <= b.x2 && a.x2 >= b.x1 && a.y1 <= b.y2 && a.y2 >= b.y1;
}

export function movePoint(points: number[], pointIndex: number, x: number, y: number) {
  const next = points.slice();
  const index = pointIndex * 2;
  if (index >= next.length - 1) return points;
  next[index] = clamp01(x);
  next[index + 1] = clamp01(y);
  return next;
}

export function resizePoints(type: VideoAnnotation['type'], points: number[], width: number, height: number) {
  if (type === 'text') return points;
  const bounds = boundsFromPoints(type, points);
  const centerX = (bounds.x1 + bounds.x2) / 2;
  const centerY = (bounds.y1 + bounds.y2) / 2;
  const safeWidth = clampRange(width, 0.01, 0.95);
  const safeHeight = clampRange(height, 0.01, 0.95);
  if (type === 'zone') {
    return [
      clampRange(centerX - safeWidth / 2, 0, Math.max(0, 1 - safeWidth)),
      clampRange(centerY - safeHeight / 2, 0, Math.max(0, 1 - safeHeight)),
      safeWidth,
      safeHeight,
    ];
  }
  if (type === 'polygon-zone') {
    const currentWidth = Math.max(0.001, bounds.x2 - bounds.x1);
    const currentHeight = Math.max(0.001, bounds.y2 - bounds.y1);
    const scaleX = safeWidth / currentWidth;
    const scaleY = safeHeight / currentHeight;
    return points.map((point, index) => index % 2 === 0
      ? clamp01(centerX + (point - centerX) * scaleX)
      : clamp01(centerY + (point - centerY) * scaleY));
  }
  const start = points.length >= 4 ? [points[0], points[1]] : [centerX, centerY];
  const end = points.length >= 4 ? [points[2], points[3]] : [centerX + safeWidth, centerY + safeHeight];
  const minX = centerX - safeWidth / 2;
  const minY = centerY - safeHeight / 2;
  const maxX = centerX + safeWidth / 2;
  const maxY = centerY + safeHeight / 2;
  const startLeft = start[0] <= end[0];
  const startTop = start[1] <= end[1];
  return [
    clamp01(startLeft ? minX : maxX),
    clamp01(startTop ? minY : maxY),
    clamp01(startLeft ? maxX : minX),
    clamp01(startTop ? maxY : minY),
  ];
}

export function polygonPath(ctx: CanvasRenderingContext2D, points: number[], width: number, height: number) {
  ctx.beginPath();
  for (let index = 0; index < points.length; index += 2) {
    const x = points[index] * width;
    const y = points[index + 1] * height;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function makePolygonArea(points: number[], style: DrawingStyle, time: number, zIndex: number): VideoAnnotation {
  const annotation: VideoAnnotation = {
    id: id(),
    type: 'polygon-zone',
    points,
    color: style.color,
    fill: style.fill,
    strokeWidth: Math.max(1.5, style.strokeWidth),
    opacity: style.opacity,
    outlineOpacity: 1,
    startTime: Math.max(0, time),
    endTime: Math.max(time + 0.5, time + 4),
    bend: 0,
    dashed: false,
    locked: false,
    hidden: false,
    zIndex,
    motion: defaultMotion('polygon-zone'),
    pattern: defaultPattern('polygon-zone'),
    keyframes: [],
  };
  return upsertKeyframe(annotation, time, points);
}

export function makeConnectionLine(points: number[], style: DrawingStyle, time: number, zIndex: number, connectionIds?: string[]): VideoAnnotation {
  const annotation: VideoAnnotation = {
    id: id(),
    type: 'connection-line',
    points,
    connectionIds,
    color: '#e5e7eb',
    fill: 'transparent',
    strokeWidth: Math.max(2.5, style.strokeWidth),
    opacity: 0.92,
    outlineOpacity: 0.92,
    startTime: Math.max(0, time),
    endTime: Math.max(time + 0.5, time + 4),
    bend: 0,
    dashed: false,
    locked: false,
    hidden: false,
    zIndex,
    motion: defaultMotion('connection-line'),
    pattern: defaultPattern('connection-line'),
    keyframes: [],
  };
  return upsertKeyframe(annotation, time, points);
}

export function duplicateAnnotation(annotation: VideoAnnotation, time: number) {
  const dx = 0.035;
  const dy = 0.035;
  const timeOffset = 0.15;
  return {
    ...annotation,
    id: id(),
    points: translatePoints(annotation.type, pointsAtTime(annotation, time), dx, dy),
    keyframes: annotation.keyframes.map(keyframe => ({
      ...keyframe,
      id: id(),
      time: keyframe.time + timeOffset,
      points: translatePoints(annotation.type, keyframe.points, dx, dy),
    })),
    zIndex: annotation.zIndex + 1,
    locked: false,
    hidden: false,
    startTime: annotation.startTime + timeOffset,
    endTime: annotation.endTime + timeOffset,
  };
}
export function curvedLinePoints(x1: number, y1: number, x2: number, y2: number, bend: number) {
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy) || 1;
  const amount = clampRange(bend, -0.65, 0.65) * length;
  return [x1, y1, midX - (dy / length) * amount, midY + (dx / length) * amount, x2, y2];
}
export function bendFromControl(x1: number, y1: number, x2: number, y2: number, controlX: number, controlY: number) {
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy) || 1;
  const normalX = -dy / length;
  const normalY = dx / length;
  return clampRange(((controlX - midX) * normalX + (controlY - midY) * normalY) / length, -0.65, 0.65);
}


/** Where a source moment sits on the untrimmed timeline (all freezes included). */
export function untrimmedOffset(sourceTime: number, duration: number, freezes: FreezeSegment[]) {
  return sourceToTimeline(buildTimelineSegments(0, duration, freezes), sourceTime);
}

/**
 * Overlay times are on the edited timeline, which starts at the in point. Moving the in point
 * shifts every overlay by the same amount so each one stays on the moment it was drawn on.
 */
export function shiftAnnotationsForTrim(annotations: VideoAnnotation[], fromStart: number, toStart: number, duration: number, freezes: FreezeSegment[]) {
  const delta = untrimmedOffset(toStart, duration, freezes) - untrimmedOffset(fromStart, duration, freezes);
  if (Math.abs(delta) < 1e-6) return annotations;
  return annotations.map(annotation => ({
    ...annotation,
    startTime: annotation.startTime - delta,
    endTime: annotation.endTime - delta,
    keyframes: annotation.keyframes.map(keyframe => ({ ...keyframe, time: keyframe.time - delta })),
  }));
}

/** Short readable name for an overlay in the layer list and timeline. */
export const overlayTypeLabels: Record<VideoAnnotation['type'], string> = {
  arrow: 'Pass', 'dashed-line': 'Line', run: 'Run', zone: 'Area', 'polygon-zone': 'Area', 'circle-zone': 'Circle',
  'player-circle': 'Player', 'connection-line': 'Link', highlight: 'Highlight', spotlight: 'Spotlight', text: 'Label',
};
export function overlayName(annotation: VideoAnnotation) {
  const text = annotation.text?.trim();
  const base = overlayTypeLabels[annotation.type];
  if (annotation.type === 'text') return text || base;
  return text && text !== 'Player' && annotationLabelVisible(annotation) ? text : base;
}
