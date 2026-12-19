'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const { createMarket } = require('../lib/market.cjs')

test('quote carries volume and volume ratio for alerts', async () => {
  const market = createMarket(async () => new Response(JSON.stringify({ data: { f57: '600000', f58: '浦发银行', f43: 12, f47: 408981, f50: 2.4, f169: 0.4, f170: 3.4, f86: 1 } })))
  const quote = await market.quote('sh600000')
  assert.equal(quote.volume, 408981)
  assert.equal(quote.volumeRatio, 2.4)
})

function loadHelpers() {
  const react = { createElement: () => ({}), useState: () => [null, () => {}], useEffect: () => {}, useRef: value => ({ current: value }), Fragment: 'fragment' }
  const sandbox = { window: { __ModuleLoader__: { load: item => { sandbox.__component = item } } } }
  const file = fs.readFileSync(path.join(__dirname, '../client.js'), 'utf8')
  vm.runInNewContext(file.replace('    function StockPanel() {', '    globalThis.__helpers = { evaluateAlerts, shanghaiDate }\n    function StockPanel() {'), sandbox)
  sandbox.__component.factory(() => react)
  return sandbox.__helpers
}

test('alerts fire on percent thresholds and volume ratio, watchlist only', () => {
  const { evaluateAlerts } = loadHelpers()
  const quotes = [
    { symbol: 'sh600000', name: '浦发银行', price: 12, percent: 3.4, volumeRatio: 1.1 },
    { symbol: 'sz000001', name: '平安银行', price: 11, percent: -5.6, volumeRatio: 2.4 },
    { symbol: 'sh000001', name: '上证指数', price: 4000, percent: 6, volumeRatio: 3 },
    { symbol: 'sz399001', name: '深证成指', price: 100, percent: 1, volumeRatio: 1 },
  ]
  const alerts = evaluateAlerts(quotes, ['sh600000', 'sz000001', 'sz399001'])
  assert.equal(alerts.map(a => `${a.symbol}:${a.type}`).join(','), 'sh600000:up3,sz000001:down5,sz000001:volume')
  assert.match(alerts[0].text, /浦发银行（sh600000）现价 12\.00，涨跌幅 \+3\.40%，涨幅达到 3%。/)
  assert.match(alerts[2].text, /量比 2\.40/)
  for (const alert of alerts) assert.doesNotMatch(alert.text, /建议|买入|卖出|机会/)
  // Crossing straight past 5% fires only the 5% tier, and quiet quotes fire nothing.
  assert.equal(evaluateAlerts([{ symbol: 'sh600000', name: 'x', price: 1, percent: 9, volumeRatio: 0 }], ['sh600000']).map(a => a.type).join(','), 'up5')
  assert.equal(evaluateAlerts([{ symbol: 'sh600000', name: 'x', price: 1, percent: 2.99, volumeRatio: 1.99 }], ['sh600000']).length, 0)
  assert.equal(evaluateAlerts(null, []).length, 0)
})

test('shanghaiDate uses Asia/Shanghai calendar day', () => {
  const { shanghaiDate } = loadHelpers()
  assert.equal(shanghaiDate(new Date('2026-12-19T16:30:00Z')), '2026-12-20')
  assert.equal(shanghaiDate(new Date('2026-12-19T15:30:00Z')), '2026-12-19')
})
