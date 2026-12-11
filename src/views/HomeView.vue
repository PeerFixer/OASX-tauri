<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import MarkdownIt from "markdown-it";
import DOMPurify from "dompurify";
import UiCard from "@/components/ui/UiCard.vue";
import UiEmptyState from "@/components/ui/UiEmptyState.vue";
import { oasApi } from "@/services/oas-api";
import { openExternalUrl } from "@/services/tauri-bridge";
import { t } from "@/i18n";

const md = new MarkdownIt({
  html: true,
  linkify: true,
  breaks: true,
});

const rawMarkdown = ref("");
const loading = ref(true);

const sanitizedHtml = computed(() => {
  if (!rawMarkdown.value) return "";
  return DOMPurify.sanitize(md.render(rawMarkdown.value));
});

function handleMarkdownClick(event: MouseEvent): void {
  const target = event.target as HTMLElement | null;
  const anchor = target?.closest("a");
  if (!anchor) return;
  const href = anchor.getAttribute("href");
  if (href && /^https?:\/\//i.test(href)) {
    event.preventDefault();
    void openExternalUrl(href);
  }
}

onMounted(async () => {
  loading.value = true;
  try {
    rawMarkdown.value = await oasApi.getGithubReadme();
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <UiCard step="README" :title="t('Home')" :hint="t('Project Statement')">
    <UiEmptyState
      v-if="loading"
      mode="loading"
      :title="t('Loading README...')"
    />
    <article
      v-else
      class="oas-markdown"
      @click="handleMarkdownClick"
      v-html="sanitizedHtml"
    />
  </UiCard>
</template>
