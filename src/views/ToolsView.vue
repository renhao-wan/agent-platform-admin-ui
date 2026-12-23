<template>
  <div class="page-card">
    <div class="page-head">
      <div>
        <h1>工具目录</h1>
        <div class="sub">
          业务工具由契约对账同步并支持启停与治理策略；平台内置工具由代码注册、只读展示，
          按话术本地按需选择。两类工具共用统一列表与筛选分页，各自只展示本类型有意义的字段。
        </div>
      </div>
      <el-button @click="refreshAll">刷新</el-button>
    </div>

    <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" style="margin-bottom:12px" />

    <div class="toolbar">
      <el-input v-model="filters.keyword" placeholder="按工具名 / 描述 / 来源 / 触发关键词过滤" clearable style="width:300px" />
      <el-select v-model="filters.type" placeholder="全部类型" style="width:140px" @change="onTypeChange">
        <el-option label="全部类型" value="" />
        <el-option label="业务工具" value="business" />
        <el-option label="平台内置" value="builtin" />
      </el-select>
      <el-select v-model="filters.sourceKey" placeholder="全部来源" clearable style="width:190px"
                 :disabled="filters.type === 'builtin'">
        <el-option label="全部来源" value="" />
        <el-option v-for="s in sourceKeys" :key="s" :label="s" :value="s" />
      </el-select>
      <el-select v-model="filters.state" placeholder="全部状态" clearable style="width:160px"
                 :disabled="filters.type === 'builtin'">
        <el-option label="全部状态" value="" />
        <el-option label="已启用" value="enabled" />
        <el-option label="未启用" value="disabled" />
        <el-option label="契约已移除" value="stale" />
      </el-select>
      <span class="hint">共 {{ total }} 个工具</span>
    </div>

    <el-table v-loading="loading" :data="pageRows" row-key="_rowKey"
              :empty-text="hasFilters ? '没有匹配的工具，试试清除筛选条件' : '暂无工具，请先到「契约来源」完成一次对账'">
      <el-table-column v-if="show('name')" label="工具名" min-width="210">
        <template #default="{ row }">
          <span class="mono">{{ row.name }}</span>
        </template>
      </el-table-column>
      <el-table-column v-if="show('origin')" label="类型" width="96">
        <template #default="{ row }">
          <el-tag size="small" :type="row.origin === 'builtin' ? 'info' : ''" effect="plain">
            {{ row.origin === 'builtin' ? '平台内置' : '业务工具' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column v-if="show('description')" prop="description" label="描述（模型据此选工具）" min-width="240" show-overflow-tooltip />
      <el-table-column v-if="show('params')" label="参数" width="100">
        <template #default="{ row }">
          <el-tag v-if="row.parameters && row.parameters.length" size="small" effect="plain">
            {{ row.parameters.length }} 个参数
          </el-tag>
          <span v-else class="hint">无参数</span>
        </template>
      </el-table-column>
      <el-table-column v-if="show('summary')" label="摘要" min-width="230">
        <template #default="{ row }">
          <template v-if="row.origin === 'business'">
            <span>{{ row.business.sourceKey }}</span>
            <el-tag v-if="sourceIdentity[row.business.sourceKey] === 'shared-service-account'"
                    size="small" type="warning" style="margin-left:6px"
                    title="共享服务账号：该后台不区分用户，调用记录记在共享账号名下">
              共享账号
            </el-tag>
            <el-tag size="small" :type="row.business.enabled ? 'success' : 'info'"
                    effect="plain" style="margin-left:6px">
              {{ !row.business.present ? '契约已移除' : (row.business.enabled ? '已启用' : '未启用') }}
            </el-tag>
          </template>
          <template v-else>
            <div v-if="row.builtin.triggerKeywords && row.builtin.triggerKeywords.length"
                 class="keyword-tags" :title="row.builtin.triggerKeywords.join('、')">
              <el-tag v-for="keyword in row.builtin.triggerKeywords.slice(0, 3)" :key="keyword"
                      size="small" effect="plain">{{ keyword }}</el-tag>
              <span v-if="row.builtin.triggerKeywords.length > 3" class="hint">
                +{{ row.builtin.triggerKeywords.length - 3 }}
              </span>
            </div>
            <span v-else class="hint">—</span>
          </template>
        </template>
      </el-table-column>

      <!-- 业务工具专属列 -->
      <el-table-column v-if="show('http')" label="HTTP" min-width="180" show-overflow-tooltip>
        <template #default="{ row }">
          <el-tag size="small" type="info" style="margin-right:6px">{{ row.business.httpMethod }}</el-tag>
          <span class="mono" style="font-size:12px">{{ row.business.urlTemplate }}</span>
        </template>
      </el-table-column>
      <el-table-column v-if="show('sourceKey')" label="来源" width="190">
        <template #default="{ row }">
          <span>{{ row.business.sourceKey }}</span>
          <el-tag v-if="sourceIdentity[row.business.sourceKey] === 'shared-service-account'"
                  size="small" type="warning" style="margin-left:6px"
                  title="共享服务账号：该后台不区分用户，调用记录记在共享账号名下">
            共享账号
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column v-if="show('requiredPermission')" label="权限要求" min-width="180">
        <template #default="{ row }">
          <div v-if="row.business.requiredPermission" class="policy-cell">
            <el-tag size="small">{{ row.business.requiredPermission }}</el-tag>
            <el-tag size="small" :type="row.business.permissionOverridden ? 'warning' : 'info'" effect="plain">
              {{ row.business.permissionOverridden ? '管理员' : '契约' }}
            </el-tag>
          </div>
          <span v-else class="hint">无（全员可用）</span>
        </template>
      </el-table-column>
      <el-table-column v-if="show('requireConfirm')" label="人工确认" width="130">
        <template #default="{ row }">
          <div v-if="row.business.requireConfirm" class="policy-cell">
            <el-tag size="small" type="danger">需要</el-tag>
            <el-tag size="small" :type="row.business.confirmOverridden ? 'warning' : 'info'" effect="plain">
              {{ row.business.confirmOverridden ? '管理员' : '契约' }}
            </el-tag>
          </div>
          <span v-else class="hint">不需要</span>
        </template>
      </el-table-column>
      <el-table-column v-if="show('flags')" label="标记" width="110">
        <template #default="{ row }">
          <el-tag v-if="!row.business.present" size="small" type="info">契约已移除</el-tag>
          <span v-else class="hint">—</span>
        </template>
      </el-table-column>
      <el-table-column v-if="show('enabled')" label="启用" width="90">
        <template #default="{ row }">
          <el-switch :model-value="row.business.enabled" :loading="row._busy"
                     :disabled="!row.business.present" @change="val => toggle(row, val)" />
        </template>
      </el-table-column>

      <!-- 内置工具专属列 -->
      <el-table-column v-if="show('keywords')" label="触发关键词（只读）" min-width="240">
        <template #default="{ row }">
          <div v-if="row.builtin.triggerKeywords && row.builtin.triggerKeywords.length"
               class="keyword-tags" :title="row.builtin.triggerKeywords.join('、')">
            <el-tag v-for="keyword in row.builtin.triggerKeywords" :key="keyword"
                    size="small" effect="plain">{{ keyword }}</el-tag>
          </div>
          <span v-else class="hint">—</span>
        </template>
      </el-table-column>

      <el-table-column v-if="show('actions')" label="操作" width="150">
        <template #default="{ row }">
          <el-button size="small" link type="primary" @click="openDetail(row)">详情</el-button>
          <el-button v-if="row.origin === 'business'" size="small" link type="primary"
                     :disabled="!row.business.present" @click="openPolicy(row)">治理策略</el-button>
        </template>
      </el-table-column>
      <el-table-column v-if="show('updatedAt')" label="更新时间" width="160">
        <template #default="{ row }">{{ formatWhen(row.business.updatedAt) }}</template>
      </el-table-column>
    </el-table>

    <div class="table-foot">
      <ColumnSettings :columns="activeColumns" :visible="visible" @reset="resetColumns" />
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

    <el-dialog v-model="detailVisible" title="工具详情" width="700px" top="8vh">
      <div v-if="viewingTool" class="tool-detail-body">
        <el-descriptions :column="1" border>
          <el-descriptions-item label="工具名">
            <span class="mono">{{ viewingTool.name }}</span>
            <el-tag size="small" :type="viewingTool.origin === 'builtin' ? 'info' : ''"
                    effect="plain" style="margin-left:6px">
              {{ viewingTool.origin === 'builtin' ? '平台内置' : '业务工具' }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="描述">{{ viewingTool.description || '—' }}</el-descriptions-item>
          <template v-if="viewingTool.business">
            <el-descriptions-item label="来源">
              <span>{{ viewingTool.business.sourceKey || '—' }}</span>
              <el-tag v-if="sourceIdentity[viewingTool.business.sourceKey] === 'shared-service-account'"
                      size="small" type="warning" style="margin-left:6px">共享账号</el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="HTTP">
              <el-tag size="small" type="info" style="margin-right:6px">{{ viewingTool.business.httpMethod }}</el-tag>
              <span class="mono" style="font-size:12px">{{ viewingTool.business.urlTemplate }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="权限要求">
              <template v-if="viewingTool.business.requiredPermission">
                <el-tag size="small">{{ viewingTool.business.requiredPermission }}</el-tag>
                <el-tag size="small" :type="viewingTool.business.permissionOverridden ? 'warning' : 'info'"
                        effect="plain" style="margin-left:6px">
                  {{ viewingTool.business.permissionOverridden ? '管理员设置' : '契约声明' }}
                </el-tag>
              </template>
              <span v-else class="hint">无（全员可用）</span>
            </el-descriptions-item>
            <el-descriptions-item label="人工确认">
              <template v-if="viewingTool.business.requireConfirm">
                <el-tag size="small" type="danger">需要</el-tag>
                <el-tag size="small" :type="viewingTool.business.confirmOverridden ? 'warning' : 'info'"
                        effect="plain" style="margin-left:6px">
                  {{ viewingTool.business.confirmOverridden ? '管理员设置' : '契约声明' }}
                </el-tag>
              </template>
              <span v-else class="hint">不需要</span>
            </el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag v-if="!viewingTool.business.present" size="small" type="info">契约已移除</el-tag>
              <el-tag v-else-if="viewingTool.business.enabled" size="small" type="success">已启用</el-tag>
              <el-tag v-else size="small" type="info">未启用</el-tag>
            </el-descriptions-item>
          </template>
          <template v-else-if="viewingTool.builtin">
            <el-descriptions-item label="触发关键词（只读）">
              <div v-if="viewingTool.builtin.triggerKeywords && viewingTool.builtin.triggerKeywords.length"
                   class="keyword-tags">
                <el-tag v-for="keyword in viewingTool.builtin.triggerKeywords" :key="keyword"
                        size="small" effect="plain">{{ keyword }}</el-tag>
              </div>
              <span v-else class="hint">—</span>
            </el-descriptions-item>
            <el-descriptions-item label="选择方式">按话术本地按需选择，不常驻模型上下文</el-descriptions-item>
          </template>
        </el-descriptions>
        <div class="detail-section-title">输入参数</div>
        <el-table v-if="viewingTool.parameters && viewingTool.parameters.length"
                  :data="viewingTool.parameters" size="small" border>
          <el-table-column label="参数名" width="140">
            <template #default="{ row }"><span class="mono">{{ row.name }}</span></template>
          </el-table-column>
          <el-table-column prop="type" label="类型" width="90" />
          <el-table-column label="必填" width="78">
            <template #default="{ row }">
              <el-tag v-if="row.required" size="small" type="warning" effect="plain">必填</el-tag>
              <span v-else class="hint">可选</span>
            </template>
          </el-table-column>
          <el-table-column label="说明" min-width="260">
            <template #default="{ row }">
              <span>{{ row.description || '—' }}</span>
              <div v-if="row.enumValues && row.enumValues.length" class="hint" style="margin-top:4px">
                可选值：<span class="mono">{{ row.enumValues.join(' / ') }}</span>
              </div>
            </template>
          </el-table-column>
        </el-table>
        <div v-else class="hint no-params">该工具无需输入参数。</div>
        <el-collapse style="margin-top:14px">
          <el-collapse-item title="查看原始 Schema（只读）" name="schema">
            <pre class="schema-code mono">{{ viewingTool.prettySchema }}</pre>
          </el-collapse-item>
        </el-collapse>
      </div>
      <template #footer>
        <el-button @click="detailVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="dialogVisible" title="治理策略" width="560px" :close-on-click-modal="false">
      <el-form v-if="editing" label-width="110px">
        <el-form-item label="工具">
          <span class="mono">{{ editing.name }}</span>
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="form.enabled" />
          <span class="hint" style="margin-left:10px">启用后模型才能看到并调用该工具</span>
        </el-form-item>
        <el-form-item label="权限要求">
          <div style="width:100%">
            <el-radio-group v-model="form.permissionMode">
              <el-radio value="contract">跟随契约</el-radio>
              <el-radio value="manual">管理员设置</el-radio>
            </el-radio-group>
            <div class="hint" style="margin-top:6px">
              契约声明：{{ editing.business.contractRequiredPermission || '未声明（全员可用）' }}
            </div>
            <el-input v-if="form.permissionMode === 'manual'" v-model="form.requiredPermission"
                      placeholder="留空表示所有登录用户可用" clearable style="margin-top:8px" />
          </div>
        </el-form-item>
        <el-form-item label="人工确认">
          <div style="width:100%">
            <el-radio-group v-model="form.confirmMode">
              <el-radio value="contract">跟随契约</el-radio>
              <el-radio value="manual">管理员设置</el-radio>
            </el-radio-group>
            <div class="hint" style="margin-top:6px">
              契约声明：{{ editing.business.contractRequireConfirm ? '需要人工确认' : '不需要人工确认' }}
            </div>
            <el-switch v-if="form.confirmMode === 'manual'" v-model="form.requireConfirm"
                       active-text="需要人工确认" inactive-text="不需要" style="margin-top:8px" />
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

const columnDefs = [
  { key: 'name', label: '工具名', locked: true },
  { key: 'origin', label: '类型' },
  { key: 'description', label: '描述' },
  { key: 'params', label: '参数' },
  { key: 'summary', label: '摘要' },
  { key: 'keywords', label: '触发关键词' },
  { key: 'http', label: 'HTTP' },
  { key: 'sourceKey', label: '来源' },
  { key: 'requiredPermission', label: '权限要求' },
  { key: 'requireConfirm', label: '人工确认' },
  { key: 'flags', label: '标记' },
  { key: 'enabled', label: '启用', locked: true },
  { key: 'actions', label: '操作', locked: true },
  { key: 'updatedAt', label: '更新时间' }
]
const columnByKey = Object.fromEntries(columnDefs.map(col => [col.key, col]))
const columnsFor = keys => keys.map(key => columnByKey[key])

const allColumns = columnsFor(['name', 'origin', 'description', 'params', 'summary', 'actions'])
const businessColumns = columnsFor([
  'name', 'description', 'http', 'sourceKey', 'requiredPermission',
  'requireConfirm', 'flags', 'enabled', 'actions', 'updatedAt'
])
const builtinColumns = columnsFor(['name', 'description', 'keywords', 'params', 'actions'])

const { visible, reset: resetColumns } = useColumnPrefs('tools', columnDefs)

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
  filters, hasFilters, load, changePage, changePageSize
} = useServerList(
  query => request(`/admin/tools${buildQuery({
    page: query.page,
    size: query.size,
    keyword: query.keyword,
    type: query.type,
    sourceKey: query.sourceKey,
    state: query.state
  })}`),
  { keyword: '', type: '', sourceKey: '', state: '' },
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

const activeColumns = computed(() => {
  if (filters.type === 'business') return businessColumns
  if (filters.type === 'builtin') return builtinColumns
  return allColumns
})
const activeKeys = computed(() => new Set(activeColumns.value.map(col => col.key)))

function show(key) {
  return activeKeys.value.has(key) && visible[key]
}

function onTypeChange(value) {
  if (value === 'builtin') {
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
  if (row.origin !== 'business' || !row.business?.present) return
  if (!enabled) {
    try {
      await ElMessageBox.confirm(
        `停用工具 ${row.name} 后，模型清单与调用都会立即移除它。确认停用？`,
        '停用工具', { type: 'warning', confirmButtonText: '停用', cancelButtonText: '取消' }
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
  if (row.origin !== 'business' || !row.business?.present) return
  editing.value = row
  form.enabled = !!row.business.enabled
  form.permissionMode = row.business.permissionOverridden ? 'manual' : 'contract'
  form.requiredPermission = row.business.permissionOverridden ? (row.business.requiredPermission || '') : ''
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
    for (const s of data?.items || []) {
      keys.push(s.sourceKey)
      if (s.sourceKey && s.identityMode) map[s.sourceKey] = s.identityMode
    }
    sourceKeys.value = keys.sort()
    sourceIdentity.value = map
  } catch (_) {
    // 来源身份标注是辅助信息，加载失败不影响工具目录
  }
}

async function refreshAll() {
  await load()
}

onMounted(async () => {
  await Promise.all([load(), loadSourceIdentity()])
})
</script>

<style scoped>
.policy-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.keyword-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.detail-section-title {
  margin: 16px 0 8px;
  font-size: 13px;
  font-weight: 600;
}
.no-params {
  padding: 12px 0;
}
.tool-detail-body {
  max-height: 62vh;
  overflow-y: auto;
  padding-right: 6px;
}
.schema-code {
  margin: 0;
  padding: 12px;
  background: var(--el-fill-color-light);
  border-radius: 6px;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 12px;
  line-height: 1.6;
  max-height: 240px;
  overflow-y: auto;
}
</style>
