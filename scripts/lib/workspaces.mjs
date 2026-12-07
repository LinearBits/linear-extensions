import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MONOREPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export const WORKSPACE_GROUPS = [
  { kind: 'packages', label: 'Shared Library', role: 'Shared library' },
  { kind: 'extensions', label: 'Browser Extension', role: 'Browser extension' },
  { kind: 'modules', label: 'Platform Module', role: 'Platform module' },
];

export const DISPLAY_META = {
  'recording-tools': {
    title: 'Recording Tools',
    surface: 'React overlay + remote control protocol',
  },
  creators: {
    title: 'LinearBits Creators',
    surface: 'Chrome MV3 extension (dock, teleprompter, screen capture)',
  },
  'job-companion': {
    title: 'Job Companion',
    surface: 'Chrome MV3 extension (autofill, extraction, AI Apply)',
  },
  leetcode: {
    title: 'LeetCode Memory Rooms',
    surface: 'Chrome MV3 extension (pattern cues & room links)',
  },
  'animation-hub': {
    title: 'Animation Hub',
    surface: 'Authoring studio module (@linearbits/sdk + @linear-anim/runtime)',
  },
  'course-workbench': {
    title: 'Course Workbench',
    surface: 'Platform module (calculators, flashcards, glossary, cheatsheet)',
  },
  'study-journal': {
    title: 'Study Journal',
    surface: 'Full-stack platform module (TS UI + Go /api/ext/study-journal)',
  },
};

export const PACKED_SLUGS = new Set([
  'recording-tools',
  'creators',
  'job-companion',
  'study-journal',
  'course-workbench',
  'animation-hub',
]);

/**
 * Discovers every workspace under `packages/*`, `extensions/*`, and `modules/*`.
 */
export function discoverWorkspaces(rootDir = MONOREPO_ROOT) {
  const results = [];
  for (const group of WORKSPACE_GROUPS) {
    const groupDir = join(rootDir, group.kind);
    if (!existsSync(groupDir)) continue;
    const slugs = readdirSync(groupDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !entry.name.startsWith('_'))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b, 'en'));

    for (const slug of slugs) {
      const dir = join(groupDir, slug);
      const pkgPath = join(dir, 'package.json');
      if (!existsSync(pkgPath)) continue;
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
      const relDir = `${group.kind}/${slug}`;
      results.push({
        kind: group.kind,
        kindLabel: group.label,
        slug,
        dir,
        relDir,
        packageName: pkg.name,
        version: pkg.version,
        license: pkg.license ?? '',
        description: pkg.description ?? '',
        homepage:
          pkg.homepage ??
          `https://github.com/LinearBits/linear-extensions/tree/main/${relDir}#readme`,
        exports: pkg.exports ?? {},
        dependencies: pkg.dependencies ?? {},
        peerDependencies: pkg.peerDependencies ?? {},
        hasBuild: Boolean(pkg.scripts?.build),
        packed: PACKED_SLUGS.has(slug),
        pkg,
      });
    }
  }
  return results;
}
