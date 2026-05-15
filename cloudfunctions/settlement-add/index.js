const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const MIN_SETTLEMENT_YUAN = 80
const MAX_WITHDRAW_YUAN = 2000

function clueEffectiveRemain(c) {
  if (Number(c.bountyStatus) === 2) return 0
  const base = Number(c.bountyAmount || 0)
  if (c.bountyRemain != null && c.bountyRemain !== '') {
    const r = Number(c.bountyRemain)
    return Math.max(0, Math.min(r, base))
  }
  return Math.max(0, base)
}

async function ensureHunterBountyBootstrap(hunterId) {
  const hunterCol = db.collection('hunters')
  const hRes = await hunterCol.doc(hunterId).get()
  let h = hRes.data
  if (Array.isArray(h)) h = h[0]
  h = h || {}
  if (h.bountyPoolInited === true) return

  const cluesRes = await db.collection('clues').where({ hunterId, progress: 'signed' }).get()
  const settlementsRes = await db.collection('settlements').where({ hunterId }).get()

  const bountyTotalEarned = cluesRes.data.reduce((s, c) => s + Number(c.bountyAmount || 0), 0)
  const poolClue = cluesRes.data.reduce((s, c) => s + clueEffectiveRemain(c), 0)
  const pendingAmt = settlementsRes.data
    .filter(x => x.status === 'pending' || x.status === 'approved')
    .reduce((s, x) => s + Number(x.amount || 0), 0)
  const pool = Math.max(0, poolClue - pendingAmt)

  try {
    await hunterCol.doc(hunterId).update({
      data: {
        bountyPool: pool,
        bountyTotalEarned,
        bountyPoolInited: true,
        updatedAt: db.serverDate()
      }
    })
  } catch (e) {
    await hunterCol.doc(hunterId).set({
      data: {
        bountyPool: pool,
        bountyTotalEarned,
        bountyPoolInited: true,
        updatedAt: db.serverDate()
      }
    })
  }
}

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID

  try {
    const {
      remark,
      payType,
      wechatQrUrl,
      alipayQrUrl,
      bankName,
      bankCard,
      bankHolder,
      withdrawAmount: withdrawRaw
    } = event
    const hunterId = openid

    if (!payType) return { code: 1, msg: '请选择收款方式' }
    if (payType === 'wechat' && !wechatQrUrl) return { code: 1, msg: '请上传微信收款码' }
    if (payType === 'alipay' && !alipayQrUrl) return { code: 1, msg: '请上传支付宝收款码' }
    if (payType === 'bank' && (!bankName || !bankCard || !bankHolder)) {
      return { code: 1, msg: '请完整填写银行卡信息' }
    }

    const inflight = await db
      .collection('settlements')
      .where({
        hunterId,
        status: _.in(['pending', 'approved'])
      })
      .get()
    if (inflight.data.length > 0) {
      return { code: 1, msg: '尚有审核中或待打款的结算申请，完成后再申请' }
    }

    await ensureHunterBountyBootstrap(hunterId)
    const hRes = await db.collection('hunters').doc(hunterId).get()
    let hunter = hRes.data
    if (Array.isArray(hunter)) hunter = hunter[0]
    hunter = hunter || {}
    const pool = Math.max(0, Number(hunter.bountyPool) || 0)

    const w = Math.floor(Number(withdrawRaw))
    if (!Number.isFinite(w)) {
      return { code: 1, msg: '请输入本次提现金额' }
    }
    if (w > MAX_WITHDRAW_YUAN) {
      return { code: 1, msg: `单笔最高¥${MAX_WITHDRAW_YUAN}` }
    }
    if (w < MIN_SETTLEMENT_YUAN || w > pool) {
      return { code: 1, msg: `提现金额需在${MIN_SETTLEMENT_YUAN}~${Math.min(pool, MAX_WITHDRAW_YUAN)}元` }
    }

    await db
      .collection('hunters')
      .doc(hunterId)
      .update({
        data: {
          bountyPool: _.inc(-w),
          updatedAt: db.serverDate()
        }
      })

    const payInfo = { payType }
    if (payType === 'wechat') {
      payInfo.wechatQrUrl = wechatQrUrl
    } else if (payType === 'alipay') {
      payInfo.alipayQrUrl = alipayQrUrl
    } else {
      payInfo.bankName = bankName
      payInfo.bankCard = bankCard
      payInfo.bankHolder = bankHolder
    }

    let res
    try {
      res = await db.collection('settlements').add({
        data: {
          projectId: '',
          projectIds: [],
          projectName: '赏金池提现',
          projectNames: [],
          hunterId,
          amount: w,
          withdrawInput: w,
          clueAllocations: [],
          clueIds: [],
          clueCount: 0,
          remark: remark || '',
          status: 'pending',
          rejectReason: '',
          settledAt: null,
          createTime: db.serverDate(),
          submitAt: Date.now(),
          updateTime: db.serverDate(),
          ...payInfo
        }
      })
    } catch (addErr) {
      await db
        .collection('hunters')
        .doc(hunterId)
        .update({
          data: {
            bountyPool: _.inc(w),
            updatedAt: db.serverDate()
          }
        })
      throw addErr
    }

    return {
      code: 0,
      msg: '结算申请提交成功',
      data: { settlementId: res._id, amount: w, clueCount: 0 }
    }
  } catch (err) {
    console.error('settlement-add error:', err)
    return { code: 1, msg: '系统异常，请重试', data: err }
  }
}
