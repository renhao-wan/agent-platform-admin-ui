<template>
  <div class="chat-page">
    <div class="page-head">
      <div>
        <h1>对话调试</h1>
        <div class="sub">用当前账号发起真实对话，观察决策计划、工具调用与人工确认；与飞书入口共用同一套对话链路、权限闸门和指标。</div>
      </div>
    </div>

    <div class="chat-layout" :class="{ 'side-collapsed': sideCollapsed }">
      <aside class="chat-side" :class="{ collapsed: sideCollapsed }">
        <template v-if="!sideCollapsed">
          <div class="side-head">
            <span class="side-heading">会话</span>
            <div class="side-head-actions">
              <el-button text size="small" class="collapse-btn" aria-label="收起会话列表" title="收起会话列表"
                         @click="setSideCollapsed(true)">
                <el-icon><DArrowLeft /></el-icon>
              </el-button>
              <el-button type="primary" size="small" :icon="Plus" :disabled="busy" @click="newChat">新建对话</el-button>
            </div>
          </div>

          <div class="session-list-wrap">
            <div v-if="sessionsError && !sessions.length" class="side-empty">
              <div class="side-empty-title">加载历史会话失败</div>
              <div class="hint">{{ sessionsError }}</div>
              <el-button size="small" @click="loadSessions">重试</el-button>
            </div>
            <div v-else-if="!sessions.length" class="side-empty">
              <div class="side-empty-title">暂无历史会话</div>
              <div class="hint">发送第一条消息后，会话会自动保存在这里。</div>
            </div>
            <div v-else class="session-list">
              <div v-for="s in sessions" :key="s.sessionKey" class="session-item"
                   :class="{ active: s.sessionKey === sessionKey, editing: renamingKey === s.sessionKey }"
                   @click="openSession(s.sessionKey)">
                <div v-if="renamingKey === s.sessionKey" class="session-rename" @click.stop>
                  <el-input v-model="renameValue" size="small" maxlength="60" placeholder="输入会话名称"
                            @keyup.enter="submitRename(s)" @keyup.esc="cancelRename" @blur="submitRename(s)" />
                </div>
                <template v-else>
                  <div class="session-text">
                    <div class="t">{{ s.title || '新对话' }}</div>
                    <div class="d">{{ formatWhen(s.createdAt) }}</div>
                  </div>
                  <el-button text size="small" class="item-btn" :disabled="busy"
                             aria-label="重命名会话" title="重命名会话" @click.stop="startRename(s)">
                    <el-icon><EditPen /></el-icon>
                  </el-button>
                  <el-button text size="small" class="item-btn del-btn" :disabled="busy"
                             aria-label="删除会话" title="删除会话" @click.stop="removeSession(s.sessionKey)">
                    <el-icon><Delete /></el-icon>
                  </el-button>
                </template>
              </div>
            </div>
          </div>

          <div class="side-tools">
            <button type="button" class="side-toggle" :aria-expanded="toolsOpen" @click="toolsOpen = !toolsOpen">
              <span class="side-heading">可用工具</span>
              <span class="side-count">{{ tools.length }}</span>
              <el-icon class="chevron" :class="{ open: toolsOpen }"><ArrowDown /></el-icon>
            </button>
            <div v-if="toolsOpen" class="side-tools-body">
              <div v-if="toolsError && !tools.length" class="hint">
                加载工具失败：{{ toolsError }}
                <el-button link type="primary" size="small" @click="loadTools">重试</el-button>
              </div>
              <div v-else-if="!tools.length" class="hint">暂无启用工具，请先在「契约来源」完成对账。</div>
              <div v-else class="tool-list">
                <div v-for="t in tools" :key="t.name" class="tool-card"
                     :class="{ expanded: expandedTool === t.name }">
                  <button type="button" class="tool-head" :aria-expanded="expandedTool === t.name"
                          :aria-label="`查看工具 ${t.name} 的描述`"
                          @click="expandedTool = expandedTool === t.name ? '' : t.name">
                    <span class="tool-name">
                      <span class="mono">{{ t.name }}</span>
                      <el-tag v-if="t.requiredPermission" size="small">{{ t.requiredPermission }}</el-tag>
                    </span>
                    <el-icon class="chevron" :class="{ open: expandedTool === t.name }"><ArrowDown /></el-icon>
                  </button>
                  <div v-if="expandedTool === t.name" class="tool-desc">{{ t.description || '暂无描述' }}</div>
                </div>
              </div>
            </div>
          </div>
        </template>

        <div v-else class="side-rail">
          <button type="button" class="rail-btn" aria-label="展开会话列表" title="展开会话列表"
                  @click="setSideCollapsed(false)">
            <el-icon :size="15"><DArrowRight /></el-icon>
          </button>
          <button type="button" class="rail-btn primary" aria-label="新建对话" title="新建对话"
                  :disabled="busy" @click="newChat">
            <el-icon :size="14"><Plus /></el-icon>
          </button>
        </div>
      </aside>

      <section class="chat-main">
        <div class="chat-meta">
          <span class="meta-item">
            <span>会话</span>
            <span class="mono" :title="sessionKey || ''">{{ sessionShortKey }}</span>
            <el-button v-if="sessionKey" text size="small" class="copy-btn" aria-label="复制会话标识" @click="copySessionKey">
              <el-icon><CopyDocument /></el-icon>
            </el-button>
          </span>
          <span class="meta-item">
            <span>traceId</span>
            <span class="mono">{{ traceId || '—' }}</span>
            <el-button v-if="traceId" text size="small" class="copy-btn" aria-label="复制 traceId" @click="copyTraceId">
              <el-icon><CopyDocument /></el-icon>
            </el-button>
          </span>
          <el-tag size="small" :type="statusType">{{ statusText }}</el-tag>
          <span v-if="toolSteps > 0">工具调用 {{ toolSteps }} 次</span>
          <span v-if="usage" class="meta-usage" :title="`输入 ${usage.promptTokens} / 输出 ${usage.completionTokens}`">
            累计 {{ Number(usage.totalTokens || 0).toLocaleString('zh-CN') }} tokens · 模型调用 {{ usage.calls }} 次
          </span>
          <span class="spacer" />
          <span v-if="errorHint" style="color:var(--negative)">{{ errorHint }}</span>
        </div>

        <div ref="traceEl" class="chat-trace">
          <div v-if="!nodes.length" class="chat-empty">
            <BrandMark class="empty-mark" />
            <div class="empty-title">开始一次调试对话</div>
            <div>输入问题后，这里会按阶段展示决策计划、工具调用、确认请求与最终回答；traceId 与后端日志、SSE 事件一一对应。</div>
          </div>
          <div v-for="(node, idx) in nodes" :key="idx" class="trace-node" :class="node.type">
            <div class="node-head">
              <el-tag size="small" :type="node.tagType || 'info'">{{ node.label }}</el-tag>
              <span>{{ node.time }}</span>
              <span v-if="node.meta" class="node-meta">{{ node.meta }}</span>
              <button v-if="node.collapsible" type="button" class="node-fold" :aria-expanded="!node.collapsed"
                      @click="node.collapsed = !node.collapsed">{{ node.collapsed ? '展开' : '收起' }}</button>
            </div>
            <div v-if="node.type === 'answer'" v-show="!node.collapsed" class="node-content" v-html="renderMarkdown(node.content)" />
            <div v-else-if="node.content" class="node-content" :class="{ 'tool-error': node.error }">{{ node.content }}</div>
          </div>
        </div>

        <div v-if="confirm.open" class="confirm-box">
          <div class="confirm-title">敏感操作需要人工确认</div>
          <div class="msg">{{ confirm.message }}</div>
          <el-button type="primary" :loading="confirm.submitting" @click="confirmAction(true)">允许执行</el-button>
          <el-button :loading="confirm.submitting" @click="confirmAction(false)">拒绝</el-button>
        </div>

        <div class="chat-composer">
          <el-input v-model="input" type="textarea" :rows="2" resize="none" :disabled="busy"
                    placeholder="输入问题，Ctrl + Enter 发送" @keydown.ctrl.enter.prevent="send" />
          <el-button type="primary" class="send-btn" :loading="busy" :disabled="busy || !input.trim()" @click="send">发送</el-button>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowDown, CopyDocument, DArrowLeft, DArrowRight, Delete, EditPen, Plus } from '@element-plus/icons-vue'
import BrandMark from '../components/BrandMark.vue'
import { request, formatWhen } from '../api/http'
import { auth, CHAT_SESSION_KEY, clearAuth } from '../stores/auth'
import { renderMarkdown } from '../utils/markdown'

const router = useRouter()
const traceEl = ref(null)
const sessions = ref([])
const tools = ref([])
const sessionsError = ref('')
const toolsError = ref('')
const sessionKey = ref(sessionStorage.getItem(CHAT_SESSION_KEY) || null)
const traceId = ref('')
const nodes = ref([])
const usage = ref(null)
const input = ref('')
const busy = ref(false)
const toolsOpen = ref(true)
const expandedTool = ref('')
const SIDE_COLLAPSED_KEY = 'idt_chat_side_collapsed'
const sideCollapsed = ref(localStorage.getItem(SIDE_COLLAPSED_KEY) === '1')
const renamingKey = ref(null)
const renameValue = ref('')
const toolSteps = ref(0)
const statusText = ref('空闲')
const statusType = ref('info')
const errorHint = ref('')
const confirm = reactive({ open: false, token: '', message: '', submitting: false })

let pendingToolAt = null

function nowTime() {
  const d = new Date()
  const p = n => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

function makeNode(type, label, content, { tagType = 'info', meta = '', error = false, time = nowTime() } = {}) {
  return { type, label, content: content == null ? '' : String(content), tagType, meta, time, error }
}

function setStatus(text, type = 'info') {
  statusText.value = text
  statusType.value = type
}

// 有工具调用的轮次里，模型已流出的正文是过程说明：定格保留，不再追加后续轮次的增量
function freezeStreamingAnswer(label) {
  const last = nodes.value[nodes.value.length - 1]
  if (last && last.type === 'answer' && last.streaming) {
    last.streaming = false
    if (label) {
      last.label = label
      last.tagType = 'info'
      last.collapsible = true
      last.collapsed = false
    }
  }
}

// 收尾时把过程文本折叠起来，只留最终回答；仍可点击「展开」查看
function collapseProcessAnswers() {
  for (const node of nodes.value) {
    if (node.collapsible) node.collapsed = true
  }
}

function scrollToBottom() {
  nextTick(() => {
    if (traceEl.value) traceEl.value.scrollTop = traceEl.value.scrollHeight
  })
}

function prettyArguments(raw) {
  if (raw == null || raw === '') return '{}'
  if (typeof raw === 'object') return JSON.stringify(raw, null, 2)
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch (_) {
    return String(raw)
  }
}

function summarizeToolResult(raw) {
  const text = String(raw == null ? '' : raw)
  let summary = text
  try {
    const j = JSON.parse(text)
    if (j && Array.isArray(j.data)) summary = `返回 ${j.data.length} 条记录`
    else if (j && j.data && typeof j.data === 'object') summary = JSON.stringify(j.data)
    else if (j && j.message) summary = j.message
    else if (j && typeof j === 'object') summary = JSON.stringify(j)
  } catch (_) {
    summary = text
  }
  return summary.slice(0, 300)
}

function applyEvent(name, data) {
  data = data || {}
  switch (name) {
    case 'session':
      if (data.sessionKey) {
        sessionKey.value = data.sessionKey
        sessionStorage.setItem(CHAT_SESSION_KEY, data.sessionKey)
      }
      if (data.traceId) traceId.value = data.traceId
      loadSessions()
      break
    case 'plan': {
      freezeStreamingAnswer('过程')
      const steps = Array.isArray(data.steps) ? data.steps : []
      nodes.value.push(makeNode('plan', '决策计划',
        steps.map((s, i) => `${i + 1}. ${typeof s === 'string' ? s : JSON.stringify(s)}`).join('\n')))
      break
    }
    case 'tool_call':
      freezeStreamingAnswer('过程')
      toolSteps.value += 1
      pendingToolAt = performance.now()
      setStatus(`调用 ${data.tool || '工具'}…`, 'warning')
      nodes.value.push(makeNode('tool_call', `调用工具 · ${data.tool || ''}`,
        prettyArguments(data.arguments), { tagType: 'warning' }))
      break
    case 'tool_result': {
      const duration = pendingToolAt == null ? null : Math.max(0, Math.round(performance.now() - pendingToolAt))
      pendingToolAt = null
      const summary = summarizeToolResult(data.summary)
      const isError = data.isError === true
      if (data.denied === true) errorHint.value = '本次工具调用未通过权限校验'
      nodes.value.push(makeNode('tool_result', `工具结果 · ${data.tool || ''}`, `→ ${summary}`, {
        tagType: isError ? 'danger' : 'success',
        meta: duration == null ? '' : `${duration} ms`,
        error: isError
      }))
      setStatus('推理中…', 'warning')
      break
    }
    case 'confirm_request':
      confirm.open = true
      confirm.token = data.confirmToken || ''
      confirm.message = data.message || '是否允许执行该操作？'
      confirm.submitting = false
      setStatus('等待人工确认', 'warning')
      nodes.value.push(makeNode('confirm_request', '等待人工确认', data.message || '', { tagType: 'warning' }))
      break
    case 'answer_delta': {
      const delta = data.delta || ''
      if (!delta) break
      const last = nodes.value[nodes.value.length - 1]
      if (last && last.type === 'answer' && last.streaming) {
        last.content += delta
      } else {
        nodes.value.push({ ...makeNode('answer', '回答', delta, { tagType: 'success' }), streaming: true })
      }
      setStatus('生成回答中…', 'warning')
      break
    }
    case 'answer': {
      const content = data.content || ''
      const last = nodes.value[nodes.value.length - 1]
      if (last && last.type === 'answer' && last.streaming) {
        last.content = content
        last.streaming = false
      } else {
        nodes.value.push(makeNode('answer', '回答', content, { tagType: 'success' }))
      }
      setStatus('已生成回答', 'success')
      collapseProcessAnswers()
      break
    }
    case 'error':
      freezeStreamingAnswer('过程')
      collapseProcessAnswers()
      if (data.traceId) traceId.value = data.traceId
      confirm.open = false
      setStatus('空闲')
      nodes.value.push(makeNode('error', '平台错误',
        (data.message || '未知错误') + (data.traceId ? `（traceId ${data.traceId}）` : ''),
        { tagType: 'danger', error: true }))
      break
    case 'done': {
      freezeStreamingAnswer()
      collapseProcessAnswers()
      confirm.open = false
      setStatus('空闲')
      const parts = []
      if (data.steps != null) parts.push(`${data.steps} 步`)
      if (data.elapsedMs != null) parts.push(`${(data.elapsedMs / 1000).toFixed(1)} 秒`)
      if (data.totalTokens != null) parts.push(`${Number(data.totalTokens).toLocaleString('zh-CN')} tokens`)
      nodes.value.push(makeNode('done', '本轮完成', '', {
        tagType: 'success',
        meta: parts.length ? parts.join(' · ') : '本轮执行结束'
      }))
      break
    }
    default:
      break
  }
  scrollToBottom()
}

async function loadSessions() {
  sessionsError.value = ''
  try {
    sessions.value = await request('/api/v1/sessions')
  } catch (e) {
    sessionsError.value = e.message || '加载历史会话失败'
  }
}

async function refreshUsage() {
  if (!sessionKey.value) {
    usage.value = null
    return
  }
  try {
    usage.value = await request(`/api/v1/sessions/${encodeURIComponent(sessionKey.value)}/usage`)
  } catch (_) {
    usage.value = null
  }
}

async function loadTools() {
  toolsError.value = ''
  try {
    tools.value = await request('/api/v1/tools')
  } catch (e) {
    toolsError.value = e.message || '加载工具失败'
  }
}

const sessionShortKey = computed(() => (sessionKey.value ? sessionKey.value.slice(0, 8) : '—'))

async function copySessionKey() {
  if (!sessionKey.value) return
  try {
    await navigator.clipboard.writeText(sessionKey.value)
    ElMessage.success('会话标识已复制')
  } catch (_) {
    ElMessage.info(`会话标识：${sessionKey.value}`)
  }
}

async function copyTraceId() {
  if (!traceId.value) return
  try {
    await navigator.clipboard.writeText(traceId.value)
    ElMessage.success('traceId 已复制')
  } catch (_) {
    ElMessage.info(`traceId：${traceId.value}`)
  }
}

function resetTrace() {
  nodes.value = []
  toolSteps.value = 0
  pendingToolAt = null
  traceId.value = ''
  errorHint.value = ''
  confirm.open = false
  setStatus('空闲')
}

function newChat() {
  if (busy.value) return
  sessionKey.value = null
  sessionStorage.removeItem(CHAT_SESSION_KEY)
  usage.value = null
  input.value = ''
  cancelRename()
  resetTrace()
}

function setSideCollapsed(collapsed) {
  sideCollapsed.value = collapsed
  localStorage.setItem(SIDE_COLLAPSED_KEY, collapsed ? '1' : '0')
}

function startRename(session) {
  if (busy.value) return
  renamingKey.value = session.sessionKey
  renameValue.value = session.title || ''
  nextTick(() => {
    const input = document.querySelector('.session-rename input')
    if (input) {
      input.focus()
      input.select()
    }
  })
}

function cancelRename() {
  renamingKey.value = null
  renameValue.value = ''
}

async function submitRename(session) {
  if (renamingKey.value !== session.sessionKey) return
  const title = renameValue.value.replace(/\s+/g, ' ').trim()
  renamingKey.value = null
  renameValue.value = ''
  if (!title) {
    ElMessage.warning('会话名称不能为空')
    return
  }
  if (title === (session.title || '')) return
  const previous = session.title
  session.title = title
  try {
    const updated = await request(`/api/v1/sessions/${encodeURIComponent(session.sessionKey)}`, {
      method: 'PATCH',
      body: { title }
    })
    if (updated?.title) session.title = updated.title
    ElMessage.success('会话已重命名')
  } catch (e) {
    session.title = previous
    ElMessage.error(e.message || '重命名失败')
  }
}

async function openSession(key) {
  if (busy.value || key === sessionKey.value || renamingKey.value) return
  await loadSession(key)
}

async function loadSession(key) {
  try {
    const messages = await request(`/api/v1/sessions/${encodeURIComponent(key)}/messages`)
    resetTrace()
    sessionKey.value = key
    sessionStorage.setItem(CHAT_SESSION_KEY, key)
    for (const m of messages || []) {
      const time = formatWhen(m.createdAt)
      if (m.role === 'USER') {
        nodes.value.push(makeNode('user', '用户', m.content || '', { tagType: 'primary', time }))
      } else if (m.role === 'ASSISTANT') {
        nodes.value.push(makeNode('answer', '回答', m.content || '', { tagType: 'success', time }))
      }
    }
    await refreshUsage()
    scrollToBottom()
  } catch (e) {
    ElMessage.error(e.message || '打开会话失败')
  }
}

async function removeSession(key) {
  if (busy.value) return
  try {
    await ElMessageBox.confirm('删除后该会话的历史消息不可恢复，确认删除？', '删除会话', {
      type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消'
    })
  } catch (_) {
    return
  }
  try {
    await request(`/api/v1/sessions/${encodeURIComponent(key)}`, { method: 'DELETE' })
    if (key === sessionKey.value) newChat()
    await loadSessions()
    ElMessage.success('会话已删除')
  } catch (e) {
    ElMessage.error(e.message || '删除会话失败')
  }
}

async function confirmAction(approved) {
  const token = confirm.token
  if (!token || confirm.submitting) return
  confirm.submitting = true
  try {
    const result = await request('/api/v1/confirm', {
      method: 'POST',
      body: { confirmToken: token, approved }
    })
    confirm.open = false
    nodes.value.push(makeNode('user', '人工确认',
      approved ? '已授权执行' : '已拒绝执行', { tagType: approved ? 'primary' : 'info' }))
    if (result && result.completed === false) {
      ElMessage.warning('确认项已超时或已被处理，请重新发起')
    } else {
      setStatus(approved ? '正在执行…' : '正在收尾…', 'warning')
    }
    scrollToBottom()
  } catch (e) {
    ElMessage.error(e.message || '确认请求失败')
  } finally {
    confirm.submitting = false
  }
}

function parseFrame(block) {
  let event = 'message'
  const dataLines = []
  for (const line of block.split('\n')) {
    if (!line || line.startsWith(':')) continue
    if (line.startsWith('event:')) event = line.slice(6).trim()
    else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart())
  }
  if (!dataLines.length) return null
  const raw = dataLines.join('\n')
  let data = raw
  try {
    data = JSON.parse(raw)
  } catch (_) {
    // 保留原始文本
  }
  return { event, data }
}

async function send() {
  const text = input.value.trim()
  if (!text || busy.value) return
  input.value = ''
  busy.value = true
  toolSteps.value = 0
  pendingToolAt = null
  errorHint.value = ''
  nodes.value.push(makeNode('user', '用户', text, { tagType: 'primary' }))
  setStatus('推理中…', 'warning')
  scrollToBottom()

  try {
    const resp = await fetch('/api/v1/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${auth.token}`
      },
      body: JSON.stringify({ sessionKey: sessionKey.value, message: text })
    })
    if (resp.status === 401) {
      clearAuth()
      router.replace('/login')
      return
    }
    if (!resp.ok || !resp.body) {
      let message = `请求失败（HTTP ${resp.status}）`
      try {
        const payload = await resp.json()
        if (payload && payload.message) message = payload.message
      } catch (_) {
        // 保留状态码提示
      }
      throw new Error(message)
    }

    const reader = resp.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
      let sep
      while ((sep = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0, sep)
        buffer = buffer.slice(sep + 2)
        const frame = parseFrame(block)
        if (frame) applyEvent(frame.event, frame.data)
      }
    }
    const tail = parseFrame(buffer.trim())
    if (tail) applyEvent(tail.event, tail.data)
  } catch (e) {
    setStatus('空闲')
    confirm.open = false
    nodes.value.push(makeNode('error', '连接异常', e.message || String(e), { tagType: 'danger', error: true }))
    scrollToBottom()
  } finally {
    busy.value = false
    if (!confirm.open && statusText.value !== '空闲') setStatus('空闲')
    await loadSessions()
    await refreshUsage()
  }
}

onMounted(async () => {
  await Promise.all([loadSessions(), loadTools()])
  if (sessionKey.value) {
    const saved = sessionKey.value
    sessionKey.value = null
    sessionStorage.removeItem(CHAT_SESSION_KEY)
    await loadSession(saved)
  }
})
</script>
