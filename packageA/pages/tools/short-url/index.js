/** Tracking query params to strip */
const TRACKING_PARAMS = [
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
  'from', 'share_id', 'share_source', 'share_uid', 'share_token',
  'scene', 'clickid', 'fbclid', 'gclid', 'msclkid', 'ttclid',
  'ref', 'source', 'channel', 'campaignid', 'adgroupid', 'adid',
  '_ga', '_gl', 'xtrack', 'appsflyer_id', 'af_siteid', 'af_sub',
  'wx_source', 'wx_from', 'nettype', 'lang', 'pass_ticket', 'sns_platform',
  '__biz', 'sn', 'idx', 'uin', 'key', 'chksm',
]

Page({
  data: {
    inputUrl: '',
    resultUrl: '',
    removedCount: 0
  },

  onInputUrl(e) {
    this.setData({ inputUrl: e.detail.value, resultUrl: '', removedCount: 0 })
  },

  clearInput() {
    this.setData({ inputUrl: '', resultUrl: '', removedCount: 0 })
  },

  convert() {
    const raw = this.data.inputUrl.trim()
    if (!raw) return

    try {
      const result = this.normalizeUrl(raw)
      this.setData({ resultUrl: result.url, removedCount: result.removed })
    } catch (e) {
      this.setData({ resultUrl: raw, removedCount: 0 })
    }
  },

  /**
   * Strip tracking params from URL
   * @param {string} rawUrl
   * @returns {{ url: string, removed: number }}
   */
  normalizeUrl(rawUrl) {
    const qIdx = rawUrl.indexOf('?')
    const hashIdx = rawUrl.indexOf('#')

    if (qIdx === -1) {
      return { url: rawUrl, removed: 0 }
    }

    const base = rawUrl.substring(0, qIdx)
    const hashPart = hashIdx > qIdx ? rawUrl.substring(hashIdx) : ''
    const queryStr = hashIdx > qIdx
      ? rawUrl.substring(qIdx + 1, hashIdx)
      : rawUrl.substring(qIdx + 1)

    const kept = []
    let removed = 0

    queryStr.split('&').forEach(part => {
      if (!part) return
      const eqIdx = part.indexOf('=')
      const key = eqIdx >= 0 ? part.substring(0, eqIdx) : part
      const lowerKey = key.toLowerCase()
      const isTracking = TRACKING_PARAMS.some(t => lowerKey === t || lowerKey.startsWith('utm_'))
      if (isTracking) {
        removed++
      } else {
        kept.push(part)
      }
    })

    const newQuery = kept.length > 0 ? '?' + kept.join('&') : ''
    return { url: base + newQuery + hashPart, removed }
  },

  copyResult() {
    const url = this.data.resultUrl
    if (!url) return
    wx.setClipboardData({
      data: url,
      success: () => wx.showToast({ title: '已复制', icon: 'success' })
    })
  }
})
