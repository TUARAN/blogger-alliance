import { isTurnstileConfigured, verifyTurnstileToken } from './turnstile.js'

const DEGRADED_ERRORS = new Set(['TURNSTILE_REQUIRED', 'TURNSTILE_UPSTREAM'])

/**
 * 邮箱注册/登录：有 Turnstile 则校验；无 token 或仅上游失败时降级（不把 captcha 塞给 Supabase）。
 */
export async function resolveEmailAuthCaptcha(env, { captchaToken, remoteIp, expectedAction }) {
  const token = String(captchaToken || '').trim()
  if (!isTurnstileConfigured(env)) {
    return { ok: true, captchaTokenForSupabase: '', degraded: true, reason: 'turnstile_off' }
  }
  if (!token) {
    return { ok: true, captchaTokenForSupabase: '', degraded: true, reason: 'turnstile_missing' }
  }
  const turnstile = await verifyTurnstileToken(env, { token, remoteIp, expectedAction })
  if (turnstile.ok) {
    return { ok: true, captchaTokenForSupabase: token, degraded: false }
  }
  if (DEGRADED_ERRORS.has(turnstile.error)) {
    return { ok: true, captchaTokenForSupabase: '', degraded: true, reason: turnstile.error }
  }
  return { ok: false, error: turnstile.error || 'TURNSTILE_FAILED' }
}