Page({
  data: {
    userInfo: null
  },

  onLoad() {
    this.syncUserFromCloud()
  },

  onShow() {
    this.syncUserFromCloud()
  },

  syncUserFromCloud() {
    const openid = wx.getStorageSync('openid') || ''
    if (!openid) {
      this.setData({ userInfo: wx.getStorageSync('userInfo') || null })
      return
    }
    wx.cloud.callFunction({ name: 'user-init', data: {} }).then(res => {
      const r = res && res.result
      if (r && r.code === 0 && r.data) {
        if (r.data.accountDeactivated) {
          wx.setStorageSync('accountDeactivated', true)
          const empty = { nickName: '', avatarUrl: '', phone: '' }
          wx.setStorageSync('userInfo', empty)
          if (r.data.openid) wx.setStorageSync('openid', r.data.openid)
          this.setData({ userInfo: empty })
          return
        }
        wx.removeStorageSync('accountDeactivated')
        if (r.data.userInfo) {
          const merged = { ...(wx.getStorageSync('userInfo') || {}), ...r.data.userInfo }
          if (merged.phone != null && merged.phone !== '') merged.phone = String(merged.phone)
          wx.setStorageSync('userInfo', merged)
          if (r.data.openid) wx.setStorageSync('openid', r.data.openid)
          wx.setStorageSync('isProjector', !!r.data.isProjector)
          wx.setStorageSync('projectorId', r.data.projectorId || null)
          this.setData({ userInfo: merged })
        } else {
          this.setData({ userInfo: wx.getStorageSync('userInfo') || null })
        }
      } else {
        this.setData({ userInfo: wx.getStorageSync('userInfo') || null })
      }
    }).catch(() => {
      this.setData({ userInfo: wx.getStorageSync('userInfo') || null })
    })
  },

  goSettlementAccount() {
    wx.navigateTo({ url: '/packageA/pages/settlement/account/index' })
  },

  openLoginSheet() {
    const comp = this.selectComponent('#loginSheet')
    if (!comp) {
      wx.showToast({ title: '系统错误，请重试', icon: 'none' })
      return
    }
    comp.open({
      requirePhone: false,
      forceShow: true,
      title: '编辑资料',
      subTitle: '更新头像、昵称或绑定手机号'
    })
  },

  onLoginSuccess(e) {
    const userInfo = (e && e.detail && e.detail.userInfo) ? e.detail.userInfo : null
    if (userInfo) {
      const u = { ...userInfo }
      if (u.phone != null && u.phone !== '') u.phone = String(u.phone)
      wx.setStorageSync('userInfo', u)
      this.setData({ userInfo: u })
    }
    this.syncUserFromCloud()
  },

  _clearLocalSession() {
    try {
      wx.removeStorageSync('userInfo')
      wx.removeStorageSync('openid')
      wx.removeStorageSync('isProjector')
      wx.removeStorageSync('projectorId')
    } catch (e) {}
    const app = getApp()
    if (app && app.globalData) {
      app.globalData.userInfo = null
      app.globalData.openid = null
      app.globalData.isProjector = false
      app.globalData.projectorId = null
    }
    this.setData({ userInfo: null })
  },

  logout() {
    wx.showModal({
      title: '退出登录',
      content: '退出后不会删除历史线索记录，下次进入小程序会重新初始化身份。',
      confirmText: '退出登录',
      cancelText: '取消',
      confirmColor: '#FF6B35',
      success: res => {
        if (!res.confirm) return
        this._clearLocalSession()
        wx.showToast({ title: '已退出', icon: 'none' })
        setTimeout(() => wx.reLaunch({ url: '/pages/index/index' }), 400)
      }
    })
  },

  deleteAccount() {
    wx.showModal({
      title: '注销账户',
      content: '将注销本账号在平台的资料，历史线索仍可能保留在项目方。确定注销？',
      confirmText: '确定注销',
      cancelText: '取消',
      confirmColor: '#FF4D4F',
      success: res => {
        if (!res.confirm) return
        wx.showLoading({ title: '处理中', mask: true })
        wx.cloud
          .callFunction({ name: 'user-init', data: { action: 'cancelAccount' } })
          .then(r => {
            const out = r && r.result
            const oid = out && out.data && out.data.openid
            this._clearLocalSession()
            if (oid) wx.setStorageSync('openid', oid)
            wx.setStorageSync('userInfo', { nickName: '', avatarUrl: '', phone: '' })
            wx.setStorageSync('accountDeactivated', true)
            wx.setStorageSync('isProjector', false)
            wx.setStorageSync('projectorId', null)
            wx.showToast({ title: '已注销', icon: 'success' })
            setTimeout(() => wx.reLaunch({ url: '/pages/index/index' }), 500)
          })
          .catch(() => {
            wx.showToast({ title: '操作失败', icon: 'none' })
          })
          .finally(() => {
            try {
              wx.hideLoading()
            } catch (e) {}
          })
      }
    })
  }
})
