import deviceRegistry from '../../data/ledger/keys/devices.json'

export function getActiveLedgerDevices() {
  const devices = Array.isArray(deviceRegistry?.devices) ? deviceRegistry.devices : []
  return devices
    .filter((device) => device?.revoked !== true && device?.kid && device?.publicKeyJwk)
    .map((device) => ({
      kid: device.kid,
      label: device.label || '',
      userId: device.userId || '',
      publicKeyJwk: device.publicKeyJwk,
      createdAt: device.createdAt || ''
    }))
}

export function mergeQuoteRecipients(currentDevice) {
  const merged = new Map()
  for (const device of getActiveLedgerDevices()) merged.set(device.kid, device)
  if (currentDevice?.kid && currentDevice?.publicKeyJwk) {
    merged.set(currentDevice.kid, {
      kid: currentDevice.kid,
      label: currentDevice.label || '当前设备',
      userId: currentDevice.userId || '',
      publicKeyJwk: currentDevice.publicKeyJwk
    })
  }
  return [...merged.values()]
}

export function isDeviceRegistered(kid) {
  return getActiveLedgerDevices().some((device) => device.kid === kid)
}
