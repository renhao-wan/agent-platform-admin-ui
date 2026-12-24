<template>
  <div class="page-card">
    <div class="page-head">
      <div>
        <h1>业务角色与工具权限</h1>
        <div class="sub">
          业务角色决定用户通过 AI 调用业务工具时拥有的权限，与平台管理角色互不推导。权限目录由业务工具当前生效的权限要求动态汇总；保存后下一个请求生效。权限码支持 * 与前缀通配（如 booking:*）。
        </div>
      </div>
      <div>
        <el-button @click="load">刷新</el-button>
        <el-button type="primary" @click="openCreateRole">新建业务角色</el-button>
      </div>
    </div>

    <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" style="margin-bottom:12px" />

    <div v-loading="loading" class="rbac-layout">
      <aside class="role-list" aria-label="业务角色列表">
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
        <div v-if="!loading && !roles.length" class="role-list-empty hint">暂无业务角色</div>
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
              已授予全部业务权限（<span class="mono">*</span>），下方权限项已全部勾选并锁定。
            </template>
            <template v-else>
              包含通配权限（<span class="mono">{{ wildcardCodes(activeRole.code).join('、') }}</span>），匹配项已自动勾选并锁定。
            </template>
            移除通配权限后可逐项调整。
          </span>
        </div>

        <div class="perm-groups">
          <div v-if="!loading && !catalogGroups.length" class="empty-inline">
            当前没有业务工具声明权限要求，权限目录为空。可先到「契约来源」对账，或在工具目录为工具设置权限要求。
          </div>
          <section v-for="group in catalogGroups" :key="group.key" class="perm-group-card">
            <div class="perm-group-title">
              <span>{{ group.title }}</span>
              <span class="perm-group-count">{{ checkedCount(activeRole, group) }}/{{ group.permissions.length }}</span>
              <el-tag v-if="group.key === 'stale'" size="small" type="warning" effect="plain">已失效</el-tag>
            </div>
            <div class="perm-items">
              <el-checkbox
                v-for="item in group.permissions"
                :key="`${group.key}:${item.code}`"
                :model-value="isChecked(activeRole, item.code)"
                :disabled="isCovered(activeRole, item.code)"
                @change="value => togglePerm(activeRole, item.code, value)"
              >
                <span class="mono">{{ item.code }}</span>
                <span v-if="originLabel(item)" class="perm-origin" :class="`origin-${item.source}`">
                  {{ originLabel(item) }}
                </span>
                <span v-if="item.referencedByTools" class="perm-ref">{{ item.referencedByTools }} 个工具</span>
              </el-checkbox>
            </div>
          </section>
        </div>

        <div class="role-foot">
          <div class="add-row">
            <el-input v-model="custom[activeRole.code]" size="small"
                      placeholder="追加自定义业务权限码，如 booking:list 或 booking:*"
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
          <div class="hint">
            不选任何权限的角色仅可使用无需权限的工具；实际调用时由工具闸门 2 校验。
          </div>
        </div>
      </section>
      <section v-else-if="!loading" class="role-panel role-panel-empty hint">请选择左侧业务角色查看并编辑工具权限</section>
    </div>

    <el-dialog v-model="roleDialog.open" :title="roleDialog.editing ? '编辑业务角色' : '新建业务角色'" width="460px">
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
import { request } from '../api/http'

const ORIGIN_LABELS = {
  contract: '契约声明',
  manual: '管理员设置',
  mixed: '混合来源',
  retained: '保留待确认',
  stale: '已失效'
}

const roles = ref([])
const catalogGroups = ref([])
const loading = ref(false)
const loadError = ref('')
const draft = reactive({})
const original = reactive({})
const saving = reactive({})
const custom = reactive({})
const activeRoleCode = ref('')
const activeRole = computed(() => roles.value.find(role => role.code === activeRoleCode.value) || null)

const roleDialog = reactive({ open: false, editing: false, code: '', name: '', description: '', submitting: false })

const knownCodes = computed(() => new Set(
  catalogGroups.value.flatMap(g => g.permissions.map(p => p.code))
))

function originLabel(item) {
  if (item.source === 'stale' || !item.source) return ''
  return ORIGIN_LABELS[item.source] || ''
}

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
      request('/admin/business-roles/roles'),
      request('/admin/business-roles/permissions')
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
    loadError.value = e.message || '加载业务角色与工具权限失败'
  } finally {
    loading.value = false
  }
}

async function save(code) {
  saving[code] = true
  try {
    await request(`/admin/business-roles/roles/${encodeURIComponent(code)}/permissions`, {
      method: 'PUT',
      body: { permissions: draft[code] || [] }
    })
    original[code] = [...(draft[code] || [])]
    ElMessage.success('业务权限已保存')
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
      await request(`/admin/business-roles/roles/${encodeURIComponent(roleDialog.code)}`, {
        method: 'PUT',
        body: { name: roleDialog.name.trim(), description: roleDialog.description }
      })
      ElMessage.success('业务角色已更新')
    } else {
      const created = await request('/admin/business-roles/roles', {
        method: 'POST',
        body: { code: roleDialog.code.trim(), name: roleDialog.name.trim(), description: roleDialog.description }
      })
      activeRoleCode.value = created?.code || roleDialog.code.trim()
      ElMessage.success('业务角色已创建')
    }
    roleDialog.open = false
    await load()
  } catch (e) {
    ElMessage.error(e.message || '保存业务角色失败')
  } finally {
    roleDialog.submitting = false
  }
}

async function removeRole(role) {
  try {
    await ElMessageBox.confirm(`确认删除业务角色「${role.name}」？该角色未被任何用户使用时才可删除。`, '删除业务角色', {
      type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消'
    })
  } catch (_) {
    return
  }
  try {
    await request(`/admin/business-roles/roles/${encodeURIComponent(role.code)}`, { method: 'DELETE' })
    ElMessage.success('业务角色已删除')
    await load()
  } catch (e) {
    ElMessage.error(e.message || '删除业务角色失败')
  }
}

onMounted(load)
</script>

<style scoped>
.perm-origin {
  padding: 0 5px;
  border-radius: 4px;
  background: var(--pill-neutral-bg);
  color: var(--pill-neutral-ink);
  font-size: 11px;
  line-height: 18px;
}

.perm-origin.origin-contract {
  background: var(--pill-accent-bg);
  color: var(--pill-accent-ink);
}

.perm-origin.origin-manual {
  background: var(--pill-positive-bg);
  color: var(--pill-positive-ink);
}

.perm-origin.origin-retained {
  background: var(--pill-warning-bg);
  color: var(--pill-warning-ink);
}

.perm-origin.origin-stale {
  background: var(--pill-negative-bg);
  color: var(--pill-negative-ink);
}
</style>
