import { ref } from 'vue'

const STORAGE_KEY = 'idt_admin_theme'
const media = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-color-scheme: dark)')
  : null

function readStored() {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value === 'light' || value === 'dark' ? value : ''
  } catch (_) {
    return ''
  }
}

export const theme = ref('light')

function apply(value) {
  const root = document.documentElement
  root.classList.toggle('dark', value === 'dark')
  root.dataset.theme = value
  root.style.colorScheme = value
}

export function initTheme() {
  const stored = readStored()
  theme.value = stored || (media && media.matches ? 'dark' : 'light')
  apply(theme.value)
  if (media) {
    media.addEventListener('change', event => {
      if (readStored()) return
      theme.value = event.matches ? 'dark' : 'light'
      apply(theme.value)
    })
  }
}

export function toggleTheme() {
  theme.value = theme.value === 'dark' ? 'light' : 'dark'
  try {
    localStorage.setItem(STORAGE_KEY, theme.value)
  } catch (_) {
    // 无痕模式等写入失败时仅当前会话生效
  }
  apply(theme.value)
}
