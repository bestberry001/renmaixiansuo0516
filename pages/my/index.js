const { callFuncStale } = require('../../utils/request')

Page({
  data: {
    userInfo: null,
    totalEarned: 0,
    totalAvailable: 0,
    totalClues: 0,
    isProjector: false,
    loading: true
  },

  onLoad() { this.init() },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 3 })
    }
    const userInfo = wx.getStorageSync('userInfo') || null
    const isProjector = wx.getStorageSync('isProjector') || false
    this.setData({ userInfo, isProjector })
    this.loadStats()
  },

  async init() {
    const userInfo = wx.getStorageSync('userInfo')
    const isProjector = wx.getStorageSync('isProjector') || false
    this.setData({ userInfo, isProjector })
    this.loadStats()
  },

  async loadStats() {
    const openid = wx.getStorageSync('openid') || ''
    if (!openid) { this.setData({ loading: false, totalEarned: 0, totalAvailable: 0 }); return }
    const cacheKey = `bountySummary__${openid}`
    const apply = d => this.setData({
      totalEarned: d.totalEarned || 0,
      totalAvailable: d.totalAvailable || 0,
      loading: false
    })
    const data = await callFuncStale('bounty-summary', {}, {
      cacheKey,
      cacheMinutes: 3,
      loading: false,
      onRefreshed: apply
    })
    if (data) apply(data)
    else this.setData({ loading: false })
  },

  /**
   * Open login sheet or go to profile if already logged in
   */
  openLoginSheet() {
    const openid = wx.getStorageSync('openid') || ''
    if (openid) {
      this.goProfile()
      return
    }
    const comp = this.selectComponent('#loginSheet')
    if (!comp) {
      wx.showToast({ title: '系统错误，请重试', icon: 'none' })
      return
    }
    comp.open({
      requirePhone: false,
      title: '登录/完善资料',
      subTitle: '用于分享与报备，更方便结算'
    })
  },

  /**
   * Login sheet success
   * @param {{ detail: { userInfo: any } }} e
   */
  onLoginSuccess(e) {
    const userInfo = (e && e.detail && e.detail.userInfo) ? e.detail.userInfo : null
    if (userInfo) this.setData({ userInfo })
  },

  goProfile() {
    wx.navigateTo({ url: '/packageA/pages/profile/index' })
  },

  goBounty() {
    wx.navigateTo({ url: '/packageA/pages/bounty/index' })
  },

  goSettlementHistory() {
    wx.navigateTo({ url: '/packageA/pages/bounty/index?mode=history' })
  },

  goSettlementAccount() {
    wx.navigateTo({ url: '/packageA/pages/settlement/account/index' })
  },

  goProjector() {
    wx.navigateTo({ url: '/packageA/pages/projector/index' })
  },

  goHome() {
    wx.switchTab({ url: '/pages/index/index' })
  },

  goHelp() {
    wx.navigateTo({ url: '/packageA/pages/help/index' })
  },

  goCooperate() {
    wx.navigateTo({ url: '/packageA/pages/cooperation/index' })
  }
})
