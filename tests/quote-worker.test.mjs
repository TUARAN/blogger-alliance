import test from 'node:test'
import assert from 'node:assert/strict'
import worker, { isValidQuoteCipher, mapQuoteRow } from '../cloudflare/worker.js'

const ENV = {
  SUPABASE_URL: 'https://supabase.example.test',
  SUPABASE_ANON_KEY: 'anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role-key'
}

const VALID_CIPHER = JSON.stringify({
  v: 2,
  alg: 'AES-256-GCM',
  iv: 'iv-value',
  ct: 'ct-value',
  tag: 'tag-value',
  recipients: [{ kid: 'device-1', alg: 'RSA-OAEP-256', ek: 'ek-value' }]
})

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
}

async function withMockFetch(handler, run) {
  const original = globalThis.fetch
  globalThis.fetch = handler
  try {
    return await run()
  } finally {
    globalThis.fetch = original
  }
}

function authMock({ role = 'admin', quoteRows = [], existing = [], onWrite = null } = {}) {
  return async (url, init = {}) => {
    const text = String(url)
    const method = init.method || 'GET'
    if (text.endsWith('/auth/v1/user')) return jsonResponse({ id: 'u1', email: 'owner@example.test' })
    if (text.includes('/rest/v1/profiles')) return jsonResponse([{ role }])
    if (text.includes('/rest/v1/quote_records')) {
      if (method === 'GET') {
        if (text.includes('select=revision')) return jsonResponse(existing)
        return jsonResponse(quoteRows)
      }
      if (method === 'PATCH' || method === 'POST' || method === 'DELETE') {
        if (onWrite) onWrite({ url: text, method, body: init.body ? JSON.parse(init.body) : null })
        if (method === 'POST') {
          const body = JSON.parse(init.body)
          return jsonResponse([{
            id: body.id,
            status: body.status,
            revision: 1,
            cipher: body.cipher,
            created_by: body.created_by,
            created_at: body.created_at,
            updated_at: body.updated_at
          }])
        }
        if (method === 'PATCH') {
          const body = JSON.parse(init.body)
          return jsonResponse([{
            id: 'q1',
            status: body.status,
            revision: body.revision,
            cipher: body.cipher,
            created_by: 'u1',
            created_at: '2026-01-01T00:00:00.000Z',
            updated_at: body.updated_at
          }])
        }
        return new Response(null, { status: 204 })
      }
    }
    throw new Error(`Unexpected fetch: ${method} ${text}`)
  }
}

test('报价密文信封校验与行映射不泄露额外明文字段', () => {
  assert.equal(isValidQuoteCipher(VALID_CIPHER), true)
  assert.equal(isValidQuoteCipher(''), false)
  assert.equal(isValidQuoteCipher('not-json'), false)
  assert.equal(isValidQuoteCipher(JSON.stringify({ ...JSON.parse(VALID_CIPHER), v: 1 })), false)
  assert.equal(isValidQuoteCipher(JSON.stringify({ ...JSON.parse(VALID_CIPHER), recipients: [] })), false)
  assert.equal(isValidQuoteCipher(JSON.stringify({
    ...JSON.parse(VALID_CIPHER),
    recipients: [
      { kid: 'same', alg: 'RSA-OAEP-256', ek: 'a' },
      { kid: 'same', alg: 'RSA-OAEP-256', ek: 'b' }
    ]
  })), false)
  assert.equal(isValidQuoteCipher(JSON.stringify({
    ...JSON.parse(VALID_CIPHER),
    recipients: [{ kid: 'k', alg: 'RSA-OAEP-256' }]
  })), false)

  const mapped = mapQuoteRow({
    id: 'q1',
    status: 'negotiating',
    revision: 4,
    cipher: VALID_CIPHER,
    created_by: 'u1',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-02T00:00:00.000Z',
    brand: '不应下发的明文',
    cost: '123.45'
  })
  assert.deepEqual(Object.keys(mapped).sort(), ['cipher', 'createdAt', 'createdBy', 'id', 'revision', 'status', 'updatedAt'])
  assert.ok(!JSON.stringify(mapped).includes('不应下发'))
  assert.ok(!JSON.stringify(mapped).includes('123.45'))
})

test('报价接口只允许 admin，普通管理员与成员返回 403 且不查询报价表', async () => {
  for (const role of ['member', 'internal', 'manager']) {
    const calls = []
    const handler = authMock({ role })
    await withMockFetch(async (url, init) => {
      calls.push(String(url))
      return handler(url, init)
    }, async () => {
      const response = await worker.fetch(new Request('https://site.test/api/internal/admin/quotes', {
        headers: { Authorization: 'Bearer token' }
      }), ENV)
      assert.equal(response.status, 403)
      assert.equal((await response.json()).error, 'FORBIDDEN')
    })
    assert.equal(calls.filter((url) => url.includes('quote_records')).length, 0)
  }

  let fetchCount = 0
  await withMockFetch(async () => {
    fetchCount += 1
    throw new Error('should not fetch')
  }, async () => {
    const response = await worker.fetch(new Request('https://site.test/api/internal/admin/quotes'), ENV)
    assert.equal(response.status, 401)
    assert.equal(fetchCount, 0)
  })
})

test('admin 查询只返回密文信封与元数据', async () => {
  const handler = authMock({
    role: 'admin',
    quoteRows: [{
      id: 'q1',
      status: 'negotiating',
      revision: 2,
      cipher: VALID_CIPHER,
      created_by: 'u1',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-02T00:00:00.000Z',
      brand: '明文品牌',
      price: '999'
    }]
  })
  await withMockFetch(handler, async () => {
    const response = await worker.fetch(new Request('https://site.test/api/internal/admin/quotes', {
      headers: { Authorization: 'Bearer token' }
    }), ENV)
    assert.equal(response.status, 200)
    const payload = await response.json()
    assert.equal(payload.quotes.length, 1)
    assert.equal(payload.quotes[0].id, 'q1')
    assert.equal(payload.quotes[0].revision, 2)
    assert.equal(payload.quotes[0].cipher, VALID_CIPHER)
    assert.ok(!JSON.stringify(payload).includes('明文品牌'))
    assert.ok(!JSON.stringify(payload).includes('999'))
  })
})

test('admin 保存拒绝非法密文，合法密文以乐观锁新增', async () => {
  const writes = []
  await withMockFetch(authMock({ role: 'admin', onWrite: (info) => writes.push(info) }), async () => {
    const invalidResponse = await worker.fetch(new Request('https://site.test/api/internal/admin/quotes/q1', {
      method: 'PUT',
      headers: { Authorization: 'Bearer token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'quoted', cipher: '{"v":1}', expectedRevision: 0 })
    }), ENV)
    assert.equal(invalidResponse.status, 400)
    assert.equal((await invalidResponse.json()).error, 'INVALID_QUOTE_ENVELOPE')
    assert.equal(writes.length, 0)

    const invalidStatus = await worker.fetch(new Request('https://site.test/api/internal/admin/quotes/q1', {
      method: 'PUT',
      headers: { Authorization: 'Bearer token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'unknown', cipher: VALID_CIPHER, expectedRevision: 0 })
    }), ENV)
    assert.equal(invalidStatus.status, 400)
    assert.equal((await invalidStatus.json()).error, 'INVALID_QUOTE_STATUS')
    assert.equal(writes.length, 0)
  })

  await withMockFetch(authMock({ role: 'admin', existing: [], onWrite: (info) => writes.push(info) }), async () => {
    const response = await worker.fetch(new Request('https://site.test/api/internal/admin/quotes/q-new', {
      method: 'PUT',
      headers: { Authorization: 'Bearer token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'draft', cipher: VALID_CIPHER, expectedRevision: 0 })
    }), ENV)
    assert.equal(response.status, 200)
    const payload = await response.json()
    assert.equal(payload.quote.id, 'q-new')
    assert.equal(payload.quote.revision, 1)
    assert.equal(payload.quote.status, 'draft')
    assert.equal(writes.length, 1)
    assert.equal(writes[0].method, 'POST')
    assert.equal(writes[0].body.cipher, VALID_CIPHER)
    assert.equal(writes[0].body.id, 'q-new')
  })

  const conflictWrites = []
  await withMockFetch(authMock({
    role: 'admin',
    existing: [{ revision: 2 }],
    onWrite: (info) => conflictWrites.push(info)
  }), async () => {
    const response = await worker.fetch(new Request('https://site.test/api/internal/admin/quotes/q1', {
      method: 'PUT',
      headers: { Authorization: 'Bearer token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'draft', cipher: VALID_CIPHER, expectedRevision: 0 })
    }), ENV)
    assert.equal(response.status, 409)
    assert.equal((await response.json()).error, 'QUOTE_CONFLICT')
    assert.equal(conflictWrites.length, 0)
  })
})
