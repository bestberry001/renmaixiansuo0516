const { callFunc } = require('../../utils/request')
const { getCache, setCache, removeCache } = require('../../utils/cache')

Page({
  data: {
    projectList: [],
    allProjects: [],   // full list for tag filtering + sort
    page: 1,
    hasMore: true,
    loading: false,
    tagList: [],
    activeTag: '',
    sortBy: 'time',    // 'time' | 'bounty'
    sortMenuOpen: false,
    bannerTips: ['发布项目，快速获客', '人脉变现，赏金清晰', '线索追踪，进度透明']
  },

  onLoad() {
    this.loadProjects(true)
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 0 })
    }
  },

  onPullDownRefresh() {
    removeCache('projectList__1')
    this.loadProjects(true).then(() => wx.stopPullDownRefresh())
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loading) {
      this.loadProjects(false)
    }
  },

  async loadProjects(refresh = false) {
    if (this.data.loading) return
    const page = refresh ? 1 : this.data.page

    if (refresh) {
      const cached = getCache('projectList__1')
      if (cached) {
        const allProjects = cached.list
        this.setData({
          allProjects,
          projectList: this._sortList(this._filterByTag(allProjects, this.data.activeTag), this.data.sortBy),
          tagList: this._extractTags(allProjects),
          page: 2,
          hasMore: cached.hasMore
        })
        this._syncProjectListFromNet()
        return
      }
    }

    this.setData({ loading: true })
    const data = await callFunc('project-list', {
      keyword: '',
      page,
      pageSize: 20
    }, { loading: false })

    if (data) {
      const incoming = data.list
      const allProjects = refresh ? incoming : [...this.data.allProjects, ...incoming]
      const tagList = this._extractTags(allProjects)
      const projectList = this._sortList(this._filterByTag(allProjects, this.data.activeTag), this.data.sortBy)
      this.setData({ allProjects, projectList, tagList, page: page + 1, hasMore: data.hasMore })
      if (refresh) setCache('projectList__1', { list: incoming, hasMore: data.hasMore }, 30)
    }
    this.setData({ loading: false })
  },

  async _syncProjectListFromNet() {
    if (this._projectNetSyncing) return
    this._projectNetSyncing = true
    const data = await callFunc('project-list', { keyword: '', page: 1, pageSize: 20 }, { loading: false })
    this._projectNetSyncing = false
    if (!data) return
    const incoming = data.list
    const allProjects = incoming
    const tagList = this._extractTags(allProjects)
    const projectList = this._sortList(this._filterByTag(allProjects, this.data.activeTag), this.data.sortBy)
    this.setData({ allProjects, projectList, tagList, page: 2, hasMore: data.hasMore })
    setCache('projectList__1', { list: incoming, hasMore: data.hasMore }, 30)
  },

  /** Extract unique non-empty type tags from project list */
  _extractTags(list) {
    const seen = new Set()
    list.forEach(p => { if (p.type && p.type !== '项目') seen.add(p.type) })
    return Array.from(seen)
  },

  /** Filter projects by active tag */
  _filterByTag(list, tag) {
    if (!tag) return list
    return list.filter(p => p.type === tag)
  },

  onTagTap(e) {
    const tag = e.currentTarget.dataset.tag
    this.setData({
      activeTag: tag,
      projectList: this._sortList(this._filterByTag(this.data.allProjects, tag), this.data.sortBy)
    })
  },

  toggleSortMenu() {
    this.setData({ sortMenuOpen: !this.data.sortMenuOpen })
  },

  onSortSelect(e) {
    const sortBy = e.currentTarget.dataset.sort
    const filtered = this._filterByTag(this.data.allProjects, this.data.activeTag)
    this.setData({
      sortBy,
      sortMenuOpen: false,
      projectList: this._sortList(filtered, sortBy)
    })
  },

  /** Sort project list */
  _sortList(list, sortBy) {
    const arr = [...list]
    if (sortBy === 'bounty') {
      arr.sort((a, b) => (Number(b.bounty) || 0) - (Number(a.bounty) || 0))
    } else {
      arr.sort((a, b) => {
        const ta = a.createTime ? new Date(a.createTime).getTime() : 0
        const tb = b.createTime ? new Date(b.createTime).getTime() : 0
        return tb - ta
      })
    }
    return arr
  },

  goDetail(e) {
    const { id } = e.currentTarget.dataset
    wx.navigateTo({ url: `/packageA/pages/project/detail/index?id=${id}` })
  }
})
