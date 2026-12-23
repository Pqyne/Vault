import { argon2id } from 'hash-wasm';

const SALT_SIZE = 16; // 16 bytes for Argon2 salt
const IV_SIZE = 12; // 12 bytes for AES-GCM IV

/**
 * Generate cryptographically secure random bytes
 */
export function generateRandomBytes(size) {
  const array = new Uint8Array(size);
  window.crypto.getRandomValues(array);
  return array;
}

/**
 * Derive an AES-GCM key from a master password using Argon2id
 * Passes raw binary bytes directly into WebCrypto without intermediate JS strings.
 */
export async function deriveMasterKey(password, salt) {
  const passwordBytes = new TextEncoder().encode(password);
  let keyHashBytes = null;
  try {
    keyHashBytes = await argon2id({
      password: passwordBytes,
      salt: salt,
      parallelism: 1,
      iterations: 3,
      memorySize: 65536,
      hashLength: 32,
      outputType: 'binary'
    });

    const key = await window.crypto.subtle.importKey(
      'raw',
      keyHashBytes,
      'AES-GCM',
      false, // not extractable for security
      ['encrypt', 'decrypt']
    );
    return key;
  } finally {
    passwordBytes.fill(0);
    if (keyHashBytes) {
      keyHashBytes.fill(0);
    }
  }
}

/**
 * Encrypt a JSON object using AES-GCM with optional AAD
 * Returns { ciphertext, iv }
 */
export async function encryptVault(dataObj, cryptoKey, aadString = '') {
  const iv = generateRandomBytes(IV_SIZE);
  const dataString = JSON.stringify(dataObj);
  const dataBytes = new TextEncoder().encode(dataString);
  const params = { name: 'AES-GCM', iv };
  if (aadString) {
    params.additionalData = new TextEncoder().encode(aadString);
  }

  const encryptedBuffer = await window.crypto.subtle.encrypt(
    params,
    cryptoKey,
    dataBytes
  );

  dataBytes.fill(0); // Sweep unencrypted vault data from RAM

  return {
    ciphertext: bufferToBase64(encryptedBuffer),
    iv: bufferToBase64(iv)
  };
}

/**
 * Decrypt a JSON object using AES-GCM with optional AAD (backward-compatible fallback)
 */
export async function decryptVault(ciphertextBase64, ivBase64, cryptoKey, aadString = '') {
  const ciphertextBuffer = base64ToBuffer(ciphertextBase64);
  const ivBuffer = base64ToBuffer(ivBase64);

  const runDecrypt = async (useAad) => {
    const params = { name: 'AES-GCM', iv: ivBuffer };
    if (useAad && aadString) {
      params.additionalData = new TextEncoder().encode(aadString);
    }
    const decryptedBuffer = await window.crypto.subtle.decrypt(
      params,
      cryptoKey,
      ciphertextBuffer
    );
    const dataString = new TextDecoder().decode(decryptedBuffer);
    const sweepView = new Uint8Array(decryptedBuffer);
    sweepView.fill(0);
    return JSON.parse(dataString);
  };

  try {
    return await runDecrypt(Boolean(aadString));
  } catch (error) {
    if (aadString) {
      try {
        return await runDecrypt(false);
      } catch {
        throw new Error('Decryption failed. Incorrect password or corrupted data.');
      }
    }
    throw new Error('Decryption failed. Incorrect password or corrupted data.');
  }
}

// Utility: ArrayBuffer <-> Base64
function bufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function base64ToBuffer(base64) {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}
