<script setup lang="ts">
import CabinetFrame from '../../components/cabinet/CabinetFrame.vue';

const items = [
  { to: '/cabinet/driver', label: 'Смена' },
  { to: '/cabinet/driver/orders', label: 'Заказы' },
  { to: '/cabinet/driver/fleet', label: 'Техника' },
  { to: '/cabinet/driver/wallet', label: 'Кошелёк' },
  { to: '/driver-line', label: 'Карта смены' },
];
</script>

<template>
  <CabinetFrame role="driver" :items="items">
    <RouterView />
  </CabinetFrame>
</template>
