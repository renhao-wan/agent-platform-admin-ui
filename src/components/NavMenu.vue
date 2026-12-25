<template>
  <nav class="nav" aria-label="主导航">
    <div v-for="group in groups" :key="group.label" class="nav-group">
      <div class="nav-group-label">{{ group.label }}</div>
      <el-tooltip
        v-for="item in group.items"
        :key="item.to"
        :content="item.label"
        placement="right"
        :disabled="!collapsed"
        :show-after="150"
        :offset="10"
      >
        <router-link
          :to="item.to"
          class="nav-item"
          :class="{ 'is-active': route.path === item.to }"
          :aria-label="item.label"
          @click="emit('navigate')"
        >
          <el-icon><component :is="item.icon" /></el-icon>
          <span class="nav-label">{{ item.label }}</span>
        </router-link>
      </el-tooltip>
    </div>
  </nav>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import {
  Avatar,
  ChatDotRound,
  Connection,
  Cpu,
  Key,
  Lock,
  Monitor,
  Postcard,
  Share,
  Tools,
  User,
  UserFilled
} from '@element-plus/icons-vue'
import { hasPerm } from '../stores/auth'

defineProps({
  collapsed: { type: Boolean, default: false }
})

const emit = defineEmits(['navigate'])
const route = useRoute()

const allGroups = [
  {
    label: '工作台',
    items: [
      { to: '/chat', label: '对话调试', icon: ChatDotRound }
    ]
  },
  {
    label: '业务接入',
    items: [
      { to: '/sources', label: '契约来源', icon: Connection, perm: 'admin:sources' },
      { to: '/tools', label: '工具目录', icon: Tools, perm: 'admin:tools' },
      { to: '/business-roles', label: '业务角色', icon: UserFilled, perm: 'admin:tool-permissions' }
    ]
  },
  {
    label: '身份与访问',
    items: [
      { to: '/identities', label: '入站身份绑定', icon: Postcard, perm: 'admin:identities' },
      { to: '/clients', label: '调用方', icon: Monitor, perm: 'admin:clients' },
      { to: '/mappings', label: '业务系统映射', icon: Share, perm: 'admin:mappings' },
      { to: '/shared-accounts', label: '共享服务账号', icon: Avatar, perm: 'admin:sources' },
      { to: '/user-tokens', label: '个人令牌绑定', icon: Key, perm: 'admin:user-tokens' },
      { to: '/users', label: '用户管理', icon: User, perm: 'admin:users' },
      { to: '/rbac', label: '平台角色', icon: Lock, perm: 'admin:rbac' }
    ]
  },
  {
    label: '平台设置',
    items: [
      { to: '/models', label: '模型配置', icon: Cpu, perm: 'admin:models' }
    ]
  }
]

const groups = computed(() =>
  allGroups
    .map(group => ({
      ...group,
      items: group.items.filter(item => !item.perm || hasPerm(item.perm))
    }))
    .filter(group => group.items.length)
)
</script>
