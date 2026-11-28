# Pesquisa semântica

> **Estado:** implementado · **Última verificação:** 28/11/2026, interface em
> `src/components/search/semantic-search.tsx` e rotas em `src/app/api/search/semantic/`.

A pesquisa semântica encontra trechos sobre um assunto, mesmo quando o registro usa termos
diferentes. Por exemplo, tente “personagens que desapareceram no inverno”. A pesquisa usa os
registros do mundo ativo.

## Preparar o índice

Abra um mundo e escolha **Pesquisa semântica** na barra lateral. Com o SQLite e o Python
instalados, o aplicativo prepara o modelo e começa a indexar automaticamente. A tela mostra a
preparação do modelo primeiro e depois quantos registros já foram indexados. A primeira
preparação pode baixar dependências e pesos. Depois, a indexação e as consultas usam o cache
local e podem rodar offline. [Configuração](../reference/configuration.md#configuração-da-pesquisa-semântica)

Se houver uma falha, use **Tentar indexar novamente**. Você já pode pesquisar os trechos prontos
durante a indexação. A página avisa quando a consulta abrange só parte dos registros.

Depois de ativado, o índice acompanha novos registros e edições em segundo plano.

## Pesquisar

1. Digite uma pergunta ou descrição de até 500 caracteres.
2. Em **Origem**, escolha **Todas**, **Página de conteúdo**, **Ficha** ou **Identidade**.
   A identidade reúne o título e os apelidos do registro.
3. Em **Tipo de registro**, escolha **Todos** ou um dos tipos do mundo. Em **Limite de resultados**,
   escolha 5, 10, 20 ou 50. O padrão é 10.
4. Clique em **Pesquisar**. Cada registro aparece com seu trecho mais próximo da consulta.
   O resultado mostra o título, o tipo de registro, a origem e a pontuação de similaridade.
   As maiores pontuações aparecem primeiro.
5. Clique no título para abrir a página de conteúdo correspondente ou o registro, conforme a
   origem do trecho. Na página de conteúdo, use **Abrir registro** para ver o registro completo.

Se você pesquisou durante a indexação, repita a consulta depois que ela terminar para incluir
os trechos adicionados nesse intervalo.
