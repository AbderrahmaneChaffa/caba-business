import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { FileText, Image, Upload } from 'lucide-react';
import { documentApi, queryKeys, toApiFailure, type DocumentOwner } from '../../services/api';
import { useWorkspaceId } from '../hooks/useCatalog';
import { useErrorMessage } from '../hooks/useErrorMessage';
import { useI18n } from '../i18n/I18nProvider';
import { DOCUMENT_TYPES, type AttachedDocument } from '../types';
import { formatFileSize } from '../utils/formatters';
import { Button } from './Button';
import { DeleteButton } from './DeleteButton';
import { DetailSection } from './Details';
import { QueryView } from './QueryView';

interface DocumentsProps {
  owner: DocumentOwner;
  id: string;
  canEdit: boolean;
  defaultType: AttachedDocument['type'];
}

/** Photos et PDF joints à une fiche. */
export function Documents({ owner, id, canEdit, defaultType }: DocumentsProps) {
  const { t, formatDate } = useI18n();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const workspaceId = useWorkspaceId();
  const input = useRef<HTMLInputElement>(null);
  const [type, setType] = useState(defaultType);
  const [sending, setSending] = useState(false);
  const queryKey = queryKeys.business(workspaceId, 'documents', owner, id);
  const query = useQuery({ queryKey, queryFn: () => documentApi.list(workspaceId, owner, id) });

  const send = async (file: File) => {
    setSending(true);
    try {
      await documentApi.upload(workspaceId, owner, id, file, type);
      await queryClient.invalidateQueries({ queryKey });
      toast.success(t('common.saved'));
    } catch (error) {
      toast.error(toApiFailure(error).fields.file ?? errorMessage(error), { duration: 8000 });
    }
    setSending(false);
    // Permet de choisir de nouveau le même fichier
    if (input.current) input.current.value = '';
  };

  const open = async (document: AttachedDocument) => {
    try {
      const blob = await documentApi.file(workspaceId, owner, id, document.id);
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement('a');
      link.href = url;
      // Une photo ou un PDF s'affiche dans un nouvel onglet ; un onglet bloqué deviendrait un téléchargement
      link.target = '_blank';
      link.rel = 'noopener';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      toast.error(t('document.failed'));
    }
  };

  const remove = async (document: AttachedDocument) => {
    try {
      await documentApi.remove(workspaceId, owner, id, document.id);
      toast.success(t('common.deleted'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
    await queryClient.invalidateQueries({ queryKey });
  };

  return (
    <DetailSection id="documents" title={t('document.title')}>
      <QueryView query={query}>
        {(documents) =>
          documents.length === 0 ? (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('document.empty')}</p>
          ) : (
            <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {documents.map((document) => {
                const Icon = document.mime_type.startsWith('image/') ? Image : FileText;
                return (
                  <li key={document.id} className="flex items-center gap-3 py-2">
                    <Icon className="h-5 w-5 shrink-0 text-neutral-500" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => void open(document)}
                        aria-label={t('document.open', { name: document.file_name })}
                        className="block max-w-full truncate rounded text-start font-medium hover:underline"
                      >
                        <bdi>{document.file_name}</bdi>
                      </button>
                      <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                        {t(`document.type.${document.type}`)} ·{' '}
                        <bdi>{formatFileSize(document.file_size)}</bdi> ·{' '}
                        {formatDate(document.created_at, { dateStyle: 'medium' })}
                      </span>
                    </span>
                    {canEdit && (
                      <DeleteButton
                        compact
                        name={document.file_name}
                        onDelete={() => remove(document)}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          )
        }
      </QueryView>
      {canEdit && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-3">
            <select
              aria-label={t('document.type')}
              value={type}
              onChange={(event) => setType(event.target.value as AttachedDocument['type'])}
              className="input h-11 w-auto py-0"
            >
              {DOCUMENT_TYPES.map((value) => (
                <option key={value} value={value}>
                  {t(`document.type.${value}`)}
                </option>
              ))}
            </select>
            <Button variant="outline" loading={sending} onClick={() => input.current?.click()}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              {t('document.add')}
            </Button>
            <input
              ref={input}
              type="file"
              tabIndex={-1}
              aria-label={t('document.add')}
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void send(file);
              }}
            />
          </div>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('document.hint')}</p>
        </div>
      )}
    </DetailSection>
  );
}
