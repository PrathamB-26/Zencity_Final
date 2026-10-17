// Runs before first paint (loaded synchronously from <head>) so there is no light flash.
// Kept as an external file because the production CSP does not allow inline scripts.
(function () {
  var theme = 'light';
  try {
    var searchParams = new URLSearchParams(window.location.search);
    var queryTheme = searchParams.get('theme');
    if (queryTheme === 'light' || queryTheme === 'dark') {
      theme = queryTheme;
      try { localStorage.setItem('zencity-theme', queryTheme); } catch (_) {}
    } else {
      var saved = localStorage.getItem('zencity-theme');
      if (saved === 'light' || saved === 'dark') {
        theme = saved;
      } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        theme = 'dark';
      }
    }
  } catch (e) {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) theme = 'dark';
  }
  document.documentElement.setAttribute('data-theme', theme);
})();
