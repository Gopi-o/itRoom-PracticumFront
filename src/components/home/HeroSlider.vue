<script setup lang="ts">
import { computed, ref } from 'vue';
import type { TransportType } from '../../types/api';

const props = defineProps<{
  transports: TransportType[];
}>();

const emit = defineEmits<{
  search: [payload: { from: string; to: string; transportId: string }];
}>();

const slides = [
  {
    kicker: 'Грузоперевозки и услуги спецтехники',
    title: 'БЫСТРЫЕ И БЕЗОПАСНЫЕ ГРУЗОПЕРЕВОЗКИ',
    description: 'Подберём машину и исполнителя для вашего маршрута.',
    image: '/images/banner.png',
    position: '62% center',
    isVehicle: false,
  },
  {
    kicker: 'Техника для любых задач',
    title: 'НУЖНА СПЕЦТЕХНИКА? МЫ УЖЕ ИЩЕМ',
    description: 'Газель, эвакуатор, манипулятор и другие виды техники.',
    image: '/images/truck.png',
    position: 'center center',
    isVehicle: true,
  },
];

const activeSlide = ref(0);
const from = ref('');
const to = ref('');
const transportId = ref('');
const currentSlide = computed(() => slides[activeSlide.value]);

function moveSlide(direction: number): void {
  activeSlide.value = (activeSlide.value + direction + slides.length) % slides.length;
}

function submitSearch(): void {
  emit('search', { from: from.value.trim(), to: to.value.trim(), transportId: transportId.value });
}

function transportImage(name: string): string {
  const normalized = name.toLocaleLowerCase('ru-RU');
  if (normalized.includes('газел')) return '/images/van.png';
  if (normalized.includes('5-тон')) return '/images/truck.png';
  if (normalized.includes('эваку')) return '/images/car.png';
  if (normalized.includes('трактор')) return '/images/wagon.png';
  if (normalized.includes('манипулятор')) return '/images/truck.png';
  return '/images/minivan.png';
}
</script>

<template>
  <section class="hero">
    <img
      class="hero-image"
      :class="{ 'hero-image-vehicle': currentSlide.isVehicle }"
      :src="currentSlide.image"
      :alt="currentSlide.isVehicle ? 'Грузовой автомобиль для перевозок' : 'Водитель готовит автомобиль к перевозке'"
      :style="currentSlide.isVehicle ? undefined : { objectPosition: currentSlide.position }"
    />
    <div class="hero-shade"></div>
    <div class="hero-inner">
      <form class="booking-card" @submit.prevent="submitSearch">
        <p class="booking-title">Подберите спецтехнику</p>
        <div v-if="props.transports.length" class="booking-transport-grid" aria-label="Выберите тип спецтехники">
          <button
            v-for="transport in props.transports"
            :key="transport.id"
            class="booking-transport-option"
            :class="{ selected: transportId === String(transport.id) }"
            type="button"
            :aria-pressed="transportId === String(transport.id)"
            @click="transportId = String(transport.id)"
          >
            <img :src="transportImage(transport.name)" alt="" />
            <span>{{ transport.name }}</span>
          </button>
        </div>
        <p v-else class="booking-catalog-note">Выберите адреса — доступную технику подберём по маршруту.</p>
        <label class="booking-field">
          <span class="field-marker marker-from">А</span>
          <input v-model="from" required placeholder="Откуда забрать груз?" aria-label="Адрес отправления" autocomplete="street-address" />
        </label>
        <label class="booking-field">
          <span class="field-marker marker-to">Б</span>
          <input v-model="to" required placeholder="Куда доставить?" aria-label="Адрес доставки" autocomplete="street-address" />
        </label>
        <button class="button button-yellow booking-submit" type="submit">
          Найти исполнителя
          <span aria-hidden="true">→</span>
        </button>
        <p class="booking-note">Без звонков и долгого ожидания</p>
      </form>

      <div class="hero-copy">
        <p class="hero-kicker">{{ currentSlide.kicker }}</p>
        <h1>{{ currentSlide.title }}</h1>
        <p>{{ currentSlide.description }}</p>
        <RouterLink class="button button-yellow hero-cta" to="/carshare">
          Подобрать спецтехнику
          <span aria-hidden="true">→</span>
        </RouterLink>
      </div>
    </div>

    <div class="hero-controls">
      <button class="slider-arrow" type="button" aria-label="Предыдущий слайд" @click="moveSlide(-1)">←</button>
      <button
        v-for="(slide, index) in slides"
        :key="slide.title"
        class="slider-dot"
        :class="{ active: activeSlide === index }"
        type="button"
        :aria-label="`Слайд ${index + 1}`"
        :aria-pressed="activeSlide === index"
        @click="activeSlide = index"
      ></button>
      <button class="slider-arrow" type="button" aria-label="Следующий слайд" @click="moveSlide(1)">→</button>
    </div>
  </section>
</template>
