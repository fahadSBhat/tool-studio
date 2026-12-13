export const TOOL_STATUS_VALUES = ['ACTIVE', 'FLAGGED', 'DELETED'] as const;
export const TOOL_VISIBILITY_VALUES = ['PRIVATE', 'UNLISTED', 'PUBLIC'] as const;
export const TOOL_VERSION_KIND_VALUES = ['SPEC', 'CODE'] as const;

export const MAX_RECORDS_PER_AUTHOR_PER_TOOL = 5000;
export const MAX_RECORD_BYTES = 16384;
export const MAX_TOOLS_GUEST = 100;
export const MAX_TOOLS_MEMBER = 1000;
export const MAX_PROMPT_LENGTH = 4000;

/** Guardrails: each person's daily allowance of model-built versions, and how fast they may save results. */
export const MAX_BUILDS_PER_DAY_GUEST = 20;
export const MAX_BUILDS_PER_DAY_MEMBER = 100;
export const MAX_RECORD_WRITES_PER_MINUTE = 30;
