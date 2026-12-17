import type { Article, PriceList, Review, TransportType } from '../types/api';

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const tokenKey = 'yastreb_access_token';

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: Record<string, string[]>;

  constructor(
    message: string,
    status: number,
    fieldErrors: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

function storedToken(): string | null {
  return localStorage.getItem(tokenKey) || sessionStorage.getItem(tokenKey);
}

function responseMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const record = payload as Record<string, unknown>;
  if (typeof record.message === 'string') return record.message;

  const errors = record.errors;
  if (errors && typeof errors === 'object') {
    const firstError = Object.values(errors as Record<string, unknown>)
      .flatMap((value) => Array.isArray(value) ? value : [value])
      .find((value): value is string => typeof value === 'string');
    if (firstError) return firstError;
  }

  return fallback;
}

function responseFieldErrors(payload: unknown): Record<string, string[]> {
  if (!payload || typeof payload !== 'object' || !('errors' in payload)) return {};
  const errors = (payload as { errors: unknown }).errors;
  if (!errors || typeof errors !== 'object') return {};

  return Object.fromEntries(
    Object.entries(errors as Record<string, unknown>).map(([key, value]) => [
      key,
      (Array.isArray(value) ? value : [value]).filter((item): item is string => typeof item === 'string'),
    ]),
  );
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');

  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const token = storedToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${apiBaseUrl}${path}`, { ...init, headers });
  const text = await response.text();
  let payload: unknown = null;

  if (text) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      throw new ApiError('Сервер вернул ответ в неподдерживаемом формате.', response.status);
    }
  }

  if (!response.ok) {
    throw new ApiError(
      responseMessage(payload, `Ошибка запроса (${response.status}).`),
      response.status,
      responseFieldErrors(payload),
    );
  }

  return payload as T;
}

export function apiGet<T>(path: string): Promise<T> {
  return apiRequest<T>(path);
}

export function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(path, {
    method: 'POST',
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
  });
}

export function apiPut<T>(path: string, body: unknown): Promise<T> {
  return apiRequest<T>(path, { method: 'PUT', body: JSON.stringify(body) });
}

export function apiDelete<T>(path: string): Promise<T> {
  return apiRequest<T>(path, { method: 'DELETE' });
}

function collection<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === 'object' && 'data' in payload) {
    const data = (payload as { data: unknown }).data;
    if (Array.isArray(data)) return data as T[];
  }
  throw new Error('Сервер вернул данные в неизвестном формате.');
}

export async function getTransportTypes(): Promise<TransportType[]> {
  return collection(await apiGet<unknown>('/mode-transports'));
}

export async function getPriceLists(): Promise<PriceList[]> {
  return collection(await apiGet<unknown>('/price-list'));
}

export async function getArticles(): Promise<Article[]> {
  return collection(await apiGet<unknown>('/articles'));
}

export async function getReviews(): Promise<Review[]> {
  return collection(await apiGet<unknown>('/reviews'));
}

export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^(https?:)?\/\//i.test(path) || path.startsWith('data:')) return path;
  return `${apiBaseUrl}/${path.replace(/^\/+/, '')}`;
}

export function setStoredToken(token: string, remember: boolean): void {
  localStorage.removeItem(tokenKey);
  sessionStorage.removeItem(tokenKey);
  (remember ? localStorage : sessionStorage).setItem(tokenKey, token);
}

export function clearStoredToken(): void {
  localStorage.removeItem(tokenKey);
  sessionStorage.removeItem(tokenKey);
}

export function hasStoredToken(): boolean {
  return storedToken() !== null;
}
