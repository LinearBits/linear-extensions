import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  ChevronDown,
  Camera,
  ChevronsLeft,
  ChevronsRight,
  Clapperboard,
  Ellipsis,
  ExternalLink,
  Flag,
  LayoutTemplate,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Minus,
  MonitorPlay,
  Play,
  Plus,
  Redo2,
  Save,
  RotateCcw,
  ScrollText,
  Settings,
  Star,
  Trash2,
  Undo2,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  HIGHLIGHT_COLORS,
  HIGHLIGHT_COLOR_NAMES,
  STAMP_PRESETS,
  type RecordingTool,
  type RecordingToolsCommand,
  type RecordingToolsSnapshot,
} from '@linearbits/recording-tools';
import {
  ARROW_STYLES,
  BLUR_STYLES,
  BOARDS,
  CALLOUT_SIZES,
  CALLOUT_THEMES,
  DOCK_EDGES,
  GRIDS,
  GROUPS,
  HIGHLIGHT_BLENDS,
  LETTERBOX_RATIOS,
  LOUPE_FACTORS,
  PAGE_FILTERS,
  RECORDING_SIZES,
  SAFE_FRAMES,
  TOOLS,
  TOOL_ICONS,
  VANISH_DURATIONS,
  groupOf,
  toolForKey,
  type GroupId,
  type RecordingSize,
} from './catalog';
import { dispatchPrompterKey, pictureInPictureWindow } from '../prompterKeys';
import type { PinFailure } from './PinnedPrompter';
import { useCaptureLink, type DockTarget } from './useCaptureLink';
import { useDockWindow } from './useDockWindow';
import { useDockMicrophone } from './useDockMicrophone';

// The teleprompter is heavy; it loads on first use (and is warmed right after the dock opens).
const loadPinnedPrompter = () => import('./PinnedPrompter');
const PinnedPrompter = lazy(loadPinnedPrompter);
const pinningSupported = () => 'documentPictureInPicture' in window;

type MenuId = GroupId | 'color' | 'stage' | 'prompter' | 'layout' | 'more' | 'retakes';
type Send = (command: RecordingToolsCommand) => void;

export interface RetakeMarker {
  id: number;
  time: string;
  type: 'retake' | 'good';
  label: string;
}

const RETAKES_KEY = 'linearbits.dock.retakes';
function readSavedRetakes(): RetakeMarker[] {
  try {
    const raw = sessionStorage.getItem(RETAKES_KEY);
    const items: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(items)
      ? items
          .filter(
            (item): item is RetakeMarker =>
              item &&
              Number.isFinite(item.id) &&
              typeof item.time === 'string' &&
              typeof item.label === 'string' &&
              ['retake', 'good'].includes(item.type),
          )
          .slice(0, 500)
      : [];
  } catch {
    return [];
  }
}

function saveRetakes(items: RetakeMarker[]) {
  try {
    sessionStorage.setItem(RETAKES_KEY, JSON.stringify(items));
  } catch {
    // Ignore
  }
}

const GROUP_TOOLS_KEY = 'linearbits.dock.groupTools';
const SLIM_KEY = 'linearbits.dock.slim';

/** Annotations: what Clear (C) removes — marks, blurs, the spotlight and a zoom. */
function hasAnnotations(snapshot: RecordingToolsSnapshot | null): boolean {
  return Boolean(
    snapshot &&
    (snapshot.marks > 0 || snapshot.spotlight || typeof snapshot.zoomScale === 'number'),
  );
}

/** Anything at all on the page: what Clear everything (⇧C) undoes, saved scenes aside. */
function hasPageEffects(snapshot: RecordingToolsSnapshot | null): boolean {
  if (!snapshot) return false;
  return (
    hasAnnotations(snapshot) ||
    (snapshot.boardMode ?? 'off') !== 'off' ||
    (snapshot.gridMode ?? 'off') !== 'off' ||
    (snapshot.safeFrame ?? 'off') !== 'off' ||
    (snapshot.pageFilter ?? 'none') !== 'none' ||
    Boolean(snapshot.zappedCount) ||
    Boolean(snapshot.autoRedactedCount) ||
    [
      snapshot.lowerThird,
      snapshot.watermark,
      snapshot.complexityBadge,
      snapshot.letterbox,
      snapshot.agendaCard,
      snapshot.timerVisible,
      snapshot.readingGuide,
      snapshot.crosshair,
      snapshot.clickRipple,
      snapshot.cursorHalo,
      snapshot.keystrokeHud,
      snapshot.cometTrail,
      snapshot.designMode,
      snapshot.freezeAnimations,
      snapshot.scrollLock,
      snapshot.autoScroll,
    ].some(Boolean)
  );
}

function readSlim(): boolean {
  try {
    return localStorage.getItem(SLIM_KEY) === 'true';
  } catch {
    return false;
  }
}
const PROMPTER_MENU_KEYS: Partial<Record<string, string>> = {
  '-': '-',
  '=': '=',
  ArrowUp: 'ArrowUp',
  ArrowDown: 'ArrowDown',
  '[': '[',
  ']': ']',
  b: 'b',
  B: 'b',
  r: 'r',
  R: 'r',
};
const WIDTHS = [
  [4, 'Fine'],
  [10, 'Medium'],
  [18, 'Bold'],
] as const;
const STYLES = [
  ['solid', 'Solid'],
  ['dashed', 'Dashed'],
  ['glow', 'Glow'],
] as const;

function readGroupTools(): Record<GroupId, RecordingTool> {
  const fallback = Object.fromEntries(GROUPS.map((group) => [group.id, group.tools[0]])) as Record<
    GroupId,
    RecordingTool
  >;
  try {
    const saved = JSON.parse(localStorage.getItem(GROUP_TOOLS_KEY) || '{}') as Record<
      string,
      string
    >;
    for (const group of GROUPS) {
      const tool = saved[group.id] as RecordingTool | undefined;
      if (tool && group.tools.includes(tool)) fallback[group.id] = tool;
    }
  } catch {
    // Storage is unavailable; use each group's first tool.
  }
  return fallback;
}

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="dock-kbd">{children}</kbd>;
}

function IconButton({
  icon: Icon,
  label,
  shortcut,
  active = false,
  disabled = false,
  expanded,
  className = '',
  onClick,
  children,
}: {
  icon: LucideIcon;
  label: string;
  shortcut?: string;
  active?: boolean;
  disabled?: boolean;
  expanded?: boolean;
  className?: string;
  onClick: () => void;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`dock-btn ${active ? 'is-active' : ''} ${className}`}
      aria-label={label}
      aria-pressed={expanded === undefined ? active : undefined}
      aria-expanded={expanded}
      aria-keyshortcuts={shortcut}
      title={shortcut ? `${label} (${shortcut})` : label}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon size={18} strokeWidth={2} aria-hidden="true" />
      {children}
    </button>
  );
}

function SplitButton({
  icon,
  label,
  shortcut,
  active,
  open,
  disabled,
  onMain,
  onMenu,
}: {
  icon: LucideIcon;
  label: string;
  shortcut?: string;
  active: boolean;
  open: boolean;
  disabled?: boolean;
  onMain: () => void;
  onMenu: () => void;
}) {
  return (
    <span className={`dock-split ${open ? 'is-open' : ''}`}>
      <IconButton
        icon={icon}
        label={label}
        {...(shortcut ? { shortcut } : {})}
        active={active}
        disabled={Boolean(disabled)}
        onClick={onMain}
      />
      <button
        type="button"
        className="dock-caret"
        aria-label={`${label} options`}
        aria-expanded={open}
        title={`${label} options`}
        disabled={disabled}
        onClick={onMenu}
      >
        <ChevronDown size={12} strokeWidth={2.5} aria-hidden="true" />
      </button>
    </span>
  );
}

function Section({
  title,
  children,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <section className={`dock-section ${wide ? 'is-wide' : ''}`} aria-label={title}>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function Chip({
  active = false,
  onClick,
  children,
  title,
  disabled = false,
}: {
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
  title?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`dock-chip ${active ? 'is-active' : ''}`}
      aria-pressed={active}
      title={title}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function ToolGrid({
  tools,
  current,
  onPick,
}: {
  tools: RecordingTool[];
  current: RecordingTool | undefined;
  onPick: (tool: RecordingTool) => void;
}) {
  return (
    <div className="dock-tool-grid" role="group" aria-label="Tools">
      {tools.map((id) => {
        const tool = TOOLS[id];
        const Icon = TOOL_ICONS[id];
        return (
          <button
            key={id}
            type="button"
            className={`dock-tool ${current === id ? 'is-active' : ''}`}
            aria-pressed={current === id}
            title={tool.hint}
            onClick={() => onPick(id)}
          >
            <Icon size={17} aria-hidden="true" />
            <span>{tool.label}</span>
            {tool.key ? <Kbd>{tool.key}</Kbd> : null}
          </button>
        );
      })}
    </div>
  );
}

function Palette({
  snapshot,
  send,
  compact = false,
}: {
  snapshot: RecordingToolsSnapshot | null;
  send: Send;
  compact?: boolean;
}) {
  const isCustomColor = Boolean(
    snapshot?.color &&
    !HIGHLIGHT_COLORS.includes(snapshot.color as (typeof HIGHLIGHT_COLORS)[number]),
  );

  return (
    <>
      <div className="dock-swatches" role="group" aria-label="Colour">
        {HIGHLIGHT_COLORS.map((hex, index) => (
          <button
            key={hex}
            type="button"
            className={`dock-swatch ${snapshot?.color === hex ? 'is-active' : ''}`}
            style={{ '--swatch': hex } as CSSProperties}
            aria-label={HIGHLIGHT_COLOR_NAMES[index]}
            aria-pressed={snapshot?.color === hex}
            title={`${HIGHLIGHT_COLOR_NAMES[index]} (${index + 1})`}
            onClick={() => send({ type: 'color', color: hex })}
          />
        ))}
        <label
          className={`dock-swatch dock-swatch-custom ${isCustomColor ? 'is-active' : ''}`}
          style={{ '--swatch': snapshot?.color || '#34d399' } as CSSProperties}
          title={`Custom Hex Color (${snapshot?.color || '#34d399'})`}
        >
          <input
            type="color"
            value={
              snapshot?.color && /^#[0-9a-fA-F]{6}$/i.test(snapshot.color)
                ? snapshot.color
                : '#34d399'
            }
            className="dock-color-picker-input"
            onChange={(e) => send({ type: 'custom-color', color: e.target.value })}
          />
          <span className="dock-custom-plus">+</span>
        </label>
      </div>
      {compact ? null : (
        <div className="dock-row">
          <div className="dock-chips" role="group" aria-label="Stroke width">
            {WIDTHS.map(([width, label]) => (
              <Chip
                key={width}
                active={snapshot?.strokeWidth === width}
                onClick={() => send({ type: 'stroke-width', width })}
              >
                <span
                  className="dock-stroke"
                  style={{ height: Math.max(2, width / 3) }}
                  aria-hidden="true"
                />
                {label}
              </Chip>
            ))}
          </div>
          <div className="dock-chips" role="group" aria-label="Stroke style">
            {STYLES.map(([style, label]) => (
              <Chip
                key={style}
                active={snapshot?.strokeStyle === style}
                onClick={() => send({ type: 'stroke-style', style })}
              >
                {label}
              </Chip>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function Toggle({
  on,
  label,
  onClick,
  title,
}: {
  on: boolean | undefined;
  label: string;
  onClick: () => void;
  title?: string;
}) {
  return (
    <Chip active={Boolean(on)} onClick={onClick} {...(title ? { title } : {})}>
      <span className={`dock-led ${on ? 'is-on' : ''}`} aria-hidden="true" />
      {label}
    </Chip>
  );
}

function TargetChip({
  connected,
  target,
  onFocus,
  onOpenSite,
}: {
  connected: boolean;
  target: DockTarget | null;
  onFocus: () => void;
  onOpenSite: () => void;
}) {
  if (!connected)
    return (
      <span className="dock-target is-idle" role="status">
        <span className="dock-dot" aria-hidden="true" />
        <span className="dock-target-text">Connecting…</span>
      </span>
    );
  if (!target)
    return (
      <button
        type="button"
        className="dock-target is-missing"
        onClick={onOpenSite}
        title="Open a LinearBits page to record"
      >
        <span className="dock-dot" aria-hidden="true" />
        <span className="dock-target-text">
          <b>Open LinearBits</b>
          <small>No page linked</small>
        </span>
      </button>
    );
  return (
    <button
      type="button"
      className="dock-target is-linked"
      onClick={onFocus}
      title={`Drawing on “${target.title}”. Click to show that page.`}
    >
      <span className="dock-dot" aria-hidden="true" />
      <span className="dock-target-text">
        <b>{target.host}</b>
        <small>{target.path === '/' ? target.title : target.path}</small>
      </span>
    </button>
  );
}

function OBSGuide() {
  return (
    <ol className="dock-steps">
      <li>
        In OBS add <b>macOS Screen Capture</b> → Method <b>Window Capture</b>, and pick the
        LinearBits page window.
      </li>
      <li>The dock and prompter are separate windows, so the recording never shows them.</li>
      <li>
        <b>Display Capture</b> records the whole screen, controls included. Use Window Capture.
      </li>
    </ol>
  );
}

interface LayoutInfo {
  viewport: { width: number; height: number };
  scale: number;
  cropTop: number;
  fitted: boolean;
  clean: boolean;
  reservedBelow: number;
}

export function Dock() {
  const [notice, setNotice] = useState('');
  const [noticeHint, setNoticeHint] = useState(false);
  const noticeTimer = useRef(0);
  /** A problem by default; `hint` for a next step to take, shown calmly. */
  const flash = useCallback((message: string, hint = false) => {
    setNotice(message);
    setNoticeHint(hint);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 6000);
  }, []);
  const link = useCaptureLink(flash);
  const { snapshot, target, connected, prompterOpen, cleanWindow, studio, send, action, tell } =
    link;
  // Chrome keeps one window above every app; by default the prompter gets it (Picture-in-Picture).
  const [pinned, setPinned] = useState(false);
  const [onTop, setOnTop] = useState(true);
  const prompterShown = prompterOpen || pinned;
  // Slim: the dock folds to link status, the current tool, undo, clear and the prompter.
  const [slim, setSlim] = useState(readSlim);
  const lastTool = useRef<RecordingTool>('highlight');
  const toggleSlim = useCallback(() => {
    setMenu(null);
    setSlim((value) => {
      try {
        localStorage.setItem(SLIM_KEY, String(!value));
      } catch {
        // Remembering the fold is a convenience only.
      }
      return !value;
    });
  }, []);
  const [menu, setMenu] = useState<MenuId | null>(null);
  const [groupTools, setGroupTools] = useState(readGroupTools);
  const [darkness, setDarkness] = useState(68);
  const [callout, setCallout] = useState('Key invariant');
  const [size, setSize] = useState<RecordingSize>('fit');
  const [cleanDefault, setCleanDefault] = useState(true);
  const [layoutInfo, setLayoutInfo] = useState<LayoutInfo | null>(null);
  const [arranging, setArranging] = useState(false);
  const [pillMode, setPillMode] = useState(false);
  const [dockEdge, setDockEdge] = useState('bottom-center');
  const [retakes, setRetakes] = useState<RetakeMarker[]>(readSavedRetakes);
  const [removedRetakes, setRemovedRetakes] = useState<RetakeMarker[] | null>(null);
  const [lowerThirdTitle, setLowerThirdTitle] = useState('Presenter Name');
  const [lowerThirdSubtitle, setLowerThirdSubtitle] = useState('Senior Systems Engineer');
  const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL · DRAFT');
  const mic = useDockMicrophone(flash);
  const shellRef = useRef<HTMLDivElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const menuOpener = useRef<HTMLElement | null>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const linked = connected && Boolean(target);
  const tool = snapshot?.tool;

  const { direction, placeAt, collapsedSize } = useDockWindow(
    shellRef,
    mainRef,
    menu !== null,
    (rect) => {
      void action('make-room', { rect, position: dockEdge });
    },
  );

  useEffect(() => {
    void chrome.storage.local
      .get(['captureRecordingSize', 'captureCleanDefault', 'captureDockEdge'])
      .then((saved) => {
        if (RECORDING_SIZES.some(([id]) => id === saved.captureRecordingSize))
          setSize(saved.captureRecordingSize as RecordingSize);
        if (typeof saved.captureCleanDefault === 'boolean')
          setCleanDefault(saved.captureCleanDefault);
        if (typeof saved.captureDockEdge === 'string') setDockEdge(saved.captureDockEdge);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (snapshot?.lowerThirdTitle) setLowerThirdTitle(snapshot.lowerThirdTitle);
    if (snapshot?.lowerThirdSubtitle) setLowerThirdSubtitle(snapshot.lowerThirdSubtitle);
    if (snapshot?.watermarkText) setWatermarkText(snapshot.watermarkText);
  }, [snapshot?.lowerThirdTitle, snapshot?.lowerThirdSubtitle, snapshot?.watermarkText]);

  useEffect(() => {
    document.title = target ? `LinearBits dock · ${target.host}` : 'LinearBits dock';
  }, [target]);

  const select = useCallback(
    (next: RecordingTool) => {
      if (next !== 'pointer') lastTool.current = next;
      send({ type: 'select', tool: next });
      const group = groupOf(next);
      if (group) {
        setGroupTools((current) => {
          const updated = { ...current, [group]: next };
          try {
            localStorage.setItem(GROUP_TOOLS_KEY, JSON.stringify(updated));
          } catch {
            // Remembering the last tool is a convenience only.
          }
          return updated;
        });
      }
    },
    [send],
  );

  // Remember a tool picked anywhere (page keys, the site prompter) as its group's default.
  useEffect(() => {
    const group = groupOf(tool);
    if (!group || !tool) return;
    if (tool !== 'pointer') lastTool.current = tool;
    setGroupTools((current) => {
      if (current[group] === tool) return current;
      const updated = { ...current, [group]: tool };
      try {
        localStorage.setItem(GROUP_TOOLS_KEY, JSON.stringify(updated));
      } catch {
        // Remembering the last tool is a convenience only.
      }
      return updated;
    });
  }, [tool]);

  const pickAndClose = useCallback(
    (next: RecordingTool) => {
      select(next);
      setMenu(null);
    },
    [select],
  );

  // Who drove the last interaction. Dock buttons never take focus from a mouse click, so after
  // a click Space still reaches the prompter instead of re-pressing the button; a button
  // reached with Tab keeps Space and Enter for itself.
  const keyboardDriven = useRef(false);
  useEffect(() => {
    const onPointer = () => {
      keyboardDriven.current = false;
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Tab' || event.key.startsWith('Arrow')) keyboardDriven.current = true;
    };
    // Capture phase, before Chrome's own mousedown focus: clicking a control keeps focus put.
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('button') && !target.closest('input, select, textarea'))
        event.preventDefault();
    };
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('mousedown', onMouseDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, []);

  const toggleMenu = useCallback((id: MenuId) => {
    menuOpener.current =
      keyboardDriven.current && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setMenu((current) => (current === id ? null : id));
  }, []);

  // Keyboard users land in the menu that opened, and return to its button when it closes.
  useEffect(() => {
    if (menu) {
      if (!menuOpener.current) return;
      trayRef.current
        ?.querySelector<HTMLElement>('.dock-tray-body button:not(:disabled), .dock-tray-body input')
        ?.focus({ preventScroll: true });
      return;
    }
    if (menuOpener.current?.isConnected) menuOpener.current.focus({ preventScroll: true });
    menuOpener.current = null;
  }, [menu]);
  const prompterKey = useCallback(
    (key: string) => {
      if (pinned) dispatchPrompterKey(key, [pictureInPictureWindow()]);
      else void action('prompter-key', { key });
    },
    [action, pinned],
  );
  const openPrompter = useCallback(() => {
    if (onTop && pinningSupported()) {
      if (prompterOpen) void action('close-prompter');
      setPinned(true);
    } else void action('open-prompter');
  }, [action, onTop, prompterOpen]);
  const closePrompter = useCallback(() => {
    if (pinned) setPinned(false);
    else void action('close-prompter');
  }, [action, pinned]);
  const onPinFailed = useCallback(
    (reason: PinFailure) => {
      setPinned(false);
      void action('open-prompter');
      if (reason === 'blocked')
        flash('Chrome kept the prompter in its own window. Press Space here to pin it on top.');
    },
    [action, flash],
  );

  // Chrome pins a window on top only from a click or key in this window, so a shortcut or the
  // site asking for the prompter brings the dock forward to ask for that key.
  useEffect(() => {
    const ask = (at: unknown) => {
      if (typeof at !== 'number' || Date.now() - at > 15_000) return;
      void chrome.storage.session?.remove('capturePinAsk').catch(() => {});
      (document.activeElement as HTMLElement | null)?.blur?.();
      setMenu('prompter');
      flash('Press Space to open the prompter on top of every app.', true);
    };
    void chrome.storage.session
      ?.get('capturePinAsk')
      .then((saved) => ask(saved.capturePinAsk))
      .catch(() => {});
    const onChange = (changes: ChromeStorageChanges, area: string) => {
      if (area === 'session' && changes.capturePinAsk) ask(changes.capturePinAsk.newValue);
    };
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange);
  }, [flash]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadPinnedPrompter().catch(() => {}), 600);
    void chrome.storage.local
      .get('capturePrompterOnTop')
      .then((saved) => setOnTop(saved.capturePrompterOnTop !== false))
      .catch(() => {});
    return () => window.clearTimeout(timer);
  }, []);

  // The service worker routes the global prompter shortcuts here while the prompter is pinned.
  useEffect(() => {
    tell({ prompterPinned: pinned });
    if (!pinned) return;
    const onMessage = (message: unknown) => {
      const data = message as { type?: unknown; key?: unknown };
      if (data?.type === 'capture-prompter-key' && typeof data.key === 'string')
        dispatchPrompterKey(data.key, [pictureInPictureWindow()]);
      else if (data?.type === 'capture-prompter-unpin') setPinned(false);
    };
    chrome.runtime.onMessage.addListener(onMessage);
    return () => chrome.runtime.onMessage.removeListener(onMessage);
  }, [pinned, tell]);

  const arrange = useCallback(async () => {
    setArranging(true);
    try {
      const result = await action('arrange', { size, clean: cleanDefault, dock: collapsedSize() });
      if (result.ok) {
        const dockRect = result.dock as {
          left: number;
          top: number;
          width: number;
          height: number;
        };
        placeAt(dockRect, result.workArea as typeof dockRect | undefined);
        setLayoutInfo({
          viewport: result.viewport as LayoutInfo['viewport'],
          scale: Number(result.scale) || 1,
          cropTop: Number(result.cropTop) || 0,
          fitted: result.fitted !== false,
          clean: result.clean === true,
          reservedBelow: Number(result.reservedBelow) || 0,
        });
      }
    } finally {
      setArranging(false);
    }
  }, [action, cleanDefault, collapsedSize, placeAt, size]);

  const addRetake = useCallback(
    (type: 'retake' | 'good') => {
      const now = new Date();
      const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
      const item: RetakeMarker = {
        id: Date.now(),
        time,
        type,
        label: type === 'retake' ? `Retake at ${time}` : `Good take at ${time}`,
      };
      setRetakes((prev) => {
        const updated = [{ ...item, id: Math.max(item.id, (prev[0]?.id ?? 0) + 1) }, ...prev].slice(
          0,
          500,
        );
        saveRetakes(updated);
        return updated;
      });
      flash(
        type === 'retake' ? `🚩 Marked retake at ${time}` : `⭐ Marked good take at ${time}`,
        true,
      );
    },
    [flash],
  );

  const copyChapters = useCallback(async () => {
    if (retakes.length === 0) return;
    const text = retakes
      .slice()
      .reverse()
      .map((r) => `${r.time} ${r.type === 'good' ? '⭐' : '🚩'} ${r.label}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      flash('Copied marker timestamps to clipboard', true);
    } catch {
      flash('Clipboard unavailable. Focus the dock and try again.');
    }
  }, [retakes, flash]);

  const copyCsv = useCallback(async () => {
    if (retakes.length === 0) return;
    const header = 'Time,Type,Label\n';
    const cell = (text: string) => `"${text.replaceAll('"', '""')}"`;
    const rows = [...retakes]
      .reverse()
      .map((r) => [r.time, r.type, r.label].map(cell).join(','))
      .join('\n');
    try {
      await navigator.clipboard.writeText(header + rows);
      flash('Copied markers as CSV to clipboard', true);
    } catch {
      flash('Clipboard unavailable. Focus the dock and try again.');
    }
  }, [retakes, flash]);

  const clearRetakes = useCallback(() => {
    setRemovedRetakes(retakes);
    setRetakes([]);
    saveRetakes([]);
    flash('Cleared retake markers. Use Undo removal to restore them.', true);
  }, [flash, retakes]);

  const handleSnapEdge = useCallback(
    async (position: 'bottom-center' | 'top-center' | 'left' | 'right') => {
      setDockEdge(position);
      await action('snap-edge', { position, dock: collapsedSize() });
    },
    [action, collapsedSize],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest('input, textarea, select, [contenteditable="true"]')
      ) {
        if (event.key === 'Escape') target.blur();
        return;
      }
      const key = event.key;
      // A control reached with the keyboard keeps Space and Enter for itself.
      const keyboardFocus =
        keyboardDriven.current &&
        target instanceof HTMLElement &&
        Boolean(target.closest('button, a, [role="button"]'));
      if (keyboardFocus && (key === ' ' || key === 'Enter')) return;
      if ((event.metaKey || event.ctrlKey) && key.toLowerCase() === 'z') {
        event.preventDefault();
        send({ type: event.shiftKey ? 'redo' : 'undo' });
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if (key === '`') {
        event.preventDefault();
        toggleSlim();
        return;
      }
      if (key === 'Escape') {
        event.preventDefault();
        if (menu) setMenu(null);
        else select('pointer');
        return;
      }
      if (key === ' ') {
        event.preventDefault();
        if (prompterShown) prompterKey(' ');
        else openPrompter();
        return;
      }
      // With the Prompter menu open, its advertised keys drive the prompter.
      const prompterControl = menu === 'prompter' ? PROMPTER_MENU_KEYS[key] : undefined;
      if (prompterControl) {
        event.preventDefault();
        prompterKey(prompterControl);
        return;
      }
      if (/^[1-8]$/.test(key)) {
        send({ type: 'color', color: HIGHLIGHT_COLORS[Number(key) - 1]! });
        return;
      }
      const lower = key.toLowerCase();
      if (lower === 'r') {
        event.preventDefault();
        if (event.shiftKey) {
          addRetake('good');
          if (prompterShown) prompterKey('g');
        } else {
          addRetake('retake');
          if (prompterShown) prompterKey('r');
        }
        return;
      }
      const quick: Partial<Record<string, RecordingToolsCommand>> = {
        c: { type: 'clear' },
        u: { type: 'undo' },
        y: { type: 'redo' },
        '0': { type: 'reset-zoom' },
      };
      const command =
        lower === 'c' && event.shiftKey ? ({ type: 'reset-all' } as const) : quick[lower];
      if (command) {
        event.preventDefault();
        send(command);
        return;
      }
      const next = toolForKey(key);
      if (next) {
        event.preventDefault();
        select(next);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [addRetake, menu, openPrompter, prompterKey, prompterShown, select, send, toggleSlim]);

  const groupTray = (id: GroupId) => {
    const group = GROUPS.find((entry) => entry.id === id)!;
    return (
      <>
        <Section title="Tools" wide>
          <ToolGrid tools={group.tools} current={tool} onPick={pickAndClose} />
        </Section>
        {id === 'mark' ? (
          <>
            <Section title="Ink">
              <Palette snapshot={snapshot} send={send} />
            </Section>
            <Section title="Vanishing ink duration">
              <div className="dock-chips">
                {VANISH_DURATIONS.map(([sec, label]) => (
                  <Chip
                    key={sec}
                    active={(snapshot?.vanishDuration ?? 3) === sec}
                    onClick={() => send({ type: 'vanish-duration', duration: sec })}
                  >
                    {label}
                  </Chip>
                ))}
              </div>
            </Section>
            <Section title="Highlight blend mode">
              <div className="dock-chips">
                {HIGHLIGHT_BLENDS.map(([mode, label]) => (
                  <Chip
                    key={mode}
                    active={(snapshot?.highlightBlend ?? 'multiply') === mode}
                    onClick={() => send({ type: 'highlight-blend', mode })}
                  >
                    {label}
                  </Chip>
                ))}
              </div>
            </Section>
          </>
        ) : null}
        {id === 'shape' ? (
          <>
            <Section title="Arrow style">
              <div className="dock-chips">
                {ARROW_STYLES.map(([style, label]) => (
                  <Chip
                    key={style}
                    active={(snapshot?.arrowStyle ?? 'straight') === style}
                    onClick={() => send({ type: 'arrow-style', style })}
                  >
                    {label}
                  </Chip>
                ))}
              </div>
            </Section>
            <Section title="Stamp">
              <div className="dock-stamps" role="group" aria-label="Stamps">
                {STAMP_PRESETS.map((stamp) => (
                  <button
                    key={stamp}
                    type="button"
                    className={`dock-stamp ${snapshot?.activeStamp === stamp ? 'is-active' : ''}`}
                    aria-label={`Stamp ${stamp}`}
                    aria-pressed={snapshot?.activeStamp === stamp}
                    onClick={() => {
                      send({ type: 'stamp-char', stamp });
                      pickAndClose('stamp');
                    }}
                  >
                    {stamp}
                  </button>
                ))}
              </div>
            </Section>
            <Section title="Callout text">
              <form
                className="dock-inline-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  send({ type: 'text-prompt', text: callout.slice(0, 200) });
                  pickAndClose('text');
                }}
              >
                <input
                  value={callout}
                  maxLength={200}
                  aria-label="Callout text"
                  onChange={(event) => setCallout(event.target.value)}
                />
                <button type="submit" className="dock-chip">
                  Place
                </button>
              </form>
              <div className="dock-row" style={{ marginTop: 6 }}>
                <div className="dock-chips" role="group" aria-label="Callout size">
                  {CALLOUT_SIZES.map(([sz, label]) => (
                    <Chip
                      key={sz}
                      active={(snapshot?.calloutSize ?? 'standard') === sz}
                      onClick={() => send({ type: 'callout-style', size: sz })}
                    >
                      {label}
                    </Chip>
                  ))}
                </div>
                <div className="dock-chips" role="group" aria-label="Callout theme">
                  {CALLOUT_THEMES.map(([th, label]) => (
                    <Chip
                      key={th}
                      active={(snapshot?.calloutTheme ?? 'dark') === th}
                      onClick={() => send({ type: 'callout-style', theme: th })}
                    >
                      {label}
                    </Chip>
                  ))}
                </div>
              </div>
              <Palette snapshot={snapshot} send={send} compact />
            </Section>
          </>
        ) : null}
        {id === 'focus' ? (
          <>
            <Section title="Zoom">
              <div className="dock-chips">
                {([1.5, 2, 3] as const).map((scale) => (
                  <Chip
                    key={scale}
                    active={snapshot?.zoomScale === scale}
                    onClick={() => send({ type: 'zoom-preset', scale })}
                  >
                    {scale}×
                  </Chip>
                ))}
                <Chip onClick={() => send({ type: 'reset-zoom' })} title="Reset zoom (0)">
                  Reset
                </Chip>
              </div>
            </Section>
            <Section title="Magnifier loupe zoom">
              <div className="dock-chips">
                {LOUPE_FACTORS.map(([factor, label]) => (
                  <Chip
                    key={factor}
                    active={(snapshot?.loupeFactor ?? 2.5) === factor}
                    onClick={() => send({ type: 'loupe-config', factor })}
                  >
                    {label}
                  </Chip>
                ))}
              </div>
            </Section>
            <Section title="Spotlight">
              <div className="dock-chips">
                {(
                  [
                    ['rounded', 'Rounded'],
                    ['rect', 'Square'],
                    ['circle', 'Circle'],
                  ] as const
                ).map(([shape, label]) => (
                  <Chip
                    key={shape}
                    active={snapshot?.spotlightShape === shape}
                    onClick={() => send({ type: 'spotlight-shape', shape })}
                  >
                    {label}
                  </Chip>
                ))}
                <Toggle
                  on={snapshot?.spotlightPulse}
                  label="Pulse animation"
                  title="Subtle rhythmic breathing pulse to draw viewer focus"
                  onClick={() => send({ type: 'toggle-spotlight-pulse' })}
                />
              </div>
              <label className="dock-range">
                <span>Dim {darkness}%</span>
                <input
                  type="range"
                  min={20}
                  max={95}
                  step={5}
                  value={darkness}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    setDarkness(value);
                    send({ type: 'spotlight-darkness', darkness: value });
                  }}
                />
              </label>
            </Section>
            <Section title="Guides">
              <div className="dock-chips">
                <Toggle
                  on={snapshot?.readingGuide}
                  label="Reading guide"
                  onClick={() => send({ type: 'toggle-reading-guide' })}
                />
                <Toggle
                  on={snapshot?.crosshair}
                  label="Crosshair"
                  onClick={() => send({ type: 'toggle-crosshair' })}
                />
              </div>
            </Section>
          </>
        ) : null}
        {id === 'privacy' ? (
          <>
            <Section title="Blur style">
              <div className="dock-chips">
                {BLUR_STYLES.map(([style, label]) => (
                  <Chip
                    key={style}
                    active={(snapshot?.blurStyle ?? 'gaussian') === style}
                    onClick={() => send({ type: 'blur-style', style })}
                  >
                    {label}
                  </Chip>
                ))}
              </div>
            </Section>
            <Section title="Hide private details">
              <div className="dock-chips">
                <Chip
                  onClick={() => send({ type: 'auto-redact-secrets' })}
                  title="Blur emails, keys and tokens on the page"
                >
                  Blur secrets
                  {snapshot?.autoRedactedCount ? ` · ${snapshot.autoRedactedCount}` : ''}
                </Chip>
                <Chip
                  onClick={() => send({ type: 'restore-zapped' })}
                  disabled={!snapshot?.zappedCount}
                  title="Bring back elements hidden with the zapper"
                >
                  Restore hidden{snapshot?.zappedCount ? ` · ${snapshot.zappedCount}` : ''}
                </Chip>
              </div>
            </Section>
            <Section title="Page">
              <div className="dock-chips">
                <Toggle
                  on={snapshot?.freezeAnimations}
                  label="Freeze motion"
                  onClick={() => send({ type: 'toggle-freeze-animations' })}
                />
                <Toggle
                  on={snapshot?.scrollLock}
                  label="Lock scroll"
                  onClick={() => send({ type: 'toggle-scroll-lock' })}
                />
                <Toggle
                  on={snapshot?.autoScroll}
                  label="Auto-scroll"
                  onClick={() => send({ type: 'toggle-auto-scroll' })}
                />
                <Toggle
                  on={snapshot?.designMode}
                  label="Edit text"
                  title="Type over page text for a take; Clear everything restores it"
                  onClick={() => send({ type: 'toggle-design-mode' })}
                />
              </div>
              <div className="dock-chips" role="group" aria-label="Page filter">
                {PAGE_FILTERS.map(([filter, label]) => (
                  <Chip
                    key={filter}
                    active={(snapshot?.pageFilter ?? 'none') === filter}
                    onClick={() => send({ type: 'page-filter', filter })}
                  >
                    {label}
                  </Chip>
                ))}
              </div>
            </Section>
          </>
        ) : null}
      </>
    );
  };

  const trays: Record<MenuId, () => ReactNode> = {
    mark: () => groupTray('mark'),
    shape: () => groupTray('shape'),
    focus: () => groupTray('focus'),
    privacy: () => groupTray('privacy'),
    color: () => (
      <Section title="Colour and stroke" wide>
        <Palette snapshot={snapshot} send={send} />
      </Section>
    ),
    stage: () => (
      <>
        <Section title="Board">
          <div className="dock-chips">
            {BOARDS.map(([board, label]) => (
              <Chip
                key={board}
                active={(snapshot?.boardMode ?? 'off') === board}
                onClick={() => send({ type: 'board-mode', board })}
              >
                {label}
              </Chip>
            ))}
          </div>
        </Section>
        <Section title="Framing & Aspect Ratio">
          <div className="dock-chips" role="group" aria-label="Grid">
            {GRIDS.map(([grid, label]) => (
              <Chip
                key={grid}
                active={(snapshot?.gridMode ?? 'off') === grid}
                onClick={() => send({ type: 'grid-mode', grid })}
              >
                {grid === 'off' ? 'No grid' : label}
              </Chip>
            ))}
          </div>
          <div className="dock-chips" role="group" aria-label="Safe frame">
            {SAFE_FRAMES.map((frame) => (
              <Chip
                key={frame}
                active={(snapshot?.safeFrame ?? 'off') === frame}
                onClick={() => send({ type: 'safe-frame', frame })}
              >
                {frame === 'off' ? 'No frame' : frame}
              </Chip>
            ))}
          </div>
          <div className="dock-chips" role="group" aria-label="Letterbox ratio">
            <Toggle
              on={snapshot?.letterbox}
              label="Letterbox"
              onClick={() => send({ type: 'toggle-letterbox' })}
            />
            {LETTERBOX_RATIOS.map(([r, label]) => (
              <Chip
                key={r}
                active={(snapshot?.letterboxRatio ?? '16-9') === r}
                onClick={() => send({ type: 'letterbox-ratio', ratio: r })}
              >
                {label}
              </Chip>
            ))}
          </div>
        </Section>
        <Section title="Cursor">
          <div className="dock-chips">
            <Toggle
              on={snapshot?.cursorHalo}
              label="Halo"
              onClick={() => send({ type: 'toggle-cursor-halo' })}
            />
            <Toggle
              on={snapshot?.clickRipple}
              label="Click ripple"
              onClick={() => send({ type: 'toggle-click-ripple' })}
            />
            <Toggle
              on={snapshot?.keystrokeHud}
              label="Show keys"
              onClick={() => send({ type: 'toggle-keystroke-hud' })}
            />
            <Toggle
              on={snapshot?.cometTrail}
              label="Trail"
              onClick={() => send({ type: 'toggle-comet-trail' })}
            />
          </div>
        </Section>
        <Section title="Overlays & Broadcast">
          <div className="dock-chips">
            <Toggle
              on={snapshot?.lowerThird}
              label="Lower third"
              onClick={() => send({ type: 'toggle-lower-third' })}
            />
            <Toggle
              on={snapshot?.watermark}
              label="Watermark"
              onClick={() => send({ type: 'toggle-watermark' })}
            />
            <Toggle
              on={snapshot?.complexityBadge}
              label="Big-O badge"
              onClick={() => send({ type: 'toggle-complexity-badge' })}
            />
            <Toggle
              on={snapshot?.agendaCard}
              label="Agenda"
              onClick={() => send({ type: 'toggle-agenda-card' })}
            />
            <Chip
              onClick={() => send({ type: 'trigger-count-in', seconds: 3 })}
              title="Trigger visual 3-2-1 countdown overlay with border flash"
            >
              ⏱️ 3-2-1 Count-in
            </Chip>
          </div>
          <form
            className="dock-inline-form"
            style={{ marginTop: 8 }}
            onSubmit={(e) => {
              e.preventDefault();
              send({
                type: 'set-lower-third',
                title: lowerThirdTitle,
                subtitle: lowerThirdSubtitle,
              });
            }}
          >
            <input
              type="text"
              placeholder="Lower third title"
              value={lowerThirdTitle}
              onChange={(e) => setLowerThirdTitle(e.target.value)}
              style={{ width: 110 }}
            />
            <input
              type="text"
              placeholder="Subtitle"
              value={lowerThirdSubtitle}
              onChange={(e) => setLowerThirdSubtitle(e.target.value)}
              style={{ width: 130 }}
            />
            <button type="submit" className="dock-chip">
              Apply
            </button>
          </form>
          <form
            className="dock-inline-form"
            style={{ marginTop: 6 }}
            onSubmit={(e) => {
              e.preventDefault();
              send({ type: 'set-watermark', text: watermarkText });
            }}
          >
            <input
              type="text"
              placeholder="Watermark text"
              value={watermarkText}
              onChange={(e) => setWatermarkText(e.target.value)}
              style={{ width: 180 }}
            />
            <button type="submit" className="dock-chip">
              Apply
            </button>
          </form>
        </Section>
        <Section title="Timer">
          <div className="dock-chips">
            <Toggle
              on={snapshot?.timerVisible}
              label="Show"
              onClick={() => send({ type: 'timer-action', action: 'toggle' })}
            />
            <Chip
              onClick={() =>
                send({ type: 'timer-action', action: snapshot?.timerRunning ? 'pause' : 'start' })
              }
            >
              {snapshot?.timerRunning ? 'Pause' : 'Start'}
            </Chip>
            <Chip onClick={() => send({ type: 'timer-action', action: 'reset' })}>Reset</Chip>
            {([60, 300, 900] as const).map((seconds) => (
              <Chip
                key={seconds}
                onClick={() => send({ type: 'timer-action', action: 'preset', seconds })}
              >
                {seconds / 60} min
              </Chip>
            ))}
            <Chip onClick={() => send({ type: 'timer-action', action: 'preset', seconds: 0 })}>
              Stopwatch
            </Chip>
          </div>
        </Section>
        <Section title="Scenes & Snapshots">
          <div className="dock-chips">
            {[0, 1, 2, 3, 4].map((slot) => (
              <span key={slot} className="dock-scene">
                <Chip
                  onClick={() => send({ type: 'load-scene', slot })}
                  disabled={!snapshot?.savedSlots?.includes(slot)}
                  title={`Recall scene ${slot + 1}`}
                >
                  Scene {slot + 1}
                </Chip>
                <button
                  type="button"
                  className="dock-mini"
                  aria-label={`Save marks as scene ${slot + 1}`}
                  title={`Save marks as scene ${slot + 1}`}
                  onClick={() => send({ type: 'save-scene', slot })}
                >
                  <Save size={12} aria-hidden="true" />
                </button>
              </span>
            ))}
            <Chip
              onClick={() => send({ type: 'request-snapshot' })}
              title="Export rasterized canvas PNG snapshot"
            >
              <Camera size={13} aria-hidden="true" /> Snapshot PNG
            </Chip>
            <Chip onClick={() => send({ type: 'export-svg' })} title="Download the marks as an SVG">
              Export SVG
            </Chip>
          </div>
        </Section>
      </>
    ),
    prompter: () =>
      prompterShown ? (
        <>
          <Section title="Playback" wide>
            <div className="dock-transport">
              <IconButton
                icon={Play}
                label="Play or pause"
                shortcut="Space"
                onClick={() => prompterKey(' ')}
              >
                <span>Play / pause</span>
              </IconButton>
              <IconButton
                icon={Minus}
                label="Slower"
                shortcut="-"
                onClick={() => prompterKey('-')}
              />
              <IconButton
                icon={Plus}
                label="Faster"
                shortcut="="
                onClick={() => prompterKey('=')}
              />
              <span className="dock-sep" aria-hidden="true" />
              <IconButton
                icon={ArrowUp}
                label="Previous line"
                shortcut="↑"
                onClick={() => prompterKey('ArrowUp')}
              />
              <IconButton
                icon={ArrowDown}
                label="Next line"
                shortcut="↓"
                onClick={() => prompterKey('ArrowDown')}
              />
              <IconButton
                icon={ChevronsLeft}
                label="Previous chapter"
                shortcut="["
                onClick={() => prompterKey('[')}
              />
              <IconButton
                icon={ChevronsRight}
                label="Next chapter"
                shortcut="]"
                onClick={() => prompterKey(']')}
              />
              <span className="dock-sep" aria-hidden="true" />
              <IconButton
                icon={Bookmark}
                label="Bookmark line"
                shortcut="B"
                onClick={() => prompterKey('b')}
              />
              <IconButton
                icon={Flag}
                label="Mark retake"
                shortcut="R"
                onClick={() => {
                  addRetake('retake');
                  prompterKey('r');
                }}
              />
              <IconButton
                icon={Star}
                label="Mark good take"
                shortcut="⇧R"
                onClick={() => {
                  addRetake('good');
                  prompterKey('g');
                }}
              />
            </div>
          </Section>
          <Section title="Window & Pacing">
            <div className="dock-chips">
              <Chip
                onClick={() => prompterKey('text-only')}
                title="Hide the prompter's own controls so the strip shows more script (the dock keeps playback)"
              >
                Text only
              </Chip>
              <Chip
                onClick={() =>
                  pinned ? pictureInPictureWindow()?.focus() : void action('open-prompter')
                }
              >
                Show prompter
              </Chip>
              {!pinned && onTop && pinningSupported() ? (
                <Chip onClick={openPrompter} title="Move the prompter above every app">
                  Pin on top
                </Chip>
              ) : null}
              <Chip onClick={closePrompter}>Close prompter</Chip>
            </div>
            <div className="dock-chips" style={{ marginTop: 8 }}>
              <Chip onClick={() => prompterKey('_')} title="Decrease prompter font size (-)">
                A- Font
              </Chip>
              <Chip onClick={() => prompterKey('+')} title="Increase prompter font size (+)">
                A+ Font
              </Chip>
              <Chip
                onClick={() => prompterKey('m')}
                title="Horizontal mirror flip for beam-splitter glass (M)"
              >
                Mirror X
              </Chip>
              <Chip onClick={() => toggleMenu('retakes')} title="View session retake markers">
                <Flag size={12} aria-hidden="true" /> Markers ({retakes.length})
              </Chip>
            </div>
            <p className="dock-note">
              {pinned
                ? 'Pinned above every app: drag it under your camera once and Chrome keeps it there.'
                : 'Space plays from anywhere in the dock. Turn on Keep on top to pin it above every app.'}
            </p>
          </Section>
        </>
      ) : (
        <Section title="Teleprompter" wide>
          <p className="dock-note">
            Floats your script above every app, from the first click. Drag it under the camera once
            and Chrome keeps it there; recordings of the page never include it.
          </p>
          <div className="dock-chips">
            <button type="button" className="dock-primary" onClick={openPrompter}>
              <ScrollText size={15} aria-hidden="true" /> Open prompter
            </button>
            {studio ? <Chip onClick={() => void action('open-studio')}>Script studio</Chip> : null}
            <Toggle
              on={onTop}
              label="Keep on top"
              title="Pin the prompter above every app (Chrome allows one such window)"
              onClick={() => {
                setOnTop((value) => {
                  void chrome.storage.local.set({ capturePrompterOnTop: !value }).catch(() => {});
                  return !value;
                });
              }}
            />
          </div>
        </Section>
      ),
    layout: () => (
      <>
        <Section title="Dock position edge" wide>
          <p className="dock-note">
            Snap the dock to any display edge to prevent blocking UI elements.
          </p>
          <div className="dock-chips">
            {DOCK_EDGES.map(([edge, label]) => (
              <Chip key={edge} active={dockEdge === edge} onClick={() => void handleSnapEdge(edge)}>
                {label}
              </Chip>
            ))}
          </div>
        </Section>
        <Section title="Recording window" wide>
          <p className="dock-note">
            Lays the screen out for recording: prompter under the camera, the page in the middle at
            an exact 16:9 size, the dock along the bottom. Nothing overlaps, so clicking the page
            never hides the controls.
          </p>
          <div className="dock-row">
            <div className="dock-chips" role="group" aria-label="Page size">
              {RECORDING_SIZES.map(([id, label]) => (
                <Chip
                  key={id}
                  active={size === id}
                  onClick={() => {
                    setSize(id);
                    void chrome.storage.local.set({ captureRecordingSize: id }).catch(() => {});
                  }}
                >
                  {label}
                </Chip>
              ))}
            </div>
            <Toggle
              on={cleanDefault}
              label="Hide tabs & address bar"
              title="Moves the page into its own chromeless window for a clean frame"
              onClick={() => {
                setCleanDefault((value) => {
                  void chrome.storage.local.set({ captureCleanDefault: !value }).catch(() => {});
                  return !value;
                });
              }}
            />
          </div>
          <div className="dock-row">
            <button
              type="button"
              className="dock-primary"
              disabled={!linked || arranging}
              onClick={() => void arrange()}
            >
              <LayoutTemplate size={15} aria-hidden="true" />{' '}
              {arranging ? 'Arranging…' : 'Arrange windows'}
            </button>
            {cleanWindow ? (
              <Chip onClick={() => void action('restore-window').then(() => setLayoutInfo(null))}>
                Back to tabs
              </Chip>
            ) : null}
          </div>
          {layoutInfo ? (
            <p className="dock-readout" role="status">
              Page {layoutInfo.viewport.width}×{layoutInfo.viewport.height}
              {layoutInfo.scale !== 1
                ? ` · records at ${Math.round(layoutInfo.viewport.width * layoutInfo.scale)}×${Math.round(layoutInfo.viewport.height * layoutInfo.scale)} px`
                : ''}
              {layoutInfo.cropTop > 0
                ? ` · crop ${Math.round(layoutInfo.cropTop * layoutInfo.scale)} px off the top in OBS`
                : ''}
              {layoutInfo.fitted
                ? ''
                : ' · that size does not fit this screen, so it uses the largest 16:9 that does'}
            </p>
          ) : null}
          {layoutInfo && layoutInfo.reservedBelow > 40 && /Mac/.test(navigator.platform) ? (
            <p className="dock-note">
              The macOS Dock takes {layoutInfo.reservedBelow}px of this screen. Hide it (
              <Kbd>⌥⌘D</Kbd>) and arrange again for a larger page.
            </p>
          ) : null}
        </Section>
        <Section title="OBS" wide>
          <OBSGuide />
        </Section>
      </>
    ),
    retakes: () => (
      <>
        <Section title="Session Markers" wide>
          <div className="dock-row" style={{ marginBottom: 8 }}>
            <button type="button" className="dock-primary" onClick={() => addRetake('retake')}>
              <Flag size={14} aria-hidden="true" /> 🚩 Flag Retake (R)
            </button>
            <button type="button" className="dock-chip is-active" onClick={() => addRetake('good')}>
              <Star size={14} aria-hidden="true" /> ⭐ Good Take (⇧R)
            </button>
          </div>
          {removedRetakes && (
            <Chip
              title="Restore the last removed markers"
              onClick={() => {
                const restored = [...retakes, ...removedRetakes]
                  .filter(
                    (item, index, all) => all.findIndex((other) => other.id === item.id) === index,
                  )
                  .sort((a, b) => b.id - a.id)
                  .slice(0, 500);
                setRetakes(restored);
                saveRetakes(restored);
                setRemovedRetakes(null);
              }}
            >
              Undo removal
            </Chip>
          )}
          {retakes.length === 0 ? (
            <p className="dock-note">
              No retake markers flagged yet in this session. Flag retakes (R) or good takes (⇧R)
              during recording to export timestamps.
            </p>
          ) : (
            <div className="dock-retakes-tray">
              <div className="dock-chips" style={{ marginBottom: 8 }}>
                <Chip onClick={copyChapters} title="Copy wall-clock timestamps in recording order">
                  Copy Markers
                </Chip>
                <Chip
                  onClick={copyCsv}
                  title="Copy CSV table for NLE timeline markers (Premiere / DaVinci Resolve)"
                >
                  Copy CSV
                </Chip>
                <Chip onClick={clearRetakes} title="Clear session markers">
                  Clear All
                </Chip>
              </div>
              <div className="dock-column" style={{ maxHeight: 180, overflowY: 'auto' }}>
                {retakes.map((item) => (
                  <div key={item.id} className="dock-retake-item">
                    <span className="dock-retake-time">{item.time}</span>
                    <span>
                      {item.type === 'good' ? '⭐' : '🚩'} {item.label}
                    </span>
                    <button
                      type="button"
                      className="dock-mini"
                      aria-label={`Remove marker at ${item.time}`}
                      onClick={() => {
                        const next = retakes.filter((marker) => marker.id !== item.id);
                        setRemovedRetakes([item]);
                        setRetakes(next);
                        saveRetakes(next);
                      }}
                    >
                      <X size={12} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Section>
      </>
    ),
    more: () => (
      <>
        <Section title="LinearBits">
          <div className="dock-chips">
            {studio ? (
              <Chip onClick={() => void action('open-studio')}>
                <ExternalLink size={13} aria-hidden="true" /> Script studio
              </Chip>
            ) : null}
            <Chip
              onClick={() => send({ type: 'reset-all' })}
              disabled={!linked || !hasPageEffects(snapshot)}
              title="Annotations, boards, overlays, timer, filters and hidden elements (⇧C)"
            >
              <RotateCcw size={13} aria-hidden="true" /> Clear everything
            </Chip>
            <Chip
              onClick={() => send({ type: 'request-snapshot' })}
              title="Export rasterized canvas PNG snapshot"
            >
              <Camera size={13} aria-hidden="true" /> Snapshot PNG
            </Chip>
            <Chip onClick={() => toggleMenu('retakes')} title="Session retake markers">
              <Flag size={13} aria-hidden="true" /> Retake markers ({retakes.length})
            </Chip>
            <Chip onClick={() => void action('open-options')}>
              <Settings size={13} aria-hidden="true" /> Settings
            </Chip>
          </div>
        </Section>
        <Section title="Keys in the dock" wide>
          <dl className="dock-keys">
            <div>
              <dt>
                <Kbd>H</Kbd> <Kbd>P</Kbd> <Kbd>A</Kbd> <Kbd>B</Kbd> …
              </dt>
              <dd>Pick a tool (letters on each tool)</dd>
            </div>
            <div>
              <dt>
                <Kbd>Esc</Kbd>
              </dt>
              <dd>Back to Interact / close menu</dd>
            </div>
            <div>
              <dt>
                <Kbd>1</Kbd>–<Kbd>8</Kbd>
              </dt>
              <dd>Colour</dd>
            </div>
            <div>
              <dt>
                <Kbd>⌘Z</Kbd> <Kbd>⇧⌘Z</Kbd>
              </dt>
              <dd>Undo / redo</dd>
            </div>
            <div>
              <dt>
                <Kbd>C</Kbd>
              </dt>
              <dd>Clear annotations</dd>
            </div>
            <div>
              <dt>
                <Kbd>⇧C</Kbd>
              </dt>
              <dd>Clear everything on the page</dd>
            </div>
            <div>
              <dt>
                <Kbd>Space</Kbd>
              </dt>
              <dd>Play / pause prompter</dd>
            </div>
            <div>
              <dt>
                <Kbd>`</Kbd>
              </dt>
              <dd>Slim / full dock</dd>
            </div>
            <div>
              <dt>
                <Kbd>R</Kbd> / <Kbd>⇧R</Kbd>
              </dt>
              <dd>Flag retake / good take marker</dd>
            </div>
            <div>
              <dt>
                <Kbd>⌥⇧</Kbd> + letter
              </dt>
              <dd>Same tools while the page has focus</dd>
            </div>
          </dl>
        </Section>
      </>
    ),
  };

  const menuTitle: Record<MenuId, string> = {
    mark: 'Mark',
    shape: 'Shapes',
    focus: 'Focus',
    privacy: 'Privacy',
    color: 'Ink',
    stage: 'Stage',
    prompter: 'Prompter',
    layout: 'Layout',
    more: 'More',
    retakes: 'Take Markers',
  };

  const tray = menu ? (
    <div
      ref={trayRef}
      className="dock-tray"
      role="region"
      aria-label={`${menuTitle[menu]} options`}
    >
      <header className="dock-tray-head">
        <strong>{menuTitle[menu]}</strong>
        <button
          type="button"
          className="dock-mini"
          aria-label="Close menu"
          title="Close (Esc)"
          onClick={() => setMenu(null)}
        >
          <X size={14} aria-hidden="true" />
        </button>
      </header>
      <div className="dock-tray-body">{trays[menu]()}</div>
    </div>
  ) : null;

  const currentColor = snapshot?.color ?? HIGHLIGHT_COLORS[0];

  return (
    <div ref={shellRef} className={`dock-shell tray-${direction}`}>
      <div ref={mainRef} className="dock-main">
        {notice ? (
          <div
            className={`dock-notice ${noticeHint ? 'is-hint' : ''}`}
            role={noticeHint ? 'status' : 'alert'}
          >
            <span>{notice}</span>
            <button
              type="button"
              className="dock-mini"
              aria-label="Dismiss"
              onClick={() => setNotice('')}
            >
              <X size={13} aria-hidden="true" />
            </button>
          </div>
        ) : null}
        {pillMode ? (
          <div
            className="dock-bar is-pill"
            role="toolbar"
            aria-label="LinearBits Creators (floating pill)"
          >
            <button
              type="button"
              className={`dock-status ${linked ? 'is-linked' : 'is-missing'}`}
              aria-label={linked ? `Linked to ${target?.host}. Show the page` : 'Open LinearBits'}
              title={linked ? `Drawing on “${target?.title}”` : 'Open a LinearBits page to record'}
              onClick={() => void action(linked ? 'focus-target' : 'open-site')}
            >
              <span className="dock-dot" aria-hidden="true" />
            </button>
            <IconButton
              icon={TOOL_ICONS[tool && tool !== 'pointer' ? tool : lastTool.current]}
              label={
                tool && tool !== 'pointer'
                  ? `${TOOLS[tool].label} (click for Interact)`
                  : `${TOOLS[lastTool.current].label}`
              }
              active={Boolean(tool && tool !== 'pointer')}
              disabled={!linked}
              onClick={() => select(tool && tool !== 'pointer' ? 'pointer' : lastTool.current)}
            />
            <IconButton
              icon={Undo2}
              label="Undo"
              shortcut="⌘Z"
              disabled={!linked || snapshot?.canUndo === false}
              onClick={() => send({ type: 'undo' })}
            />
            <IconButton
              icon={Flag}
              label="Flag retake"
              shortcut="R"
              onClick={() => addRetake('retake')}
            />
            {mic.active ? (
              <button
                type="button"
                aria-label={mic.muted ? 'Unmute microphone meter' : 'Mute microphone meter'}
                aria-pressed={mic.muted}
                className="dock-vu-dot"
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  background: mic.muted
                    ? '#ef4444'
                    : mic.level > 80
                      ? '#ef4444'
                      : mic.level > 40
                        ? '#f59e0b'
                        : '#10b981',
                  alignSelf: 'center',
                  cursor: 'pointer',
                }}
                title={`Mic: ${mic.level}% (Click to ${mic.muted ? 'unmute' : 'mute'})`}
                onClick={mic.toggleMute}
              />
            ) : null}
            <IconButton icon={Maximize2} label="Restore dock" onClick={() => setPillMode(false)} />
          </div>
        ) : slim ? (
          <div className="dock-bar is-slim" role="toolbar" aria-label="LinearBits Creators (slim)">
            <button
              type="button"
              className={`dock-status ${linked ? 'is-linked' : 'is-missing'}`}
              aria-label={linked ? `Linked to ${target?.host}. Show the page` : 'Open LinearBits'}
              title={linked ? `Drawing on “${target?.title}”` : 'Open a LinearBits page to record'}
              onClick={() => void action(linked ? 'focus-target' : 'open-site')}
            >
              <span className="dock-dot" aria-hidden="true" />
            </button>
            <IconButton
              icon={TOOL_ICONS[tool && tool !== 'pointer' ? tool : lastTool.current]}
              label={
                tool && tool !== 'pointer'
                  ? `${TOOLS[tool].label} (click for Interact)`
                  : `${TOOLS[lastTool.current].label}`
              }
              active={Boolean(tool && tool !== 'pointer')}
              disabled={!linked}
              onClick={() => select(tool && tool !== 'pointer' ? 'pointer' : lastTool.current)}
            />
            <button
              type="button"
              className="dock-btn dock-color"
              aria-label="Next ink colour"
              title="Next ink colour (1–8)"
              disabled={!linked}
              onClick={() => {
                const index = HIGHLIGHT_COLORS.indexOf(
                  currentColor as (typeof HIGHLIGHT_COLORS)[number],
                );
                send({
                  type: 'color',
                  color: HIGHLIGHT_COLORS[(index + 1) % HIGHLIGHT_COLORS.length]!,
                });
              }}
            >
              <span
                className="dock-color-dot"
                style={{ background: currentColor }}
                aria-hidden="true"
              />
            </button>
            <IconButton
              icon={Undo2}
              label="Undo"
              shortcut="⌘Z"
              disabled={!linked || snapshot?.canUndo === false}
              onClick={() => send({ type: 'undo' })}
            />
            <IconButton
              icon={Trash2}
              label="Clear annotations"
              shortcut="C"
              disabled={!linked || !hasAnnotations(snapshot)}
              onClick={() => send({ type: 'clear' })}
            />
            <IconButton
              icon={MonitorPlay}
              label={prompterShown ? 'Close prompter' : 'Open prompter'}
              active={prompterShown}
              onClick={prompterShown ? closePrompter : openPrompter}
            />
            <IconButton
              icon={Maximize2}
              label="Show every tool"
              shortcut="`"
              onClick={toggleSlim}
            />
          </div>
        ) : (
          <div className="dock-bar" role="toolbar" aria-label="LinearBits Creators">
            <TargetChip
              connected={connected}
              target={target}
              onFocus={() => void action('focus-target')}
              onOpenSite={() => void action('open-site')}
            />
            <div className="dock-mic-widget">
              {!mic.active ? (
                <button
                  type="button"
                  className="dock-btn"
                  aria-label="Start microphone level meter"
                  title="Microphone VU meter (one-click activation)"
                  disabled={mic.starting}
                  onClick={() => void mic.startMic()}
                >
                  <Mic size={17} strokeWidth={2} aria-hidden="true" />
                </button>
              ) : (
                <div
                  className="dock-vu-track"
                  title={`Mic level: ${mic.level}% (Click to ${mic.muted ? 'unmute' : 'mute'})`}
                  onClick={mic.toggleMute}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      mic.toggleMute();
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-pressed={mic.muted}
                  aria-label={mic.muted ? 'Unmute microphone meter' : 'Mute microphone meter'}
                >
                  <span
                    className={`dock-vu-fill ${mic.muted ? 'is-muted' : ''}`}
                    style={{
                      width: mic.muted ? '0%' : `${mic.level}%`,
                      background: mic.muted
                        ? '#ef4444'
                        : mic.level > 85
                          ? '#ef4444'
                          : mic.level > 60
                            ? '#f59e0b'
                            : '#10b981',
                    }}
                  />
                  {mic.muted ? (
                    <MicOff size={11} className="dock-mic-icon" aria-hidden="true" />
                  ) : (
                    <Mic size={11} className="dock-mic-icon" aria-hidden="true" />
                  )}
                </div>
              )}
              {mic.active && (
                <IconButton icon={X} label="Stop microphone meter" onClick={mic.stopMic} />
              )}
            </div>
            <span className="dock-sep" aria-hidden="true" />
            <IconButton
              icon={TOOL_ICONS.pointer}
              label="Interact"
              shortcut="Esc"
              active={tool === 'pointer' || !tool}
              disabled={!linked}
              onClick={() => select('pointer')}
            />
            {GROUPS.map((group) => {
              // The live tool wins: it may have changed from the page's keys or a right-click.
              const shown = tool && group.tools.includes(tool) ? tool : groupTools[group.id];
              return (
                <SplitButton
                  key={group.id}
                  icon={TOOL_ICONS[shown]}
                  label={TOOLS[shown].label}
                  {...(TOOLS[shown].key ? { shortcut: TOOLS[shown].key } : {})}
                  active={Boolean(tool && group.tools.includes(tool))}
                  open={menu === group.id}
                  disabled={!linked}
                  onMain={() => select(shown)}
                  onMenu={() => toggleMenu(group.id)}
                />
              );
            })}
            <IconButton
              icon={TOOL_ICONS.erase}
              label="Erase"
              shortcut="E"
              active={tool === 'erase'}
              disabled={!linked}
              onClick={() => select('erase')}
            />
            <button
              type="button"
              className={`dock-btn dock-color ${menu === 'color' ? 'is-active' : ''}`}
              aria-label="Ink colour and stroke"
              aria-expanded={menu === 'color'}
              title="Ink colour and stroke (1–8)"
              disabled={!linked}
              onClick={() => toggleMenu('color')}
            >
              <span
                className="dock-color-dot"
                style={{ background: currentColor }}
                aria-hidden="true"
              />
            </button>
            <span className="dock-sep" aria-hidden="true" />
            <IconButton
              icon={Undo2}
              label="Undo"
              shortcut="⌘Z"
              disabled={!linked || snapshot?.canUndo === false}
              onClick={() => send({ type: 'undo' })}
            />
            <IconButton
              icon={Redo2}
              label="Redo"
              shortcut="⇧⌘Z"
              disabled={!linked || !snapshot?.canRedo}
              onClick={() => send({ type: 'redo' })}
            />
            <IconButton
              icon={Trash2}
              label="Clear annotations: marks, spotlight, zoom and blur"
              shortcut="C"
              disabled={!linked || !hasAnnotations(snapshot)}
              onClick={() => send({ type: 'clear' })}
            />
            <IconButton
              icon={RotateCcw}
              label="Clear everything: annotations, boards, overlays, timer, filters and hidden elements"
              shortcut="⇧C"
              disabled={!linked || !hasPageEffects(snapshot)}
              onClick={() => send({ type: 'reset-all' })}
            />
            <span className="dock-sep" aria-hidden="true" />
            <IconButton
              icon={Camera}
              label="Capture PNG Snapshot"
              disabled={!linked}
              onClick={() => send({ type: 'request-snapshot' })}
            />
            <button
              type="button"
              className={`dock-btn ${menu === 'retakes' ? 'is-active' : ''}`}
              aria-label="Session take markers"
              aria-expanded={menu === 'retakes'}
              title="Take markers (R = flag, click = view markers)"
              onClick={() => toggleMenu('retakes')}
            >
              <Flag size={17} strokeWidth={2} aria-hidden="true" />
              {retakes.length > 0 ? (
                <span
                  className="dock-retake-badge"
                  style={{ fontSize: 10, fontWeight: 700, marginLeft: 2 }}
                >
                  {retakes.length}
                </span>
              ) : null}
            </button>
            <IconButton
              icon={Clapperboard}
              label="Stage: boards, guides, overlays, timer"
              expanded={menu === 'stage'}
              active={menu === 'stage'}
              disabled={!linked}
              onClick={() => toggleMenu('stage')}
            />
            <span className="dock-sep" aria-hidden="true" />
            <SplitButton
              icon={MonitorPlay}
              label={prompterShown ? 'Close prompter' : 'Open prompter'}
              active={prompterShown}
              open={menu === 'prompter'}
              onMain={prompterShown ? closePrompter : openPrompter}
              onMenu={() => toggleMenu('prompter')}
            />
            <IconButton
              icon={LayoutTemplate}
              label="Layout: arrange windows for recording"
              expanded={menu === 'layout'}
              active={menu === 'layout'}
              onClick={() => toggleMenu('layout')}
            />
            <IconButton
              icon={Ellipsis}
              label="More"
              expanded={menu === 'more'}
              active={menu === 'more'}
              onClick={() => toggleMenu('more')}
            />
            <IconButton icon={Minimize2} label="Slim dock" shortcut="`" onClick={toggleSlim} />
          </div>
        )}
      </div>
      {tray}
      {pinned ? (
        <Suspense fallback={null}>
          <PinnedPrompter onClosed={() => setPinned(false)} onFailed={onPinFailed} />
        </Suspense>
      ) : null}
    </div>
  );
}
