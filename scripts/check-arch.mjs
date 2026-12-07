import { checkMonorepoArchitecture } from './lib/arch-checks.mjs';
import { FILE_SIZE_RATCHETS } from './lib/arch-rules.mjs';
import { MONOREPO_ROOT } from './lib/workspaces.mjs';

const { workspaces, totalFiles, totalGoFiles, violations } = checkMonorepoArchitecture(MONOREPO_ROOT);

if (violations.length > 0) {
  console.error(`linear-extensions architecture violations (${violations.length}):`);
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}

console.log(
  `linear-extensions architecture check passed (${workspaces.length} workspaces, ${totalFiles} source files, ${totalGoFiles} Go files, 0 boundary violations, 0 cycles, ${Object.keys(FILE_SIZE_RATCHETS).length} legacy >600 LOC ratchets).`,
);
