import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const srcDir = path.join(root, 'src');
const distDir = path.join(root, 'dist');
const outFile = path.join(distDir, 'st-status-dock.js');

const files = readdirSync(srcDir).filter((f) => f.endsWith('.js')).sort();
if (!files.length) throw new Error('src 目录为空');

const chunks = files.map((f) => {
  const code = readFileSync(path.join(srcDir, f), 'utf8').trimEnd();
  return `\n/* ================= ${f} ================= */\n${code}\n`;
});

const banner = `/*! ST-StatusDock v${pkg.version} | 通用状态栏侧边栏 | built ${new Date().toISOString()} */\n`;
const bundle = `${banner}(function () {\n'use strict';\nconst VERSION = ${JSON.stringify(pkg.version)};\n${chunks.join('')}\n})();\n`;

if (!existsSync(distDir)) mkdirSync(distDir, { recursive: true });
writeFileSync(outFile, bundle, 'utf8');
execFileSync(process.execPath, ['--check', outFile], { stdio: 'inherit' });

const buf = readFileSync(outFile);
const hash = createHash('sha256').update(buf).digest('hex').slice(0, 16);
writeFileSync(path.join(distDir, 'version.json'), JSON.stringify({
  version: pkg.version,
  buildHash: hash,
  builtAt: new Date().toISOString(),
  bundle: 'dist/st-status-dock.js',
}, null, 2) + '\n', 'utf8');

console.log(`[st-status-dock] build ok -> dist/st-status-dock.js (${(buf.byteLength / 1024).toFixed(1)} KB, hash=${hash})`);
