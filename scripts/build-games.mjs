// Packs each folder in games/ into one self-contained page the app can show.
// Runs by itself after "npm install" and before "npm start".
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, 'src/games/bundles');
mkdirSync(out, { recursive: true });
for (const d of readdirSync(join(root, 'games'), { withFileTypes: true }).filter(d => d.isDirectory())) {
  const dir = join(root, 'games', d.name);
  const html = readFileSync(join(dir, 'index.html'), 'utf8')
    .replace(/<script src="([\w.-]+)"><\/script>/g, (_, f) => `<script>${readFileSync(join(dir, f), 'utf8').replace(/<\/script/gi, '<\\/script')}</script>`)
    .replace('</head>', () => '<style>header h1{width:0;visibility:hidden}</style></head>'); // the app shows the title itself
  if (/<script src=/.test(html)) throw new Error(`${d.name}: a script was not packed`);
  writeFileSync(join(out, `${d.name}.ts`), `// Made by scripts/build-games.mjs. Edit games/${d.name}/ instead.\nexport default ${JSON.stringify(html)};\n`);
  console.log(`packed ${d.name} (${Math.round(html.length / 1024)} KB)`);
}
