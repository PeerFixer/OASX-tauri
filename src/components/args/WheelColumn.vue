<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";

export interface WheelOption {
  value: number;
  label: string;
}

const ITEM_HEIGHT = 36;

const props = defineProps<{
  modelValue: number;
  options: WheelOption[];
  dataCol?: string;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: number];
}>();

const scrollerRef = ref<HTMLElement | null>(null);
let internalScroll = false;
let scrollEndTimer: ReturnType<typeof setTimeout> | null = null;

const selectedIndex = computed(() => {
  const idx = props.options.findIndex((o) => o.value === props.modelValue);
  return idx >= 0 ? idx : 0;
});

function scrollToIndex(idx: number, smooth: boolean): void {
  const el = scrollerRef.value;
  if (!el) return;
  const targetTop = idx * ITEM_HEIGHT;
  if (Math.abs(el.scrollTop - targetTop) < 1) return;
  if (smooth && typeof el.scrollTo === "function") {
    el.scrollTo({ top: targetTop, behavior: "smooth" });
  } else {
    el.scrollTop = targetTop;
  }
}

function handleScroll(): void {
  const el = scrollerRef.value;
  if (!el) return;
  const idx = Math.min(
    props.options.length - 1,
    Math.max(0, Math.round(el.scrollTop / ITEM_HEIGHT))
  );
  const opt = props.options[idx];
  if (opt && opt.value !== props.modelValue) {
    internalScroll = true;
    emit("update:modelValue", opt.value);
  }
  if (scrollEndTimer) clearTimeout(scrollEndTimer);
  scrollEndTimer = setTimeout(() => {
    internalScroll = false;
  }, 120);
}

function selectOption(idx: number): void {
  const opt = props.options[idx];
  if (!opt) return;
  if (opt.value !== props.modelValue) {
    emit("update:modelValue", opt.value);
  }
  scrollToIndex(idx, true);
}

function itemDistanceClass(idx: number): string {
  const dist = Math.abs(idx - selectedIndex.value);
  if (dist === 0) return "tp-wheel__item--center";
  if (dist === 1) return "tp-wheel__item--near";
  return "tp-wheel__item--far";
}

watch(
  () => props.modelValue,
  () => {
    if (internalScroll) return;
    scrollToIndex(selectedIndex.value, true);
  }
);

onMounted(() => {
  scrollToIndex(selectedIndex.value, false);
});

onUnmounted(() => {
  if (scrollEndTimer) {
    clearTimeout(scrollEndTimer);
    scrollEndTimer = null;
  }
});
</script>

<template>
  <div
    ref="scrollerRef"
    class="tp-wheel__col"
    :data-col="dataCol"
    @scroll.passive="handleScroll"
  >
    <div class="tp-wheel__spacer" aria-hidden="true" />
    <button
      v-for="(opt, idx) in options"
      :key="opt.value"
      type="button"
      class="tp-wheel__item"
      :class="itemDistanceClass(idx)"
      :aria-selected="opt.value === modelValue"
      @click="selectOption(idx)"
    >
      {{ opt.label }}
    </button>
    <div class="tp-wheel__spacer" aria-hidden="true" />
  </div>
</template>
