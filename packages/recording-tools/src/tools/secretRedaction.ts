/** The recording tools' own UI, which is never redacted or rescanned. */
export const RECORDING_UI_SELECTOR = '.recording-tools-root, #linearbits-cross-site-tools';

const SECRET_PATTERN =
  /(?:[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}|sk-[a-zA-Z0-9]{16,}|ghp_[a-zA-Z0-9]{20,}|AIza[0-9A-Za-z-_]{25,}|Bearer\s+[A-Za-z0-9._-]{16,})/;
const SECRET_FIELDS = 'input, textarea, [data-secret]';
const UNRENDERED_TEXT = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE']);
/** Where a secret split across text nodes (`{local}@{domain}`) starts. */
const SECRET_FRAGMENT = /@|sk-|ghp_|AIza|Bearer/;
/** Phrasing elements: text split across them still reads as one string. */
const INLINE_TAGS = new Set([
  'A',
  'ABBR',
  'B',
  'BDI',
  'BDO',
  'BR',
  'CITE',
  'CODE',
  'DATA',
  'DFN',
  'EM',
  'I',
  'KBD',
  'MARK',
  'Q',
  'S',
  'SAMP',
  'SMALL',
  'SPAN',
  'STRONG',
  'SUB',
  'SUP',
  'TIME',
  'U',
  'VAR',
  'WBR',
]);
/** Longer inline text is prose or a container, never blurred whole for a split secret. */
const MAX_JOINED_TEXT = 320;

export type RedactedElement = { el: HTMLElement; prevFilter: string };

function holdsOnlyInlineText(el: Element): boolean {
  for (const child of el.childNodes) {
    if (child.nodeType === Node.TEXT_NODE || child.nodeType === Node.COMMENT_NODE) continue;
    if (!(child instanceof Element) || !INLINE_TAGS.has(child.tagName)) return false;
    if (!holdsOnlyInlineText(child)) return false;
  }
  return true;
}

/**
 * Blurs the element that directly holds each secret-looking text in `roots`
 * (any tag, so list items, headings and buttons count, and a wrapper is not
 * blurred whole because a secret sits somewhere inside it), plus secret-looking
 * fields. True when it blurred anything new.
 */
export function redactSecretsIn(roots: Iterable<Element>, redacted: RedactedElement[]): boolean {
  const done = new Set<Element>(redacted.map((item) => item.el));
  // Ancestors of a blurred element: a split secret is never joined across them,
  // so a paragraph is not blurred again around the element already holding one.
  const covered = new Set<Element>();
  const cover = (el: Element) => {
    for (let up = el.parentElement; up && !covered.has(up); up = up.parentElement) covered.add(up);
  };
  for (const el of done) cover(el);
  let added = false;
  const blur = (node: Element | null) => {
    if (!(node instanceof HTMLElement) || done.has(node) || UNRENDERED_TEXT.has(node.tagName)) {
      return;
    }
    if (node.closest(RECORDING_UI_SELECTOR)) return;
    redacted.push({ el: node, prevFilter: node.style.filter });
    node.style.filter = 'blur(7px)';
    done.add(node);
    cover(node);
    added = true;
  };
  for (const root of roots) {
    const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const fragments: Element[] = [];
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      const value = text.nodeValue ?? '';
      if (SECRET_PATTERN.test(value)) blur(text.parentElement);
      else if (text.parentElement && SECRET_FRAGMENT.test(value)) {
        fragments.push(text.parentElement);
      }
    }
    // A secret JSX renders as adjacent text nodes (`{local}@{domain}`) matches only
    // joined: the smallest element around it holding nothing but inline text, and
    // a short run of it, is the one that holds the secret.
    for (const start of fragments) {
      let el: Element | null = start;
      for (let depth = 0; el && depth < 4; depth += 1) {
        if (done.has(el) || covered.has(el) || el === el.ownerDocument.body) break;
        const joined = el.textContent ?? '';
        if (joined.length > MAX_JOINED_TEXT) break;
        if (holdsOnlyInlineText(el) && SECRET_PATTERN.test(joined)) {
          blur(el);
          break;
        }
        if (!INLINE_TAGS.has(el.tagName)) break;
        el = el.parentElement;
      }
    }
    const fields = Array.from(root.querySelectorAll(SECRET_FIELDS));
    if (root.matches(SECRET_FIELDS)) fields.unshift(root);
    for (const field of fields) {
      if (
        field.hasAttribute('data-secret') ||
        (field instanceof HTMLInputElement &&
          (field.type === 'password' || SECRET_PATTERN.test(field.value))) ||
        (field instanceof HTMLTextAreaElement && SECRET_PATTERN.test(field.value))
      ) {
        blur(field);
      }
    }
  }
  return added;
}
