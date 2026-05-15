const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const { company, phone, coopType, remark } = event || {}

  if (!company || !phone || !coopType) {
    return { code: 1, msg: '缺少必填字段' }
  }

  try {
    const res = await db.collection('cooperation').add({
      data: {
        company: String(company).trim(),
        phone: String(phone).trim(),
        coopType: String(coopType).trim(),
        remark: String(remark || '').trim(),
        openid: wxContext.OPENID || '',
        status: 'pending',
        createTime: db.serverDate()
      }
    })
    return { code: 0, msg: '提交成功', id: res._id }
  } catch (err) {
    return { code: 1, msg: '提交失败', error: err.message }
  }
}
