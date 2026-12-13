export const TOOL_STATUS_VALUES = ['ACTIVE', 'FLAGGED', 'DELETED'] as const;
export const TOOL_VISIBILITY_VALUES = ['PRIVATE', 'UNLISTED', 'PUBLIC'] as const;
export const TOOL_VERSION_KIND_VALUES = ['SPEC', 'CODE'] as const;

export const MAX_RECORDS_PER_AUTHOR_PER_TOOL = 5000;
export const MAX_RECORD_BYTES = 16384;
export const MAX_TOOLS_GUEST = 100;
export const MAX_TOOLS_MEMBER = 1000;
export const MAX_PROMPT_LENGTH = 4000;
