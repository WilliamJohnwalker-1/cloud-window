import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { useFinanceStore } from './useFinanceStore';
import { generateEAN13 } from '../utils/barcode';
import { applyOrdersDateFilters } from '../utils/fetchOrdersDateParams';
import { resolvePrice } from '../utils/priceResolver';
import { buildStoreRetailOrderRpcItems } from '../utils/storeRetailOrder';
import { getProvinceForCity } from '../utils/provinceMapping';
import type {
  Profile,
  City,
  Product,
  Inventory,
  InventoryLog,
  Order,
  FinancialTransaction,
  OrderItem,
  OrderKind,
  PurchaseOrder,
  ProductWithDetails,
  Notification,
  Store,
  StoreInventory,
  StoreProductPrice,
} from '../types';

export interface ExtendedInventoryLog extends Omit<InventoryLog, 'action'> {
  store_id?: string | null;
  store_name?: string | null;
  action: InventoryLog['action'] | 'settlement_create' | 'settlement_edit' | string;
}

interface CartCreateItem {
  productId: string;
  quantity: number;
  isSample?: boolean;
}

interface StoreRetailCreateItem {
  product_id: string;
  quantity: number;
  price: number;
}

interface PurchaseOrderCreateItem {
  store_id: string;
  city_id: string;
  supplier_id?: string | null;
  products: Array<{ product_id: string; quantity: number; lineTotal?: number }>;
}

interface SlowMovingAlertNotificationInput {
  scopeLabel: string;
  slowMovingRatio: number;
  slowMovingCost: number;
  totalInventoryCost: number;
}

interface ProfileRow {
  id: string;
  email: string;
  full_name?: string;
  avatar_url?: string | null;
  active_session_id?: string | null;
  role: Profile['role'];
  city_id?: string | null;
  default_store_id?: string | null;
  cities?: { name: string } | null;
  store_name?: string | null;
  created_at: string;
  updated_at: string;
}

interface OrderItemRow {
  id: string;
  order_id: string;
  product_id: string;
  quantity: number;
  retail_price?: number | string | null;
  discount_price?: number | string | null;
  is_sample?: boolean | null;
  products?: {
    name?: string;
    city_id?: string;
    cost?: number | string | null;
    one_time_cost?: number | string | null;
    cities?: { name: string } | null;
  } | null;
}

interface OrderRow {
  id: string;
  distributor_id: string;
  profiles?: { email?: string; store_name?: string | null } | Array<{ email?: string; store_name?: string | null }> | null;
  store_id?: string | null;
  stores?: { name?: string | null } | Array<{ name?: string | null }> | null;
  city_id?: string | null;
  supplier_id?: string | null;
  cities?: { name: string } | Array<{ name: string }> | null;
  status?: Order['status'];
  order_kind?: Order['order_kind'] | null;
  external_channel?: Order['external_channel'] | null;
  external_order_no?: string | null;
  payment_method?: Order['payment_method'];
  payment_status?: Order['payment_status'];
  payment_transaction_id?: string | null;
  payment_amount?: number | string | null;
  payment_paid_at?: string | null;
  payment_note?: string | null;
  refunded_items?: Order['refunded_items'] | null;
  total_retail_amount?: number | string | null;
  total_discount_amount?: number | string | null;
  order_date?: string | null;
  confirmed_at?: string | null;
  created_at: string;
  order_items?: OrderItemRow[];
}

interface PurchaseOrderItemRow {
  id: string;
  purchase_order_id: string;
  product_id: string;
  ordered_quantity?: number | string | null;
  delivered_quantity?: number | string | null;
  delivery_status?: string | null;
  delivered_at?: string | null;
  confirmed_by?: string | null;
  line_total?: number | string | null;
  created_at: string;
  products?: { name?: string | null; cost?: number | string | null } | Array<{ name?: string | null; cost?: number | string | null }> | null;
}

interface PurchaseOrderRow {
  id: string;
  store_id: string;
  city_id: string;
  total_cost_amount?: number | string | null;
  supplier_id?: string | null;
  status?: string | null;
  created_by: string;
  notes?: string | null;
  order_date?: string | null;
  created_at: string;
  updated_at: string;
  stores?: { name?: string | null; address?: string | null } | Array<{ name?: string | null; address?: string | null }> | null;
  cities?: { name?: string | null } | Array<{ name?: string | null }> | null;
  suppliers?: { company_name?: string | null } | Array<{ company_name?: string | null }> | null;
  purchase_order_items?: PurchaseOrderItemRow[];
}

interface ProductRow {
  id: string;
  name: string;
  price?: number | string | null;
  cost?: number | string | null;
  one_time_cost?: number | string | null;
  material_cost?: number | string | null;
  cumulative_cost_quantity?: number | string | null;
  cumulative_cost_amount?: number | string | null;
  discount_price?: number | string | null;
  city_id: string;
  sku?: string | null;
  category?: string | null;
  series_id?: string | null;
  image_url?: string | null;
  barcode?: string | null;
  created_at: string;
  updated_at: string;
  cities?: { name: string } | null;
  product_series?: { name?: string | null } | null;
  inventory?: { quantity?: number | null; min_quantity?: number | null } | null;
}

interface StoreRow {
  id: string;
  name: string;
  city_id: string;
  distributor_id?: string | null;
  discount_rate?: number | string | null;
  contact?: string | null;
  address?: string | null;
  phone?: string | null;
  settlement_day?: number | null;
  cooperation_mode?: Store['cooperation_mode'] | null;
  contract_expiry_date?: string | null;
  grade?: Store['grade'] | null;
  contract_file_url?: string | null;
  invoice_title?: string | null;
  tax_id?: string | null;
  bank_name?: string | null;
  bank_account?: string | null;
  invoice_phone?: string | null;
  invoice_address?: string | null;
  status?: Store['status'] | null;
  created_at: string;
  updated_at: string;
  cities?: { name: string } | Array<{ name: string }> | null;
  profiles?: { email?: string } | Array<{ email?: string }> | null;
}

interface StoreInventoryRow {
  id: string;
  store_id: string;
  product_id: string;
  quantity?: number | string | null;
  min_quantity?: number | string | null;
  updated_at: string;
  products?: { name?: string } | Array<{ name?: string }> | null;
}

interface StoreProductPriceRow {
  id: string;
  store_id: string;
  product_id: string;
  override_price?: number | string | null;
  created_at: string;
  updated_at: string;
}

interface InventoryLogRow {
  id: string;
  product_id: string;
  operator_id: string;
  action: string;
  delta_quantity: number | string;
  before_quantity: number | string;
  after_quantity: number | string;
  note?: string | null;
  created_at: string;
  store_id?: string | null;
  products?: { name?: string | null } | null;
  stores?: { name?: string | null } | null;
}

interface DistributorProductPriceRow {
  product_id: string;
  discount_price: number | string;
}

interface StoreCreateInput {
  name: string;
  city_id: string;
  distributor_id?: string | null;
  discount_rate?: number;
  contact?: string;
  address?: string;
  phone?: string;
  settlement_day?: number | null;
  cooperation_mode?: Store['cooperation_mode'] | null;
  contract_expiry_date?: string | null;
  grade?: Store['grade'] | null;
  contract_file_url?: string | null;
  invoice_title?: string | null;
  tax_id?: string | null;
  bank_name?: string | null;
  bank_account?: string | null;
  invoice_phone?: string | null;
  invoice_address?: string | null;
}

interface StoreUpdateInput {
  name?: string;
  city_id?: string;
  distributor_id?: string | null;
  discount_rate?: number;
  contact?: string;
  address?: string;
  phone?: string;
  settlement_day?: number | null;
  cooperation_mode?: Store['cooperation_mode'] | null;
  contract_expiry_date?: string | null;
  grade?: Store['grade'] | null;
  contract_file_url?: string | null;
  invoice_title?: string | null;
  tax_id?: string | null;
  bank_name?: string | null;
  bank_account?: string | null;
  invoice_phone?: string | null;
  invoice_address?: string | null;
  status?: Store['status'];
}

interface RpcErrorLike {
  code?: string;
  message?: string;
}

interface DetailedErrorLike {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

interface AuthUserLike {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

const SESSION_GRACE_WINDOW_MS = 20_000;
const SESSION_RETRY_DELAY_MS = 600;
const SESSION_RETRY_TIMES = 2;
const UUID_LIKE_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const unpaidRetailAutoDeleteMs = 30 * 60 * 1000;
const paidRetailStatuses = new Set(['paid', 'partial_refunded', 'refunded']);
const unpaidRetailStatuses = new Set(['', 'pending', 'unpaid', 'failed', 'timeout', 'closed', 'cancelled']);

let sessionGuardGraceUntil = 0;

const isUuidLike = (value: string): boolean => UUID_LIKE_REGEX.test(value);

const normalizeError = (error: unknown): Error => {
  if (error instanceof Error) return error;
  return new Error(typeof error === 'string' ? error : '未知错误');
};

const isInvalidRefreshTokenError = (error: unknown): boolean => {
  const normalized = normalizeError(error);
  const message = normalized.message.toLowerCase();
  return message.includes('invalid refresh token') || message.includes('refresh token not found');
};

const isMissingStoreInvoiceColumnError = (error: unknown): boolean => {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const raw = error as DetailedErrorLike;
  const code = String(raw.code || '');
  const message = `${raw.message || ''} ${raw.details || ''} ${raw.hint || ''}`.toLowerCase();
  const hasInvoiceColumn = ['invoice_title', 'tax_id', 'bank_name', 'bank_account', 'invoice_phone', 'invoice_address'].some((column) => message.includes(column));
  const hasMissingHint = message.includes('does not exist') || message.includes('could not find the') || message.includes('schema cache');

  return hasInvoiceColumn && (hasMissingHint || code === '42703' || code === 'PGRST204');
};

const formatSupabaseError = (error: unknown): Error => {
  const fallbackError = normalizeError(error);
  const raw = error as DetailedErrorLike | null;
  const message = raw?.message ?? fallbackError.message;
  const code = raw?.code ? ` [${raw.code}]` : '';
  const details = raw?.details ? ` ${raw.details}` : '';
  const hint = raw?.hint ? ` 提示: ${raw.hint}` : '';
  return new Error(`${message}${code}${details}${hint}`.trim());
};

const ensureProfileForAuthUser = async (authUser: AuthUserLike): Promise<ProfileRow> => {
  const { data: existingProfile, error: existingError } = await supabase
    .from('profiles')
    .select('*, cities(name)')
    .eq('id', authUser.id)
    .maybeSingle();

  if (existingError) throw formatSupabaseError(existingError);
  if (existingProfile) return existingProfile;

  const metadata = authUser.user_metadata || {};
  const cityIdRaw = typeof metadata.city_id === 'string' ? metadata.city_id.trim() : '';
  const storeNameRaw = typeof metadata.store_name === 'string' ? metadata.store_name.trim() : null;

  if (!isUuidLike(cityIdRaw)) {
    throw new Error('账号资料不完整（缺少城市），无法自动创建档案。请联系管理员处理该账号。');
  }

  const { data: insertedProfile, error: insertError } = await supabase
    .from('profiles')
    .insert({
      id: authUser.id,
      email: authUser.email || '',
      role: 'distributor',
      city_id: cityIdRaw,
    store_name: storeNameRaw || null,
    })
    .select('*, cities(name)')
    .single();

  if (insertError) throw formatSupabaseError(insertError);
  return insertedProfile;
};

const setSessionGuardGraceWindow = (): void => {
  sessionGuardGraceUntil = Date.now() + SESSION_GRACE_WINDOW_MS;
};

const isWithinSessionGuardGraceWindow = (): boolean => Date.now() <= sessionGuardGraceUntil;

const waitMs = async (ms: number): Promise<void> => {
  await new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
};

const createRequestId = (prefix: 'batch' | 'outbound', userId: string): string => {
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${userId}-${Date.now()}-${randomPart}`;
};

const coalesceOrderKind = (kind: OrderRow['order_kind']): OrderKind => (
  kind === 'retail' ? 'retail' :
  kind === 'return' ? 'return' :
  kind === 'settlement' ? 'settlement' :
  kind === 'purchase' ? 'purchase' :
  kind === 'external' ? 'external' :
  'distribution'
);

const shouldAutoDeleteStaleRetailOrder = (row: Pick<OrderRow, 'order_kind' | 'payment_status' | 'created_at'>): boolean => {
  if (coalesceOrderKind(row.order_kind) !== 'retail') return false;

  const paymentStatus = String(row.payment_status || '').toLowerCase();
  if (paidRetailStatuses.has(paymentStatus)) return false;
  if (!unpaidRetailStatuses.has(paymentStatus)) return false;

  const createdAtMs = new Date(row.created_at).getTime();
  if (!Number.isFinite(createdAtMs)) return false;

  return Date.now() - createdAtMs >= unpaidRetailAutoDeleteMs;
};

const shouldFallbackToLegacyFlow = (
  error: RpcErrorLike | null,
  rpcName: 'create_batch_order_atomic' | 'create_settlement_order_atomic' | 'outbound_stock_atomic',
): boolean => {
  if (!error) return false;
  const message = String(error.message || '').toLowerCase();
  const missingByCode = error.code === '42883' || error.code === 'PGRST202';

  if (missingByCode) return true;

  const onOrdersTable = message.includes('relation "orders"') || message.includes('table "orders"');
  const legacyColumnHit =
    message.includes('column "quantity"')
    || message.includes('column "unit_price"')
    || message.includes('column "product_id"')
    || message.includes('column "total_amount"')
    || message.includes('column "total-amount"')
    || message.includes('column quantity')
    || message.includes('column unit_price')
    || message.includes('column product_id')
    || message.includes('column total_amount')
    || message.includes('column total-amount');
  const legacyNotNullHit = error.code === '23502' && onOrdersTable && legacyColumnHit;
  if (legacyNotNullHit) return true;

  if (rpcName === 'create_batch_order_atomic') {
    return message.includes('could not find the function public.create_batch_order_atomic');
  }

  if (rpcName === 'create_settlement_order_atomic') {
    return message.includes('could not find the function public.create_settlement_order_atomic');
  }

  return message.includes('could not find the function public.outbound_stock_atomic');
};

const isMissingRpcFunction = (error: RpcErrorLike | null): boolean => {
  if (!error) return false;
  const message = String(error.message || '').toLowerCase();
  return error.code === '42883'
    || error.code === 'PGRST202'
    || message.includes('could not find the function');
};

type StoreInventoryChangePayload = {
  store_id?: string | null;
};

let inventoryRealtimeChannel: ReturnType<typeof supabase.channel> | null = null;
let inventoryRealtimeStoreId: string | null = null;
let ordersFetchToken = 0;

interface AppState {
  user: Profile | null;
  cities: City[];
  products: ProductWithDetails[];
  inventory: Inventory[];
  inventoryLogs: ExtendedInventoryLog[];
  orders: Order[];
  purchaseOrders: PurchaseOrder[];
  distributors: Profile[];
  stores: Store[];
  storeInventory: StoreInventory[];
  storeProductPrices: StoreProductPrice[];
  notifications: Notification[];
  isLoading: boolean;
  isOfflineMode: boolean;
  isDarkMode: boolean;

  setUser: (user: Profile | null) => void;
  setLoading: (loading: boolean) => void;
  setOfflineMode: (offline: boolean) => void;
  setDarkMode: (darkMode: boolean) => void;
  ensureActiveSession: () => Promise<Error | null>;

  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (
    email: string,
    password: string,
    role?: string,
    cityId?: string,
  ) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;

  fetchCities: () => Promise<void>;
  moveCityOrder: (cityId: string, direction: 'up' | 'down') => Promise<{ error: Error | null }>;
  fetchProducts: () => Promise<void>;
  fetchInventory: () => Promise<void>;
  fetchInventoryLogs: (storeId?: string | null) => Promise<void>;
  subscribeInventoryRealtime: (storeId?: string | null) => void;
  unsubscribeInventoryRealtime: () => void;
  fetchOrders: (startDate?: string, endDate?: string) => Promise<void>;
  fetchDistributors: () => Promise<void>;
  fetchStores: () => Promise<void>;
  fetchOwnedStores: () => Promise<Store[]>;
  setDefaultStore: (storeId: string) => Promise<{ error: Error | null }>;
  fetchStoreInventory: (storeId: string) => Promise<void>;
  fetchAllStoreInventory: () => Promise<void>;
  fetchStoreProductPrices: (storeId: string) => Promise<void>;
  fetchAllData: () => Promise<void>;
  generateCityChannelReport: () => CityChannelReportRow[];
  generateProductDetailReport: () => ProductDetailReportRow[];
  generatePaymentReport: (transactions?: FinancialTransaction[]) => PaymentReportRow[];

  addCity: (name: string) => Promise<{ error: Error | null }>;
  deleteCity: (id: string) => Promise<{ error: Error | null }>;
  addStore: (store: StoreCreateInput) => Promise<{ error: Error | null }>;
  updateStore: (id: string, updates: StoreUpdateInput) => Promise<{ error: Error | null }>;
  deactivateStore: (id: string) => Promise<{ error: Error | null }>;
  deleteStore: (id: string) => Promise<{ error: Error | null }>;
  updateDistributorProfile: (id: string, cityId: string, storeName?: string) => Promise<{ error: Error | null }>;
  updateOwnStoreName: (storeName: string) => Promise<{ error: Error | null }>;
  updateOwnAvatar: (avatarUrl: string) => Promise<{ error: Error | null }>;
  fetchNotifications: () => Promise<void>;
  createSlowMovingAlertNotification: (payload: SlowMovingAlertNotificationInput) => Promise<{ error: Error | null }>;
  acceptOrder: (orderId: string) => Promise<{ error: Error | null }>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;

  addProduct: (
    product: Omit<Product, 'id' | 'created_at' | 'updated_at' | 'cost'> & { cost?: number | null },
  ) => Promise<{ error: Error | null }>;
  updateProduct: (
    id: string,
    updates: Omit<Partial<Product>, 'cost'> & { cost?: number | null },
  ) => Promise<{ error: Error | null }>;
  deleteProduct: (id: string) => Promise<{ error: Error | null }>;
  setDistributorProductDiscount: (
    distributorId: string,
    productId: string,
    discountPrice: number,
  ) => Promise<{ error: Error | null }>;
  setStoreProductPrice: (storeId: string, productId: string, price: number) => Promise<{ error: Error | null }>;

  updateInventory: (
    productId: string,
    quantity: number,
    options?: {
      skipRefresh?: boolean;
      action?: 'inbound' | 'manual_adjust' | 'quick_add' | 'quick_reduce';
      note?: string;
      beforeQuantity?: number;
    },
  ) => Promise<{ error: Error | null }>;
  updateStoreInventory: (
    storeId: string,
    productId: string,
    quantity: number,
    options?: { skipRefresh?: boolean; note?: string; beforeQuantity?: number },
  ) => Promise<{ error: Error | null }>;
  returnStoreInventoryToWarehouse: (
    storeId: string,
    items: Array<{ productId: string; quantity: number }>,
    orderDate?: string,
  ) => Promise<{ error: Error | null }>;
  updateInventorySettings: (
    productId: string,
    quantity: number,
    minQuantity: number,
  ) => Promise<{ error: Error | null }>;
  findProductByBarcode: (barcode: string) => ProductWithDetails | undefined;
  inboundStock: (barcode: string, quantity: number) => Promise<{ error: Error | null }>;
  outboundStock: (barcode: string, quantity: number) => Promise<{ error: Error | null }>;

  backfillBarcodes: () => Promise<{ count: number; error: Error | null }>;

  createStoreRetailOrder: (
    storeId: string,
    items: StoreRetailCreateItem[],
  ) => Promise<{ error: Error | null }>;
  createSettlementOrder: (
    storeId: string,
    items: StoreRetailCreateItem[],
    orderDate?: string,
    settlementAmount?: number,
    settlementNote?: string,
  ) => Promise<{ error: Error | null }>;
  editSettlementOrder: (
    orderId: string,
    items: StoreRetailCreateItem[],
    settlementAmount?: number,
    settlementNote?: string,
  ) => Promise<{ error: Error | null }>;
  confirmSettlementOrder: (orderId: string) => Promise<{ error: Error | null }>;
  createPurchaseOrder: (items: PurchaseOrderCreateItem[]) => Promise<{ error: Error | null }>;
  confirmPurchaseDelivery: (orderId: string) => Promise<{ error: Error | null }>;
  fetchPurchaseOrders: () => Promise<void>;
  createPurchaseOrderV2: (items: PurchaseOrderCreateItem[], orderDate?: string) => Promise<{ orderIds?: string[]; error: Error | null }>;
  confirmPurchaseItemDelivery: (purchaseOrderId: string, itemId: string, deliveredQuantity: number) => Promise<{ error: Error | null }>;
  deletePurchaseOrderV2: (purchaseOrderId: string) => Promise<{ error: Error | null }>;
  fetchUndeliveredItems: () => Promise<Array<{
    item_id: string;
    purchase_order_id: string;
    purchase_order_no: string;
    order_business_date: string | null;
    ordered_at: string;
    product_name: string;
    ordered_quantity: number;
    store_name: string;
    store_address: string;
    days_since_ordered: number;
  }>>;
  createBatchOrders: (items: CartCreateItem[], storeId?: string | null, orderDate?: string) => Promise<{ error: Error | null }>;
  modifyDistributionOrder: (orderId: string, items: { order_item_id: string; new_quantity: number }[]) => Promise<{ error: Error | null }>;
  deleteOrder: (orderId: string) => Promise<{ error: Error | null }>;
  uploadProductImage: (uri: string) => Promise<{ publicUrl: string | null; error: Error | null }>;
}

const pickFirstRelation = <T>(value: T | T[] | null | undefined): T | null => {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
};

const mapProfile = (raw: ProfileRow): Profile => ({
  id: raw.id,
  email: raw.email,
  full_name: raw.full_name,
  avatar_url: raw.avatar_url ?? undefined,
  role: raw.email === '2330605169@qq.com' ? 'super_admin' : raw.role,
  city_id: raw.city_id,
  city_name: raw.cities?.name,
  default_store_id: raw.default_store_id ?? null,
  store_name: raw.store_name,
  created_at: raw.created_at,
  updated_at: raw.updated_at,
});

const mapStore = (raw: StoreRow): Store => {
  const cityData = pickFirstRelation(raw.cities);
  const distributorData = pickFirstRelation(raw.profiles);

  return {
    id: raw.id,
    name: raw.name,
    city_id: raw.city_id,
    city_name: cityData?.name,
    distributor_id: raw.distributor_id ?? null,
    distributor_email: distributorData?.email ?? null,
    discount_rate: Number(raw.discount_rate ?? 1),
    contact: raw.contact ?? undefined,
    address: raw.address ?? undefined,
    phone: raw.phone ?? undefined,
    settlement_day: raw.settlement_day ?? null,
    cooperation_mode: raw.cooperation_mode ?? null,
    contract_expiry_date: raw.contract_expiry_date ?? null,
    grade: raw.grade ?? null,
    contract_file_url: raw.contract_file_url ?? null,
    invoice_title: raw.invoice_title ?? null,
    tax_id: raw.tax_id ?? null,
    bank_name: raw.bank_name ?? null,
    bank_account: raw.bank_account ?? null,
    invoice_phone: raw.invoice_phone ?? null,
    invoice_address: raw.invoice_address ?? null,
    status: raw.status || 'active',
    created_at: raw.created_at,
    updated_at: raw.updated_at,
  };
};

const mapStoreInventory = (raw: StoreInventoryRow): StoreInventory => {
  const productData = pickFirstRelation(raw.products);

  return {
    id: raw.id,
    store_id: raw.store_id,
    product_id: raw.product_id,
    product_name: productData?.name,
    quantity: Number(raw.quantity || 0),
    min_quantity: raw.min_quantity === null || raw.min_quantity === undefined
      ? undefined
      : Number(raw.min_quantity),
    updated_at: raw.updated_at,
  };
};

const mapStoreProductPrice = (raw: StoreProductPriceRow): StoreProductPrice => ({
  id: raw.id,
  store_id: raw.store_id,
  product_id: raw.product_id,
  override_price: Number(raw.override_price || 0),
  created_at: raw.created_at,
  updated_at: raw.updated_at,
});

const applyRetailRefundProjection = (order: Order): Order => {
  if (order.order_kind !== 'retail') return order;

  const hasRefundEvidence = order.items.some((item) => Number(item.quantity || 0) <= 0);
  if (!hasRefundEvidence) return order;

  const remainingItems = order.items.filter((item) => Number(item.quantity || 0) > 0);
  const remainingRetailTotal = Number(
    remainingItems
      .reduce((sum, item) => sum + Number(item.retail_price || 0) * Number(item.quantity || 0), 0)
      .toFixed(2),
  );
  const remainingDiscountTotal = Number(
    remainingItems
      .reduce((sum, item) => sum + Number(item.discount_price || 0) * Number(item.quantity || 0), 0)
      .toFixed(2),
  );

  return {
    ...order,
    total_retail_amount: remainingRetailTotal,
    total_discount_amount: remainingDiscountTotal,
    payment_amount: remainingRetailTotal,
    payment_status: remainingItems.length === 0 ? 'refunded' : 'partial_refunded',
  };
};

const requireProductCosts = (
  product: OrderItemRow['products'],
  orderId: string,
  productId: string,
): { unitCost: number; oneTimeCost: number } => {
  if (!product || product.cost == null || product.one_time_cost == null) {
    throw new Error(`订单成本数据异常：order ${orderId} product ${productId} 缺少 products 成本字段`);
  }

  return {
    unitCost: Number(product.cost),
    oneTimeCost: Number(product.one_time_cost),
  };
};

const mapOrder = (raw: OrderRow): Order => {
  const profileData = pickFirstRelation(raw.profiles);
  const cityData = pickFirstRelation(raw.cities);
  const storeData = pickFirstRelation(raw.stores);
  const items: OrderItem[] = (raw.order_items || []).map((it) => {
    const costs = requireProductCosts(it.products, raw.id, it.product_id);
    return {
      id: it.id,
      order_id: it.order_id,
      product_id: it.product_id,
      product_name: it.products?.name,
      city_name: it.products?.cities?.name,
      is_sample: Boolean(it.is_sample),
      quantity: it.quantity,
      retail_price: Number(it.retail_price || 0),
      discount_price: Number(it.discount_price || 0),
      unit_cost: costs.unitCost,
      one_time_cost: costs.oneTimeCost,
    };
  });

  const mappedOrder: Order = {
    id: raw.id,
    distributor_id: raw.distributor_id,
    distributor_email: profileData?.email,
    distributor_store: profileData?.store_name ?? undefined,
    store_id: raw.store_id ?? null,
    store_name: storeData?.name ?? null,
    city_id: raw.city_id ?? undefined,
    city_name: cityData?.name,
    supplier_id: raw.supplier_id ?? null,
    status: raw.status || 'pending',
    order_kind: coalesceOrderKind(raw.order_kind),
    external_channel: raw.external_channel ?? null,
    external_order_no: raw.external_order_no ?? null,
    payment_method: raw.payment_method ?? null,
    payment_status: raw.payment_status ?? null,
    payment_transaction_id: raw.payment_transaction_id ?? null,
    payment_amount: raw.payment_amount == null ? null : Number(raw.payment_amount),
    payment_paid_at: raw.payment_paid_at ?? null,
    payment_note: raw.payment_note ?? null,
    refunded_items: raw.refunded_items ?? undefined,
    total_retail_amount: Number(raw.total_retail_amount || 0),
    total_discount_amount: Number(raw.total_discount_amount || 0),
    order_date: raw.order_date ?? null,
    confirmed_at: raw.confirmed_at ?? null,
    created_at: raw.created_at,
    items,
  };

  return applyRetailRefundProjection(mappedOrder);
};

const mapPurchaseOrder = (row: PurchaseOrderRow): PurchaseOrder => {
  const storeData = pickFirstRelation(row.stores);
  const cityData = pickFirstRelation(row.cities);
  const supplierData = pickFirstRelation(row.suppliers);

  return {
    id: row.id,
    store_id: row.store_id,
    store_name: storeData?.name ?? undefined,
    city_id: row.city_id,
    city_name: cityData?.name ?? undefined,
    total_cost_amount: Number(row.total_cost_amount || 0),
    supplier_id: row.supplier_id ?? null,
    supplier_name: supplierData?.company_name ?? null,
    status: row.status === 'delivered'
      ? 'delivered'
      : row.status === 'partially_delivered'
        ? 'partially_delivered'
        : 'pending',
    created_by: row.created_by,
    notes: row.notes ?? null,
    order_date: row.order_date ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    items: (row.purchase_order_items || []).map((item) => {
      const productData = pickFirstRelation(item.products);
      return {
        id: item.id,
        purchase_order_id: item.purchase_order_id,
        product_id: item.product_id,
        product_name: productData?.name ?? undefined,
        ordered_quantity: Number(item.ordered_quantity || 0),
        delivered_quantity: Number(item.delivered_quantity || 0),
        delivery_status: item.delivery_status === 'delivered' ? 'delivered' : 'pending',
        delivered_at: item.delivered_at ?? null,
        confirmed_by: item.confirmed_by ?? null,
        line_total: Number(item.line_total || 0),
        created_at: item.created_at,
      };
    }),
  };
};

export interface CityChannelReportRow {
  序号: number;
  城市: string;
  城市分级: string;
  渠道门店名称: string;
  合作模式: string;
  月总销售件数: number;
  上月同期销量: number;
  环比增长率: string;
  供货营收: number;
  库存总货值: number;
  sku动销率: string;
  结算账期: number | null;
}

export interface ProductDetailReportRow {
  序号: number;
  城市: string;
  渠道门店: string;
  SKU编号: string;
  产品名称: string;
  品类: string;
  单位成本: number;
  供货价: number;
  终端售价: number;
  当前实物库存: number;
  预留库存: string;
  总可用库存: number;
  安全库存阈值: number;
  本月销量: number;
  上月销量: number;
  库存周转天数: number;
  滞销标记: string;
  单品毛利: number;
}

export interface PaymentReportRow {
  序号: number;
  城市: string;
  渠道门店: string;
  对账周期: string;
  应收货款: number;
  已回款金额: number;
  未结欠款: number;
  逾期天数: number;
  渠道扣点费用: null;
  实际毛利额: null;
  回款状态: string;
}

interface BusinessReportInput {
  orders: Order[];
  stores: Store[];
  products: ProductWithDetails[];
  storeInventory: StoreInventory[];
  transactions?: FinancialTransaction[];
  now?: Date;
}

const isSameMonth = (input: string, year: number, monthIndex: number): boolean => {
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return false;
  return date.getFullYear() === year && date.getMonth() === monthIndex;
};

const resolveSettlementBusinessDate = (order: Pick<Order, 'order_kind' | 'order_date' | 'created_at'>): string => {
  if (order.order_kind === 'settlement') {
    const businessDate = String(order.order_date || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(businessDate)) {
      return `${businessDate}T00:00:00`;
    }
  }
  return order.created_at;
};

const getMonthContext = (now: Date): {
  year: number;
  monthIndex: number;
  prevYear: number;
  prevMonthIndex: number;
  period: string;
} => {
  const year = now.getFullYear();
  const monthIndex = now.getMonth();
  const prevDate = new Date(year, monthIndex - 1, 1);
  return {
    year,
    monthIndex,
    prevYear: prevDate.getFullYear(),
    prevMonthIndex: prevDate.getMonth(),
    period: `${year}-${String(monthIndex + 1).padStart(2, '0')}`,
  };
};

const round2 = (value: number): number => Number(value.toFixed(2));

const calculateStoreOverdueDays = (settlementDay: number | null | undefined, now: Date): number => {
  if (!settlementDay || settlementDay <= 0) return 0;
  const dueDate = new Date(now.getFullYear(), now.getMonth(), settlementDay);
  const diffMs = now.getTime() - dueDate.getTime();
  if (diffMs <= 0) return 0;
  return Math.floor(diffMs / (24 * 60 * 60 * 1000));
};

const getCooperationModeLabel = (mode: Store['cooperation_mode'] | null | undefined): string => {
  if (mode === 'consignment') return '寄售';
  if (mode === 'buyout') return '买断';
  if (mode === 'direct') return '直营';
  return '';
};

const getCityGradeByRevenue = (cityRevenue: number): string => {
  if (cityRevenue > 100000) return 'S级';
  if (cityRevenue >= 30000) return 'A级';
  return 'B级';
};

const getRevenueOrdersForStore = (orders: Order[], storeName: string): Order[] => {
  if (storeName === '云窗') {
    return orders.filter((order) => order.order_kind === 'retail' && (order.store_name || '未指定店铺') === storeName);
  }
  return orders.filter((order) => order.order_kind === 'settlement' && (order.store_name || '未指定店铺') === storeName);
};

export const buildCityChannelReport = ({
  orders,
  stores,
  products,
  storeInventory,
  now = new Date(),
}: BusinessReportInput): CityChannelReportRow[] => {
  const month = getMonthContext(now);
  const activeStores = stores.filter((store) => store.status === 'active');
  const cityRevenueMap = new Map<string, number>();

  activeStores.forEach((store) => {
    const storeName = store.name || '未指定店铺';
    const cityName = store.city_name || '未知城市';
    const revenueOrders = getRevenueOrdersForStore(orders, storeName);
    const monthRevenue = revenueOrders.reduce((sum, order) => {
      if (!isSameMonth(resolveSettlementBusinessDate(order), month.year, month.monthIndex)) return sum;
      return sum + Number(order.total_discount_amount || 0);
    }, 0);
    cityRevenueMap.set(cityName, (cityRevenueMap.get(cityName) || 0) + monthRevenue);
  });

  return activeStores
    .map((store, index) => {
      const storeName = store.name || '未指定店铺';
      const cityName = store.city_name || '未知城市';
      const revenueOrders = getRevenueOrdersForStore(orders, storeName);

      let monthSalesQty = 0;
      let prevMonthSalesQty = 0;
      let supplyRevenue = 0;
      const soldProductIds = new Set<string>();

      revenueOrders.forEach((order) => {
        const orderDate = resolveSettlementBusinessDate(order);
        const isCurrentMonth = isSameMonth(orderDate, month.year, month.monthIndex);
        const isPreviousMonth = isSameMonth(orderDate, month.prevYear, month.prevMonthIndex);
        if (isCurrentMonth) {
          supplyRevenue += Number(order.total_discount_amount || 0);
        }
        order.items.forEach((item) => {
          if (item.is_sample) return;
          if (isCurrentMonth) {
            monthSalesQty += Number(item.quantity || 0);
            soldProductIds.add(item.product_id);
          }
          if (isPreviousMonth) {
            prevMonthSalesQty += Number(item.quantity || 0);
          }
        });
      });

      const inventoryRows = storeInventory.filter((row) => row.store_id === store.id);
      const inventoryValue = inventoryRows.reduce((sum, row) => {
        const product = products.find((item) => item.id === row.product_id);
        const price = storeName === '云窗'
          ? Number(product?.price || 0)
          : Number(product?.discount_price || product?.price || 0);
        return sum + Number(row.quantity || 0) * price;
      }, 0);

      const stockedSkuCount = inventoryRows.length > 0
        ? inventoryRows.filter((row) => Number(row.quantity || 0) > 0).length
        : products.filter((item) => item.city_id === store.city_id).length;
      const skuRate = stockedSkuCount > 0 ? `${round2((soldProductIds.size / stockedSkuCount) * 100)}%` : '0%';
      const momRate = prevMonthSalesQty > 0
        ? `${round2(((monthSalesQty - prevMonthSalesQty) / prevMonthSalesQty) * 100)}%`
        : (monthSalesQty > 0 ? '100%' : '0%');

      return {
        序号: index + 1,
        城市: cityName,
        城市分级: getCityGradeByRevenue(cityRevenueMap.get(cityName) || 0),
        渠道门店名称: storeName,
        合作模式: getCooperationModeLabel(store.cooperation_mode),
        月总销售件数: monthSalesQty,
        上月同期销量: prevMonthSalesQty,
        环比增长率: momRate,
        供货营收: round2(supplyRevenue),
        库存总货值: round2(inventoryValue),
        sku动销率: skuRate,
        结算账期: store.settlement_day ?? null,
      };
    });
};

export const buildProductDetailReport = ({
  orders,
  stores,
  products,
  storeInventory,
  now = new Date(),
}: BusinessReportInput): ProductDetailReportRow[] => {
  const month = getMonthContext(now);
  const purchaseOrders = orders.filter((order) => order.order_kind === 'purchase');
  const rows: ProductDetailReportRow[] = [];

  stores
    .filter((store) => store.status === 'active')
    .forEach((store) => {
      const storeName = store.name || '未指定店铺';
      const revenueOrders = getRevenueOrdersForStore(orders, storeName);
      const productIds = new Set<string>();
      storeInventory.filter((row) => row.store_id === store.id).forEach((row) => productIds.add(row.product_id));
      revenueOrders.forEach((order) => {
        order.items.forEach((item) => {
          if (!item.is_sample) productIds.add(item.product_id);
        });
      });

      Array.from(productIds).forEach((productId) => {
        const product = products.find((item) => item.id === productId);
        if (!product) return;

        const inventoryRow = storeInventory.find((entry) => entry.store_id === store.id && entry.product_id === productId);
        const currentInventory = inventoryRow ? Number(inventoryRow.quantity || 0) : Number(product.quantity || 0);
        const safeThreshold = Number(inventoryRow?.min_quantity || product.min_quantity || 0);
        const terminalPrice = Number(product.price || 0);
        const supplyPrice = storeName === '云窗'
          ? terminalPrice
          : Number(product.discount_price || terminalPrice);
        const unitCost = Number(product.cost || 0);

        const monthSales = revenueOrders.reduce((sum, order) => {
          if (!isSameMonth(resolveSettlementBusinessDate(order), month.year, month.monthIndex)) return sum;
          return sum + order.items
            .filter((item) => !item.is_sample && item.product_id === productId)
            .reduce((itemSum, item) => itemSum + Number(item.quantity || 0), 0);
        }, 0);

        const prevSales = revenueOrders.reduce((sum, order) => {
          if (!isSameMonth(resolveSettlementBusinessDate(order), month.prevYear, month.prevMonthIndex)) return sum;
          return sum + order.items
            .filter((item) => !item.is_sample && item.product_id === productId)
            .reduce((itemSum, item) => itemSum + Number(item.quantity || 0), 0);
        }, 0);

        const purchaseDates = purchaseOrders
          .filter((order) => order.store_id === store.id)
          .filter((order) => order.items.some((item) => item.product_id === productId))
          .map((order) => new Date(order.created_at).getTime())
          .filter((timestamp) => Number.isFinite(timestamp))
          .sort((a, b) => b - a);
        const turnoverDays = purchaseDates.length >= 2
          ? Math.max(1, Math.floor((purchaseDates[0] - purchaseDates[1]) / (24 * 60 * 60 * 1000)))
          : 99;

        rows.push({
          序号: rows.length + 1,
          城市: store.city_name || product.city_name || '未知城市',
          渠道门店: storeName,
          SKU编号: product.sku || '',
          产品名称: product.name,
          品类: product.category || '',
          单位成本: round2(unitCost),
          供货价: round2(supplyPrice),
          终端售价: round2(terminalPrice),
          当前实物库存: currentInventory,
          预留库存: '',
          总可用库存: currentInventory,
          安全库存阈值: safeThreshold,
          本月销量: monthSales,
          上月销量: prevSales,
          库存周转天数: turnoverDays,
          滞销标记: turnoverDays > 60 ? '是' : '否',
          单品毛利: round2((supplyPrice - unitCost) * monthSales),
        });
      });
    });

  return rows;
};

export const buildPaymentReport = ({
  orders,
  stores,
  transactions = [],
  now = new Date(),
}: Omit<BusinessReportInput, 'products' | 'storeInventory'>): PaymentReportRow[] => {
  const month = getMonthContext(now);

  return stores
    .filter((store) => store.status === 'active')
    .map((store, index) => {
      const receivable = orders
        .filter((order) => order.order_kind === 'settlement' && order.store_id === store.id)
        .filter((order) => isSameMonth(resolveSettlementBusinessDate(order), month.year, month.monthIndex))
        .reduce((sum, order) => sum + Number(order.total_discount_amount || 0), 0);

      const paidAmount = transactions
        .filter((transaction) => transaction.transaction_type === 'income')
        .filter((transaction) => transaction.store_id === store.id)
        .filter((transaction) => transaction.category === '线下店铺回款')
        .filter((transaction) => isSameMonth(transaction.transaction_date, month.year, month.monthIndex))
        .reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);

      const outstanding = round2(receivable - paidAmount);
      const overdueDays = calculateStoreOverdueDays(store.settlement_day ?? null, now);
      const status = outstanding <= 0 ? '已结清' : (overdueDays > 0 ? '逾期' : '未到期');

      return {
        序号: index + 1,
        城市: store.city_name || '未知城市',
        渠道门店: store.name || '未指定店铺',
        对账周期: month.period,
        应收货款: round2(receivable),
        已回款金额: round2(paidAmount),
        未结欠款: outstanding,
        逾期天数: overdueDays,
        渠道扣点费用: null,
        实际毛利额: null,
        回款状态: status,
      };
    });
};

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      user: null,
      cities: [],
      products: [],
      inventory: [],
  inventoryLogs: [],
      orders: [],
      purchaseOrders: [],
      distributors: [],
      stores: [],
      storeInventory: [],
      storeProductPrices: [],
      notifications: [],
      isLoading: false,
      isOfflineMode: false,
      isDarkMode: false,

      setUser: (user) => set({ user }),
      setLoading: (isLoading) => set({ isLoading }),
      setOfflineMode: (isOfflineMode) => set({ isOfflineMode }),
      setDarkMode: (isDarkMode) => set({ isDarkMode }),

      ensureActiveSession: async () => {
        const checkActiveSessionOnce = async (): Promise<{ ok: boolean; error: Error | null }> => {
          const { data: checkResult, error: checkError } = await supabase.rpc('is_current_session_active');
          if (checkError) {
            if (isMissingRpcFunction(checkError)) {
              return { ok: true, error: null };
            }
            return { ok: false, error: checkError as Error };
          }
          return { ok: Boolean(checkResult), error: null };
        };

        const firstCheck = await checkActiveSessionOnce();
        if (firstCheck.error) {
          if (isInvalidRefreshTokenError(firstCheck.error)) {
            await get().signOut();
            return new Error('登录状态已失效，请重新登录');
          }
          return firstCheck.error;
        }
        if (firstCheck.ok) return null;

        for (let attempt = 0; attempt < SESSION_RETRY_TIMES; attempt += 1) {
          await waitMs(SESSION_RETRY_DELAY_MS);
          const retryCheck = await checkActiveSessionOnce();
          if (retryCheck.error) {
            if (isInvalidRefreshTokenError(retryCheck.error)) {
              await get().signOut();
              return new Error('登录状态已失效，请重新登录');
            }
            return retryCheck.error;
          }
          if (retryCheck.ok) return null;
        }

        if (isWithinSessionGuardGraceWindow()) {
          return null;
        }

        await get().signOut();
        return new Error('账号已在其他设备登录，请重新登录');
      },

      signIn: async (email: string, password: string) => {
        set({ isLoading: true });
        try {
          const { data, error } = await supabase.auth.signInWithPassword({ email, password });
          if (error) throw error;

          if (data.user) {
            const profile = await ensureProfileForAuthUser(data.user);
            set({ user: mapProfile(profile) });

            const { error: activateError } = await supabase.rpc('activate_current_session');
            if (activateError && !isMissingRpcFunction(activateError)) {
              await get().signOut();
              throw activateError;
            }

            setSessionGuardGraceWindow();
          }

          return { error: null };
        } catch (error) {
          return { error: error as Error };
        } finally {
          set({ isLoading: false });
        }
      },

      signUp: async (
        email: string,
        password: string,
        role = 'distributor',
        cityId?: string,
      ) => {
        set({ isLoading: true });
        try {
          const normalizedCityId = cityId?.trim();

          if (role === 'distributor') {
            if (!normalizedCityId) throw new Error('请选择归属城市');
            if (!isUuidLike(normalizedCityId)) {
              throw new Error('城市数据格式异常，请联系管理员检查城市配置');
            }
          }

          const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
              data: {
                role,
                city_id: normalizedCityId,
              },
            },
          });
          if (error) throw formatSupabaseError(error);

          if (data.session && data.user) {
            const profile = await ensureProfileForAuthUser(data.user);
            set({ user: mapProfile(profile) });

            const { error: activateError } = await supabase.rpc('activate_current_session');
            if (activateError && !isMissingRpcFunction(activateError)) {
              await get().signOut();
              throw activateError;
            }

            setSessionGuardGraceWindow();
          }

          return { error: null };
        } catch (error) {
          return { error: normalizeError(error) };
        } finally {
          set({ isLoading: false });
        }
      },

      signOut: async () => {
        try {
          await supabase.auth.signOut({ scope: 'local' });
        } catch (error) {
          if (!isInvalidRefreshTokenError(error)) {
            throw error;
          }
        } finally {
          get().unsubscribeInventoryRealtime();
          set({
            user: null,
            cities: [],
            products: [],
            inventory: [],
            inventoryLogs: [],
            orders: [],
            purchaseOrders: [],
            distributors: [],
            stores: [],
            storeInventory: [],
            storeProductPrices: [],
            notifications: [],
          });
        }
      },

      fetchCities: async () => {
        const { data, error } = await supabase
          .from('cities')
          .select('*')
          .order('sort_index', { ascending: true })
          .order('name', { ascending: true });
        if (!error && data) set({ cities: data });
      },

      moveCityOrder: async (cityId, direction) => {
        try {
          const { user } = get();
          if (!user) throw new Error('未登录');
          if (!(user.role === 'admin' || user.role === 'super_admin')) throw new Error('仅管理员可调整城市排序');

          const { error } = await supabase.rpc('swap_city_sort_order', {
            p_city_id: cityId,
            p_direction: direction,
          });
          if (error) throw error;

          await get().fetchCities();
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      fetchProducts: async () => {
        const { user } = get();
        if (!user) return;

        const { data, error } = await supabase
          .from('products')
          .select('*, cities(name), product_series(name), inventory(quantity, min_quantity)')
          .order('name');
        if (error || !data) return;

        let priceMap = new Map<string, number>();
        if (user.role === 'distributor') {
          const { data: customPrices } = await supabase
            .from('distributor_product_prices')
            .select('product_id, discount_price')
            .eq('distributor_id', user.id);

          const priceRows = (customPrices || []) as DistributorProductPriceRow[];
          priceMap = new Map(priceRows.map((row) => [row.product_id, Number(row.discount_price)]));
        }

        const productRows = data as ProductRow[];
        const productsWithDetails: ProductWithDetails[] = productRows
          .map((p) => {
            const baseDiscount = p.discount_price !== null && p.discount_price !== undefined
              ? Number(p.discount_price)
              : Number(p.price || 0);
            const distributorDiscount = priceMap.get(p.id);
            return {
              ...p,
              barcode: p.barcode ?? undefined,
              image_url: p.image_url ?? undefined,
              sku: p.sku ?? null,
              category: p.category ?? null,
              series_id: p.series_id ?? null,
              series_name: p.product_series?.name ?? undefined,
              price: Number(p.price || 0),
              cost: Number(p.cost || 0),
              one_time_cost: Number(p.one_time_cost || 0),
              material_cost: Number(p.material_cost || 0),
              cumulative_cost_quantity: p.cumulative_cost_quantity !== undefined && p.cumulative_cost_quantity !== null
                ? Number(p.cumulative_cost_quantity)
                : null,
              cumulative_cost_amount: p.cumulative_cost_amount !== undefined && p.cumulative_cost_amount !== null
                ? Number(p.cumulative_cost_amount)
                : null,
              discount_price: distributorDiscount ?? baseDiscount,
              city_name: p.cities?.name,
              quantity: p.inventory?.quantity !== null && p.inventory?.quantity !== undefined
                ? Number(p.inventory.quantity)
                : undefined,
              min_quantity: p.inventory?.min_quantity !== null && p.inventory?.min_quantity !== undefined
                ? Number(p.inventory.min_quantity)
                : undefined,
            };
          });

        set({ products: productsWithDetails });
      },

      fetchInventory: async () => {
        const { user } = get();
        if (!user || user.role === 'distributor') {
          set({ inventory: [] });
          return;
        }
        const { data, error } = await supabase
          .from('inventory')
          .select('*')
          .order('updated_at', { ascending: false });
        if (!error && data) set({ inventory: data });
      },
      fetchInventoryLogs: async (storeId?: string | null) => {
        const { user } = get();
        if (!user || user.role === 'distributor') {
          set({ inventoryLogs: [] });
          return;
        }
        let query = supabase
          .from('inventory_logs')
          .select('*, products(name), stores(name)')
          .order('created_at', { ascending: false })
          .limit(100);

        if (storeId !== undefined) {
          if (storeId === null) {
            query = query.is('store_id', null);
          } else {
            query = query.eq('store_id', storeId);
          }
        } else {
          set({ inventoryLogs: [] });
          return;
        }

        const { data, error } = await query;
        if (!error && data) {
          const mapped: ExtendedInventoryLog[] = (data as InventoryLogRow[]).map((row) => ({
            id: row.id,
            product_id: row.product_id,
            operator_id: row.operator_id,
            action: row.action,
            delta_quantity: Number(row.delta_quantity || 0),
            before_quantity: Number(row.before_quantity || 0),
            after_quantity: Number(row.after_quantity || 0),
            note: row.note ?? undefined,
            created_at: row.created_at,
            product_name: row.products?.name || undefined,
            store_id: row.store_id ?? null,
            store_name: row.stores?.name ?? null,
          }));
          set({ inventoryLogs: mapped });
        }
      },

      subscribeInventoryRealtime: (storeId) => {
        const { user } = get();
        if (!user) return;
        if (!(user.role === 'admin' || user.role === 'super_admin' || user.role === 'inventory_manager')) {
          return;
        }

        const nextStoreId = storeId ?? null;
        if (inventoryRealtimeChannel && inventoryRealtimeStoreId === nextStoreId) {
          return;
        }

        if (inventoryRealtimeChannel) {
          void supabase.removeChannel(inventoryRealtimeChannel);
          inventoryRealtimeChannel = null;
        }

        inventoryRealtimeStoreId = nextStoreId;
        inventoryRealtimeChannel = supabase
          .channel(`mobile-inventory-realtime-${user.id}-${nextStoreId || 'main'}`)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory' }, () => {
            void get().fetchProducts();
          })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'store_inventory' }, (payload) => {
            const changedStoreId = (payload.new as StoreInventoryChangePayload | null)?.store_id
              ?? (payload.old as StoreInventoryChangePayload | null)?.store_id
              ?? null;

            if (inventoryRealtimeStoreId) {
              if (changedStoreId && changedStoreId !== inventoryRealtimeStoreId) {
                return;
              }
              void get().fetchStoreInventory(inventoryRealtimeStoreId);
              return;
            }

            void get().fetchProducts();
          })
          .subscribe();
      },

      unsubscribeInventoryRealtime: () => {
        if (!inventoryRealtimeChannel) {
          inventoryRealtimeStoreId = null;
          return;
        }

        void supabase.removeChannel(inventoryRealtimeChannel);
        inventoryRealtimeChannel = null;
        inventoryRealtimeStoreId = null;
      },


      fetchOrders: async (startDate?: string, endDate?: string) => {
        const { user } = get();
        if (!user) return;

        const currentFetchToken = ++ordersFetchToken;
        const ordersPageSize = 300;

        const orderSelect = `
            *,
            cities(name),
            profiles:distributor_id(email,store_name),
            stores(name),
            order_items(
              *,
              products(name, city_id, cost, one_time_cost, cities(name))
            )
          `;

        const buildOrdersQuery = () => {
          let query = supabase
            .from('orders')
            .select(orderSelect);

          query = applyOrdersDateFilters(query, startDate, endDate);
          return query;
        };

        const fetchOrdersChunk = async (from: number, to: number) => {
          return buildOrdersQuery()
            .order('created_at', { ascending: false })
            .range(from, to);
        };

        const mapVisibleOrders = (rows: OrderRow[]) => rows
          .map(mapOrder)
          .filter((o) => (user.role === 'distributor' ? o.distributor_id === user.id : true));

        const { data, error } = await fetchOrdersChunk(0, ordersPageSize - 1);

        if (error || !data) return;

        let rows = data as OrderRow[];
        const canAutoCleanupUnpaidRetail = user.role === 'admin' || user.role === 'super_admin' || user.role === 'inventory_manager';
        if (canAutoCleanupUnpaidRetail) {
          const staleRetailOrderIds = rows
            .filter((row) => shouldAutoDeleteStaleRetailOrder(row))
            .map((row) => row.id);

          if (staleRetailOrderIds.length > 0) {
            await Promise.allSettled(
              staleRetailOrderIds.map((orderId) => (
                supabase.rpc('delete_order_with_inventory_restore_atomic', { p_order_id: orderId })
              )),
            );

            const { data: refreshedRows, error: refreshedError } = await fetchOrdersChunk(0, ordersPageSize - 1);

            if (!refreshedError && refreshedRows) {
              rows = refreshedRows as OrderRow[];
            }
          }
        }

        if (currentFetchToken !== ordersFetchToken) {
          return;
        }

        let allRows = rows;
        set({ orders: mapVisibleOrders(allRows) });

        if (rows.length < ordersPageSize) {
          return;
        }

        let offset = ordersPageSize;
        while (currentFetchToken === ordersFetchToken) {
          const { data: nextRows, error: nextError } = await fetchOrdersChunk(offset, offset + ordersPageSize - 1);
          if (nextError || !nextRows || nextRows.length === 0) {
            break;
          }

          allRows = allRows.concat(nextRows as OrderRow[]);
          if (currentFetchToken !== ordersFetchToken) {
            break;
          }

          set({ orders: mapVisibleOrders(allRows) });

          if (nextRows.length < ordersPageSize) {
            break;
          }

          offset += ordersPageSize;
        }
      },

      fetchStores: async () => {
        const { user } = get();
        if (!user) {
          set({ stores: [] });
          return;
        }

        let query = supabase
          .from('stores')
          .select('*, cities(name), profiles:distributor_id(email)')
          .order('created_at', { ascending: false });

        if (user.role === 'distributor') {
          query = query.eq('status', 'active');
        }

        const { data, error } = await query;
        if (error || !data) {
          set({ stores: [] });
          return;
        }

        const mapped = (data as StoreRow[]).map(mapStore);
        // Pin 云窗 store to the top
        const yunchuangIdx = mapped.findIndex((s) => s.name === '云窗');
        const sorted = yunchuangIdx > 0
          ? [mapped[yunchuangIdx], ...mapped.filter((_, i) => i !== yunchuangIdx)]
          : mapped;
        set({ stores: sorted });
      },

      fetchOwnedStores: async () => {
        const { user } = get();
        if (!user || user.role !== 'distributor') {
          return [];
        }

        const { data, error } = await supabase
          .from('stores')
          .select('*, cities(name), profiles:distributor_id(email)')
          .eq('distributor_id', user.id)
          .eq('status', 'active')
          .order('name', { ascending: true });

        if (error || !data) {
          set({ stores: [] });
          return [];
        }

        const mappedStores = (data as StoreRow[]).map(mapStore);
        set({ stores: mappedStores });
        return mappedStores;
      },

      setDefaultStore: async (storeId: string) => {
        try {
          const { user } = get();
          if (!user) throw new Error('未登录');
          if (user.role !== 'distributor') throw new Error('仅分销商需要选择默认店铺');
          if (!storeId) throw new Error('请选择店铺');

          const { data: targetStore, error: storeError } = await supabase
            .from('stores')
            .select('id')
            .eq('id', storeId)
            .eq('distributor_id', user.id)
            .eq('status', 'active')
            .maybeSingle();
          if (storeError) throw formatSupabaseError(storeError);
          if (!targetStore) throw new Error('该店铺不可用，请重新选择');

          const { error: rpcError } = await supabase.rpc('set_my_default_store', {
            p_store_id: storeId,
          });
          if (rpcError) {
            if (isMissingRpcFunction(rpcError)) {
              throw new Error('数据库未部署默认店铺选择函数，请先执行最新迁移');
            }
            throw formatSupabaseError(rpcError);
          }

          const { data: refreshedProfile, error: refreshedError } = await supabase
            .from('profiles')
            .select('*, cities(name)')
            .eq('id', user.id)
            .single();
          if (refreshedError || !refreshedProfile) {
            throw formatSupabaseError(refreshedError || new Error('刷新用户信息失败'));
          }

          set({ user: mapProfile(refreshedProfile as ProfileRow) });
          return { error: null };
        } catch (error) {
          return { error: normalizeError(error) };
        }
      },

      fetchStoreInventory: async (storeId) => {
        if (!storeId) {
          set({ storeInventory: [] });
          return;
        }

        const { data, error } = await supabase
          .from('store_inventory')
          .select('*, products(name)')
          .eq('store_id', storeId)
          .order('updated_at', { ascending: false });

        if (error || !data) {
          set({ storeInventory: [] });
          return;
        }

        set({ storeInventory: (data as StoreInventoryRow[]).map(mapStoreInventory) });
      },

      fetchAllStoreInventory: async () => {
        const { data, error } = await supabase
          .from('store_inventory')
          .select('*, products(name)')
          .order('updated_at', { ascending: false });

        if (error || !data) {
          set({ storeInventory: [] });
          return;
        }

        set({ storeInventory: (data as StoreInventoryRow[]).map(mapStoreInventory) });
      },

      fetchStoreProductPrices: async (storeId) => {
        if (!storeId) {
          set({ storeProductPrices: [] });
          return;
        }

        const { data, error } = await supabase
          .from('store_product_prices')
          .select('*')
          .eq('store_id', storeId)
          .order('updated_at', { ascending: false });

        if (error || !data) {
          set({ storeProductPrices: [] });
          return;
        }

        set({ storeProductPrices: (data as StoreProductPriceRow[]).map(mapStoreProductPrice) });
      },

      fetchDistributors: async () => {
        const { user } = get();
        if (!user || (user.role !== 'admin' && user.role !== 'super_admin')) {
          set({ distributors: [] });
          return;
        }

        const { data, error } = await supabase
          .from('profiles')
          .select('*, cities(name)')
          .eq('role', 'distributor')
          .order('created_at', { ascending: false });
        if (!error && data) set({ distributors: data.map(mapProfile) });
      },

      fetchAllData: async () => {
        set({ isLoading: true });
        const sessionError = await get().ensureActiveSession();
        if (sessionError) {
          set({ isLoading: false });
          return;
        }
        await Promise.all([
          get().fetchCities(),
          get().fetchProducts(),
          get().fetchInventory(),
          get().fetchOrders(),
          get().fetchDistributors(),
          get().fetchStores(),
          get().fetchNotifications(),
        ]);
        set({ isLoading: false });
      },

      generateCityChannelReport: () => {
        const { orders, stores, products, storeInventory } = get();
        return buildCityChannelReport({ orders, stores, products, storeInventory });
      },

      generateProductDetailReport: () => {
        const { orders, stores, products, storeInventory } = get();
        return buildProductDetailReport({ orders, stores, products, storeInventory });
      },

      generatePaymentReport: (transactions = []) => {
        const { orders, stores } = get();
        return buildPaymentReport({ orders, stores, transactions });
      },

      addCity: async (name: string) => {
        try {
          const { data: lastCity, error: lastCityError } = await supabase
            .from('cities')
            .select('sort_index')
            .order('sort_index', { ascending: false })
            .limit(1)
            .maybeSingle();
          if (lastCityError) throw lastCityError;

          const nextSortIndex = Number(lastCity?.sort_index || 0) + 1;

          const { error } = await supabase.from('cities').insert({
            name,
            sort_index: nextSortIndex,
            province: getProvinceForCity(name),
          });
          if (error) throw error;
          await get().fetchCities();
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      deleteCity: async (id: string) => {
        try {
          const { error } = await supabase.from('cities').delete().eq('id', id);
          if (error) throw error;
          await get().fetchCities();
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      addStore: async (store) => {
        try {
          const { user } = get();
          if (!user) throw new Error('未登录');
          if (!(user.role === 'admin' || user.role === 'super_admin')) throw new Error('仅管理员可创建店铺');

          const payload = {
            name: store.name.trim(),
            city_id: store.city_id,
            distributor_id: store.distributor_id || null,
            discount_rate: store.discount_rate !== undefined ? Number(store.discount_rate) : 1,
            contact: store.contact?.trim() || null,
            address: store.address?.trim() || null,
            phone: store.phone?.trim() || null,
            settlement_day: store.settlement_day ?? null,
            cooperation_mode: store.cooperation_mode ?? null,
            status: 'active' as const,
            contract_expiry_date: store.contract_expiry_date ?? null,
            grade: store.grade ?? null,
            contract_file_url: store.contract_file_url ?? null,
            invoice_title: store.invoice_title ?? null,
            tax_id: store.tax_id ?? null,
            bank_name: store.bank_name ?? null,
            bank_account: store.bank_account ?? null,
            invoice_phone: store.invoice_phone ?? null,
            invoice_address: store.invoice_address ?? null,
          };

          const { error } = await supabase.from('stores').insert(payload);
          if (error) {
            if (isMissingStoreInvoiceColumnError(error)) {
              throw new Error('数据库缺少开票字段，请先在 Supabase SQL Editor 执行 supabase/migrate-v7.4-store-invoice-contact-fields.sql 后再保存开票信息');
            }
            throw error;
          }

          await get().fetchStores();
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      updateStore: async (id, updates) => {
        try {
          const { user } = get();
          if (!user) throw new Error('未登录');
          if (user.role !== 'super_admin') throw new Error('仅超级管理员可编辑店铺');

          const payload: Record<string, string | number | null> = {
            updated_at: new Date().toISOString(),
          };

          if (updates.name !== undefined) payload.name = updates.name.trim();
          if (updates.city_id !== undefined) payload.city_id = updates.city_id;
          if (updates.distributor_id !== undefined) payload.distributor_id = updates.distributor_id || null;
          if (updates.discount_rate !== undefined) payload.discount_rate = Number(updates.discount_rate);
          if (updates.contact !== undefined) payload.contact = updates.contact.trim() || null;
          if (updates.address !== undefined) payload.address = updates.address.trim() || null;
          if (updates.phone !== undefined) payload.phone = updates.phone.trim() || null;
          if (updates.settlement_day !== undefined) payload.settlement_day = updates.settlement_day;
          if (updates.cooperation_mode !== undefined) payload.cooperation_mode = updates.cooperation_mode;
          if (updates.status !== undefined) payload.status = updates.status;
          if (updates.contract_expiry_date !== undefined) payload.contract_expiry_date = updates.contract_expiry_date;
          if (updates.grade !== undefined) payload.grade = updates.grade;
          if (updates.contract_file_url !== undefined) payload.contract_file_url = updates.contract_file_url;
          if (updates.invoice_title !== undefined) payload.invoice_title = updates.invoice_title;
          if (updates.tax_id !== undefined) payload.tax_id = updates.tax_id;
          if (updates.bank_name !== undefined) payload.bank_name = updates.bank_name;
          if (updates.bank_account !== undefined) payload.bank_account = updates.bank_account;
          if (updates.invoice_phone !== undefined) payload.invoice_phone = updates.invoice_phone;
          if (updates.invoice_address !== undefined) payload.invoice_address = updates.invoice_address;

          const { error } = await supabase.from('stores').update(payload).eq('id', id);
          if (error) {
            if (isMissingStoreInvoiceColumnError(error)) {
              throw new Error('数据库缺少开票字段，请先在 Supabase SQL Editor 执行 supabase/migrate-v7.4-store-invoice-contact-fields.sql 后再保存开票信息');
            }
            throw error;
          }

          await get().fetchStores();
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      deactivateStore: async (id) => {
        try {
          const { user } = get();
          if (!user) throw new Error('未登录');
          if (!(user.role === 'admin' || user.role === 'super_admin')) throw new Error('仅管理员可停用店铺');

          const { error } = await supabase
            .from('stores')
            .update({ status: 'inactive', updated_at: new Date().toISOString() })
            .eq('id', id);
          if (error) throw error;

          await get().fetchStores();
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      deleteStore: async (id) => {
        try {
          const { user } = get();
          if (!user) throw new Error('未登录');
          if (!(user.role === 'admin' || user.role === 'super_admin')) throw new Error('仅管理员可删除店铺');

          const { error } = await supabase.from('stores').delete().eq('id', id);
          if (error) throw error;

          await get().fetchStores();
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      updateDistributorProfile: async (id: string, cityId: string, storeName?: string) => {
        try {
          const payload: Record<string, unknown> = {
            city_id: cityId,
            updated_at: new Date().toISOString(),
          };
          if (storeName !== undefined && storeName.trim() !== '') {
            payload.store_name = storeName.trim();
          }
          const { error } = await supabase
            .from('profiles')
            .update(payload)
            .eq('id', id)
            .eq('role', 'distributor');
          if (error) throw error;
          await get().fetchDistributors();
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      updateOwnStoreName: async (storeName: string) => {
        const { user } = get();
        if (!user) return { error: new Error('未登录') };
        try {
          const { error } = await supabase
            .from('profiles')
            .update({ store_name: storeName.trim(), updated_at: new Date().toISOString() })
            .eq('id', user.id);
          if (error) throw error;
          set({ user: { ...user, store_name: storeName.trim() } });
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      updateOwnAvatar: async (avatarUrl: string) => {
        const { user } = get();
        if (!user) return { error: new Error('未登录') };
        const sessionError = await get().ensureActiveSession();
        if (sessionError) return { error: sessionError };
        try {
          const { error } = await supabase
            .from('profiles')
            .update({ avatar_url: avatarUrl, updated_at: new Date().toISOString() })
            .eq('id', user.id);
          if (error) throw error;
          set({ user: { ...user, avatar_url: avatarUrl } });
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      fetchNotifications: async () => {
        const { user } = get();
        if (!user) return;
        const { data, error } = await supabase
          .from('notifications')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(50);
        if (!error && data) set({ notifications: data });
      },

      createSlowMovingAlertNotification: async ({ scopeLabel, slowMovingRatio, slowMovingCost, totalInventoryCost }) => {
        const { user } = get();
        if (!user) return { error: new Error('未登录') };
        if (!(user.role === 'admin' || user.role === 'super_admin' || user.role === 'inventory_manager')) {
          return { error: null };
        }
        if (!(slowMovingRatio > 0.15) || totalInventoryCost <= 0) {
          return { error: null };
        }

        try {
          const { error } = await supabase.rpc('create_inventory_slow_moving_alert_notifications', {
            p_scope_label: scopeLabel,
            p_slow_value_ratio: slowMovingRatio,
            p_slow_inventory_cost: slowMovingCost,
            p_total_inventory_cost: totalInventoryCost,
          });
          if (error) throw error;
          await get().fetchNotifications();
          return { error: null };
        } catch (error) {
          return { error: formatSupabaseError(error) };
        }
      },

      acceptOrder: async (orderId: string) => {
        const { user } = get();
        if (!user) return { error: new Error('未登录') };
        const sessionError = await get().ensureActiveSession();
        if (sessionError) return { error: sessionError };
        try {
          const { error: updateError } = await supabase
            .from('orders')
            .update({ status: 'accepted' })
            .eq('id', orderId);
          if (updateError) throw updateError;

          const order = get().orders.find((o) => o.id === orderId);
          if (order && order.distributor_id !== user.id) {
            await supabase.from('notifications').insert({
              user_id: order.distributor_id,
              type: 'order_accepted',
              order_id: orderId,
              message: `您的订单 #${orderId.slice(0, 8)} 已被接单`,
            });
          }

          await Promise.all([get().fetchOrders(), get().fetchNotifications()]);
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      markNotificationRead: async (notificationId: string) => {
        await supabase
          .from('notifications')
          .update({ is_read: true })
          .eq('id', notificationId);
        await get().fetchNotifications();
      },

      markAllNotificationsRead: async () => {
        const { user, notifications } = get();
        if (!user) return;
        const unreadIds = notifications.filter((n) => !n.is_read).map((n) => n.id);
        if (unreadIds.length === 0) return;
        await supabase
          .from('notifications')
          .update({ is_read: true })
          .in('id', unreadIds);
        await get().fetchNotifications();
      },

      addProduct: async (product) => {
        try {
          // 成本由进货到货自动计算（含 one_time_cost），创建时允许为空（首次到货前为 NULL）
          const unitCost = Number(product.cost) || null;
          const cumulativeCostQuantity = product.cumulative_cost_quantity === undefined || product.cumulative_cost_quantity === null
            ? 0
            : Number(product.cumulative_cost_quantity);
          const cumulativeCostAmount = product.cumulative_cost_amount === undefined || product.cumulative_cost_amount === null
            ? 0
            : Number(product.cumulative_cost_amount);
          const payload = {
            ...product,
            cost: unitCost,
            one_time_cost: Number(product.one_time_cost || 0),
            material_cost: Number(product.material_cost || 0),
            cumulative_cost_quantity: Number.isNaN(Number(cumulativeCostQuantity)) ? 0 : cumulativeCostQuantity,
            cumulative_cost_amount: Number.isNaN(Number(cumulativeCostAmount)) ? 0 : cumulativeCostAmount,
            discount_price: Number(product.discount_price || product.price),
            sku: product.sku?.trim() || null,
            category: product.category?.trim() || null,
          };
          const { data, error } = await supabase.from('products').insert(payload).select().single();
          if (error) throw error;

          const { data: latestBarcodeRow } = await supabase
            .from('products')
            .select('barcode')
            .like('barcode', '200%')
            .order('barcode', { ascending: false })
            .limit(1)
            .maybeSingle();

          const latestBarcode = latestBarcodeRow?.barcode;
          const latestSequence = latestBarcode && /^\d{13}$/.test(latestBarcode)
            ? Number.parseInt(latestBarcode.slice(7, 12), 10)
            : 0;
          const nextSequence = Number.isFinite(latestSequence) ? latestSequence + 1 : 1;
          const barcode = generateEAN13(nextSequence);

          const { error: barcodeUpdateError } = await supabase
            .from('products')
            .update({ barcode })
            .eq('id', data.id);
          if (barcodeUpdateError) throw barcodeUpdateError;

          await supabase.from('inventory').insert({
            product_id: data.id,
            quantity: 0,
            min_quantity: 10,
          });

          await get().fetchProducts();
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      updateProduct: async (id, updates) => {
        try {
          const cumulativeCostQuantity = updates.cumulative_cost_quantity === undefined || updates.cumulative_cost_quantity === null
            ? null
            : Number(updates.cumulative_cost_quantity);
          const cumulativeCostAmount = updates.cumulative_cost_amount === undefined || updates.cumulative_cost_amount === null
            ? null
            : Number(updates.cumulative_cost_amount);
          const payload = {
            ...updates,
            cost: updates.cost !== undefined ? Number(updates.cost) || null : updates.cost,
            material_cost: updates.material_cost !== undefined ? Number(updates.material_cost || 0) : updates.material_cost,
            cumulative_cost_quantity: updates.cumulative_cost_quantity !== undefined
              ? (Number.isNaN(Number(cumulativeCostQuantity)) ? null : cumulativeCostQuantity)
              : updates.cumulative_cost_quantity,
            cumulative_cost_amount: updates.cumulative_cost_amount !== undefined
              ? (Number.isNaN(Number(cumulativeCostAmount)) ? null : cumulativeCostAmount)
              : updates.cumulative_cost_amount,
            sku: updates.sku !== undefined ? (updates.sku?.trim() || null) : updates.sku,
            category: updates.category !== undefined ? (updates.category?.trim() || null) : updates.category,
            updated_at: new Date().toISOString(),
          };
          const { error } = await supabase.from('products').update(payload).eq('id', id);
          if (error) throw error;
          await get().fetchProducts();
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      deleteProduct: async (id) => {
        try {
          const { error } = await supabase.from('products').delete().eq('id', id);
          if (error) throw error;
          await get().fetchProducts();
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      setDistributorProductDiscount: async (distributorId, productId, discountPrice) => {
        try {
          const { error } = await supabase
            .from('distributor_product_prices')
            .upsert(
              {
                distributor_id: distributorId,
                product_id: productId,
                discount_price: discountPrice,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'distributor_id,product_id' },
            );
          if (error) throw error;
          await get().fetchProducts();
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      setStoreProductPrice: async (storeId, productId, price) => {
        try {
          const { user } = get();
          if (!user) throw new Error('未登录');
          if (!(user.role === 'admin' || user.role === 'super_admin')) throw new Error('仅管理员可设置店铺定价');

          const { error } = await supabase
            .from('store_product_prices')
            .upsert(
              {
                store_id: storeId,
                product_id: productId,
                override_price: Number(price),
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'store_id,product_id' },
            );
          if (error) throw error;

          await get().fetchStoreProductPrices(storeId);
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      updateInventory: async (productId, quantity, options) => {
        try {
          const { user, products } = get();
          const beforeQty = options?.beforeQuantity ?? Number(products.find((item) => item.id === productId)?.quantity || 0);
          const { error } = await supabase
            .from('inventory')
            .update({ quantity, updated_at: new Date().toISOString() })
            .eq('product_id', productId);
          if (error) throw error;

          const delta = quantity - beforeQty;
          if (user && delta !== 0) {
            const { error: logError } = await supabase.from('inventory_logs').insert({
              product_id: productId,
              operator_id: user.id,
              action: options?.action || 'manual_adjust',
              delta_quantity: delta,
              before_quantity: beforeQty,
              after_quantity: quantity,
              note: options?.note || null,
            });
            if (logError) throw logError;
          }

          if (!options?.skipRefresh) {
            await get().fetchProducts();
          }
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      updateStoreInventory: async (storeId, productId, quantity, options) => {
        try {
          const { user, storeInventory } = get();
          if (!user) throw new Error('未登录');
          if (user.role !== 'super_admin') throw new Error('仅超级管理员可调整店铺库存');

          const beforeQty = options?.beforeQuantity ?? Number(
            storeInventory.find((item) => item.store_id === storeId && item.product_id === productId)?.quantity || 0,
          );

          const { error } = await supabase
            .from('store_inventory')
            .upsert(
              {
                store_id: storeId,
                product_id: productId,
                quantity,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'store_id,product_id' },
            );

          if (error) throw error;

          const delta = quantity - beforeQty;
          if (delta !== 0) {
            const { error: logError } = await supabase.from('inventory_logs').insert({
              product_id: productId,
              operator_id: user.id,
              action: 'manual_adjust',
              delta_quantity: delta,
              before_quantity: beforeQty,
              after_quantity: quantity,
              note: options?.note || '店铺池库存调整',
            });
            if (logError) throw logError;
          }

          if (!options?.skipRefresh) {
            await get().fetchStoreInventory(storeId);
          }

          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      returnStoreInventoryToWarehouse: async (storeId, items, orderDate) => {
        try {
          const { user, stores, products } = get();
          if (!user) throw new Error('未登录');
          if (!(user.role === 'admin' || user.role === 'super_admin' || user.role === 'inventory_manager')) {
            throw new Error('当前角色无退货权限');
          }
          if (!storeId) throw new Error('店铺不能为空');
          if (!Array.isArray(items) || items.length === 0) throw new Error('退货商品不能为空');

          const selectedStore = stores.find((store) => store.id === storeId) || null;
          if (!selectedStore) throw new Error('店铺不存在或未加载');
          if (selectedStore.status === 'inactive') throw new Error('店铺已停用');

          const normalizedItems = items
            .map((item) => ({ productId: item.productId, quantity: Number(item.quantity) }))
            .filter((item) => item.productId && Number.isFinite(item.quantity) && item.quantity > 0);
          if (normalizedItems.length === 0) throw new Error('退货数量无效');

          const productIds = Array.from(new Set(normalizedItems.map((item) => item.productId)));
          const now = new Date().toISOString();
          const normalizedOrderDate = orderDate?.trim() ? orderDate.trim() : null;

          const { data: returnStorePriceRows, error: returnStorePriceError } = await supabase
            .from('store_product_prices')
            .select('store_id, product_id, override_price')
            .eq('store_id', storeId)
            .in('product_id', productIds);
          if (returnStorePriceError) throw returnStorePriceError;
          const returnStorePriceMap = new Map<string, number>();
          (returnStorePriceRows || []).forEach((row) => {
            if (row.override_price == null) return;
            returnStorePriceMap.set(
              `${row.store_id as string}-${row.product_id as string}`,
              Number(row.override_price),
            );
          });

          const productMap = new Map(
            products
              .filter((product) => productIds.includes(product.id))
              .map((product) => [product.id, product]),
          );
          if (productMap.size !== productIds.length) {
            throw new Error('存在已失效商品，请刷新后重试');
          }

          const { data: storeRows, error: storeError } = await supabase
            .from('store_inventory')
            .select('product_id, quantity')
            .eq('store_id', storeId)
            .in('product_id', productIds);
          if (storeError) throw storeError;

          const storeQtyMap = new Map((storeRows || []).map((row) => [row.product_id as string, Number(row.quantity || 0)]));
          const insufficient = normalizedItems.find((item) => (storeQtyMap.get(item.productId) || 0) < item.quantity);
          if (insufficient) throw new Error('店铺库存不足');

          const { data: inventoryRows, error: inventoryError } = await supabase
            .from('inventory')
            .select('product_id, quantity')
            .in('product_id', productIds);
          if (inventoryError) throw inventoryError;

          const inventoryQtyMap = new Map((inventoryRows || []).map((row) => [row.product_id as string, Number(row.quantity || 0)]));

          const storePayload = normalizedItems.map((item) => ({
            store_id: storeId,
            product_id: item.productId,
            quantity: (storeQtyMap.get(item.productId) || 0) - item.quantity,
            updated_at: now,
          }));

          const inventoryPayload = normalizedItems.map((item) => ({
            product_id: item.productId,
            quantity: (inventoryQtyMap.get(item.productId) || 0) + item.quantity,
            updated_at: now,
          }));

          const returnOrderItems = normalizedItems.map((item) => {
            const product = productMap.get(item.productId);
            if (!product) throw new Error('商品不存在');
            const retailPrice = Number(product.price || 0);
            const overrideKey = `${storeId}-${item.productId}`;
            const overridePrice = returnStorePriceMap.get(overrideKey);
            const discountPrice = resolvePrice({
              price: retailPrice,
              discount_price: product.discount_price,
              discount_rate: selectedStore.discount_rate,
              override_price: overridePrice,
            }).price;
            return {
              product_id: item.productId,
              quantity: item.quantity,
              retail_price: retailPrice,
              discount_price: discountPrice,
              is_sample: false,
            };
          });

          const returnRetailTotal = returnOrderItems.reduce((sum, item) => sum + item.retail_price * item.quantity, 0);
          const returnDiscountTotal = returnOrderItems.reduce((sum, item) => sum + item.discount_price * item.quantity, 0);

          const baseOrderPayload = {
            distributor_id: user.id,
            city_id: selectedStore.city_id,
            store_id: storeId,
            order_kind: 'return' as const,
            status: 'accepted' as const,
            total_retail_amount: -returnRetailTotal,
            total_discount_amount: -returnDiscountTotal,
            order_date: normalizedOrderDate,
          };

          let orderInsert = await supabase
            .from('orders')
            .insert(baseOrderPayload)
            .select('id')
            .single();

          if (orderInsert.error && returnOrderItems.length > 0) {
            const message = String(orderInsert.error.message || '').toLowerCase();
            const details = String(orderInsert.error.details || '').toLowerCase();
            const combined = `${message} ${details}`;
            const legacyColumnHit =
              combined.includes('column "unit_price"')
              || combined.includes('column unit_price')
              || combined.includes('column "quantity"')
              || combined.includes('column quantity')
              || combined.includes('column "product_id"')
              || combined.includes('column product_id')
              || combined.includes('column "total_amount"')
              || combined.includes('column total_amount')
              || combined.includes('column "total-amount"')
              || combined.includes('column total-amount');
            const onOrdersTable = combined.includes('relation "orders"') || combined.includes('table "orders"');
            const legacyConstraintHit = orderInsert.error.code === '23502' && legacyColumnHit && onOrdersTable;

            if (legacyConstraintHit) {
              const primaryItem = returnOrderItems[0];
              orderInsert = await supabase
                .from('orders')
                .insert({
                  ...baseOrderPayload,
                  product_id: primaryItem.product_id,
                  quantity: primaryItem.quantity,
                  unit_price: primaryItem.discount_price,
                  total_amount: -returnDiscountTotal,
                })
                .select('id')
                .single();
            }
          }

          const { data: orderInsertData, error: orderInsertError } = orderInsert;
          if (orderInsertError) throw orderInsertError;

          const { error: orderItemsInsertError } = await supabase.from('order_items').insert(
            returnOrderItems.map((item) => ({
              ...item,
              order_id: orderInsertData.id,
            })),
          );
          if (orderItemsInsertError) throw orderItemsInsertError;

          const { error: storeUpdateError } = await supabase
            .from('store_inventory')
            .upsert(storePayload, { onConflict: 'store_id,product_id' });
          if (storeUpdateError) throw storeUpdateError;

          const { error: inventoryUpdateError } = await supabase
            .from('inventory')
            .upsert(inventoryPayload, { onConflict: 'product_id' });
          if (inventoryUpdateError) throw inventoryUpdateError;

          const logs = normalizedItems.flatMap((item) => {
            const beforeStore = storeQtyMap.get(item.productId) || 0;
            const beforeMain = inventoryQtyMap.get(item.productId) || 0;
            return [
              {
                product_id: item.productId,
                operator_id: user.id,
                action: 'manual_adjust',
                delta_quantity: -item.quantity,
                before_quantity: beforeStore,
                after_quantity: beforeStore - item.quantity,
                note: '店铺退货回总仓(店铺池)',
                store_id: storeId,
              },
              {
                product_id: item.productId,
                operator_id: user.id,
                action: 'manual_adjust',
                delta_quantity: item.quantity,
                before_quantity: beforeMain,
                after_quantity: beforeMain + item.quantity,
                note: '店铺退货回总仓(总仓)',
              },
            ];
          });

          const { error: logError } = await supabase.from('inventory_logs').insert(logs);
          if (logError) throw logError;

          await Promise.all([get().fetchProducts(), get().fetchStoreInventory(storeId), get().fetchOrders()]);
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      updateInventorySettings: async (productId, quantity, minQuantity) => {
        try {
          const { user, products } = get();
          const beforeQty = Number(products.find((item) => item.id === productId)?.quantity || 0);

          const { data, error } = await supabase
            .from('inventory')
            .update({
              quantity,
              min_quantity: minQuantity,
              updated_at: new Date().toISOString(),
            })
            .eq('product_id', productId)
            .select('product_id');

          if (error) throw error;
          if (!data || data.length === 0) throw new Error('未找到库存记录，请先初始化库存');

          const delta = quantity - beforeQty;
          if (user && delta !== 0) {
            const { error: logError } = await supabase.from('inventory_logs').insert({
              product_id: productId,
              operator_id: user.id,
              action: 'manual_adjust',
              delta_quantity: delta,
              before_quantity: beforeQty,
              after_quantity: quantity,
              note: '库存编辑',
            });
            if (logError) throw logError;
          }

          await get().fetchProducts();
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      findProductByBarcode: (barcode) => {
        const normalized = barcode.trim();
        if (!normalized) return undefined;
        return get().products.find((product) => product.barcode === normalized);
      },

      inboundStock: async (barcode, quantity) => {
        try {
          if (quantity <= 0) throw new Error('入库数量必须大于0');
          const product = get().findProductByBarcode(barcode);
          if (!product) throw new Error('未找到对应条码商品');
          const currentQty = Number(product.quantity || 0);
          return await get().updateInventory(product.id, currentQty + quantity, {
            action: 'inbound',
            note: '条码入库',
            beforeQuantity: currentQty,
          });
        } catch (error) {
          return { error: error as Error };
        }
      },

      outboundStock: async (barcode, quantity) => {
        try {
          if (quantity <= 0) throw new Error('出库数量必须大于0');
          const { user } = get();
          if (!user) throw new Error('未登录');
          const product = get().findProductByBarcode(barcode);
          if (!product) throw new Error('未找到对应条码商品');
          const currentQty = Number(product.quantity || 0);
          if (currentQty < quantity) throw new Error('库存不足');

          const requestId = createRequestId('outbound', user.id);

          const { error: rpcError } = await supabase.rpc('outbound_stock_atomic', {
            p_barcode: barcode,
            p_quantity: quantity,
            p_request_id: requestId,
          });

          if (!rpcError) {
            await Promise.all([get().fetchOrders(), get().fetchProducts()]);
            return { error: null };
          }

          if (!shouldFallbackToLegacyFlow(rpcError, 'outbound_stock_atomic')) {
            throw rpcError;
          }

          // 出库订单按零售价计算（零售订单）
          const retailPrice = Number(product.price || 0);
          const orderPayload = {
            distributor_id: user.id,
            city_id: user.city_id ?? product.city_id,
            order_kind: 'retail' as const,
            status: 'accepted' as const,
            total_retail_amount: retailPrice * quantity,
            total_discount_amount: retailPrice * quantity,
          };

          const { data: orderData, error: orderError } = await supabase
            .from('orders')
            .insert(orderPayload)
            .select('id')
            .single();
          if (orderError) throw orderError;

          const { error: orderItemError } = await supabase
            .from('order_items')
            .insert({
              order_id: orderData.id,
              product_id: product.id,
              quantity,
              retail_price: retailPrice,
              discount_price: retailPrice,
            });
          if (orderItemError) throw orderItemError;

          const inventoryResult = await get().updateInventory(product.id, currentQty - quantity, {
            action: 'manual_adjust',
            note: '扫码出库',
            beforeQuantity: currentQty,
          });
          if (inventoryResult.error) throw inventoryResult.error;

          await get().fetchOrders();
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      backfillBarcodes: async () => {
        try {
          // Find products without barcodes
          const { data: noBarcodeProducts, error: fetchError } = await supabase
            .from('products')
            .select('id')
            .is('barcode', null);
          if (fetchError) throw fetchError;
          if (!noBarcodeProducts || noBarcodeProducts.length === 0) {
            return { count: 0, error: null };
          }

          // Get highest existing barcode sequence
          const { data: latestBarcodeRow } = await supabase
            .from('products')
            .select('barcode')
            .like('barcode', '200%')
            .order('barcode', { ascending: false })
            .limit(1)
            .maybeSingle();

          const latestBarcode = latestBarcodeRow?.barcode;
          let seq = latestBarcode && /^\d{13}$/.test(latestBarcode)
            ? Number.parseInt(latestBarcode.slice(7, 12), 10)
            : 0;

          let count = 0;
          for (const p of noBarcodeProducts) {
            seq += 1;
            const barcode = generateEAN13(seq);
            const { error: updateError } = await supabase
              .from('products')
              .update({ barcode })
              .eq('id', p.id);
            if (!updateError) count++;
          }

          await get().fetchProducts();
          return { count, error: null };
        } catch (error) {
          return { count: 0, error: error as Error };
        }
      },

      createStoreRetailOrder: async (storeId, items) => {
        const { user } = get();
        if (!user) return { error: new Error('未登录') };

        try {
          if (!(user.role === 'admin' || user.role === 'super_admin')) {
            throw new Error('当前角色无店铺零售建单权限');
          }

          if (!storeId) {
            throw new Error('店铺ID不能为空');
          }

          if (!Array.isArray(items) || items.length === 0) {
            throw new Error('购物车为空');
          }

          const invalidItem = items.find((item) => !item.product_id || item.quantity <= 0);
          if (invalidItem) {
            throw new Error('订单商品参数无效');
          }

          const payload = buildStoreRetailOrderRpcItems(items);

          const { error } = await supabase.rpc('create_store_retail_order_atomic', {
            p_items: payload,
            p_store_id: storeId,
          });
          if (error) throw error;

          await get().fetchOrders();
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      createSettlementOrder: async (storeId, items, orderDate, settlementAmount, settlementNote) => {
        const { user, products, stores, storeProductPrices } = get();
        if (!user) return { error: new Error('未登录') };

        try {
          if (!(user.role === 'admin' || user.role === 'super_admin' || user.role === 'finance')) {
            throw new Error('当前角色无结算建单权限');
          }

          if (!storeId) {
            throw new Error('店铺ID不能为空');
          }

          if (!Array.isArray(items) || items.length === 0) {
            throw new Error('购物车为空');
          }

          const invalidItem = items.find((item) => !item.product_id || item.quantity <= 0);
          if (invalidItem) {
            throw new Error('订单商品参数无效');
          }

          const payload = buildStoreRetailOrderRpcItems(items);
          const requestId = createRequestId('batch', user.id);
          const normalizedOrderDate = orderDate?.trim() ? orderDate.trim() : null;
          const normalizedSettlementNote = settlementNote?.trim() ? settlementNote.trim() : null;
          const normalizedSettlementAmount = settlementAmount == null ? null : Number(settlementAmount);
          if (normalizedSettlementAmount != null && (!Number.isFinite(normalizedSettlementAmount) || normalizedSettlementAmount <= 0)) {
            throw new Error('结算金额必须大于0');
          }

          const applySettlementMeta = async (orderId: string): Promise<void> => {
            const { error: metadataError } = await supabase.rpc('set_settlement_payment_meta_atomic', {
              p_order_id: orderId,
              p_total_amount: normalizedSettlementAmount,
              p_payment_note: normalizedSettlementNote,
            });
            if (metadataError) throw metadataError;
          };

          const { data: rpcOrderId, error: rpcError } = await supabase.rpc('create_settlement_order_atomic', {
            p_items: payload,
            p_order_date: normalizedOrderDate,
            p_store_id: storeId,
            p_request_id: requestId,
          });
          if (!rpcError) {
            if (rpcOrderId) {
              await applySettlementMeta(String(rpcOrderId));
            }
            await Promise.all([get().fetchOrders(), get().fetchStoreInventory(storeId)]);
            return { error: null };
          }

          if (!shouldFallbackToLegacyFlow(rpcError, 'create_settlement_order_atomic')) {
            throw rpcError;
          }

          const selectedStore = stores.find((store) => store.id === storeId) || null;
          if (!selectedStore) throw new Error('店铺不存在或未加载');
          if (selectedStore.status === 'inactive') throw new Error('店铺已停用');

          let totalRetail = 0;
          let totalDiscount = 0;
          let totalQuantity = 0;

          const orderItemsPayload = items.map((item) => {
            const product = products.find((p) => p.id === item.product_id);
            if (!product) throw new Error('商品不存在');

            const quantity = Number(item.quantity || 0);
            if (!Number.isFinite(quantity) || quantity <= 0) throw new Error(`${product.name} 数量必须大于0`);

            if (product.city_id !== selectedStore.city_id) {
              throw new Error('店铺只能结算所属城市商品');
            }

            const storeOverride = storeProductPrices.find((entry) => entry.store_id === storeId && entry.product_id === product.id);
            const retailPrice = Number(product.price || 0);
            const discountPrice = resolvePrice({
              price: retailPrice,
              discount_price: product.discount_price,
              discount_rate: selectedStore.discount_rate,
              override_price: storeOverride?.override_price,
            }).price;
            totalRetail += retailPrice * quantity;
            totalDiscount += discountPrice * quantity;
            totalQuantity += quantity;

            return {
              product_id: product.id,
              quantity,
              retail_price: retailPrice,
              discount_price: discountPrice,
            };
          });

          const baseOrderPayload = {
            distributor_id: user.id,
            city_id: selectedStore.city_id,
            store_id: storeId,
            request_id: requestId,
            order_kind: 'settlement' as const,
            status: 'pending' as const,
            payment_status: 'pending' as const,
            quantity: totalQuantity,
            total_retail_amount: totalRetail,
            total_discount_amount: totalDiscount,
            order_date: normalizedOrderDate,
          };

          let orderInsert = await supabase
            .from('orders')
            .insert(baseOrderPayload)
            .select('id')
            .single();

          if (orderInsert.error && orderItemsPayload.length > 0) {
            const message = String(orderInsert.error.message || '').toLowerCase();
            const details = String(orderInsert.error.details || '').toLowerCase();
            const combined = `${message} ${details}`;
            const legacyColumnHit =
              combined.includes('column "quantity"')
              || combined.includes('column "unit_price"')
              || combined.includes('column "product_id"')
              || combined.includes('column "total_amount"')
              || combined.includes('column "total-amount"')
              || combined.includes('column quantity')
              || combined.includes('column unit_price')
              || combined.includes('column product_id')
              || combined.includes('column total_amount')
              || combined.includes('column total-amount');
            const onOrdersTable = combined.includes('relation "orders"') || combined.includes('table "orders"');
            const legacyConstraintHit = orderInsert.error.code === '23502' && legacyColumnHit && onOrdersTable;

            if (legacyConstraintHit) {
              const primaryItem = orderItemsPayload[0];
              const legacyOrderPayload = {
                ...baseOrderPayload,
                product_id: primaryItem.product_id,
                quantity: primaryItem.quantity,
                unit_price: primaryItem.discount_price,
                total_amount: totalDiscount,
              };

              orderInsert = await supabase
                .from('orders')
                .insert(legacyOrderPayload)
                .select('id')
                .single();

              if (orderInsert.error) {
                const retryMessage = String(orderInsert.error.message || '').toLowerCase();
                const retryDetails = String(orderInsert.error.details || '').toLowerCase();
                const retryCombined = `${retryMessage} ${retryDetails}`;
                const legacyDashTotalAmountHit =
                  orderInsert.error.code === '23502'
                  && (retryCombined.includes('column "total-amount"') || retryCombined.includes('column total-amount'))
                  && (retryCombined.includes('relation "orders"') || retryCombined.includes('table "orders"'));

                if (legacyDashTotalAmountHit) {
                  const legacyDashPayloadBase = {
                    distributor_id: legacyOrderPayload.distributor_id,
                    city_id: legacyOrderPayload.city_id,
                    total_retail_amount: legacyOrderPayload.total_retail_amount,
                    total_discount_amount: legacyOrderPayload.total_discount_amount,
                    order_date: legacyOrderPayload.order_date,
                    product_id: legacyOrderPayload.product_id,
                    quantity: legacyOrderPayload.quantity,
                    unit_price: legacyOrderPayload.unit_price,
                  };
                  orderInsert = await supabase
                    .from('orders')
                    .insert({
                      ...legacyDashPayloadBase,
                      'total-amount': totalDiscount,
                    })
                    .select('id')
                    .single();
                }
              }
            }
          }

          const { data: orderData, error: orderError } = orderInsert;
          if (orderError) throw orderError;

          const { error: orderItemsError } = await supabase
            .from('order_items')
            .insert(orderItemsPayload.map((item) => ({ ...item, order_id: orderData.id })));
          if (orderItemsError) throw orderItemsError;

          const settlementByProduct = orderItemsPayload.reduce<Map<string, number>>((acc, item) => {
            const nextQty = (acc.get(item.product_id) || 0) + item.quantity;
            acc.set(item.product_id, nextQty);
            return acc;
          }, new Map());

          const { data: existingStoreInventory, error: existingStoreInventoryError } = await supabase
            .from('store_inventory')
            .select('product_id, quantity')
            .eq('store_id', storeId)
            .in('product_id', Array.from(settlementByProduct.keys()));
          if (existingStoreInventoryError) throw existingStoreInventoryError;

          const existingQuantityMap = new Map(
            (existingStoreInventory || []).map((row) => [row.product_id as string, Number(row.quantity || 0)]),
          );

          const insufficientProductId = Array.from(settlementByProduct.entries()).find(([productId, qty]) => {
            const current = existingQuantityMap.get(productId) || 0;
            return current < qty;
          })?.[0];
          if (insufficientProductId) {
            const productName = products.find((product) => product.id === insufficientProductId)?.name || '商品';
            throw new Error(`${productName} 店铺库存不足`);
          }

          const nowIso = new Date().toISOString();
          const storeInventoryPayload = Array.from(settlementByProduct.entries()).map(([productId, qty]) => ({
            store_id: storeId,
            product_id: productId,
            quantity: Math.max(0, (existingQuantityMap.get(productId) || 0) - qty),
            updated_at: nowIso,
          }));
          const { error: storeInventoryError } = await supabase
            .from('store_inventory')
            .upsert(storeInventoryPayload, { onConflict: 'store_id,product_id' });
          if (storeInventoryError) throw storeInventoryError;

          await Promise.all([get().fetchOrders(), get().fetchStoreInventory(storeId)]);
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      editSettlementOrder: async (orderId, items, settlementAmount, settlementNote) => {
        const { user, orders } = get();
        if (!user) return { error: new Error('未登录') };

        try {
          if (!(user.role === 'admin' || user.role === 'super_admin' || user.role === 'finance')) {
            throw new Error('当前角色无结算改单权限');
          }

          if (!orderId) {
            throw new Error('订单ID不能为空');
          }

          if (!Array.isArray(items) || items.length === 0) {
            throw new Error('购物车为空');
          }

          const invalidItem = items.find((item) => !item.product_id || item.quantity <= 0);
          if (invalidItem) {
            throw new Error('订单商品参数无效');
          }

          const payload = buildStoreRetailOrderRpcItems(items);
          const normalizedSettlementNote = settlementNote?.trim() ? settlementNote.trim() : null;
          const normalizedSettlementAmount = settlementAmount == null ? null : Number(settlementAmount);
          if (normalizedSettlementAmount != null && (!Number.isFinite(normalizedSettlementAmount) || normalizedSettlementAmount <= 0)) {
            throw new Error('结算金额必须大于0');
          }
          const currentOrder = orders.find((order) => order.id === orderId) || null;

          const { error } = await supabase.rpc('edit_settlement_order_atomic', {
            p_order_id: orderId,
            p_items: payload,
          });
          if (error) throw error;

          const { error: metadataError } = await supabase.rpc('set_settlement_payment_meta_atomic', {
            p_order_id: orderId,
            p_total_amount: normalizedSettlementAmount,
            p_payment_note: normalizedSettlementNote,
          });
          if (metadataError) throw metadataError;

          const refreshTasks: Array<Promise<void>> = [get().fetchOrders()];
          if (currentOrder?.store_id) {
            refreshTasks.push(get().fetchStoreInventory(currentOrder.store_id));
          }
          await Promise.all(refreshTasks);

          return { error: null };
        } catch (error) {
          return { error: formatSupabaseError(error) };
        }
      },

      confirmSettlementOrder: async (orderId) => {
        const { user } = get();
        if (!user) return { error: new Error('未登录') };

        try {
          if (!(user.role === 'admin' || user.role === 'super_admin')) {
            throw new Error('当前角色无确认结算权限');
          }

          if (!orderId) {
            throw new Error('订单ID不能为空');
          }

          const { error: receiptError } = await supabase.rpc('confirm_settlement_receipt_atomic', {
            p_order_id: orderId,
          });
          if (receiptError) {
            const message = String(receiptError.message || '').toLowerCase();
            const missingNewRpc = message.includes('could not find the function public.confirm_settlement_receipt_atomic');
            if (!missingNewRpc) {
              throw receiptError;
            }

            const { error: legacyError } = await supabase.rpc('confirm_settlement_order_atomic', {
              p_order_id: orderId,
            });
            if (legacyError) throw legacyError;
          }

          const financeStore = useFinanceStore.getState();
          await Promise.all([
            get().fetchOrders(),
            financeStore.fetchTransactions(),
            financeStore.fetchBalance(),
          ]);

          return { error: null };
        } catch (error) {
          return { error: formatSupabaseError(error) };
        }
      },

      createPurchaseOrder: async (items) => {
        // @deprecated Legacy V1 purchase RPC. Kept for backward compatibility during V2 rollout.
        const { user } = get();
        if (!user) return { error: new Error('未登录') };

        try {
          if (!(user.role === 'admin' || user.role === 'super_admin')) {
            throw new Error('当前角色无进货建单权限');
          }

          if (!Array.isArray(items) || items.length === 0) {
            throw new Error('进货单为空');
          }

          const invalidGroup = items.find((group) => !group.store_id || !group.city_id || !Array.isArray(group.products) || group.products.length === 0);
          if (invalidGroup) {
            throw new Error('进货店铺或商品参数无效');
          }

          const invalidProduct = items
            .flatMap((group) => group.products)
            .find((product) => !product.product_id || product.quantity <= 0);
          if (invalidProduct) {
            throw new Error('进货商品数量必须大于0');
          }

          for (const group of items) {
            const { error } = await supabase.rpc('create_purchase_order_atomic', {
              p_user_id: user.id,
              p_store_id: group.store_id,
              p_city_id: group.city_id,
              p_items: group.products,
              p_supplier_id: group.supplier_id ?? null,
            });
            if (error) throw error;
          }

          await get().fetchPurchaseOrders();
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      confirmPurchaseDelivery: async (orderId) => {
        // @deprecated Legacy V1 purchase delivery confirmation. Kept for backward compatibility during V2 rollout.
        const { user } = get();
        if (!user) return { error: new Error('未登录') };

        try {
          if (!(user.role === 'admin' || user.role === 'super_admin')) {
            throw new Error('当前角色无确认进货权限');
          }
          if (!orderId) throw new Error('订单ID不能为空');

          const { error } = await supabase.rpc('confirm_purchase_delivery_atomic', {
            p_order_id: orderId,
            p_confirmed_by: user.id,
          });
          if (error) throw error;

          const financeStore = useFinanceStore.getState();
          await Promise.all([
            get().fetchPurchaseOrders(),
            get().fetchProducts(),
            financeStore.fetchTransactions(),
            financeStore.fetchBalance(),
          ]);
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      fetchPurchaseOrders: async () => {
        const { user } = get();
        if (!user) return;

        const { data, error } = await supabase
          .from('purchase_orders')
          .select(`
            *,
            stores(name,address),
            cities(name),
            suppliers(company_name),
            purchase_order_items(
              *,
              products(name,cost)
            )
          `)
          .order('created_at', { ascending: false })
          .limit(300);
        if (error || !data) return;

        set({ purchaseOrders: (data as PurchaseOrderRow[]).map(mapPurchaseOrder) });
      },

      createPurchaseOrderV2: async (items, orderDate) => {
        const { user, stores } = get();
        if (!user) return { error: new Error('未登录') };
        if (!(user.role === 'admin' || user.role === 'super_admin')) return { error: new Error('当前角色无进货建单权限') };
        if (!Array.isArray(items) || items.length === 0) return { error: new Error('进货单不能为空') };

        try {
          const orderIds: string[] = [];
          const normalizedOrderDate = orderDate?.trim() ? orderDate.trim() : null;
          for (const group of items) {
            const selectedStore = stores.find((store) => store.id === group.store_id) || null;
            if (!selectedStore) throw new Error('店铺不存在或未加载');
            if (selectedStore.status !== 'active') throw new Error('店铺已停用');
            if (selectedStore.name.trim() !== '云窗' && selectedStore.city_id !== group.city_id) throw new Error('店铺不属于所选城市');
            if (!Array.isArray(group.products) || group.products.length === 0) throw new Error(`${selectedStore.name} 进货商品不能为空`);

            const payload = group.products.map((product) => {
              const quantity = Number(product.quantity);
              const lineTotal = product.lineTotal === undefined || product.lineTotal === null
                ? null
                : Number(product.lineTotal);
              if (!product.product_id || !Number.isFinite(quantity) || quantity <= 0) {
                throw new Error('进货商品参数无效');
              }
              if (lineTotal !== null && (!Number.isFinite(lineTotal) || lineTotal <= 0)) {
                throw new Error('进货商品总价参数无效');
              }
              return {
                product_id: product.product_id,
                quantity,
                line_total: lineTotal,
              };
            });

            const { data: purchaseOrderId, error } = await supabase.rpc('create_purchase_order_v2', {
              p_user_id: user.id,
              p_store_id: group.store_id,
              p_city_id: group.city_id,
              p_items: payload,
              p_order_date: normalizedOrderDate,
              p_supplier_id: group.supplier_id ?? null,
            });
            if (error) throw error;
            if (purchaseOrderId) orderIds.push(String(purchaseOrderId));
          }

          await get().fetchPurchaseOrders();
          return { orderIds, error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      confirmPurchaseItemDelivery: async (purchaseOrderId, itemId, deliveredQuantity) => {
        const { user, purchaseOrders } = get();
        if (!user) return { error: new Error('未登录') };

        try {
          if (!(user.role === 'admin' || user.role === 'super_admin')) {
            throw new Error('当前角色无确认进货权限');
          }
          const quantity = Number(deliveredQuantity);
          if (!purchaseOrderId || !itemId || !Number.isFinite(quantity) || quantity <= 0) {
            throw new Error('到货参数无效');
          }

          const { error } = await supabase.rpc('confirm_purchase_item_delivery', {
            p_purchase_order_id: purchaseOrderId,
            p_item_id: itemId,
            p_delivered_quantity: quantity,
            p_confirmed_by: user.id,
          });
          if (error) throw error;

          const targetOrder = purchaseOrders.find((order) => order.id === purchaseOrderId) || null;
          const financeStore = useFinanceStore.getState();
          const refreshTasks: Array<Promise<void>> = [
            get().fetchPurchaseOrders(),
            get().fetchProducts(),
            financeStore.fetchTransactions(),
            financeStore.fetchBalance(),
          ];
          if (targetOrder?.store_id) {
            refreshTasks.push(get().fetchStoreInventory(targetOrder.store_id));
          } else {
            refreshTasks.push(get().fetchAllStoreInventory());
          }
          await Promise.all(refreshTasks);
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      deletePurchaseOrderV2: async (purchaseOrderId) => {
        const { user } = get();
        if (!user) return { error: new Error('未登录') };

        try {
          if (!(user.role === 'admin' || user.role === 'super_admin')) {
            throw new Error('当前账号无删除进货单权限');
          }
          if (!purchaseOrderId) throw new Error('进货单ID不能为空');

          const { error } = await supabase.rpc('delete_purchase_order_v2', {
            p_purchase_order_id: purchaseOrderId,
          });
          if (error) throw error;

          const financeStore = useFinanceStore.getState();
          await Promise.all([
            get().fetchPurchaseOrders(),
            get().fetchProducts(),
            get().fetchAllStoreInventory(),
            financeStore.fetchTransactions(),
            financeStore.fetchBalance(),
          ]);
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      fetchUndeliveredItems: async () => {
        const { user } = get();
        if (!user) return [];

        const { data, error } = await supabase
          .from('purchase_order_items')
          .select(`
            id,
            purchase_order_id,
            ordered_quantity,
            delivery_status,
            products(name),
            purchase_orders!inner(
              created_at,
              order_date,
              stores(name,address)
            )
          `)
          .eq('delivery_status', 'pending')
          .order('created_at', { ascending: true });

        if (error || !data) return [];

        return (data as Array<{
          id: string;
          purchase_order_id: string;
          ordered_quantity?: number | string | null;
          products?: { name?: string | null } | Array<{ name?: string | null }> | null;
          purchase_orders?: {
            created_at?: string | null;
            order_date?: string | null;
            stores?: { name?: string | null; address?: string | null } | Array<{ name?: string | null; address?: string | null }> | null;
          } | Array<{
            created_at?: string | null;
            order_date?: string | null;
            stores?: { name?: string | null; address?: string | null } | Array<{ name?: string | null; address?: string | null }> | null;
          }> | null;
        }>).map((row) => {
          const productData = pickFirstRelation(row.products);
          const orderData = pickFirstRelation(row.purchase_orders);
          const storeData = pickFirstRelation(orderData?.stores);
          const businessDate = orderData?.order_date?.trim() || null;
          const orderedAt = businessDate ? `${businessDate}T00:00:00` : (orderData?.created_at || '');
          const createdTime = orderedAt ? new Date(orderedAt).getTime() : NaN;
          const daysSinceOrdered = Number.isFinite(createdTime)
            ? Math.max(0, Math.floor((Date.now() - createdTime) / (24 * 60 * 60 * 1000)))
            : 0;

          return {
            item_id: row.id,
            purchase_order_id: row.purchase_order_id,
            purchase_order_no: row.purchase_order_id.slice(0, 8),
            order_business_date: businessDate,
            ordered_at: orderedAt,
            product_name: productData?.name || '未知商品',
            ordered_quantity: Number(row.ordered_quantity || 0),
            store_name: storeData?.name || '未指定店铺',
            store_address: storeData?.address || '未填写地址',
            days_since_ordered: daysSinceOrdered,
          };
        });
      },

      createBatchOrders: async (items, storeId = null, orderDate) => {
        const { user, products, stores, storeProductPrices } = get();
        if (!user) return { error: new Error('未登录') };
        if (items.length === 0) return { error: new Error('购物车为空') };
        const sessionError = await get().ensureActiveSession();
        if (sessionError) return { error: sessionError };

        try {
          const selectedStore = storeId
            ? stores.find((store) => store.id === storeId) || null
            : null;

          if (storeId && !selectedStore) {
            throw new Error('店铺不存在或未加载');
          }

          if (selectedStore?.status === 'inactive') {
            throw new Error('店铺已停用');
          }

          if (user.role === 'distributor' && selectedStore?.distributor_id && selectedStore.distributor_id !== user.id) {
            throw new Error('店铺不属于当前分销商');
          }

          const distributorOrderCityId = selectedStore?.city_id ?? user.city_id;

          if (user.role === 'distributor') {
            const outOfCity = items.find((item) => {
              const p = products.find((x) => x.id === item.productId);
              return p && p.city_id !== distributorOrderCityId;
            });
            if (outOfCity) return { error: new Error('分销商只能下所属城市商品') };
          }

          let totalRetail = 0;
          let totalDiscount = 0;
          let orderCityId: string | undefined = selectedStore?.city_id;
          const storePoolDeltaByProduct = new Map<string, number>();

          const orderItemsPayload = items.map((item) => {
            const product = products.find((p) => p.id === item.productId);
            if (!product) throw new Error('商品不存在');
            const isSample = Boolean(item.isSample);
            if (item.quantity <= 0) {
              throw new Error(`${product.name} 数量必须大于0`);
            }
            if (user.role === 'distributor' && !isSample && item.quantity < 30) {
              throw new Error(`${product.name} 分销订单非样品数量必须大于等于30`);
            }

            const available = product.quantity ?? 0;
            if (available < item.quantity) throw new Error(`${product.name} 库存不足`);

            const retailPrice = Number(product.price || 0);
            const storeOverride = storeId
              ? storeProductPrices.find((entry) => entry.store_id === storeId && entry.product_id === product.id)
              : undefined;
            const discountPrice = resolvePrice({
              price: retailPrice,
              discount_price: product.discount_price,
              discount_rate: selectedStore?.discount_rate,
              override_price: storeOverride?.override_price,
            }).price;
            if (!isSample) {
              totalRetail += retailPrice * item.quantity;
              totalDiscount += discountPrice * item.quantity;
              if (storeId) {
                const current = storePoolDeltaByProduct.get(product.id) || 0;
                storePoolDeltaByProduct.set(product.id, current + item.quantity);
              }
            }
            orderCityId = product.city_id;

            return {
              product_id: product.id,
              quantity: item.quantity,
              retail_price: isSample ? 0 : retailPrice,
              discount_price: isSample ? 0 : discountPrice,
              is_sample: isSample,
            };
          });

          const requestId = createRequestId('batch', user.id);
          const normalizedOrderDate = orderDate?.trim() ? orderDate.trim() : null;
          const insertStorePoolSupplyLogs = async (): Promise<void> => {
            if (!storeId || storePoolDeltaByProduct.size === 0) return;
            const productIds = Array.from(storePoolDeltaByProduct.keys());
            const { data: afterStoreInventoryRows, error: afterStoreInventoryError } = await supabase
              .from('store_inventory')
              .select('product_id, quantity')
              .eq('store_id', storeId)
              .in('product_id', productIds);
            if (afterStoreInventoryError) throw afterStoreInventoryError;

            const afterStoreQtyMap = new Map((afterStoreInventoryRows || []).map((row) => [row.product_id as string, Number(row.quantity || 0)]));
            const storePoolLogs = productIds.map((productId) => {
              const delta = storePoolDeltaByProduct.get(productId) || 0;
              const afterQty = afterStoreQtyMap.get(productId) || delta;
              const beforeQty = Math.max(0, afterQty - delta);
              return {
                product_id: productId,
                operator_id: user.id,
                action: 'manual_adjust' as const,
                delta_quantity: delta,
                before_quantity: beforeQty,
                after_quantity: afterQty,
                note: '供货建单增加(店铺池)',
                store_id: storeId,
              };
            });
            const { error: storeLogError } = await supabase.from('inventory_logs').insert(storePoolLogs);
            if (storeLogError) throw storeLogError;
          };

          const { error: rpcError } = await supabase.rpc('create_batch_order_atomic', {
            p_items: orderItemsPayload,
            p_request_id: requestId,
            p_store_id: storeId,
            p_order_date: normalizedOrderDate,
          });

          if (!rpcError) {
            await insertStorePoolSupplyLogs();
            const refreshTasks: Array<Promise<void>> = [
              get().fetchOrders(),
              get().fetchProducts(),
              get().fetchNotifications(),
            ];
            if (storeId) {
              refreshTasks.push(get().fetchStoreInventory(storeId));
            }
            await Promise.all(refreshTasks);
            return { error: null };
          }

          if (!shouldFallbackToLegacyFlow(rpcError, 'create_batch_order_atomic')) {
            throw rpcError;
          }

          const baseOrderPayload = {
            distributor_id: user.id,
            city_id: selectedStore?.city_id ?? user.city_id ?? orderCityId,
            store_id: storeId,
            order_kind: 'distribution' as const,
            total_retail_amount: totalRetail,
            total_discount_amount: totalDiscount,
            order_date: normalizedOrderDate,
          };

          let orderInsert = await supabase
            .from('orders')
            .insert(baseOrderPayload)
            .select('id')
            .single();

          // Backward compatibility for databases that still keep legacy NOT NULL
          // columns on orders (quantity / unit_price / product_id) before full migration.
          if (orderInsert.error) {
            const message = String(orderInsert.error.message || '').toLowerCase();
            const details = String(orderInsert.error.details || '').toLowerCase();
            const combined = `${message} ${details}`;
            const legacyColumnHit =
              combined.includes('column "quantity"')
              || combined.includes('column "unit_price"')
              || combined.includes('column "product_id"')
              || combined.includes('column "total_amount"')
              || combined.includes('column "total-amount"')
              || combined.includes('column quantity')
              || combined.includes('column unit_price')
              || combined.includes('column product_id')
              || combined.includes('column total_amount')
              || combined.includes('column total-amount');
            const onOrdersTable = combined.includes('relation "orders"') || combined.includes('table "orders"');
            const notNullViolation = orderInsert.error.code === '23502';
            const legacyConstraintHit = notNullViolation && legacyColumnHit && onOrdersTable;

            if (legacyConstraintHit && orderItemsPayload.length > 0) {
              const primaryItem = orderItemsPayload[0];
              const legacyOrderPayload = {
                ...baseOrderPayload,
                product_id: primaryItem.product_id,
                quantity: primaryItem.quantity,
                unit_price: primaryItem.retail_price,
                total_amount: totalDiscount,
              };

              orderInsert = await supabase
                .from('orders')
                .insert(legacyOrderPayload)
                .select('id')
                .single();

              if (orderInsert.error) {
                const retryMessage = String(orderInsert.error.message || '').toLowerCase();
                const retryDetails = String(orderInsert.error.details || '').toLowerCase();
                const retryCombined = `${retryMessage} ${retryDetails}`;
                const legacyDashTotalAmountHit =
                  orderInsert.error.code === '23502'
                  && (retryCombined.includes('column "total-amount"') || retryCombined.includes('column total-amount'))
                  && (retryCombined.includes('relation "orders"') || retryCombined.includes('table "orders"'));

                if (legacyDashTotalAmountHit) {
                  const legacyDashPayloadBase = {
                    distributor_id: legacyOrderPayload.distributor_id,
                    city_id: legacyOrderPayload.city_id,
                    total_retail_amount: legacyOrderPayload.total_retail_amount,
                    total_discount_amount: legacyOrderPayload.total_discount_amount,
                    product_id: legacyOrderPayload.product_id,
                    quantity: legacyOrderPayload.quantity,
                    unit_price: legacyOrderPayload.unit_price,
                  };
                  orderInsert = await supabase
                    .from('orders')
                    .insert({
                      ...legacyDashPayloadBase,
                      'total-amount': totalDiscount,
                    })
                    .select('id')
                    .single();
                }
              }
            }
          }

          const { data: orderData, error: orderError } = orderInsert;
          if (orderError) throw orderError;

          const { error: orderItemsError } = await supabase
            .from('order_items')
            .insert(orderItemsPayload.map((i) => ({ ...i, order_id: orderData.id })));
          if (orderItemsError) throw orderItemsError;

          await Promise.all(
            items.map(async (item) => {
              const product = products.find((p) => p.id === item.productId);
              if (!product) return;
              await get().updateInventory(item.productId, (product.quantity || 0) - item.quantity, {
                skipRefresh: true,
                action: 'manual_adjust',
                note: '供货建单扣减',
                beforeQuantity: Number(product.quantity || 0),
              });
            }),
          );

          if (storeId) {
            const storeInventoryPayload = orderItemsPayload
              .filter((item) => !item.is_sample)
              .reduce<Array<{ store_id: string; product_id: string; quantity: number; updated_at: string }>>((acc, item) => {
                const existing = acc.find((entry) => entry.product_id === item.product_id);
                if (existing) {
                  existing.quantity += item.quantity;
                  return acc;
                }

                acc.push({
                  store_id: storeId,
                  product_id: item.product_id,
                  quantity: item.quantity,
                  updated_at: new Date().toISOString(),
                });
                return acc;
              }, []);

            if (storeInventoryPayload.length > 0) {
              const { data: existingStoreInventory, error: existingStoreInventoryError } = await supabase
                .from('store_inventory')
                .select('product_id, quantity')
                .eq('store_id', storeId)
                .in('product_id', storeInventoryPayload.map((entry) => entry.product_id));
              if (existingStoreInventoryError) throw existingStoreInventoryError;

              const existingQuantityMap = new Map(
                (existingStoreInventory || []).map((row) => [row.product_id as string, Number(row.quantity || 0)]),
              );

              const { error: storeInventoryError } = await supabase
                .from('store_inventory')
                .upsert(
                  storeInventoryPayload.map((entry) => ({
                    ...entry,
                    quantity: (existingQuantityMap.get(entry.product_id) || 0) + entry.quantity,
                  })),
                  { onConflict: 'store_id,product_id' },
                );
              if (storeInventoryError) throw storeInventoryError;
            }
          }

          await insertStorePoolSupplyLogs();

          // Notify all admins about the new order
          const { data: admins } = await supabase
            .from('profiles')
            .select('id')
            .in('role', ['admin', 'super_admin']);
          if (admins && admins.length > 0) {
            const notifs = admins.map((a: { id: string }) => ({
              user_id: a.id,
              type: 'new_order' as const,
              order_id: orderData.id,
              message: `新订单 #${orderData.id.slice(0, 8)} 来自 ${selectedStore?.name || user.store_name || user.email}`,
            }));
            await supabase.from('notifications').insert(notifs);
          }

          const refreshTasks: Array<Promise<void>> = [
            get().fetchOrders(),
            get().fetchProducts(),
            get().fetchNotifications(),
          ];
          if (storeId) {
            refreshTasks.push(get().fetchStoreInventory(storeId));
          }
          await Promise.all(refreshTasks);
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      modifyDistributionOrder: async (orderId, items) => {
        try {
          const { error } = await supabase.rpc('modify_distribution_order_atomic', {
            p_order_id: orderId,
            p_items: items,
          });
          if (error) throw error;

          await Promise.all([get().fetchOrders(), get().fetchProducts()]);
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      deleteOrder: async (orderId) => {
        try {
          const { error: deleteError } = await supabase.rpc('delete_order_with_inventory_restore_atomic', {
            p_order_id: orderId,
          });
          if (deleteError) throw deleteError;

          await Promise.all([get().fetchOrders(), get().fetchProducts()]);
          return { error: null };
        } catch (error) {
          const formattedError = formatSupabaseError(error);
          if (
            formattedError.message.includes('已确认的结算单不可删除')
            || formattedError.message.includes('已确认结算单不能删除')
          ) {
            return { error: new Error('已确认的结算单不可删除') };
          }
          return { error: formattedError };
        }
      },

      uploadProductImage: async (uri) => {
        try {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (!session?.user?.id) {
            throw new Error('登录状态已失效，请重新登录后再上传图片');
          }

          const fileName = `${session.user.id}/products/${Date.now()}.jpg`;
          const response = await fetch(uri);
          const imageBlob = await response.blob();

          const { error } = await supabase.storage
            .from('product-images')
            .upload(fileName, imageBlob, {
              contentType: 'image/jpeg',
            });

          if (error) throw error;

          const { data: urlData } = supabase.storage
            .from('product-images')
            .getPublicUrl(fileName);

          return { publicUrl: urlData?.publicUrl || null, error: null };
        } catch (error) {
          return { publicUrl: null, error: error as Error };
        }
      },
    }),
    {
      name: 'inventory-app-storage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        user: state.user,
        isOfflineMode: state.isOfflineMode,
        isDarkMode: state.isDarkMode,
      }),
    },
  ),
);
