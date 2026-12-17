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

export async function addressAt(lat: number, lon: number): Promise<string> {
  const maps = await loadYandexMaps();
  const result = await maps.geocode([lat, lon]);
  return result.geoObjects.get(0)?.getAddressLine()?.trim() || '';
}

export function loadYandexMaps(): Promise<YandexNamespace> {
  const existing = window.ymaps;
  if (existing) return new Promise((resolve) => existing.ready(() => resolve(existing)));

  return new Promise((resolve, reject) => {
    const key = import.meta.env.VITE_YANDEX_MAPS_API_KEY?.trim();
    if (!key) {
      reject(new Error('Для отображения карты задайте VITE_YANDEX_MAPS_API_KEY в файле .env.local.'));
      return;
    }
    const params = new URLSearchParams({ lang: 'ru_RU' });
    params.set('apikey', key);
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
