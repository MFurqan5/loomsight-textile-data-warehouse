export type NavPage =
  | 'overview'
  | 'production'
  | 'sales'
  | 'inventory'
  | 'purchasing'
  | 'warehouse'
  | 'etl'
  | 'sources'
  | 'reports'
  | 'settings';

export interface GlobalFilters {
  startDate: string;
  endDate: string;
  category: string;
  factoryId: string;
  departmentId: string;
}

export interface FilterOptions {
  categories: string[];
  fabric_types: string[];
  factories: { factory_id: number; factory_key: number; factory_name: string; location: string }[];
  departments: { department_id: number; department_key: number; department_name: string }[];
  date_bounds: { min_date: string; max_date: string };
}

export interface KpiMetric {
  value: number;
  change_pct?: number;
}

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}
