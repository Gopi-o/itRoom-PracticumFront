<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import SiteFooter from '../../components/layout/SiteFooter.vue';
import SiteHeader from '../../components/layout/SiteHeader.vue';

const route = useRoute();
const isFocusedPage = computed(() =>
  route.path === '/login' || route.path === '/register' || route.path.startsWith('/cabinet'));
</script>

<template>
  <div class="site-shell">
    <SiteHeader v-if="!isFocusedPage" />
    <main>
      <RouterView />
    </main>
    <SiteFooter v-if="!isFocusedPage" />
  </div>
</template>
