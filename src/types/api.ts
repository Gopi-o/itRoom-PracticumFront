export interface PriceList {
  id: number;
  mode_transport_id: number | null;
  category: string;
  name: string;
  billing_mode: 'distance' | 'fixed' | 'time' | string;
  landing_price: string | number | null;
  minimal_price: string | number | null;
  price_per_km: string | number | null;
  price_per_minute: string | number | null;
  min_time_minutes: number | null;
  urban_coefficient: string | number | null;
  suburban_coefficient: string | number | null;
  peak_coefficient: string | number | null;
  is_active?: boolean;
  mode_transport?: { id: number; name: string } | null;
}

export interface TransportType {
  id: number;
  name: string;
  characteristics: Record<string, string | number | boolean> | null;
  price_lists: PriceList[];
}

export interface Article {
  id: number;
  title: string;
  short_text: string;
  image_url: string;
  type: string;
  published_at: string;
}

export interface Review {
  id: number;
  rating: number;
  comment: string | null;
  created_at: string;
  author?: {
    name?: string;
    surname?: string;
    avatar?: string | null;
  } | null;
}

export interface AuthUser {
  id: number;
  name: string;
  surname: string;
  patronymic?: string | null;
  phone: string;
  avatar?: string | null;
  active_role: 'customer' | 'driver' | 'loader' | 'admin' | string;
  roles?: Array<{ id: number; name: string }>;
  driver_license?: DriverLicense | null;
  driver_state?: DriverState | null;
  vehicles?: Vehicle[];
}

export interface DriverLicense {
  license_number: string | null;
  license_date: string | null;
  license_categories: string[] | null;
  has_loaders: boolean;
  loaders_count: number;
}

export interface DriverState {
  is_online: boolean;
  vehicle_id: number | null;
  latitude: number | null;
  longitude: number | null;
  status: string;
}

export interface Vehicle {
  id: number;
  mode_transports_id: number;
  mark: string;
  model: string;
  vin_or_body_number: string;
  photo_path: string | null;
  mode_transport?: TransportType | null;
}

export interface Order {
  id: number;
  client_id: number;
  driver_id: number | null;
  vehicle_id: number | null;
  mode_transport_id: number;
  cargo_name: string;
  cargo_type: 'consolidated' | 'non_consolidated';
  route_from: string;
  route_to: string;
  route_from_lat?: number | string | null;
  route_from_lng?: number | string | null;
  route_to_lat?: number | string | null;
  route_to_lng?: number | string | null;
  distance_kilometers: number;
  duration_minutes: number;
  price_rub: number;
  offer_price_rub: number | null;
  offer_duration_minutes: number | null;
  loaders_count?: number;
  loader_service?: string | null;
  loader?: { name: string; surname: string; phone?: string } | null;
  status: 'searching' | 'offered' | 'assigned' | 'in_progress' | 'completed' | 'cancelled' | 'paid';
  paid_at?: string | null;
  created_at: string;
  route_geometry?: {
    type: 'LineString';
    coordinates: [number, number][];
  } | null;
  mode_transport?: TransportType;
  client?: Pick<AuthUser, 'name' | 'surname' | 'phone'>;
  driver?: Pick<AuthUser, 'name' | 'surname' | 'phone'>;
}
