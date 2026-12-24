<template>
  <div class="login-wrap">
    <aside class="login-aside">
      <div class="login-brand">
        <BrandMark class="brand-mark" />
        <div>
          <div class="name">企业 AI 接入平台</div>
          <div class="role">管理后台</div>
        </div>
      </div>
      <div class="login-intro">
        <h2>员工说一句话，<br>AI 去操作公司内部的业务系统</h2>
        <p>业务系统不做 AI 改造，提供 OpenAPI 契约即可把接口注册为工具；模型由平台统一供给，敏感操作需要人工确认。</p>
        <ul class="login-facts">
          <li><span class="fact-key">契约对账</span><span>按来源拉取 OpenAPI 契约，自动收敛可用工具</span></li>
          <li><span class="fact-key">调用前鉴权</span><span>工具转发前按权限集合判权，无权调用不会触达业务系统</span></li>
          <li><span class="fact-key">人工确认</span><span>敏感操作挂起，等待发起人批准或拒绝</span></li>
        </ul>
      </div>
      <div class="login-foot">终端用户入口为飞书机器人；本控制台供管理员、运维与对话调试使用。</div>
    </aside>

    <main class="login-main">
      <ThemeToggle class="login-theme" />
      <div class="login-card">
        <h1>登录管理后台</h1>
        <div class="sub">使用平台账号登录，进入对话调试与平台治理。</div>
        <el-form :model="form" label-position="top" @submit.prevent="submit">
          <el-form-item label="用户名">
            <el-input v-model="form.username" autocomplete="username" placeholder="请输入用户名" />
          </el-form-item>
          <el-form-item label="密码">
            <el-input v-model="form.password" type="password" show-password autocomplete="current-password"
                      placeholder="请输入密码" @keyup.enter="submit" />
          </el-form-item>
          <div v-if="error" class="login-error" role="alert">{{ error }}</div>
          <el-button type="primary" class="login-submit" :loading="loading" @click="submit">登录</el-button>
        </el-form>
        <div class="login-note">账号由管理员在「用户管理」中创建；无法登录请联系管理员。</div>
      </div>
    </main>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BrandMark from '../components/BrandMark.vue'
import ThemeToggle from '../components/ThemeToggle.vue'
import { request } from '../api/http'
import { setAuth } from '../stores/auth'

const route = useRoute()
const router = useRouter()
const form = reactive({ username: '', password: '' })
const loading = ref(false)
const error = ref('')

async function submit() {
  if (!form.username.trim() || !form.password) {
    error.value = '请输入用户名和密码'
    return
  }
  loading.value = true
  error.value = ''
  try {
    const result = await request('/api/v1/auth/login', {
      method: 'POST',
      body: { username: form.username.trim(), password: form.password }
    })
    setAuth({
      token: result.token,
      name: form.username.trim(),
      platformRoles: result.platformRoles,
      businessRoles: result.businessRoles,
      platformPermissions: result.platformPermissions,
      businessPermissions: result.businessPermissions
    })
    const redirect = typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/')
      ? route.query.redirect : '/chat'
    router.replace(redirect)
  } catch (e) {
    error.value = e.message || '登录失败'
  } finally {
    loading.value = false
  }
}
</script>
