<template>
  <div class="page-card tools-page">
    <div class="page-head">
      <div>
        <h1>工具目录</h1>
        <div class="sub">统一查看已接入的业务工具与平台内置工具。业务工具可管理启停、权限要求与人工确认；平台内置工具由平台注册、只读。</div>
      </div>
      <div>
        <el-button :loading="loading" @click="refreshAll">刷新</el-button>
      </div>
    </div>

    <div class="catalog-tabs" role="tablist" aria-label="工具类型">
      <button
        v-for="tab in typeTabs"
        :key="tab.value"
        type="button"
        role="tab"
        class="catalog-tab"
        :class="{ 'is-active': filters.type === tab.value }"
        :aria-selected="filters.type === tab.value"
        @click="setType(tab.value)"
      >
        {{ tab.label }}
      </button>
    </div>

    <div class="catalog-toolbar">
      <el-input
        v-model="filters.keyword"
        :placeholder="searchPlaceholder"
        clearable
        class="catalog-search"
      />
      <template v-if="showBusinessFilters">
        <el-select v-model="filters.sourceKey" placeholder="全部来源" clearable style="width:168px">
          <el-option label="全部来源" value="" />
          <el-option v-for="key in sourceKeys" :key="key" :label="key" :value="key" />
        </el-select>
        <el-select v-model="filters.state" placeholder="全部状态" clearable style="width:140px">
          <el-option label="全部状态" value="" />
          <el-option label="已启用" value="enabled" />
          <el-option label="未启用" value="disabled" />
          <el-option label="契约已移除" value="stale" />
        </el-select>
      </template>
      <span class="catalog-count">共 <b>{{ total }}</b> 个工具</span>
    </div>

    <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" style="margin-bottom:12px" />

    <el-table v-loading="loading" :data="pageRows" row-key="_rowKey" :empty-text="emptyText">
      <el-table-column v-if="show('name')" label="工具" width="220">
        <template #default="{ row }">
          <div class="tool-identity">
            <span class="mono tool-name" :title="row.name">{{ row.name }}</span>
            <span class="tool-origin">
              {{ isBusinessRow(row) ? `业务工具 · ${row.business.sourceKey}` : '平台内置 · 只读' }}
            </span>
          </div>
        </template>
      </el-table-column>
      <el-table-column v-if="show('description')" label="描述" min-width="240">
        <template #default="{ row }">
          <span class="cell-ellipsis">{{ row.description || '—' }}</span>
        </template>
      </el-table-column>
      <el-table-column v-if="show('policy')" label="权限与确认" width="184">
        <template #default="{ row }">
          <div v-if="isBusinessRow(row) && row.business.present" class="policy-tags">
            <span
              v-if="row.business.requiredPermission"
              class="policy-chip"
              :title="`${row.business.requiredPermission}（${permissionSourceLabel(row)}）`"
            >{{ row.business.requiredPermission }}</span>
            <span
              v-if="row.business.permissionReviewRequired"
              class="policy-chip policy-chip-review"
              title="契约已移除权限声明，当前沿用上次生效权限，待管理员确认"
            >权限待确认</span>
            <span
              v-if="row.business.requireConfirm"
              class="policy-chip policy-chip-confirm"
              :title="row.business.confirmOverridden ? '需要人工确认（管理员设置）' : '需要人工确认（契约声明）'"
            >需确认</span>
            <span v-if="!row.business.requiredPermission && !row.business.requireConfirm" class="cell-none">无</span>
          </div>
          <span v-else-if="isBusinessRow(row)" class="cell-none">—</span>
          <span v-else class="cell-none">无</span>
        </template>
      </el-table-column>
      <el-table-column v-if="show('enabled')" label="启用" width="64">
        <template #default="{ row }">
          <el-switch
            v-if="isBusinessRow(row) && row.business.present"
            :model-value="row.business.enabled"
            :loading="row._busy"
            @change="value => toggle(row, value)"
          />
          <el-switch v-else-if="!isBusinessRow(row)" :model-value="true" disabled />
          <span v-else class="cell-dash">—</span>
        </template>
      </el-table-column>
      <el-table-column v-if="show('updatedAt')" label="更新时间" width="144">
        <template #default="{ row }">
          <span>{{ formatWhen(row.updatedAt) }}</span>
        </template>
      </el-table-column>
      <el-table-column v-if="show('actions')" label="操作" width="120" fixed="right">
        <template #default="{ row }">
          <div class="row-actions">
            <el-button link type="primary" size="small" @click="openDetail(row)">详情</el-button>
            <el-button
              v-if="isBusinessRow(row)"
              link
              type="primary"
              size="small"
              :disabled="!row.business.present"
              @click="openPolicy(row)"
            >治理策略</el-button>
          </div>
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

    <el-dialog v-model="detailVisible" width="min(720px, 94vw)" top="7vh">
      <template #header>
        <div v-if="viewingTool" class="detail-head">
          <div class="detail-title-line">
            <span class="mono detail-name">{{ viewingTool.name }}</span>
            <span class="origin-kind">{{ isBusinessRow(viewingTool) ? '业务工具' : '平台内置' }}</span>
            <span v-if="isBusinessRow(viewingTool)" class="status-mark" :class="statusOf(viewingTool).tone">
              {{ statusOf(viewingTool).label }}
            </span>
            <span v-else class="status-mark positive">已启用</span>
          </div>
          <p class="detail-desc">{{ viewingTool.description || '暂无描述' }}</p>
        </div>
      </template>

      <div v-if="viewingTool" class="tool-detail-body">
        <dl v-if="isBusinessRow(viewingTool)" class="detail-facts">
          <div class="fact">
            <dt>来源</dt>
            <dd>
              <span class="mono">{{ viewingTool.business.sourceKey }}</span>
              <span v-if="sourceIdentity[viewingTool.business.sourceKey] === 'shared-service-account'" class="meta-note">
                共享服务账号
              </span>
            </dd>
          </div>
          <div class="fact">
            <dt>更新时间</dt>
            <dd>{{ formatWhen(viewingTool.updatedAt) }}</dd>
          </div>
          <div class="fact wide">
            <dt>HTTP</dt>
            <dd>
              <span class="http-method">{{ viewingTool.business.httpMethod }}</span>
              <span class="mono http-url">{{ viewingTool.business.urlTemplate }}</span>
            </dd>
          </div>
          <div class="fact wide">
            <dt>接口身份</dt>
            <dd>
              <span class="mono">{{ viewingTool.business.operationKey || '—' }}</span>
              <span class="meta-note">稳定身份，不随操作名变化</span>
            </dd>
          </div>
          <div v-if="viewingTool.business.operationId" class="fact wide">
            <dt>契约操作名</dt>
            <dd><span class="mono">{{ viewingTool.business.operationId }}</span></dd>
          </div>
          <div class="fact">
            <dt>权限要求</dt>
            <dd>
              <template v-if="viewingTool.business.requiredPermission">
                <span class="policy-chip">{{ viewingTool.business.requiredPermission }}</span>
                <span class="meta-note">{{ permissionSourceLabel(viewingTool) }}</span>
              </template>
              <span v-else>无（全员可用）</span>
              <span v-if="viewingTool.business.permissionReviewRequired" class="meta-note policy-review-note">
                契约已移除权限声明，当前沿用上次生效权限；请到「治理策略」确认后再调用
              </span>
            </dd>
          </div>
          <div class="fact">
            <dt>人工确认</dt>
            <dd>
              <span>{{ viewingTool.business.requireConfirm ? '需要人工确认' : '不需要人工确认' }}</span>
              <span class="meta-note">{{ viewingTool.business.confirmOverridden ? '管理员设置' : '契约声明' }}</span>
            </dd>
          </div>
          <div class="fact wide">
            <dt>启用状态</dt>
            <dd>
              <span>{{ viewingTool.business.enabled ? '已启用，模型可见并可调用' : '未启用，对模型不可见' }}</span>
            </dd>
          </div>
        </dl>
        <dl v-else class="detail-facts">
          <div class="fact">
            <dt>类型</dt>
            <dd>平台内置工具</dd>
          </div>
          <div class="fact">
            <dt>更新时间</dt>
            <dd>
              <span>{{ formatWhen(viewingTool.updatedAt) }}</span>
              <span class="meta-note">随平台服务启动</span>
            </dd>
          </div>
          <div class="fact wide">
            <dt>执行</dt>
            <dd>平台进程内只读执行，不经过业务系统</dd>
          </div>
          <div class="fact">
            <dt>启用状态</dt>
            <dd>已启用，模型可见并可调用（只读）</dd>
          </div>
          <div class="fact">
            <dt>人工确认</dt>
            <dd>不需要人工确认</dd>
          </div>
          <div class="fact wide">
            <dt>权限要求</dt>
            <dd>无（全员可用）</dd>
          </div>
        </dl>

        <section class="detail-section">
          <div class="section-head">
            <h3>输入参数</h3>
            <span class="section-count">{{ viewingTool.parameters?.length || 0 }} 个</span>
          </div>
          <div v-if="viewingTool.parameters && viewingTool.parameters.length" class="param-list">
            <div v-for="param in viewingTool.parameters" :key="param.name" class="param-row">
              <div class="param-main">
                <span class="mono param-name">{{ param.name }}</span>
                <span class="param-type">{{ param.type || 'any' }}</span>
                <span v-if="param.required" class="param-required">必填</span>
                <span v-else class="meta-note">可选</span>
              </div>
              <div class="param-desc">{{ param.description || '—' }}</div>
              <div v-if="param.enumValues && param.enumValues.length" class="param-enum">
                可选值：<span class="mono">{{ param.enumValues.join(' / ') }}</span>
              </div>
            </div>
          </div>
          <div v-else class="empty-inline">该工具无需输入参数。</div>
        </section>

        <el-collapse v-if="viewingTool.prettySchema" style="margin-top:14px">
          <el-collapse-item title="原始输入 Schema" name="schema">
            <pre class="schema-code mono">{{ viewingTool.prettySchema }}</pre>
          </el-collapse-item>
        </el-collapse>
      </div>

      <template #footer>
        <el-button @click="detailVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="dialogVisible" title="治理策略" width="560px" :close-on-click-modal="false">
      <el-form v-if="editing" label-width="96px">
        <el-form-item label="工具">
          <span class="mono">{{ editing.name }}</span>
        </el-form-item>
        <el-form-item label="启用">
          <div>
            <el-switch v-model="form.enabled" />
            <div class="policy-hint">启用后，该工具会进入模型可调用的工具清单。</div>
          </div>
        </el-form-item>
        <el-form-item label="权限要求">
          <div class="policy-field">
            <el-alert
              v-if="editing.business.permissionReviewRequired"
              type="warning"
              :closable="false"
              show-icon
              style="margin-bottom:10px"
            >
              <template #title>需要确认权限要求</template>
              契约已移除该工具的权限声明。为避免工具静默变为公开，当前仍沿用上次生效权限
              <span class="mono">{{ editing.business.retainedRequiredPermission || editing.business.requiredPermission || '—' }}</span>。
              选择「跟随契约」将清除权限要求（所有登录用户可用）；选择「管理员设置」可指定新的权限要求。
            </el-alert>
            <el-radio-group v-model="form.permissionMode">
              <el-radio value="contract">跟随契约</el-radio>
              <el-radio value="manual">管理员设置</el-radio>
            </el-radio-group>
            <div class="policy-hint">
              契约声明：{{ editing.business.contractRequiredPermission || '未声明（全员可用）' }}
            </div>
            <el-input
              v-if="form.permissionMode === 'manual'"
              v-model="form.requiredPermission"
              placeholder="留空表示所有登录用户可用"
              clearable
              style="margin-top:8px"
            />
          </div>
        </el-form-item>
        <el-form-item label="人工确认">
          <div class="policy-field">
            <el-radio-group v-model="form.confirmMode">
              <el-radio value="contract">跟随契约</el-radio>
              <el-radio value="manual">管理员设置</el-radio>
            </el-radio-group>
            <div class="policy-hint">
              契约声明：{{ editing.business.contractRequireConfirm ? '需要人工确认' : '不需要人工确认' }}
            </div>
            <el-switch
              v-if="form.confirmMode === 'manual'"
              v-model="form.requireConfirm"
              active-text="需要人工确认"
              inactive-text="不需要"
              style="margin-top:8px"
            />
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="savePolicy">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { request, formatWhen, buildQuery } from '../api/http'
import { useServerList } from '../composables/useServerList'
import { useColumnPrefs } from '../composables/useColumnPrefs'
import ColumnSettings from '../components/ColumnSettings.vue'

const sourceIdentity = ref({})
const sourceKeys = ref([])
const detailVisible = ref(false)
const viewingTool = ref(null)

const typeTabs = [
  { value: 'all', label: '全部工具' },
  { value: 'business', label: '业务工具' },
  { value: 'builtin', label: '平台内置' },
]

const columns = [
  { key: 'name', label: '工具', locked: true },
  { key: 'description', label: '描述' },
  { key: 'policy', label: '权限与确认' },
  { key: 'enabled', label: '启用', locked: true },
  { key: 'updatedAt', label: '更新时间' },
  { key: 'actions', label: '操作', locked: true },
]
const { visible, reset: resetColumns } = useColumnPrefs('tools', columns)

const dialogVisible = ref(false)
const saving = ref(false)
const editing = ref(null)
const form = reactive({
  enabled: false,
  permissionMode: 'contract',
  requiredPermission: '',
  confirmMode: 'contract',
  requireConfirm: false,
})

const {
  rows: pageRows, total, page, pageSize, loading, error: loadError,
  filters, load, changePage, changePageSize
} = useServerList(
  query => request(`/admin/tools${buildQuery({
    page: query.page,
    size: query.size,
    keyword: query.keyword,
    type: query.type === 'all' ? '' : query.type,
    sourceKey: query.sourceKey,
    state: query.state
  })}`),
  { type: 'all', keyword: '', sourceKey: '', state: '' },
  {
    mapRow: tool => ({
      ...tool,
      _busy: false,
      _rowKey: `${tool.origin}:${tool.name}`,
      prettySchema: formatSchema(tool.inputSchema)
    }),
    errorMessage: '加载工具失败'
  }
)

const showBusinessFilters = computed(() => filters.type === 'business')
const searchPlaceholder = computed(() =>
  filters.type === 'builtin' ? '搜索工具名或描述' : '搜索工具名、描述、来源或接口'
)
const hasActiveFilters = computed(() => Boolean(filters.keyword || filters.sourceKey || filters.state))
const emptyText = computed(() => {
  if (hasActiveFilters.value) return '没有匹配的工具，试试清除搜索或筛选条件'
  if (filters.type === 'business') return '暂无业务工具，请先到「契约来源」完成对账'
  if (filters.type === 'builtin') return '暂无平台内置工具'
  return '暂无可用工具'
})

function show(key) {
  return visible[key]
}

function isBusinessRow(row) {
  return row.origin === 'business' && Boolean(row.business)
}

function statusOf(row) {
  if (!row.business.present) return { label: '契约已移除', tone: 'muted' }
  return row.business.enabled
    ? { label: '已启用', tone: 'positive' }
    : { label: '未启用', tone: 'muted' }
}

function permissionSourceLabel(row) {
  if (row.business.permissionOverridden) return '管理员设置'
  if (row.business.permissionReviewRequired) return '待管理员确认（暂沿用上次生效权限）'
  return '契约声明'
}

function setType(value) {
  if (filters.type === value) return
  filters.type = value
  if (value !== 'business') {
    filters.sourceKey = ''
    filters.state = ''
  }
}

function formatSchema(schema) {
  try {
    return JSON.stringify(JSON.parse(schema || '{}'), null, 2)
  } catch (_) {
    return schema || '{}'
  }
}

function openDetail(row) {
  viewingTool.value = row
  detailVisible.value = true
}

async function toggle(row, enabled) {
  if (!isBusinessRow(row) || !row.business.present) return
  if (!enabled) {
    try {
      await ElMessageBox.confirm(
        `停用工具 ${row.name} 后，模型清单与调用都会立即移除它。确认停用？`,
        '停用工具',
        { type: 'warning', confirmButtonText: '停用', cancelButtonText: '取消' }
      )
    } catch (_) {
      return
    }
  }
  row._busy = true
  try {
    await request(`/admin/tools/${row.business.id}/enabled?enabled=${enabled}`, { method: 'PUT' })
    row.business.enabled = enabled
    ElMessage.success(enabled ? '工具已启用' : '工具已停用')
  } catch (e) {
    ElMessage.error(e.message || '操作失败')
  } finally {
    row._busy = false
  }
}

function openPolicy(row) {
  if (!isBusinessRow(row) || !row.business.present) return
  editing.value = row
  form.enabled = !!row.business.enabled
  form.permissionMode = row.business.permissionOverridden || row.business.permissionReviewRequired
    ? 'manual'
    : 'contract'
  form.requiredPermission = row.business.permissionOverridden
    ? (row.business.requiredPermission || '')
    : (row.business.permissionReviewRequired
      ? (row.business.retainedRequiredPermission || row.business.requiredPermission || '')
      : '')
  form.confirmMode = row.business.confirmOverridden ? 'manual' : 'contract'
  form.requireConfirm = !!row.business.requireConfirm
  dialogVisible.value = true
}

async function savePolicy() {
  if (!editing.value) return
  saving.value = true
  try {
    await request(`/admin/tools/${editing.value.business.id}/policy`, {
      method: 'PUT',
      body: {
        enabled: form.enabled,
        permissionMode: form.permissionMode,
        requiredPermission: form.permissionMode === 'manual' ? form.requiredPermission : null,
        confirmMode: form.confirmMode,
        requireConfirm: form.confirmMode === 'manual' ? form.requireConfirm : null,
      },
    })
    ElMessage.success('治理策略已保存')
    dialogVisible.value = false
    await load()
  } catch (e) {
    ElMessage.error(e.message || '保存失败')
  } finally {
    saving.value = false
  }
}

async function loadSourceIdentity() {
  try {
    const data = await request('/admin/sources?size=100')
    const map = {}
    const keys = []
    for (const source of data?.items || []) {
      keys.push(source.sourceKey)
      if (source.sourceKey && source.identityMode) map[source.sourceKey] = source.identityMode
    }
    sourceKeys.value = keys.sort()
    sourceIdentity.value = map
  } catch (_) {
    // 来源身份是详情中的辅助信息，加载失败不影响工具目录
  }
}

async function refreshAll() {
  await Promise.all([load(), loadSourceIdentity()])
}

onMounted(refreshAll)
</script>

<style scoped>
.catalog-tabs {
  display: flex;
  gap: 26px;
  margin-bottom: 14px;
  border-bottom: 1px solid var(--border);
  overflow-x: auto;
}

.catalog-tab {
  position: relative;
  flex: none;
  padding: 7px 0 11px;
  border: 0;
  background: none;
  color: var(--muted);
  font: inherit;
  font-size: 14px;
  line-height: 20px;
  cursor: pointer;
  transition: color 0.15s ease;
}

.catalog-tab:hover {
  color: var(--text);
}

.catalog-tab.is-active {
  color: var(--text);
  font-weight: 600;
}

.catalog-tab.is-active::after {
  content: '';
  position: absolute;
  right: 0;
  bottom: -1px;
  left: 0;
  height: 2px;
  border-radius: 1px;
  background: var(--text);
}

.catalog-tab:focus-visible {
  border-radius: 4px;
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.catalog-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.catalog-search {
  width: 300px;
}

.catalog-count {
  margin-left: auto;
  color: var(--muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.catalog-count b {
  color: var(--text);
  font-weight: 600;
}

.tool-identity {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.tool-name {
  display: block;
  overflow: hidden;
  color: var(--text);
  font-size: 12.5px;
  line-height: 18px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tool-origin {
  overflow: hidden;
  color: var(--muted);
  font-size: 11.5px;
  line-height: 16px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.policy-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.policy-chip {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  min-width: 0;
  min-height: 20px;
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--pill-accent-bg);
  color: var(--pill-accent-ink);
  font-family: var(--font-mono);
  font-size: 11px;
  line-height: 14px;
  white-space: normal;
  overflow-wrap: anywhere;
  word-break: break-all;
}

.policy-chip-confirm {
  background: var(--pill-warning-bg);
  box-shadow: inset 0 0 0 1px var(--pill-warning-border);
  color: var(--pill-warning-ink);
  font-family: var(--font);
}

.policy-chip-review {
  background: var(--pill-warning-bg);
  box-shadow: inset 0 0 0 1px var(--pill-warning-border);
  color: var(--pill-warning-ink);
  font-family: var(--font);
}

.policy-review-note {
  flex-basis: 100%;
  color: var(--warning);
  white-space: normal;
}

.cell-ellipsis {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cell-none {
  color: var(--muted);
  font-size: 13px;
}

.cell-dash {
  color: var(--faint);
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}

.row-actions :deep(.el-button + .el-button) {
  margin-left: 0;
}

.detail-title-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding-right: 28px;
}

.origin-kind {
  display: inline-flex;
  flex: none;
  align-items: center;
  height: 20px;
  padding: 0 6px;
  border-radius: 4px;
  background: var(--pill-neutral-bg);
  color: var(--pill-neutral-ink);
  font-size: 11.5px;
  font-weight: 500;
  white-space: nowrap;
}

.detail-name {
  color: var(--text);
  font-size: 17px;
  font-weight: 600;
  line-height: 24px;
  word-break: break-all;
}

.status-mark {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--muted);
  font-size: 12px;
  white-space: nowrap;
}

.status-mark::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.55;
}

.status-mark.positive {
  color: var(--positive);
}

.status-mark.positive::before {
  opacity: 1;
}

.detail-desc {
  margin: 6px 0 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.65;
  text-wrap: pretty;
}

.tool-detail-body {
  max-height: 64vh;
  padding-right: 4px;
  overflow-y: auto;
}

.detail-facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 24px;
  margin: 0 0 18px;
}

.fact {
  display: grid;
  grid-template-columns: 80px minmax(0, 1fr);
  gap: 8px;
  align-items: start;
  min-width: 0;
  padding: 10px 0;
  border-bottom: 1px solid var(--rule);
}

.fact.wide {
  grid-column: 1 / -1;
}

.fact dt {
  color: var(--muted);
  font-size: 12px;
  line-height: 20px;
}

.fact dd {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
  margin: 0;
  color: var(--text);
  font-size: 13px;
  line-height: 20px;
}

.meta-note {
  color: var(--muted);
  font-size: 12px;
  white-space: nowrap;
}

.http-method {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 6px;
  border-radius: 4px;
  background: var(--pill-neutral-bg);
  color: var(--pill-neutral-ink);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
}

.http-url {
  min-width: 0;
  color: var(--text-soft);
  font-size: 12px;
  word-break: break-all;
}

.detail-section {
  margin-top: 2px;
}

.section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 8px;
}

.section-head h3 {
  margin: 0;
  color: var(--text);
  font-size: 14px;
  font-weight: 600;
  line-height: 20px;
}

.section-count {
  color: var(--muted);
  font-size: 12px;
}

.param-list {
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius-card);
}

.param-row {
  padding: 10px 12px;
  border-bottom: 1px solid var(--rule);
}

.param-row:last-child {
  border-bottom: 0;
}

.param-main {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.param-name {
  color: var(--text);
  font-size: 12.5px;
  font-weight: 500;
}

.param-type {
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 11.5px;
}

.param-required {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 5px;
  border-radius: 4px;
  background: var(--pill-warning-bg);
  box-shadow: inset 0 0 0 1px var(--pill-warning-border);
  color: var(--pill-warning-ink);
  font-size: 11px;
  font-weight: 500;
}

.param-desc {
  margin-top: 4px;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.55;
}

.param-enum {
  margin-top: 3px;
  color: var(--muted);
  font-size: 12px;
}

.empty-inline {
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-card);
  color: var(--muted);
  font-size: 13px;
}

.schema-code {
  max-height: 240px;
  margin: 0;
  padding: 12px;
  overflow-y: auto;
  border-radius: 6px;
  background: var(--el-fill-color-light);
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
}

.policy-field {
  width: 100%;
}

.policy-hint {
  margin-top: 6px;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.6;
}

@media (max-width: 760px) {
  .catalog-search {
    width: 100%;
  }

  .catalog-count {
    margin-left: 0;
  }

  .detail-facts {
    grid-template-columns: 1fr;
  }

  .fact.wide {
    grid-column: auto;
  }
}
</style>
