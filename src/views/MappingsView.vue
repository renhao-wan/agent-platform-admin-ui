<template>
  <div class="page-card">
    <div class="page-head">
      <div>
        <h1>业务系统映射</h1>
        <div class="sub">平台用户 → 业务系统用户号（出站映射）。仅「代表用户头（delegation-header）」身份模式的来源使用，工具转发时用它填代表用户头（默认 X-On-Behalf-Of-User）；共享服务账号来源不查映射、不发送代表用户头。查不到映射会直接拒绝调用，不会退回平台 uid。</div>
      </div>
      <div>
        <el-button @click="load">刷新</el-button>
        <el-button @click="openImport">CSV 导入</el-button>
        <el-button type="primary" @click="openForm()">新增映射</el-button>
      </div>
    </div>

    <div class="toolbar">
      <el-input v-model="filter.sourceKey" placeholder="按来源标识过滤" clearable style="width:200px"
                @keyup.enter="load" @clear="load" />
      <el-input v-model="keyword" placeholder="按平台用户 ID / 业务系统用户号搜索" clearable style="width:280px" />
      <el-button @click="load">查询</el-button>
      <span class="hint">共 {{ filtered.length }} / {{ mappings.length }} 条</span>
    </div>

    <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" style="margin-bottom:12px" />

    <el-table v-loading="loading" :data="pageRows"
              :empty-text="mappings.length ? '没有匹配的映射，试试清除搜索条件' : '暂无映射，新增或导入后在这里查看'">
      <el-table-column v-if="visible.sourceKey" prop="sourceKey" label="来源标识" min-width="150" />
      <el-table-column v-if="visible.userId" prop="userId" label="平台用户 ID" width="120" align="right" />
      <el-table-column v-if="visible.externalUserId" prop="externalUserId" label="业务系统用户号" min-width="180" />
      <el-table-column v-if="visible.updatedAt" label="更新时间" width="170">
        <template #default="{ row }">{{ formatWhen(row.updatedAt) }}</template>
      </el-table-column>
      <el-table-column v-if="visible.actions" label="操作" width="160" fixed="right">
        <template #default="{ row }">
          <el-button text type="primary" size="small" @click="openForm(row)">编辑</el-button>
          <el-button text type="danger" size="small" @click="remove(row)">删除</el-button>
        </template>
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

    <el-dialog v-model="form.open" :title="form.editing ? '编辑映射' : '新增映射'" width="480px">
      <el-form label-width="110px">
        <el-form-item label="来源标识" required>
          <el-select v-model="form.sourceKey" filterable allow-create default-first-option
                     :disabled="form.editing" placeholder="选择或输入 sourceKey" style="width:100%">
            <el-option v-for="k in sourceOptions" :key="k" :label="k" :value="k" />
          </el-select>
        </el-form-item>
        <el-form-item label="平台用户 ID" required>
          <el-input v-model="form.userId" :disabled="form.editing" placeholder="填写用户管理中的用户 ID，如 2" />
        </el-form-item>
        <el-form-item label="业务系统用户号" required>
          <el-input v-model="form.externalUserId" placeholder="如 1001 或外部系统账号" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="form.open = false">取消</el-button>
        <el-button type="primary" :loading="form.submitting" @click="submitForm">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="importState.open" title="CSV 批量导入" width="600px">
      <div class="hint" style="margin-bottom:10px">
        每行 <span class="mono">source_key,用户标识,external_user_id</span>；表头行、空行与 # 开头的注释会跳过。
      </div>
      <div class="toolbar">
        <input type="file" accept=".csv,text/csv,text/plain" @change="readFile" />
      </div>
      <el-input v-model="importState.csv" type="textarea" :rows="10"
                placeholder="meeting-booking,2,EXT-002" />
      <div v-if="importState.result" style="margin-top:12px">
        <el-alert :type="importState.result.errors?.length ? 'warning' : 'success'" :closable="false" show-icon
                  :title="`导入 ${importState.result.imported} 条，跳过 ${importState.result.skipped} 条，错误 ${importState.result.errors?.length || 0} 条`" />
        <ul v-if="importState.result.errors?.length" class="hint" style="margin:8px 0 0 18px">
          <li v-for="(err, i) in importState.result.errors" :key="i">{{ typeof err === 'string' ? err : JSON.stringify(err) }}</li>
        </ul>
      </div>
      <template #footer>
        <el-button @click="importState.open = false">关闭</el-button>
        <el-button type="primary" :loading="importState.submitting" @click="submitImport">开始导入</el-button>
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

const mappings = ref([])
const knownSources = ref([])
const loading = ref(false)
const loadError = ref('')
const filter = reactive({ sourceKey: '' })
const keyword = ref('')

const columns = [
  { key: 'sourceKey', label: '来源标识', locked: true },
  { key: 'userId', label: '平台用户 ID' },
  { key: 'externalUserId', label: '业务系统用户号', locked: true },
  { key: 'updatedAt', label: '更新时间' },
  { key: 'actions', label: '操作', locked: true }
]

const { visible, reset: resetColumns } = useColumnPrefs('mappings', columns)

const filtered = computed(() => {
  const k = keyword.value.trim().toLowerCase()
  if (!k) return mappings.value
  return mappings.value.filter(m =>
    String(m.userId ?? '').includes(k) || (m.externalUserId || '').toLowerCase().includes(k))
})

const { page, pageSize, total, pageRows } = usePagination(filtered, {
  resetKey: () => [keyword.value, filter.sourceKey]
})
const form = reactive({ open: false, editing: false, sourceKey: '', userId: '', externalUserId: '', submitting: false })
const importState = reactive({ open: false, csv: '', submitting: false, result: null })

const sourceOptions = computed(() => {
  const set = new Set(knownSources.value)
  for (const m of mappings.value) set.add(m.sourceKey)
  if (form.sourceKey) set.add(form.sourceKey)
  return Array.from(set).sort()
})

async function loadSourcesBestEffort() {
  try {
    const list = await request('/admin/sources')
    knownSources.value = (list || []).map(s => s.sourceKey)
  } catch (_) {
    knownSources.value = []
  }
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const q = filter.sourceKey.trim() ? `?sourceKey=${encodeURIComponent(filter.sourceKey.trim())}` : ''
    mappings.value = (await request(`/admin/mappings${q}`)) || []
  } catch (e) {
    loadError.value = e.message || '加载映射失败'
  } finally {
    loading.value = false
  }
}

function openForm(row) {
  form.editing = !!row
  form.sourceKey = row?.sourceKey || (filter.sourceKey.trim() || '')
  form.userId = row ? String(row.userId) : ''
  form.externalUserId = row?.externalUserId || ''
  form.open = true
}

async function submitForm() {
  const sourceKey = form.sourceKey.trim()
  const userId = form.userId.trim()
  const externalUserId = form.externalUserId.trim()
  if (!sourceKey || !userId || !externalUserId) {
    return ElMessage.warning('请填写来源标识、平台用户 ID 与业务系统用户号')
  }
  if (!/^\d+$/.test(userId)) return ElMessage.warning('平台用户 ID 必须是数字')
  form.submitting = true
  try {
    await request(`/admin/mappings/${encodeURIComponent(sourceKey)}/${userId}`, {
      method: 'PUT',
      body: { externalUserId }
    })
    ElMessage.success('映射已保存')
    form.open = false
    await load()
  } catch (e) {
    ElMessage.error(e.message || '保存失败')
  } finally {
    form.submitting = false
  }
}

async function remove(row) {
  try {
    await ElMessageBox.confirm(
      `删除映射 ${row.sourceKey} / 用户 ${row.userId} → ${row.externalUserId}？删除后该用户调用此业务系统会被拒绝。`,
      '删除映射', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }
    )
  } catch (_) {
    return
  }
  try {
    await request(`/admin/mappings/${encodeURIComponent(row.sourceKey)}/${row.userId}`, { method: 'DELETE' })
    ElMessage.success('映射已删除')
    await load()
  } catch (e) {
    ElMessage.error(e.message || '删除失败')
  }
}

function openImport() {
  importState.open = true
  importState.result = null
}

function readFile(event) {
  const file = event.target.files && event.target.files[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => { importState.csv = String(reader.result || '') }
  reader.onerror = () => ElMessage.error('读取文件失败')
  reader.readAsText(file, 'utf-8')
  event.target.value = ''
}

async function submitImport() {
  const csv = importState.csv.trim()
  if (!csv) return ElMessage.warning('请粘贴 CSV 内容或选择文件')
  importState.submitting = true
  importState.result = null
  try {
    importState.result = await request('/admin/mappings/import', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: csv
    })
    ElMessage.success('导入完成')
    await load()
  } catch (e) {
    ElMessage.error(e.message || '导入失败')
  } finally {
    importState.submitting = false
  }
}

onMounted(async () => {
  await Promise.all([loadSourcesBestEffort(), load()])
})
</script>
