(() => {
  try {
    const mode = window.localStorage.getItem('batonai.ui.themeMode.v1');
    const prefersDark =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    const resolved = mode === 'dark' || (mode !== 'light' && prefersDark) ? 'dark' : 'light';
    document.documentElement.dataset.theme = resolved;
  } catch {
    // Ignore restricted storage access before application bootstrap.
  }
})();
