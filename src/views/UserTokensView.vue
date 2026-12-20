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
      <el-input v-model="filter.sourceKey" placeholder="按来源标识过滤" clearable style="width:240px" @change="load" />
      <span class="hint">共 {{ bindings.length }} 条绑定</span>
    </div>

    <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" style="margin-bottom:12px" />

    <el-table v-loading="loading" :data="bindings" row-key="id" empty-text="暂无个人令牌绑定">
      <el-table-column label="业务系统" width="170">
        <template #default="{ row }"><span class="mono">{{ row.sourceKey }}</span></template>
      </el-table-column>
      <el-table-column label="平台用户" min-width="170">
        <template #default="{ row }">
          <span>#{{ row.userId }}</span>
          <span v-if="row.platformUsername" class="hint" style="margin-left:6px">@{{ row.platformUsername }}</span>
        </template>
      </el-table-column>
      <el-table-column label="后台用户名" min-width="150">
        <template #default="{ row }">{{ row.backendUsername || '—' }}</template>
      </el-table-column>
      <el-table-column label="状态" width="110">
        <template #default="{ row }">
          <el-tag size="small" :type="row.status === 'ACTIVE' ? 'success' : 'info'">
            {{ row.status === 'ACTIVE' ? '有效' : '已失效' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="失效原因" min-width="200">
        <template #default="{ row }">
          <span v-if="row.statusReason" style="color:var(--warning,#e6a23c)">{{ row.statusReason }}</span>
          <span v-else class="hint">—</span>
        </template>
      </el-table-column>
      <el-table-column label="校验/更新时间" width="170">
        <template #default="{ row }">{{ formatWhen(row.updatedAt || row.verifiedAt) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="110" fixed="right">
        <template #default="{ row }">
          <el-button text type="danger" size="small" @click="revoke(row)">撤销</el-button>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { request, formatWhen } from '../api/http'

const bindings = ref([])
const loading = ref(false)
const loadError = ref('')
const filter = reactive({ sourceKey: '' })

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const key = filter.sourceKey.trim()
    const q = key ? `?sourceKey=${encodeURIComponent(key)}` : ''
    bindings.value = (await request(`/admin/user-tokens${q}`)) || []
  } catch (e) {
    loadError.value = e.message || '加载个人令牌绑定失败'
  } finally {
    loading.value = false
  }
}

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

onMounted(load)
</script>
