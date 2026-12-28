import type {
  AdminOverview,
  AdminPlan,
  AdminSubscription,
  AdminUserDetails,
  AdminWorkspaceDetails,
  PlatformLog,
  SupportAccess,
  SystemState,
} from '../shared/types';

export const platformLog = (overrides: Partial<PlatformLog> = {}): PlatformLog => ({
  id: 'log-1',
  category: 'admin',
  event: 'subscription_updated',
  label: 'Import Atlas',
  reason: 'Virement reçu',
  details: {
    before: { plan: 'starter', status: 'trial' },
    after: { plan: 'pro', status: 'trial' },
  },
  ip_address: '10.0.0.7',
  target: { type: 'Subscription', id: 'sub-1' },
  user: { id: 'admin-1', name: 'Nora Plateforme', email: 'nora@example.test' },
  at: '2026-12-26T09:00:00Z',
  ...overrides,
});

export const supportAccess = (overrides: Partial<SupportAccess> = {}): SupportAccess => ({
  id: 'support-1',
  reason: 'Le coût affiché semble faux',
  status: 'pending',
  requested_by: 'Nora Plateforme',
  decided_by: null,
  decided_at: null,
  expires_at: null,
  created_at: '2026-12-26T09:00:00Z',
  ...overrides,
});

export const adminOverview = (overrides: Partial<AdminOverview> = {}): AdminOverview => ({
  users: { total: 14, verified: 13, suspended: 1, active: 9, recent: 6, customers: 2 },
  workspaces: {
    total: 11,
    by_status: { active: 5, trial: 4, suspended: 1, cancelled: 1 },
    recent: 4,
  },
  subscriptions: {
    by_plan: [
      { name: 'Free', slug: 'free', active: 1, trial: 0 },
      { name: 'Starter', slug: 'starter', active: 2, trial: 4 },
    ],
    expected_monthly: '2815.00',
    received_month: '1990.00',
    payments_waiting: 3,
    unpaid: 0,
    trials_ending: 2,
  },
  growth: Array.from({ length: 12 }, (_, week) => ({
    week: new Date(Date.UTC(2026, 9, 5 + week * 7)).toISOString().slice(0, 10),
    users: week === 11 ? 3 : week % 3,
    workspaces: week % 2,
  })),
  alerts: { failed_logins: 1, errors: 0, failed_jobs: 2 },
  ...overrides,
});

export const adminUser = (overrides: Partial<AdminUserDetails> = {}): AdminUserDetails => ({
  id: 'user-9',
  name: 'Samia Sahara',
  email: 'samia@example.test',
  account: 'merchant',
  is_active: true,
  is_super_admin: false,
  email_verified_at: '2026-11-01T09:00:00Z',
  two_factor_enabled: false,
  workspaces_count: 1,
  last_login_at: null,
  created_at: '2026-11-01T09:00:00Z',
  phone: null,
  locale: 'fr',
  timezone: 'Africa/Algiers',
  sessions: 0,
  workspaces: [
    { id: 'ws-9', name: 'Sahara Textile', role: 'owner', status: 'active', is_owner: true },
  ],
  logs: [],
  ...overrides,
});

export const adminSubscription = (
  overrides: Partial<AdminSubscription> = {}
): AdminSubscription => ({
  id: 'sub-9',
  workspace: { id: 'ws-9', name: 'Sahara Textile', owner: 'Samia Sahara' },
  plan: { id: 'plan-starter', slug: 'starter', name: 'Starter' },
  status: 'trial',
  billing_cycle: 'monthly',
  amount: '0.000000',
  currency: 'DZD',
  starts_at: '2026-12-20T09:00:00Z',
  ends_at: '2027-01-03T22:59:59Z',
  ...overrides,
});

export const adminWorkspace = (
  overrides: Partial<AdminWorkspaceDetails> = {}
): AdminWorkspaceDetails => ({
  id: 'ws-9',
  name: 'Sahara Textile',
  status: 'trial',
  owner: { id: 'user-9', name: 'Samia Sahara', email: 'samia@example.test' },
  plan: { slug: 'starter', name: 'Starter' },
  subscription_status: 'trial',
  ends_at: '2027-01-03T22:59:59Z',
  members_count: 1,
  created_at: '2026-12-20T09:00:00Z',
  usage: {
    users: { used: 1, maximum: 3 },
    trips: { used: 20, maximum: 20 },
    products: { used: 12, maximum: 500 },
    purchases: { used: 4, maximum: null },
    expenses: { used: 9, maximum: null },
    ai_tokens: { used: 1200, maximum: 50000 },
    storage_mb: { used: 0, maximum: 1000 },
  },
  last_activity_at: null,
  members: [
    {
      id: 'user-9',
      name: 'Samia Sahara',
      email: 'samia@example.test',
      role: 'owner',
      status: 'active',
    },
  ],
  subscriptions: [adminSubscription()],
  support: [],
  logs: [],
  ...overrides,
});

export const adminPlan = (overrides: Partial<AdminPlan> = {}): AdminPlan => ({
  id: 'plan-starter',
  slug: 'starter',
  name: 'Starter',
  description: null,
  price_monthly: '990.000000',
  price_yearly: '9900.000000',
  currency: 'DZD',
  trial_days: 14,
  limits: { max_users: 3, max_products: 500 },
  features: { trips: true, voice_assistant: false },
  is_active: true,
  subscribers: 6,
  ...overrides,
});

export const systemState = (overrides: Partial<SystemState> = {}): SystemState => ({
  services: {
    database: { ok: true, ms: 1 },
    redis: { ok: true, ms: 0 },
    queue: { ok: false, ms: null },
    storage: { ok: true, ms: 0 },
    worker: { ok: true, ms: null },
    scheduler: { ok: true, ms: null },
  },
  problems: ['queue', 'failed_jobs'],
  backups: null,
  assistant: { configured: true, month: 4200, day: 6, day_failed: 0, last_error: null },
  queue: { pending: 0, failed: 1 },
  database_mb: 21,
  documents_mb: 3,
  disk_free_gb: 120,
  migrations: { applied: 78, pending: 0 },
  versions: { php: '8.3.0', laravel: '13.46.0' },
  environment: 'local',
  debug: true,
  errors: [],
  failed_jobs: [
    { id: 'job-1', name: 'VerifyEmail', error: 'TransportException', at: '2026-12-26T09:00:00Z' },
  ],
  ...overrides,
});

export const page = <T>(data: T[]) => ({
  data,
  meta: { current_page: 1, last_page: 1, per_page: 25, total: data.length },
});
