import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dirs = ['assets', 'css', 'js'];
const files = [
  'index.html', 'manifest.webmanifest', 'sw.js',
  'data/catalogo_v6_base.json', 'data/revision_roster_b35.json', 'data/approved/decisiones_protegidas.json',
  'data/draft/draft_2026.json', 'data/draft/free-agents-2026.js', 'data/references/registro_historico_v5.json',
  'data/simulation/atributos_fisicos_b255.json', 'data/simulation/perfiles_t061_b25.json',
  'data/simulation/posiciones_secundarias_b257.json', 'data/simulation/referencia_pitcheos_observados_b251.json',
  'data/simulation/roles_lanzadores_b2512.json'
];

async function collect(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await collect(path);
    else if (entry.isFile() && /\.(?:css|js|mjs|json|png|svg|webp|jpe?g|woff2?)$/i.test(entry.name)) {
      files.push(relative(root, path).split(sep).join('/'));
    }
  }
}
for (const dir of dirs) await collect(join(root, dir));
files.sort();
const hash = createHash('sha256');
for (const file of files) {
  hash.update(file + '\0').update(await readFile(join(root, file))).update('\0');
}
const revision = hash.digest('hex').slice(0, 16);
const networkOnly = new Set(['index.html', 'sw.js']);
const cached = files.filter(file => !networkOnly.has(file)).map(path => path.split('/').map(encodeURIComponent).join('/'));
await writeFile(join(root, 'pwa-assets.js'), 'self.QD_OFFLINE = ' + JSON.stringify({ revision, files: cached }, null, 2) + ';\n');
console.log(`${cached.length} archivos para jugar sin conexión · ${revision}`);
