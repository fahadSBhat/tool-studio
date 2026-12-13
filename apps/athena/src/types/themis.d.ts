// `@studio/themis` is consumed as TypeScript source and its APP_CONSTANTS reads `window`, which
// the Node-only `lib` of this app does not declare. Remove this once themis stops referencing it.
declare const window: unknown;
