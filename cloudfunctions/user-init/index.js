const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

async function getHunterByOpenid(hunterCol, openid, maxTry = 10) {
  for (let n = 0; n < maxTry; n++) {
    try {
      const dr = await hunterCol.doc(openid).get()
      if (dr.data && Object.keys(dr.data).length) return dr.data
    } catch (e) {}
    const r = await hunterCol.where({ _id: openid }).limit(1).get()
    if (r.data && r.data[0]) return r.data[0]
    if (n < maxTry - 1) {
      await new Promise(res => setTimeout(res, 50 * (n + 1)))
    }
  }
  return null
}

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID
  const ev = event || {}
  const hunterCol = db.collection('hunters')

  try {
    if (!openid) {
      return { code: 1, msg: '云开发未获取到用户标识，请重开小程序', data: null }
    }
    if (ev.action === 'cancelAccount') {
      const r = await hunterCol.where({ _id: openid }).get()
      if (r.data && r.data[0]) {
        await hunterCol.where({ _id: openid }).update({
          data: {
            deactivated: true,
            phone: '',
            nickName: '微信用户',
            avatarUrl: '',
            updatedAt: db.serverDate()
          }
        })
      }
      return { code: 0, msg: 'ok', data: { cancelled: true, openid, accountDeactivated: true } }
    }

    let hunter = await getHunterByOpenid(hunterCol, openid, 10)

    if (!hunter) {
      try {
        await hunterCol.doc(openid).set({
          data: {
            openid,
            nickName: (ev && ev.nickName) ? ev.nickName : '微信用户',
            avatarUrl: (ev && ev.avatarUrl) ? ev.avatarUrl : '',
            phone: '',
            deactivated: false,
            createdAt: db.serverDate(),
            updatedAt: db.serverDate()
          }
        })
      } catch (e) {
        console.error('hunter set create:', e && e.errCode, e && e.message)
      }
      hunter = await getHunterByOpenid(hunterCol, openid, 12)
    }

    if (!hunter) {
      return { code: 1, msg: '用户档案创建失败，请稍后重试', data: null }
    }

    if (!hunter.openid) {
      try {
        await hunterCol.where({ _id: openid }).update({
          data: { openid, updatedAt: db.serverDate() }
        })
        hunter = { ...hunter, openid }
      } catch (e) {}
    }

    const hasProfileEvent = !!(
      ev.phoneCode ||
      (ev.nickName && String(ev.nickName).trim()) ||
      (ev.avatarUrl && String(ev.avatarUrl).trim()) ||
      ev.reactivate === true
    )

    if (hunter.deactivated && !hasProfileEvent) {
      return {
        code: 0,
        msg: 'guest',
        data: {
          openid,
          userInfo: { _id: openid, nickName: '', avatarUrl: '', phone: '' },
          isProjector: false,
          projectorId: null,
          accountDeactivated: true
        }
      }
    }

    const updates = {}
    const incomingNick = ev.nickName ? String(ev.nickName).trim() : ''
    if (incomingNick && incomingNick !== '微信用户') {
      updates.nickName = incomingNick
    }
    if (ev.avatarUrl && String(ev.avatarUrl).trim()) {
      updates.avatarUrl = String(ev.avatarUrl).trim()
    }

    if (ev.phoneCode) {
      try {
        const phoneRes = await cloud.openapi.phonenumber.getPhoneNumber({ code: ev.phoneCode })
        const info = (phoneRes && phoneRes.phoneInfo) || {}
        let phoneNumber = info.purePhoneNumber || ''
        if (!phoneNumber && info.phoneNumber) {
          phoneNumber = String(info.phoneNumber).replace(/^\+86/, '').replace(/\D/g, '')
        }
        if (phoneNumber) {
          updates.phone = phoneNumber
        } else {
          return { code: 1, msg: '手机号解析为空，请重试授权', data: null }
        }
      } catch (phoneErr) {
        console.error('phone decrypt failed:', phoneErr)
        return {
          code: 1,
          msg: (phoneErr && phoneErr.message) || '手机号解密失败，请检查云函数 openapi 权限 phonenumber.getPhoneNumber 并重新部署 user-init',
          data: null
        }
      }
    }

    if (hunter.deactivated) {
      const canOpen = ev.reactivate === true || updates.phone || updates.nickName || updates.avatarUrl
      if (canOpen) updates.deactivated = false
    }

    if (Object.keys(updates).length > 0) {
      updates.updatedAt = db.serverDate()
      try {
        await hunterCol.where({ _id: openid }).update({ data: updates })
      } catch (e) {
        await new Promise(res => setTimeout(res, 120))
        await hunterCol.where({ _id: openid }).update({ data: updates })
      }
    }

    const hunterLatestRow = await getHunterByOpenid(hunterCol, openid, 8)
    let userInfoOut = { ...(hunterLatestRow || hunter || {}) }
    if (updates.phone) userInfoOut.phone = updates.phone
    if (updates.nickName) userInfoOut.nickName = updates.nickName
    if (updates.avatarUrl) userInfoOut.avatarUrl = updates.avatarUrl
    if (updates.deactivated === false) userInfoOut.deactivated = false

    const projectorRes = await db.collection('projectors').where({ openid }).get()
    const isProjector = projectorRes.data.length > 0
    const projectorId = isProjector ? projectorRes.data[0]._id : null

    return {
      code: 0,
      msg: '初始化成功',
      data: {
        openid,
        userInfo: userInfoOut || { _id: openid },
        isProjector,
        projectorId
      }
    }
  } catch (err) {
    console.error('user-init error:', err)
    const hint = (err && err.message) ? String(err.message) : ''
    return { code: 1, msg: hint ? `初始化失败：${hint}` : '初始化失败', data: null }
  }
}
