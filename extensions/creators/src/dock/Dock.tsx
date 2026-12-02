import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Clapperboard,
  Ellipsis,
  Flag,
  LayoutTemplate,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorPlay,
  Redo2,
  RotateCcw,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  HIGHLIGHT_COLORS,
  type RecordingTool,
  type RecordingToolsCommand,
} from '@linearbits/recording-tools';
import {
  GROUPS,
  RECORDING_SIZES,
  TOOLS,
  TOOL_ICONS,
  groupOf,
  toolForKey,
  type RecordingSize,
} from './catalog';
import { dispatchPrompterKey, pictureInPictureWindow } from '../prompterKeys';
import type { PinFailure } from './PinnedPrompter';
import { useCaptureLink } from './useCaptureLink';
import { useDockWindow } from './useDockWindow';
import { useDockMicrophone } from './useDockMicrophone';
import {
  GROUP_TOOLS_KEY,
  IconButton,
  PROMPTER_MENU_KEYS,
  SLIM_KEY,
  SplitButton,
  TargetChip,
  hasAnnotations,
  hasPageEffects,
  pinningSupported,
  readGroupTools,
  readSavedRetakes,
  readSlim,
  saveRetakes,
  type LayoutInfo,
  type MenuId,
  type RetakeMarker,
} from './dockPrimitives';
import { DockTrayContent, getMenuTitle } from './DockTrays';

export type { RetakeMarker } from './dockPrimitives';

// The teleprompter is heavy; it loads on first use (and is warmed right after the dock opens).
const loadPinnedPrompter = () => import('./PinnedPrompter');
const PinnedPrompter = lazy(loadPinnedPrompter);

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
      const eventTarget = event.target instanceof Element ? event.target : null;
      if (eventTarget?.closest('button') && !eventTarget.closest('input, select, textarea'))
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
      const eventTarget = event.target;
      if (
        eventTarget instanceof HTMLElement &&
        eventTarget.closest('input, textarea, select, [contenteditable="true"]')
      ) {
        if (event.key === 'Escape') eventTarget.blur();
        return;
      }
      const key = event.key;
      // A control reached with the keyboard keeps Space and Enter for itself.
      const keyboardFocus =
        keyboardDriven.current &&
        eventTarget instanceof HTMLElement &&
        Boolean(eventTarget.closest('button, a, [role="button"]'));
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

  const currentColor = snapshot?.color ?? HIGHLIGHT_COLORS[0];

  const tray = menu ? (
    <div
      ref={trayRef}
      className="dock-tray"
      role="region"
      aria-label={`${getMenuTitle(menu)} options`}
    >
      <header className="dock-tray-head">
        <strong>{getMenuTitle(menu)}</strong>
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
      <div className="dock-tray-body">
        <DockTrayContent
          menu={menu}
          linked={linked}
          studio={studio}
          cleanWindow={cleanWindow}
          snapshot={snapshot}
          tool={tool}
          callout={callout}
          onChangeCallout={setCallout}
          darkness={darkness}
          onChangeDarkness={setDarkness}
          lowerThirdTitle={lowerThirdTitle}
          onChangeLowerThirdTitle={setLowerThirdTitle}
          lowerThirdSubtitle={lowerThirdSubtitle}
          onChangeLowerThirdSubtitle={setLowerThirdSubtitle}
          watermarkText={watermarkText}
          onChangeWatermarkText={setWatermarkText}
          prompterShown={prompterShown}
          pinned={pinned}
          onTop={onTop}
          onToggleOnTop={() => {
            setOnTop((value) => {
              void chrome.storage.local.set({ capturePrompterOnTop: !value }).catch(() => {});
              return !value;
            });
          }}
          dockEdge={dockEdge}
          size={size}
          onChangeSize={(id) => {
            setSize(id);
            void chrome.storage.local.set({ captureRecordingSize: id }).catch(() => {});
          }}
          cleanDefault={cleanDefault}
          onToggleCleanDefault={() => {
            setCleanDefault((value) => {
              void chrome.storage.local.set({ captureCleanDefault: !value }).catch(() => {});
              return !value;
            });
          }}
          arranging={arranging}
          layoutInfo={layoutInfo}
          onClearLayoutInfo={() => setLayoutInfo(null)}
          retakes={retakes}
          setRetakes={setRetakes}
          removedRetakes={removedRetakes}
          setRemovedRetakes={setRemovedRetakes}
          send={send}
          action={action}
          pickAndClose={pickAndClose}
          toggleMenu={toggleMenu}
          openPrompter={openPrompter}
          closePrompter={closePrompter}
          prompterKey={prompterKey}
          arrange={arrange}
          handleSnapEdge={handleSnapEdge}
          addRetake={addRetake}
          copyChapters={copyChapters}
          copyCsv={copyCsv}
          clearRetakes={clearRetakes}
        />
      </div>
    </div>
  ) : null;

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
