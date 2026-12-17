<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { apiGet, ApiError } from '../../services/api';
import { authStore } from '../../stores/auth';
import type { Order } from '../../types/api';

const orders = ref<Order[]>([]);
const archiveCount = ref<number | null>(null);
const errorMessage = ref('');
const loading = ref(false);

const activeCount = computed(() => orders.value.length);

async function load(): Promise<void> {
  if (!authStore.state.token) return;
  loading.value = true;
  errorMessage.value = '';
  try {
    const [current, archive] = await Promise.all([
      apiGet<{ data: Order[] }>('/orders'),
      apiGet<{ data: Order[] }>('/orders/archive'),
    ]);
    orders.value = current.data || [];
    archiveCount.value = archive.data?.length ?? 0;
  } catch (error) {
    errorMessage.value = error instanceof ApiError ? error.message : 'Не удалось загрузить заказы.';
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void load();
});
</script>

<template>
  <section>
    <div class="workspace-heading">
      <div>
        <h2>Перевозки</h2>
        <p>Заявка, выбор исполнителя и оплата собраны в этом кабинете. Новый заказ не мешает уже открытым.</p>
      </div>
      <RouterLink class="button button-yellow" to="/carshare">Заказать на карте</RouterLink>
      <RouterLink class="text-link" to="/cabinet/customer/favorites">Избранные водители</RouterLink>
    </div>

    <div class="cabinet-metrics">
      <article class="workspace-card">
        <span>Текущие</span>
        <strong>{{ authStore.state.token ? (loading ? '…' : activeCount) : '—' }}</strong>
      </article>
      <article class="workspace-card">
        <span>Архив</span>
        <strong>{{ archiveCount === null ? '—' : archiveCount }}</strong>
      </article>
      <article class="workspace-card">
        <span>Скидка</span>
        <strong>10%</strong>
        <small>каждый 5-й заказ месяца от 1 000 ₽</small>
      </article>
    </div>

    <p v-if="!authStore.state.token" class="cabinet-copy">
      После входа здесь появятся ваши заявки. Регистрация заказчика открывает этот кабинет.
    </p>
    <p v-if="errorMessage" class="form-error" role="alert">{{ errorMessage }}</p>

    <section class="workspace-card cabinet-block">
      <h2>Как проходит заказ</h2>
      <ol class="cabinet-steps">
        <li>Указываете маршрут и технику. Заявка получает статус «Поиск».</li>
        <li>Водитель предлагает цену и время. Вы принимаете предложение или ищете другой вариант.</li>
        <li>Выполненный и оплаченный заказ уходит в архив.</li>
      </ol>
      <RouterLink class="text-link" to="/orders">Мои заказы</RouterLink>
    </section>
  </section>
</template>
