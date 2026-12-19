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
 * Hash password using Argon2id and return raw Base64 string
 */
export async function hashPasswordRaw(password, salt) {
  const keyLength = 32;
  const passwordBytes = new TextEncoder().encode(password);
  
  const keyHashBytes = await argon2id({
    password: passwordBytes,
    salt: salt,
    parallelism: 1,
    iterations: 3,
    memorySize: 65536,
    hashLength: keyLength,
    outputType: 'binary'
  });

  const base64 = bufferToBase64(keyHashBytes);
  passwordBytes.fill(0); // Sweep password from RAM
  keyHashBytes.fill(0); // Sweep hash from RAM
  return base64;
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
 * Encrypt a JSON object using AES-GCM
 * Returns { ciphertextBase64, ivBase64 }
 */
export async function encryptVault(dataObj, cryptoKey) {
  const iv = generateRandomBytes(IV_SIZE);
  const dataString = JSON.stringify(dataObj);
  const dataBytes = new TextEncoder().encode(dataString);

  const encryptedBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv },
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
 * Decrypt a JSON object using AES-GCM
 */
export async function decryptVault(ciphertextBase64, ivBase64, cryptoKey) {
  const ciphertextBuffer = base64ToBuffer(ciphertextBase64);
  const ivBuffer = base64ToBuffer(ivBase64);

  try {
    const decryptedBuffer = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: ivBuffer },
      cryptoKey,
      ciphertextBuffer
    );
    const dataString = new TextDecoder().decode(decryptedBuffer);
    
    // Sweep decrypted array buffer from RAM by wrapping it in Uint8Array
    const sweepView = new Uint8Array(decryptedBuffer);
    sweepView.fill(0);
    
    return JSON.parse(dataString);
  } catch (error) {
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
