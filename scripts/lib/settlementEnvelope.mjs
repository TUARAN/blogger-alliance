import crypto from 'node:crypto'

/**
 * 结算字段信封。
 *
 * v1（历史）：PBKDF2(passphrase) -> AES-256-GCM。
 * v2（历史）：RSA 设备收件人信封，已停止使用。
 * v3（当前）：PBKDF2-SHA256(passphrase) -> AES-256-GCM，任何设备输入站长口令即可解密。
 */

export const LEGACY_ENVELOPE_VERSION = 1
export const DEVICE_ENVELOPE_VERSION = 2
export const ENVELOPE_VERSION = 3
export const ALG = 'AES-256-GCM'
export const LEGACY_KDF = 'PBKDF2-SHA256'
export const KDF = 'PBKDF2-SHA256'
export const WRAP_ALG = 'RSA-OAEP-256'
export const LEGACY_ITERATIONS = 210000
export const ITERATIONS = 310000
export const DEFAULT_KDF_SALT = Buffer.from('blogger-alliance:settlement:v3', 'utf8')

const KEY_LENGTH = 32
const IV_LENGTH = 12

function toBase64(value) {
  return Buffer.from(value).toString('base64')
}

function fromBase64(value) {
  return Buffer.from(String(value || ''), 'base64')
}

function parseEnvelope(raw) {
  if (raw == null || raw === '') return null
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw
  if (typeof raw !== 'string') return null
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

function deriveKey(passphrase, salt, iterations = ITERATIONS) {
  if (!passphrase) throw new Error('SETTLEMENT_PASSPHRASE_REQUIRED')
  return crypto.pbkdf2Sync(String(passphrase), salt, iterations, KEY_LENGTH, 'sha256')
}

function encryptAesGcm(payload, key) {
  const iv = crypto.randomBytes(IV_LENGTH)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8')
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()])
  return { iv, ct, tag: cipher.getAuthTag() }
}

function decryptAesGcm({ key, iv, ct, tag }) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ct), decipher.final()])
}

export function encryptSettlement(payload, passphrase) {
  if (!passphrase) throw new Error('SETTLEMENT_PASSPHRASE_REQUIRED')
  const key = deriveKey(passphrase, DEFAULT_KDF_SALT, ITERATIONS)
  const { iv, ct, tag } = encryptAesGcm(payload, key)
  return JSON.stringify({
    v: ENVELOPE_VERSION,
    alg: ALG,
    kdf: KDF,
    iter: ITERATIONS,
    salt: toBase64(DEFAULT_KDF_SALT),
    iv: toBase64(iv),
    ct: toBase64(ct),
    tag: toBase64(tag)
  })
}

export function decryptSettlement(raw, passphrase) {
  const envelope = parseEnvelope(raw)
  if (!envelope) throw new Error('SETTLEMENT_ENVELOPE_MALFORMED')
  if (envelope.v === DEVICE_ENVELOPE_VERSION) throw new Error('SETTLEMENT_DEVICE_MIGRATION_REQUIRED')
  if (envelope.v !== LEGACY_ENVELOPE_VERSION && envelope.v !== ENVELOPE_VERSION) {
    throw new Error('SETTLEMENT_ENVELOPE_MALFORMED')
  }
  if (!passphrase) throw new Error('SETTLEMENT_PASSPHRASE_REQUIRED')

  const key = deriveKey(passphrase, fromBase64(envelope.salt), Number(envelope.iter))
  const plaintext = decryptAesGcm({
    key,
    iv: fromBase64(envelope.iv),
    ct: fromBase64(envelope.ct),
    tag: fromBase64(envelope.tag)
  })
  return JSON.parse(plaintext.toString('utf8'))
}

export function getEnvelopeVersion(raw) {
  return Number(parseEnvelope(raw)?.v || 0)
}

export function isLegacyEnvelope(raw) {
  return getEnvelopeVersion(raw) === LEGACY_ENVELOPE_VERSION && isValidEnvelope(raw)
}

export function isDeviceEnvelope(raw) {
  return getEnvelopeVersion(raw) === DEVICE_ENVELOPE_VERSION && isValidEnvelope(raw)
}

export function isPassphraseEnvelope(raw) {
  const version = getEnvelopeVersion(raw)
  return (version === LEGACY_ENVELOPE_VERSION || version === ENVELOPE_VERSION) && isValidEnvelope(raw)
}

export function isValidEnvelope(raw) {
  const envelope = parseEnvelope(raw)
  if (!envelope || envelope.alg !== ALG) return false

  if (envelope.v === LEGACY_ENVELOPE_VERSION || envelope.v === ENVELOPE_VERSION) {
    const fieldsValid = [envelope.salt, envelope.iv, envelope.ct, envelope.tag].every(
      (value) => typeof value === 'string' && value.length > 0
    )
    const kdfValid = envelope.kdf === KDF || envelope.kdf === LEGACY_KDF
    const iterationsValid = Number.isFinite(Number(envelope.iter)) && Number(envelope.iter) > 0
    return fieldsValid && kdfValid && iterationsValid
  }

  if (envelope.v === DEVICE_ENVELOPE_VERSION) {
    const recipientsValid = Array.isArray(envelope.recipients)
      && envelope.recipients.length > 0
      && envelope.recipients.every((recipient) => (
        recipient
        && typeof recipient.kid === 'string'
        && recipient.kid.length > 0
        && recipient.alg === WRAP_ALG
        && typeof recipient.ek === 'string'
        && recipient.ek.length > 0
      ))
      && new Set(envelope.recipients.map((recipient) => recipient.kid)).size === envelope.recipients.length
    return [envelope.iv, envelope.ct, envelope.tag].every(
      (value) => typeof value === 'string' && value.length > 0
    ) && recipientsValid
  }

  return false
}
