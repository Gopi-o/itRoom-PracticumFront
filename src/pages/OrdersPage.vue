<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { apiGet, apiPut, ApiError, getTransportTypes } from '../services/api';
import { authStore } from '../stores/auth';
import type { Order, TransportType, Vehicle } from '../types/api';

interface CollectionResponse<T> {
  data: T[];
}

interface OrderDraft {
  vehicleId: string;
  offerPrice: number | null;
  offerDuration: number | null;
}

const props = withDefaults(defineProps<{
  audience?: 'customer' | 'driver' | 'loader';
  embedded?: boolean;
}>(), {
  embedded: false,
});

const route = useRoute();
const activeOrders = ref<Order[]>([]);
const archivedOrders = ref<Order[]>([]);
const transports = ref<TransportType[]>([]);
const activeError = ref('');
const archiveError = ref('');
const actionError = ref('');
const isLoading = ref(true);
const isArchiveLoading = ref(true);
const isUpdating = ref(false);
const activeTab = ref<'active' | 'archive'>('active');
const offeringOrderId = ref<number | null>(null);
const offerDrafts = reactive<Record<number, OrderDraft>>({});
const user = computed(() => authStore.state.user);
const isDriver = computed(() => (props.audience || user.value?.active_role) === 'driver');
const isLoader = computed(() => (props.audience || user.value?.active_role) === 'loader');
const vehicles = computed<Vehicle[]>(() => user.value?.vehicles || []);
const createdOrderId = computed(() => String(route.query.created || ''));

const statuses: Record<Order['status'], string> = {
  searching: 'Поиск',
  offered: 'Ожидание от заказчика',
  assigned: 'Водитель принял, созвонитесь',
  in_progress: 'Водитель едет',
  completed: 'Выполнен',
  cancelled: 'Отменён',
  paid: 'Оплачен',
};

function statusLabel(order: Order): string {
  return order.paid_at ? 'Оплачен' : statuses[order.status];
}

function vehiclesFor(order: Order): Vehicle[] {
  return vehicles.value.filter((vehicle) => vehicle.mode_transports_id === order.mode_transport_id);
}

function price(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(value);
}

function transportName(id: number): string {
  return transports.value.find((transport) => transport.id === id)?.name || 'Транспорт';
}

function dateLabel(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function draftFor(order: Order): OrderDraft {
  if (!offerDrafts[order.id]) {
    const match = vehiclesFor(order)[0];
    offerDrafts[order.id] = {
      vehicleId: match ? String(match.id) : '',
      offerPrice: order.price_rub,
      offerDuration: order.duration_minutes,
    };
  }
  return offerDrafts[order.id];
}

async function loadOrders(): Promise<void> {
  isLoading.value = true;
  activeError.value = '';
  try {
    const path = isDriver.value ? '/driver/orders' : '/orders';
    const response = await apiGet<CollectionResponse<Order>>(path);
    activeOrders.value = response.data;
  } catch (error) {
    activeError.value = error instanceof ApiError
      ? error.message
      : 'Не удалось загрузить заказы.';
  } finally {
    isLoading.value = false;
  }
}

async function loadArchive(): Promise<void> {
  isArchiveLoading.value = true;
  archiveError.value = '';
  try {
    const response = await apiGet<CollectionResponse<Order>>('/orders/archive');
    archivedOrders.value = response.data;
  } catch (error) {
    archiveError.value = error instanceof ApiError
      ? error.message
      : 'Не удалось загрузить архив заказов.';
  } finally {
    isArchiveLoading.value = false;
  }
}

async function updateOrder(order: Order, status: Order['status']): Promise<void> {
  actionError.value = '';
  isUpdating.value = true;
  const draft = draftFor(order);
  const payload = status === 'offered'
    ? {
        status,
        vehicle_id: Number(draft.vehicleId),
        offer_price_rub: draft.offerPrice,
        ...(draft.offerDuration ? { offer_duration_minutes: draft.offerDuration } : {}),
      }
    : { status };

  try {
    const path = isDriver.value ? `/driver/orders/${order.id}` : `/orders/${order.id}`;
    await apiPut(path, payload);
    offeringOrderId.value = null;
    await Promise.all([loadOrders(), loadArchive()]);
  } catch (error) {
    actionError.value = error instanceof ApiError ? error.message : 'Не удалось обновить заказ.';
  } finally {
    isUpdating.value = false;
  }
}

onMounted(async () => {
  try {
    transports.value = await getTransportTypes();
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : 'Не удалось загрузить каталог техники.';
  }
  await Promise.all([loadOrders(), loadArchive()]);
});
</script>

<template>
  <section :class="embedded ? 'cabinet-orders' : 'workspace-page section-wrap'">
    <div class="workspace-heading">
      <div>
        <p class="eyebrow eyebrow-dark">Личный кабинет</p>
        <h1>Мои заказы</h1>
        <p>Следите за текущими заказами и историей выполненных перевозок.</p>
      </div>
      <RouterLink v-if="!isDriver" class="button button-yellow" to="/carshare">Заказать на карте <span>→</span></RouterLink>
      <RouterLink v-else class="button button-yellow" to="/driver-line">Заказы на линии <span>→</span></RouterLink>
    </div>

    <p v-if="createdOrderId" class="success-banner" role="status">
      Заказ №{{ createdOrderId }} создан и опубликован для водителей.
    </p>
    <p v-if="isLoader" class="api-capability-note">
      Здесь заказы, где клиент попросил грузчиков. Кто первый нажмёт «Взять», тот и назначен.
    </p>

    <div class="orders-tabs" role="tablist" aria-label="Заказы">
      <button :class="{ active: activeTab === 'active' }" type="button" role="tab" :aria-selected="activeTab === 'active'" @click="activeTab = 'active'">
        Текущие <span>{{ activeOrders.length }}</span>
      </button>
      <button :class="{ active: activeTab === 'archive' }" type="button" role="tab" :aria-selected="activeTab === 'archive'" @click="activeTab = 'archive'">
        Архив <span>{{ archivedOrders.length }}</span>
      </button>
    </div>

    <p v-if="actionError" class="form-error workspace-error" role="alert">{{ actionError }}</p>

    <div v-if="activeTab === 'active'">
      <p v-if="isLoading" class="inline-state" role="status">Загружаем заказы…</p>
      <div v-else-if="activeError" class="inline-state state-error" role="alert">
        <span>{{ activeError }}</span>
        <RouterLink v-if="isDriver && !user?.driver_state?.is_online" class="text-link" to="/driver-line">Выйти на линию →</RouterLink>
        <button v-else class="text-link" type="button" @click="loadOrders">Повторить <span>↻</span></button>
      </div>
      <p v-else-if="!activeOrders.length" class="empty-state">Активных заказов пока нет.</p>
      <div v-else class="orders-list">
        <article v-for="order in activeOrders" :key="order.id" class="order-card">
          <div class="order-card-top">
            <div>
              <span class="order-number">Заказ №{{ order.id }}</span>
              <span class="status-chip" :class="`status-${order.paid_at ? 'paid' : order.status}`">{{ statusLabel(order) }}</span>
            </div>
            <span class="order-date">{{ dateLabel(order.created_at) }}</span>
          </div>
          <div class="order-route">
            <span class="route-point"><i>А</i>{{ order.route_from }}</span>
            <span class="route-line"></span>
            <span class="route-point"><i>Б</i>{{ order.route_to }}</span>
          </div>
          <div class="order-details">
            <span>{{ transportName(order.mode_transport_id) }}</span>
            <span>{{ order.cargo_name }}</span>
            <span>{{ order.distance_kilometers }} км</span>
          </div>
          <div class="order-price">
            <span>Стоимость</span>
            <strong>{{ price(order.offer_price_rub ?? order.price_rub) }}</strong>
            <small v-if="order.offer_duration_minutes">подача {{ order.offer_duration_minutes }} мин</small>
          </div>
          <p v-if="order.driver && !isDriver" class="order-person">
            Водитель: {{ order.driver.name }} {{ order.driver.surname }}
            <a v-if="order.driver.phone" :href="`tel:${order.driver.phone}`">{{ order.driver.phone }}</a>
            Созвонитесь и договоритесь о времени. Оплата наличными.
          </p>
          <p v-if="order.loader" class="order-person">
            Грузчик: {{ order.loader.name }} {{ order.loader.surname }}
          </p>
          <p v-else-if="order.loaders_count" class="order-person">
            Нужны грузчики: {{ order.loaders_count }}
          </p>
          <p v-if="order.client && isDriver" class="order-person">
            Заказчик: {{ order.client.name }} {{ order.client.surname }}
            <a v-if="order.client.phone" :href="`tel:${order.client.phone}`">{{ order.client.phone }}</a>
            Созвонитесь и договоритесь о времени. Оплата наличными.
          </p>

          <div v-if="isDriver && order.status === 'searching'" class="order-actions">
            <button class="button button-yellow" type="button" @click="offeringOrderId = offeringOrderId === order.id ? null : order.id">
              Предложить цену
            </button>
            <form v-if="offeringOrderId === order.id" class="offer-form" @submit.prevent="updateOrder(order, 'offered')">
              <label class="form-field">
                <span>Мой автомобиль</span>
                <select v-model="draftFor(order).vehicleId" required>
                  <option value="" disabled>Выберите технику</option>
                  <option v-for="vehicle in vehiclesFor(order)" :key="vehicle.id" :value="String(vehicle.id)">
                    {{ vehicle.mark }} {{ vehicle.model }}
                  </option>
                </select>
              </label>
              <label class="form-field">
                <span>Цена, ₽</span>
                <input v-model.number="draftFor(order).offerPrice" type="number" min="1" required />
              </label>
              <label class="form-field">
                <span>Время, минут</span>
                <input v-model.number="draftFor(order).offerDuration" type="number" min="1" />
              </label>
              <button class="button button-yellow" type="submit" :disabled="isUpdating || !vehiclesFor(order).length">
                {{ isUpdating ? 'Отправляем…' : 'Отправить предложение' }}
              </button>
              <RouterLink v-if="!vehicles.length" class="text-link" to="/profile">Сначала добавьте транспорт</RouterLink>
            </form>
          </div>
          <div v-else-if="isDriver && order.status === 'assigned'" class="order-actions">
            <button class="button button-yellow" type="button" :disabled="isUpdating" @click="updateOrder(order, 'in_progress')">Начать заказ</button>
          </div>
          <div v-else-if="isDriver && order.status === 'in_progress'" class="order-actions">
            <button class="button button-yellow" type="button" :disabled="isUpdating" @click="updateOrder(order, 'completed')">Завершить заказ</button>
          </div>
          <div v-else-if="isLoader && !order.loader" class="order-actions">
            <button class="button button-yellow" type="button" :disabled="isUpdating" @click="updateOrder(order, 'searching')">Взять заказ</button>
          </div>
          <div v-else-if="!isDriver && order.status === 'offered'" class="order-actions">
            <button class="button button-yellow" type="button" :disabled="isUpdating" @click="updateOrder(order, 'assigned')">Принять предложение</button>
            <button class="button button-outline" type="button" :disabled="isUpdating" @click="updateOrder(order, 'searching')">Искать другого</button>
          </div>
          <div v-else-if="!isDriver && ['searching', 'offered', 'assigned'].includes(order.status)" class="order-actions">
            <button class="button button-outline" type="button" :disabled="isUpdating" @click="updateOrder(order, 'cancelled')">Отменить заказ</button>
          </div>
        </article>
      </div>
    </div>

    <div v-else>
      <p v-if="isArchiveLoading" class="inline-state" role="status">Загружаем архив…</p>
      <p v-else-if="archiveError" class="inline-state state-error" role="alert">{{ archiveError }}</p>
      <p v-else-if="!archivedOrders.length" class="empty-state">В архиве пока нет выполненных или отменённых заказов.</p>
      <div v-else class="orders-list">
        <article v-for="order in archivedOrders" :key="order.id" class="order-card order-card-archived">
          <div class="order-card-top">
            <div>
              <span class="order-number">Заказ №{{ order.id }}</span>
              <span class="status-chip" :class="`status-${order.paid_at ? 'paid' : order.status}`">{{ statusLabel(order) }}</span>
            </div>
            <strong>{{ price(order.price_rub) }}</strong>
          </div>
          <div class="order-route">
            <span class="route-point"><i>А</i>{{ order.route_from }}</span>
            <span class="route-line"></span>
            <span class="route-point"><i>Б</i>{{ order.route_to }}</span>
          </div>
          <div class="order-details">
            <span>{{ transportName(order.mode_transport_id) }}</span>
            <span>{{ order.cargo_name }}</span>
            <span>{{ dateLabel(order.created_at) }}</span>
          </div>
          <div v-if="!isDriver && order.status === 'completed' && !order.paid_at" class="order-actions">
            <p class="order-person">Оплата наличными при встрече.</p>
            <button class="button button-yellow" type="button" :disabled="isUpdating" @click="updateOrder(order, 'paid')">Оплатил наличными</button>
          </div>
        </article>
      </div>
    </div>
    <p class="api-capability-note orders-note">Оплата наличными. После принятия заказа заказчик и водитель созваниваются и договариваются о времени.</p>
  </section>
</template>
