# Configuração e ambientes

> **Estado:** implementado · **Última verificação:** 28/11/2026, preparação automática em `scripts/semantic-search/setup.mjs` e `next.config.ts`.

## Variáveis suportadas

As variáveis documentadas em .env.example são lidas no servidor:

| Variável | Padrão | Valores/efeito |
| --- | --- | --- |
| WIKI_WORKSPACE_DIR | <raiz do projeto>/workspace | caminho absoluto recomendado para os dados locais; o código também aceita o valor informado pelo ambiente |
| PERSISTENCE_DRIVER | sqlite | use filesystem para uma biblioteca legada em arquivos |
| SQLITE_DATABASE_PATH | canon-codex.sqlite dentro de WIKI_WORKSPACE_DIR | caminho de um banco específico, inclusive após importação ou restauração |
| CANON_SEMANTIC_PYTHON | ambiente virtual gerenciado pelo app | interpretador opcional com as dependências da pesquisa semântica instaladas |
| CANON_SEMANTIC_MODEL_PATH | cache local da revisão fixada | diretório opcional de um SentenceTransformer compatível |

Exemplo seguro:

    WIKI_WORKSPACE_DIR=C:\Dados\canon-codex
    PERSISTENCE_DRIVER=sqlite

Use .env.local, que é ignorado pelo Git. Não coloque conteúdo de usuário, tokens ou chaves reais
em .env.example, README, testes ou commits.

## Configuração da pesquisa semântica

Ao abrir **Pesquisa semântica** em um mundo SQLite, o aplicativo prepara o ambiente em segundo
plano. A instalação padrão precisa de Python 3.11 ou superior com o módulo `venv`. O script
cria o ambiente virtual no cache local do sistema, instala as dependências e baixa a revisão
fixada do modelo se necessário. A primeira preparação usa internet. A inferência funciona
offline com os arquivos preparados.

Para antecipar a preparação, execute na raiz do projeto:

```sh
node scripts/semantic-search/setup.mjs
```

O script reaproveita o ambiente virtual quando a lista de dependências permanece igual.
O cache fica em `$XDG_CACHE_HOME/canon-codex/semantic-search` ou
`~/.cache/canon-codex/semantic-search` no Linux, em `~/Library/Caches/canon-codex/semantic-search`
no macOS e em `%LOCALAPPDATA%/canon-codex/semantic-search` no Windows. Os pesos usam o cache
do Hugging Face, compatível com `HF_HOME` quando definido.

Quem usa um ambiente Python próprio pode indicar o interpretador em
`CANON_SEMANTIC_PYTHON`. O script confere as dependências desse interpretador e prepara
o cache do modelo. A instalação automática de pacotes ocorre no ambiente gerenciado.

Em instalações com uma cópia preparada, aponte `CANON_SEMANTIC_MODEL_PATH` para o diretório
do modelo. O processo aceita módulos Transformer, Pooling e Normalize, com tokenizer rápido.
Os pesos locais podem estar em Safetensors ou corresponder aos pesos verificados da revisão padrão.
Escolha um diretório que contenha apenas os arquivos do modelo.

## Variáveis que não são mais lidas

`NEXT_PUBLIC_TLDRAW_LICENSE_KEY` era a chave do tldraw de Quadros e Cenas. Os dois canvas usam
Konva e nenhum código lê mais a variável; ela pode sair do `.env.local`.

## Desenvolvimento e produção local

Em desenvolvimento, execute pnpm dev; o processo usa o workspace configurado e o servidor local
do Next.js. Para uma execução de produção, construa primeiro com pnpm build e depois execute
pnpm start. As opções de migração, backup e restauração estão em [SQLite](../data/sqlite.md).

O next.config.ts configura:

- sem o indicador do Next.js no canto da tela em desenvolvimento (`devIndicators: false`); erros de
  compilação e de execução continuam aparecendo;
- exclusão do workspace, do ambiente virtual Python e dos arquivos SQLite do rastreamento do build.
  O build inclui os scripts da pesquisa semântica e a lista de dependências;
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
