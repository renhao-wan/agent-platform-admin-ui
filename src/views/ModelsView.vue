<template>
  <div class="page-card models-page">
    <div class="page-head">
      <div>
        <h1>模型配置</h1>
        <div class="sub">
          可保存多份 OpenAI 兼容对话模型配置。下方顺序即尝试顺序；保存后下一轮模型调用生效，无需重启。API Key 只写不读，编辑时留空表示保持原密钥不变。
        </div>
      </div>
      <div>
        <el-button :loading="loading" @click="load">刷新</el-button>
        <el-button type="primary" @click="openCreate">新增模型配置</el-button>
      </div>
    </div>

    <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" style="margin-bottom:12px" />

    <section v-if="rows.length" class="chain-overview" aria-label="当前对话降级链">
      <span class="chain-overview-label">当前对话降级链</span>
      <div v-if="enabledRows.length" class="chain-flow">
        <template v-for="(row, i) in enabledRows" :key="row.id">
          <span class="chain-step" :class="{ 'is-primary': i === 0 }">
            <span class="chain-step-role">{{ i === 0 ? '主模型' : '备用' }}</span>
            <span class="chain-step-name">{{ row.name }}</span>
          </span>
          <el-icon v-if="i < enabledRows.length - 1" class="chain-flow-arrow" :size="12"><ArrowRight /></el-icon>
        </template>
      </div>
      <span v-else class="chain-overview-empty">没有启用的完整模型配置，对话暂不可用</span>
      <div class="chain-overview-note">
        每轮模型调用从主模型开始，调用失败且本轮尚未输出内容时按此顺序自动尝试下一条；停用、密钥未配置的配置不参与。
      </div>
    </section>

    <div v-loading="loading" class="chain-wrap">
      <div v-if="!loading && !loadError && rows.length === 0" class="models-empty">
        <h2>还没有模型配置</h2>
        <p class="hint">新增一条 OpenAI 兼容的对话模型配置；填写 API Key 保存后会自动启用并成为主模型。</p>
        <el-button type="primary" @click="openCreate">新增模型配置</el-button>
      </div>

      <ol v-else class="chain-list">
        <li v-for="(row, index) in rows" :key="row.id" class="chain-item">
          <div class="chain-rail">
            <span class="chain-node" :class="nodeClass(row)" aria-hidden="true">{{ index + 1 }}</span>
            <button
              type="button"
              class="rail-move"
              :disabled="index === 0 || row._busy"
              :title="index === 0 ? '已在最前' : '上移'"
              :aria-label="`上移「${row.name}」`"
              @click="move(row, -1)"
            >
              <el-icon :size="12"><ArrowUp /></el-icon>
            </button>
            <button
              type="button"
              class="rail-move"
              :disabled="index === rows.length - 1 || row._busy"
              :title="index === rows.length - 1 ? '已在最后' : '下移'"
              :aria-label="`下移「${row.name}」`"
              @click="move(row, 1)"
            >
              <el-icon :size="12"><ArrowDown /></el-icon>
            </button>
          </div>

          <article class="model-card" :class="{ 'is-primary': isPrimary(row), 'is-disabled': !row.enabled }">
            <div class="card-head">
              <div class="card-identity">
                <h2 class="model-name">{{ row.name }}</h2>
                <span class="role-pill" :class="roleClass(row)">{{ roleLabel(row) }}</span>
              </div>
              <div class="card-controls">
                <span class="enable-control">
                  <span class="enable-text">{{ row.enabled ? '已启用' : '启用' }}</span>
                  <el-switch
                    :model-value="row.enabled"
                    :loading="row._busy"
                    :aria-label="row.enabled ? `停用「${row.name}」` : `启用「${row.name}」`"
                    @change="val => toggleEnabled(row, val)"
                  />
                </span>
                <div class="card-actions">
                  <el-button text type="primary" size="small" :loading="row._testing" @click="testSaved(row)">测试连接</el-button>
                  <el-button
                    text
                    size="small"
                    :disabled="!canMakePrimary(row)"
                    :title="makePrimaryTitle(row)"
                    @click="makePrimary(row)"
                  >设为主模型</el-button>
                  <el-button text type="primary" size="small" @click="openEdit(row)">编辑</el-button>
                  <el-button
                    text
                    type="danger"
                    size="small"
                    :disabled="row.enabled || row._busy"
                    :title="row.enabled ? '启用中的配置不能删除，请先停用' : '删除模型配置'"
                    @click="removeRow(row)"
                  >删除</el-button>
                </div>
              </div>
            </div>

            <dl class="card-meta">
              <div class="meta-item">
                <dt>接口地址</dt>
                <dd class="mono">{{ row.baseUrl }}</dd>
              </div>
              <div class="meta-item">
                <dt>模型</dt>
                <dd class="mono">{{ row.model }}</dd>
              </div>
              <div class="meta-item">
                <dt>API Key</dt>
                <dd :class="{ 'is-missing': !row.apiKeyConfigured }">{{ row.apiKeyConfigured ? '已配置' : '未配置' }}</dd>
              </div>
              <div class="meta-item">
                <dt>更新</dt>
                <dd>{{ formatWhen(row.updatedAt) }}</dd>
              </div>
            </dl>
          </article>
        </li>
      </ol>
    </div>

    <el-dialog v-model="dialog.open" :title="dialog.id ? '编辑模型配置' : '新增模型配置'" width="620px"
               top="6vh" :close-on-click-modal="false">
      <el-form label-width="110px" @submit.prevent>
        <el-form-item label="名称" required>
          <el-input v-model="dialog.name" maxlength="64" show-word-limit placeholder="如 DeepSeek 主模型" @input="resetTest" />
        </el-form-item>
        <el-form-item label="接口地址" required>
          <el-input v-model="dialog.baseUrl" placeholder="https://api.deepseek.com（只填域名，不要带 /v1）" @input="resetTest" />
        </el-form-item>
        <el-form-item label="模型名称" required>
          <el-input v-model="dialog.model" placeholder="deepseek-flash" @input="resetTest" />
        </el-form-item>
        <el-form-item label="API Key" :required="!dialog.id">
          <el-input
            v-model="dialog.apiKey"
            type="password"
            show-password
            autocomplete="new-password"
            :placeholder="dialog.id && dialog.apiKeyConfigured ? '已配置，留空表示保持不变' : '请输入 API Key'"
            @input="resetTest"
          />
          <div v-if="!dialog.id" class="hint" style="margin-top:4px">填写 API Key 保存后自动启用；留空则保存为未启用的草稿。</div>
        </el-form-item>
        <el-form-item label="额外请求体">
          <el-input v-model="dialog.extraBodyText" type="textarea" :rows="3" placeholder="{}" @input="resetTest" />
          <div class="hint" style="margin-top:4px">
            可选 JSON 对象，原样透传到模型请求体（例如 DeepSeek 思考开关 {"thinking":{"type":"disabled"}}）。
          </div>
        </el-form-item>
      </el-form>

      <el-alert v-if="dialog.test" :type="dialog.test.ok ? 'success' : 'error'" show-icon :closable="false" class="test-result">
        <template #title>
          {{ dialog.test.ok ? '连接成功' : '连接失败' }} · 耗时 {{ dialog.test.latencyMs }} ms<template
            v-if="dialog.test.ok"> · 工具调用：{{ toolCallingLabel(dialog.test.toolCalling) }}</template>
        </template>
        <div v-if="dialog.test.ok && dialog.test.reply" class="test-detail">模型回复：{{ dialog.test.reply }}</div>
        <div v-if="!dialog.test.ok" class="test-detail">{{ dialog.test.message }}</div>
      </el-alert>

      <template #footer>
        <div class="dialog-foot">
          <el-button :loading="dialog.testing" @click="testDialog">测试连接</el-button>
          <span class="footer-spacer" />
          <el-button @click="dialog.open = false">取消</el-button>
          <el-button type="primary" :loading="dialog.saving" @click="saveDialog">保存</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowDown, ArrowRight, ArrowUp } from '@element-plus/icons-vue'
import { request, formatWhen } from '../api/http'

const rows = ref([])
const loading = ref(false)
const loadError = ref('')

const dialog = reactive({
  open: false,
  id: null,
  name: '',
  baseUrl: '',
  model: '',
  apiKey: '',
  extraBodyText: '',
  apiKeyConfigured: false,
  saving: false,
  testing: false,
  test: null
})

const enabledRows = computed(() => rows.value.filter(r => r.enabled && r.apiKeyConfigured))
const primaryId = computed(() => enabledRows.value[0]?.id ?? null)

function isPrimary(row) {
  return row.id === primaryId.value
}

function roleLabel(row) {
  if (!row.apiKeyConfigured) return '密钥未配置'
  if (!row.enabled) return '未启用'
  return isPrimary(row) ? '主模型' : '备用'
}

function roleClass(row) {
  if (!row.apiKeyConfigured) return 'role-pill--warn'
  if (!row.enabled) return 'role-pill--muted'
  return isPrimary(row) ? 'role-pill--primary' : 'role-pill--muted'
}

function nodeClass(row) {
  if (!row.enabled) return 'is-off'
  if (!row.apiKeyConfigured) return 'is-warn'
  return isPrimary(row) ? 'is-primary' : 'is-active'
}

function canMakePrimary(row) {
  return row.enabled && row.apiKeyConfigured && !isPrimary(row) && !row._busy
}

function makePrimaryTitle(row) {
  if (isPrimary(row)) return '已是主模型'
  if (!row.enabled) return '请先启用再设为主模型'
  if (!row.apiKeyConfigured) return '请先补全 API Key 再设为主模型'
  return '设为主模型（移到降级链第一位）'
}

function toolCallingLabel(value) {
  return { SUPPORTED: '支持', UNSUPPORTED: '不支持', UNKNOWN: '未确认' }[value] || '未知'
}

function decorate(list) {
  return (list || []).map(m => ({
    ...m,
    _busy: false,
    _testing: false
  }))
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    rows.value = decorate(await request('/admin/ai-models'))
  } catch (e) {
    loadError.value = e.message || '加载模型配置失败'
  } finally {
    loading.value = false
  }
}

async function reorder(ids) {
  const data = await request('/admin/ai-models/order', { method: 'PUT', body: { ids } })
  rows.value = decorate(data)
}

async function move(row, delta) {
  const index = rows.value.findIndex(r => r.id === row.id)
  const target = index + delta
  if (index < 0 || target < 0 || target >= rows.value.length) return
  const ids = rows.value.map(r => r.id)
  ;[ids[index], ids[target]] = [ids[target], ids[index]]
  row._busy = true
  try {
    await reorder(ids)
  } catch (e) {
    row._busy = false
    ElMessage.error(e.message || '调整顺序失败')
  }
}

async function makePrimary(row) {
  const ids = [row.id, ...rows.value.filter(r => r.id !== row.id).map(r => r.id)]
  row._busy = true
  try {
    await reorder(ids)
    ElMessage.success(`已将「${row.name}」设为主模型`)
  } catch (e) {
    row._busy = false
    ElMessage.error(e.message || '设为主模型失败')
  }
}

async function toggleEnabled(row, enabled) {
  if (!enabled) {
    const failover = isPrimary(row) && enabledRows.value.length > 1
    try {
      await ElMessageBox.confirm(
        `停用后「${row.name}」不再参与对话模型选择${failover ? '，排在后面的模型将接管' : ''}。确认停用？`,
        '停用模型配置', { type: 'warning', confirmButtonText: '停用', cancelButtonText: '取消' })
    } catch (_) {
      return
    }
  }
  row._busy = true
  try {
    const saved = await request(`/admin/ai-models/${row.id}/enabled?enabled=${enabled}`, { method: 'PUT' })
    Object.assign(row, saved)
    ElMessage.success(enabled ? '已启用' : '已停用')
  } catch (e) {
    ElMessage.error(e.message || '操作失败')
  } finally {
    row._busy = false
  }
}

async function removeRow(row) {
  try {
    await ElMessageBox.confirm(`删除模型配置「${row.name}」？删除后不可恢复。`, '删除模型配置',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' })
  } catch (_) {
    return
  }
  row._busy = true
  try {
    await request(`/admin/ai-models/${row.id}`, { method: 'DELETE' })
    ElMessage.success('已删除')
    await load()
  } catch (e) {
    row._busy = false
    ElMessage.error(e.message || '删除失败')
  }
}

async function testSaved(row) {
  row._testing = true
  try {
    const res = await request('/admin/ai-models/test', {
      method: 'POST',
      body: { id: row.id, baseUrl: row.baseUrl, model: row.model, extraBody: row.extraBody || {} }
    })
    if (res.ok) {
      ElMessage.success(`「${row.name}」连接成功（${res.latencyMs} ms）· 工具调用：${toolCallingLabel(res.toolCalling)}`)
    } else {
      ElMessageBox.alert(res.message || '连接失败', `「${row.name}」连接失败（耗时 ${res.latencyMs} ms）`,
        { type: 'error', confirmButtonText: '知道了' })
    }
  } catch (e) {
    ElMessage.error(e.message || '测试失败')
  } finally {
    row._testing = false
  }
}

function resetDialog(fields) {
  Object.assign(dialog, {
    open: true,
    id: null,
    name: '',
    baseUrl: '',
    model: '',
    apiKey: '',
    extraBodyText: '',
    apiKeyConfigured: false,
    saving: false,
    testing: false,
    test: null,
    ...fields
  })
}

function openCreate() {
  resetDialog({})
}

function openEdit(row) {
  resetDialog({
    id: row.id,
    name: row.name,
    baseUrl: row.baseUrl,
    model: row.model,
    extraBodyText: JSON.stringify(row.extraBody || {}, null, 2),
    apiKeyConfigured: row.apiKeyConfigured
  })
}

function resetTest() {
  dialog.test = null
}

function buildPayload() {
  const name = dialog.name.trim()
  const baseUrl = dialog.baseUrl.trim()
  const model = dialog.model.trim()
  if (!name) {
    ElMessage.warning('请填写配置名称')
    return null
  }
  if (!baseUrl) {
    ElMessage.warning('请填写接口地址')
    return null
  }
  if (!model) {
    ElMessage.warning('请填写模型名称')
    return null
  }
  let extraBody
  try {
    extraBody = dialog.extraBodyText.trim() ? JSON.parse(dialog.extraBodyText) : {}
  } catch (_) {
    ElMessage.warning('额外请求体必须是合法 JSON 对象')
    return null
  }
  if (!extraBody || typeof extraBody !== 'object' || Array.isArray(extraBody)) {
    ElMessage.warning('额外请求体必须是 JSON 对象')
    return null
  }
  return { name, baseUrl, model, apiKey: dialog.apiKey.trim(), extraBody }
}

async function testDialog() {
  const payload = buildPayload()
  if (!payload) return
  if (!payload.apiKey && !dialog.id) {
    return ElMessage.warning('请先填写 API Key 再测试连接')
  }
  dialog.testing = true
  dialog.test = null
  try {
    dialog.test = await request('/admin/ai-models/test', {
      method: 'POST',
      body: {
        id: dialog.id || undefined,
        baseUrl: payload.baseUrl,
        model: payload.model,
        apiKey: payload.apiKey || undefined,
        extraBody: payload.extraBody
      }
    })
  } catch (e) {
    ElMessage.error(e.message || '测试失败')
  } finally {
    dialog.testing = false
  }
}

async function saveDialog() {
  const payload = buildPayload()
  if (!payload) return
  if (!dialog.id && !payload.apiKey) {
    try {
      await ElMessageBox.confirm('未填写 API Key，将保存为未启用的草稿，之后再补填并启用。继续？', '保存草稿',
        { type: 'warning', confirmButtonText: '保存', cancelButtonText: '取消' })
    } catch (_) {
      return
    }
  }
  dialog.saving = true
  try {
    const body = { ...payload }
    if (!body.apiKey) delete body.apiKey
    if (dialog.id) {
      await request(`/admin/ai-models/${dialog.id}`, { method: 'PUT', body })
      ElMessage.success('已保存，下一轮模型调用生效')
    } else {
      await request('/admin/ai-models', { method: 'POST', body })
      ElMessage.success(payload.apiKey ? '已保存并启用' : '已保存为未启用的草稿')
    }
    dialog.open = false
    await load()
  } catch (e) {
    ElMessage.error(e.message || '保存失败')
  } finally {
    dialog.saving = false
  }
}

onMounted(load)
</script>

<style scoped>
.models-page {
  --rail-w: 44px;
  --node-size: 30px;
  --node-center: 27px;
  --chain-gap: 12px;
}

.chain-overview {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  padding: 12px 16px;
  margin-bottom: 16px;
  border: 1px solid var(--rule);
  border-radius: var(--radius-card);
  background: var(--raised);
}

.chain-overview-label {
  flex: none;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.5;
}

.chain-overview-empty {
  color: var(--warning);
  font-size: 13px;
  font-weight: 500;
}

.chain-flow {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  min-width: 0;
}

.chain-step {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
}

.chain-step-role {
  flex: none;
  color: var(--faint);
  font-size: 11px;
  line-height: 1.5;
}

.chain-step-name {
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.chain-step.is-primary .chain-step-name {
  color: var(--accent-ink);
  font-weight: 600;
}

.chain-flow-arrow {
  flex: none;
  color: var(--faint);
}

.chain-overview-note {
  flex-basis: 100%;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.6;
}

.models-empty {
  padding: 44px 24px;
  border: 1px dashed var(--control);
  border-radius: var(--radius-card);
  text-align: center;
}

.models-empty h2 {
  margin: 0 0 6px;
  color: var(--text);
  font-size: 15px;
  font-weight: 600;
}

.models-empty .hint {
  max-width: 46ch;
  margin: 0 auto 16px;
}

.chain-list {
  display: flex;
  flex-direction: column;
  gap: var(--chain-gap);
  margin: 0;
  padding: 0;
  list-style: none;
}

.chain-item {
  position: relative;
  display: grid;
  grid-template-columns: var(--rail-w) minmax(0, 1fr);
  column-gap: 4px;
}

.chain-item::before {
  content: '';
  position: absolute;
  left: calc(var(--rail-w) / 2 - 1px);
  top: calc(var(--chain-gap) * -1);
  bottom: calc(var(--chain-gap) * -1);
  width: 2px;
  border-radius: 1px;
  background: var(--border);
}

.chain-item:first-child::before {
  top: var(--node-center);
}

.chain-item:last-child::before {
  bottom: auto;
  height: calc(var(--node-center) + var(--chain-gap));
}

.chain-item:only-child::before {
  display: none;
}

.chain-rail {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding-top: 12px;
}

.chain-node {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--node-size);
  height: var(--node-size);
  border: 1px solid var(--border);
  border-radius: 50%;
  background: var(--surface);
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.chain-node.is-primary {
  border-color: var(--primary);
  background: var(--primary);
  color: var(--on-primary);
}

.chain-node.is-active {
  border-color: var(--accent);
  color: var(--accent-ink);
}

.chain-node.is-off {
  border-style: dashed;
  background: var(--raised);
  color: var(--faint);
}

.chain-node.is-warn {
  border-color: var(--warning);
  color: var(--warning);
  background: var(--surface);
}

.rail-move {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 20px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
}

.rail-move:hover:not(:disabled) {
  background: var(--hover);
  color: var(--text);
}

.rail-move:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.rail-move:disabled {
  color: var(--faint);
  opacity: 0.4;
  cursor: default;
}

.model-card {
  min-width: 0;
  padding: 14px 18px;
  border: 1px solid var(--border);
  border-radius: var(--radius-card);
  background: var(--surface);
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.model-card:hover {
  border-color: var(--control);
}

.model-card.is-primary {
  border-color: var(--el-color-primary-light-7);
  border-left: 3px solid var(--accent);
  padding-left: 16px;
}

.model-card.is-disabled {
  border-style: dashed;
  background: var(--raised);
}

.model-card.is-disabled .model-name,
.model-card.is-disabled .card-meta dd {
  color: var(--muted);
}

.card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 16px;
}

.card-identity {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  min-width: 0;
}

.model-name {
  margin: 0;
  color: var(--text);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.role-pill {
  display: inline-flex;
  align-items: center;
  flex: none;
  height: 20px;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
}

.role-pill--primary {
  background: var(--pill-accent-bg);
  color: var(--pill-accent-ink);
}

.role-pill--muted {
  background: var(--pill-neutral-bg);
  color: var(--pill-neutral-ink);
}

.role-pill--warn {
  background: var(--pill-warning-bg);
  color: var(--pill-warning-ink);
}

.card-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 4px 10px;
}

.enable-control {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
}

.enable-text {
  color: var(--muted);
  font-size: 12px;
  white-space: nowrap;
}

.card-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 2px;
}

.card-actions .el-button {
  height: 26px;
  margin-left: 0;
  padding: 0 7px;
  font-size: 13px;
}

.card-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 20px;
  margin: 8px 0 0;
}

.meta-item {
  display: inline-flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
}

.meta-item dt {
  flex: none;
  margin: 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.6;
}

.meta-item dd {
  margin: 0;
  color: var(--text-soft);
  font-size: 13px;
  line-height: 1.55;
  overflow-wrap: anywhere;
}

.meta-item dd.is-missing {
  color: var(--warning);
  font-weight: 500;
}

.test-result {
  margin-top: 4px;
}

.test-detail {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.dialog-foot {
  display: flex;
  align-items: center;
  gap: 8px;
}

.footer-spacer {
  flex: 1;
}

@media (max-width: 760px) {
  .models-page {
    --rail-w: 36px;
    --node-size: 28px;
    --node-center: 26px;
  }

  .model-card {
    padding: 12px 14px;
  }

  .model-card.is-primary {
    padding-left: 12px;
  }

  .card-controls {
    justify-content: flex-start;
  }
}
</style>
