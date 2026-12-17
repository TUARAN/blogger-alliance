import {
  addRecipientsToQuoteEnvelope,
  decryptSettlementWithDevice,
  sealQuotePayload
} from './settlementCrypto.js'
import { mergeQuoteRecipients } from './ledgerDevices.js'

export function quoteRecipientDevices(currentDevice) {
  return mergeQuoteRecipients(currentDevice)
}

export async function decryptQuoteList(rows, device) {
  const records = []
  const unauthorized = []
  for (const row of rows || []) {
    try {
      const record = await decryptSettlementWithDevice(row.cipher, device)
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
      if (error?.message === 'SETTLEMENT_DEVICE_NOT_AUTHORIZED') {
        unauthorized.push({ ...row })
      } else {
        unauthorized.push({ ...row, error: error?.message || 'DECRYPT_FAILED' })
      }
    }
  }
  return { records, unauthorized }
}

export async function sealQuoteRecordPayload(record, currentDevice) {
  return sealQuotePayload(record, quoteRecipientDevices(currentDevice))
}

export async function refreshQuoteCipherRecipients(cipher, currentDevice) {
  return addRecipientsToQuoteEnvelope(cipher, currentDevice, quoteRecipientDevices(currentDevice))
}
