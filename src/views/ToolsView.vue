<template>
  <div class="page-card">
    <div class="page-head">
      <div>
        <h1>工具目录</h1>
        <div class="sub">接口事实由业务系统契约对账同步；启用、权限要求和人工确认是管理员治理策略，契约同步不会覆盖。</div>
      </div>
      <el-button @click="load">刷新</el-button>
    </div>

    <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" style="margin-bottom:12px" />

    <div class="toolbar">
      <el-input v-model="keyword" placeholder="按工具名 / 描述 / 来源过滤" clearable style="width:280px" />
      <el-select v-model="sourceFilter" placeholder="全部来源" clearable style="width:200px">
        <el-option label="全部来源" value="" />
        <el-option v-for="s in sourceKeys" :key="s" :label="s" :value="s" />
      </el-select>
      <el-select v-model="stateFilter" placeholder="全部状态" clearable style="width:160px">
        <el-option label="全部状态" value="" />
        <el-option label="已启用" value="enabled" />
        <el-option label="未启用" value="disabled" />
        <el-option label="契约已移除" value="stale" />
      </el-select>
      <span class="hint">共 {{ filtered.length }} / {{ tools.length }} 个工具</span>
    </div>

    <el-table v-loading="loading" :data="pageRows"
              :empty-text="tools.length ? '没有匹配的工具，试试清除筛选条件' : '暂无工具，请先到「契约来源」完成一次对账'">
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
        v-model:current-page="page"
        v-model:page-size="pageSize"
        :page-sizes="[10, 20, 50, 100]"
        :total="total"
        layout="total, sizes, prev, pager, next"
        hide-on-single-page
      />
    </div>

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
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { request, formatWhen } from '../api/http'
import { usePagination } from '../composables/usePagination'
import { useColumnPrefs } from '../composables/useColumnPrefs'
import ColumnSettings from '../components/ColumnSettings.vue'

const tools = ref([])
const sourceIdentity = ref({})
const loading = ref(false)
const loadError = ref('')
const keyword = ref('')
const sourceFilter = ref('')
const stateFilter = ref('')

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

const sourceKeys = computed(() => {
  const set = new Set()
  for (const t of tools.value) if (t.sourceKey) set.add(t.sourceKey)
  return Array.from(set).sort()
})

const filtered = computed(() => {
  const k = keyword.value.trim().toLowerCase()
  return tools.value.filter(t => {
    if (sourceFilter.value && t.sourceKey !== sourceFilter.value) return false
    if (stateFilter.value === 'enabled' && (!t.present || !t.enabled)) return false
    if (stateFilter.value === 'disabled' && (!t.present || t.enabled)) return false
    if (stateFilter.value === 'stale' && t.present) return false
    if (!k) return true
    return (t.name || '').toLowerCase().includes(k) ||
      (t.description || '').toLowerCase().includes(k) ||
      (t.sourceKey || '').toLowerCase().includes(k)
  })
})

const { page, pageSize, total, pageRows } = usePagination(filtered, {
  resetKey: () => [keyword.value, sourceFilter.value, stateFilter.value]
})

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const data = await request('/admin/tools')
    tools.value = (data || []).map(t => ({ ...t, _busy: false }))
  } catch (e) {
    loadError.value = e.message || '加载工具失败'
  } finally {
    loading.value = false
  }
  loadSourceIdentity()
}

async function loadSourceIdentity() {
  try {
    const list = await request('/admin/sources')
    const map = {}
    for (const s of list || []) {
      if (s.sourceKey && s.identityMode) map[s.sourceKey] = s.identityMode
    }
    sourceIdentity.value = map
  } catch (_) {
    // 来源身份标注是辅助信息，加载失败不影响工具目录
  }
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

onMounted(load)
</script>

<style scoped>
.policy-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
</style>
