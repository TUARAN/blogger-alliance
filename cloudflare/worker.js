import { getTurnstileSiteKey } from './auth/turnstile.js'
import { handlePublicAuthLogin, handlePublicAuthRegister } from './auth/emailAuthRoutes.js'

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

function readBearerToken(request) {
  const header = request.headers.get('Authorization') || ''

  if (!header.startsWith('Bearer ')) {
    return ''
  }

  return header.slice('Bearer '.length).trim()
}

const ROLE_RANK = {
  member: 0,
  internal: 1,
  manager: 2,
  admin: 3
}

const EMAIL_VERIFICATION_GRACE_MS = 24 * 60 * 60 * 1000

function isExpiredUnverifiedPasswordUser(user, now = Date.now()) {
  if (user?.app_metadata?.provider !== 'email' || user?.email_confirmed_at || user?.confirmed_at) {
    return false
  }

  const createdAt = Date.parse(user?.created_at || '')
  return Number.isFinite(createdAt) && createdAt + EMAIL_VERIFICATION_GRACE_MS <= now
}

function hasMinimumRole(role, minimumRole) {
  return (ROLE_RANK[role] ?? 0) >= (ROLE_RANK[minimumRole] ?? 0)
}

function missingSupabaseConfig(env) {
  return !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY
}

function missingSupabaseDataConfig(env) {
  return missingSupabaseConfig(env) || !env.SUPABASE_SERVICE_ROLE_KEY
}

function getSupabaseBaseUrl(env) {
  return String(env.SUPABASE_URL || '').replace(/\/$/, '')
}

function getSupabaseRestUrl(env, path) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  return `${getSupabaseBaseUrl(env)}/rest/v1${normalizedPath}`
}

function getSupabaseDataHeaders(env, { hasBody = false, prefer = '' } = {}) {
  return {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    Accept: 'application/json',
    ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
    ...(prefer ? { Prefer: prefer } : {})
  }
}

async function supabaseDataRequest(env, path, { method = 'GET', body, prefer } = {}) {
  if (missingSupabaseDataConfig(env)) {
    const error = new Error('SUPABASE_SERVICE_ROLE_NOT_CONFIGURED')
    error.status = 500
    throw error
  }

  const response = await fetch(getSupabaseRestUrl(env, path), {
    method,
    headers: getSupabaseDataHeaders(env, {
      hasBody: body !== undefined,
      prefer
    }),
    body: body === undefined ? undefined : JSON.stringify(body)
  })

  const text = await response.text()
  const payload = text ? JSON.parse(text) : null

  if (!response.ok) {
    const error = new Error(payload?.code || payload?.message || payload?.error || `SUPABASE_REQUEST_FAILED_${response.status}`)
    error.status = response.status
    error.payload = payload
    throw error
  }

  return payload
}

function dataErrorResponse(error) {
  if (error?.message === 'SUPABASE_SERVICE_ROLE_NOT_CONFIGURED') {
    return json({ error: error.message }, { status: 500 })
  }

  if (error?.message === '42501' || error?.status === 401) {
    return json({ error: 'UNAUTHORIZED' }, { status: 401 })
  }

  if (error?.status === 403) {
    return json({ error: 'FORBIDDEN' }, { status: 403 })
  }

  return json(
    {
      error: 'SUPABASE_DATA_REQUEST_FAILED',
      detail: error?.message || 'UNKNOWN_ERROR'
    },
    { status: 500 }
  )
}

async function verifySupabaseAccess(request, env, minimumRole = 'internal') {
  const token = readBearerToken(request)

  if (!token || missingSupabaseConfig(env)) {
    return { ok: false, status: 401, error: 'UNAUTHORIZED' }
  }

  const userResponse = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: env.SUPABASE_ANON_KEY
    }
  })

  if (!userResponse.ok) {
    return { ok: false, status: 401, error: 'UNAUTHORIZED' }
  }

  const user = await userResponse.json()

  if (isExpiredUnverifiedPasswordUser(user)) {
    return { ok: false, status: 401, error: 'EMAIL_VERIFICATION_EXPIRED' }
  }

  const profileResponse = await fetch(
    `${env.SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: env.SUPABASE_ANON_KEY,
        Accept: 'application/json'
      }
    }
  )

  if (!profileResponse.ok) {
    return { ok: false, status: 401, error: 'UNAUTHORIZED' }
  }

  const profiles = await profileResponse.json()
  const role = profiles[0]?.role || 'member'

  if (!hasMinimumRole(role, minimumRole)) {
    return { ok: false, status: 403, error: 'FORBIDDEN' }
  }

  return {
    ok: true,
    user,
    role,
    token
  }
}

async function requireSupabaseAccess(request, env, minimumRole = 'internal') {
  const access = await verifySupabaseAccess(request, env, minimumRole)

  if (!access.ok) {
    return json({ error: access.error }, { status: access.status })
  }

  return access
}

function mapDealRow(row) {
  const mapped = {
    id: row.id || '',
    brand: row.brand || '',
    service: row.service || '',
    progress: row.progress || '',
    remark: row.remark || '',
    category: row.category || '',
    referrer: row.referrer || '',
    owner: row.owner || '',
    updatedAt: row.updatedAt || row.updated_at || '',
    muted: row.muted === true || Number(row.muted) === 1,
    ownerOnly: row.owner_only === true || Number(row.owner_only) === 1,
    reportCooperationId: row.reportCooperationId || row.report_cooperation_id || ''
  }

  // 结算密文只在 admin 查询时被 select 出来；其余角色这里拿不到，连密文都不下发。
  if (row.settlement_cipher !== undefined) {
    mapped.settlement = row.settlement_cipher || ''
  }

  return mapped
}

function mapOpsSupportSummaryRow(row) {
  return {
    id: row.id || '',
    title: row.title || '',
    period: row.period || '',
    participantCount: Number(row.participant_count || 0),
    status: row.status || '',
    updatedAt: row.updated_at || '',
    settlement: row.settlement_cipher || ''
  }
}

function parseJsonColumn(raw, fallback) {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return fallback
  }

  try {
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

function mapReportRow(row) {
  return {
    id: row.id || '',
    title: row.title || '',
    articleTitle: row.articleTitle || row.article_title || '',
    project: row.project || '',
    author: row.author || '',
    period: row.period || '',
    publishedAt: row.publishedAt || row.published_at || '',
    platforms: Array.isArray(row.platforms) ? row.platforms : parseJsonColumn(row.platformsJson, []),
    stats: row.stats && typeof row.stats === 'object' && !Array.isArray(row.stats) ? row.stats : parseJsonColumn(row.statsJson, {}),
    platformStats: row.platform_stats && typeof row.platform_stats === 'object' && !Array.isArray(row.platform_stats) ? row.platform_stats : parseJsonColumn(row.platformStatsJson, {}),
    authorSections: Array.isArray(row.author_sections) ? row.author_sections : parseJsonColumn(row.authorSectionsJson, []),
    content: row.content || '',
    cooperationId: row.cooperationId || row.cooperation_id || ''
  }
}

function emptyString(value) {
  return value == null ? '' : String(value)
}

function normalizeReportRecord(record) {
  return {
    id: emptyString(record?.id).trim(),
    title: emptyString(record?.title).trim(),
    articleTitle: emptyString(record?.articleTitle).trim(),
    project: emptyString(record?.project).trim(),
    author: emptyString(record?.author).trim(),
    period: emptyString(record?.period).trim(),
    publishedAt: emptyString(record?.publishedAt).trim(),
    cooperationId: emptyString(record?.cooperationId).trim(),
    platforms: Array.isArray(record?.platforms) ? record.platforms : [],
    stats: record?.stats && typeof record.stats === 'object' && !Array.isArray(record.stats) ? record.stats : {},
    platformStats: record?.platformStats && typeof record.platformStats === 'object' && !Array.isArray(record.platformStats) ? record.platformStats : {},
    authorSections: Array.isArray(record?.authorSections) ? record.authorSections : [],
    content: emptyString(record?.content)
  }
}

function mapAnnualRow(row) {
  return {
    year: Number(row.year) || 0,
    partners: Array.isArray(row.partners) ? row.partners : parseJsonColumn(row.partnersJson, []),
    summaryCards: Array.isArray(row.summary_cards) ? row.summary_cards : parseJsonColumn(row.summaryCardsJson, []),
    highlights: Array.isArray(row.highlights) ? row.highlights : parseJsonColumn(row.highlightsJson, []),
    intro: row.intro || '',
    updatedAt: row.updatedAt || row.updated_at || ''
  }
}

function normalizeAnnualReportRecord(record) {
  const yearNumber = Number(record?.year)
  return {
    year: Number.isFinite(yearNumber) ? Math.trunc(yearNumber) : 0,
    partners: Array.isArray(record?.partners)
      ? record.partners.map((value) => emptyString(value).trim()).filter(Boolean)
      : [],
    summaryCards: Array.isArray(record?.summaryCards)
      ? record.summaryCards
          .filter((card) => card && typeof card === 'object')
          .map((card) => ({
            label: emptyString(card.label).trim(),
            value: emptyString(card.value).trim(),
            accent: emptyString(card.accent).trim()
          }))
          .filter((card) => card.label || card.value)
      : [],
    highlights: Array.isArray(record?.highlights)
      ? record.highlights.map((value) => emptyString(value).trim()).filter(Boolean)
      : [],
    intro: emptyString(record?.intro).trim(),
    updatedAt: emptyString(record?.updatedAt).trim()
  }
}

function validateAnnualReports(records) {
  if (!Array.isArray(records)) {
    throw new Error('ANNUAL_REPORTS_PAYLOAD_MUST_BE_ARRAY')
  }

  const years = new Set()
  return records.map((record) => {
    const next = normalizeAnnualReportRecord(record)

    if (!next.year || next.year < 2000 || next.year > 9999) {
      throw new Error('ANNUAL_REPORT_YEAR_INVALID')
    }

    if (years.has(next.year)) {
      throw new Error('ANNUAL_REPORT_YEAR_DUPLICATED')
    }

    years.add(next.year)
    return next
  })
}

function validateReports(records) {
  if (!Array.isArray(records)) {
    throw new Error('REPORTS_PAYLOAD_MUST_BE_ARRAY')
  }

  const ids = new Set()
  return records.map((record) => {
    const next = normalizeReportRecord(record)

    if (!next.id || !next.title || !next.project || !next.author || !next.content) {
      throw new Error('REPORT_REQUIRED_FIELDS_MISSING')
    }

    if (ids.has(next.id)) {
      throw new Error('REPORT_ID_DUPLICATED')
    }

    ids.add(next.id)
    return next
  })
}

async function requireSession(request, env, minimumRole = 'internal') {
  return verifySupabaseAccess(request, env, minimumRole)
}

function authFailureResponse(access) {
  return json(
    { error: access?.error || 'UNAUTHORIZED' },
    { status: access?.status || 401 }
  )
}

async function handleDeals(request, env) {
  const session = await requireSession(request, env, 'internal')

  if (!session.ok) {
    return authFailureResponse(session)
  }

  // 仅 admin(owner) 的查询才包含结算密文列；internal/manager 连密文都拿不到。
  const settlementColumn = session.role === 'admin' ? ',settlement_cipher' : ''
  const ownerOnlyFilter = session.role === 'admin' ? '' : '&owner_only=eq.false'
  const rows = await supabaseDataRequest(
    env,
    `/commercial_deals?select=id,brand,service,progress,remark,category,referrer,owner,updated_at,muted,owner_only,report_cooperation_id${settlementColumn}${ownerOnlyFilter}&order=sort_order.asc,updated_at.desc,id.asc`
  )

  return json({
    deals: (rows || []).map(mapDealRow)
  })
}

async function handleReports(request, env) {
  const session = await requireSession(request, env, 'internal')

  if (!session.ok) {
    return authFailureResponse(session)
  }

  const rows = await supabaseDataRequest(
    env,
    '/promotion_reports?select=id,title,article_title,project,author,period,published_at,platforms,stats,platform_stats,author_sections,content,cooperation_id&order=sort_order.asc,published_at.desc,id.desc'
  )

  return json({
    reports: (rows || []).map(mapReportRow)
  })
}

async function handleOpsSupportSummaries(request, env) {
  const session = await requireSession(request, env, 'admin')

  if (!session.ok) {
    return authFailureResponse(session)
  }

  const rows = await supabaseDataRequest(
    env,
    '/ops_support_summaries?select=id,title,period,participant_count,status,updated_at,settlement_cipher&order=sort_order.asc,period.desc'
  )

  return json({
    summaries: (rows || []).map(mapOpsSupportSummaryRow)
  })
}

const QUOTE_STATUSES = new Set(['draft', 'quoted', 'negotiating', 'won', 'cancelled', 'expired'])
const QUOTE_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/
const QUOTE_CIPHER_MAX_LENGTH = 4 * 1024 * 1024

export function isValidQuoteCipher(cipher) {
  if (typeof cipher !== 'string' || cipher.length === 0 || cipher.length > QUOTE_CIPHER_MAX_LENGTH) return false
  let envelope
  try {
    envelope = JSON.parse(cipher)
  } catch {
    return false
  }
  if (!envelope || typeof envelope !== 'object') return false
  if (envelope.v !== 2 || envelope.alg !== 'AES-256-GCM') return false
  if (!envelope.iv || !envelope.ct || !envelope.tag) return false
  if (!Array.isArray(envelope.recipients) || envelope.recipients.length === 0) return false
  const kids = new Set()
  for (const recipient of envelope.recipients) {
    if (!recipient?.kid || recipient?.alg !== 'RSA-OAEP-256' || !recipient?.ek) return false
    if (kids.has(recipient.kid)) return false
    kids.add(recipient.kid)
  }
  return true
}

export function mapQuoteRow(row) {
  return {
    id: row.id || '',
    status: row.status || 'draft',
    revision: Number(row.revision || 1),
    cipher: row.cipher || '',
    createdBy: row.created_by || '',
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || ''
  }
}

async function handleQuotesList(request, env) {
  const session = await requireSession(request, env, 'admin')

  if (!session.ok) {
    return authFailureResponse(session)
  }

  const rows = await supabaseDataRequest(
    env,
    '/quote_records?select=id,status,revision,cipher,created_by,created_at,updated_at&order=updated_at.desc,id.asc'
  )

  return json({
    quotes: (rows || []).map(mapQuoteRow)
  })
}

async function handleQuoteSave(request, env, quoteId) {
  const session = await requireSession(request, env, 'admin')

  if (!session.ok) {
    return authFailureResponse(session)
  }

  if (!QUOTE_ID_PATTERN.test(quoteId)) {
    return json({ error: 'INVALID_QUOTE_ID' }, { status: 400 })
  }

  const body = await request.json().catch(() => null)
  const status = String(body?.status || '').trim()
  const cipher = body?.cipher
  const expectedRevision = Number(body?.expectedRevision ?? 0)

  if (!QUOTE_STATUSES.has(status)) {
    return json({ error: 'INVALID_QUOTE_STATUS' }, { status: 400 })
  }
  if (!isValidQuoteCipher(cipher)) {
    return json({ error: 'INVALID_QUOTE_ENVELOPE' }, { status: 400 })
  }
  if (!Number.isInteger(expectedRevision) || expectedRevision < 0) {
    return json({ error: 'INVALID_QUOTE_REVISION' }, { status: 400 })
  }

  const now = new Date().toISOString()

  try {
    if (expectedRevision === 0) {
      const existing = await supabaseDataRequest(
        env,
        `/quote_records?id=eq.${encodeURIComponent(quoteId)}&select=revision&limit=1`
      )
      if (existing?.length) {
        return json({ error: 'QUOTE_CONFLICT' }, { status: 409 })
      }
      const rows = await supabaseDataRequest(env, '/quote_records', {
        method: 'POST',
        body: {
          id: quoteId,
          status,
          revision: 1,
          cipher,
          created_by: session.user?.id || null,
          created_at: now,
          updated_at: now
        },
        prefer: 'return=representation'
      })
      const row = Array.isArray(rows) ? rows[0] : rows
      if (!row) return json({ error: 'QUOTE_SAVE_FAILED' }, { status: 500 })
      return json({ quote: mapQuoteRow(row) })
    }

    const rows = await supabaseDataRequest(
      env,
      `/quote_records?id=eq.${encodeURIComponent(quoteId)}&revision=eq.${expectedRevision}`,
      {
        method: 'PATCH',
        body: {
          status,
          revision: expectedRevision + 1,
          cipher,
          updated_at: now
        },
        prefer: 'return=representation'
      }
    )
    if (!Array.isArray(rows) || rows.length === 0) {
      return json({ error: 'QUOTE_CONFLICT' }, { status: 409 })
    }
    return json({ quote: mapQuoteRow(rows[0]) })
  } catch (error) {
    if (error?.payload?.code === '23505' || error?.status === 409) {
      return json({ error: 'QUOTE_CONFLICT' }, { status: 409 })
    }
    return dataErrorResponse(error)
  }
}

async function handleQuoteDelete(request, env, quoteId) {
  const session = await requireSession(request, env, 'admin')

  if (!session.ok) {
    return authFailureResponse(session)
  }
  if (!QUOTE_ID_PATTERN.test(quoteId)) {
    return json({ error: 'INVALID_QUOTE_ID' }, { status: 400 })
  }

  try {
    await supabaseDataRequest(env, `/quote_records?id=eq.${encodeURIComponent(quoteId)}`, {
      method: 'DELETE',
      prefer: 'return=minimal'
    })
    return json({ ok: true })
  } catch (error) {
    return dataErrorResponse(error)
  }
}

async function handleClientReport(request, env, reportId) {
  const session = await requireSession(request, env, 'internal')

  if (!session.ok) {
    return authFailureResponse(session)
  }

  const rows = await supabaseDataRequest(
    env,
    `/promotion_reports?select=id,title,article_title,project,author,period,published_at,platforms,stats,platform_stats,author_sections,content,cooperation_id&id=eq.${encodeURIComponent(reportId)}&limit=1`
  )
  const row = rows?.[0]

  if (!row) {
    return json({ error: 'NOT_FOUND' }, { status: 404 })
  }

  return json({ report: mapReportRow(row) })
}

async function handleClientApi(request, env) {
  if (missingSupabaseDataConfig(env)) {
    return json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 500 })
  }

  const url = new URL(request.url)
  const reportMatch = url.pathname.match(/^\/api\/client\/reports\/([^/]+)$/)

  if (request.method === 'GET' && reportMatch) {
    try {
      return await handleClientReport(request, env, decodeURIComponent(reportMatch[1]))
    } catch (error) {
      return dataErrorResponse(error)
    }
  }

  return json({ error: 'NOT_FOUND' }, { status: 404 })
}

async function handleReportCoopIds(request, env) {
  const session = await requireSession(request, env, 'internal')

  if (!session.ok) {
    return authFailureResponse(session)
  }

  const rows = await supabaseDataRequest(
    env,
    '/promotion_reports?select=cooperation_id'
  )
  const cooperationIds = Array.from(new Set(
    (rows || [])
      .map((row) => String(row.cooperation_id || '').trim().toLowerCase())
      .filter(Boolean)
  ))

  return json({
    cooperationIds
  })
}

async function handleHealth(_request, env) {
  const counts = await supabaseDataRequest(env, '/rpc/get_internal_data_counts', {
    method: 'POST',
    body: {}
  })

  return json({
    ok: true,
    service: 'blogger-alliance-internal-api',
    database: 'supabase',
    authPolicy: {
      provider: 'supabase',
      roles: ['member', 'internal', 'manager', 'admin']
    },
    counts: {
      deals: Number(counts?.deals || 0),
      reports: Number(counts?.reports || 0),
      annualReports: Number(counts?.annualReports || 0),
      opsSupportSummaries: Number(counts?.opsSupportSummaries || 0),
      quoteRecords: Number(counts?.quoteRecords || 0)
    },
    timestamp: new Date().toISOString()
  })
}

async function handlePublicAnnualReport(request, env) {
  const session = await requireSession(request, env, 'internal')

  if (!session.ok) {
    return authFailureResponse(session)
  }

  const url = new URL(request.url)
  const yearParam = url.searchParams.get('year')
  const yearNumber = Number(yearParam)
  if (yearParam && Number.isFinite(yearNumber)) {
    const rows = await supabaseDataRequest(
      env,
      `/annual_reports?select=year,partners,summary_cards,highlights,intro,updated_at&year=eq.${Math.trunc(yearNumber)}&limit=1`
    )
    const row = rows?.[0]
    if (!row) {
      return json({ error: 'NOT_FOUND' }, { status: 404 })
    }
    return json({ report: mapAnnualRow(row) })
  }

  const rows = await supabaseDataRequest(
    env,
    '/annual_reports?select=year,partners,summary_cards,highlights,intro,updated_at&order=year.desc'
  )
  return json({
    reports: (rows || []).map(mapAnnualRow)
  })
}

async function handleAnnualReportsAdminList(request, env) {
  const session = await requireSession(request, env, 'internal')

  if (!session.ok) {
    return authFailureResponse(session)
  }

  const rows = await supabaseDataRequest(
    env,
    '/annual_reports?select=year,partners,summary_cards,highlights,intro,updated_at&order=year.desc'
  )

  return json({
    reports: (rows || []).map(mapAnnualRow)
  })
}

async function replaceReports(env, reports) {
  return supabaseDataRequest(env, '/rpc/replace_promotion_reports', {
    method: 'POST',
    body: { records: reports }
  })
}

async function replaceAnnualReports(env, reports) {
  return supabaseDataRequest(env, '/rpc/replace_annual_reports', {
    method: 'POST',
    body: { records: reports }
  })
}

async function handleAdminAnnualReportsUpdate(request, env) {
  const session = await requireSession(request, env, 'admin')

  if (!session.ok) {
    return authFailureResponse(session)
  }

  const body = await request.json().catch(() => null)

  try {
    const reports = validateAnnualReports(body?.reports)
    const count = await replaceAnnualReports(env, reports)
    return json({ ok: true, count: Number(count || reports.length) })
  } catch (error) {
    if (error.status) return dataErrorResponse(error)
    return json({ error: error.message || 'INVALID_ANNUAL_REPORTS_PAYLOAD' }, { status: 400 })
  }
}

async function handleAdminReportsUpdate(request, env) {
  const session = await requireSession(request, env, 'admin')

  if (!session.ok) {
    return authFailureResponse(session)
  }

  const body = await request.json().catch(() => null)

  try {
    const reports = validateReports(body?.reports)
    const count = await replaceReports(env, reports)
    return json({ ok: true, count: Number(count || reports.length) })
  } catch (error) {
    if (error.status) return dataErrorResponse(error)
    return json({ error: error.message || 'INVALID_REPORTS_PAYLOAD' }, { status: 400 })
  }
}

const ASSIGNABLE_ROLES = ['member', 'internal', 'manager', 'admin']

async function handleAdminUsersList(request, env) {
  const session = await requireSession(request, env, 'admin')

  if (!session.ok) {
    return authFailureResponse(session)
  }

  const rows = await supabaseDataRequest(
    env,
    '/profiles?select=id,email,display_name,avatar_url,role,created_at,updated_at&order=created_at.desc'
  )

  return json({
    users: (rows || []).map((row) => ({
      id: row.id || '',
      email: row.email || '',
      displayName: row.display_name || '',
      avatarUrl: row.avatar_url || '',
      role: row.role || 'member',
      createdAt: row.created_at || '',
      updatedAt: row.updated_at || ''
    }))
  })
}

async function handleAdminUserRoleUpdate(request, env, userId) {
  const session = await requireSession(request, env, 'admin')

  if (!session.ok) {
    return authFailureResponse(session)
  }

  // 禁止管理员修改自己的角色，避免误操作把自己降权锁死
  if (session.user?.id === userId) {
    return json({ error: 'CANNOT_CHANGE_OWN_ROLE' }, { status: 400 })
  }

  const body = await request.json().catch(() => null)
  const role = String(body?.role || '').trim()

  if (!ASSIGNABLE_ROLES.includes(role)) {
    return json({ error: 'INVALID_ROLE' }, { status: 400 })
  }

  try {
    const rows = await supabaseDataRequest(
      env,
      `/profiles?id=eq.${encodeURIComponent(userId)}&select=id,email,display_name,role,updated_at`,
      {
        method: 'PATCH',
        body: { role, updated_at: new Date().toISOString() },
        prefer: 'return=representation'
      }
    )

    if (!rows?.length) {
      return json({ error: 'NOT_FOUND' }, { status: 404 })
    }

    return json({ ok: true, user: rows[0] })
  } catch (error) {
    return dataErrorResponse(error)
  }
}

async function handleApi(request, env) {
  if (missingSupabaseDataConfig(env)) {
    return json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 500 })
  }

  const url = new URL(request.url)

  if (request.method === 'GET' && url.pathname === '/api/internal/health') {
    try {
      return await handleHealth(request, env)
    } catch (error) {
      return dataErrorResponse(error)
    }
  }

  if (request.method === 'GET' && url.pathname === '/api/internal/deals') {
    try {
      return await handleDeals(request, env)
    } catch (error) {
      return dataErrorResponse(error)
    }
  }

  if (request.method === 'GET' && url.pathname === '/api/internal/reports') {
    try {
      return await handleReports(request, env)
    } catch (error) {
      return dataErrorResponse(error)
    }
  }

  if (request.method === 'GET' && url.pathname === '/api/internal/admin/ops-support-summaries') {
    try {
      return await handleOpsSupportSummaries(request, env)
    } catch (error) {
      return dataErrorResponse(error)
    }
  }

  if (request.method === 'GET' && url.pathname === '/api/internal/admin/quotes') {
    try {
      return await handleQuotesList(request, env)
    } catch (error) {
      return dataErrorResponse(error)
    }
  }

  const quoteMatch = url.pathname.match(/^\/api\/internal\/admin\/quotes\/([^/]+)$/)

  if (quoteMatch && request.method === 'PUT') {
    return handleQuoteSave(request, env, decodeURIComponent(quoteMatch[1]))
  }

  if (quoteMatch && request.method === 'DELETE') {
    return handleQuoteDelete(request, env, decodeURIComponent(quoteMatch[1]))
  }

  if (request.method === 'GET' && url.pathname === '/api/internal/reports/coop-ids') {
    try {
      return await handleReportCoopIds(request, env)
    } catch (error) {
      return dataErrorResponse(error)
    }
  }

  if (request.method === 'PUT' && url.pathname === '/api/internal/admin/reports') {
    return handleAdminReportsUpdate(request, env)
  }

  if (request.method === 'GET' && url.pathname === '/api/internal/annual-reports') {
    try {
      return await handleAnnualReportsAdminList(request, env)
    } catch (error) {
      return dataErrorResponse(error)
    }
  }

  if (request.method === 'PUT' && url.pathname === '/api/internal/admin/annual-reports') {
    return handleAdminAnnualReportsUpdate(request, env)
  }

  if (request.method === 'GET' && url.pathname === '/api/internal/admin/users') {
    try {
      return await handleAdminUsersList(request, env)
    } catch (error) {
      return dataErrorResponse(error)
    }
  }

  const userRoleMatch = url.pathname.match(/^\/api\/internal\/admin\/users\/([^/]+)\/role$/)

  if (request.method === 'PUT' && userRoleMatch) {
    return handleAdminUserRoleUpdate(request, env, decodeURIComponent(userRoleMatch[1]))
  }

  return json({ error: 'NOT_FOUND' }, { status: 404 })
}

async function handlePublic(request, env) {
  const url = new URL(request.url)

  if (request.method === 'GET' && url.pathname === '/api/public/auth-config') {
    if (missingSupabaseConfig(env)) {
      return json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503 })
    }

    return json(
      {
        supabaseUrl: env.SUPABASE_URL,
        supabaseAnonKey: env.SUPABASE_ANON_KEY,
        turnstileSiteKey: getTurnstileSiteKey(env)
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=300'
        }
      }
    )
  }

  if (request.method === 'POST' && url.pathname === '/api/public/auth/register') {
    return handlePublicAuthRegister(request, env)
  }

  if (request.method === 'POST' && url.pathname === '/api/public/auth/login') {
    return handlePublicAuthLogin(request, env)
  }

  if (missingSupabaseDataConfig(env)) {
    return json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 500 })
  }

  if (request.method === 'GET' && url.pathname === '/api/public/annual-report') {
    try {
      return await handlePublicAnnualReport(request, env)
    } catch (error) {
      return dataErrorResponse(error)
    }
  }

  return json({ error: 'NOT_FOUND' }, { status: 404 })
}

function isWebLlmRoute(pathname) {
  return pathname === '/workspace/web-llm' || pathname.startsWith('/workspace/web-llm/')
}

function withWebLlmIsolation(response) {
  const headers = new Headers(response.headers)
  headers.set('Cross-Origin-Embedder-Policy', 'credentialless')
  headers.set('Cross-Origin-Opener-Policy', 'same-origin')
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  })
}

async function handleAssets(request, env) {
  if (!env.ASSETS) {
    return new Response('ASSETS binding not configured', { status: 500 })
  }

  const response = await env.ASSETS.fetch(request)
  const url = new URL(request.url)
  const acceptsHtml = (request.headers.get('Accept') || '').includes('text/html')

  /** 少数情况下资产层会对深链返回 30x 到站点根路径，打断 SPA；改为回退 index.html */
  if (
    request.method === 'GET' &&
    acceptsHtml &&
    response.status >= 300 &&
    response.status < 400
  ) {
    const loc = response.headers.get('Location')
    if (loc) {
      try {
        const locUrl = new URL(loc, url)
        const path = locUrl.pathname.replace(/\/$/, '') || '/'
        if ((path === '' || path === '/') && url.pathname !== '/' && url.pathname !== '/index.html') {
          const indexUrl = new URL('/index.html', url)
          const fallback = await env.ASSETS.fetch(new Request(indexUrl.toString(), request))
          if (isWebLlmRoute(url.pathname)) {
            return withWebLlmIsolation(fallback)
          }
          return fallback
        }
      } catch {
        /* ignore malformed Location */
      }
    }
  }

  if (response.status !== 404 || request.method !== 'GET' || !acceptsHtml) {
    if (acceptsHtml && isWebLlmRoute(url.pathname)) {
      return withWebLlmIsolation(response)
    }
    return response
  }

  const indexUrl = new URL('/index.html', url)
  const fallback = await env.ASSETS.fetch(new Request(indexUrl.toString(), request))
  if (isWebLlmRoute(url.pathname)) {
    return withWebLlmIsolation(fallback)
  }
  return fallback
}

const CLOUDCOST_HOST = 'cloudcost.blogger-alliance.cn'

function normalizeSiteRequest(request) {
  const url = new URL(request.url)

  if (url.hostname === CLOUDCOST_HOST || url.hostname === `www.${CLOUDCOST_HOST}`) {
    if (url.pathname === '/' || url.pathname === '') {
      url.pathname = '/cloudcost'
      return new Request(url.toString(), request)
    }
  }

  return request
}

async function deleteExpiredUnverifiedUsers(env) {
  if (missingSupabaseDataConfig(env)) {
    throw new Error('SUPABASE_SERVICE_ROLE_NOT_CONFIGURED')
  }

  const users = []
  const perPage = 1000

  for (let page = 1; ; page += 1) {
    const response = await fetch(
      `${getSupabaseBaseUrl(env)}/auth/v1/admin/users?page=${page}&per_page=${perPage}`,
      {
        headers: {
          Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
          apikey: env.SUPABASE_SERVICE_ROLE_KEY,
          Accept: 'application/json'
        }
      }
    )

    if (!response.ok) {
      throw new Error(`SUPABASE_AUTH_USERS_LIST_FAILED_${response.status}`)
    }

    const payload = await response.json()
    const pageUsers = Array.isArray(payload?.users) ? payload.users : []
    users.push(...pageUsers)

    if (pageUsers.length < perPage) {
      break
    }
  }

  const expiredIds = users
    .filter((user) => isExpiredUnverifiedPasswordUser(user))
    .map((user) => user.id)

  await Promise.all(expiredIds.map(async (userId) => {
    const response = await fetch(
      `${getSupabaseBaseUrl(env)}/auth/v1/admin/users/${encodeURIComponent(userId)}`,
      {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
          apikey: env.SUPABASE_SERVICE_ROLE_KEY
        }
      }
    )

    if (!response.ok && response.status !== 404) {
      throw new Error(`SUPABASE_AUTH_USER_DELETE_FAILED_${response.status}`)
    }
  }))

  return expiredIds.length
}

export default {
  async fetch(request, env) {
    request = normalizeSiteRequest(request)
    const url = new URL(request.url)

    if (url.pathname.startsWith('/api/internal/')) {
      return handleApi(request, env)
    }

    if (url.pathname.startsWith('/api/public/')) {
      return handlePublic(request, env)
    }

    if (url.pathname.startsWith('/api/client/')) {
      return handleClientApi(request, env)
    }

    return handleAssets(request, env)
  },

  async scheduled(_controller, env) {
    const deletedCount = await deleteExpiredUnverifiedUsers(env)
    console.log(`Expired unverified auth users deleted: ${deletedCount}`)
  }
}
