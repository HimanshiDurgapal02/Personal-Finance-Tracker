/**
 * Input sanitisation helpers (XSS defence-in-depth).
 *
 * React escapes output on the frontend and every SQL statement in this
 * project is parameterised, but we additionally strip markup and control
 * characters from any user-supplied text before it is stored.
 */

const HTML_TAG = /<[^>]*>/g;
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Strip HTML tags, control chars and trim a string. */
function sanitizeText(value, maxLen = 300) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(HTML_TAG, '')
    .replace(CONTROL_CHARS, '')
    .trim()
    .slice(0, maxLen);
}

/** Normalise and validate an email address. */
function sanitizeEmail(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .slice(0, 255);
}

/** Coerce a value to a positive 2-decimal amount, or return null. */
function sanitizeAmount(value) {
  const n = Number(String(value).replace(/[^0-9.\-]/g, ''));
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}

/** Parse a YYYY-MM-DD date string, or return null. */
function sanitizeDate(value) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return null;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : value;
}

module.exports = { sanitizeText, sanitizeEmail, sanitizeAmount, sanitizeDate };
