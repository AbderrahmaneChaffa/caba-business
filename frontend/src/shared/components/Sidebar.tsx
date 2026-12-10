import { NavLink, useLocation } from 'react-router-dom';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { useAuth } from '../../services/auth/AuthContext';
import { clsx } from 'clsx';
import {
  LayoutDashboard,
  MapPin,
  Truck,
  Package,
  ShoppingBag,
  Receipt,
  DollarSign,
  Boxes,
  ShoppingCart,
  Users,
  TrendingUp,
  Mic2,
  FileText,
  CreditCard,
  Settings,
  Shield,
  ChevronRight,
  ChevronLeft,
  Building2,
  Menu,
  X,
} from 'lucide-react';
import { useState } from 'react';

interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
  badge?: string | number;
  feature?: string;
  children?: NavItem[];
}

export function Sidebar() {
  const { currentWorkspace, workspaces } = useWorkspace();
  const { user } = useAuth();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [expandedItems, setExpandedItems] = useState<string[]>([]);

  const navigation: NavItem[] = [
    {
      label: 'Tableau de bord',
      href: '/dashboard',
      icon: <LayoutDashboard className="h-5 w-5" />,
    },
    {
      label: 'Voyages',
      href: '/trips',
      icon: <MapPin className="h-5 w-5" />,
    },
    {
      label: 'Fournisseurs',
      href: '/suppliers',
      icon: <Truck className="h-5 w-5" />,
    },
    {
      label: 'Produits',
      href: '/products',
      icon: <Package className="h-5 w-5" />,
    },
    {
      label: 'Achats',
      href: '/purchases',
      icon: <ShoppingBag className="h-5 w-5" />,
    },
    {
      label: 'Dépenses',
      href: '/expenses',
      icon: <Receipt className="h-5 w-5" />,
    },
    {
      label: 'Taux de change',
      href: '/exchange-rates',
      icon: <DollarSign className="h-5 w-5" />,
    },
    {
      label: 'Change devise',
      href: '/currency-exchange',
      icon: <Building2 className="h-5 w-5" />,
    },
    {
      label: 'Stock',
      href: '/inventory',
      icon: <Boxes className="h-5 w-5" />,
      feature: 'inventory_management',
    },
    {
      label: 'Ventes',
      href: '/sales',
      icon: <ShoppingCart className="h-5 w-5" />,
      feature: 'sales_management',
    },
    {
      label: 'Clients',
      href: '/customers',
      icon: <Users className="h-5 w-5" />,
    },
    {
      label: 'Rentabilité',
      href: '/profitability',
      icon: <TrendingUp className="h-5 w-5" />,
    },
    {
      label: 'Assistant vocal',
      href: '/voice-assistant',
      icon: <Mic2 className="h-5 w-5" />,
      feature: 'voice_assistant',
    },
    {
      label: 'Rapports',
      href: '/reports',
      icon: <FileText className="h-5 w-5" />,
    },
    {
      label: 'Abonnement',
      href: '/subscriptions',
      icon: <CreditCard className="h-5 w-5" />,
    },
    {
      label: 'Paramètres',
      href: '/settings',
      icon: <Settings className="h-5 w-5" />,
    },
  ];

  const adminItems: NavItem[] = [
    {
      label: 'Administration',
      href: '/admin',
      icon: <Shield className="h-5 w-5" />,
    },
  ];

  const toggleCollapse = () => setCollapsed(!collapsed);
  const toggleItem = (href: string) => {
    setExpandedItems((prev) =>
      prev.includes(href) ? prev.filter((h) => h !== href) : [...prev, href]
    );
  };

  const isActive = (href: string) => location.pathname.startsWith(href);
  const isItemExpanded = (href: string) => expandedItems.includes(href);

  return (
    <aside
      className={clsx(
        'flex flex-col h-full bg-white dark:bg-neutral-900 border-r border-neutral-200 dark:border-neutral-700 transition-all duration-300',
        collapsed ? 'w-16' : 'w-64'
      )}
    >
      {/* Logo */}
      <div className={clsx('flex items-center justify-between h-16 px-4 border-b border-neutral-200 dark:border-neutral-700', collapsed && 'justify-center')}>
        {!collapsed && (
          <NavLink to="/dashboard" className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-teal-500 flex items-center justify-center">
              <Building2 className="h-5 w-5 text-white" />
            </div>
            <span className="font-bold text-lg text-neutral-900 dark:text-neutral-50 truncate">
              Caba Business
            </span>
          </NavLink>
        )}
        {collapsed && (
          <NavLink to="/dashboard" className="p-2">
            <Building2 className="h-6 w-6 text-teal-500" />
          </NavLink>
        )}
        {!collapsed && (
          <button
            onClick={toggleCollapse}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
            aria-label="Réduire la barre latérale"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Workspace Info */}
      {!collapsed && currentWorkspace && (
        <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-700">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-1">
            Espace de travail
          </p>
          <p className="text-sm font-medium text-neutral-900 dark:text-neutral-50 truncate">
            {currentWorkspace.name}
          </p>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" role="navigation" aria-label="Navigation principale">
        {navigation.map((item) => {
          const isActiveRoute = isActive(item.href);
          const hasChildren = item.children && item.children.length > 0;
          const isExpanded = isItemExpanded(item.href);

          // Check feature access
          if (item.feature && !checkFeatureAccess(item.feature)) {
            return null;
          }

          return (
            <div key={item.href}>
              {hasChildren ? (
                <div>
                  <button
                    onClick={() => toggleItem(item.href)}
                    className={clsx(
                      'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                      isActiveRoute
                        ? 'bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300'
                        : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    )}
                    aria-expanded={isExpanded}
                  >
                    <span className="flex-shrink-0 w-5 h-5 flex items-center justify-center">
                      {item.icon}
                    </span>
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge && (
                      <span className="ml-auto px-2 py-0.5 text-xs font-medium bg-teal-100 text-teal-700 rounded-full dark:bg-teal-900/30 dark:text-teal-300">
                        {item.badge}
                      </span>
                    )}
                    <ChevronRight
                      className={clsx(
                        'h-4 w-4 flex-shrink-0 transition-transform',
                        isExpanded && 'rotate-90'
                      )}
                    />
                  </button>
                  {isExpanded && (
                    <div className="mt-1 ml-8 space-y-1 border-l-2 border-teal-200 dark:border-teal-800 pl-2">
                      {item.children?.map((child) => (
                        <NavLink
                          key={child.href}
                          to={child.href}
                          className={({ isActive }) =>
                            clsx(
                              'flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors',
                              isActive
                                ? 'bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300'
                                : 'text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                            )
                          }
                        >
                          {child.icon}
                          <span>{child.label}</span>
                        </NavLink>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <NavLink
                  to={item.href}
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                      collapsed
                        ? 'justify-center px-2'
                        : '',
                      isActive
                        ? 'bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300'
                        : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    )
                  }
                  aria-current={isActive(item.href) ? 'page' : undefined}
                >
                  <span className={clsx('flex-shrink-0 w-5 h-5 flex items-center justify-center', collapsed && 'mx-auto')}>
                    {item.icon}
                  </span>
                  {!collapsed && (
                    <>
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.badge && (
                        <span className="ml-auto px-2 py-0.5 text-xs font-medium bg-teal-100 text-teal-700 rounded-full dark:bg-teal-900/30 dark:text-teal-300">
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              )}
            </div>
          );
        })}
      </nav>

      {/* Admin Section */}
      {user?.hasRole?.('admin') && (
        <div className="border-t border-neutral-200 dark:border-neutral-700 pt-4 px-3">
          {!collapsed && (
            <p className="px-3 text-xs font-medium text-neutral-400 dark:text-neutral-500 uppercase tracking-wider mb-2">
              Administration
            </p>
          )}
          {adminItems.map((item) => (
            <NavLink
              key={item.href}
              to={item.href}
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                  collapsed ? 'justify-center px-2' : '',
                  isActive
                    ? 'bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300'
                    : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                )
              }
            >
              <span className="flex-shrink-0 w-5 h-5 flex items-center justify-center">{item.icon}</span>
              {!collapsed && <span>{item.label}</span>}
            </NavLink>
          ))}
        </div>
      )}

      {/* Footer - User Info */}
      <div className={clsx('p-4 border-t border-neutral-200 dark:border-neutral-700', collapsed && 'px-2')}>
        {!collapsed && user && (
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-teal-100 dark:bg-teal-900/30 flex items-center justify-center flex-shrink-0">
              <span className="text-sm font-medium text-teal-700 dark:text-teal-300">
                {user.first_name?.[0]}{user.last_name?.[0]}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-neutral-900 dark:text-neutral-50 truncate">
                {user.first_name} {user.last_name}
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                {currentWorkspace?.name || 'Aucun espace'}
              </p>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

// Simple feature check - in real app, this would use the workspace context
function checkFeatureAccess(feature: string): boolean {
  // For now, return true - actual check would be in the WorkspaceContext
  return true;
}