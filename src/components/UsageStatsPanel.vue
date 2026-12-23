<template>
  <section class="usage-panel" :class="{ 'is-loading': loading }">
    <div class="usage-panel-head">
      <div>
        <div class="usage-panel-title">{{ title }}</div>
        <div class="hint">{{ subtitle }}</div>
      </div>
      <div class="usage-panel-controls">
        <div class="seg-control" role="group" aria-label="时间范围">
          <button
            v-for="option in ranges"
            :key="option"
            type="button"
            :class="{ active: option === range }"
            :aria-pressed="option === range"
            @click="$emit('update:range', option)"
          >
            {{ option }} 天
          </button>
        </div>
        <div class="seg-control" role="group" aria-label="统计指标">
          <button
            type="button"
            :class="{ active: metric === 'calls' }"
            :aria-pressed="metric === 'calls'"
            @click="$emit('update:metric', 'calls')"
          >
            调用次数
          </button>
          <button
            type="button"
            :class="{ active: metric === 'tokens' }"
            :aria-pressed="metric === 'tokens'"
            @click="$emit('update:metric', 'tokens')"
          >
            Tokens
          </button>
        </div>
        <button type="button" class="usage-table-toggle" :aria-expanded="showTable" @click="showTable = !showTable">
          {{ showTable ? '收起数据' : '数据表' }}
        </button>
      </div>
    </div>

    <div class="usage-panel-body">
      <div class="usage-hero">
        <div class="usage-hero-label">{{ config.label }}（近 {{ range }} 天）</div>
        <div class="usage-hero-value">{{ formatNumber(selectedTotal) }}</div>
        <div class="usage-hero-sub">{{ heroSub }}</div>
        <div class="usage-hero-totals">
          调用 {{ formatNumber(totals.calls) }} 次 · Tokens {{ formatNumber(totals.tokens) }}
        </div>
      </div>
      <UsageTrendChart
        :points="points"
        :value-key="config.valueKey"
        :label="config.label"
        :height="150"
      />
    </div>

    <div v-if="showTable" class="usage-data-table">
      <table>
        <thead>
          <tr>
            <th>日期</th>
            <th>调用次数</th>
            <th>输入 tokens</th>
            <th>输出 tokens</th>
            <th>合计 tokens</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in reversedPoints" :key="row.date">
            <td>{{ row.date }}</td>
            <td>{{ formatNumber(row.calls) }}</td>
            <td>{{ formatNumber(row.promptTokens) }}</td>
            <td>{{ formatNumber(row.completionTokens) }}</td>
            <td>{{ formatNumber(row.totalTokens) }}</td>
          </tr>
          <tr v-if="!points.length">
            <td colspan="5" class="usage-data-empty">暂无数据</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import UsageTrendChart from './UsageTrendChart.vue'

const props = defineProps({
  title: { type: String, default: '调用量' },
  subtitle: { type: String, default: '' },
  points: { type: Array, default: () => [] },
  range: { type: Number, default: 14 },
  ranges: { type: Array, default: () => [7, 14, 30] },
  metric: { type: String, default: 'calls' },
  loading: { type: Boolean, default: false }
})

defineEmits(['update:range', 'update:metric'])

const showTable = ref(false)

const config = computed(() => (
  props.metric === 'tokens'
    ? { valueKey: 'totalTokens', label: 'Tokens 消耗', unit: 'tokens' }
    : { valueKey: 'calls', label: '调用次数', unit: '次' }
))

const totals = computed(() => props.points.reduce((acc, point) => ({
  calls: acc.calls + Number(point.calls || 0),
  tokens: acc.tokens + Number(point.totalTokens || 0)
}), { calls: 0, tokens: 0 }))

const selectedTotal = computed(() => (props.metric === 'tokens' ? totals.value.tokens : totals.value.calls))

const peak = computed(() => {
  let peakValue = 0
  let peakDate = ''
  for (const point of props.points) {
    const value = Number(point[config.value.valueKey] || 0)
    if (value > peakValue) {
      peakValue = value
      peakDate = point.date
    }
  }
  return { value: peakValue, date: peakDate }
})

const heroSub = computed(() => {
  if (peak.value.value <= 0) return '所选时间范围内暂无调用'
  const days = Math.max(1, props.range)
  const average = selectedTotal.value / days
  const averageText = props.metric === 'tokens'
    ? formatNumber(Math.round(average))
    : average < 10 ? average.toFixed(1) : formatNumber(Math.round(average))
  const peakDate = peak.value.date ? peak.value.date.slice(5) : ''
  return `日均 ${averageText} ${config.value.unit} · 峰值 ${formatNumber(peak.value.value)}（${peakDate}）`
})

const reversedPoints = computed(() => [...props.points].reverse())

function formatNumber(value) {
  return Number(value || 0).toLocaleString('zh-CN')
}
</script>
