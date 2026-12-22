import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'

/**
 * 服务端分页列表：筛选条件变化防抖后回到第 1 页重查；翻页/改每页条数立即重查；
 * 当前页为空但总数不为 0（如撤销/删除最后一条）时自动回退到最后一页。
 */
export function useServerList(fetcher, initialFilters = {}, options = {}) {
  const rows = ref([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(options.pageSize || 10)
  const loading = ref(false)
  const error = ref('')
  const filters = reactive({ ...initialFilters })
  const mapRow = options.mapRow || (row => row)
  const delay = options.delay ?? 220
  let seq = 0
  let timer = null

  const hasFilters = computed(() => Object.values(filters)
    .some(value => value !== '' && value !== null && value !== undefined))

  async function load() {
    clearTimeout(timer)
    const current = ++seq
    loading.value = true
    error.value = ''
    try {
      const data = await fetcher({ page: page.value, size: pageSize.value, ...filters })
      if (current !== seq) return
      rows.value = (data?.items || []).map(mapRow)
      total.value = Number(data?.total || 0)
      if (!rows.value.length && total.value > 0 && page.value > 1) {
        const target = Math.max(1, Math.ceil(total.value / pageSize.value))
        // 目标页与当前页相同则按空态结束，避免 total 与数据不一致时无限递归请求
        if (target !== page.value) {
          page.value = target
          await load()
        }
      }
    } catch (e) {
      if (current !== seq) return
      error.value = e.message || options.errorMessage || '加载失败'
    } finally {
      if (current === seq) loading.value = false
    }
  }

  function schedule(delayMs = delay) {
    clearTimeout(timer)
    timer = setTimeout(load, delayMs)
  }

  function changePage(value) {
    if (value === page.value) return
    page.value = value
    load()
  }

  function changePageSize(value) {
    if (value === pageSize.value) return
    pageSize.value = value
    page.value = 1
    load()
  }

  watch(filters, () => {
    page.value = 1
    schedule()
  }, { deep: true })

  onBeforeUnmount(() => clearTimeout(timer))

  return {
    rows, total, page, pageSize, loading, error, filters, hasFilters,
    load, schedule, changePage, changePageSize
  }
}
