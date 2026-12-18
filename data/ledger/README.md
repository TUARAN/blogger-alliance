# 数据台账录入规范（codex / claude code 共用）

这是内部业务数据的**Git 权威源**：

- 合作台账：`data/ledger/deals/<id>.json`（每合作一文件）
- 推广报告：`data/ledger/reports/<id>.json`（每份报告一文件）
- 年度总览：`data/ledger/annual-reports/<year>.json`（每年一份）
- 运营支撑半年总结：`data/ledger/ops-summaries/<period>.json`

线上 Supabase 由这里**同步生成**，不要再去网页或数据库手改，也不要把 `private/*.source.json` 当作日常维护入口。

> 为什么是每合作一文件：多人改不同合作时不会产生 git 合并冲突；评审 PR 时 diff 清晰。

运营支撑的跨合作半年总结单独存放在 `data/ledger/ops-summaries/<period>.json`。该文件只允许公开元数据明文存在；基础款项、扣减项、税率、成本、分配结果与参与者明细全部放进 `settlement` 站长口令信封，规则与单条合作结算一致。

站长页面另有「2026 年上半年运营支撑回顾」，它从当前同步的合作台账及站长设备本地解密的单条结算实时计算管理口径小计，不是独立结算凭证，也不替代上述加密半年总结。范围按 `updatedAt`（最近沟通时间）筛选，前向、后向、运营支撑分别统计可计算的填报值；缺失、未解密和无法计算的值要显示覆盖情况，不能把小计标为收入、利润或已收款。

---

## 1. 字段字典

字段契约见 [`../schema.json`](../schema.json)。分两类：

- **公开/内部字段**（明文，普通合作团队内可见）：`id, brand, service, progress, remark, category, referrer, owner, updatedAt, reportCooperationId, muted, ownerOnly`
- **敏感字段**（加密，仅 owner 可解）：`settlement`

`settlement` 只能是两种值之一：
- `null`（没有结算信息，或还没加密）
- 一段**密文信封字符串**（新数据由 `ledger:encrypt` 生成站长口令 AES-256-GCM v3 信封；兼容历史 v1 口令信封）

⛔ **绝对禁止**把前向/后向/运营支撑金额、结算详情的**明文**写进任何 `.json`。明文只在 owner 本地中转文件 `tmp/ledger-settlement-plain.json` 里（已被 .gitignore）。

---

## 2. 新增 / 修改一条合作（任何维护者都能做）

1. 文件名即编码：`data/ledger/deals/<id>.json`，`id` 须与文件名一致。
2. `id` 命名：全小写、用 `-` 连接，约定 `品牌-服务-期数`，例：`finclip-cpc-2`、`wandabao-buildsom`。
   - ⚠️ 已存在的 `id` **不要改名**——报告通过 `cooperationId` 引用它，改名会断链。新合作才起新 `id`。
3. 只填公开/内部字段，`settlement` 先写 `null`。模板：

```json
{
  "id": "brand-service-1",
  "brand": "品牌名",
  "service": "CPC",
  "progress": "沟通中",
  "remark": "1期；承接：xxx",
  "category": "",
  "referrer": "安东尼",
  "owner": "",
  "updatedAt": "2026.6.13",
  "reportCooperationId": "",
  "muted": false,
  "settlement": null
}
```

4. 本地校验：`npm run ledger:validate`
5. 提交 PR（见第 6 节）。

站长私有合作可设 `ownerOnly: true`。这类记录的明文字段只写泛化信息，合作对象、内容与款项写入 `settlement` 站长口令信封；未加密时校验不通过。线上需先应用 `008_owner_only_deals.sql`，再部署 Worker 并同步台账。Worker 和数据库行权限均会对非 admin 隐藏整条记录，因此其热力图动态也只在站长视图出现。
站长私有合作的活动描述可放在加密 payload 的 `activity` 字段，只在站长的合作记录中展示。`dealAmount`、`forward`、`backward`、`opsSupport`、`financeNote` 和历史 `detail` 只在站长「运营支撑」结算明细中展示；不要把金额混入 `activity` 或公开 `remark`。热力图只按合作日期计数，不统计金额。

---

## 3. 站长口令与结算加密（**仅 owner**）

金额使用 **AES-256-GCM** 加密，密钥由站长口令经 **PBKDF2-SHA256（310,000 次）** 派生。任何设备输入同一个站长口令都能解密，不再和浏览器设备绑定。口令只存在于浏览器会话内存/当前标签页 `sessionStorage` 或本地加密进程，绝不进入 Git、数据库、Worker 或日志。

在站长后台「数据台账 / 商务报价」首次输入站长口令即可解锁金额；当前标签页会话内会记住，关闭标签页即清除。

### 录入 / 更新结算金额

单条：
```bash
npm run ledger:encrypt -- --deal=finclip-cpc-1
# 按提示输入站长口令与前向/后向/运营支撑/详情，自动写入 v3 settlement
```

批量（迁移/补录时）：
```bash
# tmp/ledger-settlement-plain.json 形如 { "deal-id": { "forward": "1135.5", "detail": "..." } }
npm run ledger:encrypt -- --batch=tmp/ledger-settlement-plain.json
```

也可以用环境变量 `LEDGER_PASSPHRASE` 传给本地加密脚本，但不要写入 shell 历史或提交到仓库。批量明文文件加密后立即删除。`ledger:encrypt` 不会把明文或密文打印到终端。

历史 v2 设备密文在旧设备私钥不可用时无法解密，只能从可信原始资料用当前站长口令重新加密覆盖。`ledger:validate` 会把剩余 v2 记录作为告警提示。

---

## 5. 同步到线上（持有数据库同步凭据的维护者）

```bash
npm run ledger:validate        # 先校验
npm run ledger:sync -- --dry-run # 核对待同步数量，不写数据库
npm run ledger:sync            # 直接全量替换线上合作台账和运营支撑总结
```

线上权限：`member` 无权访问台账；`internal` 与 `manager` 可看非私有合作、数据报告及热力图，不能取得结算密文或运营支撑总结。`admin`(owner) 可看全部合作和运营支撑并取得密文，输入站长口令后即可在任意设备解密。`ownerOnly` 合作对其他角色隐藏整条记录。Worker、Supabase 与 Git 均不能解密。登录用户只可改自己的昵称、头像和资料更新时间，不能改角色；合作数据的直接表写入权限已撤销，`/api/internal/admin/deals` 写接口已移除。

---

## 6. 协作流程（PR）

1. 从 `main` 拉分支，改 / 加 `data/ledger/deals/*.json`（每人尽量只动自己的合作文件）。
2. `npm run ledger:validate` 通过后提交 PR（CI 也会跑 validate）。
3. 金额与设备公钥相关改动由 owner 负责或 owner review。
4. 合并后由 owner / manager 跑同步。

---

## 7. 常见错误

- `ID_MISMATCH`：文件里的 `id` 和文件名不一致。
- `DUPLICATE_ID`：两个文件 `id` 相同。
- `MISSING_FIELD`：缺 `id/brand/service/progress`。
- `BAD_SETTLEMENT`：`settlement` 既不是 `null` 也不是合法密文信封 —— 多半是有人直接写了明文金额，按第 4 节加密。
- `SETTLEMENT_DEVICE_PUBLIC_KEY_REQUIRED`：尚未登记有效设备公钥。
- 页面提示「旧密文待一次性迁移」：按第 4 节执行 `ledger:migrate-device`。
- 页面提示「未授权给本设备」：该设备登记晚于密文生成，需要对历史密文执行设备密钥轮换，不能只改角色绕过。

---

## 8. 推广报告与年度总览

字段契约见 [`report-schema.json`](./report-schema.json) 与 [`annual-schema.json`](./annual-schema.json)。

推广报告 `data/ledger/reports/<id>.json`：

- 文件名即编码，`id` 须与文件名一致，格式与合作编码相同（小写字母、数字、连字符）。
- `cooperationId` 必须与 `data/ledger/deals` 中某条合作的 `id` **完全一致**（全小写）。写错大小写会被校验拒绝，例如不能把 `finclip-finclaw-direct-article-p1` 写成全大写。
- 尚未挂接合作时可暂时留空，校验会给出告警但不会失败。

年度总览 `data/ledger/annual-reports/<year>.json`：

- 文件名必须是四位年份，并与文件内 `year` 一致，例如 `2025.json`。
- `summaryCards` 每项需同时有 `label` 和 `value`。

日常流程与合作台账相同：改文件 → `npm run ledger:validate` → 提交 PR（CI 会跑同一校验）→ 合并后 `npm run ledger:sync`。同步时会按发布时间排序报告、按年份排序年报，然后与合作台账、运营支撑总结一起全量覆盖线上数据。

