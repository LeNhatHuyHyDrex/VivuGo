import { SettingsService } from './settings.module';
import { defaultWebsiteSettings, mergeWebsiteSettings } from './settings.types';

describe('SettingsService (website settings)', () => {
  it('returns defaults without Prisma', async () => {
    const service = new SettingsService();
    const settings = await service.get();
    expect(settings.siteName).toBe('VivuGo');
    expect(settings.chatbotEnabled).toBe(true);
  });

  it('updates merge over defaults without Prisma (no persistence)', async () => {
    const service = new SettingsService();
    const updated = await service.update({ siteName: 'VivuGo Travel', chatbotEnabled: false });
    expect(updated.siteName).toBe('VivuGo Travel');
    expect(updated.chatbotEnabled).toBe(false);
    expect(updated.slogan).toBe(defaultWebsiteSettings().slogan);
  });

  it('mergeWebsiteSettings tolerates corrupt JSON shapes', () => {
    expect(mergeWebsiteSettings(null)).toEqual(defaultWebsiteSettings());
    expect(mergeWebsiteSettings('nonsense')).toEqual(defaultWebsiteSettings());
    expect(mergeWebsiteSettings([1, 2])).toEqual(defaultWebsiteSettings());
    const partial = mergeWebsiteSettings({ siteName: 'X', socialLinks: { facebook: 'fb' } });
    expect(partial.siteName).toBe('X');
    expect(partial.socialLinks.facebook).toBe('fb');
    expect(partial.accentColor).toBe(defaultWebsiteSettings().accentColor);
  });
});
