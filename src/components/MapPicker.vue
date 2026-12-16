<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import L from 'leaflet';
import type { MapPoint, RoutePoints } from '../types/map';

const props = defineProps<{
  modelValue: RoutePoints;
  readonly?: boolean;
  route?: [number, number][];
}>();
const emit = defineEmits<{ 'update:modelValue': [points: RoutePoints] }>();

const mapElement = ref<HTMLDivElement | null>(null);
const target = ref<'from' | 'to'>('from');
const mapPoints = ref<RoutePoints>({ ...props.modelValue });
let map: L.Map | null = null;
let followed = false;
let originMarker: L.CircleMarker | null = null;
let destinationMarker: L.CircleMarker | null = null;
let routeLine: L.Polyline | null = null;

function drawRoute(): void {
  if (!map) return;
  routeLine?.remove();
  routeLine = null;
  if (!props.route || props.route.length < 2) return;

  routeLine = L.polyline(props.route, { color: '#236fa1', weight: 5, opacity: 0.85 }).addTo(map);
  map.fitBounds(routeLine.getBounds(), { padding: [24, 24] });
}

function drawMarkers(): void {
  if (!map) return;
  originMarker?.remove();
  destinationMarker?.remove();

  if (mapPoints.value.from) {
    originMarker = L.circleMarker([mapPoints.value.from.lat, mapPoints.value.from.lng], {
      radius: 8,
      color: '#171717',
      weight: 3,
      fillColor: '#ffd400',
      fillOpacity: 1,
    }).bindTooltip('А — отправление').addTo(map);
  }
  if (mapPoints.value.to) {
    destinationMarker = L.circleMarker([mapPoints.value.to.lat, mapPoints.value.to.lng], {
      radius: 8,
      color: '#fff',
      weight: 3,
      fillColor: '#171717',
      fillOpacity: 1,
    }).bindTooltip('Б — доставка').addTo(map);
  }
  drawRoute();
}

function selectPoint(point: MapPoint): void {
  mapPoints.value = { ...mapPoints.value, [target.value]: point };
  emit('update:modelValue', mapPoints.value);
  if (target.value === 'from' && !mapPoints.value.to) target.value = 'to';
  drawMarkers();
}

watch(
  () => props.modelValue,
  (points) => {
    mapPoints.value = { ...points };
    drawMarkers();
    const next = points.from || points.to;
    if (map && next && !followed) {
      followed = true;
      map.setView([next.lat, next.lng], Math.max(map.getZoom(), 14));
    }
  },
  { deep: true },
);
watch(() => props.route, drawRoute, { deep: true });

onMounted(() => {
  if (!mapElement.value) return;

  const focus = props.modelValue.from || props.modelValue.to;
  map = L.map(mapElement.value, { scrollWheelZoom: false }).setView(
    focus ? [focus.lat, focus.lng] : [56.85281, 53.211],
    focus ? 14 : 12,
  );
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap',
  }).addTo(map);
  if (!props.readonly) {
    map.on('click', (event: L.LeafletMouseEvent) => {
      selectPoint({ lat: Number(event.latlng.lat.toFixed(6)), lng: Number(event.latlng.lng.toFixed(6)) });
    });
  }
  drawMarkers();
  window.setTimeout(() => map?.invalidateSize(), 100);
});

onBeforeUnmount(() => {
  map?.remove();
  map = null;
});
</script>

<template>
  <div class="map-picker">
    <div v-if="!readonly" class="map-picker-toolbar">
      <span>Выберите на карте:</span>
      <button type="button" :class="{ active: target === 'from' }" @click="target = 'from'">
        <i>А</i> Отправление
      </button>
      <button type="button" :class="{ active: target === 'to' }" @click="target = 'to'">
        <i>Б</i> Доставка
      </button>
      <button
        class="map-reset"
        type="button"
        @click="mapPoints = { from: null, to: null }; emit('update:modelValue', mapPoints); drawMarkers()"
      >
        Очистить
      </button>
    </div>
    <div ref="mapElement" class="map-canvas" role="application" aria-label="Карта для выбора точек маршрута"></div>
    <div class="map-coordinates" aria-live="polite">
      <span>А: {{ mapPoints.from ? `${mapPoints.from.lat}, ${mapPoints.from.lng}` : 'не выбрано' }}</span>
      <span>Б: {{ mapPoints.to ? `${mapPoints.to.lat}, ${mapPoints.to.lng}` : 'не выбрано' }}</span>
    </div>
  </div>
</template>
