'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')

function loadHelpers() {
  const react = { createElement: () => ({}), useState: () => [null, () => {}], useEffect: () => {}, useRef: value => ({ current: value }) }
  const sandbox = { window: { __ModuleLoader__: { load: item => { sandbox.__component = item } } } }
  const file = fs.readFileSync(path.join(__dirname, '../client.js'), 'utf8')
  vm.runInNewContext(file.replace('    function StockPanel() {', '    globalThis.__helpers = { tradingSession }\n    function StockPanel() {'), sandbox)
  sandbox.__component.factory(() => react)
  return sandbox.__helpers
}
// 2026-12-21 is a Monday; Asia/Shanghai is UTC+8.
const at = (day, shanghaiTime) => new Date(`2026-12-${day}T${shanghaiTime}:00+08:00`)
test('trading session covers morning and afternoon windows only', () => {
  const { tradingSession } = loadHelpers()
  for (const time of ['09:15', '09:30', '11:35', '12:55', '14:00', '15:05']) assert.equal(tradingSession(at('21', time)).open, true, time)
  for (const time of ['09:14', '11:36', '12:00', '12:54', '15:06', '20:00']) assert.equal(tradingSession(at('21', time)).open, false, time)
  assert.equal(tradingSession(at('19', '10:00')).open, false) // Saturday
  assert.equal(tradingSession(at('20', '10:00')).open, false) // Sunday
  assert.match(tradingSession(at('21', '10:00')).label, /交易时段/)
  assert.match(tradingSession(at('21', '20:00')).label, /非交易时段/)
})
test('auto-refresh wiring respects cache interval and page visibility', () => {
  const client = fs.readFileSync(path.join(__dirname, '../client.js'), 'utf8')
  assert.match(client, /setInterval\(\(\) => \{ check\(\); if \(tradingSession\(\)\.open && !document\.hidden\) setQuoteTick\(value => value \+ 1\) \}, 15000\)/)
  assert.match(client, /setChartTick\(value => value \+ 1\) \}, 30000\)/)
  assert.match(client, /addEventListener\('visibilitychange', onVisible\)/)
  assert.match(client, /removeEventListener\('visibilitychange', onVisible\)/)
})
