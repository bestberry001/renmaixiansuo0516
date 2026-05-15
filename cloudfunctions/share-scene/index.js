const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const genToken = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let s = ''
  for (let i = 0; i < 12; i++) s += chars[Math.floor(Math.random() * chars.length)]
  return s
}

exports.main = async event => {
  const { action } = event || {}
  try {
    if (action === 'resolve') {
      const token = String(event.token || '').trim()
      if (!token || token.length > 32) return { code: 1, msg: '参数无效' }
      const res = await db
        .collection('share_scenes')
        .where({ token })
        .limit(1)
        .get()
      const row = res.data[0]
      if (!row) return { code: 1, msg: '二维码无效或已过期' }
      return {
        code: 0,
        data: {
          projectId: row.projectId,
          hunterId: row.hunterId,
          showBounty: !!row.showBounty,
          needPhone: !!row.needPhone,
          referrerName: row.referrerName || ''
        }
      }
    }

    if (action !== 'create') return { code: 1, msg: '未知操作' }

    const wxContext = cloud.getWXContext()
    const OPENID = wxContext.OPENID
    if (!OPENID) return { code: 1, msg: '请先登录' }

    const projectId = String(event.projectId || '').trim()
    if (!projectId) return { code: 1, msg: '项目ID不能为空' }

    const showBounty = !!event.showBounty
    const needPhone = !!event.needPhone
    const referrerName = String(event.referrerName || '').slice(0, 48)

    const token = genToken()
    await db.collection('share_scenes').add({
      data: {
        token,
        projectId,
        hunterId: OPENID,
        showBounty,
        needPhone,
        referrerName,
        createTime: db.serverDate()
      }
    })

    const wxacode = cloud.openapi && cloud.openapi.wxacode
    if (!wxacode || typeof wxacode.getUnlimited !== 'function') {
      return { code: 1, msg: '码服务不可用' }
    }

    const resp = await wxacode.getUnlimited({
      scene: token,
      page: 'packageA/pages/share/index',
      width: 430,
      checkPath: false,
      envVersion: 'release'
    })

    const buf =
      (resp && resp.buffer) ||
      (resp && resp.data && resp.data.buffer)
    if (!buf || Buffer.byteLength(buf) < 80) {
      console.error('wxacode', resp && resp.errMsg, resp && resp.errCode)
      return { code: 1, msg: (resp && resp.errMsg) || '菊花码生成失败，请检查小程序码权限与页面路径' }
    }

    const up = await cloud.uploadFile({
      cloudPath: `wxacode/scene_${token}_${Date.now()}.png`,
      fileContent: buf
    })

    const sharePath = `packageA/pages/share/index?projectId=${encodeURIComponent(projectId)}&hunterId=${encodeURIComponent(OPENID)}&showBounty=${showBounty ? 1 : 0}&needPhone=${needPhone ? 1 : 0}&referrerName=${encodeURIComponent(referrerName)}`

    return {
      code: 0,
      data: {
        fileID: up.fileID,
        token,
        sharePath
      }
    }
  } catch (err) {
    console.error('share-scene', err)
    return { code: 1, msg: err.message || '服务异常' }
  }
}
