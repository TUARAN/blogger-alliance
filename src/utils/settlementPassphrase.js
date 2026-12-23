const STORAGE_KEY = 'ba-settlement-passphrase'

/** 站长本机记住口令（仅当前浏览器 localStorage，不落库、不上传） */
export function getStoredSettlementPassphrase() {
  try {
    return localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

export function storeSettlementPassphrase(passphrase) {
  try {
    if (passphrase) {
      localStorage.setItem(STORAGE_KEY, String(passphrase))
      sessionStorage.removeItem(STORAGE_KEY)
    } else {
      localStorage.removeItem(STORAGE_KEY)
      sessionStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    // 无存储时只在当前页面内存中使用口令。
  }
}

export function clearSettlementPassphrase() {
  try {
    localStorage.removeItem(STORAGE_KEY)
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}