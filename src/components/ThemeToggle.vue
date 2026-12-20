<template>
  <el-button text class="theme-toggle" :aria-label="label" :title="label" @click="toggleTheme">
    <el-icon :size="16"><Sunny v-if="theme === 'dark'" /><Moon v-else /></el-icon>
  </el-button>
</template>

<script setup>
import { computed } from 'vue'
import { Moon, Sunny } from '@element-plus/icons-vue'
import { theme, toggleTheme } from '../stores/theme'

const label = computed(() => (theme.value === 'dark' ? '切换到亮色主题' : '切换到暗色主题'))
</script>
