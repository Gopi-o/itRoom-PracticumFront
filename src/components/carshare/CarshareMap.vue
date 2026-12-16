<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { statusLabels, type FleetCar, type FleetFeed, type VehicleKind } from '../../carshare/types';
import { ApiError, apiPost, getTransportTypes } from '../../services/api';
import { authStore } from '../../stores/auth';
import { loadYandexMaps, type YandexGeoObject, type YandexMap, type YandexPolyline } from '../../carshare/yandex';

const props = withDefaults(defineProps<{
  feed: FleetFeed;
  visibleIds: string[];
  selectedId: string | null;
  openOrder?: boolean;
  canOrder?: boolean;
  origin?: { lat: number; lon: number } | null;
  destination?: { lat: number; lon: number } | null;
  routeCoords?: number[][] | null;
}>(), {
  canOrder: true,
  origin: null,
  destination: null,
  routeCoords: null,
});

const emit = defineEmits<{
  select: [id: string];
  mapClick: [point: { lat: number; lon: number }];
}>();
const router = useRouter();

const transportByKind: Record<VehicleKind, string> = {
  gazelle: 'Газель',
  kamaz: '5-тонник',
  trailer: 'Трал',
  excavator: 'Экскаватор',
  manipulator: 'Манипулятор',
  evacuator: 'Эвакуатор',
  tractor: 'Трактор',
  pickup: 'Пикап',
};

const mapHost = ref<HTMLElement | null>(null);
const markerHost = ref<HTMLElement | null>(null);
const popupEl = ref<HTMLElement | null>(null);
const loading = ref(true);
const errorMessage = ref('');
const note = ref('');
const routeInfo = ref('');
const routeBusy = ref(false);
const ordering = ref(false);
const orderBusy = ref(false);
const cargoName = ref('');
const onePoint = ref(false);
const dropPoint = ref<{ lat: number; lon: number } | null>(null);
let originPin: YandexGeoObject | null = null;
let destinationPin: YandexGeoObject | null = null;
let orderRoute: YandexPolyline | null = null;
const userPoint = ref<{ lat: number; lon: number } | null>(null);
const nodes = new Map<string, HTMLElement>();
let yandex: Awaited<ReturnType<typeof loadYandexMaps>> | null = null;
let routeLine: YandexPolyline | null = null;
let userMarker: HTMLElement | null = null;
let watchId = 0;
const selectedCar = computed(() => {
  if (!props.selectedId) return null;
  return props.feed.cars().find((car) => car.id === props.selectedId) ?? null;
});

watch(() => props.selectedId, () => {
  note.value = '';
  clearRoute();
});
let map: YandexMap | null = null;
let frame = 0;
let resizeObserver: ResizeObserver | null = null;

function project(lat: number, lon: number, rect: DOMRect): [number, number] | null {
  if (!map) return null;
  const projection = map.options.get('projection');
  if (!projection || rect.width < 2 || rect.height < 2) return null;
  const global = projection.toGlobalPixels([lat, lon], map.getZoom());
  const center = map.getGlobalPixelCenter();
  const size = map.container.getSize();
  if (!center || size[0] < 2 || size[1] < 2) return null;
  return [
    ((global[0] - (center[0] - size[0] / 2)) / size[0]) * rect.width,
    ((global[1] - (center[1] - size[1] / 2)) / size[1]) * rect.height,
  ];
}

function pointFromClick(event: { get(name: string): unknown }): { lat: number; lon: number } | null {
  const fallback = event.get('coords');
  const plain = Array.isArray(fallback) ? { lat: Number(fallback[0]), lon: Number(fallback[1]) } : null;
  if (!map || !mapHost.value) return plain;
  const projection = map.options.get('projection');
  const dom = event.get('domEvent') as { get?(name: string): number; originalEvent?: MouseEvent } | undefined;
  const clientX = dom?.originalEvent?.clientX ?? dom?.get?.('clientX');
  const clientY = dom?.originalEvent?.clientY ?? dom?.get?.('clientY');
  const size = map.container.getSize();
  const center = map.getGlobalPixelCenter();
  const rect = mapHost.value.getBoundingClientRect();
  if (
    clientX == null || clientY == null
    || !projection?.fromGlobalPixels
    || !center
    || size[0] < 2 || size[1] < 2
    || rect.width < 2 || rect.height < 2
  ) return plain;
  const x = ((clientX - rect.left) / rect.width) * size[0];
  const y = ((clientY - rect.top) / rect.height) * size[1];
  const geo = projection.fromGlobalPixels(
    [center[0] - size[0] / 2 + x, center[1] - size[1] / 2 + y],
    map.getZoom(),
  );
  return { lat: geo[0], lon: geo[1] };
}

function ensure(car: FleetCar, host: HTMLElement): HTMLElement {
  const existing = nodes.get(car.id);
  if (existing) return existing;
  const node = document.createElement('div');
  node.className = 'car-marker';
  node.innerHTML = `<button type="button" class="car-marker__hit">
    <span class="car-marker__ring"></span>
    <img class="car-marker__sprite" src="${car.image}" alt="" />
    <span class="car-marker__plate"></span>
  </button>`;
  const button = node.querySelector('button');
  const plate = node.querySelector('.car-marker__plate');
  if (button) button.setAttribute('aria-label', `${car.model}, ${car.plate}`);
  if (plate) plate.textContent = car.plate.split(' ')[0] || car.plate;
  button?.addEventListener('click', (event) => {
    event.stopPropagation();
    emit('select', car.id);
  });
  host.appendChild(node);
  nodes.set(car.id, node);
  return node;
}

function facingTransform(node: HTMLElement, bearing: number, zoom: number): string {
  const east = Math.sin((bearing * Math.PI) / 180);
  if (east > 0.2) node.dataset.face = 'right';
  else if (east < -0.2) node.dataset.face = 'left';
  const flip = node.dataset.face === 'right' ? -1 : 1;
  const size = zoom < 14 ? 0.2 : Math.min(1, 0.45 + (zoom - 14) * 0.28);
  return `scaleX(${flip}) scale(${size})`;
}

function draw(): void {
  frame = requestAnimationFrame(draw);
  const host = markerHost.value;
  if (!map || !host) return;
  const rect = host.getBoundingClientRect();
  if (rect.width < 2) return;
  const zoom = map.getZoom();
  host.classList.toggle('is-close', zoom >= 16);
  host.classList.toggle('is-far', zoom < 14);
  const visible = new Set(props.visibleIds);
  if (props.selectedId) visible.add(props.selectedId);
  const seen = new Set<string>();
  for (const car of props.feed.cars()) {
    if (!visible.has(car.id)) continue;
    const point = project(car.lat, car.lon, rect);
    if (!point) continue;
    seen.add(car.id);
    const node = ensure(car, host);
    node.dataset.status = car.status;
    node.classList.toggle('is-selected', car.id === props.selectedId);
    node.style.transform = `translate3d(${point[0]}px, ${point[1]}px, 0)`;
    const sprite = node.querySelector<HTMLElement>('.car-marker__sprite');
    if (sprite) sprite.style.transform = facingTransform(node, car.bearing, zoom);
  }
  const popup = popupEl.value;
  const chosen = props.selectedId
    ? props.feed.cars().find((car) => car.id === props.selectedId)
    : undefined;
  if (popup && chosen) {
    const point = project(chosen.lat, chosen.lon, rect);
    if (point) {
      const flip = point[0] > rect.width - 250;
      const x = point[0] + (flip ? -230 : 28);
      const y = Math.min(Math.max(8, point[1] - 24), rect.height - (ordering.value ? 340 : 168));
      popup.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }
  }
  for (const [id, node] of nodes) {
    if (seen.has(id)) continue;
    node.remove();
    nodes.delete(id);
  }
  if (userMarker && userPoint.value) {
    const point = project(userPoint.value.lat, userPoint.value.lon, rect);
    userMarker.hidden = !point;
    if (point) userMarker.style.transform = `translate3d(${point[0]}px, ${point[1]}px, 0)`;
  }
}

function panTo(lat: number, lon: number, zoom?: number): void {
  if (!map) return;
  const nextZoom = zoom ?? Math.max(map.getZoom(), 15);
  map.setCenter([lat, lon], nextZoom, { duration: 280 });
}

function fit(cars: Array<{ lat: number; lon: number }>): void {
  if (!map || cars.length === 0) return;
  if (cars.length === 1) {
    panTo(cars[0].lat, cars[0].lon, 16);
    return;
  }
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const car of cars) {
    minLat = Math.min(minLat, car.lat);
    maxLat = Math.max(maxLat, car.lat);
    minLon = Math.min(minLon, car.lon);
    maxLon = Math.max(maxLon, car.lon);
  }
  map.setBounds([[minLat, minLon], [maxLat, maxLon]], { zoomMargin: 56, checkZoomRange: true });
  requestAnimationFrame(() => map?.container.fitToViewport());
}

function rememberUser(lat: number, lon: number): void {
  userPoint.value = { lat, lon };
}

function trackUser(): void {
  if (watchId || !navigator.geolocation) return;
  watchId = navigator.geolocation.watchPosition(
    (position) => rememberUser(position.coords.latitude, position.coords.longitude),
    () => {},
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 12000 },
  );
}

function focusUser(): Promise<string> {
  if (!map) return Promise.resolve('Карта ещё не открылась.');
  if (!navigator.geolocation) return Promise.resolve('Браузер не отдал геолокацию.');
  trackUser();
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        rememberUser(position.coords.latitude, position.coords.longitude);
        panTo(position.coords.latitude, position.coords.longitude, 15);
        resolve('');
      },
      () => resolve('Не удалось определить местоположение.'),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 },
    );
  });
}

function clearRoute(): void {
  if (map && routeLine) map.geoObjects.remove(routeLine);
  routeLine = null;
  routeInfo.value = '';
}

async function buildRoute(): Promise<void> {
  const car = selectedCar.value;
  if (!map || !yandex || !car) return;
  if (!userPoint.value) {
    const message = await focusUser();
    if (message || !userPoint.value) {
      note.value = message || 'Разрешите геолокацию, чтобы построить маршрут.';
      return;
    }
  }
  routeBusy.value = true;
  note.value = '';
  try {
    const from = userPoint.value;
    const url = `/osrm/route/v1/driving/${from.lon},${from.lat};${car.lon},${car.lat}?overview=full&geometries=geojson`;
    const response = await fetch(url);
    const payload = await response.json() as {
      routes?: Array<{ distance: number; duration: number; geometry: { coordinates: number[][] } }>;
    };
    const route = payload.routes?.[0];
    if (!route?.geometry?.coordinates?.length) {
      note.value = 'Маршрут по дорогам не построился.';
      return;
    }
    const coords = route.geometry.coordinates.map(([lon, lat]) => [lat, lon]);
    clearRoute();
    routeLine = new yandex.Polyline(coords, {}, {
      strokeColor: '#1d4ed8',
      strokeWidth: 5,
      strokeOpacity: 0.85,
    });
    map.geoObjects.add(routeLine);
    const bounds = routeLine.geometry.getBounds();
    if (bounds) map.setBounds(bounds, { zoomMargin: 56, checkZoomRange: true });
    const kilometers = route.distance / 1000;
    const minutes = Math.max(1, Math.round(route.duration / 60));
    routeInfo.value = `${kilometers < 10 ? kilometers.toFixed(1) : Math.round(kilometers)} км · ${minutes} мин`;
  } catch {
    note.value = 'Маршрут сейчас не построился.';
  } finally {
    routeBusy.value = false;
  }
}

function orderSelected(): void {
  const car = selectedCar.value;
  if (!car || car.status !== 'free') return;
  if (!authStore.state.token) {
    void router.push({ name: 'login', query: { redirect: `/carshare?fleet=${car.id}` } });
    return;
  }
  ordering.value = true;
  note.value = onePoint.value
    ? 'Машина останется на месте, пока заявка не отправлена.'
    : 'Кликните по карте, куда её подать. Пока заявка не отправлена, машина свободна.';
}

async function submitOrder(): Promise<void> {
  const car = selectedCar.value;
  if (!car || car.status !== 'free' || orderBusy.value) return;
  if (!onePoint.value && !dropPoint.value) {
    note.value = 'Сначала кликните по карте, куда подать технику.';
    return;
  }
  orderBusy.value = true;
  note.value = '';
  try {
    const types = await getTransportTypes();
    const transport = types.find((item) => item.name === transportByKind[car.kind]);
    if (!transport) {
      note.value = 'Для этой техники нет тарифа.';
      return;
    }
    const target = onePoint.value ? { lat: car.lat, lon: car.lon } : dropPoint.value!;
    const fromLabel = `Ижевск, ${car.model} ${car.plate}`;
    await apiPost('/orders', {
      cargo_name: cargoName.value.trim(),
      mode_transport_id: transport.id,
      single_location: onePoint.value,
      route_from: fromLabel,
      route_to: onePoint.value ? fromLabel : 'Ижевск, точка на карте',
      route_from_lat: car.lat,
      route_from_lng: car.lon,
      route_to_lat: target.lat,
      route_to_lng: target.lon,
      fleet_unit_id: Number(car.id),
    });
    ordering.value = false;
    note.value = 'Заявка создана. Теперь машина занята. Статус — в «Мои заказы».';
  } catch (error) {
    note.value = error instanceof ApiError ? error.message : 'Заявку не удалось отправить, машина всё ещё свободна.';
  } finally {
    orderBusy.value = false;
  }
}

function movePin(current: YandexGeoObject | null, point: { lat: number; lon: number } | null | undefined, label: string, preset: string): YandexGeoObject | null {
  if (!map || !yandex) return current;
  if (current) map.geoObjects.remove(current);
  if (!point) return null;
  const mark = new yandex.Placemark([point.lat, point.lon], { iconContent: label }, { preset });
  map.geoObjects.add(mark);
  return mark;
}

function syncPins(): void {
  originPin = movePin(originPin, props.origin, 'А', 'islands#yellowCircleIcon');
  const drop = props.destination || dropPoint.value;
  destinationPin = movePin(destinationPin, drop, 'Б', 'islands#blackCircleIcon');
}

watch(() => props.origin, syncPins);
watch(() => props.destination, syncPins);
watch(dropPoint, syncPins);

watch(() => props.routeCoords, (coords) => {
  if (!map || !yandex) return;
  if (orderRoute) {
    map.geoObjects.remove(orderRoute);
    orderRoute = null;
  }
  if (!coords || coords.length < 2) return;
  orderRoute = new yandex.Polyline(coords, {}, {
    strokeColor: '#1d4ed8',
    strokeWidth: 5,
    strokeOpacity: 0.85,
  });
  map.geoObjects.add(orderRoute);
}, { deep: true });

watch(() => props.selectedId, () => {
  ordering.value = Boolean(props.openOrder && selectedCar.value?.status === 'free');
  dropPoint.value = null;
  note.value = '';
});

function releaseSelected(): void {
  const car = selectedCar.value;
  if (!car || !props.feed.release(car.id)) return;
  note.value = 'Снова свободна и стоит на месте.';
}

defineExpose({ panTo, fit, focusUser });

onMounted(async () => {
  try {
    const ymaps = await loadYandexMaps();
    yandex = ymaps;
    if (!mapHost.value || !markerHost.value) return;
    userMarker = document.createElement('div');
    userMarker.className = 'user-marker';
    userMarker.hidden = true;
    userMarker.innerHTML = '<span></span><small>Вы</small>';
    markerHost.value.appendChild(userMarker);
    trackUser();
    map = new ymaps.Map(mapHost.value, {
      center: [56.85281, 53.211],
      zoom: 15,
      controls: [],
    }, {
      suppressMapOpenBlock: true,
      yandexMapDisablePoiInteractivity: true,
    });
    map.controls.add('zoomControl', { size: 'small', position: { right: 12, top: 12 } });
    const fit = () => {
      map?.container.fitToViewport();
      const pane = mapHost.value?.querySelector<HTMLElement>('[class*="ground-pane"]');
      if (pane && pane.clientHeight < 2 && mapHost.value) {
        pane.style.width = `${mapHost.value.clientWidth}px`;
        pane.style.height = `${mapHost.value.clientHeight}px`;
      }
    };
    requestAnimationFrame(fit);
    setTimeout(fit, 250);
    resizeObserver = new ResizeObserver(fit);
    if (mapHost.value) resizeObserver.observe(mapHost.value);
    map.events.add('click', (event) => {
      const point = pointFromClick(event);
      if (!point) return;
      emit('mapClick', point);
      if (!ordering.value || onePoint.value) return;
      dropPoint.value = point;
      note.value = 'Точка подачи отмечена. Можно подтверждать заказ.';
    });
    syncPins();
    frame = requestAnimationFrame(draw);
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Карта не открылась.';
  } finally {
    loading.value = false;
  }
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  cancelAnimationFrame(frame);
  if (watchId) navigator.geolocation.clearWatch(watchId);
  clearRoute();
  userMarker?.remove();
  if (originPin) map?.geoObjects.remove(originPin);
  if (destinationPin) map?.geoObjects.remove(destinationPin);
  nodes.forEach((node) => node.remove());
  nodes.clear();
  map?.destroy();
  map = null;
});
</script>

<template>
  <div class="carshare-map-wrap">
    <div ref="mapHost" class="carshare-map"></div>
    <div ref="markerHost" class="carshare-markers"></div>
    <p v-if="loading" class="carshare-map-note">Открываем карту Ижевска…</p>
    <p v-else-if="errorMessage" class="carshare-map-note" role="alert">{{ errorMessage }}</p>
    <div class="carshare-float">
      <slot />
    </div>
    <article v-if="selectedCar" ref="popupEl" class="fleet-popup" :class="{ 'is-ordering': ordering }" :data-status="selectedCar.status">
      <button class="fleet-popup-close" type="button" aria-label="Закрыть" @click="emit('select', '')">×</button>
      <img :src="selectedCar.image" :alt="selectedCar.kindLabel" />
      <div>
        <strong>{{ selectedCar.model }}</strong>
        <p>{{ selectedCar.plate }}</p>
        <p v-if="selectedCar.driverName">Водитель {{ selectedCar.driverName }}</p>
        <p class="fleet-popup-status">{{ statusLabels[selectedCar.status] }}</p>
        <p>{{ selectedCar.specs.join(' · ') }}</p>
        <p>{{ selectedCar.priceLabel }} · {{ selectedCar.landingLabel }}</p>
        <p v-if="routeInfo" class="fleet-popup-note">{{ routeInfo }}</p>
        <p v-if="note" class="fleet-popup-note">{{ note }}</p>
        <button class="button button-outline" type="button" :disabled="routeBusy" @click="buildRoute">
          {{ routeBusy ? 'Строим…' : 'Маршрут' }}
        </button>
        <form v-if="canOrder && ordering" class="fleet-order" @submit.prevent="submitOrder">
          <label>
            Что везти
            <input v-model="cargoName" required maxlength="255" placeholder="Мебель, стройматериалы" />
          </label>
          <label class="fleet-order-check">
            <input v-model="onePoint" type="checkbox" />
            Работа на месте машины
          </label>
          <button class="button button-yellow" type="submit" :disabled="orderBusy">
            {{ orderBusy ? 'Отправляем…' : 'Подтвердить заказ' }}
          </button>
          <button class="button button-outline" type="button" @click="ordering = false">Назад</button>
        </form>
        <template v-else-if="canOrder">
          <button v-if="selectedCar.heldByDemo" class="button button-outline" type="button" @click="releaseSelected">Освободить</button>
          <button v-else class="button button-yellow" type="button" :disabled="selectedCar.status !== 'free'" @click="orderSelected">
            {{ selectedCar.status === 'free' ? 'Заказать' : 'Занята' }}
          </button>
        </template>
      </div>
    </article>
  </div>
</template>
