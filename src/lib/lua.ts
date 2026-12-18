/**
 * A Lua, golden retriever do Smart Chess, comenta as partidas da aba História.
 * As falas saem de modelos fixos: nada de fatos inventados, só o que está no tabuleiro
 * e nos dados da partida.
 */
import { Chess } from 'chess.js';
import { buildReview, gameAccuracies, winPct } from './review';
import type { Classification, ReviewedMove } from './review';
import { toAnalysisResults } from './history';
import type { HistoryGame } from './history';

export type LuaMood = 'feliz' | 'empolgada' | 'pensativa' | 'preocupada' | 'assustada' | 'comemorando';

/**
 * historic: em partida absurda, lance de quem venceu que entrega material e que o Stockfish
 * de hoje não aprova (decisão do dono: contar os dois lados).
 */
export type LuaMove = ReviewedMove & { historic: boolean };

export const HISTORIC_INFO = { label: 'Histórico', symbol: '♛', color: '#b07cd8' };

const DOUBTED: Classification[] = ['imprecisao', 'erro', 'perdido', 'capivarada'];

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/**
 * Depois do lance, o adversário pode ganhar material (2 pontos ou mais)?
 * Pega também o caso de 18.Bd6 na Imortal: a peça que fica para trás não é a que se moveu.
 */
export function leavesMaterial(fenAfter: string): boolean {
  const c = new Chess(fenAfter);
  for (const x of c.moves({ verbose: true })) {
    if (!x.captured) continue;
    c.move(x);
    const recapture = c.moves({ verbose: true }).some((y) => y.to === x.to);
    c.undo();
    const net = recapture ? VALUE[x.captured] - VALUE[x.piece] : VALUE[x.captured];
    if (net >= 2) return true;
  }
  return false;
}

/** Lado que venceu a partida (null no empate). */
function winnerSide(g: HistoryGame): 'white' | 'black' | null {
  return g.result === '1-0' ? 'white' : g.result === '0-1' ? 'black' : null;
}

export function reviewHistoryGame(g: HistoryGame): {
  moves: LuaMove[];
  accuracy: { white: number | null; black: number | null };
} {
  const r = buildReview(new Chess().fen(), g.moves, toAnalysisResults(g.evals));
  const winner = winnerSide(g);
  const moves = r.moves.map((m) => ({
    ...m,
    historic:
      g.absurd &&
      DOUBTED.includes(m.classification) &&
      (winner === null || winner === m.mover) &&
      (m.sacrifice || leavesMaterial(m.fenAfter)),
  }));
  // Lances históricos ficam fora da precisão.
  const skip = new Set(moves.filter((m) => m.historic).map((m) => m.ply - 1));
  const accuracy = gameAccuracies(g.evals.map((e) => winPct(e.s)), true, skip);
  return { moves, accuracy };
}

/** "Tal, Mihail" → "Tal"; "Carlsen,M" → "Carlsen"; "Comp Deep Blue" → "Deep Blue". */
export function surname(name: string): string {
  const s = (name.includes(',') ? name.split(',')[0] : name).trim().replace(/^Comp\s+/i, '');
  return s || name.trim() || '?';
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/**
 * Escolhe o modelo. Lances seguidos (ply, ply+1, ply+2) caem em modelos diferentes,
 * porque a lista tem pelo menos 3 modelos e o índice anda de um em um.
 */
function pick(list: string[], id: string, ply: number): string {
  return list[(hash(id) + ply) % list.length];
}

function fill(t: string, v: Record<string, string>): string {
  return t.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '');
}

const TEXTS: Record<Classification | 'historic', string[]> = {
  brilhante: [
    'Au au au! {who} jogou {san} e entregou material de propósito. Que lance brilhante!',
    'Meu rabo não para de abanar! {san} é brilhante: {who} sacrificou e funciona!',
    'Uau! {who} achou {san}, um sacrifício brilhante. Isso é coisa de gênio!',
  ],
  excelente: [
    '{who} achou {san}, o único lance bom aqui. Excelente! Au!',
    'Que faro! {san} era o lance certo e {who} não deixou escapar.',
    '{san}! {who} viu o que quase ninguém veria. Lance excelente!',
  ],
  traicoeiro: [
    'Hehe, {san} é traiçoeiro! {who} armou uma cilada: só uma resposta segura a posição.{best}',
    '{who} jogou {san}. Não é o mais forte, mas é cheio de armadilhas!{best}',
    'Farejei uma arapuca! Com {san}, {who} deixa o adversário com um único caminho.{best}',
  ],
  melhor: [
    '{who} jogou {san}. É exatamente o que o Stockfish jogaria!',
    '{san} é o melhor lance. Muito bem, {who}!',
    'Boa, {who}! {san} é perfeito nesta posição.',
    '{who} escolheu {san}, o lance mais forte. Ganhei um petisco por acertar também!',
  ],
  otimo: [
    '{san} é ótimo, {who}. Quase igual ao melhor lance!',
    '{who} jogou {san}. Lance ótimo, bem pertinho do ideal.',
    'Gostei de {san}, {who}! Muito bom mesmo.',
  ],
  bom: [
    '{san} é um bom lance de {who}.{best}',
    '{who} jogou {san}. Tudo certo por aqui.{best}',
    'Lance bom, {who}: {san}.{best}',
  ],
  livro: [
    '{who} jogou {san}, um lance de teoria. Isso está nos livros de abertura!',
    '{san} é teoria conhecida. {who} sabe a abertura de cor.',
    'Lance de livro: {san}. {who} está seguindo o caminho conhecido.',
  ],
  imprecisao: [
    'Hmm... {san} é uma imprecisão de {who}.{best}',
    'Minhas orelhas abaixaram um pouco: {san} não é o mais preciso, {who}.{best}',
    '{who} jogou {san}. Dava para fazer melhor.{best}',
  ],
  erro: [
    'Ai, ai... {san} é um erro de {who}.{best}',
    '{who} escorregou com {san}. É um erro!{best}',
    'Rosnado baixinho... {san} piora a posição de {who}.{best}',
  ],
  perdido: [
    '{who} deixou passar a chance de punir o adversário com {san}.{best}',
    'Ah não! {san} desperdiça a oportunidade, {who}.{best}',
    '{who} jogou {san} e perdeu a chance de aproveitar o erro do outro.{best}',
  ],
  capivarada: [
    'AU! {san} é uma capivarada de {who}! Até eu, que sou cachorra, vi essa!{best}',
    'Escondi o focinho debaixo da pata... {san} é uma capivarada, {who}!{best}',
    'Que susto! {who} jogou {san}, uma capivarada.{best}',
  ],
  // Sem dizer que o lance é famoso: só a partida é famosa, não sabemos qual lance ficou na história.
  historic: [
    '{san}! {who} entrega material e parte para o ataque. O Stockfish de hoje preferia {bestSan}, mas na hora, do outro lado do tabuleiro, defender não era nada fácil!',
    'Que coragem! Com {san}, {who} deixa material para trás. O Stockfish acha {bestSan} mais forte, mas o ataque de {who} deu certo nesta partida.',
    '{who} jogou {san}, um lance ousado que entrega material! O Stockfish prefere {bestSan}, mas é esse estilo que deixa partidas assim tão bonitas.',
  ],
};

const MOOD: Record<Classification, LuaMood> = {
  brilhante: 'empolgada',
  excelente: 'empolgada',
  traicoeiro: 'feliz',
  melhor: 'feliz',
  otimo: 'feliz',
  bom: 'feliz',
  livro: 'feliz',
  imprecisao: 'preocupada',
  erro: 'preocupada',
  perdido: 'preocupada',
  capivarada: 'assustada',
};

const PIECE: Record<string, string> = { p: 'um peão', n: 'um cavalo', b: 'um bispo', r: 'uma torre', q: 'a dama' };
const PROMO: Record<string, string> = { q: 'dama', r: 'torre', b: 'bispo', n: 'cavalo' };

/** Frase extra para lances especiais: roque, promoção, en passant, captura e xeque. */
function special(m: LuaMove): string {
  const c = new Chess(m.fenBefore);
  const mv = c.move({ from: m.from, to: m.to, promotion: m.uci[4] });
  const out: string[] = [];
  if (mv.isKingsideCastle()) out.push('Roque pequeno: o rei vai para um cantinho seguro.');
  else if (mv.isQueensideCastle()) out.push('Roque grande: o rei se esconde do outro lado.');
  if (mv.isEnPassant()) out.push('Captura en passant! O peão come o outro "de passagem".');
  else if (mv.captured) out.push(`Captura ${PIECE[mv.captured]}!`);
  if (mv.promotion) out.push(`O peão chegou ao fim e foi promovido a ${PROMO[mv.promotion]}!`);
  if (c.isCheckmate()) out.push('Xeque-mate!');
  else if (c.inCheck()) out.push('Xeque!');
  return out.join(' ');
}

function intro(g: HistoryGame): string {
  if (g.intro) return `Au au! Eu sou a Lua. ${g.intro}`;
  const when = g.year ? ` em ${g.year}` : '';
  const where = g.event ? ` no evento ${g.event}` : '';
  const site = g.site && g.site !== '?' && g.site !== g.event ? ` (${g.site})` : '';
  return `Au au! Eu sou a Lua. Esta partida foi jogada${where}${site}${when}: ${surname(g.white)} com as brancas e ${surname(g.black)} com as pretas. Use as setas para andar pelos lances!`;
}

function ending(g: HistoryGame, last: LuaMove): { text: string; mate: boolean } {
  const c = new Chess(last.fenAfter);
  if (c.isCheckmate()) {
    return { text: `Fim de jogo: ${surname(last.mover === 'white' ? g.white : g.black)} deu xeque-mate! Au au au!`, mate: true };
  }
  if (g.result === '1/2-1/2') {
    const why = c.isStalemate() ? ' por afogamento' : '';
    return { text: `A partida terminou em empate${why}.`, mate: false };
  }
  const winner = g.result === '1-0' ? g.white : g.black;
  // Sem mate a partida pode ter acabado por abandono, tempo ou decisão do árbitro: não dá para saber.
  return { text: `Fim de jogo: vitória de ${surname(winner)}!`, mate: false };
}

const GOOD: Classification[] = ['melhor', 'livro', 'brilhante', 'excelente'];

/** Seta do melhor lance quando o lance jogado não foi o melhor (inclusive nos lances históricos). */
export function bestArrow(m: LuaMove | undefined): [string, string][] {
  if (!m || GOOD.includes(m.classification) || !m.bestUci || m.bestUci === m.uci) return [];
  return [[m.bestUci.slice(0, 2), m.bestUci.slice(2, 4)]];
}

/** ply 0 = introdução; ply n = fala do n-ésimo lance (e, no último, a fala final). */
export function luaSays(g: HistoryGame, moves: LuaMove[], ply: number): { text: string; mood: LuaMood } {
  if (ply <= 0 || moves.length === 0) return { text: intro(g), mood: 'pensativa' };
  const m = moves[Math.min(ply, moves.length) - 1];
  const who = surname(m.mover === 'white' ? g.white : g.black);
  const showBest = m.bestSan && m.bestSan !== m.san ? m.bestSan : null;
  const key = m.historic ? 'historic' : m.classification;
  const text = fill(pick(TEXTS[key], g.id, ply), {
    who,
    san: m.san,
    bestSan: m.bestSan ?? '',
    best: showBest ? ` O melhor era ${showBest}.` : '',
  });
  const extra = special(m);
  let out = extra ? `${extra} ${text}` : text;
  let mood: LuaMood = m.historic ? 'empolgada' : MOOD[m.classification];
  if (m.ply === moves.length && ply >= moves.length) {
    const end = ending(g, m);
    out = `${out} ${end.text}`;
    if (end.mate) mood = 'comemorando';
  }
  return { text: out, mood };
}
