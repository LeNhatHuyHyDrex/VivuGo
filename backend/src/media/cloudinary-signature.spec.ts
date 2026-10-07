import { buildCloudinarySignature } from './cloudinary-signature';

describe('buildCloudinarySignature', () => {
  it('matches the Cloudinary documentation vector', () => {
    // https://cloudinary.com/documentation/upload_images#generating_authentication_signatures
    expect(buildCloudinarySignature({ public_id: 'sample', timestamp: 1315060510 }, 'abcd')).toBe(
      'c3470533147774275dd37996cc4d0e68fd03cd4f'
    );
  });

  it('sorts keys alphabetically regardless of insertion order', () => {
    const sorted = buildCloudinarySignature(
      { folder: 'vivugo/avatars', public_id: 'abc', timestamp: 1700000000 },
      'test-secret'
    );
    const shuffled = buildCloudinarySignature(
      { timestamp: 1700000000, public_id: 'abc', folder: 'vivugo/avatars' },
      'test-secret'
    );
    expect(sorted).toBe('164438317da3bd762a0d0d08365e881c1343784f');
    expect(shuffled).toBe(sorted);
  });

  it('drops empty params so an absent preset never changes the signature payload', () => {
    expect(buildCloudinarySignature({ folder: 'vivugo/uploads', upload_preset: '' }, 's')).toBe(
      buildCloudinarySignature({ folder: 'vivugo/uploads' }, 's')
    );
  });
});
