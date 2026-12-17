import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'
import AppNav from './components/AppNav.vue'
import AuthNavActions from './components/AuthNavActions.vue'
import { useAuth, hasMinimumRole } from './composables/useAuth.js'
import { CLOUDCOST_PATH, isCloudCostHost } from './utils/cloudcostHost.js'
import './style.css'

/**
 * 路由权限策略：
 * - meta.requires = 'auth'     → 仅需登录
 * - meta.requires = 'internal' → 仅内部成员、普通管理员与站长可进入
 * - meta.requires = 'admin'    → 仅站长可进入
 * - meta.guestOnly = true      → 已登录用户自动跳转工作台
 * 权限在路由入口统一拦截；页面内部不再叠加角色判断。
 */

// 路由配置
const routes = [
  { path: '/', component: () => import('./pages/tob/index.vue') },
  { path: '/tob', redirect: '/' },
  { path: '/cases', component: () => import('./pages/cases/index.vue') },
  { path: '/cases/tweet', component: () => import('./pages/cases/tweet.vue') },
  { path: '/cases/cpc', component: () => import('./pages/cases/cpc.vue') },
  { path: '/cases/community', component: () => import('./pages/cases/community.vue') },
  { path: '/cases/ai-access', component: () => import('./pages/cases/ai-access.vue') },
  { path: '/cases/oversea-cloud', component: () => import('./pages/cases/oversea-cloud.vue') },
  { path: '/cases/enterprise-cloud', component: () => import('./pages/cases/enterprise-cloud.vue') },
  {
    path: '/tob/internal',
    component: () => import('./pages/tob/internal.vue'),
    meta: { requires: 'internal' }
  },
  {
    path: '/tob/quotes',
    redirect: '/admin/quotes'
  },
  {
    path: '/workspace/quotes',
    redirect: '/admin/quotes'
  },
  {
    path: '/admin',
    redirect: '/admin/ledger'
  },
  {
    path: '/admin/ledger',
    component: () => import('./pages/admin/ledger.vue'),
    meta: { requires: 'admin' }
  },
  {
    path: '/admin/quotes',
    component: () => import('./pages/admin/quotes.vue'),
    meta: { requires: 'admin' }
  },
  {
    path: '/admin/users',
    component: () => import('./pages/admin/users.vue'),
    meta: { requires: 'admin' }
  },
  {
    path: '/admin/cloud-promo',
    component: () => import('./pages/admin/cloud-promo/index.vue'),
    meta: { requires: 'admin' }
  },
  {
    path: '/admin/devices',
    component: () => import('./pages/admin/devices.vue'),
    meta: { requires: 'admin' }
  },
  {
    path: '/tob/deals',
    redirect: (to) => ({ path: '/tob/internal', query: { ...to.query, tab: 'deals' } })
  },
  {
    path: '/tob/reports',
    redirect: (to) => ({ path: '/tob/internal', query: { ...to.query, tab: 'reports' } })
  },
  {
    path: '/tob/reports/:id',
    component: () => import('./pages/tob/report-detail.vue'),
    meta: { requires: 'internal' }
  },
  { path: '/tob/services', component: () => import('./pages/tob/services/index.vue') },
  { path: '/tob/services/tweet', component: () => import('./pages/tob/services/tweet.vue') },
  { path: '/tob/services/cpc', component: () => import('./pages/tob/services/cpc.vue') },
  { path: '/tob/services/community', component: () => import('./pages/tob/services/community.vue') },
  { path: '/tob/services/ai-access', component: () => import('./pages/tob/services/ai-access.vue') },
  { path: '/tob/services/oversea-cloud', component: () => import('./pages/tob/services/oversea-cloud.vue') },
  { path: '/tob/services/cloud-cost', component: () => import('./pages/tob/services/cloud-cost.vue') },
  { path: '/tob/services/enterprise-cloud', redirect: '/tob/services/cloud-cost' },
  { path: '/cloudcost', component: () => import('./pages/cloudcost/index.vue') },
  { path: '/matrix', component: () => import('./pages/matrix/index.vue') },
  { path: '/matrix/earn', component: () => import('./pages/matrix/earn.vue') },
  {
    path: '/annual-report-2025',
    component: () => import('./pages/annual-report/index.vue'),
    meta: { requires: 'internal' }
  },
  { path: '/workspace', component: () => import('./pages/workspace/index.vue') },
  { path: '/workspace/changelog', component: () => import('./pages/workspace/changelog.vue') },
  {
    path: '/workspace/internal-data-admin',
    redirect: '/admin/ledger'
  },
  { path: '/workspace/web-llm', component: () => import('./pages/workspace/web-llm/index.vue') },
  {
    path: '/workspace/users',
    redirect: '/admin/users'
  },
  {
    path: '/workspace/cloud-promo',
    redirect: '/admin/cloud-promo'
  },
  { path: '/auth/login', component: () => import('./pages/auth/login.vue'), meta: { guestOnly: true } },
  { path: '/auth/register', component: () => import('./pages/auth/register.vue'), meta: { guestOnly: true } },
  { path: '/auth/confirm', component: () => import('./pages/auth/confirm.vue') },
  { path: '/privacy', component: () => import('./pages/privacy/index.vue') },
  {
    path: '/account',
    component: () => import('./pages/account/index.vue'),
    meta: { requires: 'auth' }
  },
  { path: '/ecosystem', component: () => import('./pages/ecosystem-position/index.vue') },
  { path: '/why-us', component: () => import('./pages/why-us/index.vue') },
  { path: '/toc', component: () => import('./pages/toc/index.vue') },
  { path: '/academy', component: () => import('./pages/academy/index.vue') },
  { path: '/:pathMatch(.*)*', component: () => import('./pages/not-found/index.vue') }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) {
      return savedPosition
    }

    if (to.hash) {
      const target = document.querySelector(to.hash)

      if (target) {
        const topOffset = 88

        return {
          top: target.getBoundingClientRect().top + window.scrollY - topOffset,
          left: 0,
          behavior: 'smooth'
        }
      }

      return {
        el: to.hash,
        top: 0,
        behavior: 'smooth'
      }
    }

    return {
      top: 0,
      left: 0,
      behavior: 'auto'
    }
  }
})

router.beforeEach(async (to) => {
  if (isCloudCostHost()) {
    if (to.path === '/') {
      return CLOUDCOST_PATH
    }

    // /tob 已重定向到 /，这里只需要拦截 /tob/ 子路径回到主站
    if (to.path.startsWith('/tob/')) {
      window.location.assign(`https://blogger-alliance.cn${to.fullPath}`)
      return false
    }
  }

  // Public pages do not need a session. Waiting for Supabase here keeps the
  // router-view empty until auth-config, session refresh and profile load finish.
  if (!to.meta.requires && !to.meta.guestOnly) {
    return true
  }

  const { initAuth, isAuthenticated, isSupabaseConfigured, role } = useAuth()
  await initAuth()

  if (!isSupabaseConfigured.value) {
    return true
  }

  const requires = to.meta.requires

  if (requires) {
    if (!isAuthenticated.value) {
      return {
        path: '/auth/login',
        query: { redirect: to.fullPath }
      }
    }

    if (requires === 'admin' && !hasMinimumRole(role.value, 'admin')) {
      return { path: '/workspace' }
    }

    if (requires === 'internal' && !hasMinimumRole(role.value, 'internal')) {
      return { path: '/workspace' }
    }
  }

  if (to.path === '/tob/internal' && hasMinimumRole(role.value, 'admin')) {
    return { path: '/admin/ledger', query: to.query }
  }

  if (to.meta.guestOnly && isAuthenticated.value) {
    return '/workspace'
  }

  return true
})

const app = createApp(App)
app.use(router)
app.component('AppNav', AppNav)
app.component('AuthNavActions', AuthNavActions)

const { initAuth } = useAuth()
app.mount('#app')
// Populate the navigation's account state without blocking the first paint.
void initAuth().catch((error) => {
  console.error('Authentication initialization failed', error)
})
