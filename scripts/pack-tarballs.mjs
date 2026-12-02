import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { values } = parseArgs({
  options: {
    out: { type: 'string' },
  },
});

const outDir = resolve(root, values.out?.trim() || '.local/tarballs');
mkdirSync(outDir, { recursive: true });

const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const workspaces = [
  '@linearbits/recording-tools',
  '@linearbits/extension-creators',
  '@linearbits/extension-job-companion',
];

execFileSync(npmBin, ['run', 'build'], { cwd: root, stdio: 'inherit' });
for (const workspace of workspaces) {
  execFileSync(
    npmBin,
    ['pack', '--workspace', workspace, '--pack-destination', outDir],
    { cwd: root, stdio: 'inherit' },
  );
}
