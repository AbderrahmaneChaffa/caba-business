import { createServer, type Server } from 'node:http';

/** Port où la pile essayée cherche le service d'IA (NVIDIA_BASE_URL). Vide : ces parcours sont ignorés. */
export const AI_PORT = Number(process.env.E2E_AI_PORT ?? 0);

type Content = string | { type: string; text?: string; image_url?: { url: string } }[];
interface Asked {
  model: string;
  messages: { role: string; content: Content }[];
}

/**
 * Service d'IA simulé, au format de l'API « chat completions ». Il ne comprend rien : chaque phrase a sa
 * réponse, écrite par le test. Il vérifie donc l'application, jamais la qualité d'un vrai modèle.
 */
export class FakeModel {
  readonly asked: Asked[] = [];
  /** Réponse des photos. */
  document: object = {};
  /** Le service est en panne. */
  isDown = false;
  private readonly answers = new Map<string, object>();
  private server: Server | undefined;

  on(sentence: string, answer: object) {
    this.answers.set(sentence, answer);
    return sentence;
  }

  start() {
    this.server = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on('data', (chunk: Buffer) => chunks.push(chunk));
      request.on('end', () => {
        const asked = JSON.parse(Buffer.concat(chunks).toString()) as Asked;
        this.asked.push(asked);
        const content = asked.messages.at(-1)?.content ?? '';
        const answer = typeof content === 'string' ? this.answers.get(content) : this.document;
        response.writeHead(this.isDown ? 401 : 200, { 'Content-Type': 'application/json' });
        response.end(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(answer ?? { kind: 'other' }) } }],
            usage: { prompt_tokens: 1500, completion_tokens: 200 },
          })
        );
      });
    });
    return new Promise<void>((resolve, reject) => {
      this.server?.once('error', reject).listen(AI_PORT, resolve);
    });
  }

  stop() {
    this.server?.close();
  }

  /** Images reçues dans la dernière demande. */
  images() {
    const content = this.asked.at(-1)?.messages.at(-1)?.content;
    return Array.isArray(content) ? content.flatMap(({ image_url }) => image_url?.url ?? []) : [];
  }
}
