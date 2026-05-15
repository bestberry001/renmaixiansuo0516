const { callFunc } = require('../../../utils/request')
const { clearCacheByPrefix } = require('../../../utils/cache')
const { MIN_SETTLEMENT_YUAN, MAX_SETTLEMENT_APPLY_YUAN } = require('../../../utils/constants')

Page({
  data: {
    projectId: '',
    projectName: '',
    availableAmount: 0,
    perBounty: 0,
    clueCount: 0,
    remark: '',
    submitting: false,
    payType: 'wechat',
    wechatQrUrl: '',
    wechatQrTempUrl: '',
    uploadingQr: false,
    bankName: '',
    bankCard: '',
    bankHolder: '',
    minYuan: MIN_SETTLEMENT_YUAN,
    maxYuan: MAX_SETTLEMENT_APPLY_YUAN,
    withdrawAmount: '',
    maxWithdraw: 0,
    canSubmitAmount: true,
    readyWithdraw: false,
    globalSettlement: false
  },

  async _compressIfNeeded(filePath, size) {
    const max = 2 * 1024 * 1024
    if (!size || size <= max) return filePath
    try {
      const res = await new Promise((resolve, reject) => {
        wx.compressImage({ src: filePath, quality: 60, success: resolve, fail: reject })
      })
      return res.tempFilePath
    } catch (e) {
      return filePath
    }
  },

  onLoad(options) {
    const globalSettlement = options.global === '1'
    const projectId = globalSettlement ? '' : options.projectId || ''
    const projectName = globalSettlement
      ? '提现申请'
      : decodeURIComponent(options.projectName || '')
    const available = parseInt(options.available || '0', 10)
    const perBounty = parseInt(options.perBounty || '0', 10)
    const maxWithdraw = Math.min(available, MAX_SETTLEMENT_APPLY_YUAN)
    const clueCount =
      globalSettlement || perBounty <= 0 ? 0 : available > 0 ? Math.round(available / perBounty) : 0
    const canSubmitAmount = available >= MIN_SETTLEMENT_YUAN
    this.setData({
      projectId,
      projectName,
      availableAmount: available,
      perBounty,
      clueCount,
      maxWithdraw,
      withdrawAmount: '',
      canSubmitAmount,
      readyWithdraw: false,
      globalSettlement
    })
  },

  _syncWithdrawReady() {
    const poolOk = this.data.availableAmount >= MIN_SETTLEMENT_YUAN
    const w = parseInt(this.data.withdrawAmount, 10)
    const ok =
      poolOk &&
      Number.isFinite(w) &&
      w >= MIN_SETTLEMENT_YUAN &&
      w <= this.data.maxWithdraw &&
      w <= this.data.availableAmount
    this.setData({ readyWithdraw: ok })
  },

  onWithdrawInput(e) {
    let v = (e.detail.value || '').replace(/[^\d]/g, '')
    if (v) {
      let n = parseInt(v, 10)
      if (n > MAX_SETTLEMENT_APPLY_YUAN) n = MAX_SETTLEMENT_APPLY_YUAN
      v = String(n)
    }
    this.setData({ withdrawAmount: v })
    this._syncWithdrawReady()
  },

  onInputRemark(e) {
    this.setData({ remark: e.detail.value })
  },
  onInputBankName(e) {
    this.setData({ bankName: e.detail.value })
  },
  onInputBankCard(e) {
    this.setData({ bankCard: e.detail.value })
  },
  onInputBankHolder(e) {
    this.setData({ bankHolder: e.detail.value })
  },

  selectPayType(e) {
    this.setData({ payType: e.currentTarget.dataset.type })
  },

  async uploadWechatQr() {
    if (this.data.uploadingQr) return
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: async res => {
        const picked = res.tempFiles[0]
        const tempFile = picked.tempFilePath
        const size = picked.size || 0
        this.setData({ uploadingQr: true })
        wx.showLoading({ title: '上传中...' })
        try {
          const uploadFilePath = await this._compressIfNeeded(tempFile, size)
          const cloudPath = `qr_codes/${Date.now()}_${Math.random().toString(36).slice(2)}.jpg`
          const uploadRes = await wx.cloud.uploadFile({ cloudPath, filePath: uploadFilePath })
          this.setData({ wechatQrUrl: uploadRes.fileID, wechatQrTempUrl: uploadFilePath })
          wx.showToast({ title: '上传成功', icon: 'success' })
        } catch (err) {
          wx.showToast({ title: '上传失败', icon: 'none' })
        } finally {
          this.setData({ uploadingQr: false })
          wx.hideLoading()
        }
      }
    })
  },

  async onSubmit() {
    if (this.data.submitting) return
    this._syncWithdrawReady()
    if (!this.data.readyWithdraw) {
      wx.showToast({ title: `请输入${MIN_SETTLEMENT_YUAN}~${this.data.maxWithdraw}元`, icon: 'none' })
      return
    }
    if (this.data.availableAmount < MIN_SETTLEMENT_YUAN) {
      wx.showToast({ title: `满${MIN_SETTLEMENT_YUAN}元才可申请结算`, icon: 'none' })
      return
    }
    if (this.data.availableAmount <= 0) {
      wx.showToast({ title: '暂无可结算金额', icon: 'none' })
      return
    }
    const w = parseInt(this.data.withdrawAmount, 10)
    const cap =
      this.data.maxWithdraw > 0
        ? this.data.maxWithdraw
        : Math.min(this.data.availableAmount, MAX_SETTLEMENT_APPLY_YUAN)
    if (!Number.isFinite(w) || w < MIN_SETTLEMENT_YUAN) {
      wx.showToast({ title: `提现不低于${MIN_SETTLEMENT_YUAN}元`, icon: 'none' })
      return
    }
    if (w > MAX_SETTLEMENT_APPLY_YUAN) {
      wx.showToast({ title: `单笔最高¥${MAX_SETTLEMENT_APPLY_YUAN}`, icon: 'none' })
      return
    }
    if (w > cap) {
      wx.showToast({ title: `当前最高可填¥${cap}`, icon: 'none' })
      return
    }
    if (w > this.data.availableAmount) {
      wx.showToast({ title: '超过可结算余额', icon: 'none' })
      return
    }

    const { payType, wechatQrUrl, bankName, bankCard, bankHolder } = this.data
    if (payType === 'wechat' && !wechatQrUrl) {
      wx.showToast({ title: '请上传微信收款码', icon: 'none' })
      return
    }
    if (payType === 'bank') {
      if (!bankName.trim()) {
        wx.showToast({ title: '请填写开户行', icon: 'none' })
        return
      }
      if (!bankCard.trim()) {
        wx.showToast({ title: '请填写银行卡号', icon: 'none' })
        return
      }
      if (!bankHolder.trim()) {
        wx.showToast({ title: '请填写持卡人姓名', icon: 'none' })
        return
      }
    }

    this.setData({ submitting: true })
    const params = {
      remark: this.data.remark,
      payType,
      withdrawAmount: w
    }
    if (payType === 'wechat') {
      params.wechatQrUrl = wechatQrUrl
    } else {
      params.bankName = bankName.trim()
      params.bankCard = bankCard.trim()
      params.bankHolder = bankHolder.trim()
    }

    const data = await callFunc('settlement-add', params, { loadingText: '提交中...' })
    this.setData({ submitting: false })
    if (data) {
      clearCacheByPrefix('bountySummary__')
      wx.showModal({
        title: '🎉 申请已提交！',
        content: `本次申请 ¥${data.amount || 0}，已从赏金池预留，项目方审核后打款。`,
        showCancel: false,
        confirmText: '知道了',
        success: () => wx.navigateBack()
      })
    }
  }
})
