import { useCallback } from 'react';
import { toApiFailure } from '../../services/api';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageId } from '../i18n/messages/fr';

const BY_CODE: Record<string, MessageId> = {
  CLAIM_NOT_POSSIBLE: 'error.claimNotPossible',
  CLAIM_TOO_LONG: 'error.claimTooLong',
  CASE_CLOSED: 'error.caseClosed',
  CATEGORY_IN_USE: 'error.categoryInUse',
  INVALID_CREDENTIALS: 'error.invalidCredentials',
  ACCOUNT_DEACTIVATED: 'error.accountDeactivated',
  EMAIL_NOT_VERIFIED: 'error.emailNotVerified',
  ACCESS_DENIED: 'error.accessDenied',
  TRIAL_EXPIRED: 'error.trialExpired',
  SUBSCRIPTION_EXPIRED: 'error.subscriptionExpired',
  PAYMENT_IN_REVIEW: 'error.paymentInReview',
  PLAN_TOO_SMALL: 'error.planTooSmall',
  PROOF_REQUIRED: 'error.proofRequired',
  WORKSPACE_SUSPENDED: 'error.workspaceSuspended',
  WORKSPACE_INACTIVE: 'error.workspaceSuspended',
  INVALID_PASSWORD: 'profile.passwordWrong',
  INVALID_TOKEN: 'reset.invalid',
  VALIDATION_ERROR: 'error.validation',
  NOT_FOUND: 'error.notFound',
  IN_USE: 'error.inUse',
  CONFLICT: 'error.conflict',
  QUOTA_EXCEEDED: 'error.quotaExceeded',
  READ_ONLY_REFERENCE: 'error.readOnlyReference',
  RATE_MISSING: 'error.rateMissing',
  PACKAGING_REQUIRED: 'error.packagingRequired',
  FRACTIONAL_QUANTITY: 'error.fractionalQuantity',
  TRIP_CANCELLED: 'error.tripCancelled',
  INVALID_TRANSITION: 'error.invalidTransition',
  ALREADY_CANCELLED: 'error.alreadyCancelled',
  PURCHASE_LOCKED: 'error.purchaseLocked',
  PURCHASE_NOT_ORDERED: 'error.purchaseNotOrdered',
  HAS_PAYMENTS: 'error.hasPayments',
  HAS_RETURNS: 'error.hasReturns',
  HAS_REFUNDS: 'error.hasRefunds',
  ALREADY_INVOICED: 'error.alreadyInvoiced',
  NOT_INVOICED: 'error.notInvoiced',
  HAS_INVOICE: 'error.hasInvoice',
  HAS_CREDIT_NOTES: 'error.hasCreditNotes',
  EMAIL_LIMIT_REACHED: 'error.emailLimit',
  SALE_LOCKED: 'error.saleLocked',
  SALE_NOT_CONFIRMED: 'error.saleNotConfirmed',
  INSUFFICIENT_STOCK: 'error.insufficientStock',
  STOCK_USED: 'error.stockUsed',
  STOCK_NOT_EMPTY: 'error.stockNotEmpty',
  DEFAULT_WAREHOUSE: 'error.defaultWarehouse',
  INVITATION_INVALID: 'invite.invalidText',
  INVITATION_OTHER_EMAIL: 'error.invitationOtherEmail',
  INVITATION_EXISTS: 'error.invitationExists',
  ALREADY_MEMBER: 'error.alreadyMember',
  CANNOT_MODIFY_SELF: 'error.cannotModifySelf',
  CANNOT_MODIFY_OWNER: 'error.cannotModifyOwner',
  CANNOT_REMOVE_OWNER: 'error.cannotModifyOwner',
  ROLE_IN_USE: 'error.roleInUse',
  INVALID_ROLE: 'error.invalidRole',
  TWO_FACTOR_REQUIRED: 'error.twoFactorRequired',
  INVALID_CODE: 'error.invalidCode',
  REGISTRATION_CLOSED: 'register.closed',
  CANNOT_MODIFY_ADMIN: 'error.cannotModifyAdmin',
  ALREADY_VERIFIED: 'error.alreadyVerified',
  SUPPORT_ALREADY_REQUESTED: 'error.supportRequested',
  SUPPORT_NOT_APPROVED: 'error.supportNotApproved',
  AI_UNAVAILABLE: 'error.assistantUnavailable',
  AI_QUOTA_EXCEEDED: 'error.assistantQuota',
  FEATURE_NOT_IN_PLAN: 'error.featureNotInPlan',
  FEATURE_COMING_SOON: 'error.featureSoon',
  REPORT_TOO_LONG: 'error.reportTooLong',
  STORE_MISSING: 'error.storeMissing',
  STORE_INCOMPLETE: 'error.storeIncomplete',
  LISTING_INCOMPLETE: 'error.listingIncomplete',
  LISTING_REMOVED: 'error.listingRemoved',
  LAST_IMAGE: 'error.lastImage',
  CART_CHANGED: 'error.cartChanged',
  TOO_MANY_ORDERS: 'error.tooManyOrders',
  TOO_MANY_ADDRESSES: 'error.tooManyAddresses',
  ORDER_OWNED: 'error.orderOwned',
  ORDER_ACCEPTED: 'error.orderAccepted',
  ORDER_CHANGED: 'error.orderChanged',
  MARKET_SALE: 'error.marketSale',
  STOCK_RESERVED: 'error.stockReserved',
  NETWORK: 'error.network',
  OFFLINE: 'offline.neverKept',
  STORAGE_REFUSED: 'offline.storageRefused',
  COOKIES_BLOCKED: 'error.cookiesBlocked',
  ALREADY_RECORDED: 'error.alreadyRecorded',
};

/** Traduit un code d'erreur de l'API, gardé sans l'erreur elle-même. */
export function useCodeMessage() {
  const { t } = useI18n();
  return useCallback((code: string) => t(BY_CODE[code] ?? 'error.server'), [t]);
}

/** Traduit une erreur de l'API en message affichable. */
export function useErrorMessage() {
  const { t } = useI18n();
  return useCallback(
    (error: unknown) => {
      const { code, status, retryAfter } = toApiFailure(error);
      if (status === 429) return t('error.rateLimited', { seconds: retryAfter ?? 60 });
      return t(BY_CODE[code] ?? 'error.server');
    },
    [t]
  );
}
