import { useImperativeHandle, useMemo, useRef, useState, type ForwardedRef } from 'react';

/** Ce qu'un champ de sélection prête au formulaire : react-hook-form le traite comme un champ natif. */
export interface ControlHandle<T = string> {
  readonly name: string;
  readonly type: 'choice';
  value: T;
  focus: () => void;
}

export interface ControlEvent<T = string> {
  type: 'change' | 'blur';
  target: { name: string; value: T };
}

/** Accepte ce que rend `register('champ')`, ou une valeur tenue par la page (`value` et `onChange`). */
export interface ControlProps<T = string> {
  name?: string | undefined;
  value?: T | undefined;
  onChange?: ((event: ControlEvent<T>) => unknown) | undefined;
  onBlur?: ((event: ControlEvent<T>) => unknown) | undefined;
  disabled?: boolean | undefined;
}

/**
 * Valeur d'un champ de sélection. Un seul endroit la garde, que le formulaire l'écrive (valeur de départ,
 * proposition, remise à zéro) ou que l'utilisateur la choisisse.
 */
export function useControl<T>(
  ref: ForwardedRef<ControlHandle<T>>,
  { name = '', value, onChange, onBlur }: ControlProps<T>,
  empty: T,
  focus: () => void
) {
  const [inner, setInner] = useState<T>(empty);
  const current = value ?? inner;
  // Le formulaire relit la valeur pendant l'événement, avant le rendu suivant
  const live = useRef({ value: current, name, empty, focus });
  live.current = { value: current, name, empty, focus };

  // Toujours le même objet : react-hook-form rattache le champ à chaque changement de référence
  const handle = useMemo<ControlHandle<T>>(
    () => ({
      type: 'choice',
      get name() {
        return live.current.name;
      },
      get value() {
        return live.current.value;
      },
      set value(next: T) {
        const known = next ?? live.current.empty;
        live.current.value = known;
        setInner(known);
      },
      focus: () => live.current.focus(),
    }),
    []
  );
  useImperativeHandle(ref, () => handle, [handle]);

  return {
    value: current,
    change: (next: T) => {
      live.current.value = next;
      setInner(next);
      void onChange?.({ type: 'change', target: { name, value: next } });
    },
    blur: () => {
      void onBlur?.({ type: 'blur', target: { name, value: live.current.value } });
    },
  };
}
