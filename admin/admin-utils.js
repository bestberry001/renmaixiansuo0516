;(function (g) {
  const CACHE_MS = 120000
  const IN_CHUNK = 10

  function chunk(arr, size) {
    const out = []
    for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
    return out
  }

  function docData(res) {
    const d = res && res.data
    if (Array.isArray(d)) return d[0]
    return d
  }

  async function getMyProjectIds(db, projectorId) {
    const key = 'adminProjIds:' + projectorId
    try {
      const raw = sessionStorage.getItem(key)
      if (raw) {
        const o = JSON.parse(raw)
        if (Date.now() - o.t < CACHE_MS && Array.isArray(o.ids)) return o.ids
      }
    } catch (e) {}
    const res = await db.collection('projects').where({ projectorId }).field({ _id: true }).get()
    const ids = (res.data || []).map(p => p._id)
    try {
      sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), ids }))
    } catch (e) {}
    return ids
  }

  function invalidateProjectCache(projectorId) {
    try {
      sessionStorage.removeItem('adminProjIds:' + projectorId)
    } catch (e) {}
  }

  async function querySettlementsForProjects(db, projectIds, limit) {
    if (!projectIds.length) return []
    const _ = db.command
    const parts = chunk(projectIds, IN_CHUNK)
    const cap = Math.min(limit || 200, 500)
    const per = Math.min(200, Math.max(Math.ceil(cap / parts.length) + 15, 40))
    const rows = await Promise.all(
      parts.map(pid =>
        db
          .collection('settlements')
          .where({ projectId: _.in(pid) })
          .orderBy('createTime', 'desc')
          .limit(per)
          .get()
      )
    )
    const merged = rows.flatMap(r => r.data || [])
    merged.sort((a, b) => {
      const ta = new Date(a.createTime).getTime() || 0
      const tb = new Date(b.createTime).getTime() || 0
      return tb - ta
    })
    return merged.slice(0, cap)
  }

  async function queryCluesForProjects(db, projectIds, opts) {
    const { projectIdSingle, progress, limit = 200 } = opts || {}
    const _ = db.command
    const matchesProgress = c =>
      !progress || c.progress === progress || c.progressStatus === progress

    if (projectIdSingle) {
      let q = db
        .collection('clues')
        .where({ projectId: projectIdSingle })
        .orderBy('createdAt', 'desc')
        .limit(limit)
      const r = await q.get()
      return (r.data || []).filter(matchesProgress).slice(0, limit)
    }
    if (!projectIds.length) return []
    const parts = chunk(projectIds, IN_CHUNK)
    const per = Math.min(500, Math.max(Math.ceil(limit / parts.length) + 30, 50))
    const rows = await Promise.all(
      parts.map(pid =>
        db
          .collection('clues')
          .where({ projectId: _.in(pid) })
          .orderBy('createdAt', 'desc')
          .limit(per)
          .get()
      )
    )
    let list = rows.flatMap(r => r.data || []).filter(matchesProgress)
    list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    return list.slice(0, limit)
  }

  async function querySettlementsSettledForProjects(db, projectIds) {
    if (!projectIds.length) return []
    const _ = db.command
    const parts = chunk(projectIds, IN_CHUNK)
    const rows = await Promise.all(
      parts.map(pid =>
        db
          .collection('settlements')
          .where({ projectId: _.in(pid), status: 'settled' })
          .limit(500)
          .get()
      )
    )
    return rows.flatMap(r => r.data || [])
  }

  async function countCluesByProjects(db, projectIds, extraWhere) {
    if (!projectIds.length) return 0
    const _ = db.command
    const parts = chunk(projectIds, IN_CHUNK)
    const rows = await Promise.all(
      parts.map(pid =>
        db
          .collection('clues')
          .where(Object.assign({ projectId: _.in(pid) }, extraWhere || {}))
          .count()
      )
    )
    return rows.reduce((s, x) => s + (x.total || 0), 0)
  }

  async function sumPendingBountyForProjects(db, projectIds) {
    if (!projectIds.length) return 0
    const _ = db.command
    const parts = chunk(projectIds, IN_CHUNK)
    const rows = await Promise.all(
      parts.map(pid =>
        db
          .collection('clues')
          .where({
            projectId: _.in(pid),
            progress: 'signed',
            bountyStatus: 1
          })
          .limit(2000)
          .get()
      )
    )
    let sum = 0
    rows.forEach(r => (r.data || []).forEach(c => (sum += c.bountyAmount || 0)))
    return sum
  }

  async function fetchHuntersByIds(db, ids) {
    if (!ids.length) return []
    const _ = db.command
    const parts = chunk(ids, IN_CHUNK)
    const rows = await Promise.all(parts.map(h => db.collection('hunters').where({ _id: _.in(h) }).get()))
    return rows.flatMap(r => r.data || [])
  }

  g.AdminWeb = {
    chunk,
    docData,
    getMyProjectIds,
    invalidateProjectCache,
    querySettlementsForProjects,
    queryCluesForProjects,
    querySettlementsSettledForProjects,
    countCluesByProjects,
    sumPendingBountyForProjects,
    fetchHuntersByIds
  }
})(typeof window !== 'undefined' ? window : this)
