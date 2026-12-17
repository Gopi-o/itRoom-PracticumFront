<script setup lang="ts">
import { computed } from 'vue';
import { authStore } from '../../stores/auth';

const online = computed(() => Boolean(authStore.state.user?.driver_state?.is_online));
const vehicles = computed(() => authStore.state.user?.vehicles?.length || 0);
</script>

<template>
  <section>
    <div class="workspace-heading">
      <div>
        <h2>Смена</h2>
        <p>На линии видны заказы региона, заработок дня и комиссия сервиса. Комиссия считается от выполненных заказов за сутки.</p>
      </div>
      <RouterLink class="button button-yellow" to="/driver-line">{{ online ? 'Смена открыта' : 'Выйти на линию' }}</RouterLink>
    </div>

    <div class="cabinet-metrics">
      <article class="workspace-card">
        <span>Заработок сегодня</span>
        <strong>— ₽</strong>
        <small>Статистика пока не подключена</small>
      </article>
      <article class="workspace-card">
        <span>Время на смене</span>
        <strong>—</strong>
        <small>{{ online ? 'Смена открыта' : 'Смена не начата' }}</small>
      </article>
      <article class="workspace-card">
        <span>Заказов сегодня</span>
        <strong>—</strong>
        <small>Счётчик появится с API статистики</small>
      </article>
    </div>

    <p class="cabinet-copy">Техника в профиле: {{ authStore.state.user ? vehicles : '—' }}. Базовая комиссия — 15%.</p>

    <section class="workspace-card cabinet-block">
      <h2>Комиссия за день</h2>
      <ul class="cabinet-rules">
        <li>До 10 заказов и до 15 000 ₽ — 15%.</li>
        <li>10 заказов или больше 15 000 ₽ — 13%.</li>
        <li>15 заказов или больше 20 000 ₽ — 11%.</li>
        <li>20 заказов или больше 25 000 ₽ — 9%.</li>
      </ul>
      <p class="cabinet-copy">Процент дня сервер применит к оплаченным заказам и отразит в кошельке.</p>
    </section>
  </section>
</template>
