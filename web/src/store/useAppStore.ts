import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { supabase, supabaseConfigError } from '../lib/supabase';
import { useFinanceStore } from './useFinanceStore';
import { applyOrdersDateFilters } from '../utils/fetchOrdersDateParams';
import { generateEAN13 } from '../utils/barcode';
import { calculateRetailOrderTotals, getRetailUnitPrice } from '../utils/orderPricing';
import { resolvePrice } from '../utils/priceResolver';
import type {
  City,
  ExternalChannel,
  FinancialTransaction,
  InventoryLog,
  Notification,
  Order,
  OrderKind,
  OrderItem,
  PurchaseOrder,
  RefundedOrderItem,
  ProductCreateInput,
  ProfileUpdateInput,
  ProductWithDetails,
  Profile,
  Store,
  StoreInventory,
  StoreProductPrice,
} from '../types';

interface ProfileRow {
  id: string;
  email: string;
  full_name?: string;
  avatar_url?: string | null;
  role: Profile['role'];
  city_id?: string | null;
  cities?: { name: string } | null;
  store_name?: string | null;
  created_at: string;
  updated_at: string;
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
  barcode?: string | null;
  image_url?: string | null;
  city_id: string;
  sku?: string | null;
  category?: string | null;
  series_id?: string | null;
  product_series?: { name?: string | null } | null;
  created_at: string;
  updated_at: string;
  cities?: { name: string } | null;
  inventory?: { quantity?: number | null; min_quantity?: number | null } | null;
}

interface OrderItemRow {
  id: string;
  order_id: string;
  product_id: string;
  quantity: number;
  retail_price?: number | string | null;
  discount_price?: number | string | null;
  is_sample?: boolean | null;
  product?: {
    name?: string;
    cost?: number | string | null;
    one_time_cost?: number | string | null;
    cities?: { name: string } | null;
  } | null;
  products?: {
    name?: string;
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
  status: Order['status'];
  order_kind?: Order['order_kind'] | null;
  external_channel?: Order['external_channel'] | null;
  external_order_no?: string | null;
  total_retail_amount?: number | string | null;
  total_discount_amount?: number | string | null;
  payment_amount?: number | string | null;
  payment_status?: string | null;
  payment_method?: string | null;
  payment_transaction_id?: string | null;
  payment_paid_at?: string | null;
  payment_note?: string | null;
  confirmed_at?: string | null;
  product_id?: string | null;
  quantity?: number | string | null;
  unit_price?: number | string | null;
  total_amount?: number | string | null;
  order_date?: string | null;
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

interface InventoryLogRow {
  id: string;
  product_id: string;
  operator_id: string;
  action: InventoryLog['action'];
  delta_quantity: number;
  before_quantity: number;
  after_quantity: number;
  store_id?: string | null;
  stores?: { name?: string } | null;
  note?: string | null;
  created_at: string;
  products?: { name?: string } | null;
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
  settlement_day?: number | string | null;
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

interface CartCreateItem {
  productId: string;
  quantity: number;
  isSample?: boolean;
}

interface CashierCreateItem {
  productId: string;
  quantity: number;
}

interface RetailOrderDraftItem {
  product_id: string;
  product_name: string;
  quantity: number;
  retail_price: number;
  discount_price: number;
}

interface RetailOrderDraft {
  amount: number;
  original_amount: number;
  created_at: string;
  items: RetailOrderDraftItem[];
}

interface PurchaseOrderCreateItem {
  store_id: string;
  city_id: string;
  supplier_id?: string | null;
  products: Array<{
    productId: string;
    quantity: number;
    lineTotal?: number;
  }>;
}

interface SlowMovingAlertNotificationInput {
  scopeLabel: string;
  slowMovingRatio: number;
  slowMovingCost: number;
  totalInventoryCost: number;
}

interface RpcErrorLike {
  code?: string;
  message?: string;
}

interface DetailedErrorLike {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
}

const requiredSchemaVersion = '4.3.0';
const sessionActivationGraceMs = 20000;
const sessionRetryDelayMs = 600;
const sessionRetryTimes = 2;
const unpaidRetailAutoDeleteMs = 10 * 60 * 1000;
const paidRetailStatuses = new Set(['paid', 'partial_refunded', 'partial_refund_pending', 'refunded', 'refund_pending']);
const unpaidRetailStatuses = new Set(['', 'pending', 'unpaid', 'failed', 'timeout', 'closed', 'cancelled']);

let sessionGraceUntil = 0;
let cachedActiveYunChuangStoreId: string | null = null;

const pickActiveYunChuangStore = (stores: Store[]): Store | null => {
  if (cachedActiveYunChuangStoreId) {
    const cachedMatch = stores.find(
      (store) => store.id === cachedActiveYunChuangStoreId && store.name === '云窗' && store.status === 'active',
    );
    if (cachedMatch) {
      return cachedMatch;
    }
  }

  const resolvedStore = stores.find((store) => store.name === '云窗' && store.status === 'active') || null;
  cachedActiveYunChuangStoreId = resolvedStore?.id ?? null;
  return resolvedStore;
};

const createRequestId = (userId: string): string => {
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `batch-${userId}-${Date.now()}-${randomPart}`;
};

const shouldFallbackToLegacyFlow = (error: RpcErrorLike | null): boolean => {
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

  return message.includes('could not find the function public.create_batch_order_atomic')
    || message.includes('could not find the function public.create_retail_order_atomic')
    || message.includes('could not find the function public.create_settlement_order_atomic');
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

const parseSemver = (input: string): [number, number, number] | null => {
  const match = input.trim().match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
};

const isSchemaVersionAtLeast = (currentVersion: string, minVersion: string): boolean => {
  const current = parseSemver(currentVersion);
  const min = parseSemver(minVersion);
  if (!current || !min) return false;

  if (current[0] !== min[0]) return current[0] > min[0];
  if (current[1] !== min[1]) return current[1] > min[1];
  return current[2] >= min[2];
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

const normalizeDeleteOrderError = (error: unknown): Error => {
  const message = error instanceof Error
    ? error.message
    : typeof error === 'string'
      ? error
      : '删除订单失败';

  if (message.includes('已确认结算单不能删除') || message.includes('已确认结算单不可删除')) {
    return new Error('已确认的结算单不可删除');
  }

  return error instanceof Error ? error : new Error(message);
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

interface AppState {
  user: Profile | null;
  cities: City[];
  products: ProductWithDetails[];
  orders: Order[];
  purchaseOrders: PurchaseOrder[];
  stores: Store[];
  storeInventory: StoreInventory[];
  storeProductPrices: StoreProductPrice[];
  notifications: Notification[];
  inventoryLogs: InventoryLog[];
  isLoading: boolean;
  schemaVersion: string | null;
  schemaError: string | null;

  setLoading: (loading: boolean) => void;
  checkSchemaVersion: () => Promise<{ error: Error | null }>;
  ensureActiveSession: () => Promise<Error | null>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;

  fetchCities: () => Promise<void>;
  moveCityOrder: (cityId: string, direction: 'up' | 'down') => Promise<{ error: Error | null }>;
  fetchProducts: () => Promise<void>;
  fetchOrders: (startDate?: string, endDate?: string) => Promise<void>;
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
  fetchStores: () => Promise<void>;
  fetchStoreInventory: (storeId: string) => Promise<void>;
  fetchAllStoreInventory: () => Promise<void>;
  fetchStoreProductPrices: (storeId: string) => Promise<void>;
  fetchNotifications: () => Promise<void>;
  createSlowMovingAlertNotification: (payload: SlowMovingAlertNotificationInput) => Promise<{ error: Error | null }>;
  fetchInventoryLogs: (storeId?: string | null) => Promise<void>;
  subscribeInventoryRealtime: (storeId?: string | null) => void;
  unsubscribeInventoryRealtime: () => void;
  fetchOrderDetail: (orderId: string) => Promise<Order | null>;
  fetchAllData: () => Promise<void>;
  generateCityChannelReport: () => CityChannelReportRow[];
  generateProductDetailReport: () => ProductDetailReportRow[];
  generatePaymentReport: (transactions?: FinancialTransaction[]) => PaymentReportRow[];

  addStore: (store: StoreCreateInput) => Promise<{ error: Error | null }>;
  updateStore: (id: string, updates: StoreUpdateInput) => Promise<{ error: Error | null }>;
  deactivateStore: (id: string) => Promise<{ error: Error | null }>;
  deleteStore: (id: string) => Promise<{ error: Error | null }>;
  addProduct: (payload: ProductCreateInput) => Promise<{ error: Error | null }>;
  updateProduct: (productId: string, payload: ProductCreateInput) => Promise<{ error: Error | null }>;
  setStoreProductPrice: (storeId: string, productId: string, price: number) => Promise<{ error: Error | null }>;
  updateInventoryByProduct: (
    productId: string,
    nextQty: number,
    options?: { action?: InventoryLog['action']; note?: string },
  ) => Promise<{ error: Error | null }>;
  updateInventoryMinQuantityByProduct: (
    productId: string,
    minQuantity: number,
  ) => Promise<{ error: Error | null }>;
  updateStoreInventoryByProduct: (
    storeId: string,
    productId: string,
    nextQty: number,
  ) => Promise<{ error: Error | null }>;
  returnStoreInventoryToWarehouse: (
    storeId: string,
    items: Array<{ productId: string; quantity: number }>,
    orderDate?: string,
  ) => Promise<{ error: Error | null }>;
  inboundStockByBarcode: (barcode: string, quantity: number) => Promise<{ error: Error | null }>;
  createBatchOrders: (items: CartCreateItem[], storeId?: string | null, orderDate?: string) => Promise<{ error: Error | null }>;
  createPurchaseOrder: (items: PurchaseOrderCreateItem[]) => Promise<{ orderIds?: string[]; error: Error | null }>;
  confirmPurchaseDelivery: (orderId: string) => Promise<{ error: Error | null }>;
  createSettlementOrder: (
    storeId: string,
    items: CashierCreateItem[],
    orderDate?: string,
    settlementAmount?: number,
    settlementNote?: string,
  ) => Promise<{ orderId?: string; error: Error | null }>;
  editSettlementOrder: (
    orderId: string,
    items: CashierCreateItem[],
    settlementAmount?: number,
    settlementNote?: string,
  ) => Promise<{ error: Error | null }>;
  confirmSettlementOrder: (orderId: string) => Promise<{ error: Error | null }>;
  createExternalOrder: (
    items: CashierCreateItem[],
    channel: ExternalChannel,
    externalOrderNo: string,
    storeId?: string,
  ) => Promise<{ orderId?: string; error: Error | null }>;
  confirmExternalOrder: (orderId: string) => Promise<{ error: Error | null }>;
  createRetailOrders: (items: CashierCreateItem[]) => Promise<{ orderId?: string; draft?: RetailOrderDraft; error: Error | null }>;
  acceptOrder: (orderId: string) => Promise<{ error: Error | null }>;
  deleteOrder: (orderId: string) => Promise<{ error: Error | null }>;
  modifyDistributionOrder: (orderId: string, items: Array<{ order_item_id: string; new_quantity: number }>) => Promise<{ error: Error | null }>;
  updateOwnProfile: (payload: ProfileUpdateInput) => Promise<{ error: Error | null }>;
  updateOwnStoreName: (storeName: string) => Promise<{ error: Error | null }>;
  updateOwnAvatar: (avatarUrl: string) => Promise<{ error: Error | null }>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const orderSelect = `
  *,
  cities(name),
  profiles:distributor_id(email,store_name),
  stores(name),
  order_items(
    *,
    products(
      name,
      cost,
      one_time_cost,
      cities(name)
    )
  )
`;

const pickFirstRelation = <T>(value: T | T[] | null | undefined): T | null => {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
};

const mapProfile = (row: ProfileRow): Profile => ({
  id: row.id,
  email: row.email,
  full_name: row.full_name,
  avatar_url: row.avatar_url ?? undefined,
  role: row.email?.toLowerCase() === '2330605169@qq.com' ? 'super_admin' : row.role,
  city_id: row.city_id,
  city_name: row.cities?.name,
  store_name: row.store_name,
  created_at: row.created_at,
  updated_at: row.updated_at,
});

const mapProducts = (rows: ProductRow[]): ProductWithDetails[] => {
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    price: Number(row.price || 0),
    cost: Number(row.cost || 0),
    one_time_cost: Number(row.one_time_cost || 0),
    material_cost: Number(row.material_cost || 0),
    cumulative_cost_quantity: row.cumulative_cost_quantity !== undefined && row.cumulative_cost_quantity !== null
      ? Number(row.cumulative_cost_quantity)
      : null,
    cumulative_cost_amount: row.cumulative_cost_amount !== undefined && row.cumulative_cost_amount !== null
      ? Number(row.cumulative_cost_amount)
      : null,
    discount_price: Number(row.discount_price || row.price || 0),
    barcode: row.barcode ?? undefined,
    image_url: row.image_url ?? undefined,
    sku: row.sku ?? null,
    category: row.category ?? null,
    series_id: row.series_id ?? null,
    series_name: row.product_series?.name ?? undefined,
    city_id: row.city_id,
    created_at: row.created_at,
    updated_at: row.updated_at,
    city_name: row.cities?.name,
    quantity: row.inventory?.quantity !== undefined && row.inventory?.quantity !== null
      ? Number(row.inventory.quantity)
      : undefined,
    min_quantity: row.inventory?.min_quantity !== undefined && row.inventory?.min_quantity !== null
      ? Number(row.inventory.min_quantity)
      : undefined,
  }));
};

const mapStore = (row: StoreRow): Store => {
  const cityData = pickFirstRelation(row.cities);
  const distributorData = pickFirstRelation(row.profiles);

  return {
    id: row.id,
    name: row.name,
    city_id: row.city_id,
    city_name: cityData?.name,
    distributor_id: row.distributor_id ?? null,
    distributor_email: distributorData?.email ?? null,
    discount_rate: Number(row.discount_rate ?? 1),
    contact: row.contact ?? undefined,
    address: row.address ?? undefined,
    phone: row.phone ?? undefined,
    settlement_day: row.settlement_day !== null && row.settlement_day !== undefined
      ? Number(row.settlement_day)
      : null,
    cooperation_mode: row.cooperation_mode ?? null,
    contract_expiry_date: row.contract_expiry_date ?? null,
    grade: row.grade ?? null,
    contract_file_url: row.contract_file_url ?? null,
    invoice_title: row.invoice_title ?? null,
    tax_id: row.tax_id ?? null,
    bank_name: row.bank_name ?? null,
    bank_account: row.bank_account ?? null,
    invoice_phone: row.invoice_phone ?? null,
    invoice_address: row.invoice_address ?? null,
    status: row.status || 'active',
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
};

const mapStoreInventory = (row: StoreInventoryRow): StoreInventory => {
  const productData = pickFirstRelation(row.products);

  return {
    id: row.id,
    store_id: row.store_id,
    product_id: row.product_id,
    product_name: productData?.name,
    quantity: Number(row.quantity || 0),
    min_quantity: row.min_quantity === null || row.min_quantity === undefined
      ? undefined
      : Number(row.min_quantity),
    updated_at: row.updated_at,
  };
};

const mapStoreProductPrice = (row: StoreProductPriceRow): StoreProductPrice => ({
  id: row.id,
  store_id: row.store_id,
  product_id: row.product_id,
  override_price: Number(row.override_price || 0),
  created_at: row.created_at,
  updated_at: row.updated_at,
});

const applyRetailRefundProjection = (order: Order, refundedItems: RefundedOrderItem[] = []): Order => {
  if (order.order_kind !== 'retail') return order;

  const hasRefundEvidence = refundedItems.length > 0
    || order.items.some((item) => Number(item.quantity || 0) <= 0);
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
  product: { cost?: number | string | null; one_time_cost?: number | string | null } | null | undefined,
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

const mapOrder = (row: OrderRow): Order => {
  const itemsFromRelation: OrderItem[] = (row.order_items || []).map((item) => {
    const productInfo = pickFirstRelation(item.products) || item.product;
    const costs = requireProductCosts(productInfo, row.id, item.product_id);
    return {
    id: item.id,
    order_id: item.order_id,
    product_id: item.product_id,
    product_name: productInfo?.name,
    city_name: productInfo?.cities?.name,
    is_sample: Boolean(item.is_sample),
    quantity: Number(item.quantity || 0),
    retail_price: Number(item.retail_price || 0),
    discount_price: Number(item.discount_price || 0),
    unit_cost: costs.unitCost,
    one_time_cost: costs.oneTimeCost,
  };
  });

  const profileData = pickFirstRelation(row.profiles);
  const cityData = pickFirstRelation(row.cities);
  const storeData = pickFirstRelation(row.stores);

  const mappedOrder: Order = {
    id: row.id,
    distributor_id: row.distributor_id,
    distributor_email: profileData?.email,
    distributor_store: profileData?.store_name ?? undefined,
    store_id: row.store_id ?? null,
    store_name: storeData?.name ?? null,
    city_id: row.city_id ?? undefined,
    city_name: cityData?.name,
    supplier_id: row.supplier_id ?? null,
    status: row.status,
    order_kind: coalesceOrderKind(row.order_kind),
    external_channel: row.external_channel ?? null,
    external_order_no: row.external_order_no ?? null,
    total_retail_amount: Number(row.total_retail_amount || 0),
    total_discount_amount: Number(row.total_discount_amount || 0),
    payment_amount: row.payment_amount !== undefined && row.payment_amount !== null ? Number(row.payment_amount) : undefined,
    payment_status: row.payment_status ?? undefined,
    payment_method: row.payment_method ?? undefined,
    payment_transaction_id: row.payment_transaction_id ?? undefined,
    payment_paid_at: row.payment_paid_at ?? undefined,
    payment_note: row.payment_note ?? undefined,
    confirmed_at: row.confirmed_at ?? undefined,
    order_date: row.order_date ?? undefined,
    created_at: row.created_at,
    items: itemsFromRelation,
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
    order_date: row.order_date ?? undefined,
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

const mapInventoryLog = (row: InventoryLogRow): InventoryLog => ({
  id: row.id,
  product_id: row.product_id,
  product_name: row.products?.name,
  operator_id: row.operator_id,
  action: row.action,
  delta_quantity: Number(row.delta_quantity || 0),
  before_quantity: Number(row.before_quantity || 0),
  after_quantity: Number(row.after_quantity || 0),
  store_id: row.store_id ?? null,
  store_name: row.stores?.name ?? null,
  note: row.note ?? undefined,
  created_at: row.created_at,
});

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      user: null,
      cities: [],
      products: [],
      orders: [],
      purchaseOrders: [],
      stores: [],
      storeInventory: [],
      storeProductPrices: [],
      notifications: [],
      inventoryLogs: [],
      isLoading: false,
      schemaVersion: null,
      schemaError: null,

      setLoading: (isLoading) => set({ isLoading }),

      checkSchemaVersion: async () => {
        try {
          const { data, error } = await supabase.rpc('get_app_schema_version');
          if (error) {
            if (isMissingRpcFunction(error)) {
              const missingMessage = `数据库缺少版本门禁函数 get_app_schema_version，请执行迁移（>= ${requiredSchemaVersion}）`;
              set({ schemaError: missingMessage });
              return { error: new Error(missingMessage) };
            }

            const dbError = error as Error;
            set({ schemaError: dbError.message });
            return { error: dbError };
          }

          const currentVersion = String(data || '').trim();
          if (!isSchemaVersionAtLeast(currentVersion, requiredSchemaVersion)) {
            const versionError = `数据库版本过低（当前 ${currentVersion || 'unknown'}，要求 >= ${requiredSchemaVersion}）`;
            set({ schemaVersion: currentVersion || null, schemaError: versionError });
            return { error: new Error(versionError) };
          }

          set({ schemaVersion: currentVersion, schemaError: null });
          return { error: null };
        } catch (error) {
          const schemaError = error as Error;
          set({ schemaError: schemaError.message });
          return { error: schemaError };
        }
      },

      ensureActiveSession: async () => {
        if (Date.now() < sessionGraceUntil) {
          return null;
        }

        const checkOnce = async (): Promise<{ ok: boolean; error: Error | null }> => {
          const { data: checkResult, error: checkError } = await supabase.rpc('is_current_session_active');
          if (checkError) {
            if (isMissingRpcFunction(checkError)) {
              return { ok: true, error: null };
            }
            return { ok: false, error: checkError as Error };
          }
          return { ok: Boolean(checkResult), error: null };
        };

        const firstCheck = await checkOnce();
        if (firstCheck.error) return firstCheck.error;
        if (firstCheck.ok) return null;

        for (let attempt = 0; attempt < sessionRetryTimes; attempt += 1) {
          await new Promise((resolve) => {
            window.setTimeout(resolve, sessionRetryDelayMs);
          });
          const retryCheck = await checkOnce();
          if (retryCheck.error) return retryCheck.error;
          if (retryCheck.ok) return null;
        }

        if (Date.now() < sessionGraceUntil) {
          return null;
        }

        return new Error('账号已在其他设备登录，请重新登录');
      },

      signIn: async (email, password) => {
        set({ isLoading: true });
        try {
          if (supabaseConfigError) {
            throw new Error(supabaseConfigError);
          }

          const { data, error } = await supabase.auth.signInWithPassword({ email, password });
          if (error) throw error;

          if (data.user) {
            sessionGraceUntil = Date.now() + sessionActivationGraceMs;
            const { data: profile, error: profileError } = await supabase
              .from('profiles')
              .select('*, cities(name)')
              .eq('id', data.user.id)
              .single();
            if (profileError) throw profileError;
            set({ user: mapProfile(profile as ProfileRow) });

            const { error: activateError } = await supabase.rpc('activate_current_session');
            if (activateError && !isMissingRpcFunction(activateError)) {
              await get().signOut();
              throw activateError;
            }

            sessionGraceUntil = Date.now() + sessionActivationGraceMs;
          }

          return { error: null };
        } catch (error) {
          return { error: error as Error };
        } finally {
          set({ isLoading: false });
        }
      },

      signOut: async () => {
        try {
          await supabase.auth.signOut();
        } finally {
          get().unsubscribeInventoryRealtime();
          sessionGraceUntil = 0;
          set({
            user: null,
            cities: [],
            products: [],
            orders: [],
            purchaseOrders: [],
            stores: [],
            storeInventory: [],
            storeProductPrices: [],
            notifications: [],
            inventoryLogs: [],
            schemaVersion: null,
            schemaError: null,
          });
        }
      },

      fetchCities: async () => {
        const { data, error } = await supabase
          .from('cities')
          .select('*')
          .order('sort_index', { ascending: true })
          .order('name', { ascending: true });
        if (!error && data) set({ cities: data as City[] });
      },

      moveCityOrder: async (cityId, direction) => {
        try {
          const { user, cities } = get();
          if (!user) throw new Error('未登录');
          if (!(user.role === 'admin' || user.role === 'super_admin')) throw new Error('仅管理员可调整城市排序');

          const currentIndex = cities.findIndex((city) => city.id === cityId);
          if (currentIndex < 0) throw new Error('城市不存在');
          const atBoundary = direction === 'up' ? currentIndex === 0 : currentIndex === cities.length - 1;
          if (atBoundary) {
            return { error: null };
          }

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
          .select('*, cities(name), inventory(quantity, min_quantity), product_series(name)')
          .order('name');
        if (error || !data) return;

        const all = mapProducts(data as ProductRow[]);
        set({
          products: user.role === 'distributor'
            ? all.filter((p) => p.city_id === user.city_id)
            : all,
        });
      },

      fetchOrders: async (startDate?: string, endDate?: string) => {
        const { user } = get();
        if (!user) return;

        const currentFetchToken = ++ordersFetchToken;
        const ordersPageSize = 300;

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
          .filter((order) => (user.role === 'distributor' ? order.distributor_id === user.id : true));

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
          const normalizedOrderDate = orderDate?.trim() ? orderDate : null;
          const orderIds: string[] = [];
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
              if (!product.productId || !Number.isFinite(quantity) || quantity <= 0) {
                throw new Error('进货商品参数无效');
              }
              if (lineTotal !== null && (!Number.isFinite(lineTotal) || lineTotal < 0)) {
                throw new Error('进货商品总价参数无效');
              }
              return {
                product_id: product.productId,
                quantity,
                line_total: lineTotal,
              };
            });

            const { data: purchaseOrderId, error } = await supabase.rpc('create_purchase_order_v2', {
              p_user_id: user.id,
              p_store_id: group.store_id,
              p_city_id: group.city_id,
              p_items: payload,
              p_supplier_id: group.supplier_id ?? null,
              p_order_date: normalizedOrderDate,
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

          await Promise.all([
            get().fetchPurchaseOrders(),
            get().fetchProducts(),
            get().fetchAllStoreInventory(),
            useFinanceStore.getState().fetchTransactions(),
            useFinanceStore.getState().fetchBalance(),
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
              store_id,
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
        cachedActiveYunChuangStoreId = pickActiveYunChuangStore(sorted)?.id ?? null;
        set({ stores: sorted });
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

      fetchNotifications: async () => {
        const { user } = get();
        if (!user) return;
        const { data, error } = await supabase
          .from('notifications')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(50);
        if (!error && data) set({ notifications: data as Notification[] });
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
          return { error: error instanceof Error ? error : new Error('滞销告警通知创建失败') };
        }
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
          .limit(200);

        if (storeId) {
          query = query.eq('store_id', storeId);
        } else {
          query = query.is('store_id', null);
        }

        const { data, error } = await query;

        if (!error && data) {
          set({ inventoryLogs: (data as InventoryLogRow[]).map(mapInventoryLog) });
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
          .channel(`web-inventory-realtime-${user.id}-${nextStoreId || 'main'}`)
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

      fetchOrderDetail: async (orderId) => {
        const wechatOutTradeNo = orderId.replace(/-/g, '');

        const [ordersResult, paymentEventsResult, orderItemsResult] = await Promise.all([
          supabase
            .from('orders')
            .select('id, distributor_id, store_id, city_id, status, order_kind, total_retail_amount, total_discount_amount, payment_amount, payment_status, payment_method, payment_transaction_id, payment_paid_at, payment_note, confirmed_at, order_date, created_at, profiles:distributor_id(email,store_name), stores(name), cities(name), product_id, quantity, unit_price, total_amount')
            .eq('id', orderId)
            .maybeSingle(),
          supabase
            .from('payment_events')
            .select('created_at,payload,status,out_trade_no,event_type,processed')
            .eq('event_type', 'refund')
            .eq('processed', true)
            .in('out_trade_no', [orderId, wechatOutTradeNo])
            .order('created_at', { ascending: false })
            .limit(50),
          supabase
            .from('order_items')
            .select('id, order_id, product_id, quantity, retail_price, discount_price, is_sample, products(name, cost, one_time_cost, cities(name))')
            .eq('order_id', orderId)
            .order('id', { ascending: true }),
        ]);

        const { data: orderRow, error: orderError } = ordersResult;
        if (orderError || !orderRow) return null;

        const base = mapOrder(orderRow as OrderRow);
        const row = orderRow as OrderRow;
        const { data: refundEvents } = paymentEventsResult;

        const refundedItemsFromEvents: RefundedOrderItem[] = (refundEvents || [])
          .flatMap((event: {
            created_at?: string;
            payload?: {
              refundedItems?: Array<{
                order_item_id?: string;
                product_id?: string;
                product_name?: string;
                quantity?: number | string;
                retail_price?: number | string;
                discount_price?: number | string;
              }>;
            } | null;
          }) => {
            const items = Array.isArray(event?.payload?.refundedItems) ? event.payload.refundedItems : [];
            return items.map((item) => ({
              order_item_id: String(item.order_item_id || ''),
              product_id: String(item.product_id || ''),
              product_name: item.product_name ? String(item.product_name) : undefined,
              quantity: Number(item.quantity || 0),
              retail_price: Number(item.retail_price || 0),
              discount_price: Number(item.discount_price || 0),
              refunded_at: event.created_at,
            }));
          })
          .filter((item) => item.order_item_id && item.product_id && item.quantity > 0);

        const { data: itemRows, error: itemError } = orderItemsResult;

        if (!itemError && itemRows && itemRows.length > 0) {
          const normalizedItemRows = itemRows as unknown as OrderItemRow[];
          const productMap = new Map<string, { name?: string; city?: string; cost?: number; one_time_cost?: number }>();
          get().products.forEach((product) => {
            productMap.set(product.id, {
              name: product.name,
              city: product.city_name,
              cost: Number(product.cost || 0),
              one_time_cost: Number(product.one_time_cost || 0),
            });
          });

          const items: OrderItem[] = normalizedItemRows.map((item) => {
            const relationProduct = pickFirstRelation(item.products) || item.product;
            const product = productMap.get(item.product_id);
            const costSource = relationProduct || (product ? {
              cost: product.cost,
              one_time_cost: product.one_time_cost,
            } : null);
            const costs = requireProductCosts(costSource, orderId, item.product_id);
            return {
              id: item.id,
              order_id: item.order_id,
              product_id: item.product_id,
              product_name: relationProduct?.name || product?.name,
              city_name: relationProduct?.cities?.name || product?.city || base.city_name,
              quantity: Number(item.quantity || 0),
              is_sample: Boolean(item.is_sample),
              retail_price: Number(item.retail_price || 0),
              discount_price: Number(item.discount_price || 0),
              unit_cost: costs.unitCost,
              one_time_cost: costs.oneTimeCost,
            };
          });

          const legacyQty = Number(row.quantity || 0);
          const legacyProductId = row.product_id || '';
          if (legacyProductId && legacyQty > 0) {
            const legacyRetail = Number(row.unit_price || 0);
            const legacyDiscountTotal = Number(
              row.total_amount || row.total_discount_amount || legacyRetail * legacyQty || 0,
            );
            const legacyDiscount = legacyQty > 0 ? legacyDiscountTotal / legacyQty : legacyRetail;

            const hasSameLegacyItem = items.some((item) => (
              item.product_id === legacyProductId
              && item.quantity === legacyQty
              && Math.abs(item.discount_price - legacyDiscount) < 0.01
            ));

            const detailDiscountSum = items.reduce(
              (sum, item) => sum + Number(item.discount_price || 0) * Number(item.quantity || 0),
              0,
            );
            const orderDiscountTotal = Number(row.total_discount_amount || row.total_amount || detailDiscountSum || 0);
            const discountMismatch = Math.abs(detailDiscountSum - orderDiscountTotal) > 0.01;

            if (!hasSameLegacyItem && discountMismatch && row.order_kind !== 'return') {
              const legacyProduct = productMap.get(legacyProductId);
              const legacyCosts = requireProductCosts(legacyProduct ? {
                cost: legacyProduct.cost,
                one_time_cost: legacyProduct.one_time_cost,
              } : null, orderId, legacyProductId);
              items.unshift({
                id: `legacy-${orderId}`,
                order_id: orderId,
                product_id: legacyProductId,
                product_name: legacyProduct?.name,
                city_name: legacyProduct?.city || base.city_name,
                quantity: legacyQty,
                retail_price: legacyRetail,
                discount_price: legacyDiscount,
                unit_cost: legacyCosts.unitCost,
                one_time_cost: legacyCosts.oneTimeCost,
              });
            }
          }

          return applyRetailRefundProjection({
            ...base,
            items,
            refunded_items: refundedItemsFromEvents,
          }, refundedItemsFromEvents);
        }

        if (row.product_id && Number(row.quantity || 0) > 0) {
          const { data: legacyProduct } = await supabase
            .from('products')
            .select('name, cost, one_time_cost')
            .eq('id', row.product_id)
            .maybeSingle();
          const legacyCosts = requireProductCosts(legacyProduct, orderId, row.product_id);

          const qty = Number(row.quantity || 0);
          const retailPrice = Number(row.unit_price || 0);
          const discountTotal = Number(row.total_discount_amount || row.total_amount || retailPrice * qty || 0);
          const discountPrice = qty > 0 ? discountTotal / qty : retailPrice;

          return applyRetailRefundProjection({
            ...base,
            items: [
              {
                id: `legacy-${orderId}`,
                order_id: orderId,
                product_id: row.product_id,
                product_name: legacyProduct?.name,
                city_name: base.city_name,
                quantity: qty,
                retail_price: retailPrice,
                discount_price: discountPrice,
                unit_cost: legacyCosts.unitCost,
                one_time_cost: legacyCosts.oneTimeCost,
              },
            ],
            refunded_items: refundedItemsFromEvents,
          }, refundedItemsFromEvents);
        }

        return applyRetailRefundProjection({
          ...base,
          items: [],
          refunded_items: refundedItemsFromEvents,
        }, refundedItemsFromEvents);
      },

      fetchAllData: async () => {
        set({ isLoading: true });
        const sessionError = await get().ensureActiveSession();
        if (sessionError) {
          set({ isLoading: false });
          return;
        }

        const { error: schemaCheckError } = await get().checkSchemaVersion();
        if (schemaCheckError) {
          set({ isLoading: false });
          return;
        }

        await Promise.all([
          get().fetchCities(),
          get().fetchProducts(),
          get().fetchOrders(),
          get().fetchStores(),
          get().fetchNotifications(),
          get().fetchInventoryLogs(),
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

      addProduct: async (payload) => {
        try {
          const cumulativeCostQuantity = payload.cumulative_cost_quantity === undefined || payload.cumulative_cost_quantity === null
            ? 0
            : Number(payload.cumulative_cost_quantity);
          const cumulativeCostAmount = payload.cumulative_cost_amount === undefined || payload.cumulative_cost_amount === null
            ? 0
            : Number(payload.cumulative_cost_amount);
          const { data: createdProduct, error: insertError } = await supabase.from('products').insert({
            name: payload.name,
            price: Number(payload.price),
            cost: Number(payload.cost) || null,
            one_time_cost: Number(payload.one_time_cost || 0),
            material_cost: Number(payload.material_cost || 0),
            cumulative_cost_quantity: Number.isNaN(Number(cumulativeCostQuantity)) ? 0 : cumulativeCostQuantity,
            cumulative_cost_amount: Number.isNaN(Number(cumulativeCostAmount)) ? 0 : cumulativeCostAmount,
            discount_price: Number(payload.discount_price),
            city_id: payload.city_id,
            image_url: payload.image_url ?? null,
            sku: payload.sku?.trim() || null,
            category: payload.category?.trim() || null,
            series_id: payload.series_id ?? null,
          }).select('id').single();
          if (insertError) throw insertError;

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

          const { error: updateBarcodeError } = await supabase
            .from('products')
            .update({ barcode })
            .eq('id', createdProduct.id);
          if (updateBarcodeError) throw updateBarcodeError;

          await supabase.from('inventory').insert({
            product_id: createdProduct.id,
            quantity: 0,
            min_quantity: 10,
          });

          await get().fetchProducts();
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      updateProduct: async (productId, payload) => {
        try {
          const cumulativeCostQuantity = payload.cumulative_cost_quantity === undefined || payload.cumulative_cost_quantity === null
            ? null
            : Number(payload.cumulative_cost_quantity);
          const cumulativeCostAmount = payload.cumulative_cost_amount === undefined || payload.cumulative_cost_amount === null
            ? null
            : Number(payload.cumulative_cost_amount);
          const { error } = await supabase
            .from('products')
            .update({
              name: payload.name,
              price: Number(payload.price),
              cost: Number(payload.cost) || null,
              one_time_cost: Number(payload.one_time_cost || 0),
              material_cost: Number(payload.material_cost || 0),
              cumulative_cost_quantity: Number.isNaN(Number(cumulativeCostQuantity)) ? null : cumulativeCostQuantity,
              cumulative_cost_amount: Number.isNaN(Number(cumulativeCostAmount)) ? null : cumulativeCostAmount,
              discount_price: Number(payload.discount_price),
              city_id: payload.city_id,
              image_url: payload.image_url ?? null,
              sku: payload.sku?.trim() || null,
              category: payload.category?.trim() || null,
              series_id: payload.series_id ?? null,
              updated_at: new Date().toISOString(),
            })
            .eq('id', productId);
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

      updateInventoryByProduct: async (productId, nextQty, options) => {
        try {
          if (nextQty < 0) throw new Error('库存不能为负数');
          const { user, products } = get();
          if (!user) throw new Error('未登录');

          const currentProduct = products.find((item) => item.id === productId);
          const beforeQty = Number(currentProduct?.quantity || 0);

          const { data: existing } = await supabase
            .from('inventory')
            .select('id')
            .eq('product_id', productId)
            .maybeSingle();

          if (existing?.id) {
            const { error } = await supabase
              .from('inventory')
              .update({ quantity: nextQty, updated_at: new Date().toISOString() })
              .eq('product_id', productId);
            if (error) throw error;
          } else {
            const { error } = await supabase
              .from('inventory')
              .insert({ product_id: productId, quantity: nextQty, min_quantity: 10 });
            if (error) throw error;
          }

          const delta = nextQty - beforeQty;
          if (delta !== 0) {
            const { error: logError } = await supabase.from('inventory_logs').insert({
              product_id: productId,
              operator_id: user.id,
              action: options?.action || 'manual_adjust',
              delta_quantity: delta,
              before_quantity: beforeQty,
              after_quantity: nextQty,
              note: options?.note ?? null,
            });
            if (logError) throw logError;
          }

          await Promise.all([get().fetchProducts(), get().fetchInventoryLogs()]);
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      updateInventoryMinQuantityByProduct: async (productId, minQuantity) => {
        try {
          if (!Number.isFinite(minQuantity) || minQuantity < 0) throw new Error('告警阈值不能为负数');
          const { products } = get();
          const currentProduct = products.find((item) => item.id === productId);
          const currentQty = Number(currentProduct?.quantity || 0);

          const { data: existing } = await supabase
            .from('inventory')
            .select('id')
            .eq('product_id', productId)
            .maybeSingle();

          if (existing?.id) {
            const { error } = await supabase
              .from('inventory')
              .update({ min_quantity: minQuantity, updated_at: new Date().toISOString() })
              .eq('product_id', productId);
            if (error) throw error;
          } else {
            const { error } = await supabase
              .from('inventory')
              .insert({ product_id: productId, quantity: currentQty, min_quantity: minQuantity });
            if (error) throw error;
          }

          await get().fetchProducts();
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      updateStoreInventoryByProduct: async (storeId, productId, nextQty) => {
        try {
          const { user, storeInventory } = get();
          if (!user) throw new Error('未登录');
          if (user.role !== 'super_admin') throw new Error('仅超级管理员可调整店铺池库存');
          if (!storeId) throw new Error('店铺不能为空');
          if (nextQty < 0) throw new Error('库存不能为负数');

          const beforeQty = Number(
            storeInventory.find((item) => item.store_id === storeId && item.product_id === productId)?.quantity || 0,
          );

          const currentItem = storeInventory.find((item) => item.store_id === storeId && item.product_id === productId);
          if (currentItem?.id) {
            const { error } = await supabase
              .from('store_inventory')
              .update({ quantity: nextQty, updated_at: new Date().toISOString() })
              .eq('id', currentItem.id);
            if (error) throw error;
          } else {
            const { error } = await supabase
              .from('store_inventory')
              .insert({ store_id: storeId, product_id: productId, quantity: nextQty });
            if (error) throw error;
          }

          const delta = nextQty - beforeQty;
          if (delta !== 0) {
            const { error: logError } = await supabase.from('inventory_logs').insert({
              product_id: productId,
              operator_id: user.id,
              action: 'manual_adjust',
              delta_quantity: delta,
              before_quantity: beforeQty,
              after_quantity: nextQty,
              note: '店铺池库存调整',
            });
            if (logError) throw logError;
          }

          await Promise.all([get().fetchStoreInventory(storeId), get().fetchInventoryLogs()]);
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
            const details = String((orderInsert.error as { details?: string }).details || '').toLowerCase();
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

          await Promise.all([get().fetchProducts(), get().fetchStoreInventory(storeId), get().fetchInventoryLogs(), get().fetchOrders()]);
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      inboundStockByBarcode: async (barcode, quantity) => {
        try {
          const normalized = barcode.trim();
          if (!normalized) throw new Error('条码不能为空');
          if (quantity <= 0) throw new Error('入库数量必须大于 0');

          const product = get().products.find((p) => p.barcode === normalized);
          if (!product) throw new Error('未找到对应条码商品');

          const currentQty = Number(product.quantity || 0);
          const result = await get().updateInventoryByProduct(product.id, currentQty + quantity, {
            action: 'inbound',
            note: '条码入库',
          });
          if (result.error) throw result.error;
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      createBatchOrders: async (items, storeId = null, orderDate) => {
        const { user, products, stores, storeProductPrices } = get();
        if (!user) return { error: new Error('未登录') };
        if (items.length === 0) return { error: new Error('购物车为空') };
        const shouldAutoAccept = user.role === 'admin';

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
              const product = products.find((p) => p.id === item.productId);
              return product && product.city_id !== distributorOrderCityId;
            });
            if (outOfCity) return { error: new Error('分销商只能下所属城市商品') };
          }

          let totalRetail = 0;
          let totalDiscount = 0;
          let totalQuantity = 0;
          let orderCityId: string | undefined = selectedStore?.city_id;
          const storePoolDeltaByProduct = new Map<string, number>();

          const orderItemsPayload = items.map((item) => {
            const product = products.find((p) => p.id === item.productId);
            if (!product) throw new Error('商品不存在');
            const isSample = Boolean(item.isSample);
            if (item.quantity <= 0) throw new Error(`${product.name} 数量必须大于0`);
            if (user.role === 'distributor' && !isSample && item.quantity < 30) {
              throw new Error(`${product.name} 分销订单非样品数量必须大于等于30`);
            }

            const available = Number(product.quantity || 0);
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
            totalQuantity += item.quantity;
            orderCityId = product.city_id;

            return {
              product_id: product.id,
              quantity: item.quantity,
              retail_price: isSample ? 0 : retailPrice,
              discount_price: isSample ? 0 : discountPrice,
              is_sample: isSample,
            };
          });

          const requestId = createRequestId(user.id);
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
          const { data: rpcOrderId, error: rpcError } = await supabase.rpc('create_batch_order_atomic', {
            p_items: orderItemsPayload,
            p_request_id: requestId,
            p_store_id: storeId,
            p_order_date: normalizedOrderDate,
          });

          if (!rpcError) {
            if (shouldAutoAccept && rpcOrderId) {
              const { error: acceptError } = await supabase
                .from('orders')
                .update({ status: 'accepted' })
                .eq('id', String(rpcOrderId));
              if (acceptError) throw acceptError;
            }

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

          if (!shouldFallbackToLegacyFlow(rpcError as RpcErrorLike)) {
            throw rpcError;
          }

          const baseOrderPayload = {
            distributor_id: user.id,
            city_id: selectedStore?.city_id ?? user.city_id ?? orderCityId,
            store_id: storeId,
            total_retail_amount: totalRetail,
            total_discount_amount: totalDiscount,
            quantity: totalQuantity,
            order_kind: 'distribution' as const,
            order_date: normalizedOrderDate,
            ...(shouldAutoAccept ? { status: 'accepted' as const } : {}),
          };

          let orderInsert = await supabase
            .from('orders')
            .insert(baseOrderPayload)
            .select('id')
            .single();

          if (orderInsert.error && orderItemsPayload.length > 0) {
            const message = String(orderInsert.error.message || '').toLowerCase();
            const details = String((orderInsert.error as { details?: string }).details || '').toLowerCase();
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
                const retryDetails = String((orderInsert.error as { details?: string }).details || '').toLowerCase();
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

          const { error: itemError } = await supabase
            .from('order_items')
            .insert(orderItemsPayload.map((item) => ({ ...item, order_id: orderData.id })));
          if (itemError) throw itemError;

          for (const item of items) {
            const product = products.find((p) => p.id === item.productId);
            if (!product) continue;

            const beforeQty = Number(product.quantity || 0);
            const nextQty = Number(product.quantity || 0) - item.quantity;
            const { error: inventoryError } = await supabase
              .from('inventory')
              .update({ quantity: nextQty, updated_at: new Date().toISOString() })
              .eq('product_id', product.id);
            if (inventoryError) throw inventoryError;

            const { error: logError } = await supabase
              .from('inventory_logs')
              .insert({
                product_id: product.id,
                operator_id: user.id,
                action: 'manual_adjust',
                delta_quantity: -item.quantity,
                before_quantity: beforeQty,
                after_quantity: nextQty,
                note: '供货建单扣减',
              });
            if (logError) throw logError;
          }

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

          const { data: admins } = await supabase.from('profiles').select('id').in('role', ['admin', 'super_admin']);
          if (admins && admins.length > 0) {
            const notifications = admins.map((admin: { id: string }) => ({
              user_id: admin.id,
              type: 'new_order' as const,
              order_id: orderData.id,
              message: `新订单 #${orderData.id.slice(0, 8)} 来自 ${selectedStore?.name || user.store_name || user.email}`,
            }));
            await supabase.from('notifications').insert(notifications);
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

      createPurchaseOrder: async (items) => {
        // @deprecated Legacy V1 purchase RPC. Kept for backward compatibility during V2 rollout.
        const { user, products, stores } = get();
        if (!user) return { error: new Error('未登录') };
        if (!(user.role === 'admin' || user.role === 'super_admin')) return { error: new Error('当前角色无进货建单权限') };
        if (!Array.isArray(items) || items.length === 0) return { error: new Error('进货单不能为空') };

        try {
          const orderIds: string[] = [];

          for (const group of items) {
            const selectedStore = stores.find((store) => store.id === group.store_id) || null;
            if (!selectedStore) throw new Error('店铺不存在或未加载');
            if (selectedStore.status !== 'active') throw new Error('店铺已停用');
            if (selectedStore.city_id !== group.city_id) throw new Error('店铺不属于所选城市');
            if (!Array.isArray(group.products) || group.products.length === 0) throw new Error(`${selectedStore.name} 进货商品不能为空`);

            const aggregated = group.products.reduce<Map<string, number>>((acc, item) => {
              const quantity = Number(item.quantity);
              if (!item.productId || !Number.isFinite(quantity) || quantity <= 0) {
                throw new Error('进货商品参数无效');
              }
              acc.set(item.productId, (acc.get(item.productId) || 0) + quantity);
              return acc;
            }, new Map());

            const payload = Array.from(aggregated.entries()).map(([productId, quantity]) => {
              const product = products.find((entry) => entry.id === productId);
              if (!product) throw new Error('商品不存在');
              if (product.city_id !== group.city_id) throw new Error('只能进货所选城市商品');
              return {
                product_id: product.id,
                quantity,
              };
            });

            const { data: orderId, error } = await supabase.rpc('create_purchase_order_atomic', {
              p_user_id: user.id,
              p_store_id: group.store_id,
              p_city_id: group.city_id,
              p_items: payload,
              p_supplier_id: group.supplier_id ?? null,
            });
            if (error) throw error;
            if (orderId) orderIds.push(String(orderId));
          }

          await get().fetchOrders();
          return { orderIds, error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      confirmPurchaseDelivery: async (orderId) => {
        // @deprecated Legacy V1 purchase delivery confirmation. Kept for backward compatibility during V2 rollout.
        try {
          const { user, orders } = get();
          if (!user) throw new Error('未登录');
          if (!(user.role === 'admin' || user.role === 'super_admin')) throw new Error('当前角色无确认进货权限');

          const targetOrder = orders.find((order) => order.id === orderId) || null;
          const { error } = await supabase.rpc('confirm_purchase_delivery_atomic', {
            p_order_id: orderId,
            p_confirmed_by: user.id,
          });
          if (error) throw error;

          const financeStore = useFinanceStore.getState();
          const refreshTasks: Array<Promise<void>> = [
            get().fetchOrders(),
            get().fetchProducts(),
            financeStore.fetchTransactions(),
            financeStore.fetchBalance(),
          ];
          if (targetOrder?.store_id) {
            refreshTasks.push(get().fetchStoreInventory(targetOrder.store_id));
          }
          await Promise.all(refreshTasks);
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      createSettlementOrder: async (storeId, items, orderDate, settlementAmount, settlementNote) => {
        const { user, products, stores, storeProductPrices } = get();
        if (!user) return { error: new Error('未登录') };
        if (!(user.role === 'admin' || user.role === 'super_admin' || user.role === 'finance')) return { error: new Error('当前角色无结算建单权限') };
        if (!storeId) return { error: new Error('请选择店铺') };
        if (!Array.isArray(items) || items.length === 0) return { error: new Error('购物车为空') };

        const payload = items.map((item) => ({
          product_id: item.productId,
          quantity: Number(item.quantity),
        }));

        const invalidItem = payload.find((item) => !item.product_id || !Number.isFinite(item.quantity) || item.quantity <= 0);
        if (invalidItem) return { error: new Error('订单商品参数无效') };

        const requestId = createRequestId(user.id);
        const normalizedOrderDate = orderDate?.trim() ? orderDate : null;
        const normalizedSettlementNote = settlementNote?.trim() ? settlementNote.trim() : null;
        const normalizedSettlementAmount = settlementAmount == null ? null : Number(settlementAmount);
        if (normalizedSettlementAmount != null && (!Number.isFinite(normalizedSettlementAmount) || normalizedSettlementAmount <= 0)) {
          return { error: new Error('结算金额必须大于0') };
        }
        const fallbackOrderDate = normalizedOrderDate || new Date().toISOString().slice(0, 10);
        try {
          const { data: orderId, error: rpcError } = await supabase.rpc('create_settlement_order_atomic', {
            p_items: payload,
            p_store_id: storeId,
            p_request_id: requestId,
            p_order_date: normalizedOrderDate,
          });
          if (!rpcError) {
            if (orderId) {
              const { error: metadataError } = await supabase.rpc('set_settlement_payment_meta_atomic', {
                p_order_id: orderId,
                p_total_amount: normalizedSettlementAmount,
                p_payment_note: normalizedSettlementNote,
              });
              if (metadataError) throw metadataError;
            }
            await Promise.all([get().fetchOrders(), get().fetchProducts(), get().fetchStoreInventory(storeId)]);
            return { orderId: orderId ? String(orderId) : undefined, error: null };
          }

          if (!shouldFallbackToLegacyFlow(rpcError as RpcErrorLike)) {
            throw rpcError;
          }

          const selectedStore = stores.find((store) => store.id === storeId) || null;
          if (!selectedStore) throw new Error('店铺不存在或未加载');
          if (selectedStore.status === 'inactive') throw new Error('店铺已停用');

          let totalRetail = 0;
          let totalDiscount = 0;
          let totalQuantity = 0;

          const orderItemsPayload = items.map((item) => {
            const product = products.find((p) => p.id === item.productId);
            if (!product) throw new Error('商品不存在');

            const quantity = Number(item.quantity);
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
            total_retail_amount: totalRetail,
            total_discount_amount: normalizedSettlementAmount ?? totalDiscount,
            payment_amount: normalizedSettlementAmount ?? totalDiscount,
            payment_note: normalizedSettlementNote,
            quantity: totalQuantity,
            order_kind: 'settlement' as const,
            status: 'pending' as const,
            payment_status: 'pending' as const,
            order_date: fallbackOrderDate,
          };

          let orderInsert = await supabase
            .from('orders')
            .insert(baseOrderPayload)
            .select('id')
            .single();

          if (orderInsert.error && orderItemsPayload.length > 0) {
            const message = String(orderInsert.error.message || '').toLowerCase();
            const details = String((orderInsert.error as { details?: string }).details || '').toLowerCase();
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
                const retryDetails = String((orderInsert.error as { details?: string }).details || '').toLowerCase();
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
                    order_date: legacyOrderPayload.order_date,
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

          const { error: metadataError } = await supabase.rpc('set_settlement_payment_meta_atomic', {
            p_order_id: orderData.id,
            p_total_amount: normalizedSettlementAmount,
            p_payment_note: normalizedSettlementNote,
          });
          if (metadataError) throw metadataError;

          const { error: itemError } = await supabase
            .from('order_items')
            .insert(orderItemsPayload.map((item) => ({ ...item, order_id: orderData.id })));
          if (itemError) throw itemError;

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

          const fallbackLogPayload = Array.from(settlementByProduct.entries()).map(([productId, qty]) => {
            const beforeQty = existingQuantityMap.get(productId) || 0;
            const afterQty = Math.max(0, beforeQty - qty);
            return {
              product_id: productId,
              operator_id: user.id,
              action: 'settlement_create' as const,
              delta_quantity: -qty,
              before_quantity: beforeQty,
              after_quantity: afterQty,
              note: `结算建单扣减(前端回退)；order_id=${orderData.id}`,
              store_id: storeId,
            };
          });
          if (fallbackLogPayload.length > 0) {
            const { error: fallbackLogError } = await supabase
              .from('inventory_logs')
              .insert(fallbackLogPayload);
            if (fallbackLogError) throw fallbackLogError;
          }

          await Promise.all([get().fetchOrders(), get().fetchProducts(), get().fetchStoreInventory(storeId)]);
          return { orderId: orderData ? String(orderData.id) : undefined, error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      editSettlementOrder: async (orderId, items, settlementAmount, settlementNote) => {
        const { user } = get();
        if (!user) return { error: new Error('未登录') };
        if (!(user.role === 'admin' || user.role === 'super_admin' || user.role === 'finance')) {
          return { error: new Error('当前角色无结算改单权限') };
        }
        if (!Array.isArray(items) || items.length === 0) return { error: new Error('购物车为空') };

        const payload = items.map((item) => ({
          product_id: item.productId,
          quantity: Number(item.quantity),
        }));
        const invalidItem = payload.find((item) => !item.product_id || !Number.isFinite(item.quantity) || item.quantity <= 0);
        if (invalidItem) return { error: new Error('订单商品参数无效') };

        const normalizedSettlementNote = settlementNote?.trim() ? settlementNote.trim() : null;
        const normalizedSettlementAmount = settlementAmount == null ? null : Number(settlementAmount);
        if (normalizedSettlementAmount != null && (!Number.isFinite(normalizedSettlementAmount) || normalizedSettlementAmount <= 0)) {
          return { error: new Error('结算金额必须大于0') };
        }

        try {
          const { orders } = get();
          const targetOrder = orders.find((order) => order.id === orderId) || null;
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
          if (targetOrder?.store_id) {
            refreshTasks.push(get().fetchStoreInventory(targetOrder.store_id));
          }
          await Promise.all(refreshTasks);
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      confirmSettlementOrder: async (orderId) => {
        const { user } = get();
        if (!user) return { error: new Error('未登录') };
        if (!(user.role === 'admin' || user.role === 'super_admin')) {
          return { error: new Error('当前角色无结算确认权限') };
        }

        try {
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
          return { error: error as Error };
        }
      },

      createExternalOrder: async (items, channel, externalOrderNo, storeId) => {
        const { user, stores, products } = get();
        if (!user) return { error: new Error('未登录') };
        if (!Array.isArray(items) || items.length === 0) return { error: new Error('购物车为空') };

        const normalizedExternalOrderNo = externalOrderNo.trim();
        if (!normalizedExternalOrderNo) return { error: new Error('外部订单号不能为空') };

        const payload = items.map((item) => ({
          product_id: item.productId,
          quantity: Number(item.quantity),
        }));

        const invalidItem = payload.find((item) => !item.product_id || !Number.isFinite(item.quantity) || item.quantity <= 0);
        if (invalidItem) return { error: new Error('订单商品参数无效') };

        const requestId = createRequestId(user.id);

        try {
          const { data: orderId, error } = await supabase.rpc('create_external_order_atomic', {
            p_items: payload,
            p_external_channel: channel,
            p_external_order_no: normalizedExternalOrderNo,
            p_store_id: storeId ?? null,
            p_request_id: requestId,
          });
          if (error) throw error;

          await get().fetchOrders();
          return { orderId: orderId ? String(orderId) : undefined, error: null };
        } catch (error) {
          if (!shouldFallbackToLegacyFlow(error as RpcErrorLike)) {
            return { error: error as Error };
          }

          try {
            let effectiveStoreId = storeId ?? null;
            if (!effectiveStoreId) {
              const yunChuangStore = pickActiveYunChuangStore(stores);
              if (!yunChuangStore) {
                throw new Error('默认外部渠道店铺不存在');
              }
              effectiveStoreId = yunChuangStore.id;
            }

            const selectedStore = stores.find((store) => store.id === effectiveStoreId) || null;
            if (!selectedStore) throw new Error('店铺不存在或未加载');
            if (selectedStore.status !== 'active') throw new Error('店铺已停用');

            const orderItemsPayload = items.map((item) => {
              const product = products.find((entry) => entry.id === item.productId) || null;
              if (!product) throw new Error('商品不存在');
              const quantity = Number(item.quantity);
              if (!Number.isFinite(quantity) || quantity <= 0) throw new Error('订单商品参数无效');
              if (product.city_id !== selectedStore.city_id) throw new Error('店铺只能销售所属城市商品');

              const retailPrice = Number(product.price || 0);
              const discountPrice = Number(product.discount_price || product.price || 0);

              return {
                product_id: product.id,
                quantity,
                retail_price: retailPrice,
                discount_price: discountPrice,
              };
            });

            const totalRetail = orderItemsPayload.reduce((sum, item) => sum + item.retail_price * item.quantity, 0);
            const totalDiscount = orderItemsPayload.reduce((sum, item) => sum + item.discount_price * item.quantity, 0);
            const totalQuantity = orderItemsPayload.reduce((sum, item) => sum + item.quantity, 0);

            const baseOrderPayload = {
              distributor_id: user.id,
              city_id: selectedStore.city_id,
              store_id: selectedStore.id,
              request_id: requestId,
              order_kind: 'external' as const,
              status: 'pending' as const,
              payment_status: 'unpaid' as const,
              external_channel: channel,
              external_order_no: normalizedExternalOrderNo,
              total_retail_amount: totalRetail,
              total_discount_amount: totalDiscount,
              quantity: totalQuantity,
            };

            let orderInsert = await supabase
              .from('orders')
              .insert(baseOrderPayload)
              .select('id')
              .single();

            if (orderInsert.error && orderItemsPayload.length > 0) {
              const message = String(orderInsert.error.message || '').toLowerCase();
              const details = String((orderInsert.error as { details?: string }).details || '').toLowerCase();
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
                  const retryDetails = String((orderInsert.error as { details?: string }).details || '').toLowerCase();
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

            const { error: itemError } = await supabase
              .from('order_items')
              .insert(orderItemsPayload.map((item) => ({ ...item, order_id: orderData.id })));
            if (itemError) throw itemError;

            await get().fetchOrders();
            return { orderId: orderData ? String(orderData.id) : undefined, error: null };
          } catch (fallbackError) {
            return { error: fallbackError as Error };
          }
        }
      },

      confirmExternalOrder: async (orderId) => {
        try {
          const { orders } = get();
          const targetOrder = orders.find((order) => order.id === orderId) || null;
          const { error } = await supabase.rpc('confirm_external_order_atomic', {
            p_order_id: orderId,
          });
          if (error) throw error;

          const refreshTasks: Array<Promise<void>> = [
            get().fetchOrders(),
            get().fetchProducts(),
          ];
          if (targetOrder?.store_id) {
            refreshTasks.push(get().fetchStoreInventory(targetOrder.store_id));
          }
          await Promise.all(refreshTasks);
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      createRetailOrders: async (items: CashierCreateItem[]) => {
        const { user, products } = get();
        if (!user) return { error: new Error('未登录') };
        if (items.length === 0) return { error: new Error('购物车为空') };
        if (!(user.role === 'admin' || user.role === 'super_admin' || user.role === 'inventory_manager')) {
          return { error: new Error('当前角色无收款建单权限') };
        }

        const stores = get().stores;
        const yunChuangStore = pickActiveYunChuangStore(stores);
        if (!yunChuangStore) {
          void get().fetchStores();
          return { error: new Error('未找到云窗店铺，请确认店铺数据已初始化') };
        }

        try {
          let orderCityId: string | undefined;
          const retailTotalLines: Array<{ product: ProductWithDetails; quantity: number }> = [];
          let totalQuantity = 0;

          const orderItemsPayload = items.map((item) => {
            const product = products.find((p) => p.id === item.productId);
            if (!product) throw new Error('商品不存在');
            if (item.quantity <= 0) throw new Error(`${product.name} 数量必须大于 0`);

            const available = Number(product.quantity || 0);
            if (available < item.quantity) throw new Error(`${product.name} 库存不足`);

            const retailPrice = getRetailUnitPrice(product);
            orderCityId = product.city_id;
            retailTotalLines.push({ product, quantity: item.quantity });
            totalQuantity += item.quantity;

            return {
              product_id: product.id,
              quantity: item.quantity,
              retail_price: retailPrice,
              discount_price: retailPrice,
            };
          });

          const retailTotals = calculateRetailOrderTotals(retailTotalLines);
          const createdAt = new Date().toISOString();
          const draft: RetailOrderDraft = {
            amount: retailTotals.totalDiscount,
            original_amount: retailTotals.totalRetail,
            created_at: createdAt,
            items: retailTotalLines.map(({ product, quantity }) => {
              const retailPrice = getRetailUnitPrice(product);
              return {
                product_id: product.id,
                product_name: product.name,
                quantity,
                retail_price: retailPrice,
                discount_price: retailPrice,
              };
            }),
          };

          const requestId = createRequestId(user.id);
          const retailRpcPayload = orderItemsPayload.map((item) => ({
            product_id: item.product_id,
            quantity: item.quantity,
            retail_price: item.retail_price,
          }));
          const { data: rpcOrderId, error: rpcError } = await supabase.rpc('create_retail_order_atomic', {
            p_items: retailRpcPayload,
            p_request_id: requestId,
            p_store_id: yunChuangStore.id,
          });

          if (!rpcError) {
            void Promise.all([get().fetchOrders(), get().fetchProducts(), get().fetchNotifications()]);
            return { orderId: rpcOrderId ? String(rpcOrderId) : undefined, draft, error: null };
          }

          if (!shouldFallbackToLegacyFlow(rpcError as RpcErrorLike)) {
            const message = String((rpcError as RpcErrorLike).message || '');
            if (message.includes('当前角色无收款建单权限')) {
              throw new Error('当前数据库函数未开放收款建单权限，请先执行最新迁移');
            }
            throw rpcError;
          }

          const baseOrderPayload = {
            distributor_id: user.id,
            city_id: user.city_id ?? orderCityId,
            store_id: yunChuangStore.id,
            total_retail_amount: retailTotals.totalRetail,
            total_discount_amount: retailTotals.totalDiscount,
            quantity: totalQuantity,
            order_kind: 'retail' as const,
            status: 'accepted' as const,
          };

          let orderInsert = await supabase
            .from('orders')
            .insert(baseOrderPayload)
            .select('id')
            .single();

          if (orderInsert.error && orderItemsPayload.length > 0) {
            const message = String(orderInsert.error.message || '').toLowerCase();
            const details = String((orderInsert.error as { details?: string }).details || '').toLowerCase();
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
                unit_price: primaryItem.retail_price,
                total_amount: retailTotals.totalDiscount,
              };

              orderInsert = await supabase
                .from('orders')
                .insert(legacyOrderPayload)
                .select('id')
                .single();

              if (orderInsert.error) {
                const retryMessage = String(orderInsert.error.message || '').toLowerCase();
                const retryDetails = String((orderInsert.error as { details?: string }).details || '').toLowerCase();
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
                      'total-amount': retailTotals.totalDiscount,
                    })
                    .select('id')
                    .single();
                }
              }
            }
          }

          const { data: orderData, error: orderError } = orderInsert;
          if (orderError) throw orderError;

          const { error: itemError } = await supabase
            .from('order_items')
            .insert(orderItemsPayload.map((item) => ({ ...item, order_id: orderData.id })));
          if (itemError) throw itemError;

          const inventoryDeltas = items.reduce((map, item) => {
            const current = map.get(item.productId) || 0;
            map.set(item.productId, current + item.quantity);
            return map;
          }, new Map<string, number>());

          await Promise.all(Array.from(inventoryDeltas.entries()).map(async ([productId, deltaQty]) => {
            const product = products.find((p) => p.id === productId);
            if (!product) return;
            const beforeQty = Number(product.quantity || 0);
            const nextQty = Number(product.quantity || 0) - deltaQty;
            const { error: inventoryError } = await supabase
              .from('inventory')
              .update({ quantity: nextQty, updated_at: new Date().toISOString() })
              .eq('product_id', product.id);
            if (inventoryError) throw inventoryError;

            const { error: logError } = await supabase
              .from('inventory_logs')
              .insert({
                product_id: product.id,
                operator_id: user.id,
                action: 'sell',
                delta_quantity: -deltaQty,
                before_quantity: beforeQty,
                after_quantity: nextQty,
                note: '零售售出',
              });
            if (logError) throw logError;
          }));

          void Promise.all([get().fetchOrders(), get().fetchProducts(), get().fetchNotifications()]);
          return { orderId: orderData.id, draft, error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      acceptOrder: async (orderId) => {
        try {
          const { error } = await supabase.from('orders').update({ status: 'accepted' }).eq('id', orderId);
          if (error) throw error;
          await Promise.all([get().fetchOrders(), get().fetchNotifications()]);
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
          const { user, orders } = get();
          const targetOrder = orders.find((order) => order.id === orderId) || null;
          const rollbackByProduct = targetOrder?.order_kind === 'settlement' && targetOrder.store_id
            ? targetOrder.items.reduce<Map<string, number>>((acc, item) => {
                const current = acc.get(item.product_id) || 0;
                acc.set(item.product_id, current + Number(item.quantity || 0));
                return acc;
              }, new Map<string, number>())
            : null;

          const { error } = await supabase.rpc('delete_order_with_inventory_restore_atomic', {
            p_order_id: orderId,
          });
          if (error) throw error;

          if (user && targetOrder?.store_id && rollbackByProduct && rollbackByProduct.size > 0) {
            const productIds = Array.from(rollbackByProduct.keys());
            const { data: restoredStoreInventory } = await supabase
              .from('store_inventory')
              .select('product_id, quantity')
              .eq('store_id', targetOrder.store_id)
              .in('product_id', productIds);

            const restoredQtyMap = new Map(
              (restoredStoreInventory || []).map((row) => [row.product_id as string, Number(row.quantity || 0)]),
            );

            const rollbackLogPayload = productIds.map((productId) => {
              const rollbackQty = rollbackByProduct.get(productId) || 0;
              const afterQty = restoredQtyMap.get(productId) || rollbackQty;
              const beforeQty = Math.max(0, afterQty - rollbackQty);
              return {
                product_id: productId,
                operator_id: user.id,
                action: 'settlement_edit' as const,
                delta_quantity: rollbackQty,
                before_quantity: beforeQty,
                after_quantity: afterQty,
                note: `结算删单回滚；order_id=${orderId}`,
                store_id: targetOrder.store_id,
              };
            });

            if (rollbackLogPayload.length > 0) {
              await supabase.from('inventory_logs').insert(rollbackLogPayload);
            }
          }

          await Promise.all([get().fetchOrders(), get().fetchProducts()]);
          return { error: null };
        } catch (error) {
          return { error: normalizeDeleteOrderError(error) };
        }
      },

      updateOwnProfile: async (payload) => {
        try {
          const { user } = get();
          if (!user) throw new Error('未登录');

          const updatePayload: Record<string, string> = {
            updated_at: new Date().toISOString(),
          };
          if (payload.full_name !== undefined) updatePayload.full_name = payload.full_name.trim();
          if (payload.store_name !== undefined) updatePayload.store_name = payload.store_name.trim();

          const { error } = await supabase.from('profiles').update(updatePayload).eq('id', user.id);
          if (error) throw error;

          set({
            user: {
              ...user,
              full_name: payload.full_name !== undefined ? payload.full_name.trim() : user.full_name,
              store_name: payload.store_name !== undefined ? payload.store_name.trim() : user.store_name,
              updated_at: updatePayload.updated_at,
            },
          });
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      updateOwnStoreName: async (storeName) => {
        return get().updateOwnProfile({ store_name: storeName });
      },

      updateOwnAvatar: async (avatarUrl) => {
        try {
          const { user } = get();
          if (!user) throw new Error('未登录');

          const updateAt = new Date().toISOString();
          const { error } = await supabase
            .from('profiles')
            .update({ avatar_url: avatarUrl, updated_at: updateAt })
            .eq('id', user.id);
          if (error) throw error;

          set({
            user: {
              ...user,
              avatar_url: avatarUrl,
              updated_at: updateAt,
            },
          });

          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      },

      markNotificationRead: async (notificationId) => {
        await supabase.from('notifications').update({ is_read: true }).eq('id', notificationId);
        await get().fetchNotifications();
      },

      markAllNotificationsRead: async () => {
        const { user, notifications } = get();
        if (!user) return;
        const unreadIds = notifications.filter((n) => !n.is_read).map((n) => n.id);
        if (unreadIds.length === 0) return;
        await supabase.from('notifications').update({ is_read: true }).in('id', unreadIds);
        await get().fetchNotifications();
      },
    }),
    {
      name: 'inventory-web-storage',
      partialize: (state) => ({ user: state.user }),
    },
  ),
);
