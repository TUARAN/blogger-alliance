async function sha256(input) {
  const data = new TextEncoder().encode(String(input || ''))
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function getClientIp(request) {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    ''
  )
}

export async function checkRateLimit(cache, { scope, subject, limit, windowMs, now = Date.now() }) {
  if (!cache || !scope || !subject || !Number.isFinite(limit) || !Number.isFinite(windowMs)) {
    return { ok: true, skipped: true }
  }

  const windowStart = Math.floor(now / windowMs) * windowMs
  const digest = await sha256(`${scope}:${subject}:${windowStart}`)
  const cacheRequest = new Request(`https://rate-limit.blogger-alliance.internal/${digest}`)
  const existing = await cache.match(cacheRequest)
  let count = 1
  if (existing) {
    const previous = Number(await existing.text())
    if (Number.isFinite(previous)) {
      count = previous + 1
    }
  }

  const retryAfter = Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000))
  await cache.put(
    cacheRequest,
    new Response(String(count), {
      headers: { 'Cache-Control': `max-age=${retryAfter}` }
    })
  )

  return {
    ok: count <= limit,
    scope,
    count,
    limit,
    retryAfter
  }
}

export async function enforceRateLimits(cache, checks) {
  for (const check of checks) {
    if (!check?.subject) continue
    const result = await checkRateLimit(cache, check)
    if (!result.ok) return result
  }
  return { ok: true }
}

export function rateLimitPayload(result) {
  return {
    error: 'RATE_LIMITED',
    scope: result?.scope,
    limit: result?.limit,
    retryAfter: result?.retryAfter
  }
}