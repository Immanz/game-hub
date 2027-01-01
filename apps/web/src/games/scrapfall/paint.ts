// Pictures that are painted once on a canvas and then used by Phaser: sky, ground, crates and shots.
import { H, W } from '@game-hub/shared/scrapfall';
import type { CrateKind, Shot, WeaponKey, World } from '@game-hub/shared/scrapfall';
import { ICON } from './icons.ts';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const disc = (c: Ctx, x: number, y: number, r: number, color: string) => {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, Math.max(0, r), 0, TAU);
  c.fill();
};
const ic = (c: Ctx, key: WeaponKey | CrateKind, x: number, y: number, size: number, color: string) => {
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 24, size / 24);
  c.fillStyle = color;
  c.fill(new Path2D(ICON[key]), 'evenodd');
  c.restore();
};
/** Repeatable random numbers, so the same arena always looks the same. */
const mul = (s: number) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

/** The sky and the ruined city. line is the height of the horizon. */
export function paintSky(c: Ctx, w: number, h: number, line: number) {
  const g = c.createLinearGradient(0, 0, 0, line);
  g.addColorStop(0, '#1f6676');
  g.addColorStop(0.55, '#6fb0a5');
  g.addColorStop(1, '#ffc98a');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  const u = Math.max(w, h * 0.9) / 1000,
    r = mul(9);
  disc(c, w * 0.66, line - 170 * u, 120 * u, '#ffe3ae');
  disc(c, w * 0.66, line - 170 * u, 96 * u, '#fff3d2');
  c.fillStyle = '#ffffff38';
  for (let i = 0; i < 9; i++) {
    const x = r() * w,
      y = line * (0.08 + r() * 0.5),
      s = (30 + r() * 60) * u;
    c.beginPath();
    c.ellipse(x, y, s * 2, s * 0.32, 0, 0, TAU);
    c.ellipse(x + s * 0.7, y - s * 0.22, s, s * 0.36, 0, 0, TAU);
    c.fill();
  }
  for (const [col, base, n, hh] of [
    ['#8fae9a', 30, 13, 190],
    ['#56857f', 0, 10, 130],
  ] as const) {
    c.fillStyle = c.strokeStyle = col;
    c.beginPath();
    c.moveTo(0, h);
    let x = -20;
    while (x < w + 80) {
      const ww = (40 + r() * 70) * u,
        t = line - (base + 30 + r() * hh) * u;
      c.lineTo(x, t);
      c.lineTo(x + ww * 0.45, t - r() * 18 * u);
      c.lineTo(x + ww, t);
      c.lineTo(x + ww, line - base * u);
      x += ww + r() * 26 * u;
    }
    c.lineTo(w + 80, h);
    c.fill();
    for (let i = 0; i < n / 3; i++) {
      const cx = r() * w,
        top = line - (base + 190 + r() * 90) * u,
        d = r() < 0.5 ? 1 : -1;
      c.lineWidth = 7 * u;
      c.beginPath();
      c.moveTo(cx, line);
      c.lineTo(cx, top);
      c.moveTo(cx - 40 * d * u, top + 14 * u);
      c.lineTo(cx + 130 * d * u, top + 14 * u);
      c.moveTo(cx, top - 14 * u);
      c.lineTo(cx + 110 * d * u, top + 14 * u);
      c.stroke();
      c.lineWidth = 2.5 * u;
      c.beginPath();
      c.moveTo(cx + 112 * d * u, top + 14 * u);
      c.lineTo(cx + 112 * d * u, top + 80 * u);
      c.stroke();
    }
  }
}

/** The ground is painted once. Call the returned function to cut out new craters. It says if anything changed. */
export function paintGround(c: Ctx, world: World, K: number) {
  const r = mul(world.s.seed + 5);
  c.scale(K, K);
  c.lineJoin = 'round';
  for (const { top, pts } of world.shapes) {
    const p = new Path2D();
    pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    p.closePath();
    c.save();
    c.clip(p);
    const y0 = Math.min(...top.map((q) => q[1])),
      x0 = top[0]![0],
      x1 = top.at(-1)![0],
      g = c.createLinearGradient(0, y0, 0, y0 + 260);
    g.addColorStop(0, '#a3513a');
    g.addColorStop(1, '#4f2230');
    c.fillStyle = g;
    c.fillRect(x0 - 5, y0 - 5, x1 - x0 + 10, H);
    for (let k = 1; k < 9; k++) {
      c.strokeStyle = k % 2 ? '#7a3634' : '#bb6a48';
      c.globalAlpha = 0.55;
      c.lineWidth = 5 + (k % 3) * 4;
      c.beginPath();
      top.forEach(([x, y], i) => {
        const q = y + k * 30 + Math.sin(x / 40 + k) * 7;
        i ? c.lineTo(x, q) : c.moveTo(x, q);
      });
      c.stroke();
    }
    c.globalAlpha = 1;
    for (let k = 0; k < (x1 - x0) / 26; k++) {
      const x = x0 + r() * (x1 - x0),
        y = y0 + 40 + r() * 230,
        s = 6 + r() * 12;
      c.save();
      c.translate(x, y);
      c.rotate(r() * 6);
      if (k % 3 === 0) {
        c.strokeStyle = '#5e6f72';
        c.lineWidth = s * 0.5;
        c.setLineDash([s * 0.42, s * 0.3]);
        c.beginPath();
        c.arc(0, 0, s, 0, TAU);
        c.stroke();
        c.setLineDash([]);
        c.lineWidth = s * 0.4;
        c.beginPath();
        c.arc(0, 0, s * 0.72, 0, TAU);
        c.stroke();
      } else if (k % 3 === 1) {
        c.fillStyle = '#6d7f80';
        c.fillRect(-s * 1.4, -s * 0.3, s * 2.8, s * 0.6);
        c.fillStyle = '#93a6a3';
        c.fillRect(-s * 1.4, -s * 0.3, s * 2.8, s * 0.18);
      } else {
        c.fillStyle = '#3b1a28';
        c.beginPath();
        c.moveTo(-s, s * 0.5);
        c.lineTo(-s * 0.2, -s * 0.7);
        c.lineTo(s, 0);
        c.lineTo(s * 0.3, s * 0.8);
        c.fill();
      }
      c.restore();
    }
    const line = (off: number) => {
      c.beginPath();
      top.forEach(([x, y], i) => (i ? c.lineTo(x, y + off) : c.moveTo(x, y + off)));
    };
    c.strokeStyle = '#2a5f5c';
    c.lineWidth = 26;
    line(3);
    c.stroke();
    c.strokeStyle = '#4ba593';
    c.lineWidth = 15;
    line(1);
    c.stroke();
    c.strokeStyle = '#a5e0c2';
    c.lineWidth = 5;
    line(1);
    c.stroke();
    c.restore();
  }
  const cut = ([x, y, q]: [number, number, number]) => {
    c.globalCompositeOperation = 'destination-out';
    disc(c, x, y, q, '#000');
    c.globalCompositeOperation = 'source-atop';
    c.strokeStyle = '#2e1420';
    c.lineWidth = Math.min(9, q * 0.5);
    c.beginPath();
    c.arc(x, y, q, 0, TAU);
    c.stroke();
    c.globalCompositeOperation = 'source-over';
  };
  let n = 0;
  return () => {
    const before = n;
    while (n < world.s.craters.length) cut(world.s.craters[n++]!);
    return n > before;
  };
}

const CRATE_COLOR: Record<CrateKind, string> = {
  repair: '#4f9d69',
  recharge: '#e0a82e',
  power: '#e2502b',
  armor: '#3f7fb0',
};
/** A crate in the middle of a 64 x 88 picture, with or without its parachute. */
export function paintCrate(c: Ctx, kind: CrateKind, parachute: boolean) {
  c.save();
  c.translate(32, 68);
  if (parachute) {
    c.strokeStyle = '#fdf1de';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-13, -12);
    c.lineTo(-22, -38);
    c.moveTo(13, -12);
    c.lineTo(22, -38);
    c.stroke();
    c.fillStyle = '#fdf1de';
    c.beginPath();
    c.arc(0, -38, 24, Math.PI, 0);
    c.fill();
  }
  c.fillStyle = '#0b262c';
  c.fillRect(-17, -17, 34, 32);
  c.fillStyle = CRATE_COLOR[kind];
  c.fillRect(-14, -14, 28, 26);
  c.fillStyle = '#ffffff44';
  c.fillRect(-14, -14, 28, 5);
  ic(c, kind, 0, 0, 19, '#fff');
  c.restore();
}

export const SHOT_COLOR: Record<string, string> = {
  missile: '#ffb36b',
  fan: '#ffe7a0',
  mortar: '#b9dcf0',
  orb: '#9dfff0',
  cluster: '#ffb36b',
  fireball: '#ff8f3c',
  blink: '#d4c6ff',
  ghosts: '#e5dcff',
  burst: '#e2eeae',
  strike: '#ff6b35',
};
/** One shot in the middle of a 64 x 64 picture, flying to the right. */
export function paintShot(c: Ctx, w: Shot['w']) {
  const col = SHOT_COLOR[w] ?? '#fff';
  c.save();
  c.translate(32, 32);
  if (w === 'mortar') {
    disc(c, 0, 0, 12, '#0b262c');
    disc(c, 0, 0, 9.5, '#5f93b8');
    c.fillStyle = '#ffd27a';
    c.fillRect(-9, -2.5, 18, 5);
  } else if (w === 'orb' || w === 'blink') {
    disc(c, 0, 0, 15, col + '55');
    disc(c, 0, 0, 9, col);
    disc(c, -2, -2, 4, '#fff');
  } else if (w === 'fireball') {
    disc(c, 0, 0, 16, '#ff8f3c66');
    disc(c, 0, 0, 11, '#ff6b35');
    disc(c, 0, 0, 6, '#ffe3ae');
  } else if (w === 'ghosts') {
    c.globalAlpha = 0.9;
    ic(c, 'ghosts', 0, 0, 26, '#e5dcff');
  } else if (w === 'fan') {
    c.fillStyle = '#0b262c';
    c.beginPath();
    c.arc(0, 0, 13, 0, Math.PI * 1.15);
    c.quadraticCurveTo(0, 2, 13, 0);
    c.fill();
    c.fillStyle = '#fff6da';
    c.beginPath();
    c.arc(0, 0, 10, 0.1, Math.PI);
    c.quadraticCurveTo(0, 2, 10, 0);
    c.fill();
  } else if (w === 'burst') {
    c.fillStyle = '#fff6da';
    c.fillRect(-9, -2, 16, 4);
  } else {
    const s = w === 'strike' ? 1.5 : w === 'cluster' ? 1.1 : 1;
    c.scale(s, s);
    c.fillStyle = '#ffdf8c';
    c.beginPath();
    c.moveTo(-11, -4);
    c.lineTo(-28, 0);
    c.lineTo(-11, 4);
    c.fill();
    c.fillStyle = '#0b262c';
    c.beginPath();
    c.moveTo(-15, -8);
    c.lineTo(7, -7);
    c.quadraticCurveTo(18, 0, 7, 7);
    c.lineTo(-15, 8);
    c.fill();
    c.fillStyle = w === 'strike' ? '#e2502b' : w === 'cluster' ? '#8a7478' : '#f0e6d6';
    c.fillRect(-11, -4.5, 18, 9);
    c.fillStyle = '#ff6b35';
    c.beginPath();
    c.moveTo(6, -4.5);
    c.quadraticCurveTo(15, 0, 6, 4.5);
    c.fill();
  }
  c.restore();
  c.globalAlpha = 1;
}
