'use strict';
const crypto = require('crypto');

const MAGIC = Buffer.from('RASD1');

/** Hash a password with scrypt. Returns "salt:hash" hex. */
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(password), salt, 64);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [saltHex, hashHex] = stored.split(':');
  const hash = crypto.scryptSync(String(password), Buffer.from(saltHex, 'hex'), 64);
  const expected = Buffer.from(hashHex, 'hex');
  return expected.length === hash.length && crypto.timingSafeEqual(expected, hash);
}

/** AES-256-GCM encrypt with a raw 32-byte key. Layout: MAGIC | iv(12) | tag(16) | ciphertext */
function encrypt(buf, key) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(buf), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), ct]);
}

function isEncrypted(buf) {
  return buf && buf.length > MAGIC.length + 28 && buf.subarray(0, MAGIC.length).equals(MAGIC);
}

function decrypt(buf, key) {
  if (!isEncrypted(buf)) throw new Error('NOT_ENCRYPTED');
  const o = MAGIC.length;
  const iv = buf.subarray(o, o + 12);
  const tag = buf.subarray(o + 12, o + 28);
  const ct = buf.subarray(o + 28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]);
}

/* Password-protected container for portable backups: "RASDP" | salt(16) | encrypt(...) */
const PMAGIC = Buffer.from('RASDP');
function encryptWithPassword(buf, password) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(String(password), salt, 32);
  return Buffer.concat([PMAGIC, salt, encrypt(buf, key)]);
}
function isPasswordContainer(buf) {
  return buf && buf.length > 21 && buf.subarray(0, 5).equals(PMAGIC);
}
function decryptWithPassword(buf, password) {
  if (!isPasswordContainer(buf)) throw new Error('INVALID_BACKUP_FILE');
  const salt = buf.subarray(5, 21);
  const key = crypto.scryptSync(String(password), salt, 32);
  try {
    return decrypt(buf.subarray(21), key);
  } catch (e) {
    throw new Error('WRONG_BACKUP_PASSWORD');
  }
}

module.exports = {
  hashPassword, verifyPassword, encrypt, decrypt, isEncrypted,
  encryptWithPassword, decryptWithPassword, isPasswordContainer,
};
