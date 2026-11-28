# Configuração e ambientes

> **Estado:** implementado · **Última verificação:** 28/11/2026, `.env.example`, `next.config.ts` e o processo Python da pesquisa.

## Variáveis suportadas

As variáveis documentadas em .env.example são lidas no servidor:

| Variável | Padrão | Valores/efeito |
| --- | --- | --- |
| WIKI_WORKSPACE_DIR | <raiz do projeto>/workspace | caminho absoluto recomendado para os dados locais; o código também aceita o valor informado pelo ambiente |
| PERSISTENCE_DRIVER | sqlite | use filesystem para uma biblioteca legada em arquivos |
| SQLITE_DATABASE_PATH | canon-codex.sqlite dentro de WIKI_WORKSPACE_DIR | caminho de um banco específico, inclusive após importação ou restauração |
| CANON_SEMANTIC_PYTHON | python3 em Unix, python no Windows | interpretador com as dependências da pesquisa semântica instaladas |
| CANON_SEMANTIC_MODEL_PATH | cache local da revisão fixada | diretório opcional de um SentenceTransformer compatível |

Exemplo seguro:

    WIKI_WORKSPACE_DIR=C:\Dados\canon-codex
    PERSISTENCE_DRIVER=sqlite

Use .env.local, que é ignorado pelo Git. Não coloque conteúdo de usuário, tokens ou chaves reais
em .env.example, README, testes ou commits.

## Configuração da pesquisa semântica

Para o driver SQLite, prepare um Python 3.11 ou superior com as dependências da pesquisa
semântica. O exemplo usa um ambiente virtual em Linux ou macOS.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r scripts/semantic-search/requirements.txt
.venv/bin/python scripts/semantic-search/worker.py --download
```

No Windows, use `python -m venv .venv` e execute os dois últimos passos com
`.venv\Scripts\python.exe`. Defina `CANON_SEMANTIC_PYTHON` em `.env.local`
com o caminho desse interpretador e reinicie o servidor. O passo `--download` baixa os pesos para
o cache local. Use o mesmo usuário e cache (`HF_HOME`, se personalizado) ao baixar e executar.
A indexação e as consultas usam o modelo local. O restante do Canon Codex pode ser usado sem
configurar Python.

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
  O build inclui o script do processo semântico;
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
