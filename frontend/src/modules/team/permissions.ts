/**
 * Droits proposés, par domaine. Seuls figurent ceux qui changent déjà quelque chose dans
 * l'application : ajouter ici ceux d'un module quand il ouvre.
 */
export const PERMISSION_GROUPS = [
  { id: 'dashboard', names: ['view_dashboard', 'manage_workspace', 'view_audit_logs'] },
  { id: 'trips', names: ['view_trips', 'create_trips', 'edit_trips', 'delete_trips'] },
  {
    id: 'purchases',
    names: [
      'view_purchases',
      'create_purchases',
      'edit_purchases',
      'receive_purchases',
      'manage_purchase_payments',
      'delete_purchases',
    ],
  },
  {
    id: 'expenses',
    names: [
      'view_expenses',
      'create_expenses',
      'edit_expenses',
      'approve_expenses',
      'allocate_expenses',
      'manage_expense_categories',
      'delete_expenses',
    ],
  },
  {
    id: 'costs',
    names: [
      'manage_landed_costs',
      'manage_price_suggestions',
      'manage_profitability',
      'manage_exchange_rates',
      'manage_currencies',
    ],
  },
  {
    id: 'suppliers',
    names: ['view_suppliers', 'create_suppliers', 'edit_suppliers', 'delete_suppliers'],
  },
  {
    id: 'products',
    names: [
      'view_products',
      'create_products',
      'edit_products',
      'manage_product_variants',
      'manage_units',
      'delete_products',
    ],
  },
  {
    id: 'inventory',
    names: [
      'view_inventory',
      'manage_stock_movements',
      'manage_warehouses',
      'view_low_stock_alerts',
    ],
  },
  {
    id: 'sales',
    names: [
      'view_sales',
      'create_sales',
      'edit_sales',
      'manage_sale_payments',
      'manage_invoices',
      'manage_returns',
      'manage_customers',
      'delete_sales',
    ],
  },
  {
    id: 'market',
    names: ['manage_store', 'manage_listings', 'view_market_orders', 'manage_market_orders'],
  },
  { id: 'reports', names: ['view_reports', 'export_reports', 'view_financial_reports'] },
  { id: 'assistant', names: ['use_ai_extraction', 'use_voice_assistant', 'view_ai_usage'] },
  { id: 'team', names: ['view_users', 'manage_users', 'view_roles', 'manage_roles'] },
  { id: 'subscription', names: ['view_subscription', 'manage_subscription'] },
] as const;

export type PermissionName = (typeof PERMISSION_GROUPS)[number]['names'][number];

export const PERMISSIONS: readonly PermissionName[] = PERMISSION_GROUPS.flatMap(
  ({ names }) => names as readonly PermissionName[]
);

/** Données de base ouvertes à tous, et clients : ces droits se suffisent. */
const STANDALONE: readonly PermissionName[] = [
  'manage_units',
  'manage_expense_categories',
  'manage_customers',
];

/** Modifier sans voir ne sert à rien : le droit de consulter accompagne les autres. */
const NEEDS: Partial<Record<PermissionName, PermissionName>> = {
  manage_users: 'view_users',
  // Prix conseillés et bénéfices montrent les coûts de revient
  manage_price_suggestions: 'manage_landed_costs',
  manage_profitability: 'manage_landed_costs',
  manage_roles: 'view_roles',
  manage_market_orders: 'view_market_orders',
};
for (const { names } of PERMISSION_GROUPS) {
  const view = names[0];
  if (
    ![
      'view_trips',
      'view_purchases',
      'view_expenses',
      'view_suppliers',
      'view_products',
      'view_inventory',
      'view_sales',
      'view_reports',
      'view_subscription',
    ].includes(view)
  )
    continue;
  for (const name of names) if (name !== view && !STANDALONE.includes(name)) NEEDS[name] = view;
}

/** Sélection après avoir coché ou décoché un droit. */
export function toggle(selected: PermissionName[], name: PermissionName): PermissionName[] {
  if (selected.includes(name))
    return selected.filter((other) => other !== name && NEEDS[other] !== name);
  const needed = NEEDS[name];
  return [...new Set([...selected, ...(needed ? [needed] : []), name])];
}
