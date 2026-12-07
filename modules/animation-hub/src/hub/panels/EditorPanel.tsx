import { useCallback, useEffect, useRef, useState } from 'react';
import CodeMirror, { type EditorView } from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { FileCode2, Save } from 'lucide-react';
import { ConfirmDialog } from '@linearbits/sdk/ui';
import { useHub } from '../model/HubProvider';
import { useTheme } from '../model/useTheme';
import { focusLost } from '../ui/focus';
import { Button, Dot, EmptyState, PanelToolbar, Spinner } from '../ui/primitives';

const EDITOR_EXTENSIONS = [javascript({ jsx: true, typescript: true })];
const EDITOR_BASIC_SETUP = {
  lineNumbers: true,
  foldGutter: true,
  highlightActiveLine: true,
  highlightActiveLineGutter: true,
  bracketMatching: true,
};

function refocusIfLost(target: HTMLElement | null) {
  if (focusLost() && target?.isConnected) target.focus({ preventScroll: true });
}

export function EditorPanel() {
  const {
    selectedId,
    source,
    setSource,
    sourcePath,
    dirty,
    sourceLoading,
    sourceReadOnly,
    saving,
    save,
    saveConflict,
    resolveConflict,
  } = useHub();
  const { theme } = useTheme();
  const [confirmTheirs, setConfirmTheirs] = useState(false);
  const editorRef = useRef<HTMLElement | null>(null);
  const keptMine = useRef(false);
  const savedFromToolbar = useRef(false);
  const trackEditor = useCallback((view: EditorView) => {
    editorRef.current = view.contentDOM;
  }, []);

  useEffect(() => {
    if (saveConflict) return;
    setConfirmTheirs(false);
    if (!keptMine.current) return;
    keptMine.current = false;
    refocusIfLost(editorRef.current);
  }, [saveConflict]);

  useEffect(() => {
    if (saving || !savedFromToolbar.current) return;
    savedFromToolbar.current = false;
    refocusIfLost(editorRef.current);
  }, [saving]);

  if (!selectedId) {
    return (
      <EmptyState
        icon={FileCode2}
        title="Source editor"
        hint="Select an animation to open its plugin source. Edits save straight to disk via the dev server."
      />
    );
  }

  const sourceLabel =
    sourcePath ??
    `${selectedId} · ${sourceLoading ? 'loading source' : dirty ? 'unsaved draft' : 'source unavailable'}`;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PanelToolbar
        label="Editor controls"
        start={
          <>
            <FileCode2 className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden />
            <span className="min-w-0 truncate font-mono text-[11px] text-ink2">{sourceLabel}</span>
            {dirty && (
              <span className="flex items-center gap-1 text-[10px] text-warn">
                <Dot tone="warn" /> modified
              </span>
            )}
          </>
        }
        end={
          <>
            <span className="rounded border border-edge px-1.5 py-px font-mono text-[9px] uppercase text-ink3">
              tsx
            </span>
            <Button
              size="xs"
              variant="primary"
              icon={Save}
              onClick={() => {
                savedFromToolbar.current = true;
                void save();
              }}
              loading={saving}
              disabled={!dirty}
              aria-keyshortcuts="Meta+S Control+S"
            >
              Save
            </Button>
          </>
        }
      />

      {saveConflict && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-2 border-b border-edge bg-warnbg px-(--hub-pad) py-2 text-[11px] text-warn"
        >
          <span className="min-w-0 flex-1">
            This file changed on disk after you opened it. Keep your version or take theirs.
          </span>
          <Button
            size="xs"
            variant="outline"
            onClick={() => setConfirmTheirs(true)}
            disabled={saving}
          >
            Take theirs
          </Button>
          <Button
            size="xs"
            variant="primary"
            onClick={() => {
              keptMine.current = true;
              void resolveConflict('mine');
            }}
            loading={saving}
          >
            Keep mine
          </Button>
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        {sourceLoading && (
          <div className="absolute end-3 top-2 z-10">
            <Spinner />
          </div>
        )}
        {/* One editor per loaded source. CodeMirror records a new `value` as an
            undoable edit, so a shared editor let Cmd+Z put the previous
            animation's code (or the empty loading buffer) into this one. */}
        {sourceLoading ? null : (
          <CodeMirror
            key={selectedId}
            value={source}
            height="100%"
            theme={theme}
            extensions={EDITOR_EXTENSIONS}
            onChange={setSource}
            readOnly={sourceReadOnly}
            className="h-full text-[12.5px]"
            basicSetup={EDITOR_BASIC_SETUP}
            onCreateEditor={trackEditor}
          />
        )}
      </div>

      <ConfirmDialog
        open={confirmTheirs && saveConflict}
        title="Take the version on disk?"
        body="Your unsaved edits to this file will be replaced by the newer copy on disk. This cannot be undone."
        confirmLabel="Take theirs"
        restoreFocusTo={editorRef}
        onClose={() => setConfirmTheirs(false)}
        onConfirm={() => {
          setConfirmTheirs(false);
          void resolveConflict('theirs');
        }}
      />
    </div>
  );
}
