const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  try {
    const { keyword = '', page = 1, pageSize = 20 } = event
    const skip = (page - 1) * pageSize

    // Query both string 'active' and legacy numeric 1 for backward compatibility
    const baseCondition = { status: db.command.in(['active', 1]) }
    if (keyword) {
      baseCondition.name = db.RegExp({ regexp: keyword, options: 'i' })
    }

    const query = db.collection('projects').where(baseCondition)

    const [countRes, listRes] = await Promise.all([
      query.count(),
      query.orderBy('createdAt', 'desc').skip(skip).limit(pageSize).get()
    ])

    // Batch query clue counts per project for social proof
    const projectIds = listRes.data.map(p => p._id)
    let clueCountMap = {}
    if (projectIds.length > 0) {
      try {
        const clueCountRes = await db.collection('clues').aggregate()
          .match({ projectId: db.command.in(projectIds) })
          .group({ _id: '$projectId', count: db.command.aggregate.sum(1) })
          .end()
        clueCountRes.list.forEach(c => { clueCountMap[c._id] = c.count })
      } catch (e) {
        // Non-critical, skip if aggregation fails
      }
    }

    const list = listRes.data.map(item => ({
      ...item,
      desc: item.description || '',
      type: item.type || (item.tags && item.tags.length > 0 ? item.tags[0] : '项目'),
      bounty: item.bountyBase || 0,
      clueCount: clueCountMap[item._id] || item.clueCount || 0
    }))

    return {
      code: 0,
      msg: '获取成功',
      data: {
        list,
        total: countRes.total,
        page,
        pageSize,
        hasMore: skip + listRes.data.length < countRes.total
      }
    }
  } catch (err) {
    console.error('project-list error:', err)
    return { code: 1, msg: '获取失败', data: err }
  }
}
