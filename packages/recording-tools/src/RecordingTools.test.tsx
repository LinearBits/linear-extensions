/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { RecordingTools } from './RecordingTools';
import { RECORDING_TOOLS_COMMAND_EVENT } from './useRecordingToolsRemote';

// The toolbar's Highlight button renders this icon on every render of the overlay root,
// so its render count is the root's.
const rootRenders = vi.hoisted(() => ({ count: 0 }));
vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('lucide-react')>();
  const { createElement } = await import('react');
  return {
    ...actual,
    Highlighter: (props: Parameters<typeof actual.Highlighter>[0]) => {
      rootRenders.count += 1;
      return createElement(actual.Highlighter, props);
    },
  };
});

describe('recording tools', () => {
  let appRoot: HTMLDivElement;

  beforeEach(() => {
    appRoot = document.createElement('div');
    appRoot.id = 'root';
    document.body.appendChild(appRoot);
  });

  afterEach(() => appRoot.remove());

  it('exports annotations rendered inside an extension shadow root', async () => {
    const host = document.createElement('div');
    const shadow = host.attachShadow({ mode: 'open' });
    document.body.appendChild(host);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('data-testid', 'recording-ink');
    svg.innerHTML = '<rect x="10" y="20" width="30" height="40" />';
    shadow.appendChild(svg);
    let exported: Blob | undefined;
    const createObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: (blob: Blob) => {
        exported = blob;
        return 'blob:recording-test';
      },
    });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      const { unmount } = render(
        <RecordingTools portalTarget={shadow} showLauncher={false} initialOpen />,
      );
      act(() => {
        window.dispatchEvent(
          new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, {
            detail: { type: 'export-svg' },
          }),
        );
      });
      expect(await exported?.text()).toContain('<rect');
      expect(await exported?.text()).toContain('xmlns="http://www.w3.org/2000/svg"');
      unmount();
    } finally {
      click.mockRestore();
      if (createObjectURL) Object.defineProperty(URL, 'createObjectURL', createObjectURL);
      else Reflect.deleteProperty(URL, 'createObjectURL');
      host.remove();
    }
  });

  it('draws, erases, and clears screen marks without blocking laser interaction', () => {
    render(<RecordingTools />);
    fireEvent.click(screen.getByRole('button', { name: 'Open recording tools' }));
    fireEvent.click(screen.getByRole('button', { name: 'Highlight' }));
    const capture = screen.getByTestId('recording-capture');
    fireEvent.pointerDown(capture, {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 80,
      clientY: 90,
    });
    fireEvent.pointerMove(capture, { buttons: 1, pointerId: 1, clientX: 150, clientY: 90 });
    fireEvent.pointerUp(capture, { button: 0, pointerId: 1, clientX: 170, clientY: 90 });
    expect(screen.getByTestId('recording-ink').querySelectorAll('polyline')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Erase' }));
    fireEvent.pointerDown(screen.getByTestId('recording-capture'), {
      button: 0,
      buttons: 1,
      pointerId: 2,
      clientX: 130,
      clientY: 90,
    });
    expect(screen.queryByTestId('recording-ink')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Laser' }));
    expect(screen.queryByTestId('recording-capture')).toBeNull();
    fireEvent.pointerMove(document.body, { clientX: 220, clientY: 240 });
    expect(screen.getByTestId('recording-laser')).toBeTruthy();
  });

  it('frames a region, restores the app on reset and unmount, and hides the controls for capture', () => {
    appRoot.style.transform = 'translateX(2px)';
    const { unmount } = render(<RecordingTools />);
    fireEvent.click(screen.getByRole('button', { name: 'Open recording tools' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zoom region' }));
    const capture = screen.getByTestId('recording-capture');
    fireEvent.pointerDown(capture, {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 100,
      clientY: 100,
    });
    fireEvent.pointerUp(capture, { button: 0, pointerId: 1, clientX: 420, clientY: 320 });
    expect(appRoot.style.transform).toContain('scale(');
    fireEvent.click(screen.getByRole('button', { name: 'Reset zoom' }));
    expect(appRoot.style.transform).toBe('translateX(2px)');

    fireEvent.click(screen.getByRole('button', { name: 'Spotlight' }));
    const spotlightCapture = screen.getByTestId('recording-capture');
    fireEvent.pointerDown(spotlightCapture, {
      button: 0,
      buttons: 1,
      pointerId: 2,
      clientX: 200,
      clientY: 150,
    });
    fireEvent.pointerUp(spotlightCapture, { button: 0, pointerId: 2, clientX: 500, clientY: 350 });
    expect(screen.getByTestId('recording-spotlight')).toBeTruthy();
    fireEvent.keyDown(window, { key: '®', code: 'KeyR', altKey: true, shiftKey: true });
    expect(screen.queryByRole('toolbar', { name: 'Recording tools' })).toBeNull();
    fireEvent.keyDown(window, { key: '®', code: 'KeyR', altKey: true, shiftKey: true });
    fireEvent.click(screen.getByRole('button', { name: 'Clear recording marks' }));
    expect(screen.queryByTestId('recording-spotlight')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Zoom region' }));
    fireEvent.pointerDown(screen.getByTestId('recording-capture'), {
      button: 0,
      buttons: 1,
      pointerId: 3,
      clientX: 100,
      clientY: 100,
    });
    fireEvent.pointerUp(screen.getByTestId('recording-capture'), {
      button: 0,
      pointerId: 3,
      clientX: 420,
      clientY: 320,
    });
    unmount();
    expect(appRoot.style.transform).toBe('translateX(2px)');
  });

  it('undoes and redoes erase, clear, spotlight, and zoom actions as single steps', () => {
    appRoot.style.transform = 'translateX(2px)';
    render(<RecordingTools />);
    fireEvent.click(screen.getByRole('button', { name: 'Open recording tools' }));
    fireEvent.click(screen.getByRole('button', { name: 'Highlight' }));
    fireEvent.pointerDown(screen.getByTestId('recording-capture'), {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 80,
      clientY: 90,
    });
    fireEvent.pointerUp(screen.getByTestId('recording-capture'), {
      button: 0,
      pointerId: 1,
      clientX: 170,
      clientY: 90,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Erase' }));
    fireEvent.pointerDown(screen.getByTestId('recording-capture'), {
      button: 0,
      buttons: 1,
      pointerId: 2,
      clientX: 100,
      clientY: 90,
    });
    fireEvent.pointerUp(screen.getByTestId('recording-capture'), {
      button: 0,
      pointerId: 2,
      clientX: 140,
      clientY: 90,
    });
    expect(screen.queryByTestId('recording-ink')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Undo last action' }));
    expect(screen.getByTestId('recording-ink').querySelectorAll('polyline')).toHaveLength(1);
    fireEvent.keyDown(window, { key: 'z', metaKey: true, shiftKey: true });
    expect(screen.queryByTestId('recording-ink')).toBeNull();
    fireEvent.keyDown(window, { key: 'z', metaKey: true });
    expect(screen.getByTestId('recording-ink').querySelectorAll('polyline')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Spotlight' }));
    fireEvent.pointerDown(screen.getByTestId('recording-capture'), {
      button: 0,
      buttons: 1,
      pointerId: 3,
      clientX: 200,
      clientY: 150,
    });
    fireEvent.pointerUp(screen.getByTestId('recording-capture'), {
      button: 0,
      pointerId: 3,
      clientX: 500,
      clientY: 350,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Clear recording marks' }));
    expect(screen.queryByTestId('recording-spotlight')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Undo last action' }));
    expect(screen.getByTestId('recording-spotlight')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Zoom region' }));
    fireEvent.pointerDown(screen.getByTestId('recording-capture'), {
      button: 0,
      buttons: 1,
      pointerId: 4,
      clientX: 100,
      clientY: 100,
    });
    fireEvent.pointerUp(screen.getByTestId('recording-capture'), {
      button: 0,
      pointerId: 4,
      clientX: 420,
      clientY: 320,
    });
    expect(appRoot.style.transform).toContain('scale(');
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(appRoot.style.transform).toBe('translateX(2px)');
    expect(screen.getByTestId('recording-spotlight')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Redo last action' }));
    expect(appRoot.style.transform).toContain('scale(');
    fireEvent.click(screen.getByRole('button', { name: 'Reset zoom' }));
    expect(appRoot.style.transform).toBe('translateX(2px)');
    fireEvent.click(screen.getByRole('button', { name: 'Undo last action' }));
    expect(appRoot.style.transform).toContain('scale(');
  });

  it('rolls back a canceled eraser gesture and leaves text undo alone', () => {
    render(<RecordingTools />);
    fireEvent.click(screen.getByRole('button', { name: 'Open recording tools' }));
    fireEvent.click(screen.getByRole('button', { name: 'Highlight' }));
    fireEvent.pointerDown(screen.getByTestId('recording-capture'), {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 80,
      clientY: 90,
    });
    fireEvent.pointerUp(screen.getByTestId('recording-capture'), {
      button: 0,
      pointerId: 1,
      clientX: 170,
      clientY: 90,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Erase' }));
    fireEvent.pointerDown(screen.getByTestId('recording-capture'), {
      button: 0,
      buttons: 1,
      pointerId: 2,
      clientX: 100,
      clientY: 90,
    });
    expect(screen.queryByTestId('recording-ink')).toBeNull();
    fireEvent.pointerCancel(screen.getByTestId('recording-capture'), { pointerId: 2 });
    expect(screen.getByTestId('recording-ink').querySelectorAll('polyline')).toHaveLength(1);
    const input = document.createElement('input');
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: 'z', metaKey: true });
    expect(screen.getByTestId('recording-ink').querySelectorAll('polyline')).toHaveLength(1);
    input.remove();

    const editor = document.createElement('div');
    editor.setAttribute('role', 'textbox');
    document.body.appendChild(editor);
    fireEvent.keyDown(editor, { key: 'z', metaKey: true });
    expect(screen.getByTestId('recording-ink').querySelectorAll('polyline')).toHaveLength(1);
    editor.remove();
  });

  it('does not claim the page undo shortcut before a recording action exists', () => {
    render(<RecordingTools />);
    fireEvent.click(screen.getByRole('button', { name: 'Open recording tools' }));
    const event = new KeyboardEvent('keydown', {
      key: 'z',
      metaKey: true,
      cancelable: true,
    });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it('inverts a transparent-body page together with its root background', () => {
    const originalRootBackground = document.documentElement.style.backgroundColor;
    const originalBodyBackground = document.body.style.backgroundColor;
    document.documentElement.style.backgroundColor = 'rgb(34, 34, 34)';
    document.body.style.backgroundColor = 'transparent';
    try {
      const { unmount } = render(
        <RecordingTools showLauncher={false} initialOpen zoomTarget={document.body} />,
      );
      act(() => {
        window.dispatchEvent(
          new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, {
            detail: { type: 'page-filter', filter: 'invert' },
          }),
        );
      });
      expect(document.body.style.filter).toContain('invert');
      expect(document.body.style.backgroundColor).toBe('rgb(34, 34, 34)');
      unmount();
      expect(document.body.style.filter).toBe('');
      expect(document.body.style.backgroundColor).toBe('transparent');
    } finally {
      document.documentElement.style.backgroundColor = originalRootBackground;
      document.body.style.backgroundColor = originalBodyBackground;
    }
  });

  it('resets live page edits while keeping saved scene slots and the toolbar open', () => {
    const secret = document.createElement('p');
    secret.textContent = 'owner@linearbits.io';
    const zapped = document.createElement('p');
    zapped.textContent = 'Hide this paragraph';
    appRoot.append(secret, zapped);
    const send = (detail: Record<string, unknown>) => {
      act(() => {
        window.dispatchEvent(new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, { detail }));
      });
    };

    render(<RecordingTools showLauncher={false} initialOpen zoomTarget={document.body} />);
    send({ type: 'select', tool: 'rect' });
    fireEvent.pointerDown(screen.getByTestId('recording-capture'), {
      button: 0,
      buttons: 1,
      pointerId: 21,
      clientX: 40,
      clientY: 50,
    });
    fireEvent.pointerUp(screen.getByTestId('recording-capture'), {
      button: 0,
      pointerId: 21,
      clientX: 180,
      clientY: 150,
    });
    expect(screen.getByTestId('recording-ink').querySelector('rect')).toBeTruthy();
    send({ type: 'save-scene', slot: 0 });
    send({ type: 'auto-redact-secrets' });
    send({ type: 'page-filter', filter: 'invert' });
    send({ type: 'zoom-preset', scale: 1.5 });
    send({ type: 'toggle-design-mode' });
    send({ type: 'toggle-scroll-lock' });
    send({ type: 'board-mode', board: 'chalkboard' });
    send({ type: 'toggle-lower-third' });
    send({ type: 'timer-action', action: 'preset', seconds: 60 });
    send({ type: 'select', tool: 'zap' });
    fireEvent.click(zapped);
    expect(zapped.style.display).toBe('none');
    expect(secret.style.filter).toContain('blur');
    expect(document.body.style.filter).toContain('invert');
    expect(document.body.style.transform).toContain('scale(');

    send({ type: 'reset-all' });
    expect(zapped.style.display).toBe('');
    expect(secret.style.filter).toBe('');
    expect(document.body.style.filter).toBe('');
    expect(document.body.style.transform).toBe('');
    expect(document.body.style.overflow).toBe('');
    expect(document.designMode).toBe('off');
    expect(screen.queryByTestId('recording-ink')).toBeNull();
    expect(screen.queryByTestId('recording-board')).toBeNull();
    expect(screen.queryByTestId('recording-lower-third')).toBeNull();
    expect(screen.queryByTestId('recording-timer-widget')).toBeNull();
    expect(screen.queryByTestId('recording-capture')).toBeNull();
    expect(screen.getByTestId('recording-tools-deck')).toBeTruthy();

    send({ type: 'load-scene', slot: 0 });
    expect(screen.getByTestId('recording-ink').querySelector('rect')).toBeTruthy();
  });

  it('supports the 5-tab studio deck for shapes, optics, DOM privacy, stage boards, and timers', () => {
    const secretNode = document.createElement('p');
    secretNode.textContent = 'Reach me at founder@linearbits.io for API access';
    appRoot.appendChild(secretNode);

    render(<RecordingTools />);
    fireEvent.click(screen.getByRole('button', { name: 'Open recording tools' }));
    expect(screen.getByTestId('recording-tools-deck')).toBeTruthy();

    // 1. Draw & Shapes tab: Step badge
    fireEvent.click(screen.getByRole('button', { name: /Step badge/i }));
    fireEvent.pointerDown(screen.getByTestId('recording-capture'), {
      button: 0,
      buttons: 1,
      pointerId: 10,
      clientX: 120,
      clientY: 140,
    });
    fireEvent.pointerUp(screen.getByTestId('recording-capture'), {
      button: 0,
      pointerId: 10,
      clientX: 120,
      clientY: 140,
    });
    expect(screen.getByTestId('recording-ink').textContent).toContain('①');

    // 2. Optics & Guides tab
    fireEvent.click(screen.getByRole('tab', { name: /Optics/i }));
    fireEvent.click(screen.getByRole('button', { name: /Reading guide/i }));
    fireEvent.pointerMove(document.body, { clientX: 250, clientY: 180 });
    expect(screen.getByTestId('recording-reading-guide')).toBeTruthy();

    // 3. DOM & Privacy tab: Auto-redact secrets
    fireEvent.click(screen.getByRole('tab', { name: /DOM/i }));
    fireEvent.click(screen.getByRole('button', { name: /Auto-redact secrets/i }));
    expect(secretNode.style.filter).toContain('blur');
    fireEvent.click(screen.getByRole('button', { name: /Redacted \(/i }));
    expect(secretNode.style.filter).toBe('');

    // 4. Boards & Stage tab: Chalkboard, Lower-Third, Big-O Badge
    fireEvent.click(screen.getByRole('tab', { name: /Boards & Stage/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Chalkboard' }));
    expect(screen.getByTestId('recording-board')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Lower-third banner/i }));
    expect(screen.getByTestId('recording-lower-third')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Big-O badge/i }));
    expect(screen.getByTestId('recording-complexity-badge')).toBeTruthy();

    // 5. Timers & Scenes tab: Timer & Scene Save/Load
    fireEvent.click(screen.getByRole('tab', { name: /Timers/i }));
    fireEvent.click(screen.getByRole('button', { name: '5m' }));
    expect(screen.getByTestId('recording-timer-widget')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save #1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear recording marks' }));
    expect(screen.queryByTestId('recording-ink')?.textContent ?? '').not.toContain('①');
    fireEvent.click(screen.getByRole('button', { name: 'Load #1' }));
    expect(screen.getByTestId('recording-ink').textContent).toContain('①');
  });
  it('with a capture dock attached, Escape on the page only returns to Interact and keeps the take', () => {
    document.documentElement.dataset.linearbitsCaptureRemote = 'true';
    try {
      const send = (detail: Record<string, unknown>) => {
        act(() => {
          window.dispatchEvent(new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, { detail }));
        });
      };
      render(<RecordingTools showLauncher={false} initialOpen zoomTarget={document.body} />);
      send({ type: 'board-mode', board: 'whiteboard' });
      send({ type: 'select', tool: 'highlight' });
      expect(screen.getByTestId('recording-board')).toBeTruthy();

      const first = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        window.dispatchEvent(first);
      });
      expect(first.defaultPrevented).toBe(true);

      // In Interact, Escape belongs to the page (a site dialog) and the board stays up.
      const second = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        window.dispatchEvent(second);
      });
      expect(second.defaultPrevented).toBe(false);
      expect(screen.getByTestId('recording-board')).toBeTruthy();
    } finally {
      delete document.documentElement.dataset.linearbitsCaptureRemote;
    }
  });
  it('focuses a right-clicked element: spotlight, frame and blur land on its rect', () => {
    const send = (detail: Record<string, unknown>) => {
      act(() => {
        window.dispatchEvent(new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, { detail }));
      });
    };
    render(<RecordingTools showLauncher={false} zoomTarget={document.body} />);
    const rect = { x: 100, y: 120, width: 240, height: 80 };
    send({ type: 'focus-rect', mode: 'spotlight', rect });
    expect(screen.getByTestId('recording-spotlight')).toBeTruthy();
    send({ type: 'focus-rect', mode: 'blur', rect });
    expect(screen.getAllByTestId('recording-blur-box').length).toBe(1);
    send({ type: 'focus-rect', mode: 'frame', rect });
    expect(screen.getByTestId('recording-ink').innerHTML).toContain('rect');
  });

  it('while a dock drives the page, drawing tools take tool letters and ink keys from the page', () => {
    document.documentElement.dataset.linearbitsCaptureRemote = 'true';
    const tools: string[] = [];
    const onState = (event: Event) => {
      const detail = (event as CustomEvent<{ tool: string; color: string } | null>).detail;
      if (detail) tools.push(`${detail.tool}:${detail.color}`);
    };
    window.addEventListener('linearbits:recording-tools-state', onState);
    try {
      render(<RecordingTools showLauncher={false} initialOpen zoomTarget={document.body} />);
      // Interact: the page keeps its own keys.
      const typed = new KeyboardEvent('keydown', {
        key: 'h',
        code: 'KeyH',
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        window.dispatchEvent(typed);
      });
      expect(typed.defaultPrevented).toBe(false);
      act(() => {
        window.dispatchEvent(
          new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, {
            detail: { type: 'select', tool: 'highlight' },
          }),
        );
      });
      const pen = new KeyboardEvent('keydown', {
        key: 'p',
        code: 'KeyP',
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        window.dispatchEvent(pen);
      });
      expect(pen.defaultPrevented).toBe(true);
      act(() => {
        window.dispatchEvent(
          new KeyboardEvent('keydown', { key: '2', code: 'Digit2', bubbles: true }),
        );
      });
      expect(tools.at(-1)).toBe('pen:#62e9ff');
    } finally {
      window.removeEventListener('linearbits:recording-tools-state', onState);
      delete document.documentElement.dataset.linearbitsCaptureRemote;
    }
  });

  it('handles custom color, arrow styles, blur styles, count-in, letterbox, and overlays via remote commands', async () => {
    let latestSnapshot: any = null;
    const onState = (event: Event) => {
      latestSnapshot = (event as CustomEvent<any>).detail;
    };
    window.addEventListener('linearbits:recording-tools-state', onState);

    try {
      render(<RecordingTools showLauncher={false} initialOpen />);

      // 1. Custom Hex Color
      act(() => {
        window.dispatchEvent(
          new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, {
            detail: { type: 'custom-color', color: '#ff00aa' },
          }),
        );
      });
      expect(latestSnapshot?.color).toBe('#ff00aa');

      // 2. Vanish Duration
      act(() => {
        window.dispatchEvent(
          new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, {
            detail: { type: 'vanish-duration', duration: 10 },
          }),
        );
      });
      expect(latestSnapshot?.vanishDuration).toBe(10);

      // 3. Arrow Style
      act(() => {
        window.dispatchEvent(
          new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, {
            detail: { type: 'arrow-style', style: 'curved' },
          }),
        );
      });
      expect(latestSnapshot?.arrowStyle).toBe('curved');

      // 4. Blur Style
      act(() => {
        window.dispatchEvent(
          new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, {
            detail: { type: 'blur-style', style: 'pixelate' },
          }),
        );
      });
      expect(latestSnapshot?.blurStyle).toBe('pixelate');

      // 5. Letterbox Ratio
      act(() => {
        window.dispatchEvent(
          new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, {
            detail: { type: 'toggle-letterbox' },
          }),
        );
      });
      act(() => {
        window.dispatchEvent(
          new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, {
            detail: { type: 'letterbox-ratio', ratio: '2.39:1' },
          }),
        );
      });
      expect(screen.getByTestId('recording-letterbox').className).toContain('ratio-2-39-1');
      expect(latestSnapshot?.letterboxRatio).toBe('2.39:1');

      // 6. Lower Third
      act(() => {
        window.dispatchEvent(
          new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, {
            detail: { type: 'toggle-lower-third' },
          }),
        );
      });
      act(() => {
        window.dispatchEvent(
          new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, {
            detail: { type: 'set-lower-third', title: 'Grace Hopper', subtitle: 'Compilers' },
          }),
        );
      });
      expect(screen.getByTestId('recording-lower-third').textContent).toContain('Grace Hopper');
      expect(screen.getByTestId('recording-lower-third').textContent).toContain('Compilers');
      expect(latestSnapshot?.lowerThirdTitle).toBe('Grace Hopper');

      // 7. Watermark
      act(() => {
        window.dispatchEvent(
          new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, {
            detail: { type: 'toggle-watermark' },
          }),
        );
      });
      act(() => {
        window.dispatchEvent(
          new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, {
            detail: { type: 'set-watermark', text: 'STRICTLY CONFIDENTIAL' },
          }),
        );
      });
      expect(screen.getByTestId('recording-watermark').textContent).toContain(
        'STRICTLY CONFIDENTIAL',
      );
      expect(latestSnapshot?.watermarkText).toBe('STRICTLY CONFIDENTIAL');

      // 8. 3-2-1 Count-In
      act(() => {
        window.dispatchEvent(
          new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, {
            detail: { type: 'trigger-count-in', seconds: 3 },
          }),
        );
      });
      expect(document.querySelector('.recording-tools-count-in')).toBeTruthy();
      expect(latestSnapshot?.countInActive).toBe(true);

      // 9. Spotlight pulse
      act(() => {
        window.dispatchEvent(
          new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, {
            detail: { type: 'toggle-spotlight-pulse' },
          }),
        );
      });
      expect(latestSnapshot?.spotlightPulse).toBe(true);
    } finally {
      window.removeEventListener('linearbits:recording-tools-state', onState);
    }
  });

  it('restores body overflow, count-in overlay, and DOM privacy mutations on reset and unmount', () => {
    const secret = document.createElement('p');
    secret.textContent = 'token sk-abcdefghijklmnopqrst1234';
    const zapped = document.createElement('p');
    zapped.textContent = 'Banner to hide';
    appRoot.append(secret, zapped);
    document.body.style.overflow = '';

    const send = (detail: Record<string, unknown>) => {
      act(() => {
        window.dispatchEvent(new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, { detail }));
      });
    };

    const { unmount } = render(
      <RecordingTools showLauncher={false} initialOpen zoomTarget={document.body} />,
    );

    // Enable scroll lock BEFORE zoom so zoom cannot capture 'hidden' as previous overflow.
    send({ type: 'toggle-scroll-lock' });
    expect(document.body.style.overflow).toBe('hidden');
    send({ type: 'zoom-preset', scale: 1.5 });
    expect(document.body.style.overflow).toBe('hidden');
    send({ type: 'trigger-count-in', seconds: 3 });
    expect(screen.getByTestId('recording-count-in')).toBeTruthy();

    send({ type: 'reset-all' });
    expect(document.body.style.overflow).toBe('');
    expect(screen.queryByTestId('recording-count-in')).toBeNull();

    // Now re-apply DOM mutations and unmount directly without calling reset-all.
    send({ type: 'auto-redact-secrets' });
    send({ type: 'toggle-design-mode' });
    send({ type: 'select', tool: 'zap' });
    fireEvent.click(zapped);
    expect(zapped.style.display).toBe('none');
    expect(secret.style.filter).toContain('blur');
    expect(document.designMode).toBe('on');

    unmount();
    expect(zapped.style.display).toBe('');
    expect(secret.style.filter).toBe('');
    expect(document.designMode).toBe('off');
  });

  it('lets the pen draw again after Escape lands in the middle of a stroke', () => {
    render(<RecordingTools />);
    fireEvent.click(screen.getByRole('button', { name: 'Open recording tools' }));
    fireEvent.click(screen.getByRole('button', { name: 'Highlight' }));
    fireEvent.pointerDown(screen.getByTestId('recording-capture'), {
      button: 0,
      buttons: 1,
      pointerId: 31,
      clientX: 80,
      clientY: 90,
    });
    fireEvent.pointerMove(screen.getByTestId('recording-capture'), {
      buttons: 1,
      pointerId: 31,
      clientX: 150,
      clientY: 90,
    });
    // Escape unmounts the capture surface before the pointer comes up.
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('recording-capture')).toBeNull();
    expect(screen.queryByTestId('recording-ink')).toBeNull();
    // The half-drawn stroke is not left painted outside history either.
    expect(screen.queryByTestId('recording-ink-live')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Highlight' }));
    const capture = screen.getByTestId('recording-capture');
    fireEvent.pointerDown(capture, {
      button: 0,
      buttons: 1,
      pointerId: 32,
      clientX: 80,
      clientY: 200,
    });
    fireEvent.pointerMove(capture, { buttons: 1, pointerId: 32, clientX: 150, clientY: 200 });
    fireEvent.pointerUp(capture, { button: 0, pointerId: 32, clientX: 170, clientY: 200 });
    expect(screen.getByTestId('recording-ink').querySelectorAll('polyline')).toHaveLength(1);
  });

  it('drops a half-drawn stroke on pointercancel and when a remote switches to a stamp mid-stroke', () => {
    render(<RecordingTools showLauncher={false} initialOpen />);
    const send = (detail: Record<string, unknown>) => {
      act(() => {
        window.dispatchEvent(new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, { detail }));
      });
    };
    const capture = () => screen.getByTestId('recording-capture');
    const startStroke = (pointerId: number) => {
      fireEvent.pointerDown(capture(), {
        button: 0,
        buttons: 1,
        pointerId,
        clientX: 60,
        clientY: 70,
      });
      fireEvent.pointerMove(capture(), { buttons: 1, pointerId, clientX: 160, clientY: 70 });
      expect(screen.getByTestId('recording-ink-live')).toBeTruthy();
    };
    send({ type: 'select', tool: 'pen' });
    startStroke(71);
    fireEvent.pointerCancel(capture(), { pointerId: 71 });
    expect(screen.queryByTestId('recording-ink-live')).toBeNull();

    startStroke(72);
    // The stamp tool keeps the capture surface, so the pointer still comes up on it.
    send({ type: 'stamp-char', stamp: '★' });
    expect(screen.queryByTestId('recording-ink-live')).toBeNull();
    fireEvent.pointerUp(capture(), { button: 0, pointerId: 72, clientX: 180, clientY: 70 });
    expect(screen.queryByTestId('recording-ink')).toBeNull();

    send({ type: 'select', tool: 'pen' });
    startStroke(73);
    fireEvent.pointerUp(capture(), { button: 0, pointerId: 73, clientX: 180, clientY: 70 });
    expect(screen.getByTestId('recording-ink').querySelectorAll('polyline')).toHaveLength(1);
  });

  it('blurs a secret JSX splits across text nodes, and only the element holding it', async () => {
    const local = 'owner';
    const domain = 'linearbits.io';
    const before = document.createElement('div');
    appRoot.appendChild(before);
    render(
      <section data-testid="profile-card">
        <h2>Account</h2>
        <span data-testid="split-email">
          {local}@{domain}
        </span>
      </section>,
      { container: before },
    );
    expect(screen.getByTestId('split-email').childNodes.length).toBeGreaterThan(1);
    render(<RecordingTools showLauncher={false} initialOpen />);
    act(() => {
      window.dispatchEvent(
        new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, {
          detail: { type: 'auto-redact-secrets' },
        }),
      );
    });
    expect(screen.getByTestId('split-email').style.filter).toContain('blur');
    expect(screen.getByTestId('profile-card').style.filter).toBe('');

    // Rendered after redaction is on, split across an inline element and text.
    const after = document.createElement('div');
    appRoot.appendChild(after);
    render(
      <article data-testid="signed-in-card">
        <p data-testid="signed-in">
          Signed in as <b>{local}</b>@{domain}
        </p>
        <p>Plenty of other words that stay readable.</p>
      </article>,
      { container: after },
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByTestId('signed-in').style.filter).toContain('blur');
    expect(screen.getByTestId('signed-in-card').style.filter).toBe('');
    expect(after.style.filter).toBe('');
  });

  it('keeps auto-redact on when a remote clicks Blur secrets after a route change left nothing blurred', async () => {
    const first = document.createElement('span');
    first.textContent = 'owner@linearbits.io';
    appRoot.appendChild(first);
    render(<RecordingTools showLauncher={false} initialOpen />);
    const redact = () =>
      act(() => {
        window.dispatchEvent(
          new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, {
            detail: { type: 'auto-redact-secrets' },
          }),
        );
      });
    redact();
    expect(first.style.filter).toContain('blur');

    // The page navigates away: nothing is blurred, so the dock's chip goes dark.
    await act(async () => {
      first.remove();
      await Promise.resolve();
    });
    expect(first.style.filter).toBe('');
    // The presenter clicks the dark chip to turn protection on.
    redact();
    const later = document.createElement('li');
    later.textContent = 'Bearer abcdefghijklmnopqrstuvwxyz';
    await act(async () => {
      appRoot.appendChild(later);
      await Promise.resolve();
    });
    expect(later.style.filter).toContain('blur');
  });

  it('numbers step badges from the steps on screen after undo and an undone clear', () => {
    render(<RecordingTools />);
    fireEvent.click(screen.getByRole('button', { name: 'Open recording tools' }));
    fireEvent.click(screen.getByRole('button', { name: /Step badge/i }));
    const place = (pointerId: number, clientX: number) => {
      const capture = screen.getByTestId('recording-capture');
      fireEvent.pointerDown(capture, { button: 0, buttons: 1, pointerId, clientX, clientY: 140 });
      fireEvent.pointerUp(capture, { button: 0, pointerId, clientX, clientY: 140 });
    };
    const ink = () => screen.getByTestId('recording-ink').textContent ?? '';
    place(41, 100);
    place(42, 160);
    fireEvent.click(screen.getByRole('button', { name: 'Undo last action' }));
    place(43, 220);
    expect(ink()).toContain('②');
    expect(ink()).not.toContain('③');

    act(() => {
      window.dispatchEvent(
        new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, { detail: { type: 'clear' } }),
      );
    });
    fireEvent.click(screen.getByRole('button', { name: 'Undo last action' }));
    fireEvent.click(screen.getByRole('button', { name: /Step badge/i }));
    place(44, 280);
    expect(ink()).toContain('③');
    expect(ink().match(/①/g)).toHaveLength(1);
  });

  it('keeps redacting secrets that render after auto-redact is turned on, and only their own element', async () => {
    const wrapper = document.createElement('div');
    const later = document.createElement('li');
    appRoot.appendChild(wrapper);
    render(<RecordingTools showLauncher={false} initialOpen />);
    act(() => {
      window.dispatchEvent(
        new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, {
          detail: { type: 'auto-redact-secrets' },
        }),
      );
    });
    later.textContent = 'Signed in as owner@linearbits.io';
    await act(async () => {
      wrapper.appendChild(later);
      await Promise.resolve();
    });
    expect(later.style.filter).toContain('blur');
    // The wrapper around the secret stays readable.
    expect(wrapper.style.filter).toBe('');
    expect(appRoot.style.filter).toBe('');

    act(() => {
      window.dispatchEvent(
        new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, {
          detail: { type: 'auto-redact-secrets' },
        }),
      );
    });
    expect(later.style.filter).toBe('');
  });

  it('re-renders only the live layers, not the overlay root, while drawing and moving the cursor', () => {
    render(<RecordingTools />);
    fireEvent.click(screen.getByRole('button', { name: 'Open recording tools' }));
    fireEvent.click(screen.getByRole('tab', { name: /Optics/i }));
    fireEvent.click(screen.getByRole('button', { name: /Reading guide/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Highlight' }));
    const capture = screen.getByTestId('recording-capture');
    fireEvent.pointerDown(capture, {
      button: 0,
      buttons: 1,
      pointerId: 51,
      clientX: 40,
      clientY: 90,
    });

    const drawing = rootRenders.count;
    for (let i = 1; i <= 25; i += 1) {
      fireEvent.pointerMove(capture, {
        buttons: 1,
        pointerId: 51,
        clientX: 40 + i * 6,
        clientY: 90 + i,
      });
    }
    expect(rootRenders.count).toBe(drawing);
    // The live layers did follow the pointer.
    const liveStroke = screen.getByTestId('recording-ink-live').querySelector('polyline');
    expect(liveStroke?.getAttribute('points')).toContain('190,115');
    expect(screen.getByTestId('recording-reading-guide').style.top).toBe('115px');

    fireEvent.pointerUp(capture, { button: 0, pointerId: 51, clientX: 200, clientY: 115 });
    expect(rootRenders.count).toBeGreaterThan(drawing);
    expect(screen.queryByTestId('recording-ink-live')).toBeNull();
    expect(screen.getByTestId('recording-ink').querySelectorAll('polyline')).toHaveLength(1);

    const hovering = rootRenders.count;
    for (let i = 0; i < 10; i += 1) {
      fireEvent.pointerMove(document.body, { clientX: 300 + i, clientY: 200 + i });
    }
    expect(rootRenders.count).toBe(hovering);
    expect(screen.getByTestId('recording-reading-guide').style.top).toBe('209px');
  });

  it('previews a dragged shape and region in the live layer and commits them on release', () => {
    render(<RecordingTools showLauncher={false} initialOpen />);
    const send = (detail: Record<string, unknown>) => {
      act(() => {
        window.dispatchEvent(new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, { detail }));
      });
    };
    send({ type: 'select', tool: 'arrow' });
    const capture = () => screen.getByTestId('recording-capture');
    fireEvent.pointerDown(capture(), {
      button: 0,
      buttons: 1,
      pointerId: 61,
      clientX: 20,
      clientY: 30,
    });
    fireEvent.pointerMove(capture(), { buttons: 1, pointerId: 61, clientX: 120, clientY: 80 });
    const preview = screen.getByTestId('recording-ink-live');
    expect(preview.querySelector('line')?.getAttribute('x2')).toBe('120');
    expect(preview.querySelector('marker')?.id).toBe('recording-arrow-head-live');
    fireEvent.pointerUp(capture(), { button: 0, pointerId: 61, clientX: 140, clientY: 90 });
    expect(screen.queryByTestId('recording-ink-live')).toBeNull();
    expect(screen.getByTestId('recording-ink').querySelector('line')?.getAttribute('x2')).toBe(
      '140',
    );

    send({ type: 'select', tool: 'blur' });
    fireEvent.pointerDown(capture(), {
      button: 0,
      buttons: 1,
      pointerId: 62,
      clientX: 50,
      clientY: 50,
    });
    fireEvent.pointerMove(capture(), { buttons: 1, pointerId: 62, clientX: 150, clientY: 110 });
    const box = document.querySelector<HTMLElement>('.recording-tools-selection');
    expect(box?.style.width).toBe('100px');
    fireEvent.pointerUp(capture(), { button: 0, pointerId: 62, clientX: 150, clientY: 110 });
    expect(document.querySelector('.recording-tools-selection')).toBeNull();
    expect(screen.getAllByTestId('recording-blur-box')).toHaveLength(1);
  });
});
