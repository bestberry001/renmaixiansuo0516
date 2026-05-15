const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  try {
    const { projectId } = event
    if (!projectId) return { code: 1, msg: '项目ID不能为空' }

    const res = await db.collection('projects').doc(projectId).get()
    const raw = res.data

    // Query clue count for social proof badge
    let clueCount = raw.clueCount || 0
    try {
      const countRes = await db.collection('clues').where({ projectId }).count()
      clueCount = countRes.total
    } catch (e) { /* non-critical */ }

    const data = {
      ...raw,
      bounty: raw.bountyBase || 0,
      desc: raw.description || '',
      type: raw.type || (raw.tags && raw.tags.length > 0 ? raw.tags[0] : '项目'),
      content: raw.content || { images: [], video: '', text: '' },
      clueCount
    }
    return { code: 0, msg: '获取成功', data }
  } catch (err) {
    console.error('project-detail error:', err)
    return { code: 1, msg: '项目不存在', data: err }
  }
}
