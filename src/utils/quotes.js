export function cents(value) {
  const s = String(value ?? '').trim()
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(s)) throw Error('金额请填写非负数字，最多两位小数。')
  return Math.round(Number(s) * 100)
}

export function money(amount) {
  return (amount / 100).toLocaleString('zh-CN', { style: 'currency', currency: 'CNY' })
}

export function summarize(rows) {
  const names = new Set()
  let total = 0
  let cost = 0
  if (!rows.length) throw Error('请添加博主。')
  for (const row of rows) {
    const name = row.name.trim().toLowerCase()
    if (!name || names.has(name)) throw Error('请填写博主昵称，且不要重复。')
    names.add(name)
    const price = cents(row.price)
    if (!price) throw Error('博主报价须大于零。')
    total += price
    if (row.cost === '') cost = null
    else {
      const amount = cents(row.cost)
      if (cost !== null) cost += amount
    }
  }
  return { total, cost, average: Math.round(total / rows.length) }
}

export function quoteText(form) {
  const { total, average } = summarize(form.rows)
  return [form.brand.trim() + ' · 博主联盟合作报价', form.scope.trim(),
    ...form.rows.map(row => row.name.trim() + '  ' + money(cents(row.price))),
    form.rows.length + ' 位，均价 ' + money(average) + '，合计 ' + money(total)].join('\n')
}

export function recordRound(previous, form, action) {
  if (previous?.action === '确认成交') throw Error('已成交，请新建报价。')
  const { total } = summarize(form.rows)
  if (!form.brand.trim() || !form.scope.trim()) throw Error('请填写品牌及合作内容。')
  if (action === '品牌还价' && !cents(form.offer)) throw Error('请填写品牌还价总额。')
  if (action === '品牌还价' && !previous) throw Error('请先保存联盟报价。')
  if (action === '确认成交' && (!previous || !cents(form.deal))) throw Error('请先保存报价并填写成交总额。')
  const round = {
    action, date: new Date().toISOString(), total,
    rows: form.rows.map(r => ({ ...r })), scope: form.scope.trim(), note: form.note.trim(),
    offer: action === '品牌还价' ? cents(form.offer) : null,
    deal: action === '确认成交' ? cents(form.deal) : null
  }
  return { id: previous?.id || crypto.randomUUID(), brand: form.brand.trim(), action,
    rounds: [round, ...(previous?.rounds || [])] }
}
