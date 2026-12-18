const STORAGE_KEY = 'ba-settlement-passphrase'

export function getStoredSettlementPassphrase() {
  try {
    return sessionStorage.getItem(STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

export function storeSettlementPassphrase(passphrase) {
  try {
    if (passphrase) sessionStorage.setItem(STORAGE_KEY, String(passphrase))
    else sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // 无 sessionStorage 时只在当前页面内存中使用口令。
  }
}

export function clearSettlementPassphrase() {
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}
