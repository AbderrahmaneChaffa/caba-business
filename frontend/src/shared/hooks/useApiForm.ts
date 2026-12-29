import { useState } from 'react';
import { useForm, type DefaultValues, type FieldValues, type Path } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { ZodType } from 'zod';
import { toApiFailure } from '../../services/api';
import { useErrorMessage } from './useErrorMessage';

/**
 * Formulaire validé localement puis par l'API.
 *
 * Les erreurs 422 sont placées sous leur champ ; le reste, y compris une erreur 422 portant sur
 * un champ absent du formulaire, va dans `formError`.
 */
export function useApiForm<T extends FieldValues>(
  schema: ZodType<T, T>,
  defaultValues: DefaultValues<T>
) {
  const form = useForm<T>({ resolver: zodResolver(schema), defaultValues });
  const errorMessage = useErrorMessage();
  const [formError, setFormError] = useState<string | null>(null);

  const submit = (action: (values: T) => Promise<void>) =>
    form.handleSubmit(async (values) => {
      setFormError(null);
      try {
        await action(values);
      } catch (error) {
        const { fields } = toApiFailure(error);
        const entries = Object.entries(fields);
        // « contacts.0.name » porte sur le champ « contacts » du formulaire
        const isKnown = (field: string) => (field.split('.')[0] ?? '') in values;
        const known = entries.filter(([field]) => isKnown(field));
        known.forEach(([field, message], index) =>
          form.setError(field as Path<T>, { message }, { shouldFocus: index === 0 })
        );
        const orphan = entries.find(([field]) => !isKnown(field));
        if (orphan) setFormError(orphan[1]);
        else if (known.length === 0) setFormError(errorMessage(error));
      }
    });

  return { ...form, submit, formError, setFormError };
}
