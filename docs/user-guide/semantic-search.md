# Pesquisa semântica

> **Estado:** implementado · **Última verificação:** 28/11/2026, interface em
> `src/components/search/semantic-search.tsx` e rotas em `src/app/api/search/semantic/`.

A pesquisa semântica encontra trechos sobre um assunto, mesmo quando o registro usa termos
diferentes. Por exemplo, tente “personagens que desapareceram no inverno”. A pesquisa usa os
registros do mundo ativo.

## Preparar o índice

A pesquisa semântica está disponível com SQLite. Siga a
[configuração da pesquisa semântica](../reference/configuration.md) para instalar as dependências
e baixar o modelo. Depois de preparar o cache do modelo, a indexação e a pesquisa funcionam
offline. As consultas e os registros são processados localmente.

1. Abra um mundo e escolha **Pesquisa semântica** na barra lateral.
2. Clique em **Ativar e indexar**. A página mostra quantos registros já foram indexados.
3. Se houver uma falha, use **Tentar indexar novamente**. Se houver trechos no índice, você já
   pode pesquisá-los durante a indexação ou enquanto corrige a falha. A página avisa quando a
   pesquisa abrange só os registros indexados até aquele momento.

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
