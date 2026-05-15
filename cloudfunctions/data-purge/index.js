const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const TOKEN = 'renmai-purge-20260421'
const COLLECTIONS = ['settlements', 'clues']

async function wipe(name) {
  const coll = db.collection(name)
  let removed = 0
  for (;;) {
    const { data } = await coll.limit(100).get()
    if (!data || !data.length) break
    for (const row of data) {
      await coll.doc(row._id).remove()
      removed++
    }
  }
  return removed
}

exports.main = async event => {
  if (!event || event.token !== TOKEN) {
    return { code: 1, msg: 'forbidden' }
  }
  try {
    const report = {}
    for (const name of COLLECTIONS) {
      report[name] = await wipe(name)
    }
    return { code: 0, msg: 'ok', data: report }
  } catch (err) {
    console.error('data-purge', err)
    return { code: 1, msg: err.message || 'purge failed', data: err }
  }
}
