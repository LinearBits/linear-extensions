// LinearBits for LeetCode - Manifest V3 Content Script
(function () {
  'use strict';

  const { extractLeetCodeSlug, matchPatternRoom } = globalThis.LinearBitsRoomCatalog;

  function getProblemSlug() {
    return extractLeetCodeSlug(window.location.pathname);
  }

  let hostEl = null;
  let shadowRoot = null;
  let isDrawerOpen = false;

  let keydownBound = false;

  function setDrawerOpen(open, restoreFocus = false) {
    isDrawerOpen = open;
    const trigger = shadowRoot.getElementById('lb-open-btn');
    const close = shadowRoot.getElementById('lb-close-btn');
    const drawer = shadowRoot.getElementById('lb-drawer');
    const backdrop = shadowRoot.getElementById('lb-backdrop');
    trigger.setAttribute('aria-expanded', String(open));
    drawer.classList.toggle('is-open', open);
    backdrop.classList.toggle('is-open', open);
    drawer.toggleAttribute('inert', !open);
    if (restoreFocus) (open ? close : trigger).focus();
  }

  function onDrawerKeydown(event) {
    if (!isDrawerOpen || !hostEl?.isConnected) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setDrawerOpen(false, true);
      return;
    }
    if (event.key !== 'Tab') return;
    const drawer = shadowRoot.getElementById('lb-drawer');
    const controls = drawer.querySelectorAll('button:not([disabled]), a[href]');
    if (controls.length === 0) return;
    const first = controls[0];
    const last = controls[controls.length - 1];
    const focused = shadowRoot.activeElement;
    if (!drawer.contains(focused) || focused === (event.shiftKey ? first : last)) {
      event.preventDefault();
      event.stopPropagation();
      (event.shiftKey ? last : first).focus();
    }
  }

  function initOverlay() {
    if (!document.body || document.getElementById('linearbits-extension-host')) return;

    hostEl = document.createElement('div');
    hostEl.id = 'linearbits-extension-host';
    hostEl.style.display = getProblemSlug() ? '' : 'none';
    document.body.appendChild(hostEl);

    shadowRoot = hostEl.attachShadow({ mode: 'open' });
    mountOverlay();
    updateRoom(getProblemSlug());

    if (!keydownBound) {
      keydownBound = true;
      document.addEventListener('keydown', onDrawerKeydown, true);
    }
  }

  function mountOverlay() {
    shadowRoot.innerHTML = `
      <style>
        :host {
          all: initial;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          color-scheme: dark;
        }
        .lb-trigger {
          position: fixed;
          bottom: 24px;
          right: 24px;
          z-index: 2147483647;
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 10px 18px;
          border-radius: 9999px;
          background: #09090b;
          border: 1px solid #38bdf8;
          color: #f4f4f5;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          box-shadow: 0 8px 32px rgba(0, 0, 0, 0.6), 0 0 14px rgba(56, 189, 248, 0.4);
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .lb-trigger:hover {
          transform: translateY(-2px);
          background: #18181b;
          border-color: #7dd3fc;
          box-shadow: 0 12px 36px rgba(0, 0, 0, 0.7), 0 0 20px rgba(56, 189, 248, 0.6);
        }
        .lb-drawer-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.65);
          backdrop-filter: blur(4px);
          z-index: 2147483646;
          opacity: 0;
          pointer-events: none;
          transition: opacity 0.25s ease;
        }
        .lb-drawer-backdrop.is-open {
          opacity: 1;
          pointer-events: auto;
        }
        .lb-drawer {
          position: fixed;
          top: 0;
          right: 0;
          bottom: 0;
          width: 400px;
          max-width: 90vw;
          background: #0c0d12;
          border-left: 1px solid rgba(255, 255, 255, 0.12);
          box-shadow: -10px 0 40px rgba(0, 0, 0, 0.8);
          z-index: 2147483647;
          transform: translateX(100%);
          visibility: hidden;
          transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
          display: flex;
          flex-direction: column;
          box-sizing: border-box;
          color: #e4e4e7;
        }
        .lb-drawer.is-open {
          transform: translateX(0);
          visibility: visible;
        }
        .lb-drawer-header {
          padding: 18px 20px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          align-items: center;
          justify-content: space-between;
          background: rgba(255, 255, 255, 0.02);
        }
        .lb-brand {
          display: flex;
          align-items: center;
          gap: 8px;
          font-weight: 700;
          font-size: 14px;
          color: #fff;
          letter-spacing: -0.01em;
        }
        .lb-brand-badge {
          background: rgba(56, 189, 248, 0.15);
          color: #38bdf8;
          font-size: 10px;
          font-weight: 700;
          padding: 2px 6px;
          border-radius: 4px;
          border: 1px solid rgba(56, 189, 248, 0.3);
          text-transform: uppercase;
        }
        .lb-close {
          background: none;
          border: none;
          color: #a1a1aa;
          font-size: 20px;
          cursor: pointer;
          padding: 4px 8px;
          border-radius: 6px;
          line-height: 1;
        }
        .lb-close:hover {
          color: #fff;
          background: rgba(255, 255, 255, 0.1);
        }
        .lb-drawer-body {
          padding: 20px;
          overflow-y: auto;
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        .lb-section-title {
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: #38bdf8;
          margin-bottom: 6px;
        }
        .lb-room-title {
          font-size: 20px;
          font-weight: 800;
          color: #fafafa;
          margin: 0 0 4px 0;
          line-height: 1.2;
        }
        .lb-meta {
          font-size: 12px;
          color: #a1a1aa;
        }
        .lb-card {
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 8px;
          padding: 14px;
        }
        .lb-invariant-code {
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          font-size: 12px;
          background: #000;
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 6px;
          padding: 10px;
          color: #34d399;
          word-break: break-word;
        }
        .lb-cue {
          font-size: 13px;
          line-height: 1.5;
          color: #d4d4d8;
        }
        .lb-cta-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          width: 100%;
          box-sizing: border-box;
          padding: 12px 16px;
          border-radius: 8px;
          background: #38bdf8;
          color: #000;
          font-size: 13px;
          font-weight: 700;
          text-decoration: none;
          text-align: center;
          transition: all 0.2s ease;
          box-shadow: 0 4px 14px rgba(56, 189, 248, 0.4);
        }
        .lb-cta-btn:hover {
          background: #7dd3fc;
          transform: translateY(-1px);
        }
        .lb-guarantee {
          font-size: 11px;
          color: #a1a1aa;
          text-align: center;
          line-height: 1.4;
        }
      </style>

      <button type="button" class="lb-trigger" id="lb-open-btn" aria-label="Open LinearBits Memory Room" aria-controls="lb-drawer" aria-expanded="false">
        <span>🏛️</span>
        <span>LinearBits Room</span>
      </button>

      <div class="lb-drawer-backdrop" id="lb-backdrop"></div>

      <div class="lb-drawer" id="lb-drawer" role="dialog" aria-modal="true" aria-label="LinearBits Spatial Memory Room" inert>
        <div class="lb-drawer-header">
          <div class="lb-brand">
            <span>LinearBits</span>
            <span class="lb-brand-badge">Memory Room</span>
          </div>
          <button type="button" class="lb-close" id="lb-close-btn" aria-label="Close drawer">×</button>
        </div>

        <div class="lb-drawer-body">
          <div>
            <div class="lb-section-title">Spatial Pattern</div>
            <h2 class="lb-room-title" id="lb-room-title"></h2>
            <div class="lb-meta" id="lb-room-guide"></div>
          </div>

          <div class="lb-card">
            <div class="lb-section-title">Spatial Anchor Landmark</div>
            <p class="lb-cue" id="lb-room-cue"></p>
          </div>

          <div class="lb-card">
            <div class="lb-section-title">Core Invariant Rule</div>
            <div class="lb-invariant-code" id="lb-room-invariant"></div>
          </div>

          <a id="lb-room-link" target="_blank" rel="noopener noreferrer" class="lb-cta-btn">
            Walk this Room in 3D (3 min) →
          </a>

          <div class="lb-guarantee">
            🛡️ <strong>Interview Day Screen Guarantee</strong>: Zero blanking under real screen share pressure with spaced spatial loci.
          </div>
        </div>
      </div>
    `;

    shadowRoot.getElementById('lb-open-btn').onclick = () => setDrawerOpen(true, true);
    shadowRoot.getElementById('lb-close-btn').onclick = () => setDrawerOpen(false, true);
    shadowRoot.getElementById('lb-backdrop').onclick = () => setDrawerOpen(false, true);
  }

  function updateRoom(slug) {
    const { roomTitle, character, district, spatialCue, invariant, roomUrl } = matchPatternRoom(slug);
    shadowRoot.getElementById('lb-room-title').textContent = roomTitle;
    shadowRoot.getElementById('lb-room-guide').textContent = `Guide: ${character} · ${district}`;
    shadowRoot.getElementById('lb-room-cue').textContent = spatialCue;
    shadowRoot.getElementById('lb-room-invariant').textContent = invariant;
    shadowRoot.getElementById('lb-room-link').href = roomUrl;
  }

  let lastHref = window.location.href;
  let lastSlug = getProblemSlug();
  let syncTimer = null;
  let syncTimerIsRaf = false;

  function cancelScheduledSync() {
    if (syncTimer === null) return;
    if (syncTimerIsRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(syncTimer);
    } else {
      clearTimeout(syncTimer);
    }
    syncTimer = null;
    syncTimerIsRaf = false;
  }

  function hasPendingOverlayWork() {
    return !shadowRoot || !hostEl || !hostEl.isConnected || window.location.href !== lastHref;
  }

  function syncOverlayUrl() {
    cancelScheduledSync();
    if (!shadowRoot) {
      initOverlay();
      if (shadowRoot) {
        lastHref = window.location.href;
        lastSlug = getProblemSlug();
      }
      return;
    } else if (hostEl && !hostEl.isConnected && document.body) {
      document.body.appendChild(hostEl);
    } else if (window.location.href === lastHref) {
      return;
    }
    lastHref = window.location.href;
    const slug = getProblemSlug();
    if (slug === lastSlug) return;
    lastSlug = slug;
    hostEl.style.display = slug ? '' : 'none';
    if (!slug) setDrawerOpen(false);
    updateRoom(slug);
  }

  function scheduleSyncOverlay() {
    if (syncTimer !== null || !hasPendingOverlayWork()) return;
    if (typeof requestAnimationFrame === 'function') {
      syncTimerIsRaf = true;
      syncTimer = requestAnimationFrame(syncOverlayUrl);
    } else {
      syncTimerIsRaf = false;
      syncTimer = setTimeout(syncOverlayUrl, 0);
    }
  }

  new MutationObserver(scheduleSyncOverlay).observe(document, { subtree: true, childList: true });
  window.navigation?.addEventListener('currententrychange', syncOverlayUrl);
  window.addEventListener('popstate', syncOverlayUrl);
  window.addEventListener('hashchange', syncOverlayUrl);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initOverlay);
  } else {
    initOverlay();
  }
})();
