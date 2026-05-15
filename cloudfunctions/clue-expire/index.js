const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

/**
 * Scheduled function: run daily at 02:00 to expire clues older than validDays
 * Trigger config: 0 0 2 * * * *
 */
exports.main = async (event, context) => {
  try {
    // Get all active (non-signed, non-expired) clues
    const cluesRes = await db.collection('clues').where({
      progress: _.nin(['signed', 'expired', 'hunter_revoked']),
      bountyStatus: 0
    }).limit(500).get()

    const now = Date.now()
    let expiredCount = 0

    for (const clue of cluesRes.data) {
      const createTime = clue.createdAt ? new Date(clue.createdAt).getTime() : 0
      const validDays = clue.validDays || 30
      const expireAt = createTime + validDays * 24 * 60 * 60 * 1000

      if (createTime > 0 && now > expireAt) {
        await db.collection('clues').doc(clue._id).update({
          data: {
            progress: 'expired',
            bountyStatus: 0,
            updatedAt: db.serverDate()
          }
        })
        expiredCount++
      }
    }

    console.log(`clue-expire: processed ${cluesRes.data.length}, expired ${expiredCount}`)
    return { code: 0, msg: `处理完成，过期${expiredCount}条线索` }
  } catch (err) {
    console.error('clue-expire error:', err)
    return { code: 1, msg: '执行失败', data: err }
  }
}
