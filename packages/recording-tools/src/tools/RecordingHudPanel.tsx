import type { ComponentProps, CSSProperties } from 'react';
import {
  CircleDot,
  Eraser,
  EyeOff,
  Focus,
  Highlighter,
  Maximize2,
  Minimize2,
  MousePointer2,
  Redo2,
  Scan,
  Undo2,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { HIGHLIGHT_COLORS, HIGHLIGHT_COLOR_NAMES } from '../useRecordingToolsRemote';
import { RecordingDeckTabs } from './RecordingDeckTabs';

interface RecordingHudPanelProps extends ComponentProps<typeof RecordingDeckTabs> {
  remote: boolean;
  open: boolean;
  showLauncher: boolean;
  hudVisible: boolean;
  compactHud: boolean;
  color: string;
  canUndo: boolean;
  canRedo: boolean;
  totalMarks: number;
  hasSpotlight: boolean;
  onOpen: () => void;
  onToggleCompact: () => void;
  onHideHud: () => void;
  onClose: () => void;
  onSelectColor: (color: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
}

/** Floating launcher button and docked 50+ studio controls panel for on-page takes. */
export function RecordingHudPanel({
  remote,
  open,
  showLauncher,
  hudVisible,
  compactHud,
  color,
  canUndo,
  canRedo,
  totalMarks,
  hasSpotlight,
  onOpen,
  onToggleCompact,
  onHideHud,
  onClose,
  onSelectColor,
  onUndo,
  onRedo,
  onClear,
  ...deckProps
}: RecordingHudPanelProps) {
  if (remote) return null;
  if (!open) {
    return showLauncher ? (
      <button
        type="button"
        className="recording-tools-launcher recording-tools-hud"
        onClick={onOpen}
        aria-label="Open recording tools"
        title="Recording tools · Alt+Shift+R"
      >
        <Video size={17} />
        <span>Record tools</span>
      </button>
    ) : null;
  }
  if (!hudVisible) return null;

  return (
    <div
      className={`recording-tools-panel recording-tools-hud ${compactHud ? 'is-compact-pill' : ''}`}
      role="toolbar"
      aria-label="Recording tools"
    >
      <div className="recording-tools-panel-heading">
        <span className="recording-tools-live-dot" />
        <strong>Recording tools</strong>
        <span className="recording-tools-badge-chip">50+ Studio Suite</span>
        {deckProps.zoom ? (
          <span className="recording-tools-zoom-label">
            {Math.round(deckProps.zoom.scale * 100)}%
          </span>
        ) : null}
        <button
          type="button"
          onClick={onToggleCompact}
          aria-label={compactHud ? 'Expand tools deck' : 'Compact mini-pill mode'}
          title={compactHud ? 'Expand 5-tab Studio Deck' : 'Collapse to compact mini-pill'}
        >
          {compactHud ? <Maximize2 size={14} /> : <Minimize2 size={14} />}
        </button>
        <button
          type="button"
          onClick={onHideHud}
          aria-label="Hide recording controls"
          title="Hide controls · Alt+Shift+R"
        >
          <EyeOff size={16} />
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close recording tools"
          title="Close and clear"
        >
          <X size={16} />
        </button>
      </div>

      {/* Primary 6-Tool Quick Strip (Always visible) */}
      <div className="recording-tools-actions">
        {(
          [
            ['pointer', MousePointer2, 'Interact'],
            ['laser', CircleDot, 'Laser'],
            ['highlight', Highlighter, 'Highlight'],
            ['erase', Eraser, 'Erase'],
            ['zoom', ZoomIn, 'Zoom region'],
            ['spotlight', Focus, 'Spotlight'],
          ] as const
        ).map(([name, Icon, label]) => (
          <button
            key={name}
            type="button"
            className={deckProps.tool === name ? 'is-active' : ''}
            onClick={() => deckProps.runCommand({ type: 'select', tool: name })}
            aria-label={label}
            aria-pressed={deckProps.tool === name}
            title={`${label}${{ laser: ' · Alt+Shift+L', highlight: ' · Alt+Shift+H', erase: ' · Alt+Shift+E', zoom: ' · Alt+Shift+Z', spotlight: ' · Alt+Shift+S', pointer: '' }[name]}`}
          >
            <Icon size={17} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* 5-Category Studio Deck (Hidden when collapsed to compact mini-pill) */}
      {!compactHud ? <RecordingDeckTabs {...deckProps} /> : null}

      <div className="recording-tools-options">
        <div className="recording-tools-colors" role="group" aria-label="Highlight color">
          {HIGHLIGHT_COLORS.map((option, index) => (
            <button
              key={option}
              type="button"
              className={color === option ? 'is-active' : ''}
              style={{ '--mark-color': option } as CSSProperties}
              onClick={() => onSelectColor(option)}
              aria-label={`${HIGHLIGHT_COLOR_NAMES[index]} highlight`}
              aria-pressed={color === option}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo last action · Ctrl/⌘+Z or Alt+Shift+U"
          aria-label="Undo last action"
        >
          <Undo2 size={15} /> Undo
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo last action · Ctrl/⌘+Shift+Z or Alt+Shift+Y"
          aria-label="Redo last action"
        >
          <Redo2 size={15} /> Redo
        </button>
        {deckProps.zoom ? (
          <button
            type="button"
            onClick={() => deckProps.runCommand({ type: 'reset-zoom' })}
            aria-label="Reset zoom"
          >
            <ZoomOut size={15} /> Reset zoom
          </button>
        ) : null}
        <button
          type="button"
          onClick={onClear}
          disabled={totalMarks === 0 && !hasSpotlight && !deckProps.zoom}
          title="Clear highlights, spotlight, and zoom"
          aria-label="Clear recording marks"
        >
          <Scan size={15} /> Clear
        </button>
      </div>
      {!compactHud ? (
        <p className="recording-tools-hint">
          Drag to mark or frame. Ctrl/⌘+Z undoes; Ctrl/⌘+Shift+Z redoes; Alt+Shift+R hides
          controls; Esc exits a tool.
        </p>
      ) : null}
    </div>
  );
}
