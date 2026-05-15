const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const openid = cloud.getWXContext().OPENID
  const { clueId } = event || {}

  if (!clueId) {
    return { code: 1, msg: '缺少线索ID' }
  }

  try {
    const clueRes = await db.collection('clues').doc(clueId).get()
    const clue = clueRes.data
    if (!clue || clue.hunterId !== openid) {
      return { code: 1, msg: '无权操作该线索' }
    }
    if (clue.progress !== 'hunter_revoked') {
      return { code: 1, msg: '仅已撤销的线索可删除' }
    }

    await db.collection('clues').doc(clueId).remove()
    return { code: 0, msg: '已删除' }
  } catch (err) {
    console.error('clue-delete error:', err)
    return { code: 1, msg: '操作失败' }
  }
}
