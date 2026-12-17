<script setup lang="ts">
import { computed } from 'vue';
import CabinetIdentity from '../components/cabinet/CabinetIdentity.vue';
import { isAccountRole, roleHome, roleLabels } from '../account/roles';
import { authStore } from '../stores/auth';

const user = computed(() => authStore.state.user);
const activeRoleLabel = computed(() => {
  const role = user.value?.active_role;
  return isAccountRole(role) ? roleLabels[role] : 'Не указана';
});
const availableRoles = computed(() => (user.value?.roles || [])
  .map(({ name }) => isAccountRole(name) ? roleLabels[name] : name)
  .join(', ') || 'Не указаны');
const profileEditPath = computed(() => {
  const role = user.value?.active_role;
  return role === 'customer' || role === 'driver' || role === 'loader'
    ? `${roleHome(role)}/profile?edit=1`
    : '/profile?edit=1';
});
</script>

<template>
  <section class="cabinet-settings">
    <div class="workspace-heading">
      <div>
        <p class="eyebrow eyebrow-dark">Личный кабинет</p>
        <h1>Настройки аккаунта</h1>
        <p>Информация об аккаунте и доступных режимах работы.</p>
      </div>
    </div>

    <CabinetIdentity />

    <div class="settings-grid">
      <article class="settings-card">
        <span class="settings-card-icon" aria-hidden="true">@</span>
        <div>
          <h2>Личные данные</h2>
          <p>{{ user?.phone || 'Номер телефона не указан' }}</p>
        </div>
        <RouterLink class="inline-button" :to="profileEditPath">Изменить</RouterLink>
      </article>

      <article class="settings-card">
        <span class="settings-card-icon" aria-hidden="true">↔</span>
        <div>
          <h2>Роли аккаунта</h2>
          <p>Активная роль: {{ activeRoleLabel }}</p>
          <p>Доступные роли: {{ availableRoles }}</p>
        </div>
      </article>
    </div>
  </section>
</template>
