Page({
  data: {
    form: { company: '', phone: '', coopType: '', remark: '' },
    coopTypes: ['项目方发布', '渠道推广合作', '系统集成', '其他'],
    submitting: false
  },

  onInput(e) {
    const key = e.currentTarget.dataset.key
    this.setData({ [`form.${key}`]: e.detail.value })
  },

  selectType(e) {
    this.setData({ 'form.coopType': e.currentTarget.dataset.val })
  },

  async submit() {
    const { company, phone, coopType } = this.data.form
    if (!company.trim()) { wx.showToast({ title: '请填写公司名称', icon: 'none' }); return }
    if (!/^1\d{10}$/.test(phone)) { wx.showToast({ title: '请填写正确的手机号', icon: 'none' }); return }
    if (!coopType) { wx.showToast({ title: '请选择合作类型', icon: 'none' }); return }

    this.setData({ submitting: true })
    try {
      await wx.cloud.callFunction({
        name: 'cooperation-add',
        data: { ...this.data.form }
      })
      wx.showModal({
        title: '🎉 提交成功',
        content: '感谢您的合作意向！我们会在1个工作日内联系您，请保持手机畅通。',
        showCancel: false,
        confirmText: '好的',
        success: () => wx.navigateBack()
      })
    } catch (e) {
      wx.showToast({ title: '提交失败，请重试', icon: 'none' })
    } finally {
      this.setData({ submitting: false })
    }
  }
})
