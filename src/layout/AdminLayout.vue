<template>
  <div class="layout" :class="{ 'sidebar-collapsed': collapsed }">
    <aside class="sidebar">
      <div class="brand-box">
        <BrandMark class="brand-mark" />
        <div class="brand-text">
          <div class="brand-title">企业 AI 接入平台</div>
          <div class="brand-sub">管理后台</div>
        </div>
      </div>
      <NavMenu :collapsed="collapsed" />
      <div class="sidebar-foot">面向存量业务系统的企业 AI 接入平台。终端用户入口为飞书机器人。</div>
    </aside>

    <header class="topbar">
      <el-button
        text
        class="fold-btn"
        :aria-label="collapsed ? '展开侧栏' : '收起侧栏'"
        :title="collapsed ? '展开侧栏' : '收起侧栏'"
        @click="toggleSidebar"
      >
        <el-icon :size="16"><DArrowRight v-if="collapsed" /><DArrowLeft v-else /></el-icon>
      </el-button>
      <div class="crumb">
        <span>{{ groupLabel }}</span>
        <span class="sep">/</span>
        <span class="current">{{ route.meta.title || '管理后台' }}</span>
      </div>
      <span class="spacer" />
      <ThemeToggle />
      <el-dropdown trigger="click" placement="bottom-end" @command="onAccountCommand">
        <button type="button" class="account-trigger" aria-label="账号菜单">
          <span class="avatar">{{ initial }}</span>
          <span class="account-info">
            <span class="account-name">{{ auth.name || '—' }}</span>
            <span class="account-role">{{ roleLabel }}</span>
          </span>
          <el-icon class="account-caret" :size="12"><ArrowDown /></el-icon>
        </button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item command="password">
              <el-icon><Lock /></el-icon>修改密码
            </el-dropdown-item>
            <el-dropdown-item command="logout" divided>
              <el-icon><SwitchButton /></el-icon>退出登录
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </header>

    <div class="mobile-bar">
      <el-button text class="menu-btn" aria-label="打开导航" @click="mobileOpen = true">
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <path d="M2.5 4.5h13M2.5 9h13M2.5 13.5h13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
      </el-button>
      <span class="mobile-title">{{ route.meta.title || '管理后台' }}</span>
      <ThemeToggle />
      <span class="avatar">{{ initial }}</span>
    </div>

    <main class="sheet">
      <router-view />
    </main>

    <el-drawer v-model="mobileOpen" append-to-body direction="ltr" size="272px" :with-header="false" class="nav-drawer">
      <div class="drawer-inner">
        <div class="brand-box">
          <BrandMark class="brand-mark" />
          <div class="brand-text">
            <div class="brand-title">企业 AI 接入平台</div>
            <div class="brand-sub">管理后台</div>
          </div>
        </div>
        <NavMenu @navigate="mobileOpen = false" />
        <div class="drawer-foot">
          <span class="avatar">{{ initial }}</span>
          <div class="drawer-user">
            <div class="account-name">{{ auth.name || '—' }}</div>
            <div class="account-role">{{ roleLabel }}</div>
          </div>
          <el-button text class="logout-btn" @click="openPasswordFromDrawer">修改密码</el-button>
          <el-button text class="logout-btn" @click="logout">退出登录</el-button>
        </div>
      </div>
    </el-drawer>

    <ChangePasswordDialog v-model="passwordOpen" />
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowDown, DArrowLeft, DArrowRight, Lock, SwitchButton } from '@element-plus/icons-vue'
import BrandMark from '../components/BrandMark.vue'
import ChangePasswordDialog from '../components/ChangePasswordDialog.vue'
import NavMenu from '../components/NavMenu.vue'
import ThemeToggle from '../components/ThemeToggle.vue'
import { auth, clearAuth } from '../stores/auth'

const SIDEBAR_COLLAPSED_KEY = 'idt_admin_sidebar_collapsed'

const route = useRoute()
const router = useRouter()
const mobileOpen = ref(false)
const passwordOpen = ref(false)
const collapsed = ref(localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1')

const ROLE_LABELS = { ADMIN: '管理员' }

const groupLabel = computed(() => {
  const path = route.path
  if (path === '/chat') return '工作台'
  if (path === '/sources' || path === '/tools' || path === '/business-roles') return '业务接入'
  if (path === '/models') return '平台设置'
  return '身份与访问'
})

const roleLabel = computed(() => {
  const names = (auth.platformRoles || []).map(r => ROLE_LABELS[r] || r)
  return names.length ? names.join('、') : '—'
})

const initial = computed(() => (auth.name || '?').trim().slice(0, 1).toUpperCase())

function toggleSidebar() {
  collapsed.value = !collapsed.value
  localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed.value ? '1' : '0')
}

function openPasswordFromDrawer() {
  mobileOpen.value = false
  passwordOpen.value = true
}

function onAccountCommand(command) {
  if (command === 'password') {
    passwordOpen.value = true
  } else if (command === 'logout') {
    logout()
  }
}

function logout() {
  mobileOpen.value = false
  clearAuth()
  router.replace('/login')
}
</script>
