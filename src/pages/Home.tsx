/*
  Página inicial (kit de design em public/assets; plano do guia):
  tipo: software, site-kind gaming (um jogo de xadrez em 3D; a arte do jogo são os tabuleiros 3D)
  sorteio: herói photo (a arte em tela cheia, as palavras no lado calmo e escuro) · paleta blue-black-cornflower
           (noite e azul-céu: a placa de vidro e o brilho ciano das peças do dark fantasy; a ameixa e rosa saiu por
           ser violeta, a lima por brigar com os brilhos vermelho e ciano das peças) · tipos Sora + Figtree ·
           menu nav-centre · rodapé footer-dark · fecho close-word · ritmo space · botões block · marca stack ·
           sem efeito de shader
  momentos: liquid-type (#navegador, a frase grande) e pinned-chapters (#como, as telas reais do app)
  telas: herói 1 · #vidro 1 (o close das peças de vidro) · #navegador 1 (frase) · #dark-fantasy 1 (o outro
         tabuleiro) · #como 2 (jogar, resolver, rever, estudar) · #perguntas 1 · fecho e rodapé 1
  artes: heroi-vidro.webp e pecas-vidro-close.webp renderizadas no Blender (blender/xadrez-vidro.blend, Cycles);
         o dark fantasy e as telas são capturas do próprio app.
*/
import { useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { mountMoments, refreshKit } from '../lib/kit';
import { MAIN_ACTION, REPO_URL } from '../lib/site';

const IMG = `${import.meta.env.BASE_URL}img/`;

const STEPS = [
  {
    title: 'Jogue contra o Stockfish ou a Lua',
    text: 'Oito níveis, do iniciante ao forte, e a Lua com o motor sem limite, perto de 3200 de rating.',
    img: 'tela-jogar.webp',
    alt: 'O tabuleiro 3D de vidro da tela Jogar, na posição inicial, contra o Stockfish no nível 1',
    w: 1200,
    h: 900,
  },
  {
    title: 'Resolva problemas por tema',
    text: 'Garfo, cravada, mate em 2: o seu rating sobe ou desce a cada tentativa, com dica e solução.',
    img: 'tela-problemas.webp',
    alt: 'A tela Problemas com uma posição para as pretas, o rating de 1200 e os botões de dica e solução',
    w: 1600,
    h: 914,
  },
  {
    title: 'Reveja cada lance com o motor',
    text: 'Cada lance ganha uma classificação, de brilhante a capivarada, e a Lua comenta as partidas clássicas.',
    img: 'tela-revisao.webp',
    alt: 'A partida da Ópera, de Morphy, revisada lance a lance, com a Lua comentando o lance Bxb5+',
    w: 1600,
    h: 969,
  },
  {
    title: 'Estude 100 aberturas e defesas',
    text: 'Os lances principais no tabuleiro, a ideia de cada abertura, os planos e a armadilha mais comum.',
    img: 'tela-abertura.webp',
    alt: 'A Abertura Italiana na tela de aberturas, com os lances, a ideia principal e os planos',
    w: 1600,
    h: 969,
  },
];

export default function Home() {
  const hero = useRef<HTMLElement>(null);
  // Na carga o kit liga o herói e os momentos sozinho; numa volta à página inicial, liga de novo aqui.
  useEffect(() => {
    const el = hero.current;
    if (!el) return;
    refreshKit(el);
    return mountMoments(el.parentElement ?? el);
  }, []);

  return (
    <>
      <section
        className="hero hero--photo"
        data-enter
        data-calm="left"
        data-box="none"
        data-tone="dark"
        data-kit-root
        aria-labelledby="hero-h"
        ref={hero}
      >
        <img
          className="hero__bg"
          src={`${IMG}heroi-vidro.webp`}
          alt="O tabuleiro de vidro do Smart Chess, com as brancas de vidro jateado e as pretas de vidro fumê depois de 1.e4 e5 2.Cf3"
          style={{ '--ly-pos': '50% 50%', '--ly-pos-phone': '80% 60%' } as CSSProperties}
          width="2560"
          height="1600"
          fetchPriority="high"
        />
        <div className="wrap">
          <div className="hero-text">
            <div className="hero__text">
              <h1 id="hero-h">Smart Chess, xadrez em 3D</h1>
              <p className="hero__lead">
                Jogue no navegador contra o Stockfish 19, num tabuleiro de vidro ou dark fantasy, e reveja cada lance
                com o motor. De graça e sem criar conta.
              </p>
              <div className="btn-row">
                <Link className="btn btn--primary" to="/jogar">
                  {MAIN_ACTION}
                </Link>
                <Link className="btn btn--secondary" to="/problemas">
                  Resolver um problema
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="vidro" aria-labelledby="vidro-h">
        <div className="wrap">
          <div className="grid head-row">
            <h2 id="vidro-h" className="span-5">
              Peças de vidro sobre uma placa de vidro
            </h2>
            <p className="span-6 start-7 t-lead">
              As brancas em vidro jateado, as pretas em vidro fumê e as casas vistas através da placa. Feito no Blender,
              jogado no navegador.
            </p>
          </div>
          <figure className="frame frame--photo fill shot">
            <img
              className="frame__img"
              src={`${IMG}pecas-vidro-close.webp`}
              alt="De perto, o bispo, um peão e o cavalo brancos de vidro jateado, com as pretas de vidro fumê ao fundo"
              width="1600"
              height="1200"
              loading="lazy"
            />
          </figure>
        </div>
      </section>

      <section className="section statement" id="navegador" aria-labelledby="navegador-h">
        <div className="wrap" data-moment="liquid-type">
          <h2 id="navegador-h" className="mo-lt__type">
            Tudo roda no navegador
          </h2>
          <p className="t-lead statement__sub">
            O Stockfish 19 roda em WebAssembly no seu computador, e o progresso fica salvo neste navegador, com cópia
            de segurança em arquivo.
          </p>
        </div>
      </section>

      <section className="section" id="dark-fantasy" aria-labelledby="dark-fantasy-h">
        <div className="wrap">
          <div className="grid head-row">
            <h2 id="dark-fantasy-h" className="span-5">
              O tabuleiro dark fantasy
            </h2>
            <div className="span-6 start-7 stack-4">
              <p className="t-lead">
                Pedra rachada, bronze e runas acesas na moldura; as peças brilham em vermelho e ciano. Troque de um
                conjunto para o outro nos ajustes.
              </p>
              <Link className="link" to="/jogar">
                Jogar no dark fantasy
              </Link>
            </div>
          </div>
          <div className="fill stage-3d">
            <img
              src={`${IMG}tabuleiro-3d-dark-fantasy.webp`}
              alt="O tabuleiro 3D dark fantasy do Smart Chess, com a moldura de pedra e runas e as peças na posição depois de 1.e4 Cc6"
              width="1200"
              height="835"
              loading="lazy"
            />
          </div>
        </div>
      </section>

      <section className="section" id="como" style={{ '--h': 2, '--hm': 2 } as CSSProperties} data-moment="pinned-chapters" aria-labelledby="como-h">
        <div className="wrap mo-pc__grid">
          <div className="mo-pc__text">
            <h2 id="como-h">Jogar, resolver, rever e estudar</h2>
            <ol className="mo-pc__steps">
              {STEPS.map((s) => (
                <li className="mo-pc__step" key={s.img}>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                  <figure className="mo-pc__visual">
                    <img src={`${IMG}${s.img}`} alt={s.alt} width={s.w} height={s.h} loading="lazy" />
                  </figure>
                </li>
              ))}
            </ol>
          </div>
          <div className="mo-pc__visuals frame" />
        </div>
      </section>


      <section className="section" id="perguntas" aria-labelledby="perguntas-h">
        <div className="wrap">
          <div className="grid grid--top faq-split">
            <div className="span-5 stack-4">
              <h2 id="perguntas-h">Perguntas</h2>
              <a className="link" href={REPO_URL} target="_blank" rel="noreferrer">
                Ver o código no GitHub
              </a>
              <img
                className="faq-lua"
                src={`${import.meta.env.BASE_URL}lua.webp`}
                alt="A Lua, a golden retriever desenhada que comenta as partidas no Smart Chess"
                width="168"
                height="168"
                loading="lazy"
              />
            </div>
            <div className="faq span-6 start-7">
              <div className="faq__item">
                <h3>Preciso criar uma conta?</h3>
                <p>Não. Funciona sem cadastro, e nenhuma partida sai do seu computador.</p>
              </div>
              <div className="faq__item">
                <h3>Onde fica salvo o meu progresso?</h3>
                <p>Neste navegador. Uma cópia em arquivo leva tudo a outro computador.</p>
              </div>
              <div className="faq__item">
                <h3>Quanto custa?</h3>
                <p>Nada. O código é aberto, licença GPL-3.0.</p>
              </div>
              <div className="faq__item">
                <h3>De onde vêm os problemas?</h3>
                <p>Da base aberta do Lichess, em domínio público (CC0), de 600 a 2600 de rating.</p>
              </div>
              <div className="faq__item">
                <h3>Funciona no celular?</h3>
                <p>Sim. O tabuleiro 3D precisa de WebGL; sem ele, o jogo segue no 2D.</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

/** O fecho e o rodapé, numa tela só, depois do conteúdo da página inicial. */
export function HomeFooter() {
  return (
    <footer className="footer closing footer--dark ground-inverse g2m" id="contato" aria-labelledby="close-h">
      <div className="wrap">
        <div className="closing__cta close--word">
          <div className="section-head--split">
            <div>
              <h2 id="close-h">Uma partida contra o Stockfish, agora</h2>
              <p className="t-lead">De graça, no navegador e sem criar conta.</p>
            </div>
            <Link className="btn btn--primary" to="/jogar">
              {MAIN_ACTION}
            </Link>
          </div>
          <p className="close__word" aria-hidden="true">
            Smart Chess
          </p>
        </div>
        <div className="closing__links">
          <div className="grid">
            <div className="span-4 stack-4">
              <a className="nav__logo" href="./">
                <span className="mark" data-mark="stack" aria-hidden="true" />
                Smart Chess
              </a>
              <p className="footer__lede">Xadrez em 3D, de código aberto.</p>
            </div>
            <div className="span-2 footer__col">
              <h3>Jogo</h3>
              <ul>
                <li>
                  <Link to="/jogar">Jogar</Link>
                </li>
                <li>
                  <Link to="/problemas">Problemas</Link>
                </li>
                <li>
                  <Link to="/analisar">Analisar</Link>
                </li>
              </ul>
            </div>
            <div className="span-2 footer__col">
              <h3>Estudo</h3>
              <ul>
                <li>
                  <Link to="/aberturas">Aberturas</Link>
                </li>
                <li>
                  <Link to="/historia">História</Link>
                </li>
              </ul>
            </div>
            <div className="span-2 footer__col">
              <h3>Projeto</h3>
              <ul>
                <li>
                  <a href={REPO_URL} target="_blank" rel="noreferrer">
                    Código no GitHub
                  </a>
                </li>
                <li>
                  <a href={`${REPO_URL}/blob/main/LICENSE`} target="_blank" rel="noreferrer">
                    Licença GPL-3.0
                  </a>
                </li>
              </ul>
            </div>
            <div className="span-2 footer__col">
              <h3>Fontes</h3>
              <ul>
                <li>
                  <a href="https://stockfishchess.org" target="_blank" rel="noreferrer">
                    Motor Stockfish
                  </a>
                </li>
                <li>
                  <a href="https://database.lichess.org/#puzzles" target="_blank" rel="noreferrer">
                    Problemas do Lichess
                  </a>
                </li>
              </ul>
            </div>
          </div>
          <div className="footer__legal">
            <span>© 2026 Smart Chess. Seu progresso fica salvo só neste navegador.</span>
            <div className="socials" />
          </div>
        </div>
      </div>
    </footer>
  );
}
