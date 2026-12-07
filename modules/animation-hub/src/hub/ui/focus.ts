/** True when nothing holds focus: the focused control was removed or never existed. */
export function focusLost(): boolean {
  const active = document.activeElement;
  return active === null || active === document.body;
}
