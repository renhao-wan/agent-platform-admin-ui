import { reactive } from 'vue'

const TOKEN_KEY = 'idt_admin_token'
const NAME_KEY = 'idt_admin_name'
const PLATFORM_ROLES_KEY = 'idt_admin_platform_roles'
const BUSINESS_ROLES_KEY = 'idt_admin_business_roles'
const PLATFORM_PERM_KEY = 'idt_admin_platform_permissions'
const BUSINESS_PERM_KEY = 'idt_admin_business_permissions'

/** 当前标签页正在查看的调试会话；随登录态一起清理，避免切换账号后沿用上一个账号的会话 */
export const CHAT_SESSION_KEY = 'idt_admin_chat_session'

function readList(key) {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(key) || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch (_) {
    return []
  }
}

export const auth = reactive({
  token: sessionStorage.getItem(TOKEN_KEY) || '',
  name: sessionStorage.getItem(NAME_KEY) || '',
  platformRoles: readList(PLATFORM_ROLES_KEY),
  businessRoles: readList(BUSINESS_ROLES_KEY),
  platformPermissions: readList(PLATFORM_PERM_KEY),
  businessPermissions: readList(BUSINESS_PERM_KEY)
})

export function setAuth({
  token,
  name,
  platformRoles,
  businessRoles,
  platformPermissions,
  businessPermissions
}) {
  auth.token = token || ''
  auth.name = name || ''
  auth.platformRoles = Array.isArray(platformRoles) ? platformRoles : []
  auth.businessRoles = Array.isArray(businessRoles) ? businessRoles : []
  auth.platformPermissions = Array.isArray(platformPermissions) ? platformPermissions : []
  auth.businessPermissions = Array.isArray(businessPermissions) ? businessPermissions : []
  sessionStorage.setItem(TOKEN_KEY, auth.token)
  sessionStorage.setItem(NAME_KEY, auth.name)
  sessionStorage.setItem(PLATFORM_ROLES_KEY, JSON.stringify(auth.platformRoles))
  sessionStorage.setItem(BUSINESS_ROLES_KEY, JSON.stringify(auth.businessRoles))
  sessionStorage.setItem(PLATFORM_PERM_KEY, JSON.stringify(auth.platformPermissions))
  sessionStorage.setItem(BUSINESS_PERM_KEY, JSON.stringify(auth.businessPermissions))
}

export function clearAuth() {
  auth.token = ''
  auth.name = ''
  auth.platformRoles = []
  auth.businessRoles = []
  auth.platformPermissions = []
  auth.businessPermissions = []
  sessionStorage.removeItem(TOKEN_KEY)
  sessionStorage.removeItem(NAME_KEY)
  sessionStorage.removeItem(PLATFORM_ROLES_KEY)
  sessionStorage.removeItem(BUSINESS_ROLES_KEY)
  sessionStorage.removeItem(PLATFORM_PERM_KEY)
  sessionStorage.removeItem(BUSINESS_PERM_KEY)
  sessionStorage.removeItem(CHAT_SESSION_KEY)
}

function permMatches(granted, required) {
  if (!granted || !required) return false
  if (granted === '*' || granted === required) return true
  return granted.endsWith(':*') && required.startsWith(granted.slice(0, -1))
}

/** 管理后台菜单与路由只检查平台管理权限，业务工具权限不参与管理端鉴权。 */
export function hasPerm(permission) {
  return auth.platformPermissions.some(p => permMatches(p, permission))
}

export function hasAnyPerm(permissions) {
  return (permissions || []).some(p => hasPerm(p))
}
