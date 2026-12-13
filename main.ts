import * as fs from 'node:fs';
import { join as pathJoin } from 'node:path';
import { buildDossier, DossierError, INDEX_HTML, INDEX_HTML_MAX_BYTES } from './vendor/makefun-game.ts';

const destination = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameFolder = pathJoin(destination, 'game');
const imageFolder = pathJoin(destination, 'screenshots');
const sourceImages = pathJoin(import.meta.dirname, 'screenshots');
const limits = {
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1_000,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  text_max_bytes: 160 * 1024,
};

function listFolder(relativePath: string) {
  try {
    const folder = pathJoin(destination, relativePath);
    if (fs.lstatSync(folder).isDirectory()) {
      return fs.readdirSync(folder, { withFileTypes: true });
    }
  } catch {
    console.error(`${relativePath}/: directory is missing or unreadable`);
    return [];
  }
  console.error(`${relativePath}/: expected a directory`);
  return [];
}

function inspectGame(): void {
  let entries = 0;
  let bytes = 0;
  let hasPage = false;

  function visit(folder: string): void {
    for (const entry of listFolder(folder)) {
      const path = `${folder}/${entry.name}`;
      const length = Buffer.byteLength(path.slice('game/'.length));
      entries += 1;
      if (length > limits.game_path_max_bytes) {
        console.error(`${path}: path is ${length} bytes (max ${limits.game_path_max_bytes})`);
      }
      if (entry.isDirectory()) {
        visit(path);
      } else if (entry.isFile()) {
        try {
          const size = fs.lstatSync(pathJoin(destination, path)).size;
          bytes += size;
          if (path === `game/${INDEX_HTML}`) {
            hasPage = true;
            if (size > INDEX_HTML_MAX_BYTES) {
              console.error(`${path}: page is ${size} bytes (max ${INDEX_HTML_MAX_BYTES})`);
            }
          }
        } catch {
          console.error(`${path}: could not measure file`);
        }
      } else {
        console.error(`${path}: only regular files and directories are allowed`);
      }
    }
  }

  visit('game');
  if (!hasPage) console.error(`game/${INDEX_HTML}: expected a regular page file at the root of game/`);
  if (entries > limits.game_max_files) {
    console.error(`game/: ${entries} files and directories (max ${limits.game_max_files})`);
  }
  if (bytes > limits.game_max_bytes) {
    console.error(`game/: ${bytes} bytes across all files (max ${limits.game_max_bytes})`);
  }
}

function inspectScreenshots(): void {
  const names = listFolder('screenshots')
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();
  const { max, max_bytes: maxBytes } = limits.screenshots;
  if (!names.length) console.error('screenshots/: expected at least one PNG or JPEG');
  if (names.length > max) {
    console.error(`screenshots/: ${names.length} images (max ${max}): ${names.join(', ')}`);
  }

  for (const name of names) {
    const label = `screenshots/${name}`;
    const filename = pathJoin(imageFolder, name);
    if (!/^[a-z0-9_][a-z0-9_.-]{0,127}$/i.test(name)) {
      console.error(`${label}: use 1 to 128 ASCII letters, digits, underscores, periods or hyphens, starting with a letter, digit or underscore`);
    }
    try {
      const size = fs.lstatSync(filename).size;
      if (size > maxBytes) console.error(`${label}: image is ${size} bytes (max ${maxBytes})`);
      const header = Buffer.alloc(8);
      const file = fs.openSync(filename, 'r');
      try {
        const signature = header.toString('hex', 0, fs.readSync(file, header, 0, header.length, 0));
        if (signature !== '89504e470d0a1a0a' && !signature.startsWith('ffd8ff')) {
          console.error(`${label}: expected a PNG or JPEG signature`);
        }
      } finally {
        fs.closeSync(file);
      }
    } catch {
      console.error(`${label}: could not read image`);
    }
  }
}

fs.mkdirSync(destination, { recursive: true });
fs.cpSync(pathJoin(import.meta.dirname, 'game'), gameFolder, { recursive: true });
fs.mkdirSync(imageFolder, { recursive: true });
if (fs.existsSync(sourceImages)) fs.cpSync(sourceImages, imageFolder, { recursive: true });

try {
  const dossier = buildDossier(destination, limits);
  fs.writeFileSync(pathJoin(destination, 'dossier.json'), dossier);
} catch (failure) {
  if (!(failure instanceof DossierError)) throw failure;
  process.exitCode = 1;
  console.error(`Could not write dossier.json: ${failure.message}`);
  inspectGame();
  inspectScreenshots();
}
