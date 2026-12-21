const crypto = require('crypto');

const getEncryptionKey = () => {
  const secret = process.env.JWT_SECRET || 'socialflow-default-ai-secret-key';
  return crypto.createHash('sha256').update(String(secret)).digest();
};

const encryptSecret = (plainText = '') => {
  const value = String(plainText || '').trim();
  if (!value) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
};

const decryptSecret = (payload = '') => {
  const str = String(payload || '').trim();
  if (!str) return '';
  const parts = str.split(':');
  if (parts.length !== 3) return '';
  try {
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getEncryptionKey(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
};

const maskApiKey = (plainText = '') => {
  const key = String(plainText || '').trim();
  if (!key) return '';
  if (key.length <= 10) return '••••••••••';
  const prefix = key.slice(0, 6);
  const suffix = key.slice(-4);
  return `${prefix}••••••••${suffix}`;
};

module.exports = {
  encryptSecret,
  decryptSecret,
  maskApiKey,
};
