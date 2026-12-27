import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { assistantApi, queryKeys } from '../../services/api';
import { useWorkspaceId } from '../../shared/hooks/useCatalog';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import type { AssistantAnswer } from '../../shared/types';

export function useAssistantStatus() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'assistant', 'status'),
    queryFn: () => assistantApi.status(workspaceId),
    staleTime: 0,
  });
}

export function useAssistantUsage() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'assistant', 'usage'),
    queryFn: () => assistantApi.usage(workspaceId),
    staleTime: 0,
  });
}

/** Une lecture à la fois, que la personne peut arrêter : elle dure de quelques secondes à plus d'une minute. */
export function useReading(onAnswer: (answer: AssistantAnswer) => void) {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  const [isReading, setIsReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  // Quitter la page abandonne la lecture : sa réponse ne doit pas ouvrir un formulaire plus tard
  useEffect(() => () => controller.current?.abort(), []);

  const read = async (
    ask: (workspaceId: string, signal: AbortSignal) => Promise<AssistantAnswer>
  ) => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setIsReading(true);
    setError(null);
    try {
      const answer = await ask(workspaceId, current.signal);
      if (!current.signal.aborted) onAnswer(answer);
    } catch (failure) {
      if (!current.signal.aborted) setError(errorMessage(failure));
    }
    if (controller.current !== current) return;
    setIsReading(false);
    void queryClient.invalidateQueries({ queryKey: queryKeys.business(workspaceId, 'assistant') });
  };
  const stop = useCallback(() => {
    controller.current?.abort();
    setIsReading(false);
  }, []);

  return { isReading, error, read, stop };
}
