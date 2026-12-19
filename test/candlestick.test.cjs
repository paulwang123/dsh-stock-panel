'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const { createMarket } = require('../lib/market.cjs')

test('daily chart points carry open high low close', async () => {
  const market = createMarket(async () => new Response(JSON.stringify({ data: { code: '600000', market: 1, name: '浦发银行', klines: ['2026-01-01,10,12,13,9,200,240000', '2026-01-02,12,11,12.5,10.5,300,330000'] } })))
  const chart = await market.chart('sh600000', 'daily')
  assert.deepEqual(chart.points[0], { time: '2026-01-01', open: 10, price: 12, high: 13, low: 9, volume: 200 })
  assert.deepEqual(chart.points[1], { time: '2026-01-02', open: 12, price: 11, high: 12.5, low: 10.5, volume: 300 })
})

function loadClient() {
  let state = null
  const react = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    useState: () => [state, value => { state = value }],
    useEffect: () => {}, useRef: value => ({ current: value }),
    Fragment: 'fragment',
  }
  const sandbox = { window: { __ModuleLoader__: { load: item => { sandbox.__component = item } } } }
  const file = fs.readFileSync(path.join(__dirname, '../client.js'), 'utf8')
  vm.runInNewContext(file.replace('    function StockPanel() {', '    globalThis.__client = { Chart, movingAverage }\n    function StockPanel() {'), sandbox)
  sandbox.__component.factory(() => react)
  return { ...sandbox.__client, getState: () => state }
}
const flatten = node => node && typeof node === 'object' ? [node, ...(node.children || []).flat(Infinity).flatMap(flatten)] : []

test('movingAverage waits for a full window', () => {
  const { movingAverage } = loadClient()
  assert.deepEqual(movingAverage([1, 2, 3, 4, 5, 6], 5), [null, null, null, null, 3, 4])
  assert.deepEqual(movingAverage([10], 5), [null])
})

test('candle mode draws candles, MA lines and OHLC selection; line mode unchanged', () => {
  const { Chart, getState } = loadClient()
  const points = Array.from({ length: 65 }, (_, i) => ({ time: `2026-01-${String(i + 1).padStart(2, '0')}`, open: 10 + i * 0.1, price: 10.5 + i * 0.1, high: 11 + i * 0.1, low: 9.5 + i * 0.1, volume: 100 + i }))
  const tree = Chart({ points, mode: 'candle' })
  const nodes = flatten(tree)
  assert.equal(nodes.filter(n => n.props.className === 'sp-candle').length, 65)
  for (const period of [5, 20, 60]) assert.ok(nodes.some(n => n.props.className === `sp-ma sp-ma${period}` && n.props.d.startsWith('M')), `MA${period}`)
  const text = JSON.stringify(tree)
  assert.match(text, /MA5/); assert.match(text, /MA60/)
  const svg = nodes.find(n => n.type === 'svg')
  svg.props.onKeyDown({ key: 'ArrowRight', preventDefault() {} })
  assert.equal(getState().index, 0)
  const selected = JSON.stringify(Chart({ points, mode: 'candle' }))
  assert.match(selected, /开 10\.00/); assert.match(selected, /高 11\.00/); assert.match(selected, /低 9\.50/); assert.match(selected, /收 10\.50/)
  const lineTree = Chart({ points, mode: 'line' })
  assert.equal(flatten(lineTree).filter(n => n.props.className === 'sp-candle').length, 0)
  // Missing OHLC falls back to the line chart instead of drawing broken candles.
  const fallback = Chart({ points: points.map(({ time, price, volume }) => ({ time, price, volume })), mode: 'candle' })
  assert.equal(flatten(fallback).filter(n => n.props.className === 'sp-candle').length, 0)
})
