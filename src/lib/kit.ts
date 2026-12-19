/**
 * O kit de design (public/assets) roda como arquivos soltos, fora do pacote do Vite, como o kit pede.
 * Seus scripts se ligam ao que já está na página quando carregam: o menu, a entrada do herói, o cartão
 * que se monta no herói e os dois momentos de rolagem da página inicial. Por isso carregam depois que o
 * React desenhou a primeira tela (bootKit, no efeito do App) e, quando a página inicial volta a ser
 * montada depois disso (o visitante foi ao Jogar e voltou), refreshKit liga nela o que a carga ligaria.
 */
type Module = { default?: Record<string, (...args: never[]) => unknown> } & Record<string, unknown>;

let boot: Promise<Module[]> | null = null;

const url = (path: string) => new URL(`assets/${path}`, document.baseURI).href;
const load = (path: string) => import(/* @vite-ignore */ url(path)) as Promise<Module>;

/** Marca de uma raiz que o kit já ligou (na carga ou num refreshKit). */
const BOOTED = 'kitBooted';

export function bootKit(): Promise<Module[]> {
  if (boot) return boot;
  // Nos testes (jsdom) não há servidor para os arquivos do kit.
  if (import.meta.env.MODE === 'test') return Promise.resolve([]);
  document.querySelectorAll<HTMLElement>('[data-kit-root]').forEach((el) => {
    el.dataset[BOOTED] = '1';
  });
  boot = Promise.all([load('system.js'), load('motion/motion.js'), load('layout/layout.js')]).catch((e) => {
    console.warn('Kit de design indisponível; a página fica parada.', e);
    return [];
  });
  return boot;
}

/**
 * Liga o kit numa raiz montada depois da carga: a entrada do herói (motion.js) e o cartão que se
 * monta (layout.js). Uma vez por raiz. Antes da carga não faz nada: a carga liga tudo.
 */
export function refreshKit(root: HTMLElement): void {
  if (!boot || root.dataset[BOOTED]) return;
  root.dataset[BOOTED] = '1';
  boot.then(([, motion, layout]) => {
    try {
      (motion?.refresh as (() => void) | undefined)?.();
      (layout?.default?.init as (() => void) | undefined)?.();
    } catch (e) {
      console.warn('Kit de design: não religou a página.', e);
    }
  });
}

/** Monta os momentos de rolagem de uma raiz e devolve a limpeza (tira os ouvintes de rolagem). */
export function mountMoments(root: HTMLElement): () => void {
  if (!boot || !root.querySelector('[data-moment]')) return () => {};
  let gone = false;
  let mod: Module | null = null;
  boot
    .then(() => load('moments/moments.js'))
    .then((m) => {
      mod = m;
      if (!gone) (m.mountAll as (r: HTMLElement) => void)(root);
    })
    .catch(() => {});
  return () => {
    gone = true;
    if (mod) (mod.unmountAll as (r: HTMLElement) => void)(root);
  };
}
