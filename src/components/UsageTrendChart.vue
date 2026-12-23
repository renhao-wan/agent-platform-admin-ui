<template>
  <div ref="wrapEl" class="trend-chart">
    <svg
      class="trend-svg"
      :width="width"
      :height="height"
      :viewBox="`0 0 ${width} ${height}`"
      tabindex="0"
      role="img"
      :aria-label="ariaLabel"
      @pointermove="onPointerMove"
      @pointerleave="hoverIndex = -1"
      @keydown="onKeydown"
      @focus="onFocus"
      @blur="hoverIndex = -1"
    >
      <defs>
        <linearGradient :id="gradientId" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.16" />
          <stop offset="100%" stop-color="var(--accent)" stop-opacity="0" />
        </linearGradient>
      </defs>

      <g v-for="tick in yTicks" :key="tick.value">
        <line
          :x1="padLeft"
          :x2="width - padRight"
          :y1="yAt(tick.value)"
          :y2="yAt(tick.value)"
          class="trend-grid"
          :class="{ baseline: tick.value === 0 }"
        />
        <text :x="padLeft - 8" :y="yAt(tick.value) + 3.5" text-anchor="end" class="trend-tick">
          {{ tick.label }}
        </text>
      </g>

      <template v-if="points.length">
        <path v-if="areaPath" :d="areaPath" :fill="`url(#${gradientId})`" />
        <path :d="linePath" class="trend-line" />
        <template v-if="peak && peak.value > 0">
          <circle :cx="xAt(peak.index)" :cy="yAt(peak.value)" r="4" class="trend-peak-dot" />
          <text
            :x="peakLabelX"
            :y="peakLabelY"
            :text-anchor="peakAnchor"
            class="trend-peak-label"
          >
            {{ formatNumber(peak.value) }}
          </text>
        </template>
      </template>

      <text
        v-for="idx in xLabelIndices"
        :key="idx"
        :x="xAt(idx)"
        :y="height - 6"
        :text-anchor="xAnchor(idx)"
        class="trend-tick"
      >
        {{ shortDate(points[idx].date) }}
      </text>

      <template v-if="hoverPoint">
        <line
          :x1="xAt(hoverIndex)"
          :x2="xAt(hoverIndex)"
          :y1="padTop"
          :y2="height - padBottom"
          class="trend-crosshair"
        />
        <circle
          :cx="xAt(hoverIndex)"
          :cy="yAt(hoverValue)"
          r="4.5"
          class="trend-active-dot"
        />
      </template>

      <rect
        :x="padLeft"
        :y="padTop"
        :width="Math.max(0, plotWidth)"
        :height="Math.max(0, plotHeight)"
        fill="transparent"
      />
    </svg>

    <div v-if="!points.length" class="trend-empty">暂无数据</div>
    <div v-else-if="maxValue === 0 && hoverIndex < 0" class="trend-empty">
      近 {{ points.length }} 天暂无调用
    </div>

    <div v-if="hoverPoint" class="trend-tooltip" :style="tooltipStyle">
      <div class="trend-tooltip-value">
        {{ formatNumber(hoverValue) }}<span>{{ label }}</span>
      </div>
      <div class="trend-tooltip-meta">
        调用 {{ formatNumber(hoverPoint.calls) }} 次 · Tokens {{ formatNumber(hoverPoint.totalTokens) }}
      </div>
      <div class="trend-tooltip-date">{{ hoverPoint.date }}</div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps({
  points: { type: Array, default: () => [] },
  valueKey: { type: String, default: 'totalTokens' },
  label: { type: String, default: '' },
  height: { type: Number, default: 150 }
})

const padLeft = 46
const padRight = 12
const padTop = 24
const padBottom = 24

const wrapEl = ref(null)
const width = ref(640)
const hoverIndex = ref(-1)
const gradientId = `trend-${Math.random().toString(36).slice(2, 9)}`

let observer = null

onMounted(() => {
  if (!wrapEl.value) return
  const measure = w => {
    const next = Math.floor(w)
    if (next > 0) width.value = next
  }
  measure(wrapEl.value.clientWidth || 640)
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(entries => {
      const entry = entries[0]
      if (entry) measure(entry.contentRect.width)
    })
    observer.observe(wrapEl.value)
  }
})

onBeforeUnmount(() => observer?.disconnect())

const plotWidth = computed(() => Math.max(1, width.value - padLeft - padRight))
const plotHeight = computed(() => Math.max(1, props.height - padTop - padBottom))

const values = computed(() => props.points.map(p => Number(p?.[props.valueKey] || 0)))
const maxValue = computed(() => values.value.reduce((highest, value) => Math.max(highest, value), 0))
const niceMax = computed(() => {
  if (maxValue.value <= 0) return 1
  const exp = Math.pow(10, Math.floor(Math.log10(maxValue.value)))
  const fraction = maxValue.value / exp
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10
  return nice * exp
})

const yTicks = computed(() => {
  const top = niceMax.value
  return [0, top / 2, top].map(value => ({ value, label: formatTick(value) }))
})

const xLabelIndices = computed(() => {
  const n = props.points.length
  if (!n) return []
  if (n <= 7) return [...Array(n).keys()]
  const set = new Set()
  for (let k = 0; k < 5; k++) {
    set.add(Math.round((k * (n - 1)) / 4))
  }
  return [...set].sort((a, b) => a - b)
})

const peak = computed(() => {
  let bestIndex = -1
  let bestValue = 0
  values.value.forEach((value, index) => {
    if (value > bestValue) {
      bestValue = value
      bestIndex = index
    }
  })
  return bestIndex >= 0 ? { index: bestIndex, value: bestValue } : null
})

const hoverPoint = computed(() => (hoverIndex.value >= 0 ? props.points[hoverIndex.value] : null))
const hoverValue = computed(() => (hoverIndex.value >= 0 ? values.value[hoverIndex.value] : 0))

const linePath = computed(() => {
  if (!props.points.length) return ''
  return values.value.map((value, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(2)} ${yAt(value).toFixed(2)}`).join(' ')
})

const areaPath = computed(() => {
  if (!props.points.length) return ''
  const bottom = (padTop + plotHeight.value).toFixed(2)
  const firstX = xAt(0).toFixed(2)
  const lastX = xAt(props.points.length - 1).toFixed(2)
  const line = values.value.map((value, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(2)} ${yAt(value).toFixed(2)}`).join(' ')
  return `${line} L ${lastX} ${bottom} L ${firstX} ${bottom} Z`
})

const peakLabelX = computed(() => {
  if (!peak.value) return 0
  const x = xAt(peak.value.index)
  if (peak.value.index === 0) return x + 4
  if (peak.value.index === props.points.length - 1) return x - 4
  return x
})

const peakAnchor = computed(() => {
  if (!peak.value) return 'middle'
  if (peak.value.index === 0) return 'start'
  if (peak.value.index === props.points.length - 1) return 'end'
  return 'middle'
})

const peakLabelY = computed(() => {
  if (!peak.value) return 0
  return Math.max(12, yAt(peak.value.value) - 8)
})

const tooltipStyle = computed(() => {
  if (hoverIndex.value < 0) return {}
  const n = props.points.length
  const xPct = (xAt(hoverIndex.value) / Math.max(1, width.value)) * 100
  if (n > 2 && hoverIndex.value <= 1) return { left: '0%' }
  if (n > 2 && hoverIndex.value >= n - 2) return { right: '0%' }
  return { left: `${xPct}%`, transform: 'translateX(-50%)' }
})

const ariaLabel = computed(() => {
  const total = values.value.reduce((sum, value) => sum + value, 0)
  const suffix = props.points.length
    ? `，共 ${props.points.length} 天，合计 ${formatNumber(total)} ${props.label}，峰值 ${formatNumber(maxValue.value)}`
    : ''
  return `${props.label || '用量'}趋势图${suffix}；使用左右方向键查看每日数值`
})

function xAt(index) {
  const n = props.points.length
  if (n <= 1) return padLeft + plotWidth.value / 2
  return padLeft + (index / (n - 1)) * plotWidth.value
}

function yAt(value) {
  return padTop + plotHeight.value - (value / niceMax.value) * plotHeight.value
}

function xAnchor(index) {
  if (index === 0) return 'start'
  if (index === props.points.length - 1) return 'end'
  return 'middle'
}

function onPointerMove(event) {
  const svg = event.currentTarget
  const rect = svg.getBoundingClientRect()
  const n = props.points.length
  if (!n || rect.width <= 0) return
  const svgX = ((event.clientX - rect.left) / rect.width) * width.value
  const ratio = (svgX - padLeft) / plotWidth.value
  const index = n <= 1 ? 0 : Math.round(ratio * (n - 1))
  hoverIndex.value = Math.max(0, Math.min(n - 1, index))
}

function onFocus() {
  if (!props.points.length) return
  if (hoverIndex.value < 0) hoverIndex.value = props.points.length - 1
}

function onKeydown(event) {
  const n = props.points.length
  if (!n) return
  if (event.key === 'ArrowLeft') {
    hoverIndex.value = hoverIndex.value <= 0 ? 0 : hoverIndex.value - 1
  } else if (event.key === 'ArrowRight') {
    hoverIndex.value = hoverIndex.value < 0 || hoverIndex.value >= n - 1 ? n - 1 : hoverIndex.value + 1
  } else if (event.key === 'Home') {
    hoverIndex.value = 0
  } else if (event.key === 'End') {
    hoverIndex.value = n - 1
  } else if (event.key === 'Escape') {
    hoverIndex.value = -1
    return
  } else {
    return
  }
  event.preventDefault()
}

function shortDate(date) {
  return String(date || '').slice(5)
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString('zh-CN')
}

function formatTick(value) {
  if (value >= 10000) {
    const wan = value / 10000
    return `${Number.isInteger(wan) ? wan : wan.toFixed(1)}万`
  }
  return Number(value || 0).toLocaleString('zh-CN')
}
</script>

<style scoped>
.trend-chart {
  position: relative;
  min-width: 0;
}

.trend-svg {
  display: block;
  width: 100%;
  max-width: 100%;
  overflow: visible;
  touch-action: pan-y;
}

.trend-svg:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  border-radius: 4px;
}

.trend-grid {
  stroke: var(--rule);
  stroke-width: 1;
  shape-rendering: crispEdges;
}

.trend-grid.baseline {
  stroke: var(--border);
}

.trend-tick {
  fill: var(--faint);
  font-family: var(--font);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}

.trend-line {
  fill: none;
  stroke: var(--accent);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.trend-peak-dot,
.trend-active-dot {
  fill: var(--accent);
  stroke: var(--surface);
  stroke-width: 2;
}

.trend-peak-label {
  fill: var(--text);
  font-family: var(--font);
  font-size: 11px;
  font-weight: 600;
}

.trend-crosshair {
  stroke: var(--control);
  stroke-width: 1;
  shape-rendering: crispEdges;
}

.trend-empty {
  position: absolute;
  top: 42%;
  left: 50%;
  transform: translate(-50%, -50%);
  color: var(--faint);
  font-size: 12px;
  pointer-events: none;
  white-space: nowrap;
}

.trend-tooltip {
  position: absolute;
  top: 0;
  z-index: 3;
  min-width: 132px;
  padding: 7px 9px;
  background: var(--primary);
  border-radius: var(--radius-control);
  color: var(--on-primary);
  font-size: 11.5px;
  line-height: 1.45;
  pointer-events: none;
  box-shadow: 0 4px 14px rgba(19, 20, 22, 0.16);
}

.trend-tooltip-value {
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.trend-tooltip-value span {
  margin-left: 4px;
  font-size: 11px;
  font-weight: 400;
  opacity: 0.78;
}

.trend-tooltip-meta {
  margin-top: 1px;
  opacity: 0.82;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.trend-tooltip-date {
  margin-top: 1px;
  opacity: 0.65;
  font-variant-numeric: tabular-nums;
}
</style>
