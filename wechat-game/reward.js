'use strict'

// 只有主动调用 play 才会创建广告。每次播放独立结算，不根据点击或展示发奖励。
function createReward(wx, adUnitId) {
  const id = typeof adUnitId === 'string' ? adUnitId.trim() : ''
  let enabled = !!(id && wx && typeof wx.createRewardedVideoAd === 'function')
  let pending = null

  function play() {
    if (!enabled || pending) { return Promise.resolve(false) }
    return new Promise(resolve => {
      let ad, timer, closed = null, showing = false, shown = false
      const active = () => pending === cancel
      const cancel = () => finish(false)
      pending = cancel

      // show 的 Promise 和 onClose 的到达顺序不一定一致。
      function onClose(result) {
        if (!active() || !showing || closed !== null) { return }
        closed = !!result && result.isEnded === true
        if (shown) { finish(closed) }
      }

      function finish(ok) {
        if (!active()) { return }
        pending = null
        clearTimeout(timer)
        resolve(ok)
        if (!ad) { return }
        for (const [name, listener] of [['offClose', onClose], ['offError', cancel], ['destroy']]) {
          try {
            if (typeof ad[name] === 'function') { ad[name](listener) }
          } catch (_) { /* 个别旧版本清理失败不能阻断结算。 */ }
        }
      }

      async function start() {
        ad = wx.createRewardedVideoAd({ adUnitId: id, multiton: true, disableFallbackSharePage: true })
        ad.onClose(onClose)
        ad.onError(cancel)
        if (!active()) { return }
        showing = true
        try {
          await ad.show()
        } catch (_) {
          if (!active()) { return }
          showing = false
          closed = null
          await ad.load()
          if (!active()) { return }
          showing = true
          await ad.show()
        }
        if (!active()) { return }
        shown = true
        clearTimeout(timer)
        timer = setTimeout(cancel, 180000)
        if (closed !== null) { finish(closed) }
      }

      timer = setTimeout(cancel, 15000)
      start().catch(cancel)
    })
  }

  function dispose() {
    enabled = false
    if (pending) { pending() }
  }

  return { get available() { return enabled }, play, dispose }
}

module.exports = { createReward }
