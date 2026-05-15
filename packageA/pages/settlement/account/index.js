const { callFunc } = require('../../../../utils/request')
const { ENV_ID } = require('../../../../utils/constants')

Page({
  data: {
    realName: '',
    settlementPhone: '',
    wxPayQrFileId: '',
    alipayQrFileId: '',
    wxTemp: '',
    aliTemp: '',
    uploadingWx: false,
    uploadingAli: false,
    saving: false
  },

  onLoad() {
    try {
      if (wx.cloud && ENV_ID) wx.cloud.init({ env: ENV_ID, traceUser: true })
    } catch (e) {}
    this.loadAccount()
  },

  async _tempUrl(fileId) {
    if (!fileId) return ''
    try {
      const r = await wx.cloud.getTempFileURL({ fileList: [fileId] })
      const u = r.fileList && r.fileList[0] && r.fileList[0].tempFileURL
      return u || ''
    } catch (e) {
      return ''
    }
  },

  async loadAccount() {
    const data = await callFunc('settlement-account', { action: 'get' }, { loading: true, loadingText: '加载中...' })
    if (!data) return
    const wxTemp = await this._tempUrl(data.wxPayQrFileId)
    const aliTemp = await this._tempUrl(data.alipayQrFileId)
    this.setData({
      realName: data.realName || '',
      settlementPhone: data.settlementPhone || '',
      wxPayQrFileId: data.wxPayQrFileId || '',
      alipayQrFileId: data.alipayQrFileId || '',
      wxTemp: wxTemp || '',
      aliTemp: aliTemp || ''
    })
  },

  onRealName(e) {
    this.setData({ realName: e.detail.value || '' })
  },

  onPhone(e) {
    this.setData({ settlementPhone: e.detail.value || '' })
  },

  async _compressIfNeeded(filePath, size) {
    const max = 2 * 1024 * 1024
    if (!size || size <= max) return filePath
    return new Promise((resolve, reject) => {
      wx.compressImage({
        src: filePath,
        quality: 60,
        success: res => resolve(res.tempFilePath),
        fail: reject
      })
    }).catch(() => filePath)
  },

  async _pickAndUpload(flag) {
    return new Promise((resolve, reject) => {
      wx.chooseMedia({
        count: 1,
        mediaType: ['image'],
        sourceType: ['album', 'camera'],
        success: async res => {
          const picked = res.tempFiles[0]
          let path = picked.tempFilePath
          path = await this._compressIfNeeded(path, picked.size)
          const cloudPath = `settle_qr/${Date.now()}_${Math.random().toString(36).slice(2)}.jpg`
          try {
            const up = await wx.cloud.uploadFile({ cloudPath, filePath: path })
            resolve({ fileID: up.fileID, temp: path })
          } catch (e) {
            reject(e)
          }
        },
        fail: reject
      })
    })
  },

  async uploadWx() {
    if (this.data.uploadingWx) return
    this.setData({ uploadingWx: true })
    wx.showLoading({ title: '上传中...', mask: true })
    try {
      const { fileID, temp } = await this._pickAndUpload('wx')
      this.setData({ wxPayQrFileId: fileID, wxTemp: temp })
    } catch (e) {
      wx.showToast({ title: '上传失败', icon: 'none' })
    } finally {
      wx.hideLoading()
      this.setData({ uploadingWx: false })
    }
  },

  async uploadAli() {
    if (this.data.uploadingAli) return
    this.setData({ uploadingAli: true })
    wx.showLoading({ title: '上传中...', mask: true })
    try {
      const { fileID, temp } = await this._pickAndUpload('ali')
      this.setData({ alipayQrFileId: fileID, aliTemp: temp })
    } catch (e) {
      wx.showToast({ title: '上传失败', icon: 'none' })
    } finally {
      wx.hideLoading()
      this.setData({ uploadingAli: false })
    }
  },

  async onSave() {
    if (this.data.saving) return
    const { realName, settlementPhone, wxPayQrFileId, alipayQrFileId } = this.data
    if (!realName.trim()) {
      wx.showToast({ title: '请填写收款实名', icon: 'none' })
      return
    }
    if (!/^1[3-9]\d{9}$/.test(String(settlementPhone).trim())) {
      wx.showToast({ title: '请填写11位收款手机号', icon: 'none' })
      return
    }
    if (!wxPayQrFileId && !alipayQrFileId) {
      wx.showToast({ title: '请至少上传一个收款码', icon: 'none' })
      return
    }
    this.setData({ saving: true })
    const ok = await callFunc(
      'settlement-account',
      {
        action: 'save',
        realName: realName.trim(),
        settlementPhone: String(settlementPhone).trim(),
        wxPayQrFileId,
        alipayQrFileId
      },
      { loadingText: '保存中...' }
    )
    this.setData({ saving: false })
    if (ok != null) {
      wx.showToast({ title: '已保存', icon: 'success' })
      setTimeout(() => wx.navigateBack(), 400)
    }
  }
})
