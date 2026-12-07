#!/usr/bin/env node
// tsc keeps the source's extensionless relative imports, which bundlers accept
// and Node's ESM loader rejects. Rewrite them in the emitted .js and .d.ts files
// to the explicit `./file.js` or `./dir/index.js` the published package needs.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const root = resolve(process.argv[2] ?? 'dist');
const SPECIFIER = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"]*)\2/g;

function withExtension(file, specifier) {
  if (/\.(js|mjs|cjs|json|css)$/.test(specifier)) return specifier;
  const target = resolve(dirname(file), specifier);
  const declaration = file.endsWith('.d.ts');
  const emitted = (base) => existsSync(base + (declaration ? '.d.ts' : '.js'));
  if (emitted(target)) return `${specifier}.js`;
  if (existsSync(target) && statSync(target).isDirectory() && emitted(join(target, 'index'))) {
    return `${specifier.replace(/\/$/, '')}/index.js`;
  }
  throw new Error(`${file}: cannot resolve relative import "${specifier}"`);
}

let rewritten = 0;
for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !/\.(js|d\.ts)$/.test(entry.name)) continue;
  const file = join(entry.parentPath ?? entry.path, entry.name);
  const source = readFileSync(file, 'utf8');
  const output = source.replace(SPECIFIER, (_, lead, quote, specifier) => {
    return `${lead}${quote}${withExtension(file, specifier)}${quote}`;
  });
  if (output !== source) {
    writeFileSync(file, output);
    rewritten += 1;
  }
}
console.log(`[ok] explicit import extensions in ${rewritten} files under ${root}`);
