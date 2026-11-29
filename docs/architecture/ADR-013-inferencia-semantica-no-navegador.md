# ADR-013 · Inferência semântica no navegador

## Estado atual em 28/11/2026

Este ADR substitui a execução da inferência descrita no
[ADR-012](ADR-012-pesquisa-semantica-local.md). A pesquisa semântica continua disponível
para mundos SQLite em uma instalação local de uma pessoa.

## Contexto

O subprocesso do ADR-012 exigia um interpretador Python e um ambiente virtual na instalação.
A preparação do ambiente precedia a indexação e as consultas. Os registros e suas revisões
já ficam no SQLite, que também mantém os dados derivados do índice.

## Decisão

- Executar a inferência de trechos e consultas em um Web Worker com Transformers.js, ONNX Runtime
  Web e WebAssembly em CPU. Comparar vetores que usam o mesmo perfil de modelo e extração.
- Servir, na mesma origem, uma exportação ONNX quantizada do modelo em português do ADR-012,
  com tokenizer e runtime versionados. Preparar esses arquivos antes de distribuir o aplicativo.
- Ativar automaticamente por mundo na primeira abertura da pesquisa. Processar revisões pendentes
  enquanto a wiki está aberta no navegador e retomá-las nas próximas visitas.
- Entregar fontes de registros pendentes com base no estado do SQLite. Validar identificação do
  mundo, revisão e perfil ao publicar trechos e vetores. Calcular o cosseno exato no servidor
  após aplicar os filtros de mundo, origem, tipo, revisão e lixeira.
- Reconstruir o índice produzido em Python ao trocar o perfil. Os registros continuam sendo a
  fonte para reconstrução e backups incluem os dados derivados do índice.
- Manter a operação em localhost. Autenticação e hospedagem para várias pessoas pertencem
  à evolução registrada no issue #22.

## Alternativas

Manter o subprocesso Python preservaria o ambiente de inferência anterior e a dependência do
interpretador em cada instalação. Executar ONNX no Node concentraria a inferência no servidor.
Usar um serviço externo enviaria o texto dos registros e das consultas para fora da instalação.

## Consequências

O navegador prepara a inferência antes de produzir o primeiro vetor e pode reaproveitar os
arquivos em cache. A indexação depende de uma sessão aberta na wiki. O SQLite preserva os
avanços já publicados entre sessões. A busca por nomes e etiquetas fica disponível na paleta
durante a preparação e a reconstrução do índice.
