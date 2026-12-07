import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SOURCE_EXTS = new Set(['.ts', '.tsx', '.mts', '.js', '.jsx', '.mjs']);
const RESOLVE_EXTS = ['.ts', '.tsx', '.mts', '.mjs', '.js', '.jsx'];
const MAX_LOC = 600;

/** Shrink-only baselines for legacy >600 LOC files; lower or delete as files shrink. */
const FILE_SIZE_RATCHETS = {
  'extensions/creators/public/background.js': 1300,
  'extensions/creators/src/dock/Dock.tsx': 946,
  'extensions/creators/src/dock/DockTrays.tsx': 1091,
  'extensions/creators/src/teleprompter/TeleprompterHeaderBar.tsx': 690,
  'extensions/creators/src/teleprompter/TeleprompterModal.tsx': 1619,
  'extensions/creators/src/teleprompter/TeleprompterStudioDeck.tsx': 700,
  'extensions/creators/src/teleprompter/TeleprompterViewport.tsx': 711,
  'extensions/creators/src/teleprompter/promptTranscript.ts': 908,
  'extensions/creators/tests/backgroundImport.test.mjs': 1121,
  'extensions/job-companion/ai-apply-helpers.js': 670,
  'extensions/job-companion/ai-apply-page.js': 1902,
  'extensions/job-companion/ai-apply.js': 1492,
  'extensions/job-companion/background-features.js': 1398,
  'extensions/job-companion/background-outbox.js': 632,
  'extensions/job-companion/background-surfaces.js': 641,
  'extensions/job-companion/background.js': 1795,
  'extensions/job-companion/companion-kit.js': 828,
  'extensions/job-companion/extract.js': 2911,
  'extensions/job-companion/fill.js': 2279,
  'extensions/job-companion/job-overlay.js': 893,
  'extensions/job-companion/popup-apply.js': 815,
  'extensions/job-companion/popup-format.js': 830,
  'extensions/job-companion/popup-insights.js': 1159,
  'extensions/job-companion/popup-track.js': 1319,
  'extensions/job-companion/popup.js': 1698,
  'extensions/job-companion/tests/aiApplyRunner.test.ts': 2475,
  'extensions/job-companion/tests/background.test.mjs': 1769,
  'extensions/job-companion/tests/browser/realChrome.e2e.mjs': 1834,
  'extensions/job-companion/tests/extract.test.mjs': 1156,
  'extensions/job-companion/tests/fill.test.mjs': 900,
  'extensions/job-companion/tests/popup.test.mjs': 1498,
  'extensions/job-companion/tests/sender-auth.test.mjs': 669,
  'packages/recording-tools/src/RecordingTools.test.tsx': 1026,
  'packages/recording-tools/src/RecordingTools.tsx': 1903,
  'packages/recording-tools/src/tools/RecordingDeckTabs.tsx': 693,
};

function toPosix(p) {
  return p.replaceAll('\\', '/');
}

function isTestFile(relPath) {
  return /\.test\.[^.]+$/.test(relPath) || /\.e2e\.[^.]+$/.test(relPath) || relPath.includes('/tests/');
}

function walkSources(dir) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkSources(full));
    else if (entry.isFile()) {
      const idx = entry.name.lastIndexOf('.');
      if (idx !== -1 && SOURCE_EXTS.has(entry.name.slice(idx))) results.push(full);
    }
  }
  return results.sort();
}

function stripCommentsPreserveLines(source) {
  let out = '';
  let i = 0;
  let state = 'code';
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    if (state === 'code') {
      if (ch === '/' && next === '/') { state = 'lineComment'; out += '  '; i += 2; continue; }
      if (ch === '/' && next === '*') { state = 'blockComment'; out += '  '; i += 2; continue; }
      if (ch === "'") state = 'single';
      else if (ch === '"') state = 'double';
      else if (ch === '`') state = 'template';
      out += ch; i += 1;
    } else if (state === 'lineComment') {
      if (ch === '\n') { state = 'code'; out += '\n'; } else out += ' ';
      i += 1;
    } else if (state === 'blockComment') {
      if (ch === '*' && next === '/') { state = 'code'; out += '  '; i += 2; }
      else { out += ch === '\n' ? '\n' : ' '; i += 1; }
    } else {
      out += ch;
      if (ch === '\\' && next) { out += next; i += 2; }
      else {
        if ((state === 'single' && ch === "'") || (state === 'double' && ch === '"') || (state === 'template' && ch === '`')) state = 'code';
        i += 1;
      }
    }
  }
  return out;
}

function extractSpecifiers(source) {
  const clean = stripCommentsPreserveLines(source);
  const specs = new Set();
  const staticRe = /(?:^|[\n;])\s*(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\bfrom\s+|)[\'"]([^\'"]+)[\'"]/g;
  const dynamicRe = /\bimport\s*\(\s*[\'"]([^\'"]+)[\'"]\s*\)/g;
  for (const re of [staticRe, dynamicRe]) {
    let match;
    while ((match = re.exec(clean)) !== null) specs.add(match[1]);
  }
  return [...specs];
}

function workspaceMemberOf(relPath) {
  const parts = relPath.split('/');
  if ((parts[0] === 'packages' || parts[0] === 'extensions') && parts.length >= 2) {
    return { kind: parts[0], name: parts[1], root: join(ROOT, parts[0], parts[1]) };
  }
  return null;
}

function resolveLocalImport(fromFile, spec, pkgRoot) {
  if (!spec.startsWith('./') && !spec.startsWith('../')) return null;
  const cleanSpec = spec.split('?')[0];
  const candidateBase = resolve(dirname(fromFile), cleanSpec);
  const normalizedPkg = resolve(pkgRoot);
  if (candidateBase !== normalizedPkg && !candidateBase.startsWith(`${normalizedPkg}/`)) {
    return { escapesPackage: true };
  }
  if (!SOURCE_EXTS.has(cleanSpec.slice(cleanSpec.lastIndexOf('.'))) && cleanSpec.includes('.') && statSafeIsFile(candidateBase)) {
    // Non-code asset like .css/.json
    return { nonSource: true };
  }
  const attempts = [candidateBase];
  if (candidateBase.endsWith('.js')) {
    const stem = candidateBase.slice(0, -3);
    for (const ext of ['.ts', '.tsx', '.js', '.jsx']) attempts.push(stem + ext);
  } else {
    for (const ext of RESOLVE_EXTS) attempts.push(candidateBase + ext);
    for (const ext of RESOLVE_EXTS) attempts.push(join(candidateBase, `index${ext}`));
  }
  for (const attempt of attempts) {
    if (statSafeIsFile(attempt)) return { path: attempt };
  }
  return { unresolved: true };
}

function statSafeIsFile(p) {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
}

function findSccs(nodes, adj) {
  let index = 0;
  const indices = new Map();
  const lowlink = new Map();
  const onStack = new Set();
  const stack = [];
  const sccs = [];

  function strongConnect(v) {
    indices.set(v, index);
    lowlink.set(v, index);
    index += 1;
    stack.push(v);
    onStack.add(v);
    for (const w of adj.get(v) ?? []) {
      if (!indices.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v), lowlink.get(w)));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v), indices.get(w)));
      }
    }
    if (lowlink.get(v) === indices.get(v)) {
      const comp = [];
      let w;
      do {
        w = stack.pop();
        onStack.delete(w);
        comp.push(w);
      } while (w !== v);
      if (comp.length > 1 || (adj.get(v) ?? []).includes(v)) sccs.push(comp.reverse());
    }
  }
  for (const v of nodes) if (!indices.has(v)) strongConnect(v);
  return sccs;
}

const files = [
  ...walkSources(join(ROOT, 'packages')),
  ...walkSources(join(ROOT, 'extensions')),
].sort();
const relByFull = new Map(files.map((f) => [f, toPosix(relative(ROOT, f))]));
const relFiles = [...relByFull.values()];
const adj = new Map(relFiles.map((rel) => [rel, []]));
const violations = [];

for (const file of files) {
  const fromRel = relByFull.get(file);
  const member = workspaceMemberOf(fromRel);
  if (!member) continue;
  const fromIsTest = isTestFile(fromRel);
  const content = readFileSync(file, 'utf8');
  const loc = content === '' ? 0 : content.trimEnd().split('\n').length;
  const cap = FILE_SIZE_RATCHETS[fromRel] ?? MAX_LOC;
  if (loc > cap) {
    violations.push(`[size] ${fromRel}: ${loc} LOC exceeds ${cap} limit`);
  }

  for (const spec of extractSpecifiers(content)) {
    if (spec.startsWith('./') || spec.startsWith('../')) {
      const resolved = resolveLocalImport(file, spec, member.root);
      if (resolved?.escapesPackage) {
        violations.push(`[boundary] ${fromRel} escapes its workspace directory (${member.kind}/${member.name}): '${spec}'`);
        continue;
      }
      if (resolved?.unresolved) {
        violations.push(`[resolve] ${fromRel}: unresolved local import '${spec}'`);
        continue;
      }
      if (resolved?.nonSource) continue;
      const targetRel = resolved?.path ? relByFull.get(resolved.path) : null;
      if (!targetRel) continue;
      adj.get(fromRel).push(targetRel);

      if (!fromIsTest && isTestFile(targetRel)) {
        violations.push(`[test-leak] ${fromRel} -> ${targetRel}`);
      }
      continue;
    }

    if (spec.startsWith('@/') || spec.startsWith('@erp/') || spec.startsWith('@job/') || spec.startsWith('@linearbits/web')) {
      violations.push(`[host-leak] ${fromRel} imports prohibited host module '${spec}'`);
      continue;
    }
    if (spec.startsWith('@linearbits/extension-')) {
      const importedExt = spec.replace('@linearbits/extension-', '').split('/')[0];
      if (member.kind === 'packages') {
        violations.push(`[boundary] shared package ${fromRel} must not import extension '${spec}'`);
      } else if (importedExt !== member.name) {
        violations.push(`[cross-ext] ${fromRel} imports peer extension '${spec}'`);
      }
    }
  }
}

const relSet = new Set(relFiles);
for (const [ratchetRel, baseline] of Object.entries(FILE_SIZE_RATCHETS)) {
  if (!relSet.has(ratchetRel)) {
    violations.push(`[ratchet] missing grandfathered file ${ratchetRel} (remove from FILE_SIZE_RATCHETS)`);
    continue;
  }
  const content = readFileSync(join(ROOT, ratchetRel), 'utf8');
  const loc = content === '' ? 0 : content.trimEnd().split('\n').length;
  if (loc <= MAX_LOC) {
    violations.push(`[ratchet] ${ratchetRel}: ${loc} <= ${MAX_LOC} LOC (remove from FILE_SIZE_RATCHETS)`);
  } else if (loc > baseline) {
    violations.push(`[size] ${ratchetRel}: ${loc} > ${baseline} LOC`);
  }
}

for (const comp of findSccs(relFiles, adj)) {
  violations.push(`[cycle] circular import: ${comp.join(' -> ')} -> ${comp[0]}`);
}

if (violations.length) {
  console.error(`linear-extensions architecture violations (${violations.length}):`);
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}

console.log(
  `linear-extensions architecture check passed (${relFiles.length} files, 0 boundary violations, 0 cycles, ${Object.keys(FILE_SIZE_RATCHETS).length} legacy >600 LOC ratchets).`,
);
