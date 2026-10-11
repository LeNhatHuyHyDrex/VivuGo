import { mergeWebsiteSettings, sanitizeWebsiteUpdate } from './settings.types';

describe('website settings sanitising', () => {
  it('keeps valid fields, trims text and drops unsafe URLs/colors', () => {
    const out = sanitizeWebsiteUpdate({
      siteName: '  VivuGo  ',
      accentColor: 'red',
      logoUrl: 'javascript:alert(1)',
      faviconUrl: 'https://res.cloudinary.com/x/f.png',
      socialLinks: { facebook: 'https://fb.com/vivugo', instagram: 'not a url' },
      announcement: { enabled: true, text: 'Giảm giá', linkUrl: '/stays', tone: 'promo' },
      unknownKey: 'x',
    });
    expect(out.siteName).toBe('VivuGo');
    expect(out.accentColor).toBeUndefined();
    expect(out.logoUrl).toBeUndefined();
    expect(out.faviconUrl).toBe('https://res.cloudinary.com/x/f.png');
    expect(out.socialLinks).toEqual({ facebook: 'https://fb.com/vivugo' });
    expect(out.announcement).toEqual({ enabled: true, text: 'Giảm giá', linkUrl: '/stays', tone: 'promo' });
    expect(out).not.toHaveProperty('unknownKey');
  });

  it('clears a logo with null and merges a partial stored announcement over defaults', () => {
    expect(sanitizeWebsiteUpdate({ logoUrl: null }).logoUrl).toBeNull();
    const merged = mergeWebsiteSettings({ announcement: { enabled: true } });
    expect(merged.announcement).toMatchObject({ enabled: true, text: '', tone: 'info' });
    expect(merged.heroTitle.length).toBeGreaterThan(0);
  });
});
