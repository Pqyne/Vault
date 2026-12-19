/**
 * Generate a cryptographically unbiased random password using Rejection Sampling
 * to eliminate modulo bias.
 */
export function generateSecurePassword(length, charset) {
  if (!charset || charset.length === 0 || length <= 0) return '';

  const charsetLen = charset.length;
  const maxValid = Math.floor(0x100000000 / charsetLen) * charsetLen;
  let result = '';

  while (result.length < length) {
    const needed = length - result.length;
    const chunk = new Uint32Array(Math.max(needed * 2, 16));
    window.crypto.getRandomValues(chunk);
    for (let i = 0; i < chunk.length && result.length < length; i++) {
      if (chunk[i] < maxValid) {
        result += charset.charAt(chunk[i] % charsetLen);
      }
    }
  }

  return result;
}
