import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DISPLAY_META } from './workspaces.mjs';

export function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function collectWorkspaceSurface(entry) {
  const readmePath = join(entry.dir, 'README.md');
  const readme = existsSync(readmePath) ? readFileSync(readmePath, 'utf8') : '';
  const manifestPath = join(entry.dir, 'src', 'module.ts');
  const manifest = existsSync(manifestPath) ? readFileSync(manifestPath, 'utf8') : '';
  const chromeManifestPath = join(entry.dir, 'manifest.json');
  const chromeManifest = existsSync(chromeManifestPath)
    ? JSON.parse(readFileSync(chromeManifestPath, 'utf8'))
    : null;
  const hasBackend = existsSync(join(entry.dir, 'backend', 'go.mod'));
  return { readme, manifest, chromeManifest, hasBackend };
}

const STYLES = `
  :root {
    color-scheme: light dark;
    --bg: #f8fafc;
    --surface: #ffffff;
    --border: #e2e8f0;
    --text: #0f172a;
    --muted: #475569;
    --accent: #2563eb;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #0b1120;
      --surface: #111827;
      --border: #1e293b;
      --text: #f8fafc;
      --muted: #94a3b8;
      --accent: #60a5fa;
    }
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    background: var(--bg);
    color: var(--text);
    line-height: 1.5;
  }
  main { max-width: 1120px; margin: 0 auto; padding: 2.5rem 1.25rem 4rem; }
  header { margin-bottom: 2rem; }
  header h1 { margin: 0 0 0.5rem; font-size: clamp(1.75rem, 3vw, 2.35rem); letter-spacing: -0.02em; }
  header p { margin: 0; color: var(--muted); max-width: 76ch; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 1.25rem; }
  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 1.25rem;
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }
  .card-head { display: flex; justify-content: space-between; align-items: baseline; gap: 0.75rem; flex-wrap: wrap; }
  .card-head h2 { margin: 0; font-size: 1.12rem; }
  .card-head h2 a { color: inherit; text-decoration: none; }
  .card-head h2 a:hover { color: var(--accent); }
  .meta { font-size: 0.78rem; color: var(--muted); }
  .pkg { margin: 0; font-size: 0.82rem; color: var(--muted); }
  .desc { margin: 0; font-size: 0.92rem; flex: 1; }
  .pills { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .pill {
    font-size: 0.76rem;
    padding: 0.22rem 0.55rem;
    border-radius: 999px;
    border: 1px solid var(--border);
    color: var(--text);
    text-decoration: none;
  }
  .pill:hover { border-color: var(--accent); color: var(--accent); }
  .card-foot {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    padding-top: 0.45rem;
    border-top: 1px solid var(--border);
    font-size: 0.88rem;
  }
  .primary { color: var(--accent); font-weight: 600; text-decoration: none; }
  .secondary { color: var(--muted); text-decoration: none; }
  .section {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 1.25rem;
    margin-bottom: 1.25rem;
  }
  .section h2 { margin: 0 0 0.75rem; font-size: 1.05rem; }
  table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
  th, td { text-align: left; padding: 0.45rem 0.6rem; border-bottom: 1px solid var(--border); }
  pre { overflow-x: auto; padding: 0.9rem; border-radius: 10px; border: 1px solid var(--border); font-size: 0.82rem; }
  .nav { display: flex; flex-wrap: wrap; gap: 0.45rem; margin-bottom: 1.5rem; }
`;

export function renderHubHtml(workspaces, surfaces) {
  const cards = workspaces
    .map((entry) => {
      const meta = DISPLAY_META[entry.slug] ?? { title: entry.slug, surface: entry.kindLabel };
      const surface = surfaces.get(entry.slug) ?? { hasBackend: false };
      const badges = [
        entry.kindLabel,
        entry.packed ? 'tarball' : 'workspace-only',
        ...(surface.hasBackend ? ['Go backend'] : []),
      ];
      return `      <article class="card">
        <div class="card-head">
          <h2><a href="./${encodeURIComponent(entry.slug)}/index.html">${escapeHtml(meta.title)}</a></h2>
          <span class="meta">v${escapeHtml(entry.version)} · ${escapeHtml(entry.relDir)}</span>
        </div>
        <p class="pkg"><code>${escapeHtml(entry.packageName)}</code></p>
        <p class="desc">${escapeHtml(entry.description || meta.surface)}</p>
        <div class="pills">
          ${badges.map((b) => `<span class="pill">${escapeHtml(b)}</span>`).join('\n          ')}
        </div>
        <div class="card-foot">
          <a class="primary" href="./${encodeURIComponent(entry.slug)}/index.html">Inspect Surface →</a>
          <a class="secondary" href="${escapeHtml(entry.homepage)}" target="_blank" rel="noreferrer">README ↗</a>
        </div>
      </article>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>LinearBits Extensions — Preview Hub</title>
  <style>${STYLES}</style>
</head>
<body>
  <main>
    <header>
      <h1>LinearBits Extensions — Preview Hub</h1>
      <p>Browser extensions, shared recording tools, and platform SDK modules in <code>linear-extensions</code> (${workspaces.length} workspaces).</p>
    </header>
    <section class="grid">
${cards}
    </section>
  </main>
</body>
</html>
`;
}

export function renderWorkspacePageHtml(entry, surface, allWorkspaces) {
  const meta = DISPLAY_META[entry.slug] ?? { title: entry.slug, surface: entry.kindLabel };
  const navLinks = allWorkspaces
    .map(
      (other) =>
        `<a class="pill" href="../${encodeURIComponent(other.slug)}/index.html">${escapeHtml(DISPLAY_META[other.slug]?.title ?? other.slug)}</a>`,
    )
    .join('\n      ');
  const exportRows = Object.entries(entry.exports ?? {})
    .map(([subpath, target]) => {
      const targetStr = typeof target === 'string' ? target : JSON.stringify(target);
      return `        <tr><td><code>${escapeHtml(subpath)}</code></td><td><code>${escapeHtml(targetStr)}</code></td></tr>`;
    })
    .join('\n');
  const peerRows = Object.entries(entry.peerDependencies ?? {})
    .map(
      ([dep, range]) =>
        `        <tr><td><code>${escapeHtml(dep)}</code></td><td><code>${escapeHtml(range)}</code></td></tr>`,
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(meta.title)} (${escapeHtml(entry.packageName)}) — LinearBits Extensions</title>
  <style>${STYLES}</style>
</head>
<body>
  <main>
    <nav class="nav" aria-label="Workspace navigation">
      <a class="pill" href="../index.html">← All Extensions</a>
      ${navLinks}
    </nav>
    <header>
      <h1>${escapeHtml(meta.title)}</h1>
      <p><code>${escapeHtml(entry.packageName)}</code> · v${escapeHtml(entry.version)} · ${escapeHtml(entry.license || 'AGPL-3.0-or-later')} · ${escapeHtml(meta.surface)}</p>
      <p style="margin-top: 0.5rem;">${escapeHtml(entry.description)}</p>
    </header>
    <section class="section" id="exports">
      <h2>Package Exports (${Object.keys(entry.exports ?? {}).length})</h2>
      ${
        exportRows
          ? `<table><thead><tr><th>Subpath</th><th>Target</th></tr></thead><tbody>\n${exportRows}\n</tbody></table>`
          : '<p class="meta">Packaged as a standalone browser extension without npm subpath exports.</p>'
      }
    </section>
    <section class="section" id="peers">
      <h2>Peer Dependencies</h2>
      ${
        peerRows
          ? `<table><thead><tr><th>Package</th><th>Range</th></tr></thead><tbody>\n${peerRows}\n</tbody></table>`
          : '<p class="meta">Zero peer dependencies.</p>'
      }
    </section>
    <section class="section" id="readme">
      <h2>README</h2>
      <pre><code>${escapeHtml(surface.readme)}</code></pre>
    </section>
  </main>
</body>
</html>
`;
}
