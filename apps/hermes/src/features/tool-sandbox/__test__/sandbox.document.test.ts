import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { BRIDGE_SOURCE, buildSandboxDocument } from '../sandbox.document';
import { SANDBOX_CSP, SANDBOX_FLAGS, THEME_VARIABLES } from '../tool-sandbox.constants';

const build = (compiled = 'window.__tool={default:function(){}};') =>
  buildSandboxDocument({ runtime: 'window.React={};', compiled, themeCss: '--background:white;' });

describe('sandbox document', () => {
  it('starts with a strict content security policy', () => {
    const html = build();

    expect(html).toContain(`http-equiv="Content-Security-Policy" content="${SANDBOX_CSP}"`);
    expect(html.indexOf('Content-Security-Policy')).toBeLessThan(html.indexOf('<script>'));
  });

  it.each([
    "default-src 'none'",
    "connect-src 'none'",
    "form-action 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    "worker-src 'none'",
    "base-uri 'none'",
  ])('denies by policy: %s', (directive) => {
    expect(SANDBOX_CSP).toContain(directive);
  });

  it('never allows remote sources in the policy', () => {
    expect(SANDBOX_CSP).not.toMatch(/https?:|\*|'unsafe-eval'/);
  });

  it('runs the runtime, the bridge, the tool and the mount in that order', () => {
    const html = build('window.__tool=MARK;');
    const order = ['window.React={}', 'window.parent.postMessage', 'MARK', '__createRoot'].map(
      (part) => html.indexOf(part),
    );

    expect(order.every((index) => index > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('cannot be broken out of by a closing script tag in the tool code', () => {
    const html = build("window.__tool={default:()=>'</script><img src=x onerror=alert(1)>'};");

    expect(html).not.toContain("'</script><img");
    expect(html).toContain('<\\/script>');
    expect(html.match(/<script>/g)?.length).toBe(4);
    expect(html.match(/<\/script>/g)?.length).toBe(4);
  });

  it('puts the theme variables in the page', () => {
    expect(build()).toContain(':root{color-scheme:light dark;--background:white;}');
  });

  it('turns on the dark: classes only in dark mode', () => {
    const input = { runtime: 'r', compiled: 'c', themeCss: '' };

    expect(buildSandboxDocument({ ...input, dark: true })).toContain('<html class="dark">');
    expect(buildSandboxDocument(input)).toContain('<html>');
  });

  it("keeps the page's own defaults below every Tailwind layer, so classes win", () => {
    const html = build();

    expect(html).toContain('@layer host,theme,base,components,utilities;');
    expect(html).toMatch(/@layer host\{[\s\S]*box-sizing:border-box[\s\S]*\}/);
    // Nothing outside a layer, where it would beat every utility class.
    const css = /<style>([\s\S]*?)<\/style>/.exec(html)?.[1] ?? '';
    expect(css.replace(/@layer host\{[\s\S]*\n\}/, '')).not.toMatch(/box-sizing|outline/);
  });

  it('lets a Tailwind tool paint the whole page, and leaves older tools their padding', () => {
    const html = build();

    expect(html).toContain('html:has(style[data-tool-css]) body{padding:0}');
    // The padding stays the default; only a page that carries the tool sheet loses it.
    expect(html).toMatch(/body\{font-family[^}]*padding:16px/);
  });

  it('copies every variable the UI kit theme defines, and no others', () => {
    const global = readFileSync(
      join(process.cwd(), '..', '..', 'packages', 'iris', 'src', 'styles', 'global.css'),
      'utf8',
    );
    const root = /:root\s*\{([\s\S]*?)\n\}/.exec(global)?.[1] ?? '';
    const defined = [...root.matchAll(/--([a-z-]+)\s*:/g)].map((match) => match[1]);

    expect([...THEME_VARIABLES].sort()).toEqual([...defined].sort());
  });

  it('exposes only save, list and remove, and freezes them', () => {
    expect(BRIDGE_SOURCE).toContain('Object.freeze');
    expect(BRIDGE_SOURCE).toContain("call('save'");
    expect(BRIDGE_SOURCE).toContain("call('list'");
    expect(BRIDGE_SOURCE).toContain("call('remove'");
    expect(BRIDGE_SOURCE).toContain('event.source !== window.parent');
  });
});

describe('sandbox flags', () => {
  it('allows scripts and forms only', () => {
    expect(SANDBOX_FLAGS.split(' ').sort()).toEqual(['allow-forms', 'allow-scripts']);
  });

  it.each([
    'allow-same-origin',
    'allow-popups',
    'allow-popups-to-escape-sandbox',
    'allow-modals',
    'allow-top-navigation',
    'allow-top-navigation-by-user-activation',
    'allow-downloads',
    'allow-presentation',
    'allow-pointer-lock',
    'allow-orientation-lock',
  ])('never grants %s', (flag) => {
    expect(SANDBOX_FLAGS).not.toContain(flag);
  });

  it('keeps forms from sending anything because the policy denies form actions', () => {
    expect(SANDBOX_FLAGS).toContain('allow-forms');
    expect(SANDBOX_CSP).toContain("form-action 'none'");
  });
});
