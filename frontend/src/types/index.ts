export type NavPage =
  | 'overview'
  | 'production'
  | 'sales'
  | 'inventory'
  | 'purchasing'
  | 'management'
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
  productId: string;
  customerId: string;
  supplierId: string;
}

export interface FilterOptions {
  categories: string[];
  fabric_types: string[];
  factories: { factory_id: number; factory_key: number; factory_name: string; location: string }[];
  departments: { department_id: number; department_key: number; department_name: string }[];
  products: { product_id: number; product_name: string; category: string }[];
  customers: { customer_id: number; customer_name: string; region: string }[];
  suppliers: { supplier_id: number; supplier_name: string; region: string }[];
  date_bounds: { min_date: string; max_date: string };
}

export interface KpiMetric {
  value: number;
  previous?: number;
  change_pct?: number;
}

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  tone: 'emerald' | 'amber' | 'blue' | 'rose';
  timestamp: string;
  targetPage?: NavPage;
}
