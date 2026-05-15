/** Cloud environment ID */
const ENV_ID = 'xiansuobao-7gz68w1qba1adda0'

/** 企业微信「我的企业」-「企业信息」中的企业ID（ww 开头），用于 wx.openCustomerServiceChat */
const WECOM_CORP_ID = 'wwa98fe1555762a66e'

/** 微信客服接待链接（与企微后台客服账号一致，勿改参数） */
const WECOM_WX_KF_URL = 'https://work.weixin.qq.com/kfid/kfcb6c13e78afdb834f'

/** Clue progress nodes in order */
const PROGRESS_NODES = [
  { key: 'pending', label: '待跟进', icon: '⏳', color: '#BDBDCE' },
  { key: 'phone', label: '电话沟通中', icon: '📞', color: '#FF9500' },
  { key: 'wechat', label: '已加微信', icon: '💬', color: '#FF6B35' },
  { key: 'material', label: '已发资料', icon: '📄', color: '#9B59B6' },
  { key: 'visit', label: '已邀约考察', icon: '🤝', color: '#3498DB' },
  { key: 'signed', label: '已签约·赏金生效', icon: '✅', color: '#00C48C' },
  { key: 'expired', label: '线索过期', icon: '⌛', color: '#FF4D4F' }
]

/** Clue terminate nodes */
const PROGRESS_TERMINATE = [
  { key: 'phone_reject', label: '电话沟通中·无意向', color: '#FF9500' },
  { key: 'wechat_reject', label: '已加微信·无意向', color: '#FF6B35' },
  { key: 'material_reject', label: '已发资料·无意向', color: '#9B59B6' },
  { key: 'visit_reject', label: '已邀约考察·无意向', color: '#3498DB' },
  { key: 'invalid_empty', label: '空号/无法接通·无效线索', color: '#FF4D4F' },
  { key: 'invalid_error', label: '信息错误·无效线索', color: '#FF4D4F' }
]

/** All progress options for projector update */
const PROGRESS_ALL_OPTIONS = [
  { key: 'pending', label: '待跟进', type: 'normal' },
  { key: 'phone', label: '电话沟通中', type: 'normal' },
  { key: 'wechat', label: '已加微信', type: 'normal' },
  { key: 'material', label: '已发资料', type: 'normal' },
  { key: 'visit', label: '已邀约考察', type: 'normal' },
  { key: 'signed', label: '已签约·赏金生效', type: 'normal' },
  { key: 'phone_reject', label: '电话沟通中·无意向', type: 'terminate' },
  { key: 'wechat_reject', label: '已加微信·无意向', type: 'terminate' },
  { key: 'material_reject', label: '已发资料·无意向', type: 'terminate' },
  { key: 'visit_reject', label: '已邀约考察·无意向', type: 'terminate' },
  { key: 'invalid_empty', label: '空号/无法接通·无效线索', type: 'terminate' },
  { key: 'invalid_error', label: '信息错误·无效线索', type: 'terminate' }
]

/** Feedback templates */
const FEEDBACK_TEMPLATES = [
  {
    key: 'no_intention',
    label: '无意向',
    text: '您好，您推荐的【客户姓名】，我们已电话/微信联系，对方明确表示无意向，特此告知，您可根据情况再次跟进。'
  },
  {
    key: 'invalid',
    label: '无效线索',
    text: '您好，您推荐的【客户姓名】，电话为空号/信息错误，该线索无效，请勿重复提交。'
  },
  {
    key: 'progress_update',
    label: '进度同步',
    text: '您好，您推荐的【客户姓名】，目前已进入【当前进度】，我们将持续跟进，有新进展第一时间告知。'
  },
  {
    key: 'signed',
    label: '已签约',
    text: '恭喜！您推荐的【客户姓名】已成功签约，赏金已计入您【项目名称】的可结算余额，可提交结算申请。'
  }
]

/** Progress node map for quick lookup */
const PROGRESS_MAP = {}
PROGRESS_NODES.forEach(n => { PROGRESS_MAP[n.key] = n })
PROGRESS_TERMINATE.forEach(n => { PROGRESS_MAP[n.key] = { ...n, icon: '❌' } })
PROGRESS_MAP.hunter_revoked = { label: '已撤销', icon: '↩', color: '#8A8A9D' }

/** Bounty status */
const BOUNTY_STATUS = {
  0: { label: '未生效', color: '#BDBDCE' },
  1: { label: '已生效', color: '#00C48C' },
  2: { label: '已结算', color: '#3498DB' }
}

/** Settlement status */
const SETTLEMENT_STATUS = {
  pending: { label: '待审核', color: '#FF9500', bg: '#FFF5E6' },
  approved: { label: '审核通过', color: '#00C48C', bg: '#E6FBF5' },
  rejected: { label: '已驳回', color: '#FF4D4F', bg: '#FFF2F2' },
  settled: { label: '已结算', color: '#3498DB', bg: '#E6F0FF' }
}

/** 单次申请结算最低金额（元） */
const MIN_SETTLEMENT_YUAN = 80
/** 单次提现输入上限（元）；单条赏金更高时按单条实付 */
const MAX_SETTLEMENT_APPLY_YUAN = 2000

module.exports = {
  MIN_SETTLEMENT_YUAN,
  MAX_SETTLEMENT_APPLY_YUAN,
  ENV_ID,
  WECOM_CORP_ID,
  WECOM_WX_KF_URL,
  PROGRESS_NODES,
  PROGRESS_TERMINATE,
  PROGRESS_ALL_OPTIONS,
  FEEDBACK_TEMPLATES,
  PROGRESS_MAP,
  BOUNTY_STATUS,
  SETTLEMENT_STATUS
}
