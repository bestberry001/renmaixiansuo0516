const { callFunc, toastSuccess, toastError, confirm } = require('../../../../utils/request')
const { formatDate } = require('../../../../utils/format')
const { SETTLEMENT_STATUS } = require('../../../../utils/constants')

Page({
  data: {
    settlementList: [],
    loading: true,
    showRejectPanel: false,
    currentSettlement: null,
    rejectReason: ''
  },

  noop() {},

  onLoad() { this.loadSettlements() },
  onPullDownRefresh() { this.loadSettlements().then(() => wx.stopPullDownRefresh()) },

  async loadSettlements() {
    this.setData({ loading: true })
    const projectorId = wx.getStorageSync('projectorId')
    const data = await callFunc('settlement-audit', { action: 'list', projectorId }, { loading: false })
    const list = ((data && data.list) || []).map(s => ({
      ...s,
      displayTime: formatDate(s.createTime || s.createdAt),
      statusInfo: SETTLEMENT_STATUS[s.status] || SETTLEMENT_STATUS['pending']
    }))
    this.setData({ settlementList: list, loading: false })
  },

  async onApprove(e) {
    const { id } = e.currentTarget.dataset
    const ok = await confirm('确认审核通过该结算申请？', '审核通过')
    if (!ok) return
    const projectorId = wx.getStorageSync('projectorId')
    const data = await callFunc('settlement-audit', { settlementId: id, action: 'approve', projectorId }, { loadingText: '审核中...' })
    if (data !== null) { toastSuccess('已通过'); this.loadSettlements() }
  },

  openReject(e) {
    this.setData({ showRejectPanel: true, currentSettlement: e.currentTarget.dataset.item, rejectReason: '' })
  },

  closeReject() { this.setData({ showRejectPanel: false }) },

  onInputRejectReason(e) { this.setData({ rejectReason: e.detail.value }) },

  async submitReject() {
    if (!this.data.rejectReason.trim()) return toastError('请填写驳回理由')
    const projectorId = wx.getStorageSync('projectorId')
    const data = await callFunc('settlement-audit', {
      settlementId: this.data.currentSettlement._id,
      action: 'reject',
      rejectReason: this.data.rejectReason,
      projectorId
    }, { loadingText: '处理中...' })
    if (data !== null) { toastSuccess('已驳回'); this.closeReject(); this.loadSettlements() }
  },

  async onMarkSettled(e) {
    const { id } = e.currentTarget.dataset
    const ok = await confirm('确认已完成线下转账？标记后将同步更新猎人端', '标记已结算')
    if (!ok) return
    const projectorId = wx.getStorageSync('projectorId')
    const data = await callFunc('settlement-audit', { settlementId: id, action: 'mark_settled', projectorId }, { loadingText: '标记中...' })
    if (data !== null) { toastSuccess('已标记结算'); this.loadSettlements() }
  }
})
