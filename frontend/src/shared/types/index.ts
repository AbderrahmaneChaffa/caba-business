// ========================================================================
// COMMON TYPES
// ========================================================================

export interface ApiResponse<T = unknown> {
  data: T;
  meta?: {
    pagination?: {
      current_page: number;
      per_page: number;
      total: number;
      last_page: number;
    };
    filters?: Record<string, unknown>;
    sort?: { field: string; direction: 'asc' | 'desc' };
  };
}

export interface ApiError {
  error: {
    code: string;
    message: string;
    details?: Record<string, string[]>;
  };
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    pagination: {
      current_page: number;
      per_page: number;
      total: number;
      last_page: number;
    };
  };
}

// ========================================================================
// USER TYPES
// ========================================================================

/** Réponse de GET /user. */
export interface User {
  id: string;
  name: string;
  email: string;
  email_verified_at: string | null;
  avatar: string | null;
  phone: string | null;
  locale: string;
  timezone: string;
  is_active: boolean;
  last_login_at: string | null;
  two_factor_enabled: boolean;
  current_workspace: { id: string; name: string; slug: string } | null;
}

export interface UserPreferences {
  theme: 'light' | 'dark' | 'system';
  locale: string;
  timezone: string;
  date_format: string;
  number_format: {
    thousands: string;
    decimals: string;
    precision: number;
  };
  notifications: {
    email: boolean;
    push: boolean;
    in_app: boolean;
  };
}

// ========================================================================
// WORKSPACE TYPES
// ========================================================================

/** Élément de GET /workspaces. */
export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  status: 'active' | 'trial' | 'suspended' | 'cancelled';
  trial_ends_at: string | null;
  role: string | null;
  is_owner: boolean;
  default_currency: string;
  default_locale: string;
  timezone: string;
}

export interface WorkspaceMember {
  id: string;
  workspace_id: string;
  user_id: string;
  role_id: string;
  role: Role;
  joined_at: string;
  invited_by: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Role {
  id: string;
  workspace_id: string | null;
  name: string;
  display_name: string;
  description: string | null;
  is_system: boolean;
  priority: number;
  permissions: Permission[];
  created_at: string;
  updated_at: string;
}

export interface Permission {
  id: string;
  name: string;
  display_name: string;
  description: string | null;
  module: string;
  created_at: string;
}

export interface Invitation {
  id: string;
  workspace_id: string;
  email: string;
  role_id: string;
  role: Role;
  token: string;
  invited_by: string;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
}

// ========================================================================
// CURRENCY TYPES
// ========================================================================

export interface Currency {
  id: string;
  code: string;
  name: string;
  symbol: string;
  symbol_position: 'before' | 'after';
  decimal_places: number;
  thousands_separator: string;
  decimal_separator: string;
  is_base: boolean;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

// ========================================================================
// TRIP TYPES
// ========================================================================

export interface Trip {
  id: string;
  workspace_id: string;
  name: string;
  destination_country: string;
  destination_city: string | null;
  departure_date: string;
  return_date: string | null;
  status: 'planned' | 'active' | 'completed' | 'cancelled';
  budget_amount: number | null;
  budget_currency_id: string | null;
  main_currency_id: string;
  exchange_rate_override: number | null;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface TripSummary {
  trip_id: string;
  total_purchases: number;
  total_purchases_dzd: number;
  total_expenses: number;
  total_expenses_dzd: number;
  total_revenue: number;
  total_revenue_dzd: number;
  gross_profit: number;
  gross_profit_dzd: number;
  net_profit: number;
  net_profit_dzd: number;
  gross_margin_pct: number;
  net_margin_pct: number;
}

// ========================================================================
// SUPPLIER TYPES
// ========================================================================

export interface Supplier {
  id: string;
  workspace_id: string;
  name: string;
  country: string | null;
  city: string | null;
  address: string | null;
  website: string | null;
  notes: string | null;
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface SupplierContact {
  id: string;
  supplier_id: string;
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  is_primary: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

// ========================================================================
// PRODUCT TYPES
// ========================================================================

export interface ProductCategory {
  id: string;
  workspace_id: string;
  name: string;
  parent_id: string | null;
  description: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Unit {
  id: string;
  workspace_id: string | null;
  code: string;
  name: string;
  type: 'count' | 'weight' | 'volume' | 'length';
  base_unit_id: string | null;
  conversion_factor: number | null;
  is_system: boolean;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  workspace_id: string;
  category_id: string | null;
  supplier_id: string | null;
  sku: string;
  barcode: string | null;
  name: string;
  description: string | null;
  brand: string | null;
  origin_country: string | null;
  purchase_unit_id: string;
  sales_unit_id: string;
  conversion_factor: number;
  weight: number | null;
  volume: number | null;
  minimum_stock: number;
  costing_method: 'fifo' | 'weighted_average';
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  sku: string;
  barcode: string | null;
  name: string | null;
  attributes: Record<string, unknown>;
  purchase_price: number | null;
  sales_price: number | null;
  weight: number | null;
  volume: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ProductImage {
  id: string;
  product_id: string;
  variant_id: string | null;
  file_path: string;
  original_filename: string;
  mime_type: string;
  file_size: number;
  sort_order: number;
  is_primary: boolean;
  created_at: string;
}

// ========================================================================
// PURCHASE TYPES
// ========================================================================

export interface Purchase {
  id: string;
  workspace_id: string;
  trip_id: string | null;
  supplier_id: string;
  reference: string | null;
  purchase_date: string;
  currency_id: string;
  exchange_rate_id: string | null;
  exchange_rate_value: number;
  subtotal_amount: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  total_amount_dzd: number;
  payment_status: 'unpaid' | 'partial' | 'paid';
  invoice_file_path: string | null;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface PurchaseItem {
  id: string;
  purchase_id: string;
  product_id: string;
  variant_id: string | null;
  carton_quantity: number;
  units_per_carton: number;
  total_units: number;
  purchase_unit_id: string;
  unit_price: number;
  discount_amount: number;
  discount_percentage: number;
  line_total: number;
  line_total_dzd: number;
  landed_cost_per_unit: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface PurchasePayment {
  id: string;
  purchase_id: string;
  amount: number;
  currency_id: string;
  exchange_rate_value: number;
  amount_dzd: number;
  payment_date: string;
  payment_method: string;
  reference: string | null;
  notes: string | null;
  created_by: string;
  created_at: string;
}

// ========================================================================
// EXPENSE TYPES
// ========================================================================

export interface ExpenseCategory {
  id: string;
  workspace_id: string | null;
  name: string;
  code: string;
  description: string | null;
  is_system: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Expense {
  id: string;
  workspace_id: string;
  trip_id: string | null;
  purchase_id: string | null;
  category_id: string;
  description: string;
  expense_date: string;
  amount: number;
  currency_id: string;
  exchange_rate_id: string | null;
  exchange_rate_value: number;
  amount_dzd: number;
  payment_method: string | null;
  receipt_file_path: string | null;
  notes: string | null;
  is_allocated: boolean;
  allocation_method: 'equal' | 'value' | 'quantity' | 'weight' | 'volume' | 'manual';
  created_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ExpenseAllocation {
  id: string;
  expense_id: string;
  purchase_item_id: string;
  allocated_amount: number;
  allocated_amount_dzd: number;
  allocation_basis: string;
  basis_value: number | null;
  created_at: string;
}

// ========================================================================
// EXCHANGE RATE TYPES
// ========================================================================

export interface ExchangeRate {
  id: string;
  workspace_id: string;
  base_currency_id: string;
  target_currency_id: string;
  rate: number;
  rate_type: 'official' | 'actual' | 'custom' | 'transaction';
  source: string | null;
  effective_date: string;
  expires_at: string | null;
  notes: string | null;
  created_by: string;
  created_at: string;
}

export interface CurrencyExchange {
  id: string;
  workspace_id: string;
  from_currency_id: string;
  to_currency_id: string;
  from_amount: number;
  to_amount: number;
  effective_rate: number;
  transaction_date: string;
  reference: string | null;
  notes: string | null;
  document_file_path: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

// ========================================================================
// INVENTORY TYPES
// ========================================================================

export interface Warehouse {
  id: string;
  workspace_id: string;
  name: string;
  code: string;
  address: string | null;
  is_default: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface InventoryBatch {
  id: string;
  workspace_id: string;
  warehouse_id: string;
  product_id: string;
  variant_id: string | null;
  purchase_item_id: string;
  batch_number: string;
  received_date: string;
  quantity_received: number;
  quantity_remaining: number;
  unit_cost: number;
  unit_cost_dzd: number;
  currency_id: string;
  exchange_rate_value: number;
  expiry_date: string | null;
  status: 'available' | 'reserved' | 'depleted' | 'expired';
  created_at: string;
  updated_at: string;
}

export interface InventoryMovement {
  id: string;
  workspace_id: string;
  batch_id: string;
  movement_type:
    | 'purchase_receipt'
    | 'sale_issue'
    | 'return_receipt'
    | 'return_issue'
    | 'adjustment_in'
    | 'adjustment_out'
    | 'transfer_out'
    | 'transfer_in';
  quantity: number;
  unit_cost: number | null;
  reference_type: string | null;
  reference_id: string | null;
  notes: string | null;
  created_by: string;
  created_at: string;
}

export interface StockAdjustment {
  id: string;
  workspace_id: string;
  warehouse_id: string;
  product_id: string;
  variant_id: string | null;
  adjustment_type: 'increase' | 'decrease';
  quantity: number;
  reason: string;
  reference_number: string | null;
  notes: string | null;
  created_by: string;
  created_at: string;
}

export interface StockTransfer {
  id: string;
  workspace_id: string;
  from_warehouse_id: string;
  to_warehouse_id: string;
  product_id: string;
  variant_id: string | null;
  batch_id: string | null;
  quantity: number;
  status: 'pending' | 'in_transit' | 'completed' | 'cancelled';
  transfer_date: string;
  received_date: string | null;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

// ========================================================================
// CUSTOMER TYPES
// ========================================================================

export interface Customer {
  id: string;
  workspace_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  address: string | null;
  city: string | null;
  notes: string | null;
  credit_limit: number;
  payment_terms_days: number;
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface CustomerBalance {
  customer_id: string;
  total_invoiced: number;
  total_paid: number;
  outstanding: number;
  aging: {
    current: number;
    days_1_30: number;
    days_31_60: number;
    days_61_90: number;
    days_90_plus: number;
  };
}

// ========================================================================
// SALES TYPES
// ========================================================================

export interface Sale {
  id: string;
  workspace_id: string;
  customer_id: string;
  reference: string;
  sale_date: string;
  currency_id: string;
  exchange_rate_value: number;
  subtotal_amount: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  total_amount_dzd: number;
  payment_status: 'unpaid' | 'partial' | 'paid';
  status: 'draft' | 'completed' | 'cancelled' | 'returned';
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface SaleItem {
  id: string;
  sale_id: string;
  product_id: string;
  variant_id: string | null;
  quantity: number;
  unit_id: string;
  unit_price: number;
  discount_amount: number;
  discount_percentage: number;
  line_total: number;
  cogs_per_unit: number | null;
  cogs_total: number | null;
  gross_profit: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface CustomerPayment {
  id: string;
  sale_id: string;
  customer_id: string;
  amount: number;
  currency_id: string;
  exchange_rate_value: number;
  amount_dzd: number;
  payment_date: string;
  payment_method: string;
  reference: string | null;
  notes: string | null;
  created_by: string;
  created_at: string;
}

export interface Return {
  id: string;
  workspace_id: string;
  sale_id: string;
  customer_id: string;
  return_date: string;
  reason: 'defective' | 'wrong_item' | 'customer_changed_mind' | 'other';
  status: 'pending' | 'approved' | 'rejected' | 'completed';
  refund_amount: number;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ReturnItem {
  id: string;
  return_id: string;
  sale_item_id: string;
  quantity: number;
  condition: 'good' | 'damaged' | 'unsellable';
  restock: boolean;
  notes: string | null;
  created_at: string;
}

// ========================================================================
// FINANCIAL TYPES
// ========================================================================

export interface FinancialTransaction {
  id: string;
  workspace_id: string;
  transaction_type:
    | 'purchase'
    | 'purchase_payment'
    | 'expense'
    | 'sale'
    | 'sale_payment'
    | 'return'
    | 'refund'
    | 'exchange'
    | 'adjustment';
  reference_type: string;
  reference_id: string;
  amount: number;
  currency_id: string;
  exchange_rate_value: number;
  amount_dzd: number;
  transaction_date: string;
  description: string | null;
  created_at: string;
}

export interface ProfitabilitySnapshot {
  id: string;
  workspace_id: string;
  snapshot_type: 'trip' | 'product' | 'period' | 'overall';
  reference_type: string | null;
  reference_id: string | null;
  period_start: string | null;
  period_end: string | null;
  total_revenue_dzd: number;
  total_cogs_dzd: number;
  gross_profit_dzd: number;
  gross_margin_pct: number | null;
  total_expenses_dzd: number;
  net_profit_dzd: number;
  net_margin_pct: number | null;
  metadata: Record<string, unknown>;
  calculated_at: string;
}

export interface PriceSimulation {
  unit_cost_dzd: number;
  suggestions: {
    margin_pct: number;
    selling_price: number;
    rounded_price: number;
    actual_margin_pct: number;
  }[];
  custom_formula: string;
}

// ========================================================================
// SUBSCRIPTION TYPES
// ========================================================================

/** Élément de GET /plans. */
export interface Plan {
  slug: string;
  name: string;
  price_monthly: number;
  price_yearly: number;
  currency: string;
  trial_days: number;
  limits: Record<string, number>;
  features: Record<string, boolean>;
}

export interface PlanFeature {
  id: string;
  plan_id: string;
  feature_key: string;
  feature_value: {
    limit?: number;
    enabled?: boolean;
    type?: 'count' | 'boolean';
  };
}

export interface Subscription {
  id: string;
  workspace_id: string;
  plan_id: string;
  plan: Plan;
  status: 'trial' | 'active' | 'past_due' | 'cancelled' | 'expired' | 'paused';
  billing_cycle: 'monthly' | 'annual';
  current_period_start: string;
  current_period_end: string;
  trial_ends_at: string | null;
  cancelled_at: string | null;
  grace_period_ends_at: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface SubscriptionItem {
  id: string;
  subscription_id: string;
  plan_feature_id: string;
  feature_key: string;
  current_usage: number;
  limit_value: number | null;
  created_at: string;
  updated_at: string;
}

export interface SubscriptionInvoice {
  id: string;
  subscription_id: string;
  invoice_number: string;
  amount_dzd: number;
  currency_id: string;
  status: 'pending' | 'paid' | 'failed' | 'refunded' | 'void';
  billing_period_start: string;
  billing_period_end: string;
  due_date: string;
  paid_at: string | null;
  pdf_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: string;
  workspace_id: string;
  subscription_id: string | null;
  invoice_id: string | null;
  amount_dzd: number;
  currency_id: string;
  payment_method: 'bank_transfer' | 'cib' | 'edahabia' | 'manual' | 'other';
  transaction_reference: string | null;
  payment_date: string;
  status: 'pending' | 'validated' | 'rejected' | 'refunded';
  validated_by: string | null;
  validated_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentProof {
  id: string;
  payment_id: string;
  file_path: string;
  original_filename: string;
  mime_type: string;
  file_size: number;
  uploaded_by: string;
  created_at: string;
}

// ========================================================================
// AI TYPES
// ========================================================================

export interface VoiceInteraction {
  id: string;
  workspace_id: string;
  user_id: string;
  audio_file_path: string | null;
  duration_seconds: number | null;
  language_detected: string | null;
  transcript: string | null;
  intent: string | null;
  status: 'processing' | 'completed' | 'failed' | 'cancelled';
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface AIExtraction {
  id: string;
  workspace_id: string;
  voice_interaction_id: string | null;
  user_id: string;
  operation_type: 'purchase' | 'expense' | 'sale' | 'query';
  input_text: string;
  extracted_data: Record<string, unknown>;
  confidence_score: number | null;
  missing_fields: string[];
  validation_errors: string[];
  status: 'pending' | 'confirmed' | 'rejected' | 'corrected';
  confirmed_by: string | null;
  confirmed_at: string | null;
  created_at: string;
}

export interface AIUsageLog {
  id: string;
  workspace_id: string;
  user_id: string;
  provider: string;
  model: string;
  operation_type: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  estimated_cost_usd: number | null;
  duration_ms: number;
  status: 'success' | 'error' | 'timeout' | 'rate_limited';
  error_message: string | null;
  created_at: string;
}

// ========================================================================
// REPORT TYPES
// ========================================================================

export interface DashboardTotal {
  count: number;
  total: number;
}

/** Réponse de GET /workspaces/{id}/dashboard. */
export interface Dashboard {
  currency: string;
  overview: {
    revenue: DashboardTotal;
    purchases: DashboardTotal;
    expenses: DashboardTotal;
    /** Null tant que le module Rentabilité n'existe pas. */
    margin: DashboardTotal | null;
  };
  subscription: { plan: string; status: string; trial_ends_at: string | null } | null;
  recent_activity: {
    type: 'workspace_created' | 'member_joined' | 'trial_started' | 'subscription_started';
    label: string | null;
    at: string;
  }[];
}

export interface TopProduct {
  product_id: string;
  product_name: string;
  total_sold: number;
  total_revenue: number;
  profit_margin: number;
}

export interface TopCustomer {
  customer_id: string;
  customer_name: string;
  total_purchases: number;
  outstanding: number;
}

export interface MonthlyTrend {
  month: string;
  purchases: number;
  expenses: number;
  revenue: number;
  profit: number;
}
