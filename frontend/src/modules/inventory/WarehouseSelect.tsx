import { forwardRef, type SelectHTMLAttributes } from 'react';
import { SelectField } from '../../shared/components/SelectField';
import { useWarehouses } from '../../shared/hooks/useStock';
import { useI18n } from '../../shared/i18n/I18nProvider';

type WarehouseSelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string;
  error?: string | undefined;
  /** Liste complète, avec un choix vide. Sinon le champ disparaît s'il n'y a rien à choisir. */
  choose?: boolean;
};

/**
 * Dépôt en service. Celui par défaut vient en premier : laissé tel quel, c'est lui qui sert.
 * Un commerçant qui n'a qu'un dépôt ne voit donc jamais ce champ.
 */
export const WarehouseSelect = forwardRef<HTMLSelectElement, WarehouseSelectProps>(
  function WarehouseSelect({ label, choose = false, ...props }, ref) {
    const { t } = useI18n();
    const warehouses = (useWarehouses().data ?? []).filter(({ is_active }) => is_active);
    if (!choose && warehouses.length < 2) return null;
    return (
      <SelectField
        ref={ref}
        label={label ?? t('stock.warehouse')}
        // La liste peut arriver après le formulaire : sans clé, la valeur initiale serait perdue
        key={warehouses.length}
        {...props}
      >
        {choose && <option value="">{t('common.choose')}</option>}
        {warehouses.map(({ id, name, is_default }) => (
          <option key={id} value={choose || !is_default ? id : ''}>
            {name}
          </option>
        ))}
      </SelectField>
    );
  }
);
