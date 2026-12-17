<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { AccountRole } from '../../account/roles';
import { roleHome, roleLabels } from '../../account/roles';
import { mediaUrl } from '../../services/api';
import { authStore } from '../../stores/auth';

type CabinetIcon = 'profile' | 'messages' | 'fleet' | 'finance' | 'settings';

const props = defineProps<{
  role: AccountRole;
  items: ReadonlyArray<{ to: string; label: string; icon: CabinetIcon }>;
}>();

const route = useRoute();
const router = useRouter();
const user = computed(() => authStore.state.user);
const profilePath = computed(() => props.role === 'admin' ? roleHome(props.role) : `${roleHome(props.role)}/profile`);
const fullName = computed(() => {
  const account = user.value;
  if (!account) return 'Профиль';
  return [account.surname, account.name, account.patronymic].filter(Boolean).join(' ');
});
const initials = computed(() => {
  const account = user.value;
  return `${account?.name?.[0] || ''}${account?.surname?.[0] || ''}`.toUpperCase() || 'Я';
});
const avatarUrl = computed(() => mediaUrl(user.value?.avatar));
const roleChoices = computed(() => (user.value?.roles || [])
  .map(({ name }) => name)
  .filter((name): name is 'customer' | 'driver' | 'loader' =>
    name === 'customer' || name === 'driver' || name === 'loader'));
const roleError = ref('');
const logoutError = ref('');
const isSwitchingRole = ref(false);

function isCurrent(item: { to: string }): boolean {
  return route.path === item.to || route.path.startsWith(`${item.to}/`);
}

async function switchRole(event: Event): Promise<void> {
  const nextRole = (event.target as HTMLSelectElement).value;
  roleError.value = '';
  if (
    (nextRole !== 'customer' && nextRole !== 'driver' && nextRole !== 'loader')
    || nextRole === props.role
  ) return;

  isSwitchingRole.value = true;
  try {
    await authStore.switchRole(nextRole);
    await router.replace(roleHome(nextRole));
  } catch (error) {
    roleError.value = error instanceof Error ? error.message : 'Не удалось переключить режим.';
  } finally {
    isSwitchingRole.value = false;
  }
}

async function logout(): Promise<void> {
  logoutError.value = '';
  try {
    await authStore.logout();
  } catch {
    logoutError.value = 'Сеанс завершён на этом устройстве, но сервер не подтвердил выход.';
  }
  await router.replace({ name: 'login' });
}

</script>

<template>
  <div :class="['cabinet-shell', role === 'admin' ? 'cabinet-shell--admin' : 'cabinet-shell--user']">
    <aside class="cabinet-side">
      <RouterLink v-if="role === 'admin'" class="cabinet-brand" :to="roleHome(role)" aria-label="Ястреб — обзор кабинета">
        <img src="/svgs/favicon.svg" alt="" />
        <span>ЯСТРЕБ</span>
      </RouterLink>
      <nav class="cabinet-menu" aria-label="Разделы кабинета">
        <RouterLink
          v-for="item in items"
          :key="item.to"
          :to="item.to"
          :class="{ 'is-current': isCurrent(item) }"
          :aria-current="isCurrent(item) ? 'page' : undefined"
        >
          <svg v-if="item.icon === 'profile'" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="8" r="3.5" />
            <path d="M5 20c.5-3.5 2.8-5.3 7-5.3s6.5 1.8 7 5.3" />
          </svg>
          <svg v-else-if="item.icon === 'messages'" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3.5c-4.7 0-8.5 3-8.5 6.8 0 2 1.1 3.8 3 5v3.2l3.8-1.7c.5.1 1.1.2 1.7.2 4.7 0 8.5-3 8.5-6.7s-3.8-6.8-8.5-6.8Z" />
            <circle cx="8.5" cy="10.3" r=".7" />
            <circle cx="12" cy="10.3" r=".7" />
            <circle cx="15.5" cy="10.3" r=".7" />
          </svg>
          <svg v-else-if="item.icon === 'fleet'" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="5" y="3" width="14" height="18" rx="2" />
            <path d="M8 7h8M8 11h2M14 11h2M8 15h2M14 15h2M8 18h8" />
          </svg>
          <svg v-else-if="item.icon === 'finance'" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="7" width="18" height="14" rx="2" />
            <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 11h18M10 14h4" />
          </svg>
          <svg v-else viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="m19.4 15 .1.1 1.1.9-1.5 2.6-1.4-.5a7.8 7.8 0 0 1-1.5.9l-.2 1.5h-3l-.2-1.5a7.8 7.8 0 0 1-1.5-.9l-1.4.5-1.5-2.6 1.1-.9a7 7 0 0 1 0-1.8l-1.1-.9 1.5-2.6 1.4.5a7.8 7.8 0 0 1 1.5-.9l.2-1.5h3l.2 1.5a7.8 7.8 0 0 1 1.5.9l1.4-.5 1.5 2.6-1.1.9a7 7 0 0 1-.1 1.8Z" />
          </svg>
          <span>{{ item.label }}</span>
        </RouterLink>
      </nav>
      <button v-if="role !== 'admin'" class="cabinet-sr-only" type="button" @click="logout">Выйти из аккаунта</button>
      <div v-if="role === 'admin'" class="cabinet-side-bottom">
        <span>Сервис грузоперевозок</span>
        <a href="tel:776453">77-64-53</a>
      </div>
    </aside>

    <main class="cabinet-main">
      <header v-if="role === 'admin'" class="cabinet-topbar">
        <RouterLink class="cabinet-user" :to="profilePath">
          <span class="cabinet-avatar">
            <img v-if="avatarUrl" :src="avatarUrl" alt="" />
            <span v-else>{{ initials }}</span>
          </span>
          <span class="cabinet-user-copy">
            <strong>{{ fullName }}</strong>
            <small>{{ user?.phone || roleLabels[role] }}</small>
          </span>
        </RouterLink>
        <div class="cabinet-top-actions">
          <label v-if="roleChoices.length > 1" class="cabinet-role-control">
            <span>Режим</span>
            <select :value="user?.active_role || role" :disabled="isSwitchingRole" @change="switchRole">
              <option v-for="choice in roleChoices" :key="choice" :value="choice">{{ roleLabels[choice] }}</option>
            </select>
          </label>
          <span v-else class="cabinet-active-role">{{ roleLabels[role] }}</span>
          <button class="cabinet-logout" type="button" @click="logout">Выйти</button>
        </div>
      </header>
      <p v-if="role === 'admin' && roleError" class="form-error cabinet-top-error" role="alert">{{ roleError }}</p>
      <p v-if="role === 'admin' && logoutError" class="form-error cabinet-top-error" role="alert">{{ logoutError }}</p>
      <div class="cabinet-content">
        <slot />
      </div>
      <nav class="cabinet-dock" aria-label="Разделы кабинета">
        <RouterLink
          v-for="item in items"
          :key="`dock-${item.to}`"
          :to="item.to"
          :class="{ 'is-current': isCurrent(item) }"
          :aria-current="isCurrent(item) ? 'page' : undefined"
        >
          <span>{{ item.label }}</span>
        </RouterLink>
      </nav>
    </main>
  </div>
</template>
