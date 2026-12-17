import { createRouter, createWebHistory } from 'vue-router';
import { isAccountRole, roleHome } from '../account/roles.ts';
import { authStore } from '../stores/auth.ts';
import { ApiError } from '../services/api.ts';
import SiteLayout from './layouts/SiteLayout.vue';
import HomePage from '../pages/HomePage.vue';
import LoginPage from '../pages/LoginPage.vue';
import RegistrationPage from '../pages/RegistrationPage.vue';
import DriverLinePage from '../pages/DriverLinePage.vue';
import OrdersPage from '../pages/OrdersPage.vue';
import ProfilePage from '../pages/ProfilePage.vue';
import WalletPage from '../pages/WalletPage.vue';
import CarsharePage from '../pages/CarsharePage.vue';
import CabinetMessagesPage from '../pages/CabinetMessagesPage.vue';
import CabinetSettingsPage from '../pages/CabinetSettingsPage.vue';
import CustomerLayout from '../pages/customer/CustomerLayout.vue';
import CustomerHomePage from '../pages/customer/CustomerHomePage.vue';
import CustomerOrdersPage from '../pages/customer/CustomerOrdersPage.vue';
import CustomerFleetPage from '../pages/customer/CustomerFleetPage.vue';
import CustomerFavoritesPage from '../pages/customer/CustomerFavoritesPage.vue';
import CustomerWalletPage from '../pages/customer/CustomerWalletPage.vue';
import DriverLayout from '../pages/driver/DriverLayout.vue';
import DriverHomePage from '../pages/driver/DriverHomePage.vue';
import DriverOrdersPage from '../pages/driver/DriverOrdersPage.vue';
import DriverFleetPage from '../pages/driver/DriverFleetPage.vue';
import DriverWalletPage from '../pages/driver/DriverWalletPage.vue';
import LoaderLayout from '../pages/loader/LoaderLayout.vue';
import LoaderHomePage from '../pages/loader/LoaderHomePage.vue';
import LoaderOrdersPage from '../pages/loader/LoaderOrdersPage.vue';
import LoaderServicesPage from '../pages/loader/LoaderServicesPage.vue';
import LoaderWalletPage from '../pages/loader/LoaderWalletPage.vue';
import AdminLayout from '../pages/admin/AdminLayout.vue';
import AdminHomePage from '../pages/admin/AdminHomePage.vue';
import AdminOrdersPage from '../pages/admin/AdminOrdersPage.vue';
import AdminMaterialsPage from '../pages/admin/AdminMaterialsPage.vue';

export const router = createRouter({
  history: createWebHistory(),
  scrollBehavior(to, _from, savedPosition) {
    if (savedPosition) return savedPosition;
    if (to.hash) return { el: to.hash, behavior: 'smooth' };
    return { top: 0 };
  },
  routes: [
    {
      path: '/',
      component: SiteLayout,
      children: [
        { path: '', name: 'home', component: HomePage },
        { path: 'login', name: 'login', component: LoginPage },
        { path: 'register', name: 'register', component: RegistrationPage },
        { path: 'carshare', name: 'carshare', component: CarsharePage },
        { path: 'calculator', redirect: { name: 'carshare' } },
        { path: 'driver-search', redirect: (to) => ({ name: 'carshare', query: to.query }) },
        {
          path: 'driver-line',
          name: 'driver-line',
          component: DriverLinePage,
          meta: { requiresAuth: true, requiredRole: 'driver' },
        },
        {
          path: 'orders',
          name: 'orders',
          component: OrdersPage,
          meta: { requiresAuth: true },
        },
        {
          path: 'profile',
          name: 'profile',
          component: ProfilePage,
          meta: { requiresAuth: true },
        },
        {
          path: 'wallet',
          name: 'wallet',
          component: WalletPage,
        },
        {
          path: 'cabinet',
          redirect: () => {
            const role = authStore.state.user?.active_role;
            return isAccountRole(role) ? roleHome(role) : '/cabinet/customer';
          },
        },
        {
          path: 'cabinet/customer',
          component: CustomerLayout,
          meta: { area: 'customer' },
          children: [
            { path: '', name: 'customer-home', component: CustomerHomePage },
            { path: 'profile', name: 'customer-profile', component: ProfilePage, props: { embedded: true } },
            { path: 'messages', name: 'customer-messages', component: CabinetMessagesPage },
            { path: 'fleet', name: 'customer-fleet', component: CustomerFleetPage },
            { path: 'orders', name: 'customer-orders', component: CustomerOrdersPage },
            { path: 'favorites', name: 'customer-favorites', component: CustomerFavoritesPage },
            { path: 'wallet', name: 'customer-wallet', component: CustomerWalletPage },
            { path: 'settings', name: 'customer-settings', component: CabinetSettingsPage },
          ],
        },
        {
          path: 'cabinet/driver',
          component: DriverLayout,
          meta: { area: 'driver' },
          children: [
            { path: '', name: 'driver-home', component: DriverHomePage },
            { path: 'profile', name: 'driver-profile', component: ProfilePage, props: { embedded: true } },
            { path: 'messages', name: 'driver-messages', component: CabinetMessagesPage },
            { path: 'orders', name: 'driver-orders', component: DriverOrdersPage },
            { path: 'fleet', name: 'driver-fleet', component: DriverFleetPage },
            { path: 'wallet', name: 'driver-wallet', component: DriverWalletPage },
            { path: 'settings', name: 'driver-settings', component: CabinetSettingsPage },
          ],
        },
        {
          path: 'cabinet/loader',
          component: LoaderLayout,
          meta: { area: 'loader' },
          children: [
            { path: '', name: 'loader-home', component: LoaderHomePage },
            { path: 'profile', name: 'loader-profile', component: ProfilePage, props: { embedded: true } },
            { path: 'messages', name: 'loader-messages', component: CabinetMessagesPage },
            { path: 'orders', name: 'loader-orders', component: LoaderOrdersPage },
            { path: 'services', name: 'loader-services', component: LoaderServicesPage },
            { path: 'wallet', name: 'loader-wallet', component: LoaderWalletPage },
            { path: 'settings', name: 'loader-settings', component: CabinetSettingsPage },
          ],
        },
        {
          path: 'cabinet/admin',
          component: AdminLayout,
          meta: { area: 'admin' },
          children: [
            { path: '', name: 'admin-home', component: AdminHomePage },
            { path: 'orders', name: 'admin-orders', component: AdminOrdersPage },
            { path: 'materials', name: 'admin-materials', component: AdminMaterialsPage },
          ],
        },
      ],
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
});

router.beforeEach(async (to) => {
  if (isAccountRole(to.meta.area)) {
    if (!authStore.state.token) {
      return { name: 'login', query: { redirect: to.fullPath } };
    }

    try {
      const user = authStore.state.user || await authStore.loadProfile();
      if (isAccountRole(user.active_role) && user.active_role !== to.meta.area) {
        return roleHome(user.active_role);
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) authStore.clear();
      return {
        name: 'login',
        query: {
          redirect: to.fullPath,
          ...(error instanceof Error ? { error: error.message } : {}),
        },
      };
    }
  }

  if (!to.meta.requiresAuth) return true;

  if (!authStore.state.token) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }

  try {
    const user = authStore.state.user || await authStore.loadProfile();
    if (to.meta.requiredRole && user.active_role !== to.meta.requiredRole) {
      return { name: 'profile', query: { role: to.meta.requiredRole } };
    }
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) authStore.clear();
    return {
      name: 'login',
      query: {
        redirect: to.fullPath,
        ...(error instanceof Error ? { error: error.message } : {}),
      },
    };
  }
});
