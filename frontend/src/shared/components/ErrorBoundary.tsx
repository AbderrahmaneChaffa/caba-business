import { Component, type ErrorInfo, type ReactNode } from 'react';
import { isLocale, type Locale } from '../i18n/I18nProvider';
import { ar } from '../i18n/messages/ar';
import { en } from '../i18n/messages/en';
import { fr } from '../i18n/messages/fr';
import { Button } from './Button';
import { StatusPage } from './StatusPage';

const MESSAGES = { fr, ar, en };

/**
 * Dernier recours quand le rendu échoue. Placé au-dessus des fournisseurs, il ne peut utiliser
 * aucun contexte React : la langue est lue sur le document.
 */
export default class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erreur de rendu :', error, info.componentStack);
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const { lang } = document.documentElement;
    const locale: Locale = isLocale(lang) ? lang : 'fr';
    const messages = MESSAGES[locale];
    return (
      <StatusPage
        title={messages['crash.title']}
        actions={
          <Button onClick={() => window.location.reload()}>{messages['crash.reload']}</Button>
        }
      >
        <p>{messages['crash.text']}</p>
        {import.meta.env.DEV && (
          <pre
            dir="ltr"
            className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-neutral-100 p-4 text-xs dark:bg-neutral-900"
          >
            {error.stack ?? error.message}
          </pre>
        )}
      </StatusPage>
    );
  }
}
