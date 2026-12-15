# Mundos e biblioteca

> **Estado:** implementado · **Última verificação:** 14/12/2026, exportação e importação de mundos em
> `src/components/wiki/codex-launcher.tsx`, `src/components/wiki/world-library-dialogs.tsx` e
> `src/components/wiki/world-manage-dialog.tsx`; álbum de personagens e catálogos interativos em
> `src/components/wiki/codex-settings-dialog.tsx`; em 27/11/2026, rótulos em negrito contra os textos
> de `src/`.

## Selecionar um mundo

Abra `/`. A biblioteca lista os mundos ativos: o mundo ativo aparece em
destaque, com o botão **Continuar**, e os demais ficam em **Outros mundos**, do atualizado mais
recentemente ao mais antigo. Escolha **Continuar** ou clique no nome de um mundo para gravar o cookie
`canon-codex-world` e abrir `/codex`. A barra lateral da biblioteca reúne as ações **Criar Codex** e
**Importar mundo**.

Se não houver mundo, `/` ainda abre a biblioteca sem exigir um mundo ativo. Use **Criar Codex**
ou **Importar mundo** no estado vazio para começar. Na primeira abertura de um banco novo, a biblioteca cria o mundo inicial `Canon Codex` com 17
tipos. Para uma biblioteca antiga, veja a [migração para SQLite](../data/sqlite.md).

No driver legado, se uma pasta de mundo estiver sem `world.json`, a biblioteca exibe um aviso com o nome da pasta
e mantém os demais mundos acessíveis. A pasta não é apagada nem recriada; restaure o arquivo
correspondente de um backup para abrir esse mundo novamente. Para retirar a pasta do aviso, escolha
**Arquivar pasta** e confirme: a biblioteca move a pasta inteira para `trash/worlds/` dentro de
`WIKI_WORKSPACE_DIR`, preservando seus arquivos. Sem mundos disponíveis, uma rota
interna volta para a biblioteca.

## Configurar o que aparece

Em **Configurações**, no fim da barra lateral, escolha o que este mundo mostra. As mudanças são
salvas na hora, valem em qualquer navegador e entram no backup do mundo.

- **Conteúdos**: cada tipo com um resumo e os campos da ficha. Desativado, o tipo some da barra
  lateral e do caderno de `/codex`; os registros continuam no mundo, na busca e nos links. Arraste
  um tipo pela alça, ou use as setas, para mudar a ordem; ela vale para a barra lateral, o menu
  móvel e o caderno. **Voltar à ordem padrão** desfaz a ordem escolhida.
- **Ferramentas**: Calendário, Relacionamentos, Quadros, Cenas e Trilha sonora, cada uma com um
  resumo do que tem. Desativada, some da barra lateral e da página Ferramentas do caderno; nada do
  que foi criado nela é apagado. Desativar a Trilha sonora também tira o tocador da barra.
- **Interfaces**: Organizações, Evidências e Objetos têm duas versões de página. **Interativa** é a
  caixa-arquivo, a parede ou a bancada em 3D; **Prática** mostra a mesma informação numa página
  única, mais direta. Personagens têm **Padrão**, o catálogo em grade e a ficha com o retrato em
  destaque, e **Álbum (opcional)**, o álbum de retratos sobre a mesa do caderno, usado também para
  criar, ler e editar a ficha. Organizações, Evidências, Objetos e Espécies / Povos também escolhem
  o **Catálogo, criação e edição**: **Padrão**, o catálogo em grade e o formulário comum, ou
  **Interativa (opcional)**, com caixas, parede e bancada em 3D e, para espécies, a mapoteca com a
  ficha de campo. O padrão vem marcado.
- **Aparência**: textura dos cartões de registro em Relacionamentos e Quadros, **Normal**, **Sutil**
  (metade da intensidade) ou **Desligada**. Diferente das outras abas, esta escolha fica neste
  navegador e vale para todos os mundos; não entra no backup. Com o alto contraste do sistema
  ativo, a textura fica desligada e o contorno dos cartões reforçado, qualquer que seja a escolha.

A antiga opção **Personalizar guias** foi substituída por estas configurações. Os tipos que ela
escondia neste navegador passam para o mundo na primeira vez que a barra abre.

## Criar um mundo

1. Na barra lateral da biblioteca, escolha **Criar Codex**.
2. Informe um nome não vazio e, opcionalmente, uma descrição.
3. Escolha **Criar e abrir**.

O aplicativo cria um UUID, um slug de diretório único e o catálogo padrão. Dois nomes que gerariam
o mesmo slug recebem sufixos como `-2`; renomear depois muda o nome exibido, não a identidade nem a
pasta.

## Configurar o calendário

Com um mundo aberto, escolha **Calendário** na barra lateral. As vistas **Mês** e **Ano** permitem
consultar períodos e selecionar um dia. Use **Ir para data**, entre as setas do período, para abrir
o seletor de ano, mês e dia. A URL conserva a consulta.

**Baixar PDF** salva o ano exibido, com uma visão geral e as grades de todos os meses. O arquivo
inclui marcos e dias intercalares e usa as cores do tema nos cabeçalhos. O ano inicial é o do
Hoje da campanha, quando definido, ou o ano zero. A exportação aceita anos de até 5.000 dias.
Meses longos são divididos em páginas de até seis semanas. Dias intercalares independentes aparecem
após o mês correspondente e podem ser selecionados; a seleção é conservada na URL ao trocar de vista.
A grade mostra inícios de estações e marcos. Em telas estreitas, use o atalho **Detalhes** abaixo da
grade para ler os nomes e as fases do dia selecionado. A vista anual reúne cartões com duração,
estação inicial e data de até três marcos por mês, com legenda por categoria. A vista **Agenda** lista Eventos ativos cuja data ou intervalo alcança
o mês consultado, com links para os registros; datas parciais e aproximadas aparecem em seção
própria. A lista é paginada e não inclui registros sem data válida.

No teclado, use **Tab** para entrar nos dias do mês. As setas percorrem os dias do trecho,
**Home** e **End** vão ao primeiro ou último dia da semana exibida, **Page Up** e **Page Down**
trocam para o mês anterior ou o próximo mantendo o foco na grade, e **Enter** seleciona.

Na vista mensal, selecione um dia e escolha **Definir como hoje** para registrar a data da campanha.
Depois, **Avançar um dia** passa para a próxima data, inclusive em viradas e dias intercalares.
O botão **Hoje** retorna à data registrada, e o calendário passa a abrir nela. Enquanto a data não
for definida, a navegação começa na origem e **Definir hoje** leva ao painel do dia. **Criar Evento
neste dia** abre o editor com o dia selecionado. Na agenda, **Criar nota de sessão** abre um Evento com título sugerido e a data
de Hoje. A data e o título podem ser alterados antes de salvar.

Para editar o calendário, escolha **Personalizar calendário** na navegação ou role até a seção
abaixo da visão atual. As opções estão agrupadas por assunto e cada uma tem seu próprio salvamento.
Para cadastrar estações, abra **Estações**, escolha **Adicionar
estação**, informe nome, cor e dia/mês de início e escolha **Salvar estações**. A prévia mostra as
datas e cores preenchidas e avisa enquanto houver alterações não salvas. As cores aparecem
nas bordas superiores dos dias e na legenda; a data de início é marcada na grade. Cada início precisa
ser único e existir em todos os anos. A estação vale até o início da próxima, inclusive na virada do ano.

Em **Marcos e categorias**, crie primeiro uma categoria e depois um marco. Informe título,
descrição, categoria e data; escolha **Uma vez** ou **Todos os anos** e, se desejar, acrescente um fim.
Um intervalo anual com fim anterior ao início atravessa a virada do ano. O marco aparece na grade e
no detalhe do dia; o painel lateral reúne os marcos do trecho exibido. A prévia mostra até cinco
marcos com categoria, repetição e datas antes de salvar. Uma categoria em uso não pode
ser removida antes de seus marcos serem removidos ou reclassificados.

Em **Aparência**, aplique **Codex**, **Celeste** ou **Pergaminho**. O Celeste usa tons de
azul-noturno e destaques dourados na capa, nas três vistas e nos formulários. Você pode duplicar um
tema ou criar outro, ajustar cores, nome e imagem de fundo e salvar a escolha para o mundo. O fundo
aceita PNG, JPEG, WebP, GIF ou AVIF de até 8 MB e 40 milhões de pixels; a imagem é copiada para o
mundo ao ser escolhida. Removê-la do tema não apaga a cópia armazenada. Novas cores de texto e
destaque precisam atingir contraste de 4,5:1 com a superfície.
A prévia mostra a composição da capa e uma amostra do mês, incluindo fundo, posição e
escurecimento. O editor avisa quando há alterações ainda não salvas.

Em **Luas**, adicione até cinco luas, informando nome, cor, duração do ciclo e uma data
exata de lua nova; depois escolha **Salvar luas**. A configuração pertence ao mundo. O formulário
mostra uma prévia das fases no dia selecionado enquanto você edita; valores incompletos ou inválidos
pedem correção antes de mostrar a fase. O editor avisa sobre alterações ainda não salvas. A grade mensal
mostra os discos das luas salvas; use **Luas na grade** para escolher quais exibir e selecione um dia para ler a fase e o percentual iluminado de cada
uma. A seleção de um dia intercalar independente também mostra suas fases. Enquanto houver luas
salvas, alterações estruturais ficam bloqueadas. A troca de origem mostra o deslocamento das luas na
prévia e recusa a operação se uma referência cair em um dia intercalar independente.

Em **Estrutura**, a tela permite editar:

- os sete nomes dos dias, o dia da semana no início do ano zero, horas por dia e os nomes/comprimentos individuais dos meses;
- as eras anterior e posterior, o nome da origem e sua posição em mês/dia no ano zero;
- regras de dias intercalares: o mês define onde o dia entra, como último dia do mês ou depois dele; a recorrência define de
  quantos em quantos anos ele aparece; o deslocamento move o primeiro ano do ciclo. As opções de
  salto e inclusão permitem exceções, como saltar anos divisíveis por 100 e incluir novamente os
  divisíveis por 400.

A prévia mostra a posição da origem nos anos `-1`, `0` e `1`, incluindo o nome do dia e da era.
Informe um ano para conferir a duração de cada mês, o total de dias e as regras intercalares ativas.
Ano zero é um ano completo. **Salvar estrutura** valida o rascunho. Em caso de erro, os campos
continuam preenchidos. **Descartar alterações** repõe a configuração salva.
Cada mundo lê e grava seu próprio calendário; se o mundo ativo mudar em outra aba antes de salvar,
o formulário pede para reabrir o calendário, evitando gravar no mundo errado. Datas de registro
já gravadas como `AAAA-MM-DD` continuam legíveis e não são reescritas por esta configuração. Ao
editar um registro, campos `kind: 'date'` usam esse calendário para aceitar ano, mês, dia, ano zero,
anos negativos, aproximação e intervalo; o formato persistido e a compatibilidade ISO estão em
[Armazenamento e modelo de dados](../data/storage.md). Para converter strings antigas, abra
**Converter datas antigas** na tela do calendário; o procedimento e a
recuperação estão no [guia de migração](../data/migrations.md).

Para vincular um acontecimento ao ano zero, crie um **Evento** com data completa e marque **Evento
de origem**. A criação coloca a data no ano zero, no mês e dia informados. Só pode haver um Evento
de origem por mundo. Para trocar, abra **Gerenciar Evento de origem** no calendário,
selecione outro Evento, revise a prévia do deslocamento de dias e confirme. A troca remarca as datas
de propriedades em registros ativos e na lixeira. A precisão de ano ou mês é preservada quando o
intervalo deslocado ainda coincide com uma unidade inteira; caso contrário, a prévia avisa sobre a
mudança de precisão. Uma duração sem fim permanece aberta. Datas inválidas ou referências lunares que
terminariam em um dia intercalar independente impedem a troca antes da gravação. Um backup em
`origin-backups/` restaura uma operação interrompida antes da próxima leitura ou gravação de
metadados do mundo. A data do Evento vinculado não pode ser alterada para fora do marco;
para isso, substitua a origem.

Se o Evento de origem estiver na lixeira, a tela do calendário mostra seu título e o aviso
**na lixeira**. O vínculo e o marco permanecem; escolha outro Evento ativo para substituir a origem.

Se houver campos de data preenchidos em registros ativos ou na lixeira, o salvamento recusa mudanças
no comprimento dos meses ou nas regras intercalares. O erro informa a quantidade
de campos encontrados. A conversão de strings antigas não libera alterações estruturais: objetos
de data já existentes também precisariam de uma remarcação ordinal, ainda não implementada. Nomes,
eras, horas por dia e nomes dos dias da semana ainda podem ser editados. Enquanto houver Evento
vinculado, sua posição em mês/dia só muda por substituição da origem.

Mundos existentes recebem o calendário inicial na migração v15→v16. A migração v16→v17 faz o dia
bissexto desse calendário corresponder a 29 de fevereiro e ajusta os dias da semana; a leitura
normal aplica a migração em memória. A importação grava o `world.json` já migrado na cópia local, e
uma alteração feita na tela grava o calendário validado de forma atômica.

## Exportar um mundo

1. Na biblioteca (`/`), clique no ícone de exportação na linha do mundo (ou no destaque do mundo ativo), ou abra **Gerenciar** e escolha **Exportar .zip**.
2. O navegador baixa um arquivo `<slug>.zip` contendo `world.json`, `entities/`, `assets/`, `boards/`, `scenes/`, `playlists/` e `relationship-graph.json`.

A exportação inclui apenas os dados ativos do mundo: itens na lixeira, históricos de conversão do calendário e o índice semântico derivado não entram no `.zip`.

## Importar um mundo

1. Na barra lateral da biblioteca (ou no estado vazio), selecione **Importar mundo**.
2. Escolha uma das três origens:
   - **Arquivo .zip**: selecione um pacote `.zip` exportado pelo Canon Codex;
   - **Pasta**: selecione pelo navegador a pasta que contém `world.json` ou a raiz (`worlds/` / `workspace/worlds/`) de outro Canon Codex;
   - **Caminho**: informe o caminho local da pasta no dispositivo.
3. Escolha **Importar e abrir**.

O importador aceita vários mundos ativos encontrados na raiz. Ele rejeita pacotes corrompidos, documentos inválidos, pasta ausente e IDs já existentes na biblioteca ou na lixeira. Em colisão de slug, o mundo importado recebe um sufixo e mantém o `World.id`.

## Renomear e remover

1. Na linha do mundo (ou no destaque do mundo ativo), abra **Gerenciar** (ícone de ajustes).
2. Edite o nome e salve para renomear.
3. Para remover, confirme **Excluir**.

A remoção tira o mundo da biblioteca e o leva para a seção **Lixeira** da biblioteca (`/`), com o
tempo que falta para o descarte. Por 7 dias, **Restaurar** devolve o Codex inteiro; se outro Codex
ativo usar o mesmo nome de pasta, o restaurado recebe um sufixo. **Apagar agora** apaga o Codex e
tudo o que é dele, sem volta. Ao fim do prazo, ele é apagado de vez automaticamente. Depois disso,
só o [backup](../data/sqlite.md#backup-e-restauração) recupera.

## Limites atuais

- O cookie seleciona contexto; não identifica usuário nem impede acesso a quem consegue acessar o
  processo local.
- Não há sincronização entre computadores ou colaboração em rede.
- Alterar o caminho de workspace exige reiniciar o servidor para que o processo leia a nova variável.
