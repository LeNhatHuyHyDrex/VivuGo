import { redact } from './redact.util';

describe('redact', () => {
  it('redacts sensitive keys recursively', () => {
    expect(
      redact({
        password: 'secret',
        nested: { apiKey: 'key', safe: 'ok' },
        items: [{ authorization: 'Bearer token' }],
      }),
    ).toEqual({
      password: '[REDACTED]',
      nested: { apiKey: '[REDACTED]', safe: 'ok' },
      items: [{ authorization: '[REDACTED]' }],
    });
  });

  it('masks common PII keys without exposing the full value', () => {
    const result = redact({ email: 'traveler@example.com', phone_number: '+84123456789' });
    expect(result).toEqual({ email: 'tr********m', phone_number: '+8********9' });
  });

  it('scrubs JWT tokens embedded in strings', () => {
    const result = redact('Authorization: Bearer eyJabc12345678.defghijk12345678.lmnopqr12345678');
    expect(result).toBe('Authorization: Bearer [REDACTED]');
  });

  it('scrubs Supabase publishable keys embedded in strings', () => {
    const result = redact('connect with sb_publishable_AbCdEfGhIjKlMnOpQrStUv_key');
    expect(result).toBe('connect with [REDACTED]');
  });

  it('preserves non-sensitive values and nullish values', () => {
    expect(redact({ count: 2, enabled: true, value: null })).toEqual({ count: 2, enabled: true, value: null });
  });
});
