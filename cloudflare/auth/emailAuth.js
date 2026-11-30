function emailValue(value) {
  const email = String(value || '').trim().toLowerCase()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254 ? email : ''
}

function captchaPayload(captchaToken) {
  const token = String(captchaToken || '').trim()
  if (!token) return null
  return { captcha_token: token }
}

function mapAuthError({ data, response, path }) {
  const code = String(data?.code || data?.error_code || data?.msg || '').toLowerCase()
  if (response.status === 429) return { error: 'RATE_LIMITED', status: 429 }
  if (code === 'email_not_confirmed') return { error: 'EMAIL_NOT_CONFIRMED', status: 403 }
  if (code === 'captcha_failed') return { error: 'CAPTCHA_FAILED', status: 403 }
  if (code === 'signup_disabled') return { error: 'SIGNUP_DISABLED', status: 503 }
  if (code === 'user_already_exists' || code === 'email_exists') {
    return { error: 'USER_ALREADY_REGISTERED', status: 409 }
  }
  const isSignup = String(path || '').split('?')[0].startsWith('signup')
  return {
    error: isSignup ? 'REGISTER_FAILED' : 'INVALID_CREDENTIALS',
    status: response.status === 503 ? 503 : isSignup ? 400 : 401
  }
}

async function authRequest(env, path, body, fetcher = fetch) {
  const url = String(env?.SUPABASE_URL || '').replace(/\/$/, '')
  const key = String(env?.SUPABASE_ANON_KEY || '').trim()
  if (!url || !key) {
    return { ok: false, error: 'SUPABASE_AUTH_UNAVAILABLE', status: 503 }
  }

  let response
  try {
    response = await fetcher(`${url}/auth/v1/${path}`, {
      method: 'POST',
      headers: { apikey: key, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
      cache: 'no-store'
    })
  } catch {
    return { ok: false, error: 'SUPABASE_AUTH_UNAVAILABLE', status: 503 }
  }

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    return { ok: false, ...mapAuthError({ data, response, path }) }
  }
  return { ok: true, data }
}

export function isEmailAuthProxyEnabled(env) {
  return Boolean(env?.SUPABASE_URL && env?.SUPABASE_ANON_KEY)
}

export function resolveSiteOrigin(request, env) {
  const configured = String(env?.SITE_ORIGIN || '').replace(/\/$/, '')
  if (configured) {
    return configured
  }
  return new URL(request.url).origin
}

export async function signUpSupabaseEmail(
  env,
  request,
  { email: rawEmail, password, displayName, captchaToken },
  fetcher = fetch
) {
  const email = emailValue(rawEmail)
  if (!email) return { ok: false, error: 'INVALID_EMAIL', status: 400 }
  if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
    return { ok: false, error: 'INVALID_PASSWORD', status: 400 }
  }

  const name = String(displayName || '').trim().slice(0, 80)
  const siteOrigin = resolveSiteOrigin(request, env)
  const redirectTo = `${siteOrigin}/auth/login`
  const payload = {
    email,
    password,
    data: name ? { display_name: name } : {}
  }
  const captcha = captchaPayload(captchaToken)
  if (captcha) {
    payload.gotrue_meta_security = captcha
  }

  const result = await authRequest(
    env,
    `signup?redirect_to=${encodeURIComponent(redirectTo)}`,
    payload,
    fetcher
  )
  if (!result.ok) return result
  if (!result.data?.id) {
    return { ok: false, error: 'SUPABASE_AUTH_INVALID_RESPONSE', status: 502 }
  }
  return { ok: true, pendingConfirmation: true }
}

export async function signInSupabaseEmail(
  env,
  rawEmail,
  password,
  { captchaToken } = {},
  fetcher = fetch
) {
  const email = emailValue(rawEmail)
  if (!email || typeof password !== 'string' || !password) {
    return { ok: false, error: 'INVALID_CREDENTIALS', status: 401 }
  }

  const payload = { email, password }
  const captcha = captchaPayload(captchaToken)
  if (captcha) {
    payload.gotrue_meta_security = captcha
  }

  const result = await authRequest(env, 'token?grant_type=password', payload, fetcher)
  if (!result.ok) return result

  const data = result.data
  if (!data?.access_token || !data?.refresh_token || !data?.user?.id) {
    return { ok: false, error: 'SUPABASE_AUTH_INVALID_RESPONSE', status: 502 }
  }
  if (data.user.email?.toLowerCase() !== email) {
    return { ok: false, error: 'SUPABASE_AUTH_INVALID_RESPONSE', status: 502 }
  }

  return {
    ok: true,
    session: {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_in: data.expires_in,
      token_type: data.token_type,
      user: data.user
    }
  }
}