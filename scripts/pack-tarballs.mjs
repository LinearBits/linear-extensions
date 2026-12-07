import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { MONOREPO_ROOT, discoverWorkspaces } from './lib/workspaces.mjs';

const { values } = parseArgs({
  options: {
    out: { type: 'string' },
    only: { type: 'string', multiple: true },
  },
});

const outDir = resolve(MONOREPO_ROOT, values.out?.trim() || '.local/tarballs');
mkdirSync(outDir, { recursive: true });

const onlySet = new Set(
  (values.only ?? [])
    .flatMap((v) => v.split(','))
    .map((v) => v.trim())
    .filter(Boolean),
);

const packable = discoverWorkspaces(MONOREPO_ROOT).filter((ws) => ws.packed);
const selected =
  onlySet.size === 0
    ? packable
    : packable.filter((ws) => onlySet.has(ws.slug) || onlySet.has(ws.packageName));

if (selected.length === 0) {
  console.error(`No matching packed workspaces found for: ${[...onlySet].join(', ')}`);
  process.exit(1);
}

const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';

for (const ws of selected) {
  if (ws.hasBuild) {
    execFileSync(npmBin, ['run', 'build', '-w', ws.packageName], {
      cwd: MONOREPO_ROOT,
      stdio: 'inherit',
    });
  }
  execFileSync(
    npmBin,
    ['pack', '--workspace', ws.packageName, '--pack-destination', outDir],
    { cwd: MONOREPO_ROOT, stdio: 'inherit' },
  );
}

console.log(`✓ Packed ${selected.length} extension tarball(s) into ${outDir}`);
