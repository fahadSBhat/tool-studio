import { z } from 'zod';
import { PALETTE_ATTRIBUTE, paletteGuide, paletteOf, resolveUiImport } from './ui-kit.ts';
import type { Issue } from './verify.ts';

export const MAX_CODE_BYTES = 60_000;
export const MAX_TEXT_LENGTH = 500;
export const MAX_STORAGE_FIELDS = 20;

const key = z.string().regex(/^[a-z][A-Za-z0-9_]{0,39}$/, 'Keys start with a lowercase letter');

export const codeFieldSchema = z.strictObject({
  key,
  label: z.string().min(1).max(80),
  type: z.enum(['number', 'text', 'boolean']),
  required: z.boolean().default(false),
  maxLength: z.number().int().min(1).max(MAX_TEXT_LENGTH).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
});

/** What a code tool declares about itself. `storage` is the shape of every record it may save. */
export const codeManifestSchema = z.strictObject({
  title: z.string().min(1).max(120),
  tagline: z.string().max(200).optional(),
  category: z.enum(['finance', 'health', 'planning', 'productivity', 'other']).default('other'),
  tags: z.array(z.string().max(30)).max(8).default([]),
  storage: z
    .strictObject({
      collection: z.string().regex(/^[a-z][a-z0-9_-]{0,39}$/),
      label: z.string().min(1).max(80),
      fields: z.array(codeFieldSchema).min(1).max(MAX_STORAGE_FIELDS),
    })
    .nullable()
    .default(null),
});

export type CodeField = z.output<typeof codeFieldSchema>;
export type CodeManifest = z.output<typeof codeManifestSchema>;

type Rule = { code: string; pattern: RegExp; message: string };

/**
 * Static rules for generated TSX. They give the repair loop precise feedback and are a second line of
 * defence. What actually contains the code is the sandbox: no same-origin, a strict CSP, and a message
 * bridge that checks its sender.
 */
const RULES: Rule[] = [
  {
    code: 'E_CODE_NETWORK',
    pattern:
      /\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts|RTCPeerConnection|Worker|SharedWorker|ServiceWorker)\b/,
    message:
      'Network calls and workers are not allowed. Keep everything in the component and save with toolStore.',
  },
  {
    code: 'E_CODE_EVAL',
    pattern:
      /\beval\s*\(|\bnew\s+Function\b|\bFunction\s*\(|\b(?:setTimeout|setInterval)\s*\(\s*['"`]/,
    message: 'eval, new Function and string timers are not allowed.',
  },
  {
    code: 'E_CODE_STORAGE',
    pattern:
      /\b(localStorage|sessionStorage|indexedDB|openDatabase|caches)\b|document\s*\.\s*cookie|navigator\s*\.\s*storage/,
    message: 'Browser storage is not available. Save data with toolStore.save(...).',
  },
  {
    code: 'E_CODE_ESCAPE',
    pattern:
      /\b(?:window\s*\.\s*)?(?:parent|top|opener|frames)\s*(?:\.|\[)|window\s*\.\s*open\b|\bpostMessage\b|\bdocument\s*\.\s*domain\b|\blocation\s*(?:\.\s*(?:href|assign|replace|reload)\b|=)/,
    message:
      'Touching the parent window, navigation and postMessage are not allowed. Use toolStore for saving.',
  },
  {
    code: 'E_CODE_EXTERNAL',
    pattern:
      /https?:\/\/|(?:src|href|action|poster|formaction)\s*=\s*["'{]?\s*["'`]?\s*\/\/|url\(\s*["']?\s*\/\//i,
    message: 'External URLs are not allowed. Everything must be inside the component.',
  },
  {
    code: 'E_CODE_HTML_INJECTION',
    pattern:
      /dangerouslySetInnerHTML|\.(?:innerHTML|outerHTML)\b|insertAdjacentHTML|document\s*\.\s*write/,
    message: 'Raw HTML injection is not allowed. Render with JSX.',
  },
  {
    code: 'E_CODE_EMBED',
    pattern: /<\s*(?:iframe|object|embed|frame|frameset|applet|base|link|script|meta)\b/i,
    message: 'iframe, object, embed, base, link, script and meta elements are not allowed.',
  },
  {
    code: 'E_CODE_IMPORT',
    pattern: /\bimport\s*\(|\brequire\s*\(/,
    message:
      'Dynamic imports and require are not allowed. Use static imports from the allowed list.',
  },
];

const ALLOWED_IMPORTS_TEXT =
  "Allowed imports: 'react', 'lucide-react' (listed icons only), '@/lib/utils' (cn only) and " +
  "'@/components/ui/<name>' for the listed components. No other packages, files or CSS.";

const STATIC_IMPORT = /\b(import|export)\s+(?:type\s+)?([^'";]*?)\s*from\s*['"]([^'"]+)['"]/g;
const BARE_IMPORT = /\bimport\s*['"]([^'"]+)['"]/g;

/** `{ A, B as C, type D }` to ['A', 'B', 'D']: the names asked for, not what they are called locally. */
const namedImports = (clause: string): string[] => {
  const braces = /\{([^}]*)\}/.exec(clause)?.[1];
  if (!braces) return [];
  return braces
    .split(',')
    .map((part) =>
      part
        .trim()
        .replace(/^type\s+/, '')
        .split(/\s+as\s+/)[0]
        ?.trim(),
    )
    .filter((name): name is string => Boolean(name));
};

const closeNames = (name: string, names: readonly string[]): string[] => {
  const lower = name.toLowerCase();
  return names
    .filter(
      (other) =>
        other.toLowerCase().startsWith(lower.slice(0, 3)) ||
        lower.startsWith(other.toLowerCase().slice(0, 3)),
    )
    .slice(0, 6);
};

/**
 * Theme colours that are backgrounds, not text. `bg-secondary` and `border-border` are fine, but `text-secondary`
 * is the same colour as a panel, so the words vanish into it (seen in testing: a dark green title on a dark
 * green card). The lookahead keeps real text colours such as `text-muted-foreground` and `text-primary` legal.
 */
const SURFACE_AS_TEXT =
  /(?:^|[\s"'`:])text-(secondary|accent|muted|card|popover|background|border|input|ring)(?![\w-])/;

const scanSurfaceText = (source: string): Issue[] => {
  const match = SURFACE_AS_TEXT.exec(source);
  if (!match) return [];
  const surface = match[1] ?? '';
  return [
    {
      code: 'E_CODE_TEXT_COLOUR',
      path: 'source',
      message: `text-${surface} is a background colour, not a text colour, so the text cannot be read. For text use text-foreground, text-muted-foreground, text-primary, text-${surface === 'secondary' || surface === 'accent' ? `${surface}-foreground (only on a bg-${surface} panel)` : 'foreground'} or text-destructive.`,
    },
  ];
};

/** A `data-palette` that names a colour family Tailwind does not have would do nothing, so it is an error. */
const scanPalette = (source: string): Issue[] => {
  const written = PALETTE_ATTRIBUTE.exec(source)?.[1];
  if (written === undefined || paletteOf(source)) return [];
  return [
    {
      code: 'E_CODE_PALETTE',
      path: 'source',
      message: `data-palette="${written}" is not valid. Write two colour names separated by a space, the primary then the secondary, from: ${paletteGuide()}.`,
    },
  ];
};

/** Checks every static import against the allowed UI kit, with feedback precise enough to repair from. */
const scanImports = (source: string): Issue[] => {
  const issues: Issue[] = [];
  const seen = new Set<string>();
  const add = (code: string, message: string) => {
    if (seen.has(message)) return;
    seen.add(message);
    issues.push({ code, path: 'source', message });
  };

  for (const match of source.matchAll(STATIC_IMPORT)) {
    const [, keyword, clause = '', path = ''] = match;
    const target = resolveUiImport(path);
    if (!target) {
      add('E_CODE_IMPORT', `Cannot import "${path}". ${ALLOWED_IMPORTS_TEXT}`);
      continue;
    }
    if (target.kind === 'react' || keyword === 'export') continue;
    const trimmed = clause.trim().replace(/^type\s+/, '');
    if (trimmed.startsWith('*') || !trimmed.startsWith('{')) {
      add(
        'E_CODE_UI_EXPORT',
        `Import from '${path}' with named imports only, like \`import { Name } from '${path}'\`.`,
      );
      continue;
    }
    for (const name of namedImports(trimmed)) {
      if ((target.names as readonly string[]).includes(name)) continue;
      const close = closeNames(name, target.names);
      add(
        'E_CODE_UI_EXPORT',
        target.kind === 'icons'
          ? `"${name}" is not an available icon.${close.length ? ` Similar available icons: ${close.join(', ')}.` : ''} Use only the listed icons.`
          : `"${name}" is not exported by '${path}'. Available there: ${target.names.join(', ')}.`,
      );
    }
  }
  for (const match of source.matchAll(BARE_IMPORT)) {
    add(
      'E_CODE_IMPORT',
      `Cannot import "${match[1] ?? ''}" for its side effects. ${ALLOWED_IMPORTS_TEXT}`,
    );
  }
  return issues;
};

export function scanCode(source: string, manifest: CodeManifest | null = null): Issue[] {
  const issues: Issue[] = [];
  const bytes = new TextEncoder().encode(source).length;
  if (bytes === 0) {
    return [{ code: 'E_CODE_EMPTY', path: 'source', message: 'The component is empty.' }];
  }
  if (bytes > MAX_CODE_BYTES) {
    issues.push({
      code: 'E_CODE_SIZE',
      path: 'source',
      message: `The component is larger than ${MAX_CODE_BYTES / 1000} KB. Make it smaller.`,
    });
  }
  if (!/\bexport\s+default\b/.test(source)) {
    issues.push({
      code: 'E_CODE_NO_DEFAULT',
      path: 'source',
      message: 'Export the component with `export default function App() { ... }`.',
    });
  }
  for (const rule of RULES) {
    const match = rule.pattern.exec(source);
    if (match) {
      issues.push({
        code: rule.code,
        path: 'source',
        message: `${rule.message} (found "${match[0].trim().slice(0, 40)}")`,
      });
    }
  }
  issues.push(...scanImports(source), ...scanPalette(source), ...scanSurfaceText(source));
  if (manifest?.storage && !/\btoolStore\s*\.\s*save\s*\(/.test(source)) {
    issues.push({
      code: 'E_CODE_STORE_UNUSED',
      path: 'source',
      message: 'The manifest declares storage but the component never calls toolStore.save(...).',
    });
  }
  return issues;
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export type RecordCheck =
  { ok: true; data: Record<string, number | string | boolean> } | { ok: false; issues: Issue[] };

/** Checks one saved record against the manifest. Unknown keys, wrong types and out-of-range values are rejected. */
export function validateCodeRecord(manifest: CodeManifest, raw: unknown): RecordCheck {
  const storage = manifest.storage;
  if (!storage) {
    return {
      ok: false,
      issues: [{ code: 'E_RECORD_NO_STORAGE', path: '', message: 'This tool does not save data' }],
    };
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {
      ok: false,
      issues: [{ code: 'E_RECORD_SHAPE', path: '', message: 'A record must be an object' }],
    };
  }
  const input = raw as Record<string, unknown>;
  const issues: Issue[] = [];
  const out: Record<string, number | string | boolean> = {};
  const known = new Set(storage.fields.map((field) => field.key));
  for (const name of Object.keys(input)) {
    if (!known.has(name)) {
      issues.push({
        code: 'E_RECORD_UNKNOWN_KEY',
        path: name,
        message: `"${name}" is not a saved field`,
      });
    }
  }
  for (const field of storage.fields) {
    const value = Object.hasOwn(input, field.key) ? input[field.key] : undefined;
    if (value === undefined || value === null || value === '') {
      if (field.required) {
        issues.push({
          code: 'E_RECORD_REQUIRED',
          path: field.key,
          message: `${field.label} is required`,
        });
      }
      continue;
    }
    if (field.type === 'number') {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        issues.push({
          code: 'E_RECORD_TYPE',
          path: field.key,
          message: `${field.label} must be a number`,
        });
      } else if (
        (field.min !== undefined && value < field.min) ||
        (field.max !== undefined && value > field.max)
      ) {
        issues.push({
          code: 'E_RECORD_RANGE',
          path: field.key,
          message: `${field.label} is out of range`,
        });
      } else {
        out[field.key] = value;
      }
    } else if (field.type === 'boolean') {
      if (typeof value !== 'boolean') {
        issues.push({
          code: 'E_RECORD_TYPE',
          path: field.key,
          message: `${field.label} must be true or false`,
        });
      } else {
        out[field.key] = value;
      }
    } else if (typeof value !== 'string') {
      issues.push({
        code: 'E_RECORD_TYPE',
        path: field.key,
        message: `${field.label} must be text`,
      });
    } else {
      const text = value.replace(CONTROL, '').trim();
      if (text.length > (field.maxLength ?? MAX_TEXT_LENGTH)) {
        issues.push({
          code: 'E_RECORD_RANGE',
          path: field.key,
          message: `${field.label} is too long`,
        });
      } else if (text.length > 0) {
        out[field.key] = text;
      } else if (field.required) {
        issues.push({
          code: 'E_RECORD_REQUIRED',
          path: field.key,
          message: `${field.label} is required`,
        });
      }
    }
  }
  return issues.length > 0 ? { ok: false, issues } : { ok: true, data: out };
}
