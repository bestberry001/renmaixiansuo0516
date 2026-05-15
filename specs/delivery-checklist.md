# 人脉变现宝 V3.0 - 交付清单

> 准备交付前检查 | 更新于 2026-03-06

---

## 登录地址

**Web 管理后台登录**：

- **云托管地址**：`https://xiansuobao-7gz68w1qba1adda0-1382954654.tcloudbaseapp.com/admin/`
- 登录页：`/admin/index.html`（若直接访问域名/admin 默认会加载 index.html）
- 账号：projectors 表中的 contactPhone（如 18362361208）
- 密码：与 projectors 表中 password 字段匹配（当前为 SHA-256 加密）

**说明**：若已绑定自定义备案域名，请使用自定义域名访问；未绑定时使用上述 tcloudbaseapp.com 地址。

---

## Web 管理端 ↔ 小程序 打通情况（2026-03-06 核实）

| 数据流 | 说明 | 状态 |
|--------|------|------|
| **Admin 新增项目 → 小程序首页** | Admin 写 `projects` 表，project-list 云函数查 `status in [active,1]` | ✅ 打通 |
| **小程序提交线索 → Admin 线索管理** | clue-add 写 `clues`，Admin 直接 `db.collection('clues').get()` | ✅ 打通 |
| **Admin 更新线索进度 → 猎人端实时同步** | Admin 直接 update clues，猎人端 clue/detail 用 `db.watch()` | ✅ 打通 |
| **Admin 结算审核 → 猎人赏金状态** | Admin 更新 settlements + clues.bountyStatus，bounty-summary 聚合 | ✅ 打通 |
| **projectorId 关联** | projects.projectorId = projectors._id；Admin 用 localStorage 存 projectorId | ✅ 打通 |

**注意**：Admin 使用 CloudBase Web SDK 匿名登录后直接读写数据库。需确认云数据库安全规则允许匿名用户访问（或 Admin 所在域名已授权）。若规则为「仅云函数可读写」，Admin 将无法工作。

## 一、待完成事项（交付前必做）

### 1. clue-expire 定时触发器配置 ✅

**状态**：已完成。`cloudfunctions/clue-expire/config.json` 包含定时触发器 `0 0 2 * * * *`（每天凌晨 2 点）。云函数已通过 `tcb fn deploy clue-expire -e xiansuobao-7gz68w1qba1adda0 --force` 部署到云端。

---

### 2. 分享留资 - 隐私协议与 getPhoneNumber ✅

**状态**：代码已合规。`components/login-sheet/index.wxml` 中手机号按钮已使用 `open-type="getPhoneNumber|agreePrivacyAuthorization"` 及 `bindagreeprivacyauthorization="onAgreePrivacy"`，`onAgreePrivacy()` 空实现已在 `login-sheet/index.js` 中。

**待完成（需手动）**：在小程序管理后台「设置 → 服务内容声明 → 用户隐私保护指引」中添加「收集手机号」相关声明。

---

### 3. 阶段 5-1：联调测试 & 发布

**完整流程验证**（todolist 5-1 所列）：

- [ ] 项目方 Web 端新增项目 → 小程序首页展示
- [ ] 猎人提交线索 → 项目方线索管理可见
- [ ] 同项目同手机号重复提交 → 拦截提示
- [ ] 分享：隐藏/显示赏金两种模式
- [ ] 分享：客户留资（授权手机号）→ 线索归属猎人
- [ ] 项目方更新进度 → 猎人端实时同步
- [ ] 进度更新为「已签约」→ 赏金自动生效
- [ ] 猎人提交结算申请 → 项目方审核通过 → 标记已结算
- [ ] 30 天过期定时任务验证（依赖事项 1）
- [ ] 手机号脱敏展示验证

**发布**：体验版测试通过后，提交微信审核。

---

## 二、建议优化（可选）

### 1. 云数据库安全规则

**现状**：Admin 使用匿名登录 + 直接 `db.collection().get()` 读写数据库。  
**todolist 说明**：所有集合仅云函数可读写。

若当前规则为「仅云函数可读写」，Admin 将无法直接查库。需确认：

- 规则已放宽为允许匿名用户读 `projectors`（登录校验）及其他集合；或
- Admin 改为通过云函数代理所有读写（工作量较大）

建议在云开发控制台确认当前规则，确保 Admin 可正常使用。

---

### 2. Admin 冗余文件 ✅

**状态**：已删除 `clue-manage-new.html`、`clue-manage-new2.html`、`settlement-new.html`、`settlement-new2.html`、`dashboard-new2.html`。主用入口为 `clue-manage.html`、`settlement.html`、`dashboard.html`。

---

### 3. todolist 一致性

todolist 头部显示「20/21 完成 95%」，但各任务复选框仍为「未开始」。建议：

- 将已完成阶段的任务统一勾选为「✅ 已完成」
- 或保持当前格式，仅依赖头部进度说明

---

### 4. project.config.json 云环境

`project.config.json` 中未显式配置 `cloudEnvId`。当前云环境由 `app.js` + `utils/constants.js` 的 `ENV_ID` 初始化，功能上可行。  
若希望在微信开发者工具中自动关联云环境，可在 `project.config.json` 中增加：

```json
"cloudfunctionRoot": "cloudfunctions/",
"cloudbaseRoot": "./",
"miniprogramRoot": "./"
```

（云开发项目通常由工具自动识别，此项为可选项。）

---

## 三、项目完成度概览

| 模块       | 状态   | 说明 |
|------------|--------|------|
| 小程序前端 | ✅ 完成 | 11 个页面齐全：首页、项目详情、提交线索、分享、线索列表/详情、赏金、结算、我的、项目方中心等 |
| 云函数     | ✅ 完成 | 12 个：project-list/detail, clue-add/update/list, bounty-summary, settlement-add/audit, clue-expire, user-init, get-wxacode |
| Web 管理端 | ✅ 完成 | 项目管理、线索管理、结算审核、人脉达人等 |
| 定时任务   | ✅ 已配置 | clue-expire 已部署，每天 02:00 执行 |
| 隐私合规   | ⚠️ 待人工 | 代码已完成，需在管理后台添加手机号收集声明 |
| 联调发布   | 🔄 待执行 | 按 5-1 流程验证后提交审核 |

---

## 四、技术栈与配置备忘

| 配置项       | 值 |
|--------------|-----|
| AppID        | wx25b71db644f39aad |
| 云环境 ID    | xiansuobao-7gz68w1qba1adda0 |
| TabBar       | 首页 / 线索 / 我的（赏金入口在「我的」页） |
| 线索去重     | 同一项目 `projectId + customerPhone` 联合唯一 |
| 过期策略     | clue-expire 每天 02:00，超 validDays 自动置 expired |

---

*交付前请优先完成「一、待完成事项」中 3 项，其余按需处理。*

---

## 五、其他优化建议（已完成）

| 优化项 | 状态 |
|--------|------|
| **Admin 静态托管** | ✅ 已部署，访问：https://xiansuobao-7gz68w1qba1adda0-1382954654.tcloudbaseapp.com/admin |
| **分享卡片文案** | ✅ 已加入「人脉变现宝」品牌词 |
| **空状态引导** | ✅ 首页、线索列表已增加插画和引导文案 |
| **错误重试** | ✅ `callFunc` 失败时弹出「重试」对话框 |
