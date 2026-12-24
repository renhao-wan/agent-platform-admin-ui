<template>
  <div class="page-card">
    <div class="page-head">
      <div>
        <h1>平台角色与权限</h1>
        <div class="sub">平台角色只管理管理后台的平台权限（如用户、角色、来源、工具目录、模型配置等），与业务工具权限互不推导。权限码支持 * 与前缀通配；保存后下一个请求生效。</div>
      </div>
      <div>
        <el-button @click="load">刷新</el-button>
        <el-button v-if="activeTab === 'roles'" type="primary" @click="openCreateRole">新建角色</el-button>
      </div>
    </div>

    <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" style="margin-bottom:12px" />

    <el-tabs v-model="activeTab">
      <el-tab-pane label="角色与权限" name="roles">
        <div v-loading="loading" class="rbac-layout">
          <aside class="role-list" aria-label="角色列表">
            <button v-for="role in roles" :key="role.code" type="button" class="role-item"
                    :class="{ active: role.code === activeRoleCode }" @click="activeRoleCode = role.code">
              <span class="role-item-top">
                <span class="role-item-name">{{ role.name }}</span>
                <span v-if="dirty(role)" class="role-dirty">未保存</span>
              </span>
              <span class="role-item-meta">
                <span class="mono">{{ role.code }}</span>
                <el-tag v-if="role.builtin" size="small" type="info" effect="plain">内置</el-tag>
                <span class="role-item-users">{{ role.userCount }} 位用户</span>
              </span>
              <span v-if="role.description" class="role-item-desc">{{ role.description }}</span>
            </button>
            <div v-if="!loading && !roles.length" class="role-list-empty hint">暂无角色</div>
          </aside>

          <section v-if="activeRole" class="role-panel">
            <div class="role-head">
              <div class="role-title">
                <span class="role-name">{{ activeRole.name }}</span>
                <span class="role-code mono">{{ activeRole.code }}</span>
                <el-tag v-if="activeRole.builtin" size="small" type="info">内置</el-tag>
                <span class="role-users">{{ activeRole.userCount }} 位用户</span>
              </div>
              <div class="role-actions">
                <el-button v-if="!activeRole.builtin" size="small" @click="openEditRole(activeRole)">编辑</el-button>
                <el-button v-if="!activeRole.builtin" size="small" type="danger" plain @click="removeRole(activeRole)">删除</el-button>
                <el-button type="primary" size="small" :loading="saving[activeRole.code]"
                           :disabled="!dirty(activeRole)" @click="save(activeRole.code)">保存</el-button>
              </div>
            </div>
            <div v-if="activeRole.description" class="role-desc">{{ activeRole.description }}</div>

            <div v-if="hasWildcard(activeRole.code)" class="perm-banner">
              <el-icon :size="14"><InfoFilled /></el-icon>
              <span>
                <template v-if="wildcardCodes(activeRole.code).includes('*')">
                  已授予全部权限（<span class="mono">*</span>），下方权限项已全部勾选并锁定。
                </template>
                <template v-else>
                  包含通配权限（<span class="mono">{{ wildcardCodes(activeRole.code).join('、') }}</span>），匹配项已自动勾选并锁定。
                </template>
                移除通配权限后可逐项调整。
              </span>
            </div>

            <div class="perm-groups">
              <section v-for="group in catalogGroups" :key="group.key" class="perm-group-card">
                <div class="perm-group-title">
                  <span>{{ group.title }}</span>
                  <span class="perm-group-count">{{ checkedCount(activeRole, group) }}/{{ group.permissions.length }}</span>
                  <el-tag v-if="group.key === 'stale'" size="small" type="warning" effect="plain">已失效</el-tag>
                </div>
                <div class="perm-items">
                  <el-checkbox
                    v-for="item in group.permissions"
                    :key="item.code"
                    :model-value="isChecked(activeRole, item.code)"
                    :disabled="isCovered(activeRole, item.code)"
                    @change="value => togglePerm(activeRole, item.code, value)"
                  >
                    <span class="mono">{{ item.code }}</span>
                    <span v-if="item.name" class="perm-name">{{ item.name }}</span>
                    <span v-if="item.referencedByTools" class="perm-ref">{{ item.referencedByTools }} 个工具</span>
                  </el-checkbox>
                </div>
              </section>
            </div>

            <div class="role-foot">
              <div class="add-row">
                <el-input v-model="custom[activeRole.code]" size="small" placeholder="追加自定义平台权限码，如 admin:audit 或 admin:*"
                          @keyup.enter="addCustom(activeRole.code)" />
                <el-button size="small" @click="addCustom(activeRole.code)">追加</el-button>
              </div>
              <div v-if="extraCodes(activeRole.code).length" class="perm-extra">
                <span class="perm-extra-label">目录外 / 通配</span>
                <el-tag v-for="code in extraCodes(activeRole.code)" :key="code" size="small"
                        :type="isWildcard(code) ? 'warning' : 'info'" effect="plain" closable
                        @close="removeCode(activeRole.code, code)">
                  <span class="mono">{{ code }}</span>
                </el-tag>
              </div>
            </div>
          </section>
          <section v-else-if="!loading" class="role-panel role-panel-empty hint">请选择左侧角色查看并编辑权限</section>
        </div>
      </el-tab-pane>

      <el-tab-pane v-if="hasPerm('admin:audit')" label="审计日志" name="audit">
        <div class="toolbar">
          <span class="hint">
            共 {{ auditTotal }} 条变更记录
            <template v-if="auditRetentionDays"> · 保留最近 {{ auditRetentionDays }} 天，过期记录由每日任务自动清理</template>
            <template v-else-if="auditRetentionError"> · 保留期信息加载失败：{{ auditRetentionError }}</template>
          </span>
          <span style="flex:1"></span>
          <el-button size="small" :loading="purgingAudit" @click="purgeAudit">清理过期记录</el-button>
        </div>
        <el-table v-loading="auditLoading" :data="auditRows" empty-text="暂无审计记录">
          <el-table-column label="时间" width="170">
            <template #default="{ row }">{{ formatWhen(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column prop="actorUsername" label="操作人" width="120" />
          <el-table-column prop="action" label="动作" width="190">
            <template #default="{ row }"><span class="mono">{{ row.action }}</span></template>
          </el-table-column>
          <el-table-column prop="summary" label="摘要" min-width="240" />
          <el-table-column prop="detail" label="详情" min-width="200" show-overflow-tooltip />
        </el-table>
        <div class="table-foot">
          <el-pagination
            v-if="auditTotal > 0"
            :current-page="auditPage"
            :page-size="auditSize"
            :page-sizes="[10, 20, 50]"
            :total="auditTotal"
            layout="total, sizes, prev, pager, next"
            @current-change="p => { auditPage = p; loadAudit() }"
            @size-change="s => { auditSize = s; auditPage = 1; loadAudit() }"
          />
        </div>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="roleDialog.open" :title="roleDialog.editing ? '编辑角色' : '新建角色'" width="460px">
      <el-form label-width="84px">
        <el-form-item label="角色编码" required>
          <el-input v-model="roleDialog.code" :disabled="roleDialog.editing"
                    placeholder="2-32 位字母/数字/下划线/连字符，字母开头" />
        </el-form-item>
        <el-form-item label="角色名称" required>
          <el-input v-model="roleDialog.name" placeholder="例如：报销审核员" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="roleDialog.description" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="roleDialog.open = false">取消</el-button>
        <el-button type="primary" :loading="roleDialog.submitting" @click="submitRoleDialog">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { InfoFilled } from '@element-plus/icons-vue'
import { request, formatWhen } from '../api/http'
import { hasPerm } from '../stores/auth'

const roles = ref([])
const catalogGroups = ref([])
const loading = ref(false)
const loadError = ref('')
const draft = reactive({})
const original = reactive({})
const saving = reactive({})
const custom = reactive({})
const activeTab = ref('roles')
const activeRoleCode = ref('')
const activeRole = computed(() => roles.value.find(role => role.code === activeRoleCode.value) || null)

const auditRows = ref([])
const auditTotal = ref(0)
const auditPage = ref(1)
const auditSize = ref(20)
const auditLoading = ref(false)
const purgingAudit = ref(false)
const auditRetentionDays = ref(null)
const auditRetentionError = ref('')

const roleDialog = reactive({ open: false, editing: false, code: '', name: '', description: '', submitting: false })

const knownCodes = computed(() => new Set(
  catalogGroups.value.flatMap(g => g.permissions.map(p => p.code))
))

function dirty(roleOrCode) {
  const code = typeof roleOrCode === 'string' ? roleOrCode : roleOrCode?.code
  const a = [...(draft[code] || [])].sort().join('|')
  const b = [...(original[code] || [])].sort().join('|')
  return a !== b
}

const WILDCARD = '*'

function isWildcard(code) {
  return code === WILDCARD || (typeof code === 'string' && code.endsWith(':*'))
}

function wildcardCodes(code) {
  return (draft[code] || []).filter(isWildcard)
}

function hasWildcard(code) {
  return wildcardCodes(code).length > 0
}

function covers(pattern, permission) {
  if (pattern === WILDCARD) return true
  return pattern.endsWith(':*') && permission.startsWith(pattern.slice(0, -1))
}

function isCovered(role, permission) {
  return wildcardCodes(role.code).some(pattern => covers(pattern, permission))
}

function isChecked(role, permission) {
  return (draft[role.code] || []).includes(permission) || isCovered(role, permission)
}

function checkedCount(role, group) {
  return group.permissions.filter(item => isChecked(role, item.code)).length
}

function togglePerm(role, permission, checked) {
  if (isCovered(role, permission)) return
  if (!draft[role.code]) draft[role.code] = []
  const list = draft[role.code]
  const index = list.indexOf(permission)
  if (checked && index < 0) list.push(permission)
  else if (!checked && index >= 0) list.splice(index, 1)
}

function removeCode(code, value) {
  draft[code] = (draft[code] || []).filter(permission => permission !== value)
}

function extraCodes(code) {
  return (draft[code] || []).filter(p => !knownCodes.value.has(p))
}

function addCustom(code) {
  const value = (custom[code] || '').trim()
  if (!value) return
  if (!draft[code]) draft[code] = []
  if (!draft[code].includes(value)) draft[code].push(value)
  custom[code] = ''
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const [roleList, catalog] = await Promise.all([
      request('/admin/rbac/roles'),
      request('/admin/rbac/permissions')
    ])
    roles.value = roleList || []
    catalogGroups.value = catalog?.groups || []
    if (!roles.value.some(role => role.code === activeRoleCode.value)) {
      activeRoleCode.value = roles.value[0]?.code || ''
    }
    for (const role of roles.value) {
      const perms = Array.isArray(role.permissions) ? [...role.permissions] : []
      draft[role.code] = perms
      original[role.code] = [...perms]
      custom[role.code] = ''
    }
  } catch (e) {
    loadError.value = e.message || '加载 RBAC 失败'
  } finally {
    loading.value = false
  }
}

async function loadAudit() {
  auditLoading.value = true
  try {
    const data = await request(`/admin/rbac/audit?page=${auditPage.value}&size=${auditSize.value}`)
    auditRows.value = data?.items || []
    auditTotal.value = data?.total || 0
  } catch (e) {
    ElMessage.error(e.message || '加载审计日志失败')
  } finally {
    auditLoading.value = false
  }
}

async function loadRetention() {
  auditRetentionError.value = ''
  try {
    const data = await request('/admin/rbac/audit/retention')
    auditRetentionDays.value = data?.retentionDays ?? null
  } catch (e) {
    auditRetentionDays.value = null
    auditRetentionError.value = e.message || '加载保留期失败'
  }
}

async function purgeAudit() {
  const daysText = auditRetentionDays.value ? `保留期 ${auditRetentionDays.value} 天的` : '早于保留期的'
  try {
    await ElMessageBox.confirm(
      `将清理${daysText}审计日志，该操作不可恢复，确认继续？`,
      '清理过期审计日志',
      { type: 'warning', confirmButtonText: '清理', cancelButtonText: '取消' }
    )
  } catch (_) {
    return
  }
  purgingAudit.value = true
  try {
    const result = await request('/admin/rbac/audit/purge', { method: 'POST' })
    ElMessage.success(result?.deleted > 0
      ? `已清理 ${result.deleted} 条过期审计日志`
      : '没有过期的审计日志')
    auditPage.value = 1
    await loadAudit()
  } catch (e) {
    ElMessage.error(e.message || '清理审计日志失败')
  } finally {
    purgingAudit.value = false
  }
}

async function save(code) {
  saving[code] = true
  try {
    await request(`/admin/rbac/roles/${encodeURIComponent(code)}/permissions`, {
      method: 'PUT',
      body: { permissions: draft[code] || [] }
    })
    original[code] = [...(draft[code] || [])]
    ElMessage.success('权限已保存')
    await load()
  } catch (e) {
    ElMessage.error(e.message || '保存失败')
  } finally {
    saving[code] = false
  }
}

function openCreateRole() {
  roleDialog.editing = false
  roleDialog.code = ''
  roleDialog.name = ''
  roleDialog.description = ''
  roleDialog.open = true
}

function openEditRole(role) {
  roleDialog.editing = true
  roleDialog.code = role.code
  roleDialog.name = role.name
  roleDialog.description = role.description || ''
  roleDialog.open = true
}

async function submitRoleDialog() {
  roleDialog.submitting = true
  try {
    if (roleDialog.editing) {
      await request(`/admin/rbac/roles/${encodeURIComponent(roleDialog.code)}`, {
        method: 'PUT',
        body: { name: roleDialog.name.trim(), description: roleDialog.description }
      })
      ElMessage.success('角色已更新')
    } else {
      const created = await request('/admin/rbac/roles', {
        method: 'POST',
        body: { code: roleDialog.code.trim(), name: roleDialog.name.trim(), description: roleDialog.description }
      })
      activeRoleCode.value = created?.code || roleDialog.code.trim()
      ElMessage.success('角色已创建')
    }
    roleDialog.open = false
    await load()
  } catch (e) {
    ElMessage.error(e.message || '保存角色失败')
  } finally {
    roleDialog.submitting = false
  }
}

async function removeRole(role) {
  try {
    await ElMessageBox.confirm(`确认删除角色「${role.name}」？该角色未被任何用户使用时才可删除。`, '删除角色', {
      type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消'
    })
  } catch (_) {
    return
  }
  try {
    await request(`/admin/rbac/roles/${encodeURIComponent(role.code)}`, { method: 'DELETE' })
    ElMessage.success('角色已删除')
    await load()
  } catch (e) {
    ElMessage.error(e.message || '删除角色失败')
  }
}

onMounted(async () => {
  await load()
  if (hasPerm('admin:audit')) await Promise.all([loadAudit(), loadRetention()])
})
</script>
