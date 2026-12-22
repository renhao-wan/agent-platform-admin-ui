<template>
  <el-dialog
    :model-value="modelValue"
    title="修改密码"
    width="420px"
    @update:model-value="value => emit('update:modelValue', value)"
  >
    <el-form label-width="92px">
      <el-form-item label="原密码" required>
        <el-input
          v-model="form.oldPassword"
          type="password"
          show-password
          autocomplete="current-password"
          placeholder="请输入当前密码"
        />
      </el-form-item>
      <el-form-item label="新密码" required>
        <el-input
          v-model="form.newPassword"
          type="password"
          show-password
          autocomplete="new-password"
          placeholder="8-128 位"
        />
      </el-form-item>
      <el-form-item label="确认新密码" required>
        <el-input
          v-model="form.confirmPassword"
          type="password"
          show-password
          autocomplete="new-password"
          placeholder="再次输入新密码"
          @keyup.enter="submit"
        />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="close">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">确认修改</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { request } from '../api/http'

const props = defineProps({ modelValue: { type: Boolean, default: false } })
const emit = defineEmits(['update:modelValue'])

const form = reactive({ oldPassword: '', newPassword: '', confirmPassword: '' })
const submitting = ref(false)

watch(() => props.modelValue, open => {
  if (open) {
    form.oldPassword = ''
    form.newPassword = ''
    form.confirmPassword = ''
  }
})

function close() {
  emit('update:modelValue', false)
}

async function submit() {
  if (!form.oldPassword) return ElMessage.warning('请输入原密码')
  if (form.newPassword.length < 8 || form.newPassword.length > 128) {
    return ElMessage.warning('新密码长度需在 8-128 位之间')
  }
  if (form.newPassword !== form.confirmPassword) {
    return ElMessage.warning('两次输入的新密码不一致')
  }
  submitting.value = true
  try {
    await request('/api/v1/me/password', {
      method: 'PUT',
      body: { oldPassword: form.oldPassword, newPassword: form.newPassword }
    })
    ElMessage.success('密码已修改')
    close()
  } catch (e) {
    ElMessage.error(e.message || '修改密码失败')
  } finally {
    submitting.value = false
  }
}
</script>
