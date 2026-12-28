import { useMemo } from 'react';
import {
  Banknote,
  BadgeCheck,
  Briefcase,
  CreditCard,
  Landmark,
  Megaphone,
  Package,
  Plane,
  Receipt,
  Shield,
  Ship,
  Smartphone,
  Wallet,
  Warehouse as WarehouseIcon,
  type LucideIcon,
} from 'lucide-react';
import { CurrencyFlag, Flag } from '../components/ui/Flag';
import type { Option } from '../components/ui/options';
import type { Currency, ExpenseCategory, PaymentMethod, TripReference, Unit } from '../types';
import { useReferenceNames } from './useReferenceNames';

const PAYMENT_ICONS: Record<PaymentMethod['type'], LucideIcon> = {
  cash: Banknote,
  bank_transfer: Landmark,
  card: CreditCard,
  mobile: Smartphone,
  other: Wallet,
};

const EXPENSE_ICONS: Record<string, LucideIcon> = {
  'transport-shipping': Ship,
  'customs-duties': Landmark,
  insurance: Shield,
  'storage-warehousing': WarehouseIcon,
  'travel-accommodation': Plane,
  'bank-fees': CreditCard,
  'packaging-labeling': Package,
  'quality-control': BadgeCheck,
  'marketing-sales': Megaphone,
  'professional-services': Briefcase,
};

const symbol = (Icon: LucideIcon) => <Icon className="h-4 w-4" />;

/** Fiche connue par son nom et son code : fournisseur, client. */
interface Named {
  id: string;
  name: string;
  code?: string;
  phone?: string | null;
}

/** Transforme ce que rend l'API en choix de liste : nom dans la langue, drapeau, code, mots de recherche. */
export function useOptionBuilders() {
  const names = useReferenceNames();
  return useMemo(
    () => ({
      country: (code: string, group?: string): Option => ({
        value: code,
        label: names.country(code),
        icon: <Flag code={code} />,
        keywords: code,
        group,
      }),
      currency: (currency: Currency): Option => ({
        value: currency.id,
        label: `${currency.code} · ${names.currency(currency)}`,
        icon: <CurrencyFlag code={currency.code} />,
        keywords: currency.symbol ?? undefined,
      }),
      unit: (unit: Unit): Option => ({
        value: unit.id,
        label: names.unit(unit),
        hint: unit.symbol,
      }),
      named: ({ id, name, code, phone }: Named): Option => ({
        value: id,
        label: name,
        hint: code,
        keywords: phone ?? undefined,
      }),
      trip: ({ id, name, code }: TripReference): Option => ({
        value: id,
        label: name,
        hint: code,
      }),
      paymentMethod: (method: PaymentMethod): Option => ({
        value: method.id,
        label: names.paymentMethod(method),
        icon: symbol(PAYMENT_ICONS[method.type] ?? Wallet),
      }),
      expenseCategory: (category: ExpenseCategory): Option => ({
        value: category.id,
        label: names.expenseCategory(category),
        icon: symbol((category.slug && EXPENSE_ICONS[category.slug]) || Receipt),
      }),
    }),
    [names]
  );
}
