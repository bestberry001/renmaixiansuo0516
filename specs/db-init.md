# 云数据库初始化指南

## 环境信息
- 环境ID: xiansuobao-7gz68w1qba1adda0
- 控制台: https://tcb.cloud.tencent.com/dev?envId=xiansuobao-7gz68w1qba1adda0

---

## Step 1：创建集合

在云开发控制台 → 数据库 → 新建集合：

| 集合名 | 说明 |
|--------|------|
| `projects` | 项目表 |
| `clues` | 线索表 |
| `hunters` | 人脉达人表 |
| `projectors` | 项目方表 |
| `settlements` | 结算申请表 |

---

## Step 2：设置安全规则

所有集合安全规则设置为（禁止客户端直接读写，仅云函数可操作）：

```json
{
  "read": false,
  "write": false
}
```

---

## Step 3：创建索引

在 `clues` 集合中创建索引：
1. `projectId + customerPhone` 联合索引（唯一，用于同项目去重）
2. `hunterId + projectId` 联合索引（普通，用于查询）

在 `settlements` 集合中创建索引：
1. `hunterId + projectId` 联合索引

---

## Step 4：预置项目方记录

在 `projectors` 集合中手动新增一条记录（MVP唯一项目方）：

```json
{
  "_id": "projector_001",
  "name": "人脉变现宝运营方",
  "contactName": "管理员",
  "contactPhone": "你的手机号",
  "openid": "",
  "password": "你的密码的SHA256哈希值",
  "createTime": "2026-03-05T00:00:00.000Z"
}
```

> 密码哈希生成：在浏览器控制台执行：
> ```js
> async function sha256(str) {
>   const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str))
>   return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,'0')).join('')
> }
> sha256('你的密码').then(console.log)
> ```

---

## Step 5：部署云函数

```bash
# 进入项目目录
cd e:\aicode\cursor\人脉线索宝

# 部署所有云函数
tcb fn deploy --all --env xiansuobao-7gz68w1qba1adda0
```

---

## Step 6：部署 Web 管理端

```bash
# 部署 admin 目录到静态托管
tcb hosting deploy ./admin /admin --env xiansuobao-7gz68w1qba1adda0
```

然后在云开发控制台绑定你的备案域名到静态托管。

---

## Step 7：配置小程序

在微信开发者工具中打开项目，project.config.json 中 appid 已配置为：
`wx25b71db644f39aad`

确认 app.js 中云开发 envId 正确：
`xiansuobao-7gz68w1qba1adda0`

---

## 完成标志

- [ ] 5个集合已创建
- [ ] 安全规则已配置
- [ ] 索引已创建
- [ ] 项目方记录已预置
- [ ] 9个云函数已部署
- [ ] Web管理端已部署
- [ ] 域名已绑定
- [ ] 微信小程序可正常打开
