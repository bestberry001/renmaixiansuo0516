const memory = Object.create(null)

/**
 * Get cached data with expiry check
 * @param {string} key
 * @returns {any|null}
 */
const getCache = (key) => {
  const now = Date.now()
  const m = memory[key]
  if (m) {
    if (m.expireTime > now) return m.data
    delete memory[key]
  }
  try {
    const data = wx.getStorageSync(key)
    if (!data) return null
    if (data.expireTime && now > data.expireTime) {
      wx.removeStorageSync(key)
      return null
    }
    if (data.expireTime) {
      memory[key] = { data: data.data, expireTime: data.expireTime }
    }
    return data.data
  } catch (e) {
    return null
  }
}

/**
 * Set cache with expiry
 * @param {string} key
 * @param {any} data
 * @param {number} expireMinutes default 60
 */
const setCache = (key, data, expireMinutes = 60) => {
  const expireTime = Date.now() + expireMinutes * 60 * 1000
  memory[key] = { data, expireTime }
  try {
    wx.setStorageSync(key, { data, expireTime })
  } catch (e) {
    console.warn('setCache error:', e)
  }
}

/**
 * Remove specific cache
 * @param {string} key
 */
const removeCache = (key) => {
  delete memory[key]
  try {
    wx.removeStorageSync(key)
  } catch (e) {}
}

/**
 * Clear caches by prefix
 * @param {string} prefix
 */
const clearCacheByPrefix = (prefix) => {
  Object.keys(memory).forEach(k => {
    if (k.startsWith(prefix)) delete memory[k]
  })
  try {
    const info = wx.getStorageInfoSync()
    info.keys.forEach(key => {
      if (key.startsWith(prefix)) wx.removeStorageSync(key)
    })
  } catch (e) {}
}

module.exports = { getCache, setCache, removeCache, clearCacheByPrefix }
