const { callFunc } = require('../../../../utils/request')
const { formatDate, calcRemainingDays, formatName } = require('../../../../utils/format')
const { PROGRESS_NODES, PROGRESS_MAP, BOUNTY_STATUS } = require('../../../../utils/constants')

Page({
  data: {
    clue: null,
    progressNodes: PROGRESS_NODES,
    currentNodeIndex: 0,
    remainDays: 0,
    isExpired: false,
    canHunterRevoke: false,
    canDeleteClue: false
  },

  onLoad(options) {
    this.clueId = options.id || ''
  },

  onShow() {
    if (!this.clueId) return
    this.loadClue()
  },

  async loadClue() {
    try {
      const data = await callFunc('clue-list', { clueId: this.clueId }, { loading: false })
      if (data && data.single) {
        this.updateClueDisplay(data.single)
      }
    } catch (err) {
      console.error('loadClue error:', err)
    }
  },

  updateClueDisplay(clue) {
    const TERMINATE_KEYS = ['phone_reject', 'wechat_reject', 'material_reject', 'visit_reject', 'invalid_empty', 'invalid_error']
    const TERMINATE_BASE_STAGE = {
      phone_reject: 'phone', wechat_reject: 'wechat',
      material_reject: 'material', visit_reject: 'visit',
      invalid_empty: 'phone', invalid_error: 'pending'
    }
    const isRevoked = clue.progress === 'hunter_revoked'
    const isTerminated = TERMINATE_KEYS.includes(clue.progress)
    const canHunterRevoke = !isRevoked &&
      !['signed', 'expired'].includes(clue.progress) &&
      !TERMINATE_KEYS.includes(clue.progress) &&
      Number(clue.bountyStatus) === 0
    const canDeleteClue = isRevoked

    const normalNodes = PROGRESS_NODES.filter(n => !['expired'].includes(n.key))
    const nodeKeys = normalNodes.map(n => n.key)

    let currentNodeIndex
    if (isRevoked) {
      currentNodeIndex = 0
    } else if (isTerminated) {
      const baseStage = TERMINATE_BASE_STAGE[clue.progress] || 'pending'
      currentNodeIndex = nodeKeys.indexOf(baseStage)
    } else {
      currentNodeIndex = nodeKeys.indexOf(clue.progress)
    }

    const remainDays = calcRemainingDays(clue.createdAt, clue.validDays || 30)

    const rawName = (clue.customerName || '').trim()
    const rawPhone = String(clue.customerPhone || '').trim()
    const nameIsMobile = /^1[3-9]\d{9}$/.test(rawName)
    const displayPhone = rawPhone
    let displayName = formatName(rawName)
    if (nameIsMobile || rawName === rawPhone) {
      displayName = ''
    }
    const avatarLetter = displayName
      ? displayName[0]
      : (nameIsMobile || rawName === rawPhone ? '客' : (rawName[0] || '?'))

    const pmap = PROGRESS_MAP[clue.progressStatus || clue.progress] || {}
    this.setData({
      progressNodes: normalNodes,
      canHunterRevoke,
      canDeleteClue,
      clue: {
        ...clue,
        displayPhone,
        displayName,
        avatarLetter,
        displayTime: formatDate(clue.createdAt),
        displayFeedbackTime: formatDate(clue.feedbackTime),
        progressLabel: pmap.label || '待跟进',
        progressColor: isRevoked ? '#8A8A9D' : (isTerminated ? '#FF4D4F' : (pmap.color || '#BDBDCE')),
        bountyStatusInfo: BOUNTY_STATUS[clue.bountyStatus] || BOUNTY_STATUS[0],
        isTerminated,
        isRevoked
      },
      currentNodeIndex: Math.max(0, currentNodeIndex),
      remainDays,
      isExpired: clue.progress === 'expired' || remainDays <= 0
    })
  },

  onRevokeClue() {
    if (!this.data.canHunterRevoke || !this.clueId) return
    wx.showModal({
      title: '撤销线索',
      content: '撤销后该条不再跟进、赏金不生效；同项目同号码可再次留资（未结算前提下）。确定撤销？',
      confirmText: '确定撤销',
      cancelText: '取消',
      confirmColor: '#FF4D4F',
      success: async res => {
        if (!res.confirm) return
        const ok = await callFunc('clue-revoke', { clueId: this.clueId }, { loadingText: '处理中...' })
        if (ok) {
          wx.showToast({ title: '已撤销', icon: 'success' })
          this.loadClue()
        }
      }
    })
  },

  onDeleteClue() {
    if (!this.data.canDeleteClue || !this.clueId) return
    wx.showModal({
      title: '删除线索',
      content: '删除后无法恢复。确定删除？',
      confirmText: '删除',
      cancelText: '取消',
      confirmColor: '#FF4D4F',
      success: async res => {
        if (!res.confirm) return
        const ok = await callFunc('clue-delete', { clueId: this.clueId }, { loadingText: '删除中...' })
        if (ok) {
          wx.showToast({ title: '已删除', icon: 'success' })
          setTimeout(() => wx.navigateBack(), 500)
        }
      }
    })
  }
})
