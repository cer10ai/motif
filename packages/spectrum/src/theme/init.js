// Runs before first paint (blocking, external for CSP) so a stored theme never flashes.
// Keep in sync with applyTheme() in theme.ts; theme.test.tsx asserts they agree.
;(function () {
  try {
    var preference = localStorage.getItem('c10-theme')
    if (preference !== 'light' && preference !== 'dark') return
    document.documentElement.setAttribute('data-theme', preference)
    var metas = document.querySelectorAll('meta[name="theme-color"][data-c10-scheme]')
    for (var i = 0; i < metas.length; i++) {
      metas[i].setAttribute(
        'media',
        metas[i].getAttribute('data-c10-scheme') === preference ? 'all' : 'not all',
      )
    }
  } catch {
    // Storage blocked: fall back to the system preference.
  }
})()
