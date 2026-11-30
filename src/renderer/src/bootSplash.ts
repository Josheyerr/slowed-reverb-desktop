const MIN_VISIBLE_MS = 1000
const FAILSAFE_MS = 4000
let hidden = false

/** Fade out the HTML boot splash from index.html (idempotent). */
export function hideBootSplash(): void {
  if (hidden) return
  hidden = true
  const el = document.getElementById('boot')
  if (!el) return
  const wait = Math.max(0, MIN_VISIBLE_MS - performance.now())
  window.setTimeout(() => {
    el.classList.add('is-done')
    window.setTimeout(() => el.remove(), 600)
  }, wait)
}

// Never leave the splash up if something goes wrong during startup.
window.setTimeout(hideBootSplash, FAILSAFE_MS)
