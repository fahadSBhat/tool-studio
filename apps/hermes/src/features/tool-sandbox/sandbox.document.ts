import { BRIDGE_TIMEOUT_MS, SANDBOX_CSP } from './tool-sandbox.constants';

/**
 * Runs inside the sandbox. It is the only way the tool can reach the app: three calls that become
 * messages to the host page, which validates and performs them.
 */
export const BRIDGE_SOURCE = `(function () {
  var pending = {};
  var counter = 0;
  function call(method, args) {
    return new Promise(function (resolve, reject) {
      counter += 1;
      var id = 'r' + counter;
      var timer = setTimeout(function () {
        delete pending[id];
        reject(new Error('The app did not answer in time'));
      }, ${BRIDGE_TIMEOUT_MS});
      pending[id] = { resolve: resolve, reject: reject, timer: timer };
      window.parent.postMessage({ __toolStore: 1, id: id, method: method, args: args }, '*');
    });
  }
  window.addEventListener('message', function (event) {
    var message = event.data;
    if (event.source !== window.parent || !message || message.__toolStore !== 1) return;
    var entry = pending[message.id];
    if (!entry) return;
    delete pending[message.id];
    clearTimeout(entry.timer);
    if (message.ok) entry.resolve(message.result);
    else entry.reject(new Error(message.error || 'Something went wrong'));
  });
  Object.defineProperty(window, 'toolStore', {
    value: Object.freeze({
      save: function (data) { return call('save', [data]); },
      list: function () { return call('list', []); },
      remove: function (id) { return call('remove', [id]); }
    })
  });
})();`;

const MOUNT_SOURCE = `(function () {
  var root = document.getElementById('root');
  try {
    var React = window.React;
    var App = window.__tool.default;
    class Boundary extends React.Component {
      constructor(props) { super(props); this.state = { failed: false }; }
      static getDerivedStateFromError() { return { failed: true }; }
      render() {
        return this.state.failed
          ? React.createElement('p', null, 'This tool hit an error. Reload it and try again.')
          : this.props.children;
      }
    }
    window.__createRoot(root).render(React.createElement(Boundary, null, React.createElement(App)));
  } catch (error) {
    root.textContent = 'This tool could not start.';
  }
})();`;

/**
 * The page's own defaults. They sit in the lowest layer, declared before the tool's Tailwind layers, so
 * any Tailwind class wins over them (unlayered rules would beat every utility, for example `outline-none`).
 *
 * A tool built with Tailwind (it installs a `data-tool-css` sheet) fills the whole page, so it can paint
 * the page background itself and no frame of the theme colour shows around it. Older tools, which have no
 * such sheet, keep the page's padding.
 */
const BASE_CSS = `@layer host,theme,base,components,utilities;
@layer host{
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%}
body{font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:15px;line-height:1.5;padding:16px;background:var(--background);color:var(--foreground)}
button,input,select,textarea{font:inherit;color:inherit}
:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
html:has(style[data-tool-css]) body{padding:0}
}`;

/** A closing script tag inside inline script would end it early, so it is escaped. */
const inline = (script: string) => script.replace(/<\/(script)/gi, '<\\/$1');

export type SandboxInput = {
  /** React, as one script (from the API). */
  runtime: string;
  /** The tool's compiled script. */
  compiled: string;
  /** Theme variables as `--name: value;` declarations. */
  themeCss: string;
  /** Whether the app is in dark mode, which turns on the `dark:` classes. */
  dark?: boolean;
};

export const buildSandboxDocument = ({
  runtime,
  compiled,
  themeCss,
  dark = false,
}: SandboxInput): string =>
  [
    `<!doctype html><html${dark ? ' class="dark"' : ''}><head><meta charset="utf-8">`,
    `<meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP}">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<style>:root{color-scheme:light dark;${themeCss}}${BASE_CSS}</style>`,
    '</head><body><div id="root"></div>',
    `<script>${inline(runtime)}</script>`,
    `<script>${inline(BRIDGE_SOURCE)}</script>`,
    `<script>${inline(compiled)}</script>`,
    `<script>${inline(MOUNT_SOURCE)}</script>`,
    '</body></html>',
  ].join('');
