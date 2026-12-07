import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { validateModule } from '@linearbits/sdk';
import { checkMonorepoArchitecture, findImportCycles } from '../scripts/lib/arch-checks.mjs';
import { escapeHtml, renderHubHtml } from '../scripts/lib/preview-html.mjs';
import { MONOREPO_ROOT, discoverWorkspaces } from '../scripts/lib/workspaces.mjs';

test('discoverWorkspaces finds all 7 workspaces in deterministic order', () => {
  const workspaces = discoverWorkspaces(MONOREPO_ROOT);
  assert.deepEqual(
    workspaces.map((w) => w.relDir),
    [
      'packages/recording-tools',
      'extensions/creators',
      'extensions/job-companion',
      'extensions/leetcode',
      'modules/animation-hub',
      'modules/course-workbench',
      'modules/study-journal',
    ],
  );
  for (const ws of workspaces) {
    assert.match(ws.version, /^\d+\.\d+\.\d+$/);
  }
});

test('renderHubHtml escapes untrusted text and links workspace pages', () => {
  assert.equal(escapeHtml('<script>"&"</script>'), '&lt;script&gt;&quot;&amp;&quot;&lt;/script&gt;');
  const html = renderHubHtml(
    [
      {
        slug: 'study-journal',
        kindLabel: 'Platform Module',
        relDir: 'modules/study-journal',
        packageName: '@linearbits/ext-study-journal',
        version: '1.0.1',
        description: 'Notes & <Invariants>',
        homepage: 'https://github.com/LinearBits/linear-extensions',
        packed: true,
      },
    ],
    new Map([['study-journal', { hasBackend: true }]]),
  );
  assert.match(html, /Notes &amp; &lt;Invariants&gt;/);
  assert.match(html, /href="\.\/study-journal\/index\.html"/);
  assert.match(html, /Go backend/);
});

test('findImportCycles detects directed cycles and ignores acyclic graphs', () => {
  assert.deepEqual(
    findImportCycles(['a', 'b', 'c'], new Map([['a', ['b']], ['b', ['c']], ['c', []]])),
    [],
  );
  assert.equal(
    findImportCycles(['a', 'b'], new Map([['a', ['b']], ['b', ['a']]])).length,
    1,
  );
});

test('checkMonorepoArchitecture passes cleanly on linear-extensions root', () => {
  const result = checkMonorepoArchitecture(MONOREPO_ROOT);
  assert.equal(result.workspaces.length, 7);
  assert.deepEqual(result.violations, []);
});

test('compiled platform modules satisfy the @linearbits/sdk runtime contract', async () => {
  for (const slug of ['study-journal', 'course-workbench']) {
    const mod = await import(
      pathToFileURL(join(MONOREPO_ROOT, 'modules', slug, 'dist', 'module.js')).href
    );
    const loaded = mod.default;
    assert.ok(loaded, `missing default export in modules/${slug}`);
    assert.deepEqual(validateModule(loaded), { ok: true, errors: [] }, `modules/${slug}`);
    assert.equal(loaded.id, slug);
  }
});

test('checkMonorepoArchitecture catches license, metadata, boundary, host-leak, and cycle violations', () => {
  const fixture = mkdtempSync(join(tmpdir(), 'linear-extensions-arch-'));
  try {
    writeFileSync(join(fixture, 'LICENSE'), 'AGPL-3.0-or-later\n');
    const modA = join(fixture, 'modules', 'study-journal');
    mkdirSync(join(modA, 'src'), { recursive: true });
    mkdirSync(join(modA, 'dev-packs'), { recursive: true });
    writeFileSync(
      join(modA, 'package.json'),
      JSON.stringify({
        name: '@linearbits/wrong-name',
        version: '1.0.0',
        license: 'MIT',
        linearbits: { kind: 'lib', pack: false },
        repository: { type: 'git', url: 'https://example.com', directory: 'bad' },
        devDependencies: { '@linearbits/sdk': 'file:dev-packs/sdk.tgz' },
      }),
    );
    writeFileSync(join(modA, 'README.md'), 'See [missing](NO_SUCH_FILE.md).\n');
    writeFileSync(join(modA, 'src', 'module.ts'), "import './a.js';\nexport default { id: 'other' };\n");
    writeFileSync(
      join(modA, 'src', 'a.ts'),
      "import './b.js';\nimport '@linearbits/ext-course-workbench';\nimport '@/shell/bad';\n",
    );
    writeFileSync(join(modA, 'src', 'b.ts'), "import './a.js';\n");

    const { violations } = checkMonorepoArchitecture(fixture, { ratchets: {} });
    assert.ok(violations.some((v) => v.includes('[license]')), 'expected license violation');
    assert.ok(violations.some((v) => v.includes('[metadata]')), 'expected metadata violation');
    assert.ok(violations.some((v) => v.includes('[deps]')), 'expected local file dep violation');
    assert.ok(violations.some((v) => v.includes('[layout]')), 'expected local dev-packs violation');
    assert.ok(violations.some((v) => v.includes('[docs]')), 'expected broken doc link violation');
    assert.ok(violations.some((v) => v.includes('[cross-module]')), 'expected cross-module violation');
    assert.ok(violations.some((v) => v.includes('[host-leak]')), 'expected host-leak violation');
    assert.ok(violations.some((v) => v.includes('[cycle]')), 'expected circular import violation');
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});

test('checkMonorepoArchitecture leaves root README links intact', () => {
  const readme = readFileSync(join(MONOREPO_ROOT, 'README.md'), 'utf8');
  assert.match(readme, /modules\/study-journal/);
  assert.match(readme, /modules\/course-workbench/);
  assert.match(readme, /modules\/animation-hub/);
});
