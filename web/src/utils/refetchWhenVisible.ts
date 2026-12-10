/** Return `intervalMs` only when the document tab is visible; otherwise pause polling. */
export function refetchIntervalWhenVisible(intervalMs: number) {
  return () => (typeof document !== 'undefined' && document.hidden ? false : intervalMs);
}