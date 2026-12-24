<template>
  <div class="page-card">
    <div class="page-head">
      <div>
        <h1>契约来源</h1>
        <div class="sub">登记业务系统的 OpenAPI 契约地址，平台按来源持续对账出工具。契约新增/修改/删除自动收敛，人工启停（工具目录页）不会被覆盖。</div>
      </div>
      <div>
        <el-button @click="load">刷新</el-button>
        <el-button :loading="syncingAll" @click="syncAll">全部对账</el-button>
        <el-button type="primary" @click="openForm()">新增来源</el-button>
      </div>
    </div>

    <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" style="margin-bottom:12px" />

    <div class="toolbar">
      <el-input v-model="filters.keyword" placeholder="按来源标识 / 契约地址过滤" clearable style="width:280px" />
      <el-select v-model="filters.status" placeholder="全部对账状态" clearable style="width:160px">
        <el-option label="全部对账状态" value="" />
        <el-option label="对账正常" value="OK" />
        <el-option label="对账失败" value="FAILED" />
        <el-option label="契约冲突" value="CONFLICT" />
        <el-option label="待首次对账" value="PENDING" />
        <el-option label="已下线" value="RETIRED" />
      </el-select>
      <el-select v-model="filters.enabled" placeholder="全部启用状态" clearable style="width:150px">
        <el-option label="全部启用状态" value="" />
        <el-option label="启用" value="enabled" />
        <el-option label="停用" value="disabled" />
      </el-select>
      <span class="hint">共 {{ total }} 个来源</span>
    </div>

    <el-table v-loading="loading" :data="pageRows" row-key="sourceKey"
              :empty-text="hasFilters ? '没有匹配的来源，试试清除筛选条件' : '还没有登记契约来源'">
      <el-table-column v-if="visible.sourceKey" label="来源标识" min-width="140">
        <template #default="{ row }">
          <span class="source-id">
            <span class="mono">{{ row.sourceKey }}</span>
            <el-tag size="small" type="info">{{ row.origin === 'ADMIN' ? '管理端' : '配置文件' }}</el-tag>
          </span>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.identityMode" label="身份模式" width="128">
        <template #default="{ row }">
          <el-tag size="small" :type="row.identityMode === 'shared-service-account' ? 'warning' : 'info'">
            {{ identityModeLabel(row.identityMode) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.status" label="状态" width="92">
        <template #default="{ row }">
          <el-tag size="small" :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.enabled" label="启用" width="72">
        <template #default="{ row }">
          <el-tag size="small" :type="row.enabled ? 'success' : 'info'">{{ row.enabled ? '启用' : '停用' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.toolCount" label="工具数" width="64" align="right">
        <template #default="{ row }">{{ row.toolCount }}</template>
      </el-table-column>
      <el-table-column v-if="visible.lastDelta" label="最近对账变化" min-width="132">
        <template #default="{ row }">
          <span v-if="!hasDelta(row)" class="hint">无变化</span>
          <span v-else class="delta-summary">
            <span v-for="item in deltaItems(row)" :key="item.key" class="delta-item" :class="`delta-${item.key}`">
              {{ item.label }} {{ item.value }}
            </span>
          </span>
        </template>
      </el-table-column>
      <el-table-column v-if="visible.lastSuccess" label="最近成功" width="156">
        <template #default="{ row }">{{ formatWhen(row.lastSuccessAt) }}</template>
      </el-table-column>
      <el-table-column v-if="visible.actions" label="操作" width="244">
        <template #default="{ row }">
          <span class="source-actions">
            <el-button text type="primary" size="small" @click="openDetail(row)">详情</el-button>
            <el-button text type="primary" size="small" :loading="row._syncing" @click="syncOne(row)">对账</el-button>
            <el-button text type="primary" size="small" @click="openForm(row)">编辑</el-button>
            <el-button v-if="row.status !== 'RETIRED'" text type="danger" size="small" @click="retire(row)">下线</el-button>
            <el-button v-else-if="row.origin === 'ADMIN'" text type="danger" size="small"
                       @click="purge(row)">彻底删除</el-button>
          </span>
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

    <el-dialog v-model="form.open" :title="form.editing ? `编辑来源 · ${form.sourceKey}` : '新增来源'" width="620px" top="6vh">
      <div style="max-height:66vh;overflow-y:auto;padding-right:4px">
        <el-form label-width="140px">
          <el-form-item label="来源标识" required>
            <el-input v-model="form.sourceKey" :disabled="form.editing" placeholder="如 meeting-booking" />
          </el-form-item>
          <el-form-item label="契约地址" required>
            <el-input v-model="form.contractUrl" placeholder="http://host.docker.internal:8090/v3/api-docs" />
          </el-form-item>
          <el-form-item label="调用基地址">
            <el-input v-model="form.baseUrl" placeholder="留空时使用契约地址推导的源站" />
          </el-form-item>

          <el-divider content-position="left">出站用户身份</el-divider>
          <el-form-item label="身份模式" required>
            <el-select v-model="form.identityMode" style="width:100%" placeholder="请选择用户身份模式">
              <el-option label="代表用户头（delegation-header）" value="delegation-header" />
              <el-option label="共享服务账号（shared-service-account）" value="shared-service-account" />
              <el-option label="每用户令牌（per-user-token）" value="per-user-token" />
            </el-select>
          </el-form-item>
          <template v-if="form.identityMode === 'delegation-header'">
            <el-form-item label="代表用户头名" required>
              <el-input v-model="form.onBehalfHeaderName" placeholder="X-On-Behalf-Of-User" />
              <div class="hint" style="margin-top:4px;line-height:1.5">
                转发时按该来源的用户映射查出业务系统用户号，填入此请求头；查不到映射会直接拒绝调用。
              </div>
            </el-form-item>
          </template>
          <el-alert v-else-if="form.identityMode === 'shared-service-account'" type="warning" :closable="false" show-icon
                    title="该后台不区分用户"
                    description="所有调用都记在连接凭证自带的共享账号名下；平台不查询用户映射、不发送代表用户头，但权限闸门、人工确认与审计仍按平台用户执行。" />
          <template v-else-if="form.identityMode === 'per-user-token'">
            <el-alert type="info" :closable="false" show-icon
                      title="每用户令牌模式"
                      description="不使用来源连接凭证，改为每个用户绑定自己的业务系统令牌。用户在飞书发送 /bind 获取一次性绑定链接并自行粘贴令牌；平台不得查看原文，也不得代录。业务调用返回 401 会将令牌标记失效并提示重新绑定，403 不标记失效。" />
            <el-form-item label="令牌请求头名" required>
              <el-input v-model="form.userTokenHeaderName" placeholder="Authorization" />
            </el-form-item>
            <el-form-item label="令牌前缀">
              <el-input v-model="form.userTokenPrefix" placeholder="Bearer " />
              <div class="hint" style="margin-top:4px;line-height:1.5">
                请求头值 = 前缀 + 令牌。默认 <span class="mono">Bearer </span>（注意末尾空格）；留空表示直接发送原始令牌。
              </div>
            </el-form-item>
            <el-form-item label="令牌校验地址" required>
              <el-input v-model="form.userTokenVerifyUrl" placeholder="http://backend.local/api/me" />
              <div class="hint" style="margin-top:4px;line-height:1.5">用户绑定时平台用其令牌 GET 此地址：2xx 视为有效，并从此响应读取后台用户名。</div>
            </el-form-item>
            <el-form-item label="用户名 JSON 位置" required>
              <el-input v-model="form.userTokenUsernameJsonPath" placeholder="如 data.username" />
            </el-form-item>
            <el-divider content-position="left">OAuth 授权登录（可选）</el-divider>
            <el-alert type="info" :closable="false" show-icon
                      title="配置后绑定页除粘贴个人令牌外，还可跳转业务系统 OAuth2 授权页"
                      description="填写授权地址、令牌地址、Client ID 与 Client Secret 后启用 OAuth 授权码流程；全部留空表示仅支持粘贴个人令牌。Client Secret 加密保存、只写不回显，编辑时留空保持不变。" />
            <el-form-item label="OAuth 授权地址">
              <el-input v-model="form.oauthAuthorizeUrl" placeholder="https://backend.local/oauth/authorize" />
            </el-form-item>
            <el-form-item label="OAuth 令牌地址">
              <el-input v-model="form.oauthTokenUrl" placeholder="https://backend.local/oauth/token" />
            </el-form-item>
            <el-form-item label="OAuth Client ID">
              <el-input v-model="form.oauthClientId" placeholder="client-id" />
            </el-form-item>
            <el-form-item label="OAuth Client Secret">
              <el-input v-model="form.oauthClientSecret" type="password" show-password autocomplete="new-password"
                        :placeholder="form.oauthClientSecretConfigured ? '已配置（不回显）；留空保持不变' : 'OAuth 客户端密钥'" />
              <div class="hint" style="margin-top:4px;line-height:1.5">
                <span v-if="form.oauthClientSecretConfigured">当前已配置客户端密钥（不回显）；输入新值将替换，留空保持不变。</span>
                <span v-else>客户端密钥提交后加密入库，查询接口不回显。</span>
              </div>
            </el-form-item>
            <el-form-item label="OAuth Scope">
              <el-input v-model="form.oauthScope" placeholder="可选，如 openid profile" />
            </el-form-item>
          </template>

          <template v-if="form.identityMode !== 'per-user-token'">
            <el-divider content-position="left">连接凭证（调用业务系统）</el-divider>
            <CredentialFields :credential="form.invokeCred" :editing="form.editing"
                              :configured="form.invokeCredentialConfigured && form.originalInvokeStrategy === form.invokeCred.strategy"
                              label="连接凭证" />
          </template>

          <el-divider content-position="left">契约拉取认证</el-divider>
          <el-form-item label="拉取认证方式" required>
            <el-select v-model="form.contractFetchMode" style="width:100%">
              <el-option label="匿名拉取（none）" value="none" />
              <el-option label="复用连接凭证（reuse）" value="reuse" :disabled="form.identityMode === 'per-user-token'" />
              <el-option label="单独配置拉取凭证（dedicated）" value="dedicated" />
            </el-select>
            <div v-if="form.identityMode === 'per-user-token'" class="hint" style="margin-top:4px;line-height:1.5">
              每用户令牌模式没有来源连接凭证，契约拉取认证只能是匿名拉取或单独配置拉取凭证。
            </div>
          </el-form-item>
          <template v-if="form.contractFetchMode === 'dedicated'">
            <CredentialFields :credential="form.fetchCred"
                              :editing="form.editing && form.originalFetchMode === 'dedicated'"
                              :configured="form.fetchCredentialConfigured && form.originalFetchStrategy === form.fetchCred.strategy"
                              label="契约拉取凭证" />
          </template>

          <el-form-item label="启用" style="margin-top:14px">
            <el-switch v-model="form.enabled" />
          </el-form-item>
        </el-form>
        <div class="hint">凭证只入不出：查询接口只显示是否已配置与公开配置，不回显任何敏感值。来源凭证更新后无需重新对账即可生效。</div>
      </div>
      <template #footer>
        <el-button @click="form.open = false">取消</el-button>
        <el-button type="primary" :loading="form.submitting" @click="submitForm">保存并立即对账</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="detail.open" width="min(640px, 94vw)" top="8vh" class="source-dialog">
      <template #header>
        <div v-if="detailRow">
          <div class="source-dialog-title">
            <span class="mono">{{ detailRow.sourceKey }}</span>
            <el-tag size="small" type="info">{{ detailRow.origin === 'ADMIN' ? '管理端' : '配置文件' }}</el-tag>
          </div>
          <div class="source-dialog-sub">契约来源详情</div>
        </div>
      </template>
      <template v-if="detailRow">
        <div class="source-detail-status">
          <el-tag size="small" :type="statusType(detailRow.status)">{{ statusLabel(detailRow.status) }}</el-tag>
          <el-tag size="small" :type="detailRow.enabled ? 'success' : 'info'">{{ detailRow.enabled ? '启用' : '停用' }}</el-tag>
          <el-tag size="small" :type="detailRow.identityMode === 'shared-service-account' ? 'warning' : 'info'">
            {{ identityModeLabel(detailRow.identityMode) }}
          </el-tag>
          <span class="hint">工具 {{ detailRow.toolCount }} 个</span>
        </div>
        <div class="source-detail">
          <div class="source-detail-row">
            <span class="source-detail-key">契约地址</span>
            <span class="source-detail-val mono">{{ detailRow.contractUrl }}</span>
          </div>
          <div class="source-detail-row">
            <span class="source-detail-key">调用基地址</span>
            <span class="source-detail-val mono">{{ detailRow.baseUrl || '（未配置）' }}</span>
          </div>
          <div class="source-detail-row">
            <span class="source-detail-key">用户身份模式</span>
            <span class="source-detail-val">
              {{ identityModeLabel(detailRow.identityMode) }}
              <span v-if="detailRow.identityMode === 'delegation-header'" class="hint">
                （代表用户头：<span class="mono">{{ detailRow.onBehalfHeaderName || DEFAULT_ON_BEHALF_HEADER }}</span>）
              </span>
              <span v-else-if="detailRow.identityMode === 'shared-service-account'" class="source-detail-warn">该后台不区分用户</span>
            </span>
          </div>
          <div v-if="detailRow.identityMode === 'per-user-token'" class="source-detail-row">
            <span class="source-detail-key">连接凭证</span>
            <span class="source-detail-val">
              每用户令牌（不使用来源连接凭证；校验地址 <span class="mono">{{ detailRow.userTokenVerifyUrl || '未配置' }}</span>，请求头 <span class="mono">{{ detailRow.userTokenHeaderName || 'Authorization' }}</span>）
            </span>
          </div>
          <div v-else class="source-detail-row">
            <span class="source-detail-key">连接凭证</span>
            <span class="source-detail-val">{{ credentialSummary(detailRow.invokeStrategyType, detailRow.invokePublicConfig, detailRow.invokeCredentialConfigured) }}</span>
          </div>
          <div v-if="detailRow.invokeCredentialError" class="source-detail-error">连接凭证异常：{{ detailRow.invokeCredentialError }}</div>
          <div class="source-detail-row">
            <span class="source-detail-key">契约拉取认证</span>
            <span class="source-detail-val">
              {{ fetchModeLabel(detailRow.contractFetchMode) }}
              <span v-if="detailRow.contractFetchMode === 'dedicated'"> · 拉取凭证：{{ credentialSummary(detailRow.contractFetchStrategyType, detailRow.contractFetchPublicConfig, detailRow.contractFetchCredentialConfigured) }}</span>
            </span>
          </div>
          <div v-if="detailRow.contractFetchCredentialError" class="source-detail-error">契约拉取凭证异常：{{ detailRow.contractFetchCredentialError }}</div>
          <div v-if="detailRow.oauthClientError" class="source-detail-error">OAuth 客户端配置异常：{{ detailRow.oauthClientError }}</div>
          <div v-if="detailRow.contractHash" class="source-detail-row">
            <span class="source-detail-key">契约指纹</span>
            <span class="source-detail-val mono source-hash">{{ detailRow.contractHash }}</span>
          </div>
          <div class="source-detail-row">
            <span class="source-detail-key">最近时间</span>
            <span class="source-detail-val">最近尝试 {{ formatWhen(detailRow.lastAttemptAt) }} · 最近成功 {{ formatWhen(detailRow.lastSuccessAt) }}</span>
          </div>
          <div v-if="detailRow.lastError" class="source-detail-error">最近错误：{{ detailRow.lastError }}</div>
          <div v-if="detailRow.staleTools?.length" class="source-detail-row">
            <span class="source-detail-key">软下线工具</span>
            <span class="source-detail-val">
              <el-tag v-for="t in detailRow.staleTools" :key="t" size="small" type="warning" style="margin:2px 4px 2px 0">{{ t }}</el-tag>
            </span>
          </div>
          <div v-if="detailRow.breakingChanges?.length" class="source-detail-row">
            <span class="source-detail-key">破坏性变更</span>
            <span class="source-detail-val">
              <div v-for="(b, i) in detailRow.breakingChanges" :key="i" class="source-break-item">{{ formatBreaking(b) }}</div>
            </span>
          </div>
        </div>
      </template>
      <template #footer>
        <el-button @click="detail.open = false">关闭</el-button>
        <el-button v-if="detailRow" :loading="detailRow._syncing" @click="syncOne(detailRow)">立即对账</el-button>
        <el-button v-if="detailRow" type="primary" @click="editFromDetail">编辑来源</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="result.open" title="对账结果" width="720px">
      <el-table :data="result.reports" max-height="420" empty-text="没有对账结果">
        <el-table-column prop="sourceKey" label="来源" min-width="130" />
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <el-tag size="small" :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="新增/更新/未变/下线/破坏" min-width="190">
          <template #default="{ row }">
            {{ row.added }} / {{ row.updated }} / {{ row.unchanged }} / {{ row.stale }} / {{ row.breaking }}
          </template>
        </el-table-column>
        <el-table-column label="错误" min-width="160">
          <template #default="{ row }"><span :style="{ color: row.error ? 'var(--negative)' : '' }">{{ row.error || '—' }}</span></template>
        </el-table-column>
      </el-table>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { request, formatWhen, buildQuery } from '../api/http'
import CredentialFields from '../components/CredentialFields.vue'
import { useServerList } from '../composables/useServerList'
import { useColumnPrefs } from '../composables/useColumnPrefs'
import ColumnSettings from '../components/ColumnSettings.vue'

const DEFAULT_ON_BEHALF_HEADER = 'X-On-Behalf-Of-User'
const DEFAULT_USER_TOKEN_HEADER = 'Authorization'
const DEFAULT_USER_TOKEN_PREFIX = 'Bearer '

function emptyCredential() {
  return {
    strategy: '',
    headerName: '', headerValue: '',
    loginUrl: '', contentType: 'application/json',
    usernameField: 'username', passwordField: 'password',
    username: '', password: '',
    tokenJsonPath: 'data.accessToken', tokenPrefix: 'Bearer ',
    tokenTtlSeconds: '3600', refreshAheadSeconds: '60',
    refreshUrl: '', refreshTokenField: 'refreshToken', refreshTokenJsonPath: ''
  }
}

const syncingAll = ref(false)
const form = reactive({
  open: false, editing: false, sourceKey: '', contractUrl: '', baseUrl: '',
  identityMode: '', onBehalfHeaderName: DEFAULT_ON_BEHALF_HEADER,
  userTokenHeaderName: DEFAULT_USER_TOKEN_HEADER, userTokenPrefix: DEFAULT_USER_TOKEN_PREFIX,
  userTokenVerifyUrl: '', userTokenUsernameJsonPath: '',
  oauthAuthorizeUrl: '', oauthTokenUrl: '', oauthClientId: '', oauthClientSecret: '',
  oauthScope: '', oauthClientSecretConfigured: false,
  invokeCred: emptyCredential(), invokeCredentialConfigured: false, originalInvokeStrategy: '',
  contractFetchMode: 'none',
  fetchCred: emptyCredential(), fetchCredentialConfigured: false,
  originalFetchMode: 'none', originalFetchStrategy: '',
  enabled: true, submitting: false
})
const result = reactive({ open: false, reports: [] })
const detail = reactive({ open: false, sourceKey: '' })
const detailRow = computed(() => pageRows.value.find(row => row.sourceKey === detail.sourceKey) || null)

function openDetail(row) {
  detail.sourceKey = row.sourceKey
  detail.open = true
}

function editFromDetail() {
  if (!detailRow.value) return
  detail.open = false
  openForm(detailRow.value)
}

watch(() => form.identityMode, mode => {
  if (mode === 'per-user-token' && form.contractFetchMode === 'reuse') {
    form.contractFetchMode = 'none'
  }
})

const columns = [
  { key: 'sourceKey', label: '来源标识', locked: true },
  { key: 'identityMode', label: '身份模式' },
  { key: 'status', label: '状态' },
  { key: 'enabled', label: '启用' },
  { key: 'toolCount', label: '工具数' },
  { key: 'lastDelta', label: '最近对账变化' },
  { key: 'lastSuccess', label: '最近成功' },
  { key: 'actions', label: '操作', locked: true }
]

const { visible, reset: resetColumns } = useColumnPrefs('sources', columns)

const {
  rows: pageRows, total, page, pageSize, loading, error: loadError,
  filters, hasFilters, load, changePage, changePageSize
} = useServerList(
  query => request(`/admin/sources${buildQuery({
    page: query.page,
    size: query.size,
    keyword: query.keyword,
    status: query.status,
    enabled: query.enabled === '' ? '' : query.enabled === 'enabled'
  })}`),
  { keyword: '', status: '', enabled: '' },
  { mapRow: s => ({ ...s, _syncing: false }), errorMessage: '加载来源失败' }
)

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

function hasDelta(row) {
  return Boolean(row.lastAdded || row.lastUpdated || row.lastStale || row.lastBreaking)
}

function deltaItems(row) {
  return [
    { key: 'added', label: '新增', value: row.lastAdded },
    { key: 'updated', label: '更新', value: row.lastUpdated },
    { key: 'stale', label: '下线', value: row.lastStale },
    { key: 'breaking', label: '破坏', value: row.lastBreaking }
  ].filter(item => item.value > 0)
}

function identityModeLabel(mode) {
  if (mode === 'delegation-header') return '代表用户头'
  if (mode === 'shared-service-account') return '共享服务账号'
  if (mode === 'per-user-token') return '每用户令牌'
  return mode || '—'
}

function fetchModeLabel(mode) {
  if (mode === 'reuse') return '复用连接凭证（reuse）'
  if (mode === 'dedicated') return '单独配置拉取凭证（dedicated）'
  return '匿名拉取（none）'
}

function strategyLabel(strategy) {
  if (strategy === 'static-header') return '静态凭证头'
  if (strategy === 'form-login-token') return '表单登录换令牌'
  if (strategy === 'none') return '无认证'
  return strategy
}

function credentialSummary(strategy, publicConfig, configured) {
  if (!strategy) return '不可用，请重新录入'
  if (strategy === 'none') return '无认证（none）'
  if (strategy === 'static-header') {
    return `静态凭证头（头名 ${publicConfig?.headerName || '未配置'}，凭证值${configured ? '已配置' : '未配置'}）`
  }
  if (strategy === 'form-login-token') {
    const loginUrl = publicConfig?.loginUrl || '未配置'
    const account = publicConfig?.username || '未配置'
    const refresh = publicConfig?.refreshUrl ? '配置了刷新接口' : '刷新时重新登录'
    return `表单登录换令牌（登录 ${loginUrl}，账号 ${account}，${refresh}，密码${configured ? '已配置' : '未配置'}）`
  }
  return strategyLabel(strategy)
}

function formatBreaking(item) {
  if (item == null) return ''
  if (typeof item === 'string') return item
  return JSON.stringify(item)
}

async function syncAll() {
  syncingAll.value = true
  try {
    const reports = await request('/admin/sources/sync', { method: 'POST' })
    result.reports = reports || []
    result.open = true
    await load()
  } catch (e) {
    ElMessage.error(e.message || '对账失败')
  } finally {
    syncingAll.value = false
  }
}

async function syncOne(row) {
  row._syncing = true
  try {
    const report = await request(`/admin/sources/${encodeURIComponent(row.sourceKey)}/sync`, { method: 'POST' })
    result.reports = report ? [report] : []
    result.open = true
    await load()
  } catch (e) {
    ElMessage.error(e.message || '对账失败')
  } finally {
    row._syncing = false
  }
}

function fillCredential(cred, strategy, publicConfig) {
  const next = emptyCredential()
  next.strategy = strategy || ''
  if (strategy === 'static-header') {
    next.headerName = publicConfig?.headerName || ''
  } else if (strategy === 'form-login-token') {
    next.loginUrl = publicConfig?.loginUrl || ''
    next.contentType = publicConfig?.contentType || 'application/json'
    next.usernameField = publicConfig?.usernameField || 'username'
    next.passwordField = publicConfig?.passwordField || 'password'
    next.username = publicConfig?.username || ''
    next.tokenJsonPath = publicConfig?.tokenJsonPath || 'data.accessToken'
    next.tokenPrefix = publicConfig?.tokenPrefix != null ? publicConfig.tokenPrefix : 'Bearer '
    next.tokenTtlSeconds = publicConfig?.tokenTtlSeconds != null ? String(publicConfig.tokenTtlSeconds) : '3600'
    next.refreshAheadSeconds = publicConfig?.refreshAheadSeconds != null ? String(publicConfig.refreshAheadSeconds) : '60'
    next.refreshUrl = publicConfig?.refreshUrl || ''
    next.refreshTokenField = publicConfig?.refreshTokenField || 'refreshToken'
    next.refreshTokenJsonPath = publicConfig?.refreshTokenJsonPath || ''
  }
  Object.assign(cred, next)
}

function openForm(row) {
  form.editing = !!row
  form.sourceKey = row?.sourceKey || ''
  form.contractUrl = row?.contractUrl || ''
  form.baseUrl = row?.baseUrl || ''
  form.identityMode = row ? (row.identityMode || '') : ''
  form.onBehalfHeaderName = row?.onBehalfHeaderName || DEFAULT_ON_BEHALF_HEADER
  form.userTokenHeaderName = row?.userTokenHeaderName || DEFAULT_USER_TOKEN_HEADER
  form.userTokenPrefix = row?.userTokenPrefix != null ? row.userTokenPrefix : DEFAULT_USER_TOKEN_PREFIX
  form.userTokenVerifyUrl = row?.userTokenVerifyUrl || ''
  form.userTokenUsernameJsonPath = row?.userTokenUsernameJsonPath || ''
  form.oauthAuthorizeUrl = row?.userTokenOAuth?.authorizeUrl || ''
  form.oauthTokenUrl = row?.userTokenOAuth?.tokenUrl || ''
  form.oauthClientId = row?.userTokenOAuth?.clientId || ''
  form.oauthScope = row?.userTokenOAuth?.scope || ''
  form.oauthClientSecret = ''
  form.oauthClientSecretConfigured = !!row?.userTokenOAuth?.clientSecretConfigured

  fillCredential(form.invokeCred, row?.invokeStrategyType, row?.invokePublicConfig)
  form.invokeCredentialConfigured = !!row?.invokeCredentialConfigured
  form.originalInvokeStrategy = row?.invokeStrategyType || ''

  form.contractFetchMode = row?.contractFetchMode || 'none'
  fillCredential(form.fetchCred, row?.contractFetchStrategyType, row?.contractFetchPublicConfig)
  form.fetchCredentialConfigured = !!row?.contractFetchCredentialConfigured
  form.originalFetchMode = row?.contractFetchMode || 'none'
  form.originalFetchStrategy = row?.contractFetchStrategyType || ''

  form.enabled = row ? !!row.enabled : true
  form.submitting = false
  form.open = true
}

/**
 * 组装单个凭证的提交载荷。编辑时同策略可留空敏感值（secretConfig:null，后端保留旧密文）；
 * 切换策略必须重新提供敏感值；切到 none 会清空旧凭证。
 */
function buildCredential(cred, { originalStrategy, existingConfigured, isEdit, label }) {
  if (!cred.strategy) return { error: `请选择${label}的认证策略` }
  if (cred.strategy === 'none') {
    if (isEdit && originalStrategy === 'none') return { payload: undefined }
    return { payload: { strategyType: 'none', publicConfig: {}, secretConfig: {} } }
  }
  const canKeepSecret = isEdit && originalStrategy === cred.strategy && existingConfigured
  if (cred.strategy === 'static-header') {
    const name = (cred.headerName || '').trim()
    if (!name) return { error: `${label}的凭证头名称不能为空` }
    const value = cred.headerValue || ''
    if (!value && !canKeepSecret) return { error: `${label}的凭证值不能为空` }
    return {
      payload: {
        strategyType: 'static-header',
        publicConfig: { headerName: name },
        secretConfig: value ? { headerValue: value } : null
      }
    }
  }
  if (cred.strategy === 'form-login-token') {
    const loginUrl = (cred.loginUrl || '').trim()
    if (!loginUrl) return { error: `${label}的登录地址不能为空` }
    if (!/^https?:\/\//i.test(loginUrl)) return { error: `${label}的登录地址需以 http:// 或 https:// 开头` }
    const username = (cred.username || '').trim()
    if (!username) return { error: `${label}的用户名不能为空` }
    const tokenJsonPath = (cred.tokenJsonPath || '').trim()
    if (!tokenJsonPath) return { error: `${label}的令牌 JSON 位置不能为空` }
    const ttl = Number(cred.tokenTtlSeconds)
    if (!Number.isInteger(ttl) || ttl <= 0 || ttl > 31536000) {
      return { error: `${label}的过期时间必须是 1–31536000 的整数秒` }
    }
    const ahead = Number(cred.refreshAheadSeconds)
    if (!Number.isInteger(ahead) || ahead < 0 || ahead >= ttl) {
      return { error: `${label}的提前刷新秒数必须是不小于 0 且小于过期时间的整数` }
    }
    const refreshUrl = (cred.refreshUrl || '').trim()
    const refreshTokenJsonPath = (cred.refreshTokenJsonPath || '').trim()
    if (refreshUrl && !/^https?:\/\//i.test(refreshUrl)) {
      return { error: `${label}的刷新接口需以 http:// 或 https:// 开头` }
    }
    if (refreshUrl && !refreshTokenJsonPath) {
      return { error: `${label}配置刷新接口时必须填写刷新令牌 JSON 位置` }
    }
    const password = cred.password || ''
    if (!password && !canKeepSecret) return { error: `${label}的密码不能为空` }
    const publicConfig = {
      loginUrl,
      contentType: cred.contentType || 'application/json',
      usernameField: (cred.usernameField || '').trim() || 'username',
      passwordField: (cred.passwordField || '').trim() || 'password',
      username,
      tokenJsonPath,
      tokenTtlSeconds: String(ttl),
      refreshAheadSeconds: String(ahead),
      tokenPrefix: cred.tokenPrefix == null ? 'Bearer ' : cred.tokenPrefix
    }
    if (refreshUrl) {
      publicConfig.refreshUrl = refreshUrl
      publicConfig.refreshTokenField = (cred.refreshTokenField || '').trim() || 'refreshToken'
      publicConfig.refreshTokenJsonPath = refreshTokenJsonPath
    }
    return {
      payload: {
        strategyType: 'form-login-token',
        publicConfig,
        secretConfig: password ? { password } : null
      }
    }
  }
  return { error: `不支持的认证策略：${cred.strategy}` }
}

async function submitForm() {
  const contractUrl = form.contractUrl.trim()
  if (!form.sourceKey.trim() || !contractUrl) {
    return ElMessage.warning('请填写来源标识与契约地址')
  }
  if (!form.identityMode) {
    return ElMessage.warning('请选择用户身份模式')
  }
  if (form.identityMode === 'delegation-header' && !form.onBehalfHeaderName.trim()) {
    return ElMessage.warning('请填写代表用户头名')
  }
  const perUserToken = form.identityMode === 'per-user-token'
  if (perUserToken && form.contractFetchMode === 'reuse') {
    return ElMessage.warning('每用户令牌模式的契约拉取认证只能是匿名拉取或单独配置拉取凭证')
  }

  let userTokenPayload = null
  let oauthPayload = null
  let invokePayload = null
  if (perUserToken) {
    const headerName = form.userTokenHeaderName.trim()
    if (!headerName) return ElMessage.warning('请填写令牌请求头名')
    if (!/^[A-Za-z0-9-]{1,64}$/.test(headerName)) {
      return ElMessage.warning('令牌请求头名只允许字母、数字和连字符，最长 64')
    }
    const verifyUrl = form.userTokenVerifyUrl.trim()
    if (!verifyUrl) return ElMessage.warning('请填写令牌校验地址')
    if (!/^https?:\/\//i.test(verifyUrl)) {
      return ElMessage.warning('令牌校验地址需以 http:// 或 https:// 开头')
    }
    const usernamePath = form.userTokenUsernameJsonPath.trim()
    if (!usernamePath) return ElMessage.warning('请填写用户名 JSON 位置')
    if (form.userTokenPrefix.length > 64) return ElMessage.warning('令牌前缀最长 64 字符')
    userTokenPayload = {
      userTokenHeaderName: headerName,
      userTokenPrefix: form.userTokenPrefix,
      userTokenVerifyUrl: verifyUrl,
      userTokenUsernameJsonPath: usernamePath
    }
    const oauthAuthorizeUrl = form.oauthAuthorizeUrl.trim()
    const oauthTokenUrl = form.oauthTokenUrl.trim()
    const oauthClientId = form.oauthClientId.trim()
    const oauthScope = form.oauthScope.trim()
    const oauthClientSecret = form.oauthClientSecret || ''
    const oauthAllBlank = !oauthAuthorizeUrl && !oauthTokenUrl && !oauthClientId
      && !oauthClientSecret && !oauthScope
    if (!oauthAllBlank) {
      if (!oauthAuthorizeUrl) return ElMessage.warning('请填写 OAuth 授权地址，或清空全部 OAuth 字段以关闭')
      if (!/^https?:\/\//i.test(oauthAuthorizeUrl)) {
        return ElMessage.warning('OAuth 授权地址需以 http:// 或 https:// 开头')
      }
      if (!oauthTokenUrl) return ElMessage.warning('请填写 OAuth 令牌地址')
      if (!/^https?:\/\//i.test(oauthTokenUrl)) {
        return ElMessage.warning('OAuth 令牌地址需以 http:// 或 https:// 开头')
      }
      if (!oauthClientId) return ElMessage.warning('请填写 OAuth Client ID')
      if (!oauthClientSecret && !form.oauthClientSecretConfigured) {
        return ElMessage.warning('请填写 OAuth Client Secret')
      }
    }
    oauthPayload = {
      authorizeUrl: oauthAuthorizeUrl,
      tokenUrl: oauthTokenUrl,
      clientId: oauthClientId,
      clientSecret: oauthClientSecret,
      scope: oauthScope
    }
  } else {
    const invoke = buildCredential(form.invokeCred, {
      originalStrategy: form.originalInvokeStrategy,
      existingConfigured: form.invokeCredentialConfigured,
      isEdit: form.editing,
      label: '连接凭证'
    })
    if (invoke.error) return ElMessage.warning(invoke.error)
    invokePayload = invoke.payload === undefined ? null : invoke.payload
  }

  let fetchPayload = null
  if (form.contractFetchMode === 'dedicated') {
    const fetch = buildCredential(form.fetchCred, {
      originalStrategy: form.originalFetchMode === 'dedicated' ? form.originalFetchStrategy : '',
      existingConfigured: form.fetchCredentialConfigured,
      isEdit: form.editing && form.originalFetchMode === 'dedicated',
      label: '契约拉取凭证'
    })
    if (fetch.error) return ElMessage.warning(fetch.error)
    fetchPayload = fetch.payload === undefined ? null : fetch.payload
  }

  const payload = {
    contractUrl,
    baseUrl: form.baseUrl.trim() || null,
    identityMode: form.identityMode,
    onBehalfHeaderName: form.identityMode === 'delegation-header' ? form.onBehalfHeaderName.trim() : null,
    contractFetchMode: form.contractFetchMode,
    invokeCredential: invokePayload,
    contractFetchCredential: fetchPayload,
    enabled: form.enabled,
    oauthClient: oauthPayload,
    ...(userTokenPayload || {})
  }
  form.submitting = true
  try {
    if (form.editing) {
      await request(`/admin/sources/${encodeURIComponent(form.sourceKey)}`, { method: 'PUT', body: payload })
    } else {
      await request('/admin/sources', {
        method: 'POST',
        body: { ...payload, sourceKey: form.sourceKey.trim() }
      })
    }
    ElMessage.success(form.editing ? '来源已更新并触发对账' : '来源已创建并触发对账')
    form.open = false
    await load()
  } catch (e) {
    ElMessage.error(e.message || '保存失败')
  } finally {
    form.submitting = false
  }
}

async function retire(row) {
  try {
    await ElMessageBox.confirm(
      `下线来源 ${row.sourceKey}？名下工具会立即软下线（不删行，来源恢复后可重新对账）。`,
      '下线来源', { type: 'warning', confirmButtonText: '下线', cancelButtonText: '取消' }
    )
  } catch (_) {
    return
  }
  try {
    await request(`/admin/sources/${encodeURIComponent(row.sourceKey)}`, { method: 'DELETE' })
    ElMessage.success('来源已下线')
    await load()
  } catch (e) {
    ElMessage.error(e.message || '下线失败')
  }
}

async function purge(row) {
  let confirmKey
  try {
    const result = await ElMessageBox.prompt(
      `将永久删除来源「${row.sourceKey}」及其名下工具、连接配置、凭证、业务映射与个人令牌；历史会话与用量保留。此操作不可恢复，请输入来源标识「${row.sourceKey}」确认。`,
      '彻底删除来源',
      {
        type: 'warning',
        confirmButtonText: '确认彻底删除',
        cancelButtonText: '取消',
        inputPlaceholder: row.sourceKey,
        inputValidator: value => value === row.sourceKey || `请输入完整的来源标识「${row.sourceKey}」`
      }
    )
    confirmKey = result.value
  } catch (_) {
    return
  }
  if (confirmKey !== row.sourceKey) return
  try {
    await request(`/admin/sources/${encodeURIComponent(row.sourceKey)}/permanent`, { method: 'DELETE' })
    ElMessage.success('来源已彻底删除')
    await load()
  } catch (e) {
    ElMessage.error(e.message || '彻底删除失败')
  }
}

onMounted(load)
</script>
