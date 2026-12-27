import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReportExport, useReportList } from '../../shared/hooks/useReports';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { REPORT_SECTIONS } from '../../shared/types';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';

/** Les rapports que le membre peut lire, par usage. */
export function Reports() {
  const { t } = useI18n();
  const canExport = usePermissions()('export_reports');
  const query = useReportList();
  const { exporting, exportAll } = useReportExport();
  usePageTitle('module.reports');

  return (
    <div className="space-y-8">
      <PageHeader title={t('module.reports')} subtitle={t('report.subtitle')} />
      <QueryView query={query}>
        {(reports) => (
          <>
            {REPORT_SECTIONS.map((section) => {
              const shown = reports.filter((report) => report.section === section);
              if (shown.length === 0) return null;
              return (
                <section key={section} aria-labelledby={`reports-${section}`} className="space-y-3">
                  <h2 id={`reports-${section}`} className="font-semibold">
                    {t(`report.section.${section}`)}
                  </h2>
                  <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {shown.map(({ key, name, description }) => (
                      <li key={key} className="card relative p-4 hover:border-teal-600 sm:p-5">
                        {/* Toute la carte s'ouvre, mais seul le nom se lit comme un lien */}
                        <Link
                          to={`/reports/${key}`}
                          className="rounded font-medium after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-teal-500"
                        >
                          {name}
                        </Link>
                        <p className={`mt-1 ${muted}`}>{description}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
            {canExport && (
              <section
                aria-labelledby="reports-all"
                className="card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6"
              >
                <div className="max-w-prose">
                  <h2 id="reports-all" className="font-semibold">
                    {t('report.all')}
                  </h2>
                  <p className={`mt-1 ${muted}`}>{t('report.allHint')}</p>
                </div>
                <Button
                  variant="outline"
                  loading={exporting !== null}
                  onClick={() => void exportAll(t('report.allFile'))}
                >
                  {!exporting && <Download className="h-4 w-4" aria-hidden="true" />}
                  {t('report.allExport')}
                </Button>
              </section>
            )}
          </>
        )}
      </QueryView>
    </div>
  );
}
