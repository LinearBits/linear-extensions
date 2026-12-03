// LinearBits for LeetCode - Manifest V3 Content Script
(function () {
  'use strict';

  const { extractLeetCodeSlug, matchPatternRoom } = globalThis.LinearBitsRoomCatalog;
  const { mountRoomOverlay } = globalThis.LinearBitsRoomOverlay;

  function getProblemSlug() {
    return extractLeetCodeSlug(window.location.pathname);
  }

  let hostEl = null;
  let shadowRoot = null;
  let overlay = null;

  let keydownBound = false;

  function onDrawerKeydown(event) {
    if (hostEl?.isConnected) overlay?.handleKeydown(event);
  }

  function initOverlay() {
    if (!document.body || document.getElementById('linearbits-extension-host')) return;

    hostEl = document.createElement('div');
    hostEl.id = 'linearbits-extension-host';
    hostEl.style.display = getProblemSlug() ? '' : 'none';
    document.body.appendChild(hostEl);

    shadowRoot = hostEl.attachShadow({ mode: 'open' });
    overlay = mountRoomOverlay(shadowRoot);
    overlay.updateRoom(matchPatternRoom(getProblemSlug()));

    if (!keydownBound) {
      keydownBound = true;
      document.addEventListener('keydown', onDrawerKeydown, true);
    }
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
    if (!slug) overlay.setOpen(false);
    overlay.updateRoom(matchPatternRoom(slug));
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
