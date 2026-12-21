import { reactive } from 'vue'

const TOKEN_KEY = 'idt_admin_token'
const NAME_KEY = 'idt_admin_name'
const ROLES_KEY = 'idt_admin_roles'
const PERM_KEY = 'idt_admin_permissions'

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
  roles: readList(ROLES_KEY),
  permissions: readList(PERM_KEY)
})

export function setAuth({ token, name, roles, permissions }) {
  auth.token = token || ''
  auth.name = name || ''
  auth.roles = Array.isArray(roles) ? roles : []
  auth.permissions = Array.isArray(permissions) ? permissions : []
  sessionStorage.setItem(TOKEN_KEY, auth.token)
  sessionStorage.setItem(NAME_KEY, auth.name)
  sessionStorage.setItem(ROLES_KEY, JSON.stringify(auth.roles))
  sessionStorage.setItem(PERM_KEY, JSON.stringify(auth.permissions))
}

export function clearAuth() {
  auth.token = ''
  auth.name = ''
  auth.roles = []
  auth.permissions = []
  sessionStorage.removeItem(TOKEN_KEY)
  sessionStorage.removeItem(NAME_KEY)
  sessionStorage.removeItem(ROLES_KEY)
  sessionStorage.removeItem(PERM_KEY)
  sessionStorage.removeItem(CHAT_SESSION_KEY)
}

function permMatches(granted, required) {
  if (!granted || !required) return false
  if (granted === '*' || granted === required) return true
  return granted.endsWith(':*') && required.startsWith(granted.slice(0, -1))
}

export function hasPerm(permission) {
  return auth.permissions.some(p => permMatches(p, permission))
}

export function hasAnyPerm(permissions) {
  return (permissions || []).some(p => hasPerm(p))
}
