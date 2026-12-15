<script setup lang="ts">
import CabinetFrame from '../../components/cabinet/CabinetFrame.vue';

const items = [
  { to: '/carshare', label: 'Заказать' },
  { to: '/orders', label: 'Мои заказы' },
  { to: '/cabinet/customer', label: 'Обзор' },
  { to: '/cabinet/customer/wallet', label: 'Избранное' },
];
</script>

<template>
  <CabinetFrame role="customer" :items="items">
    <RouterView />
  </CabinetFrame>
</template>
