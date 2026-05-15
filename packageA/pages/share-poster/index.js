const { callFunc } = require('../../../utils/request')

Page({
  data: {
    projectName: '',
    sharePath: '',
    drawing: true
  },

  onLoad(q) {
    this._pid = decodeURIComponent(q.projectId || '')
    this._pname = decodeURIComponent(q.projectName || '推荐项目')
    this._showBounty = q.showBounty === '1'
    this._needPhone = q.needPhone === '1'
    this.setData({ projectName: this._pname, drawing: true })
    this._run()
  },

  async _run() {
    if (!this._pid) {
      wx.showToast({ title: '参数错误', icon: 'none' })
      this.setData({ drawing: false })
      return
    }
    const userInfo = wx.getStorageSync('userInfo') || {}
    const data = await callFunc(
      'share-scene',
      {
        action: 'create',
        projectId: this._pid,
        showBounty: this._showBounty,
        needPhone: this._needPhone,
        referrerName: userInfo.nickName || ''
      },
      { loadingText: '生成菊花码...' }
    )
    if (!data || !data.fileID) {
      this.setData({ drawing: false })
      return
    }
    this.setData({ sharePath: data.sharePath || '' })
    try {
      const urlRes = await wx.cloud.getTempFileURL({ fileList: [data.fileID] })
      const url = urlRes.fileList[0].tempFileURL
      wx.downloadFile({
        url,
        success: r => this._draw(r.tempFilePath),
        fail: () => {
          wx.showToast({ title: '图片加载失败', icon: 'none' })
          this.setData({ drawing: false })
        }
      })
    } catch (e) {
      this.setData({ drawing: false })
    }
  },

  _splitLines(ctx, text, maxW, maxLines) {
    const out = []
    let remaining = String(text || '')
    for (let ln = 0; ln < maxLines && remaining.length; ln++) {
      if (ln === maxLines - 1) {
        let s = ''
        for (let i = 0; i < remaining.length; i++) {
          const t = s + remaining[i]
          if (ctx.measureText(t + '…').width > maxW && s) {
            out.push(s + '…')
            return out
          }
          s = t
        }
        out.push(s)
        return out
      }
      let s = ''
      let broke = false
      for (let i = 0; i < remaining.length; i++) {
        const t = s + remaining[i]
        if (ctx.measureText(t).width > maxW && s) {
          out.push(s)
          remaining = remaining.slice(i)
          broke = true
          break
        }
        s = t
      }
      if (!broke && s) {
        out.push(s)
        remaining = ''
      }
    }
    return out
  },

  _draw(qrPath) {
    const title = this._pname || '推荐项目'
    const ctx = wx.createCanvasContext('posterCanvas', this)
    const W = 300
    const H = 420
    ctx.setFillStyle('#FFFFFF')
    ctx.fillRect(0, 0, W, H)
    ctx.setFillStyle('#1C1C3D')
    ctx.setFontSize(18)
    ctx.setTextAlign('left')
    const lines = this._splitLines(ctx, title, W - 40, 3)
    const lh = 24
    let y = 36
    lines.forEach(t => {
      ctx.fillText(t, 20, y)
      y += lh
    })
    const qrTop = Math.min(Math.max(118, y + 12), 160)
    ctx.drawImage(qrPath, 75, qrTop, 150, 150)
    ctx.setFillStyle('#9A9AB0')
    ctx.setFontSize(12)
    ctx.setTextAlign('center')
    ctx.fillText('微信扫码 · 线索归推荐人', W / 2, qrTop + 150 + 28)
    ctx.draw(false, () => this.setData({ drawing: false }))
  },

  savePoster() {
    if (this.data.drawing) return
    wx.canvasToTempFilePath(
      {
        canvasId: 'posterCanvas',
        success: r => {
          wx.saveImageToPhotosAlbum({
            filePath: r.tempFilePath,
            success: () => wx.showToast({ title: '已保存到相册' }),
            fail: e => {
              if (e.errMsg && e.errMsg.indexOf('auth') !== -1) {
                wx.openSetting({})
              }
            }
          })
        },
        fail: () => wx.showToast({ title: '生成图片失败', icon: 'none' })
      },
      this
    )
  },

  copyLink() {
    const { sharePath, projectName } = this.data
    if (!sharePath) return
    wx.setClipboardData({
      data: `【人脉变现宝】${projectName}\n微信内打开本小程序访问（路径如下，也可由您转发小程序卡片）\n${sharePath}`,
      success: () => wx.showToast({ title: '已复制' })
    })
  }
})
