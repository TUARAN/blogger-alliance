import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import {
  decryptSettlement,
  encryptSettlement,
  isDeviceEnvelope,
  isLegacyEnvelope,
  isPassphraseEnvelope,
  isValidEnvelope
} from './lib/settlementEnvelope.mjs'
import {
  decryptSettlementWithPassphrase as decryptInBrowser,
  sealSettlementWithPassphrase
} from '../src/utils/settlementCrypto.js'

if (!globalThis.crypto) globalThis.crypto = crypto.webcrypto

const payload = {
  forward: 'test-forward',
  backward: 'test-backward',
  opsSupport: 'test-ops',
  detail: 'test-detail'
}
const passphrase = 'test-only-passphrase'

const envelope = encryptSettlement(payload, passphrase)
assert.equal(isValidEnvelope(envelope), true)
assert.equal(isPassphraseEnvelope(envelope), true)
assert.equal(isLegacyEnvelope(envelope), false)
assert.equal(isDeviceEnvelope(envelope), false)
assert.deepEqual(decryptSettlement(envelope, passphrase), payload)
assert.throws(() => decryptSettlement(envelope, 'wrong-passphrase'))
assert.throws(() => encryptSettlement(payload, ''))

const tampered = JSON.parse(envelope)
tampered.ct = `${tampered.ct.slice(0, -4)}AAAA`
assert.throws(() => decryptSettlement(JSON.stringify(tampered), passphrase))

assert.deepEqual(await decryptInBrowser(envelope, passphrase), payload)
assert.throws(
  () => decryptSettlement(JSON.stringify({ ...JSON.parse(envelope), v: 2, recipients: [] }), passphrase),
  /SETTLEMENT_ENVELOPE_MALFORMED|SETTLEMENT_DEVICE_MIGRATION_REQUIRED/
)

const browserEnvelope = await sealSettlementWithPassphrase(payload, passphrase)
assert.equal(isValidEnvelope(browserEnvelope), true)
assert.equal(isPassphraseEnvelope(browserEnvelope), true)
assert.deepEqual(decryptSettlement(browserEnvelope, passphrase), payload)
assert.deepEqual(await decryptInBrowser(browserEnvelope, passphrase), payload)
assert.throws(() => decryptSettlement(browserEnvelope, 'wrong-passphrase'))

console.log('settlement envelope v3 passphrase AES-256-GCM tests: ok')
