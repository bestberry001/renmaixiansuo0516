const { ENV_ID } = require('./utils/constants')

App({
  onLaunch() {
    wx.cloud.init({
      env: ENV_ID,
      traceUser: true
    })
    this.initUser()
  },

  globalData: {
    userInfo: null,
    openid: null,
    isProjector: false,
    projectorId: null
  },

  initUser() {
    if (!this._userInitPromise) {
      this._userInitPromise = this._runInitUser().catch(err => {
        console.error('initUser error:', err)
        this._userInitPromise = null
      })
    }
    return this._userInitPromise
  },

  async _runInitUser() {
    const res = await wx.cloud.callFunction({
      name: 'user-init',
      config: { env: ENV_ID },
      data: {}
    })
    if (!(res.result && res.result.code === 0)) {
      throw new Error((res.result && res.result.msg) || 'init')
    }
    const d = res.result.data || {}
    if (d.accountDeactivated) {
      this.globalData.openid = d.openid || null
      this.globalData.userInfo = { nickName: '', avatarUrl: '', phone: '' }
      this.globalData.isProjector = false
      this.globalData.projectorId = null
      if (d.openid) wx.setStorageSync('openid', d.openid)
      wx.setStorageSync('userInfo', { nickName: '', avatarUrl: '', phone: '' })
      wx.setStorageSync('isProjector', false)
      wx.setStorageSync('projectorId', null)
      wx.setStorageSync('accountDeactivated', true)
      return
    }
    wx.removeStorageSync('accountDeactivated')
    this.globalData.openid = d.openid
    this.globalData.userInfo = d.userInfo
    this.globalData.isProjector = d.isProjector || false
    this.globalData.projectorId = d.projectorId || null
    wx.setStorageSync('openid', d.openid)
    wx.setStorageSync('userInfo', d.userInfo)
    wx.setStorageSync('isProjector', d.isProjector || false)
    wx.setStorageSync('projectorId', d.projectorId || null)
  }
})
