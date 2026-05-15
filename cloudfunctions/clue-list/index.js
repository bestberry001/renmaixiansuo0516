const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID

  try {
    const {
      hunterId,
      projectId,
      progress,
      clueId,
      page = 1,
      pageSize = 20,
      mode = 'hunter' // hunter | projector
    } = event

    // Single clue lookup by ID (server-side, bypasses client security rule)
    if (clueId) {
      const clueRes = await db.collection('clues').doc(clueId).get()
      if (!clueRes.data || clueRes.data.hunterId !== openid) {
        return { code: 1, msg: '无权查看该线索' }
      }
      return { code: 0, msg: '获取成功', data: { single: clueRes.data } }
    }

    const skip = (page - 1) * pageSize
    const where = {}

    if (mode === 'hunter') {
      where.hunterId = hunterId || openid
      if (projectId) where.projectId = projectId
    }
    if (mode === 'projector') {
      if (projectId) where.projectId = projectId
    }
    if (progress && progress !== 'all') {
      where.progress = progress
    }

    const query = db.collection('clues').where(where)
    const [countRes, listRes] = await Promise.all([
      query.count(),
      query.orderBy('createdAt', 'desc').skip(skip).limit(pageSize).get()
    ])

    return {
      code: 0,
      msg: '获取成功',
      data: {
        list: listRes.data,
        total: countRes.total,
        hasMore: skip + listRes.data.length < countRes.total
      }
    }
  } catch (err) {
    console.error('clue-list error:', err)
    return { code: 1, msg: '获取失败', data: err }
  }
}
