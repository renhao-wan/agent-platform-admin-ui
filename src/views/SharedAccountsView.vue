<template>
  <div class="page-card">
    <div class="page-head">
      <div>
        <h1>共享服务账号</h1>
        <div class="sub">
          共享服务账号模式下，所有调用都记在来源连接凭证里的同一个后台账号名下，不按平台用户区分，也不查询业务系统映射。这里展示各共享账号来源的账号标识、认证方式、凭证状态与最近对账信息；要修改账号或凭证请到「契约来源」页编辑。
        </div>
      </div>
      <div>
        <el-button @click="load">刷新</el-button>
      </div>
    </div>

    <div class="toolbar">
      <el-input v-model="filters.keyword" placeholder="按来源标识 / 契约地址过滤" clearable style="width:280px" />
      <el-select v-model="filters.enabled" placeholder="全部启用状态" clearable style="width:150px">
        <el-option label="全部启用状态" value="" />
        <el-option label="启用" value="enabled" />
        <el-option label="停用" value="disabled" />
      </el-select>
      <span class="hint">共 {{ total }} 个共享账号来源</span>
    </div>

    <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" style="margin-bottom:12px" />

    <el-table v-loading="loading" :data="pageRows"
              :empty-text="hasFilters ? '没有匹配的共享服务账号来源，试试清除筛选条件' : '暂无共享服务账号来源，可在契约来源页把来源的身份模式设为共享服务账号'">
      <el-table-column v-if="visible.sourceKey" label="来源标识" min-width="140">
        <template #default="{ row }"><span class="mono">{{ row.sourceKey }}</span></template>
      </el-table-column>
      <el-table-column v-if="visible.sharedAccount" label="共享账号" min-width="210">
        <template #default="{ row }">
          <div class="account-main">
            <el-tag size="small" :type="accountInfo(row).tag" effect="plain">{{ accountInfo(row).title }}</el-tag>
          </div>
          <div class="hint account-note">{{ accountInfo(row).detail }}</div>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.authType" label="认证方式" width="150">
        <template #default="{ row }">{{ authLabel(row) }}</template>
      </el-table-column>
      <el-table-column v-if="visible.credential" label="凭证状态" width="110">
        <template #default="{ row }">
          <el-tag size="small" :type="credentialState(row).type">{{ credentialState(row).label }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.status" label="对账状态" width="100">
        <template #default="{ row }">
          <el-tag size="small" :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.enabled" label="启用" width="72">
        <template #default="{ row }">
          <el-tag size="small" :type="row.enabled ? 'success' : 'info'">{{ row.enabled ? '启用' : '停用' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.toolCount" label="工具数" width="76" align="right">
        <template #default="{ row }">{{ row.toolCount }}</template>
      </el-table-column>
      <el-table-column v-if="visible.lastSuccess" label="最近成功" width="164">
        <template #default="{ row }">{{ formatWhen(row.lastSuccessAt) }}</template>
      </el-table-column>
      <el-table-column v-if="visible.actions" label="操作" width="88" fixed="right">
        <template #default="{ row }">
          <el-button text type="primary" size="small" @click="openDetail(row)">详情</el-button>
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

    <el-dialog v-model="detail.open" :title="`共享服务账号 · ${detail.row?.sourceKey || ''}`" width="620px">
      <template v-if="detail.row">
        <el-descriptions :column="1" border>
          <el-descriptions-item label="来源标识">
            <span class="mono">{{ detail.row.sourceKey }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="共享账号">
            {{ accountInfo(detail.row).title }}
            <span class="hint">（{{ accountInfo(detail.row).detail }}）</span>
          </el-descriptions-item>
          <el-descriptions-item label="认证方式">{{ authLabel(detail.row) }}</el-descriptions-item>
          <el-descriptions-item label="凭证状态">
            <el-tag size="small" :type="credentialState(detail.row).type">{{ credentialState(detail.row).label }}</el-tag>
            <span v-if="detail.row.invokeCredentialError" class="account-error">{{ detail.row.invokeCredentialError }}</span>
          </el-descriptions-item>
          <el-descriptions-item v-if="detail.row.invokeStrategyType === 'form-login-token'" label="登录地址">
            <span class="mono">{{ detail.row.invokePublicConfig?.loginUrl || '未配置' }}</span>
          </el-descriptions-item>
          <el-descriptions-item v-if="detail.row.invokeStrategyType === 'form-login-token'" label="刷新方式">
            {{ detail.row.invokePublicConfig?.refreshUrl
              ? `调用刷新接口 ${detail.row.invokePublicConfig.refreshUrl}`
              : '令牌到期或 401 时用账号密码重新登录' }}
          </el-descriptions-item>
          <el-descriptions-item label="来源状态">
            <el-tag size="small" :type="statusType(detail.row.status)">{{ statusLabel(detail.row.status) }}</el-tag>
            <el-tag size="small" :type="detail.row.enabled ? 'success' : 'info'" style="margin-left:6px">
              {{ detail.row.enabled ? '启用' : '停用' }}
            </el-tag>
            <span class="hint" style="margin-left:8px">工具 {{ detail.row.toolCount }} 个</span>
          </el-descriptions-item>
          <el-descriptions-item label="最近对账">
            最近成功 {{ formatWhen(detail.row.lastSuccessAt) }}
            <span v-if="detail.row.lastError" class="account-error">最近错误：{{ detail.row.lastError }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="契约地址">
            <span class="mono">{{ detail.row.contractUrl }}</span>
          </el-descriptions-item>
        </el-descriptions>
        <div class="hint" style="margin-top:12px">
          共享服务账号不查询业务系统映射，也不发送代表用户头；权限闸门、人工确认与审计仍按平台用户执行。凭证原文与密码只入不出，这里只展示是否已配置。
        </div>
      </template>
      <template #footer>
        <el-button @click="detail.open = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, reactive } from 'vue'
import { request, formatWhen, buildQuery } from '../api/http'
import { useServerList } from '../composables/useServerList'
import { useColumnPrefs } from '../composables/useColumnPrefs'
import ColumnSettings from '../components/ColumnSettings.vue'

const IDENTITY_MODE = 'shared-service-account'

const columns = [
  { key: 'sourceKey', label: '来源标识', locked: true },
  { key: 'sharedAccount', label: '共享账号' },
  { key: 'authType', label: '认证方式' },
  { key: 'credential', label: '凭证状态' },
  { key: 'status', label: '对账状态' },
  { key: 'enabled', label: '启用' },
  { key: 'toolCount', label: '工具数' },
  { key: 'lastSuccess', label: '最近成功' },
  { key: 'actions', label: '操作', locked: true }
]

const { visible, reset: resetColumns } = useColumnPrefs('shared-accounts', columns)

const {
  rows: pageRows, total, page, pageSize, loading, error: loadError,
  filters, hasFilters, load, changePage, changePageSize
} = useServerList(
  query => request(`/admin/sources${buildQuery({
    page: query.page,
    size: query.size,
    keyword: query.keyword,
    enabled: query.enabled === '' ? '' : query.enabled === 'enabled',
    identityMode: IDENTITY_MODE
  })}`),
  { keyword: '', enabled: '' },
  { mapRow: row => ({ ...row }), errorMessage: '加载共享服务账号失败' }
)

const detail = reactive({ open: false, row: null })

function authLabel(row) {
  if (row.invokeCredentialError) return '凭证异常'
  switch (row.invokeStrategyType) {
    case 'form-login-token': return '表单登录换令牌'
    case 'static-header': return '静态凭证头'
    case 'none': return '无认证'
    default: return row.invokeStrategyType || '未配置'
  }
}

function accountInfo(row) {
  const pub = row.invokePublicConfig || {}
  if (row.invokeCredentialError) {
    return { title: '凭证异常', detail: '请到契约来源页重新录入连接凭证', tag: 'danger' }
  }
  if (row.invokeStrategyType === 'form-login-token') {
    if (!pub.username) return { title: '未配置用户名', detail: '表单登录账号缺失', tag: 'warning' }
    return { title: pub.username, detail: '平台用该账号表单登录换取令牌', tag: 'info' }
  }
  if (row.invokeStrategyType === 'static-header') {
    const header = pub.headerName || '未配置凭证头'
    if (!row.invokeCredentialConfigured) {
      return { title: header, detail: '共享凭证值未配置', tag: 'warning' }
    }
    return { title: header, detail: '共享凭证已配置，业务系统按凭证识别账号', tag: 'info' }
  }
  if (row.invokeStrategyType === 'none') {
    return { title: '匿名调用', detail: '不携带身份凭证，由业务系统按匿名请求处理', tag: 'info' }
  }
  return { title: '未配置', detail: '来源连接凭证尚未配置', tag: 'warning' }
}

function credentialState(row) {
  if (row.invokeCredentialError) return { label: '异常', type: 'danger' }
  if (row.invokeStrategyType === 'none') return { label: '无需凭证', type: 'info' }
  return row.invokeCredentialConfigured
    ? { label: '已配置', type: 'success' }
    : { label: '未配置', type: 'warning' }
}

function statusType(status) {
  switch (status) {
    case 'OK': return 'success'
    case 'FAILED': return 'danger'
    case 'CONFLICT':
    case 'BUSY': return 'warning'
    default: return 'info'
  }
}

function statusLabel(status) {
  switch (status) {
    case 'OK': return '对账正常'
    case 'FAILED': return '对账失败'
    case 'CONFLICT': return '契约冲突'
    case 'BUSY': return '对账中'
    case 'PENDING': return '待首次对账'
    case 'RETIRED': return '已下线'
    default: return status || '—'
  }
}

function openDetail(row) {
  detail.row = row
  detail.open = true
}

onMounted(load)
</script>

<style scoped>
.account-main {
  margin-bottom: 3px;
}

.account-note {
  line-height: 1.5;
}

.account-error {
  display: block;
  margin-top: 4px;
  color: var(--negative, #f56c6c);
  font-size: 12px;
}
</style>
