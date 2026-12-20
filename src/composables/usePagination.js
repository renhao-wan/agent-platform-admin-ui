import { computed, ref, watch } from 'vue'

export function usePagination(source, options = {}) {
  const page = ref(1)
  const pageSize = ref(options.pageSize || 10)
  const total = computed(() => (source.value || []).length)
  const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))
  const pageRows = computed(() => {
    const list = source.value || []
    const start = (page.value - 1) * pageSize.value
    return list.slice(start, start + pageSize.value)
  })

  watch(pageSize, () => {
    page.value = 1
  })

  watch(total, () => {
    if (page.value > pageCount.value) page.value = pageCount.value
  })

  if (options.resetKey) {
    watch(options.resetKey, () => {
      page.value = 1
    })
  }

  return { page, pageSize, total, pageCount, pageRows }
}
