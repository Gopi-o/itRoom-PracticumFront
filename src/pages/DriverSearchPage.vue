<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import MapPicker from '../components/MapPicker.vue';
import { apiPost, ApiError, getTransportTypes } from '../services/api.ts';
import type { Order, TransportType } from '../types/api.ts';
import type { RoutePoints } from '../types/map.ts';

interface OrderResponse {
  order: Order;
}

const route = useRoute();
const router = useRouter();
const transports = ref<TransportType[]>([]);
const points = ref<RoutePoints>({ from: null, to: null });
const routeFrom = ref(typeof route.query.from === 'string' ? route.query.from : '');
const routeTo = ref(typeof route.query.to === 'string' ? route.query.to : '');
const transportId = ref(typeof route.query.transport_id === 'string' ? route.query.transport_id : '');
const fleetId = typeof route.query.fleet === 'string' ? route.query.fleet : '';
const fleetPlate = typeof route.query.plate === 'string' ? route.query.plate : '';
const fleetModel = typeof route.query.model === 'string' ? route.query.model : '';
const fleetLat = Number(route.query.lat);
const fleetLon = Number(route.query.lon);
const cargoName = ref('');
const cargoType = ref<'consolidated' | 'non_consolidated'>('consolidated');
const singleLocation = ref(false);
const catalogError = ref('');
const errorMessage = ref('');
const geolocationError = ref('');
const isLoading = ref(true);
const isSubmitting = ref(false);

async function loadTransports(): Promise<void> {
  isLoading.value = true;
  catalogError.value = '';
  try {
    transports.value = await getTransportTypes();
    const wantedName = typeof route.query.transport_name === 'string' ? route.query.transport_name : '';
    if (!transportId.value && wantedName) {
      const match = transports.value.find((item) => item.name === wantedName);
      if (match) transportId.value = String(match.id);
    }
    if (fleetPlate && !routeFrom.value) {
      routeFrom.value = `Ижевск, техника ${fleetPlate}`;
    }
    if (Number.isFinite(fleetLat) && Number.isFinite(fleetLon)) {
      points.value = {
        ...points.value,
        from: { lat: fleetLat, lng: fleetLon },
      };
    }
  } catch (error) {
    catalogError.value = error instanceof Error ? error.message : 'Не удалось загрузить каталог техники.';
  } finally {
    isLoading.value = false;
  }
}

function useCurrentLocation(): void {
  geolocationError.value = '';
  if (!navigator.geolocation) {
    geolocationError.value = 'Браузер не поддерживает определение местоположения.';
    return;
  }

  navigator.geolocation.getCurrentPosition(
    (position) => {
      points.value = {
        ...points.value,
        from: {
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
        },
      };
    },
    (error) => {
      geolocationError.value = error.message || 'Не удалось получить местоположение. Разрешите доступ или выберите точку на карте.';
    },
    { enableHighAccuracy: true, timeout: 10000 },
  );
}

function validate(): string | null {
  if (!transportId.value) return 'Выберите тип спецтехники.';
  if (!routeFrom.value.trim() || (!singleLocation.value && !routeTo.value.trim())) {
    return 'Укажите адрес отправления и доставки.';
  }
  if (!points.value.from) return 'Отметьте точку отправления на карте или используйте геолокацию.';
  if (!singleLocation.value && !points.value.to) return 'Отметьте точку доставки на карте.';
  return null;
}

async function submitOrder(): Promise<void> {
  errorMessage.value = validate() || '';
  if (errorMessage.value) return;

  const origin = points.value.from!;
  const destination = singleLocation.value ? origin : points.value.to!;
  isSubmitting.value = true;
  try {
    const response = await apiPost<OrderResponse>('/orders', {
      cargo_name: cargoName.value.trim(),
      mode_transport_id: Number(transportId.value),
      cargo_type: cargoType.value,
      single_location: singleLocation.value,
      route_from: routeFrom.value.trim(),
      route_to: singleLocation.value ? routeFrom.value.trim() : routeTo.value.trim(),
      route_from_lat: origin.lat,
      route_from_lng: origin.lng,
      route_to_lat: destination.lat,
      route_to_lng: destination.lng,
      ...(fleetId ? { fleet_unit_id: Number(fleetId) } : {}),
    });

    await router.push({ name: 'orders', query: { created: String(response.order.id) } });
  } catch (error) {
    errorMessage.value = error instanceof ApiError
      ? error.message
      : 'Не удалось отправить заказ. Проверьте подключение и повторите попытку.';
  } finally {
    isSubmitting.value = false;
  }
}

onMounted(loadTransports);
</script>

<template>
  <section class="workspace-page section-wrap">
    <div class="workspace-heading">
      <div>
        <p class="eyebrow eyebrow-dark">Заказ перевозки</p>
        <h1>Найти водителя</h1>
        <p>Заявка уходит водителям на линии. Можно открыть несколько заказов на разную технику.</p>
      </div>
      <RouterLink class="button button-outline" to="/orders">Мои заказы</RouterLink>
    </div>

    <div class="workspace-grid">
      <form class="workspace-card order-form" @submit.prevent="submitOrder">
        <p v-if="fleetPlate" class="success-banner">
          Выбрана техника с карты: {{ fleetModel }} · {{ fleetPlate }}. Укажите, что везти и куда подать.
        </p>
        <div class="form-section-heading">
          <h2>Параметры заказа</h2>
          <span>Поля с * обязательны</span>
        </div>
        <div class="form-grid">
          <label class="form-field form-grid-wide">
            <span>Что перевозим? *</span>
            <input v-model="cargoName" required maxlength="255" placeholder="Например, мебель или стройматериалы" />
          </label>
          <label class="form-field">
            <span>Спецтехника *</span>
            <select v-model="transportId" required :disabled="isLoading || !transports.length">
              <option value="" disabled>{{ isLoading ? 'Загрузка каталога…' : 'Выберите тип техники' }}</option>
              <option v-for="transport in transports" :key="transport.id" :value="String(transport.id)">
                {{ transport.name }}
              </option>
            </select>
          </label>
          <label class="form-field">
            <span>Тип груза</span>
            <select v-model="cargoType">
              <option value="consolidated">Сборный</option>
              <option value="non_consolidated">Отдельная машина (+ доплата по тарифу)</option>
            </select>
          </label>
          <label class="form-field form-grid-wide">
            <span>Адрес отправления *</span>
            <input v-model="routeFrom" required maxlength="255" placeholder="Город, улица, дом" />
          </label>
          <label v-if="!singleLocation" class="form-field form-grid-wide">
            <span>Адрес доставки *</span>
            <input v-model="routeTo" required maxlength="255" placeholder="Город, улица, дом" />
          </label>
        </div>
        <label class="checkbox-row">
          <input v-model="singleLocation" type="checkbox" />
          <span>Работы в одной точке</span>
        </label>
        <button class="location-button" type="button" @click="useCurrentLocation">◎ Определить точку отправления</button>
        <p v-if="geolocationError" class="form-error" role="alert">{{ geolocationError }}</p>
        <p v-if="catalogError" class="form-error" role="alert">
          {{ catalogError }} <button class="inline-button" type="button" @click="loadTransports">Повторить</button>
        </p>
        <p v-if="errorMessage" class="form-error" role="alert">{{ errorMessage }}</p>
        <button class="button button-yellow workspace-submit" type="submit" :disabled="isSubmitting || !transports.length">
          {{ isSubmitting ? 'Отправляем заказ…' : 'Найти исполнителя' }}
          <span aria-hidden="true">→</span>
        </button>
      </form>

      <aside class="workspace-card map-card">
        <div class="form-section-heading">
          <h2>Маршрут</h2>
          <span>Выберите точки на карте</span>
        </div>
        <MapPicker v-model="points" />
        <div class="api-capability-note">
          <strong>Точки на карте Ижевска</strong>
          <p>Сначала «А — отправление», потом «Б — доставка». Карта открыта на Ижевске. Заказ с интерактивной техники удобнее оформлять на странице «Техника».</p>
        </div>
      </aside>
    </div>
  </section>
</template>
