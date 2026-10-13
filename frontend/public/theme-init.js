// Runs before first paint (loaded synchronously from <head>) so there is no light flash.
// Kept as an external file because the production CSP does not allow inline scripts.
(function () {
  var theme = 'light';
  try {
    var saved = localStorage.getItem('zencity-theme');
    if (saved === 'light' || saved === 'dark') {
      theme = saved;
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      theme = 'dark';
    }
  } catch (e) {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) theme = 'dark';
  }
  document.documentElement.setAttribute('data-theme', theme);
})();
