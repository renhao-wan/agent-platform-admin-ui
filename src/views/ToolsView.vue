<template>
  <div class="page-card">
    <div class="page-head">
      <div>
        <h1>工具目录</h1>
        <div class="sub">业务工具由接口契约对账同步并支持管理员治理；平台内置工具由代码注册，只读展示。</div>
      </div>
      <el-button @click="refreshAll">刷新</el-button>
    </div>

    <el-tabs v-model="activeTab">
      <el-tab-pane label="业务工具" name="business">
        <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" style="margin-bottom:12px" />

        <div class="toolbar">
      <el-input v-model="filters.keyword" placeholder="按工具名 / 描述 / 来源过滤" clearable style="width:280px" />
      <el-select v-model="filters.sourceKey" placeholder="全部来源" clearable style="width:200px">
        <el-option label="全部来源" value="" />
        <el-option v-for="s in sourceKeys" :key="s" :label="s" :value="s" />
      </el-select>
      <el-select v-model="filters.state" placeholder="全部状态" clearable style="width:160px">
        <el-option label="全部状态" value="" />
        <el-option label="已启用" value="enabled" />
        <el-option label="未启用" value="disabled" />
        <el-option label="契约已移除" value="stale" />
      </el-select>
      <span class="hint">共 {{ total }} 个工具</span>
    </div>

    <el-table v-loading="loading" :data="pageRows"
              :empty-text="hasFilters ? '没有匹配的工具，试试清除筛选条件' : '暂无工具，请先到「契约来源」完成一次对账'">
      <el-table-column v-if="visible.name" label="工具名" min-width="200">
        <template #default="{ row }">
          <span class="mono">{{ row.name }}</span>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.description" prop="description" label="描述（模型据此选工具）" min-width="240" show-overflow-tooltip />
      <el-table-column v-if="visible.http" label="HTTP" min-width="180" show-overflow-tooltip>
        <template #default="{ row }">
          <el-tag size="small" type="info" style="margin-right:6px">{{ row.httpMethod }}</el-tag>
          <span class="mono" style="font-size:12px">{{ row.urlTemplate }}</span>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.sourceKey" prop="sourceKey" label="来源" width="190">
        <template #default="{ row }">
          <span>{{ row.sourceKey }}</span>
          <el-tag v-if="sourceIdentity[row.sourceKey] === 'shared-service-account'"
                  size="small" type="warning" style="margin-left:6px"
                  title="共享服务账号：该后台不区分用户，调用记录记在共享账号名下">
            共享账号
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.requiredPermission" label="权限要求" min-width="180">
        <template #default="{ row }">
          <div v-if="row.requiredPermission" class="policy-cell">
            <el-tag size="small">{{ row.requiredPermission }}</el-tag>
            <el-tag size="small" :type="row.permissionOverridden ? 'warning' : 'info'" effect="plain">
              {{ row.permissionOverridden ? '管理员' : '契约' }}
            </el-tag>
          </div>
          <span v-else class="hint">无（全员可用）</span>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.requireConfirm" label="人工确认" width="130">
        <template #default="{ row }">
          <div v-if="row.requireConfirm" class="policy-cell">
            <el-tag size="small" type="danger">需要</el-tag>
            <el-tag size="small" :type="row.confirmOverridden ? 'warning' : 'info'" effect="plain">
              {{ row.confirmOverridden ? '管理员' : '契约' }}
            </el-tag>
          </div>
          <span v-else class="hint">不需要</span>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.flags" label="标记" width="110">
        <template #default="{ row }">
          <el-tag v-if="!row.present" size="small" type="info">契约已移除</el-tag>
          <span v-else class="hint">—</span>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.enabled" label="启用" width="90">
        <template #default="{ row }">
          <el-switch :model-value="row.enabled" :loading="row._busy" :disabled="!row.present"
                     @change="val => toggle(row, val)" />
        </template>
      </el-table-column>
      <el-table-column v-if="visible.actions" label="操作" width="90">
        <template #default="{ row }">
          <el-button size="small" link type="primary" :disabled="!row.present" @click="openPolicy(row)">
            治理策略
          </el-button>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.updatedAt" label="更新时间" width="160">
        <template #default="{ row }">{{ formatWhen(row.updatedAt) }}</template>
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
      </el-tab-pane>

      <el-tab-pane label="平台内置工具" name="builtin">
        <el-alert
          title="平台内置工具按当前话术本地按需选择，未命中不会进入本轮模型上下文；此处只读展示，不提供启停、删除或权限/确认配置。"
          type="info" show-icon :closable="false" style="margin-bottom:12px" />
        <el-alert v-if="builtinError" :title="builtinError" type="error" show-icon :closable="false" style="margin-bottom:12px" />
        <div class="toolbar">
          <el-input v-model="builtinFilters.keyword" placeholder="按工具名 / 描述 / 触发关键词过滤" clearable style="width:280px" />
          <span class="hint">共 {{ builtinTotal }} 个内置工具</span>
        </div>
        <el-table v-loading="builtinLoading" :data="builtinRows" row-key="name"
                  :empty-text="builtinHasFilters ? '没有匹配的内置工具，试试清除筛选条件' : '暂无平台内置工具'">
          <el-table-column v-if="builtinVisible.name" label="工具名" min-width="200">
            <template #default="{ row }">
              <span class="mono">{{ row.name }}</span>
              <el-tag size="small" type="info" effect="plain" style="margin-left:6px">平台内置</el-tag>
            </template>
          </el-table-column>
          <el-table-column v-if="builtinVisible.description" prop="description" label="描述" min-width="320" />
          <el-table-column v-if="builtinVisible.keywords" label="触发关键词（只读）" min-width="260">
            <template #default="{ row }">
              <div v-if="row.selectionKeywords && row.selectionKeywords.length" class="keyword-tags">
                <el-tag v-for="keyword in row.selectionKeywords" :key="keyword"
                        size="small" effect="plain">{{ keyword }}</el-tag>
              </div>
              <span v-else class="hint">—</span>
            </template>
          </el-table-column>
          <el-table-column v-if="builtinVisible.params" label="参数" width="110">
            <template #default="{ row }">
              <el-tag v-if="row.parameters && row.parameters.length" size="small" effect="plain">
                {{ row.parameters.length }} 个参数
              </el-tag>
              <span v-else class="hint">无参数</span>
            </template>
          </el-table-column>
          <el-table-column v-if="builtinVisible.actions" label="操作" width="100">
            <template #default="{ row }">
              <el-button size="small" link type="primary" @click="openBuiltin(row)">查看详情</el-button>
            </template>
          </el-table-column>
        </el-table>
        <div class="table-foot">
          <ColumnSettings :columns="builtinColumns" :visible="builtinVisible" @reset="resetBuiltinColumns" />
          <el-pagination
            v-if="builtinTotal > 0"
            :current-page="builtinPage"
            :page-size="builtinPageSize"
            :page-sizes="[10, 20, 50, 100]"
            :total="builtinTotal"
            layout="total, sizes, prev, pager, next"
            hide-on-single-page
            @current-change="changeBuiltinPage"
            @size-change="changeBuiltinPageSize"
          />
        </div>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="builtinDialogVisible" title="平台内置工具详情" width="680px" top="8vh">
      <div v-if="viewingBuiltin" class="builtin-detail-body">
        <el-descriptions :column="1" border>
          <el-descriptions-item label="工具名">
            <span class="mono">{{ viewingBuiltin.name }}</span>
            <el-tag size="small" type="info" effect="plain" style="margin-left:6px">平台内置</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="描述">{{ viewingBuiltin.description }}</el-descriptions-item>
          <el-descriptions-item label="触发关键词">
            <div v-if="viewingBuiltin.selectionKeywords && viewingBuiltin.selectionKeywords.length" class="keyword-tags">
              <el-tag v-for="keyword in viewingBuiltin.selectionKeywords" :key="keyword"
                      size="small" effect="plain">{{ keyword }}</el-tag>
            </div>
            <span v-else class="hint">—</span>
          </el-descriptions-item>
        </el-descriptions>
        <div class="detail-section-title">输入参数</div>
        <el-table v-if="viewingBuiltin.parameters && viewingBuiltin.parameters.length"
                  :data="viewingBuiltin.parameters" size="small" border>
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
            <pre class="schema-code mono">{{ viewingBuiltin.prettySchema }}</pre>
          </el-collapse-item>
        </el-collapse>
      </div>
      <template #footer>
        <el-button @click="builtinDialogVisible = false">关闭</el-button>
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
              契约声明：{{ editing.contractRequiredPermission || '未声明（全员可用）' }}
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
              契约声明：{{ editing.contractRequireConfirm ? '需要人工确认' : '不需要人工确认' }}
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
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { request, formatWhen, buildQuery } from '../api/http'
import { useServerList } from '../composables/useServerList'
import { useColumnPrefs } from '../composables/useColumnPrefs'
import ColumnSettings from '../components/ColumnSettings.vue'

const sourceIdentity = ref({})
const sourceKeys = ref([])
const activeTab = ref('business')
const builtinDialogVisible = ref(false)
const viewingBuiltin = ref(null)

const columns = [
  { key: 'name', label: '工具名', locked: true },
  { key: 'description', label: '描述' },
  { key: 'http', label: 'HTTP' },
  { key: 'sourceKey', label: '来源' },
  { key: 'requiredPermission', label: '权限要求' },
  { key: 'requireConfirm', label: '人工确认' },
  { key: 'flags', label: '标记' },
  { key: 'enabled', label: '启用', locked: true },
  { key: 'actions', label: '操作', locked: true },
  { key: 'updatedAt', label: '更新时间' }
]

const { visible, reset: resetColumns } = useColumnPrefs('tools', columns)

const builtinColumns = [
  { key: 'name', label: '工具名', locked: true },
  { key: 'description', label: '描述' },
  { key: 'keywords', label: '触发关键词' },
  { key: 'params', label: '参数' },
  { key: 'actions', label: '操作', locked: true }
]

const { visible: builtinVisible, reset: resetBuiltinColumns } = useColumnPrefs('builtinTools', builtinColumns)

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
    sourceKey: query.sourceKey,
    state: query.state
  })}`),
  { keyword: '', sourceKey: '', state: '' },
  { mapRow: t => ({ ...t, _busy: false }), errorMessage: '加载工具失败' }
)

const {
  rows: builtinRows, total: builtinTotal, page: builtinPage, pageSize: builtinPageSize,
  loading: builtinLoading, error: builtinError, filters: builtinFilters, hasFilters: builtinHasFilters,
  load: loadBuiltin, changePage: changeBuiltinPage, changePageSize: changeBuiltinPageSize
} = useServerList(
  query => request(`/admin/tools/builtin${buildQuery({
    page: query.page,
    size: query.size,
    keyword: query.keyword
  })}`),
  { keyword: '' },
  { mapRow: tool => ({ ...tool, prettySchema: formatSchema(tool.inputSchema) }), errorMessage: '加载内置工具失败' }
)

function formatSchema(schema) {
  try {
    return JSON.stringify(JSON.parse(schema || '{}'), null, 2)
  } catch (_) {
    return schema || '{}'
  }
}

function openBuiltin(row) {
  viewingBuiltin.value = row
  builtinDialogVisible.value = true
}

async function toggle(row, enabled) {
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
    await request(`/admin/tools/${row.id}/enabled?enabled=${enabled}`, { method: 'PUT' })
    row.enabled = enabled
    ElMessage.success(enabled ? '工具已启用' : '工具已停用')
  } catch (e) {
    ElMessage.error(e.message || '操作失败')
  } finally {
    row._busy = false
  }
}

function openPolicy(row) {
  editing.value = row
  form.enabled = !!row.enabled
  form.permissionMode = row.permissionOverridden ? 'manual' : 'contract'
  form.requiredPermission = row.permissionOverridden ? (row.requiredPermission || '') : ''
  form.confirmMode = row.confirmOverridden ? 'manual' : 'contract'
  form.requireConfirm = !!row.requireConfirm
  dialogVisible.value = true
}

async function savePolicy() {
  if (!editing.value) return
  saving.value = true
  try {
    await request(`/admin/tools/${editing.value.id}/policy`, {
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
  await Promise.all([load(), loadBuiltin()])
}

onMounted(async () => {
  await Promise.all([load(), loadSourceIdentity(), loadBuiltin()])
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
.builtin-detail-body {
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
