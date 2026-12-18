import { ARAN_DISTRIBUTOR_URL, SYNCBLOG_ORIGIN } from './externalTools.js'

/**
 * 联盟中心命名约定：
 * - 分区：公开资源 / 成员入口 / 管理工具
 * - 卡片 title：功能名（2–6 字）
 * - 卡片 tag：功能类型（四字短语）
 * - 入口：站内「进入」、外链「打开」；按角色在入口层过滤，路由守卫再做页面级校验
 */

export const WORKSPACE_CTA = {
  enter: '进入',
  open: '打开'
}

export const WORKSPACE_SECTIONS = [
  {
    id: 'public',
    title: '公开资源',
    description: '对外服务、案例、知识内容与正在建设的矩阵联盟。',
    modules: [
      {
        id: 'services',
        title: '服务介绍',
        description: '推文、引流、社群三项付费合作的报价与选型。',
        tag: '品牌合作',
        icon: '🔥',
        to: '/tob/services',
        theme: {
          shadow: 'shadow-emerald-100/40',
          icon: 'bg-emerald-100',
          tag: 'bg-emerald-50 text-emerald-700',
          cta: 'text-emerald-700'
        }
      },
      {
        id: 'cases',
        title: '合作案例',
        description: '已整理的合作案例、服务样例与交付展示。',
        tag: '案例展示',
        icon: '📌',
        to: '/cases',
        theme: {
          shadow: 'shadow-amber-100/40',
          icon: 'bg-amber-100',
          tag: 'bg-amber-50 text-amber-700',
          cta: 'text-amber-700'
        }
      },
      {
        id: 'academy',
        title: '联盟学院',
        description: '学习资料、工具资源与知识沉淀。',
        tag: '知识学习',
        icon: '📚',
        to: { path: '/academy', query: { tab: 'knowledge' } },
        theme: {
          shadow: 'shadow-blue-100/40',
          icon: 'bg-blue-100',
          tag: 'bg-blue-50 text-blue-700',
          cta: 'text-blue-700'
        }
      },
      {
        id: 'matrix',
        title: '矩阵联盟',
        description: '从 KOL 推广升级为全民内容共创与矩阵分发系统。',
        tag: '建设中',
        icon: '🧩',
        to: '/matrix',
        theme: {
          shadow: 'shadow-cyan-100/40',
          icon: 'bg-cyan-100',
          tag: 'bg-cyan-50 text-cyan-700',
          cta: 'text-cyan-700'
        }
      },
      {
        id: 'changelog',
        title: '更新日志',
        description: '按版本与周维度回看联盟中心、服务页、案例与数据底座演进。',
        tag: '产品动态',
        icon: '📝',
        to: '/workspace/changelog',
        theme: {
          shadow: 'shadow-slate-100/40',
          icon: 'bg-slate-100',
          tag: 'bg-slate-100 text-slate-700',
          cta: 'text-slate-700'
        }
      }
    ]
  },
  {
    id: 'member',
    title: '成员入口',
    description: '成员协作、合作数据与外部内容分发工具。',
    modules: [
      {
        id: 'ledger',
        title: '数据台账',
        roles: ['internal', 'manager'],
        description: '合作进度、数据报告与年度总览统一维护入口。',
        tag: '数据管理',
        icon: '🗂️',
        to: '/tob/internal',
        theme: {
          shadow: 'shadow-indigo-100/40',
          icon: 'bg-indigo-100',
          tag: 'bg-indigo-50 text-indigo-700',
          cta: 'text-indigo-700'
        }
      },
      {
        id: 'syncblog',
        title: '同步分发',
        description: '多平台内容同步与分发（2aran.com），配合台账录入独立报告。',
        tag: '外部工具',
        icon: '🔄',
        external: true,
        href: SYNCBLOG_ORIGIN,
        theme: {
          shadow: 'shadow-violet-100/40',
          icon: 'bg-violet-100',
          tag: 'bg-violet-50 text-violet-700',
          cta: 'text-violet-700'
        }
      },
      {
        id: 'aran-distributor',
        title: '东尼分发',
        description: '站长任务台与多平台分发 Skill，已集成在 2aran.com 工具站。',
        tag: '外部工具',
        icon: '📣',
        external: true,
        href: ARAN_DISTRIBUTOR_URL,
        theme: {
          shadow: 'shadow-fuchsia-100/40',
          icon: 'bg-fuchsia-100',
          tag: 'bg-fuchsia-50 text-fuchsia-700',
          cta: 'text-fuchsia-700'
        }
      }
    ]
  },
  {
    id: 'admin',
    title: '站长后台',
    description: '数据台账、运营支撑、商务报价、用户管理与推广工具集中入口。',
    modules: [
      {
        id: 'admin-console',
        title: '站长后台',
        description: '统一管理数据台账、运营支撑、商务报价、用户权限与云服务自推广。',
        tag: '站长专属',
        minRole: 'admin',
        icon: '🛠️',
        to: '/admin',
        theme: {
          shadow: 'shadow-rose-100/40',
          icon: 'bg-rose-100',
          tag: 'bg-rose-50 text-rose-700',
          cta: 'text-rose-700'
        }
      }
    ]
  }
]

export const PUBLIC_MODULE_TITLES = WORKSPACE_SECTIONS[0].modules.map((item) => item.title)
export const INTERNAL_MODULE_TITLES = WORKSPACE_SECTIONS[1].modules.map((item) => item.title)
