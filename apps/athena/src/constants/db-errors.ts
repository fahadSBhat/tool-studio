/** PostgreSQL SQLSTATE codes. https://www.postgresql.org/docs/current/errcodes-appendix.html */
export const UNIQUE_VIOLATION = '23505';
export const FOREIGN_KEY_VIOLATION = '23503';
/** Raised instead of 23503 when a foreign key is declared `ON DELETE RESTRICT`. */
export const RESTRICT_VIOLATION = '23001';
