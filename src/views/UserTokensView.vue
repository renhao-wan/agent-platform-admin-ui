<template>
  <div class="page-card">
    <div class="page-head">
      <div>
        <h1>个人令牌绑定</h1>
        <div class="sub">
          身份模式为「每用户令牌」的来源由每个用户绑定自己的业务系统令牌。管理员只能查看绑定状态和后台用户名并撤销，不能查看令牌原文，也不提供代录；用户在飞书私聊发送 <span class="mono">/bind</span> 或 <span class="mono">/bind 来源标识</span> 获取一次性绑定链接。
        </div>
      </div>
      <div>
        <el-button @click="load">刷新</el-button>
      </div>
    </div>

    <div class="toolbar">
      <el-select v-model="filters.sourceKey" placeholder="按来源筛选" clearable filterable style="width:220px">
        <el-option v-for="k in sourceOptions" :key="k" :label="k" :value="k" />
      </el-select>
      <el-input v-model="filters.keyword" placeholder="按平台用户 / 后台用户名搜索" clearable style="width:240px" />
      <el-select v-model="filters.status" placeholder="全部状态" clearable style="width:140px">
        <el-option label="全部状态" value="" />
        <el-option label="有效" value="ACTIVE" />
        <el-option label="已失效" value="INVALID" />
      </el-select>
      <span class="hint">共 {{ total }} 条绑定</span>
    </div>

    <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" style="margin-bottom:12px" />

    <el-table v-loading="loading" :data="pageRows" row-key="id"
              :empty-text="hasFilters ? '没有匹配的绑定，试试清除搜索或筛选条件' : '暂无个人令牌绑定'">
      <el-table-column v-if="visible.sourceKey" label="业务系统" width="170">
        <template #default="{ row }"><span class="mono">{{ row.sourceKey }}</span></template>
      </el-table-column>
      <el-table-column v-if="visible.userId" label="平台用户" min-width="170">
        <template #default="{ row }">
          <span>#{{ row.userId }}</span>
          <span v-if="row.platformUsername" class="hint" style="margin-left:6px">@{{ row.platformUsername }}</span>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.backendUsername" label="后台用户名" min-width="150">
        <template #default="{ row }">{{ row.backendUsername || '—' }}</template>
      </el-table-column>
      <el-table-column v-if="visible.status" label="状态" width="110">
        <template #default="{ row }">
          <el-tag size="small" :type="row.status === 'ACTIVE' ? 'success' : 'info'">
            {{ row.status === 'ACTIVE' ? '有效' : '已失效' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.statusReason" label="失效原因" min-width="200">
        <template #default="{ row }">
          <span v-if="row.statusReason" style="color:var(--warning,#e6a23c)">{{ row.statusReason }}</span>
          <span v-else class="hint">—</span>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.updatedAt" label="校验/更新时间" width="170">
        <template #default="{ row }">{{ formatWhen(row.updatedAt || row.verifiedAt) }}</template>
      </el-table-column>
      <el-table-column v-if="visible.actions" label="操作" width="110" fixed="right">
        <template #default="{ row }">
          <el-button text type="danger" size="small" @click="revoke(row)">撤销</el-button>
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
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { request, formatWhen, buildQuery } from '../api/http'
import { useServerList } from '../composables/useServerList'
import { useColumnPrefs } from '../composables/useColumnPrefs'
import ColumnSettings from '../components/ColumnSettings.vue'

const columns = [
  { key: 'sourceKey', label: '业务系统', locked: true },
  { key: 'userId', label: '平台用户' },
  { key: 'backendUsername', label: '后台用户名' },
  { key: 'status', label: '状态' },
  { key: 'statusReason', label: '失效原因' },
  { key: 'updatedAt', label: '校验/更新时间' },
  { key: 'actions', label: '操作', locked: true }
]
const sourceOptions = ref([])

const { visible, reset: resetColumns } = useColumnPrefs('user-tokens', columns)

const {
  rows: pageRows, total, page, pageSize, loading, error: loadError,
  filters, hasFilters, load, changePage, changePageSize
} = useServerList(
  query => request(`/admin/user-tokens${buildQuery({
    page: query.page,
    size: query.size,
    sourceKey: query.sourceKey,
    keyword: query.keyword,
    status: query.status
  })}`),
  { sourceKey: '', keyword: '', status: '' },
  { errorMessage: '加载个人令牌绑定失败' }
)

async function revoke(row) {
  try {
    await ElMessageBox.confirm(
      `撤销「${row.platformUsername || row.userId}」在系统 ${row.sourceKey} 的个人令牌？撤销后该用户需在飞书重新发送 /bind 绑定新令牌。`,
      '撤销个人令牌', { type: 'warning', confirmButtonText: '撤销', cancelButtonText: '取消' }
    )
  } catch (_) {
    return
  }
  try {
    await request(`/admin/user-tokens/${encodeURIComponent(row.sourceKey)}/${row.userId}`, { method: 'DELETE' })
    ElMessage.success('已撤销')
    await load()
  } catch (e) {
    ElMessage.error(e.message || '撤销失败')
  }
}

async function loadSources() {
  try {
    const data = await request('/admin/sources?size=100')
    sourceOptions.value = (data?.items || [])
      .filter(s => s.userTokenEligible)
      .map(s => s.sourceKey)
  } catch (_) {
    sourceOptions.value = []
  }
}

onMounted(async () => {
  await Promise.all([loadSources(), load()])
})
</script>
