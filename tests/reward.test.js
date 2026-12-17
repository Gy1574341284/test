'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createReward } = require('../wechat-game/reward')

const tick = () => new Promise(resolve => setImmediate(resolve))
const end = { isEnded: true }
function mock(overrides = {}) {
  const ads = []
  const wx = {
    createRewardedVideoAd(options) {
      const ad = {
        options, shows: 0, loads: 0, destroyed: 0,
        onClose(fn) { this.close = fn },
        onError(fn) { this.error = fn },
        offClose(fn) { if (fn === this.close) { this.close = null } },
        offError(fn) { if (fn === this.error) { this.error = null } },
        destroy() { this.destroyed++ },
        async show() { this.shows++ },
        async load() { this.loads++ },
        ...overrides
      }
      ads.push(ad)
      return ad
    }
  }
  return { ads, wx, reward: createReward(wx, ' test ') }
}

test('无广告位或无 SDK 时关闭入口；未主动选择时不请求', async () => {
  const { ads, wx, reward } = mock()
  for (const r of [createReward(wx, '  '), createReward(null, 'test'), createReward({}, 'test')]) {
    assert.equal(r.available, false)
    assert.equal(await r.play(), false)
  }
  assert.equal(reward.available, true)
  assert.equal(ads.length, 0)
})

test('完整观看只结算一次；拒绝并发、旧回调、跳过、缺失或伪造结果', async () => {
  const { ads, reward } = mock()
  const first = reward.play()
  const ad = ads[0]
  assert.equal(await reward.play(), false)
  assert.equal(ads.length, 1)
  assert.deepEqual(ad.options, { adUnitId: 'test', multiton: true, disableFallbackSharePage: true })
  const close = ad.close, error = ad.error
  close(end)
  close(end)
  assert.equal(await first, true)
  assert.deepEqual([ad.close, ad.error, ad.destroyed], [null, null, 1])
  for (const result of [undefined, {}, { isEnded: false }, { isEnded: 1 }, { clicked: true }]) {
    const p = reward.play()
    close(end)
    error()
    const current = ads[ads.length - 1].close
    current(result)
    current(end)
    assert.equal(await p, false)
  }
})

test('首次展示失败仅加载并重试一次，仍需完整观看', async () => {
  const { ads, reward } = mock({ async show() { if (++this.shows === 1) { throw Error() } } })
  const p = reward.play()
  await tick()
  assert.deepEqual([ads[0].shows, ads[0].loads], [2, 1])
  ads[0].close(end)
  assert.equal(await p, true)
})

test('创建、加载、重试或 SDK 报错均不奖励，且可再次尝试', async () => {
  const invalid = createReward({ createRewardedVideoAd() { throw Error() } }, 'test')
  assert.equal(await invalid.play(), false)
  for (const failLoad of [true, false]) {
    const { ads, reward } = mock({
      show() { this.shows++; throw Error() },
      async load() { this.loads++; if (failLoad) { throw Error() } }
    })
    assert.equal(await reward.play(), false)
    assert.deepEqual([ads[0].shows, ads[0].loads], [failLoad ? 1 : 2, 1])
  }
  const { ads, reward } = mock()
  const p = reward.play()
  ads[0].error()
  assert.equal(await p, false)
  const next = reward.play()
  ads[1].close(end)
  assert.equal(await next, true)
})

test('加载中取消后不再重试；迟到的完整观看不生效', async () => {
  let unblock
  const { ads, reward } = mock({
    async show() { this.shows++; throw Error() },
    load() { return new Promise(resolve => { unblock = resolve }) }
  })
  const p = reward.play()
  await tick()
  const close = ads[0].close
  close(end)
  reward.dispose()
  reward.dispose()
  unblock()
  close(end)
  await tick()
  assert.equal(await p, false)
  assert.equal(reward.available, false)
  assert.equal(await reward.play(), false)
  assert.deepEqual([ads[0].shows, ads[0].destroyed], [1, 1])
})
