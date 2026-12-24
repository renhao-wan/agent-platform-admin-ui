<template>
  <div class="page-card">
    <div class="page-head">
      <div>
        <h1>入站身份绑定</h1>
        <div class="sub">入站身份（身份提供方账号 ↔ 平台用户）。所有登录方式统一按身份提供方查找平台账号：平台账号的登录身份随账号自动创建，飞书等外部身份由本人自助绑定或管理员在此绑定、解绑；当前已接入的提供方由平台注册。</div>
      </div>
      <div>
        <el-button @click="load">刷新</el-button>
        <el-button type="primary" @click="openBind">新增绑定</el-button>
      </div>
    </div>

    <div class="toolbar">
      <el-select v-model="filters.provider" placeholder="全部身份提供方" clearable style="width:220px">
        <el-option label="全部" value="" />
        <el-option v-for="p in providers" :key="p.provider" :label="providerOptionLabel(p)" :value="p.provider" />
      </el-select>
      <el-input v-model="filters.keyword" placeholder="按外部用户标识 / 平台用户搜索" clearable style="width:260px" />
      <span class="hint">共 {{ total }} 条</span>
    </div>

    <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" style="margin-bottom:12px" />

    <el-table v-loading="loading" :data="pageRows"
              :empty-text="hasFilters ? '没有匹配的身份绑定，试试清除搜索条件' : '暂无入站身份绑定'">
      <el-table-column v-if="visible.provider" label="身份提供方" width="130">
        <template #default="{ row }">{{ providerLabel(row.provider) }}</template>
      </el-table-column>
      <el-table-column v-if="visible.externalUserId" label="外部用户" min-width="240">
        <template #default="{ row }">
          <div class="ext-user-cell">
            <div class="ext-user-name">
              {{ row.displayName || (providerMeta(row.provider).autoProvisionedIdentity ? row.externalUserId : maskExternalId(row.externalUserId)) }}
            </div>
            <div v-if="providerMeta(row.provider).autoProvisionedIdentity" class="hint">随平台账号自动创建</div>
            <span v-else class="ext-id-cell">
              <span class="mono ext-id-text" :title="row.externalUserId">{{ maskExternalId(row.externalUserId) }}</span>
              <el-button text size="small" class="copy-id-btn" aria-label="复制外部用户标识" title="复制外部用户标识"
                         @click="copyExternalId(row.externalUserId)">
                <el-icon><CopyDocument /></el-icon>
              </el-button>
            </span>
          </div>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.userId" label="平台用户" min-width="180">
        <template #default="{ row }">
          <span v-if="identityUserLabel(row)">{{ identityUserLabel(row) }}</span>
          <span v-else class="hint">未知用户</span>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.boundVia" label="绑定方式" width="140">
        <template #default="{ row }">{{ boundViaLabel(row.boundVia) }}</template>
      </el-table-column>
      <el-table-column v-if="visible.updatedAt" label="更新时间" width="170">
        <template #default="{ row }">{{ formatWhen(row.updatedAt) }}</template>
      </el-table-column>
      <el-table-column v-if="visible.actions" label="操作" width="200" fixed="right">
        <template #default="{ row }">
          <el-button v-if="providerMeta(row.provider).displayNameLookup" text type="primary" size="small"
                     :loading="refreshingKey === keyOf(row)" @click="refreshProfile(row)">刷新资料</el-button>
          <el-button v-if="providerMeta(row.provider).manualBinding" text type="danger" size="small" @click="unbind(row)">解绑</el-button>
          <el-tooltip v-if="!providerMeta(row.provider).manualBinding" :content="providerMeta(row.provider).manualBindingDisabledReason || '该身份提供方不支持手工维护'" placement="top">
            <span class="hint">只读</span>
          </el-tooltip>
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

    <el-dialog v-model="bind.open" title="新增/覆盖身份绑定" width="480px">
      <div v-if="usersError" style="margin-bottom:12px; display:flex; align-items:center; gap:12px">
        <el-alert :title="`平台用户列表加载失败：${usersError}`" type="error" show-icon :closable="false" />
        <el-button size="small" @click="loadUsers">重试</el-button>
      </div>
      <el-form label-width="120px">
        <el-form-item label="身份提供方" required>
          <el-select v-model="bind.provider" placeholder="选择身份提供方" style="width:100%">
            <el-option v-for="p in manualProviders" :key="p.provider" :label="providerOptionLabel(p)" :value="p.provider" />
          </el-select>
        </el-form-item>
        <el-form-item label="外部用户标识" required>
          <el-input v-model="bind.externalUserId" :placeholder="bindProviderHint" />
        </el-form-item>
        <el-form-item label="平台用户" required>
          <el-select v-model="bind.userId" filterable placeholder="选择平台用户" style="width:100%"
                     :disabled="!!usersError">
            <el-option v-for="u in users" :key="u.id"
                       :label="`${u.username}（${roleLabel(u)}${u.enabled ? '' : '，已停用'}）`" :value="u.id" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="bind.open = false">取消</el-button>
        <el-button type="primary" :loading="bind.submitting" @click="submitBind">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { CopyDocument } from '@element-plus/icons-vue'
import { request, formatWhen, buildQuery } from '../api/http'
import { useServerList } from '../composables/useServerList'
import { useColumnPrefs } from '../composables/useColumnPrefs'
import ColumnSettings from '../components/ColumnSettings.vue'

const users = ref([])
const usersError = ref('')
const providers = ref([])
const manualProviders = computed(() => providers.value.filter(p => p.manualBinding))

const columns = [
  { key: 'provider', label: '身份提供方' },
  { key: 'externalUserId', label: '外部用户', locked: true },
  { key: 'userId', label: '平台用户' },
  { key: 'boundVia', label: '绑定方式' },
  { key: 'updatedAt', label: '更新时间' },
  { key: 'actions', label: '操作', locked: true }
]

const { visible, reset: resetColumns } = useColumnPrefs('identities', columns)

const {
  rows: pageRows, total, page, pageSize, loading, error: loadError,
  filters, hasFilters, load, changePage, changePageSize
} = useServerList(
  query => request(`/admin/identities${buildQuery({
    page: query.page,
    size: query.size,
    provider: query.provider,
    keyword: query.keyword
  })}`),
  { provider: '', keyword: '' },
  { errorMessage: '加载身份绑定失败' }
)
const bind = reactive({ open: false, provider: '', externalUserId: '', userId: null, submitting: false })
const bindProviderHint = computed(() => {
  const selected = providers.value.find(p => p.provider === bind.provider)
  return selected?.externalIdHint || '填写该身份提供方下的用户标识'
})

function roleLabel(user) {
  const names = [
    ...(user.platformRoleNames || user.platformRoles || []),
    ...(user.businessRoleNames || user.businessRoles || [])
  ]
  return names.length ? names.join('、') : '—'
}

function providerMeta(provider) {
  return providers.value.find(p => p.provider === provider)
    || {
      provider,
      label: provider || '—',
      manualBinding: false,
      autoProvisionedIdentity: false,
      displayNameLookup: false,
      manualBindingDisabledReason: '该身份提供方不支持手工维护'
    }
}

function providerLabel(provider) {
  return providerMeta(provider).label
}

function providerOptionLabel(provider) {
  return `${provider.label}（${provider.provider}）`
}

function boundViaLabel(value) {
  if (value === 'auto') return '随账号自动创建'
  if (value === 'manual') return '管理员绑定'
  if (value === 'self') return '本人自助'
  return '—'
}

const refreshingKey = ref('')

function keyOf(row) {
  return `${row.provider}/${row.externalUserId}`
}

async function refreshProfile(row) {
  refreshingKey.value = keyOf(row)
  try {
    await request(`/admin/identities/${encodeURIComponent(row.provider)}/${encodeURIComponent(row.externalUserId)}/refresh-profile`, {
      method: 'POST'
    })
    ElMessage.success('资料已刷新')
    await load()
  } catch (e) {
    ElMessage.error(e.message || '刷新资料失败')
  } finally {
    refreshingKey.value = ''
  }
}

function userLabel(id) {
  const user = users.value.find(u => u.id === id)
  return user ? user.username : ''
}

function identityUserLabel(row) {
  if (row.username) return row.username
  return userLabel(row.userId)
}

function maskExternalId(value) {
  const text = String(value || '')
  if (text.length <= 16) return text
  return `${text.slice(0, 8)}…${text.slice(-6)}`
}

async function copyExternalId(value) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value)
    } else {
      const ta = document.createElement('textarea')
      ta.value = value
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    ElMessage.success('已复制外部用户标识')
  } catch (_) {
    ElMessage.warning('复制失败，请手动复制')
  }
}

async function loadProviders() {
  try {
    providers.value = await request('/admin/identities/providers') || []
  } catch (e) {
    providers.value = []
    ElMessage.error(e.message || '加载身份提供方失败')
  }
}

async function loadUsers() {
  usersError.value = ''
  try {
    const data = await request('/admin/users?size=100')
    users.value = data?.items || []
  } catch (e) {
    users.value = []
    usersError.value = e.message || '加载平台用户失败'
  }
}

function openBind() {
  const preferred = manualProviders.value.find(p => p.provider === filters.provider)
  bind.provider = preferred ? preferred.provider : (manualProviders.value[0]?.provider || '')
  bind.externalUserId = ''
  bind.userId = null
  bind.open = true
}

async function submitBind() {
  if (usersError.value) {
    return ElMessage.warning('平台用户列表未加载成功，请先重试')
  }
  const provider = bind.provider.trim()
  const externalUserId = bind.externalUserId.trim()
  if (!provider || !externalUserId || bind.userId == null) {
    return ElMessage.warning('请选择身份提供方、填写外部用户标识并选择平台用户')
  }
  bind.submitting = true
  try {
    await request(`/admin/identities/${encodeURIComponent(provider)}/${encodeURIComponent(externalUserId)}`, {
      method: 'PUT',
      body: { userId: bind.userId }
    })
    ElMessage.success('绑定已保存')
    bind.open = false
    await load()
  } catch (e) {
    ElMessage.error(e.message || '保存失败')
  } finally {
    bind.submitting = false
  }
}

async function unbind(row) {
  try {
    await ElMessageBox.confirm(
      `解绑 ${providerLabel(row.provider)} / ${row.displayName || row.externalUserId}？解绑后该外部用户将无法通过该身份进入平台。`,
      '解绑身份', { type: 'warning', confirmButtonText: '解绑', cancelButtonText: '取消' }
    )
  } catch (_) {
    return
  }
  try {
    await request(`/admin/identities/${encodeURIComponent(row.provider)}/${encodeURIComponent(row.externalUserId)}`, {
      method: 'DELETE'
    })
    ElMessage.success('已解绑')
    await load()
  } catch (e) {
    ElMessage.error(e.message || '解绑失败')
  }
}

onMounted(async () => {
  await Promise.all([loadProviders(), load(), loadUsers()])
})
</script>
