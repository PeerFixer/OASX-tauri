<script setup lang="ts">
import { computed } from "vue";
import { Plus, Pencil, Trash2, Home, PlayCircle, Download } from "lucide-vue-next";
import UiSelect, { type UiSelectOption } from "@/components/ui/UiSelect.vue";
import UiButton from "@/components/ui/UiButton.vue";

export interface InstanceItem {
  name: string;
  label: string;
  subtitle?: string;
  badge?: string;
  isHome?: boolean;
}

const props = defineProps<{
  label: string;
  instances: InstanceItem[];
  current: string;
  addLabel: string;
  renameLabel: string;
  exportLabel?: string;
  deleteLabel: string;
}>();

const emit = defineEmits<{
  select: [name: string];
  add: [];
  rename: [name: string];
  export: [name: string];
  delete: [name: string];
}>();

const options = computed<UiSelectOption[]>(() =>
  props.instances.map((item) => ({
    value: item.name,
    label: item.label,
    subtitle: item.subtitle,
    badge: item.badge,
  }))
);

const isHomeSelected = computed(() => props.current === "Home");
</script>

<template>
  <div class="instance-switcher" :aria-label="label">
    <div class="instance-switcher__select">
      <UiSelect
        :model-value="current"
        :options="options"
        :compact="true"
        @update:model-value="emit('select', $event)"
      >
        <template #prefix>
          <span class="instance-switcher__avatar" aria-hidden="true">
            <Home v-if="isHomeSelected" :size="15" :stroke-width="1.8" />
            <PlayCircle v-else :size="15" :stroke-width="1.8" />
          </span>
        </template>
      </UiSelect>
    </div>

    <div class="instance-switcher__actions">
      <UiButton
        variant="secondary"
        size="icon"
        :title="addLabel"
        :aria-label="addLabel"
        @click="emit('add')"
      >
        <Plus :size="15" :stroke-width="1.8" aria-hidden="true" />
      </UiButton>
      <UiButton
        v-if="!isHomeSelected"
        variant="secondary"
        size="icon"
        :title="renameLabel"
        :aria-label="renameLabel"
        @click="emit('rename', current)"
      >
        <Pencil :size="14" :stroke-width="1.8" aria-hidden="true" />
      </UiButton>
      <UiButton
        v-if="!isHomeSelected"
        variant="secondary"
        size="icon"
        :title="exportLabel || 'Export'"
        :aria-label="exportLabel || 'Export'"
        @click="emit('export', current)"
      >
        <Download :size="14" :stroke-width="1.8" aria-hidden="true" />
      </UiButton>
      <UiButton
        v-if="!isHomeSelected"
        variant="danger"
        size="icon"
        :title="deleteLabel"
        :aria-label="deleteLabel"
        @click="emit('delete', current)"
      >
        <Trash2 :size="14" :stroke-width="1.8" aria-hidden="true" />
      </UiButton>
    </div>
  </div>
</template>

<style scoped>
.instance-switcher {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 8px;
  flex-wrap: nowrap;
}

.instance-switcher__select {
  width: 210px;
  min-width: 160px;
  flex: 1 1 180px;
}

.instance-switcher__avatar {
  display: grid;
  width: 26px;
  height: 26px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 50%;
  color: var(--info);
  background: var(--info-soft);
}

.instance-switcher__actions {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
}
</style>
