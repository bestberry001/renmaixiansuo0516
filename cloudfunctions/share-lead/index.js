const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const RELEASE_PROGRESS = [
  'signed',
  'expired',
  'invalid_empty',
  'invalid_error',
  'phone_reject',
  'wechat_reject',
  'material_reject',
  'visit_reject',
  'hunter_revoked'
]

const phoneReg = /^1[3-9]\d{9}$/
const DUP_PHONE_MSG = '此号码已经提交过，请更换手机'

async function ensureHunter(openid, phone, displayName, avatarUrl) {
  const hunterCol = db.collection('hunters')
  const nickName = (displayName && String(displayName).trim()) || '微信用户'
  const av = (avatarUrl && String(avatarUrl).trim()) || ''
  let existed = null
  try {
    const dr = await hunterCol.doc(openid).get()
    if (dr.data && Object.keys(dr.data).length) existed = dr.data
  } catch (e) {}
  if (!existed) {
    await hunterCol.doc(openid).set({
      data: {
        openid,
        nickName,
        avatarUrl: av,
        phone,
        deactivated: false,
        createdAt: db.serverDate(),
        updatedAt: db.serverDate()
      }
    })
  } else {
    const u = { phone, openid, updatedAt: db.serverDate() }
    if (nickName && nickName !== '微信用户') u.nickName = nickName
    if (av) u.avatarUrl = av
    await hunterCol.where({ _id: openid }).update({ data: u })
  }
  try {
    const dr = await hunterCol.doc(openid).get()
    if (dr.data && Object.keys(dr.data).length) return dr.data
  } catch (e) {}
  return { _id: openid, openid, nickName, avatarUrl: av, phone }
}

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID
  const ev = event || {}

  try {
    if (!openid) {
      return { code: 1, msg: '未获取到用户标识，请重开小程序' }
    }

    const projectId = ev.projectId != null ? String(ev.projectId).trim() : ''
    const hunterId = ev.hunterId != null ? String(ev.hunterId).trim() : ''
    const phoneCode = ev.phoneCode ? String(ev.phoneCode) : ''
    let customerPhone = ev.customerPhone != null ? String(ev.customerPhone).trim() : ''

    if (!projectId || !hunterId) {
      return { code: 1, msg: '分享参数缺失，请从好友分享卡片重新进入' }
    }

    if (phoneCode) {
      try {
        const phoneRes = await cloud.openapi.phonenumber.getPhoneNumber({ code: phoneCode })
        const info = (phoneRes && phoneRes.phoneInfo) || {}
        let pn = info.purePhoneNumber || ''
        if (!pn && info.phoneNumber) {
          pn = String(info.phoneNumber).replace(/^\+86/, '').replace(/\D/g, '')
        }
        customerPhone = pn || ''
      } catch (e) {
        console.error('share-lead openapi', e)
        return { code: 1, msg: '手机号授权失败，请重试' }
      }
    }

    if (!customerPhone || !phoneReg.test(customerPhone)) {
      return { code: 1, msg: '请提供有效手机号' }
    }

    const customerName =
      (ev.customerName && String(ev.customerName).trim()) ||
      (ev.nickName && String(ev.nickName).trim()) ||
      '微信用户'
    const nickOpt = ev.nickName != null ? String(ev.nickName).trim() : ''
    const avatarOpt = ev.avatarUrl != null ? String(ev.avatarUrl).trim() : ''

    const projectRes = await db.collection('projects').doc(projectId).get().catch(() => null)
    const pStatus = projectRes && projectRes.data && projectRes.data.status
    if (!projectRes || (pStatus !== 'active' && pStatus !== 1)) {
      return { code: 1, msg: '项目不存在或已下架' }
    }

    const blockingRes = await db.collection('clues').where({
      projectId,
      customerPhone,
      bountyStatus: _.neq(2),
      progress: _.nin(RELEASE_PROGRESS)
    }).count()

    if (blockingRes.total > 0) {
      return { code: 1, msg: DUP_PHONE_MSG }
    }

    const hunterRow = await ensureHunter(
      openid,
      customerPhone,
      nickOpt || customerName,
      avatarOpt
    )

    const userInfo = {
      _id: openid,
      openid,
      nickName: hunterRow.nickName || customerName,
      avatarUrl: hunterRow.avatarUrl || '',
      phone: customerPhone
    }

    const addRes = await db.collection('clues').add({
      data: {
        projectId,
        projectName: projectRes.data.name,
        hunterId,
        customerName,
        customerPhone,
        customerRemark: '',
        sourceType: 2,
        progress: 'pending',
        progressStatus: '',
        feedback: '',
        feedbackTime: null,
        bountyAmount: projectRes.data.bountyBase || 0,
        bountyStatus: 0,
        validDays: projectRes.data.validDays || 30,
        createdAt: db.serverDate(),
        updatedAt: db.serverDate()
      }
    })

    return {
      code: 0,
      msg: 'ok',
      data: {
        clueId: addRes._id,
        phone: customerPhone,
        openid,
        userInfo
      }
    }
  } catch (err) {
    console.error('share-lead error', err)
    return { code: 1, msg: '提交失败，请重试' }
  }
}
