const { callFunc } = require('../../../utils/request')
const { formatDate, formatName, calcRemainingDays } = require('../../../utils/format')
const { PROGRESS_MAP } = require('../../../utils/constants')

Page({
  _loaded: false,

  data: {
    clueList: [],
    allClues: [],
    filterProgress: 'all',
    filterProject: 'all',
    loading: false,
    hasMore: true,
    page: 1,
    filterOptions: [
      { key: 'all', label: '全部' },
      { key: 'pending', label: '待跟进' },
      { key: 'phone', label: '跟进中' },
      { key: 'signed', label: '已签约' },
      { key: 'expired', label: '已过期' }
    ],
    projectOptions: [],
    stats: { total: 0, active: 0, signed: 0 }
  },

  onLoad() {
    this._loaded = false
    this.loadClues(true)
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 1 })
    }
    const openid = wx.getStorageSync('openid') || ''
    if (!openid) {
      this.setData({ clueList: [], allClues: [], stats: { total: 0, active: 0, signed: 0 }, loading: false })
      return
    }
    if (this._loaded) {
      const now = Date.now()
      if (now - (this._lastShowFetch || 0) > 25000) {
        this._lastShowFetch = now
        this.loadClues(true)
      }
    }
  },

  onPullDownRefresh() {
    this.loadClues(true).then(() => wx.stopPullDownRefresh())
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loading) this.loadClues(false)
  },

  async loadClues(refresh = false) {
    if (this.data.loading) return
    const page = refresh ? 1 : this.data.page
    this.setData({ loading: true })

    const data = await callFunc('clue-list', {
      progress: this.data.filterProgress,
      projectId: this.data.filterProject === 'all' ? '' : this.data.filterProject,
      page,
      pageSize: 100,
      mode: 'hunter'
    }, { loading: false })

    const TERMINATE_KEYS = ['phone_reject', 'wechat_reject', 'material_reject', 'visit_reject', 'invalid_empty', 'invalid_error']
    const STEP_INDEX = { pending: 0, phone: 1, wechat: 2, material: 3, visit: 4, signed: 5,
      phone_reject: 1, wechat_reject: 2, material_reject: 3, visit_reject: 4, invalid_empty: 0, invalid_error: 0,
      hunter_revoked: 0 }
    if (data) {
      const list = (data.list || []).map(c => {
        const isRevoked = c.progress === 'hunter_revoked'
        const isTerminated = TERMINATE_KEYS.includes(c.progress)
        const progressKey = c.progressStatus || c.progress || 'pending'
        const rawName = (c.customerName || '').trim()
        const rawPhone = String(c.customerPhone || '').trim()
        const nameIsMobile = /^1[3-9]\d{9}$/.test(rawName)
        let displayName = formatName(rawName)
        if (nameIsMobile || rawName === rawPhone) {
          displayName = rawPhone || displayName
        }
        return {
          ...c,
          displayName,
          sourceLabel: c.sourceType === 1 ? '我填写' : '客户自填',
          displayTime: formatDate(c.createdAt),
          progressInfo: PROGRESS_MAP[progressKey] || PROGRESS_MAP[c.progress] || {},
          remainDays: calcRemainingDays(c.createdAt, c.validDays || 30),
          isTerminated,
          isRevoked,
          progressStep: STEP_INDEX[progressKey] ?? 0
        }
      })
      const newList = refresh ? list : [...this.data.allClues, ...list]
      this.setData({ allClues: newList, page: page + 1, hasMore: data.hasMore })

      if (refresh) {
        this.calcStats(newList)
        this.buildProjectOptions(data.list || [])
        this._lastShowFetch = Date.now()
      }

      this.applyFilters(newList)
    }
    this.setData({ loading: false })
    this._loaded = true
  },

  /** Build unique project filter options from clue list */
  buildProjectOptions(rawList) {
    const seen = {}
    const options = [{ key: 'all', label: '全部项目' }]
    rawList.forEach(c => {
      if (c.projectId && !seen[c.projectId]) {
        seen[c.projectId] = true
        options.push({ key: c.projectId, label: c.projectName || '未知项目' })
      }
    })
    this.setData({ projectOptions: options })
  },

  applyFilters(list) {
    const { filterProgress, filterProject } = this.data
    const TERMINATE_KEYS = ['phone_reject', 'wechat_reject', 'material_reject', 'visit_reject', 'invalid_empty', 'invalid_error']
    let filtered = list
    if (filterProject !== 'all') {
      filtered = filtered.filter(c => c.projectId === filterProject)
    }
    if (filterProgress !== 'all') {
      filtered = filtered.filter(c => {
        if (filterProgress === 'phone') {
          return ['phone', 'wechat', 'material', 'visit'].includes(c.progress)
        }
        if (filterProgress === 'terminated') {
          return TERMINATE_KEYS.includes(c.progress)
        }
        return c.progress === filterProgress
      })
    }
    this.setData({ clueList: filtered })
  },

  calcStats(list) {
    const TERMINATE_KEYS = ['phone_reject', 'wechat_reject', 'material_reject', 'visit_reject', 'invalid_empty', 'invalid_error']
    const stats = {
      total: list.length,
      active: list.filter(c =>
        !['expired', 'signed', 'hunter_revoked'].includes(c.progress) && !TERMINATE_KEYS.includes(c.progress)
      ).length,
      signed: list.filter(c => c.progress === 'signed').length
    }
    this.setData({ stats })
  },

  setFilter(e) {
    const key = e.currentTarget.dataset.key
    this.setData({ filterProgress: key })
    this.applyFilters(this.data.allClues)
  },

  setProjectFilter(e) {
    const key = e.currentTarget.dataset.key
    this.setData({ filterProject: key })
    this.applyFilters(this.data.allClues)
  },

  goDetail(e) {
    const { id } = e.currentTarget.dataset
    wx.navigateTo({ url: `/packageA/pages/clue/detail/index?id=${id}` })
  },

  goHome() {
    wx.switchTab({ url: '/pages/index/index' })
  }
})
