<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import CarshareMap from '../components/carshare/CarshareMap.vue';
import { vehicleKinds } from '../carshare/catalog';
import { cityCenter } from '../carshare/routes';
import { fleet } from '../carshare/remoteFleet';
import { type VehicleKind } from '../carshare/types';
import { addressAt } from '../carshare/yandex';
import { ApiError, apiPost, getPriceLists, getTransportTypes } from '../services/api';
import { authStore } from '../stores/auth';
import type { PriceList, TransportType } from '../types/api';

const route = useRoute();
const router = useRouter();
const pick = ref<'from' | 'to'>('from');
const origin = ref<{ lat: number; lon: number } | null>(null);
const destination = ref<{ lat: number; lon: number } | null>(null);
const fromAddress = ref('');
const toAddress = ref('');
const cargoName = ref('');
const cargoType = ref<'consolidated' | 'non_consolidated'>('consolidated');
const singleLocation = ref(false);
const scheduledAt = ref('');
const weightKg = ref<number | null>(null);
const volumeM3 = ref<number | null>(null);
const places = ref<number | null>(null);
const oversized = ref(false);
const warm = ref(false);
const insured = ref(false);
const declaredRub = ref<number | null>(1000);
const loadersCount = ref(0);
const loaderService = ref('');
const routeCoords = ref<number[][] | null>(null);
const routeKm = ref<number | null>(null);
const routeMin = ref<number | null>(null);
const routeSummary = ref('');
const tariffs = ref<PriceList[]>([]);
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
  return fleet.cars().filter((car) => kind.value === 'all' || car.kind === kind.value);
});
const priceLines = computed(() => {
  if (routeKm.value === null || routeMin.value === null) return [];
  const name = kind.value === 'all' ? 'Газель' : transportNameByKind[kind.value];
  const transport = transports.value.find((item) => item.name === name);
  const tariff = tariffs.value.find((item) => item.mode_transport_id === transport?.id) || transport?.price_lists?.[0];
  if (!tariff) return [];
  const landing = Number(tariff.landing_price || 0);
  const perKm = Number(tariff.price_per_km || 0);
  const minimum = Number(tariff.minimal_price || 0);
  const routeFee = Math.round(Math.max(minimum, landing + routeKm.value * perKm));
  const lines = [{ name: 'Маршрут', amount: routeFee }];
  if (cargoType.value === 'non_consolidated') lines.push({ name: 'Отдельная машина', amount: 300 });
  const loaderTariff = tariffs.value.find((item) => item.category === 'loaders');
  const loaderFee = Math.max(0, loadersCount.value) * (Number(loaderTariff?.minimal_price || 0) || 165);
  if (loaderFee) lines.push({ name: `Грузчики × ${loadersCount.value}`, amount: loaderFee });
  if (oversized.value) lines.push({ name: 'Негабарит', amount: Math.round(routeFee * 0.3) });
  if (warm.value) lines.push({ name: 'Доставка в тепле', amount: 800 });
  if (insured.value) lines.push({ name: 'Страхование', amount: Math.max(300, Math.round(Number(declaredRub.value || 0) * 0.01)) });
  return lines;
});
const estimateRub = computed(() => priceLines.value.reduce((sum, line) => sum + line.amount, 0) || null);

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

function formatKm(kilometers: number): string {
  return `${kilometers < 10 ? kilometers.toFixed(1) : Math.round(kilometers)} км`;
}

function formatRub(value: number): string {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(value);
}

async function drawRoad(): Promise<void> {
  routeSummary.value = '';
  routeCoords.value = null;
  routeKm.value = null;
  routeMin.value = null;
  if (!origin.value || !destination.value) return;
  try {
    const response = await fetch(`/osrm/route/v1/driving/${origin.value.lon},${origin.value.lat};${destination.value.lon},${destination.value.lat}?overview=full&geometries=geojson`);
    const payload = await response.json() as { routes?: Array<{ distance: number; duration: number; geometry: { coordinates: number[][] } }> };
    const road = payload.routes?.[0];
    if (!road) return;
    routeCoords.value = road.geometry.coordinates.map(([lon, lat]) => [lat, lon]);
    routeKm.value = road.distance / 1000;
    routeMin.value = Math.max(1, Math.round(road.duration / 60));
    routeSummary.value = `${formatKm(routeKm.value)} · ${routeMin.value} мин`;
  } catch {
    routeCoords.value = [[origin.value.lat, origin.value.lon], [destination.value.lat, destination.value.lon]];
    routeSummary.value = 'Дорожный маршрут сейчас недоступен, показана прямая между точками.';
  }
}

async function confirmOrder(): Promise<void> {
  orderError.value = '';
  if (!origin.value || (!singleLocation.value && !destination.value)) {
    orderError.value = singleLocation.value
      ? 'Отметьте на карте точку работы.'
      : 'Отметьте на карте точку А и точку Б.';
    return;
  }
  if (!cargoName.value.trim()) {
    orderError.value = 'Напишите, что нужно перевезти.';
    return;
  }
  if (!fromAddress.value.trim() || fromAddress.value === 'Определяем адрес…') {
    orderError.value = 'Дождитесь адреса точки А.';
    return;
  }
  if (!scheduledAt.value) {
    orderError.value = 'Укажите дату и время подачи.';
    return;
  }
  if (!authStore.state.token) {
    await router.push({ name: 'login', query: { redirect: '/carshare' } });
    return;
  }
  const destinationPoint = singleLocation.value ? origin.value : destination.value!;
  const transportName = kind.value === 'all' ? 'Газель' : transportNameByKind[kind.value];
  const transport = transports.value.find((item) => item.name === transportName) ?? transports.value[0];
  if (!transport) {
    orderError.value = 'Каталог техники ещё не загрузился.';
    return;
  }
  orderBusy.value = true;
  try {
    const response = await apiPost<{ order: { id: number } }>('/orders', {
      cargo_name: [
        cargoName.value.trim(),
        volumeM3.value ? `${volumeM3.value} м³` : '',
        places.value ? `${places.value} мест` : '',
        oversized.value ? 'негабарит' : '',
        warm.value ? 'в тепле' : '',
        insured.value ? `страховка ${declaredRub.value || 0} ₽` : '',
      ].filter(Boolean).join(' · ').slice(0, 255),
      cargo_type: cargoType.value,
      single_location: singleLocation.value,
      scheduled_at: scheduledAt.value,
      ...(weightKg.value ? { weight_kg: weightKg.value } : {}),
      mode_transport_id: transport.id,
      route_from: fromAddress.value.trim() || `${origin.value.lat.toFixed(5)}, ${origin.value.lon.toFixed(5)}`,
      route_to: singleLocation.value
        ? (fromAddress.value.trim() || `${origin.value.lat.toFixed(5)}, ${origin.value.lon.toFixed(5)}`)
        : (toAddress.value.trim() || `${destinationPoint.lat.toFixed(5)}, ${destinationPoint.lon.toFixed(5)}`),
      route_from_lat: origin.value.lat,
      route_from_lng: origin.value.lon,
      route_to_lat: destinationPoint.lat,
      route_to_lng: destinationPoint.lon,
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

watch(singleLocation, (onePoint) => {
  if (!onePoint) return;
  routeCoords.value = null;
  routeKm.value = 0;
  routeMin.value = 0;
  routeSummary.value = 'Работа в одной точке, маршрут не строится.';
});

onMounted(() => {
  void Promise.all([getTransportTypes(), getPriceLists()]).then(([items, prices]) => {
    transports.value = items;
    tariffs.value = prices;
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
  <section class="order-screen">
    <div class="order-screen-inner section-wrap">
      <div class="order-heading">
        <p class="eyebrow">Заказ перевозки</p>
        <h1>Заказ на карте</h1>
        <p>Кликните отправление, затем доставку. Маршрут и цена появятся сразу, заказ уйдёт водителям по кнопке.</p>
      </div>

      <form class="order-form" @submit.prevent="confirmOrder">
        <div class="order-fields">
          <label><span>Откуда</span><input v-model="fromAddress" placeholder="Точка А на карте" /></label>
          <label><span>Куда</span><input v-model="toAddress" placeholder="Точка Б на карте" :disabled="singleLocation" /></label>
          <label class="order-wide"><span>Что везти</span><input v-model="cargoName" required placeholder="Мебель, стройматериалы" /></label>
          <label><span>Когда</span><input v-model="scheduledAt" type="datetime-local" required /></label>
          <label><span>Вес, кг</span><input v-model.number="weightKg" type="number" min="1" placeholder="10" /></label>
          <label><span>Объём, м³</span><input v-model.number="volumeM3" type="number" min="0" step="0.1" placeholder="1" /></label>
          <label><span>Мест</span><input v-model.number="places" type="number" min="1" placeholder="1" /></label>
          <label><span>Грузчики</span><input v-model.number="loadersCount" type="number" min="0" max="10" /></label>
          <label v-if="loadersCount > 0">
            <span>Услуга</span>
            <select v-model="loaderService">
              <option value="">Выберите</option>
              <option value="office">Офисный переезд</option>
              <option value="home">Домашний переезд</option>
              <option value="load">Загрузка</option>
              <option value="unload">Выгрузка</option>
            </select>
          </label>
        </div>
        <div class="order-choice">
          <div class="order-kinds" role="radiogroup" aria-label="Тип груза">
            <button type="button" :class="{ 'is-on': cargoType === 'consolidated' }" @click="cargoType = 'consolidated'">Сборный груз</button>
            <button type="button" :class="{ 'is-on': cargoType === 'non_consolidated' }" @click="cargoType = 'non_consolidated'">Отдельная машина</button>
          </div>
          <label class="order-check">
            <input v-model="singleLocation" type="checkbox" />
            Работа в одной точке
          </label>
        </div>
        <div class="order-services" role="group" aria-label="Дополнительные услуги">
          <button type="button" :class="{ 'is-on': oversized }" @click="oversized = !oversized">Негабарит +30%</button>
          <button type="button" :class="{ 'is-on': warm }" @click="warm = !warm">В тепле</button>
          <button type="button" :class="{ 'is-on': insured }" @click="insured = !insured">Страхование</button>
          <label v-if="insured"><span>Стоимость груза, ₽</span><input v-model.number="declaredRub" type="number" min="0" /></label>
        </div>
        <div class="order-kinds" role="radiogroup" aria-label="Техника">
          <button type="button" :class="{ 'is-on': kind === 'all' }" @click="kind = 'all'">Вся · {{ fleet.cars().length }}</button>
          <button
            v-for="item in vehicleKinds"
            :key="item.kind"
            type="button"
            :class="{ 'is-on': kind === item.kind }"
            @click="kind = item.kind"
          >
            <img :src="item.image" alt="" />
            {{ item.kindLabel }}
            <em>{{ kindCount(item.kind) }}</em>
          </button>
        </div>
      </form>

      <div class="order-board">
        <div class="order-map">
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
            <button class="button button-outline" type="button" :class="{ 'is-on': pick === 'from' }" @click="pick = 'from'">А откуда</button>
            <button class="button button-outline" type="button" :class="{ 'is-on': pick === 'to' }" @click="pick = 'to'">Б куда</button>
            <button class="button button-outline" type="button" @click="showCity">Ижевск</button>
            <p v-if="geoNote" class="carshare-geo" role="status">{{ geoNote }}</p>
          </CarshareMap>
        </div>
        <aside class="trip-card">
          <div class="trip-stop">
            <i>А</i>
            <div>
              <small>Откуда</small>
              <strong>{{ fromAddress || 'Кликните точку на карте' }}</strong>
            </div>
          </div>
          <div class="trip-stop">
            <i class="is-b">Б</i>
            <div>
              <small>Куда</small>
              <strong>{{ singleLocation ? 'Та же точка' : (toAddress || 'Кликните вторую точку') }}</strong>
            </div>
          </div>
          <div class="trip-facts">
            <span>{{ weightKg || '—' }} кг</span>
            <span>{{ volumeM3 || '—' }} м³</span>
            <span>{{ routeKm === null ? '—' : formatKm(routeKm) }}</span>
          </div>
          <ul v-if="priceLines.length" class="trip-lines">
            <li v-for="line in priceLines" :key="line.name"><span>{{ line.name }}</span><strong>{{ formatRub(line.amount) }}</strong></li>
          </ul>
          <p v-else class="trip-wait">На линии {{ freeOnMap }} свободных. Поставьте точки — здесь появится адрес и сумма.</p>
          <p class="trip-total">{{ estimateRub === null ? '—' : formatRub(estimateRub) }}</p>
          <p class="trip-meta">{{ routeMin === null ? 'Время появится после маршрута' : `${routeMin} мин в пути` }} · оплата наличными</p>
          <p v-if="orderError" class="form-error" role="alert">{{ orderError }}</p>
          <div class="trip-actions">
            <button class="button button-yellow" type="button" :disabled="orderBusy" @click="confirmOrder">
              {{ orderBusy ? 'Отправляем…' : 'Оформить заказ' }}
            </button>
            <button class="button button-outline" type="button" @click="locate" aria-label="Моё место">Моё</button>
          </div>
        </aside>
      </div>
    </div>
  </section>
</template>
