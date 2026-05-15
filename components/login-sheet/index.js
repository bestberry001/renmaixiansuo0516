const { ENV_ID } = require('../../utils/constants')

Component({
  properties: {
    title: { type: String, value: '登录后继续' },
    subTitle: { type: String, value: '保存后无需重复操作' }
  },
  data: {
    visible: false,
    silentLoading: false,
    requirePhone: false,
    autoCompleteOnPhone: false,
    completing: false,
    avatarUrl: '',
    nickName: '',
    phoneAuthed: false,
    phoneText: '',
    phoneCode: '',
    dirty: false
  },
  methods: {
    _isLocalAvatarUrl(url) {
      if (!url) return false
      return (
        url.startsWith('wxfile://') ||
        url.startsWith('http://tmp/') ||
        url.startsWith('file://') ||
        url.startsWith('/') ||
        /^[A-Za-z]:\\/.test(url)
      )
    },

    async _uploadAvatar(filePath) {
      const ext = (filePath.split('.').pop() || 'jpg').toLowerCase()
      const cloudPath = `avatars/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`
      const res = await wx.cloud.uploadFile({ cloudPath, filePath })
      return (res && res.fileID) ? res.fileID : ''
    },

    _reactivatePayload() {
      return { reactivate: !!wx.getStorageSync('accountDeactivated') }
    },

    _callUserInit(data) {
      return wx.cloud.callFunction({
        name: 'user-init',
        config: { env: ENV_ID },
        data: data || {}
      })
    },

    async _applyPhoneByCode(code) {
      if (!code) return
      const reac = !!wx.getStorageSync('accountDeactivated')
      wx.showLoading({ title: '验证中', mask: true })
      try {
        const res = await this._callUserInit({ phoneCode: code, reactivate: reac })
        const result = res && res.result
        if (!result || result.code !== 0) throw new Error((result && result.msg) || '验证失败')
        if (result.data && result.data.accountDeactivated) {
          wx.hideLoading()
          wx.showToast({ title: '请先完成资料', icon: 'none' })
          return
        }
        const u = (result.data && result.data.userInfo) || {}
        const phone = u.phone != null && u.phone !== '' ? String(u.phone) : ''
        if (!phone) {
          wx.hideLoading()
          wx.showToast({ title: '未能获取手机号', icon: 'none' })
          return
        }
        const prev = wx.getStorageSync('userInfo') || {}
        const merged = { ...prev, ...u, phone }
        wx.setStorageSync('userInfo', merged)
        if (result.data && result.data.openid) wx.setStorageSync('openid', result.data.openid)
        if (reac) wx.removeStorageSync('accountDeactivated')
        wx.setStorageSync('isProjector', !!result.data.isProjector)
        wx.setStorageSync('projectorId', (result.data && result.data.projectorId) || null)
        this.setData({ phoneAuthed: true, phoneText: phone, phoneCode: '', dirty: true })
      } catch (err) {
        wx.hideLoading()
        wx.showToast({ title: (err && err.message) || '验证失败', icon: 'none' })
        return
      }
      wx.hideLoading()
    },

    forceClose() {
      this.setData({ visible: false, silentLoading: false, dirty: false, completing: false })
    },

    async open(options = {}) {
      try {
        if (wx.cloud && ENV_ID) wx.cloud.init({ env: ENV_ID, traceUser: true })
      } catch (e) {}
      const app = getApp()
      if (app && typeof app.initUser === 'function') {
        try {
          await app.initUser()
        } catch (e) {}
      }
      const userInfo = wx.getStorageSync('userInfo') || {}
      const openid = wx.getStorageSync('openid') || ''
      const phone = userInfo.phone || ''
      const requirePhone = !!options.requirePhone
      const autoCompleteOnPhone = !!options.autoCompleteOnPhone

      if (openid && !options.forceShow) {
        if (requirePhone && phone) {
          const finalUserInfo = { ...userInfo, nickName: userInfo.nickName || '微信用户' }
          wx.setStorageSync('userInfo', finalUserInfo)
          this.triggerEvent('success', { userInfo: finalUserInfo, phoneCode: '', useStoredPhone: true })
          return
        }
        if (!requirePhone && userInfo.nickName) {
          this.triggerEvent('success', { userInfo, phoneCode: '' })
          return
        }
      }

      if (options.title) this.setData({ title: options.title })
      if (options.subTitle) this.setData({ subTitle: options.subTitle })

      if (!openid && !options.forceShow) {
        this.setData({ visible: true, silentLoading: true, requirePhone, autoCompleteOnPhone })
        this._callUserInit({}).then(res => {
          const result = res && res.result
          if (!result || result.code !== 0) {
            this.setData({ silentLoading: false })
            wx.showToast({
              title: (result && result.msg) || '身份初始化失败，请检查网络后重试',
              icon: 'none',
              duration: 2500
            })
            this._showForm(options, {})
            return
          }
          if (result.data && result.data.accountDeactivated) {
            wx.setStorageSync('accountDeactivated', true)
            wx.setStorageSync('userInfo', { nickName: '', avatarUrl: '', phone: '' })
            if (result.data.openid) wx.setStorageSync('openid', result.data.openid)
            this.setData({ silentLoading: false })
            this._showForm(options, {})
            return
          }
          wx.removeStorageSync('accountDeactivated')
          const { openid: dbOpenid, userInfo: dbUser, isProjector, projectorId } = result.data || {}
          const dbPhone = (dbUser && dbUser.phone) || ''
          const dbNick = (dbUser && dbUser.nickName) || ''
          const dbAvatar = (dbUser && dbUser.avatarUrl) || ''

          if (dbOpenid) wx.setStorageSync('openid', dbOpenid)
          wx.setStorageSync('isProjector', !!isProjector)
          wx.setStorageSync('projectorId', projectorId || null)
          wx.setStorageSync('userInfo', {
            ...(dbUser || {}),
            nickName: dbNick || '微信用户',
            avatarUrl: dbAvatar || '',
            phone: dbPhone || ''
          })

          const isReturning = (dbNick && dbNick !== '微信用户') || dbPhone || dbAvatar

          if (isReturning && (!requirePhone || dbPhone)) {
            const finalUserInfo = { ...(dbUser || {}), nickName: dbNick || '微信用户', avatarUrl: dbAvatar }
            wx.setStorageSync('userInfo', finalUserInfo)
            this.triggerEvent('success', { userInfo: finalUserInfo, phoneCode: '', useStoredPhone: true })
            this.forceClose()
            return
          }

          this.setData({ silentLoading: false })
          this._showForm(options, { nickName: dbNick !== '微信用户' ? dbNick : '', avatarUrl: dbAvatar, phone: dbPhone })
        }).catch(() => {
          this.setData({ silentLoading: false })
          wx.showToast({ title: '网络异常，请稍后重试', icon: 'none' })
          this._showForm(options, {})
        })
        return
      }

      if (options.forceShow && openid) {
        this.setData({ visible: true, silentLoading: true, requirePhone, autoCompleteOnPhone })
        this._callUserInit({}).then(res => {
          this.setData({ silentLoading: false })
          const result = res && res.result
          let merged = { ...userInfo }
          if (result && result.code === 0 && result.data) {
            const d = result.data
            if (d.accountDeactivated) {
              wx.setStorageSync('accountDeactivated', true)
              merged = { nickName: '', avatarUrl: '', phone: '' }
            } else {
              wx.removeStorageSync('accountDeactivated')
              if (d.userInfo) merged = { ...userInfo, ...d.userInfo }
            }
            if (d.openid) wx.setStorageSync('openid', d.openid)
            wx.setStorageSync('isProjector', !!d.isProjector)
            wx.setStorageSync('projectorId', d.projectorId || null)
            wx.setStorageSync('userInfo', merged)
          }
          this._showForm(options, {
            nickName: merged.nickName && merged.nickName !== '微信用户' ? merged.nickName : '',
            avatarUrl: merged.avatarUrl || '',
            phone: merged.phone || ''
          })
        }).catch(() => {
          this.setData({ silentLoading: false })
          this._showForm(options, {
            nickName: userInfo.nickName || '',
            avatarUrl: userInfo.avatarUrl || '',
            phone: userInfo.phone || ''
          })
        })
        return
      }

      this._showForm(options, { nickName: userInfo.nickName || '', avatarUrl: userInfo.avatarUrl || '', phone })
    },

    _showForm(options, prefill) {
      const phone = prefill.phone != null && prefill.phone !== '' ? String(prefill.phone) : ''
      const phoneAuthed = !!phone
      const phoneText = phone
      this.setData({
        visible: true,
        requirePhone: !!options.requirePhone,
        autoCompleteOnPhone: !!options.autoCompleteOnPhone,
        avatarUrl: prefill.avatarUrl || '',
        nickName: prefill.nickName || '',
        phoneAuthed,
        phoneText,
        phoneCode: '',
        dirty: false,
        completing: false
      })
    },

    async close() {
      if (this.data.completing) return
      if (this.data.dirty) {
        const confirm = await new Promise(resolve => {
          wx.showModal({
            title: '确认取消？',
            content: '你已验证/填写信息，取消将不会保存。',
            confirmText: '放弃',
            cancelText: '继续完善',
            confirmColor: '#FF6B35',
            success: res => resolve(!!res.confirm),
            fail: () => resolve(false)
          })
        })
        if (!confirm) return
      }
      this.forceClose()
    },

    noop() {},

    onMaskTap() {
      this.close()
    },

    onChooseAvatar(e) {
      const { avatarUrl } = e.detail || {}
      if (!avatarUrl) return
      this.setData({ avatarUrl, dirty: true })
    },

    onNickInput(e) {
      this.setData({ nickName: e.detail.value || '', dirty: true })
    },

    onAgreePrivacy() {},

    _phoneAuthOk(detail) {
      const code = detail && detail.code
      if (!code) return false
      const errMsg = (detail && detail.errMsg) || ''
      if (errMsg.indexOf('getPhoneNumber:fail') !== -1) return false
      return true
    },

    async onGetPhoneNumber(e) {
      const detail = (e && e.detail) || {}
      if (!this._phoneAuthOk(detail)) {
        const errMsg = detail.errMsg || ''
        const denied = errMsg.indexOf('deny') !== -1 || errMsg.indexOf('cancel') !== -1 || detail.errno === 1400001
        wx.showToast({ title: denied ? '需要验证手机号' : '验证失败，请重试', icon: 'none' })
        return
      }
      const code = detail.code
      this.setData({ phoneCode: code, dirty: true })
      this.triggerEvent('phone', { phoneCode: code })

      if (this.data.autoCompleteOnPhone) {
        await this._completeLoginAfterPhone(code)
        return
      }
      await this._applyPhoneByCode(code)
    },

    async _submitProfile(phoneCode) {
      let avatarUrl = this.data.avatarUrl || ''
      const nickName = (this.data.nickName || '').trim()

      if (avatarUrl && this._isLocalAvatarUrl(avatarUrl)) {
        const fileId = await this._uploadAvatar(avatarUrl)
        if (fileId) avatarUrl = fileId
      }

      const res = await this._callUserInit({
        nickName: nickName || '',
        avatarUrl,
        phoneCode: phoneCode || '',
        ...this._reactivatePayload()
      })
      const result = res && res.result
      if (!result || result.code !== 0) {
        throw new Error((result && result.msg) ? result.msg : '登录失败')
      }
      const { openid, userInfo, isProjector, projectorId } = result.data || {}
      if (openid) wx.setStorageSync('openid', openid)

      const dbNick = (userInfo && userInfo.nickName) || ''
      const dbAvatar = (userInfo && userInfo.avatarUrl) || ''
      const dbPhone = (userInfo && userInfo.phone) != null ? String(userInfo.phone) : ''
      const finalUserInfo = {
        ...(userInfo || {}),
        nickName: nickName || dbNick || '微信用户',
        avatarUrl: avatarUrl || dbAvatar || '',
        phone: dbPhone
      }
      wx.setStorageSync('userInfo', finalUserInfo)
      wx.setStorageSync('isProjector', !!isProjector)
      wx.setStorageSync('projectorId', projectorId || null)
      if (wx.getStorageSync('accountDeactivated')) wx.removeStorageSync('accountDeactivated')

      if (this.data.requirePhone && !phoneCode && !finalUserInfo.phone) {
        throw new Error('请先完成手机号验证')
      }

      return { finalUserInfo }
    },

    async _completeLoginAfterPhone(code) {
      if (this.data.completing) return
      this.setData({ completing: true })
      wx.showLoading({ title: '登录并留资...', mask: true })
      try {
        const { finalUserInfo } = await this._submitProfile(code)
        if (this.data.requirePhone && !finalUserInfo.phone) {
          throw new Error('手机号保存失败，请重试')
        }
        wx.hideLoading()
        this.triggerEvent('success', { userInfo: finalUserInfo, phoneCode: '', useStoredPhone: true })
        this.forceClose()
      } catch (err) {
        wx.hideLoading()
        wx.showToast({ title: (err && err.message) || '登录失败', icon: 'none' })
      } finally {
        this.setData({ completing: false })
      }
    },

    async onConfirm() {
      if (this.data.autoCompleteOnPhone) return
      wx.showLoading({ title: '登录中...', mask: true })
      try {
        const { finalUserInfo } = await this._submitProfile(this.data.phoneCode || '')
        if (!this.data.phoneAuthed && finalUserInfo.phone) {
          this.setData({ phoneAuthed: true, phoneText: String(finalUserInfo.phone) })
        }
        wx.hideLoading()
        this.triggerEvent('success', { userInfo: finalUserInfo, phoneCode: '', useStoredPhone: !!finalUserInfo.phone })
        this.forceClose()
      } catch (err) {
        wx.hideLoading()
        wx.showToast({ title: (err && err.message) || '登录失败', icon: 'none' })
      }
    }
  }
})
