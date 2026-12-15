export type VehicleKind =
  | 'gazelle'
  | 'kamaz'
  | 'trailer'
  | 'excavator'
  | 'manipulator'
  | 'evacuator'
  | 'tractor'
  | 'pickup';

export type VehicleStatus = 'free' | 'busy';

export const statusLabels: Record<VehicleStatus, string> = {
  free: 'Свободна',
  busy: 'Занята',
};

/** One machine on the map. A later GPS feed can fill the same shape. */
export interface FleetCar {
  id: string;
  plate: string;
  model: string;
  kind: VehicleKind;
  kindLabel: string;
  image: string;
  specs: string[];
  priceLabel: string;
  landingLabel: string;
  status: VehicleStatus;
  lat: number;
  lon: number;
  bearing: number;
  speedKmh: number;
  moving: boolean;
  heldByDemo: boolean;
  driverName?: string;
}

export interface FleetFeed {
  start(): void;
  stop(): void;
  cars(): readonly FleetCar[];
  /** True when the last successful load came from GET /fleet. */
  fromServer(): boolean;
  subscribe(listener: () => void): () => void;
  book(id: string): boolean;
  release(id: string): boolean;
}
