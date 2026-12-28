import { useEffect, useRef, type ReactNode } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { useSearchParams } from 'react-router-dom';
import { useI18n } from '../i18n/I18nProvider';

export interface Section {
  id: string;
  label: string;
  /** Faux si le membre n'a pas la permission de la consulter. */
  visible: boolean;
  content: ReactNode;
}

/** Onglets d'une page. L'onglet ouvert reste dans l'adresse ; en changer efface les filtres du précédent. */
export function SectionTabs({ label, sections }: { label: string; sections: Section[] }) {
  const { isRTL } = useI18n();
  const [params, setParams] = useSearchParams();
  const visible = sections.filter((section) => section.visible);
  const current = visible.find(({ id }) => id === params.get('tab')) ?? visible[0];

  // Sur un téléphone, l'onglet ouvert peut être hors de la barre
  const list = useRef<HTMLDivElement>(null);
  const currentId = current?.id;
  useEffect(() => {
    const bar = list.current;
    const tab = bar?.querySelector<HTMLElement>('[data-state=active]');
    if (!bar || !tab) return;
    const { left, right } = tab.getBoundingClientRect();
    const edges = bar.getBoundingClientRect();
    if (right > edges.right) bar.scrollLeft += right - edges.right;
    else if (left < edges.left) bar.scrollLeft += left - edges.left;
  }, [currentId]);

  return (
    <Tabs.Root
      value={current?.id ?? ''}
      onValueChange={(tab) => setParams({ tab }, { replace: true })}
      dir={isRTL ? 'rtl' : 'ltr'}
    >
      {visible.length > 1 && (
        <Tabs.List
          ref={list}
          aria-label={label}
          className="mb-6 flex gap-1 overflow-x-auto border-b border-neutral-200 dark:border-neutral-700"
        >
          {visible.map(({ id, label: name }) => (
            <Tabs.Trigger
              key={id}
              value={id}
              className="min-h-11 whitespace-nowrap border-b-2 border-transparent px-3 text-sm font-medium text-neutral-600 hover:text-neutral-900 data-[state=active]:border-teal-600 data-[state=active]:text-neutral-900 in-market:data-[state=active]:border-market-600 dark:text-neutral-400 dark:hover:text-white dark:data-[state=active]:border-teal-400 dark:data-[state=active]:text-white dark:in-market:data-[state=active]:border-market-400"
            >
              {name}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      )}
      {visible.map(({ id, content }) => (
        <Tabs.Content key={id} value={id} className="focus-visible:outline-none">
          {content}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
