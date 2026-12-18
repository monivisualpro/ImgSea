import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AZIMUTHS, DISTANCES, PROFILES, cameraPosition, maxEl, minEl, normAz, poseLabel, radiusOf, snapPose, viewProject, type Pose, type Profile, type V3, type View } from '../utils/cameraAngle';
import { cx } from './ui';

/**
 * A little 3D stage for the Multiple Angles LoRA: your picture stands in the middle, a camera orbits it.
 * Drag to orbit (left/right = direction, up/down = height), wheel or slider for distance; click a glowing dot to jump to it.
 * The camera always lands on one of the 96 poses the LoRA was trained on. Drawn on a plain 2D canvas (no 3D library).
 */
interface Props { pose: Pose; onPose: (p: Pose) => void; image?: string; flip: boolean; profile?: Profile }
const TARGET: V3 = [0, 0.6, 0];
const C = { bg0: '#0B1424', bg1: '#111D30', line: '#1B2A42', accent: '#247BFF', glow: '#36C8FF', text: '#DCE7F7', dim: '#7F93B2' };

export const CameraPicker: React.FC<Props> = ({ pose, onPose, image, flip, profile }) => {
  const prof = profile ?? PROFILES.qwen;
  const profRef = useRef(prof); profRef.current = prof;
  const cv = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement | null>(null);
  const [imgTick, setImgTick] = useState(0);
  // the camera as drawn (free while dragging, eases onto the pose afterwards)
  const cur = useRef<{ az: number; el: number; r: number }>({ az: pose.az, el: pose.el, r: radiusOf(pose.dist) });
  const goal = useRef<{ az: number; el: number; r: number }>({ az: pose.az, el: pose.el, r: radiusOf(pose.dist) });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const hits = useRef<{ x: number; y: number; set: Partial<{ az: number; el: number; r: number }> }[]>([]);
  const raf = useRef(0);
  const reduce = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const poseRef = useRef(pose); poseRef.current = pose;

  useEffect(() => {
    if (!image) { img.current = null; setImgTick(t => t + 1); return; }
    const i = new Image(); if (!/^(data|blob):/i.test(image)) i.crossOrigin = 'anonymous'; i.onload = () => { img.current = i; setImgTick(t => t + 1); }; i.src = image;
  }, [image]);

  const emit = useCallback(() => {
    const p = snapPose(cur.current.az, cur.current.el, cur.current.r, profRef.current), o = poseRef.current;
    if (p.az !== o.az || p.el !== o.el || p.dist !== o.dist) onPose(p);
  }, [onPose]);

  const draw = useCallback(() => {
    const c = cv.current; if (!c) return;
    const box = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(200, Math.round(box.width)), H = Math.round(box.height) || 280;
    if (c.width !== W * dpr || c.height !== H * dpr) { c.width = W * dpr; c.height = H * dpr; }
    const g = c.getContext('2d'); if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const v: View = { yaw: 0.5, pitch: 0.42, dist: 7.2, focal: Math.min(W * 0.84, H * 1.5), cx: W / 2, cy: H * 0.57, target: TARGET };
    const P = (p: V3) => viewProject(p, v);
    const { az, el, r } = cur.current;
    const camPos = cameraPosition(az, el, r, TARGET);
    const prof = profRef.current, snapped = snapPose(az, el, r, prof);

    // backdrop
    const bg = g.createRadialGradient(W / 2, H * 0.62, 10, W / 2, H * 0.62, Math.max(W, H) * 0.75);
    bg.addColorStop(0, '#13233C'); bg.addColorStop(1, C.bg0); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // stars of the stage: a floor grid that fades with distance
    g.lineWidth = 1;
    for (let i = -6; i <= 6; i++) {
      const lines: [V3, V3][] = [[[i * 0.5, 0, -3], [i * 0.5, 0, 3]], [[-3, 0, i * 0.5], [3, 0, i * 0.5]]];
      for (const [a, b] of lines) { const p = P(a), q = P(b); g.strokeStyle = `rgba(54,200,255,${0.07 + (i === 0 ? 0.08 : 0)})`; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); }
    }
    const ring = (radius: number, style: string, width = 1, dash: number[] = []) => {
      g.beginPath(); for (let k = 0; k <= 72; k++) { const a = (k / 72) * Math.PI * 2, q = P([Math.sin(a) * radius, 0, Math.cos(a) * radius]); k ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y); }
      g.strokeStyle = style; g.lineWidth = width; g.setLineDash(dash); g.stroke(); g.setLineDash([]);
    };
    hits.current = [];
    const flat = (radius: number) => radius * 1; // floor radius equals the horizontal reach of the camera at eye level
    for (const d of DISTANCES) ring(flat(d.r), d.word === snapped.dist ? 'rgba(54,200,255,.75)' : 'rgba(127,147,178,.28)', d.word === snapped.dist ? 1.6 : 1, d.word === snapped.dist ? [] : [3, 5]);
    // front marker: an arrow on the floor pointing the way the subject faces
    { const a = P([0, 0, 0.7]), b = P([0, 0, 1.15]), l = P([-0.12, 0, 1.0]), rr = P([0.12, 0, 1.0]);
      g.fillStyle = 'rgba(36,123,255,.85)'; g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(l.x, l.y); g.lineTo(rr.x, rr.y); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(36,123,255,.85)'; g.lineWidth = 2; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo((l.x + rr.x) / 2, (l.y + rr.y) / 2); g.stroke(); }
    // the 8 directions on the ring of the chosen distance: labelled, clickable dots
    const rr0 = radiusOf(snapped.dist);
    g.font = '600 10px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const a of AZIMUTHS) {
      const wp = cameraPosition(a.deg, 0, rr0, [0, 0, 0]); const q = P([wp[0], 0, wp[2]]); const on = a.deg === snapped.az;
      g.fillStyle = on ? C.glow : 'rgba(127,147,178,.55)'; g.beginPath(); g.arc(q.x, q.y, on ? 5 : 3.2, 0, 7); g.fill();
      if (on) { g.strokeStyle = 'rgba(54,200,255,.35)'; g.lineWidth = 6; g.beginPath(); g.arc(q.x, q.y, 7, 0, 7); g.stroke(); }
      const lq = P([wp[0] * 1.22, 0, wp[2] * 1.22]); g.fillStyle = on ? C.text : C.dim; g.fillText(a.short, lq.x, lq.y);
      hits.current.push({ x: q.x, y: q.y, set: { az: a.deg } });
    }
    // height arc: the camera's vertical path, 4 stops
    { g.beginPath(); for (let e = minEl(prof) - 5; e <= maxEl(prof) + 5; e += 5) { const q = P(cameraPosition(az, e, r, TARGET)); e === minEl(prof) - 5 ? g.moveTo(q.x, q.y) : g.lineTo(q.x, q.y); }
      g.strokeStyle = 'rgba(54,200,255,.35)'; g.lineWidth = 1.5; g.stroke();
      for (const e of prof.elevations) { const q = P(cameraPosition(az, e.deg, r, TARGET)), on = e.deg === snapped.el;
        g.fillStyle = on ? C.glow : 'rgba(127,147,178,.6)'; g.beginPath(); g.arc(q.x, q.y, on ? 4.5 : 3, 0, 7); g.fill();
        hits.current.push({ x: q.x, y: q.y, set: { el: e.deg } }); } }

    // subject: your picture, standing in the middle (a back-lit card)
    const ih = 1.2, ratio = img.current ? Math.min(1.6, Math.max(0.5, img.current.width / img.current.height)) : 0.75, iw = ih * ratio;
    const q00 = P([-iw / 2, 0, 0]), q10 = P([iw / 2, 0, 0]), q11 = P([iw / 2, ih, 0]), q01 = P([-iw / 2, ih, 0]);
    // soft shadow
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); { const s = P([0, 0, 0]); g.ellipse(s.x, s.y, iw * s.s * 0.6, iw * s.s * 0.18, 0, 0, 7); } g.fill();
    const drawCamera = () => {
      // body: a small box aimed at the subject, with a lens and a see-through view cone
      const f = norm(sub(TARGET, camPos)), up: V3 = [0, 1, 0]; let rt = norm(cross(f, up)); if (Math.abs(f[1]) > 0.98) rt = [1, 0, 0]; const u = cross(rt, f);
      const at = (a: number, b: number, d: number): V3 => [camPos[0] + rt[0] * a + u[0] * b + f[0] * d, camPos[1] + rt[1] * a + u[1] * b + f[1] * d, camPos[2] + rt[2] * a + u[2] * b + f[2] * d];
      const cone = [at(0, 0, 0)], tp = (a: number, b: number): V3 => [TARGET[0] + rt[0] * a + u[0] * b, TARGET[1] + rt[1] * a + u[1] * b, TARGET[2] + rt[2] * a + u[2] * b];
      const rect = [tp(-0.55, -0.62), tp(0.55, -0.62), tp(0.55, 0.62), tp(-0.55, 0.62)].map(P), o = P(cone[0]);
      g.fillStyle = 'rgba(54,200,255,.07)'; g.beginPath(); g.moveTo(rect[0].x, rect[0].y); for (const q of rect.slice(1)) g.lineTo(q.x, q.y); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(54,200,255,.45)'; g.lineWidth = 1; g.setLineDash([4, 4]); for (const q of rect) { g.beginPath(); g.moveTo(o.x, o.y); g.lineTo(q.x, q.y); g.stroke(); } g.setLineDash([]);
      // floor drop line + shadow dot
      const fl = P([camPos[0], 0, camPos[2]]); g.strokeStyle = 'rgba(54,200,255,.3)'; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(o.x, o.y); g.lineTo(fl.x, fl.y); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(54,200,255,.25)'; g.beginPath(); g.ellipse(fl.x, fl.y, 9, 3.5, 0, 0, 7); g.fill();
      // box
      const hw = 0.17, hh = 0.11, back = -0.3, fr = 0.05;
      const B = [[-hw, -hh, back], [hw, -hh, back], [hw, hh, back], [-hw, hh, back], [-hw, -hh, fr], [hw, -hh, fr], [hw, hh, fr], [-hw, hh, fr]].map(([a, b, d]) => P(at(a, b, d)));
      const face = (idx: number[], fill: string) => { g.fillStyle = fill; g.beginPath(); idx.forEach((k, j) => j ? g.lineTo(B[k].x, B[k].y) : g.moveTo(B[k].x, B[k].y)); g.closePath(); g.fill(); g.strokeStyle = 'rgba(220,231,247,.55)'; g.lineWidth = 1; g.stroke(); };
      face([0, 1, 2, 3], '#1B2A42'); face([0, 1, 5, 4], '#223552'); face([3, 2, 6, 7], '#2A4066'); face([0, 3, 7, 4], '#1E304D'); face([1, 2, 6, 5], '#2A4066'); face([4, 5, 6, 7], C.accent);
      const ln = P(at(0, 0, 0.18)); g.fillStyle = '#060C18'; g.beginPath(); g.arc(ln.x, ln.y, Math.max(3, 0.1 * ln.s), 0, 7); g.fill(); g.strokeStyle = C.glow; g.lineWidth = 2; g.stroke();
      // glow
      const gl = g.createRadialGradient(o.x, o.y, 2, o.x, o.y, 34); gl.addColorStop(0, 'rgba(54,200,255,.35)'); gl.addColorStop(1, 'rgba(54,200,255,0)'); g.fillStyle = gl; g.beginPath(); g.arc(o.x, o.y, 34, 0, 7); g.fill();
    };
    const camDepth = P(camPos).depth, subjDepth = P(TARGET).depth;
    if (camDepth < subjDepth) drawCamera();
    // card body
    g.save(); g.beginPath(); g.moveTo(q00.x, q00.y); g.lineTo(q10.x, q10.y); g.lineTo(q11.x, q11.y); g.lineTo(q01.x, q01.y); g.closePath();
    g.fillStyle = '#16263F'; g.fill();
    if (img.current) { g.clip(); tri(g, img.current, [0, 1], [1, 1], [1, 0], q00, q10, q11); tri(g, img.current, [0, 1], [1, 0], [0, 0], q00, q11, q01); }
    else { g.fillStyle = C.dim; g.font = '600 10px system-ui'; const m = P(TARGET); g.fillText('your picture', m.x, m.y); }
    g.restore();
    g.strokeStyle = C.glow; g.lineWidth = 1.5; g.beginPath(); g.moveTo(q00.x, q00.y); g.lineTo(q10.x, q10.y); g.lineTo(q11.x, q11.y); g.lineTo(q01.x, q01.y); g.closePath(); g.stroke();
    { const m = P([0, ih + 0.08, 0]); g.fillStyle = C.accent; g.font = '700 9px system-ui'; g.fillText('FRONT', m.x, m.y - 4); }
    if (camDepth >= subjDepth) drawCamera();
    // readout
    g.textAlign = 'left'; g.font = '600 11px system-ui'; g.fillStyle = C.text; g.fillText(poseLabel(snapped, prof), 10, 16);
  }, [imgTick]);   // eslint-disable-line react-hooks/exhaustive-deps

  const loop = useCallback(() => {
    const a = cur.current, b = goal.current;
    if (!drag.current) {
      if (reduce) { a.az = b.az; a.el = b.el; a.r = b.r; }
      else { const dAz = ((b.az - a.az + 540) % 360) - 180; a.az = normAz(a.az + dAz * 0.25); a.el += (b.el - a.el) * 0.25; a.r += (b.r - a.r) * 0.25; if (Math.abs(dAz) < 0.3 && Math.abs(b.el - a.el) < 0.3 && Math.abs(b.r - a.r) < 0.004) { a.az = b.az; a.el = b.el; a.r = b.r; } }
    }
    draw();
    if (drag.current || a.az !== b.az || a.el !== b.el || a.r !== b.r) raf.current = requestAnimationFrame(loop); else raf.current = 0;
  }, [draw, reduce]);
  const kick = useCallback(() => { if (!raf.current) raf.current = requestAnimationFrame(loop); }, [loop]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  useEffect(() => { raf.current = 0; kick(); }, [kick, imgTick]);
  useEffect(() => { goal.current = { az: pose.az, el: pose.el, r: radiusOf(pose.dist) }; kick(); }, [prof.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  // a pose changed from outside (dropdowns, a prompt that already holds a pose): fly there
  useEffect(() => { goal.current = { az: pose.az, el: pose.el, r: radiusOf(pose.dist) }; if (!drag.current) kick(); }, [pose.az, pose.el, pose.dist, kick]);
  useEffect(() => { const w = wrap.current; if (!w || typeof ResizeObserver === 'undefined') return; const ro = new ResizeObserver(() => draw()); ro.observe(w); return () => ro.disconnect(); }, [draw]);

  const setFree = (p: Partial<{ az: number; el: number; r: number }>, snap = false) => {
    const n = { ...cur.current, ...p }; n.el = Math.max(minEl(profRef.current), Math.min(maxEl(profRef.current), n.el)); n.r = Math.max(DISTANCES[0].r, Math.min(DISTANCES[2].r, n.r)); n.az = normAz(n.az);
    cur.current = n; if (snap) { const s = snapPose(n.az, n.el, n.r, profRef.current); goal.current = { az: s.az, el: s.el, r: radiusOf(s.dist) }; } emit(); kick();
  };
  const down = (e: React.PointerEvent) => {
    const rc = cv.current!.getBoundingClientRect(), x = e.clientX - rc.left, y = e.clientY - rc.top;
    const hit = hits.current.map(h => ({ h, d: Math.hypot(h.x - x, h.y - y) })).sort((a, b) => a.d - b.d)[0];
    if (hit && hit.d < 13) { const s = { ...cur.current, ...hit.h.set }; cur.current = { ...cur.current }; goal.current = { az: s.az, el: s.el, r: s.r }; const sp = snapPose(s.az, s.el, s.r, profRef.current); if (sp.az !== poseRef.current.az || sp.el !== poseRef.current.el || sp.dist !== poseRef.current.dist) onPose(sp); kick(); return; }
    (e.target as Element).setPointerCapture?.(e.pointerId); drag.current = { x: e.clientX, y: e.clientY }; kick();
  };
  const move = (e: React.PointerEvent) => {
    if (!drag.current) return; const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y; drag.current = { x: e.clientX, y: e.clientY };
    setFree({ az: cur.current.az - dx * 0.6, el: cur.current.el - dy * 0.45 });
  };
  const up = () => { if (!drag.current) return; drag.current = null; const s = snapPose(cur.current.az, cur.current.el, cur.current.r, profRef.current); goal.current = { az: s.az, el: s.el, r: radiusOf(s.dist) }; emit(); kick(); };
  const wheel = (e: React.WheelEvent) => { setFree({ r: cur.current.r + Math.max(-0.5, Math.min(0.5, e.deltaY * 0.002)) }, true); };
  const key = (e: React.KeyboardEvent) => {
    const s = snapPose(cur.current.az, cur.current.el, cur.current.r, prof); let n: Pose | null = null;
    const ei = prof.elevations.findIndex(x => x.deg === s.el), di = DISTANCES.findIndex(x => x.word === s.dist);
    if (e.key === 'ArrowLeft') n = { ...s, az: normAz(s.az + 45) }; else if (e.key === 'ArrowRight') n = { ...s, az: normAz(s.az - 45) };
    else if (e.key === 'ArrowUp') n = { ...s, el: prof.elevations[Math.min(prof.elevations.length - 1, ei + 1)].deg }; else if (e.key === 'ArrowDown') n = { ...s, el: prof.elevations[Math.max(0, ei - 1)].deg };
    else if (e.key === '+' || e.key === '=') n = { ...s, dist: DISTANCES[Math.max(0, di - 1)].word }; else if (e.key === '-') n = { ...s, dist: DISTANCES[Math.min(2, di + 1)].word };
    if (n) { e.preventDefault(); onPose(n); }
  };
  const sel = 'rounded-[8px] bg-raised border border-line px-1 py-1 text-[11px] text-ink';
  return (
    <div className="space-y-2" data-testid="camera-picker">
      <div ref={wrap} className="rounded-[12px] overflow-hidden border border-line/70 bg-[#0B1424]">
        <canvas ref={cv} data-testid="camera-canvas" tabIndex={0} role="application" aria-label={`Camera stage. Now: ${poseLabel(pose, prof)}. Drag to orbit, arrow keys change direction and height, plus and minus change distance.`}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={wheel} onKeyDown={key}
          className="block w-full h-[280px] touch-none cursor-grab active:cursor-grabbing focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <label className="text-[10px] text-faint space-y-0.5">Direction
          <select className={cx(sel, 'w-full')} data-testid="cam-az" value={pose.az} onChange={e => onPose({ ...pose, az: Number(e.target.value) })}>{AZIMUTHS.map(a => <option key={a.deg} value={a.deg}>{a.word}</option>)}</select></label>
        <label className="text-[10px] text-faint space-y-0.5">Height
          <select className={cx(sel, 'w-full')} data-testid="cam-el" value={pose.el} onChange={e => onPose({ ...pose, el: Number(e.target.value) })}>{prof.elevations.map(a => <option key={a.deg} value={a.deg}>{a.word}</option>)}</select></label>
        <label className="text-[10px] text-faint space-y-0.5">Distance
          <select className={cx(sel, 'w-full')} data-testid="cam-dist" value={pose.dist} onChange={e => onPose({ ...pose, dist: e.target.value as Pose['dist'] })}>{DISTANCES.map(a => <option key={a.word} value={a.word}>{a.word}</option>)}</select></label>
      </div>
    </div>
  );
};

type V = V3;
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V): V => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Draw one triangle of `im` (texture corners s0..s2 in 0..1) onto the screen corners d0..d2 (affine map). */
function tri(g: CanvasRenderingContext2D, im: HTMLImageElement, s0: number[], s1: number[], s2: number[], d0: { x: number; y: number }, d1: { x: number; y: number }, d2: { x: number; y: number }) {
  const w = im.width, h = im.height, x0 = s0[0] * w, y0 = s0[1] * h, x1 = s1[0] * w, y1 = s1[1] * h, x2 = s2[0] * w, y2 = s2[1] * h;
  const den = x0 * (y1 - y2) + x1 * (y2 - y0) + x2 * (y0 - y1); if (Math.abs(den) < 1e-9) return;
  const a = (d0.x * (y1 - y2) + d1.x * (y2 - y0) + d2.x * (y0 - y1)) / den, b = (d0.y * (y1 - y2) + d1.y * (y2 - y0) + d2.y * (y0 - y1)) / den;
  const c = (d0.x * (x2 - x1) + d1.x * (x0 - x2) + d2.x * (x1 - x0)) / den, d = (d0.y * (x2 - x1) + d1.y * (x0 - x2) + d2.y * (x1 - x0)) / den;
  const e = (d0.x * (x1 * y2 - x2 * y1) + d1.x * (x2 * y0 - x0 * y2) + d2.x * (x0 * y1 - x1 * y0)) / den, f = (d0.y * (x1 * y2 - x2 * y1) + d1.y * (x2 * y0 - x0 * y2) + d2.y * (x0 * y1 - x1 * y0)) / den;
  g.save(); g.beginPath(); g.moveTo(d0.x, d0.y); g.lineTo(d1.x, d1.y); g.lineTo(d2.x, d2.y); g.closePath(); g.clip(); g.transform(a, b, c, d, e, f); g.drawImage(im, 0, 0); g.restore();
}
