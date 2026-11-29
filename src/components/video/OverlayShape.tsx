import { useEffect, useRef } from 'react';
import Konva from 'konva';
import { Arrow, Circle, Ellipse, Group, Line, Rect, Text } from 'react-konva';
import type { Mapper, VideoAnnotation } from '../../types/video';
import { HIT_FILL, NAME_TAG_FONT, nameTagSize, annotationLabelVisible, bendFromControl, boundsFromPoints, clampRange, curvedLinePoints, isAnnotationActive, movePoint, overlayVisualState, resizePoints, resolvedPointsAtTime } from '../../utils/videoOverlays';

function OverlayShapeInner({ annotation, time, effectTime, mapper, selected, shapeEditing = false, animate = true, linkedAnnotations, connectMode = false, connectArmed = false, onSelect, onMoveAtTime, onTranslateAtTime, onEditText, onSetBend, onConnectPick, onConnectCancel, onBeginEdit }: {
  annotation: VideoAnnotation;
  time: number;
  effectTime?: number;
  mapper: Mapper;
  selected: boolean;
  shapeEditing?: boolean;
  /** Play enter/exit motion. Off while paused so overlays read at full strength while editing. */
  animate?: boolean;
  /** Off while a drawing tool is active, so drawing over an overlay draws instead of grabbing it. */
  interactive?: boolean;
  linkedAnnotations?: VideoAnnotation[];
  connectMode?: boolean;
  connectArmed?: boolean;
  onSelect: (id: string, additive: boolean) => void;
  onMoveAtTime: (id: string, points: number[]) => void;
  onTranslateAtTime: (id: string, dx: number, dy: number) => void;
  onEditText: (id: string) => void;
  onSetBend: (id: string, bend: number) => void;
  onConnectPick?: (id: string) => void;
  onConnectCancel?: () => void;
  onBeginEdit?: () => void;
}) {
  const dragStart = useRef<{ clientX: number; clientY: number; points: number[]; moved: boolean; scale: number; lastDx: number; lastDy: number } | null>(null);
  const dragFrame = useRef<number | null>(null);
  const dragCleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => {
    if (dragFrame.current !== null) cancelAnimationFrame(dragFrame.current);
    dragCleanup.current?.();
  }, []);
  if (annotation.hidden || (!selected && !isAnnotationActive(annotation, time))) return null;
  const points = resolvedPointsAtTime(annotation, time, linkedAnnotations);
  if (points.length < 2) return null;
  const effectClock = effectTime ?? time;
  const visual = overlayVisualState(annotation, time, selected, animate);
  const linkedConnection = annotation.type === 'connection-line' && Boolean(annotation.connectionIds?.length);
  const rightClickConnectableDisc = connectMode && annotation.type === 'player-circle';
  const pickConnection = (event: Konva.KonvaEventObject<MouseEvent | PointerEvent>) => {
    if (!rightClickConnectableDisc) return false;
    event.evt.preventDefault();
    event.cancelBubble = true;
    onConnectPick?.(annotation.id);
    return true;
  };
  const commitBodyDrag = (clientX: number, clientY: number, finish = false) => {
    const start = dragStart.current;
    if (!start) return;
    const dx = (clientX - start.clientX) / (mapper.width * start.scale);
    const dy = (clientY - start.clientY) / (mapper.height * start.scale);
    if (Math.hypot(dx * mapper.width * start.scale, dy * mapper.height * start.scale) >= 3) {
      if (!start.moved) onBeginEdit?.();
      start.moved = true;
      onTranslateAtTime(annotation.id, dx - start.lastDx, dy - start.lastDy);
      start.lastDx = dx; start.lastDy = dy;
    }
    if (finish) dragStart.current = null;
  };
  const beginBodyDrag = (event: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    event.cancelBubble = true;
    const native = event.evt;
    if (rightClickConnectableDisc && !('button' in native && native.button === 2)) {
      if ('preventDefault' in native) native.preventDefault();
      onConnectPick?.(annotation.id);
      return;
    }
    if (annotation.locked || linkedConnection) return;
    if ('button' in native && native.button === 2) {
      native.preventDefault();
      return;
    }
    if (connectMode && connectArmed) onConnectCancel?.();
    const additive = 'ctrlKey' in native && (native.ctrlKey || native.metaKey || native.shiftKey);
    if (additive || !selected) onSelect(annotation.id, Boolean(additive));
    const point = 'touches' in native ? native.touches[0] : native;
    if (!point) return;
    dragStart.current = { clientX: point.clientX, clientY: point.clientY, points: points.slice(), moved: false, lastDx: 0, lastDy: 0, scale: (event.target.getStage()?.container().getBoundingClientRect().width ?? mapper.width) / mapper.width };
    const stage = event.target.getStage();
    if (stage) stage.container().style.cursor = 'grabbing';

    const moveMouse = (moveEvent: MouseEvent) => {
      moveEvent.preventDefault();
      if (dragFrame.current !== null) cancelAnimationFrame(dragFrame.current);
      dragFrame.current = requestAnimationFrame(() => { dragFrame.current = null; commitBodyDrag(moveEvent.clientX, moveEvent.clientY); });
    };
    const endMouse = (upEvent: MouseEvent) => {
      if (dragFrame.current !== null) cancelAnimationFrame(dragFrame.current);
      dragFrame.current = null;
      commitBodyDrag(upEvent.clientX, upEvent.clientY, true);
      window.removeEventListener('mousemove', moveMouse);
      window.removeEventListener('mouseup', endMouse);
      if (stage) stage.container().style.cursor = annotation.locked ? 'default' : 'grab';
    };
    const moveTouch = (moveEvent: TouchEvent) => {
      const touch = moveEvent.touches[0];
      if (!touch) return;
      moveEvent.preventDefault();
      if (dragFrame.current !== null) cancelAnimationFrame(dragFrame.current);
      dragFrame.current = requestAnimationFrame(() => { dragFrame.current = null; commitBodyDrag(touch.clientX, touch.clientY); });
    };
    const endTouch = (endEvent: TouchEvent) => {
      if (dragFrame.current !== null) cancelAnimationFrame(dragFrame.current);
      dragFrame.current = null;
      const touch = endEvent.changedTouches[0];
      if (touch) commitBodyDrag(touch.clientX, touch.clientY, true);
      else dragStart.current = null;
      window.removeEventListener('touchmove', moveTouch);
      window.removeEventListener('touchend', endTouch);
      window.removeEventListener('touchcancel', endTouch);
      if (stage) stage.container().style.cursor = annotation.locked ? 'default' : 'grab';
    };
    dragCleanup.current?.();
    dragCleanup.current = () => {
      window.removeEventListener('mousemove', moveMouse); window.removeEventListener('mouseup', endMouse);
      window.removeEventListener('touchmove', moveTouch); window.removeEventListener('touchend', endTouch); window.removeEventListener('touchcancel', endTouch);
    };
    if ('touches' in native) {
      window.addEventListener('touchmove', moveTouch, { passive: false });
      window.addEventListener('touchend', endTouch, { once: true });
      window.addEventListener('touchcancel', endTouch, { once: true });
    } else {
      window.addEventListener('mousemove', moveMouse);
      window.addEventListener('mouseup', endMouse, { once: true });
    }
  };
  const interactionProps = {
    draggable: false,
    onMouseDown: beginBodyDrag,
    onTouchStart: beginBodyDrag,
    onContextMenu: (event: Konva.KonvaEventObject<PointerEvent>) => {
      if (!pickConnection(event)) {
        event.evt.preventDefault();
        if (connectMode && connectArmed) onConnectCancel?.();
      }
    },
    onMouseMove: (event: Konva.KonvaEventObject<MouseEvent>) => {
      const stage = event.target.getStage();
      if (stage && !annotation.locked) stage.container().style.cursor = linkedConnection ? 'pointer' : 'grab';
    },
    opacity: visual.opacity,
  };
  const selectionColor = '#facc15';
  const abs = (index: number) => mapper.toAbs(points[index], points[index + 1]);
  const [x1, y1] = abs(0);
  const borderDash = annotation.dashed ? [14, 10] : undefined;
  const borderDashOffset = 0;
  const renderFxLines = (x: number, y: number, width: number, height: number) => {
    if (annotation.pattern === 'none' || annotation.pattern === 'pulse-border') return null;
    const spacing = Math.max(22, Math.min(width, height) * 0.12);
    if (annotation.pattern === 'shine') {
      return <Line points={[x + width * 0.18, y + height + 18, x + width * 0.72, y - 18]} stroke="#ffffff" strokeWidth={Math.max(8, annotation.strokeWidth * 3.2)} opacity={0.18} lineCap="round" listening={false} />;
    }
    if (annotation.pattern === 'grid') {
      const gridSpacing = Math.max(22, Math.min(width, height) * 0.16);
      const offset = (effectClock * 16) % gridSpacing;
      const verticals = Math.ceil(width / gridSpacing) + 3;
      const horizontals = Math.ceil(height / gridSpacing) + 3;
      return <>
        {Array.from({ length: verticals }, (_, index) => <Line key={`v-${index}`} points={[x - gridSpacing + index * gridSpacing + offset, y, x - gridSpacing + index * gridSpacing + offset, y + height]} stroke="#ffffff" strokeWidth={Math.max(1, annotation.strokeWidth * 0.35)} opacity={0.16} listening={false} />)}
        {Array.from({ length: horizontals }, (_, index) => <Line key={`h-${index}`} points={[x, y - gridSpacing + index * gridSpacing + offset, x + width, y - gridSpacing + index * gridSpacing + offset]} stroke="#ffffff" strokeWidth={Math.max(1, annotation.strokeWidth * 0.35)} opacity={0.14} listening={false} />)}
      </>;
    }
    if (annotation.pattern === 'scan') {
      const sweep = ((effectClock * 0.8) % 1) * (width + height) - height * 0.5;
      return <Line points={[x + sweep, y + height + 18, x + sweep + height + 58, y - 18]} stroke="#ffffff" strokeWidth={Math.max(16, annotation.strokeWidth * 4.2)} opacity={0.26} lineCap="round" listening={false} />;
    }
    const count = Math.ceil((width + height) / spacing) + 5;
    const offset = (effectClock * 44) % spacing;
    return <>
      {Array.from({ length: count }, (_, index) => {
        const start = x - height + index * spacing + offset - spacing * 2;
        return <Line key={index} points={[start, y + height + 10, start + height + 34, y - 10]} stroke="#ffffff" strokeWidth={Math.max(1.5, annotation.strokeWidth * 0.55)} opacity={0.22} lineCap="round" listening={false} />;
      })}
    </>;
  };
  const renderRectFx = (x: number, y: number, width: number, height: number) => {
    if (annotation.pattern === 'none' || annotation.pattern === 'pulse-border') return null;
    return <Group clipX={x} clipY={y} clipWidth={width} clipHeight={height} listening={false}>{renderFxLines(x, y, width, height)}</Group>;
  };
  const renderPolygonFx = (absPoints: number[]) => {
    if (annotation.pattern === 'none' || annotation.pattern === 'pulse-border') return null;
    const xs = absPoints.filter((_, index) => index % 2 === 0);
    const ys = absPoints.filter((_, index) => index % 2 === 1);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const width = Math.max(1, Math.max(...xs) - minX);
    const height = Math.max(1, Math.max(...ys) - minY);
    return <Group listening={false} clipFunc={(ctx: Konva.Context) => {
      ctx.beginPath();
      for (let index = 0; index < absPoints.length; index += 2) {
        if (index === 0) ctx.moveTo(absPoints[index], absPoints[index + 1]);
        else ctx.lineTo(absPoints[index], absPoints[index + 1]);
      }
      ctx.closePath();
    }}>{renderFxLines(minX, minY, width, height)}</Group>;
  };
  const renderEllipseFx = (cx: number, cy: number, rx: number, ry: number) => {
    if (annotation.pattern === 'none' || annotation.pattern === 'pulse-border') return null;
    return <Group listening={false} clipFunc={(ctx: Konva.Context) => {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    }}>{renderFxLines(cx - rx, cy - ry, rx * 2, ry * 2)}</Group>;
  };
  const renderPointHandle = (pointIndex: number, x: number, y: number, accent = '#2563eb') => {
    if (!selected || !shapeEditing || annotation.locked) return null;
    return <Group
      x={x}
      y={y}
      draggable
      dragDistance={1}
      onMouseDown={event => { event.cancelBubble = true; onSelect(annotation.id, false); }}
      onTouchStart={event => { event.cancelBubble = true; onSelect(annotation.id, false); }}
      onDragStart={event => {
        event.cancelBubble = true;
        onBeginEdit?.();
      }}
      onDragMove={event => {
        event.cancelBubble = true;
        const node = event.currentTarget as Konva.Group;
        const rel = mapper.toRel(node.x(), node.y());
        onMoveAtTime(annotation.id, movePoint(points, pointIndex, rel.x, rel.y));
      }}
      onDragEnd={event => {
        event.cancelBubble = true;
        const node = event.currentTarget as Konva.Group;
        const rel = mapper.toRel(node.x(), node.y());
        onMoveAtTime(annotation.id, movePoint(points, pointIndex, rel.x, rel.y));
      }}
    >
      <Circle radius={17} fill={HIT_FILL} />
      <Circle radius={8} fill="#ffffff" stroke={accent} strokeWidth={2.25} shadowColor="#020617" shadowBlur={7} shadowOpacity={0.22} />
      <Circle radius={2.3} fill={accent} />
    </Group>;
  };
  const renderResizeHandle = () => {
    if (!selected || !shapeEditing || annotation.locked || annotation.type === 'text' || annotation.type === 'polygon-zone' || annotation.type === 'connection-line') return null;
    const bounds = boundsFromPoints(annotation.type, points);
    const center = { x: (bounds.x1 + bounds.x2) / 2, y: (bounds.y1 + bounds.y2) / 2 };
    const [handleX, handleY] = mapper.toAbs(bounds.x2, bounds.y2);
    return <Group
      x={handleX}
      y={handleY}
      draggable
      dragDistance={1}
      onMouseDown={event => { event.cancelBubble = true; onSelect(annotation.id, false); }}
      onTouchStart={event => { event.cancelBubble = true; onSelect(annotation.id, false); }}
      onDragStart={event => {
        event.cancelBubble = true;
        onBeginEdit?.();
      }}
      onDragMove={event => {
        event.cancelBubble = true;
        const node = event.currentTarget as Konva.Group;
        const rel = mapper.toRel(node.x(), node.y());
        const width = Math.max(0.01, Math.abs(rel.x - center.x) * 2);
        const height = Math.max(0.01, Math.abs(rel.y - center.y) * 2);
        onMoveAtTime(annotation.id, resizePoints(annotation.type, points, width, height));
      }}
      onDragEnd={event => {
        event.cancelBubble = true;
        const node = event.currentTarget as Konva.Group;
        const rel = mapper.toRel(node.x(), node.y());
        const width = Math.max(0.01, Math.abs(rel.x - center.x) * 2);
        const height = Math.max(0.01, Math.abs(rel.y - center.y) * 2);
        onMoveAtTime(annotation.id, resizePoints(annotation.type, points, width, height));
      }}
    >
      <Rect x={-18} y={-18} width={36} height={36} fill={HIT_FILL} cornerRadius={8} />
      <Rect x={-6} y={-6} width={12} height={12} cornerRadius={3} fill="#ffffff" stroke="#2563eb" strokeWidth={2} />
    </Group>;
  };

  if (annotation.type === 'zone') {
    const [x, y, w, h] = points;
    const [rx, ry] = mapper.toAbs(x, y);
    const width = w * mapper.width;
    const height = h * mapper.height;
    const fillAlpha = clampRange(annotation.opacity, 0, 1);
    return <>
      <Group {...interactionProps}>
        {fillAlpha > 0.001 && <Rect x={rx} y={ry} width={width} height={height} fill={annotation.fill} opacity={fillAlpha} cornerRadius={10} shadowColor={annotation.fill} shadowBlur={10} shadowOpacity={0.18} />}
        {fillAlpha > 0.001 && renderRectFx(rx, ry, width, height)}
        <Rect x={rx} y={ry} width={width} height={height} stroke={annotation.color} strokeWidth={annotation.strokeWidth} opacity={annotation.outlineOpacity} dash={borderDash} dashOffset={borderDashOffset} cornerRadius={10} />
        {selected && <Rect x={rx - 4} y={ry - 4} width={width + 8} height={height + 8} stroke={selectionColor} strokeWidth={2} opacity={0.8} cornerRadius={12} />}
        <Rect x={rx - 20} y={ry - 20} width={width + 40} height={height + 40} fill={HIT_FILL} cornerRadius={18} />
      </Group>
      {renderResizeHandle()}
    </>;
  }

  if (annotation.type === 'polygon-zone') {
    const absPoints = points.flatMap((point, index, all) => index % 2 === 0 ? mapper.toAbs(point, all[index + 1]) : []);
    const xs = absPoints.filter((_, index) => index % 2 === 0);
    const ys = absPoints.filter((_, index) => index % 2 === 1);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const width = Math.max(1, Math.max(...xs) - minX);
    const height = Math.max(1, Math.max(...ys) - minY);
    const fillAlpha = clampRange(annotation.opacity, 0, 1);
    return <>
      <Group {...interactionProps}>
        <Rect x={minX - 22} y={minY - 22} width={width + 44} height={height + 44} fill={HIT_FILL} cornerRadius={12} />
        {annotation.outlineOpacity > 0.01 && <Line points={absPoints} closed stroke={annotation.color} strokeWidth={annotation.strokeWidth + 9} opacity={0.12 * annotation.outlineOpacity} lineJoin="round" shadowColor={annotation.color} shadowBlur={18} shadowOpacity={0.22} listening={false} />}
        {fillAlpha > 0.001 && <Line points={absPoints} closed fill={annotation.fill} opacity={fillAlpha} lineJoin="round" shadowColor={annotation.fill} shadowBlur={8} shadowOpacity={0.14} />}
        {fillAlpha > 0.001 && renderPolygonFx(absPoints)}
        <Line points={absPoints} closed stroke={annotation.color} strokeWidth={annotation.strokeWidth} opacity={annotation.outlineOpacity} dash={borderDash} dashOffset={borderDashOffset} lineJoin="round" />
        {selected && <Line points={absPoints} closed stroke={selectionColor} strokeWidth={annotation.strokeWidth + 3} opacity={0.36} lineJoin="round" />}
        <Line points={absPoints} closed fill={HIT_FILL} stroke={HIT_FILL} strokeWidth={28} hitStrokeWidth={28} lineJoin="round" />
      </Group>
      {selected && points.map((point, index, all) => {
        if (index % 2 !== 0) return null;
        const [px, py] = mapper.toAbs(point, all[index + 1]);
        return <Group key={`polygon-handle-${index}`} listening>{renderPointHandle(index / 2, px, py, '#22d3ee')}</Group>;
      })}
    </>;
  }

  if (annotation.type === 'connection-line') {
    const absPoints = points.flatMap((point, index, all) => index % 2 === 0 ? mapper.toAbs(point, all[index + 1]) : []);
    if (absPoints.length < 4) return null;
    const xs = absPoints.filter((_, index) => index % 2 === 0);
    const ys = absPoints.filter((_, index) => index % 2 === 1);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const width = Math.max(1, Math.max(...xs) - minX);
    const height = Math.max(1, Math.max(...ys) - minY);
    return <>
      <Group {...interactionProps}>
        <Rect x={minX - 24} y={minY - 24} width={width + 48} height={height + 48} fill={HIT_FILL} cornerRadius={14} />
        <Line points={absPoints} stroke="#ffffff" strokeWidth={annotation.strokeWidth + 28} opacity={0.01} lineCap="round" lineJoin="round" />
        {selected && <Line points={absPoints} stroke={selectionColor} strokeWidth={annotation.strokeWidth + 5} opacity={0.3} lineCap="round" lineJoin="round" />}
        <Line points={absPoints} stroke={annotation.color} strokeWidth={annotation.strokeWidth} opacity={annotation.outlineOpacity} lineCap="round" lineJoin="round" shadowColor={annotation.color} shadowBlur={7} />
      </Group>
      {selected && !linkedConnection && points.map((point, index, all) => {
        if (index % 2 !== 0) return null;
        const [px, py] = mapper.toAbs(point, all[index + 1]);
        return <Group key={`connection-handle-${index}`} listening>{renderPointHandle(index / 2, px, py, '#38bdf8')}</Group>;
      })}
    </>;
  }

  if (annotation.type === 'circle-zone' || annotation.type === 'player-circle' || annotation.type === 'highlight' || annotation.type === 'spotlight') {
    const [x2, y2] = abs(2);
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const spotlight = annotation.type === 'spotlight';
    const tallTool = annotation.type === 'highlight';
    const playerDisc = annotation.type === 'player-circle';
    const spotRadius = Math.max(34, Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) / 2);
    const rx = spotlight ? spotRadius : Math.max(playerDisc ? 32 : tallTool ? 9 : 16, Math.abs(x2 - x1) / 2);
    const ry = spotlight ? spotRadius : Math.max(playerDisc ? 13 : tallTool ? 32 : 16, Math.abs(y2 - y1) / 2);
    const label = annotation.text?.trim();
    const labelWidth = label ? Math.max(48, label.length * 7.4 + 14) : 0;
    const fillAlpha = clampRange(annotation.opacity, 0, 1);
    return <>
      {annotation.type === 'spotlight' && <Group listening={false} opacity={visual.opacity}>
        <Rect x={0} y={0} width={mapper.width} height={mapper.height} fill="#020617" opacity={0.24} />
        {fillAlpha > 0.001 && <>
          <Line points={[cx - rx * 0.4, Math.max(-mapper.height * 0.08, cy - ry * 4.7), cx + rx * 0.4, Math.max(-mapper.height * 0.08, cy - ry * 4.7), cx + rx * 0.98, cy + ry * 0.1, cx - rx * 0.98, cy + ry * 0.1]} closed fill="#eff6ff" opacity={0.13 * fillAlpha} shadowColor="#dbeafe" shadowBlur={18} shadowOpacity={0.18} />
          <Ellipse x={cx} y={cy} radiusX={rx} radiusY={ry} fill="#dbeafe" opacity={0.2 * fillAlpha} shadowColor="#dbeafe" shadowBlur={28} shadowOpacity={0.34 * fillAlpha} />
          <Ellipse x={cx} y={cy} radiusX={rx * 0.62} radiusY={ry * 0.62} fill="#ffffff" opacity={0.1 * fillAlpha} />
        </>}
      </Group>}
      <Group x={cx} y={cy} {...interactionProps} onDblClick={() => onEditText(annotation.id)} onDblTap={() => onEditText(annotation.id)}>
        {annotation.type !== 'spotlight' && fillAlpha > 0.001 && <Ellipse x={0} y={0} radiusX={rx} radiusY={ry} fill={annotation.fill} opacity={fillAlpha * (annotation.type === 'highlight' ? 0.34 : 1)} shadowColor={annotation.fill} shadowBlur={9} shadowOpacity={0.16} />}
        {annotation.type !== 'spotlight' && fillAlpha > 0.001 && renderEllipseFx(0, 0, rx, ry)}
        {annotation.outlineOpacity > 0.01 && <Ellipse x={0} y={0} radiusX={rx} radiusY={ry} stroke={annotation.color} strokeWidth={annotation.strokeWidth} opacity={annotation.outlineOpacity} dash={borderDash} dashOffset={borderDashOffset} />}
        {label && playerDisc && annotationLabelVisible(annotation) && <Text
          x={-rx + 5}
          y={-Math.max(8, ry * 0.58)}
          width={Math.max(10, rx * 2 - 10)}
          height={Math.max(16, ry * 1.16)}
          text={label}
          align="center"
          verticalAlign="middle"
          fill="#0b172a"
          fontFamily="Inter, Arial, sans-serif"
          fontSize={Math.max(8, Math.min(13, ry * 0.82))}
          fontStyle="bold"
          listening={false}
        />}
        {label && (annotation.type === 'highlight' || annotation.type === 'spotlight') && annotationLabelVisible(annotation) && <Group
          x={0}
          y={ry + 6}
          onClick={event => { event.cancelBubble = true; onEditText(annotation.id); }}
          onTap={event => { event.cancelBubble = true; onEditText(annotation.id); }}
        >
          <Rect x={-labelWidth / 2} y={0} width={labelWidth} height={19} fill="#020617" opacity={0.9} stroke={annotation.color} strokeWidth={0.8} cornerRadius={6} shadowColor="#020617" shadowBlur={6} shadowOpacity={0.22} />
          <Text x={-labelWidth / 2} y={0} width={labelWidth} height={19} text={label} align="center" verticalAlign="middle" fill="#f8fafc" fontFamily="Inter, Arial, sans-serif" fontSize={10} fontStyle="bold" />
        </Group>}
        {selected && <Ellipse x={0} y={0} radiusX={rx + 5} radiusY={ry + 5} stroke={selectionColor} strokeWidth={1.8} opacity={0.82} />}
        <Ellipse x={0} y={0} radiusX={rx + (playerDisc ? 8 : 30)} radiusY={ry + (playerDisc ? 7 : 30)} fill={HIT_FILL} stroke={HIT_FILL} strokeWidth={playerDisc ? 4 : 22} />
      </Group>
      {renderResizeHandle()}
    </>;
  }

  if (annotation.type === 'text') {
    const text = annotation.text || 'Label';
    const { width, height } = nameTagSize(text);
    return <Group x={x1} y={y1} {...interactionProps} onDblClick={() => onEditText(annotation.id)} onDblTap={() => onEditText(annotation.id)}>
      <Rect x={-10} y={-height + 6} width={width} height={height} fill="#020617" opacity={0.88} stroke={selected ? selectionColor : annotation.color} strokeWidth={selected ? 2 : 1.5} cornerRadius={8} shadowColor="#0b172a" shadowBlur={7} shadowOpacity={0.18} />
      <Rect x={-10} y={-height + 6} width={4} height={height} fill={annotation.color} cornerRadius={[8, 0, 0, 8]} listening={false} />
      <Text x={-10} y={-height + 6} width={width} height={height} padding={0} align="center" verticalAlign="middle" text={text} fill="#f8fafc" fontFamily="Inter, Arial, sans-serif" fontSize={NAME_TAG_FONT} fontStyle="bold" listening={false} />
    </Group>;
  }

  const [x2, y2] = abs(2);
  const curved = annotation.type === 'run' || Math.abs(annotation.bend) > 0.01;
  const curvePoints = (() => {
    if (!curved) return [x1, y1, x2, y2];
    return curvedLinePoints(x1, y1, x2, y2, annotation.bend);
  })();
  const lineProps = {
    points: curvePoints,
    tension: curved ? 0.45 : 0,
    lineCap: 'round' as const,
    lineJoin: 'round' as const,
  };
  const control = curvedLinePoints(x1, y1, x2, y2, annotation.bend).slice(2, 4);
  return <>
    <Group {...interactionProps}>
      <Line {...lineProps} stroke="#ffffff" strokeWidth={annotation.strokeWidth + 30} opacity={0.01} />
      {selected && <Arrow {...lineProps} pointerLength={12} pointerWidth={12} stroke={selectionColor} fill={selectionColor} strokeWidth={annotation.strokeWidth + 5} opacity={0.28} />}
      {annotation.type === 'dashed-line'
        ? <Line {...lineProps} stroke={annotation.color} strokeWidth={annotation.strokeWidth} dash={borderDash ?? [14, 9]} dashOffset={borderDashOffset} shadowColor={annotation.color} shadowBlur={5} />
        : <Arrow {...lineProps} pointerLength={10} pointerWidth={10} stroke={annotation.color} fill={annotation.color} strokeWidth={annotation.strokeWidth} dash={borderDash} dashOffset={borderDashOffset} shadowColor={annotation.color} shadowBlur={6} />}
    </Group>
    {renderPointHandle(0, x1, y1, '#38bdf8')}
    {renderPointHandle(1, x2, y2, '#38bdf8')}
    {selected && shapeEditing && <Group
      x={control[0]}
      y={control[1]}
      draggable
      dragDistance={1}
      onMouseDown={event => { event.cancelBubble = true; onSelect(annotation.id, false); }}
      onTouchStart={event => { event.cancelBubble = true; onSelect(annotation.id, false); }}
      onDragStart={event => {
        event.cancelBubble = true;
        onBeginEdit?.();
      }}
      onDragMove={event => {
        event.cancelBubble = true;
        const node = event.currentTarget as Konva.Group;
        onSetBend(annotation.id, bendFromControl(x1, y1, x2, y2, node.x(), node.y()));
      }}
      onDragEnd={event => {
        event.cancelBubble = true;
        const node = event.currentTarget as Konva.Group;
        onSetBend(annotation.id, bendFromControl(x1, y1, x2, y2, node.x(), node.y()));
      }}
    >
      <Circle radius={19} fill={HIT_FILL} />
      <Circle radius={12} fill="#22d3ee" opacity={0.2} stroke="#67e8f9" strokeWidth={1} />
      <Circle radius={7.5} fill="#ffffff" stroke="#0891b2" strokeWidth={2.2} shadowColor="#020617" shadowBlur={7} shadowOpacity={0.25} />
      <Circle radius={2.3} fill="#0891b2" />
    </Group>}
    {renderResizeHandle()}
  </>;
}

export function OverlayShape(props: Parameters<typeof OverlayShapeInner>[0]) {
  const node = <OverlayShapeInner {...props} />;
  return props.interactive === false ? <Group listening={false}>{node}</Group> : node;
}
