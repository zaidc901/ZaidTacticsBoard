import type { GridMode, VideoAnnotation } from '../types/video';
import { NAME_TAG_FONT, nameTagSize, annotationLabelVisible, boundsFromPoints, clampRange, curvedLinePoints, isAnnotationActive, overlayVisualState, polygonPath, resolvedPointsAtTime } from './videoOverlays';

export function roundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

export function drawCanvasPattern(ctx: CanvasRenderingContext2D, annotation: VideoAnnotation, time: number, x: number, y: number, width: number, height: number, clipPath: () => void) {
  if (annotation.pattern === 'none') return;
  ctx.save();
  clipPath();
  ctx.clip();
  ctx.lineCap = 'round';
  if (annotation.pattern === 'diagonal') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, annotation.strokeWidth * 0.55);
    ctx.globalAlpha *= 0.24;
    const spacing = Math.max(24, Math.min(width, height) * 0.12);
    const offset = (time * 44) % spacing;
    for (let line = -height - width; line < width + height; line += spacing) {
      ctx.beginPath();
      ctx.moveTo(x + line + offset, y + height + 12);
      ctx.lineTo(x + line + height + offset, y - 12);
      ctx.stroke();
    }
  } else if (annotation.pattern === 'shine') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(10, annotation.strokeWidth * 3.5);
    ctx.globalAlpha *= 0.18;
    ctx.beginPath();
    ctx.moveTo(x + width * 0.18, y + height + 20);
    ctx.lineTo(x + width * 0.72, y - 20);
    ctx.stroke();
  } else if (annotation.pattern === 'grid') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, annotation.strokeWidth * 0.35);
    ctx.globalAlpha *= 0.16;
    const spacing = Math.max(22, Math.min(width, height) * 0.16);
    const offset = (time * 16) % spacing;
    for (let line = -spacing; line <= width + spacing; line += spacing) {
      ctx.beginPath();
      ctx.moveTo(x + line + offset, y);
      ctx.lineTo(x + line + offset, y + height);
      ctx.stroke();
    }
    for (let line = -spacing; line <= height + spacing; line += spacing) {
      ctx.beginPath();
      ctx.moveTo(x, y + line + offset);
      ctx.lineTo(x + width, y + line + offset);
      ctx.stroke();
    }
  } else if (annotation.pattern === 'scan') {
    const sweep = ((time * 0.8) % 1) * (width + height) - height * 0.5;
    const gradient = ctx.createLinearGradient(x + sweep - 28, y + height, x + sweep + 70, y);
    gradient.addColorStop(0, 'rgba(255,255,255,0)');
    gradient.addColorStop(0.5, 'rgba(255,255,255,.42)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha *= 0.42;
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(x + sweep - 34, y + height + 18);
    ctx.lineTo(x + sweep + 34, y + height + 18);
    ctx.lineTo(x + sweep + height + 96, y - 18);
    ctx.lineTo(x + sweep + height + 28, y - 18);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawArrowHead(ctx: CanvasRenderingContext2D, fromX: number, fromY: number, toX: number, toY: number, size: number) {
  const angle = Math.atan2(toY - fromY, toX - fromX);
  ctx.beginPath();
  ctx.moveTo(toX, toY);
  ctx.lineTo(toX - Math.cos(angle - Math.PI / 6) * size, toY - Math.sin(angle - Math.PI / 6) * size);
  ctx.lineTo(toX - Math.cos(angle + Math.PI / 6) * size, toY - Math.sin(angle + Math.PI / 6) * size);
  ctx.closePath();
  ctx.fill();
}
export function drawCanvasAnnotation(ctx: CanvasRenderingContext2D, annotation: VideoAnnotation, time: number, width: number, height: number, effectTime = time, annotations?: VideoAnnotation[]) {
  if (annotation.hidden || !isAnnotationActive(annotation, time)) return;
  const points = resolvedPointsAtTime(annotation, time, annotations);
  if (points.length < 2) return;
  const abs = (index: number) => [points[index] * width, points[index + 1] * height] as const;
  const visual = overlayVisualState(annotation, time);
  const baseAlpha = visual.opacity;
  ctx.save();
  ctx.globalAlpha = baseAlpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = annotation.color;
  ctx.fillStyle = annotation.color;
  ctx.lineWidth = annotation.strokeWidth;
  ctx.shadowColor = annotation.color;
  ctx.shadowBlur = annotation.type === 'dashed-line' ? 2 : 7;
  if (annotation.dashed) {
    ctx.setLineDash([14, 10]);
  }

  if (annotation.type === 'zone') {
    const x = points[0] * width;
    const y = points[1] * height;
    const w = points[2] * width;
    const h = points[3] * height;
    const fillAlpha = clampRange(annotation.opacity, 0, 1);
    if (fillAlpha > 0.001) {
      ctx.globalAlpha = baseAlpha * fillAlpha;
      ctx.fillStyle = annotation.fill;
      roundedRectPath(ctx, x, y, w, h, 12);
      ctx.fill();
      drawCanvasPattern(ctx, annotation, effectTime, x, y, w, h, () => roundedRectPath(ctx, x, y, w, h, 12));
    }
    ctx.globalAlpha = baseAlpha * Math.max(0, annotation.outlineOpacity);
    ctx.strokeStyle = annotation.color;
    roundedRectPath(ctx, x, y, w, h, 12);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (annotation.type === 'polygon-zone') {
    const bounds = boundsFromPoints(annotation.type, points);
    const x = bounds.x1 * width;
    const y = bounds.y1 * height;
    const w = (bounds.x2 - bounds.x1) * width;
    const h = (bounds.y2 - bounds.y1) * height;
    const fillAlpha = clampRange(annotation.opacity, 0, 1);
    if (fillAlpha > 0.001) {
      ctx.globalAlpha = baseAlpha * fillAlpha;
      ctx.fillStyle = annotation.fill;
      polygonPath(ctx, points, width, height);
      ctx.fill();
      drawCanvasPattern(ctx, annotation, effectTime, x, y, w, h, () => polygonPath(ctx, points, width, height));
    }
    ctx.globalAlpha = baseAlpha * Math.max(0, annotation.outlineOpacity);
    ctx.strokeStyle = annotation.color;
    polygonPath(ctx, points, width, height);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (annotation.type === 'circle-zone' || annotation.type === 'player-circle' || annotation.type === 'highlight' || annotation.type === 'spotlight') {
    const [x1, y1] = abs(0);
    const [x2, y2] = abs(2);
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const spotlight = annotation.type === 'spotlight';
    const tallTool = annotation.type === 'highlight';
    const playerDisc = annotation.type === 'player-circle';
    const spotRadius = Math.max(34, Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) / 2);
    const rx = spotlight ? spotRadius : Math.max(playerDisc ? 32 : tallTool ? 11 : 18, Math.abs(x2 - x1) / 2);
    const ry = spotlight ? spotRadius : Math.max(playerDisc ? 13 : tallTool ? 28 : 18, Math.abs(y2 - y1) / 2);
    const fillAlpha = clampRange(annotation.opacity, 0, 1);
    if (spotlight) {
      ctx.globalAlpha = baseAlpha * 0.24;
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, width, height);
      if (fillAlpha > 0.001) {
        const topY = Math.max(-height * 0.08, cy - ry * 4.7);
        const beamGradient = ctx.createLinearGradient(cx, topY, cx, cy + ry);
        beamGradient.addColorStop(0, 'rgba(241,248,255,0.22)');
        beamGradient.addColorStop(0.62, 'rgba(219,234,254,0.13)');
        beamGradient.addColorStop(1, 'rgba(226,242,255,0)');
        ctx.globalAlpha = baseAlpha * fillAlpha;
        ctx.fillStyle = beamGradient;
        ctx.beginPath();
        ctx.moveTo(cx - rx * 0.4, topY);
        ctx.lineTo(cx + rx * 0.4, topY);
        ctx.lineTo(cx + rx * 0.98, cy + ry * 0.1);
        ctx.lineTo(cx - rx * 0.98, cy + ry * 0.1);
        ctx.closePath();
        ctx.fill();
        const pool = ctx.createRadialGradient(cx, cy, Math.max(2, rx * 0.14), cx, cy, rx * 1.25);
        pool.addColorStop(0, 'rgba(248,252,255,0.5)');
        pool.addColorStop(0.62, 'rgba(191,219,254,0.28)');
        pool.addColorStop(1, 'rgba(191,219,254,0)');
        ctx.fillStyle = pool;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (!spotlight && fillAlpha > 0.001) {
      ctx.globalAlpha = baseAlpha * fillAlpha * (annotation.type === 'highlight' ? 0.36 : 1);
      ctx.fillStyle = annotation.fill;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (fillAlpha > 0.001 && annotation.pattern !== 'none' && annotation.pattern !== 'pulse-border' && !spotlight) {
      drawCanvasPattern(ctx, annotation, effectTime, cx - rx, cy - ry, rx * 2, ry * 2, () => {
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      });
    }
    ctx.lineWidth = annotation.strokeWidth;
    if (annotation.outlineOpacity > 0.01) {
      ctx.globalAlpha = baseAlpha * Math.max(0, annotation.outlineOpacity);
      ctx.strokeStyle = annotation.color;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (annotation.type === 'player-circle') {
      const text = annotationLabelVisible(annotation) ? annotation.text?.trim() : '';
      if (text) {
        let fontSize = 13;
        ctx.font = `800 ${fontSize}px Inter, Arial, sans-serif`;
        const maxWidth = Math.max(28, rx * 1.72);
        while (ctx.measureText(text).width > maxWidth && fontSize > 8) {
          fontSize -= 1;
          ctx.font = `800 ${fontSize}px Inter, Arial, sans-serif`;
        }
        ctx.globalAlpha = baseAlpha * 0.96;
        ctx.shadowBlur = 0;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#0b172a';
        ctx.fillText(text, cx, cy + 0.5);
        ctx.textAlign = 'start';
        ctx.textBaseline = 'alphabetic';
      }
    }
    if (annotation.type === 'highlight' || annotation.type === 'spotlight') {
      const text = annotation.text?.trim();
      if (text && annotationLabelVisible(annotation)) {
        ctx.font = 'bold 10px Inter, Arial, sans-serif';
        const labelWidth = Math.max(48, text.length * 7.4 + 14);
        const labelX = cx - labelWidth / 2;
        const labelY = cy + ry + 6;
        ctx.globalAlpha = baseAlpha * 0.9;
        ctx.shadowBlur = 6;
        ctx.shadowColor = '#020617';
        ctx.fillStyle = '#020617';
        roundedRectPath(ctx, labelX, labelY, labelWidth, 19, 6);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = baseAlpha;
        ctx.lineWidth = 0.8;
        ctx.strokeStyle = annotation.color;
        ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, cx, labelY + 9.5);
        ctx.textAlign = 'start';
        ctx.textBaseline = 'alphabetic';
      }
    }
    ctx.restore();
    return;
  }

  if (annotation.type === 'connection-line') {
    const absPoints = points.map((point, index) => index % 2 === 0 ? point * width : point * height);
    if (absPoints.length < 4) {
      ctx.restore();
      return;
    }
    ctx.shadowBlur = 8;
    ctx.globalAlpha = baseAlpha * Math.max(0, annotation.outlineOpacity);
    ctx.strokeStyle = annotation.color;
    ctx.lineWidth = annotation.strokeWidth;
    ctx.beginPath();
    ctx.moveTo(absPoints[0], absPoints[1]);
    for (let index = 2; index < absPoints.length; index += 2) ctx.lineTo(absPoints[index], absPoints[index + 1]);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.restore();
    return;
  }

  if (annotation.type === 'text') {
    const [x, y] = abs(0);
    const text = annotation.text || 'Label';
    const { width: tagWidth, height: tagHeight } = nameTagSize(text);
    const left = x - 10, top = y - tagHeight + 6;
    ctx.setLineDash([]);
    ctx.shadowBlur = 7;
    ctx.shadowColor = '#0b172a';
    ctx.globalAlpha = baseAlpha * 0.88;
    ctx.fillStyle = '#020617';
    roundedRectPath(ctx, left, top, tagWidth, tagHeight, 8);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = baseAlpha;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = annotation.color;
    ctx.stroke();
    ctx.save();
    roundedRectPath(ctx, left, top, tagWidth, tagHeight, 8);
    ctx.clip();
    ctx.fillStyle = annotation.color;
    ctx.fillRect(left, top, 4, tagHeight);
    ctx.restore();
    ctx.font = `bold ${NAME_TAG_FONT}px Inter, Arial, sans-serif`;
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, left + tagWidth / 2, top + tagHeight / 2 + 0.5);
    ctx.restore();
    return;
  }

  const [x1, y1] = abs(0);
  const [x2, y2] = abs(2);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  const curved = annotation.type === 'run' || Math.abs(annotation.bend) > 0.01;
  if (curved) {
    const [, , controlX, controlY] = curvedLinePoints(x1, y1, x2, y2, annotation.bend);
    ctx.quadraticCurveTo(controlX, controlY, x2, y2);
  } else {
    ctx.lineTo(x2, y2);
  }
  ctx.stroke();
  if (annotation.type !== 'dashed-line') {
    ctx.setLineDash([]);
    drawArrowHead(ctx, x1, y1, x2, y2, 10 + annotation.strokeWidth * 1.2);
  }
  ctx.restore();
}

export function drawCanvasGrid(ctx: CanvasRenderingContext2D, mode: GridMode, width: number, height: number) {
  if (mode === 'off') return;
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.34;
  ctx.setLineDash([14, 14]);
  const verticals = mode === 'thirds' ? [1 / 3, 2 / 3] : [0.18, 0.38, 0.62, 0.82];
  const horizontals = mode === 'thirds' ? [1 / 3, 2 / 3] : [0.2, 0.5, 0.8];
  verticals.forEach(value => {
    ctx.beginPath();
    ctx.moveTo(width * value, 0);
    ctx.lineTo(width * value, height);
    ctx.stroke();
  });
  horizontals.forEach(value => {
    ctx.beginPath();
    ctx.moveTo(0, height * value);
    ctx.lineTo(width, height * value);
    ctx.stroke();
  });
  ctx.restore();
}
