/**
 * Assemble docs/presentation/caba-business.html : une seule page, images et police comprises, lisible sans connexion.
 * Après les captures et les vidéos : node presentation/page.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';

const here = import.meta.dirname;
const output = resolve(here, '../../docs/presentation');
const work = resolve(here, '../node_modules/.tmp/presentation/page');
mkdirSync(work, { recursive: true });

const tool = (...args) =>
  execFileSync('docker', [
    ...['run', '--rm', '-v', `${output}:/in:ro`, '-v', `${work}:/out`, 'caba-presentation'],
    ...args,
  ]).toString();
const data = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;

const FILMS = [
  ['01-presentation-generale', 'Présentation générale'],
  ['02-voyage-et-achat', 'Préparer un voyage, enregistrer un achat'],
  ['03-depenses-et-cout-de-revient', 'Dépenses et coût de revient'],
  ['04-stock-et-ventes', 'Stock et ventes'],
  ['05-publication-d-un-produit', 'Mettre un produit en vente en ligne'],
  ['06-parcours-d-achat', 'Du panier à la livraison'],
  ['07-administration', 'Administrer la plateforme'],
].map(([file, title]) => {
  if (!existsSync(resolve(output, 'videos', `${file}.mp4`))) return [file, title, 'à filmer'];
  const probe = ['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0'];
  const seconds = Math.round(Number(tool(...probe, `/in/videos/${file}.mp4`)));
  return [file, title, `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, '0')}`];
});

let shotOn = 0;
const page = readFileSync(resolve(here, 'page.html'), 'utf8')
  .replace(/\{\{(\d+x\d+\/[\w-]+)\}\}/g, (_, name) => {
    const source = resolve(output, 'captures', `${name}.png`);
    shotOn = Math.max(shotOn, statSync(source).mtimeMs);
    const image = `${name.replace('/', '-')}.webp`;
    const size = name.startsWith('390') ? 'null' : 'scale=1280:-1:flags=lanczos';
    const command = ['ffmpeg', '-y', '-loglevel', 'error', '-i', `/in/captures/${name}.png`];
    tool(...command, '-vf', size, '-c:v', 'libwebp', '-quality', '82', `/out/${image}`);
    return data(resolve(work, basename(image)), 'image/webp');
  })
  .replace(
    '{{font}}',
    data(resolve(here, '../src/shared/styles/fonts/inter-latin.woff2'), 'font/woff2')
  )
  .replace('{{films}}', JSON.stringify(FILMS))
  .replace(
    '{{version}}',
    JSON.parse(readFileSync(resolve(here, '../package.json'), 'utf8')).version
  )
  .replace('{{date}}', new Date(shotOn).toLocaleDateString('fr-FR', { dateStyle: 'long' }));

const file = resolve(output, 'caba-business.html');
writeFileSync(file, page);
console.log(`${file} : ${(page.length / 1e6).toFixed(1)} Mo`);
