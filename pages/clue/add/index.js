const { callFunc, toastError } = require('../../../utils/request')
const { clearCacheByPrefix } = require('../../../utils/cache')

Page({
  data: {
    projectId: '',
    projectName: '',
    bounty: 0,
    customerName: '',
    customerPhone: '',
    customerRemark: '',
    agreed: false,
    submitting: false,
    submitted: false,
    shareShowBounty: true,
    shareNeedPhone: true
  },

  onLoad(options) {
    this.setData({
      projectId: options.projectId || '',
      projectName: decodeURIComponent(options.projectName || ''),
      bounty: parseInt(options.bounty || 0)
    })
  },

  /**
   * @returns {boolean}
   */
  _hasLoginProfile() {
    const userInfo = wx.getStorageSync('userInfo') || {}
    return !!(userInfo && (userInfo.nickName || userInfo.avatarUrl))
  },

  /**
   * Open login sheet and continue action after success
   * @param {string} nextAction
   */
  _promptLogin(nextAction = '') {
    this._nextAction = nextAction
    const comp = this.selectComponent('#loginSheet')
    if (!comp) {
      toastError('系统错误，请重试')
      return
    }
    comp.open({
      requirePhone: false,
      title: '登录后继续',
      subTitle: '获取头像与昵称，分享/报备更可信'
    })
  },

  /**
   * Login sheet success
   * @param {{ detail: { userInfo: any } }} e
   */
  onLoginSuccess() {
    if (this._nextAction === 'submit') {
      this._nextAction = ''
      this.onSubmit()
      return
    }
    this._nextAction = ''
  },

  toggleShareBounty() {
    this.setData({ shareShowBounty: !this.data.shareShowBounty })
  },

  toggleSharePhone() {
    this.setData({ shareNeedPhone: !this.data.shareNeedPhone })
  },

  onShareAppMessage() {
    const { projectId, projectName, bounty, shareShowBounty, shareNeedPhone } = this.data
    const openid = wx.getStorageSync('openid') || ''
    const title = shareShowBounty
      ? `人脉变现宝 · ${projectName} - 推荐赏金¥${bounty}，帮我看看？`
      : `人脉变现宝 · 我觉得这个项目不错，推荐给你 · ${projectName}`
    return {
      title,
      path: `/pages/share/index?projectId=${projectId}&hunterId=${openid}&showBounty=${shareShowBounty ? 1 : 0}&needPhone=${shareNeedPhone ? 1 : 0}`
    }
  },

  onInputName(e) { this.setData({ customerName: e.detail.value }) },
  onInputPhone(e) { this.setData({ customerPhone: e.detail.value }) },
  onInputRemark(e) { this.setData({ customerRemark: e.detail.value }) },
  toggleAgreed() { this.setData({ agreed: !this.data.agreed }) },

  async onSubmit() {
    const { projectId, customerName, customerPhone, customerRemark, agreed, submitting } = this.data
    if (submitting) return

    if (!this._hasLoginProfile()) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      this._promptLogin('submit')
      return
    }

    if (!customerName.trim()) return toastError('请填写客户姓名')
    const phoneReg = /^1[3-9]\d{9}$/
    if (!phoneReg.test(customerPhone)) return toastError('请填写正确的手机号')
    if (!agreed) return toastError('请先勾选知情确认')

    this.setData({ submitting: true })
    const data = await callFunc('clue-add', {
      projectId,
      customerName: customerName.trim(),
      customerPhone,
      customerRemark: customerRemark.trim(),
      sourceType: 1
    }, { loadingText: '提交中...' })

    this.setData({ submitting: false })
    if (data) {
      clearCacheByPrefix('bountySummary__')
      this.setData({ submitted: true })
    }
  },

  goClueList() {
    wx.switchTab({ url: '/pages/clue/list/index' })
  }
})
