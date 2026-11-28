# ADR-012 · Pesquisa semântica local

## Estado atual em 28/11/2026

A pesquisa semântica está implementada para os registros ativos de mundos no SQLite. A interface
combina filtros de origem e tipo, mostra o progresso do índice e abre a fonte do trecho retornado.
A primeira visita à tela, em um mundo SQLite, inicia a preparação local e a indexação
automaticamente. `scripts/semantic-search/setup.mjs` prepara um ambiente compartilhado por
instalação e reaproveita o cache offline. O [guia de pesquisa](../user-guide/semantic-search.md)
descreve a operação.

## Contexto

A busca por nomes e etiquetas atende à navegação e aos seletores. A pesquisa semântica precisa
encontrar passagens das páginas de conteúdo e das fichas usando perguntas em português. O
[ADR-006](ADR-006-sqlite-storage.md) fornece IDs e revisões para acompanhar alterações do corpus.
O conteúdo processado pertence à instalação local.

## Decisão

- Indexar os títulos e aliases, o texto das páginas de conteúdo e os campos textuais declarados da
  ficha. A coleção inclui os tipos personalizados e abrange o mundo ativo. Campos estruturados
  reservados ao mestre, mídia, quadros, cenas e playlists ficam fora da extração.
- Usar o modelo `ricardo-filho/bert-base-portuguese-cased-nli-assin-2` em CPU, num subprocesso
  Python iniciado sob demanda. O modelo publicado tem 768 dimensões. O aplicativo e o
  subprocesso trocam requisições por entrada e saída padrão. A rotina de instalação prepara o
  cache da revisão fixada, e a inferência usa os arquivos locais.
- Dividir a fonte em trechos de até cerca de 240 tokens, com contexto de título e seção quando
  disponível e pequena sobreposição ao dividir um parágrafo longo. O trecho exibido guarda o
  texto e a origem da fonte.
- Guardar vetores normalizados como BLOBs `float32` em SQLite. Filtrar mundo, origem, tipo,
  revisão e lixeira antes do cosseno exato. Retornar o melhor trecho de cada registro, com limite
  selecionável e padrão de dez.
- Ativar por mundo. A revisão de cada registro funciona como fila persistida de trabalho.
  Inferência ocorre fora da transação e a publicação confere a revisão e o perfil. O perfil
  inclui o modelo, a versão da extração e as definições das propriedades.

## Alternativas

Uma biblioteca vetorial externa acrescentaria um serviço e duplicaria o gerenciamento de dados.
Uma extensão vetorial local pode reduzir a latência com corpus maior. A busca exata mantém uma
base de comparação e usa as chaves e filtros existentes. Um modelo via API externa mudaria a
fronteira de privacidade ao transmitir a consulta e o corpus.

## Consequências

O SQLite continua sendo dono dos registros e do índice. O descarte definitivo remove os trechos
derivados em cascata. Uma atualização do perfil exige reconstrução e a tela pode retornar
resultados parciais enquanto o índice converge. A pesquisa por nome continua disponível pela
paleta. **Planejado:** um consumidor futuro pode reaproveitar as fontes retornadas para responder
perguntas. A primeira entrega fornece pesquisa e referências.
