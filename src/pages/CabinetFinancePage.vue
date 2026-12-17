<script setup lang="ts">
import { computed, ref } from 'vue';
import { authStore } from '../stores/auth';

const showInfo = ref(false);
const hasPaymentAccount = computed(() => authStore.state.user?.active_role !== 'customer');
</script>

<template>
  <section class="cabinet-finance" aria-label="Финансы">
    <div :class="['finance-actions', { 'finance-actions--customer': !hasPaymentAccount }]">
      <button class="finance-add-card" type="button" @click="showInfo = true">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 9h18M7 15h4" />
        </svg>
        <span>Добавить карту</span>
        <strong aria-hidden="true">＋</strong>
      </button>

      <div v-if="hasPaymentAccount" class="finance-card-preview" aria-label="Платёжная карта не подключена">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 9h18M7 15h4" />
        </svg>
        <span>Карта</span>
        <strong>— ₽</strong>
      </div>
    </div>

    <div v-if="hasPaymentAccount" class="finance-history-placeholder" aria-hidden="true"></div>
    <p class="sr-only">Баланс и история операций пока недоступны: платёжный API не подключён.</p>

    <div v-if="showInfo" class="cabinet-modal-backdrop" @click.self="showInfo = false">
      <section class="cabinet-modal" role="dialog" aria-modal="true" aria-labelledby="finance-modal-title">
        <button class="cabinet-modal-close" type="button" aria-label="Закрыть" @click="showInfo = false">×</button>
        <span class="cabinet-modal-mark" aria-hidden="true">₽</span>
        <p class="eyebrow eyebrow-dark">Финансы</p>
        <h2 id="finance-modal-title">Подключение карты</h2>
        <p>Платёжный API пока не подключён. Мы не запрашиваем и не сохраняем данные банковской карты.</p>
        <button class="button button-yellow" type="button" @click="showInfo = false">Понятно</button>
      </section>
    </div>
  </section>
</template>
