# Configuração e ambientes

> **Estado:** implementado · **Última verificação:** 28/11/2026, carregamento do modelo no navegador e `next.config.ts`.

## Variáveis suportadas

As variáveis documentadas em .env.example são lidas no servidor:

| Variável | Padrão | Valores/efeito |
| --- | --- | --- |
| WIKI_WORKSPACE_DIR | <raiz do projeto>/workspace | caminho absoluto recomendado para os dados locais; o código também aceita o valor informado pelo ambiente |
| PERSISTENCE_DRIVER | sqlite | use filesystem para uma biblioteca legada em arquivos |
| SQLITE_DATABASE_PATH | canon-codex.sqlite dentro de WIKI_WORKSPACE_DIR | caminho de um banco específico, inclusive após importação ou restauração |

Exemplo seguro:

    WIKI_WORKSPACE_DIR=C:\Dados\canon-codex
    PERSISTENCE_DRIVER=sqlite

Use .env.local, que é ignorado pelo Git. Não coloque conteúdo de usuário, tokens ou chaves reais
em .env.example, README, testes ou commits.

## Configuração da pesquisa semântica

O servidor local entrega os arquivos versionados de `public/semantic-model/assin2-q8-v1/`.
Ao abrir **Pesquisa semântica** em um mundo SQLite, um Web Worker carrega os arquivos da
mesma origem e executa a inferência em CPU com WebAssembly. A URL inclui a versão dos arquivos
e o cache HTTP pode reutilizá-los por um ano. Veja como
[preparar os arquivos do modelo](../contributing/development.md#preparar-os-arquivos-do-modelo).

## Variáveis que não são mais lidas

`NEXT_PUBLIC_TLDRAW_LICENSE_KEY` era a chave do tldraw de Quadros e Cenas. Os dois canvas usam
Konva e nenhum código lê mais a variável; ela pode sair do `.env.local`.

`CANON_SEMANTIC_PYTHON` e `CANON_SEMANTIC_MODEL_PATH` pertenciam ao ambiente Python da pesquisa
semântica. Podem sair do `.env.local` após a migração para o navegador.

## Desenvolvimento e produção local

Em desenvolvimento, execute pnpm dev; o processo usa o workspace configurado e o servidor local
do Next.js. Para uma execução de produção, construa primeiro com pnpm build e depois execute
pnpm start. As opções de migração, backup e restauração estão em [SQLite](../data/sqlite.md).

O next.config.ts configura:

- sem o indicador do Next.js no canto da tela em desenvolvimento (`devIndicators: false`); erros de
  compilação e de execução continuam aparecendo;
- exclusão do workspace e dos arquivos SQLite do rastreamento do build;
- limite de corpo de 2mb para Server Actions;
- imagens Next sem otimização (unoptimized: true) porque o optimizer não encaminha o cookie do
  mundo ativo aos assets locais;
- qualidades 75 e 90 para a configuração de imagens.

O limite de 2mb não deve ser atribuído automaticamente a POST /api/assets, que é um Route
Handler separado e não define limite próprio. Os formatos suportados de imagem estão em
src/domain/assets/mimeType.ts.

## Seleção de mundo

O cookie canon-codex-world é HttpOnly, SameSite lax, escopo / e duração de um ano. Ele seleciona
o mundo para páginas, Server Actions e Route Handlers. Não é uma sessão autenticada e não deve ser
tratado como autorização.
