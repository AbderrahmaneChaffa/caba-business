import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      gcTime: 1000 * 60 * 30, // 30 minutes (formerly cacheTime)
      retry: (failureCount, error: any) => {
        // Don't retry on auth errors
        if (error?.response?.status === 401 || error?.response?.status === 403) {
          return false;
        }
        // Don't retry on 404
        if (error?.response?.status === 404) {
          return false;
        }
        return failureCount < 3;
      },
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      refetchOnMount: 'always',
    },
    mutations: {
      retry: false,
      onError: (error: any) => {
        // Global mutation error handling
        console.error('Mutation error:', error);
      },
    },
  },
});

// Query key factory for consistent key generation
export const queryKeys = {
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
    members: (workspaceId: string) => ['workspaces', workspaceId, 'members'] as const,
    invitations: (workspaceId: string) => ['workspaces', workspaceId, 'invitations'] as const,
    roles: (workspaceId: string) => ['workspaces', workspaceId, 'roles'] as const,
    permissions: (workspaceId: string) => ['workspaces', workspaceId, 'permissions'] as const,
  },

  // Trips
  trips: {
    all: (filters?: Record<string, any>) => ['trips', filters] as const,
    detail: (id: string) => ['trips', id] as const,
    summary: (id: string) => ['trips', id, 'summary'] as const,
    comparison: (filters?: Record<string, any>) => ['trips', 'comparison', filters] as const,
    expenses: (tripId: string) => ['trips', tripId, 'expenses'] as const,
  },

  // Suppliers
  suppliers: {
    all: (filters?: Record<string, any>) => ['suppliers', filters] as const,
    detail: (id: string) => ['suppliers', id] as const,
    purchases: (id: string) => ['suppliers', id, 'purchases'] as const,
    priceHistory: (id: string) => ['suppliers', id, 'price-history'] as const,
    contacts: (id: string) => ['suppliers', id, 'contacts'] as const,
  },

  // Products
  products: {
    all: (filters?: Record<string, any>) => ['products', filters] as const,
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
    all: (filters?: Record<string, any>) => ['purchases', filters] as const,
    detail: (id: string) => ['purchases', id] as const,
    items: (id: string) => ['purchases', id, 'items'] as const,
    payments: (id: string) => ['purchases', id, 'payments'] as const,
    landedCost: (id: string) => ['purchases', id, 'landed-cost'] as const,
    suggestedPrices: (id: string) => ['purchases', id, 'suggested-prices'] as const,
    allocations: (id: string) => ['purchases', id, 'allocations'] as const,
  },

  // Expenses
  expenses: {
    all: (filters?: Record<string, any>) => ['expenses', filters] as const,
    detail: (id: string) => ['expenses', id] as const,
    unallocated: (workspaceId: string) => ['expenses', workspaceId, 'unallocated'] as const,
    byCategory: (workspaceId: string) => ['expenses', workspaceId, 'by-category'] as const,
    byTrip: (workspaceId: string) => ['expenses', workspaceId, 'by-trip'] as const,
    categories: (workspaceId: string) => ['expenses', workspaceId, 'categories'] as const,
  },

  // Exchange Rates
  exchangeRates: {
    all: (filters?: Record<string, any>) => ['exchange-rates', filters] as const,
    detail: (id: string) => ['exchange-rates', id] as const,
    latest: (workspaceId: string) => ['exchange-rates', workspaceId, 'latest'] as const,
    history: (workspaceId: string) => ['exchange-rates', workspaceId, 'history'] as const,
  },

  // Currency Exchange
  currencyExchanges: {
    all: (filters?: Record<string, any>) => ['currency-exchanges', filters] as const,
    detail: (id: string) => ['currency-exchanges', id] as const,
    summary: (workspaceId: string) => ['currency-exchanges', workspaceId, 'summary'] as const,
  },

  // Inventory
  inventory: {
    stock: (filters?: Record<string, any>) => ['inventory', 'stock', filters] as const,
    productStock: (productId: string) => ['inventory', 'stock', productId] as const,
    valuation: (workspaceId: string) => ['inventory', workspaceId, 'valuation'] as const,
    batches: (filters?: Record<string, any>) => ['inventory', 'batches', filters] as const,
    movements: (filters?: Record<string, any>) => ['inventory', 'movements', filters] as const,
    lowStock: (workspaceId: string) => ['inventory', workspaceId, 'low-stock'] as const,
    warehouses: (workspaceId: string) => ['inventory', workspaceId, 'warehouses'] as const,
  },

  // Customers
  customers: {
    all: (filters?: Record<string, any>) => ['customers', filters] as const,
    detail: (id: string) => ['customers', id] as const,
    sales: (id: string) => ['customers', id, 'sales'] as const,
    payments: (id: string) => ['customers', id, 'payments'] as const,
    balance: (id: string) => ['customers', id, 'balance'] as const,
    statement: (id: string) => ['customers', id, 'statement'] as const,
    debtors: (workspaceId: string) => ['customers', workspaceId, 'debtors'] as const,
  },

  // Sales
  sales: {
    all: (filters?: Record<string, any>) => ['sales', filters] as const,
    detail: (id: string) => ['sales', id] as const,
    items: (id: string) => ['sales', id, 'items'] as const,
    payments: (id: string) => ['sales', id, 'payments'] as const,
    invoice: (id: string) => ['sales', id, 'invoice'] as const,
  },

  // Returns
  returns: {
    all: (filters?: Record<string, any>) => ['returns', filters] as const,
    detail: (id: string) => ['returns', id] as const,
  },

  // Profitability
  profitability: {
    summary: (filters?: Record<string, any>) => ['profitability', 'summary', filters] as const,
    trips: (filters?: Record<string, any>) => ['profitability', 'trips', filters] as const,
    trip: (id: string) => ['profitability', 'trip', id] as const,
    products: (filters?: Record<string, any>) => ['profitability', 'products', filters] as const,
    product: (id: string) => ['profitability', 'product', id] as const,
    trends: (filters?: Record<string, any>) => ['profitability', 'trends', filters] as const,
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
    dashboard: (filters?: Record<string, any>) => ['reports', 'dashboard', filters] as const,
    trips: (filters?: Record<string, any>) => ['reports', 'trips', filters] as const,
    purchases: (filters?: Record<string, any>) => ['reports', 'purchases', filters] as const,
    sales: (filters?: Record<string, any>) => ['reports', 'sales', filters] as const,
    expenses: (filters?: Record<string, any>) => ['reports', 'expenses', filters] as const,
    inventory: (filters?: Record<string, any>) => ['reports', 'inventory', filters] as const,
    profitability: (filters?: Record<string, any>) => ['reports', 'profitability', filters] as const,
    cashFlow: (filters?: Record<string, any>) => ['reports', 'cash-flow', filters] as const,
    exchangeCosts: (filters?: Record<string, any>) => ['reports', 'exchange-costs', filters] as const,
  },
} as const;

// Helper to invalidate related queries
export const invalidateQueries = {
  workspace: (workspaceId: string) => [
    ['workspaces', workspaceId],
    ['workspaces', workspaceId, 'members'],
    ['workspaces', workspaceId, 'invitations'],
  ],
  trips: (workspaceId: string) => [['trips']],
  purchases: (workspaceId: string) => [['purchases']],
  expenses: (workspaceId: string) => [['expenses']],
  inventory: (workspaceId: string) => [['inventory']],
  customers: (workspaceId: string) => [['customers']],
  sales: (workspaceId: string) => [['sales']],
  profitability: (workspaceId: string) => [['profitability']],
};