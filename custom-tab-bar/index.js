Component({
  data: {
    selected: 0,
    list: [
      { pagePath: '/pages/index/index', name: '首页', icon: 'home' },
      { pagePath: '/pages/clue/list/index', name: '线索', icon: 'clue' },
      { pagePath: '/pages/service/index', name: '客服', icon: 'service' },
      { pagePath: '/pages/my/index', name: '我的', icon: 'my' }
    ]
  },

  methods: {
    switchTab(e) {
      const { index, path } = e.currentTarget.dataset
      wx.switchTab({ url: path })
      this.setData({ selected: index })
    }
  }
})
