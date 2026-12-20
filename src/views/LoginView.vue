<template>
  <div class="login-wrap">
    <aside class="login-aside">
      <div class="login-brand">
        <BrandMark class="brand-mark" />
        <div>
          <div class="name">AI 助手平台</div>
          <div class="role">管理后台</div>
        </div>
      </div>
      <div class="login-intro">
        <h2>让存量业务系统接上 AI，而不改业务代码。</h2>
        <p>业务系统只在 OpenAPI 契约里声明权限与敏感操作，平台负责对账出工具、执行点鉴权与人工确认。</p>
        <ul class="login-facts">
          <li><span class="fact-key">契约对账</span><span>业务系统暴露契约，平台自动收敛出可用工具</span></li>
          <li><span class="fact-key">执行点鉴权</span><span>权限闸门在转发前拦下无权调用</span></li>
          <li><span class="fact-key">人工确认</span><span>敏感操作挂起，等待发起人明确批准</span></li>
        </ul>
      </div>
      <div class="login-foot">终端用户入口是飞书机器人；本控制台仅用于管理员、运维与本地对话调试。</div>
    </aside>

    <main class="login-main">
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
        <div class="login-note">账号由管理员在「用户管理」中创建；忘记密码请联系管理员重置。</div>
      </div>
    </main>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BrandMark from '../components/BrandMark.vue'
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
      role: result.role,
      permissions: result.permissions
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
