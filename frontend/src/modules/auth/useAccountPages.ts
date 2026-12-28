import { useLocation } from 'react-router-dom';

const BUSINESS = {
  isMarket: false,
  login: '/login',
  register: '/register',
  forgot: '/forgot-password',
  verify: '/verify-email',
  button: 'primary',
} as const;

const MARKET = {
  isMarket: true,
  login: '/market/login',
  register: '/market/register',
  forgot: '/market/forgot-password',
  verify: '/market/verify-email',
  button: 'market',
} as const;

/** Les pages de compte servent aux deux applications : chacune garde ses adresses et sa couleur. */
export const useAccountPages = () =>
  useLocation().pathname.startsWith('/market') ? MARKET : BUSINESS;
