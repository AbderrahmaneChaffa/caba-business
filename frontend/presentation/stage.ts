import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Browser, Locator, Page } from '@playwright/test';
import { WORK } from './playwright.config';

export const OUTPUT = resolve(import.meta.dirname, '../../docs/presentation');
export const session = (name: string) => resolve(WORK, `session-${name}.json`);

/** Adresses des comptes de démonstration : elles servent à se connecter, une image publique ne les montre pas. */
export async function hideAccounts(page: Page) {
  await page.addInitScript(() => {
    const account = /(?!boutique|facturation)\b[\w.-]+@demo\.caba\.test/g;
    const clean = (node: Node) => {
      const texts = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      for (let text: Node | null = texts.currentNode; text; text = texts.nextNode()) {
        const masked = text.nodeValue?.replace(account, '••••••@••••••');
        // Réécrire un texte identique relancerait la surveillance sans fin
        if (text.nodeType === Node.TEXT_NODE && masked !== text.nodeValue)
          text.nodeValue = masked ?? '';
      }
    };
    new MutationObserver((changes) =>
      changes.forEach(({ type, target, addedNodes }) =>
        type === 'characterData' ? clean(target) : addedNodes.forEach(clean)
      )
    ).observe(document, { childList: true, characterData: true, subtree: true });
  });
}

/** Une page est prête quand son titre est là, que rien ne charge et que les images sont arrivées. */
export async function settled(page: Page) {
  await page.locator('h1').first().waitFor();
  await page.waitForFunction(
    () =>
      !document.querySelector('.skeleton') &&
      Array.from(document.images).every(
        // Une image plus bas dans la page n'est demandée qu'à son approche
        (image) => image.complete || image.getBoundingClientRect().top > innerHeight
      )
  );
  await page.waitForLoadState('networkidle');
}

/* ------------------------------------------------------------------ Vidéos */

interface Titles {
  title: string;
  subtitle: string;
}

/** Curseur, bandeau et carton de titre, dessinés dans la page parce qu'un navigateur sans écran n'en montre pas. */
function overlay() {
  const install = () => {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none';
    const root = host.attachShadow({ mode: 'closed' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`
      * { box-sizing: border-box; font-family: Inter, "Segoe UI", system-ui, sans-serif }
      .cursor { position: absolute; left: 0; top: 0; width: 22px; filter: drop-shadow(0 1px 2px #0007) }
      .ring { position: absolute; width: 34px; height: 34px; margin: -17px; border-radius: 50%; border: 3px solid #14b8a6; animation: ring .5s ease-out forwards }
      @keyframes ring { from { transform: scale(.3); opacity: 1 } to { transform: scale(1.5); opacity: 0 } }
      .say { position: absolute; left: 50%; bottom: 22px; transform: translate(-50%, 8px); max-width: 78%; padding: 11px 20px; border-radius: 12px; background: #0c1e33f2; color: #fff; font-size: 18px; line-height: 1.4; text-align: center; opacity: 0; transition: opacity .3s, transform .3s; box-shadow: 0 6px 24px #0004 }
      .say.on { opacity: 1; transform: translate(-50%, 0) }
      .card { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 14px; background: linear-gradient(135deg, #0c1e33, #134e4a); color: #fff; text-align: center; opacity: 0; transition: opacity .45s }
      .card.on { opacity: 1 }
      .card img { width: 74px }
      .card b { font-size: 42px; font-weight: 700; letter-spacing: -.02em; max-width: 960px }
      .card span { font-size: 21px; color: #ccfbf1; max-width: 860px; line-height: 1.45 }
      .card small { margin-top: 26px; font-size: 15px; color: #bcccdc }`);
    root.adoptedStyleSheets = [sheet];
    root.innerHTML = `<div class="say"></div><div class="card"><img src="/favicon.svg" alt=""><b></b><span></span><small>Démonstration : entreprise, personnes, prix et chiffres fictifs</small></div>
      <svg class="cursor" viewBox="0 0 22 30"><path d="M2 2v21l5.500-5 3.700 8.600 3.900-1.700-3.700-8.400H19z" fill="#0c1e33" stroke="#fff" stroke-width="1.800" stroke-linejoin="round"/></svg>`;
    document.documentElement.append(host);
    const [say, card, cursor] = ['.say', '.card', '.cursor'].map(
      (part) => root.querySelector(part) as HTMLElement
    ) as [HTMLElement, HTMLElement, HTMLElement];

    // L'état survit au changement de page
    const memory = JSON.parse(sessionStorage.getItem('film') ?? '{}') as Record<string, string>;
    const keep = (values: Record<string, string>) =>
      sessionStorage.setItem('film', JSON.stringify(Object.assign(memory, values)));
    const move = (x: string, y: string) => (cursor.style.transform = `translate(${x}px, ${y}px)`);
    move(memory.x ?? '640', memory.y ?? '400');
    addEventListener(
      'mousemove',
      ({ clientX, clientY }) => {
        move(String(clientX), String(clientY));
        keep({ x: String(clientX), y: String(clientY) });
      },
      true
    );
    addEventListener(
      'mousedown',
      ({ clientX, clientY }) => {
        const ring = document.createElement('i');
        ring.className = 'ring';
        ring.style.cssText = `left:${clientX}px;top:${clientY}px`;
        ring.onanimationend = () => ring.remove();
        root.append(ring);
      },
      true
    );
    const film = {
      say(text: string) {
        if (text) say.textContent = text;
        say.classList.toggle('on', text !== '');
        keep({ say: text });
      },
      card(title: string, subtitle: string) {
        if (title) {
          (card.querySelector('b') as HTMLElement).textContent = title;
          (card.querySelector('span') as HTMLElement).textContent = subtitle;
        }
        card.classList.toggle('on', title !== '');
        keep({ title, subtitle });
      },
    };
    say.style.transition = card.style.transition = 'none';
    film.say(memory.say ?? '');
    film.card(memory.title ?? '', memory.subtitle ?? '');
    requestAnimationFrame(() => (say.style.transition = card.style.transition = ''));
    Object.assign(window, { film });
  };
  if (document.documentElement) install();
  else
    new MutationObserver((_, observer) => {
      if (!document.documentElement) return;
      observer.disconnect();
      install();
    }).observe(document, { childList: true });
}

type Film = { film: { say(text: string): void; card(title: string, subtitle: string): void } };

/** Ce qu'une personne ferait, à une allure que l'on peut suivre. */
export class Scene {
  constructor(readonly page: Page) {}

  pause(seconds: number) {
    return this.page.waitForTimeout(seconds * 1000);
  }

  /** Légende en bas de l'image. Elle reste jusqu'à la suivante. */
  async say(text: string, seconds = 2.2) {
    await this.page.evaluate((said) => (window as unknown as Film).film.say(said), text);
    await this.pause(seconds);
  }

  async card(titles: Titles | null, seconds = 0.5) {
    await this.page.evaluate(
      ([title, subtitle]) => (window as unknown as Film).film.card(title, subtitle),
      [titles?.title ?? '', titles?.subtitle ?? ''] as const
    );
    await this.pause(seconds);
  }

  async open(path: string, seconds = 1.2) {
    await this.page.goto(path);
    await settled(this.page);
    await this.pause(seconds);
  }

  /** Fait défiler jusqu'à l'élément, sans à-coup. */
  async show(target: Locator, seconds = 1.2) {
    await target.first().waitFor();
    await target.first().evaluate((element) => {
      const { top, height } = element.getBoundingClientRect();
      const room = innerHeight - 90;
      if (top < 80 || top + Math.min(height, room - 80) > room)
        element.scrollIntoView({ behavior: 'smooth', block: height > room ? 'start' : 'center' });
    });
    await this.pause(0.7);
    await this.pause(seconds);
  }

  async point(target: Locator) {
    await this.show(target, 0);
    const box = await target.first().boundingBox();
    if (!box) return;
    // La légende ne cache jamais ce que l'on s'apprête à toucher
    if (box.y + box.height > 645) await this.say('', 0.25);
    await this.page.mouse.move(box.x + Math.min(box.width / 2, 260), box.y + box.height / 2, {
      steps: 28,
    });
    await this.pause(0.25);
  }

  async click(target: Locator, seconds = 0.9) {
    await this.point(target);
    await target.first().click();
    await this.pause(seconds);
  }

  async type(target: Locator, text: string) {
    await this.point(target);
    await target.first().click();
    await target.first().fill('');
    await target.first().pressSequentially(text, { delay: 55 });
    await this.pause(0.35);
  }

  /** Choix dans une liste : par son libellé, tapé si la liste est longue. */
  async choose(field: Locator, wanted: string) {
    await this.click(field, 0.5);
    const options = this.page.getByRole('listbox').getByRole('option');
    await options.first().waitFor();
    const option = options
      .filter({ has: this.page.getByText(wanted, { exact: true }) })
      .or(this.page.locator(`[role="option"][data-option="${wanted}"]`))
      .first();
    if ((await option.count()) === 0) await this.page.keyboard.type(wanted, { delay: 55 });
    await option.scrollIntoViewIfNeeded();
    await this.click(option, 0.5);
  }

  /** Une page a changé : attendre qu'elle soit prête, puis laisser le temps de la voir. */
  async arrive(seconds = 1.4) {
    await settled(this.page);
    await this.pause(seconds);
  }
}

/**
 * Filme une scène en 1920 × 1080 : les images que le navigateur dessine, avec leur heure exacte. Celles de Playwright
 * sont trop compressées pour lire un texte.
 */
export async function film(
  browser: Browser,
  name: string,
  titles: Titles,
  start: { path: string; as?: string },
  play: (scene: Scene) => Promise<void>
) {
  const frames = resolve(WORK, name);
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames, { recursive: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1.5,
    ...(start.as && { storageState: session(start.as) }),
  });
  const page = await context.newPage();
  await hideAccounts(page);
  await page.addInitScript(overlay);
  const problems: string[] = [];
  page.on('pageerror', ({ message }) => problems.push(message));
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`);
  });
  const scene = new Scene(page);
  await page.goto(start.path);
  await scene.card(titles, 0);
  await settled(page);
  await scene.pause(0.6);

  const shots: { file: string; at: number }[] = [];
  const camera = await context.newCDPSession(page);
  camera.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = `${String(shots.length).padStart(5, '0')}.jpg`;
    shots.push({ file, at: metadata.timestamp ?? Date.now() / 1000 });
    writeFileSync(resolve(frames, file), Buffer.from(data, 'base64'));
    void camera.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);
  });
  await camera.send('Page.startScreencast', {
    format: 'jpeg',
    quality: 92,
    maxWidth: 1920,
    maxHeight: 1080,
  });
  await scene.pause(2.6);
  await scene.card(null, 0.8);
  await play(scene);
  await scene.say('', 0.2);
  await scene.card({ title: 'Caba Business', subtitle: titles.title }, 2.4);
  await camera.send('Page.stopScreencast');
  const end = Date.now() / 1000;
  await context.close();
  if (problems.length) throw new Error(`Erreurs pendant « ${name} » :\n${problems.join('\n')}`);

  // Liste pour ffmpeg : chaque image avec sa durée ; la dernière est répétée, sinon sa durée est ignorée
  const list = shots.map(
    ({ file, at }, index) =>
      `file '${file}'\nduration ${Math.max(0.001, (shots[index + 1]?.at ?? end) - at).toFixed(4)}`
  );
  writeFileSync(resolve(frames, 'liste.txt'), `${list.join('\n')}\nfile '${shots.at(-1)?.file}'\n`);
  mkdirSync(resolve(OUTPUT, 'videos'), { recursive: true });
  const volumes = ['-v', `${frames}:/images:ro`, '-v', `${resolve(OUTPUT, 'videos')}:/videos`];
  execFileSync('docker', [
    ...['run', '--rm', ...volumes, 'caba-presentation', 'ffmpeg', '-y', '-loglevel', 'error'],
    ...['-f', 'concat', '-safe', '0', '-i', '/images/liste.txt'],
    ...['-vf', 'fps=30,scale=1920:1080:flags=lanczos,format=yuv420p'],
    ...['-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-movflags', '+faststart'],
    `/videos/${name}.mp4`,
  ]);
  const seconds = end - (shots[0]?.at ?? end);
  console.log(`${name} : ${Math.round(seconds)} s, ${shots.length} images filmées`);
}
