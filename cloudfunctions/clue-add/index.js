const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const DUP_PHONE_MSG = '此号码已经提交过，请更换手机'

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

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const callerOpenid = wxContext.OPENID

  try {
    const { projectId, customerName, customerRemark, sourceType = 1, hunterId, phoneCode } = event
    let { customerPhone } = event

    // sourceType=2: customer self-submit via share page, decrypt phone from code
    if (sourceType === 2 && phoneCode) {
      try {
        const phoneRes = await cloud.openapi.phonenumber.getPhoneNumber({ code: phoneCode })
        const info = (phoneRes && phoneRes.phoneInfo) || {}
        customerPhone = info.purePhoneNumber || String(info.phoneNumber || '').replace(/^\+86/, '').replace(/\D/g, '')
        if (!customerPhone) {
          return { code: 1, msg: '手机号授权失败，请重试' }
        }
      } catch (phoneErr) {
        console.error('getPhoneNumber error:', phoneErr)
        return { code: 1, msg: '获取手机号失败，请重试' }
      }
    }

    if (!projectId || !customerName || !customerPhone) {
      return { code: 1, msg: '必填参数缺失' }
    }

    // Phone format check
    const phoneReg = /^1[3-9]\d{9}$/
    if (!phoneReg.test(customerPhone)) {
      return { code: 1, msg: '手机号格式错误' }
    }

    let actualHunterId
    if (sourceType === 2) {
      const hid = hunterId != null ? String(hunterId).trim() : ''
      if (!hid) {
        return { code: 1, msg: '分享链无效：缺少推荐人，请从好友分享卡片重新进入' }
      }
      actualHunterId = hid
    } else {
      const hid = hunterId != null ? String(hunterId).trim() : ''
      actualHunterId = hid || callerOpenid
    }

    // Project exists and is active
    const projectRes = await db.collection('projects').doc(projectId).get().catch(() => null)
    const pStatus = projectRes && projectRes.data && projectRes.data.status
    // Accept both 'active' (string) and 1 (legacy number) as active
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

    const addRes = await db.collection('clues').add({
      data: {
        projectId,
        projectName: projectRes.data.name,
        hunterId: actualHunterId,
        customerName,
        customerPhone,
        customerRemark: customerRemark || '',
        sourceType,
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

    return { code: 0, msg: '线索提交成功', data: { clueId: addRes._id } }
  } catch (err) {
    console.error('clue-add error:', err)
    return { code: 1, msg: '系统异常，请重试', data: err }
  }
}
