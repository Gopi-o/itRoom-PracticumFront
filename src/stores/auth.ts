import { reactive } from 'vue';
import { apiGet, apiPost, clearStoredToken, hasStoredToken, setStoredToken } from '../services/api';
import type { AuthUser } from '../types/api';

interface AuthResponse {
  access_token: string;
  user: AuthUser;
}

interface ProfileResponse {
  user: AuthUser;
}

const state = reactive({
  user: null as AuthUser | null,
  token: hasStoredToken(),
});

export const authStore = {
  state,

  async login(payload: { phone: string; password: string; remember: boolean }): Promise<void> {
    const response = await apiPost<AuthResponse>('/user/login', {
      phone: payload.phone,
      password: payload.password,
    });
    setStoredToken(response.access_token, payload.remember);
    state.token = true;
    state.user = response.user;
    await this.loadProfile();
  },

  async register(payload: Record<string, unknown>): Promise<void> {
    const response = await apiPost<AuthResponse>('/user/register', payload);
    setStoredToken(response.access_token, true);
    state.token = true;
    state.user = response.user;
    await this.loadProfile();
  },

  async loadProfile(): Promise<AuthUser> {
    const response = await apiGet<ProfileResponse>('/user');
    state.user = response.user;
    return response.user;
  },

  async switchRole(role: 'customer' | 'driver' | 'loader'): Promise<void> {
    await apiPost('/user/switch-role', { role });
    if (state.user) state.user.active_role = role;
  },

  async logout(): Promise<void> {
    try {
      await apiPost('/user/logout');
    } finally {
      clearStoredToken();
      state.token = false;
      state.user = null;
    }
  },

  clear(): void {
    clearStoredToken();
    state.token = false;
    state.user = null;
  },
};
