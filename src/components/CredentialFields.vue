<template>
  <el-form-item label="认证策略" required>
    <el-select v-model="credential.strategy" style="width:100%" :placeholder="`请选择${label}策略`">
      <el-option label="静态凭证头（static-header）" value="static-header" />
      <el-option label="表单登录换令牌（form-login-token）" value="form-login-token" />
      <el-option label="无认证（none）" value="none" />
    </el-select>
  </el-form-item>

  <template v-if="credential.strategy === 'static-header'">
    <el-form-item label="凭证头名称" required>
      <el-input v-model="credential.headerName" placeholder="如 X-Service-Key" />
    </el-form-item>
    <el-form-item label="凭证值" required>
      <el-input v-model="credential.headerValue" type="password" show-password autocomplete="new-password"
                :placeholder="configured ? '已配置（不回显）；留空保持不变' : '业务系统要求的凭证值'" />
      <el-button v-if="editing && configured" link type="danger" size="small" style="margin-top:4px"
                 @click="clearCredential">
        清空已保存的{{ label }}
      </el-button>
      <div class="hint" style="margin-top:4px;line-height:1.5">
        <span v-if="editing && configured">当前已配置凭证值（不回显，只入不出）；输入新值将替换，留空保持不变，也可清空。</span>
        <span v-else-if="editing">当前未配置凭证值，请填写。</span>
        <span v-else>凭证值提交后加密入库，查询接口不回显任何片段。</span>
      </div>
    </el-form-item>
  </template>

  <template v-else-if="credential.strategy === 'form-login-token'">
    <el-alert type="info" :closable="false" show-icon
              style="margin:0 0 12px 130px"
              title="平台用该账号登录换取令牌并只缓存在内存；凭证更新或来源停用后缓存立即失效；收到 401 时刷新令牌并重试一次，403 不刷新。登录或刷新失败一律拒绝调用。" />
    <el-form-item label="登录地址" required>
      <el-input v-model="credential.loginUrl" placeholder="http://backend.local/api/login" />
    </el-form-item>
    <el-form-item label="请求格式">
      <el-select v-model="credential.contentType" style="width:100%">
        <el-option label="JSON（application/json）" value="application/json" />
        <el-option label="表单（application/x-www-form-urlencoded）" value="application/x-www-form-urlencoded" />
      </el-select>
    </el-form-item>
    <el-form-item label="账号字段名">
      <el-input v-model="credential.usernameField" placeholder="username" />
    </el-form-item>
    <el-form-item label="密码字段名">
      <el-input v-model="credential.passwordField" placeholder="password" />
    </el-form-item>
    <el-form-item label="用户名" required>
      <el-input v-model="credential.username" placeholder="共享服务账号的用户名（非敏感，明文保存）" />
    </el-form-item>
    <el-form-item label="密码" required>
      <el-input v-model="credential.password" type="password" show-password autocomplete="new-password"
                :placeholder="configured ? '已配置（不回显）；留空保持不变' : '登录密码'" />
      <el-button v-if="editing && configured" link type="danger" size="small" style="margin-top:4px"
                 @click="clearCredential">
        清空已保存的{{ label }}
      </el-button>
      <div class="hint" style="margin-top:4px;line-height:1.5">
        <span v-if="editing && configured">当前已配置密码（不回显，只入不出）；输入新值将替换，留空保持不变，也可清空。</span>
        <span v-else>密码提交后加密入库，查询接口不回显任何片段。</span>
      </div>
    </el-form-item>
    <el-form-item label="令牌 JSON 位置" required>
      <el-input v-model="credential.tokenJsonPath" placeholder="如 data.accessToken 或 $.data.accessToken" />
    </el-form-item>
    <el-form-item label="令牌前缀">
      <el-input v-model="credential.tokenPrefix" placeholder="Bearer " />
      <div class="hint" style="margin-top:4px;line-height:1.5">
        令牌写入 Authorization 请求头的值 = 前缀 + 令牌。默认 <span class="mono">Bearer </span>（注意末尾空格）；留空表示直接发送原始令牌。
      </div>
    </el-form-item>
    <el-form-item label="过期时间（秒）" required>
      <el-input v-model="credential.tokenTtlSeconds" placeholder="3600" />
      <div class="hint" style="margin-top:4px;line-height:1.5">令牌缓存的有效期（按登录成功时刻推算）。</div>
    </el-form-item>
    <el-form-item label="提前刷新（秒）" required>
      <el-input v-model="credential.refreshAheadSeconds" placeholder="60" />
      <div class="hint" style="margin-top:4px;line-height:1.5">到期前多少秒开始换新令牌，必须小于过期时间。</div>
    </el-form-item>
    <el-form-item label="刷新接口">
      <el-input v-model="credential.refreshUrl" placeholder="留空表示刷新时直接重新登录" />
      <div class="hint" style="margin-top:4px;line-height:1.5">
        留空：令牌到期或收到 401 时用账号密码重新登录。填写：调用该接口换取新令牌。
      </div>
    </el-form-item>
    <template v-if="credential.refreshUrl && credential.refreshUrl.trim()">
      <el-form-item label="刷新令牌字段名">
        <el-input v-model="credential.refreshTokenField" placeholder="refreshToken" />
      </el-form-item>
      <el-form-item label="刷新令牌位置" required>
        <el-input v-model="credential.refreshTokenJsonPath" placeholder="如 data.refreshToken" />
        <div class="hint" style="margin-top:4px;line-height:1.5">
          登录响应中刷新令牌的 JSON 位置；刷新接口请求体用「刷新令牌字段名」携带它，响应缺省沿用旧刷新令牌。
        </div>
      </el-form-item>
    </template>
  </template>

  <div v-else-if="credential.strategy === 'none'" class="hint" style="margin:-4px 0 14px 130px;line-height:1.5">
    显式匿名调用，不附加任何鉴权请求头。凭证缺失不会被当作匿名。
  </div>
</template>

<script setup>
import { ElMessage } from 'element-plus'

const props = defineProps({
  credential: { type: Object, required: true },
  editing: { type: Boolean, default: false },
  configured: { type: Boolean, default: false },
  label: { type: String, default: '凭证' }
})

function clearCredential() {
  props.credential.strategy = 'none'
  props.credential.headerName = ''
  props.credential.headerValue = ''
  props.credential.password = ''
  ElMessage.info(`已选择无认证，保存后将清空${props.label}`)
}
</script>
