#!/usr/bin/env node
/**
 * 检查 Supabase 项目是否仍开启 Attack Protection / CAPTCHA（应为关闭，与 Edge 降级策略一致）。
 *
 * 需要环境变量 SUPABASE_ACCESS_TOKEN（Personal Access Token，含 auth_config_read）。
 * 可选 SUPABASE_PROJECT_REF，默认 pmgpykadirszazskjdhr。
 */

const PROJECT_REF = process.env.SUPABASE_PROJECT_REF || 'pmgpykadirszazskjdhr'
const token = process.env.SUPABASE_ACCESS_TOKEN

if (!token) {
  console.error('缺少 SUPABASE_ACCESS_TOKEN，无法在 CLI 复核 Attack Protection。')
  console.error('请在 Dashboard → Authentication → Attack Protection 手动确认「Enable Captcha protection」为关闭。')
  process.exit(2)
}

const response = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/config/auth`, {
  headers: {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json'
  }
})

if (!response.ok) {
  console.error(`Management API 请求失败：HTTP ${response.status}`)
  process.exit(1)
}

const config = await response.json()
const enabled = Boolean(config.security_captcha_enabled)

if (enabled) {
  console.error(
    `项目 ${PROJECT_REF} 仍开启 security_captcha_enabled=true（provider=${config.security_captcha_provider || 'n/a'}）。`
  )
  console.error('请在 Dashboard 关闭 Enable Captcha protection，否则 Edge 降级会出现 captcha_failed / CAPTCHA_UNAVAILABLE。')
  process.exit(1)
}

console.log(`项目 ${PROJECT_REF}：security_captcha_enabled=false，与 2aran 邮箱认证降级策略一致。`)