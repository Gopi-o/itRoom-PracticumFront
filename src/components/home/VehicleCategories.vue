<script setup lang="ts">
import type { TransportType } from '../../types/api';

defineProps<{
  transports: TransportType[];
  loading: boolean;
  error: string;
}>();

const emit = defineEmits<{ retry: [] }>();

const images = ['/images/van.png', '/images/truck.png', '/images/minivan.png', '/images/wagon.png', '/images/car.png'];

function transportImage(transport: TransportType, index: number): string {
  const name = transport.name.toLowerCase();
  if (name.includes('газел') || name.includes('пикап')) return '/images/van.png';
  if (name.includes('эваку')) return '/images/car.png';
  if (name.includes('тракт')) return '/images/wagon.png';
  if (name.includes('тра')) return '/images/truck.png';
  return images[index % images.length];
}
</script>

<template>
  <section id="vehicles" class="vehicles-section section-wrap">
    <div class="section-title-row">
      <div>
        <p class="eyebrow eyebrow-dark">Подберём подходящую машину</p>
        <h2>Выберите спецтехнику</h2>
      </div>
      <RouterLink class="text-link" to="/carshare">Все машины на карте <span>→</span></RouterLink>
    </div>

    <p v-if="loading" class="inline-state" role="status">Загружаем каталог транспорта…</p>
    <div v-else-if="error" class="inline-state state-error" role="alert">
      <span>{{ error }}</span>
      <button class="text-link" type="button" @click="emit('retry')">Повторить <span>↻</span></button>
    </div>
    <div v-else-if="!transports.length" class="inline-state">В каталоге пока нет доступной техники.</div>
    <div v-else class="vehicle-grid">
      <article v-for="(transport, index) in transports.slice(0, 4)" :key="transport.id" class="vehicle-card">
        <RouterLink
          class="vehicle-card-link"
          :to="{ name: 'carshare', query: { transport_name: transport.name } }"
        >
          <h3>{{ transport.name }}</h3>
          <div class="vehicle-image">
            <img :src="transportImage(transport, index)" :alt="transport.name" />
          </div>
          <span class="button button-yellow vehicle-cta">Заказать <span aria-hidden="true">→</span></span>
        </RouterLink>
      </article>
    </div>
  </section>
</template>
