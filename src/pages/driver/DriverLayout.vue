<script setup lang="ts">
import CabinetFrame from '../../components/cabinet/CabinetFrame.vue';

const items = [
  { to: '/cabinet/driver/profile', label: 'Мой профиль', icon: 'profile' },
  { to: '/cabinet/driver/messages', label: 'Сообщения', icon: 'messages' },
  { to: '/cabinet/driver/fleet', label: 'Спецтехника', icon: 'fleet' },
  { to: '/cabinet/driver/wallet', label: 'Финансы', icon: 'finance' },
  { to: '/cabinet/driver/settings', label: 'Настройки', icon: 'settings' },
] as const;
</script>

<template>
  <CabinetFrame role="driver" :items="items">
    <RouterView />
  </CabinetFrame>
</template>
