import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, it, expect } from 'vitest';
import { extractLeetCodeSlug, matchPatternRoom, PATTERN_ROOMS } from './patternMatcher';

describe('LeetCode Extension Pattern Matcher', () => {
  it('extracts slug from various LeetCode problem URLs', () => {
    expect(extractLeetCodeSlug('/problems/two-sum/')).toBe('two-sum');
    expect(extractLeetCodeSlug('/problems/two-sum?envType=daily-question')).toBe('two-sum');
    expect(extractLeetCodeSlug('/problems/two-sum#description')).toBe('two-sum');
    expect(extractLeetCodeSlug('/problems/Two-Sum/')).toBe('two-sum');
    expect(matchPatternRoom(extractLeetCodeSlug('/problems/two-sum?envType=daily-question')).linearBitsSlug).toBe(
      'two-pointers'
    );
    expect(extractLeetCodeSlug('/problems/two-sum-ii-input-array-is-sorted/description/')).toBe(
      'two-sum-ii-input-array-is-sorted'
    );
    expect(extractLeetCodeSlug('/problems/minimum-window-substring/editorial/')).toBe(
      'minimum-window-substring'
    );
    expect(extractLeetCodeSlug('/explore/featured/')).toBeNull();
    expect(extractLeetCodeSlug('/discuss/problems/minimum-window-substring/')).toBeNull();
  });

  it('matches known problem slugs to correct LinearBits rooms', () => {
    const twoSum = matchPatternRoom('two-sum-ii-input-array-is-sorted');
    expect(twoSum.pattern).toBe('Two Pointers');
    expect(twoSum.character).toBe('Ness');
    expect(twoSum.linearBitsSlug).toBe('two-pointers');

    const sliding = matchPatternRoom('minimum-window-substring');
    expect(sliding.pattern).toBe('Sliding Window');
    expect(sliding.character).toBe('Aria');

    const mono = matchPatternRoom('daily-temperatures');
    expect(mono.pattern).toBe('Monotonic Stack');
    expect(mono.character).toBe('Kael');

    const islands = matchPatternRoom('number-of-islands');
    expect(islands.pattern).toContain('Graph Traversal');
  });

  it('provides heuristic fallback for unmapped problems based on keywords', () => {
    const treeCustom = matchPatternRoom('custom-binary-tree-height');
    expect(treeCustom.linearBitsSlug).toBe('binary-tree');

    const windowCustom = matchPatternRoom('longest-k-distinct-window');
    expect(windowCustom.linearBitsSlug).toBe('sliding-window');

    const fallback = matchPatternRoom('some-unknown-problem');
    expect(fallback.pattern).toBe('Two Pointers');

    const protoSlug = matchPatternRoom('constructor');
    expect(protoSlug.pattern).toBe('Two Pointers');
  });
});

describe('LeetCode Extension manifest and room links', () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const manifest = JSON.parse(read('./manifest.json'));
  const content = read('./content.js');
  const onboardingRooms = [
    'two-pointers',
    'sliding-window',
    'bfs',
    'hash-map',
    'binary-search',
    'dp',
  ];

  it('is on the page before LeetCode navigates into a problem in-app', () => {
    // LeetCode opens a problem from its list with pushState, which never injects a
    // content script; matching only /problems/* left the drawer missing until a reload.
    const [script] = manifest.content_scripts;
    expect(script.js).toEqual(['roomCatalog.js', 'roomOverlay.js', 'content.js']);
    expect(script.matches).toContain('*://leetcode.com/*');
    expect(script.matches.every((match: string) => !match.includes('/problems/'))).toBe(true);
  });

  it('asks for no permission it does not use', () => {
    expect(content).not.toMatch(/chrome\.(storage|runtime|tabs)/);
    expect(manifest.permissions ?? []).toEqual([]);
    expect(manifest.host_permissions ?? []).toEqual([]);
  });

  it('links each room to a room the guided walk can open', () => {
    expect(onboardingRooms.length).toBeGreaterThan(0);
    expect(content).not.toContain('start?problem=');
    for (const { roomUrl } of Object.values(PATTERN_ROOMS)) {
      const url = new URL(roomUrl);
      expect(url.pathname).toBe('/start');
      expect(url.searchParams.get('ref')).toBe('leetcode_ext');
      const room = url.searchParams.get('pattern');
      if (room) expect(onboardingRooms).toContain(room);
    }
  });

  it('ships the room matcher with the fork origin in the archive', () => {
    const directory = mkdtempSync(join(tmpdir(), 'leetcode-pack-test-'));
    try {
      const archive = join(directory, 'fork.zip');
      const origin = 'https://learn.example.org:8443';
      execFileSync(process.execPath, ['pack.mjs'], {
        cwd: new URL('./', import.meta.url),
        env: { ...process.env, LEETCODE_LEARN_ORIGIN: origin, LEETCODE_PACKAGE_OUT: archive },
      });
      const packed = (file: string) => execFileSync('unzip', ['-p', archive, file], { encoding: 'utf8' });
      expect(JSON.parse(packed('manifest.json')).content_scripts[0].js).toEqual(['roomCatalog.js', 'roomOverlay.js', 'content.js']);
      expect(packed('roomOverlay.js')).toBe(read('./roomOverlay.js'));
      const sandbox = { URLSearchParams, LinearBitsRoomCatalog: {} as { matchPatternRoom: typeof matchPatternRoom } };
      runInNewContext(packed('roomCatalog.js'), sandbox);
      expect(sandbox.LinearBitsRoomCatalog.matchPatternRoom('two-sum').roomUrl).toBe(
        `${origin}/start?pattern=two-pointers&ref=leetcode_ext#room`,
      );
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('coalesces MutationObserver traffic and skips unrelated DOM mutations', () => {
    const contentJs = readFileSync(new URL('./content.js', import.meta.url), 'utf8');
    const overlayJs = readFileSync(new URL('./roomOverlay.js', import.meta.url), 'utf8');
    const catalogJs = readFileSync(new URL('./roomCatalog.js', import.meta.url), 'utf8');

    let observerCallback: (() => void) | null = null;
    let rafCalls = 0;
    const queuedFrames: Array<{ id: number; fn: () => void }> = [];
    const canceledFrames = new Set<number>();
    const documentListeners = new Map<string, number>();
    let innerHtmlWrites = 0;

    const elements = new Map<string, { textContent: string }>();
    const shadow = {
      activeElement: null,
      _html: '',
      get innerHTML() {
        return this._html;
      },
      set innerHTML(val: string) {
        this._html = val;
        innerHtmlWrites += 1;
      },
      getElementById(id: string) {
        if (!elements.has(id)) elements.set(id, { textContent: '' });
        return elements.get(id);
      },
    };
    const host = {
      id: '',
      isConnected: false,
      style: { display: '' },
      attachShadow: () => shadow,
    };
    const body = {
      appendChild: (el: typeof host) => {
        el.isConnected = true;
      },
    };
    const windowObj = {
      location: {
        pathname: '/problems/two-sum/description/',
        href: 'https://leetcode.com/problems/two-sum/description/',
      },
      addEventListener: () => {},
    };
    const documentObj = {
      readyState: 'complete',
      body,
      getElementById: (id: string) => (host.isConnected && id === host.id ? host : null),
      createElement: () => host,
      addEventListener: (event: string) => {
        documentListeners.set(event, (documentListeners.get(event) ?? 0) + 1);
      },
    };

    class MockMutationObserver {
      constructor(cb: () => void) {
        observerCallback = cb;
      }
      observe() {}
    }

    const sandbox: Record<string, unknown> = {
      URLSearchParams,
      LinearBitsRoomCatalog: {},
      window: windowObj,
      document: documentObj,
      MutationObserver: MockMutationObserver,
      requestAnimationFrame: (fn: () => void) => {
        rafCalls += 1;
        const id = rafCalls;
        queuedFrames.push({ id, fn });
        return id;
      },
      cancelAnimationFrame: (id: number) => {
        canceledFrames.add(id);
      },
      setTimeout,
      clearTimeout,
    };
    sandbox.globalThis = sandbox;

    runInNewContext(catalogJs, sandbox);
    runInNewContext(overlayJs, sandbox);
    runInNewContext(contentJs, sandbox);

    expect(innerHtmlWrites).toBe(1);
    expect(elements.get('lb-room-title')?.textContent).toBe('Two Pointers Hall');
    expect(documentListeners.get('keydown')).toBe(1);
    expect(observerCallback).not.toBeNull();

    // Unrelated DOM mutations (e.g. editor keystrokes) must not schedule syncs or re-render.
    for (let i = 0; i < 50; i += 1) observerCallback!();
    expect(rafCalls).toBe(0);
    expect(innerHtmlWrites).toBe(1);

    // Navigating to another pattern coalesces bursty mutations into one animation frame.
    windowObj.location.pathname = '/problems/daily-temperatures/description/';
    windowObj.location.href = 'https://leetcode.com/problems/daily-temperatures/description/';
    for (let i = 0; i < 10; i += 1) observerCallback!();
    expect(rafCalls).toBe(1);

    const frame = queuedFrames.shift()!;
    if (!canceledFrames.has(frame.id)) frame.fn();
    expect(innerHtmlWrites).toBe(1);
    expect(elements.get('lb-room-title')?.textContent).toBe('The Foundry of Ordered Staves');
    expect(documentListeners.get('keydown')).toBe(1);
  });
});
