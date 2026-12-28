import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isJustShopping, watchUpdates } from './updates';

class FakeWorker extends EventTarget {
  state = 'installing';
  postMessage = vi.fn();
}
class FakeRegistration extends EventTarget {
  active: FakeWorker | null = new FakeWorker();
  installing: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
  update = vi.fn(() => Promise.resolve());

  /** Le navigateur a trouvé puis téléchargé une nouvelle version. */
  install() {
    const worker = new FakeWorker();
    this.installing = worker;
    this.dispatchEvent(new Event('updatefound'));
    this.installing = null;
    this.waiting = worker;
    worker.state = 'installed';
    worker.dispatchEvent(new Event('statechange'));
    return worker;
  }
}

async function start({ controlled = true } = {}) {
  const registration = new FakeRegistration();
  const container = Object.assign(new EventTarget(), {
    controller: controlled ? registration.active : null,
    register: () => Promise.resolve(registration),
  });
  const onAvailable = vi.fn();
  const reload = vi.fn();
  const updates = watchUpdates({
    container: container as unknown as ServiceWorkerContainer,
    onAvailable,
    reload,
  });
  await Promise.resolve();
  await Promise.resolve();
  return { registration, container, onAvailable, reload, updates };
}

describe('nouvelles versions de l’application', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('un visiteur de la vitrine ne télécharge pas l’application du commerçant', () => {
    const container = (controller: object | null) => ({ controller }) as ServiceWorkerContainer;
    expect(isJustShopping(container(null), '/market')).toBe(true);
    expect(isJustShopping(container(null), '/market/products/montre')).toBe(true);
    expect(isJustShopping(container(null), '/marketing')).toBe(false);
    expect(isJustShopping(container(null), '/login')).toBe(false);
    // Un commerçant qui a déjà l'application garde ses mises à jour, même sur la vitrine
    expect(isJustShopping(container({}), '/market')).toBe(false);
  });

  it('un onglet resté ouvert redemande la version, sans dépasser une fois toutes les 30 secondes', async () => {
    const { registration, updates } = await start();
    updates.check();
    expect(registration.update).not.toHaveBeenCalled();
    vi.advanceTimersByTime(31_000);
    updates.check();
    updates.check();
    expect(registration.update).toHaveBeenCalledTimes(1);
  });

  it('active la nouvelle version, puis recharge une fois qu’elle a pris la main', async () => {
    const { registration, container, onAvailable, reload, updates } = await start();
    const worker = registration.install();
    expect(onAvailable).toHaveBeenCalledTimes(1);
    expect(worker.postMessage).not.toHaveBeenCalled();

    updates.apply();
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(reload).not.toHaveBeenCalled();
    container.dispatchEvent(new Event('controllerchange'));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('une mise à jour faite dans un autre onglet ne recharge pas celui-ci d’office', async () => {
    const { container, onAvailable, reload, updates } = await start();
    container.dispatchEvent(new Event('controllerchange'));
    expect(reload).not.toHaveBeenCalled();
    expect(onAvailable).toHaveBeenCalledTimes(1);
    updates.apply();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('après un rechargement forcé, remplace l’ancien cache sans rien demander', async () => {
    const { registration, onAvailable } = await start({ controlled: false });
    // Le navigateur ne cherche pas la nouvelle version de lui-même dans ce cas
    expect(registration.update).toHaveBeenCalledTimes(1);
    const worker = registration.install();
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(onAvailable).not.toHaveBeenCalled();
  });

  it('la toute première installation n’annonce rien', async () => {
    const { registration, onAvailable } = await start({ controlled: false });
    registration.active = null;
    const worker = registration.install();
    expect(worker.postMessage).not.toHaveBeenCalled();
    expect(onAvailable).not.toHaveBeenCalled();
  });
});
