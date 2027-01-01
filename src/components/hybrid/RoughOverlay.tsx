import { useEffect, useRef } from 'react';
import rough from 'roughjs';
import type { AnnotationSpec } from '../../types/episode.ts';
import type { StylePack } from '../../lib/styles.ts';

interface RoughOverlayProps {
  annotations: AnnotationSpec[];
  localTime: number;
  getTriggerTime: (atWord?: string) => number;
  stylePack: StylePack;
}

export function RoughOverlay({ annotations, localTime, getTriggerTime, stylePack }: RoughOverlayProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const rc = rough.svg(svg);

    const W = 1280;
    const H = 720;

    annotations.forEach((ann, idx) => {
      const start = getTriggerTime(ann.at_word);
      const elapsed = localTime - start;
      if (elapsed < 0) return;

      const reveal = Math.max(0, Math.min(1, elapsed / 0.45));
      const color = ann.color || (idx % 2 === 0 ? stylePack.accent : stylePack.accent2);
      const cx = (ann.x / 100) * W;
      const cy = (ann.y / 100) * H;
      const bw = ((ann.w ?? 28) / 100) * W;
      const bh = ((ann.h ?? 18) / 100) * H;
      const seed = (idx + 1) * 1337;

      const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      group.setAttribute('opacity', String(Math.min(1, 0.25 + reveal * 0.75)));

      let node: SVGElement | null = null;
      if (ann.shape === 'circle') {
        node = rc.ellipse(cx, cy, bw * reveal, bh * reveal, {
          stroke: color,
          strokeWidth: 4,
          roughness: 1.9,
          seed,
        });
      } else if (ann.shape === 'box') {
        node = rc.rectangle(cx - (bw * reveal) / 2, cy - bh / 2, bw * reveal, bh, {
          stroke: color,
          strokeWidth: 3.5,
          roughness: 1.7,
          seed,
        });
      } else if (ann.shape === 'underline') {
        const x1 = cx - bw / 2;
        const x2 = x1 + bw * reveal;
        node = rc.line(x1, cy, x2, cy + 4, {
          stroke: color,
          strokeWidth: 6,
          roughness: 2.0,
          seed,
        });
      } else if (ann.shape === 'highlight') {
        node = rc.rectangle(cx - bw / 2, cy - bh / 2, bw * reveal, bh, {
          fill: color,
          fillStyle: 'solid',
          stroke: 'none',
          roughness: 1.2,
          seed,
        });
        node.setAttribute('opacity', '0.26');
      } else if (ann.shape === 'arrow') {
        const tx = ((ann.to_x ?? ann.x + 14) / 100) * W;
        const ty = ((ann.to_y ?? ann.y + 10) / 100) * H;
        const curX = cx + (tx - cx) * reveal;
        const curY = cy + (ty - cy) * reveal;
        node = rc.line(cx, cy, curX, curY, {
          stroke: color,
          strokeWidth: 4,
          roughness: 1.5,
          seed,
        });
      } else if (ann.shape === 'cross') {
        const x1 = cx - bw / 2;
        const y1 = cy - bh / 2;
        const x2 = cx + bw / 2;
        const y2 = cy + bh / 2;
        const l1 = rc.line(x1, y1, x1 + (x2 - x1) * reveal, y1 + (y2 - y1) * reveal, {
          stroke: stylePack.danger,
          strokeWidth: 7,
          roughness: 2.1,
          seed,
        });
        const l2 = rc.line(x2, y1, x2 - (x2 - x1) * reveal, y1 + (y2 - y1) * reveal, {
          stroke: stylePack.danger,
          strokeWidth: 7,
          roughness: 2.1,
          seed: seed + 1,
        });
        group.appendChild(l1);
        group.appendChild(l2);
      } else if (ann.shape === 'bracket') {
        const x = cx;
        const top = cy - bh / 2;
        const bot = cy + bh / 2;
        const path = `M ${x - 16} ${top} L ${x} ${top} L ${x} ${top + (bot - top) * reveal} L ${x - 16} ${top + (bot - top) * reveal}`;
        node = rc.path(path, { stroke: color, strokeWidth: 4, roughness: 1.6, seed });
      }

      if (node) group.appendChild(node);

      if (ann.label && reveal > 0.45) {
        const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        const labelW = ann.label.length * 10.5 + 24;
        const lx = cx - labelW / 2;
        const ly = cy - bh / 2 - 36;
        bg.setAttribute('x', String(Math.max(12, Math.min(W - labelW - 12, lx))));
        bg.setAttribute('y', String(Math.max(12, ly)));
        bg.setAttribute('width', String(labelW));
        bg.setAttribute('height', '28');
        bg.setAttribute('rx', '6');
        bg.setAttribute('fill', color);
        group.appendChild(bg);

        const txt = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        txt.setAttribute('x', String(Math.max(12, Math.min(W - labelW - 12, lx)) + labelW / 2));
        txt.setAttribute('y', String(Math.max(12, ly) + 19));
        txt.setAttribute('text-anchor', 'middle');
        txt.setAttribute('fill', '#0B0E14');
        txt.setAttribute('font-size', '15');
        txt.setAttribute('font-weight', '700');
        txt.setAttribute('font-family', 'var(--font-sans)');
        txt.textContent = ann.label;
        group.appendChild(txt);
      }

      svg.appendChild(group);
    });
  }, [annotations, localTime, getTriggerTime, stylePack]);

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 1280 720"
      className="absolute inset-0 w-full h-full pointer-events-none z-20"
      preserveAspectRatio="none"
    />
  );
}
