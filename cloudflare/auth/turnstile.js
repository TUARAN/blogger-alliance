function turnstileSecret(env) {
  return String(env?.TURNSTILE_SECRET_KEY || env?.TURNSTILE_SECRET || '').trim()
}

export function getTurnstileSiteKey(env) {
  return String(env?.TURNSTILE_SITE_KEY || env?.VITE_TURNSTILE_SITE_KEY || '').trim()
}

export function isTurnstileConfigured(env) {
  return Boolean(getTurnstileSiteKey(env) && turnstileSecret(env))
}

export function getTurnstileHostnames(env) {
  const raw =
    env?.TURNSTILE_HOSTNAMES ||
    'blogger-alliance.cn,www.blogger-alliance.cn,localhost,127.0.0.1'
  return new Set(
    raw
      .split(',')
      .map((part) => part.trim().toLowerCase())
      .filter(Boolean)
  )
}

export async function verifyTurnstileToken(env, { token, remoteIp, expectedAction }) {
  if (!isTurnstileConfigured(env)) {
    return { ok: true, skipped: true }
  }

  const action = String(expectedAction || '').trim()
  const expectedHostnames = getTurnstileHostnames(env)
  const responseToken = String(token || '').trim()

  if (!action || expectedHostnames.size === 0) {
    return { ok: false, error: 'TURNSTILE_MISCONFIGURED' }
  }
  if (!responseToken || responseToken.length > 2048) {
    return { ok: false, error: 'TURNSTILE_REQUIRED' }
  }

  let result
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({
        secret: turnstileSecret(env),
        response: responseToken,
        remoteip: String(remoteIp || '').trim()
      })
    })
    if (!response.ok) {
      return { ok: false, error: 'TURNSTILE_UPSTREAM' }
    }
    result = await response.json()
  } catch {
    return { ok: false, error: 'TURNSTILE_UPSTREAM' }
  }

  const hostname = String(result?.hostname || '')
    .trim()
    .toLowerCase()
  if (
    !result?.success ||
    String(result?.action || '') !== action ||
    !expectedHostnames.has(hostname)
  ) {
    return { ok: false, error: 'TURNSTILE_FAILED', hostname, action: result?.action }
  }

  return { ok: true, hostname, action: result.action }
}