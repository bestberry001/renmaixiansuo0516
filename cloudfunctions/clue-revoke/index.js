const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const TERMINATE_KEYS = ['phone_reject', 'wechat_reject', 'material_reject', 'visit_reject', 'invalid_empty', 'invalid_error']
const BLOCK_PROGRESS = ['signed', 'expired', 'hunter_revoked']

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID
  const { clueId } = event

  if (!clueId) {
    return { code: 1, msg: '缺少线索ID' }
  }

  try {
    const clueRes = await db.collection('clues').doc(clueId).get()
    const clue = clueRes.data
    if (!clue || clue.hunterId !== openid) {
      return { code: 1, msg: '无权操作该线索' }
    }

    if (BLOCK_PROGRESS.includes(clue.progress)) {
      return { code: 1, msg: '当前状态不可撤销' }
    }
    if (TERMINATE_KEYS.includes(clue.progress)) {
      return { code: 1, msg: '已终结的线索不可撤销' }
    }
    if (Number(clue.bountyStatus) >= 1) {
      return { code: 1, msg: '赏金已生效或已结算，不可撤销' }
    }

    await db.collection('clues').doc(clueId).update({
      data: {
        progress: 'hunter_revoked',
        progressStatus: 'hunter_revoked',
        bountyStatus: 0,
        feedback: '达人主动撤销线索',
        feedbackTime: db.serverDate(),
        updatedAt: db.serverDate()
      }
    })

    return { code: 0, msg: '已撤销', data: { clueId } }
  } catch (err) {
    console.error('clue-revoke error:', err)
    return { code: 1, msg: '操作失败', data: err }
  }
}
