<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import BenefitsSection from '../components/home/BenefitsSection.vue';
import FaqSection from '../components/home/FaqSection.vue';
import HeroSlider from '../components/home/HeroSlider.vue';
import NewsSection from '../components/home/NewsSection.vue';
import PriceCalculator from '../components/home/PriceCalculator.vue';
import ReviewsSection from '../components/home/ReviewsSection.vue';
import VehicleCategories from '../components/home/VehicleCategories.vue';
import { getArticles, getReviews, getTransportTypes } from '../services/api.ts';
import type { Article, Review, TransportType } from '../types/api.ts';

const router = useRouter();
const transports = ref<TransportType[]>([]);
const articles = ref<Article[]>([]);
const reviews = ref<Review[]>([]);
const loading = reactive({ transports: true, articles: true, reviews: true });
const errors = reactive({ transports: '', articles: '', reviews: '' });

async function loadTransports(): Promise<void> {
  loading.transports = true;
  errors.transports = '';
  try {
    transports.value = await getTransportTypes();
  } catch (error) {
    errors.transports = error instanceof Error ? error.message : 'Не удалось загрузить каталог техники';
  } finally {
    loading.transports = false;
  }
}

async function loadArticles(): Promise<void> {
  loading.articles = true;
  errors.articles = '';
  try {
    articles.value = await getArticles();
  } catch (error) {
    errors.articles = error instanceof Error ? error.message : 'Не удалось загрузить новости';
  } finally {
    loading.articles = false;
  }
}

async function loadReviews(): Promise<void> {
  loading.reviews = true;
  errors.reviews = '';
  try {
    reviews.value = await getReviews();
  } catch (error) {
    errors.reviews = error instanceof Error ? error.message : 'Не удалось загрузить отзывы';
  } finally {
    loading.reviews = false;
  }
}

function searchDrivers(payload: { from: string; to: string; transportId: string }): void {
  void router.push({
    name: 'carshare',
    query: {
      ...(payload.from ? { from: payload.from } : {}),
      ...(payload.to ? { to: payload.to } : {}),
      ...(payload.transportId ? { transport_id: payload.transportId } : {}),
      ...(payload.transportId
        ? { transport_name: transports.value.find((transport) => String(transport.id) === payload.transportId)?.name }
        : {}),
    },
  });
}

onMounted(() => {
  void Promise.all([loadTransports(), loadArticles(), loadReviews()]);
});
</script>

<template>
  <div>
    <HeroSlider :transports="transports" @search="searchDrivers" />
    <nav class="quick-nav" aria-label="Разделы главной страницы">
      <a href="#vehicles">Найти спецтехнику</a>
      <a href="#prices">Цены</a>
      <RouterLink to="/carshare">Заказать</RouterLink>
      <a href="#news">Новости</a>
      <a href="#reviews">Отзывы</a>
    </nav>
    <VehicleCategories
      :transports="transports"
      :loading="loading.transports"
      :error="errors.transports"
      @retry="loadTransports"
    />
    <BenefitsSection />
    <PriceCalculator />
    <NewsSection
      :articles="articles"
      :loading="loading.articles"
      :error="errors.articles"
      @retry="loadArticles"
    />
    <ReviewsSection
      :reviews="reviews"
      :loading="loading.reviews"
      :error="errors.reviews"
      @retry="loadReviews"
    />
    <FaqSection />
  </div>
</template>
