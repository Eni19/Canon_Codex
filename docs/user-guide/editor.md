# Editor e conteúdo

> **Estado:** implementado · **Última verificação:** 29/11/2026, índice **Seções** em
> `src/components/editor/content-renderer.tsx`; em 26/11/2026, rótulos em negrito contra os textos
> de `src/`.

## Páginas e salvamento

O conteúdo fica separado dos metadados em `content.json`, no formato `tiptap-json`, com uma lista
`pages[]`. Cada página tem nome de até 40 caracteres e um corpo JSON Tiptap. Sempre existe ao menos
uma página.

Na edição de um registro:

1. escreva na página ativa;
2. use **Nova página** ou **Novo capítulo** quando o tipo permitir;
3. renomeie a página na linha de nome;
4. exclua a página ativa somente quando existir outra;
5. salve o formulário do registro.

O limite visual é de cinco páginas para a maioria dos tipos, uma para conceitos e 50 para contos.
Esses limites são da tela; o schema de conteúdo aceita de 1 a 50 páginas.

Na leitura, as páginas aparecem como abas; as setas, Home e End trocam de aba pelo teclado.
Dentro de uma página longa, use **Título 1** e **Título 2** para criar seções: com dois ou mais
desses títulos, a ficha mostra um índice **Seções** no topo da página, e cada item leva até o
título correspondente. Quando o texto rola dentro de uma caixa própria, como na página do
personagem, só essa caixa rola, e o título fica logo abaixo das abas. O índice é derivado do texto
e não muda o formato salvo.

## Datas do calendário do mundo

Campos de propriedade definidos com `kind: 'date'` usam o calendário do mundo ativo. Na criação de
um registro, inclusive Evento, e na edição, escolha a precisão de cada limite: somente ano, ano e mês ou dia completo. Ano zero,
anos negativos, aproximação e fim de intervalo são aceitos; um dia exige mês e o fim não pode ficar
antes do início. O controle é composto por campos de texto/select, não por `input type="date"`, para
que anos fictícios não dependam do suporte do navegador.

O leitor formata a mesma data com nomes de mês, dia da semana e era do mundo. Um valor novo é
armazenado como objeto com `start` obrigatório e `end` opcional, com `year`, `month?`, `day?` e
`approximate?` em cada limite. Strings ISO antigas (`AAAA-MM-DD`) continuam legíveis e editáveis;
ao salvar outros campos, elas permanecem como strings ISO. A conversão explícita por mundo, com
prévia, relatório e backup, fica em **Calendário → Conversão de datas**.

## Blocos e formatação

O editor compartilha extensões com o modo de leitura. Há negrito, itálico, headings 1–3, listas
com marcadores e numeradas, citações, divisores e links. O botão **Novo bloco de texto** cria um
parágrafo; o menu de cada bloco permite mover para cima/baixo ou excluir.

Digite `/` para abrir o menu de comandos:

- títulos 1, 2 e 3, parágrafo, listas e citação;
- callout de informação, aviso ou perigo;
- divisor horizontal;
- link para registro;
- dado `d4`, `d6`, `d8`, `d10`, `d12` ou `d20`.

Digite `@` para buscar um registro e inserir um link interno. O nó armazena `entityId` e um rótulo
de exibição; a identidade não depende de título ou slug.

## Imagens

Na edição de um registro, o seletor de capa ou símbolo cosmológico envia a imagem para
POST /api/assets por meio das Server Actions de assets. Quadros também enviam imagens inseridas no
canvas pelo mesmo handler. O original do usuário permanece no local de origem durante a importação;
o Canon Codex trabalha com a cópia interna.

O Tiptap inclui a extensão Image e existe um helper de upload, mas a auditoria não encontrou um
comando do menu / ou outro consumidor atual que o conecte ao ContentEditor. Portanto, upload de
imagem inline dentro do corpo não é anunciado como recurso disponível nesta versão. O Route Handler
não declara limite de tamanho próprio; as ações de formulário do Next.js têm limite de corpo de
2 MB em next.config.ts.

## Limitações conhecidas

- O conteúdo Tiptap é opaco para `domain/`; buscas full-text no corpo não são implementadas.
- O formulário salva o documento inteiro junto com o registro; não há autosave independente do
  botão **Salvar** para páginas de registro.
- A migração de conteúdo legado v1 transforma `body` único em uma página `Principal`; detalhes de
  compatibilidade estão em [migrações](../data/migrations.md).
