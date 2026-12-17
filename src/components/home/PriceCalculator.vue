<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { getPriceLists } from '../../services/api';
import type { PriceList } from '../../types/api';

const prices = ref<PriceList[]>([]);
const isLoadingPrices = ref(true);
const priceError = ref('');

function rubles(value: string | number | null): string | null {
  if (value === null) return null;
  const amount = Number(value);
  if (!Number.isFinite(amount)) return null;
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(amount);
}

function tariffSummary(price: PriceList): string {
  const parts = [
    price.landing_price !== null ? `подача ${rubles(price.landing_price)} ₽` : null,
    price.price_per_km !== null ? `${rubles(price.price_per_km)} ₽/км` : null,
    price.price_per_minute !== null ? `${rubles(price.price_per_minute)} ₽/мин` : null,
    price.minimal_price !== null ? `минимум ${rubles(price.minimal_price)} ₽` : null,
  ].filter((part): part is string => part !== null);
  return parts.length ? parts.join(' · ') : 'Стоимость по тарифу';
}

function transportLabel(price: PriceList): string {
  if (price.mode_transport?.name) return price.mode_transport.name;
  const categories: Record<string, string> = {
    loaders: 'Грузчики',
    'van_1.5t': 'Газель',
    van_5t: '5-тонник',
    evacuator: 'Эвакуатор',
    manipulator: 'Манипулятор / автовышка',
    pickup: 'Пикап',
    tractor: 'Трактор',
  };
  return categories[price.category] || 'Услуга';
}

async function loadPrices(): Promise<void> {
  isLoadingPrices.value = true;
  priceError.value = '';
  try {
    prices.value = (await getPriceLists()).filter((price) => price.is_active !== false);
  } catch (error) {
    priceError.value = error instanceof Error ? error.message : 'Не удалось загрузить прайс-лист.';
  } finally {
    isLoadingPrices.value = false;
  }
}

onMounted(loadPrices);
</script>

<template>
  <section id="prices" class="price-section">
    <div class="section-wrap price-layout">
      <div class="price-intro">
        <p class="eyebrow">Понятно до начала поездки</p>
        <h2>Калькулятор стоимости</h2>
        <p>Цены ниже. Сам заказ оформляется на одной карте.</p>
        <RouterLink class="button button-outline" to="/carshare">Заказать на карте <span>→</span></RouterLink>
      </div>

      <div class="calculator-card calculator-preview">
        <div class="calculator-heading">
          <div>
            <span class="calculator-label">Ястреб · перевозки</span>
            <h3>Рассчитать стоимость</h3>
          </div>
          <img src="/svgs/truck.svg" alt="" />
        </div>
        <div class="calculator-fields">
          <label class="form-field"><span>Откуда</span><input disabled placeholder="Адрес отправления" /></label>
          <label class="form-field"><span>Куда</span><input disabled placeholder="Адрес доставки" /></label>
          <label class="form-field"><span>Тип транспорта</span><select disabled><option>Выберите спецтехнику</option></select></label>
          <label class="form-field"><span>Дата и время</span><input disabled placeholder="Выберите время" /></label>
        </div>
        <RouterLink class="button button-yellow calculator-submit" to="/carshare">
          Рассчитать на карте <span>→</span>
        </RouterLink>
        <div class="tariff-preview" aria-live="polite">
          <p class="tariff-heading">Базовые тарифы</p>
          <p v-if="isLoadingPrices" class="tariff-state">Загружаем цены…</p>
          <p v-else-if="priceError" class="tariff-state tariff-error" role="alert">
            {{ priceError }}
            <button type="button" @click="loadPrices">Повторить</button>
          </p>
          <p v-else-if="!prices.length" class="tariff-state">Актуальные тарифы пока не опубликованы.</p>
          <ul v-else>
            <li v-for="price in prices.slice(0, 4)" :key="price.id">
              <span>
                <strong>{{ price.name }}</strong>
                <small>{{ transportLabel(price) }}</small>
              </span>
              <span class="tariff-values">{{ tariffSummary(price) }}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </section>
</template>
