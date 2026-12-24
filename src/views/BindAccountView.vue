<template>
  <div class="bind-page">
    <div class="bind-card">
      <div class="bind-head">
        <BrandMark class="bind-mark" />
        <div>
          <h1>绑定飞书账号</h1>
          <div class="bind-sub">企业 AI 接入平台 · 入站身份自助绑定</div>
        </div>
      </div>

      <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" style="margin-top:16px" />

      <el-result v-else-if="bound" icon="success" title="绑定成功" :sub-title="`平台账号：${bound.username}`">
        <template #extra>
          <div class="hint" style="line-height:1.7">可以关闭本页面，回到飞书继续对话。</div>
        </template>
      </el-result>

      <div v-else-if="loading" class="bind-loading">正在校验绑定链接…</div>

      <template v-else-if="info">
        <div class="bind-meta">
          <div><span class="bind-label">飞书身份</span>{{ info.providerLabel }}</div>
          <div><span class="bind-label">链接有效期至</span>{{ formatWhen(info.expiresAt) }}</div>
        </div>
        <el-alert type="info" :closable="false" show-icon style="margin-top:14px"
                  title="请输入你的平台账号用户名和密码，验证通过后当前飞书账号将绑定到该平台账号；链接仅可使用一次。" />
        <el-form label-position="top" style="margin-top:14px" @submit.prevent="submit">
          <el-form-item label="平台账号" required>
            <el-input v-model="username" autocomplete="username" placeholder="平台账号用户名" @keyup.enter="submit" />
          </el-form-item>
          <el-form-item label="密码" required>
            <el-input v-model="password" type="password" show-password autocomplete="current-password"
                      placeholder="平台账号密码" @keyup.enter="submit" />
          </el-form-item>
        </el-form>
        <el-alert v-if="submitError" :title="submitError" type="error" show-icon :closable="false" style="margin-bottom:12px" />
        <el-button size="large" type="primary" style="width:100%" :loading="submitting" @click="submit">
          验证并绑定
        </el-button>
        <div class="hint" style="margin-top:12px;line-height:1.6">
          链接仅对发起消息的飞书用户有效，请勿转发；若已过期，请回到飞书重新给机器人发消息获取新链接。
        </div>
      </template>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { request, formatWhen } from '../api/http'
import BrandMark from '../components/BrandMark.vue'

const route = useRoute()
const code = String(route.query.code || '').trim()
const loading = ref(true)
const loadError = ref('')
const info = ref(null)
const username = ref('')
const password = ref('')
const submitting = ref(false)
const submitError = ref('')
const bound = ref(null)

async function load() {
  loading.value = true
  loadError.value = ''
  if (!code) {
    loading.value = false
    loadError.value = '绑定链接缺少绑定码，请回到飞书重新发送消息获取新链接。'
    return
  }
  try {
    info.value = await request(`/api/v1/identity-bind/${encodeURIComponent(code)}`, { publicEndpoint: true })
  } catch (e) {
    loadError.value = e.message || '绑定链接已失效，请回到飞书重新发送消息获取新链接。'
  } finally {
    loading.value = false
  }
}

async function submit() {
  if (!username.value.trim() || !password.value) {
    submitError.value = '请输入平台账号用户名和密码'
    return
  }
  submitting.value = true
  submitError.value = ''
  try {
    bound.value = await request(`/api/v1/identity-bind/${encodeURIComponent(code)}`, {
      method: 'POST',
      publicEndpoint: true,
      body: { username: username.value.trim(), password: password.value }
    })
  } catch (e) {
    submitError.value = e.message || '绑定失败，请重试'
  } finally {
    submitting.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.bind-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: var(--frame);
}
.bind-card {
  width: 100%;
  max-width: 520px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 26px 28px;
}
.bind-head {
  display: flex;
  align-items: center;
  gap: 12px;
}
.bind-mark {
  width: 36px;
  height: 36px;
}
.bind-head h1 {
  margin: 0;
  font-size: 20px;
}
.bind-sub {
  color: var(--muted);
  font-size: 13px;
  margin-top: 2px;
}
.bind-loading {
  padding: 36px 0;
  text-align: center;
  color: var(--muted);
}
.bind-meta {
  margin-top: 18px;
  padding: 14px 16px;
  border-radius: 10px;
  background: var(--raised);
  display: grid;
  gap: 8px;
  font-size: 14px;
}
.bind-label {
  display: inline-block;
  width: 110px;
  color: var(--muted);
}
</style>
