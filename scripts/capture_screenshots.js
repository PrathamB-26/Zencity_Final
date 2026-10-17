const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const pages = [
  { name: 'landing_daylight', url: 'http://localhost:5173/?theme=light', scheme: 'light' },
  { name: 'landing_nightshift', url: 'http://localhost:5173/?theme=dark', scheme: 'dark' },
  { name: 'track_daylight', url: 'http://localhost:5173/track?theme=light', scheme: 'light' },
  { name: 'track_nightshift', url: 'http://localhost:5173/track?theme=dark', scheme: 'dark' },
  { name: 'login_daylight', url: 'http://localhost:5173/login?theme=light', scheme: 'light' },
  { name: 'login_nightshift', url: 'http://localhost:5173/login?theme=dark', scheme: 'dark' },
  { name: 'register_daylight', url: 'http://localhost:5173/register?theme=light', scheme: 'light' },
  { name: 'register_nightshift', url: 'http://localhost:5173/register?theme=dark', scheme: 'dark' },
  { name: 'notfound_nightshift', url: 'http://localhost:5173/non-existent-page-404?theme=dark', scheme: 'dark' }
];

pages.forEach(p => {
  const out = path.resolve(__dirname, '..', 'screenshot_' + p.name + '.png');
  const tempProfile = path.resolve(__dirname, '..', '.chrome-temp-' + p.scheme);
  const schemeFlag = `--force-prefers-color-scheme=${p.scheme}`;
  const cmd = `"${chrome}" --headless=new --disable-gpu --user-data-dir="${tempProfile}" --window-size=1280,820 ${schemeFlag} --virtual-time-budget=6000 --screenshot="${out}" ${p.url}`;
  try {
    execSync(cmd, { timeout: 20000 });
    const stat = fs.statSync(out);
    console.log(`[PASS] Captured ${p.name} (${stat.size} bytes) -> ${out}`);
  } catch (err) {
    console.error(`[FAIL] ${p.name}:`, err.message);
  }
});
