<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { isAccountRole, roleHome } from '../../account/roles';
import { authStore } from '../../stores/auth';

const region = ref('Москва и область');
const isMenuOpen = ref(false);
const logoutError = ref('');
const router = useRouter();
const isSignedIn = computed(() => authStore.state.token);
const accountName = computed(() => authStore.state.user?.name || 'Профиль');
const activeRole = computed(() => authStore.state.user?.active_role);
const cabinetLink = computed(() => (isAccountRole(activeRole.value) ? roleHome(activeRole.value) : '/profile'));

async function signOut(): Promise<void> {
  logoutError.value = '';
  try {
    await authStore.logout();
  } catch (error) {
    logoutError.value = error instanceof Error ? error.message : 'Не удалось завершить сеанс на сервере.';
  }
  await router.replace('/');
}
</script>

<template>
  <header class="site-header">
    <div class="topline">
      <div class="header-container topline-inner">
        <a class="phone-link" href="tel:776453">77-64-53</a>
        <span class="topline-label">Мы на связи</span>
        <a href="https://vk.com/gruzyastreb" target="_blank" rel="noreferrer">ВКонтакте</a>
        <a href="https://t.me/gruzyastreb" target="_blank" rel="noreferrer">Telegram</a>
        <label class="region-picker">
          <span>Ваш регион</span>
          <select v-model="region" aria-label="Выберите регион">
            <option>Москва и область</option>
            <option>Санкт-Петербург</option>
            <option>Казань</option>
            <option>Екатеринбург</option>
            <option>Другой регион</option>
          </select>
        </label>
      </div>
    </div>

    <div class="header-container nav-row">
      <RouterLink class="brand" to="/" aria-label="Ястреб — главная страница">
        <img src="/svgs/favicon.svg" alt="" />
        <span>ЯСТРЕБ</span>
      </RouterLink>

      <button
        class="menu-toggle"
        type="button"
        :aria-expanded="isMenuOpen"
        aria-label="Открыть меню"
        @click="isMenuOpen = !isMenuOpen"
      >
        <span></span><span></span><span></span>
      </button>

      <nav class="main-nav" :class="{ 'is-open': isMenuOpen }" aria-label="Основная навигация">
        <a href="/#vehicles" @click="isMenuOpen = false">Спецтехника</a>
        <a href="/#news" @click="isMenuOpen = false">Новости</a>
        <a href="/#reviews" @click="isMenuOpen = false">Отзывы</a>
        <a href="/#prices" @click="isMenuOpen = false">Цены</a>
        <RouterLink v-if="!isSignedIn || activeRole === 'customer'" to="/carshare" @click="isMenuOpen = false">Заказать</RouterLink>
        <RouterLink v-if="isSignedIn && activeRole === 'driver'" to="/driver-line" @click="isMenuOpen = false">Смена</RouterLink>
        <RouterLink v-if="isSignedIn" :to="cabinetLink" @click="isMenuOpen = false">Кабинет</RouterLink>
        <RouterLink v-if="isSignedIn && activeRole !== 'admin'" to="/orders" @click="isMenuOpen = false">Мои заказы</RouterLink>
      </nav>

      <div class="header-actions">
        <template v-if="isSignedIn">
          <RouterLink class="button button-outline account-link" :to="cabinetLink">{{ accountName }}</RouterLink>
          <button class="button button-yellow" type="button" @click="signOut">Выйти</button>
        </template>
        <template v-else>
          <RouterLink class="button button-outline" to="/login">Войти</RouterLink>
          <RouterLink class="button button-yellow" to="/register">Регистрация</RouterLink>
        </template>
      </div>
    </div>
    <p v-if="logoutError" class="header-error" role="alert">{{ logoutError }}</p>
  </header>
</template>
