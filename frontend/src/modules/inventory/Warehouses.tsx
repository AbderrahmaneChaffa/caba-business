import { useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil, Plus } from 'lucide-react';
import { z } from 'zod';
import { inventoryApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { DeleteButton } from '../../shared/components/DeleteButton';
import { Dotted } from '../../shared/components/Dotted';
import { EmptyState } from '../../shared/components/EmptyState';
import { Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { QueryView } from '../../shared/components/QueryView';
import { StatusBadge } from '../../shared/components/StatusFilter';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useStockActions, useWarehouses } from '../../shared/hooks/useStock';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Warehouse } from '../../shared/types';
import { optionalText, requiredText, textOrNull } from '../../shared/utils/forms';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';

export function Warehouses() {
  const { t } = useI18n();
  const canManage = usePermissions()('manage_warehouses');
  const query = useWarehouses();
  const { act } = useStockActions();
  // « new » : dépôt à créer
  const [editing, setEditing] = useState<Warehouse | 'new' | null>(null);

  const add = canManage && (
    <Button variant="outline" onClick={() => setEditing('new')}>
      <Plus className="h-4 w-4" aria-hidden="true" />
      {t('warehouse.add')}
    </Button>
  );

  return (
    <div className="max-w-3xl space-y-4">
      <QueryView query={query}>
        {(warehouses) =>
          warehouses.length === 0 ? (
            <EmptyState title={t('warehouse.empty')} action={add}>
              {t('warehouse.emptyHint')}
            </EmptyState>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className={`max-w-prose ${muted}`}>{t('warehouse.hint')}</p>
                {add}
              </div>
              <ul
                aria-label={t('stock.tab.warehouses')}
                className="card divide-y divide-neutral-200 dark:divide-neutral-800"
              >
                {warehouses.map((warehouse) => (
                  <li
                    key={warehouse.id}
                    className="flex items-center justify-between gap-4 px-4 py-3 sm:px-5"
                  >
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="break-words font-medium">{warehouse.name}</span>
                        {warehouse.is_default && (
                          <span className="badge-secondary">{t('warehouse.default')}</span>
                        )}
                        {!warehouse.is_active && <StatusBadge active={false} />}
                      </p>
                      <p className={`break-words ${muted}`}>
                        <Dotted
                          parts={[
                            t('warehouse.products', { count: warehouse.products_count }),
                            warehouse.city,
                            warehouse.manager_name,
                            warehouse.manager_phone,
                          ]}
                        />
                      </p>
                    </div>
                    {canManage && (
                      <span className="flex shrink-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t('common.editItem', { name: warehouse.name })}
                          onClick={() => setEditing(warehouse)}
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        {!warehouse.is_default && (
                          <DeleteButton
                            compact
                            name={warehouse.name}
                            onDelete={async () => {
                              const done = await act((workspaceId) =>
                                inventoryApi.removeWarehouse(workspaceId, warehouse.id)
                              );
                              if (done) toast.success(t('common.deleted'));
                            }}
                          />
                        )}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )
        }
      </QueryView>
      {editing && (
        <WarehouseForm
          {...(editing !== 'new' && { warehouse: editing })}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function WarehouseForm({ warehouse, onClose }: { warehouse?: Warehouse; onClose: () => void }) {
  const { t } = useI18n();
  const { run } = useStockActions();
  const { register, submit, watch, formError, formState } = useApiForm(
    z.object({
      name: requiredText(t, 100),
      city: optionalText(t, 100),
      address: optionalText(t, 255),
      manager_name: optionalText(t, 100),
      manager_phone: optionalText(t, 50),
      is_default: z.boolean(),
      is_active: z.boolean(),
    }),
    {
      name: warehouse?.name ?? '',
      city: warehouse?.city ?? '',
      address: warehouse?.address ?? '',
      manager_name: warehouse?.manager_name ?? '',
      manager_phone: warehouse?.manager_phone ?? '',
      is_default: warehouse?.is_default ?? false,
      is_active: warehouse?.is_active ?? true,
    }
  );
  const { errors, isSubmitting } = formState;
  const onSubmit = submit(async (values) => {
    await run((workspaceId) =>
      inventoryApi.saveWarehouse(workspaceId, warehouse?.id, {
        name: values.name,
        city: textOrNull(values.city),
        address: textOrNull(values.address),
        manager_name: textOrNull(values.manager_name),
        manager_phone: textOrNull(values.manager_phone),
        is_default: values.is_default,
        is_active: values.is_active,
      })
    );
    toast.success(t('common.saved'));
    onClose();
  });

  return (
    <Modal title={t(warehouse ? 'warehouse.edit' : 'warehouse.add')} onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        <Field label={t('common.name')} error={errors.name?.message} {...register('name')} />
        <Field label={t('warehouse.city')} error={errors.city?.message} {...register('city')} />
        <Field
          label={t('common.address')}
          error={errors.address?.message}
          {...register('address')}
        />
        <Field
          label={t('warehouse.manager')}
          error={errors.manager_name?.message}
          {...register('manager_name')}
        />
        <Field
          label={t('warehouse.managerPhone')}
          type="tel"
          dir="ltr"
          error={errors.manager_phone?.message}
          {...register('manager_phone')}
        />
        {!warehouse?.is_default && (
          <div className="flex flex-col">
            <CheckboxField label={t('warehouse.makeDefault')} {...register('is_default')} />
            {warehouse && !watch('is_default') && (
              <CheckboxField label={t('warehouse.active')} {...register('is_active')} />
            )}
          </div>
        )}
        {formError && <Alert tone="error">{formError}</Alert>}
        <Button type="submit" fullWidth loading={isSubmitting}>
          {t('common.save')}
        </Button>
      </form>
    </Modal>
  );
}
