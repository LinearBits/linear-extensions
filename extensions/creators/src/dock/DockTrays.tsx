import { type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Camera,
  ChevronsLeft,
  ChevronsRight,
  ExternalLink,
  Flag,
  LayoutTemplate,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Save,
  ScrollText,
  Settings,
  Star,
  X,
} from 'lucide-react';
import {
  STAMP_PRESETS,
  type RecordingTool,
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
  VANISH_DURATIONS,
  type GroupId,
  type RecordingSize,
} from './catalog';
import { pictureInPictureWindow } from '../prompterKeys';
import type { DockActionResult } from './useCaptureLink';
import {
  Chip,
  IconButton,
  Kbd,
  OBSGuide,
  Palette,
  Section,
  Toggle,
  ToolGrid,
  hasPageEffects,
  pinningSupported,
  saveRetakes,
  type LayoutInfo,
  type MenuId,
  type RetakeMarker,
  type Send,
} from './dockPrimitives';

export interface DockTrayProps {
  menu: MenuId;
  linked: boolean;
  studio: boolean;
  cleanWindow: boolean;
  snapshot: RecordingToolsSnapshot | null;
  tool: RecordingTool | undefined;
  callout: string;
  onChangeCallout: (text: string) => void;
  darkness: number;
  onChangeDarkness: (value: number) => void;
  lowerThirdTitle: string;
  onChangeLowerThirdTitle: (value: string) => void;
  lowerThirdSubtitle: string;
  onChangeLowerThirdSubtitle: (value: string) => void;
  watermarkText: string;
  onChangeWatermarkText: (value: string) => void;
  prompterShown: boolean;
  pinned: boolean;
  onTop: boolean;
  onToggleOnTop: () => void;
  dockEdge: string;
  size: RecordingSize;
  onChangeSize: (size: RecordingSize) => void;
  cleanDefault: boolean;
  onToggleCleanDefault: () => void;
  arranging: boolean;
  layoutInfo: LayoutInfo | null;
  onClearLayoutInfo: () => void;
  retakes: RetakeMarker[];
  setRetakes: (items: RetakeMarker[]) => void;
  removedRetakes: RetakeMarker[] | null;
  setRemovedRetakes: (items: RetakeMarker[] | null) => void;
  send: Send;
  action: (name: string, extra?: Record<string, unknown>) => Promise<DockActionResult>;
  pickAndClose: (tool: RecordingTool) => void;
  toggleMenu: (id: MenuId) => void;
  openPrompter: () => void;
  closePrompter: () => void;
  prompterKey: (key: string) => void;
  arrange: () => Promise<void>;
  handleSnapEdge: (position: 'bottom-center' | 'top-center' | 'left' | 'right') => Promise<void>;
  addRetake: (type: 'retake' | 'good') => void;
  copyChapters: () => Promise<void>;
  copyCsv: () => Promise<void>;
  clearRetakes: () => void;
}

const MENU_TITLE: Record<MenuId, string> = {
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

export function getMenuTitle(menu: MenuId): string {
  return MENU_TITLE[menu];
}

export function DockTrayContent(props: DockTrayProps) {
  const {
    menu,
    linked,
    studio,
    cleanWindow,
    snapshot,
    tool,
    callout,
    onChangeCallout,
    darkness,
    onChangeDarkness,
    lowerThirdTitle,
    onChangeLowerThirdTitle,
    lowerThirdSubtitle,
    onChangeLowerThirdSubtitle,
    watermarkText,
    onChangeWatermarkText,
    prompterShown,
    pinned,
    onTop,
    onToggleOnTop,
    dockEdge,
    size,
    onChangeSize,
    cleanDefault,
    onToggleCleanDefault,
    arranging,
    layoutInfo,
    onClearLayoutInfo,
    retakes,
    setRetakes,
    removedRetakes,
    setRemovedRetakes,
    send,
    action,
    pickAndClose,
    toggleMenu,
    openPrompter,
    closePrompter,
    prompterKey,
    arrange,
    handleSnapEdge,
    addRetake,
    copyChapters,
    copyCsv,
    clearRetakes,
  } = props;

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
                  onChange={(event) => onChangeCallout(event.target.value)}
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
                    onChangeDarkness(value);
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
              onChange={(e) => onChangeLowerThirdTitle(e.target.value)}
              style={{ width: 110 }}
            />
            <input
              type="text"
              placeholder="Subtitle"
              value={lowerThirdSubtitle}
              onChange={(e) => onChangeLowerThirdSubtitle(e.target.value)}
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
              onChange={(e) => onChangeWatermarkText(e.target.value)}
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
              onClick={onToggleOnTop}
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
                <Chip key={id} active={size === id} onClick={() => onChangeSize(id)}>
                  {label}
                </Chip>
              ))}
            </div>
            <Toggle
              on={cleanDefault}
              label="Hide tabs & address bar"
              title="Moves the page into its own chromeless window for a clean frame"
              onClick={onToggleCleanDefault}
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
              <Chip onClick={() => void action('restore-window').then(onClearLayoutInfo)}>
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

  return <>{trays[menu]()}</>;
}
