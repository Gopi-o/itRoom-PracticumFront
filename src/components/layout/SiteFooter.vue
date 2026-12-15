<script setup lang="ts">
import { computed } from 'vue';
import { isAccountRole, roleHome } from '../../account/roles';
import { authStore } from '../../stores/auth';

const role = computed(() => authStore.state.user?.active_role);
const home = computed(() => (isAccountRole(role.value) ? roleHome(role.value) : ''));
</script>

<template>
  <footer id="contacts" class="site-footer">
    <div class="header-container footer-main">
      <div class="footer-brand">
        <RouterLink class="brand brand-footer" to="/">
          <img src="/svgs/favicon.svg" alt="" />
          <span>ЯСТРЕБ</span>
        </RouterLink>
        <p>Грузоперевозки и услуги спецтехники</p>
      </div>

      <nav class="footer-nav" aria-label="Разделы сайта">
        <a href="/#vehicles">Найти спецтехнику</a>
        <a href="/#news">Новости</a>
        <a href="/#reviews">Отзывы</a>
        <a href="/#prices">Цены</a>
        <RouterLink to="/carshare">Заказать</RouterLink>
      </nav>

      <div class="footer-contact">
        <span class="footer-label">Контакты</span>
        <a class="footer-phone" href="tel:776453">77-64-53</a>
        <a href="https://vk.com/gruzyastreb" target="_blank" rel="noreferrer">vk.com/gruzyastreb</a>
        <a href="https://t.me/gruzyastreb" target="_blank" rel="noreferrer">t.me/gruzyastreb</a>
      </div>

      <div class="footer-account">
        <span class="footer-label">Личный кабинет</span>
        <template v-if="home">
          <RouterLink :to="home">Кабинет</RouterLink>
          <RouterLink :to="role === 'customer' ? '/orders' : `${home}/orders`">{{ role === 'customer' ? 'Мои заказы' : 'Заказы' }}</RouterLink>
          <RouterLink v-if="role === 'customer'" to="/carshare">Заказать</RouterLink>
          <RouterLink v-if="role === 'customer'" :to="`${home}/wallet`">Избранное</RouterLink>
          <RouterLink v-else-if="role === 'driver' || role === 'loader'" :to="`${home}/wallet`">Кошелёк</RouterLink>
        </template>
        <RouterLink v-else to="/login">Войти</RouterLink>
      </div>
    </div>
    <div class="header-container footer-bottom">
      <span>© Ястреб, 2026</span>
      <span>Сервис грузоперевозок и спецтехники</span>
    </div>
  </footer>
</template>
