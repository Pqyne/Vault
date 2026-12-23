const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/**
 * Extract raw Base32 secret from either a plain key or an `otpauth://totp/...` URI.
 */
export function extractBase32Secret(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  if (raw.toLowerCase().startsWith('otpauth://')) {
    try {
      const url = new URL(raw);
      return (url.searchParams.get('secret') || '').trim();
    } catch {
      const match = raw.match(/[?&]secret=([^&]+)/i);
      return match ? decodeURIComponent(match[1]).trim() : '';
    }
  }
  return raw;
}

/**
 * Decode a Base32 string (RFC 4648) into a Uint8Array.
 * Ignores spaces, hyphens, and padding '='.
 */
function base32ToBytes(input) {
  const extracted = extractBase32Secret(input);
  const cleaned = extracted
    .toUpperCase()
    .replace(/[\s\-=]+/g, '');
  if (!cleaned) return null;

  let bits = '';
  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) return null;
    bits += idx.toString(2).padStart(5, '0');
  }

  const byteCount = Math.floor(bits.length / 8);
  const bytes = new Uint8Array(byteCount);
  for (let i = 0; i < byteCount; i++) {
    bytes[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  }
  return bytes;
}

/**
 * Generate a 6-digit TOTP code (RFC 6238, HMAC-SHA1, 30s period) offline via WebCrypto.
 * Returns { code: '123456', remaining: 1..30 } or null if secret is invalid.
 */
export async function generateTOTP(secret, period = 30, digits = 6) {
  const keyBytes = base32ToBytes(secret);
  if (!keyBytes || keyBytes.length === 0) return null;

  const epochSec = Math.floor(Date.now() / 1000);
  const counter = Math.floor(epochSec / period);
  const remaining = period - (epochSec % period);

  const counterBuffer = new ArrayBuffer(8);
  const counterView = new DataView(counterBuffer);
  counterView.setUint32(4, counter, false);

  try {
    const cryptoKey = await window.crypto.subtle.importKey(
      'raw',
      keyBytes,
      { name: 'HMAC', hash: 'SHA-1' },
      false,
      ['sign']
    );
    const hmac = new Uint8Array(await window.crypto.subtle.sign('HMAC', cryptoKey, counterBuffer));
    const offset = hmac[hmac.length - 1] & 0x0f;
    const binary =
      ((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff);
    const otp = (binary % 10 ** digits).toString().padStart(digits, '0');
    return { code: otp, remaining };
  } catch {
    return null;
  }
}

export function isValidTotpSecret(secret) {
  if (!secret || !secret.trim()) return true; // optional field
  const bytes = base32ToBytes(secret);
  return Boolean(bytes && bytes.length >= 4);
}
