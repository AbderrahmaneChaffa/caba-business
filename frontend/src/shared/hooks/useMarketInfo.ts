import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { marketApi, queryKeys } from '../../services/api';
import type { Option } from '../components/ui/options';
import { useI18n } from '../i18n/I18nProvider';
import type { MarketCategory } from '../types';

/** Wilayas, catégories publiques et ouverture de Caba Market. */
export const marketInfoQuery = { queryKey: queryKeys.market('info'), queryFn: marketApi.info };
export const useMarketInfo = () => useQuery(marketInfoQuery);

export function useMarketNames() {
  const { locale } = useI18n();
  const info = useMarketInfo();
  return useMemo(() => {
    const wilayas = info.data?.wilayas ?? [];
    const wilayaName = ({ name, name_ar }: { name: string; name_ar: string }) =>
      locale === 'ar' ? name_ar : name;
    const category = ({ name }: Pick<MarketCategory, 'name'>) => name[locale] || name.fr;
    return {
      source: info,
      category,
      /** « 16 · Alger » : en Algérie, on cite une wilaya par son numéro autant que par son nom. */
      wilaya: (code: number | null) => {
        const found = wilayas.find((wilaya) => wilaya.code === code);
        return found ? wilayaName(found) : '';
      },
      wilayaOptions: wilayas.map((wilaya): Option => ({
        value: String(wilaya.code),
        label: `${String(wilaya.code).padStart(2, '0')} · ${wilayaName(wilaya)}`,
        keywords: `${wilaya.code} ${wilaya.name} ${wilaya.name_ar}`,
      })),
      categoryOptions: (info.data?.categories ?? []).map((item): Option => ({
        value: item.id,
        label: category(item),
        keywords: Object.values(item.name).join(' '),
      })),
    };
  }, [info, locale]);
}
