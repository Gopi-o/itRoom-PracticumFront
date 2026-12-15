import { ApiError, apiGet, apiPost } from '../services/api';
import { vehicleKinds } from './catalog';
import { demoFleet } from './simulation';
import type { FleetCar, FleetFeed, VehicleKind, VehicleStatus } from './types';

interface RemoteVehicle {
  id?: number | string;
  plate?: string;
  model?: string;
  name?: string;
  kind?: string;
  kind_label?: string;
  image?: string | null;
  specs?: string[];
  price_label?: string;
  landing_label?: string;
  status?: string;
  lat?: number;
  lon?: number;
  latitude?: number;
  longitude?: number;
  bearing?: number;
  speed_kmh?: number;
  driver_name?: string;
}

const knownKinds = new Set<VehicleKind>(vehicleKinds.map((item) => item.kind));

function asKind(value: string | undefined): VehicleKind {
  return value && knownKinds.has(value as VehicleKind) ? value as VehicleKind : 'gazelle';
}

function rowsOf(payload: unknown): RemoteVehicle[] {
  if (Array.isArray(payload)) return payload as RemoteVehicle[];
  if (payload && typeof payload === 'object' && 'data' in payload) {
    const data = (payload as { data: unknown }).data;
    if (Array.isArray(data)) return data as RemoteVehicle[];
  }
  return [];
}

function toCar(row: RemoteVehicle, bookedHere: Set<string>): FleetCar | null {
  const lat = Number(row.lat ?? row.latitude);
  const lon = Number(row.lon ?? row.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const kind = asKind(row.kind);
  const template = vehicleKinds.find((item) => item.kind === kind) ?? vehicleKinds[0];
  const id = String(row.id ?? `${kind}-${lat}-${lon}`);
  const status: VehicleStatus = row.status === 'free' ? 'free' : 'busy';
  const speed = Number(row.speed_kmh ?? 0);
  return {
    id,
    plate: row.plate || 'без номера',
    model: row.model || row.name || template.kindLabel,
    kind,
    kindLabel: row.kind_label || template.kindLabel,
    image: row.image || template.image,
    specs: Array.isArray(row.specs) && row.specs.length ? row.specs : template.specs,
    priceLabel: row.price_label || template.priceLabel,
    landingLabel: row.landing_label || template.landingLabel,
    status,
    lat,
    lon,
    bearing: Number(row.bearing ?? 0),
    speedKmh: Number.isFinite(speed) ? speed : 0,
    moving: status === 'busy' && speed > 0,
    heldByDemo: bookedHere.has(id),
    driverName: row.driver_name || undefined,
  };
}

/**
 * Reads GET /fleet. If the route is unavailable, the map keeps the local demo fleet
 * and stops polling until the page is opened again.
 * Expected item: id, plate, model, kind, status free|busy, lat, lon, bearing, speed_kmh.
 */
export function createServerFleet(): FleetFeed {
  let live = false;
  let active = false;
  let endpointUnavailable = false;
  let cars: FleetCar[] = [];
  const bookedHere = new Set<string>();
  const listeners = new Set<() => void>();
  let timer = 0;

  function emit(): void {
    listeners.forEach((listener) => listener());
  }

  async function pull(): Promise<void> {
    if (!active || endpointUnavailable) return;

    try {
      const payload = await apiGet<unknown>('/fleet');
      if (!active) return;

      const next = rowsOf(payload).map((row) => toCar(row, bookedHere)).filter((car): car is FleetCar => car !== null);
      live = true;
      demoFleet.stop();
      cars = next;
      emit();
    } catch (error) {
      if (!active) return;

      const missing = error instanceof ApiError && (error.status === 404 || error.status === 405);
      if (missing) {
        endpointUnavailable = true;
        window.clearInterval(timer);
        timer = 0;
      }

      if (!live) {
        demoFleet.start();
        emit();
      }
    }
  }

  function patch(id: string, status: VehicleStatus): void {
    const car = cars.find((item) => item.id === id);
    if (!car) return;
    car.status = status;
    car.moving = status === 'busy';
    car.heldByDemo = status === 'busy';
    if (status === 'busy') bookedHere.add(id);
    else bookedHere.delete(id);
    emit();
  }

  return {
    start() {
      if (active) return;
      active = true;
      endpointUnavailable = false;
      void pull();
      timer = window.setInterval(() => {
        void pull();
      }, 2000);
    },
    stop() {
      active = false;
      window.clearInterval(timer);
      timer = 0;
      demoFleet.stop();
    },
    cars: () => (live ? cars : demoFleet.cars()),
    fromServer: () => live,
    subscribe(listener) {
      listeners.add(listener);
      const unsubscribeDemo = demoFleet.subscribe(listener);
      return () => {
        listeners.delete(listener);
        unsubscribeDemo();
      };
    },
    book(id) {
      if (!live) return demoFleet.book(id);
      const car = cars.find((item) => item.id === id);
      if (!car || car.status !== 'free') return false;
      patch(id, 'busy');
      void apiPost(`/fleet/${id}/book`).then(() => pull()).catch(() => pull());
      return true;
    },
    release(id) {
      if (!live) return demoFleet.release(id);
      const car = cars.find((item) => item.id === id);
      if (!car?.heldByDemo) return false;
      patch(id, 'free');
      void apiPost(`/fleet/${id}/release`).then(() => pull()).catch(() => pull());
      return true;
    },
  };
}

export const fleet = createServerFleet();
