const { callFunc, toastError } = require('../../../utils/request')
const { getCache, setCache } = require('../../../utils/cache')
const { ENV_ID } = require('../../../utils/constants')

const PHONE_REG = /^1[3-9]\d{9}$/

Page({
  data: {
    project: null,
    projectId: '',
    hunterId: '',
    showBounty: false,
    needPhone: false,
    loading: true,
    submitted: false,
    referrerName: '',
    isLoggedIn: false,
    canQuickLead: false,
    storedPhone: '',
    alternatePhone: '',
    hasManualPhone: false,
    shareBroken: false,
    leadSubmitting: false
  },

  onLoad(options) {
    try {
      if (wx.cloud && ENV_ID) wx.cloud.init({ env: ENV_ID, traceUser: true })
    } catch (e) {}
    const sceneRaw = options.scene != null && options.scene !== '' ? String(options.scene) : ''
    if (sceneRaw) {
      let token = sceneRaw
      try {
        token = decodeURIComponent(sceneRaw)
      } catch (err) {}
      this._fromSceneToken(token)
      return
    }
    const referrerName = options.referrerName ? decodeURIComponent(options.referrerName) : ''
    const projectId = (options.projectId != null ? String(options.projectId) : '').trim()
    const hunterId = (options.hunterId != null ? String(options.hunterId) : '').trim()
    const needPhone = options.needPhone === '1'
    this.setData({
      projectId,
      hunterId,
      showBounty: options.showBounty === '1',
      needPhone,
      shareBroken: needPhone && !hunterId,
      referrerName
    })
    this.syncLoginState()
    this.loadProject(projectId)
  },

  async _fromSceneToken(token) {
    this.setData({ loading: true, shareBroken: false })
    const raw = await callFunc('share-scene', { action: 'resolve', token }, { loading: false, silent: true })
    if (!raw || !raw.projectId || !raw.hunterId) {
      this.setData({
        shareBroken: true,
        loading: false,
        projectId: '',
        hunterId: '',
        needPhone: false,
        showBounty: false,
        referrerName: ''
      })
      return
    }
    this.setData({
      projectId: raw.projectId,
      hunterId: raw.hunterId,
      showBounty: !!raw.showBounty,
      needPhone: !!raw.needPhone,
      referrerName: raw.referrerName || '',
      shareBroken: false,
      loading: true
    })
    this.syncLoginState()
    this.loadProject(raw.projectId)
  },

  onShow() {
    const app = getApp()
    if (app && typeof app.initUser === 'function') app.initUser()
    this.syncLoginState()
    this._updateHomeButton()
  },

  _updateHomeButton() {
    const show = this.data.showBounty
    setTimeout(() => {
      if (show) {
        if (typeof wx.showHomeButton === 'function') wx.showHomeButton()
      } else {
        if (typeof wx.hideHomeButton === 'function') wx.hideHomeButton()
      }
    }, 50)
  },

  syncLoginState() {
    const openid = wx.getStorageSync('openid') || ''
    const userInfo = wx.getStorageSync('userInfo') || {}
    const storedPhone = userInfo.phone || ''
    const alt = (this.data.alternatePhone || '').trim()
    this.setData({
      isLoggedIn: !!(openid && userInfo.nickName),
      canQuickLead: !!(openid && storedPhone),
      storedPhone,
      hasManualPhone: PHONE_REG.test(alt)
    })
  },

  onAltPhone(e) {
    const v = (e.detail && e.detail.value) || ''
    this.setData({
      alternatePhone: v,
      hasManualPhone: PHONE_REG.test(v.trim())
    })
  },

  async loadProject(projectIdOverride) {
    const pid = (
      projectIdOverride != null && String(projectIdOverride).trim() !== ''
        ? String(projectIdOverride)
        : this.data.projectId
    ).trim()
    const cacheKey = `projectDetail__${pid}`
    const cached = getCache(cacheKey)
    if (cached) {
      this.setData({ project: cached, loading: false })
      wx.setNavigationBarTitle({ title: cached.name })
    }
    const data = await callFunc('project-detail', { projectId: pid }, {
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

  pickLeadPhone() {
    const alt = (this.data.alternatePhone || '').trim()
    const stored = this.data.storedPhone || ''
    if (alt && !PHONE_REG.test(alt)) {
      toastError('选填手机号需为11位数字')
      return null
    }
    if (PHONE_REG.test(alt)) return alt
    if (PHONE_REG.test(stored)) return stored
    return ''
  },

  _invokeShareLead(payload) {
    return wx.cloud
      .callFunction({
        name: 'share-lead',
        config: { env: ENV_ID },
        data: payload
      })
      .then(res => {
        const r = res && res.result
        if (!r || typeof r.code !== 'number') {
          return { ok: false, msg: '服务无响应' }
        }
        if (r.code !== 0) {
          return { ok: false, msg: r.msg || '提交失败' }
        }
        return { ok: true, data: r.data || {} }
      })
      .catch(() => ({ ok: false, msg: '网络异常，请重试' }))
  },

  _feedbackAfterSubmit(ret, phoneDisplay) {
    if (!ret.ok) {
      wx.showModal({
        title: '未能完成留资',
        content: ret.msg || '请重试',
        showCancel: false
      })
      return
    }
    const d = ret.data
    if (d.userInfo) wx.setStorageSync('userInfo', d.userInfo)
    if (d.openid) wx.setStorageSync('openid', d.openid)
    this.setData({ submitted: true })
    this.syncLoginState()
    const phone = phoneDisplay || d.phone || ''
    wx.showToast({
      title: phone ? `留资成功（${phone}）` : '留资成功',
      icon: 'success',
      duration: 2000
    })
  },

  async _runLead(payload, phoneDisplay) {
    if (this.data.leadSubmitting) return
    if (this.data.shareBroken || !this.data.hunterId || !this.data.projectId) {
      toastError('分享链无效，请重新从好友分享进入')
      return
    }
    this.setData({ leadSubmitting: true })
    wx.showLoading({ title: '提交中...', mask: true })
    const ret = await this._invokeShareLead(payload)
    wx.hideLoading()
    this.setData({ leadSubmitting: false })
    this._feedbackAfterSubmit(ret, phoneDisplay)
  },

  onLeadTap() {
    if (this.data.shareBroken) {
      toastError('请返回微信，重新点击好友分享的小程序卡片进入')
      return
    }
    if (!this.data.projectId) {
      toastError('项目参数缺失')
      return
    }
    if (this.data.canQuickLead) {
      const usePhone = this.pickLeadPhone()
      if (!usePhone) {
        toastError('请填写11位手机号')
        return
      }
      wx.showModal({
        title: '确认留资',
        content: `将向项目方提交号码 ${usePhone}，确定提交吗？`,
        confirmText: '确认留资',
        confirmColor: '#FF6B35',
        success: res => {
          if (res.confirm) {
            const u = wx.getStorageSync('userInfo') || {}
            this._runLead(
              {
                projectId: this.data.projectId,
                hunterId: this.data.hunterId,
                customerPhone: usePhone,
                customerName: u.nickName || '微信用户',
                nickName: u.nickName || '',
                avatarUrl: u.avatarUrl || ''
              },
              usePhone
            )
          }
        }
      })
      return
    }
    toastError('请先点「授权手机号并留资」，或填写号码后点「使用填写的号码留资」')
  },

  onManualLeadTap() {
    if (this.data.shareBroken) {
      toastError('请返回微信，重新点击好友分享的小程序卡片进入')
      return
    }
    const usePhone = this.pickLeadPhone()
    if (!usePhone || !PHONE_REG.test(usePhone)) {
      toastError('请在上方填写11位手机号')
      return
    }
    wx.showModal({
      title: '确认留资',
      content: `将向项目方提交号码 ${usePhone}，确定提交吗？`,
      confirmText: '确认留资',
      confirmColor: '#FF6B35',
      success: res => {
        if (res.confirm) {
          const u = wx.getStorageSync('userInfo') || {}
          this._runLead(
            {
              projectId: this.data.projectId,
              hunterId: this.data.hunterId,
              customerPhone: usePhone,
              customerName: u.nickName || '微信用户',
              nickName: u.nickName || '',
              avatarUrl: u.avatarUrl || ''
            },
            usePhone
          )
        }
      }
    })
  },

  onShareGetPhone(e) {
    if (this.data.shareBroken) {
      toastError('请返回微信，重新点击好友分享的小程序卡片进入')
      return
    }
    const d = (e && e.detail) || {}
    const errMsg = d.errMsg || ''
    if (errMsg.indexOf('getPhoneNumber:fail') !== -1) {
      const denied = errMsg.indexOf('deny') !== -1 || errMsg.indexOf('cancel') !== -1 || d.errno === 1400001
      toastError(denied ? '需要授权手机号' : '授权失败，请重试')
      return
    }
    const code = d.code
    if (!code) {
      toastError('未拿到授权，请重试')
      return
    }
    if (this.data.leadSubmitting) return
    if (!this.data.hunterId || !this.data.projectId) {
      toastError('分享链无效')
      return
    }
    const u = wx.getStorageSync('userInfo') || {}
    this._runLead(
      {
        projectId: this.data.projectId,
        hunterId: this.data.hunterId,
        phoneCode: code,
        customerName: u.nickName || '微信用户',
        nickName: u.nickName || '',
        avatarUrl: u.avatarUrl || ''
      },
      ''
    )
  }
})
