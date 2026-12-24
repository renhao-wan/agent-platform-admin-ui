<template>
  <div class="page-card">
    <div class="page-head">
      <div>
        <h1>调用方</h1>
        <div class="sub">统一管理所有请求入口：管理后台、飞书机器人与第三方系统。每个调用方配置一种认证方式，平台按认证方式识别请求，会话与用量统一按调用方归因。调用方密钥只在创建成功时展示一次明文，库内只存摘要。</div>
      </div>
      <div>
        <el-button @click="load">刷新</el-button>
        <el-button type="primary" @click="openCreate">新建调用方</el-button>
      </div>
    </div>

    <UsageStatsPanel
      class="platform-usage-panel"
      title="平台调用量"
      subtitle="全部调用方汇总 · 按自然日统计"
      :points="platformTrend.data?.points || []"
      :range="platformTrend.range"
      :metric="platformTrend.metric"
      :loading="platformTrend.loading"
      @update:range="changePlatformRange"
      @update:metric="value => platformTrend.metric = value"
    />

    <div class="toolbar">
      <el-input v-model="filters.keyword" placeholder="按调用方标识 / 名称搜索" clearable style="width:240px" />
      <el-select v-model="filters.enabled" placeholder="全部状态" clearable style="width:140px">
        <el-option label="全部状态" value="" />
        <el-option label="启用" value="enabled" />
        <el-option label="停用" value="disabled" />
      </el-select>
      <span class="hint">共 {{ total }} 个调用方</span>
    </div>

    <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" style="margin-bottom:12px" />

    <el-table v-loading="loading" :data="pageRows"
              :empty-text="hasFilters ? '没有匹配的调用方，试试清除搜索或筛选条件' : '还没有调用方'">
      <el-table-column v-if="visible.clientId" label="调用方标识" min-width="140">
        <template #default="{ row }"><span class="mono">{{ row.clientId }}</span></template>
      </el-table-column>
      <el-table-column v-if="visible.name" prop="name" label="名称" min-width="150" />
      <el-table-column v-if="visible.authType" label="认证方式" min-width="150">
        <template #default="{ row }">
          <el-tag size="small" type="info">{{ row.authTypeLabel || row.authType || '—' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.enabled" label="状态" width="120">
        <template #default="{ row }">
          <el-switch v-if="row.toggleable" :model-value="row.enabled"
                     :loading="row._busy" @change="val => toggle(row, val)" />
          <el-tooltip v-else content="该认证方式由平台维护，不能在这里停用" placement="top">
            <el-tag size="small" :type="row.enabled ? 'success' : 'info'">
              {{ row.enabled ? '启用' : '停用' }}
            </el-tag>
          </el-tooltip>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.secretConfigured" label="密钥" width="110">
        <template #default="{ row }">
          <template v-if="row.secretBased">
            <el-tag size="small" :type="row.secretConfigured ? 'success' : 'info'">
              {{ row.secretConfigured ? '已配置' : '未配置' }}
            </el-tag>
          </template>
          <span v-else class="hint">无需密钥</span>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.createdAt" label="创建时间" width="170">
        <template #default="{ row }">{{ formatWhen(row.createdAt) }}</template>
      </el-table-column>
      <el-table-column v-if="visible.actions" label="操作" width="190">
        <template #default="{ row }">
          <el-button text type="primary" size="small" @click="openDetail(row)">会话与用量</el-button>
          <el-button
            text
            type="danger"
            size="small"
            :disabled="!row.toggleable || row.enabled"
            :title="!row.toggleable ? '平台维护的调用方不能删除'
              : row.enabled ? '请先停用调用方再删除' : '删除调用方（历史会话与用量保留）'"
            @click="removeClient(row)"
          >删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <div class="table-foot">
      <ColumnSettings :columns="columns" :visible="visible" @reset="resetColumns" />
      <el-pagination
        v-if="total > 0"
        :current-page="page"
        :page-size="pageSize"
        :page-sizes="[10, 20, 50, 100]"
        :total="total"
        layout="total, sizes, prev, pager, next"
        hide-on-single-page
        @current-change="changePage"
        @size-change="changePageSize"
      />
    </div>

    <el-dialog v-model="create.open" title="新建调用方" width="480px">
      <div class="hint" style="margin-bottom:12px">
        新建调用方使用「调用方密钥」认证，用于外部系统通过 <span class="mono">POST /api/v1/auth/exchange</span> 换取平台 JWT。
      </div>
      <el-form label-width="90px">
        <el-form-item label="调用方标识" required>
          <el-input v-model="create.clientId" placeholder="字母、数字、点、下划线、连字符，如 crm-portal" />
        </el-form-item>
        <el-form-item label="名称" required>
          <el-input v-model="create.name" placeholder="如 CRM 系统" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="create.open = false">取消</el-button>
        <el-button type="primary" :loading="create.submitting" @click="submitCreate">创建</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="secret.open" title="客户端密钥（仅展示一次）" width="560px">
      <el-alert type="warning" :closable="false" show-icon
                title="请立即复制保存。关闭后无法再次查看，只能重新创建调用方。" style="margin-bottom:12px" />
      <el-descriptions :column="1" border>
        <el-descriptions-item label="调用方标识"><span class="mono">{{ secret.client?.clientId }}</span></el-descriptions-item>
        <el-descriptions-item label="名称">{{ secret.client?.name }}</el-descriptions-item>
        <el-descriptions-item label="clientSecret">
          <span class="mono" style="word-break:break-all">{{ secret.value }}</span>
        </el-descriptions-item>
      </el-descriptions>
      <template #footer>
        <el-button @click="secret.open = false">我已保存</el-button>
        <el-button type="primary" @click="copySecret">复制密钥</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="detail.open" width="min(900px, 94vw)" top="5vh" class="client-dialog">
      <template #header>
        <div v-if="detail.client">
          <div class="client-dialog-title">
            <span class="mono">{{ detail.client.clientId }}</span>
            <el-tag size="small" type="info">{{ detail.client.authTypeLabel || detail.client.authType || '—' }}</el-tag>
            <el-tag size="small" :type="detail.client.enabled ? 'success' : 'info'">
              {{ detail.client.enabled ? '启用' : '停用' }}
            </el-tag>
          </div>
          <div class="client-dialog-sub">{{ detail.client.name }} · 会话与用量</div>
        </div>
      </template>
      <div v-loading="detail.loading" class="client-detail-body">
        <template v-if="detail.usage">
          <div class="client-section-head">
            <span class="client-section-title">累计用量</span>
            <span class="hint">全部时间</span>
          </div>
          <div class="client-kpis">
            <div class="client-kpi">
              <span class="kpi-label">总 tokens</span>
              <b class="kpi-value">{{ formatNum(detail.usage.totalTokens) }}</b>
            </div>
            <div class="client-kpi">
              <span class="kpi-label">输入 tokens</span>
              <b class="kpi-value">{{ formatNum(detail.usage.promptTokens) }}</b>
            </div>
            <div class="client-kpi">
              <span class="kpi-label">输出 tokens</span>
              <b class="kpi-value">{{ formatNum(detail.usage.completionTokens) }}</b>
            </div>
            <div class="client-kpi">
              <span class="kpi-label">调用次数</span>
              <b class="kpi-value">{{ formatNum(detail.usage.calls) }}</b>
            </div>
          </div>

          <UsageStatsPanel
            class="client-usage-panel"
            title="用量趋势"
            subtitle="按自然日统计 · 可切换时间范围与指标"
            :points="detail.trend?.points || []"
            :range="detail.range"
            :metric="detail.metric"
            :loading="detail.loading || detail.trendLoading"
            @update:range="changeDetailRange"
            @update:metric="value => detail.metric = value"
          />

          <section class="client-section">
            <div class="client-section-head">
              <span class="client-section-title">会话列表</span>
              <span class="hint">共 {{ detail.sessions.length }} 个会话</span>
            </div>
            <el-table :data="detail.sessions" max-height="320" empty-text="该调用方暂无会话">
              <el-table-column label="会话" min-width="220">
                <template #default="{ row }">
                  <div class="client-session-title">{{ row.title || '新对话' }}</div>
                  <div class="mono client-session-key" :title="row.sessionKey">{{ row.sessionKey }}</div>
                </template>
              </el-table-column>
              <el-table-column label="用户" width="110">
                <template #default="{ row }">{{ sessionUserLabel(row) }}</template>
              </el-table-column>
              <el-table-column label="创建时间" width="160">
                <template #default="{ row }">{{ formatWhen(row.createdAt) }}</template>
              </el-table-column>
            </el-table>
          </section>
        </template>
      </div>
      <template #footer>
        <el-button @click="detail.open = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { request, formatWhen, buildQuery } from '../api/http'
import { useServerList } from '../composables/useServerList'
import { useColumnPrefs } from '../composables/useColumnPrefs'
import ColumnSettings from '../components/ColumnSettings.vue'
import UsageStatsPanel from '../components/UsageStatsPanel.vue'

const columns = [
  { key: 'clientId', label: '调用方标识', locked: true },
  { key: 'name', label: '名称' },
  { key: 'authType', label: '认证方式' },
  { key: 'enabled', label: '状态' },
  { key: 'secretConfigured', label: '密钥' },
  { key: 'createdAt', label: '创建时间' },
  { key: 'actions', label: '操作', locked: true }
]

const { visible, reset: resetColumns } = useColumnPrefs('clients', columns)

const {
  rows: pageRows, total, page, pageSize, loading, error: loadError,
  filters, hasFilters, load, changePage, changePageSize
} = useServerList(
  query => request(`/admin/clients${buildQuery({
    page: query.page,
    size: query.size,
    keyword: query.keyword,
    enabled: query.enabled === '' ? '' : query.enabled === 'enabled'
  })}`),
  { keyword: '', enabled: '' },
  { mapRow: c => ({ ...c, _busy: false }), errorMessage: '加载调用方失败' }
)
const create = reactive({ open: false, clientId: '', name: '', submitting: false })
const secret = reactive({ open: false, client: null, value: '' })
const detail = reactive({
  open: false, client: null, loading: false, trendLoading: false,
  usage: null, trend: null, sessions: [], range: 14, metric: 'calls'
})
const platformTrend = reactive({ loading: false, data: null, range: 14, metric: 'calls' })
let platformTrendSeq = 0
let detailTrendSeq = 0

function formatNum(value) {
  return Number(value || 0).toLocaleString('zh-CN')
}

function sessionUserLabel(row) {
  if (row.username) return row.username
  return row.userId ? '未知用户' : '—'
}

function openCreate() {
  create.clientId = ''
  create.name = ''
  create.open = true
}

async function submitCreate() {
  const clientId = create.clientId.trim()
  const name = create.name.trim()
  if (!clientId || !name) return ElMessage.warning('请填写调用方标识与名称')
  create.submitting = true
  try {
    const result = await request('/admin/clients', { method: 'POST', body: { clientId, name } })
    create.open = false
    secret.client = result.client
    secret.value = result.secret
    secret.open = true
    await load()
  } catch (e) {
    ElMessage.error(e.message || '创建失败')
  } finally {
    create.submitting = false
  }
}

async function copySecret() {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(secret.value)
    } else {
      const ta = document.createElement('textarea')
      ta.value = secret.value
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    ElMessage.success('已复制')
  } catch (_) {
    ElMessage.warning('复制失败，请手动选中复制')
  }
}

async function toggle(row, enabled) {
  if (!row.toggleable) {
    ElMessage.warning('该调用方的认证方式由平台维护，不能在这里停用')
    return
  }
  if (!enabled) {
    try {
      await ElMessageBox.confirm(`停用后使用 ${row.clientId} 的调用方将无法再通过身份交换，确认停用？`, '停用调用方', {
        type: 'warning', confirmButtonText: '停用', cancelButtonText: '取消'
      })
    } catch (_) {
      return
    }
  }
  row._busy = true
  try {
    await request(`/admin/clients/${encodeURIComponent(row.clientId)}/enabled?enabled=${enabled}`, { method: 'PUT' })
    row.enabled = enabled
    ElMessage.success(enabled ? '已启用' : '已停用')
  } catch (e) {
    ElMessage.error(e.message || '操作失败')
  } finally {
    row._busy = false
  }
}

async function removeClient(row) {
  if (!row.toggleable) return ElMessage.warning('该调用方的认证方式由平台维护，不能删除')
  if (row.enabled) return ElMessage.warning('请先停用调用方再删除')
  let confirmId
  try {
    const result = await ElMessageBox.prompt(
      `将永久删除调用方「${row.clientId}」及其密钥摘要；历史会话与用量记录保留。此操作不可恢复，请输入调用方标识「${row.clientId}」确认。`,
      '删除调用方',
      {
        type: 'warning',
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
        inputPlaceholder: row.clientId,
        inputValidator: value => value === row.clientId || `请输入完整的调用方标识「${row.clientId}」`
      }
    )
    confirmId = result.value
  } catch (_) {
    return
  }
  if (confirmId !== row.clientId) return
  row._busy = true
  try {
    await request(`/admin/clients/${encodeURIComponent(row.clientId)}`, { method: 'DELETE' })
    ElMessage.success('调用方已删除')
    await load()
  } catch (e) {
    ElMessage.error(e.message || '删除失败')
  } finally {
    row._busy = false
  }
}

async function openDetail(row) {
  detail.open = true
  detail.client = row
  detail.loading = true
  detail.trendLoading = false
  detail.usage = null
  detail.trend = null
  detail.sessions = []
  detail.range = 14
  detail.metric = 'calls'
  const seq = ++detailTrendSeq
  try {
    const [usage, trend, sessions] = await Promise.all([
      request(`/admin/clients/${encodeURIComponent(row.clientId)}/usage`),
      request(`/admin/clients/${encodeURIComponent(row.clientId)}/usage/trend?days=14`),
      request(`/admin/clients/${encodeURIComponent(row.clientId)}/sessions`)
    ])
    if (seq !== detailTrendSeq) return
    detail.usage = usage
    detail.trend = trend
    detail.sessions = sessions || []
  } catch (e) {
    if (seq === detailTrendSeq) ElMessage.error(e.message || '加载失败')
  } finally {
    if (seq === detailTrendSeq) detail.loading = false
  }
}

async function loadDetailTrend() {
  if (!detail.client) return
  const seq = ++detailTrendSeq
  detail.trendLoading = true
  try {
    const data = await request(
      `/admin/clients/${encodeURIComponent(detail.client.clientId)}/usage/trend?days=${detail.range}`)
    if (seq !== detailTrendSeq) return
    detail.trend = data
  } catch (e) {
    if (seq === detailTrendSeq) ElMessage.error(e.message || '加载趋势失败')
  } finally {
    if (seq === detailTrendSeq) detail.trendLoading = false
  }
}

function changeDetailRange(days) {
  if (detail.range === days) return
  detail.range = days
  loadDetailTrend()
}

async function loadPlatformTrend() {
  const seq = ++platformTrendSeq
  platformTrend.loading = true
  try {
    const data = await request(`/admin/clients/usage/trend?days=${platformTrend.range}`)
    if (seq !== platformTrendSeq) return
    platformTrend.data = data
  } catch (_) {
    if (seq === platformTrendSeq && !platformTrend.data) platformTrend.data = null
  } finally {
    if (seq === platformTrendSeq) platformTrend.loading = false
  }
}

function changePlatformRange(days) {
  if (platformTrend.range === days) return
  platformTrend.range = days
  loadPlatformTrend()
}

onMounted(() => {
  load()
  loadPlatformTrend()
})
</script>
