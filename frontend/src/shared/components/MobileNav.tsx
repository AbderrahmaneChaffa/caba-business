import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { clsx } from 'clsx';
import {
  LayoutDashboard,
  MapPin,
  Truck,
  Package,
  ShoppingBag,
  Receipt,
  DollarSign,
  Building2,
  Boxes,
  ShoppingCart,
  Users,
  TrendingUp,
  Mic2,
  FileText,
  CreditCard,
  Settings,
  Shield,
  MoreHorizontal,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { useAuth } from '../../services/auth/AuthContext';

const navigation = [
  { label: 'Tableau de bord', href: '/dashboard', icon: <LayoutDashboard className="h-6 w-6" /> },
  { label: 'Voyages', href: '/trips', icon: <MapPin className="h-6 w-6" /> },
  { label: 'Fournisseurs', href: '/suppliers', icon: <Truck className="h-6 w-6" /> },
  { label: 'Produits', href: '/products', icon: <Package className="h-6 w-6" /> },
  { label: 'Achats', href: '/purchases', icon: <ShoppingBag className="h-6 w-6" /> },
  { label: 'Dépenses', href: '/expenses', icon: <Receipt className="h-6 w-6" /> },
  { label: 'Taux de change', href: '/exchange-rates', icon: <DollarSign className="h-6 w-6" /> },
  { label: 'Change devise', href: '/currency-exchange', icon: <Building2 className="h-6 w-6" /> },
  { label: 'Stock', href: '/inventory', icon: <Boxes className="h-6 w-6" /> },
  { label: 'Ventes', href: '/sales', icon: <ShoppingCart className="h-6 w-6" /> },
  { label: 'Clients', href: '/customers', icon: <Users className="h-6 w-6" /> },
  { label: 'Rentabilité', href: '/profitability', icon: <TrendingUp className="h-6 w-6" /> },
  { label: 'Assistant vocal', href: '/voice-assistant', icon: <Mic2 className="h-6 w-6" /> },
  { label: 'Rapports', href: '/reports', icon: <FileText className="h-6 w-6" /> },
  { label: 'Abonnement', href: '/subscriptions', icon: <CreditCard className="h-6 w-6" /> },
  { label: 'Paramètres', href: '/settings', icon: <Settings className="h-6 w-6" /> },
];

const adminItems = [
  { label: 'Administration', href: '/admin', icon: <Shield className="h-6 w-6" /> },
];

interface MobileNavProps {
  className?: string;
}

export function MobileNav({ className }: MobileNavProps) {
  const { user } = useAuth();
  const location = useLocation();
  const [showMore, setShowMore] = useState(false);

  const visibleItems = navigation.slice(0, 5);
  const hiddenItems = navigation.slice(5);

  return (
    <nav
      className={clsx(
        'bg-white dark:bg-neutral-900 border-t border-neutral-200 dark:border-neutral-700',
        className
      )}
      role="navigation"
      aria-label="Navigation mobile"
    >
      {/* Main Navigation - Always visible */}
      <div className="grid grid-cols-5 gap-1 px-2 py-2">
        {visibleItems.map((item) => {
          const isActive = location.pathname.startsWith(item.href);
          return (
            <NavLink
              key={item.href}
              to={item.href}
              className={({ isActive }) =>
                clsx(
                  'flex flex-col items-center gap-1 px-2 py-2 rounded-lg text-xs font-medium transition-colors',
                  isActive
                    ? 'text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-900/30'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                )
              }
              aria-current={isActive ? 'page' : undefined}
            >
              <span className="flex items-center justify-center">{item.icon}</span>
              <span className="truncate text-center">{item.label}</span>
            </NavLink>
          );
        })}
      </div>

      {/* More Button */}
      <button
        onClick={() => setShowMore(!showMore)}
        className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-800 border-t border-neutral-200 dark:border-neutral-700 flex items-center justify-center gap-2"
        aria-expanded={showMore}
        aria-controls="mobile-nav-more"
      >
        <MoreHorizontal className="h-5 w-5 text-neutral-500 dark:text-neutral-400" />
        <span className="text-sm font-medium text-neutral-600 dark:text-neutral-400">
          {showMore ? 'Masquer' : 'Plus'}
        </span>
      </button>

      {/* Hidden Items Panel */}
      {showMore && (
        <div
          id="mobile-nav-more"
          className="px-4 pb-4 space-y-2 animate-slide-down bg-white dark:bg-neutral-900"
          role="region"
          aria-label="Éléments de navigation supplémentaires"
        >
          {hiddenItems.map((item) => {
            const isActive = location.pathname.startsWith(item.href);
            return (
              <NavLink
                key={item.href}
                to={item.href}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300'
                      : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                  )
                }
                aria-current={isActive ? 'page' : undefined}
              >
                <span className="flex-shrink-0 w-5 h-5 flex items-center justify-center">{item.icon}</span>
                <span>{item.label}</span>
              </NavLink>
            );
          })}

          {/* Admin Items */}
          {user?.hasRole?.('admin') && (
            <>
              <hr className="border-neutral-200 dark:border-neutral-700 my-2" />
              <p className="px-3 text-xs font-medium text-neutral-400 dark:text-neutral-500 uppercase tracking-wider">
                Administration
              </p>
              {adminItems.map((item) => {
                const isActive = location.pathname.startsWith(item.href);
                return (
                  <NavLink
                    key={item.href}
                    to={item.href}
                    className={({ isActive }) =>
                      clsx(
                        'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300'
                          : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                      )
                    }
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <span className="flex-shrink-0 w-5 h-5 flex items-center justify-center">{item.icon}</span>
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </>
          )}
        </div>
      )}

      {/* Close button when expanded */}
      {showMore && (
        <button
          onClick={() => setShowMore(false)}
          className="fixed bottom-24 right-4 z-50 w-12 h-12 rounded-full bg-loss-500 text-white shadow-lg flex items-center justify-center"
          aria-label="Fermer le menu étendu"
        >
          <X className="h-6 w-6" />
        </button>
      )}
    </nav>
  );
}