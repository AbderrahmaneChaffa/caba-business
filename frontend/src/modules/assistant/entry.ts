import type { AssistantAnswer } from '../../shared/types';
import type { DraftSource } from './useDraft';

/** Ce que partagent la phrase et le document : une seule lecture à la fois. */
export interface EntryProps {
  isReading: boolean;
  onRead: (
    source: DraftSource,
    ask: (workspaceId: string, signal: AbortSignal) => Promise<AssistantAnswer>
  ) => void;
  onStop: () => void;
}
