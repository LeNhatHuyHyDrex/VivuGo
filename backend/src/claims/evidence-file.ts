import { ClaimEvidence } from './claim.types';

/** MIME types the claim evidence route accepts. */
export type EvidenceMimeType = ClaimEvidence['mimeType'];

/** Allowed extension(s) per accepted MIME type — a file must match its declared type. */
export const EVIDENCE_MIME_EXTENSIONS: Record<EvidenceMimeType, readonly string[]> = {
  'application/pdf': ['.pdf'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
};

/** Fallback per-file cap; the service prefers `UPLOAD_MAX_SIZE_MB` when configured. */
export const DEFAULT_MAX_EVIDENCE_BYTES = 10 * 1024 * 1024;

/** Upper bound on evidence files per claim (API_CONTRACT §3B "số lượng tối đa"). */
export const MAX_EVIDENCE_FILES = 10;

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * Sniffs the real content type from the file signature (magic bytes).
 *
 * The client-declared `Content-Type` / `mimetype` is never trusted: the service compares this
 * detected value against the declared type and rejects any mismatch. Returns `null` for content
 * that matches none of the accepted formats.
 */
export function detectEvidenceMime(content: Buffer): EvidenceMimeType | null {
  if (content.length >= 5 && content.subarray(0, 5).toString('latin1') === '%PDF-') {
    return 'application/pdf';
  }
  if (content.length >= 3 && content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff) {
    return 'image/jpeg';
  }
  if (content.length >= 8 && content.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return 'image/png';
  }
  if (
    content.length >= 12 &&
    content.subarray(0, 4).toString('latin1') === 'RIFF' &&
    content.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

/** Lowercase extension including the dot, or an empty string when the name has none. */
export function evidenceExtension(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot < 0 ? '' : filename.slice(dot).toLowerCase();
}

/**
 * True when the extension is one of the extensions allowed for the given MIME type.
 *
 * `mimeType` is typed as `string` because it comes straight from the client-declared multipart
 * `Content-Type`; an unrecognized type is simply not allowed rather than an error.
 */
export function isAllowedExtension(mimeType: string, extension: string): boolean {
  const allowed = EVIDENCE_MIME_EXTENSIONS[mimeType as EvidenceMimeType];
  return Array.isArray(allowed) && allowed.includes(extension);
}
