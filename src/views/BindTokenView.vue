<template>
  <div class="bind-page">
    <div class="bind-card">
      <div class="bind-head">
        <BrandMark class="bind-mark" />
        <div>
          <h1>绑定个人令牌</h1>
          <div class="bind-sub">企业 AI 接入平台 · 每用户令牌</div>
        </div>
      </div>

      <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" style="margin-top:16px" />

      <el-result v-else-if="oauthSuccess" icon="success" title="个人令牌绑定成功" style="padding-top:10px"
                 :sub-title="`系统 ${oauthSuccess.sourceKey} · 后台用户名：${oauthSuccess.username}`">
        <template #extra>
          <div class="hint" style="line-height:1.7">已通过业务系统授权完成绑定，可以关闭本页面并回到飞书继续使用。</div>
        </template>
      </el-result>

      <div v-else-if="loading" class="bind-loading">正在校验绑定链接…</div>

      <template v-else-if="info">
        <div class="bind-meta">
          <div><span class="bind-label">业务系统</span><span class="mono">{{ info.sourceKey }}</span></div>
          <div v-if="info.platformUsername"><span class="bind-label">平台用户</span>{{ info.platformUsername }}</div>
          <div v-if="info.backendUsername">
            <span class="bind-label">当前绑定</span>
            {{ info.backendUsername }}
            <el-tag size="small" :type="info.status === 'ACTIVE' ? 'success' : 'info'" style="margin-left:6px">
              {{ info.status === 'ACTIVE' ? '有效' : '已失效' }}
            </el-tag>
          </div>
          <div><span class="bind-label">链接有效期至</span>{{ formatWhen(info.expiresAt) }}</div>
        </div>

        <el-result v-if="bound" icon="success" title="个人令牌绑定成功"
                   :sub-title="`后台用户名：${bound.backendUsername}`">
          <template #extra>
            <div class="hint" style="line-height:1.7">可以关闭本页面，回到飞书继续使用。令牌已加密保存，管理员也无法查看原文。</div>
          </template>
        </el-result>

        <template v-else>
          <el-alert v-if="info.oauthError" :title="info.oauthError" type="error" show-icon :closable="false"
                    style="margin-top:14px" />
          <template v-if="info.oauthAvailable">
            <el-alert type="info" :closable="false" show-icon style="margin-top:14px"
                      title="该业务系统支持 OAuth 授权登录，可直接跳转授权" />
            <el-button type="primary" size="large" style="width:100%;margin-top:12px" @click="startOAuth">
              通过 {{ info.sourceKey }} 账号授权绑定
            </el-button>
            <el-divider>或粘贴个人令牌</el-divider>
          </template>
          <el-alert v-else type="info" :closable="false" show-icon style="margin-top:14px"
                    title="请粘贴你在该业务系统的个人令牌，平台会先校验有效性，再加密保存；链接仅可使用一次。" />
          <el-form label-position="top" style="margin-top:14px" @submit.prevent="submit">
            <el-form-item label="个人令牌" required>
              <el-input v-model="token" type="password" show-password autocomplete="off"
                        placeholder="粘贴个人令牌（Token / API Key）" @keyup.enter="submit" />
            </el-form-item>
          </el-form>
          <el-alert v-if="submitError" :title="submitError" type="error" show-icon :closable="false" style="margin-bottom:12px" />
          <el-button size="large" :type="info.oauthAvailable ? 'default' : 'primary'" style="width:100%"
                     :loading="submitting" @click="submit">
            校验并绑定
          </el-button>
          <div class="hint" style="margin-top:12px;line-height:1.6">
            链接仅对发起申请的飞书用户有效，请勿转发；若已过期，请在飞书重新发送 <span class="mono">/bind</span> 获取新链接。
          </div>
        </template>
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
const token = ref('')
const submitting = ref(false)
const submitError = ref('')
const bound = ref(null)
const oauthSuccess = ref(null)

async function load() {
  loading.value = true
  loadError.value = ''
  const oauth = String(route.query.oauth || '')
  if (oauth === 'success') {
    loading.value = false
    oauthSuccess.value = {
      sourceKey: String(route.query.sourceKey || ''),
      username: String(route.query.username || '—')
    }
    return
  }
  if (oauth === 'error') {
    loading.value = false
    loadError.value = String(route.query.message || '授权绑定失败，请在飞书重新发送 /bind 获取新的链接')
    return
  }
  if (!code) {
    loading.value = false
    loadError.value = '绑定链接缺少绑定码，请在飞书重新发送 /bind 获取新的链接。'
    return
  }
  try {
    info.value = await request(`/api/v1/user-tokens/bind/${encodeURIComponent(code)}`, {
      publicEndpoint: true
    })
  } catch (e) {
    loadError.value = e.message || '绑定链接无效或已过期，请在飞书重新发送 /bind 获取新的链接。'
  } finally {
    loading.value = false
  }
}

function startOAuth() {
  window.location.href = `/api/v1/user-tokens/oauth/authorize?code=${encodeURIComponent(code)}`
}

async function submit() {
  const value = token.value.trim()
  if (!value) {
    submitError.value = '请粘贴个人令牌'
    return
  }
  submitting.value = true
  submitError.value = ''
  try {
    bound.value = await request(`/api/v1/user-tokens/bind/${encodeURIComponent(code)}`, {
      method: 'POST',
      body: { token: value },
      publicEndpoint: true
    })
    token.value = ''
  } catch (e) {
    submitError.value = e.message || '绑定失败，请稍后重试'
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
