import { describe, expect, it } from 'vitest';

import { codeManifestSchema, scanCode, validateCodeRecord } from './code.ts';

const good = `import { useState } from 'react';

export default function App() {
  const [text, setText] = useState('');
  return <button onClick={() => toolStore.save({ text })}>Save {text}</button>;
}`;

const manifest = codeManifestSchema.parse({
  title: 'Notes',
  storage: {
    collection: 'notes',
    label: 'Notes',
    fields: [
      { key: 'title', label: 'Title', type: 'text', required: true, maxLength: 20 },
      { key: 'rating', label: 'Rating', type: 'number', min: 1, max: 5 },
      { key: 'done', label: 'Done', type: 'boolean' },
    ],
  },
});

const codes = (source: string) => scanCode(source, null).map((issue) => issue.code);
const wrap = (body: string) => `export default function App() {\n${body}\nreturn <div />;\n}`;

describe('scanCode', () => {
  it('accepts a normal component that uses toolStore', () => {
    expect(scanCode(good, null)).toEqual([]);
  });

  it.each([
    ['fetch', "fetch('/x')", 'E_CODE_NETWORK'],
    ['XMLHttpRequest', 'new XMLHttpRequest()', 'E_CODE_NETWORK'],
    ['WebSocket', "new WebSocket('x')", 'E_CODE_NETWORK'],
    ['sendBeacon', "navigator.sendBeacon('x', 'y')", 'E_CODE_NETWORK'],
    ['worker', "new Worker('x')", 'E_CODE_NETWORK'],
    ['eval', "eval('1')", 'E_CODE_EVAL'],
    ['new Function', "new Function('return 1')", 'E_CODE_EVAL'],
    ['string timer', "setTimeout('alert(1)', 10)", 'E_CODE_EVAL'],
    ['localStorage', "localStorage.setItem('a','b')", 'E_CODE_STORAGE'],
    ['cookie', 'document.cookie', 'E_CODE_STORAGE'],
    ['indexedDB', "indexedDB.open('x')", 'E_CODE_STORAGE'],
    ['parent', "parent.document.title = 'x'", 'E_CODE_ESCAPE'],
    ['window.top', 'window.top.location', 'E_CODE_ESCAPE'],
    ['window.open', "window.open('x')", 'E_CODE_ESCAPE'],
    ['postMessage', "postMessage('x', '*')", 'E_CODE_ESCAPE'],
    ['navigation', "location.href = 'x'", 'E_CODE_ESCAPE'],
    ['https url', "const u = 'https://evil.example/x'", 'E_CODE_EXTERNAL'],
    ['protocol relative', '<img src="//evil.example/x.png" />', 'E_CODE_EXTERNAL'],
    ['innerHTML', "document.body.innerHTML = '<b>'", 'E_CODE_HTML_INJECTION'],
    [
      'dangerouslySetInnerHTML',
      '<div dangerouslySetInnerHTML={{ __html: x }} />',
      'E_CODE_HTML_INJECTION',
    ],
    ['document.write', "document.write('x')", 'E_CODE_HTML_INJECTION'],
    ['iframe', '<iframe src="x" />', 'E_CODE_EMBED'],
    ['script tag', '<script>1</script>', 'E_CODE_EMBED'],
    ['dynamic import', "import('x')", 'E_CODE_IMPORT'],
    ['require', "require('fs')", 'E_CODE_IMPORT'],
  ])('rejects %s', (_name, body, expected) => {
    expect(codes(wrap(body))).toContain(expected);
  });

  it('allows only react imports', () => {
    expect(codes(`import x from 'lodash';\n${wrap('')}`)).toContain('E_CODE_IMPORT');
    expect(codes(`import { useState, useEffect } from "react";\n${wrap('')}`)).toEqual([]);
  });

  it('requires a default export and rejects empty or oversized source', () => {
    expect(codes('const App = () => <div />;')).toContain('E_CODE_NO_DEFAULT');
    expect(codes('')).toEqual(['E_CODE_EMPTY']);
    expect(codes(wrap('//' + 'x'.repeat(70_000)))).toContain('E_CODE_SIZE');
  });

  it('reports a manifest that declares storage but never saves', () => {
    const issues = scanCode(wrap(''), manifest);

    expect(issues.map((issue) => issue.code)).toContain('E_CODE_STORE_UNUSED');
    expect(scanCode(good, manifest)).toEqual([]);
  });

  it('gives every issue a path and a readable message', () => {
    const [issue] = scanCode(wrap("fetch('x')"), null);

    expect(issue).toMatchObject({ path: 'source' });
    expect(issue?.message).toContain('fetch');
  });
});

describe('validateCodeRecord', () => {
  it('accepts a valid record and returns clean data', () => {
    const result = validateCodeRecord(manifest, { title: '  Hello  ', rating: 4, done: true });

    expect(result).toEqual({ ok: true, data: { title: 'Hello', rating: 4, done: true } });
  });

  it.each([
    ['unknown key', { title: 'a', admin: true }, 'E_RECORD_UNKNOWN_KEY'],
    ['missing required', { rating: 3 }, 'E_RECORD_REQUIRED'],
    ['blank required', { title: '   ' }, 'E_RECORD_REQUIRED'],
    ['wrong number type', { title: 'a', rating: '4' }, 'E_RECORD_TYPE'],
    ['NaN', { title: 'a', rating: Number.NaN }, 'E_RECORD_TYPE'],
    ['Infinity', { title: 'a', rating: Number.POSITIVE_INFINITY }, 'E_RECORD_TYPE'],
    ['out of range', { title: 'a', rating: 9 }, 'E_RECORD_RANGE'],
    ['too long', { title: 'x'.repeat(21) }, 'E_RECORD_RANGE'],
    ['wrong boolean type', { title: 'a', done: 'yes' }, 'E_RECORD_TYPE'],
    ['wrong text type', { title: 5 }, 'E_RECORD_TYPE'],
  ])('rejects %s', (_name, input, expected) => {
    const result = validateCodeRecord(manifest, input);

    expect(result.ok).toBe(false);
    expect(!result.ok && result.issues.map((issue) => issue.code)).toContain(expected);
  });

  it('rejects non-objects and tools with no storage', () => {
    expect(validateCodeRecord(manifest, [1, 2]).ok).toBe(false);
    expect(validateCodeRecord(manifest, null).ok).toBe(false);
    expect(validateCodeRecord({ ...manifest, storage: null }, { a: 1 }).ok).toBe(false);
  });

  it('strips control characters from text', () => {
    const result = validateCodeRecord(manifest, { title: 'a\u0000b\u0007c' });

    expect(result).toEqual({ ok: true, data: { title: 'abc' } });
  });

  it('does not treat prototype keys as saved fields', () => {
    const result = validateCodeRecord(manifest, JSON.parse('{"title":"a","__proto__":{"x":1}}'));

    expect(result.ok).toBe(false);
  });
});
