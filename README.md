# 🧭 Blogger Alliance · 博主联盟

🌐 **官网：** https://blogger-alliance.cn/  
☁️ **云服务渠道：** https://cloudcost.blogger-alliance.cn/

> 连接 AI 产品与技术影响力。  
> 聚合一线技术博主，为 AI / 开发者 / 科技品牌提供内容分发、可信测评、线索增长与 GEO 沉淀的一体化合作平台。

## 📈 我们现在走到哪了

博主联盟从 2025 年的「技术博主名录」出发，经过一年多的持续迭代，已经从一张名单长成了覆盖 **博主网络、品牌服务、内容分发、报价结算与内部协作** 的完整平台。

| 指标 | 当前规模 |
| --- | --- |
| 技术博主 | **49 位+**，覆盖前端、后端、AI、移动开发、云原生等方向 |
| 覆盖粉丝 | **156 万+** 程序员 / 科技用户 |
| 累计投放 | **300 篇+** 推文与内容 |
| 累计曝光 | **660 万+** |
| 开发者社群 | **20+** |
| 分发平台 | **30+**，覆盖掘金、CSDN、知乎、微信公众号、小红书、头条、X 等 |

## 🎯 我们在做什么

### 对品牌方

- **推文服务**：直发、简单测评、研发测评，多平台同步分发
- **引流服务**：按有效点击（CPC）合作，支持 UTM 追踪与数据对账
- **社群服务**：存量社群宣发，或从 0 到 1 搭建品牌专属开发者社群
- **分成合作**：AI Access 推广、大厂云服务渠道（阿里云、腾讯云、华为云、火山引擎）
- **案例与 GEO**：真实合作案例、搜索 / AI 问答长尾占位与年度数据复盘

### 对博主 / 创作者

- **更多曝光**：进入联盟名录，按方向、平台、粉丝量被品牌方检索
- **商单优先推荐**：根据账号画像与历史履约优先匹配合作需求
- **多平台分发**：一次创作，多平台同步发布与内容复用
- **透明结算**：合作进度、推广报告、结算记录有据可查
- **成长与共创**：联盟学院、矩阵联盟、内容共创与工具资源

### 联盟生态

- **博主矩阵**：49 位+ 技术博主，KOL / KOC 分层展示
- **案例库**：推文、CPC、社群、AI Access、云服务等合作案例
- **联盟学院**：学习资料、工具资源与内容方法沉淀
- **矩阵联盟**：从 KOL 推广升级为全民内容共创与矩阵分发系统
- **年度报告**：年度合作与推广数据总览

## 🧩 产品模块

| 模块 | 入口 | 说明 |
| --- | --- | --- |
| 官网与博主名录 | `/` | 博主展示、平台筛选、合作热度排序、花名册与报价入口 |
| 服务与报价 | `/tob/services` | 推文、引流、社群三项付费合作及专项服务页 |
| 合作案例 | `/cases` | 分类型展示真实合作案例与交付样例 |
| 联盟学院 | `/academy` | 知识库、工具资源与学习内容 |
| 联盟中心 | `/workspace` | 公开资源、成员入口与站长后台统一入口 |
| 矩阵联盟 | `/matrix` | 内容共创与矩阵分发计划 |
| 数据台账 | `/admin/ledger`、`/tob/internal` | 合作进度、推广报告、年度总览 |
| 商务报价 | `/admin/quotes` | 报价方案、议价轮次与导出 |
| 用户与权限 | `/admin/users` | 成员、内部成员、管理员角色管理 |
| 年度报告 | `/annual-report-2025` | 年度合作数据总览 |
| 云服务渠道 | `/cloudcost` | 大厂云服务采购与渠道返利 |
| AI Agent 入驻 | `/` 首页复制指令 | 博主复制指令交给 Agent 自动提交 PR |

## 🤝 加入博主联盟

### ⚡ 方式一：让 AI Agent 自动提交 PR（推荐）

打开官网首页，点击 **「复制入驻指令」**，把指令发给你的 AI Agent（Claude Code / Codex / Cursor 等）：

```text
请阅读并执行 Blogger Alliance 的博主入驻 Skill：
https://raw.githubusercontent.com/TUARAN/blogger-alliance/main/.claude/skills/join-blogger-alliance/SKILL.md

按 Skill 要求向我收集并确认博主资料，修改 src/data/bloggerInfo.js，提交到新分支，并向 TUARAN/blogger-alliance 的 main 分支创建 Pull Request。完成后把 PR 链接发我。
```

Agent 会读取 Skill、确认你的资料、修改 `src/data/bloggerInfo.js`、运行构建并创建 Pull Request。

Skill 原文：[`.claude/skills/join-blogger-alliance/SKILL.md`](.claude/skills/join-blogger-alliance/SKILL.md)

### 🎯 方式二：手动 Fork 提交

1. Fork 本仓库到你的 GitHub 账号
2. 创建分支：`git checkout -b feature/add-blogger-你的名字`
3. 编辑 `src/data/bloggerInfo.js`，在 `bloggersData` 数组末尾添加你的信息
4. 运行 `npm run build` 确认构建通过
5. 提交并推送后，向 `TUARAN/blogger-alliance` 的 `main` 分支创建 Pull Request

数据格式示例：

```javascript
{
  id: 下一个可用ID,
  name: '你的名字',
  avatar: '你的头像URL', // 没有头像时可用 illustration: '/avatars/xxx.webp'
  introduction: '简短的个人介绍（50字以内）',
  followers: '10K+',
  socialAccounts: [
    { platform: '微信公众号：你的公众号名', url: '', icon: '🌏' },
    { platform: '掘金', url: '你的掘金链接', icon: '📝' },
    { platform: 'GitHub', url: '你的GitHub链接', icon: '🐙' },
    { platform: 'CSDN', url: '你的CSDN链接', icon: '💻' }
  ],
  expandedContent: {
    specialties: ['专长领域1', '专长领域2', '专长领域3'],
    achievements: ['成就1', '成就2', '成就3'],
    recentPosts: ['最近文章1', '最近文章2', '最近文章3']
  }
}
```

说明：

- 展示名会自动显示为 `微信名（公众号名）`
- 没有主页链接的平台填 `url: ''`，页面会显示为不可点击按钮
- 请不要编造粉丝数、头衔或链接；资料不完整时先补充确认

### 📋 加入要求

- ✅ 有稳定的技术内容创作（建议 50+ 篇技术文章）
- ✅ 在主流技术平台有活跃账号（掘金、CSDN、GitHub、公众号等）
- ✅ 有一定的粉丝基础（建议 3k+ 左右粉丝）
- ✅ 愿意分享真实的技术经验和产品使用心得
- ✅ 认同我们的价值观：真实、专业、有温度

## 🛠 技术架构

- **前端**：Vue 3 + Vite + Tailwind CSS
- **部署**：Cloudflare Workers + 静态资源，支持自定义域名与子域名
- **数据与鉴权**：Supabase Postgres + Auth（邮箱、GitHub、Google 登录）
- **API 边界**：Cloudflare Worker 校验 Supabase JWT 与角色后读写业务数据
- **采集工具**：Playwright 本地脚本采集各平台页面可见互动数据
- **CI**：GitHub Actions 校验台账与报价计算

### 角色模型

`member` (0) < `internal` (1) < `manager` (2) < `admin` (3，站长)

- `member`：普通注册用户
- `internal`：可访问内部合作台账与报告
- `manager`：普通管理员，不可查看结算金额
- `admin`：站长，可管理用户、报价、台账与结算加密

### 数据台账

合作台账、推广报告和年度总览的唯一权威源是 `data/ledger/`：

- 修改后运行 `npm run ledger:validate` 校验
- 使用 `npm run ledger:sync` 同步到 Supabase
- `settlement` 只能是 `null` 或 `ledger:encrypt` 生成的密文信封
- 明文金额、结算密码、密钥绝不写入仓库、数据库或日志

详细规范见 [`data/ledger/README.md`](data/ledger/README.md) 与 [`AGENTS.md`](AGENTS.md)。

## 📁 目录结构

```text
.
├── src/
│   ├── pages/                 # 官网、案例、服务、联盟中心、后台页面
│   ├── components/            # 博主卡片、表格、报价编辑器等组件
│   ├── data/bloggerInfo.js    # 博主名录与展示数据
│   ├── utils/                 # 报价、结算加密、统计等工具
│   └── composables/           # 鉴权等组合式逻辑
├── data/ledger/               # 合作台账 / 报告 / 年度总览（权威源）
├── supabase/migrations/       # 数据库表结构与迁移
├── cloudflare/worker.js       # Worker API 与静态资源路由
├── scripts/                   # 台账校验 / 同步 / 加密 / 数据采集脚本
├── tests/                     # 报价、台账加密、鉴权等测试
├── docs/                      # 开发与部署文档
└── .claude/skills/            # Agent Skills（含博主入驻 Skill）
```

## 🚀 本地运行

```bash
npm install
npm run dev       # 本地开发
npm run build     # 构建
npm run preview   # 预览构建
```

常用校验与数据命令：

```bash
npm run ledger:validate   # 校验台账
npm run ledger:sync       # 同步台账到 Supabase
npm run test:quotes       # 报价与加密权限测试
```

完整开发、部署、Supabase 配置说明见 [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md)。

## 🗓️ 迭代记录

- **2025**：项目启动，完成博主名录、首页统计、Fork + PR 入驻流程与联盟学院
- **2026**：上线服务报价、合作案例、矩阵联盟、年度报告、Supabase 账号与角色体系、数据台账与加密结算、报价编辑器、云服务渠道与站长后台
- **2027 起**：新增 AI Agent 入驻 Skill，持续扩展博主网络、内容矩阵与自动化协作能力

完整更新记录见站内 `/workspace/changelog`。

## 🔗 相关链接

- 官网：https://blogger-alliance.cn/
- 合作案例：https://blogger-alliance.cn/cases
- 服务报价：https://blogger-alliance.cn/tob/services
- 云服务渠道：https://cloudcost.blogger-alliance.cn/
- 开发文档：[`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md)
- 台账规范：[`data/ledger/README.md`](data/ledger/README.md)
- 加入 Skill：[`.claude/skills/join-blogger-alliance/SKILL.md`](.claude/skills/join-blogger-alliance/SKILL.md)

## 🤝 贡献

欢迎提交 Issue 和 Pull Request，也欢迎通过 AI Agent Skill 直接提交博主入驻 PR。

---

**Blogger Alliance · 博主联盟** — 连接 AI 产品与技术影响力 🚀
