import { createRouter, createWebHistory } from 'vue-router'
import { auth, clearAuth, hasPerm, setAuth } from './stores/auth'
import { request } from './api/http'
import AdminLayout from './layout/AdminLayout.vue'
import LoginView from './views/LoginView.vue'
import BindTokenView from './views/BindTokenView.vue'
import BindAccountView from './views/BindAccountView.vue'
import ChatView from './views/ChatView.vue'
import UsersView from './views/UsersView.vue'
import RbacView from './views/RbacView.vue'
import BusinessRolesView from './views/BusinessRolesView.vue'
import MappingsView from './views/MappingsView.vue'
import IdentitiesView from './views/IdentitiesView.vue'
import ClientsView from './views/ClientsView.vue'
import SourcesView from './views/SourcesView.vue'
import ToolsView from './views/ToolsView.vue'
import ModelsView from './views/ModelsView.vue'
import UserTokensView from './views/UserTokensView.vue'
import SharedAccountsView from './views/SharedAccountsView.vue'

const routes = [
  { path: '/login', component: LoginView, meta: { public: true } },
  { path: '/bind-token', component: BindTokenView, meta: { public: true } },
  { path: '/bind-account', component: BindAccountView, meta: { public: true } },
  {
    path: '/',
    component: AdminLayout,
    redirect: '/chat',
    children: [
      { path: 'chat', component: ChatView, meta: { title: '对话调试' } },
      { path: 'users', component: UsersView, meta: { title: '用户管理', perm: 'admin:users' } },
      { path: 'rbac', component: RbacView, meta: { title: '平台角色', perm: 'admin:rbac' } },
      { path: 'business-roles', component: BusinessRolesView, meta: { title: '业务角色', perm: 'admin:tool-permissions' } },
      { path: 'mappings', component: MappingsView, meta: { title: '业务系统映射', perm: 'admin:mappings' } },
      { path: 'shared-accounts', component: SharedAccountsView, meta: { title: '共享服务账号', perm: 'admin:sources' } },
      { path: 'identities', component: IdentitiesView, meta: { title: '入站身份绑定', perm: 'admin:identities' } },
      { path: 'user-tokens', component: UserTokensView, meta: { title: '个人令牌绑定', perm: 'admin:user-tokens' } },
      { path: 'clients', component: ClientsView, meta: { title: '调用方', perm: 'admin:clients' } },
      { path: 'sources', component: SourcesView, meta: { title: '契约来源', perm: 'admin:sources' } },
      { path: 'tools', component: ToolsView, meta: { title: '工具目录', perm: 'admin:tools' } },
      { path: 'models', component: ModelsView, meta: { title: '模型配置', perm: 'admin:models' } }
    ]
  },
  { path: '/:pathMatch(.*)*', redirect: '/chat' }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach(async to => {
  if (to.meta.public) {
    return true
  }
  if (!auth.token) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }
  try {
    const me = await request('/api/v1/me')
    setAuth({
      token: auth.token,
      name: me.username || auth.name,
      platformRoles: me.platformRoles || [],
      businessRoles: me.businessRoles || [],
      platformPermissions: me.platformPermissions || [],
      businessPermissions: me.businessPermissions || []
    })
  } catch (_) {
    // 权限快照刷新失败（网络/服务端故障）：清空登录态回登录页，绝不静默沿用旧权限继续导航
    clearAuth()
    return { path: '/login', query: { redirect: to.fullPath } }
  }
  if (to.meta.perm && !hasPerm(to.meta.perm)) {
    return '/chat'
  }
  return true
})

export default router
