import { enforceRateLimits, getClientIp, rateLimitPayload } from './abuseControls.js'
import { resolveEmailAuthCaptcha } from './authCaptchaGate.js'
import {
  isEmailAuthProxyEnabled,
  signInSupabaseEmail,
  signUpSupabaseEmail
} from './emailAuth.js'

const FIVE_MINUTES_MS = 5 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

function json(data, init = {}) {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(init.headers || {})
    }
  })
}

async function parseJsonBody(request) {
  try {
    return await request.json()
  } catch {
    return null
  }
}

export async function handlePublicAuthRegister(request, env) {
  if (!isEmailAuthProxyEnabled(env)) {
    return json({ error: 'SUPABASE_AUTH_UNAVAILABLE' }, { status: 503 })
  }

  const body = await parseJsonBody(request)
  if (!body) {
    return json({ error: 'INVALID_JSON' }, { status: 400 })
  }

  const ip = getClientIp(request)
  const emailSubject = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const limit = await enforceRateLimits(caches.default, [
    { scope: 'auth:register:ip:5m', subject: ip, limit: 8, windowMs: FIVE_MINUTES_MS },
    { scope: 'auth:register:ip:day', subject: ip, limit: 40, windowMs: DAY_MS },
    { scope: 'auth:register:email:day', subject: emailSubject, limit: 4, windowMs: DAY_MS }
  ])
  if (!limit.ok) {
    return json(rateLimitPayload(limit), {
      status: 429,
      headers: { 'Retry-After': String(limit.retryAfter || 60) }
    })
  }

  const captchaInput = String(body.captchaToken || body.turnstileToken || '').trim()
  const captcha = await resolveEmailAuthCaptcha(env, {
    captchaToken: captchaInput,
    remoteIp: ip,
    expectedAction: 'register'
  })
  if (!captcha.ok) {
    return json({ error: captcha.error || 'TURNSTILE_FAILED' }, { status: 403 })
  }

  const result = await signUpSupabaseEmail(env, request, {
    email: body.email,
    password: body.password,
    displayName: body.displayName || body.name,
    captchaToken: captcha.captchaTokenForSupabase
  })

  if (!result.ok) {
    if (result.error === 'CAPTCHA_FAILED' && captcha.degraded) {
      return json({ error: 'CAPTCHA_UNAVAILABLE' }, { status: 503 })
    }
    return json({ error: result.error }, { status: result.status || 400 })
  }

  return json({ ok: true, pendingConfirmation: true })
}

export async function handlePublicAuthLogin(request, env) {
  if (!isEmailAuthProxyEnabled(env)) {
    return json({ error: 'SUPABASE_AUTH_UNAVAILABLE' }, { status: 503 })
  }

  const body = await parseJsonBody(request)
  if (!body) {
    return json({ error: 'INVALID_JSON' }, { status: 400 })
  }

  const ip = getClientIp(request)
  const emailSubject = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const limit = await enforceRateLimits(caches.default, [
    { scope: 'auth:login:ip:5m', subject: ip, limit: 20, windowMs: FIVE_MINUTES_MS },
    { scope: 'auth:login:ip:day', subject: ip, limit: 200, windowMs: DAY_MS },
    { scope: 'auth:login:email:5m', subject: emailSubject, limit: 8, windowMs: FIVE_MINUTES_MS },
    { scope: 'auth:login:email:day', subject: emailSubject, limit: 80, windowMs: DAY_MS }
  ])
  if (!limit.ok) {
    return json(rateLimitPayload(limit), {
      status: 429,
      headers: { 'Retry-After': String(limit.retryAfter || 60) }
    })
  }

  const captchaInput = String(body.captchaToken || body.turnstileToken || '').trim()
  const captcha = await resolveEmailAuthCaptcha(env, {
    captchaToken: captchaInput,
    remoteIp: ip,
    expectedAction: 'login'
  })
  if (!captcha.ok) {
    return json({ error: captcha.error || 'TURNSTILE_FAILED' }, { status: 403 })
  }

  const result = await signInSupabaseEmail(env, body.email, body.password, {
    captchaToken: captcha.captchaTokenForSupabase
  })

  if (!result.ok) {
    if (result.error === 'CAPTCHA_FAILED' && captcha.degraded) {
      return json({ error: 'CAPTCHA_UNAVAILABLE' }, { status: 503 })
    }
    return json({ error: result.error }, { status: result.status || 401 })
  }

  return json({ ok: true, session: result.session })
}