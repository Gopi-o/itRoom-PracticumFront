<script setup lang="ts">
import CabinetFrame from '../../components/cabinet/CabinetFrame.vue';

const items = [
  { to: '/cabinet/customer/profile', label: 'Мой профиль', icon: 'profile' },
  { to: '/cabinet/customer/messages', label: 'Сообщения', icon: 'messages' },
  { to: '/cabinet/customer/fleet', label: 'Спецтехника', icon: 'fleet' },
  { to: '/cabinet/customer/wallet', label: 'Финансы', icon: 'finance' },
  { to: '/cabinet/customer/settings', label: 'Настройки', icon: 'settings' },
] as const;
</script>

<template>
  <CabinetFrame role="customer" :items="items">
    <RouterView />
  </CabinetFrame>
</template>
