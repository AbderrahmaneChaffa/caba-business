import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { apiClient } from '../services/api';
import type { Dashboard, Plan, PlatformSettings, User, WorkspaceSummary } from '../shared/types';

export interface FakeRequest {
  method: string;
  url: string;
  body: Record<string, unknown>;
  params: Record<string, unknown>;
  /** Session annoncée à l'API : « new » avant la connexion. */
  session: string | undefined;
  language: string | undefined;
  /** Clé d'envoi d'une création. */
  key: string | undefined;
  /** Clé d'une commande de Caba Market. */
  orderKey: string | undefined;
}

export type Reply =
  | {
      status?: number;
      body?: unknown;
      /** Repère posé par l'API en ouvrant une session, avec le cookie du jeton que la page ne voit pas. */
      session?: string;
    }
  | 'network-error';
type Handler = Reply | ((request: FakeRequest) => Reply | Promise<Reply>);

/**
 * Remplace le transport HTTP, et lui seul : client, intercepteurs, stores et contextes testés
 * sont ceux de l'application. Une route non déclarée fait échouer le test.
 */
export function fakeApi(routes: Record<string, Handler>) {
  const requests: FakeRequest[] = [];

  apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const request: FakeRequest = {
      method: (config.method ?? 'get').toUpperCase(),
      url: config.url ?? '',
      body:
        // Un envoi de fichier n'est pas du JSON
        config.data instanceof FormData
          ? Object.fromEntries(config.data)
          : config.data
            ? (JSON.parse(config.data as string) as Record<string, unknown>)
            : {},
      params: (config.params ?? {}) as Record<string, unknown>,
      session: config.headers.get('X-Session')?.toString(),
      language: config.headers.get('Accept-Language')?.toString(),
      key: config.headers.get('Idempotency-Key')?.toString(),
      orderKey: config.headers.get('X-Order-Key')?.toString(),
    };
    requests.push(request);

    const handler = routes[`${request.method} ${request.url.split('?')[0]}`];
    if (!handler)
      throw new Error(`Route non déclarée dans le test : ${request.method} ${request.url}`);
    const reply = typeof handler === 'function' ? await handler(request) : handler;
    if (reply === 'network-error') throw new AxiosError('Network Error', 'ERR_NETWORK', config);
    if (reply.session) document.cookie = `caba_session_id=${reply.session}; Path=/`;

    const response = {
      status: reply.status ?? 200,
      data: reply.body ?? {},
      statusText: '',
      headers: new AxiosHeaders(),
      config,
    };
    if (response.status >= 400) {
      throw new AxiosError(`HTTP ${response.status}`, 'ERR_BAD_REQUEST', config, null, response);
    }
    return response;
  };

  return {
    requests,
    /** Sans les réglages publics de la plateforme, que lisent tous les écrans de compte. */
    accountRequests: () => requests.filter(({ url }) => url !== '/platform'),
    to: (route: string) =>
      requests.filter(({ method, url }) => `${method} ${url.split('?')[0]}` === route),
  };
}

export const apiError = (
  status: number,
  code: string,
  extra: Record<string, unknown> = {}
): Reply => ({
  status,
  body: { error: { code, message: code, ...extra } },
});

export const makeUser = (overrides: Partial<User> = {}): User => ({
  id: 'user-1',
  name: 'Amina Belkacem',
  email: 'amina@example.test',
  email_verified_at: '2026-12-01T10:00:00Z',
  avatar: null,
  phone: null,
  locale: 'fr',
  timezone: 'Africa/Algiers',
  is_active: true,
  last_login_at: null,
  two_factor_enabled: false,
  is_super_admin: false,
  account: 'merchant',
  current_workspace: null,
  ...overrides,
});

export const makeWorkspace = (overrides: Partial<WorkspaceSummary> = {}): WorkspaceSummary => ({
  id: 'ws-1',
  name: 'Atelier Belkacem',
  slug: 'atelier-belkacem',
  logo: null,
  status: 'trial',
  trial_ends_at: null,
  access: 'full',
  grace_ends_at: null,
  features: ['ai_extraction', 'voice_assistant', 'ocr', 'multi_currency'],
  role: 'owner',
  is_owner: true,
  permissions: ['view_suppliers', 'view_products', 'view_expenses'],
  default_currency: 'DZD',
  default_locale: 'fr',
  timezone: 'Africa/Algiers',
  ...overrides,
});

export const makeDashboard = (overrides: Partial<Dashboard> = {}): Dashboard => ({
  currency: 'DZD',
  overview: {
    revenue: { count: 0, total: '0.000000' },
    receivable: { count: 0, total: '0.000000' },
    purchases: { count: 0, total: '0.000000' },
    expenses: { count: 0, total: '0.000000' },
    margin: null,
  },
  stock: null,
  subscription: {
    plan: 'Starter',
    status: 'trial',
    trial_ends_at: new Date(Date.now() + 13.5 * 86_400_000).toISOString(),
  },
  recent_activity: [
    { type: 'workspace_created', label: 'Atelier Belkacem', at: '2026-12-20T09:30:00Z' },
  ],
  ...overrides,
});

export const PLANS: Plan[] = [
  {
    slug: 'starter',
    name: 'Starter',
    price_monthly: 990,
    price_yearly: 9900,
    currency: 'DZD',
    trial_days: 14,
    limits: { max_users: 3, max_trips: 20, max_products: 500 },
    features: { multi_currency: true, api_access: false },
  },
];

export const makePlatform = (overrides: Partial<PlatformSettings> = {}): PlatformSettings => ({
  registrations_open: true,
  support_email: null,
  support_phone: null,
  features: {
    voice_entry: 'available',
    invoice_reading: 'available',
    business_assistant: 'available',
    document_recognition: 'coming_soon',
    price_suggestions: 'coming_soon',
    online_store: 'available',
  },
  ...overrides,
});

/** Routes d'un compte vérifié, membre d'un seul espace. */
export const connectedRoutes = (user = makeUser()): Record<string, Handler> => ({
  'GET /plans': { body: { plans: PLANS } },
  'GET /announcements': { body: { data: [] } },
  'GET /platform': { body: { data: makePlatform() } },
  'GET /user': { body: { user } },
  'GET /workspaces': { body: { workspaces: [makeWorkspace()] } },
  'GET /workspaces/ws-1/dashboard': { body: makeDashboard() },
  'GET /workspaces/ws-1/notifications/count': { body: { data: { unread: 0 } } },
});
