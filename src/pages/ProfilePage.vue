<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { isAccountRole, roleHome } from '../account/roles';
import CabinetIdentity from '../components/cabinet/CabinetIdentity.vue';
import { apiDelete, apiGet, apiPost, apiPut, ApiError, getTransportTypes, mediaUrl } from '../services/api';
import { authStore } from '../stores/auth';
import type { AuthUser, TransportType, Vehicle } from '../types/api';
import { formatLicenseNumber } from '../utils/phone';

interface ProfileResponse {
  user: AuthUser;
}

interface VehicleDraft {
  modeTransportId: string;
  mark: string;
  model: string;
  vin: string;
  photo: File | null;
}

const route = useRoute();
const router = useRouter();
const props = withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false });
const user = computed(() => authStore.state.user);
const vehicles = computed<Vehicle[]>(() => user.value?.vehicles || []);
const roles = computed(() => user.value?.roles?.map((role) => role.name) || []);
const isDriver = computed(() => user.value?.active_role === 'driver');
const transports = ref<TransportType[]>([]);
const isEditing = ref(props.embedded && route.query.edit === '1');
const isSaving = ref(false);
const isAddingVehicle = ref(false);
const errorMessage = ref('');
const successMessage = ref(typeof route.query.notice === 'string' ? route.query.notice : '');
const draftVehicle = reactive<VehicleDraft>({
  modeTransportId: '',
  mark: '',
  model: '',
  vin: '',
  photo: null,
});
const form = reactive({
  surname: '',
  name: '',
  patronymic: '',
  password: '',
  passwordConfirmation: '',
  licenseNumber: '',
  licenseDate: '',
  licenseCategories: [] as string[],
  hasLoaders: false,
  loadersCount: 0,
});

const licenseOptions = ['A', 'B', 'C', 'D', 'BE', 'CE', 'DE', 'трамвай', 'троллейбус'];

function populateForm(profile: AuthUser): void {
  form.surname = profile.surname || '';
  form.name = profile.name || '';
  form.patronymic = profile.patronymic || '';
  form.password = '';
  form.passwordConfirmation = '';
  form.licenseNumber = profile.driver_license?.license_number || '';
  form.licenseDate = profile.driver_license?.license_date?.slice(0, 10) || '';
  form.licenseCategories = profile.driver_license?.license_categories || [];
  form.hasLoaders = Boolean(profile.driver_license?.has_loaders);
  form.loadersCount = profile.driver_license?.loaders_count || 0;
}

function roleName(role: string): string {
  return ({ customer: 'заказчик', driver: 'водитель', loader: 'грузчик', admin: 'администратор' } as Record<string, string>)[role] || role;
}

async function refreshProfile(): Promise<void> {
  const response = await apiGet<ProfileResponse>('/user');
  authStore.state.user = response.user;
  populateForm(response.user);
}

async function saveProfile(): Promise<void> {
  errorMessage.value = '';
  successMessage.value = '';
  if (form.password && form.password !== form.passwordConfirmation) {
    errorMessage.value = 'Пароли не совпадают.';
    return;
  }

  isSaving.value = true;
  const payload: Record<string, unknown> = {
    surname: form.surname.trim(),
    name: form.name.trim(),
  };
  if (form.patronymic.trim()) payload.patronymic = form.patronymic.trim();
  if (form.password) payload.password = form.password;
  if (user.value?.driver_license || roles.value.includes('driver')) {
    payload.license_number = form.licenseNumber || null;
    payload.license_date = form.licenseDate || null;
    payload.license_categories = form.licenseCategories;
    payload.has_loaders = form.hasLoaders;
    payload.loaders_count = form.hasLoaders ? form.loadersCount : 0;
  }

  try {
    await apiPut('/user', payload);
    await refreshProfile();
    isEditing.value = false;
    successMessage.value = 'Профиль сохранён.';
  } catch (error) {
    errorMessage.value = error instanceof ApiError ? error.message : 'Не удалось сохранить профиль.';
  } finally {
    isSaving.value = false;
  }
}

async function switchRole(role: 'customer' | 'driver' | 'loader'): Promise<boolean> {
  errorMessage.value = '';
  successMessage.value = '';
  try {
    await authStore.switchRole(role);
    await refreshProfile();
    await router.replace(roleHome(role));
    return true;
  } catch (error) {
    errorMessage.value = error instanceof ApiError ? error.message : 'Не удалось изменить роль.';
    return false;
  }
}

async function addRole(role: 'driver' | 'loader'): Promise<void> {
  if (roles.value.includes(role)) return;
  errorMessage.value = '';
  successMessage.value = '';
  try {
    await apiPut('/user', { roles: [...roles.value, role] });
    await refreshProfile();
    if (await switchRole(role)) {
      successMessage.value = role === 'driver'
        ? 'Роль водителя добавлена и активирована.'
        : 'Роль грузчика добавлена и активирована. Откройте кабинет грузчика, чтобы откликаться на заявки.';
    }
  } catch (error) {
    errorMessage.value = error instanceof ApiError ? error.message : 'Не удалось добавить роль.';
  }
}

function selectPhoto(event: Event): void {
  const input = event.target as HTMLInputElement;
  const photo = input.files?.[0] || null;
  if (photo && photo.size > 2 * 1024 * 1024) {
    errorMessage.value = 'Размер фотографии транспорта не должен превышать 2 МБ.';
    input.value = '';
    return;
  }
  draftVehicle.photo = photo;
}

async function addVehicle(): Promise<void> {
  errorMessage.value = '';
  if (!draftVehicle.modeTransportId || !draftVehicle.mark.trim() || !draftVehicle.model.trim() || !draftVehicle.vin.trim()) {
    errorMessage.value = 'Заполните вид техники, марку, модель и VIN/номер кузова.';
    return;
  }

  isAddingVehicle.value = true;
  const payload = new FormData();
  payload.set('mode_transports_id', draftVehicle.modeTransportId);
  payload.set('mark', draftVehicle.mark.trim());
  payload.set('model', draftVehicle.model.trim());
  payload.set('vin_or_body_number', draftVehicle.vin.trim());
  if (draftVehicle.photo) payload.set('photo', draftVehicle.photo);

  try {
    await apiPost('/vehicles', payload);
    await refreshProfile();
    Object.assign(draftVehicle, { modeTransportId: '', mark: '', model: '', vin: '', photo: null });
    successMessage.value = 'Транспорт добавлен.';
  } catch (error) {
    errorMessage.value = error instanceof ApiError ? error.message : 'Не удалось добавить транспорт.';
  } finally {
    isAddingVehicle.value = false;
  }
}

async function removeVehicle(vehicle: Vehicle): Promise<void> {
  errorMessage.value = '';
  try {
    await apiDelete(`/vehicles/${vehicle.id}`);
    await refreshProfile();
    successMessage.value = 'Транспорт удалён из профиля.';
  } catch (error) {
    errorMessage.value = error instanceof ApiError ? error.message : 'Не удалось удалить транспорт.';
  }
}

async function loadTransports(): Promise<void> {
  try {
    transports.value = await getTransportTypes();
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Не удалось загрузить каталог техники.';
  }
}

function openProfileEditor(): void {
  isEditing.value = true;
  if (roles.value.includes('driver')) void loadTransports();
}

onMounted(() => {
  if (user.value) populateForm(user.value);
  if ((!props.embedded || isEditing.value) && roles.value.includes('driver')) void loadTransports();
});
</script>

<template>
  <section :class="[
    props.embedded ? 'cabinet-profile' : 'workspace-page section-wrap',
    { 'is-editing': isEditing },
  ]">
    <CabinetIdentity v-if="props.embedded" />

    <div class="workspace-heading">
      <div>
        <p class="eyebrow eyebrow-dark">Личный кабинет</p>
        <h1>Профиль</h1>
        <p>Личные данные, роли и техника, привязанная к аккаунту.</p>
      </div>
      <RouterLink class="button button-outline" :to="isAccountRole(user?.active_role) ? roleHome(user.active_role) : '/cabinet/customer'">Кабинет роли</RouterLink>
    </div>

    <p v-if="successMessage" class="success-banner" role="status">{{ successMessage }}</p>
    <p v-if="errorMessage" class="form-error workspace-error" role="alert">{{ errorMessage }}</p>

    <div class="profile-layout">
      <section class="workspace-card profile-card">
        <div class="form-section-heading">
          <h2>Личные данные</h2>
          <button v-if="!isEditing" class="text-link" type="button" @click="openProfileEditor">Редактировать</button>
        </div>

        <form v-if="isEditing" class="profile-form" @submit.prevent="saveProfile">
          <div class="form-grid">
            <label class="form-field"><span>Фамилия</span><input v-model="form.surname" required /></label>
            <label class="form-field"><span>Имя</span><input v-model="form.name" required /></label>
            <label class="form-field"><span>Отчество</span><input v-model="form.patronymic" /></label>
            <label class="form-field"><span>Телефон</span><input :value="user?.phone" disabled /></label>
          </div>
          <template v-if="user?.driver_license || roles.includes('driver')">
            <div class="form-section-heading"><h2>Данные водителя</h2></div>
            <div class="form-grid">
              <label class="form-field">
                <span>Серия и номер прав</span>
                <input v-model="form.licenseNumber" placeholder="55 55 555555" pattern="\d{2}\s\d{2}\s\d{6}" @input="form.licenseNumber = formatLicenseNumber(form.licenseNumber)" />
              </label>
              <label class="form-field"><span>Дата выдачи</span><input v-model="form.licenseDate" type="date" /></label>
            </div>
            <fieldset class="license-categories">
              <legend>Категории</legend>
              <label v-for="category in licenseOptions" :key="category">
                <input v-model="form.licenseCategories" type="checkbox" :value="category" /><span>{{ category }}</span>
              </label>
            </fieldset>
            <label class="checkbox-row"><input v-model="form.hasLoaders" type="checkbox" /><span>Есть свои грузчики</span></label>
            <label v-if="form.hasLoaders" class="form-field loaders-count">
              <span>Количество грузчиков</span><input v-model.number="form.loadersCount" type="number" min="1" required />
            </label>
          </template>
          <div class="form-grid password-fields">
            <label class="form-field"><span>Новый пароль <small>(необязательно)</small></span><input v-model="form.password" type="password" minlength="6" autocomplete="new-password" /></label>
            <label v-if="form.password" class="form-field"><span>Повторите пароль</span><input v-model="form.passwordConfirmation" type="password" minlength="6" required /></label>
          </div>
          <div class="form-actions">
            <button class="button button-yellow" type="submit" :disabled="isSaving">{{ isSaving ? 'Сохраняем…' : 'Сохранить' }}</button>
            <button class="button button-outline" type="button" @click="isEditing = false; user && populateForm(user)">Отмена</button>
          </div>
        </form>

        <div v-else class="profile-data">
          <div><span>Фамилия, имя</span><strong>{{ user?.surname }} {{ user?.name }} {{ user?.patronymic || '' }}</strong></div>
          <div><span>Телефон</span><strong>{{ user?.phone }}</strong></div>
          <div><span>Активная роль</span><strong>{{ isDriver ? 'Водитель' : user?.active_role === 'loader' ? 'Грузчик' : 'Заказчик' }}</strong></div>
          <div v-if="user?.driver_license"><span>Водительское удостоверение</span><strong>{{ user.driver_license.license_number || 'Не заполнено' }}</strong></div>
        </div>
      </section>

      <section class="workspace-card roles-card">
        <div class="form-section-heading"><h2>Роли аккаунта</h2></div>
        <p class="role-summary">Доступные роли: {{ roles.map((role) => roleName(role)).join(', ') || '—' }}</p>
        <div class="role-action-list">
          <button v-if="roles.includes('customer') && user?.active_role !== 'customer'" type="button" @click="switchRole('customer')">Переключиться в режим заказчика</button>
          <button v-if="roles.includes('driver') && user?.active_role !== 'driver'" type="button" @click="switchRole('driver')">Переключиться в режим водителя</button>
          <button v-if="!roles.includes('driver')" type="button" @click="addRole('driver')">Стать водителем</button>
          <button v-if="!roles.includes('loader')" type="button" @click="addRole('loader')">Добавить роль грузчика</button>
        </div>
      </section>

      <section v-if="roles.includes('driver')" class="workspace-card vehicles-card">
        <div class="form-section-heading">
          <h2>Моя техника</h2>
          <span>{{ vehicles.length }} ед.</span>
        </div>
        <p v-if="!vehicles.length" class="empty-state">Техника ещё не добавлена.</p>
        <div v-else class="profile-vehicle-list">
          <article v-for="vehicle in vehicles" :key="vehicle.id" class="profile-vehicle">
            <img v-if="vehicle.photo_path" :src="mediaUrl(vehicle.photo_path) || undefined" :alt="`${vehicle.mark} ${vehicle.model}`" />
            <div class="profile-vehicle-info">
              <strong>{{ vehicle.mark }} {{ vehicle.model }}</strong>
              <span>{{ vehicle.mode_transport?.name || 'Вид техники' }} · {{ vehicle.vin_or_body_number }}</span>
            </div>
            <button v-if="isEditing" class="inline-button remove-vehicle" type="button" :disabled="!isDriver" @click="removeVehicle(vehicle)">Удалить</button>
          </article>
        </div>

        <form v-if="isEditing" class="add-vehicle-form" @submit.prevent="addVehicle">
          <div class="form-section-heading"><h3>Добавить технику</h3></div>
          <div class="form-grid">
            <label class="form-field">
              <span>Вид техники</span>
              <select v-model="draftVehicle.modeTransportId" required>
                <option value="" disabled>Выберите</option>
                <option v-for="transport in transports" :key="transport.id" :value="String(transport.id)">{{ transport.name }}</option>
              </select>
            </label>
            <label class="form-field"><span>Марка</span><input v-model="draftVehicle.mark" required /></label>
            <label class="form-field"><span>Модель</span><input v-model="draftVehicle.model" required /></label>
            <label class="form-field"><span>VIN / номер кузова</span><input v-model="draftVehicle.vin" required /></label>
            <label class="form-field file-field"><span>Фото до 2 МБ</span><input type="file" accept="image/jpeg,image/png" @change="selectPhoto" /></label>
          </div>
          <button class="button button-yellow" type="submit" :disabled="isAddingVehicle || !isDriver">
            {{ isAddingVehicle ? 'Добавляем…' : 'Добавить транспорт' }}
          </button>
          <p v-if="!isDriver" class="line-hint">Переключитесь в режим водителя, чтобы добавлять машины.</p>
        </form>
      </section>
    </div>
  </section>
</template>
