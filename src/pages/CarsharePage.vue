<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import CarshareMap from '../components/carshare/CarshareMap.vue';
import { vehicleKinds } from '../carshare/catalog.ts';
import { cityCenter } from '../carshare/routes.ts';
import { fleet } from '../carshare/remoteFleet.ts';
import { statusLabels, type VehicleKind, type VehicleStatus } from '../carshare/types.ts';
import { addressAt } from '../carshare/yandex.ts';
import { ApiError, apiPost, getTransportTypes } from '../services/api.ts';
import { authStore } from '../stores/auth.ts';
import type { TransportType } from '../types/api.ts';

const route = useRoute();
const router = useRouter();
const pick = ref<'from' | 'to'>('from');
const origin = ref<{ lat: number; lon: number } | null>(null);
const destination = ref<{ lat: number; lon: number } | null>(null);
const fromAddress = ref('');
const toAddress = ref('');
const cargoName = ref('');
const loadersCount = ref(0);
const loaderService = ref('');
const routeCoords = ref<number[][] | null>(null);
const routeSummary = ref('');
const orderError = ref('');
const orderBusy = ref(false);
const transports = ref<TransportType[]>([]);
const transportNameByKind: Record<VehicleKind, string> = {
  gazelle: 'Газель',
  kamaz: '5-тонник',
  trailer: 'Трал',
  excavator: 'Экскаватор',
  manipulator: 'Манипулятор',
  evacuator: 'Эвакуатор',
  tractor: 'Трактор',
  pickup: 'Пикап',
};
const mapRef = ref<InstanceType<typeof CarshareMap> | null>(null);
const query = ref('');
const status = ref<'all' | VehicleStatus>('all');
const kindByName: Record<string, VehicleKind> = {
  'Газель': 'gazelle',
  '5-тонник': 'kamaz',
  'Трал': 'trailer',
  'Экскаватор': 'excavator',
  'Манипулятор': 'manipulator',
  'Эвакуатор': 'evacuator',
  'Трактор': 'tractor',
  'Пикап': 'pickup',
  'Самосвал': 'kamaz',
};
const askedKind = typeof route.query.transport_name === 'string'
  ? kindByName[route.query.transport_name]
  : undefined;
const kind = ref<'all' | VehicleKind>(askedKind || 'all');
const selectedId = ref<string | null>(null);
const revision = ref(0);
const geoNote = ref('');

const visibleCars = computed(() => {
  revision.value;
  const text = query.value.trim().toLowerCase();
  return fleet.cars().filter((car) => {
    if (status.value !== 'all' && car.status !== status.value) return false;
    if (kind.value !== 'all' && car.kind !== kind.value) return false;
    if (!text) return true;
    return `${car.model} ${car.plate} ${car.kindLabel}`.toLowerCase().includes(text);
  });
});

const visibleIds = computed(() => visibleCars.value.map((car) => car.id));
const freeOnMap = computed(() => {
  revision.value;
  return fleet.cars().filter((car) => car.status === 'free').length;
});

function kindCount(id: VehicleKind): number {
  revision.value;
  return fleet.cars().filter((car) => car.kind === id).length;
}

function selectCar(id: string): void {
  if (!id) {
    selectedId.value = null;
    return;
  }
  selectedId.value = id;
  const car = fleet.cars().find((item) => item.id === id);
  if (car) mapRef.value?.panTo(car.lat, car.lon, 16);
}

async function showFree(): Promise<void> {
  status.value = 'free';
  await nextTick();
  mapRef.value?.fit(fleet.cars().filter((car) => car.status === 'free'));
}

function showCity(): void {
  geoNote.value = '';
  mapRef.value?.panTo(cityCenter[0], cityCenter[1], 15);
}

function onMapClick(point: { lat: number; lon: number }): void {
  const target = pick.value;
  const field = target === 'from' ? fromAddress : toAddress;
  if (target === 'from') {
    origin.value = point;
    pick.value = 'to';
  } else {
    destination.value = point;
  }
  field.value = 'Определяем адрес…';
  void addressAt(point.lat, point.lon)
    .then((line) => {
      field.value = line || `${point.lat.toFixed(5)}, ${point.lon.toFixed(5)}`;
    })
    .catch(() => {
      field.value = `${point.lat.toFixed(5)}, ${point.lon.toFixed(5)}`;
    });
  void drawRoad();
}

async function drawRoad(): Promise<void> {
  routeSummary.value = '';
  routeCoords.value = null;
  if (!origin.value || !destination.value) return;
  try {
    const response = await fetch(`/osrm/route/v1/driving/${origin.value.lon},${origin.value.lat};${destination.value.lon},${destination.value.lat}?overview=full&geometries=geojson`);
    const payload = await response.json() as { routes?: Array<{ distance: number; duration: number; geometry: { coordinates: number[][] } }> };
    const road = payload.routes?.[0];
    if (!road) return;
    routeCoords.value = road.geometry.coordinates.map(([lon, lat]) => [lat, lon]);
    const kilometers = road.distance / 1000;
    routeSummary.value = `${kilometers < 10 ? kilometers.toFixed(1) : Math.round(kilometers)} км · ${Math.max(1, Math.round(road.duration / 60))} мин`;
  } catch {
    routeCoords.value = [[origin.value.lat, origin.value.lon], [destination.value.lat, destination.value.lon]];
    routeSummary.value = 'Дорожный маршрут сейчас недоступен, показана прямая между точками.';
  }
}

async function confirmOrder(): Promise<void> {
  orderError.value = '';
  if (!origin.value || !destination.value) {
    orderError.value = 'Отметьте на карте точку А и точку Б.';
    return;
  }
  if (!cargoName.value.trim()) {
    orderError.value = 'Напишите, что нужно перевезти.';
    return;
  }
  if (!authStore.state.token) {
    await router.push({ name: 'login', query: { redirect: '/carshare' } });
    return;
  }
  const transportName = kind.value === 'all' ? 'Газель' : transportNameByKind[kind.value];
  const transport = transports.value.find((item) => item.name === transportName) ?? transports.value[0];
  if (!transport) {
    orderError.value = 'Каталог техники ещё не загрузился.';
    return;
  }
  orderBusy.value = true;
  try {
    const response = await apiPost<{ order: { id: number } }>('/orders', {
      cargo_name: cargoName.value.trim(),
      mode_transport_id: transport.id,
      route_from: fromAddress.value.trim() || `${origin.value.lat.toFixed(5)}, ${origin.value.lon.toFixed(5)}`,
      route_to: toAddress.value.trim() || `${destination.value.lat.toFixed(5)}, ${destination.value.lon.toFixed(5)}`,
      route_from_lat: origin.value.lat,
      route_from_lng: origin.value.lon,
      route_to_lat: destination.value.lat,
      route_to_lng: destination.value.lon,
      loaders_count: loadersCount.value,
      ...(loadersCount.value > 0 && loaderService.value ? { loader_service: loaderService.value } : {}),
    });
    await router.push({ name: 'orders', query: { created: String(response.order.id) } });
  } catch (error) {
    orderError.value = error instanceof ApiError ? error.message : 'Заказ не отправился.';
  } finally {
    orderBusy.value = false;
  }
}

async function locate(): Promise<void> {
  geoNote.value = (await mapRef.value?.focusUser()) || '';
}

watch([origin, destination], () => {
  if (origin.value && destination.value) {
    const points = [
      [origin.value.lat, origin.value.lon],
      [destination.value.lat, destination.value.lon],
    ];
    mapRef.value?.fit(points.map(([lat, lon]) => ({ lat, lon })));
  }
});

onMounted(() => {
  void getTransportTypes().then((items) => {
    transports.value = items;
  }).catch(() => {
    orderError.value = 'Не удалось загрузить виды техники.';
  });
  fleet.start();
  const wanted = typeof route.query.fleet === 'string' ? route.query.fleet : '';
  let openedFromLogin = false;
  const unsubscribe = fleet.subscribe(() => {
    revision.value += 1;
    if (!openedFromLogin && wanted && fleet.cars().some((car) => car.id === wanted)) {
      openedFromLogin = true;
      selectCar(wanted);
    }
  });
  const timer = window.setInterval(() => {
    revision.value += 1;
  }, 500);
  onBeforeUnmount(() => {
    unsubscribe();
    window.clearInterval(timer);
    fleet.stop();
  });
});
</script>

<template>
  <section class="carshare-page">
    <div class="carshare-stage">
      <aside class="carshare-panel">
        <div class="carshare-tools">
          <p class="eyebrow eyebrow-dark">{{ fleet.fromServer() ? 'Ижевск' : 'Ижевск · демо' }}</p>
          <h1>Заказ на карте</h1>
          <ol class="carshare-steps">
            <li>Кликните точку отправления, затем точку доставки.</li>
            <li>Укажите груз и грузчиков, если они нужны.</li>
            <li>Подтвердите. Заказ увидят водители на линии.</li>
          </ol>
          <p class="carshare-lead">На карте только машины водителей, которые вышли на линию: {{ freeOnMap }} свободных.</p>
          <div class="carshare-chips" role="group" aria-label="Какую точку ставите">
            <button type="button" :class="{ 'is-on': pick === 'from' }" @click="pick = 'from'">А откуда</button>
            <button type="button" :class="{ 'is-on': pick === 'to' }" @click="pick = 'to'">Б куда</button>
          </div>
          <label class="carshare-field"><span>Откуда</span><input v-model="fromAddress" placeholder="Поставьте точку А на карте" /></label>
          <label class="carshare-field"><span>Куда</span><input v-model="toAddress" placeholder="Поставьте точку Б на карте" /></label>
          <p v-if="routeSummary" class="carshare-lead">{{ routeSummary }}</p>
          <label class="carshare-field"><span>Что везти</span><input v-model="cargoName" required placeholder="Мебель, стройматериалы" /></label>
          <label class="carshare-field">
            <span>Грузчики</span>
            <input v-model.number="loadersCount" type="number" min="0" max="10" />
          </label>
          <label v-if="loadersCount > 0" class="carshare-field">
            <span>Услуга грузчиков</span>
            <select v-model="loaderService">
              <option value="">Выберите</option>
              <option value="office">Офисный переезд</option>
              <option value="home">Домашний переезд</option>
              <option value="load">Загрузка в авто</option>
              <option value="unload">Выгрузка из авто</option>
            </select>
          </label>
          <p v-if="orderError" class="form-error" role="alert">{{ orderError }}</p>
          <button class="button button-yellow carshare-wide" type="button" :disabled="orderBusy" @click="confirmOrder">
            {{ orderBusy ? 'Отправляем…' : 'Подтвердить заказ' }}
          </button>
          <RouterLink v-if="authStore.state.token" class="button button-outline carshare-wide" to="/orders">Мои заказы</RouterLink>
          <label class="carshare-field">
            <span>Поиск</span>
            <input v-model="query" type="search" placeholder="Газель, КамАЗ или номер" />
          </label>
          <div class="carshare-chips" role="group" aria-label="Статус">
            <button type="button" :class="{ 'is-on': status === 'all' }" @click="status = 'all'">Все</button>
            <button type="button" :class="{ 'is-on': status === 'free' }" @click="status = 'free'"><i data-status="free"></i>Свободна</button>
            <button type="button" :class="{ 'is-on': status === 'busy' }" @click="status = 'busy'"><i data-status="busy"></i>Занята</button>
          </div>
          <button class="button button-yellow carshare-wide" type="button" @click="showFree">Показать свободные</button>
        </div>

        <nav class="kind-nav" aria-label="Виды техники">
          <button type="button" :class="{ 'is-on': kind === 'all' }" @click="kind = 'all'">
            <span>Вся техника</span>
            <em>{{ fleet.cars().length }}</em>
          </button>
          <button
            v-for="item in vehicleKinds"
            :key="item.kind"
            type="button"
            :class="{ 'is-on': kind === item.kind }"
            @click="kind = item.kind"
          >
            <img :src="item.image" alt="" />
            <span>{{ item.kindLabel }}</span>
            <em>{{ kindCount(item.kind) }}</em>
          </button>
        </nav>

        <div class="carshare-scroll">
          <p v-if="!visibleCars.length" class="carshare-empty">Нет такой техники.</p>
          <button
            v-for="car in visibleCars"
            :key="car.id"
            class="car-row"
            :class="{ 'is-selected': car.id === selectedId }"
            type="button"
            @click="selectCar(car.id)"
          >
            <img :src="car.image" :alt="car.kindLabel" />
            <span class="car-row-copy">
              <strong>{{ car.model }}</strong>
              <small>{{ car.driverName || 'На линии' }} · {{ statusLabels[car.status] }}</small>
            </span>
          </button>
        </div>
      </aside>

      <CarshareMap
        ref="mapRef"
        :feed="fleet"
        :visible-ids="visibleIds"
        :selected-id="selectedId"
        :origin="origin"
        :destination="destination"
        :route-coords="routeCoords"
        :open-order="typeof route.query.fleet === 'string' && route.query.fleet === selectedId"
        @select="selectCar"
        @map-click="onMapClick"
      >
        <button class="button button-outline" type="button" @click="locate">Моё место</button>
        <button class="button button-outline" type="button" @click="showCity">Ижевск</button>
        <p v-if="geoNote" class="carshare-geo" role="status">{{ geoNote }}</p>
      </CarshareMap>
    </div>
  </section>
</template>
