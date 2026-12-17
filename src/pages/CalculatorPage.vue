<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import MapPicker from '../components/MapPicker.vue';
import { apiPost, ApiError, getTransportTypes } from '../services/api.ts';
import { authStore } from '../stores/auth.ts';
import type { Order, TransportType } from '../types/api.ts';
import type { MapPoint, RoutePoints } from '../types/map.ts';

interface OrderResponse {
  order: Order;
}

interface CalculatorDraft {
  cargoName: string;
  transportId: string;
  routeFrom: string;
  routeTo: string;
  cargoType: 'consolidated' | 'non_consolidated';
  singleLocation: boolean;
  points: RoutePoints;
}

const draftStorageKey = 'yastreb-calculator-draft';
const route = useRoute();
const router = useRouter();
const transportTypes = ref<TransportType[]>([]);
const isLoadingTransports = ref(true);
const transportError = ref('');
const errorMessage = ref('');
const isSubmitting = ref(false);
const orderResult = ref<Order | null>(null);
const points = ref<RoutePoints>({ from: null, to: null });
const form = reactive<Omit<CalculatorDraft, 'points'>>({
  cargoName: '',
  transportId: '',
  routeFrom: '',
  routeTo: '',
  cargoType: 'consolidated',
  singleLocation: false,
});
const activeRole = computed(() => authStore.state.user?.active_role);
const routeCoordinates = computed<[number, number][]>(() =>
  orderResult.value?.route_geometry?.coordinates.map(([longitude, latitude]) => [latitude, longitude]) || [],
);

function isMapPoint(value: unknown): value is MapPoint {
  if (!value || typeof value !== 'object') return false;
  const point = value as Record<string, unknown>;
  return typeof point.lat === 'number' && typeof point.lng === 'number';
}

function isCalculatorDraft(value: unknown): value is CalculatorDraft {
  if (!value || typeof value !== 'object') return false;
  const draft = value as Record<string, unknown>;
  if (
    typeof draft.cargoName !== 'string'
    || typeof draft.transportId !== 'string'
    || typeof draft.routeFrom !== 'string'
    || typeof draft.routeTo !== 'string'
    || typeof draft.singleLocation !== 'boolean'
    || (draft.cargoType !== 'consolidated' && draft.cargoType !== 'non_consolidated')
  ) return false;

  if (!draft.points || typeof draft.points !== 'object') return false;
  const routePoints = draft.points as Record<string, unknown>;
  return (routePoints.from === null || isMapPoint(routePoints.from))
    && (routePoints.to === null || isMapPoint(routePoints.to));
}

function restoreDraft(): void {
  const saved = sessionStorage.getItem(draftStorageKey);
  if (!saved) return;

  try {
    const parsed: unknown = JSON.parse(saved);
    if (!isCalculatorDraft(parsed)) throw new Error('Черновик калькулятора повреждён.');
    Object.assign(form, {
      cargoName: parsed.cargoName,
      transportId: parsed.transportId,
      routeFrom: parsed.routeFrom,
      routeTo: parsed.routeTo,
      cargoType: parsed.cargoType,
      singleLocation: parsed.singleLocation,
    });
    points.value = parsed.points;
    sessionStorage.removeItem(draftStorageKey);
  } catch (error) {
    sessionStorage.removeItem(draftStorageKey);
    errorMessage.value = error instanceof Error ? error.message : 'Не удалось восстановить черновик заказа.';
  }
}

function saveDraft(): void {
  const draft: CalculatorDraft = { ...form, points: points.value };
  sessionStorage.setItem(draftStorageKey, JSON.stringify(draft));
}

function validate(): string | null {
  if (!form.cargoName.trim()) return 'Укажите, что нужно перевезти.';
  if (!form.transportId) return 'Выберите тип спецтехники.';
  if (!form.routeFrom.trim() || (!form.singleLocation && !form.routeTo.trim())) {
    return 'Укажите адрес отправления и доставки.';
  }
  if (!points.value.from) return 'Отметьте точку отправления на карте.';
  if (!form.singleLocation && !points.value.to) return 'Отметьте точку доставки на карте.';
  return null;
}

function transportImage(name: string): string {
  const normalized = name.toLocaleLowerCase('ru-RU');
  if (normalized.includes('газел')) return '/images/van.png';
  if (normalized.includes('5-тон')) return '/images/truck.png';
  if (normalized.includes('трактор')) return '/images/wagon.png';
  if (normalized.includes('эваку')) return '/images/car.png';
  if (normalized.includes('манипулятор')) return '/images/truck.png';
  return '/images/minivan.png';
}

function price(value: number): string {
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    maximumFractionDigits: 0,
  }).format(value);
}

async function loadTransportTypes(): Promise<void> {
  isLoadingTransports.value = true;
  transportError.value = '';
  try {
    transportTypes.value = await getTransportTypes();
  } catch (error) {
    transportError.value = error instanceof Error ? error.message : 'Не удалось загрузить каталог техники.';
  } finally {
    isLoadingTransports.value = false;
  }
}

async function submitOrder(): Promise<void> {
  errorMessage.value = validate() || '';
  if (errorMessage.value) return;

  if (!authStore.state.token) {
    saveDraft();
    await router.push({ name: 'login', query: { redirect: route.fullPath } });
    return;
  }

  isSubmitting.value = true;
  try {
    const user = authStore.state.user || await authStore.loadProfile();
    if (user.active_role !== 'customer') {
      errorMessage.value = 'Переключитесь в режим заказчика, чтобы создать заказ.';
      return;
    }

    const origin = points.value.from!;
    const destination = form.singleLocation ? origin : points.value.to!;
    const response = await apiPost<OrderResponse>('/orders', {
      cargo_name: form.cargoName.trim(),
      mode_transport_id: Number(form.transportId),
      cargo_type: form.cargoType,
      single_location: form.singleLocation,
      route_from: form.routeFrom.trim(),
      route_to: form.singleLocation ? form.routeFrom.trim() : form.routeTo.trim(),
      route_from_lat: origin.lat,
      route_from_lng: origin.lng,
      route_to_lat: destination.lat,
      route_to_lng: destination.lng,
    });
    orderResult.value = response.order;
    sessionStorage.removeItem(draftStorageKey);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      authStore.clear();
      saveDraft();
      await router.push({ name: 'login', query: { redirect: route.fullPath } });
      return;
    }
    errorMessage.value = error instanceof ApiError
      ? error.message
      : 'Не удалось рассчитать маршрут и создать заказ. Проверьте подключение и повторите попытку.';
  } finally {
    isSubmitting.value = false;
  }
}

onMounted(() => {
  restoreDraft();
  void loadTransportTypes();
});
</script>

<template>
  <section class="calculator-stage">
    <div class="calculator-page section-wrap">
      <div class="workspace-heading">
        <div>
          <p class="eyebrow">Заказ перевозки</p>
          <h1>Калькулятор</h1>
          <p>Укажите маршрут и транспорт — после отправки появятся расстояние, время и стоимость.</p>
        </div>
        <RouterLink class="button button-outline" to="/">На главную</RouterLink>
      </div>

      <div class="calculator-page-grid">
        <form v-if="!orderResult" class="workspace-card calculator-workspace" @submit.prevent="submitOrder">
          <div class="calculator-tabs" role="tablist" aria-label="Тип услуги">
            <button class="active" type="button" role="tab" aria-selected="true">Перевозка</button>
            <button type="button" role="tab" aria-selected="false" disabled>Грузчики</button>
          </div>

          <div class="form-grid">
            <label class="form-field">
              <span>Откуда</span>
              <input v-model="form.routeFrom" maxlength="255" placeholder="Адрес отправления" required />
            </label>
            <label class="form-field">
              <span>Куда</span>
              <input
                v-model="form.routeTo"
                maxlength="255"
                placeholder="Адрес доставки"
                :required="!form.singleLocation"
                :disabled="form.singleLocation"
              />
            </label>
            <label class="form-field form-grid-wide">
              <span>Что перевозим?</span>
              <input v-model="form.cargoName" maxlength="255" placeholder="Например, мебель или стройматериалы" required />
            </label>
          </div>

          <label class="checkbox-row">
            <input v-model="form.singleLocation" type="checkbox" />
            <span>Работы в одной точке</span>
          </label>

          <div class="form-section-heading">
            <h2>Выберите спецтехнику</h2>
            <span v-if="isLoadingTransports">Загружаем каталог…</span>
            <button v-else-if="transportError" class="inline-button" type="button" @click="loadTransportTypes">Повторить загрузку</button>
          </div>
          <p v-if="transportError" class="form-error" role="alert">{{ transportError }}</p>
          <div v-else class="calculator-vehicle-options">
            <label
              v-for="transport in transportTypes"
              :key="transport.id"
              :class="{ selected: form.transportId === String(transport.id) }"
            >
              <input v-model="form.transportId" type="radio" name="calc-vehicle" :value="String(transport.id)" :disabled="isLoadingTransports" />
              <img :src="transportImage(transport.name)" alt="" />
              <span>{{ transport.name }}</span>
            </label>
          </div>

          <label class="form-field cargo-type-field">
            <span>Тип груза</span>
            <select v-model="form.cargoType">
              <option value="consolidated">Сборный груз</option>
              <option value="non_consolidated">Отдельная машина</option>
            </select>
          </label>

          <div class="calculator-map-instructions">
            <strong>Отметьте точки на карте</strong>
            <span>Сначала выберите отправление, затем доставку. Запрос маршрута до нажатия кнопки не выполняется.</span>
          </div>

          <p v-if="activeRole && activeRole !== 'customer'" class="info-banner">
            Для создания заказа переключитесь в режим заказчика в <RouterLink to="/profile">профиле</RouterLink>.
          </p>
          <p v-if="errorMessage" class="form-error" role="alert">{{ errorMessage }}</p>
          <div class="calculator-submit-row">
            <button class="button button-yellow calculator-disabled-submit" type="submit" :disabled="isSubmitting || isLoadingTransports || !!transportError">
              {{ isSubmitting ? 'Рассчитываем маршрут…' : 'Рассчитать и создать заказ' }}
            </button>
            <span>Отправка создаст активный заказ и опубликует его для водителей.</span>
          </div>
        </form>

        <section v-else class="workspace-card calculator-result" aria-live="polite">
          <span class="result-check">✓</span>
          <p class="eyebrow eyebrow-dark">Заказ создан</p>
          <h2>Маршрут рассчитан</h2>
          <p class="result-order-number">Заказ №{{ orderResult.id }} отправлен водителям.</p>
          <div class="result-metrics">
            <div><span>Расстояние</span><strong>{{ Number(orderResult.distance_kilometers).toLocaleString('ru-RU') }} км</strong></div>
            <div><span>Время в пути</span><strong>{{ orderResult.duration_minutes }} мин</strong></div>
            <div><span>Стоимость</span><strong>{{ price(orderResult.price_rub) }}</strong></div>
          </div>
          <RouterLink class="button button-yellow" :to="{ name: 'orders', query: { created: String(orderResult.id) } }">
            Перейти к заказу <span>→</span>
          </RouterLink>
        </section>

        <aside class="calculator-map-column">
          <div class="workspace-card calculator-route-card">
            <div class="form-section-heading">
              <h2>Маршрут</h2>
              <span>{{ orderResult ? 'Рассчитан' : 'Выберите точки на карте' }}</span>
            </div>
            <MapPicker v-model="points" :readonly="isSubmitting || !!orderResult" :route="routeCoordinates" />
          </div>
          <div v-if="!orderResult" class="workspace-card calculator-summary">
            <h2>Расчёт стоимости</h2>
            <p>Расстояние, время и цена появятся после одного финального запроса.</p>
            <div class="summary-row"><span>Расстояние</span><strong>—</strong></div>
            <div class="summary-row"><span>Время в пути</span><strong>—</strong></div>
            <div class="summary-row"><span>Стоимость</span><strong>—</strong></div>
          </div>
        </aside>
      </div>
      <p class="calculator-api-note">
        Расчёт выполняется только после отправки формы. Текущий API создаёт заказ и рассчитывает маршрут на сервере через OSRM.
      </p>
    </div>
  </section>
</template>
