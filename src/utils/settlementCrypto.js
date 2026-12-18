/** 浏览器端结算信封解析与站长口令解密（AES-256-GCM + PBKDF2-SHA256）。 */

const LEGACY_ENVELOPE_VERSION = 1
const DEVICE_ENVELOPE_VERSION = 2
const PASSPHRASE_ENVELOPE_VERSION = 3
const EXPECTED_ALG = 'AES-256-GCM'
const EXPECTED_KDF = 'PBKDF2-SHA256'
const EXPECTED_WRAP_ALG = 'RSA-OAEP-256'
const ITERATIONS = 310000
const KEY_LENGTH = 32
const SALT_TEXT = 'blogger-alliance:settlement:v3'
const derivedKeyCache = new Map()

function base64ToBytes(value) {
  const binary = atob(String(value || ''))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function bytesToBase64(value) {
  let binary = ''
  for (const byte of new Uint8Array(value)) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function bytesToBase64Url(bytes) {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function defaultSaltBytes() {
  return new TextEncoder().encode(SALT_TEXT)
}

export function parseSettlementEnvelope(raw) {
  if (raw == null || raw === '') return null
  let envelope = raw
  if (typeof raw === 'string') {
    try { envelope = JSON.parse(raw) } catch { throw new Error('SETTLEMENT_ENVELOPE_MALFORMED') }
  }
  if (!envelope || typeof envelope !== 'object' || envelope.alg !== EXPECTED_ALG) {
    throw new Error('SETTLEMENT_ENVELOPE_MALFORMED')
  }

  const commonValid = envelope.iv && envelope.ct && envelope.tag
  const passphraseValid = (envelope.v === LEGACY_ENVELOPE_VERSION || envelope.v === PASSPHRASE_ENVELOPE_VERSION)
    && envelope.kdf === EXPECTED_KDF
    && Number.isFinite(Number(envelope.iter))
    && envelope.salt
  const deviceValid = envelope.v === DEVICE_ENVELOPE_VERSION
    && Array.isArray(envelope.recipients)
    && envelope.recipients.length > 0
    && new Set(envelope.recipients.map((recipient) => recipient?.kid)).size === envelope.recipients.length
    && envelope.recipients.every((recipient) => (
      recipient?.kid && recipient?.alg === EXPECTED_WRAP_ALG && recipient?.ek
    ))
  if (!commonValid || (!passphraseValid && !deviceValid)) {
    throw new Error('SETTLEMENT_ENVELOPE_MALFORMED')
  }
  return envelope
}

export function getSettlementEnvelopeVersion(raw) {
  try { return Number(parseSettlementEnvelope(raw)?.v || 0) } catch { return 0 }
}

export function isEncryptedSettlement(raw) {
  return getSettlementEnvelopeVersion(raw) > 0
}

export function isLegacySettlement(raw) {
  return getSettlementEnvelopeVersion(raw) === LEGACY_ENVELOPE_VERSION
}

export function isDeviceSettlement(raw) {
  return getSettlementEnvelopeVersion(raw) === DEVICE_ENVELOPE_VERSION
}

export function isPassphraseSettlement(raw) {
  const version = getSettlementEnvelopeVersion(raw)
  return version === LEGACY_ENVELOPE_VERSION || version === PASSPHRASE_ENVELOPE_VERSION
}

async function deriveSettlementKey(passphrase, saltBase64, iterations) {
  if (!passphrase) throw new Error('SETTLEMENT_PASSPHRASE_REQUIRED')
  if (!globalThis.crypto?.subtle) throw new Error('SETTLEMENT_CRYPTO_UNAVAILABLE')
  const cacheKey = `${passphrase}\u0000${saltBase64}\u0000${iterations}`
  if (derivedKeyCache.has(cacheKey)) return derivedKeyCache.get(cacheKey)
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(String(passphrase)),
    'PBKDF2',
    false,
    ['deriveKey']
  )
  const key = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: base64ToBytes(saltBase64),
      iterations: Number(iterations),
      hash: 'SHA-256'
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
  derivedKeyCache.set(cacheKey, key)
  return key
}

export async function decryptSettlementWithPassphrase(raw, passphrase) {
  const envelope = parseSettlementEnvelope(raw)
  if (!envelope) return null
  if (envelope.v === DEVICE_ENVELOPE_VERSION) throw new Error('SETTLEMENT_DEVICE_MIGRATION_REQUIRED')
  if (envelope.v !== LEGACY_ENVELOPE_VERSION && envelope.v !== PASSPHRASE_ENVELOPE_VERSION) {
    throw new Error('SETTLEMENT_ENVELOPE_MALFORMED')
  }

  let plainBuffer
  try {
    const key = await deriveSettlementKey(passphrase, envelope.salt, Number(envelope.iter))
    const ct = base64ToBytes(envelope.ct)
    const tag = base64ToBytes(envelope.tag)
    const combined = new Uint8Array(ct.length + tag.length)
    combined.set(ct, 0)
    combined.set(tag, ct.length)
    plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(envelope.iv) },
      key,
      combined
    )
  } catch (error) {
    if (error?.message === 'SETTLEMENT_PASSPHRASE_REQUIRED') throw error
    throw new Error('SETTLEMENT_DECRYPT_FAILED')
  }

  try {
    return JSON.parse(new TextDecoder().decode(plainBuffer))
  } catch {
    throw new Error('SETTLEMENT_DECRYPT_FAILED')
  }
}

export async function decryptDealsSettlementWithPassphrase(deals, passphrase) {
  const result = new Map()
  const unauthorized = []
  for (const deal of deals || []) {
    if (!isEncryptedSettlement(deal?.settlement)) continue
    if (isDeviceSettlement(deal.settlement)) {
      unauthorized.push(deal.id)
      continue
    }
    try {
      result.set(deal.id, await decryptSettlementWithPassphrase(deal.settlement, passphrase))
    } catch (error) {
      if (error?.message === 'SETTLEMENT_DEVICE_MIGRATION_REQUIRED') {
        unauthorized.push(deal.id)
        continue
      }
      throw error
    }
  }
  return { result, unauthorized }
}

export async function sealSettlementWithPassphrase(payload, passphrase) {
  if (!passphrase) throw new Error('SETTLEMENT_PASSPHRASE_REQUIRED')
  if (!globalThis.crypto?.subtle) throw new Error('SETTLEMENT_CRYPTO_UNAVAILABLE')
  const salt = defaultSaltBytes()
  const saltBase64 = bytesToBase64(salt)
  const key = await deriveSettlementKey(passphrase, saltBase64, ITERATIONS)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = new TextEncoder().encode(JSON.stringify(payload))
  const bytes = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data))
  return JSON.stringify({
    v: PASSPHRASE_ENVELOPE_VERSION,
    alg: EXPECTED_ALG,
    kdf: EXPECTED_KDF,
    iter: ITERATIONS,
    salt: saltBase64,
    iv: bytesToBase64(iv),
    ct: bytesToBase64(bytes.slice(0, -16)),
    tag: bytesToBase64(bytes.slice(-16))
  })
}

export async function sealQuotePayload(payload, passphrase) {
  return sealSettlementWithPassphrase(payload, passphrase)
}
