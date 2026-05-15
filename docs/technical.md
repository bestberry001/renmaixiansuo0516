# 人脉变现宝 · 技术文档

> 版本：V3.0 | 更新时间：2026-03-17

---

## 一、技术架构总览

```
┌─────────────────────────────────────────────────────────┐
│                    客户端                                │
│  ┌──────────────────┐      ┌──────────────────────────┐ │
│  │  微信小程序        │      │  Web 管理后台              │ │
│  │  (原生 WXML/JS)  │      │  (纯静态 HTML + JS SDK)  │ │
│  └────────┬─────────┘      └────────────┬─────────────┘ │
└───────────┼────────────────────────────┼───────────────┘
            │ wx.cloud.callFunction       │ CloudBase JS SDK
            ▼                            ▼
┌─────────────────────────────────────────────────────────┐
│               腾讯云开发 (CloudBase)                      │
│  ┌─────────────┐  ┌──────────────┐  ┌───────────────┐  │
│  │  云函数       │  │  云数据库     │  │  云存储        │  │
│  │  (Node.js)  │  │  (MongoDB)  │  │  (COS)        │  │
│  └─────────────┘  └──────────────┘  └───────────────┘  │
│  ┌──────────────────────────────────────────────────┐   │
│  │              静态网站托管 (Web Admin)               │   │
│  └──────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
```

### 关键配置

| 配置项 | 值 |
|--------|----|
| AppID | `wx25b71db644f39aad` |
| 云环境 ID | `xiansuobao-7gz68w1qba1adda0` |
| 静态托管域名 | `xiansuobao-7gz68w1qba1adda0-1382954654.tcloudbaseapp.com` |

---

## 二、目录结构

```
人脉变现宝/
├── app.js                   # 小程序入口，云环境初始化
├── app.json                 # 全局配置：tabBar、subpackages、页面路由
├── app.wxss                 # 全局样式
├── project.config.json      # 开发者工具配置
│
├── pages/                   # 主包页面（TabBar 页面）
│   ├── index/               # 首页（项目列表）
│   ├── clue/list/           # 我的线索列表
│   └── my/                  # 个人中心
│
├── packageA/                # 分包 A（非 TabBar 页面）
│   └── pages/
│       ├── profile/         # 完善资料
│       ├── project/detail/  # 项目详情
│       ├── clue/add/        # 提交线索
│       ├── clue/detail/     # 线索详情
│       ├── share/           # 分享留资页
│       ├── bounty/          # 我的赏金
│       ├── settlement/add/  # 申请结算
│       ├── projector/       # 项目方中心
│       ├── help/            # 帮助中心
│       └── cooperation/     # 商务合作申请
│
├── components/
│   ├── login-sheet/         # 登录授权弹窗组件
│   └── tab-bar/             # 自定义 TabBar 组件
│
├── utils/
│   ├── request.js           # 云函数统一调用封装
│   ├── cache.js             # 本地缓存工具（含过期机制）
│   ├── format.js            # 格式化工具（手机号脱敏、金额）
│   └── constants.js         # 常量（进度枚举、环境ID）
│
├── cloudfunctions/          # 云函数（11个）
│   ├── user-init/
│   ├── project-list/
│   ├── project-detail/
│   ├── clue-add/
│   ├── clue-update/
│   ├── clue-list/
│   ├── clue-expire/         # 定时任务
│   ├── bounty-summary/
│   ├── settlement-add/
│   ├── settlement-audit/
│   └── cooperation-add/
│
└── admin/                   # Web 管理后台（纯静态）
    ├── index.html           # 登录页
    ├── dashboard.html       # 项目管理
    ├── clue-manage.html     # 线索管理
    ├── settlement.html      # 结算审核
    ├── hunters.html         # 人脉达人
    ├── cooperation.html     # 合作申请
    ├── styles.css           # 全局样式
    └── cloudbase.js         # CloudBase SDK（CDN引入后缓存）
```

---

## 三、分包策略

主包仅保留 3 个 TabBar 页面（`pages/index`、`pages/clue/list`、`pages/my`），所有业务详情页均放入 `packageA` 分包，确保主包体积不超过 2MB 限制。

`project.config.json` 中通过 `packOptions.ignore` 排除：
- `node_modules/`（云函数依赖）
- `admin/`（Web端文件）
- `docs/`（文档）

---

## 四、云函数详解

所有云函数统一返回格式：`{ code: 0|1, msg: string, data: any }`

### 4.1 user-init — 用户初始化

**触发时机**：小程序启动、用户登录、完善资料

**核心逻辑**：
1. 通过 `cloud.getWXContext().OPENID` 获取用户身份（无需前端传 token）
2. 检查 `hunters` 集合中是否存在该 openid
3. 新用户：自动创建 hunter 记录 + 插入一条演示线索（帮助理解平台功能）
4. 已有用户：更新 nickName / avatarUrl / phone（手机号通过 `phoneCode` 解密）
5. 检查是否为项目方（查 `projectors` 集合），返回 `isProjector` + `projectorId`
6. **昵称保护机制**：永远不会用空字符串或「微信用户」覆盖已有真实昵称

### 4.2 clue-add — 提交线索

**两种来源**：
- `sourceType=1`：推荐人代填（直接传 customerPhone）
- `sourceType=2`：客户自主留资（传 phoneCode，云函数内解密）

**校验链**：
```
参数完整性检查
  → 手机号格式校验（/^1[3-9]\d{9}$/）
  → 项目存在且上架（status === 'active' || 1）
  → 同项目去重（排除 expired/invalid 线索）
  → 写入 clues 集合
```

### 4.3 clue-update — 更新线索进度

**权限校验**：通过 `projectorId` 验证操作者是否为该项目的项目方

**特殊状态处理**：
- `progress === 'signed'` → 自动设 `bountyStatus = 1`（赏金生效）
- `progress === 'expired' / invalid_*` → `bountyStatus = 0`（赏金不生效）

**终止状态枚举**（不影响主进度展示，单独存 `progressStatus`）：
```javascript
['phone_reject', 'wechat_reject', 'material_reject', 'visit_reject', 'invalid_empty', 'invalid_error']
```

### 4.4 bounty-summary — 赏金汇总

按项目维度聚合推荐人的赏金数据：

```
已签约线索 → 按 projectId 分组
  ↓
关联 settlements 表
  ↓
计算：totalEarned = 签约数 × 单条赏金
      lockedAmount = 已结算 + 待审核/审核通过（锁定）
      availableToSettle = totalEarned - lockedAmount
```

同时返回：`summaryList`（按项目汇总）、`transactionList`（每条签约线索记录）、`settlementList`（结算申请历史）

### 4.5 clue-expire — 定时过期任务

**触发器**：`cron: 0 0 2 * * * *`（每天凌晨 02:00）

```javascript
// 查询所有未签约、未过期的线索（limit 500）
// 遍历判断：Date.now() > createdAt + validDays * 86400000
// 超期则更新 progress: 'expired', bountyStatus: 0
```

### 4.6 cooperation-add — 商务合作申请

接收前端表单（公司名、手机号、合作类型、备注），写入 `cooperation` 集合，供管理后台展示。

---

## 五、数据库设计

### 5.1 集合概览

| 集合 | 用途 | 关键字段 |
|------|------|---------|
| `hunters` | 推荐人信息 | `_id=openid`, `nickName`, `avatarUrl`, `phone` |
| `projectors` | 项目方信息 | `openid`, `contactPhone`, `password(SHA256)` |
| `projects` | 项目信息 | `projectorId`, `status`, `bountyBase`, `validDays` |
| `clues` | 线索记录 | `hunterId`, `projectId`, `customerPhone`, `progress`, `bountyStatus` |
| `settlements` | 结算申请 | `hunterId`, `projectId`, `amount`, `status` |
| `cooperation` | 合作申请 | `company`, `phone`, `coopType`, `status` |

### 5.2 clues 集合关键字段

```json
{
  "_id": "自动生成",
  "hunterId": "推荐人 openid",
  "projectId": "项目 ID",
  "projectName": "冗余项目名（避免联表查询）",
  "customerName": "客户姓名",
  "customerPhone": "客户手机号（明文存储）",
  "customerRemark": "备注",
  "sourceType": "1=代填 | 2=客户自主留资",
  "progress": "待跟进/电话/微信/资料/考察/已签约/已过期",
  "progressStatus": "详细状态（含拒绝子状态）",
  "feedback": "项目方反馈话术",
  "feedbackTime": "反馈时间",
  "bountyAmount": "单条赏金金额（快照，防项目方修改影响历史数据）",
  "bountyStatus": "0=未生效 | 1=已生效 | 2=已结算",
  "validDays": "有效期天数（快照）",
  "createdAt": "提交时间（serverDate）",
  "updatedAt": "最后更新时间"
}
```

### 5.3 重要索引

| 集合 | 索引字段 | 类型 | 用途 |
|------|---------|------|------|
| `clues` | `projectId + customerPhone` | 联合（非唯一） | 去重查询 |
| `clues` | `hunterId` | 单字段 | 推荐人线索列表 |
| `settlements` | `hunterId + projectId` | 联合 | 防重复申请查询 |

---

## 六、登录与身份认证

### 小程序端

采用**微信授权 + 云函数 openid 鉴权**，无 JWT/Session：

```
小程序启动
  ↓
检查本地 Storage（openid + userInfo + phone）
  ↓
[有缓存且有昵称] → 直接静默登录，发起 user-init 静默调用
  ↓
[新用户 / 缓存无效] → 展示登录弹窗（login-sheet 组件）
  ↓
用户授权头像 + 昵称 + 手机号
  ↓
调用 user-init → 返回完整 userInfo + isProjector
  ↓
存入 Storage，全局可用
```

**关键设计**：
- 身份凭证是 openid（由微信服务端保证安全），云函数通过 `cloud.getWXContext()` 自动获取，无需前端传递
- 不要求强制登录：未登录用户可浏览项目，提交线索/申请结算时才弹登录
- 退出登录：清除 Storage 所有缓存，各页面 `onShow` 时检测 openid，无则清空数据

### Web 管理后台

使用**手机号 + SHA-256 密码**登录，验证通过后写 localStorage：

```javascript
localStorage.setItem('projectorId', id)
localStorage.setItem('projectorName', name)
```

CloudBase Web SDK 使用**匿名登录**模式直接读写数据库，Admin 页面通过 `projectorId` 做业务层权限控制。

---

## 七、前端关键设计

### 7.1 login-sheet 组件

可复用的登录授权组件，支持：
- `open()` 方法接受 `{ requirePhone, forceShow }` 参数
- **静默登录**：先调用 `user-init`，若DB中已有完整资料则直接登录不显示表单
- `silentLoading` 状态：静默验证期间展示加载动画
- 昵称输入用 `type="nickname"` + 同时监听 `bindinput` 和 `bindchange`（覆盖微信选择器和手动输入两种场景）
- 事件：`bind:success` 登录成功，返回完整 userInfo

### 7.2 request.js 统一调用封装

```javascript
callFunc(name, data, options)
// options: { loading, loadingText, silent }
// 成功：返回 result.data
// 失败（code≠0）：Toast 提示，返回 null
// 网络异常：弹出「重试」Modal，最多重试1次
```

### 7.3 cache.js 带过期时间的本地缓存

```javascript
setCache(key, data, expireMinutes)  // 默认60分钟
getCache(key)                        // 过期自动清除返回null
removeCache(key)
clearCacheByPrefix(prefix)
```

用于项目列表缓存（30分钟），减少云函数调用频次。

### 7.4 首页项目列表排序

本地排序，无需重新请求：
- **按发布时间**（默认）：`createTime` 降序
- **按赏金大小**：`bountyBase` 降序

与 Tag 筛选组合使用：先筛选，再排序。

### 7.5 进度条 UI

小程序线索列表使用自定义横向进度条，6个节点（待跟进、电话、微信、资料、考察、签约）：

- 结构：`[点] → [线] → [点] → [线] → ...`（点在前，线在后）
- 当前节点（`.cur`）：放大（30rpx × 30rpx）+ 双层橙色光晕 box-shadow
- 已完成节点：橙色填充；未完成：灰色
- 已完成连接线：橙色；未完成：灰色

---

## 八、Web 管理后台架构

纯静态多页应用，无构建工具，直接引入 CDN：

```html
<script src="./cloudbase.js"></script>  <!-- CloudBase JS SDK -->
```

初始化方式：
```javascript
const app = cloudbase.init({ env: 'xiansuobao-7gz68w1qba1adda0' })
const auth = app.auth({ persistence: 'local' })
const db = app.database()
await auth.signInAnonymously()
```

**线索管理**关键逻辑：
- 进度筛选：6个细分状态（待跟进/电话沟通中/已加微信/已发资料/已邀考察/已签约）
- 「已签约」二次确认：选中时显示黄色警告横幅，提交时弹出 `confirm()` 对话框
- 实时过滤：前端本地按状态筛选，避免频繁请求

---

## 九、部署说明

### 云函数部署

```bash
# 单个函数部署
tcb fn deploy <function-name> -e xiansuobao-7gz68w1qba1adda0 --force

# 或通过 MCP updateFunctionCode 工具（推荐，自动处理 node_modules）
```

**注意**：每个云函数目录需独立执行 `npm install`，`node_modules` 需包含在上传包中。

### clue-expire 定时触发器

已配置，无需手动操作：

```json
{
  "TriggerName": "dailyExpire",
  "Type": "timer",
  "TriggerDesc": "{\"cron\":\"0 0 2 * * * *\"}"
}
```

### Admin 静态文件部署

```bash
# 通过 CloudBase MCP uploadFiles 工具或 CLI
tcb hosting deploy ./admin -e xiansuobao-7gz68w1qba1adda0
```

访问地址：`https://xiansuobao-7gz68w1qba1adda0-1382954654.tcloudbaseapp.com/`

---

## 十、已知设计决策与注意事项

| 决策 | 原因 |
|------|------|
| 不存 JWT，使用 openid 鉴权 | 云函数天然获取 openid，安全可靠，无需维护 token 失效逻辑 |
| `bountyAmount` 在线索中快照 | 防止项目方修改赏金后影响历史已签约线索的结算金额 |
| `validDays` 在线索中快照 | 防止项目方修改有效期后影响已有线索的过期判断 |
| Admin 使用匿名登录 | 简化 Web 端身份体系，业务权限由 `projectorId` 层面控制 |
| 分包（subpackage）| 主包只含 TabBar 3页，控制首屏加载体积 |
| 演示线索自动创建 | 新用户第一次打开就能看到进度追踪效果，降低认知门槛 |
| 线索去重排除 expired | 允许同一客户在过期后重新提交，给推荐人重新激活的机会 |

---

*人脉变现宝 V3.0 · 技术文档 | AppID: wx25b71db644f39aad | 云环境: xiansuobao-7gz68w1qba1adda0*
