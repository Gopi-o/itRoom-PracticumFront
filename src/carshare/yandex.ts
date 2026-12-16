interface YandexProjection {
  toGlobalPixels(coords: number[], zoom: number): number[];
  fromGlobalPixels(globalPixels: number[], zoom: number): number[];
}

export interface YandexMap {
  destroy(): void;
  getZoom(): number;
  setCenter(center: number[], zoom?: number, options?: { duration?: number }): void;
  setBounds(bounds: number[][], options?: { zoomMargin?: number; checkZoomRange?: boolean }): void;
  options: { get(name: string): YandexProjection | undefined };
  getGlobalPixelCenter(): number[];
  converter: { globalToPage(globalPixels: number[]): number[] };
  controls: { add(name: string, options?: object): void };
  events: { add(name: string, handler: (event: { get(name: string): unknown }) => void): void };
  geoObjects: {
    add(object: YandexGeoObject): void;
    remove(object: YandexGeoObject): void;
  };
  container: { fitToViewport(): void; getSize(): number[] };
}

export interface YandexGeoObject {
  geometry?: { getBounds(): number[][] | null };
}

export interface YandexPolyline extends YandexGeoObject {
  geometry: { getBounds(): number[][] | null };
}

interface YandexGeocodeResult {
  geoObjects: { get(index: number): { getAddressLine(): string } | null };
}

interface YandexNamespace {
  ready(done: () => void): void;
  Map: new (element: HTMLElement, state: object, options?: object) => YandexMap;
  Polyline: new (coords: number[][], properties?: object, options?: object) => YandexPolyline;
  Placemark: new (coords: number[], properties?: object, options?: object) => YandexGeoObject;
  geocode(request: number[] | string): Promise<YandexGeocodeResult>;
}

declare global {
  interface Window {
    ymaps?: YandexNamespace;
  }
}

function shortAddress(data: { display_name?: string; address?: Record<string, string> }): string {
  const place = data.address || {};
  const street = [place.road || place.pedestrian || place.neighbourhood, place.house_number].filter(Boolean).join(', ');
  const city = place.city || place.town || place.village || place.city_district || place.state;
  const line = [city, street].filter(Boolean).join(', ');
  return line || data.display_name || '';
}

export async function addressAt(lat: number, lon: number): Promise<string> {
  try {
    const maps = await loadYandexMaps();
    const result = await maps.geocode([lat, lon]);
    const line = result.geoObjects.get(0)?.getAddressLine()?.trim();
    if (line) return line;
  } catch {
    // Яндекс не ответил — ниже запасной адрес.
  }
  const response = await fetch(`/nominatim/reverse?format=jsonv2&accept-language=ru&lat=${lat}&lon=${lon}`);
  if (!response.ok) return '';
  return shortAddress(await response.json() as { display_name?: string; address?: Record<string, string> });
}

export function loadYandexMaps(): Promise<YandexNamespace> {
  const existing = window.ymaps;
  if (existing) return new Promise((resolve) => existing.ready(() => resolve(existing)));

  return new Promise((resolve, reject) => {
    const key = import.meta.env.VITE_YANDEX_MAPS_API_KEY?.trim();
    const params = new URLSearchParams({ lang: 'ru_RU' });
    if (key) params.set('apikey', key);
    const script = document.createElement('script');
    script.src = `https://api-maps.yandex.ru/2.1/?${params.toString()}`;
    script.async = true;
    script.onerror = () => reject(new Error('Не удалось загрузить Яндекс Карты.'));
    script.onload = () => {
      const maps = window.ymaps;
      if (!maps) {
        reject(new Error('Яндекс Карты не инициализировались.'));
        return;
      }
      maps.ready(() => resolve(maps));
    };
    document.head.appendChild(script);
  });
}
