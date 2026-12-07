import { useEffect, useRef } from 'react';

export interface Hotkeys {
  onPalette: () => void;
  onSave: () => void;
  onToggleSidebar: () => void;
  onPrev: () => void;
  onNext: () => void;
  /** "/" outside a text field jumps to the catalog search. */
  onFocusSearch: () => void;
}

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    el.isContentEditable ||
    // CodeMirror's editable surface is a contenteditable descendant of `.cm-editor`.
    !!el.closest?.('[contenteditable="true"], .cm-editor')
  );
}

/** A modal dialog or open menu owns plain keys; they must not act on the shell behind it. */
function inPopup(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el?.closest?.('[aria-modal="true"], [role="menu"]');
}

function plainKeyBlocked(target: EventTarget | null): boolean {
  return isTyping(target) || inPopup(target);
}

/** Global keyboard shortcuts for the shell. Handlers are read from a ref so
 *  callers can pass a fresh object each render without rebinding listeners. */
export function useHotkeys(keys: Hotkeys) {
  const keysRef = useRef(keys);
  keysRef.current = keys;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Chrome's autofill dispatches keydown events with no `key`.
      if (typeof e.key !== 'string') return;
      const k = keysRef.current;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'k') {
        e.preventDefault();
        k.onPalette();
      } else if (mod && key === 's') {
        e.preventDefault();
        k.onSave();
      } else if (mod && key === 'b') {
        e.preventDefault();
        k.onToggleSidebar();
      } else if (!plainKeyBlocked(e.target) && !mod && e.key === '[') {
        k.onPrev();
      } else if (!plainKeyBlocked(e.target) && !mod && e.key === ']') {
        k.onNext();
      } else if (!plainKeyBlocked(e.target) && !mod && !e.altKey && e.key === '/') {
        e.preventDefault();
        k.onFocusSearch();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);
}
