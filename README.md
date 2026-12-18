# ♟ Smart Chess

**Uma plataforma de xadrez para treinar, jogar, analisar partidas e estudar aberturas diretamente no navegador.**

<p align="center">
  <a href="https://gabriel5634.github.io/Smart-chess/"><strong>♟ Acessar Smart Chess</strong></a>
</p>

<p align="center">
  <a href="https://github.com/Gabriel5634/Smart-chess/actions/workflows/deploy.yml">
    <img src="https://github.com/Gabriel5634/Smart-chess/actions/workflows/deploy.yml/badge.svg" alt="Deploy Status">
  </a>
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white" alt="TypeScript 7">
  <img src="https://img.shields.io/badge/Stockfish-19-555555" alt="Stockfish 19">
  <img src="https://img.shields.io/badge/License-GPL--3.0-blue" alt="GPL 3.0">
</p>

---

## Sobre o projeto

O **Smart Chess** é uma aplicação web desenvolvida para reunir diferentes ferramentas de treinamento e estudo de xadrez em um único ambiente.

A proposta é permitir que jogadores pratiquem tática, enfrentem um motor de xadrez, analisem suas próprias partidas e desenvolvam seu conhecimento de aberturas sem depender de contas, assinaturas ou de um servidor próprio.

A aplicação utiliza o **Stockfish 19** para análise e partidas contra o computador. O motor é executado diretamente no navegador por meio de Web Workers e WebAssembly.

O projeto também prioriza a simplicidade de acesso e a privacidade: o progresso do jogador fica armazenado localmente no navegador, com possibilidade de exportação e importação de backups.

## Funcionalidades

### 🧩 1. Treinamento de problemas

Uma biblioteca com aproximadamente 10.000 posições para desenvolver visão tática e capacidade de encontrar os melhores lances.

Recursos disponíveis:

- Rating próprio que evolui conforme o desempenho.
- Problemas organizados por faixa de dificuldade.
- Filtros por tema tático.
- Dicas para auxiliar na resolução.
- Exibição da sequência de solução.
- Histórico de problemas resolvidos.
- Navegação pelos lances da posição.

**Temas disponíveis:**

- Mate em 1, 2 e 3.
- Garfo.
- Cravada.
- Espeto.
- Sacrifício.
- Finais.
- Ataque descoberto.
- Peças desprotegidas.
- Mate no corredor.
- Promoção de peões.

### ♟ 2. Partidas contra Stockfish

Jogue contra o Stockfish 19 e escolha entre oito níveis predefinidos de dificuldade.

Recursos disponíveis:

- Oito níveis de força.
- Escolha entre jogar de brancas, pretas ou lado aleatório.
- Movimentação e validação de lances.
- Possibilidade de desfazer jogadas.
- Histórico navegável da partida.
- Detecção de xeque, xeque-mate e empates.
- Registro automático das partidas concluídas.

Os níveis utilizam configurações diferentes de habilidade e tempo de busca do motor. Nos níveis iniciais, também existe uma probabilidade de o computador realizar um lance aleatório legal, tornando as partidas mais acessíveis.

### 📊 3. Análise de partidas

Utilize o Stockfish para revisar partidas e identificar oportunidades de melhoria.

É possível analisar partidas realizadas no próprio Smart Chess ou importar uma partida externa por meio de PGN.

Recursos disponíveis:

- Importação e interpretação de PGN.
- Análise de posições com Stockfish.
- Gráfico de avaliação da partida.
- Barra de avaliação da posição.
- Identificação do melhor lance.
- Visualização de variantes do motor.
- Navegação pelos movimentos da partida.
- Classificação individual dos lances.
- Análise de posições em um tabuleiro livre.
- Histórico de partidas analisadas.

**Classificações disponíveis:**

| Classificação | Ícone | Significado |
|---|---|---|
| Brilhante | !! | Melhor lance (ou quase) com um sacrifício de peça que funciona, numa posição que não estava já ganha |
| Excelente | ! | O único lance bom da posição: as alternativas pioram muito |
| Traiçoeiro | !? | Não é o melhor, mas é bom e deixa o adversário com uma única resposta que não perde muito |
| Livro | livro | Lance de teoria, presente na biblioteca de aberturas |
| Melhor | estrela | O lance escolhido pelo motor |
| Ótimo | polegar | Quase tão bom quanto o melhor (perde menos de 2 pontos percentuais de chance de vitória) |
| Bom | ✓ | Não estraga a posição (perde de 2 a 5 pontos) |
| Imprecisão | ?! | Piora um pouco a posição (perde de 5 a 10 pontos) |
| Erro | ? | Piora a posição de forma clara (perde de 10 a 20 pontos) |
| Chance perdida | ✗ | Deixou passar a chance de punir um erro do adversário |
| Capivarada | ?? | Lance muito ruim, que entrega material ou a partida (perde 20 pontos ou mais) |

A aba de análise mostra quantos lances de cada tipo cada jogador fez e traz a definição de cada classificação.

As classificações são calculadas pela implementação do Smart Chess com base nas avaliações do Stockfish. Elas são estimativas e não reproduzem necessariamente os algoritmos de classificação de outras plataformas.

### 📚 4. Biblioteca de aberturas

Uma biblioteca para estudar repertórios de brancas e defesas de pretas.

O conteúdo inclui:

- 50 aberturas para as brancas.
- 50 defesas para as pretas.
- Nome em português e internacional.
- Código ECO.
- Sequências de movimentos.
- Tabuleiro interativo.
- Ideia principal de cada abertura.
- Planos estratégicos.
- Armadilhas e observações relevantes.

Também é possível pesquisar por nome ou código ECO e filtrar as posições iniciais por `1.e4`, `1.d4` ou outros movimentos.

## 💾 Dados e privacidade

O Smart Chess foi desenvolvido para funcionar sem uma conta de usuário ou backend próprio.

As informações do jogador são armazenadas localmente por meio do `localStorage` do navegador.

Os dados persistidos incluem:

- Rating de problemas.
- Histórico de problemas.
- Partidas salvas.
- Preferência de áudio.

### Backup e restauração

Para evitar a perda do progresso, a aplicação disponibiliza:

- **Exportar backup:** gera um arquivo JSON com os dados do jogador.
- **Importar backup:** restaura os dados a partir de um arquivo previamente exportado.

Os dados não são sincronizados automaticamente entre navegadores ou dispositivos. Para transferir o progresso, utilize a funcionalidade de backup.

## 🛠️ Tecnologias utilizadas

O projeto utiliza uma arquitetura frontend baseada em React e TypeScript.

| Tecnologia | Aplicação |
|---|---|
| React 19 | Construção da interface |
| TypeScript 7 | Tipagem e segurança do código |
| Vite 8 | Desenvolvimento e build |
| chess.js | Regras, movimentações e validação do xadrez |
| react-chessboard | Tabuleiro interativo |
| Stockfish 19 | Motor de xadrez e análise |
| Web Workers | Execução isolada do motor |
| WebAssembly | Execução do Stockfish no navegador |
| React Router 7 | Navegação entre páginas |
| Vitest | Testes automatizados |
| Testing Library | Testes dos componentes |

### Arquitetura do motor

O Stockfish é executado em um Web Worker separado da interface principal.

O projeto utiliza a versão **Stockfish 19 Lite Single**, compilada para WebAssembly e com execução em uma única thread.

O módulo responsável pela comunicação implementa o protocolo UCI e gerencia:

- Inicialização do motor.
- Envio de comandos.
- Recebimento de avaliações e variantes.
- Gerenciamento de operações.
- Cancelamento de buscas.
- Timeouts.
- Tratamento de falhas e recuperação do Worker.

Essa abordagem permite realizar análises sem bloquear diretamente a interface durante os cálculos do motor.

## 📁 Estrutura do projeto

```text
Smart-chess/
│
├── .github/
│   └── workflows/
│       └── deploy.yml
│
├── public/
│   ├── puzzles/
│   └── stockfish/
│
├── scripts/
│   └── copy-stockfish.mjs
│
├── src/
│   ├── components/
│   │   ├── Board
│   │   ├── EvalBar
│   │   ├── EvalGraph
│   │   └── MoveList
│   │
│   ├── data/
│   │   └── openings.json
│   │
│   ├── lib/
│   │   ├── engine.ts
│   │   ├── analysis.ts
│   │   ├── review.ts
│   │   ├── puzzles.ts
│   │   ├── openings.ts
│   │   ├── storage.ts
│   │   ├── levels.ts
│   │   └── elo.ts
│   │
│   └── pages/
│       ├── Home.tsx
│       ├── Puzzles.tsx
│       ├── Play.tsx
│       ├── Analysis.tsx
│       ├── Openings.tsx
│       └── OpeningDetail.tsx
│
├── tests/
│
├── LICENSE
├── package.json
├── tsconfig.json
└── vite.config.ts
```

**Organização dos módulos:**

- `components/`: componentes reutilizáveis da interface.
- `pages/`: páginas e funcionalidades principais.
- `lib/`: lógica de xadrez, integração com o motor, análise e armazenamento.
- `data/`: biblioteca de aberturas.
- `public/puzzles/`: arquivos de problemas.
- `public/stockfish/`: arquivos do motor utilizados no navegador.
- `tests/`: testes automatizados.
- `scripts/`: scripts auxiliares de preparação dos recursos.

## 🚀 Executar localmente

### Requisitos

- Node.js 22 ou superior.
- npm.
- Navegador moderno com suporte a WebAssembly e Web Workers.
- Git para clonar o repositório.

### 1. Clonar o repositório

```bash
git clone https://github.com/Gabriel5634/Smart-chess.git
```

### 2. Entrar na pasta

```bash
cd Smart-chess
```

### 3. Instalar dependências

```bash
npm install
```

Durante a instalação, o script `postinstall` copia os arquivos do Stockfish para `public/stockfish`.

### 4. Iniciar o ambiente de desenvolvimento

```bash
npm run dev
```

A aplicação estará disponível em:

```text
http://localhost:5173
```

## 🧪 Testes e build

O projeto utiliza Vitest e Testing Library para verificar o funcionamento dos módulos e componentes.

**Executar os testes:**

```bash
npm test
```

**Gerar a versão de produção:**

```bash
npm run build
```

O processo de build executa a verificação de tipos do TypeScript e gera os arquivos otimizados na pasta `dist/`.

**Visualizar a versão de produção localmente:**

```bash
npm run preview
```

## ⚙️ Integração e publicação

O projeto utiliza GitHub Actions para automatizar o processo de publicação.

O workflow de deploy é executado quando existe um push na branch `main` ou quando é iniciado manualmente.

O processo inclui:

1. Checkout do repositório.
2. Configuração do Node.js.
3. Instalação das dependências.
4. Execução dos testes automatizados.
5. Verificação e build do projeto.
6. Publicação dos arquivos de produção no GitHub Pages.

A aplicação publicada pode ser acessada em:

https://gabriel5634.github.io/Smart-chess/

## 📜 Licença e créditos

O código-fonte do Smart Chess é distribuído sob a licença **GNU General Public License v3.0 (GPL-3.0)**, conforme o arquivo `LICENSE`.

O projeto utiliza tecnologias e recursos de terceiros:

- **Stockfish:** motor de xadrez de código aberto, distribuído sob GPLv3.
- **Lichess:** origem da base de problemas de xadrez, disponibilizada sob CC0.
- **chess.js:** biblioteca de regras e movimentação de xadrez.
- **react-chessboard:** componente de tabuleiro para React.

Os respectivos projetos mantêm seus próprios termos de licença e atribuição.

## 🤝 Contribuições

Contribuições são bem-vindas!

Para contribuir:

1. Faça um fork do repositório.
2. Crie uma branch para sua alteração.
3. Implemente e teste suas modificações.
4. Execute `npm test` e `npm run build`.
5. Envie um Pull Request descrevendo as alterações.

Mantenha a organização dos módulos e procure adicionar testes para novas funcionalidades e correções.

---

<p align="center">
  Desenvolvido para tornar o estudo e a prática do xadrez mais acessíveis.
  <br>
  <strong>Smart Chess ♟</strong>
</p>
