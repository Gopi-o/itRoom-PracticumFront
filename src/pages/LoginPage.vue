<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { isAccountRole, roleHome } from '../account/roles';
import { ApiError } from '../services/api';
import { authStore } from '../stores/auth';
import { formatPhoneInput, toE164 } from '../utils/phone';

const route = useRoute();
const router = useRouter();
const phone = ref('');
const password = ref('');
const remember = ref(false);
const passwordVisible = ref(false);
const isSubmitting = ref(false);
const isChoosingRole = ref(false);
const errorMessage = ref(typeof route.query.error === 'string' ? route.query.error : '');
const recoveryMessage = ref('');
const phoneInput = computed({
  get: () => phone.value,
  set: (value: string) => { phone.value = formatPhoneInput(value); },
});
const roleChoices = computed(() => (authStore.state.user?.roles || [])
  .map(({ name }) => name)
  .filter((name): name is 'customer' | 'driver' | 'loader' =>
    name === 'customer' || name === 'driver' || name === 'loader'));
const executorRoles = computed(() => roleChoices.value.filter((role) => role !== 'customer'));

async function submit(): Promise<void> {
  errorMessage.value = '';
  recoveryMessage.value = '';
  isSubmitting.value = true;
  try {
    await authStore.login({
      phone: toE164(phone.value),
      password: password.value,
      remember: remember.value,
    });

    if (roleChoices.value.length > 1) {
      isChoosingRole.value = true;
      return;
    }

    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '';
    if (redirect.startsWith('/') && !redirect.startsWith('//')) {
      await router.replace(redirect);
      return;
    }

    const role = authStore.state.user?.active_role;
    const destination = isAccountRole(role) ? roleHome(role) : '/profile';
    await router.replace(destination);
  } catch (error) {
    errorMessage.value = error instanceof ApiError
      ? error.message
      : 'Не удалось связаться с сервером. Проверьте подключение и повторите попытку.';
  } finally {
    isSubmitting.value = false;
  }
}

async function chooseRole(role: 'customer' | 'driver' | 'loader'): Promise<void> {
  errorMessage.value = '';
  isSubmitting.value = true;
  try {
    if (authStore.state.user?.active_role !== role) {
      await authStore.switchRole(role);
    }
    await router.replace(roleHome(role));
  } catch (error) {
    errorMessage.value = error instanceof ApiError ? error.message : 'Не удалось открыть выбранный кабинет.';
  } finally {
    isSubmitting.value = false;
  }
}

async function chooseExecutor(): Promise<void> {
  const activeRole = authStore.state.user?.active_role;
  const role = (activeRole === 'driver' || activeRole === 'loader')
    && executorRoles.value.includes(activeRole)
    ? activeRole
    : executorRoles.value[0];
  if (role) await chooseRole(role);
}
</script>

<template>
  <section class="auth-stage" :class="{ 'is-role-choice': isChoosingRole }">
    <div class="auth-card" :class="{ 'auth-card--role-choice': isChoosingRole }">
      <nav v-if="!isChoosingRole" class="auth-tabs" aria-label="Авторизация">
        <span class="auth-tab is-current" aria-current="page">Вход</span>
        <RouterLink class="auth-tab" to="/register">Регистрация</RouterLink>
      </nav>

      <template v-if="isChoosingRole">
        <div class="auth-role-step">
          <h1>Вход</h1>
          <div class="auth-role-choices">
            <button
              class="auth-role-choice"
              type="button"
              :disabled="isSubmitting || !roleChoices.includes('customer')"
              @click="chooseRole('customer')"
            >
              Заказчик
            </button>
            <button
              class="auth-role-choice"
              type="button"
              :disabled="isSubmitting"
              @click="chooseExecutor"
            >
              Исполнитель
            </button>
          </div>
        </div>
      </template>
      <form v-else class="auth-form" @submit.prevent="submit">
        <label class="form-field auth-field">
          <span>Телефон</span>
          <input
            v-model="phoneInput"
            type="tel"
            inputmode="numeric"
            autocomplete="tel"
            placeholder="Введите номер мобильного телефона"
            required
            pattern="\+7\s\d{3}\s\d{3}\s\d{2}\s\d{2}"
          />
        </label>

        <label class="form-field auth-field">
          <span>Пароль</span>
          <span class="auth-password-wrap">
            <input
              v-model="password"
              :type="passwordVisible ? 'text' : 'password'"
              autocomplete="current-password"
              placeholder="Пароль"
              minlength="6"
              required
            />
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

        <p v-if="errorMessage" class="form-error" role="alert">{{ errorMessage }}</p>
        <p v-if="recoveryMessage" class="auth-notice" role="status">{{ recoveryMessage }}</p>

        <div class="auth-options">
          <label class="remember-row">
            <input v-model="remember" type="checkbox" />
            <span>Запомнить вход</span>
          </label>
          <button
            class="auth-recovery"
            type="button"
            @click="recoveryMessage = 'Восстановление пароля пока не подключено. Обратитесь в поддержку по телефону 77-64-53.'"
          >
            Забыли пароль?
          </button>
        </div>

        <button class="button button-yellow auth-submit" type="submit" :disabled="isSubmitting">
          {{ isSubmitting ? 'Входим…' : 'Войти' }}
        </button>
      </form>
    </div>
  </section>
</template>
