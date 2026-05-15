const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const MAX_WITHDRAW_CAP = 2000

function clueTime(d) {
  if (!d) return 0
  if (typeof d === 'object' && d.$date != null) return Number(d.$date)
  if (typeof d === 'object' && d._seconds != null) return d._seconds * 1000
  const t = new Date(d).getTime()
  return isNaN(t) ? 0 : t
}

function clueBountyAmt(c) {
  return Number(c.bountyAmount || 0)
}

function clueEffectiveRemain(c) {
  if (Number(c.bountyStatus) === 2) return 0
  const base = Number(c.bountyAmount || 0)
  if (c.bountyRemain != null && c.bountyRemain !== '') {
    const r = Number(c.bountyRemain)
    return Math.max(0, Math.min(r, base))
  }
  return Math.max(0, base)
}

async function ensureHunterBountyBootstrap(hunterId) {
  const hunterCol = db.collection('hunters')
  const hRes = await hunterCol.doc(hunterId).get()
  let h = hRes.data
  if (Array.isArray(h)) h = h[0]
  h = h || {}
  if (h.bountyPoolInited === true) return

  const cluesRes = await db.collection('clues').where({ hunterId, progress: 'signed' }).get()
  const settlementsRes = await db.collection('settlements').where({ hunterId }).get()

  const bountyTotalEarned = cluesRes.data.reduce((s, c) => s + Number(c.bountyAmount || 0), 0)
  const poolClue = cluesRes.data.reduce((s, c) => s + clueEffectiveRemain(c), 0)
  const pendingAmt = settlementsRes.data
    .filter(x => x.status === 'pending' || x.status === 'approved')
    .reduce((s, x) => s + Number(x.amount || 0), 0)
  const pool = Math.max(0, poolClue - pendingAmt)

  try {
    await hunterCol.doc(hunterId).update({
      data: {
        bountyPool: pool,
        bountyTotalEarned,
        bountyPoolInited: true,
        updatedAt: db.serverDate()
      }
    })
  } catch (e) {
    await hunterCol.doc(hunterId).set({
      data: {
        bountyPool: pool,
        bountyTotalEarned,
        bountyPoolInited: true,
        updatedAt: db.serverDate()
      }
    })
  }
}

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID

  try {
    const hunterId = event.hunterId || openid

    const cluesRes = await db
      .collection('clues')
      .where({
        hunterId,
        progress: 'signed'
      })
      .get()

    const settlementsRes = await db.collection('settlements').where({ hunterId }).get()

    await ensureHunterBountyBootstrap(hunterId)
    const hRes = await db.collection('hunters').doc(hunterId).get()
    let hunter = hRes.data
    if (Array.isArray(hunter)) hunter = hunter[0]
    hunter = hunter || {}

    const totalAvailable = Math.max(0, Number(hunter.bountyPool) || 0)
    const totalEarnedFromHunter = Number(hunter.bountyTotalEarned) || 0
    const totalEarnedFromClues = cluesRes.data.reduce((s, c) => s + clueBountyAmt(c), 0)
    const totalEarned =
      hunter.bountyPoolInited === true
        ? Math.max(totalEarnedFromHunter, totalEarnedFromClues)
        : totalEarnedFromClues

    const globalPendingAmount = settlementsRes.data
      .filter(s => s.status === 'pending' || s.status === 'approved')
      .reduce((s, x) => s + (x.amount || 0), 0)
    const globalSettledAmount = settlementsRes.data
      .filter(s => s.status === 'settled')
      .reduce((s, x) => s + (x.amount || 0), 0)

    const projectMap = {}
    cluesRes.data.forEach(clue => {
      const pid = clue.projectId || '_'
      if (!projectMap[pid]) {
        projectMap[pid] = {
          projectId: clue.projectId || '',
          projectName: clue.projectName || '',
          bountyPerClue: clue.bountyAmount || 0,
          poolClues: []
        }
      }
      const p = projectMap[pid]
      if (Number(clue.bountyStatus) !== 2 && clueEffectiveRemain(clue) > 0) {
        p.poolClues.push(clue)
      }
    })

    const summaryList = Object.values(projectMap).map(p => {
      p.poolClues.sort((a, b) => clueTime(a.createdAt) - clueTime(b.createdAt))
      const signedCount = cluesRes.data.filter(c => (c.projectId || '_') === (p.projectId || '_')).length
      const totalEarnedProj = cluesRes.data
        .filter(c => (c.projectId || '_') === (p.projectId || '_'))
        .reduce((s, c) => s + clueBountyAmt(c), 0)
      const settledAmount = cluesRes.data
        .filter(c => (c.projectId || '_') === (p.projectId || '_') && Number(c.bountyStatus) === 2)
        .reduce((s, c) => s + clueBountyAmt(c), 0)
      return {
        projectId: p.projectId,
        projectName: p.projectName,
        bountyPerClue: p.poolClues[0] ? p.poolClues[0].bountyAmount || p.bountyPerClue : p.bountyPerClue,
        signedCount,
        totalEarned: totalEarnedProj,
        settledAmount,
        pendingAmount: 0,
        availableToSettle: 0,
        maxWithdrawInput: totalAvailable
      }
    })

    const earnedGlobal = summaryList.reduce((s, p) => s + p.totalEarned, 0)
    let rest = totalAvailable
    summaryList.forEach((p, i) => {
      if (summaryList.length === 1) {
        p.availableToSettle = totalAvailable
        return
      }
      if (i === summaryList.length - 1) {
        p.availableToSettle = Math.max(0, rest)
      } else if (earnedGlobal > 0) {
        const share = Math.floor((totalAvailable * p.totalEarned) / earnedGlobal)
        p.availableToSettle = share
        rest -= share
      } else {
        p.availableToSettle = 0
      }
    })

    const globalMaxWithdrawInput = Math.min(totalAvailable, MAX_WITHDRAW_CAP)

    const transactionList = cluesRes.data
      .filter(c => clueBountyAmt(c) > 0 || Number(c.bountyStatus) === 2)
      .map(c => {
        const st = Number(c.bountyStatus)
        const amt = clueBountyAmt(c)
        return {
          clueId: c._id,
          projectId: c.projectId,
          projectName: c.projectName || '',
          customerName: c.customerName || '',
          bountyAmount: amt,
          bountyRemain: amt,
          frozenAmount: 0,
          availableAmount: 0,
          bountyStatus: st || 1,
          signedAt: c.updatedAt || c.createdAt || null
        }
      })
      .sort((a, b) => clueTime(b.signedAt) - clueTime(a.signedAt))

    const STATUS_LABEL = {
      pending: '待审核',
      approved: '审核通过',
      rejected: '已驳回',
      settled: '已打款'
    }
    const payLabel = pt =>
      pt === 'wechat' ? '微信' : pt === 'alipay' ? '支付宝' : pt === 'bank' ? '银行卡' : ''
    const settlementList = settlementsRes.data
      .map(s => ({
        _id: s._id,
        projectId: s.projectId,
        projectIds: s.projectIds || (s.projectId ? [s.projectId] : []),
        projectName: s.projectName || '',
        amount: s.amount || 0,
        payType: s.payType || '',
        payTypeLabel: payLabel(s.payType),
        clueCount: Array.isArray(s.clueAllocations)
          ? s.clueAllocations.length
          : s.clueCount || 0,
        status: s.status || 'pending',
        statusLabel: STATUS_LABEL[s.status] || '待审核',
        rejectReason: s.rejectReason || '',
        createTime: s.createTime,
        settleTime: s.settleTime || s.settledAt || null
      }))
      .sort((a, b) => clueTime(b.createTime) - clueTime(a.createTime))

    const totalSettled = globalSettledAmount
    const totalPending = globalPendingAmount
    const totalUnpaid = Math.max(0, totalEarned - totalSettled)

    return {
      code: 0,
      msg: '获取成功',
      data: {
        summaryList,
        transactionList,
        settlementList,
        totalEarned,
        totalSettled,
        totalPending,
        totalAvailable,
        totalUnpaid,
        globalMaxWithdrawInput,
        maxWithdrawCap: MAX_WITHDRAW_CAP,
        hasGlobalPending: globalPendingAmount > 0
      }
    }
  } catch (err) {
    console.error('bounty-summary error:', err)
    return { code: 1, msg: '获取失败', data: err }
  }
}
