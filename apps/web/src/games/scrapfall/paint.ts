// Pictures that are painted once on a canvas and then used by Phaser: platforms, robots, crates and shots.
import { ARENAS, BROKEN, H, W, WALLS } from '@game-hub/shared/scrapfall';
import type { CrateKind, Rect, Shot, State, WeaponKey } from '@game-hub/shared/scrapfall';
import type { Look } from '../../looks.ts';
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
/** The pictures of one design, ready to draw. */
export type Art = Record<'bg' | 'platform' | 'arm' | 'body' | 'body-rival', HTMLImageElement>;

/** A beam with its ends in place: the left half comes from the left of the picture, the right half from the right. */
function beam(c: Ctx, look: Look, image: HTMLImageElement, q: Rect) {
  const s = Math.max(28, q.h * 1.15) / (look.base - look.walk),
    half = q.w / 2 / s,
    over = Math.min(16, look.walk * s);
  for (const [from, x] of [
    [0, q.x],
    [image.width - half, q.x + q.w / 2],
  ] as const) {
    c.drawImage(image, from, 0, half, look.walk, x, q.y - over, q.w / 2, over + 0.5);
    const rest = image.height - look.walk;
    c.drawImage(image, from, look.walk, half, rest, x, q.y, q.w / 2, rest * s);
  }
}

/** The same beam standing up, for walls and pillars. */
function pillar(c: Ctx, look: Look, image: HTMLImageElement, q: Rect) {
  const s = q.w / (look.base - look.walk),
    ends = 40,
    length = (image.width - ends * 2) * s;
  c.save();
  c.beginPath();
  c.rect(q.x, q.y, q.w, q.h);
  c.clip();
  c.fillStyle = look.dark;
  c.fillRect(q.x, q.y, q.w, q.h);
  c.translate(q.x + q.w, q.y);
  c.rotate(Math.PI / 2);
  for (let at = 0; at < q.h; at += length - 1)
    c.drawImage(image, ends, look.walk, image.width - ends * 2, look.base - look.walk, at, 0, length, q.w);
  c.restore();
  c.strokeStyle = look.dark;
  c.lineWidth = 2;
  c.strokeRect(q.x, q.y, q.w, q.h);
}

/** A piece that breaks. It looks lighter than the beams, so players can tell. */
function piece(c: Ctx, look: Look, image: HTMLImageElement, q: Rect, cracked: boolean) {
  if (look.piece) {
    const [top, bottom] = look.piece,
      s = q.h / (bottom - top),
      wide = Math.min(q.w / s, image.width - 60);
    const from = 30 + ((q.x / s) % Math.max(1, image.width - 60 - wide));
    c.drawImage(image, from, top, wide, bottom - top, q.x, q.y, q.w, q.h);
    c.fillStyle = '#ffffff26';
    c.fillRect(q.x, q.y, q.w, q.h);
  } else {
    c.save();
    c.beginPath();
    c.rect(q.x, q.y, q.w, q.h);
    c.clip();
    c.fillStyle = '#d9f5e2a6';
    c.fillRect(q.x, q.y, q.w, q.h);
    c.fillStyle = '#ffffffb0';
    for (const at of [0.18, 0.3, 0.72]) {
      c.beginPath();
      c.moveTo(q.x + q.w * at, q.y);
      c.lineTo(q.x + q.w * at + (at === 0.3 ? 4 : 9), q.y);
      c.lineTo(q.x + q.w * at - 8, q.y + q.h);
      c.lineTo(q.x + q.w * at - (at === 0.3 ? 12 : 17), q.y + q.h);
      c.fill();
    }
    c.restore();
  }
  c.strokeStyle = look.dark;
  c.lineWidth = 2.5;
  c.strokeRect(q.x + 1, q.y + 1, q.w - 2, q.h - 2);
  if (!cracked) return;
  c.lineWidth = 2;
  c.beginPath();
  for (const [x, turn] of [
    [0.25, 7],
    [0.55, -9],
    [0.8, 6],
  ] as const) {
    c.moveTo(q.x + q.w * x, q.y);
    c.lineTo(q.x + q.w * x + turn, q.y + q.h * 0.45);
    c.lineTo(q.x + q.w * x - turn * 0.4, q.y + q.h);
  }
  c.stroke();
}

/** Everything you can stand on. K is how many times sharper the picture is than the battlefield. */
export function paintArena(c: Ctx, look: Look, image: HTMLImageElement, state: State, K: number) {
  const { solids, blocks } = ARENAS[state.arena];
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, W * K, H * K);
  c.scale(K, K);
  const standing = [...WALLS, ...solids];
  for (const q of standing) if (q.h > q.w) pillar(c, look, image, q);
  blocks.forEach((q, i) => state.blocks[i]! < BROKEN && piece(c, look, image, q, state.blocks[i] === 1));
  for (const q of standing) if (q.h <= q.w) beam(c, look, image, q);
}

/** A robot with its bot's face in the window. */
export function paintBody(c: Ctx, look: Look, body: HTMLImageElement, face: HTMLImageElement, team: string) {
  const [x, y, r] = look.window;
  c.drawImage(body, 0, 0);
  c.save();
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.clip();
  const light = c.createRadialGradient(x, y - r * 0.3, r * 0.1, x, y, r);
  light.addColorStop(0, '#fff8e6');
  light.addColorStop(1, team);
  c.fillStyle = light;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  const h = r * 1.62,
    w = (h * face.width) / face.height;
  c.drawImage(face, x - w / 2, y - h * 0.47, w, h);
  c.strokeStyle = look.dark + '99';
  c.lineWidth = 9;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.stroke();
  c.strokeStyle = '#ffffffb0';
  c.lineWidth = 5;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(x, y, r * 0.8, -2.5, -1.7);
  c.stroke();
  c.restore();
}

/** Only the outline of a picture, filled with white. Phaser gives it a color later. */
export function paintShape(c: Ctx, image: CanvasImageSource) {
  c.drawImage(image, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = '#fff';
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);
}

/** One flying bit of debris in a 24 x 24 picture: a petal, a leaf, a paper scrap or a splinter. */
export function paintBit(c: Ctx, shape: Look['blast']['shape']) {
  c.fillStyle = '#fff';
  c.beginPath();
  if (shape === 'petal') c.ellipse(12, 12, 10, 6, 0.6, 0, TAU);
  else if (shape === 'round') {
    c.moveTo(2, 20);
    c.quadraticCurveTo(3, 4, 22, 3);
    c.quadraticCurveTo(21, 20, 2, 20);
  } else if (shape === 'paper') {
    c.moveTo(3, 5);
    c.lineTo(20, 2);
    c.lineTo(21, 17);
    c.lineTo(6, 21);
  } else {
    c.moveTo(1, 16);
    c.lineTo(23, 3);
    c.lineTo(11, 21);
  }
  c.fill();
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
