import { useEffect, useRef, useState } from 'react';
import type { MessageId } from '../../shared/i18n/messages/fr';

/** La partie utilisée de l'API de reconnaissance vocale, que TypeScript ne décrit pas. */
interface Recognition {
  lang: string;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

const engine = () => {
  const { SpeechRecognition, webkitSpeechRecognition } = window as unknown as Partial<
    Record<'SpeechRecognition' | 'webkitSpeechRecognition', new () => Recognition>
  >;
  return SpeechRecognition ?? webkitSpeechRecognition;
};

const PROBLEMS: Record<string, MessageId> = {
  'not-allowed': 'assistant.micBlocked',
  'service-not-allowed': 'assistant.micBlocked',
  'audio-capture': 'assistant.micMissing',
  'no-speech': 'assistant.micSilent',
  network: 'assistant.micOffline',
};

/**
 * Dictée du navigateur : une phrase à la fois, jusqu'à la première pause. Le mode continu répète les
 * mots sur Android. Le son ne passe pas par l'application ; seul le texte, relu par la personne, y arrive.
 */
export function useDictation(onText: (text: string) => void) {
  const [heard, setHeard] = useState<string | null>(null);
  const [problem, setProblem] = useState<MessageId | null>(null);
  const recognition = useRef<Recognition | null>(null);

  useEffect(() => () => recognition.current?.abort(), []);

  const start = (lang: string) => {
    const Engine = engine();
    if (!Engine) return;
    recognition.current?.abort();
    const current = new Engine();
    recognition.current = current;
    let text = '';
    current.lang = lang;
    current.interimResults = true;
    current.onresult = ({ results }) => {
      text = Array.from(results, (choices) => choices[0]?.transcript ?? '').join('');
      setHeard(text);
    };
    current.onerror = ({ error }) => {
      if (error !== 'aborted') setProblem(PROBLEMS[error] ?? 'assistant.micFailed');
    };
    current.onend = () => {
      if (recognition.current !== current) return;
      recognition.current = null;
      setHeard(null);
      if (text.trim()) onText(text.trim());
    };
    setProblem(null);
    setHeard('');
    current.start();
  };

  return {
    isSupported: engine() !== undefined,
    isListening: heard !== null,
    /** Texte provisoire de la phrase en cours. */
    heard: heard ?? '',
    problem,
    start,
    stop: () => recognition.current?.stop(),
  };
}
