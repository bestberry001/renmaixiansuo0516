const { callFunc } = require('../../../utils/request')

Page({
  data: {
    projectList: [],
    stats: { totalClues: 0, pendingClues: 0, pendingSettlements: 0 },
    loading: true
  },

  onLoad() { this.init() },
  onPullDownRefresh() { this.init().then(() => wx.stopPullDownRefresh()) },

  async init() {
    this.setData({ loading: true })
    const data = await callFunc('project-list', { page: 1, pageSize: 50 }, { loadingText: '加载中...' })
    if (data) {
      this.setData({ projectList: data.list || [], loading: false })
    } else {
      this.setData({ loading: false })
    }
  },

  goClueManage(e) {
    const { id, name } = e.currentTarget.dataset
    wx.navigateTo({ url: `/packageA/pages/projector/clue-manage/index?projectId=${id}&projectName=${encodeURIComponent(name)}` })
  },

  goSettlementAudit() {
    wx.navigateTo({ url: '/packageA/pages/projector/settlement-audit/index' })
  }
})
