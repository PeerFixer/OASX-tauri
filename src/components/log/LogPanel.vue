<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useVirtualizer } from "@tanstack/vue-virtual";
import { ArrowDownToLine, Copy, Trash2, WrapText, Search, X } from "lucide-vue-next";
import UiCard from "@/components/ui/UiCard.vue";
import UiButton from "@/components/ui/UiButton.vue";
import type { LogBuffer } from "@/services/log-buffer";
import { t } from "@/i18n";

const props = withDefaults(
  defineProps<{
    buffer: LogBuffer;
    title: string;
    step?: string;
    minHeight?: string;
    embedded?: boolean;
  }>(),
  {
    minHeight: "520px",
    embedded: false,
  }
);

const emit = defineEmits<{
  copied: [];
}>();

const scrollRef = ref<HTMLElement | null>(null);
const filterQuery = ref("");
const wordWrap = ref(true);

const rawLines = computed(() => props.buffer.lines.value);
const lines = computed(() => {
  const q = filterQuery.value.trim().toLowerCase();
  if (!q) return rawLines.value;
  return rawLines.value.filter((line) => line.toLowerCase().includes(q));
});
const autoScroll = computed(() => props.buffer.autoScroll.value);

const virtualizer = useVirtualizer(
  computed(() => ({
    count: lines.value.length,
    getScrollElement: () => scrollRef.value,
    estimateSize: () => 24,
    overscan: 16,
  }))
);

const virtualItems = computed(() => virtualizer.value.getVirtualItems());
const totalSize = computed(() => virtualizer.value.getTotalSize());

interface LogSegment {
  text: string;
  cls?: string;
}

const LOG_TOKEN_RE =
  /(\d{2}:\d{2}:\d{2}\.\d{3}|\b(?:INFO|WARNING|ERROR|CRITICAL|True|False|None)\b|═{2,}|─{2,})/g;

function tokenizeLine(line: string): LogSegment[] {
  const segments: LogSegment[] = [];
  let lastIndex = 0;
  LOG_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = LOG_TOKEN_RE.exec(line)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: line.slice(lastIndex, match.index) });
    }
    const token = match[0];
    let cls = "log-tok";
    if (token === "INFO") cls = "log-tok--info";
    else if (token === "WARNING") cls = "log-tok--warn";
    else if (token === "ERROR" || token === "CRITICAL" || token === "False") {
      cls = "log-tok--error";
    } else if (token === "True" || token.startsWith("═") || token.startsWith("─")) {
      cls = "log-tok--accent";
    } else if (token === "None") {
      cls = "log-tok--none";
    } else {
      cls = "log-tok--time";
    }
    segments.push({ text: token, cls });
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    segments.push({ text: line.slice(lastIndex) });
  }
  return segments;
}

function scrollToBottom(): void {
  const el = scrollRef.value;
  if (!el) return;
  el.scrollTop = el.scrollHeight;
}

function handleScroll(): void {
  const el = scrollRef.value;
  if (!el) return;
  props.buffer.savedScrollTop.value = el.scrollTop;
  const distanceFromBottom = el.scrollHeight - el.clientHeight - el.scrollTop;
  const atBottom = distanceFromBottom <= 80;
  if (atBottom && !props.buffer.autoScroll.value) {
    props.buffer.setAutoScroll(true);
  } else if (!atBottom && props.buffer.autoScroll.value) {
    props.buffer.setAutoScroll(false);
  }
}

function toggleAutoScroll(): void {
  const next = !props.buffer.autoScroll.value;
  props.buffer.setAutoScroll(next);
  if (next) {
    void nextTick(scrollToBottom);
  }
}

async function copyAll(): Promise<void> {
  const text = filterQuery.value.trim()
    ? lines.value.join("\n")
    : props.buffer.getAllText();
  try {
    await navigator.clipboard.writeText(text);
    emit("copied");
  } catch {
    // Fallback copy via temporary textarea
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    emit("copied");
  }
}

function clearLogs(): void {
  props.buffer.clear();
}

watch(
  () => lines.value.length,
  async () => {
    if (props.buffer.autoScroll.value) {
      await nextTick();
      scrollToBottom();
    }
  }
);

watch(
  () => props.buffer,
  async (buf) => {
    await nextTick();
    const el = scrollRef.value;
    if (!el) return;
    if (buf.autoScroll.value) {
      scrollToBottom();
    } else {
      el.scrollTop = buf.savedScrollTop.value;
    }
  }
);

onMounted(async () => {
  await nextTick();
  const el = scrollRef.value;
  if (!el) return;
  if (props.buffer.autoScroll.value) {
    scrollToBottom();
  } else {
    el.scrollTop = props.buffer.savedScrollTop.value;
  }
});

onUnmounted(() => {
  if (scrollRef.value) {
    props.buffer.savedScrollTop.value = scrollRef.value.scrollTop;
  }
});
</script>

<template>
  <component
    :is="embedded ? 'div' : UiCard"
    v-bind="embedded ? { class: 'log-embedded' } : { step, title, class: 'log-card' }"
  >
    <template v-if="!embedded" #head-extra>
      <div class="log-toolbar">
        <span class="log-count tabular-nums">{{ lines.length }}</span>
        <UiButton
          :variant="wordWrap ? 'primary' : 'secondary'"
          size="icon"
          :title="t('Word Wrap')"
          :aria-label="t('Word Wrap')"
          :aria-pressed="wordWrap"
          @click="wordWrap = !wordWrap"
        >
          <WrapText :size="15" :stroke-width="1.8" aria-hidden="true" />
        </UiButton>
        <UiButton
          :variant="autoScroll ? 'primary' : 'secondary'"
          size="sm"
          :title="t('Auto Scroll')"
          :aria-pressed="autoScroll"
          @click="toggleAutoScroll"
        >
          <ArrowDownToLine :size="15" :stroke-width="1.8" aria-hidden="true" />
          <span>{{ t("Auto Scroll") }}</span>
        </UiButton>
        <UiButton
          variant="secondary"
          size="icon"
          :title="t('Copy')"
          :aria-label="t('Copy')"
          @click="copyAll"
        >
          <Copy :size="16" :stroke-width="1.8" aria-hidden="true" />
        </UiButton>
        <UiButton
          variant="secondary"
          size="icon"
          :title="t('Clear')"
          :aria-label="t('Clear')"
          @click="clearLogs"
        >
          <Trash2 :size="16" :stroke-width="1.8" aria-hidden="true" />
        </UiButton>
        <slot name="head-extra" />
      </div>
    </template>

    <div class="log-subbar">
      <div class="log-search">
        <Search :size="14" :stroke-width="1.8" class="log-search__icon" aria-hidden="true" />
        <input
          v-model="filterQuery"
          class="log-search__input"
          type="text"
          :placeholder="t('Filter logs')"
        />
        <button
          v-if="filterQuery"
          type="button"
          class="log-search__clear"
          aria-label="Clear"
          @click="filterQuery = ''"
        >
          <X :size="13" :stroke-width="2" />
        </button>
      </div>
      <div v-if="embedded" class="log-toolbar">
        <span class="log-count tabular-nums">{{ lines.length }}</span>
        <UiButton
          :variant="wordWrap ? 'primary' : 'secondary'"
          size="icon"
          :title="t('Word Wrap')"
          :aria-label="t('Word Wrap')"
          :aria-pressed="wordWrap"
          @click="wordWrap = !wordWrap"
        >
          <WrapText :size="15" :stroke-width="1.8" aria-hidden="true" />
        </UiButton>
        <UiButton
          :variant="autoScroll ? 'primary' : 'secondary'"
          size="sm"
          :title="t('Auto Scroll')"
          :aria-pressed="autoScroll"
          @click="toggleAutoScroll"
        >
          <ArrowDownToLine :size="15" :stroke-width="1.8" aria-hidden="true" />
          <span>{{ t("Auto Scroll") }}</span>
        </UiButton>
        <UiButton
          variant="secondary"
          size="icon"
          :title="t('Copy')"
          :aria-label="t('Copy')"
          @click="copyAll"
        >
          <Copy :size="16" :stroke-width="1.8" aria-hidden="true" />
        </UiButton>
        <UiButton
          variant="secondary"
          size="icon"
          :title="t('Clear')"
          :aria-label="t('Clear')"
          @click="clearLogs"
        >
          <Trash2 :size="16" :stroke-width="1.8" aria-hidden="true" />
        </UiButton>
        <slot name="head-extra" />
      </div>
    </div>

    <div
      ref="scrollRef"
      class="log-viewport"
      :class="{ 'log-viewport--wrap': wordWrap }"
      :style="{ minHeight }"
      role="log"
      aria-live="off"
      @scroll="handleScroll"
    >
      <div v-if="lines.length === 0" class="log-empty">
        {{ t("No logs yet") }}
      </div>
      <div v-else-if="wordWrap" class="log-wrap-list">
        <div
          v-for="(line, idx) in lines"
          :key="idx"
          class="log-line-wrap"
        >
          <template v-for="(seg, sIdx) in tokenizeLine(line)" :key="sIdx">
            <span v-if="seg.cls" :class="seg.cls">{{ seg.text }}</span>
            <template v-else>{{ seg.text }}</template>
          </template>
        </div>
      </div>
      <div
        v-else
        class="log-virtual-inner"
        :style="{ height: `${totalSize}px` }"
      >
        <div
          v-for="row in virtualItems"
          :key="String(row.key)"
          class="log-line"
          :style="{
            transform: `translateY(${row.start}px)`,
          }"
        >
          <template v-for="(seg, sIdx) in tokenizeLine(lines[row.index] ?? '')" :key="sIdx">
            <span v-if="seg.cls" :class="seg.cls">{{ seg.text }}</span>
            <template v-else>{{ seg.text }}</template>
          </template>
        </div>
      </div>
    </div>
  </component>
</template>

<style scoped>
.log-card,
.log-embedded {
  display: flex;
  flex-direction: column;
}

.log-subbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.log-search {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1 1 180px;
  max-width: 320px;
}

.log-search__icon {
  position: absolute;
  left: 10px;
  color: var(--text-tertiary);
  pointer-events: none;
}

.log-search__input {
  width: 100%;
  height: 32px;
  padding: 0 26px 0 30px;
  border: 1px solid var(--border);
  border-radius: var(--radius-btn);
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
}

.log-search__input::placeholder {
  color: var(--text-tertiary);
}

.log-search__clear {
  position: absolute;
  right: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--text-tertiary);
  cursor: pointer;
}

.log-search__clear:hover {
  color: var(--text);
  background: var(--surface-control);
}

.log-wrap-list {
  display: flex;
  flex-direction: column;
}

.log-line-wrap {
  white-space: pre-wrap;
  word-break: break-word;
  font-variant-numeric: tabular-nums;
}

.log-viewport--wrap {
  overflow-x: hidden;
}

.log-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.log-count {
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background: var(--surface-control);
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 600;
}

.log-viewport {
  height: 560px;
  max-height: 68vh;
  overflow-y: auto;
  overflow-x: auto;
  padding: 14px 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius-control);
  background: var(--surface-soft);
  font-family: var(--font-mono);
  font-size: 13px;
  line-height: 24px;
  color: var(--text);
}

.log-virtual-inner {
  position: relative;
  width: 100%;
}

.log-empty {
  height: 100%;
  min-height: 200px;
  display: grid;
  place-items: center;
  color: var(--text-tertiary);
  font-family: var(--font-ui);
  font-size: 14px;
}

.log-line {
  position: absolute;
  top: 0;
  left: 0;
  min-width: 100%;
  height: 24px;
  white-space: pre;
  font-variant-numeric: tabular-nums;
}

.log-tok--info {
  color: var(--log-info);
  font-weight: 600;
}

.log-tok--warn {
  color: var(--log-warning);
  font-weight: 600;
}

.log-tok--error {
  color: var(--log-error);
  font-weight: 600;
}

.log-tok--time {
  color: var(--log-timestamp);
  font-variant-numeric: tabular-nums;
}

.log-tok--accent {
  color: var(--log-true);
  font-weight: 600;
}

.log-tok--none {
  color: var(--log-none);
  font-weight: 600;
}
</style>
