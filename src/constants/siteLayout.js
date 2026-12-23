const SITE_SHELL_PADDING = 'px-5 sm:px-6 md:px-8 lg:px-10'

/** 顶栏 AppNav 内层：略宽于正文，大屏上多留呼吸感 */
export const SITE_NAV_SHELL = `mx-auto w-full max-w-7xl ${SITE_SHELL_PADDING}`

/** 主内容区（合作案例、联盟中心、站长后台等）统一宽度 */
export const SITE_CONTENT_SHELL = `mx-auto w-full max-w-5xl ${SITE_SHELL_PADDING}`

/** 站长台账等宽表格页：与顶栏同宽，避免表格挤压 */
export const SITE_ADMIN_CONTENT_SHELL = `mx-auto w-full max-w-7xl ${SITE_SHELL_PADDING}`