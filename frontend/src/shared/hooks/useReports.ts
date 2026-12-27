import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { queryKeys, reportsApi, type ListParams, type ReportFormat } from '../../services/api';
import { useI18n } from '../i18n/I18nProvider';
import { openBlob } from '../utils/openBlob';
import { saveBlob } from '../utils/saveBlob';
import { useWorkspaceId } from './useCatalog';
import { useErrorMessage } from './useErrorMessage';

/** Les titres viennent de l'API dans la langue affichée : elle fait partie de la clé. */
export function useReportList(enabled = true) {
  const workspaceId = useWorkspaceId();
  const { locale } = useI18n();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'reports', locale, 'list'),
    queryFn: () => reportsApi.list(workspaceId),
    enabled: enabled && workspaceId !== '',
  });
}

export function useReport(report: string, params: ListParams, enabled = true) {
  const workspaceId = useWorkspaceId();
  const { locale } = useI18n();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'reports', locale, report, params),
    queryFn: () => reportsApi.view(workspaceId, report, params),
    enabled: enabled && workspaceId !== '',
    // Un rapport dépend de tout ce qui s'enregistre : il est relu à chaque visite
    staleTime: 0,
    // Une page ou une période suivante garde le tableau en place ; un autre rapport, non
    placeholderData: (previous, query) =>
      query?.queryKey[1] === workspaceId && query.queryKey[4] === report
        ? keepPreviousData(previous)
        : undefined,
  });
}

/** Fichier Excel ou PDF. « exporting » vaut son format pendant la préparation. */
export function useReportExport() {
  const workspaceId = useWorkspaceId();
  const errorMessage = useErrorMessage();
  const [exporting, setExporting] = useState<ReportFormat | null>(null);
  const run = async (format: ReportFormat, load: () => Promise<Blob>, name: string) => {
    setExporting(format);
    try {
      const file = await load();
      // Un PDF se lit et s'imprime aussitôt ; un classeur s'ouvre dans Excel
      if (format === 'pdf') openBlob(file);
      else saveBlob(file, `${name}.xlsx`);
    } catch (error) {
      toast.error(errorMessage(error), { duration: 8000 });
    }
    setExporting(null);
  };
  return {
    exporting,
    exportReport: (report: string, format: ReportFormat, params: ListParams, name: string) =>
      run(format, () => reportsApi.export(workspaceId, report, format, params), name),
    exportAll: (name: string) => run('xlsx', () => reportsApi.exportAll(workspaceId), name),
  };
}
