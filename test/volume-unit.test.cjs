'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createMarket } = require('../lib/market.cjs')
test('chart volume is reported in lots (手) for both periods', async () => {
  const market = createMarket(async url => {
    const data = url.includes('trends2')
      ? { code: '600000', market: 1, name: '浦发银行', trends: ['2026-01-01 09:30,10,11,12,9,100,110000,10'] }
      : { code: '600000', market: 1, name: '浦发银行', klines: ['2026-01-01,10,12,13,9,200,240000'] }
    return new Response(JSON.stringify({ data }))
  })
  for (const period of ['minute', 'daily']) {
    const chart = await market.chart('sh600000', period)
    assert.equal(chart.volumeUnit, '手')
    assert.ok(chart.points[0].volume > 0)
  }
})
test('client and README no longer call the volume unit unconfirmed', () => {
  const client = fs.readFileSync(path.join(__dirname, '../client.js'), 'utf8')
  const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8')
  assert.doesNotMatch(client, /来源单位待确认/)
  assert.doesNotMatch(readme, /来源单位待确认/)
  assert.match(readme, /单位为手/)
})
