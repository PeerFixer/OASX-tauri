<script setup lang="ts">
import { onMounted } from "vue";
import LoginView from "@/views/LoginView.vue";
import ServerView from "@/views/ServerView.vue";
import MainWorkbench from "@/views/MainWorkbench.vue";
import UiToastHost from "@/components/ui/UiToastHost.vue";
import { useAppStore } from "@/stores/app";
import { useNavStore } from "@/stores/nav";

const appStore = useAppStore();
const navStore = useNavStore();

onMounted(async () => {
  const autoConnected = await appStore.bootstrap();
  if (autoConnected) {
    await navStore.initWorkbench();
  }
});
</script>

<template>
  <LoginView v-if="appStore.topView === 'login'" />
  <ServerView v-else-if="appStore.topView === 'server'" />
  <MainWorkbench v-else />

  <UiToastHost
    :items="appStore.toasts"
    @dismiss="appStore.dismissToast($event)"
  />
</template>
