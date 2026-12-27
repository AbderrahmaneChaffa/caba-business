import { useQuery } from '@tanstack/react-query';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { apiClient, queryKeys } from '../../services/api';
import { DashboardStats, TopProduct, TopCustomer, MonthlyTrend } from '../../shared/types';
import { Button } from '../../shared/components/Button';
import { ComingSoon } from '../../shared/components/ComingSoon';
import {
  ShoppingBag,
  Receipt,
  ShoppingCart,
  TrendingUp,
  Package,
  Users,
  ArrowUpRight,
  ArrowDownRight,
  DollarSign,
} from 'lucide-react';
import { clsx } from 'clsx';

interface StatCardProps {
  title: string;
  value: string | number;
  change?: number;
  icon: React.ReactNode;
  iconColor: string;
  trend?: 'up' | 'down' | 'neutral';
}

function StatCard({ title, value, change, icon, iconColor, trend = 'neutral' }: StatCardProps) {
  return (
    <div className="card card-hover">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-neutral-500 dark:text-neutral-400">{title}</p>
          <p className="text-2xl font-bold text-neutral-900 dark:text-neutral-50 mt-1">{value}</p>
        </div>
        <div className={clsx('w-12 h-12 rounded-xl flex items-center justify-center', iconColor)}>
          {icon}
        </div>
      </div>
      {change !== undefined && (
        <div className="mt-4 flex items-center gap-2">
          <span className={clsx(
            'text-sm font-medium',
            trend === 'up' ? 'text-profit-600 dark:text-profit-400' :
            trend === 'down' ? 'text-loss-600 dark:text-loss-400' :
            'text-neutral-500 dark:text-neutral-400'
          )}>
            {trend === 'up' ? <ArrowUpRight className="h-4 w-4" /> :
            trend === 'down' ? <ArrowDownRight className="h-4 w-4" /> :
            <span className="w-4 h-4" />}
            {change >= 0 ? '+' : ''}{change}%
          </span>
          <span className="text-xs text-neutral-400 dark:text-neutral-500">vs mois dernier</span>
        </div>
      )}
    </div>
  );
}

function EmptyState({ icon, title, description, action }: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="card p-8 text-center">
      <div className="w-16 h-16 mx-auto mb-4 bg-neutral-100 dark:bg-neutral-800 rounded-full flex items-center justify-center">
        {icon}
      </div>
      <h3 className="text-lg font-medium text-neutral-900 dark:text-neutral-50 mb-2">{title}</h3>
      <p className="text-neutral-500 dark:text-neutral-400 mb-4">{description}</p>
      {action}
    </div>
  );
}

export function Dashboard() {
  const { currentWorkspace } = useWorkspace();

  // Fetch dashboard stats
  const { data: stats, isLoading: statsLoading, error: statsError } = useQuery({
    queryKey: queryKeys.reports.dashboard({ workspaceId: currentWorkspace?.id }),
    queryFn: async () => {
      const response = await apiClient.get('/reports/dashboard');
      return response.data.data as DashboardStats;
    },
    enabled: !!currentWorkspace,
    staleTime: 1000 * 60 * 5,
  });

  // Fetch top products
  const { data: topProducts } = useQuery({
    queryKey: ['reports', 'top-products', currentWorkspace?.id],
    queryFn: async () => {
      const response = await apiClient.get('/reports/top-products');
      return response.data.data as TopProduct[];
    },
    enabled: !!currentWorkspace,
  });

  // Fetch top customers
  const { data: topCustomers } = useQuery({
    queryKey: ['reports', 'top-customers', currentWorkspace?.id],
    queryFn: async () => {
      const response = await apiClient.get('/reports/top-customers');
      return response.data.data as TopCustomer[];
    },
    enabled: !!currentWorkspace,
  });

  // Fetch monthly trends
  const { data: monthlyTrends } = useQuery({
    queryKey: ['reports', 'monthly-trends', currentWorkspace?.id],
    queryFn: async () => {
      const response = await apiClient.get('/reports/monthly-trends');
      return response.data.data as MonthlyTrend[];
    },
    enabled: !!currentWorkspace,
  });

  if (statsLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="card animate-pulse">
              <div className="h-4 bg-neutral-200 dark:bg-neutral-700 rounded w-1/4 mb-2" />
              <div className="h-8 bg-neutral-200 dark:bg-neutral-700 rounded w-1/2" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (statsError || !stats) {
    return (
      <EmptyState
        icon={<ShoppingBag className="h-10 w-10 text-neutral-400" />}
        title="Impossible de charger le tableau de bord"
        description="Une erreur est survenue lors du chargement des statistiques."
      />
    );
  }

  // Calculate trends (mock for now - would come from API in real implementation)
  const purchasesTrend = 12.5;
  const expensesTrend = -3.2;
  const revenueTrend = 8.7;
  const profitTrend = 15.3;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900 dark:text-neutral-50">
            Tableau de bord
          </h1>
          <p className="text-neutral-500 dark:text-neutral-400">
            Vue d'ensemble de votre activité
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm">
            <svg className="h-4 w-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Exporter
          </Button>
          <Button variant="primary" size="sm">
            <svg className="h-4 w-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Nouvel achat
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Achats du mois"
          value={stats.total_purchases?.toLocaleString('fr-FR') || '0'}
          change={purchasesTrend}
          icon={<ShoppingBag className="h-6 w-6" />}
          iconColor="bg-teal-100 text-teal-600 dark:bg-teal-900/30 dark:text-teal-400"
          trend="up"
        />
        <StatCard
          title="Dépenses du mois"
          value={stats.total_expenses?.toLocaleString('fr-FR') || '0'}
          change={expensesTrend}
          icon={<Receipt className="h-6 w-6" />}
          iconColor="bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400"
          trend="down"
        />
        <StatCard
          title="Chiffre d'affaires"
          value={`${(stats.total_revenue || 0).toLocaleString('fr-FR')} DZD`}
          change={revenueTrend}
          icon={<ShoppingCart className="h-6 w-6" />}
          iconColor="bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400"
          trend="up"
        />
        <StatCard
          title="Bénéfice net"
          value={`${(stats.total_profit || 0).toLocaleString('fr-FR')} DZD`}
          change={profitTrend}
          icon={<TrendingUp className="h-6 w-6" />}
          iconColor="bg-profit-100 text-profit-600 dark:bg-profit-900/30 dark:text-profit-400"
          trend="up"
        />
      </div>

      {/* Quick Actions */}
      <div className="card">
        <div className="card-header">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="card-title">Actions rapides</h2>
              <p className="card-description">Accès direct aux opérations courantes</p>
            </div>
          </div>
        </div>
        <div className="card-content">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Button variant="outline" className="h-20 flex flex-col items-center gap-2 p-4" onClick={() => window.location.href = '/purchases/new'}>
              <ShoppingBag className="h-6 w-6" />
              <span className="text-sm font-medium">Nouvel achat</span>
            </Button>
            <Button variant="outline" className="h-20 flex flex-col items-center gap-2 p-4" onClick={() => window.location.href = '/expenses/new'}>
              <Receipt className="h-6 w-6" />
              <span className="text-sm font-medium">Nouvelle dépense</span>
            </Button>
            <Button variant="outline" className="h-20 flex flex-col items-center gap-2 p-4" onClick={() => window.location.href = '/sales/new'}>
              <ShoppingCart className="h-6 w-6" />
              <span className="text-sm font-medium">Nouvelle vente</span>
            </Button>
            <Button variant="outline" className="h-20 flex flex-col items-center gap-2 p-4" onClick={() => window.location.href = '/products/new'}>
              <Package className="h-6 w-6" />
              <span className="text-sm font-medium">Nouveau produit</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Charts Section - Coming Soon placeholder */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Évolution mensuelle</h2>
            <p className="card-description">Chiffre d'affaires, achats et bénéfices</p>
          </div>
          <div className="card-content">
            {monthlyTrends && monthlyTrends.length > 0 ? (
              <div>
                <div className="h-64 flex items-end justify-around px-4">
                  {monthlyTrends.map((trend, index) => (
                    <div key={index} className="flex-1 flex flex-col items-center gap-2">
                      <div className="flex-1 flex items-end justify-center w-full">
                        <div
                          className="w-full bg-teal-500 rounded-t transition-all hover:bg-teal-600"
                          style={{ height: `${Math.max(20, (trend.revenue / (Math.max(...monthlyTrends.map(t => t.revenue)) || 1)) * 100)}%` }}
                        />
                      </div>
                      <span className="text-xs text-neutral-500 dark:text-neutral-400">{trend.month}</span>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-center gap-6 mt-4 text-sm">
                  <span className="flex items-center gap-1 text-teal-600 dark:text-teal-400">
                    <span className="w-3 h-3 rounded bg-teal-500" />
                    Revenus
                  </span>
                </div>
              </div>
            ) : (
              <EmptyState
                icon={<TrendingUp className="h-10 w-10 text-neutral-400" />}
                title="Aucune donnée disponible"
                description="Les tendances mensuelles apparaîtront ici une fois que vous aurez des transactions."
              />
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Répartition des coûts</h2>
            <p className="card-description">Par catégorie de dépenses</p>
          </div>
          <div className="card-content">
            <EmptyState
              icon={<DollarSign className="h-10 w-10 text-neutral-400" />}
              title="Graphique en développement"
              description="La répartition des coûts par catégorie sera disponible prochainement."
            />
          </div>
        </div>
      </div>

      {/* Top Products & Top Customers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <div className="card-header">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="card-title">Meilleurs produits</h2>
                <p className="card-description">Par chiffre d'affaires</p>
              </div>
            </div>
          </div>
          <div className="card-content">
            {topProducts && topProducts.length > 0 ? (
              <div className="space-y-3">
                {topProducts.slice(0, 5).map((product, index) => (
                  <div key={product.product_id} className="flex items-center gap-4 p-3 bg-neutral-50 dark:bg-neutral-800/50 rounded-lg">
                    <span className="w-8 h-8 rounded-lg bg-teal-100 dark:bg-teal-900/30 flex items-center justify-center text-teal-600 dark:text-teal-400 font-bold">
                      {index + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-neutral-900 dark:text-neutral-50 truncate">{product.product_name}</p>
                      <p className="text-sm text-neutral-500 dark:text-neutral-400">
                        {product.total_sold} vendus • {product.total_revenue.toLocaleString('fr-FR')} DZD
                      </p>
                    </div>
                    <span className="text-sm font-medium text-profit-600 dark:text-profit-400">
                      {product.profit_margin.toFixed(1)}% marge
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<Package className="h-10 w-10 text-neutral-400" />}
                title="Aucun produit vendu"
                description="Les meilleurs produits apparaîtront ici après vos premières ventes."
              />
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="card-title">Meilleurs clients</h2>
                <p className="card-description">Par montant d'achats</p>
              </div>
            </div>
          </div>
          <div className="card-content">
            {topCustomers && topCustomers.length > 0 ? (
              <div className="space-y-3">
                {topCustomers.slice(0, 5).map((customer, index) => (
                  <div key={customer.customer_id} className="flex items-center gap-4 p-3 bg-neutral-50 dark:bg-neutral-800/50 rounded-lg">
                    <span className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400 font-bold">
                      {index + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-neutral-900 dark:text-neutral-50 truncate">{customer.customer_name}</p>
                      <p className="text-sm text-neutral-500 dark:text-neutral-400">
                        {customer.total_purchases} achats • {customer.outstanding.toLocaleString('fr-FR')} DZD en cours
                      </p>
                    </div>
                    <span className="text-sm font-medium text-neutral-900 dark:text-neutral-50">
                      {customer.total_purchases.toLocaleString('fr-FR')} DZD
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<Users className="h-10 w-10 text-neutral-400" />}
                title="Aucun client"
                description="Les meilleurs clients apparaîtront ici après vos premières ventes."
              />
            )}
          </div>
        </div>
      </div>

      {/* Alerts & Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Alertes de stock</h2>
            <p className="card-description">Produits en dessous du seuil minimum</p>
          </div>
          <div className="card-content">
            <ComingSoon
              title="Alertes de stock"
              description="Cette section affichera les produits dont le stock est inférieur au seuil minimum défini."
              icon={<Package className="h-8 w-8" />}
              features={[
                'Seuil d\'alerte configurable par produit',
                'Notifications en temps réel',
                'Commande rapide de réapprovisionnement',
                'Historique des ruptures de stock'
              ]}
            />
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Factures en attente</h2>
            <p className="card-description">Paiements clients non réglés</p>
          </div>
          <div className="card-content">
            <ComingSoon
              title="Factures en attente"
              description="Cette section affichera les factures clients en attente de paiement."
              icon={<DollarSign className="h-8 w-8" />}
              features={[
                'Liste des factures impayées',
                'Relance automatique par email',
                'Suivi des échéances',
                'Export pour comptabilité'
              ]}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default Dashboard;