<script setup lang="ts">
import { computed } from 'vue';
import { mediaUrl } from '../../services/api';
import { authStore } from '../../stores/auth';

const user = computed(() => authStore.state.user);
const fullName = computed(() => {
  const account = user.value;
  return account
    ? [account.surname, account.name, account.patronymic].filter(Boolean).join(' ')
    : 'Профиль';
});
const avatarUrl = computed(() => mediaUrl(user.value?.avatar));
</script>

<template>
  <div class="cabinet-profile-identity">
    <span class="cabinet-profile-identity-avatar">
      <img v-if="avatarUrl" :src="avatarUrl" alt="" />
    </span>
    <strong>{{ fullName }}</strong>
  </div>
</template>
