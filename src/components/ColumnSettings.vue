<template>
  <el-popover placement="top-start" :width="220" trigger="click" popper-class="col-prefs-popper">
    <template #reference>
      <el-button text class="col-settings-btn" :title="hiddenCount ? `已隐藏 ${hiddenCount} 列` : '设置显示列'">
        <el-icon :size="14"><Setting /></el-icon>
        <span>显示列{{ hiddenCount ? `（已隐藏 ${hiddenCount}）` : '' }}</span>
      </el-button>
    </template>
    <div class="col-prefs">
      <div class="col-prefs-head">
        <span>显示列</span>
        <el-button link type="primary" size="small" :disabled="hiddenCount === 0" @click="emit('reset')">恢复默认</el-button>
      </div>
      <div class="col-prefs-list">
        <el-checkbox
          v-for="col in columns"
          :key="col.key"
          :model-value="visible[col.key]"
          :disabled="col.locked"
          @update:model-value="value => toggle(col, value)"
        >
          {{ col.label }}<span v-if="col.locked" class="col-locked">固定</span>
        </el-checkbox>
      </div>
    </div>
  </el-popover>
</template>

<script setup>
import { computed } from 'vue'
import { Setting } from '@element-plus/icons-vue'

const props = defineProps({
  columns: { type: Array, required: true },
  visible: { type: Object, required: true }
})
const emit = defineEmits(['reset'])

const hiddenCount = computed(() =>
  props.columns.filter(col => !col.locked && props.visible[col.key] === false).length
)

function toggle(col, value) {
  if (col.locked) return
  props.visible[col.key] = value
}
</script>
