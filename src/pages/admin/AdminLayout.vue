<script setup lang="ts">
import CabinetFrame from '../../components/cabinet/CabinetFrame.vue';

const items = [
  { to: '/cabinet/admin', label: 'Сводка', icon: 'profile' },
  { to: '/cabinet/admin/orders', label: 'Техника', icon: 'fleet' },
  { to: '/cabinet/admin/materials', label: 'Материалы', icon: 'settings' },
] as const;
</script>

<template>
  <CabinetFrame role="admin" :items="items">
    <RouterView />
  </CabinetFrame>
</template>
