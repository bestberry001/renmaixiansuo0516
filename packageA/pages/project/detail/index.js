const { callFunc } = require('../../../../utils/request')
const { getCache, setCache } = require('../../../../utils/cache')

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
    const cacheKey = `projectDetail__${this.projectId}`
    const cached = getCache(cacheKey)
    if (cached) {
      this.setData({ project: cached, loading: false })
      wx.setNavigationBarTitle({ title: cached.name })
    }
    const data = await callFunc('project-detail', { projectId: this.projectId }, {
      loading: !cached,
      loadingText: '加载中...'
    })
    if (data) {
      setCache(cacheKey, data, 20)
      this.setData({ project: data, loading: false })
      wx.setNavigationBarTitle({ title: data.name })
    } else if (!cached) {
      this.setData({ loading: false })
    }
  },

  _hasLoginProfile() {
    const openid = wx.getStorageSync('openid') || ''
    const userInfo = wx.getStorageSync('userInfo') || {}
    return !!(openid && (userInfo.nickName || userInfo.avatarUrl))
  },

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
      wx.showToast({ title: '请先登录', icon: 'none' })
      this._promptLogin('goSubmitClue')
      return
    }
    const { project } = this.data
    wx.navigateTo({ url: `/packageA/pages/clue/add/index?projectId=${this.projectId}&projectName=${encodeURIComponent(project.name)}&bounty=${project.bounty || 0}` })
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
      path: `/packageA/pages/share/index?projectId=${pid}&hunterId=${hid}&showBounty=${shareShowBounty ? 1 : 0}&needPhone=${shareNeedPhone ? 1 : 0}&referrerName=${referrerName}`,
      imageUrl: (project.content && project.content.images && project.content.images[0]) || ''
    }
  },

  onSwiperChange(e) {
    this.setData({ currentImageIndex: e.detail.current })
  },

  async previewImage(e) {
    const { src, index } = e.currentTarget.dataset
    const images = (this.data.project && this.data.project.content && this.data.project.content.images) || []
    if (!images.length) return

    wx.showLoading({ title: '加载中...' })
    try {
      let urls = images
      let current = src

      // wx.previewImage requires HTTP URLs; convert cloud:// fileIDs first
      if (src && src.startsWith('cloud://')) {
        const res = await wx.cloud.getTempFileURL({ fileList: images })
        urls = res.fileList.map(f => f.tempFileURL).filter(Boolean)
        current = urls[typeof index === 'number' ? index : 0] || urls[0]
      }

      wx.hideLoading()
      wx.previewImage({ current, urls })
    } catch (err) {
      wx.hideLoading()
      wx.previewImage({ current: src, urls: images })
    }
  }
})
