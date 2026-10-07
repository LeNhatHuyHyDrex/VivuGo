import { createHash } from 'node:crypto';

/** Parameters included in a Cloudinary upload signature. */
export type CloudinarySignParams = Record<string, string | number>;

/**
 * Builds a Cloudinary signed-upload signature (Upload API §Authentication):
 * the alphabetically sorted `key=value` pairs of every signed parameter, joined with `&`,
 * followed directly by the API secret, hashed with SHA-1 and returned as lowercase hex.
 *
 * `file`, `api_key`, `signature`, `resource_type` and `cloud_name` are never part of the signed
 * payload — the caller only passes the params that are (folder, timestamp, public_id, preset…).
 */
export function buildCloudinarySignature(params: CloudinarySignParams, apiSecret: string): string {
  const payload = Object.keys(params)
    .filter((key) => params[key] !== undefined && params[key] !== null && `${params[key]}` !== '')
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return createHash('sha1').update(`${payload}${apiSecret}`).digest('hex');
}
