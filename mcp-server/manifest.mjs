#!/usr/bin/env node
/** Generate mcp-server/manifest.json used by the remote (Vercel) MCP server. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['node_modules', '.git', 'dist', '.cache', '.vite', 'coverage', 'build', 'out', 'mcp-vercel']);
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();

function walk(dir, out = [], prefix = '') {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) walk(abs, out, rel);
    else out.push({ path: rel, bytes: fs.statSync(abs).size });
  }
  return out;
}

const files = walk(ROOT).sort((a, b) => a.path.localeCompare(b.path));
const screenshots = files
  .filter((f) => f.path.startsWith('screenshots/') && IMAGE_EXT.has(path.extname(f.path).toLowerCase()))
  .map((f) => ({ ...f, sha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f.path))).digest('hex').slice(0, 16) }));

const manifest = {
  repo: 's1po0/Sipan-effects',
  branch: 'arena/2dbca22a-sipan-effects',
  commit,
  live_url: 'https://newroz-chess.vercel.app',
  files,
  screenshots,
};
fs.writeFileSync(path.join(ROOT, 'mcp-server', 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`manifest.json: ${files.length} files, ${screenshots.length} screenshots, commit ${commit.slice(0, 7)}`);
