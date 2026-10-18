// The shipped HTML shell: these properties live in index.html and public/theme-init.js
// rather than in components, so they are checked on the files themselves.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

describe('index.html', () => {
  it('declares the doctype, language and responsive viewport', () => {
    expect(html).toMatch(/<!doctype html>/i);
    expect(html).toMatch(/<html lang="en"/i);
    expect(html).toMatch(/<meta name="viewport" content="[^"]*width=device-width/i);
  });

  it('has a title and a description for search results', () => {
    expect(html).toMatch(/<title>[^<]*ZenCity[^<]*<\/title>/i);
    expect(html).toMatch(/<meta name="description" content="[^"]+"/i);
  });

  it('sets the theme from an external script before first paint (the CSP forbids inline scripts)', () => {
    expect(html).toContain('<script src="/theme-init.js"></script>');
    expect(html).not.toMatch(/<script>(?!<\/script>)[\s\S]*?<\/script>/);
    const init = fs.readFileSync(path.join(root, 'public', 'theme-init.js'), 'utf8');
    expect(init).toContain('data-theme');
  });

  it('loads no fonts from third-party hosts', () => {
    expect(html).not.toContain('fonts.googleapis.com');
    expect(html).not.toContain('fonts.gstatic.com');
  });
});
