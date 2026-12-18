import {
  decryptSettlementWithPassphrase,
  sealSettlementWithPassphrase
} from './settlementCrypto.js'

export async function decryptQuoteList(rows, passphrase) {
  const records = []
  const unauthorized = []
  for (const row of rows || []) {
    try {
      const record = await decryptSettlementWithPassphrase(row.cipher, passphrase)
      if (!record || typeof record !== 'object') throw new Error('QUOTE_PAYLOAD_INVALID')
      records.push({
        ...record,
        id: row.id || record.id,
        status: row.status || record.status || 'draft',
        _revision: Number(row.revision || 1),
        _updatedAt: row.updatedAt || record.updatedAt || '',
        _cipher: row.cipher || ''
      })
    } catch (error) {
      unauthorized.push({ ...row, error: error?.message || 'DECRYPT_FAILED' })
    }
  }
  return { records, unauthorized }
}

export async function sealQuoteRecordPayload(record, passphrase) {
  return sealSettlementWithPassphrase(record, passphrase)
}
