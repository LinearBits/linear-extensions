/** Exports the live SVG annotation overlay as a downloadable PNG (with clipboard copy) or SVG file. */
export async function exportPngSnapshot(
  portalTarget?: Element | DocumentFragment | undefined,
): Promise<void> {
  const svgEl = (portalTarget ?? document).querySelector('[data-testid="recording-ink"]');
  if (!svgEl) return;
  const exportSvg = svgEl.cloneNode(true) as SVGSVGElement;
  exportSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  // The on-page layer is sized by CSS, which the serialized copy loses: without
  // its own size the image falls back to 300×150 and the ink lands as a thumbnail.
  const width = window.innerWidth;
  const height = window.innerHeight;
  exportSvg.setAttribute('width', String(width));
  exportSvg.setAttribute('height', String(height));
  const content = exportSvg.outerHTML;
  const blob = new Blob([content], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = width * (window.devicePixelRatio || 1);
    canvas.height = height * (window.devicePixelRatio || 1);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(window.devicePixelRatio || 1, window.devicePixelRatio || 1);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((pngBlob) => {
        if (!pngBlob) return;
        void (async () => {
          if (navigator.clipboard && 'ClipboardItem' in window) {
            try {
              await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
            } catch {
              // Ignore clipboard failure and continue to download
            }
          }
          const pngUrl = URL.createObjectURL(pngBlob);
          const link = document.createElement('a');
          link.href = pngUrl;
          link.download = `linearbits-take-${Date.now()}.png`;
          link.click();
          window.setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
        })();
      }, 'image/png');
    }
    URL.revokeObjectURL(url);
  };
  img.onerror = () => URL.revokeObjectURL(url);
  img.src = url;
}

export function exportSvgSnapshot(portalTarget?: Element | DocumentFragment | undefined): void {
  const svgEl = (portalTarget ?? document).querySelector('[data-testid="recording-ink"]');
  const exportSvg = svgEl?.cloneNode(true) as SVGSVGElement | undefined;
  exportSvg?.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const content = exportSvg
    ? exportSvg.outerHTML
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${window.innerWidth} ${window.innerHeight}"></svg>`;
  const blob = new Blob([content], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `linearbits-annotations-${Date.now()}.svg`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
