<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { apiPost, ApiError, getTransportTypes } from '../services/api';
import { authStore } from '../stores/auth';
import type { TransportType } from '../types/api';
import { formatLicenseNumber, formatPhoneInput, toE164 } from '../utils/phone';

type AccountRole = 'customer' | 'driver' | 'loader';

interface VehicleDraft {
  modeTransportId: string;
  mark: string;
  model: string;
  vin: string;
  photo: File | null;
}

const router = useRouter();
const role = ref<AccountRole>('customer');
const surname = ref('');
const name = ref('');
const patronymic = ref('');
const phone = ref('');
const password = ref('');
const licenseNumber = ref('');
const licenseDate = ref('');
const licenseCategories = ref<string[]>([]);
const hasLoaders = ref(false);
const loadersCount = ref(1);
const vehicles = ref<VehicleDraft[]>([]);
const transportTypes = ref<TransportType[]>([]);
const catalogError = ref('');
const errorMessage = ref('');
const isSubmitting = ref(false);
const passwordVisible = ref(false);
const completionDialog = ref(false);
const completionRole = ref<'driver' | 'loader' | null>(null);
const completionNotice = ref('');
const completionPath = computed(() => completionRole.value === 'driver'
  ? '/cabinet/driver/profile?edit=1'
  : '/cabinet/loader/services');

const categories = ['A', 'B', 'C', 'D', 'BE', 'CE', 'DE', 'трамвай', 'троллейбус'];

function addVehicle(): void {
  vehicles.value.push({
    modeTransportId: '',
    mark: '',
    model: '',
    vin: '',
    photo: null,
  });
}

function removeVehicle(index: number): void {
  vehicles.value.splice(index, 1);
}

function setPhoto(index: number, event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0] || null;
  if (file && file.size > 2 * 1024 * 1024) {
    errorMessage.value = 'Размер фотографии транспорта не должен превышать 2 МБ.';
    input.value = '';
    return;
  }
  errorMessage.value = '';
  vehicles.value[index].photo = file;
}

function vehiclePayload(vehicle: VehicleDraft): FormData {
  const formData = new FormData();
  formData.set('mode_transports_id', vehicle.modeTransportId);
  formData.set('mark', vehicle.mark.trim());
  formData.set('model', vehicle.model.trim());
  formData.set('vin_or_body_number', vehicle.vin.trim());
  if (vehicle.photo) formData.set('photo', vehicle.photo);
  return formData;
}

function validateDrafts(): string | null {
  if (role.value === 'driver' && hasLoaders.value && loadersCount.value < 1) {
    return 'Укажите количество грузчиков.';
  }
  if (vehicles.value.some((vehicle) =>
    !vehicle.modeTransportId || !vehicle.mark.trim() || !vehicle.model.trim() || !vehicle.vin.trim()
  )) {
    return 'Заполните все обязательные поля добавленной техники или удалите незаполненную карточку.';
  }
  return null;
}

async function submit(): Promise<void> {
  errorMessage.value = validateDrafts() || '';
  if (errorMessage.value) return;

  isSubmitting.value = true;
  try {
    const roles = role.value === 'driver'
      ? ['customer', 'driver']
      : role.value === 'loader'
        ? ['customer', 'loader']
        : ['customer'];

    await authStore.register({
      surname: surname.value.trim(),
      name: name.value.trim(),
      ...(patronymic.value.trim() ? { patronymic: patronymic.value.trim() } : {}),
      phone: toE164(phone.value),
      password: password.value,
      roles,
      ...(role.value === 'driver'
        ? {
            license_number: licenseNumber.value || null,
            license_date: licenseDate.value || null,
            license_categories: licenseCategories.value,
            has_loaders: hasLoaders.value,
            loaders_count: hasLoaders.value ? loadersCount.value : 0,
          }
        : {}),
    });

    let onboardingNotice = '';
    if (role.value !== 'customer') {
      try {
        await authStore.switchRole(role.value);
      } catch (error) {
        onboardingNotice = error instanceof Error
          ? `Аккаунт создан, но не удалось активировать роль «${role.value === 'driver' ? 'водитель' : 'грузчик'}»: ${error.message}`
          : `Аккаунт создан, но роль «${role.value === 'driver' ? 'водитель' : 'грузчик'}» не удалось активировать.`;
      }
    }

    if (!onboardingNotice && vehicles.value.length) {
      for (const vehicle of vehicles.value) {
        try {
          await apiPost('/vehicles', vehiclePayload(vehicle));
        } catch (error) {
          onboardingNotice = error instanceof Error
            ? `Аккаунт создан. Не удалось добавить технику: ${error.message}. Добавьте её в профиле.`
            : 'Аккаунт создан. Не удалось добавить технику; её можно добавить в профиле.';
          break;
        }
      }
    }

    if (role.value === 'customer') {
      await router.replace({ name: 'customer-home' });
    } else {
      completionRole.value = role.value;
      completionNotice.value = onboardingNotice;
      completionDialog.value = true;
    }
  } catch (error) {
    if (error instanceof ApiError) {
      const fieldMessages = Object.values(error.fieldErrors).flat();
      errorMessage.value = fieldMessages.length ? fieldMessages.join(' ') : error.message;
    } else {
      errorMessage.value = 'Не удалось связаться с сервером. Проверьте подключение и повторите попытку.';
    }
  } finally {
    isSubmitting.value = false;
  }
}

async function openRegisteredCabinet(): Promise<void> {
  const cabinet = completionRole.value === 'driver' ? 'driver-home' : 'loader-home';
  await router.replace({ name: cabinet });
}

async function loadTransportOptions(): Promise<void> {
  catalogError.value = '';
  try {
    transportTypes.value = await getTransportTypes();
  } catch (error) {
    catalogError.value = error instanceof Error ? error.message : 'Не удалось загрузить каталог техники.';
  }
}

watch(role, (selectedRole) => {
  if (selectedRole === 'driver' && !transportTypes.value.length) void loadTransportOptions();
});
</script>

<template>
  <section class="registration-stage">
    <div class="registration-card">
      <nav class="auth-tabs" aria-label="Авторизация">
        <span class="auth-tab is-current" aria-current="page">Регистрация</span>
        <RouterLink class="auth-tab" to="/login">Вход</RouterLink>
      </nav>
      <form class="registration-form" @submit.prevent="submit">
        <div class="registration-fields">
          <label class="form-field">
            <span>Фамилия</span>
            <input v-model="surname" autocomplete="family-name" placeholder="Фамилия" required />
          </label>
          <label class="form-field">
            <span>Имя</span>
            <input v-model="name" autocomplete="given-name" placeholder="Имя" required />
          </label>
          <label class="form-field">
            <span>Телефон</span>
            <input
              v-model="phone"
              type="tel"
              inputmode="numeric"
              autocomplete="tel"
              placeholder="Телефон"
              required
              pattern="\+7\s\d{3}\s\d{3}\s\d{2}\s\d{2}"
              @input="phone = formatPhoneInput(phone)"
            />
          </label>
          <label class="form-field">
            <span>Пароль</span>
            <span class="auth-password-wrap">
              <input v-model="password" :type="passwordVisible ? 'text' : 'password'" autocomplete="new-password" minlength="6" placeholder="Пароль" required />
              <button
                class="password-visibility"
                type="button"
                :aria-label="passwordVisible ? 'Скрыть пароль' : 'Показать пароль'"
                @click="passwordVisible = !passwordVisible"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z" />
                  <circle cx="12" cy="12" r="2.5" />
                  <path v-if="!passwordVisible" d="m4 20 16-16" />
                </svg>
              </button>
            </span>
          </label>
        </div>

        <div class="role-options" role="radiogroup" aria-label="Роль аккаунта">
          <label :class="{ selected: role === 'customer' }">
            <input v-model="role" type="radio" value="customer" />
            <span>Заказчик</span>
          </label>
          <label :class="{ selected: role === 'driver' }">
            <input v-model="role" type="radio" value="driver" />
            <span>Водитель</span>
          </label>
          <label :class="{ selected: role === 'loader' }">
            <input v-model="role" type="radio" value="loader" />
            <span>Грузчик</span>
          </label>
        </div>

        <template v-if="role === 'driver'">
          <details class="registration-extra">
            <summary>Права и техника <span>(можно позже)</span></summary>
            <label class="form-field">
              <span>Отчество (при наличии)</span>
              <input v-model="patronymic" autocomplete="additional-name" placeholder="Отчество (при наличии)" />
            </label>
            <div class="form-grid">
              <label class="form-field">
                <span>Серия и номер</span>
                <input
                  v-model="licenseNumber"
                  placeholder="55 55 555555"
                  pattern="\d{2}\s\d{2}\s\d{6}"
                  @input="licenseNumber = formatLicenseNumber(licenseNumber)"
                />
              </label>
              <label class="form-field">
                <span>Дата выдачи</span>
                <input v-model="licenseDate" type="date" />
              </label>
            </div>
            <fieldset class="license-categories">
              <legend>Категории</legend>
              <label v-for="category in categories" :key="category">
                <input v-model="licenseCategories" type="checkbox" :value="category" />
                <span>{{ category }}</span>
              </label>
            </fieldset>
            <label class="checkbox-row">
              <input v-model="hasLoaders" type="checkbox" />
              <span>Есть свои грузчики</span>
            </label>
            <label v-if="hasLoaders" class="form-field loaders-count">
              <span>Количество грузчиков</span>
              <input v-model.number="loadersCount" type="number" min="1" required />
            </label>

            <div class="form-section-heading">
              <h2>Спецтехника</h2>
              <button class="text-link" type="button" @click="addVehicle">+ Добавить машину</button>
            </div>
            <p v-if="catalogError" class="form-error" role="alert">
              {{ catalogError }} <button class="inline-button" type="button" @click="loadTransportOptions">Повторить</button>
            </p>
            <div v-for="(vehicle, index) in vehicles" :key="index" class="vehicle-draft">
              <div class="vehicle-draft-heading">
                <strong>Транспорт {{ index + 1 }}</strong>
                <button class="inline-button remove-vehicle" type="button" @click="removeVehicle(index)">Удалить</button>
              </div>
              <div class="form-grid">
                <label class="form-field">
                  <span>Вид спецтехники</span>
                  <select v-model="vehicle.modeTransportId" required>
                    <option value="" disabled>Выберите вид</option>
                    <option v-for="transport in transportTypes" :key="transport.id" :value="String(transport.id)">
                      {{ transport.name }}
                    </option>
                  </select>
                </label>
                <label class="form-field"><span>Марка</span><input v-model="vehicle.mark" required /></label>
                <label class="form-field"><span>Модель</span><input v-model="vehicle.model" required /></label>
                <label class="form-field"><span>VIN / номер кузова</span><input v-model="vehicle.vin" required /></label>
                <label class="form-field file-field">
                  <span>Фото (до 2 МБ)</span>
                  <input type="file" accept="image/jpeg,image/png" @change="setPhoto(index, $event)" />
                </label>
              </div>
            </div>
          </details>
        </template>

        <p v-if="errorMessage" class="form-error" role="alert">{{ errorMessage }}</p>
        <button class="button button-yellow registration-submit" type="submit" :disabled="isSubmitting">
          {{ isSubmitting ? 'Создаём аккаунт…' : 'Зарегистрироваться' }}
        </button>
      </form>
    </div>
    <div v-if="completionDialog && completionRole" class="cabinet-modal-backdrop">
      <section class="cabinet-modal onboarding-modal" role="dialog" aria-modal="true" aria-labelledby="registration-complete-title">
        <span class="cabinet-modal-mark" aria-hidden="true">✓</span>
        <p class="eyebrow eyebrow-dark">Аккаунт создан</p>
        <h2 id="registration-complete-title">Завершите настройку профиля</h2>
        <p v-if="completionRole === 'driver'">
          Проверьте данные водительского удостоверения и добавьте спецтехнику, если ещё не сделали этого.
        </p>
        <p v-else>
          Перейдите в кабинет грузчика, чтобы посмотреть услуги и доступные заявки.
        </p>
        <p v-if="completionNotice" class="form-error" role="alert">{{ completionNotice }}</p>
        <RouterLink class="button button-yellow" :to="completionPath">
          {{ completionRole === 'driver' ? 'Заполнить профиль' : 'Открыть кабинет грузчика' }}
        </RouterLink>
        <button class="onboarding-later" type="button" @click="openRegisteredCabinet">Сделать это позже</button>
      </section>
    </div>
  </section>
</template>
