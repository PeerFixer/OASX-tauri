<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RefreshCw, UserPlus, AlertCircle } from "lucide-vue-next";
import UiButton from "@/components/ui/UiButton.vue";
import { oasApi } from "@/services/oas-api";
import { t } from "@/i18n";
import {
  computeScrollInventoryPoints,
  formatScrollAccountLabel,
  type ScrollAccount,
  type ScrollInfo,
} from "@/types/workbench";

const props = defineProps<{
  scriptName: string;
}>();

const info = ref<ScrollInfo | null>(null);
const loading = ref(false);
const querying = ref(false);
const editingAccounts = ref(false);
const errorMessage = ref("");

// Cache per script so switching configs keeps previous query state
const cacheByScript = new Map<string, ScrollInfo>();
let requestSeq = 0;

const busy = computed(() => querying.value || editingAccounts.value);

const selectedAccount = computed<ScrollAccount | null>(() => {
  if (!info.value) return null;
  return (
    info.value.accounts.find((a) => a.id === info.value!.selectedAccountId) ??
    null
  );
});

const canQuery = computed(() => Boolean(selectedAccount.value?.available));

const result = computed(() => info.value?.result ?? null);

const inventoryPoints = computed(() => computeScrollInventoryPoints(result.value));

function formatTime(raw: string): string {
  if (!raw) return "";
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(dt.getMonth() + 1)}-${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}:${pad(dt.getSeconds())}`;
}

function formatShortTime(raw: string): string {
  if (!raw) return "";
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(dt.getMonth() + 1)}-${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

function formatScore(val: number | null): string {
  return val === null ? "—" : val.toLocaleString();
}

async function loadInfo(): Promise<void> {
  const name = props.scriptName.trim();
  if (!name) return;
  const seq = ++requestSeq;
  info.value = cacheByScript.get(name) ?? null;
  errorMessage.value = "";
  loading.value = true;
  try {
    const res = await oasApi.getScrollInfo(name);
    if (seq !== requestSeq) return;
    if (!res.ok || !res.data) {
      errorMessage.value = res.error ?? t("Network Error");
      return;
    }
    cacheByScript.set(name, res.data);
    info.value = res.data;
  } finally {
    if (seq === requestSeq) {
      loading.value = false;
    }
  }
}

async function importAccounts(): Promise<void> {
  const name = props.scriptName.trim();
  if (!name || busy.value) return;
  const seq = ++requestSeq;
  editingAccounts.value = true;
  errorMessage.value = "";
  try {
    const res = await oasApi.importScrollAccounts(name);
    if (seq !== requestSeq) return;
    if (!res.ok || !res.data) {
      errorMessage.value = res.error ?? t("Network Error");
      return;
    }
    cacheByScript.set(name, res.data);
    info.value = res.data;
  } finally {
    if (seq === requestSeq) {
      editingAccounts.value = false;
    }
  }
}

async function selectAccount(accountId: string): Promise<void> {
  const name = props.scriptName.trim();
  if (!name || !accountId || busy.value) return;
  const seq = ++requestSeq;
  editingAccounts.value = true;
  errorMessage.value = "";
  try {
    const res = await oasApi.selectScrollAccount(name, accountId);
    if (seq !== requestSeq) return;
    if (!res.ok || !res.data) {
      errorMessage.value = res.error ?? t("Network Error");
      return;
    }
    cacheByScript.set(name, res.data);
    info.value = res.data;
  } finally {
    if (seq === requestSeq) {
      editingAccounts.value = false;
    }
  }
}

async function query(): Promise<void> {
  const name = props.scriptName.trim();
  if (!name || !canQuery.value || busy.value) return;
  const seq = ++requestSeq;
  querying.value = true;
  errorMessage.value = "";
  try {
    const res = await oasApi.queryScrolls(name);
    if (seq !== requestSeq) return;
    if (!res.ok || !res.data) {
      // Keep last successful result on failure
      errorMessage.value = res.error ?? t("Network Error");
      return;
    }
    cacheByScript.set(name, res.data);
    info.value = res.data;
  } finally {
    if (seq === requestSeq) {
      querying.value = false;
    }
  }
}

watch(
  () => props.scriptName,
  () => {
    void loadInfo();
  },
  { immediate: true }
);
</script>

<template>
  <div class="scrolls-panel">
    <!-- Toolbar -->
    <div class="scrolls-toolbar">
      <div class="scrolls-account-wrap">
        <select
          class="scrolls-select"
          :value="info?.selectedAccountId ?? ''"
          :disabled="busy || !info || info.accounts.length === 0"
          @change="selectAccount(($event.target as HTMLSelectElement).value)"
        >
          <option v-if="!info || info.accounts.length === 0" value="">
            {{ t("Scrolls Read First") }}
          </option>
          <option
            v-for="acc in info?.accounts ?? []"
            :key="acc.id"
            :value="acc.id"
          >
            {{ formatScrollAccountLabel(acc) }}{{ acc.available ? "" : ` (${t("Scrolls Account Unavailable")})` }}
          </option>
        </select>

        <UiButton
          variant="secondary"
          size="sm"
          :loading="editingAccounts"
          :disabled="busy"
          :title="t('Scrolls Import Hint')"
          @click="importAccounts"
        >
          <UserPlus :size="14" :stroke-width="1.8" />
          <span>{{ t("Scrolls Import Accounts") }}</span>
        </UiButton>
      </div>

      <UiButton
        variant="primary"
        size="sm"
        :loading="querying"
        :disabled="busy || !canQuery"
        @click="query"
      >
        <RefreshCw :size="14" :stroke-width="1.8" />
        <span>{{ querying ? t("Scrolls Querying") : t("Scrolls Query") }}</span>
      </UiButton>
    </div>

    <div v-if="errorMessage" class="scrolls-banner scrolls-banner--error">
      <AlertCircle :size="16" :stroke-width="1.8" />
      <span>{{ errorMessage }}</span>
    </div>

    <div v-if="info?.message" class="scrolls-banner">
      <span>{{ info.message }}</span>
    </div>

    <div v-if="!result && !loading" class="scrolls-empty">
      {{ t("Scrolls Empty") }}
    </div>

    <template v-else-if="result">
      <!-- Meta strip -->
      <div class="scrolls-meta tabular-nums">
        <span v-if="result.issue !== null">
          {{ t("Scrolls Issue").replace("{issue}", String(result.issue)) }}
        </span>
        <span>
          {{ result.roleName }} · {{ t("Scrolls Server") }} {{ result.serverId }}
        </span>
        <span>
          {{ result.source === "game_memory" ? t("Scrolls Memory") : t("Scrolls Independent") }}
          {{ formatTime(result.queriedAt) }}
        </span>
      </div>

      <!-- Fragment Inventory -->
      <div class="scrolls-inventory">
        <div class="scrolls-inventory__head">
          <span class="scrolls-inventory__title">{{ t("Scrolls Inventory") }}</span>
          <span class="scrolls-inventory__total tabular-nums">
            {{ t("Scrolls Inventory Points") }}:
            {{ inventoryPoints === null ? "—" : inventoryPoints.toLocaleString() }}
          </span>
        </div>
        <div class="scrolls-inventory__row">
          <div
            v-for="frag in [
              { key: 'small', label: t('Scrolls Small'), icon: '/icons/scroll_fragment_small.png' },
              { key: 'medium', label: t('Scrolls Medium'), icon: '/icons/scroll_fragment_medium.png' },
              { key: 'large', label: t('Scrolls Large'), icon: '/icons/scroll_fragment_large.png' },
            ]"
            :key="frag.key"
            class="scrolls-frag"
            :title="result.inventory ? frag.label : t('Scrolls Inventory Unavailable')"
          >
            <img :src="frag.icon" :alt="frag.label" class="scrolls-frag__icon" />
            <span class="scrolls-frag__label">{{ frag.label }}</span>
            <span class="scrolls-frag__count tabular-nums">
              {{
                result.inventory && result.inventory[frag.key] !== undefined
                  ? result.inventory[frag.key]!.toLocaleString()
                  : "—"
              }}
            </span>
          </div>
        </div>
      </div>

      <!-- 6 Scroll Progress Cards -->
      <div class="scrolls-grid">
        <div
          v-for="scroll in result.scrolls"
          :key="scroll.ordinal"
          class="scroll-card"
        >
          <div class="scroll-card__head">
            <span class="scroll-card__title">
              {{ t("Scrolls Volume") }} {{ scroll.ordinal }}
            </span>
            <span class="scroll-card__pct tabular-nums">
              {{ scroll.percent.toFixed(2) }}%
            </span>
          </div>

          <div class="scroll-card__track">
            <div
              class="scroll-card__fill"
              :style="{ width: `${Math.max(0, Math.min(100, scroll.percent))}%` }"
            />
          </div>

          <div class="scroll-card__ranks tabular-nums">
            <div class="scroll-rank">
              <span class="scroll-rank__label">{{ t("Scrolls Rank 20") }}</span>
              <span class="scroll-rank__val">{{ formatScore(scroll.rank20) }}</span>
            </div>
            <div class="scroll-rank">
              <span class="scroll-rank__label">{{ t("Scrolls Rank 100") }}</span>
              <span class="scroll-rank__val">{{ formatScore(scroll.rank100) }}</span>
            </div>
          </div>

          <div
            v-if="
              (scroll.rankSource === 'cache' || scroll.rankSource === 'game_cache') &&
              scroll.rankQueriedAt
            "
            class="scroll-card__cached tabular-nums"
            :title="scroll.rankQueriedAt"
          >
            {{ t("Scrolls Rank Captured") }} · {{ formatShortTime(scroll.rankQueriedAt) }}
          </div>
        </div>
      </div>

      <div
        v-for="(warn, idx) in result.warnings"
        :key="idx"
        class="scrolls-banner"
      >
        {{ warn }}
      </div>
    </template>
  </div>
</template>

<style scoped>
.scrolls-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.scrolls-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.scrolls-account-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.scrolls-select {
  height: 34px;
  min-width: 190px;
  max-width: 260px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-btn);
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
}

.scrolls-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 12px;
  border-radius: var(--radius-control);
  border: 1px solid var(--border);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 12.5px;
}

.scrolls-banner--error {
  border-color: rgb(196 91 85 / 30%);
  background: var(--danger-soft);
  color: var(--danger);
}

.scrolls-empty {
  padding: 40px 16px;
  text-align: center;
  color: var(--text-secondary);
  font-size: 13.5px;
  border: 1px dashed var(--border);
  border-radius: var(--radius-control);
  background: var(--surface-soft);
}

.scrolls-meta {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  color: var(--text-secondary);
  font-size: 12.5px;
}

.scrolls-inventory {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-control);
  background: var(--surface-soft);
}

.scrolls-inventory__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
}

.scrolls-inventory__title {
  font-weight: 650;
  color: var(--text);
}

.scrolls-inventory__total {
  font-weight: 700;
  color: var(--info);
}

.scrolls-inventory__row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.scrolls-frag {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: var(--radius-sm);
  background: var(--surface);
  border: 1px solid var(--border-subtle);
}

.scrolls-frag__icon {
  width: 22px;
  height: 22px;
  object-fit: contain;
}

.scrolls-frag__label {
  color: var(--text-secondary);
  font-size: 12.5px;
}

.scrolls-frag__count {
  margin-left: auto;
  font-weight: 700;
  font-size: 13.5px;
  color: var(--text);
}

.scrolls-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 640px) {
  .scrolls-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.scroll-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 13px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-control);
  background: var(--surface-soft);
}

.scroll-card__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}

.scroll-card__title {
  font-size: 14px;
  font-weight: 650;
  color: var(--text);
}

.scroll-card__pct {
  font-size: 17px;
  font-weight: 700;
  color: var(--info);
}

.scroll-card__track {
  height: 6px;
  border-radius: var(--radius-pill);
  background: var(--surface-control);
  overflow: hidden;
}

.scroll-card__fill {
  height: 100%;
  border-radius: var(--radius-pill);
  background: var(--accent);
}

.scroll-card__ranks {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.scroll-rank {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.scroll-rank__label {
  color: var(--text-tertiary);
  font-size: 11.5px;
}

.scroll-rank__val {
  color: var(--text);
  font-size: 14px;
  font-weight: 700;
}

.scroll-card__cached {
  color: var(--text-tertiary);
  font-size: 11.5px;
}
</style>
