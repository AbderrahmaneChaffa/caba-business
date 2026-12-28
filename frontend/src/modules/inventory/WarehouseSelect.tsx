import { forwardRef } from 'react';
import { SelectField } from '../../shared/components/SelectField';
import type { ControlHandle, ControlProps } from '../../shared/components/ui/useControl';
import { useWarehouses } from '../../shared/hooks/useStock';
import { useI18n } from '../../shared/i18n/I18nProvider';

type WarehouseSelectProps = ControlProps & {
  className?: string;
  label?: string;
  error?: string | undefined;
  /** Liste complète, avec un choix vide. Sinon le champ disparaît s'il n'y a rien à choisir. */
  choose?: boolean;
};

/**
 * Dépôt en service. Celui par défaut vient en premier : laissé tel quel, c'est lui qui sert.
 * Un commerçant qui n'a qu'un dépôt ne voit donc jamais ce champ.
 */
export const WarehouseSelect = forwardRef<ControlHandle, WarehouseSelectProps>(
  function WarehouseSelect({ label, choose = false, ...props }, ref) {
    const { t } = useI18n();
    const warehouses = (useWarehouses().data ?? []).filter(({ is_active }) => is_active);
    if (!choose && warehouses.length < 2) return null;
    return (
      <SelectField
        ref={ref}
        label={label ?? t('stock.warehouse')}
        options={[
          ...(choose ? [{ value: '', label: t('common.choose') }] : []),
          ...warehouses.map(({ id, name, city, is_default }) => ({
            value: choose || !is_default ? id : '',
            label: name,
            hint: city ?? undefined,
          })),
        ]}
        {...props}
      />
    );
  }
);
