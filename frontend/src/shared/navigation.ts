import {
  ArrowLeftRight,
  Boxes,
  CreditCard,
  Database,
  FileText,
  FileCheck,
  LineChart,
  MapPin,
  Package,
  Receipt,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Store,
  TrendingUp,
  Truck,
  Users,
  UsersRound,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import type { Permission } from './hooks/usePermissions';
import type { MessageId } from './i18n/messages/fr';
import type { FeatureId } from './types';

export interface OpenModule {
  label: MessageId;
  href: string;
  icon: LucideIcon;
  /** Une de ces permissions suffit. Absent : ouvert à tout membre. */
  permissions?: Permission[];
  /** Fonction dont l'état s'affiche à côté du nom tant qu'elle n'est pas ouverte. */
  feature?: FeatureId;
}

/** Modules de l'espace, affichés selon les permissions du membre. */
export const OPEN_MODULES: OpenModule[] = [
  {
    label: 'module.assistant',
    href: '/assistant',
    icon: Sparkles,
    permissions: ['use_ai_extraction', 'use_voice_assistant'],
    feature: 'business_assistant',
  },
  { label: 'module.trips', href: '/trips', icon: MapPin, permissions: ['view_trips'] },
  {
    label: 'module.purchases',
    href: '/purchases',
    icon: ShoppingBag,
    permissions: ['view_purchases'],
  },
  { label: 'module.expenses', href: '/expenses', icon: Receipt, permissions: ['view_expenses'] },
  { label: 'module.sales', href: '/sales', icon: ShoppingCart, permissions: ['view_sales'] },
  {
    label: 'module.store',
    href: '/store',
    icon: Store,
    permissions: ['manage_store', 'manage_listings', 'view_market_orders'],
  },
  {
    label: 'module.invoices',
    href: '/invoices',
    icon: FileCheck,
    permissions: ['view_sales', 'manage_invoices'],
  },
  {
    label: 'module.customers',
    href: '/customers',
    icon: Users,
    permissions: ['view_sales', 'manage_customers'],
  },
  {
    label: 'module.profitability',
    href: '/profitability',
    icon: TrendingUp,
    permissions: ['manage_profitability', 'manage_price_suggestions'],
  },
  { label: 'module.reports', href: '/reports', icon: FileText, permissions: ['view_reports'] },
  {
    label: 'module.suppliers',
    href: '/suppliers',
    icon: Truck,
    permissions: ['view_suppliers'],
  },
  { label: 'module.products', href: '/products', icon: Package, permissions: ['view_products'] },
  { label: 'module.inventory', href: '/inventory', icon: Boxes, permissions: ['view_inventory'] },
  {
    label: 'module.exchangeRates',
    href: '/exchange-rates',
    icon: LineChart,
    permissions: ['manage_exchange_rates', 'view_purchases', 'view_expenses'],
  },
  {
    label: 'module.currencyExchange',
    href: '/currency-exchange',
    icon: ArrowLeftRight,
    permissions: ['manage_exchange_rates', 'view_purchases', 'view_expenses'],
  },
  { label: 'module.reference', href: '/reference', icon: Database },
  {
    label: 'module.team',
    href: '/team',
    icon: UsersRound,
    permissions: ['view_users', 'view_roles', 'view_audit_logs'],
  },
  {
    label: 'module.subscriptions',
    href: '/subscriptions',
    icon: CreditCard,
    permissions: ['view_subscription'],
  },
  {
    label: 'module.offline',
    href: '/offline',
    icon: WifiOff,
    permissions: ['create_purchases', 'create_expenses'],
  },
  {
    label: 'module.settings',
    href: '/settings',
    icon: Settings,
    permissions: ['manage_workspace'],
  },
];
