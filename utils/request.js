const { getCache, setCache } = require('./cache')

/**
 * Cache-first + background refresh (stale-while-revalidate).
 * @param {string} cacheKey
 * @param {number} cacheMinutes
 * @param {function} onRefreshed optional, called when background fetch returns new data after a cache hit
 */
const callFuncStale = async (name, data = {}, options = {}) => {
  const { cacheKey, cacheMinutes = 5, onRefreshed, ...callOpts } = options
  if (!cacheKey) return callFunc(name, data, callOpts)
  const hit = getCache(cacheKey)
  if (hit != null) {
    callFunc(name, data, { ...callOpts, loading: false }).then(fresh => {
      if (fresh) {
        setCache(cacheKey, fresh, cacheMinutes)
        if (typeof onRefreshed === 'function') onRefreshed(fresh)
      }
    })
    return hit
  }
  const fresh = await callFunc(name, data, callOpts)
  if (fresh) setCache(cacheKey, fresh, cacheMinutes)
  return fresh
}

/**
 * Unified cloud function call with loading, toast & retry on error
 * @param {string} name - cloud function name
 * @param {object} data - params
 * @param {object} options
 * @param {boolean} options.loading - show loading (default true)
 * @param {string} options.loadingText - loading text
 * @param {boolean} options.silent - no error toast
 * @param {number} options.retryCount - internal use, do not pass
 * @returns {Promise<object>} result.data
 */
const callFunc = async (name, data = {}, options = {}) => {
  const { loading = true, loadingText = '加载中...', silent = false, retryCount = 0 } = options
  if (loading) wx.showLoading({ title: loadingText, mask: true })
  const hide = () => {
    if (loading) wx.hideLoading()
  }
  try {
    const res = await wx.cloud.callFunction({ name, data })
    const result = res.result
    if (!result) throw new Error('云函数无返回')
    if (result.code !== 0) {
      hide()
      if (!silent) {
        wx.showToast({ title: result.msg || '操作失败', icon: 'none', duration: 2000 })
      }
      return null
    }
    hide()
    return result.data
  } catch (err) {
    console.error(`callFunc [${name}] error:`, err)
    hide()
    if (silent) return null
    if (retryCount < 1) {
      const retry = await new Promise(resolve => {
        wx.showModal({
          title: '网络异常',
          content: '请求失败，是否重试？',
          confirmText: '重试',
          cancelText: '取消',
          confirmColor: '#FF6B35',
          success: res => resolve(res.confirm)
        })
      })
      if (retry) {
        return callFunc(name, data, { ...options, loading, loadingText, silent, retryCount: retryCount + 1 })
      }
    } else {
      wx.showToast({ title: '网络异常，请重试', icon: 'none', duration: 2000 })
    }
    return null
  }
}

/**
 * Show success toast
 * @param {string} msg
 */
const toastSuccess = (msg = '操作成功') => {
  wx.showToast({ title: msg, icon: 'success', duration: 1500 })
}

/**
 * Show error toast
 * @param {string} msg
 */
const toastError = (msg = '操作失败') => {
  wx.showToast({ title: msg, icon: 'none', duration: 2000 })
}

/**
 * Confirm dialog
 * @param {string} content
 * @param {string} title
 * @returns {Promise<boolean>}
 */
const confirm = (content, title = '提示') => {
  return new Promise(resolve => {
    wx.showModal({
      title,
      content,
      confirmColor: '#FF6B35',
      success: res => resolve(res.confirm),
      fail: () => resolve(false)
    })
  })
}

module.exports = { callFunc, callFuncStale, toastSuccess, toastError, confirm }
