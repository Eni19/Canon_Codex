# Armazenamento em SQLite

> **Estado:** implementado · **Última verificação:** 14/12/2026, tabelas em
> `src/repositories/sqlite/schema.ts`, exportação/importação de mundos em
> `src/services/worlds/worldPackage.ts` e comandos `preview`, `import` e `backup` de
> `scripts/sqlite-storage.ts`.

SQLite é o driver padrão. Uma biblioteca usa um arquivo `canon-codex.sqlite`, que reúne os
mundos, registros, documentos, imagens, quadros, cenas, playlists, lixeira e históricos de conversão
e troca de origem. O servidor cria um mundo inicial na primeira abertura de uma biblioteca nova.
Se encontrar a árvore legada no caminho padrão, pede a migração explícita antes de inicializar.

O arquivo padrão fica dentro de `WIKI_WORKSPACE_DIR`. Para apontar para outro banco, defina
`SQLITE_DATABASE_PATH` em `.env.local` e reinicie. O aplicativo usa `node:sqlite`. Use Node 24 LTS
atualizado, com versão mínima 24.15.0.
Em sistemas que oferecem permissões POSIX, novos bancos e arquivos publicados pela CLI são criados
com leitura e gravação para o proprietário.

## Migrar uma biblioteca de arquivos

Pare o servidor que grava na origem e mantenha uma cópia privada do legado. Use caminhos explícitos.
O destino deve ser um **arquivo novo** em um diretório já existente, fora da pasta legada e em um
sistema de arquivos local com suporte a hard links. Os caminhos a seguir são ilustrativos.

```sh
pnpm storage preview /dados/codex-legado
pnpm storage import /dados/codex-legado /dados/codex-sqlite/canon-codex.sqlite
```

A prévia inventaria documentos e contabiliza alvos ausentes nas relações, aparições e origens,
além de origens que referenciam um registro de outro tipo. Os erros mostram o arquivo que precisa
de revisão, como um ID duplicado, um original ausente ou uma operação de calendário interrompida.
Uma pasta dentro de `worlds/` que não tem `world.json` não interrompe a prévia nem a importação:
ela é pulada sem alterações, gera um aviso `pasta ignorada` no terminal e aparece na lista
`ignoradas` do resumo, com o caminho e o motivo. Confira essa lista antes de ativar o banco, porque
um mundo cujo `world.json` se perdeu fica fora do SQLite. **Importar mundo**, na interface, também
desconsidera subpastas sem `world.json`, mas sem listá-las; se nenhuma tiver o arquivo, avisa que
nenhum mundo válido foi encontrado.
A importação valida um banco temporário antes de publicar o destino. A origem permanece disponível para inspeção e para
operar com `PERSISTENCE_DRIVER=filesystem`. A biblioteca antiga contém o estado até a migração.
Edições posteriores existem apenas no SQLite. **Importar mundo** continua disponível na interface
para adicionar um ou mais mundos ativos via `.zip`, seleção de pasta ou caminho local.

Para ativar o banco importado, use estas variáveis em `.env.local`.

```dotenv
PERSISTENCE_DRIVER=sqlite
SQLITE_DATABASE_PATH=/dados/codex-sqlite/canon-codex.sqlite
```

## Backup e restauração

```sh
pnpm storage backup /dados/codex-sqlite/canon-codex.sqlite /backups/canon-codex.sqlite
```

O comando abre a origem somente para leitura, cria um snapshot consistente com a API de backup
do SQLite e verifica integridade e chaves estrangeiras. O destino deve ser novo e atender às mesmas
condições de publicação da importação. Para restaurar, preserve o backup original, gere outra cópia
com o mesmo comando e aponte `SQLITE_DATABASE_PATH` para essa cópia. Abra a biblioteca e confira
mundos, imagens e documentos. Para mover a biblioteca inteira a outra instalação, use o backup.
O backup é a única forma de recuperar o que já saiu da lixeira depois do prazo de 7 dias.
Para exportar um mundo isolado (apenas dados ativos, em `.zip` no formato de pasta padrão), use o
botão de exportação na biblioteca (`/`).

## Schema e leitura de artigos

O schema SQL tem versão própria, separada de `schemaVersion` dos documentos. Uma migração SQL pode
alterar documentos quando o JSON gravado precisa mudar; a terceira renomeia o tipo `artifact` para
"Objeto" nos mundos que ainda usam o nome padrão e os leva ao mundo v25; a quarta tira número de
registro e materiais da ficha de Objeto e os leva ao mundo v26; a quinta acrescenta as preferências
do mundo (barra lateral e interfaces) e os leva ao mundo v27. Mundos e registros
preservam seus IDs. Relações e aparições ficam em tabelas com escopo de mundo e ordem explícita.
O SQLite conserva os JSONs de calendário, campos personalizados, documentos Tiptap, o canvas
dos quadros e das cenas. Imagens e variantes são BLOBs separados dos metadados.

Operações compostas usam uma transação SQLite. A lixeira é representada por exclusão lógica.
A remoção de um registro da lista ativa preserva suas aparições enquanto o registro existir na lixeira.

## Prazo da lixeira

Um mundo, registro, quadro, cena, playlist ou imagem com `deleted_at` fica 7 dias na lixeira
([ADR-009](../architecture/ADR-009-trash-retention.md)). `SqliteTrashRepository`
(`src/repositories/sqlite/sqliteTrash.ts`) restaura (`deleted_at = NULL`), apaga na hora e limpa
os vencidos com `DELETE`, numa transação. A limpeza roda ao abrir o banco, depois no máximo uma
vez por hora e antes de listar a lixeira. Apagar um registro remove suas relações e as que apontam
para ele, sua linha do tempo, sua posição no grafo, e reconcilia aparições e origem. Uma imagem
vencida só é apagada quando nenhum documento do mundo cita o ID; restaurar um registro devolve as
imagens que ele cita. Apagar um Codex remove todas as linhas com o seu `world_id`.
Não há coluna nova nem migração: o prazo é calculado a partir de `deleted_at`.
A conversão de datas legadas preserva sua prévia e permite restaurar o estado anterior quando os
registros convertidos continuam compatíveis com o backup.

A leitura interna `SqliteWorldRepository.listArticleSources` entrega metadados, conteúdo e revisão
numérica por mundo ativo, com cursor por UUID e limite por página. A revisão muda com gravações de
metadados e conteúdo. Isso prepara a indexação incremental descrita no
[ADR-006](../architecture/ADR-006-sqlite-storage.md).

## Índice semântico

A sexta migração SQL adiciona `semantic_indexes`, `semantic_records` e `semantic_chunks`.
Ela também recupera arrays de propriedades do tipo Objeto que a quarta migração pode ter
gravado como strings, conforme a versão do SQLite.
O índice é derivado dos registros, ativado por mundo e atualizado conforme seus IDs e revisões.
Cada trecho tem origem, rótulo, texto, vetor `float32` e, para páginas de conteúdo, o ID da
página. A consulta filtra registros ativos e revisões atuais. Um novo perfil de modelo ou extração
reconstrói o índice do mundo. A cascata SQLite remove trechos de registros definitivamente apagados.

O perfil da inferência no navegador invalida os trechos e vetores produzidos pelo ambiente Python
quando o navegador prepara o índice do mundo. O aplicativo recompõe os dados derivados a partir
dos registros. O backup inclui os trechos indexados e os vetores. O cache do modelo fica no
navegador. Consulte o [ADR-013](../architecture/ADR-013-inferencia-semantica-no-navegador.md)
e a [configuração](../reference/configuration.md#configuração-da-pesquisa-semântica).
