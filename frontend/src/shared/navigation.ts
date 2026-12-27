import {
  ArrowLeftRight,
  Boxes,
  CreditCard,
  FileText,
  LineChart,
  MapPin,
  Mic,
  Package,
  Receipt,
  Settings,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Truck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { MessageId } from './i18n/messages/fr';

export interface ModuleLink {
  label: MessageId;
  href: string;
  icon: LucideIcon;
}

/** Modules prévus mais non développés. En retirer un d'ici quand il devient utilisable. */
export const UPCOMING_MODULES: ModuleLink[] = [
  { label: 'module.trips', href: '/trips', icon: MapPin },
  { label: 'module.suppliers', href: '/suppliers', icon: Truck },
  { label: 'module.products', href: '/products', icon: Package },
  { label: 'module.purchases', href: '/purchases', icon: ShoppingBag },
  { label: 'module.expenses', href: '/expenses', icon: Receipt },
  { label: 'module.exchangeRates', href: '/exchange-rates', icon: LineChart },
  { label: 'module.currencyExchange', href: '/currency-exchange', icon: ArrowLeftRight },
  { label: 'module.inventory', href: '/inventory', icon: Boxes },
  { label: 'module.sales', href: '/sales', icon: ShoppingCart },
  { label: 'module.customers', href: '/customers', icon: Users },
  { label: 'module.profitability', href: '/profitability', icon: TrendingUp },
  { label: 'module.voice', href: '/voice-assistant', icon: Mic },
  { label: 'module.reports', href: '/reports', icon: FileText },
  { label: 'module.subscriptions', href: '/subscriptions', icon: CreditCard },
  { label: 'module.settings', href: '/settings', icon: Settings },
];
