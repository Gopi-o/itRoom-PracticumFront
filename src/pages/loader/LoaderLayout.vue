<script setup lang="ts">
import CabinetFrame from '../../components/cabinet/CabinetFrame.vue';

const items = [
  { to: '/cabinet/loader/profile', label: 'Мой профиль', icon: 'profile' },
  { to: '/cabinet/loader/messages', label: 'Сообщения', icon: 'messages' },
  { to: '/cabinet/loader/services', label: 'Спецтехника', icon: 'fleet' },
  { to: '/cabinet/loader/wallet', label: 'Финансы', icon: 'finance' },
  { to: '/cabinet/loader/settings', label: 'Настройки', icon: 'settings' },
] as const;
</script>

<template>
  <CabinetFrame role="loader" :items="items">
    <RouterView />
  </CabinetFrame>
</template>
