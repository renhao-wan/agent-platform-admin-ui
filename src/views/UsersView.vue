<template>
  <div class="page-card">
    <div class="page-head">
      <div>
        <h1>用户管理</h1>
        <div class="sub">创建账号、停用/启用、调整角色、重置密码。停用会立即在下一个请求生效；用户可在右上角自行修改密码。</div>
      </div>
      <div>
        <el-button @click="load">刷新</el-button>
        <el-button type="primary" @click="openCreate">新建用户</el-button>
      </div>
    </div>

    <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" style="margin-bottom:12px" />
    <div v-if="rolesError" style="margin-bottom:12px; display:flex; align-items:center; gap:12px">
      <el-alert :title="`角色目录加载失败：${rolesError}（角色选择已禁用）`" type="error" show-icon
                :closable="false" />
      <el-button @click="loadRoles">重试加载角色</el-button>
    </div>

    <div class="toolbar">
      <el-input v-model="filters.keyword" placeholder="按用户名 / 用户 ID 搜索" clearable style="width:240px" />
      <el-select v-model="filters.role" placeholder="全部角色" clearable style="width:150px">
        <el-option label="全部角色" value="" />
        <el-option v-for="r in roleOptions" :key="r.code" :label="r.name" :value="r.code" />
      </el-select>
      <el-select v-model="filters.enabled" placeholder="全部状态" clearable style="width:140px">
        <el-option label="全部状态" value="" />
        <el-option label="启用" value="enabled" />
        <el-option label="停用" value="disabled" />
      </el-select>
      <span class="hint">共 {{ total }} 位用户</span>
    </div>

    <el-table v-loading="loading" :data="pageRows"
              :empty-text="hasFilters ? '没有匹配的用户，试试清除搜索或筛选条件' : '暂无用户'">
      <el-table-column v-if="visible.id" prop="id" label="ID" width="80" align="right" />
      <el-table-column v-if="visible.username" prop="username" label="用户名" min-width="140" />
      <el-table-column v-if="visible.role" label="角色" min-width="240">
        <template #default="{ row }">
          <el-select :model-value="row.roles" multiple collapse-tags size="small" style="width:220px"
                     :disabled="!!rolesError" @change="val => changeRoles(row, val)">
            <el-option v-for="r in roleOptions" :key="r.code" :label="r.name" :value="r.code" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.status" label="状态" width="120">
        <template #default="{ row }">
          <el-switch :model-value="row.enabled" :loading="row._busy"
                     @change="val => toggleEnabled(row, val)" />
        </template>
      </el-table-column>
      <el-table-column v-if="visible.createdAt" label="创建时间" width="170">
        <template #default="{ row }">{{ formatWhen(row.createdAt) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="110" fixed="right">
        <template #default="{ row }">
          <el-button
            text
            type="primary"
            size="small"
            :disabled="row.username === auth.name"
            :title="row.username === auth.name ? '修改本人密码请使用右上角「修改密码」' : '重置该用户密码'"
            @click="openReset(row)"
          >重置密码</el-button>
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

    <div class="hint" style="margin-top:12px">
      服务端保护：不能停用自己、不能修改自己的角色，且始终保持至少一个启用且拥有 admin:rbac 权限的用户。
    </div>

    <el-dialog v-model="create.open" title="新建用户" width="460px">
      <el-form label-width="84px">
        <el-form-item label="用户名" required>
          <el-input v-model="create.username" placeholder="3-32 位字母、数字、点、下划线或连字符" />
        </el-form-item>
        <el-form-item label="初始密码" required>
          <el-input v-model="create.password" type="password" show-password placeholder="8-128 位" />
        </el-form-item>
        <el-form-item label="角色" required>
          <el-select v-model="create.roles" multiple style="width:100%"
                     :disabled="!!rolesError || !roleOptions.length"
                     :placeholder="rolesError ? '角色目录加载失败' : '请选择角色'">
            <el-option v-for="r in roleOptions" :key="r.code" :label="r.name" :value="r.code" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="create.open = false">取消</el-button>
        <el-button type="primary" :loading="create.submitting" :disabled="!!rolesError || !roleOptions.length"
                   @click="submitCreate">创建</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="resetPwd.open" :title="`重置密码 · ${resetPwd.username}`" width="420px">
      <el-form label-width="88px">
        <el-form-item label="新密码" required>
          <el-input v-model="resetPwd.password" type="password" show-password autocomplete="new-password"
                    placeholder="8-128 位" />
        </el-form-item>
        <el-form-item label="确认新密码" required>
          <el-input v-model="resetPwd.confirm" type="password" show-password autocomplete="new-password"
                    placeholder="再次输入新密码" @keyup.enter="submitReset" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="resetPwd.open = false">取消</el-button>
        <el-button type="primary" :loading="resetPwd.submitting" @click="submitReset">确认重置</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { request, formatWhen, buildQuery } from '../api/http'
import { auth } from '../stores/auth'
import { useServerList } from '../composables/useServerList'
import { useColumnPrefs } from '../composables/useColumnPrefs'
import ColumnSettings from '../components/ColumnSettings.vue'

const roles = ref([])
const roleOptions = ref([])
const rolesError = ref('')
const create = reactive({ open: false, username: '', password: '', roles: [], submitting: false })
const resetPwd = reactive({ open: false, id: null, username: '', password: '', confirm: '', submitting: false })

const columns = [
  { key: 'id', label: 'ID' },
  { key: 'username', label: '用户名', locked: true },
  { key: 'role', label: '角色' },
  { key: 'status', label: '状态' },
  { key: 'createdAt', label: '创建时间' }
]

const { visible, reset: resetColumns } = useColumnPrefs('users', columns)

const {
  rows: pageRows, total, page, pageSize, loading, error: loadError,
  filters, hasFilters, load, changePage, changePageSize
} = useServerList(
  query => request(`/admin/users${buildQuery({
    page: query.page,
    size: query.size,
    keyword: query.keyword,
    role: query.role,
    enabled: query.enabled === '' ? '' : query.enabled === 'enabled'
  })}`),
  { keyword: '', role: '', enabled: '' },
  { mapRow: u => ({ ...u, _busy: false }), errorMessage: '加载用户失败' }
)

async function loadRoles() {
  rolesError.value = ''
  try {
    roles.value = await request('/admin/rbac/roles')
    roleOptions.value = roles.value.map(r => ({ code: r.code, name: r.name }))
    // 仅保留后端仍存在的已选角色；不自动选择任何角色，避免默认勾到管理员等高风险角色
    create.roles = create.roles.filter(code => roleOptions.value.some(r => r.code === code))
  } catch (e) {
    roles.value = []
    roleOptions.value = []
    rolesError.value = e.message || '加载角色目录失败'
    create.roles = []
  }
}

function openCreate() {
  create.username = ''
  create.password = ''
  create.open = true
}

async function submitCreate() {
  if (rolesError.value || !roleOptions.value.length) {
    return ElMessage.warning('角色目录尚未加载成功，请先重试加载角色')
  }
  if (!create.username.trim()) return ElMessage.warning('请输入用户名')
  if (create.password.length < 8) return ElMessage.warning('密码至少 8 位')
  if (!create.roles.length) return ElMessage.warning('请至少选择一个角色')
  create.submitting = true
  try {
    await request('/admin/users', {
      method: 'POST',
      body: { username: create.username.trim(), password: create.password, roles: create.roles }
    })
    ElMessage.success('用户已创建')
    create.open = false
    await load()
  } catch (e) {
    ElMessage.error(e.message || '创建失败')
  } finally {
    create.submitting = false
  }
}

async function toggleEnabled(row, enabled) {
  if (!enabled) {
    try {
      await ElMessageBox.confirm(`停用后「${row.username}」将无法登录，确认停用？`, '停用用户', {
        type: 'warning', confirmButtonText: '停用', cancelButtonText: '取消'
      })
    } catch (_) {
      return
    }
  }
  row._busy = true
  try {
    await request(`/admin/users/${row.id}/enabled?enabled=${enabled}`, { method: 'PUT' })
    row.enabled = enabled
    ElMessage.success(enabled ? '已启用' : '已停用')
  } catch (e) {
    ElMessage.error(e.message || '操作失败')
  } finally {
    row._busy = false
  }
}

async function changeRoles(row, roles) {
  if (!roles || !roles.length) {
    ElMessage.warning('至少保留一个角色')
    return
  }
  const same = [...(row.roles || [])].sort().join('|') === [...roles].sort().join('|')
  if (same) return
  const names = roles.map(code => (roleOptions.value.find(r => r.code === code) || {}).name || code)
  try {
    await ElMessageBox.confirm(`确认把「${row.username}」的角色改为「${names.join('、')}」？`, '修改角色', {
      type: 'warning', confirmButtonText: '确认修改', cancelButtonText: '取消'
    })
  } catch (_) {
    return
  }
  row._busy = true
  try {
    await request(`/admin/users/${row.id}/roles`, { method: 'PUT', body: { roles } })
    ElMessage.success('角色已更新')
    await load()
  } catch (e) {
    ElMessage.error(e.message || '修改角色失败')
  } finally {
    row._busy = false
  }
}

function openReset(row) {
  resetPwd.id = row.id
  resetPwd.username = row.username
  resetPwd.password = ''
  resetPwd.confirm = ''
  resetPwd.submitting = false
  resetPwd.open = true
}

async function submitReset() {
  if (resetPwd.password.length < 8 || resetPwd.password.length > 128) {
    return ElMessage.warning('新密码长度需在 8-128 位之间')
  }
  if (resetPwd.password !== resetPwd.confirm) {
    return ElMessage.warning('两次输入的新密码不一致')
  }
  resetPwd.submitting = true
  try {
    await request(`/admin/users/${resetPwd.id}/password`, {
      method: 'PUT',
      body: { password: resetPwd.password }
    })
    ElMessage.success('密码已重置，请通知用户使用新密码登录')
    resetPwd.open = false
  } catch (e) {
    ElMessage.error(e.message || '重置密码失败')
  } finally {
    resetPwd.submitting = false
  }
}

onMounted(async () => {
  await loadRoles()
  await load()
})
</script>
