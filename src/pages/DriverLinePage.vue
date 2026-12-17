<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import CarshareMap from '../components/carshare/CarshareMap.vue';
import { fleet } from '../carshare/remoteFleet.ts';
import { apiGet, apiPost, apiPut, ApiError } from '../services/api.ts';
import type { Order } from '../types/api.ts';
import { authStore } from '../stores/auth.ts';
import type { Vehicle } from '../types/api.ts';

const vehicles = computed<Vehicle[]>(() => authStore.state.user?.vehicles || []);
const isOnline = ref(Boolean(authStore.state.user?.driver_state?.is_online));
const selectedVehicleId = ref('');
const currentPoint = ref<{ latitude: number; longitude: number } | null>(null);
const mapRef = ref<InstanceType<typeof CarshareMap> | null>(null);
const selectedId = ref<string | null>(null);
const revision = ref(0);
const visibleIds = computed(() => {
  revision.value;
  return fleet.cars().map((car) => car.id);
});
const openOrders = ref<Order[]>([]);
const errorMessage = ref('');
const locationMessage = ref('');
const tripNote = ref('');
const isUpdating = ref(false);
const routeCoords = ref<number[][] | null>(null);
const driving = ref(false);
let watchId: number | null = null;
let lastGpsUpdate = 0;
let driveTimer = 0;
let driveIndex = 0;

const searchingOrders = computed(() => openOrders.value.filter((order) => order.status === 'searching'));
const trip = computed(() => openOrders.value.find((order) => order.status === 'assigned' || order.status === 'in_progress') || null);
const tripOrigin = computed(() => pointOf(trip.value, 'from'));
const tripDestination = computed(() => pointOf(trip.value, 'to'));

const pointLabel = computed(() => currentPoint.value
  ? `${currentPoint.value.latitude.toFixed(5)}, ${currentPoint.value.longitude.toFixed(5)}`
  : 'Местоположение ещё не передано');

async function reportCoordinates(latitude: number, longitude: number, quiet = false): Promise<void> {
  try {
    await apiPost('/driver/update-gps', { latitude, longitude });
    currentPoint.value = { latitude, longitude };
    if (!quiet) locationMessage.value = 'Местоположение обновлено.';
    errorMessage.value = '';
  } catch (error) {
    errorMessage.value = error instanceof ApiError ? error.message : 'Не удалось обновить местоположение.';
  }
}

function pointOf(order: Order | null, end: 'from' | 'to'): { lat: number; lon: number } | null {
  if (!order) return null;
  const lat = Number(end === 'from' ? order.route_from_lat : order.route_to_lat);
  const lon = Number(end === 'from' ? order.route_from_lng : order.route_to_lng);
  return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
}

function stopDrive(): void {
  window.clearInterval(driveTimer);
  driveTimer = 0;
  driving.value = false;
}

async function roadBetween(points: Array<{ lat: number; lon: number }>): Promise<number[][]> {
  const straight = points.map((point) => [point.lat, point.lon]);
  if (points.length < 2) return straight;
  const path = points.map((point) => `${point.lon},${point.lat}`).join(';');
  try {
    const response = await fetch(`/osrm/route/v1/driving/${path}?overview=full&geometries=geojson`);
    const payload = await response.json() as { routes?: Array<{ geometry: { coordinates: number[][] } }> };
    const line = payload.routes?.[0]?.geometry.coordinates;
    if (!line?.length) return straight;
    return line.map(([lon, lat]) => [lat, lon]);
  } catch {
    return straight;
  }
}

async function showTrip(order: Order): Promise<void> {
  const pickup = pointOf(order, 'from');
  const drop = pointOf(order, 'to');
  if (!pickup || !drop) return;
  const start = currentPoint.value
    ? { lat: currentPoint.value.latitude, lon: currentPoint.value.longitude }
    : pickup;
  routeCoords.value = await roadBetween([start, pickup, drop]);
  mapRef.value?.fit(routeCoords.value.map(([lat, lon]) => ({ lat, lon })));
  tripNote.value = order.status === 'in_progress'
    ? 'Маршрут построен: сначала к заказчику, затем к точке Б.'
    : 'Маршрут до точки А и дальше до точки Б. Созвонитесь и договоритесь о времени.';
}

function startDrive(): void {
  if (!routeCoords.value?.length || driveTimer) return;
  stopLocationWatch();
  driving.value = true;
  driveIndex = 0;
  const step = Math.max(1, Math.floor(routeCoords.value.length / 36));
  driveTimer = window.setInterval(() => {
    const line = routeCoords.value;
    if (!line?.length) {
      stopDrive();
      return;
    }
    driveIndex = Math.min(line.length - 1, driveIndex + step);
    const [lat, lon] = line[driveIndex];
    void reportCoordinates(lat, lon, true);
    if (driveIndex >= line.length - 1) {
      stopDrive();
      if (isOnline.value) startLocationWatch();
      tripNote.value = 'Вы на точке Б. Можно завершать заказ. Оплата наличными.';
    }
  }, 2000);
}

function startLocationWatch(): void {
  if (!navigator.geolocation) {
    locationMessage.value = 'Геолокация не поддерживается браузером.';
    return;
  }

  watchId = navigator.geolocation.watchPosition(
    (position) => {
      const { latitude, longitude } = position.coords;
      currentPoint.value = { latitude, longitude };
      if (Date.now() - lastGpsUpdate < 20000) return;
      lastGpsUpdate = Date.now();
      void reportCoordinates(latitude, longitude);
    },
    (error) => {
      locationMessage.value = error.message || 'Разрешите доступ к местоположению, чтобы обновлять точку на линии.';
    },
    { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 },
  );
}

function stopLocationWatch(): void {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
}

async function loadOpenOrders(): Promise<void> {
  if (!isOnline.value) {
    openOrders.value = [];
    return;
  }
  try {
    const response = await apiGet<{ data: Order[] }>('/driver/orders');
    openOrders.value = response.data || [];
  } catch (error) {
    errorMessage.value = error instanceof ApiError ? error.message : 'Не удалось получить заказы.';
  }
}

async function acceptOrder(order: Order): Promise<void> {
  errorMessage.value = '';
  try {
    await apiPut(`/driver/orders/${order.id}`, {
      status: 'assigned',
      vehicle_id: Number(selectedVehicleId.value),
    });
    await loadOpenOrders();
    tripNote.value = 'Заказ ваш. Ниже телефон заказчика: созвонитесь и договоритесь о времени. Оплата наличными.';
  } catch (error) {
    errorMessage.value = error instanceof ApiError ? error.message : 'Не удалось принять заказ.';
  }
}

async function depart(): Promise<void> {
  const order = trip.value;
  if (!order) return;
  errorMessage.value = '';
  try {
    if (order.status === 'assigned') {
      await apiPut(`/driver/orders/${order.id}`, { status: 'in_progress' });
      await loadOpenOrders();
    }
    await showTrip(trip.value || order);
    startDrive();
    tripNote.value = 'Едете по маршруту: сначала за заказчиком, потом на точку Б.';
  } catch (error) {
    errorMessage.value = error instanceof ApiError ? error.message : 'Не удалось начать поездку.';
  }
}

async function finishTrip(): Promise<void> {
  const order = trip.value;
  if (!order) return;
  errorMessage.value = '';
  try {
    await apiPut(`/driver/orders/${order.id}`, { status: 'completed' });
    stopDrive();
    routeCoords.value = null;
    if (isOnline.value) startLocationWatch();
    tripNote.value = 'Заказ завершён. Оплата наличными.';
    await loadOpenOrders();
  } catch (error) {
    errorMessage.value = error instanceof ApiError ? error.message : 'Не удалось завершить заказ.';
  }
}

async function toggleLine(): Promise<void> {
  errorMessage.value = '';
  locationMessage.value = '';
  if (!isOnline.value && !selectedVehicleId.value) {
    errorMessage.value = 'Выберите транспорт, на котором выходите на линию.';
    return;
  }

  isUpdating.value = true;
  try {
    await apiPost('/driver/toggle-line', {
      is_online: !isOnline.value,
      ...(!isOnline.value ? {
        vehicle_id: Number(selectedVehicleId.value),
        ...(currentPoint.value ? { latitude: currentPoint.value.latitude, longitude: currentPoint.value.longitude } : {}),
      } : {}),
    });
    isOnline.value = !isOnline.value;
    await authStore.loadProfile();
    if (isOnline.value) {
      startLocationWatch();
      mapRef.value?.focusUser();
      void loadOpenOrders();
    } else {
      openOrders.value = [];
      stopDrive();
      routeCoords.value = null;
      stopLocationWatch();
      currentPoint.value = null;
    }
  } catch (error) {
    errorMessage.value = error instanceof ApiError ? error.message : 'Не удалось изменить статус линии.';
  } finally {
    isUpdating.value = false;
  }
}

function updateLocationOnce(): void {
  if (!navigator.geolocation) {
    locationMessage.value = 'Геолокация не поддерживается браузером.';
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (position) => {
      void reportCoordinates(position.coords.latitude, position.coords.longitude);
    },
    (error) => {
      locationMessage.value = error.message || 'Не удалось получить местоположение.';
    },
    { enableHighAccuracy: true, timeout: 15000 },
  );
}

let stopFleet = () => {};
let orderTimer = 0;

watch(() => (trip.value ? `${trip.value.id}:${trip.value.status}` : ''), (key) => {
  const order = trip.value;
  if (!order || !key) {
    if (!driving.value) routeCoords.value = null;
    return;
  }
  if (driving.value) return;
  void showTrip(order);
});

onMounted(() => {
  fleet.start();
  stopFleet = fleet.subscribe(() => {
    revision.value += 1;
  });
  const state = authStore.state.user?.driver_state;
  if (state?.latitude !== null && state?.latitude !== undefined && state.longitude !== null && state.longitude !== undefined) {
    currentPoint.value = { latitude: state.latitude, longitude: state.longitude };
  }
  if (state?.vehicle_id) selectedVehicleId.value = String(state.vehicle_id);
  if (isOnline.value) {
    startLocationWatch();
    void loadOpenOrders();
  }
  orderTimer = window.setInterval(() => {
    void loadOpenOrders();
  }, 4000);
});

onBeforeUnmount(() => {
  window.clearInterval(orderTimer);
  stopDrive();
  stopFleet();
  fleet.stop();
  stopLocationWatch();
});
</script>

<template>
  <section class="carshare-page">
    <div class="carshare-stage">
      <aside class="carshare-panel">
        <div class="carshare-tools">
          <p class="eyebrow eyebrow-dark">Смена водителя</p>
          <h1>{{ isOnline ? 'Вы на линии' : 'Выйти на линию' }}</h1>
          <p class="carshare-lead">Карта здесь только для смены. Техника приходит с API, ваша точка уходит на сервер, пока смена включена.</p>
          <label class="carshare-field">
            <span>Машина смены</span>
            <select v-model="selectedVehicleId" :disabled="isOnline || !vehicles.length">
              <option value="" disabled>{{ vehicles.length ? 'Выберите машину' : 'Сначала добавьте машину в профиле' }}</option>
              <option v-for="vehicle in vehicles" :key="vehicle.id" :value="String(vehicle.id)">
                {{ vehicle.mark }} {{ vehicle.model }} — {{ vehicle.mode_transport?.name || 'спецтехника' }}
              </option>
            </select>
          </label>
          <p v-if="!vehicles.length" class="carshare-lead">
            <RouterLink to="/cabinet/driver/fleet">Добавить свою машину</RouterLink>
          </p>
          <button class="button carshare-wide" :class="isOnline ? 'button-outline' : 'button-yellow'" type="button" :disabled="isUpdating" @click="toggleLine">
            {{ isUpdating ? 'Обновляем…' : isOnline ? 'Завершить смену' : 'Выйти на линию' }}
          </button>
          <p class="carshare-lead">{{ pointLabel }}</p>
          <p v-if="locationMessage" class="carshare-lead" role="status">{{ locationMessage }}</p>
          <p v-if="errorMessage" class="form-error" role="alert">{{ errorMessage }}</p>
          <button v-if="isOnline" class="button button-outline carshare-wide" type="button" @click="updateLocationOnce">Обновить мою точку</button>
          <RouterLink class="button button-outline carshare-wide" to="/orders">Заказы смены</RouterLink>
          <article v-if="trip" class="car-row">
            <span class="car-row-copy">
              <strong>Заказ №{{ trip.id }} принят</strong>
              <small>{{ trip.route_from }} → {{ trip.route_to }}</small>
              <small v-if="trip.client">Заказчик: {{ trip.client.name }} {{ trip.client.surname }}</small>
              <small v-if="trip.client?.phone">
                <a :href="`tel:${trip.client.phone}`">{{ trip.client.phone }}</a>
              </small>
              <small>Созвонитесь и договоритесь о времени. Оплата наличными.</small>
            </span>
            <button v-if="!driving" class="button button-yellow" type="button" @click="depart">
              {{ trip.status === 'assigned' ? 'Выехал' : 'Продолжить поездку' }}
            </button>
            <button v-if="trip.status === 'in_progress'" class="button button-outline" type="button" @click="finishTrip">Завершить</button>
          </article>
          <p v-if="tripNote" class="carshare-lead" role="status">{{ tripNote }}</p>
          <p class="carshare-lead">Кто первый нажмёт «Принять», тот и везёт. Остальные этот заказ больше не увидят.</p>
          <article v-for="order in searchingOrders" :key="order.id" class="car-row">
            <span class="car-row-copy">
              <strong>{{ order.cargo_name }}</strong>
              <small>{{ order.route_from }} → {{ order.route_to }}</small>
            </span>
            <button class="button button-yellow" type="button" @click="acceptOrder(order)">Принять</button>
          </article>
        </div>
      </aside>
      <CarshareMap
        ref="mapRef"
        :feed="fleet"
        :visible-ids="visibleIds"
        :selected-id="selectedId"
        :can-order="false"
        :origin="tripOrigin"
        :destination="tripDestination"
        :route-coords="routeCoords"
        @select="selectedId = $event || null"
      >
        <button class="button button-outline" type="button" @click="mapRef?.focusUser()">Моё место</button>
      </CarshareMap>
    </div>
  </section>
</template>
