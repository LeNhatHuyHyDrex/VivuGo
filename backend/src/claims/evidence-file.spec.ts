import {
  detectEvidenceMime,
  evidenceExtension,
  isAllowedExtension,
  MAX_EVIDENCE_FILES,
} from './evidence-file';

const PDF = Buffer.concat([Buffer.from('%PDF-1.7'), Buffer.alloc(8)]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const WEBP = Buffer.concat([
  Buffer.from('RIFF', 'latin1'),
  Buffer.from([0x1a, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'latin1'),
  Buffer.alloc(4),
]);

describe('evidence magic-byte detection', () => {
  it('detects each accepted format from its signature', () => {
    expect(detectEvidenceMime(PDF)).toBe('application/pdf');
    expect(detectEvidenceMime(JPEG)).toBe('image/jpeg');
    expect(detectEvidenceMime(PNG)).toBe('image/png');
    expect(detectEvidenceMime(WEBP)).toBe('image/webp');
  });

  it('returns null for unknown or truncated content', () => {
    expect(detectEvidenceMime(Buffer.from('not-a-real-file'))).toBeNull();
    expect(detectEvidenceMime(Buffer.from('%PDF'))).toBeNull();
    expect(detectEvidenceMime(Buffer.alloc(0))).toBeNull();
    expect(detectEvidenceMime(Buffer.from([0xff, 0xd8]))).toBeNull();
  });

  it('derives the extension and enforces the MIME/extension pairing', () => {
    expect(evidenceExtension('License.PDF')).toBe('.pdf');
    expect(evidenceExtension('no-extension')).toBe('');
    expect(isAllowedExtension('application/pdf', '.pdf')).toBe(true);
    expect(isAllowedExtension('image/jpeg', '.jpeg')).toBe(true);
    expect(isAllowedExtension('image/png', '.pdf')).toBe(false);
    expect(isAllowedExtension('application/pdf', '')).toBe(false);
  });

  it('rejects an unrecognized client MIME type without throwing', () => {
    expect(isAllowedExtension('application/octet-stream', '.pdf')).toBe(false);
    expect(isAllowedExtension('', '.pdf')).toBe(false);
    expect(isAllowedExtension('text/html', '.pdf')).toBe(false);
  });

  it('caps evidence files per claim', () => {
    expect(MAX_EVIDENCE_FILES).toBeGreaterThan(0);
  });
});
