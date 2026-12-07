import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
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
import {
  extractSpecifiers,
  findImportCycles,
  isTestFile,
  resolveLocalImport,
  toPosix,
  walkFiles,
} from './import-graph.mjs';
import { MONOREPO_ROOT, discoverWorkspaces } from './workspaces.mjs';

export { extractSpecifiers, findImportCycles };

const packageRoot = (s) => (s.startsWith('@') ? s.split('/').slice(0, 2).join('/') : s.split('/')[0]);
const isHostImport = (s) => HOST_IMPORT_PREFIXES.some((p) => s.startsWith(p));
const countLoc = (p) => {
  const c = readFileSync(p, 'utf8');
  return c === '' ? 0 : c.trimEnd().split('\n').length;
};

function checkMarkdownLinks(rootDir, relFile, violations) {
  const abs = join(rootDir, relFile);
  if (!existsSync(abs)) return;
  for (const match of readFileSync(abs, 'utf8').matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const raw = match[1].trim();
    if (!raw || raw.startsWith('#') || /^(?:https?:|mailto:)/i.test(raw)) continue;
    const target = raw.split('#')[0].split('?')[0].trim();
    if (target && !existsSync(resolve(dirname(abs), target))) {
      violations.push(`[docs] ${relFile}: broken local link '${target}'`);
    }
  }
}

function checkWorkspaceMetadata(entry, { rootLicense, lockfile, violations }) {
  const { kind, slug, dir, relDir, packageName, version, pkg } = entry;
  if (pkg.license !== EXPECTED_LICENSE) {
    violations.push(
      `[license] ${relDir}/package.json license is ${JSON.stringify(pkg.license)} (expected ${JSON.stringify(EXPECTED_LICENSE)})`,
    );
  }
  if (pkg.repository?.type !== 'git' || pkg.repository?.url !== EXPECTED_REPO_URL || pkg.repository?.directory !== relDir) {
    violations.push(`[metadata] ${relDir}/package.json repository must point to ${EXPECTED_REPO_URL} (directory: ${relDir})`);
  }
  for (const section of ['dependencies', 'devDependencies']) {
    for (const [dep, spec] of Object.entries(pkg[section] ?? {})) {
      if (String(spec).startsWith('file:')) {
        violations.push(`[deps] ${relDir}/package.json ${section}.${dep} uses local file spec (${spec}); hoist dev-packs to root package.json`);
      }
    }
  }
  if (existsSync(join(dir, 'dev-packs'))) violations.push(`[layout] ${relDir}/dev-packs must not exist (use root dev-packs/)`);
  if (existsSync(join(dir, 'package-lock.json'))) violations.push(`[layout] ${relDir}/package-lock.json must not exist (use root package-lock.json)`);
  if (lockfile && lockfile.packages?.[relDir]?.version !== version) {
    violations.push(`[lockfile] package-lock.json packages["${relDir}"].version (${lockfile.packages?.[relDir]?.version}) does not match package.json (${version})`);
  }
  if (kind !== 'modules') return;
  if (packageName !== `@linearbits/ext-${slug}`) {
    violations.push(`[metadata] ${relDir}/package.json name is ${JSON.stringify(packageName)} (expected "@linearbits/ext-${slug}")`);
  }
  if (pkg.linearbits?.kind !== 'extension' || pkg.linearbits?.pack !== true) {
    violations.push(`[metadata] ${relDir}/package.json must declare linearbits = { kind: "extension", pack: true }`);
  }
  if (pkg.bugs?.url !== EXPECTED_BUGS_URL) violations.push(`[metadata] ${relDir}/package.json bugs.url must be ${EXPECTED_BUGS_URL}`);
  if (!pkg.exports?.['.']) violations.push(`[metadata] ${relDir}/package.json must declare exports["."]`);
  if (!pkg.peerDependencies?.['@linearbits/sdk']) violations.push(`[metadata] ${relDir}/package.json must declare "@linearbits/sdk" in peerDependencies`);
  const licensePath = join(dir, 'LICENSE');
  if (!existsSync(licensePath)) violations.push(`[license] ${relDir}/LICENSE missing (required in published npm tarballs)`);
  else if (rootLicense && !readFileSync(licensePath).equals(rootLicense)) violations.push(`[license] ${relDir}/LICENSE drifted from root LICENSE`);
  const modulePath = join(dir, 'src', 'module.ts');
  if (!existsSync(modulePath)) violations.push(`[module] ${relDir}/src/module.ts missing`);
  else if (!new RegExp(`\\bid:\\s*['"]${slug}['"]`).test(readFileSync(modulePath, 'utf8'))) {
    violations.push(`[module] ${relDir}/src/module.ts must declare id: '${slug}'`);
  }
}

function checkGoBackend(rootDir, entry, violations) {
  const backendDir = join(entry.dir, 'backend');
  if (!existsSync(backendDir)) return 0;
  const goFiles = walkFiles(backendDir, new Set(['.go']));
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
  if (existsSync(goModPath) && /linear-bits\/backend\/internal|linear-erp|linear-job/.test(readFileSync(goModPath, 'utf8'))) {
    violations.push(`[go-boundary] ${entry.relDir}/backend/go.mod references prohibited internal/app repository`);
  }
  return goFiles.length;
}

function checkWorkspaceFiles(rootDir, entry, { ratchets, violations }) {
  const scanDir = entry.kind === 'modules' ? join(entry.dir, 'src') : entry.dir;
  const files = walkFiles(scanDir);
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
        if (resolved.escapesPackage) violations.push(`[boundary] ${fromRel} escapes workspace directory (${entry.relDir}): '${spec}'`);
        else if (resolved.unresolved) violations.push(`[resolve] ${fromRel}: unresolved local import '${spec}'`);
        else if (!resolved.nonSource && resolved.path) {
          const targetRel = relByFull.get(resolved.path);
          if (!targetRel) continue;
          adj.get(fromRel).push(targetRel);
          if (!fromIsTest && isTestFile(targetRel)) violations.push(`[test-leak] ${fromRel} -> ${targetRel}`);
          const targetSubSrc = targetRel.startsWith(srcPrefix) ? targetRel.slice(srcPrefix.length) : null;
          if (moduleRule && !fromIsTest && fromSubSrc && targetSubSrc) {
            if (moduleRule.leafFiles?.has(fromSubSrc) && !moduleRule.leafFiles.has(targetSubSrc)) violations.push(`[leaf] ${fromRel} imports non-leaf ${targetRel}`);
            if (moduleRule.manifestLeaf && fromSubSrc === moduleRule.manifestLeaf) violations.push(`[boundary] ${fromRel} must remain a manifest leaf (imports ${targetRel})`);
            if (moduleRule.apiPrefix && fromSubSrc.startsWith(moduleRule.apiPrefix) && !targetSubSrc.startsWith(moduleRule.apiPrefix)) violations.push(`[boundary] ${fromRel} (api leaf) imports ${targetRel}`);
          }
        }
        continue;
      }
      if (isHostImport(spec)) {
        violations.push(`[host-leak] ${fromRel} imports prohibited host module '${spec}'`);
      } else if (spec.startsWith('@linearbits/extension-')) {
        const importedExt = spec.replace('@linearbits/extension-', '').split('/')[0];
        if (entry.kind !== 'extensions' || importedExt !== entry.slug) violations.push(`[cross-ext] ${fromRel} imports peer extension '${spec}'`);
      } else if (spec.startsWith('@linearbits/ext-')) {
        violations.push(`[cross-module] ${fromRel} imports peer platform module '${spec}'`);
      } else if (moduleRule) {
        const pkg = packageRoot(spec);
        if (!moduleRule.allowedProd.has(pkg) && !(fromIsTest && moduleRule.allowedTest.has(pkg))) {
          violations.push(`[dep] ${fromRel} imports unapproved package '${spec}'`);
        }
        if (!fromIsTest && fromSubSrc && moduleRule.leafFiles?.has(fromSubSrc) && pkg === 'react') {
          violations.push(`[leaf] ${fromRel} must remain framework-free (imports react)`);
        }
      }
    }
  }
  for (const comp of findImportCycles(relFiles, adj)) violations.push(`[cycle] circular import: ${comp.join(' -> ')} -> ${comp[0]}`);
  return { relFiles, goCount: checkGoBackend(rootDir, entry, violations) };
}

export function checkMonorepoArchitecture(rootDir = MONOREPO_ROOT, { ratchets = FILE_SIZE_RATCHETS } = {}) {
  const violations = [];
  const workspaces = discoverWorkspaces(rootDir);
  if (workspaces.length === 0) violations.push('[workspace] no workspaces discovered under packages/*, extensions/*, or modules/*');
  const rootLicensePath = join(rootDir, 'LICENSE');
  const rootLicense = existsSync(rootLicensePath) ? readFileSync(rootLicensePath) : null;
  if (!rootLicense) violations.push('[license] missing root LICENSE');
  const lockPath = join(rootDir, 'package-lock.json');
  const lockfile = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, 'utf8')) : null;
  checkMarkdownLinks(rootDir, 'README.md', violations);
  checkMarkdownLinks(rootDir, 'CONTRIBUTING.md', violations);
  for (const scriptFile of walkFiles(join(rootDir, 'scripts'))) {
    const rel = toPosix(relative(rootDir, scriptFile));
    const loc = countLoc(scriptFile);
    if (loc > MAX_ROOT_SCRIPT_LOC) violations.push(`[size] ${rel}: ${loc} LOC exceeds ${MAX_ROOT_SCRIPT_LOC} limit`);
  }
  const allTrackedRelFiles = new Set();
  let totalGoFiles = 0;
  for (const entry of workspaces) {
    checkWorkspaceMetadata(entry, { rootLicense, lockfile, violations });
    checkMarkdownLinks(rootDir, `${entry.relDir}/README.md`, violations);
    const { relFiles, goCount } = checkWorkspaceFiles(rootDir, entry, { ratchets, violations });
    for (const rel of relFiles) allTrackedRelFiles.add(rel);
    totalGoFiles += goCount;
  }
  for (const [ratchetRel, baseline] of Object.entries(ratchets)) {
    if (!allTrackedRelFiles.has(ratchetRel)) {
      violations.push(`[ratchet] missing grandfathered file ${ratchetRel} (remove from FILE_SIZE_RATCHETS)`);
    } else {
      const loc = countLoc(join(rootDir, ratchetRel));
      if (loc <= MAX_LOC) violations.push(`[ratchet] ${ratchetRel}: ${loc} <= ${MAX_LOC} LOC (remove from FILE_SIZE_RATCHETS)`);
      else if (loc > baseline) violations.push(`[size] ${ratchetRel}: ${loc} > ${baseline} LOC`);
    }
  }
  return { workspaces, totalFiles: allTrackedRelFiles.size, totalGoFiles, violations };
}
