#!/usr/bin/env node
/**
 * Summarize Vite dist chunk sizes after `npm run build`.
 * Usage: node scripts/measure-public-bundle.mjs
 */
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const distAssets = join(process.cwd(), 'dist', 'assets');

function kb(bytes) {
  return `${(bytes / 1024).toFixed(1)} KiB`;
}

const files = readdirSync(distAssets)
  .filter((f) => f.endsWith('.js'))
  .map((name) => {
    const path = join(distAssets, name);
    const size = statSync(path).size;
    return { name, size };
  })
  .sort((a, b) => b.size - a.size);

const total = files.reduce((s, f) => s + f.size, 0);
const index = files.find((f) => f.name.startsWith('index-'));
const vendor = files.filter((f) => f.name.startsWith('vendor-'));

console.log('=== SemBuzz web bundle (JS) ===');
console.log(`Total JS: ${kb(total)} (${files.length} files)`);
if (index) console.log(`Entry index chunk: ${kb(index.size)} (${index.name})`);
console.log('\nVendor chunks:');
for (const f of vendor) console.log(`  ${kb(f.size).padStart(10)}  ${f.name}`);
console.log('\nTop 15 chunks:');
for (const f of files.slice(0, 15)) console.log(`  ${kb(f.size).padStart(10)}  ${f.name}`);