const { callFunc } = require('../../../utils/request')

Page({
  data: {
    project: null,
    loading: true,
    showSharePanel: false,
    shareShowBounty: false,
    shareNeedPhone: false,
    currentImageIndex: 0
  },

  noop() {},

  onLoad(options) {
    this.projectId = options.id
    this.loadProject()
  },

  onShow() {
    if (!wx.getStorageSync('openid')) {
      const app = getApp()
      if (app && typeof app.initUser === 'function') app.initUser()
    }
  },

  async loadProject() {
    const data = await callFunc('project-detail', { projectId: this.projectId }, { loadingText: '加载中...' })
    if (data) {
      this.setData({ project: data, loading: false })
      wx.setNavigationBarTitle({ title: data.name })
    } else {
      this.setData({ loading: false })
    }
  },

  /**
   * @returns {boolean}
   */
  _hasLoginProfile() {
    const userInfo = wx.getStorageSync('userInfo') || {}
    return !!(userInfo && (userInfo.nickName || userInfo.avatarUrl))
  },

  /**
   * Open login sheet and continue next action
   * @param {string} nextAction
   */
  _promptLogin(nextAction = '') {
    this._nextAction = nextAction
    const comp = this.selectComponent('#loginSheet')
    if (!comp) {
      wx.showToast({ title: '系统错误，请重试', icon: 'none' })
      return
    }
    const title = nextAction === 'goSubmitClue' ? '登录后继续' : '分享前先登录'
    const subTitle = nextAction === 'goSubmitClue' ? '完善资料后即可提交线索' : '完善头像与昵称，让客户更愿意信任'
    comp.open({
      requirePhone: false,
      title,
      subTitle
    })
  },

  _scrollToBottomAction() {
    wx.nextTick(() => {
      wx.createSelectorQuery()
        .in(this)
        .select('#bottomActionBar')
        .boundingClientRect()
        .selectViewport()
        .scrollOffset()
        .exec(res => {
          const rect = res[0]
          const scr = res[1]
          if (!rect || !scr) return
          const top = rect.top + scr.scrollTop - 24
          wx.pageScrollTo({ scrollTop: top > 0 ? top : 0, duration: 280 })
        })
    })
  },

  /**
   * Login sheet success
   */
  onLoginSuccess() {
    const action = this._nextAction || ''
    this._nextAction = ''
    if (action === 'openSharePanel') {
      this.setData({ showSharePanel: true })
    }
    this._scrollToBottomAction()
  },

  goSubmitClue() {
    if (!this._hasLoginProfile()) {
      this._promptLogin('goSubmitClue')
      return
    }
    const { project } = this.data
    wx.navigateTo({ url: `/pages/clue/add/index?projectId=${this.projectId}&projectName=${encodeURIComponent(project.name)}&bounty=${project.bounty || 0}` })
  },

  openSharePanel() {
    if (!this._hasLoginProfile()) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      this._promptLogin('openSharePanel')
      return
    }
    this.setData({ showSharePanel: true })
  },

  closeSharePanel() {
    this.setData({ showSharePanel: false })
  },

  goSharePoster() {
    const { shareShowBounty, shareNeedPhone, project } = this.data
    if (!project) return
    this.closeSharePanel()
    wx.navigateTo({
      url: `/packageA/pages/share-poster/index?projectId=${encodeURIComponent(this.projectId)}&projectName=${encodeURIComponent(project.name || '')}&showBounty=${shareShowBounty ? 1 : 0}&needPhone=${shareNeedPhone ? 1 : 0}`
    })
  },

  toggleShowBounty() {
    this.setData({ shareShowBounty: !this.data.shareShowBounty })
  },

  toggleNeedPhone() {
    this.setData({ shareNeedPhone: !this.data.shareNeedPhone })
  },

  doShare() {
    // Share via wechat will trigger onShareAppMessage
    this.setData({ showSharePanel: false })
    wx.showToast({ title: '请点击右上角分享', icon: 'none' })
  },

  onShareAppMessage() {
    const { shareShowBounty, shareNeedPhone, project } = this.data
    const app = getApp()
    const openid =
      wx.getStorageSync('openid') ||
      (app && app.globalData && app.globalData.openid) ||
      ''
    if (!openid) {
      wx.showToast({ title: '正在获取登录态，请稍后再分享', icon: 'none' })
    }
    const userInfo = wx.getStorageSync('userInfo') || {}
    const referrerName = encodeURIComponent(userInfo.nickName || '')
    const pid = encodeURIComponent(this.projectId || '')
    const hid = encodeURIComponent(openid || '')
    return {
      title: shareShowBounty
        ? `人脉变现宝 · ${project.name} - 推荐赏金¥${project.bounty}，帮我看看？`
        : `人脉变现宝 · 我觉得这个项目不错，推荐给你 · ${project.name}`,
      path: `/pages/share/index?projectId=${pid}&hunterId=${hid}&showBounty=${shareShowBounty ? 1 : 0}&needPhone=${shareNeedPhone ? 1 : 0}&referrerName=${referrerName}`,
      imageUrl: (project.content && project.content.images && project.content.images[0]) || ''
    }
  },

  onSwiperChange(e) {
    this.setData({ currentImageIndex: e.detail.current })
  },

  previewImage(e) {
    const { src } = e.currentTarget.dataset
    const urls = this.data.project.content?.images || []
    wx.previewImage({ current: src, urls })
  }
})
