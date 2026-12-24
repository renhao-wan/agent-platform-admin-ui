<template>
  <div class="page-card">
    <div class="page-head">
      <div>
        <h1>用户管理</h1>
        <div class="sub">创建账号、停用/启用、分配平台角色与业务角色、重置密码与注销用户。两类角色分属不同授权域，互不推导。</div>
      </div>
      <div>
        <el-button @click="refresh">刷新</el-button>
        <el-button type="primary" @click="openCreate">新建用户</el-button>
      </div>
    </div>

    <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" style="margin-bottom:12px" />
    <div v-if="roleOptionsError" style="margin-bottom:12px; display:flex; align-items:center; gap:12px">
      <el-alert :title="`角色目录加载失败：${roleOptionsError}（角色选择已禁用）`" type="error" show-icon
                :closable="false" />
      <el-button @click="loadRoleOptions">重试加载角色</el-button>
    </div>

    <div class="toolbar">
      <el-input v-model="filters.keyword" placeholder="按用户名 / 用户 ID 搜索" clearable style="width:220px" />
      <el-select v-model="filters.platformRole" placeholder="全部平台角色" clearable style="width:160px">
        <el-option label="全部平台角色" value="" />
        <el-option v-for="r in platformRoleOptions" :key="r.code" :label="r.name" :value="r.code" />
      </el-select>
      <el-select v-model="filters.businessRole" placeholder="全部业务角色" clearable style="width:160px">
        <el-option label="全部业务角色" value="" />
        <el-option v-for="r in businessRoleOptions" :key="r.code" :label="r.name" :value="r.code" />
      </el-select>
      <el-select v-model="filters.enabled" placeholder="全部状态" clearable style="width:130px">
        <el-option label="全部状态" value="" />
        <el-option label="启用" value="enabled" />
        <el-option label="停用" value="disabled" />
      </el-select>
      <span class="hint">共 {{ total }} 位用户</span>
    </div>

    <el-table v-loading="loading" :data="pageRows"
              :empty-text="hasFilters ? '没有匹配的用户，试试清除搜索或筛选条件' : '暂无用户'">
      <el-table-column v-if="visible.id" prop="id" label="ID" width="60" align="right" />
      <el-table-column v-if="visible.username" prop="username" label="用户名" min-width="110" />
      <el-table-column v-if="visible.platformRole" label="平台角色" min-width="150">
        <template #default="{ row }">
          <div v-if="row.platformRoleNames?.length" class="role-tags">
            <el-tag v-for="name in row.platformRoleNames" :key="name" size="small" type="info" effect="plain">
              {{ name }}
            </el-tag>
          </div>
          <span v-else class="cell-dash">—</span>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.businessRole" label="业务角色" min-width="180">
        <template #default="{ row }">
          <div v-if="row.businessRoleNames?.length" class="role-tags">
            <el-tag v-for="name in row.businessRoleNames" :key="name" size="small" effect="plain">
              {{ name }}
            </el-tag>
          </div>
          <span v-else class="cell-dash">—</span>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.status" label="状态" width="76">
        <template #default="{ row }">
          <el-switch :model-value="row.enabled" :loading="row._busy"
                     @change="val => toggleEnabled(row, val)" />
        </template>
      </el-table-column>
      <el-table-column v-if="visible.createdAt" label="创建时间" width="160">
        <template #default="{ row }">{{ formatWhen(row.createdAt) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="228" fixed="right">
        <template #default="{ row }">
          <el-button
            text
            type="primary"
            size="small"
            :disabled="row.username === auth.name"
            :title="row.username === auth.name ? '不能修改当前登录账号的角色' : '分配平台角色与业务角色'"
            @click="openAssign(row)"
          >分配角色</el-button>
          <el-button
            text
            type="primary"
            size="small"
            :disabled="row.username === auth.name"
            :title="row.username === auth.name ? '修改本人密码请使用右上角「修改密码」' : '重置该用户密码'"
            @click="openReset(row)"
          >重置密码</el-button>
          <el-button
            text
            type="danger"
            size="small"
            :disabled="row.username === auth.name || row.enabled"
            :title="row.username === auth.name ? '不能注销当前登录账号'
              : row.enabled ? '请先停用用户再注销' : '永久注销该用户并清理个人数据'"
            @click="removeUser(row)"
          >注销</el-button>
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
      服务端保护：不能停用或注销自己、不能修改自己的角色，且始终保持至少一个启用且拥有 admin:rbac 平台权限的用户。注销需先停用，会清理角色绑定、入站身份、业务映射、个人令牌、飞书会话与对话消息；匿名用量与审计日志保留。
    </div>

    <el-dialog v-model="create.open" title="新建用户" width="520px">
      <el-form label-width="92px">
        <el-form-item label="用户名" required>
          <el-input v-model="create.username" placeholder="3-32 位字母、数字、点、下划线或连字符" />
        </el-form-item>
        <el-form-item label="初始密码" required>
          <el-input v-model="create.password" type="password" show-password placeholder="8-128 位" />
        </el-form-item>
        <el-form-item label="平台角色">
          <el-select v-model="create.platformRoles" multiple clearable style="width:100%"
                     :disabled="!!roleOptionsError"
                     placeholder="可不选；不选则不能进入管理后台做管理操作">
            <el-option v-for="r in platformRoleOptions" :key="r.code" :label="r.name" :value="r.code" />
          </el-select>
        </el-form-item>
        <el-form-item label="业务角色">
          <el-select v-model="create.businessRoles" multiple clearable style="width:100%"
                     :disabled="!!roleOptionsError"
                     placeholder="可不选；不选则仅可使用无需权限的工具">
            <el-option v-for="r in businessRoleOptions" :key="r.code" :label="r.name" :value="r.code" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="create.open = false">取消</el-button>
        <el-button type="primary" :loading="create.submitting" :disabled="!!roleOptionsError"
                   @click="submitCreate">创建</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="assign.open" :title="`分配角色 · ${assign.username}`" width="560px">
      <div class="role-assign-section">
        <div class="role-assign-title">平台管理角色</div>
        <div class="role-assign-desc">决定能否进入管理后台以及可见的管理菜单；不选则不能进行平台管理操作，仍可通过飞书或调试页使用对话。</div>
        <el-select v-model="assign.platformRoles" multiple clearable style="width:100%"
                   :disabled="!!roleOptionsError"
                   placeholder="选择平台角色">
          <el-option v-for="r in platformRoleOptions" :key="r.code" :label="r.name" :value="r.code" />
        </el-select>
      </div>
      <div class="role-assign-section">
        <div class="role-assign-title">业务角色</div>
        <div class="role-assign-desc">决定 AI 调用业务工具时拥有的业务权限；不选则只能调用无需权限的工具。</div>
        <el-select v-model="assign.businessRoles" multiple clearable style="width:100%"
                   :disabled="!!roleOptionsError"
                   placeholder="选择业务角色">
          <el-option v-for="r in businessRoleOptions" :key="r.code" :label="r.name" :value="r.code" />
        </el-select>
      </div>
      <template #footer>
        <el-button @click="assign.open = false">取消</el-button>
        <el-button type="primary" :loading="assign.submitting" :disabled="!!roleOptionsError"
                   @click="submitAssign">保存</el-button>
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

const platformRoleOptions = ref([])
const businessRoleOptions = ref([])
const roleOptionsError = ref('')
const create = reactive({
  open: false, username: '', password: '', platformRoles: [], businessRoles: [], submitting: false
})
const assign = reactive({
  open: false, id: null, username: '', platformRoles: [], businessRoles: [], submitting: false
})
const resetPwd = reactive({
  open: false, id: null, username: '', password: '', confirm: '', submitting: false
})

const columns = [
  { key: 'id', label: 'ID' },
  { key: 'username', label: '用户名', locked: true },
  { key: 'platformRole', label: '平台角色' },
  { key: 'businessRole', label: '业务角色' },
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
    platformRole: query.platformRole,
    businessRole: query.businessRole,
    enabled: query.enabled === '' ? '' : query.enabled === 'enabled'
  })}`),
  { keyword: '', platformRole: '', businessRole: '', enabled: '' },
  { mapRow: u => ({ ...u, _busy: false }), errorMessage: '加载用户失败' }
)

async function loadRoleOptions() {
  roleOptionsError.value = ''
  try {
    const data = await request('/admin/users/role-options')
    platformRoleOptions.value = data?.platformRoles || []
    businessRoleOptions.value = data?.businessRoles || []
    const platformCodes = new Set(platformRoleOptions.value.map(r => r.code))
    const businessCodes = new Set(businessRoleOptions.value.map(r => r.code))
    create.platformRoles = create.platformRoles.filter(code => platformCodes.has(code))
    create.businessRoles = create.businessRoles.filter(code => businessCodes.has(code))
    assign.platformRoles = assign.platformRoles.filter(code => platformCodes.has(code))
    assign.businessRoles = assign.businessRoles.filter(code => businessCodes.has(code))
  } catch (e) {
    platformRoleOptions.value = []
    businessRoleOptions.value = []
    roleOptionsError.value = e.message || '加载角色目录失败'
  }
}

async function refresh() {
  await loadRoleOptions()
  await load()
}

function openCreate() {
  create.username = ''
  create.password = ''
  create.platformRoles = []
  create.businessRoles = []
  create.open = true
}

async function submitCreate() {
  if (roleOptionsError.value) {
    return ElMessage.warning('角色目录尚未加载成功，请先重试加载角色')
  }
  if (!create.username.trim()) return ElMessage.warning('请输入用户名')
  if (create.password.length < 8) return ElMessage.warning('密码至少 8 位')
  create.submitting = true
  try {
    await request('/admin/users', {
      method: 'POST',
      body: {
        username: create.username.trim(),
        password: create.password,
        platformRoles: create.platformRoles,
        businessRoles: create.businessRoles
      }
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

function openAssign(row) {
  assign.id = row.id
  assign.username = row.username
  assign.platformRoles = [...(row.platformRoles || [])]
  assign.businessRoles = [...(row.businessRoles || [])]
  assign.open = true
}

function namesOf(codes, options) {
  return (codes || []).map(code => (options.find(r => r.code === code) || {}).name || code)
}

async function submitAssign() {
  if (!assign.id) return
  const samePlatform = [...(assign.platformRoles || [])].sort().join('|')
  const sameBusiness = [...(assign.businessRoles || [])].sort().join('|')
  const row = pageRows.value.find(r => r.id === assign.id)
  if (row && samePlatform === [...(row.platformRoles || [])].sort().join('|')
      && sameBusiness === [...(row.businessRoles || [])].sort().join('|')) {
    assign.open = false
    return
  }
  const platformText = namesOf(assign.platformRoles, platformRoleOptions.value).join('、') || '无'
  const businessText = namesOf(assign.businessRoles, businessRoleOptions.value).join('、') || '无'
  try {
    await ElMessageBox.confirm(
      `确认把「${assign.username}」的角色改为：平台角色「${platformText}」，业务角色「${businessText}」？`,
      '修改角色',
      { type: 'warning', confirmButtonText: '确认修改', cancelButtonText: '取消' }
    )
  } catch (_) {
    return
  }
  assign.submitting = true
  try {
    await request(`/admin/users/${assign.id}/roles`, {
      method: 'PUT',
      body: {
        platformRoles: assign.platformRoles || [],
        businessRoles: assign.businessRoles || []
      }
    })
    ElMessage.success('角色已更新')
    assign.open = false
    await load()
  } catch (e) {
    ElMessage.error(e.message || '修改角色失败')
  } finally {
    assign.submitting = false
  }
}

async function removeUser(row) {
  if (row.username === auth.name) return ElMessage.warning('不能注销当前登录账号')
  if (row.enabled) return ElMessage.warning('请先停用用户再注销')
  let confirmName
  try {
    const result = await ElMessageBox.prompt(
      `将永久删除「${row.username}」及其角色绑定、入站身份、业务映射、个人令牌、飞书会话与对话消息；匿名用量与审计日志保留。此操作不可恢复，请输入用户名「${row.username}」确认。`,
      '注销用户',
      {
        type: 'warning',
        confirmButtonText: '确认注销',
        cancelButtonText: '取消',
        inputPlaceholder: row.username,
        inputValidator: value => value === row.username || `请输入完整的用户名「${row.username}」`
      }
    )
    confirmName = result.value
  } catch (_) {
    return
  }
  if (confirmName !== row.username) return
  row._busy = true
  try {
    await request(`/admin/users/${row.id}`, { method: 'DELETE' })
    ElMessage.success('用户已注销')
    await load()
  } catch (e) {
    ElMessage.error(e.message || '注销失败')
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

onMounted(refresh)
</script>

<style scoped>
.role-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.role-assign-section + .role-assign-section {
  margin-top: 18px;
  padding-top: 18px;
  border-top: 1px solid var(--hairline);
}

.role-assign-title {
  color: var(--text);
  font-size: 14px;
  font-weight: 600;
}

.role-assign-desc {
  margin: 4px 0 8px;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.6;
}
</style>
