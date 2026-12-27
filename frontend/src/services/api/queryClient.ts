import { QueryClient } from '@tanstack/react-query';
import { toApiFailure } from './errors';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      gcTime: 1000 * 60 * 30, // 30 minutes (formerly cacheTime)
      // Un refus de l'API (4xx) ne changera pas à la tentative suivante
      retry: (failureCount, error) => {
        const { status } = toApiFailure(error);
        return (status === 0 || status >= 500) && failureCount < 2;
      },
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
    mutations: {
      retry: false,
    },
  },
});

// Query key factory for consistent key generation
export const queryKeys = {
  plans: () => ['plans'] as const,

  // Auth
  auth: {
    user: () => ['auth', 'user'] as const,
    permissions: () => ['auth', 'permissions'] as const,
  },

  // Workspaces
  workspaces: {
    all: () => ['workspaces'] as const,
    current: () => ['workspaces', 'current'] as const,
    detail: (id: string) => ['workspaces', id] as const,
    dashboard: (id: string) => ['workspaces', id, 'dashboard'] as const,
    members: (workspaceId: string) => ['workspaces', workspaceId, 'members'] as const,
    invitations: (workspaceId: string) => ['workspaces', workspaceId, 'invitations'] as const,
    roles: (workspaceId: string) => ['workspaces', workspaceId, 'roles'] as const,
    permissions: (workspaceId: string) => ['workspaces', workspaceId, 'permissions'] as const,
  },

  // Trips
  trips: {
    all: (filters?: Record<string, unknown>) => ['trips', filters] as const,
    detail: (id: string) => ['trips', id] as const,
    summary: (id: string) => ['trips', id, 'summary'] as const,
    comparison: (filters?: Record<string, unknown>) => ['trips', 'comparison', filters] as const,
    expenses: (tripId: string) => ['trips', tripId, 'expenses'] as const,
  },

  // Suppliers
  suppliers: {
    all: (filters?: Record<string, unknown>) => ['suppliers', filters] as const,
    detail: (id: string) => ['suppliers', id] as const,
    purchases: (id: string) => ['suppliers', id, 'purchases'] as const,
    priceHistory: (id: string) => ['suppliers', id, 'price-history'] as const,
    contacts: (id: string) => ['suppliers', id, 'contacts'] as const,
  },

  // Products
  products: {
    all: (filters?: Record<string, unknown>) => ['products', filters] as const,
    detail: (id: string) => ['products', id] as const,
    variants: (id: string) => ['products', id, 'variants'] as const,
    purchases: (id: string) => ['products', id, 'purchases'] as const,
    sales: (id: string) => ['products', id, 'sales'] as const,
    stock: (id: string) => ['products', id, 'stock'] as const,
    lowStock: () => ['products', 'low-stock'] as const,
    categories: (workspaceId: string) => ['products', workspaceId, 'categories'] as const,
    units: (workspaceId: string) => ['products', workspaceId, 'units'] as const,
  },

  // Purchases
  purchases: {
    all: (filters?: Record<string, unknown>) => ['purchases', filters] as const,
    detail: (id: string) => ['purchases', id] as const,
    items: (id: string) => ['purchases', id, 'items'] as const,
    payments: (id: string) => ['purchases', id, 'payments'] as const,
    landedCost: (id: string) => ['purchases', id, 'landed-cost'] as const,
    suggestedPrices: (id: string) => ['purchases', id, 'suggested-prices'] as const,
    allocations: (id: string) => ['purchases', id, 'allocations'] as const,
  },

  // Expenses
  expenses: {
    all: (filters?: Record<string, unknown>) => ['expenses', filters] as const,
    detail: (id: string) => ['expenses', id] as const,
    unallocated: (workspaceId: string) => ['expenses', workspaceId, 'unallocated'] as const,
    byCategory: (workspaceId: string) => ['expenses', workspaceId, 'by-category'] as const,
    byTrip: (workspaceId: string) => ['expenses', workspaceId, 'by-trip'] as const,
    categories: (workspaceId: string) => ['expenses', workspaceId, 'categories'] as const,
  },

  // Exchange Rates
  exchangeRates: {
    all: (filters?: Record<string, unknown>) => ['exchange-rates', filters] as const,
    detail: (id: string) => ['exchange-rates', id] as const,
    latest: (workspaceId: string) => ['exchange-rates', workspaceId, 'latest'] as const,
    history: (workspaceId: string) => ['exchange-rates', workspaceId, 'history'] as const,
  },

  // Currency Exchange
  currencyExchanges: {
    all: (filters?: Record<string, unknown>) => ['currency-exchanges', filters] as const,
    detail: (id: string) => ['currency-exchanges', id] as const,
    summary: (workspaceId: string) => ['currency-exchanges', workspaceId, 'summary'] as const,
  },

  // Inventory
  inventory: {
    stock: (filters?: Record<string, unknown>) => ['inventory', 'stock', filters] as const,
    productStock: (productId: string) => ['inventory', 'stock', productId] as const,
    valuation: (workspaceId: string) => ['inventory', workspaceId, 'valuation'] as const,
    batches: (filters?: Record<string, unknown>) => ['inventory', 'batches', filters] as const,
    movements: (filters?: Record<string, unknown>) => ['inventory', 'movements', filters] as const,
    lowStock: (workspaceId: string) => ['inventory', workspaceId, 'low-stock'] as const,
    warehouses: (workspaceId: string) => ['inventory', workspaceId, 'warehouses'] as const,
  },

  // Customers
  customers: {
    all: (filters?: Record<string, unknown>) => ['customers', filters] as const,
    detail: (id: string) => ['customers', id] as const,
    sales: (id: string) => ['customers', id, 'sales'] as const,
    payments: (id: string) => ['customers', id, 'payments'] as const,
    balance: (id: string) => ['customers', id, 'balance'] as const,
    statement: (id: string) => ['customers', id, 'statement'] as const,
    debtors: (workspaceId: string) => ['customers', workspaceId, 'debtors'] as const,
  },

  // Sales
  sales: {
    all: (filters?: Record<string, unknown>) => ['sales', filters] as const,
    detail: (id: string) => ['sales', id] as const,
    items: (id: string) => ['sales', id, 'items'] as const,
    payments: (id: string) => ['sales', id, 'payments'] as const,
    invoice: (id: string) => ['sales', id, 'invoice'] as const,
  },

  // Returns
  returns: {
    all: (filters?: Record<string, unknown>) => ['returns', filters] as const,
    detail: (id: string) => ['returns', id] as const,
  },

  // Profitability
  profitability: {
    summary: (filters?: Record<string, unknown>) => ['profitability', 'summary', filters] as const,
    trips: (filters?: Record<string, unknown>) => ['profitability', 'trips', filters] as const,
    trip: (id: string) => ['profitability', 'trip', id] as const,
    products: (filters?: Record<string, unknown>) =>
      ['profitability', 'products', filters] as const,
    product: (id: string) => ['profitability', 'product', id] as const,
    trends: (filters?: Record<string, unknown>) => ['profitability', 'trends', filters] as const,
  },

  // AI
  ai: {
    history: (workspaceId: string) => ['ai', workspaceId, 'history'] as const,
    usage: (workspaceId: string) => ['ai', workspaceId, 'usage'] as const,
  },

  // Voice Assistant
  voice: {
    history: (workspaceId: string) => ['voice', workspaceId, 'history'] as const,
    interaction: (id: string) => ['voice', id] as const,
  },

  // OCR
  ocr: {
    history: (workspaceId: string) => ['ocr', workspaceId, 'history'] as const,
    result: (id: string) => ['ocr', id] as const,
  },

  // Subscriptions
  subscriptions: {
    current: (workspaceId: string) => ['subscriptions', workspaceId, 'current'] as const,
    usage: (workspaceId: string) => ['subscriptions', workspaceId, 'usage'] as const,
    plans: () => ['subscriptions', 'plans'] as const,
    invoices: (workspaceId: string) => ['subscriptions', workspaceId, 'invoices'] as const,
    payments: (workspaceId: string) => ['subscriptions', workspaceId, 'payments'] as const,
  },

  // Reports
  reports: {
    dashboard: (filters?: Record<string, unknown>) => ['reports', 'dashboard', filters] as const,
    trips: (filters?: Record<string, unknown>) => ['reports', 'trips', filters] as const,
    purchases: (filters?: Record<string, unknown>) => ['reports', 'purchases', filters] as const,
    sales: (filters?: Record<string, unknown>) => ['reports', 'sales', filters] as const,
    expenses: (filters?: Record<string, unknown>) => ['reports', 'expenses', filters] as const,
    inventory: (filters?: Record<string, unknown>) => ['reports', 'inventory', filters] as const,
    profitability: (filters?: Record<string, unknown>) =>
      ['reports', 'profitability', filters] as const,
    cashFlow: (filters?: Record<string, unknown>) => ['reports', 'cash-flow', filters] as const,
    exchangeCosts: (filters?: Record<string, unknown>) =>
      ['reports', 'exchange-costs', filters] as const,
  },
} as const;
