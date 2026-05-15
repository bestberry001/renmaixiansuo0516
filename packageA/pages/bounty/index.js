const { callFuncStale } = require('../../../utils/request')
const { getCache, removeCache } = require('../../../utils/cache')
const { MIN_SETTLEMENT_YUAN, MAX_SETTLEMENT_APPLY_YUAN } = require('../../../utils/constants')
const { formatDate, formatName } = require('../../../utils/format')

Page({
  data: {
    summaryList: [],
    allTransactions: [],
    filteredTransactions: [],
    settlementList: [],   // settlement application history
    totalEarned: 0,
    totalSettled: 0,
    totalPending: 0,
    totalAvailable: 0,
    totalUnpaid: 0,
    loading: true,
    filterProject: 'all',
    projectFilterOptions: [],
    historyMode: false,
    globalMaxWithdrawInput: 0,
    hasGlobalPending: false
  },

  onLoad(options) {
    const openid = wx.getStorageSync('openid') || ''
    if (!openid) { wx.navigateBack(); return }
    const historyMode = options.mode === 'history'
    if (historyMode) {
      wx.setNavigationBarTitle({ title: '结算记录' })
    }
    this.setData({ historyMode })
    this.loadSummary()
  },

  onShow() {
    const openid = wx.getStorageSync('openid') || ''
    if (!openid) {
      this.setData({ summaryList: [], totalEarned: 0, totalAvailable: 0, totalPending: 0, totalUnpaid: 0, loading: false })
      return
    }
    // Reload every time page is shown (e.g. returning from settlement apply page)
    if (this._loaded) this.loadSummary()
    this._loaded = true
  },
  onPullDownRefresh() {
    const oid = wx.getStorageSync('openid') || ''
    if (oid) removeCache(`bountySummary__${oid}`)
    this.loadSummary().then(() => wx.stopPullDownRefresh())
  },

  _applyBountySummary(data) {
    const transactions = (data.transactionList || []).map(t => ({
      ...t,
      displayName: formatName(t.customerName),
      displayDate: formatDate(t.signedAt)
    }))
    const seen = {}
    const projectFilterOptions = [{ key: 'all', label: '全部项目' }]
    transactions.forEach(t => {
      if (t.projectId && !seen[t.projectId]) {
        seen[t.projectId] = true
        projectFilterOptions.push({ key: t.projectId, label: t.projectName || '未知项目' })
      }
    })
    const settlementList = (data.settlementList || []).map(s => ({
      ...s,
      displayDate: formatDate(s.createTime),
      settleDisplayDate: s.settleTime ? formatDate(s.settleTime) : ''
    }))
    this.setData({
      summaryList: data.summaryList || [],
      allTransactions: transactions,
      filteredTransactions: transactions,
      settlementList,
      totalEarned: data.totalEarned || 0,
      totalSettled: data.totalSettled || 0,
      totalPending: data.totalPending || 0,
      totalAvailable: data.totalAvailable || 0,
      totalUnpaid: data.totalUnpaid != null ? data.totalUnpaid : Math.max(0, (data.totalEarned || 0) - (data.totalSettled || 0)),
      globalMaxWithdrawInput: data.globalMaxWithdrawInput || 0,
      hasGlobalPending: !!data.hasGlobalPending,
      loading: false,
      projectFilterOptions,
      filterProject: 'all'
    })
  },

  async loadSummary() {
    const openid = wx.getStorageSync('openid') || ''
    if (!openid) return
    const cacheKey = `bountySummary__${openid}`
    const hasCache = !!getCache(cacheKey)
    this.setData({ loading: !hasCache })
    const data = await callFuncStale('bounty-summary', {}, {
      cacheKey,
      cacheMinutes: 3,
      loading: !hasCache,
      loadingText: '加载赏金...',
      onRefreshed: d => this._applyBountySummary(d)
    })
    if (data) this._applyBountySummary(data)
    else this.setData({ loading: false })
  },

  setTransactionFilter(e) {
    const key = e.currentTarget.dataset.key
    const filtered = key === 'all'
      ? this.data.allTransactions
      : this.data.allTransactions.filter(t => t.projectId === key)
    this.setData({ filterProject: key, filteredTransactions: filtered })
  },

  goSettleGlobal() {
    if (this.data.hasGlobalPending || this.data.totalPending > 0) {
      wx.showToast({ title: '有待审核的结算，完成后才可再申请', icon: 'none' })
      return
    }
    const av = parseInt(String(this.data.totalAvailable), 10) || 0
    if (av < MIN_SETTLEMENT_YUAN) {
      wx.showToast({ title: `满${MIN_SETTLEMENT_YUAN}元才可申请`, icon: 'none' })
      return
    }
    wx.navigateTo({
      url: `/packageA/pages/settlement/add/index?global=1&available=${av}&maxWithdraw=${Math.min(av, MAX_SETTLEMENT_APPLY_YUAN)}&perBounty=0`
    })
  },

  goClueDetail(e) {
    const clueId = e.currentTarget.dataset.id
    if (!clueId) return
    wx.navigateTo({ url: `/pages/clue/detail/index?id=${clueId}` })
  },

  /** Scroll to settlement history section when "已结算" is tapped */
  goSettlementHistory() {
    wx.navigateTo({ url: '/packageA/pages/bounty/index?mode=history' })
  }
})
