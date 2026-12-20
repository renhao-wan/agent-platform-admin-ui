import { reactive, watch } from 'vue'

const STORAGE_PREFIX = 'idt_admin_cols_'

export function useColumnPrefs(storageKey, columns) {
  const lockedKeys = new Set(columns.filter(col => col.locked).map(col => col.key))
  const visible = reactive({})
  for (const col of columns) visible[col.key] = true

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_PREFIX + storageKey) || '[]')
    if (Array.isArray(saved)) {
      for (const key of saved) {
        if (key in visible && !lockedKeys.has(key)) visible[key] = false
      }
    }
  } catch (_) {
    // 存储内容损坏时退回默认全部显示
  }

  watch(visible, value => {
    const hidden = columns
      .filter(col => !col.locked && value[col.key] === false)
      .map(col => col.key)
    try {
      if (hidden.length) localStorage.setItem(STORAGE_PREFIX + storageKey, JSON.stringify(hidden))
      else localStorage.removeItem(STORAGE_PREFIX + storageKey)
    } catch (_) {
      // 无痕模式等写入失败时仅当前页面生效
    }
  }, { deep: true })

  function reset() {
    for (const col of columns) visible[col.key] = true
  }

  return { visible, reset }
}
