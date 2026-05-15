const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const TERMINATE_KEYS = ['phone_reject', 'wechat_reject', 'material_reject', 'visit_reject', 'invalid_empty', 'invalid_error']

exports.main = async (event, context) => {
  try {
    const { clueId, progress, progressStatus, feedback, projectorId } = event

    if (!clueId || !progress) {
      return { code: 1, msg: '必填参数缺失' }
    }

    // Fetch clue and verify projector permission
    const clueRes = await db.collection('clues').doc(clueId).get()
    const clue = clueRes.data

    const projectRes = await db.collection('projects').doc(clue.projectId).get()
    if (projectRes.data.projectorId !== projectorId) {
      return { code: 1, msg: '无权限操作该线索' }
    }

    const updateData = {
      progress,
      feedback: feedback || '',
      feedbackTime: db.serverDate(),
      updatedAt: db.serverDate()
    }

    // Handle terminate status
    if (TERMINATE_KEYS.includes(progress)) {
      updateData.progressStatus = progress
      updateData.progress = progress.split('_')[0] // e.g. phone_reject -> phone (for display grouping)
      updateData.progressStatus = progress
    }

    if (progress === 'signed') {
      updateData.bountyStatus = 1
      const ba = Number(clue.bountyAmount || projectRes.data.bountyBase || 0)
      updateData.bountyRemain = ba
    }

    // Bounty zero on expired or invalid
    if (progress === 'expired' || progress === 'invalid_empty' || progress === 'invalid_error') {
      updateData.bountyStatus = 0
    }

    if (progressStatus) updateData.progressStatus = progressStatus

    await db.collection('clues').doc(clueId).update({ data: updateData })

    if (progress === 'signed') {
      const ba = Number(clue.bountyAmount || projectRes.data.bountyBase || 0)
      const hid = clue.hunterId
      if (hid && ba > 0) {
        const hr = await db.collection('hunters').doc(hid).get()
        let hunter = hr.data
        if (Array.isArray(hunter)) hunter = hunter[0]
        hunter = hunter || {}
        if (hunter.bountyPoolInited === true) {
          try {
            await db.collection('hunters').doc(hid).update({
              data: {
                bountyPool: _.inc(ba),
                bountyTotalEarned: _.inc(ba),
                updatedAt: db.serverDate()
              }
            })
          } catch (e) {}
        }
      }
    }

    return { code: 0, msg: '进度更新成功', data: { clueId, progress } }
  } catch (err) {
    console.error('clue-update error:', err)
    return { code: 1, msg: '系统异常，请重试', data: err }
  }
}
