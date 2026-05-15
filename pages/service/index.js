const { WECOM_CORP_ID, WECOM_WX_KF_URL } = require('../../utils/constants')

Page({
  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 2 })
    }
  },

  onConsult() {
    if (!WECOM_CORP_ID) {
      wx.showToast({ title: '请配置企业ID', icon: 'none' })
      return
    }
    wx.openCustomerServiceChat({
      corpId: WECOM_CORP_ID,
      extInfo: { url: WECOM_WX_KF_URL },
      fail: e => {
        wx.showToast({ title: (e && e.errMsg) || '暂无法打开客服', icon: 'none' })
      }
    })
  }
})
