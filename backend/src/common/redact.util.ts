/**
 * Pure redaction utility extracted from RedactingLogger for testability.
 * Matches sensitive keys in objects AND scans string values for leaked secrets.
 */

// Keys whose values must always be replaced entirely.
const SENSITIVE_KEY =
  /(authorization|token|secret|password|private[_-]?key|api[_-]?key|checksum)/i;

// Additional PII keys — values are masked (not removed) to preserve shape.
const PII_KEY =
  /^(email|phone|phone_number|displayName|name|address|dob|dateOfBirth|nationalId|citizenId|idCard)$/i;

// Patterns that look like real secrets inside free-form strings.
const SECRET_IN_STRING: RegExp[] = [
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, // JWT
  /\bsk_live_[A-Za-z0-9]{16,}\b/g, // Stripe-style live key
  /\bsb_(?:publishable|secret)_[A-Za-z0-9_-]{16,}\b/g, // Supabase key
  /\bpk_\d+\|[A-Za-z0-9_-]+\b/g, // payOS client id pattern
  /Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, // Authorization header value
];

function maskValue(value: unknown): string {
  if (typeof value !== 'string') return '[MASKED]';
  if (value.length <= 3) return '***';
  return value.slice(0, 2) + '*'.repeat(Math.min(value.length - 2, 8)) + value.slice(-1);
}

function scrubString(input: string): string {
  let result = input;
  for (const pattern of SECRET_IN_STRING) {
    result = result.replace(pattern, '[REDACTED]');
  }
  return result;
}

export function redact(value: unknown): unknown {
  if (typeof value === 'string') return scrubString(value);
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => {
        if (SENSITIVE_KEY.test(key)) return [key, '[REDACTED]'];
        if (PII_KEY.test(key)) return [key, maskValue(item)];
        return [key, redact(item)];
      }),
    );
  }
  return value;
}
