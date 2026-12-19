import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import test from 'node:test';

// Provide minimal browser globals for CryptoEngine in Node.js test runtime
if (!globalThis.window) {
  globalThis.window = {
    crypto: webcrypto,
    btoa: (str) => Buffer.from(str, 'binary').toString('base64'),
    atob: (b64) => Buffer.from(b64, 'base64').toString('binary'),
  };
}

const {
  generateRandomBytes,
  hashPasswordRaw,
  deriveMasterKey,
  encryptVault,
  decryptVault,
} = await import('../src/crypto/CryptoEngine.js');

test('generateRandomBytes returns requested length and random output', () => {
  const a = generateRandomBytes(16);
  const b = generateRandomBytes(16);
  assert.equal(a.length, 16);
  assert.equal(b.length, 16);
  assert.notDeepEqual(Buffer.from(a), Buffer.from(b));
});

test('hashPasswordRaw (Argon2id) is deterministic for same password and salt', async () => {
  const salt = new Uint8Array(16).fill(7);
  const h1 = await hashPasswordRaw('StrongMasterPass!123', salt);
  const h2 = await hashPasswordRaw('StrongMasterPass!123', salt);
  const h3 = await hashPasswordRaw('DifferentPass!123', salt);
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
  assert.equal(Buffer.from(h1, 'base64').length, 32);
});

test('deriveMasterKey produces non-extractable AES-GCM 256-bit key', async () => {
  const salt = generateRandomBytes(16);
  const key = await deriveMasterKey('StrongMasterPass!123', salt);
  assert.equal(key.algorithm.name, 'AES-GCM');
  assert.equal(key.algorithm.length, 256);
  assert.equal(key.extractable, false);
});

test('encryptVault and decryptVault round-trip JSON data with unique IVs', async () => {
  const salt = generateRandomBytes(16);
  const key = await deriveMasterKey('StrongMasterPass!123', salt);
  const payload = [{ id: 1, title: 'Example', username: 'user@example.test', password: 'secret' }];

  const enc1 = await encryptVault(payload, key);
  const enc2 = await encryptVault(payload, key);
  assert.notEqual(enc1.iv, enc2.iv);
  assert.notEqual(enc1.ciphertext, enc2.ciphertext);

  const dec = await decryptVault(enc1.ciphertext, enc1.iv, key);
  assert.deepEqual(dec, payload);
});

test('decryptVault rejects wrong password', async () => {
  const salt = generateRandomBytes(16);
  const goodKey = await deriveMasterKey('CorrectHorseBatteryStaple', salt);
  const wrongKey = await deriveMasterKey('WrongPassword', salt);
  const enc = await encryptVault([{ title: 'Secret' }], goodKey);

  await assert.rejects(
    () => decryptVault(enc.ciphertext, enc.iv, wrongKey),
    /Decryption failed/,
  );
});

test('decryptVault rejects tampered ciphertext (AES-GCM integrity)', async () => {
  const salt = generateRandomBytes(16);
  const key = await deriveMasterKey('CorrectHorseBatteryStaple', salt);
  const enc = await encryptVault([{ title: 'IntegrityCheck' }], key);

  const raw = Buffer.from(enc.ciphertext, 'base64');
  raw[0] ^= 0xff;
  const tampered = raw.toString('base64');

  await assert.rejects(
    () => decryptVault(tampered, enc.iv, key),
    /Decryption failed/,
  );
});
