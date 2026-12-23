<template>
  <div class="trend-chart">
    <div class="trend-plot">
      <div v-for="(p, i) in points" :key="p.date" class="trend-col">
        <div class="trend-bar-area">
          <div class="trend-bar" :class="[`tone-${tone}`, { zero: valueOf(p) === 0 }]"
               :style="{ height: barHeight(p) }"></div>
          <div class="trend-tip" :class="{ 'edge-left': i === 0, 'edge-right': i === points.length - 1 }">
            <b>{{ formatNumber(valueOf(p)) }}</b> {{ label }}
            <span>{{ p.date }}</span>
          </div>
        </div>
      </div>
      <div v-if="points.length && max === 0" class="trend-empty">近 {{ points.length }} 天暂无调用</div>
    </div>
    <div class="trend-axis" :style="{ '--cols': points.length || 1 }">
      <span v-for="(p, i) in points" :key="p.date">{{ showLabel(i) ? p.date.slice(5) : '' }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  points: { type: Array, default: () => [] },
  valueKey: { type: String, default: 'totalTokens' },
  label: { type: String, default: '' },
  tone: { type: String, default: 'accent' }
})

const values = computed(() => props.points.map(p => Number(p?.[props.valueKey] || 0)))
const max = computed(() => values.value.reduce((highest, value) => Math.max(highest, value), 0))
const labelStep = computed(() => {
  const n = props.points.length
  if (n <= 7) return 1
  if (n <= 14) return 3
  return Math.ceil(n / 5)
})

function valueOf(point) {
  return Number(point?.[props.valueKey] || 0)
}

function barHeight(point) {
  const value = valueOf(point)
  if (value <= 0 || max.value <= 0) return '0%'
  return `${Math.max(5, Math.round((value / max.value) * 100))}%`
}

function showLabel(index) {
  return index % labelStep.value === 0
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString('zh-CN')
}
</script>

<style scoped>
.trend-chart {
  padding-top: 36px;
}

.trend-plot {
  position: relative;
  display: flex;
  align-items: stretch;
  gap: 3px;
  height: 78px;
  border-bottom: 1px solid var(--rule);
  background: repeating-linear-gradient(
    to top,
    transparent 0,
    transparent calc(50% - 1px),
    var(--rule) 50%,
    transparent calc(50% + 1px)
  );
}

.trend-bar-area {
  position: relative;
  display: flex;
  align-items: flex-end;
  height: 100%;
}

.trend-bar {
  width: 100%;
  min-height: 2px;
  border-radius: 3px 3px 0 0;
  transition: height 0.2s ease, filter 0.15s ease, background-color 0.15s ease;
}

.trend-bar.tone-accent {
  background: var(--accent);
}

.trend-bar.tone-positive {
  background: var(--positive);
}

.trend-bar.zero {
  background: var(--control);
  opacity: 0.55;
}

.trend-col {
  flex: 1 1 0;
  min-width: 0;
}

.trend-col:hover .trend-bar:not(.zero) {
  filter: brightness(1.12);
}

.trend-tip {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 6px);
  z-index: 2;
  padding: 4px 7px;
  background: var(--primary);
  border-radius: var(--radius-control);
  color: var(--on-primary);
  font-size: 11px;
  line-height: 1.5;
  white-space: nowrap;
  text-align: center;
  opacity: 0;
  pointer-events: none;
  transform: translate(-50%, 2px);
  transition: opacity 0.15s ease, transform 0.15s ease;
}

.trend-tip b {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.trend-tip span {
  display: block;
  opacity: 0.75;
  font-variant-numeric: tabular-nums;
}

.trend-tip.edge-left {
  left: 0;
  transform: translate(0, 2px);
}

.trend-tip.edge-right {
  right: 0;
  left: auto;
  transform: translate(0, 2px);
}

.trend-col:hover .trend-tip {
  opacity: 1;
  transform: translate(-50%, 0);
}

.trend-col:hover .trend-tip.edge-left,
.trend-col:hover .trend-tip.edge-right {
  transform: translate(0, 0);
}

.trend-empty {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: var(--faint);
  font-size: 12px;
  pointer-events: none;
}

.trend-axis {
  display: grid;
  grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
  gap: 3px;
  margin-top: 5px;
}

.trend-axis span {
  overflow: visible;
  color: var(--faint);
  font-size: 10.5px;
  line-height: 1.2;
  text-align: center;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
</style>
