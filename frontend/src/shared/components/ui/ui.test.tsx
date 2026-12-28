import { useState, type ReactNode } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { choicesOf, choose } from '../../../test/choose';
import { I18nProvider } from '../../i18n/I18nProvider';
import { parseFullDate, parseTypedDate } from '../../utils/dates';
import { Button } from '../Button';
import { DateField, DateTimeField } from '../DateField';
import { Filter } from '../Filters';
import { Modal } from '../Modal';
import { ComboboxField, MultiSelectField, SelectField } from '../SelectField';
import { searchOptions, type Option, type OptionSource } from './options';

const option = (value: string, label: string, more: Partial<Option> = {}): Option => ({
  value,
  label,
  ...more,
});
const COUNTRIES = [
  option('', 'Non précisé'),
  option('CN', 'Chine', { group: 'Habituels' }),
  option('TR', 'Turquie', { group: 'Habituels' }),
  option('DZ', 'Algérie', { group: 'Autres', keywords: 'الجزائر' }),
  option('EG', 'Égypte', { group: 'Autres' }),
  option('ES', 'Espagne', { group: 'Autres' }),
  option('FR', 'France', { group: 'Autres' }),
  option('GR', 'Grèce', { group: 'Autres' }),
  option('ID', 'Indonésie', { group: 'Autres' }),
  option('IT', 'Italie', { group: 'Autres' }),
];
const STATUSES = [option('draft', 'Brouillon'), option('active', 'Active')];

const show = (children: ReactNode) => {
  const user = userEvent.setup();
  return { user, ...render(<I18nProvider>{children}</I18nProvider>) };
};

const schema = z.object({
  country: z.string().min(1, 'Choisissez un pays.'),
  status: z.string(),
  date: z.string().min(1, 'Date obligatoire.'),
  zones: z.array(z.string()),
});
type Values = z.infer<typeof schema>;

function Form({
  values,
  countries = COUNTRIES,
  source,
  onSubmit = () => {},
}: {
  values?: Partial<Values>;
  countries?: Option[];
  source?: OptionSource;
  onSubmit?: (values: Values) => void;
}) {
  const { register, handleSubmit, setValue, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { country: '', status: 'draft', date: '', zones: [], ...values },
  });
  const { errors } = formState;
  return (
    <form onSubmit={(event) => void handleSubmit(onSubmit)(event)} noValidate>
      <ComboboxField
        label="Pays"
        options={countries}
        source={source}
        error={errors.country?.message}
        {...register('country')}
      />
      <SelectField label="Statut" options={STATUSES} {...register('status')} />
      <DateField label="Date" max="2026-12-28" error={errors.date?.message} {...register('date')} />
      <MultiSelectField label="Zones" options={COUNTRIES.slice(1)} {...register('zones')} />
      <Button onClick={() => setValue('country', 'TR')}>Proposer</Button>
      <Button type="submit">Enregistrer</Button>
    </form>
  );
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-28T10:00:00Z'), toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('recherche dans une liste', () => {
  const found = (search: string) => searchOptions(COUNTRIES, search).map(({ value }) => value);

  it('ignore accents et majuscules, et met d’abord ce qui commence ainsi', () => {
    expect(found('egy')).toEqual(['EG']);
    expect(found('E')).toEqual(['EG', 'ES', 'CN', 'TR', 'DZ', 'FR', 'GR', 'ID', 'IT']);
    expect(found('zzz')).toEqual([]);
  });

  it('trouve un mot arabe sans se soucier de ses variantes', () => {
    expect(found('الجزاير')).toEqual(['DZ']);
    expect(found('جزائر')).toEqual(['DZ']);
    const cities = [option('1', 'قسنطينة'), option('2', 'الأغواط'), option('3', 'وهران')];
    expect(searchOptions(cities, 'قسنطينه').map(({ value }) => value)).toEqual(['1']);
    expect(searchOptions(cities, 'الاغواط').map(({ value }) => value)).toEqual(['2']);
  });
});

describe('dates tapées', () => {
  it('comprend une date écrite en entier', () => {
    expect(parseFullDate('28/12/2026')).toBe('2026-12-28');
    expect(parseFullDate('28122026')).toBe('2026-12-28');
    expect(parseFullDate('2026-12-28')).toBe('2026-12-28');
    expect(parseFullDate('٢٨/١٢/٢٠٢٦')).toBe('2026-12-28');
    expect(parseFullDate('31/02/2026')).toBeNull();
    expect(parseFullDate('28/12')).toBeNull();
  });

  it('complète une date abrégée avec l’année en cours', () => {
    expect(parseTypedDate('5/1', '2026-12-28')).toBe('2026-01-05');
    expect(parseTypedDate('5.1.27', '2026-12-28')).toBe('2027-01-05');
    expect(parseTypedDate('050127', '2026-12-28')).toBe('2027-01-05');
    expect(parseTypedDate('demain', '2026-12-28')).toBeNull();
  });
});

describe('dans un formulaire', () => {
  it('envoie les mêmes valeurs qu’une liste native, et montre les valeurs de départ', async () => {
    const submitted = vi.fn();
    const { user } = show(
      <Form values={{ country: 'CN', status: 'active', date: '2026-12-01' }} onSubmit={submitted} />
    );
    expect(screen.getByLabelText('Pays')).toHaveTextContent('Chine');
    expect(screen.getByLabelText('Statut')).toHaveTextContent('Active');
    expect(screen.getByLabelText('Date')).toHaveValue('01/12/2026');

    await choose(user, screen.getByLabelText('Pays'), 'Italie');
    await choose(user, screen.getByLabelText('Statut'), 'draft');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(submitted).toHaveBeenCalledTimes(1));
    expect(submitted.mock.calls[0]?.[0]).toEqual({
      country: 'IT',
      status: 'draft',
      date: '2026-12-01',
      zones: [],
    });
  });

  it('montre l’erreur sous le champ et y ramène', async () => {
    const { user } = show(<Form />);
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('Choisissez un pays.')).toBeInTheDocument();
    const field = screen.getByLabelText('Pays');
    expect(field).toHaveFocus();
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription('Choisissez un pays.');
  });

  it('suit une valeur proposée par le formulaire', async () => {
    const { user } = show(<Form />);
    await user.click(screen.getByRole('button', { name: 'Proposer' }));
    expect(screen.getByLabelText('Pays')).toHaveTextContent('Turquie');
  });

  it('garde une valeur dont la liste n’est pas encore arrivée', async () => {
    const waiting = { isPending: true, isError: false, refetch: vi.fn() };
    const ready = { ...waiting, isPending: false };
    const { rerender } = show(<Form values={{ country: 'FR' }} countries={[]} source={waiting} />);
    expect(screen.getByLabelText('Pays')).toHaveTextContent('Chargement…');
    rerender(
      <I18nProvider>
        <Form values={{ country: 'FR' }} source={ready} />
      </I18nProvider>
    );
    expect(screen.getByLabelText('Pays')).toHaveTextContent('France');
  });
});

describe('liste avec recherche', () => {
  it('se remplit entièrement au clavier', async () => {
    const { user } = show(<Form />);
    await user.tab();
    expect(screen.getByLabelText('Pays')).toHaveFocus();
    // Une lettre ouvre la liste et commence la recherche
    await user.keyboard('gre');
    expect(await screen.findByPlaceholderText('Rechercher…')).toHaveValue('gre');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    await user.keyboard('{Enter}');
    expect(screen.getByLabelText('Pays')).toHaveTextContent('Grèce');
    expect(screen.getByLabelText('Pays')).toHaveFocus();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await user.keyboard('{ArrowDown}');
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    await user.keyboard('{ArrowDown}{Enter}');
    expect(screen.getByLabelText('Pays')).toHaveTextContent('Indonésie');
  });

  it('dit quand rien ne correspond, et ne change rien si l’on referme', async () => {
    const { user } = show(<Form values={{ country: 'CN' }} />);
    await user.click(screen.getByLabelText('Pays'));
    await user.type(await screen.findByPlaceholderText('Rechercher…'), 'zzz');
    expect(await screen.findByText('Aucun résultat')).toBeInTheDocument();
    await user.keyboard('{Enter}{Escape}');
    expect(screen.getByLabelText('Pays')).toHaveTextContent('Chine');
  });

  it('propose de réessayer quand la liste ne se charge pas, et le dit quand elle est vide', async () => {
    const refetch = vi.fn();
    const { user, rerender } = show(
      <Form countries={[]} source={{ isPending: false, isError: true, refetch }} />
    );
    await user.click(screen.getByLabelText('Pays'));
    expect(await screen.findByRole('alert')).toHaveTextContent('n’a pas pu être chargée');
    await user.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(refetch).toHaveBeenCalledTimes(1);
    rerender(
      <I18nProvider>
        <Form countries={[]} source={{ isPending: false, isError: false, refetch }} />
      </I18nProvider>
    );
    expect(await screen.findByText('Rien à choisir pour le moment.')).toBeInTheDocument();
  });

  it('se ferme sans fermer la fenêtre qui la contient', async () => {
    const onClose = vi.fn();
    const { user } = show(
      <Modal title="Nouveau fournisseur" onClose={onClose}>
        <Form />
      </Modal>
    );
    await choicesOf(user, screen.getByLabelText('Pays'));
    await choicesOf(user, screen.getByLabelText('Statut'));
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('demande de préciser la recherche plutôt que d’afficher des milliers de lignes', async () => {
    const many = Array.from({ length: 1000 }, (_, index) =>
      option(`c${index}`, `Client ${String(index).padStart(4, '0')}`)
    );
    const { user } = show(<Form countries={many} values={{ country: 'c900' }} />);
    await user.click(screen.getByLabelText('Pays'));
    expect(await screen.findByText('Encore 800 : précisez votre recherche.')).toBeInTheDocument();
    // Ce qui est choisi reste visible, même au-delà de la limite
    expect(screen.getByRole('option', { name: 'Client 0900' })).toBeInTheDocument();
  });

  it('s’ouvre en bas de l’écran sur un téléphone, sans faire surgir le clavier', async () => {
    const media = window.matchMedia;
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      ...media(query),
      matches: query.includes('max-width'),
    }));
    const { user } = show(<Form />);
    await user.click(screen.getByLabelText('Pays'));
    const sheet = await screen.findByRole('dialog', { name: 'Pays' });
    expect(within(sheet).getByRole('button', { name: 'Fermer' })).toBeInTheDocument();
    expect(within(sheet).getByPlaceholderText('Rechercher…')).not.toHaveFocus();
    await user.click(within(sheet).getByRole('option', { name: 'Espagne' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Pays')).toHaveTextContent('Espagne');
  });

  it('parle arabe et se lit de droite à gauche', async () => {
    localStorage.setItem('locale', 'ar');
    const { user } = show(<Form />);
    await user.click(screen.getByLabelText('Pays'));
    expect(await screen.findByPlaceholderText('بحث…')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByLabelText('Statut'));
    expect(await screen.findByRole('listbox')).toHaveAttribute('dir', 'rtl');
  });
});

describe('plusieurs choix', () => {
  it('coche sans refermer, garde l’ordre de la liste, coche et décoche tout', async () => {
    const submitted = vi.fn();
    const { user } = show(
      <Form values={{ country: 'CN', date: '2026-12-01' }} onSubmit={submitted} />
    );
    const field = screen.getByLabelText('Zones');
    expect(field).toHaveTextContent('Choisir…');
    await user.click(field);
    await user.click(await screen.findByRole('option', { name: 'Italie' }));
    await user.click(screen.getByRole('option', { name: 'Chine' }));
    expect(screen.getByRole('option', { name: 'Chine' })).toHaveAttribute('aria-checked', 'true');
    await user.keyboard('{Escape}');
    expect(field).toHaveTextContent('Chine, Italie');

    await user.click(field);
    await user.click(await screen.findByRole('button', { name: 'Tout cocher' }));
    await user.keyboard('{Escape}');
    expect(field).toHaveTextContent('9 choisis');
    await user.click(field);
    await user.click(await screen.findByRole('button', { name: 'Tout décocher' }));
    await user.click(screen.getByRole('option', { name: 'Grèce' }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(submitted).toHaveBeenCalled());
    expect(submitted.mock.calls[0]?.[0]).toMatchObject({ zones: ['GR'] });
  });
});

describe('date', () => {
  it('se tape en entier ou en abrégé', async () => {
    const submitted = vi.fn();
    const { user } = show(<Form values={{ country: 'CN' }} onSubmit={submitted} />);
    const field = screen.getByLabelText('Date');
    await user.type(field, '05122026');
    expect(field).toHaveValue('05/12/2026');
    await user.clear(field);
    await user.type(field, '7/12{Enter}');
    expect(field).toHaveValue('07/12/2026');
    await waitFor(() => expect(submitted).toHaveBeenCalled());
    expect(submitted.mock.calls[0]?.[0]).toMatchObject({ date: '2026-12-07' });
  });

  it('signale un jour qui n’existe pas au lieu de l’envoyer', async () => {
    const submitted = vi.fn();
    const { user } = show(
      <Form values={{ country: 'CN', date: '2026-12-01' }} onSubmit={submitted} />
    );
    const field = screen.getByLabelText('Date');
    await user.clear(field);
    await user.type(field, '31/02/2026');
    await user.tab();
    expect(
      await screen.findByText('Cette date n’existe pas. Écrivez-la ainsi : 28/12/2026.')
    ).toBeInTheDocument();
    expect(field).toHaveValue('31/02/2026');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(field).toHaveFocus());
    expect(submitted).not.toHaveBeenCalled();
  });

  it('se choisit dans le calendrier, dans ses limites', async () => {
    const { user } = show(<Form values={{ date: '2026-12-10' }} />);
    await user.click(screen.getByRole('button', { name: 'Ouvrir le calendrier : Date' }));
    const selected = await screen.findByRole('button', { name: /10 décembre 2026.*sélectionn/i });
    await waitFor(() => expect(selected).toHaveFocus());
    expect(screen.getByRole('button', { name: /29 décembre 2026/ })).toBeDisabled();
    await user.keyboard('{ArrowRight}{Enter}');
    expect(screen.getByLabelText('Date')).toHaveValue('11/12/2026');
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ouvrir le calendrier : Date' }));
    await user.click(await screen.findByRole('button', { name: 'Aujourd’hui' }));
    expect(screen.getByLabelText('Date')).toHaveValue('28/12/2026');
    await user.click(screen.getByRole('button', { name: 'Ouvrir le calendrier : Date' }));
    await user.click(await screen.findByRole('button', { name: 'Effacer' }));
    expect(screen.getByLabelText('Date')).toHaveValue('');
  });

  it('garde l’heure à côté de la date', async () => {
    const seen = vi.fn();
    function Page() {
      const [value, setValue] = useState('2026-12-28T09:30');
      return (
        <DateTimeField
          label="À partir de"
          value={value}
          onChange={({ target }) => {
            seen(target.value);
            setValue(target.value);
          }}
        />
      );
    }
    const { user } = show(<Page />);
    expect(screen.getByLabelText('Heure : À partir de')).toHaveValue('09:30');
    await user.clear(screen.getByLabelText('À partir de'));
    expect(seen).toHaveBeenLastCalledWith('');
    await user.type(screen.getByLabelText('À partir de'), '01/01/2027');
    expect(seen).toHaveBeenLastCalledWith('2027-01-01T00:00');
  });
});

describe('filtre', () => {
  it('passe à la recherche quand la liste devient longue', async () => {
    const onChange = vi.fn();
    const filter = (options: Option[]) => (
      <I18nProvider>
        <Filter label="Client" all="Tous" value="" options={options} onChange={onChange} />
      </I18nProvider>
    );
    const user = userEvent.setup();
    const { rerender } = render(filter(COUNTRIES.slice(1, 4)));
    await user.click(screen.getByLabelText('Client'));
    await screen.findByRole('listbox');
    expect(screen.queryByPlaceholderText('Rechercher…')).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    rerender(filter(COUNTRIES.slice(1)));
    await user.click(screen.getByLabelText('Client'));
    await user.type(await screen.findByPlaceholderText('Rechercher…'), 'fran{Enter}');
    expect(onChange).toHaveBeenCalledWith('FR');
  });
});
