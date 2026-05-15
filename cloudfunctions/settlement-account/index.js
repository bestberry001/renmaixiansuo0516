const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const phoneReg = /^1[3-9]\d{9}$/

exports.main = async (event, context) => {
  const openid = cloud.getWXContext().OPENID
  const ev = event || {}
  const action = ev.action === 'save' ? 'save' : 'get'

  try {
    if (!openid) {
      return { code: 1, msg: '未登录' }
    }

    const hunterCol = db.collection('hunters')

    if (action === 'get') {
      let row = null
      try {
        const r = await hunterCol.doc(openid).get()
        if (r.data && Object.keys(r.data).length) row = r.data
      } catch (e) {}
      return {
        code: 0,
        msg: 'ok',
        data: {
          realName: (row && row.settlementRealName) || '',
          settlementPhone: (row && row.settlementPhone) || '',
          wxPayQrFileId: (row && row.wxPayQrFileId) || '',
          alipayQrFileId: (row && row.alipayQrFileId) || ''
        }
      }
    }

    const realName = ev.realName != null ? String(ev.realName).trim() : ''
    const settlementPhone = ev.settlementPhone != null ? String(ev.settlementPhone).trim() : ''
    const wxPayQrFileId = ev.wxPayQrFileId != null ? String(ev.wxPayQrFileId).trim() : ''
    const alipayQrFileId = ev.alipayQrFileId != null ? String(ev.alipayQrFileId).trim() : ''

    if (!realName) {
      return { code: 1, msg: '请填写收款实名' }
    }
    if (!settlementPhone || !phoneReg.test(settlementPhone)) {
      return { code: 1, msg: '请填写正确的11位收款手机号' }
    }
    if (!wxPayQrFileId && !alipayQrFileId) {
      return { code: 1, msg: '请至少上传微信或支付宝收款码之一' }
    }

    let exists = false
    try {
      const r = await hunterCol.doc(openid).get()
      exists = !!(r.data && Object.keys(r.data).length)
    } catch (e) {}

    const payload = {
      settlementRealName: realName,
      settlementPhone,
      wxPayQrFileId: wxPayQrFileId || '',
      alipayQrFileId: alipayQrFileId || '',
      settlementAccountUpdatedAt: db.serverDate()
    }

    if (exists) {
      await hunterCol.doc(openid).update({ data: payload })
    } else {
      await hunterCol.doc(openid).set({
        data: {
          openid,
          nickName: '微信用户',
          avatarUrl: '',
          phone: '',
          deactivated: false,
          createdAt: db.serverDate(),
          updatedAt: db.serverDate(),
          ...payload
        }
      })
    }

    return { code: 0, msg: '保存成功', data: { saved: true } }
  } catch (err) {
    console.error('settlement-account', err)
    return { code: 1, msg: '保存失败，请重试' }
  }
}
