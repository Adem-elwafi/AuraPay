/** Height of the fixed top bar plus breathing room, so it never covers a section heading. */
const HEADER_OFFSET = 96;

export function getScrollBehavior(): ScrollBehavior {
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  // "instant" rather than "auto": "auto" would still animate under CSS scroll-behavior: smooth.
  return reduced ? ("instant" as ScrollBehavior) : "smooth";
}

/**
 * Scrolls to a dashboard anchor (e.g. "#transactions").
 * Some sections exist twice (mobile + "-desktop" variant) with one hidden via CSS;
 * a display:none element has no position, so pick the visible one.
 */
export function scrollToAnchor(hash: string): boolean {
  if (!hash || hash === "#") return false;
  const id = hash.replace(/^#/, "");
  const candidates = [id, `${id}-desktop`]
    .map((candidate) => document.getElementById(candidate))
    .filter((el): el is HTMLElement => el !== null);
  const target = candidates.find((el) => el.getClientRects().length > 0);
  if (!target) return false;
  const top = Math.max(0, window.scrollY + target.getBoundingClientRect().top - HEADER_OFFSET);
  window.scrollTo({ top, behavior: getScrollBehavior() });
  return true;
}

export default scrollToAnchor;
