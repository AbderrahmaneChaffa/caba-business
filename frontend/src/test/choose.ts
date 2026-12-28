import { screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

/** Libellé d'une possibilité, sans le code ou le symbole affiché à côté. */
const labelOf = (option: HTMLElement) =>
  option.querySelector('.truncate')?.textContent ?? option.textContent ?? '';

/**
 * Choisit dans une liste comme le ferait l'utilisateur : il l'ouvre, puis touche une possibilité, désignée par sa
 * valeur ou par son libellé.
 */
export async function choose(user: UserEvent, field: HTMLElement, wanted: string) {
  // La liste des rôles, par exemple, s'ouvre une fois chargée
  await waitFor(() => {
    if (field.matches(':disabled')) throw new Error('Liste encore désactivée');
  });
  await user.click(field);
  const list = within(await screen.findByRole('listbox'));
  const option = await waitFor(() => {
    const options = list.getAllByRole('option');
    const found =
      options.find((item) => item.dataset.option === wanted) ??
      options.find((item) => labelOf(item) === wanted);
    if (!found) throw new Error(`« ${wanted} » absent de : ${options.map(labelOf).join(', ')}`);
    return found;
  });
  await user.click(option);
}

/** Ce que propose une liste, une fois ouverte. Elle est refermée ensuite. */
export async function choicesOf(user: UserEvent, field: HTMLElement) {
  await user.click(field);
  const options = within(await screen.findByRole('listbox')).getAllByRole('option');
  const labels = options.map(labelOf);
  await user.keyboard('{Escape}');
  return labels;
}
