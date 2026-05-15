const { callFunc, toastSuccess, toastError, confirm } = require('../../../utils/request')
const { formatDate } = require('../../../utils/format')
const { PROGRESS_ALL_OPTIONS, FEEDBACK_TEMPLATES, PROGRESS_MAP } = require('../../../utils/constants')

Page({
  data: {
    projectId: '',
    projectName: '',
    clueList: [],
    loading: false,
    hasMore: true,
    page: 1,
    progressOptions: PROGRESS_ALL_OPTIONS,
    feedbackTemplates: FEEDBACK_TEMPLATES,

    // Update panel
    showUpdatePanel: false,
    currentClue: null,
    selectedProgress: '',
    feedbackText: '',
    selectedTemplateIdx: -1
  },

  noop() {},

  onLoad(options) {
    this.setData({
      projectId: options.projectId || '',
      projectName: decodeURIComponent(options.projectName || '')
    })
    this.loadClues(true)
  },

  onPullDownRefresh() {
    this.loadClues(true).then(() => wx.stopPullDownRefresh())
  },

  async loadClues(refresh = false) {
    if (this.data.loading) return
    const page = refresh ? 1 : this.data.page
    this.setData({ loading: true })

    const data = await callFunc('clue-list', {
      projectId: this.data.projectId,
      page,
      pageSize: 20,
      mode: 'projector'
    }, { loading: false })

    if (data) {
      const list = (data.list || []).map(c => ({
        ...c,
        displayPhone: c.customerPhone ? String(c.customerPhone) : '',
        displayTime: formatDate(c.createdAt),
        progressInfo: PROGRESS_MAP[c.progressStatus || c.progress] || PROGRESS_MAP[c.progress] || {}
      }))
      const newList = refresh ? list : [...this.data.clueList, ...list]
      this.setData({ clueList: newList, page: page + 1, hasMore: data.hasMore })
    }
    this.setData({ loading: false })
  },

  openUpdate(e) {
    const { clue } = e.currentTarget.dataset
    this.setData({
      showUpdatePanel: true,
      currentClue: clue,
      selectedProgress: clue.progress,
      feedbackText: '',
      selectedTemplateIdx: -1
    })
  },

  closeUpdate() {
    this.setData({ showUpdatePanel: false, currentClue: null })
  },

  selectProgress(e) {
    this.setData({ selectedProgress: e.currentTarget.dataset.key })
  },

  selectTemplate(e) {
    const idx = e.currentTarget.dataset.idx
    const tpl = this.data.feedbackTemplates[idx]
    const clue = this.data.currentClue
    let text = tpl.text
      .replace('【客户姓名】', clue.customerName)
      .replace('【项目名称】', this.data.projectName)
      .replace('【当前进度】', PROGRESS_MAP[this.data.selectedProgress]?.label || '')
    this.setData({ feedbackText: text, selectedTemplateIdx: idx })
  },

  onInputFeedback(e) {
    this.setData({ feedbackText: e.detail.value })
  },

  async submitUpdate() {
    const { currentClue, selectedProgress, feedbackText } = this.data
    if (!selectedProgress) return toastError('请选择进度节点')

    const projectorId = wx.getStorageSync('projectorId')
    const data = await callFunc('clue-update', {
      clueId: currentClue._id,
      progress: selectedProgress,
      feedback: feedbackText,
      projectorId
    }, { loadingText: '更新中...' })

    if (data !== null) {
      toastSuccess('进度已更新')
      this.closeUpdate()
      this.loadClues(true)
    }
  }
})
