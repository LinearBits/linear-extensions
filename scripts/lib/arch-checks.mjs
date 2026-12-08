import { existsSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
  extractSpecifiers,
  findImportCycles,
  isTestFile,
  packageBaseName,
  resolveLocalImport,
  toPosix,
  walkSources,
} from '@linearbits/arch-tools/graph';
import {
  checkMarkdownLinks,
  checkMemberMetadata,
  checkRatchetEntries,
  checkRootScriptLoc,
  countLoc,
  isProhibitedHostImport,
} from '@linearbits/arch-tools/monorepo';
import {
  EXPECTED_BUGS_URL,
  EXPECTED_LICENSE,
  EXPECTED_REPO_URL,
  FILE_SIZE_RATCHETS,
  HOST_IMPORT_PREFIXES,
  MAX_LOC,
  MAX_ROOT_SCRIPT_LOC,
  MODULE_RULES,
} from './arch-rules.mjs';
import { MONOREPO_ROOT, discoverWorkspaces } from './workspaces.mjs';

export { extractSpecifiers, findImportCycles };

const EXT_SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  'preview',
  'release',
  'artifacts',
  'stubs',
]);
const isHostImport = (s) => isProhibitedHostImport(s, HOST_IMPORT_PREFIXES);

function checkWorkspaceMetadata(entry, { rootLicense, lockfile, violations }) {
  const { kind, slug, dir, relDir, pkg } = entry;
  const isModule = kind === 'modules';
  checkMemberMetadata(entry, {
    expectedName: isModule ? `@linearbits/ext-${slug}` : undefined,
    expectedLicense: EXPECTED_LICENSE,
    expectedKind: isModule ? 'extension' : undefined,
    expectedPack: isModule ? true : undefined,
    expectedExports: isModule ? ['.'] : undefined,
    requiredPeerDeps: isModule ? ['@linearbits/sdk'] : undefined,
    expectedRepoUrl: EXPECTED_REPO_URL,
    expectedBugsUrl: isModule ? EXPECTED_BUGS_URL : undefined,
    checkLicense: isModule,
    rootLicense: isModule ? rootLicense : undefined,
    lockfile,
    violations,
  });

  if (!isModule) return;
  const modulePath = join(dir, 'src', 'module.ts');
  if (!existsSync(modulePath)) {
    violations.push(`[module] ${relDir}/src/module.ts missing`);
  } else if (!new RegExp(`\\bid:\\s*['"]${slug}['"]`).test(readFileSync(modulePath, 'utf8'))) {
    violations.push(`[module] ${relDir}/src/module.ts must declare id: '${slug}'`);
  }
}

function checkGoBackend(rootDir, entry, violations) {
  const backendDir = join(entry.dir, 'backend');
  if (!existsSync(backendDir)) return 0;
  const goFiles = walkSources(backendDir, { exts: new Set(['.go']), skipDirs: EXT_SKIP_DIRS });
  for (const goFile of goFiles) {
    const rel = toPosix(relative(rootDir, goFile));
    const loc = countLoc(goFile);
    if (loc > MAX_LOC) violations.push(`[go-size] ${rel}: ${loc} LOC exceeds ${MAX_LOC} limit`);
    for (const match of readFileSync(goFile, 'utf8').matchAll(/github\.com\/LinearBits\/[^\s"']+/g)) {
      if (!match[0].startsWith('github.com/LinearBits/linear-pad/shared')) {
        violations.push(`[go-boundary] ${rel} imports prohibited package '${match[0]}'`);
      }
    }
  }
  const goModPath = join(backendDir, 'go.mod');
  if (
    existsSync(goModPath) &&
    /linear-bits\/backend\/internal|linear-erp|linear-job/.test(readFileSync(goModPath, 'utf8'))
  ) {
    violations.push(
      `[go-boundary] ${entry.relDir}/backend/go.mod references prohibited internal/app repository`,
    );
  }
  return goFiles.length;
}

function checkWorkspaceFiles(rootDir, entry, { ratchets, violations }) {
  const scanDir = entry.kind === 'modules' ? join(entry.dir, 'src') : entry.dir;
  const files = walkSources(scanDir, { skipDirs: EXT_SKIP_DIRS });
  const relByFull = new Map(files.map((f) => [f, toPosix(relative(rootDir, f))]));
  const relFiles = [...relByFull.values()];
  const adj = new Map(relFiles.map((rel) => [rel, []]));
  const moduleRule = entry.kind === 'modules' ? MODULE_RULES[entry.slug] : null;
  const srcPrefix = `${entry.relDir}/src/`;

  for (const file of files) {
    const fromRel = relByFull.get(file);
    const fromIsTest = isTestFile(fromRel);
    const loc = countLoc(file);
    const cap = ratchets[fromRel] ?? MAX_LOC;
    if (loc > cap) violations.push(`[size] ${fromRel}: ${loc} LOC exceeds ${cap} limit`);
    const fromSubSrc = fromRel.startsWith(srcPrefix) ? fromRel.slice(srcPrefix.length) : null;

    for (const spec of extractSpecifiers(readFileSync(file, 'utf8'))) {
      if (spec.startsWith('./') || spec.startsWith('../')) {
        const resolved = resolveLocalImport(file, spec, entry.dir);
        if (resolved.escapesBoundary) {
          violations.push(
            `[boundary] ${fromRel} escapes workspace directory (${entry.relDir}): '${spec}'`,
          );
        } else if (resolved.unresolved) {
          violations.push(`[resolve] ${fromRel}: unresolved local import '${spec}'`);
        } else if (!resolved.nonSource && resolved.path) {
          const targetRel = relByFull.get(resolved.path);
          if (!targetRel) continue;
          adj.get(fromRel).push(targetRel);
          if (!fromIsTest && isTestFile(targetRel)) {
            violations.push(`[test-leak] ${fromRel} -> ${targetRel}`);
          }
          const targetSubSrc = targetRel.startsWith(srcPrefix) ? targetRel.slice(srcPrefix.length) : null;
          if (moduleRule && !fromIsTest && fromSubSrc && targetSubSrc) {
            if (moduleRule.leafFiles?.has(fromSubSrc) && !moduleRule.leafFiles.has(targetSubSrc)) {
              violations.push(`[leaf] ${fromRel} imports non-leaf ${targetRel}`);
            }
            if (moduleRule.manifestLeaf && fromSubSrc === moduleRule.manifestLeaf) {
              violations.push(
                `[boundary] ${fromRel} must remain a manifest leaf (imports ${targetRel})`,
              );
            }
            if (
              moduleRule.apiPrefix &&
              fromSubSrc.startsWith(moduleRule.apiPrefix) &&
              !targetSubSrc.startsWith(moduleRule.apiPrefix)
            ) {
              violations.push(`[boundary] ${fromRel} (api leaf) imports ${targetRel}`);
            }
          }
        }
        continue;
      }
      if (isHostImport(spec)) {
        violations.push(`[host-leak] ${fromRel} imports prohibited host module '${spec}'`);
      } else if (spec.startsWith('@linearbits/extension-')) {
        const importedExt = spec.replace('@linearbits/extension-', '').split('/')[0];
        if (entry.kind !== 'extensions' || importedExt !== entry.slug) {
          violations.push(`[cross-ext] ${fromRel} imports peer extension '${spec}'`);
        }
      } else if (spec.startsWith('@linearbits/ext-')) {
        violations.push(`[cross-module] ${fromRel} imports peer platform module '${spec}'`);
      } else if (moduleRule) {
        const pkg = packageBaseName(spec);
        if (!moduleRule.allowedProd.has(pkg) && !(fromIsTest && moduleRule.allowedTest.has(pkg))) {
          violations.push(`[dep] ${fromRel} imports unapproved package '${spec}'`);
        }
        if (!fromIsTest && fromSubSrc && moduleRule.leafFiles?.has(fromSubSrc) && pkg === 'react') {
          violations.push(`[leaf] ${fromRel} must remain framework-free (imports react)`);
        }
      }
    }
  }
  for (const comp of findImportCycles(relFiles, adj)) {
    violations.push(`[cycle] circular import: ${comp.join(' -> ')} -> ${comp[0]}`);
  }
  return { relFiles, goCount: checkGoBackend(rootDir, entry, violations) };
}

export function checkMonorepoArchitecture(
  rootDir = MONOREPO_ROOT,
  { ratchets = FILE_SIZE_RATCHETS } = {},
) {
  const violations = [];
  const workspaces = discoverWorkspaces(rootDir);
  if (workspaces.length === 0) {
    violations.push('[workspace] no workspaces discovered under packages/*, extensions/*, or modules/*');
  }
  const rootLicensePath = join(rootDir, 'LICENSE');
  const rootLicense = existsSync(rootLicensePath) ? readFileSync(rootLicensePath) : null;
  if (!rootLicense) violations.push('[license] missing root LICENSE');
  const lockPath = join(rootDir, 'package-lock.json');
  const lockfile = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, 'utf8')) : null;
  checkMarkdownLinks(rootDir, 'README.md', violations);
  checkMarkdownLinks(rootDir, 'CONTRIBUTING.md', violations);
  checkRootScriptLoc(rootDir, { maxLoc: MAX_ROOT_SCRIPT_LOC, skipDirs: EXT_SKIP_DIRS, violations });

  const allTrackedRelFiles = new Set();
  let totalGoFiles = 0;
  for (const entry of workspaces) {
    checkWorkspaceMetadata(entry, { rootLicense, lockfile, violations });
    checkMarkdownLinks(rootDir, `${entry.relDir}/README.md`, violations);
    const { relFiles, goCount } = checkWorkspaceFiles(rootDir, entry, { ratchets, violations });
    for (const rel of relFiles) allTrackedRelFiles.add(rel);
    totalGoFiles += goCount;
  }
  checkRatchetEntries(rootDir, {
    trackedFiles: allTrackedRelFiles,
    ratchets,
    maxLoc: MAX_LOC,
    violations,
  });
  return { workspaces, totalFiles: allTrackedRelFiles.size, totalGoFiles, violations };
}
