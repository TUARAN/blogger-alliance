import assert from 'node:assert/strict'
import test from 'node:test'

import { resolveEmailAuthCaptcha } from '../../cloudflare/auth/authCaptchaGate.js'

test('无 Turnstile 配置时邮箱认证降级', async () => {
  const result = await resolveEmailAuthCaptcha({}, {
    captchaToken: '',
    remoteIp: '1.2.3.4',
    expectedAction: 'register'
  })
  assert.equal(result.ok, true)
  assert.equal(result.captchaTokenForSupabase, '')
  assert.equal(result.degraded, true)
})

test('已配置 Turnstile 但无 token 时降级且不带 Supabase captcha', async () => {
  const env = {
    TURNSTILE_SITE_KEY: 'site',
    TURNSTILE_SECRET_KEY: 'secret'
  }
  const result = await resolveEmailAuthCaptcha(env, {
    captchaToken: '',
    remoteIp: '1.2.3.4',
    expectedAction: 'login'
  })
  assert.equal(result.ok, true)
  assert.equal(result.captchaTokenForSupabase, '')
  assert.equal(result.reason, 'turnstile_missing')
})