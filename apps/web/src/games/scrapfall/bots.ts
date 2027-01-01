// Drawings of the bots. Each one fits a 240 x 228 box, stands on y = 216 and faces right.
import type { BotId } from '@game-hub/shared/scrapfall';

const K = '#1b1216',
  S = '#5a5159',
  SD = '#332c33',
  SL = '#a79da3';
const p = (d: string, fill: string, x = '') => `<path d="${d}" fill="${fill}" ${x}/>`;
const out = `stroke="${K}" stroke-width="2.5" stroke-linejoin="round"`;
const c = (x: number, y: number, r: number, fill: string, e = '') =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${e}/>`;
const limb = (pts: string, w: number, a: string, b: string) =>
  `<polyline points="${pts}" fill="none" stroke="${K}" stroke-width="${w + 5}" stroke-linejoin="round" stroke-linecap="round"/><polyline points="${pts}" fill="none" stroke="${a}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/><polyline points="${pts}" fill="none" stroke="${b}" stroke-width="${w * 0.28}" stroke-linejoin="round" stroke-linecap="round" transform="translate(${-w * 0.2} ${-w * 0.2})"/>`;
const shade = (w: number) => `<ellipse cx="120" cy="218" rx="${w}" ry="9" fill="#120609" opacity=".55"/>`;
const arm = (x: number, y: number, s: string) =>
  `<g class="arm" style="transform-origin:${x}px ${y}px">${s}</g>`;
const top = (s: string) => `<g class="top">${s}</g>`;

const BOT: Record<BotId, { color: string; draw(): string }> = {
  scythe: {
    color: '#e9b72f',
    draw() {
      const a = '#e9b72f',
        d = '#94681a',
        l = '#ffe7a0';
      return (
        shade(72) +
        limb('104,142 82,170 104,190 98,210', 11, SD, S) +
        p('M84 207h30l6 9H82Z', SD, out) +
        limb('136,144 118,172 148,192 144,210', 13, S, SL) +
        p('M130 206h34l8 10h-44Z', a, out) +
        p('M118 142l30-4 2 22-24 16-14-8Z', a, out) +
        p('M126 176l24-16-1-10-28 18Z', d) +
        top(
          p('M96 92 44 44l66 30Z', d, out) +
            p('M88 104 38 82l60 8Z', a, out) +
            p('M84 96 132 74l34 22-8 44-38 16-34-20Z', a, out) +
            p('M120 156l38-16 8-44-22 18-10 26-46 0Z', d) +
            p('M86 97l46-21 9 6-48 22Z', l) +
            p('M104 124l26-8-3 12-22 6Z', K) +
            p('M142 78l8-22 38 12 24 24-40 8-26-8Z', a, out) +
            p('M146 92l26 8 40-8-10-10-34 4Z', d) +
            p('M152 58l36 11 8 8-44-11Z', l) +
            p('M172 78l26 8-24 5Z', '#fff4d6'),
        ) +
        arm(
          128,
          112,
          limb('128,112 152,136 176,126', 12, S, SL) +
            p('M166 114c38-22 70 2 70 64-16-36-40-46-68-38Z', SL, out) +
            p('M168 116c32-16 60 2 67 54-14-38-36-50-66-44Z', '#f4eef0') +
            c(128, 112, 13, a, out) +
            c(128, 112, 5, K),
        )
      );
    },
  },

  bastion: {
    color: '#5f93b8',
    draw() {
      const a = '#5f93b8',
        d = '#335a78',
        l = '#b9dcf0';
      return (
        shade(88) +
        p('M70 158h38l4 42 8 16H56l8-16Z', d, out) +
        p('M122 158h40l4 42 10 16h-62l8-16Z', a, out) +
        p('M146 158h16l4 42 10 16h-22Z', d) +
        p('M68 178h40M122 178h42', 'none', `stroke="${K}" stroke-width="4"`) +
        top(
          p('M106 62q16-20 38-4l4 26h-44Z', S, out) +
            p('M122 64h28l-1 9h-27Z', '#ffdf9a') +
            p('M58 84l94-4 16 32-8 54H70l-18-44Z', a, out) +
            p('M160 166l8-54-16-32-10 2 4 44-28 40Z', d) +
            p('M84 118h44l-4 30H90Z', SD, out) +
            p('M92 126h28M93 134h26M94 142h24', 'none', `stroke="${l}" stroke-width="3"`) +
            p('M36 100q10-44 62-40l12 44-66 18Z', a, out) +
            p('M44 122l66-18-4-16-68 20Z', d) +
            p('M42 88q14-24 54-23l2 7q-38 0-54 24Z', l) +
            c(74, 88, 5, K),
        ) +
        arm(
          140,
          128,
          limb('134,124 168,134', 18, S, SL) +
            p('M158 64l46-12 14 66-14 76-44 12-12-76Z', a, out) +
            p('M204 52l14 66-14 76-10 3 10-78-12-64Z', d) +
            p('M160 66l34-9 2 7-34 9Z', l) +
            p('M164 84l26-6 7 40-8 58-22 6-8-54Z', SD) +
            p('M162 128l34-26 1 14-34 26ZM164 156l31-24-2 15-28 21Z', '#ffdf9a'),
        )
      );
    },
  },

  volt: {
    color: '#37bfb4',
    draw() {
      const a = '#37bfb4',
        d = '#176b68',
        l = '#c2fff4';
      const coil = (x: number, y: number, n: number) =>
        p(`M${x - 5} ${y}h10v${n * 10 + 14}h-10Z`, SD, out) +
        Array.from(
          { length: n },
          (_, i) =>
            `<ellipse cx="${x}" cy="${y + 16 + i * 10}" rx="${12 + i * 2}" ry="5" fill="${i % 2 ? a : S}" ${out}/>`,
        ).join('') +
        c(x, y - 3, 12, l, out) +
        c(x - 4, y - 7, 4, '#fff');
      return (
        shade(64) +
        limb('106,140 90,172 100,206', 11, SD, S) +
        p('M82 205h32l6 11H78Z', d, out) +
        limb('136,142 148,172 138,206', 12, S, SL) +
        p('M122 204h36l8 12h-48Z', a, out) +
        top(
          coil(78, 40, 4) +
            coil(146, 28, 4) +
            p('M72 86l92-8 6 20-100 8Z', S, out) +
            c(118, 114, 43, a, out) +
            p('M161 114a43 43 0 0 1-82 18q46 20 70-14t-8-41a43 43 0 0 1 20 37Z', d) +
            p('M84 92a42 42 0 0 1 34-20l2 7a36 36 0 0 0-29 18Z', l) +
            c(128, 112, 23, K) +
            c(128, 112, 17, a) +
            c(130, 110, 11, l) +
            c(133, 107, 5, '#fff'),
        ) +
        arm(
          112,
          130,
          limb('112,132 146,152 182,138', 12, S, SL) +
            p('M176 124l38-12-6 12-20 10ZM178 148l38 6-10 8-26-4Z', a, out) +
            c(206, 138, 9, l) +
            c(208, 136, 4, '#fff'),
        )
      );
    },
  },

  cinder: {
    color: '#ff7b36',
    draw() {
      const a = '#5b4c50',
        d = '#2f2629',
        l = '#a08b8d';
      const o = '#ff7b36',
        y = '#ffd98a';
      return (
        shade(86) +
        `<rect x="40" y="172" width="142" height="44" rx="22" fill="${d}" ${out}/>` +
        `<rect x="48" y="180" width="126" height="28" rx="14" fill="none" stroke="${S}" stroke-width="4" stroke-dasharray="9 5"/>` +
        [64, 92, 120, 150].map((x) => c(x, 194, 10, S, out) + c(x, 194, 4, K)).join('') +
        top(
          p('M62 100V42h22v56ZM92 92V30h20v60Z', S, out) +
            p('M76 42h8v54h-8ZM105 30h7v58h-7Z', SD) +
            p('M62 42h22v8H62ZM92 30h20v8H92Z', o) +
            p('M112 66l44 2 10 26-60 2Z', a, out) +
            p('M134 76l26 2 3 9-29-1Z', y) +
            p('M60 94l96-4 14 84H50Z', a, out) +
            p('M156 90l14 84h-36l6-82Z', d) +
            p('M62 95l92-4 1 8-94 4Z', l) +
            p('M72 116h62l4 46H66Z', K, out) +
            p('M76 122h54l3 34H71Z', o) +
            p('M84 156q-4-18 10-28 0 12 8 14 2-10 10-16 12 14 6 30Z', y) +
            p('M74 130h58M73 140h61M71 150h63', 'none', `stroke="${K}" stroke-width="5"`),
        ) +
        arm(
          138,
          114,
          limb('138,114 176,104 198,82', 14, S, SL) +
            p('M170 46l44-12 18 52-44 14Z', a, out) +
            p('M214 34l18 52-14 5-18-53Z', o) +
            p('M218 46l11 32-6 2-11-32Z', y) +
            p('M171 47l34-9 2 7-34 9Z', l) +
            c(138, 114, 14, a, out) +
            c(138, 114, 5, o),
        )
      );
    },
  },

  wraith: {
    color: '#a08fe0',
    draw() {
      const a = '#8d7cc8',
        d = '#493c78',
        l = '#ddd3ff';
      return (
        `<ellipse cx="116" cy="216" rx="50" ry="7" fill="${l}" opacity=".35"/>` +
        top(
          p(
            'M82 92c-22 40 0 70-40 108 30 0 38-14 52-20 2 12-2 22-12 32 28-4 36-18 42-32 8 8 10 18 6 30 26-16 42-50 34-116Z',
            d,
            out,
          ) +
            p('M94 96c-12 40 2 60-24 92 20-4 30-16 36-34 4 14 2 24-4 36 24-16 28-48 24-96Z', a) +
            p('M84 82l72-6 20 22-22 20-58 2-24-16Z', S, out) +
            p('M60 106l30-34 20 30-22 20Z', a, out) +
            p('M62 106l28-32 5 6-26 31Z', l) +
            p('M88 88c-12-42 26-70 64-44l34 34-20 18-44 4Z', a, out) +
            p('M186 78l-20 18-44 4-16-4 46-12 12-16Z', d) +
            p('M94 62c8-22 34-30 56-14l6 6c-24-12-44-8-56 12Z', l) +
            p('M124 62l38 2 16 15-16 10-36 2Z', K) +
            p('M138 71l30 7-28 5Z', '#f5efff'),
        ) +
        arm(
          122,
          116,
          limb('122,116 154,138 182,128', 9, S, SL) +
            p(
              'M178 116c24-10 46-2 56 18-18-8-36-8-54-6ZM180 126c24 0 42 12 48 34-14-14-30-22-50-24ZM174 134c16 10 22 26 20 44-8-16-18-26-30-34Z',
              l,
              out,
            ),
        )
      );
    },
  },

  longshot: {
    color: '#a5b85a',
    draw() {
      const a = '#96a84e',
        d = '#56642a',
        l = '#e2eeae';
      return (
        shade(96) +
        limb('104,138 62,120 46,206', 9, SD, S) +
        limb('140,138 186,120 204,206', 9, SD, S) +
        limb('96,146 82,156 84,208', 11, S, SL) +
        limb('144,146 160,156 160,208', 11, S, SL) +
        (
          [
            [46, d],
            [204, d],
            [84, a],
            [160, a],
          ] as const
        )
          .map(([x, f]) => p(`M${x - 11} 204h22l5 12h-32Z`, f, out))
          .join('') +
        top(
          p('M80 108l70-4 18 24-18 28H94l-24-22Z', a, out) +
            p('M150 156l18-28-18-24-8 1 4 25-30 26Z', d) +
            p('M82 110l66-4 4 6-72 5Z', l) +
            c(112, 134, 11, K) +
            c(112, 134, 7, '#ff6a45') +
            c(114, 132, 3, '#ffe2c8') +
            p('M104 104h32v-14h-32Z', SD, out),
        ) +
        arm(
          118,
          84,
          p('M44 64h104l10 12-4 20H52l-12-14Z', a, out) +
            p('M154 96l4-20-10-12-8 0 2 20-90 6 0 6Z', d) +
            p('M46 66h98l4 5H44Z', l) +
            p('M150 68h88v8h-88ZM150 86h88v8h-88Z', S, out) +
            p('M154 78h82v6h-82Z', '#ffb08a') +
            p('M176 64h8v34h-8ZM204 64h8v34h-8Z', SD) +
            p('M84 46h40v16H84Z', S, out) +
            c(126, 54, 9, SD, out) +
            c(127, 54, 5, '#ffe2c8') +
            p('M56 74h34v12H56Z', K),
        )
      );
    },
  },
};

const ICON = {
  jab: 'M4 9h9l1-3h4l3 4v5l-3 3h-7l-2-2H4Z',
  smash: 'M5 3h11v8H5ZM16 5l3-1v6l-3-1ZM9 11h4v11H9Z',
  block: 'M12 2l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5Z',
  charge: 'M14 1 4 14h6l-1 9 11-14h-7Z',
  special: 'M12 1l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z',
};

/** A bot as SVG text, ready to put on a page. */
export const botSvg = (id: BotId) => `<svg viewBox="0 0 240 228" aria-hidden="true">${BOT[id].draw()}</svg>`;

/** The same drawing as a picture, without its shadow. */
export async function botImage(id: BotId): Promise<HTMLImageElement> {
  const svg = botSvg(id)
    .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="456" ')
    .replace(/<ellipse cx="1\d\d" cy="21\d"[^>]*>/, '');
  const image = new Image();
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await image.decode();
  return image;
}
