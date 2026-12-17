import test from 'node:test'
import assert from 'node:assert/strict'
import { cents, summarize, recordRound, quoteText } from '../src/utils/quotes.js'
import { sealQuoteBook, decryptSettlementWithDevice } from '../src/utils/settlementCrypto.js'

const form = () => ({ brand:'测试品牌', scope:'原创图文', rows:[{ name:'甲', price:'10.25', cost:'3.16' }], note:'私有说明', offer:'', deal:'' })

test('逐人汇总、成本缺失与重复昵称', () => {
  const rows = form().rows
  assert.deepEqual(summarize(rows), {total:1025, average:1025, cost:316})
  rows.push({ name:'乙', price:'1.05', cost:'' })
  assert.deepEqual(summarize(rows), {total:1130, average:565, cost:null})
  assert.throws(() => summarize([...rows, {...rows[0], name:' 甲'}]))
  for (const n of ['', '-1', '1.001', 'NaN']) assert.throws(() => cents(n))
})

test('协商保留各轮快照，成交后锁定，品牌文案排除内部字段', () => {
  const f = form()
  assert.throws(() => recordRound(null,f,'品牌还价'))
  const first = recordRound(null,f,'联盟报价')
  f.offer = '8.92'
  const offer = recordRound(first,f,'品牌还价')
  f.rows[0].price = '9'
  const revised = recordRound(offer,f,'联盟报价')
  f.deal = '8.96'
  const done = recordRound(revised,f,'确认成交')
  assert.equal(done.rounds[0].deal,896)
  assert.equal(done.rounds[2].offer,892)
  assert.equal(done.rounds[3].total,1025)
  assert.throws(() => recordRound(done,f,'联盟报价'))
  assert.doesNotMatch(quoteText(f),/私有说明|3\.16|8\.92|8\.96/)
})

test('设备加密往返、错误设备和篡改拒绝', async () => {
  const pair = await crypto.subtle.generateKey({ name:'RSA-OAEP', modulusLength:2048, publicExponent:new Uint8Array([1,0,1]), hash:'SHA-256' },false,['encrypt','decrypt'])
  const device = { kid:'test', publicKeyJwk:await crypto.subtle.exportKey('jwk',pair.publicKey), privateKey:pair.privateKey }
  const book = [recordRound(null,form(),'联盟报价')]
  const sealed = await sealQuoteBook(book,device)
  assert.ok(!JSON.stringify(sealed).includes('私有说明'))
  assert.deepEqual(await decryptSettlementWithDevice(sealed,device),book)
  await assert.rejects(decryptSettlementWithDevice(sealed,{...device,kid:'other'}))
  await assert.rejects(decryptSettlementWithDevice({...sealed,tag:'AAAA'},device))
})
