<template>
  <div class="page-card">
    <div class="page-head">
      <div>
        <h1>模型配置</h1>
        <div class="sub">
          对话模型保存在平台数据库，保存后下一次请求即生效，无需重启。API Key 只写不读：留空表示保持原密钥不变。
        </div>
      </div>
      <div>
        <el-button :loading="loading" @click="load">刷新</el-button>
      </div>
    </div>

    <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" style="margin-bottom:12px" />

    <div v-loading="loading">
      <div v-for="item in models" :key="item.capability" class="model-card">
        <div class="model-head">
          <div>
            <h2>{{ meta(item.capability).title }}</h2>
            <div class="hint">{{ meta(item.capability).desc }}</div>
          </div>
          <el-tag size="small" :type="item.apiKeyConfigured ? 'success' : 'warning'">
            {{ item.apiKeyConfigured ? '密钥已配置' : '密钥未配置' }}
          </el-tag>
        </div>

        <el-form label-width="110px" style="max-width:680px">
          <el-form-item label="接口地址" required>
            <el-input v-model="item.baseUrl" placeholder="https://api.deepseek.com" />
          </el-form-item>
          <el-form-item label="模型名称" required>
            <el-input v-model="item.model" :placeholder="meta(item.capability).modelPlaceholder" />
          </el-form-item>
          <el-form-item label="额外请求体">
            <el-input
              v-model="item.extraBodyText"
              type="textarea"
              :rows="4"
              placeholder='{}'
            />
            <div class="hint" style="margin-top:4px">
              可选 JSON 对象，原样透传到模型请求体（例如 DeepSeek 思考开关 {"thinking":{"type":"disabled"}}）。
            </div>
          </el-form-item>
          <el-form-item label="API Key">
            <el-input
              v-model="item.apiKey"
              type="password"
              show-password
              :placeholder="item.apiKeyConfigured ? '已配置，留空表示保持不变' : '请输入 API Key'"
              autocomplete="new-password"
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="item._saving" @click="save(item)">保存</el-button>
          </el-form-item>
        </el-form>

        <div class="hint">
          最近更新：{{ formatWhen(item.updatedAt) }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { request, formatWhen } from '../api/http'

const models = ref([])
const loading = ref(false)
const loadError = ref('')

const META = {
  chat: {
    title: '对话模型',
    desc: '驱动 ReAct 循环与工具决策的 OpenAI 兼容对话端点（默认 DeepSeek），所有对话调试与飞书对话共用。',
    modelPlaceholder: 'deepseek-flash'
  }
}

function meta(capability) {
  return META[capability] || { title: capability, desc: '', modelPlaceholder: '' }
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const data = await request('/admin/ai-models')
    models.value = (data || []).map(m => ({
      ...m,
      apiKey: '',
      extraBodyText: JSON.stringify(m.extraBody || {}, null, 2),
      _saving: false
    }))
  } catch (e) {
    loadError.value = e.message || '加载模型配置失败'
  } finally {
    loading.value = false
  }
}

async function save(item) {
  if (!item.baseUrl?.trim()) return ElMessage.warning('请填写接口地址')
  if (!item.model?.trim()) return ElMessage.warning('请填写模型名称')
  let extraBody
  try {
    extraBody = item.extraBodyText?.trim() ? JSON.parse(item.extraBodyText) : {}
  } catch (_) {
    return ElMessage.warning('额外请求体必须是合法 JSON 对象')
  }
  if (!extraBody || typeof extraBody !== 'object' || Array.isArray(extraBody)) {
    return ElMessage.warning('额外请求体必须是 JSON 对象')
  }
  item._saving = true
  try {
    const saved = await request(`/admin/ai-models/${item.capability}`, {
      method: 'PUT',
      body: {
        baseUrl: item.baseUrl.trim(),
        model: item.model.trim(),
        apiKey: item.apiKey?.trim() || undefined,
        extraBody
      }
    })
    Object.assign(item, saved, {
      apiKey: '',
      extraBodyText: JSON.stringify(saved.extraBody || {}, null, 2),
      _saving: false
    })
    ElMessage.success('已保存，下一次请求生效')
  } catch (e) {
    item._saving = false
    ElMessage.error(e.message || '保存失败')
  }
}

onMounted(load)
</script>

<style scoped>
.model-card {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  padding: 16px 20px;
  margin-bottom: 16px;
}

.model-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.model-head h2 {
  margin: 0 0 4px;
  font-size: 16px;
}
</style>
