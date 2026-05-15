/**
 * Format phone: 138****1234
 * @param {string} phone
 * @returns {string}
 */
const formatPhone = (phone) => {
  if (!phone) return ''
  return String(phone).replace(/(\d{3})\d{4}(\d{4})/, '$1****$2')
}

/**
 * Format name: hide middle character
 * @param {string} name
 * @returns {string}
 */
const formatName = (name) => {
  if (!name) return ''
  if (name.length <= 1) return name
  if (name.length === 2) return name[0] + '*'
  return name[0] + '*' + name.slice(2)
}

/**
 * Format money: 1000 -> 1,000
 * @param {number} amount
 * @returns {string}
 */
const formatMoney = (amount) => {
  if (amount === null || amount === undefined) return '0'
  return Number(amount).toLocaleString('zh-CN')
}

/**
 * Format date: timestamp -> MM-DD HH:mm
 * @param {Date|number|string} date
 * @returns {string}
 */
const formatDate = (date) => {
  if (!date) return ''
  const d = new Date(date)
  if (isNaN(d.getTime())) return ''
  const pad = n => String(n).padStart(2, '0')
  const month = pad(d.getMonth() + 1)
  const day = pad(d.getDate())
  const hour = pad(d.getHours())
  const min = pad(d.getMinutes())
  return `${month}-${day} ${hour}:${min}`
}

/**
 * Format full date: YYYY-MM-DD
 * @param {Date|number|string} date
 * @returns {string}
 */
const formatDateFull = (date) => {
  if (!date) return ''
  const d = new Date(date)
  if (isNaN(d.getTime())) return ''
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * Calculate remaining days from createTime and validDays
 * @param {Date|number|string} createTime
 * @param {number} validDays
 * @returns {number} remaining days, negative means expired
 */
const calcRemainingDays = (createTime, validDays = 30) => {
  if (!createTime) return 0
  const created = new Date(createTime).getTime()
  const expireAt = created + validDays * 24 * 60 * 60 * 1000
  const now = Date.now()
  return Math.ceil((expireAt - now) / (24 * 60 * 60 * 1000))
}

/**
 * Relative time: X分钟前 / X小时前 / X天前
 * @param {Date|number|string} date
 * @returns {string}
 */
const fromNow = (date) => {
  if (!date) return ''
  const diff = Date.now() - new Date(date).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return '刚刚'
  if (mins < 60) return `${mins}分钟前`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}小时前`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}天前`
  return formatDateFull(date)
}

/**
 * Replace template variables
 * @param {string} template
 * @param {object} vars
 * @returns {string}
 */
const fillTemplate = (template, vars = {}) => {
  return template.replace(/【(.+?)】/g, (match, key) => vars[key] || match)
}

module.exports = {
  formatPhone,
  formatName,
  formatMoney,
  formatDate,
  formatDateFull,
  calcRemainingDays,
  fromNow,
  fillTemplate
}
