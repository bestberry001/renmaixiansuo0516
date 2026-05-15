const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

function settlementProjectIds(s) {
  if (Array.isArray(s.projectIds) && s.projectIds.length) return s.projectIds.filter(Boolean)
  return s.projectId ? [s.projectId] : []
}

exports.main = async (event, context) => {
  try {
    const { settlementId, action, rejectReason, projectorId } = event

    if (!action) {
      return { code: 1, msg: '参数缺失' }
    }

    if (action === 'list') {
      if (!projectorId) return { code: 1, msg: '项目方ID不能为空' }
      const projectsRes = await db.collection('projects').where({ projectorId }).get()
      const myProjectIds = projectsRes.data.map(p => p._id)
      if (myProjectIds.length === 0) return { code: 0, msg: '暂无结算申请', data: { list: [] } }
      const mySet = new Set(myProjectIds)
      const settlementsRes = await db
        .collection('settlements')
        .orderBy('createTime', 'desc')
        .limit(200)
        .get()
      const list = settlementsRes.data.filter(s => {
        const pids = settlementProjectIds(s)
        if (pids.length === 0) return true
        return pids.some(pid => mySet.has(pid))
      })
      return { code: 0, msg: '获取成功', data: { list } }
    }

    if (!settlementId) {
      return { code: 1, msg: '结算ID不能为空' }
    }

    const settlementRes = await db.collection('settlements').doc(settlementId).get()
    const settlement = settlementRes.data

    const projectsRes = await db.collection('projects').where({ projectorId }).get()
    const mySet = new Set(projectsRes.data.map(p => p._id))
    const pids = settlementProjectIds(settlement)
    if (pids.length > 0 && !pids.every(pid => mySet.has(pid))) {
      return { code: 1, msg: '无权限操作' }
    }

    if (action === 'approve') {
      await db.collection('settlements').doc(settlementId).update({
        data: { status: 'approved', updatedAt: db.serverDate() }
      })
      return { code: 0, msg: '审核通过' }
    }

    if (action === 'reject') {
      if (!rejectReason) return { code: 1, msg: '驳回原因不能为空' }
      const amt = Math.floor(Number(settlement.amount || 0))
      const hid = settlement.hunterId
      await db.collection('settlements').doc(settlementId).update({
        data: { status: 'rejected', rejectReason, updatedAt: db.serverDate() }
      })
      if (hid && amt > 0) {
        await db.collection('hunters').doc(hid).update({
          data: {
            bountyPool: _.inc(amt),
            updatedAt: db.serverDate()
          }
        })
      }
      return { code: 0, msg: '已驳回' }
    }

    if (action === 'mark_settled') {
      await db.collection('settlements').doc(settlementId).update({
        data: {
          status: 'settled',
          settledAt: db.serverDate(),
          settleAtMs: Date.now(),
          updatedAt: db.serverDate()
        }
      })
      return { code: 0, msg: '已标记线下结算' }
    }

    return { code: 1, msg: '未知操作' }
  } catch (err) {
    console.error('settlement-audit error:', err)
    return { code: 1, msg: '系统异常', data: err }
  }
}
