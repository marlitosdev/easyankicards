/* =====================================================================
 * A TELA DA JURISPRUDÊNCIA
 *
 * Uma gaveta por tópico, aberta dos três lugares em que se decide o que
 * estudar: a agenda da semana, o material e o próprio resumo.
 *
 * O gesto que ela existe para servir é um só e é curto: você está lendo
 * o resumo, encontra a frase que o tribunal decidiu, seleciona e guarda.
 * Tudo o mais — colar a ementa inteira, preencher tribunal e número —
 * é para quem está montando o material antes de estudar.
 * ===================================================================== */

let jurTopicoAtual = null;      /* {disciplina, nome, chave} */
let jurEditando = "";           /* id em edição, "" para novo */
let jurFoco = "";               /* (v19.22.0) o julgado aberto: fica em DESTAQUE na lista enquanto a gaveta está aberta */
let jurCategoriaColada = "";    /* categoria vinda da colagem/JSON */
let jurTagsColadas = [];        /* etiquetas de assunto vindas do JSON */
/* CAMPOS QUE A IA TROUXE E O TEXTO NÃO CONFIRMA: { campo: valor }. O valor
 * fica junto para saber, ao guardar, se a pessoa o corrigiu (então deixou
 * de ser suposição) ou o deixou como veio (continua "a conferir"). */
let jurConferirForm = {};
/* O texto que foi de fato enviado no último pedido à IA. A resposta chega
 * pela mesma caixa e a substitui — sem guardar aqui, não haveria com que
 * comparar o que a IA devolveu (ver jurVerificarNoTexto). */
let jurUltimoTextoPedido = "";
/* os valores que a leitura do TEXTO colocou em cada campo: enquanto o
 * campo continuar igual, ele mostra "✓ do texto". Se a pessoa mexeu,
 * a marca some — o campo agora é dela. */
let jurValoresLidos = {};
/* a última resposta disse que a "tese" colada é paráfrase, não o enunciado */
let jurParafraseColada = false;
/* os campos do formulário (o relator existe no julgado, não na entrada) */
const JUR_CAMPOS_FORM = { tribunal: "jurTribunal", classe: "jurClasse",
  numero: "jurNumero", tema: "jurTema", data: "jurData", orgao: "jurOrgao", fonte: "jurFonte",
  precedentes: "jurPrecedentes" };
/* (v19.352.0) os campos novos do formulário: o relator, a data da publicação, o entendimento no material e a checagem
 * (fontes, confirmado, pendente — um por linha). Ficam fora de JUR_CAMPOS_FORM: não passam pela marca "do texto". */
const JUR_CAMPOS_CHECAGEM = ["jurRelator", "jurDataPub", "jurEntendimento", "jurFontes", "jurConfirmado", "jurPendente"];
function jurLinhas(id) {
  return String(($(id) || {}).value || "").split(/\n+/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
}
/* (v19.353.0) as fontes digitadas ou coladas na gaveta: o endereço limpo quando a linha tem um link */
function jurLinhasFontes(id) {
  return jurLinhas(id).map((x) => (typeof jurUrlLimpa === "function" && jurUrlLimpa(x)) || x).filter((x, i, a) => a.indexOf(x) === i);
}
let jurFiltroTag = "";          /* etiqueta escolhida na lista */
/* "ler" ou "incluir" — ver jurPintarModo */
let jurModo = "ler";
/* abaixo disto não há ementa nem enunciado: só um título ou uma frase */
const JUR_TEXTO_MINIMO = 120;
/* os julgados já guardados, enquanto se cria ou edita: recolhidos até a pessoa pedir */
let jurOutrosAberto = false;

/* ABRE NO MODO QUE A SITUAÇÃO PEDE.
 *
 * Com julgados guardados, o gesto é LER: clicar na etiqueta "3 julgados"
 * é pedir para ver os três, e um formulário de sete campos no topo
 * empurra a leitura para fora da tela. Sem nenhum julgado não há o que
 * ler, e a única coisa a fazer é incluir.
 *
 * É a mesma divisão do "responder / criar mais" das questões: a tela
 * abre no verbo que a pessoa veio exercer, e o outro fica a um toque. */
/* Q3 — aberta pelo ramo (a ficha do ramo): a lista mostra só os julgados dele e o que se guarda agora já fica ligado a ele */
let jurRamoAlvo = null;
function jurRamoVerTodos() { jurRamoAlvo = null; jurPintarLista(); }
/* (v18.52.0) criando pela gaveta a partir de "ligar a outro…": ao guardar, o trecho fica ligado ao julgado novo */
let jurLigarAoSalvar = null;
function jurAbrir(disciplina, topico, modo, opc) {
  jurFoco = "";
  jurLigarAoSalvar = null;
  try { if (typeof matLembrarRecente === "function" && disciplina && topico) matLembrarRecente("juris", disciplina, topico); } catch (e) {}
  const chave = (typeof matChave === "function")
    ? matChave(disciplina, topico) : (disciplina + "›" + topico);
  jurTopicoAtual = { disciplina, nome: topico, chave };
  /* abrir a gaveta zera o "lote dos citados" (quem o começa liga de novo logo depois) */
  if (typeof jurLoteDeCitacoes !== "undefined") jurLoteDeCitacoes = false;
  if ($("jurClPedidoTxt")) { $("jurClPedidoTxt").hidden = true; $("jurClPedidoTxt").value = ""; }
  jurRamoAlvo = opc && opc.ramo && opc.ramo.id ? { id: opc.ramo.id, nome: opc.ramo.nome || opc.ramo.id } : null;
  jurEditando = "";
  jurFiltroTag = "";
  jurOutrosAberto = false;
  const sub = $("jurSub");
  if (sub) sub.textContent = t("jur_sub", { d: disciplina, t: topico });
  jurLimparForm();
  if ($("jurMais")) $("jurMais").open = false;       /* o menu abre sempre fechado */
  const quantos = jurRamoAlvo ? (jurContarPorRamo(chave)[jurRamoAlvo.id] || 0) : jurDoTopico(chave).length;
  jurModo = modo || (quantos ? "ler" : "incluir");
  /* pedir "ler" sem ter o que ler abriria uma tela vazia */
  if (jurModo === "ler" && !quantos) jurModo = "incluir";
  jurPintarModo();
  jurPintarLista();
  abrirModal("dlgJuris");
  reg("JURIS", "gaveta aberta (" + jurModo + ")",
      disciplina + " › " + topico + " · " + quantos + " julgado(s)");
}

/* =====================================================================
 * DE ONDE A GAVETA FOI ABERTA — E PARA ONDE ELA DEVOLVE
 *
 * A gaveta é aberta da agenda, do material, do resumo e agora da
 * questão. Dos três primeiros a volta é trivial: a tela de trás
 * continua onde estava, e fechar basta.
 *
 * Da QUESTÃO é diferente por um detalhe que só aparece no uso: quem
 * está respondendo uma prova quer voltar para A MESMA QUESTÃO, no
 * mesmo ponto, com o rascunho e o grifo intactos. Fechar a sessão para
 * abrir os julgados e reabri-la depois perderia as três coisas — e
 * perder o traço de uma conta no meio de uma questão é o tipo de
 * estrago que faz alguém parar de usar o botão.
 *
 * ENTÃO A SESSÃO NÃO É FECHADA. Um <dialog> aberto por showModal()
 * empilha no top layer: a gaveta sobe POR CIMA da questão, e fechá-la
 * descobre a questão exatamente como ela estava. Não há "voltar" a
 * programar — há um "não sair" a respeitar.
 *
 * O que sobra para esta função é o que de fato mudou: o número de
 * julgados do tópico, que a tela de trás mostra e que pode ter
 * aumentado enquanto a gaveta esteve aberta.
 * ===================================================================== */
let jurVoltaPara = null;   /* função a chamar quando a gaveta fechar */
if (typeof document !== "undefined" && $("btnJurRamoTodos")) $("btnJurRamoTodos").onclick = () => jurRamoVerTodos();

function jurFechar() {
  const d = $("dlgJuris");
  if (d && d.close) d.close();
  /* o "close" do <dialog> chama jurVoltarPara; em navegador que não
   * dispare o evento, esta linha garante que ele aconteça mesmo assim.
   * jurVoltarPara é idempotente de propósito por causa disto. */
  jurVoltarPara();
}

function jurVoltarPara() {
  const f = jurVoltaPara;
  jurVoltaPara = null;          /* uma vez só: chamar duas vezes repintaria
                                 * a sessão sem que nada tivesse mudado */
  if (typeof f === "function") { try { f(); } catch (e) {} }
}

function jurPintarModo() {
  const lendo = jurModo === "ler";
  /* (v19.22.0) editar um julgado guardado tem tela própria (#dlgJuris.jur-editando): ver o CSS */
  const editando = jurModo === "editar";
  const dlg = $("dlgJuris");
  if (dlg && dlg.classList) { if (editando) dlg.classList.add("jur-editando"); else dlg.classList.remove("jur-editando"); }
  if ($("btnJurCancelarEd")) $("btnJurCancelarEd").hidden = !editando;
  if ($("btnJurFechar")) $("btnJurFechar").hidden = editando;
  const cx = $("jurColar");
  if (cx) {
    if (cx.dataset && cx.dataset.phOrig === undefined) cx.dataset.phOrig = cx.placeholder || "";
    cx.placeholder = editando ? t("jur_ed_colar_ph") : ((cx.dataset && cx.dataset.phOrig) || "");
  }
  if ($("jurColarRot")) $("jurColarRot").textContent = t(editando ? "jur_ed_colar_rot" : "jur_colar_rot");
  const quantos = jurTopicoAtual ? jurDoTopico(jurTopicoAtual.chave).length : 0;
  if ($("jurForm")) $("jurForm").hidden = lendo;
  /* O GUARDAR VIVE NO RODAPÉ FIXO, fora do formulário — então é ele que
   * precisa saber que no modo leitura não há o que salvar. */
  if ($("btnJurSalvar")) $("btnJurSalvar").hidden = lendo;
  if ($("jurLerAcoes")) $("jurLerAcoes").hidden = !lendo;
  /* voltar para a leitura só existe quando há o que ler (também o aberto de outro tópico) */
  if ($("btnJurVoltarLer")) $("btnJurVoltarLer").hidden = !quantos && !jurFoco;
  if ($("jurTitulo")) {
    const je = editando && jurEditando ? jurDe(jurEditando) : null;
    $("jurTitulo").textContent = editando ? t("jur_titulo_editar", { j: je ? jurTitulo(je) : "" }) : t(lendo ? "jur_titulo_ler" : "jur_titulo_novo");
  }
  const aj = $("jurAjuda");
  if (aj) aj.textContent = t(editando ? "jur_ajuda_editar" : (lendo ? "jur_ajuda_ler" : "jur_ajuda"));
}

function jurTrocarModo(m) {
  /* "+ guardar mais um julgado" promete um formulário em branco. Sem
   * limpar aqui, um ✏️ editar cancelado com "voltar para a leitura"
   * deixava tese/resumo/id do julgado anterior escondidos no
   * formulário — jurEditar preenche os campos direto, sem passar por
   * jurTrocarModo, então nada os limpava na volta. "+ mais" reabria com
   * esse lixo: jurColar só sobrescreve tese/resumo vazios, então o
   * texto novo (ou melhorado) colado nunca aparecia — e se a pessoa
   * salvasse assim, sobrescrevia o julgado antigo em vez de criar um
   * novo, porque jurEditando continuava apontando para ele. */
  if (m === "incluir") jurLimparForm();
  jurOutrosAberto = false;
  jurModo = m;
  jurPintarModo();
  jurPintarLista();
  if (m === "incluir" && $("jurTese") && $("jurTese").focus) {
    $("jurTese").focus();
  }
}

function jurLimparForm() {
  ["jurColar", "jurTese", "jurResumo", "jurTribunal", "jurClasse", "jurNumero", "jurTema",
   "jurData", "jurOrgao", "jurFonte", "jurPrecedentes"].concat(JUR_CAMPOS_CHECAGEM).forEach((id) => {
    if ($(id)) $(id).value = "";
  });
  jurEditando = "";
  jurCategoriaColada = "";
  jurTagsColadas = [];
  jurConferirForm = {};
  jurValoresLidos = {};
  jurParafraseColada = false;
  jurLoteLimpar();
  jurPintarTagsForm();
  jurPilulaLimpar();
  jurMeta(false);
  jurConteudoVisivel(false);
  jurBotaoSalvar();
  /* esvaziar a caixa desabilita o botão principal — senão ele continua
   * dizendo "perguntar à IA" sobre uma ementa que não existe mais */
  if (typeof jurPintarPrincipal === "function") jurPintarPrincipal();
}

/* A SANFONA DOS SEIS CAMPOS.
 *
 * Eles são conferência, não digitação: quando "ler e preencher"
 * funciona — que é quase sempre — já vêm certos e ninguém os toca.
 * Abertos, ocupam metade da tela e empurram a tese, que é a única coisa
 * escrita à mão, para fora da dobra. */
/* ---------------------------------------------------------------------
 * A TESE E O RESUMO SÓ APARECEM QUANDO EXISTEM
 *
 * Três caixas altas empilhadas — ementa, tese, resumo — enchiam a tela
 * de espaço vazio antes de haver o que escrever nele: na prática, duas
 * caixas de quinze linhas para conteúdo de duas.
 *
 * O caminho normal é colar e mandar ler: os campos surgem já
 * preenchidos. Quem quiser escrever sem colar nada abre pelo botão. E
 * eles nunca se escondem sozinhos depois de ter conteúdo — esconder
 * texto que a pessoa escreveu seria perder trabalho aos olhos dela.
 * ------------------------------------------------------------------ */
function jurConteudoVisivel(mostrar) {
  const temTexto = ["jurTese", "jurResumo"].some((id) =>
    $(id) && String($(id).value || "").trim());
  const ver = mostrar === undefined ? temTexto : (!!mostrar || temTexto);
  if ($("jurConteudo")) $("jurConteudo").hidden = !ver;
  if ($("btnJurAMao")) $("btnJurAMao").hidden = ver;
  if (ver) jurCrescer();
  return ver;
}

/* A CAIXA CRESCE COM O TEXTO, em vez de reservar altura para o que
 * talvez não venha. Sem isto, o campo de duas linhas obrigaria a rolar
 * dentro dele numa tese longa — rolagem dentro de rolagem, que é o que
 * já tirei da ementa. */
/* O TETO É MENOR NA CAIXA DE COLAR, e a diferença tem motivo.
 *
 * A tese e o resumo são CONTEÚDO: crescem porque o que está ali dentro
 * é o que se vai ler depois. A caixa de colar é TRANSPORTE — recebe a
 * ementa crua e o JSON de volta, e nada do que está nela é guardado
 * como está. Deixá-la subir a 420px como as outras afundava o
 * formulário inteiro por causa de um texto de passagem.
 *
 * O teto também está no CSS (#jurColar{max-height:180px}), e de
 * propósito: se um dia esta função não rodar, a caixa ainda não estoura
 * a tela. Mas os dois números têm de ser o mesmo — dois tetos
 * diferentes fazem a caixa parar de crescer antes de encostar no
 * limite visível, e o efeito é uma barra de rolagem que aparece sem
 * explicação. */
const JUR_TETO = { jurColar: 180, jurTese: 420, jurResumo: 420 };
function jurCrescer() {
  ["jurTese", "jurResumo", "jurColar"].forEach((id) => {
    const ta = $(id);
    if (!ta || !ta.style) return;
    ta.style.height = "auto";
    const h = ta.scrollHeight;
    if (h) ta.style.height = Math.min(h + 2, JUR_TETO[id] || 420) + "px";
  });
}

function jurMeta(abrir) {
  const cx = $("jurMetaCampos");
  if (cx) cx.hidden = !abrir;
  const b = $("btnJurMeta");
  if (b) b.textContent = t(abrir ? "jur_meta_esconder" : "jur_meta_ver");
}

function jurMetaAberta() {
  return !!($("jurMetaCampos") && !$("jurMetaCampos").hidden);
}

/* ---------------------------------------------------------------------
 * AS ETIQUETAS, EDITÁVEIS ANTES DE SALVAR
 *
 * A IA propõe; quem estuda decide. Uma etiqueta errada não é só um selo
 * feio: ela entra no filtro, e um julgado marcado com o assunto errado
 * some da busca em que deveria aparecer.
 * ------------------------------------------------------------------ */
function jurPintarTagsForm() {
  const cx = $("jurTagsForm");
  if (!cx) return;
  cx.innerHTML = "";
  cx.hidden = false;
  jurTagsColadas.forEach((tg, i) => {
    const p = document.createElement("span");
    p.className = "jur-tag-ed";
    const nm = document.createElement("span");
    nm.textContent = "#" + tg;
    const x = document.createElement("button");
    x.type = "button";
    x.className = "jur-tag-x";
    x.textContent = "✖";
    x.title = t("jur_tag_tirar", { t: tg });
    x.setAttribute("aria-label", x.title);
    x.onclick = () => {
      jurTagsColadas = jurTagsColadas.filter((_, k) => k !== i);
      jurPintarTagsForm();
    };
    p.append(nm, x);
    cx.append(p);
  });
  const add = document.createElement("button");
  add.type = "button";
  add.className = "jur-tag-add";
  add.textContent = t("jur_tag_add");
  add.title = t("jur_tag_add_aj");
  add.onclick = async () => {
    const novo = await uiTexto(t("jur_tag_add"), "");
    const limpo = String(novo || "").replace(/^#+/, "").trim();
    if (!limpo) return;
    if (!jurTagsColadas.some((x2) => jurTagNormal(x2) === jurTagNormal(limpo))) {
      jurTagsColadas = jurTagsColadas.concat([limpo]);
    }
    jurPintarTagsForm();
  };
  cx.append(add);
}

function jurBotaoSalvar() {
  const b = $("btnJurSalvar");
  if (b && jurLoteAtivo()) {
    /* JM5: com destinos diferentes, "neste tópico" seria falso — o botão diz quantos vão para outros */
    const m = jurLoteMarcados();
    const fora = jurTopicoAtual ? m.filter((f) => f.destino && jurChaveComparavel(f.destino.chave) !== jurChaveComparavel(jurTopicoAtual.chave)).length : 0;
    b.textContent = fora ? t("jur_lote_salvar_varios", { n: m.length, a: m.length - fora, o: fora }) : t("jur_lote_salvar", { n: m.length });
    return;
  }
  if (b) b.textContent = t(jurEditando ? "jur_salvar_edicao" : "jur_salvar");
}

/* ------------------------------------------------------------------
 * COLAR COM FORMATAÇÃO
 *
 * O bloco cru do sítio do tribunal entra numa caixa e sai nos campos.
 * O que o app reconheceu fica ESCRITO na tela antes de qualquer coisa
 * ser salva — extrair em silêncio e mostrar formulário preenchido faria
 * a pessoa confiar num palpite sem saber que houve palpite.
 * ------------------------------------------------------------------ */
/* A PÍLULA NUNCA SOBREVIVE À PRÓXIMA LEITURA.
 *
 * Ela dizia "Detectado: STF · ADI 1.917" enquanto a caixa já estava com
 * outro julgado — sobra da leitura anterior. Um selo de sucesso que
 * fala do que não está mais na tela é pior que selo nenhum: ele afirma,
 * e afirma errado. */
function jurPilulaLimpar() {
  const av = $("jurColarAviso");
  if (av) { av.hidden = true; av.textContent = ""; av.className = "jur-pilula"; }
}

/* =====================================================================
 * UM BOTÃO PRINCIPAL QUE SABE EM QUE PASSO VOCÊ ESTÁ
 *
 * O FLUXO ANTIGO, escrito por extenso, mostra o problema: colar a
 * ementa → apertar "pedir à IA" → sair do app → voltar com o JSON e
 * colá-lo na MESMA caixa → apertar o OUTRO botão, "ler e preencher".
 * Dois botões que não são alternativas, e sim dois momentos do mesmo
 * caminho — mas apresentados lado a lado como se fossem escolha. Quem
 * não decorou a sequência aperta o errado, e o errado ou copia um
 * prompt que ninguém pediu ou tenta extrair campos de um texto que
 * ainda não passou por IA.
 *
 * A CAIXA JÁ SABE EM QUAL DOS DOIS MOMENTOS SE ESTÁ: ementa dentro é
 * antes, JSON dentro é depois. Então quem decide é ela, e o botão só
 * anuncia o que vai fazer. Não é um botão que faz duas coisas — é o
 * mesmo passo ("siga daqui") em duas situações diferentes.
 *
 * VAZIA, ELE FICA DESABILITADO. Antes abria um alerta modal para dizer
 * "cole a ementa acima primeiro" — interrompendo a tela para informar
 * o que a tela já mostrava.
 * ===================================================================== */
function jurEstadoDaCaixa() {
  const bruto = String(($("jurColar") || {}).value || "").trim();
  if (!bruto) return "vazia";
  /* jurEhJson e não um teste de primeiro caractere: uma ementa que
   * comece com "{" não existe, mas um JSON precedido de espaço ou de
   * uma crase de markdown existe o tempo todo. */
  if (typeof jurEhJson === "function" && jurEhJson(bruto)) return "resposta";
  return "ementa";
}

function jurPintarPrincipal() {
  const b = $("btnJurPrincipal");
  if (!b) return;
  const est = jurEstadoDaCaixa();
  b.disabled = est === "vazia";
  if ($("jurIaLeitura") && typeof jurIaMontar === "function" && !(typeof jurIaEmCurso !== "undefined" && jurIaEmCurso)) {
    $("jurIaLeitura").hidden = est !== "ementa";
    if (est === "ementa") jurIaMontar("jurIaLeitura", {
      id: "jurIaLer", rotulo: "ler a ementa", destino: "jurColar",
      busca: () => String(($("jurColar") || {}).value || "").trim().length < JUR_TEXTO_MINIMO,
      pedido: async () => {
        const bruto = String(($("jurColar") || {}).value || "").trim();
        if (!bruto) return "";
        if (bruto.length < JUR_TEXTO_MINIMO && !(await uiConfirm(t("jur_prompt_curto", { n: bruto.length })))) return "";
        return jurMontarPedidoLeitura(bruto);
      },
      depois: () => { jurColar(); },
    });
  }
  b.textContent = t("jur_principal_" + est);
  b.title = t("jur_principal_" + est + "_aj");
  /* o caminho local só se oferece quando há texto para ele ler */
  if ($("btnJurColar")) $("btnJurColar").disabled = est === "vazia";
  const sem = jurPintarSemaforo();
  /* o PEDIDO colado por engano não se lê nem se reenvia */
  if (sem && sem.pedido) { b.disabled = true; if ($("btnJurColar")) $("btnJurColar").disabled = true; }
  jurPintarPassos();
  jurPintarOrigem();
}

/* =====================================================================
 * OS TRÊS PASSOS, À VISTA
 *
 * A entrada era uma caixa que trocava de papel (ementa, depois resposta
 * da IA) e um botão que trocava de rótulo — o caminho existia, mas só na
 * cabeça de quem já o conhecia. Agora o passo em que se está fica aceso
 * e uma linha diz o que se faz nele:
 *   1 · Cole      — caixa e campos vazios
 *   2 · Confira   — há texto para ler, ainda sem campos
 *   3 · Guarde    — há campos (lidos, digitados ou vindos da IA)
 * ===================================================================== */
function jurPassoAtual() {
  if (jurLoteAtivo()) return 3;
  const tem = (id) => !!String(($(id) || {}).value || "").trim();
  if (["jurTese", "jurTribunal", "jurClasse", "jurNumero", "jurTema", "jurResumo"].some(tem)) return 3;
  return jurEstadoDaCaixa() === "vazia" ? 1 : 2;
}

function jurPintarPassos() {
  const cx = $("jurPassos");
  if (!cx) return;
  const p = jurPassoAtual();
  [1, 2, 3].forEach((n) => {
    const el = $("jurPasso" + n);
    if (!el) return;
    el.className = "jur-passo" + (n === p ? " atual" : (n < p ? " feito" : ""));
    if (el.setAttribute) el.setAttribute("aria-current", n === p ? "step" : "false");
  });
  if ($("jurPassoAjuda")) $("jurPassoAjuda").textContent = jurLoteAtivo() ? t("jur_passo_aj_lote", { n: jurLoteFichas.length }) : t("jur_passo_aj_" + p);
}

/* =====================================================================
 * DE ONDE VEIO CADA CAMPO
 *
 * Um campo preenchido não diz se foi lido do tribunal ou lembrado pela
 * IA — e é essa diferença que decide se dá para decorar. Ao lado do
 * rótulo: "✓ do texto" (leitura local ou confirmado no texto enviado) ou
 * "⚠ a conferir" (a IA trouxe, o texto não confirma). Campo que a pessoa
 * digitou ou corrigiu não leva marca nenhuma: é dela.
 *
 * O RÓTULO DA DATA ACOMPANHA A CATEGORIA: numa súmula, a data que importa
 * é a da APROVAÇÃO — chamar de "data do julgamento" foi o que levou a IA
 * (e a pessoa) a preencher com a data da publicação.
 * ===================================================================== */
function jurPintarOrigem() {
  const val = (id) => String(($(id) || {}).value || "").trim();
  Object.keys(JUR_CAMPOS_FORM).forEach((k) => {
    const el = $("jurOrigem_" + k);
    if (!el) return;
    const cur = val(JUR_CAMPOS_FORM[k]);
    let estado = "";
    if (cur && jurConferirForm[k] !== undefined
        && String(jurConferirForm[k]).trim() === cur) estado = "conferir";
    else if (cur && jurValoresLidos[k] === cur) estado = "texto";
    el.className = "jur-origem" + (estado ? " " + estado : "");
    el.textContent = estado ? t("jur_origem_" + estado) : "";
  });
  const cat = jurCategoriaColada
    || (typeof jurCategoria === "function" ? jurCategoria(val("jurClasse")) : "");
  if ($("jurRotData")) {
    $("jurRotData").textContent = t(/S[UÚ]MULA/i.test(cat) ? "jur_c_data_sumula" : "jur_c_data");
  }
  jurPintarOficial();
}

/* O SITE OFICIAL, quando há o que conferir. Só o portal de busca do
 * tribunal (jurPortalOficial): o app não sabe o endereço de cada julgado
 * e não finge saber. Sem innerHTML — o texto do link é fixo, mas o
 * hábito de montar nós vale mais que a exceção. */
function jurPintarOficial() {
  const cx = $("jurOficial");
  if (!cx) return;
  const portal = typeof jurPortalOficial === "function"
    ? jurPortalOficial(($("jurTribunal") || {}).value) : null;
  const precisa = Object.keys(jurConferirForm).length > 0 || jurParafraseColada;
  cx.hidden = !(portal && precisa);
  if (cx.hidden) return;
  cx.textContent = t("jur_oficial_rot") + " ";
  const a = document.createElement("a");
  a.href = portal.url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.textContent = portal.nome;
  cx.append(a);
}

function jurPrincipal() {
  const est = jurEstadoDaCaixa();
  if (est === "vazia") return;                 /* desabilitado; nem chega aqui */
  if (est === "resposta") { jurColar(); return; }
  jurPedirIA();
}

/* COLOU UM JSON, JÁ ESTÁ LIDO.
 *
 * Colar a resposta da IA e ainda ter de apertar um botão é o passo que
 * não decide nada: não existe motivo para colar um JSON de julgado na
 * caixa e NÃO querer que ele seja lido. O selo verde com os valores
 * detectados aparece na hora, e é ele que confirma que a colagem valeu.
 *
 * SÓ PARA JSON. Ementa colada continua esperando: ali a leitura é
 * palpite, e palpite automático preencheria seis campos sem ninguém
 * ter pedido — que é o oposto do que a pílula existe para evitar.
 *
 * O setTimeout não é superstição: no instante do evento "paste" o
 * valor da caixa ainda é o ANTERIOR; o texto novo só está lá no fim do
 * ciclo. Ler antes disso leria o que estava na tela antes da colagem. */
function jurAoColarNaCaixa() {
  setTimeout(() => {
    jurCrescer();
    jurPintarPrincipal();
    if (jurEstadoDaCaixa() !== "resposta") return;
    jurColar();
    reg("JURIS", "resposta da IA lida ao colar", "sem clique extra");
  }, 0);
}

function jurColar() {
  jurPilulaLimpar();
  const bruto = String(($("jurColar") || {}).value || "");
  if (!bruto.trim()) { jurReagirBtn("btnJurColar", t("jur_colar_vazio")); return; }
  /* O PEDIDO colado por engano não é lido: o semáforo já avisou, e preencher campos com o prompt seria o erro de sempre */
  if (typeof jurEhPedido === "function" && jurEhPedido(bruto)) { jurPintarPrincipal(); return; }
  /* A IA SEPAROU VÁRIOS JULGADOS: painel com uma ficha por julgado, em vez de misturar tudo no formulário */
  const lote = typeof jurDoJsonLote === "function" ? jurDoJsonLote(bruto) : null;
  if (lote && lote.length > 1) { jurLoteMostrar(lote); return; }
  const a = jurIdentificar(bruto);
  /* RESPOSTA DA IA QUE VEIO SEM DADO NENHUM: o que ela disse que o julgado é (a frase "identificacao") ainda ajuda a
   * preencher tribunal, classe e número — vazios apenas, e marcados "a conferir" mais abaixo, porque vêm da memória. */
  if (a.semConteudo && a.identificacao && typeof jurIdentificarProcesso === "function") {
    const idp = jurIdentificarProcesso(a.identificacao);
    ["tribunal", "classe", "numero"].forEach((k) => { if (!a[k] && idp[k]) a[k] = idp[k]; });
  }
  /* COLAR UM JSON É UM PEDIDO EXPLÍCITO DE PREENCHIMENTO.
   *
   * Para texto solto, a regra é não sobrescrever o que já está escrito:
   * o extrator adivinha, e adivinhação não apaga trabalho. Um JSON não
   * adivinha nada — ele traz os campos nomeados, e quem o colou colou
   * para que substituíssem. Foi o que faltou: a tese continuava com um
   * texto anterior enquanto o JSON trazia a tese certa. */
  const doJson = typeof jurDoJson === "function" && !!jurDoJson(bruto);
  /* O QUE A IA LEMBROU entra onde o texto não trouxe nada — e, junto com
   * tudo o que veio no JSON, é CONFERIDO no texto que foi enviado. O que
   * não aparece lá fica marcado "a conferir" (jurVerificarNoTexto). */
  jurConferirForm = {};
  jurValoresLidos = {};
  jurParafraseColada = false;
  const sugeridos = [];
  if (doJson) {
    const mem = a.deMemoria || {};
    Object.keys(JUR_CAMPOS_FORM).forEach((k) => {
      if (!a[k] && mem[k]) a[k] = mem[k];
    });
    const vals = {};
    Object.keys(JUR_CAMPOS_FORM).forEach((k) => {
      if (a[k] && !(k === "tribunal" && a.tribunalDeduzido)) vals[k] = a[k];
    });
    const base = [jurUltimoTextoPedido, a.texto].filter(Boolean).join("\n");
    jurVerificarNoTexto(vals, base).aConferir.forEach((k) => {
      jurConferirForm[k] = a[k];
      sugeridos.push(k);
    });
  }
  const põe = (id, v) => { if ($(id) && v) $(id).value = v; };
  põe("jurTribunal", a.tribunal);
  põe("jurClasse", a.classe);
  põe("jurNumero", a.numero);
  põe("jurTema", a.tema);
  põe("jurData", a.data);
  põe("jurOrgao", a.orgao);
  põe("jurFonte", a.fonte);
  põe("jurPrecedentes", a.precedentes);
  põe("jurRelator", a.relator);
  põe("jurDataPub", a.dataPublicacao);
  põe("jurEntendimento", a.entendimento);
  põe("jurFontes", (a.fontes || []).join("\n"));
  põe("jurConfirmado", (a.confirmado || []).join("\n"));
  põe("jurPendente", (a.pendente || []).join("\n"));
  if (a.categoria) jurCategoriaColada = a.categoria;
  /* o que a LEITURA pôs nos campos e que não está sob suspeita: "do texto" */
  Object.keys(JUR_CAMPOS_FORM).forEach((k) => {
    if (a[k] && jurConferirForm[k] === undefined) jurValoresLidos[k] = String(a[k]).trim();
  });
  jurParafraseColada = !!(doJson && (a.teseOficial === false
    || /parafrase/i.test(a.tipoDoTexto || "")));
  /* A tese só é SUGERIDA quando o campo está vazio — quem já escreveu a
   * sua não pode perdê-la para um palpite. Vindo de JSON, substitui:
   * ali não houve palpite, houve um campo nomeado. */
  if ($("jurTese") && a.tese && (doJson || !$("jurTese").value.trim())) {
    $("jurTese").value = a.tese;
  }
  if ($("jurResumo") && a.resumo && (doJson || !$("jurResumo").value.trim())) {
    $("jurResumo").value = a.resumo;
  }

  /* A PÍLULA DIZ OS VALORES, NÃO OS NOMES DOS CAMPOS.
   *
   * "5 campos: tribunal, classe, número, data, órgão" informa que houve
   * leitura e nada sobre o que foi lido — para conferir era preciso
   * descer até os campos. "STF · RE 574706 · Pleno · 15/03/2017" se
   * confere de relance, que é o ponto de mostrar. */
  /* O JSON SAI DA CAIXA E A EMENTA ENTRA.
   *
   * O DEFEITO: o que ficasse na caixa de colar virava o "texto" do
   * julgado — então, colando um JSON, o "ver ementa completa" mostrava
   * chaves e aspas. JSON é transporte; o que se lê é ementa. Trocar o
   * conteúdo da caixa resolve na origem: o JSON nunca chega ao
   * armazenamento nem à tela, e a pessoa VÊ o que foi extraído. */
  if (doJson && $("jurColar")) {
    /* SE VEIO EMENTA LIMPA, ela fica; se não veio, a caixa esvazia.
     *
     * Guardar o JSON como se fosse a ementa era o defeito relatado: o
     * "ver ementa completa" mostrava chaves e aspas. E deixar o JSON na
     * caixa quando ele não traz ementa nenhuma repetiria o defeito por
     * omissão — o campo do texto viraria o JSON de novo na hora de
     * salvar. Sem ementa, não há ementa: melhor vazio do que código. */
    /* resposta SEM conteúdo: o que a pessoa tinha enviado volta para a caixa, para ela completar e pedir de novo */
    $("jurColar").value = a.semConteudo ? (jurUltimoTextoPedido || "") : (a.texto || "");
  }
  if (a.tags && a.tags.length) jurTagsColadas = a.tags;
  jurPintarTagsForm();

  const achou = ["tribunal", "classe", "numero", "data", "orgao", "fonte"]
    .filter((k) => a[k]);
  const pedacos = [];
  if (a.tribunal) pedacos.push(a.tribunal + (a.tribunalDeduzido ? "*" : ""));
  if (a.classe || a.numero) {
    pedacos.push([a.classe, a.numero].filter(Boolean).join(" "));
  }
  if (a.orgao) pedacos.push(a.orgao);
  if (a.data) pedacos.push(String(a.data).split("-").reverse().join("/"));
  /* O ANO SOLTO, quando é tudo o que o texto diz. A caixa de data não
   * aceita ano sozinho, e sem esta linha a pessoa não ficava sabendo
   * que havia uma data ali — parecia que o extrator não viu nada. */
  else if (a.ano) pedacos.push(t("jur_so_ano", { a: a.ano }));
  const av = $("jurColarAviso");
  if (av) {
    av.hidden = false;
    av.className = "jur-pilula" + (achou.length && !a.semConteudo ? " ok" : " aviso");
    const linhas = [achou.length
      ? t("jur_pilula", { c: pedacos.join(" · ") })
      : t("jur_pilula_nada")];
    /* O QUE NÃO SE PODE CONFIAR fica escrito ao lado do que se pode */
    if (sugeridos.length) {
      linhas.push("⚠ " + t("jur_pilula_memoria",
        { q: sugeridos.map(jurNomeCampo).join(", ") }));
    }
    if (doJson && (a.teseOficial === false || /parafrase/i.test(a.tipoDoTexto || ""))) {
      linhas.push("⚠ " + t("jur_pilula_parafrase"));
    }
    if (doJson && a.ondeConferir) {
      linhas.push(t("jur_pilula_onde", { q: a.ondeConferir }));
    }
    if (a.semConteudo) {
      /* a leitura não achou DADO — o que a IA disse sobre isso é o que importa, e vem primeiro */
      const tipo = String(a.tipoDoTexto || "").toLowerCase();
      const motivo = t(tipo === "vazio" ? "jur_resp_motivo_vazio"
        : tipo === "so_identificacao" ? "jur_resp_motivo_ident" : "jur_resp_motivo_outro");
      linhas.unshift("⚠ " + t("jur_resp_vazia", { motivo }));
      if (a.identificacao) linhas.push(t("jur_ident_curta", { q: a.identificacao }));
      (a.conferencia || []).slice(0, 3).forEach((c) => {
        if (c && c.problema) linhas.push("⚠ " + t("jur_resp_apontou", { q: String(c.problema) }));
      });
      linhas.push(t("jur_resp_proximo"));
    }
    av.textContent = linhas.join("\n");
    av.style.whiteSpace = "pre-line";
    /* várias linhas não cabem numa pílula: vira caixa */
    if (linhas.length > 1) av.className += " multi";
  }
  /* NÃO RECONHECEU NADA: aí os campos precisam aparecer, porque não há
   * o que conferir — há o que preencher. Reconheceu: ficam fechados,
   * e a pílula acima já mostra o que há dentro. */
  jurMeta(!achou.length || sugeridos.length > 0);
  /* preencheu alguma coisa: os campos aparecem, já com o conteúdo */
  jurConteudoVisivel();
  reg("JURIS", "ementa colada",
      achou.length + " campos reconhecidos de " + bruto.length + " caracteres");
  jurReagirBtn("btnJurColar", t("jur_colou_btn", { n: achou.length }));
  /* LER UM JSON TROCA O CONTEÚDO DA CAIXA pela ementa limpa — ou seja,
   * o estado muda de "resposta" para "ementa" ou "vazia" dentro desta
   * mesma função. Sem repintar aqui, o botão principal continuaria
   * oferecendo "ler a resposta" sobre uma resposta que já foi lida. */
  if (typeof jurPintarPrincipal === "function") jurPintarPrincipal();
}

/* a mesma reação curta dos outros botões do app */
function jurReagirBtn(id, txt) {
  if (typeof vkReagir === "function") vkReagir($(id), txt);
}

async function jurSalvar() {
  if (!jurTopicoAtual) return;
  if (jurLoteAtivo()) return jurSalvarLote();
  const v = (id) => String(($(id) || {}).value || "").trim();
  const tese = v("jurTese");
  const texto = v("jurColar");
  /* SEM TESE E SEM TEXTO não há o que guardar. Um julgado só com o
   * número é uma etiqueta que não se revisa. */
  /* (v19.352.0) o entendimento no material também basta: julgado antigo cuja redação oficial ainda não se achou */
  if (!tese && !texto && !v("jurEntendimento")) { await uiAlert(t("jur_falta")); return; }

  /* (v18.52.0) ANTES DE CRIAR: já existe igual ou parecido? A pessoa vê e decide (usar o que existe, criar, voltar) */
  const eraNovo = !jurEditando;
  if (eraNovo && typeof jurParecidos === "function") {
    const novo = { tribunal: v("jurTribunal"), classe: v("jurClasse"), numero: v("jurNumero"), tema: v("jurTema"), tese, resumo: v("jurResumo") };
    const par = jurParecidos(novo);
    if (par.length) {
      const r = await jurConfirmarParecidos(novo, par, jurTopicoAtual.chave);
      if (r.acao === "usar") { jurUsarExistente(r.id); return; }
      if (r.acao !== "criar") {
        try { reg("JURIS", "criação desistida: já havia julgado parecido", (jurCitNome(novo) || "—") + " ~ " + jurCitNome(par[0].j)); } catch (e) {}
        return;
      }
      try { reg("JURIS", "criado mesmo havendo parecido", (jurCitNome(novo) || "—") + " ~ " + jurCitNome(par[0].j) + " (" + par[0].motivo + ")"); } catch (e) {}
    }
  }

  /* O CONCURSO DO JULGADO: o dono do tópico nos editais cadastrados (ver
   * matConcursoDoTopico). Quem já tem concurso o mantém; só se preenche o
   * vazio — e vazio continua vazio quando o tópico não é de edital nenhum. */
  const antigoJ = jurEditando ? jurDe(jurEditando) : null;
  const concursoJ = (antigoJ && antigoJ.concurso)
    || (typeof matConcursoDoTopico === "function"
        ? matConcursoDoTopico(jurTopicoAtual.disciplina, jurTopicoAtual.nome,
            (typeof concursoAtual === "function" ? concursoAtual().nome : ""))
        : "");
  const j = jurGravar({
    id: jurEditando || undefined,
    concurso: concursoJ,
    tribunal: v("jurTribunal"), classe: v("jurClasse"),
    numero: v("jurNumero"), tema: v("jurTema"), data: v("jurData"), orgao: v("jurOrgao"),
    fonte: v("jurFonte"), precedentes: v("jurPrecedentes"),
    tese, texto, resumo: v("jurResumo"),
    /* (v19.352.0) o relator, a publicação, o entendimento no material e a checagem */
    relator: v("jurRelator"), dataPublicacao: v("jurDataPub"), entendimento: v("jurEntendimento"),
    fontes: jurLinhasFontes("jurFontes"), confirmado: jurLinhas("jurConfirmado"), pendente: jurLinhas("jurPendente"),
    /* a categoria vem da colagem ou é deduzida da classe na hora de
     * desenhar — guardá-la evita recalcular e permite que um JSON traga
     * uma classificação que a classe sozinha não diria */
    categoria: jurCategoriaColada
      || (typeof jurCategoria === "function" ? jurCategoria(v("jurClasse")) : ""),
    tags: jurTagsColadas.slice(),
    /* "a conferir": o que a IA trouxe e a pessoa não corrigiu. Campo que
     * ela mexeu deixa de ser suposição; campo fora do formulário (relator)
     * mantém a marca que já tinha. */
    aConferir: jurConferirAoGuardar(),
    topicos: jurEditando ? undefined : [jurTopicoAtual.chave],
  });
  if (!j) { await uiAlert(t("jur_nao_salvou")); return; }
  /* SEMPRE, e não só ao editar: o vínculo já existe quando se cria (ele
   * foi para "topicos" ali em cima), mas o RÓTULO não — e é ele que faz
   * o julgado aparecer na estante com o nome certo da disciplina. */
  /* (v18.94.0) EDITAR NÃO É LIGAR. Pela prévia de uma citação, a gaveta abre no tópico do texto e edita um julgado que
   * pode ser de OUTRO tópico: salvar ligava o julgado ali, calado. Agora só o novo é ligado; o editado só tem o rótulo
   * atualizado quando já era deste tópico. */
  const jaEraDaqui = !!(antigoJ && (antigoJ.topicos || []).some((x) => jurChaveComparavel(x) === jurChaveComparavel(jurTopicoAtual.chave)));
  if (eraNovo || jaEraDaqui || !(antigoJ && (antigoJ.topicos || []).length)) {
    jurLigar(j.id, jurTopicoAtual.chave, jurTopicoAtual.disciplina, jurTopicoAtual.nome);
  } else {
    try { reg("JURIS", "julgado de outro tópico editado sem ligar a este", jurTitulo(j) + " · " + jurTopicoAtual.nome); } catch (e) {}
  }
  /* Q3 — guardado pela ficha de um ramo: já fica ligado a ele (só o novo; editar não troca o ramo) */
  if (jurRamoAlvo && !jurEditando) jurLigarRamo(j.id, jurTopicoAtual.chave, jurRamoAlvo.id, jurRamoAlvo.nome);
  if (eraNovo && jurLigarAoSalvar) {
    if (jurLigarAoSalvar.cit) jurCitGarantirLink(jurLigarAoSalvar.cit, { chave: jurLigarAoSalvar.chave }, j);
    else jurLigarTrechoA(jurLigarAoSalvar, j);
  }
  jurLigarAoSalvar = null;

  reg("JURIS", jurEditando ? "julgado editado" : "julgado guardado",
      jurTitulo(j) + " · " + jurTopicoAtual.nome);
  jurLimparForm();
  /* GUARDOU, VOLTA PARA A LEITURA. É onde o resultado aparece — ficar no
   * formulário vazio depois de salvar não mostra que salvou. */
  jurModo = "ler";
  jurPintarModo();
  jurPintarLista();
  jurRepintarTelas();
  /* (v19.22.0) e mostra ONDE: a lista vai até o julgado salvo, em destaque */
  try { jurFocarJulgado(j.id); } catch (e) {}
  jurReagirBtn("btnJurSalvar", t("jur_salvou"));
}

/* (v18.52.0) "Já existe julgado igual ou parecido": a lista, cada um com a tese à vista e "usar este"; no rodapé,
 * "criar mesmo assim" e "voltar". Responde pelo mesmo canal dos avisos (_uiResolve): Esc, o X e os testes também
 * respondem — true = criar, false = voltar, {acao:"usar", id}. */
function jurConfirmarParecidos(novo, par, chave) {
  return new Promise((resolve) => {
    const dlg = $("dlgJurParecido");
    if (!dlg || !par || !par.length) { resolve({ acao: "criar" }); return; }
    if (_uiResolve) { const r = _uiResolve; _uiResolve = null; r(false); }
    _uiResolve = (v) => {
      try { if (dlg.open) dlg.close(); } catch (e) {}
      resolve(v === true ? { acao: "criar" } : (v && v.acao === "usar" && v.id) ? v : { acao: "cancelar" });
    };
    $("jurParIntro").textContent = t("jur_par_intro", { n: jurCitNome(novo) || t("jur_par_este") });
    const cx = $("jurParLista");
    cx.innerHTML = "";
    const k = chave ? jurChaveComparavel(chave) : "";
    par.forEach((p, i) => {
      const j = p.j;
      const card = document.createElement("div");
      card.className = "jur-par-item";
      const cab = document.createElement("div");
      cab.className = "jur-par-cab";
      const nome = document.createElement("strong");
      nome.textContent = jurCitNome(j) || jurTitulo(j);
      const tag = document.createElement("span");
      tag.className = "jur-lote-tag " + (p.motivo === "tese" ? "sugerido" : "ja");
      tag.textContent = t("jur_par_" + p.motivo, { p: p.pct });
      cab.append(nome, document.createTextNode(" "), tag);
      const tx = document.createElement("div");
      tx.className = "jur-cita-txt";
      tx.textContent = String(j.tese || j.resumo || "").trim() || t("jur_cit_vazio");
      card.append(cab, tx);
      const tops = j.topicos || [];
      if (tops.length) {
        const tp = document.createElement("div");
        tp.className = "nota";
        tp.textContent = t("jur_par_onde", { t: tops.map((c) => { const r = jurRotuloDe(j, c); return r.topico || c; }).join(" · ") });
        card.append(tp);
      }
      const jaAqui = !!k && tops.some((x) => jurChaveComparavel(x) === k);
      const bt = document.createElement("button");
      bt.type = "button";
      bt.className = "btn btn-verde";
      bt.id = "btnJurParUsar_" + i;
      bt.textContent = t(jaAqui ? "jur_par_usar_ja" : "jur_par_usar");
      bt.onclick = () => _uiFechar({ acao: "usar", id: j.id });
      card.append(bt);
      cx.append(card);
    });
    abrirModal(dlg);
    try { reg("JURIS", "julgado igual ou parecido já guardado", (jurCitNome(novo) || "—") + " ~ " + par.map((p) => jurCitNome(p.j) + " (" + p.motivo + ")").join(" | ")); } catch (e) {}
  });
}

/* usar o julgado que já existe: liga ao tópico (e ao ramo, e ao trecho, se for o caso) — nada é criado */
function jurUsarExistente(id) {
  const j = jurDe(id);
  if (!j || !jurTopicoAtual) return false;
  jurLigar(j.id, jurTopicoAtual.chave, jurTopicoAtual.disciplina, jurTopicoAtual.nome);
  if (jurRamoAlvo) jurLigarRamo(j.id, jurTopicoAtual.chave, jurRamoAlvo.id, jurRamoAlvo.nome);
  const trecho = jurLigarAoSalvar;
  jurLigarAoSalvar = null;
  try { reg("JURIS", "julgado já guardado reaproveitado (nenhuma cópia criada)", jurTitulo(j) + " · " + jurTopicoAtual.nome); } catch (e) {}
  jurLimparForm();
  jurModo = "ler";
  jurPintarModo();
  jurPintarLista();
  jurRepintarTelas();
  if (trecho) jurLigarTrechoA(trecho, j);
  else try { toastMsg(t("jur_par_usado", { n: jurCitNome(j) || jurTitulo(j) }), 4500); } catch (e) {}
  return true;
}

/* o trecho do material passa a abrir este julgado (vínculo do tópico), com o aviso */
function jurLigarTrechoA(p, j) {
  if (!p || !p.trecho || !j) return null;
  const r = citVinculoSalvar({ trecho: p.trecho, tipo: "jur", jurId: j.id, chave: p.chave || "" });
  if (r) {
    try { reg("JURIS", "trecho ligado ao julgado (ao criar/usar)", p.trecho + " → " + jurCitNome(j)); } catch (e) {}
    const msg = t("jur_esc_criado_feito", { tr: jurCitTrecho(p.trecho, 60), j: jurCitNome(j) || jurTitulo(j) });
    try { if (typeof citConfirmarNaTela === "function") citConfirmarNaTela(p.trecho, msg); else toastMsg(msg, 4500); } catch (e) {}
  }
  return r;
}

function jurConferirAoGuardar() {
  const v = (id) => String(($(id) || {}).value || "").trim();
  const ficam = Object.keys(jurConferirForm)
    .filter((k) => v(JUR_CAMPOS_FORM[k]) === String(jurConferirForm[k] || "").trim());
  const antigo = jurEditando ? jurDe(jurEditando) : null;
  const fora = ((antigo && antigo.aConferir) || [])
    .filter((k) => !JUR_CAMPOS_FORM[k]);
  return ficam.concat(fora);
}

/* Depois de guardar, a agenda e o material precisam mostrar o selo novo
 * — senão o julgado existe e não aparece em lugar nenhum até um F5. */
function jurRepintarTelas() {
  try { if (typeof edRender === "function") edRender(); } catch (e) {}
  /* (19.143.0) a biblioteca aberta (lista e leitura) acompanha o que mudou no julgado */
  try { if ($("dlgJurBib") && $("dlgJurBib").open && typeof jurBib !== "undefined" && jurBib && !jurBib.estudo && !jurBib.atual) jurBibPintar(); } catch (e) {}
  try { if (typeof matRender === "function") matRender(); } catch (e) {}
  try { if (typeof hubPintarAgenda === "function") hubPintarAgenda(); } catch (e) {}
  /* (v19.12.1) O RESUMO ABERTO TAMBÉM. Os julgados chegam do IndexedDB DEPOIS do primeiro desenho; um resumo aberto
   * nesse primeiro instante desenhava os links de julgado como "não guardado" e ficava assim até ser reaberto. A
   * leitura volta ao mesmo lugar (matRolDepoisDeDesenhar). */
  try {
    if ($("dlgMaterial") && $("dlgMaterial").open && typeof matModo !== "undefined" && matModo === "ler" && typeof matTrocarModo === "function") matTrocarModo("ler");
  } catch (e) {}
}

function jurEditar(id) {
  const j = jurDe(id);
  if (!j) return;
  jurEditando = id;
  jurFoco = id;
  /* editar é outro julgado: o selo da leitura anterior não vale mais */
  jurPilulaLimpar();
  const põe = (idc, v) => { if ($(idc)) $(idc).value = v || ""; };
  /* (v19.6.0) o tema e o processo em campos separados: guardado à moda antiga, num campo só, já abre separado */
  const sep = typeof jurSepararTemaProcesso === "function" ? jurSepararTemaProcesso(j) : null;
  põe("jurTribunal", j.tribunal); põe("jurClasse", sep ? sep.classe : j.classe);
  põe("jurNumero", sep ? sep.numero : j.numero); põe("jurTema", sep ? sep.tema : j.tema); põe("jurData", j.data);
  põe("jurOrgao", j.orgao); põe("jurFonte", j.fonte);
  põe("jurPrecedentes", j.precedentes);
  põe("jurTese", j.tese); põe("jurResumo", j.resumo); põe("jurColar", j.texto);
  põe("jurRelator", j.relator); põe("jurDataPub", j.dataPublicacao); põe("jurEntendimento", j.entendimento);
  põe("jurFontes", (j.fontes || []).join("\n")); põe("jurConfirmado", (j.confirmado || []).join("\n"));
  põe("jurPendente", (j.pendente || []).join("\n"));
  jurTagsColadas = (typeof jurTagsDe === "function") ? jurTagsDe(j) : [];
  jurConferirForm = {};
  jurValoresLidos = {};
  jurParafraseColada = false;
  (j.aConferir || []).forEach((k) => {
    if (JUR_CAMPOS_FORM[k]) jurConferirForm[k] = String(j[k] || "").trim();
  });
  jurPintarTagsForm();
  /* editar tem modo PRÓPRIO (v19.22.0): o formulário de criar — passos, caixa de colar no topo, "separar julgados" —
   * não fazia sentido para um julgado já guardado e confundia (relato do usuário). Ver jurPintarModo e o CSS. */
  jurModo = "editar";
  jurPintarModo();
  /* os outros julgados saem de cena enquanto este é editado (e o botão os traz de volta) */
  jurOutrosAberto = false;
  jurPintarLista();
  /* editando à mão, os campos são o que se veio mexer */
  jurMeta(true);
  jurConteudoVisivel(true);
  jurBotaoSalvar();
  /* (v19.6.0) o guardado num campo só abriu separado: dito, para a pessoa conferir antes de guardar */
  if (sep && $("jurColarAviso")) {
    $("jurColarAviso").hidden = false;
    $("jurColarAviso").className = "ed-mud";
    $("jurColarAviso").textContent = t("jur_ed_separado", { a: [j.classe, j.numero].join(" "), p: sep.classe + " " + sep.numero, t: sep.tema });
  }
  /* (v18.36.0) a tese deste julgado veio da memória da IA: dito na hora de editar */
  if (j.deMemoria && $("jurColarAviso")) {
    $("jurColarAviso").hidden = false;
    $("jurColarAviso").className = "ed-mud";
    /* os dois avisos juntos: o de campos separados não pode sumir debaixo deste */
    $("jurColarAviso").textContent = (sep ? $("jurColarAviso").textContent + " " : "") + t("jur_mem_editar_aviso", { c: j.certeza ? t("jur_cn_certeza_" + j.certeza) : "?" });
  }
  /* o retrato do formulário recém-aberto: "Cancelar" só pergunta se algo mudou */
  jurEdFoto = jurFotoForm();
  if ($("jurTese") && $("jurTese").focus) $("jurTese").focus();
}

/* (v19.22.0) CANCELAR A EDIÇÃO: volta ao julgado (na lista, em destaque) sem mudar nada; com alterações, pergunta */
let jurEdFoto = "";
function jurFotoForm() {
  const v = (id) => String(($(id) || {}).value || "");
  return JSON.stringify(["jurTese", "jurResumo", "jurColar", "jurTribunal", "jurClasse", "jurNumero", "jurTema", "jurData",
    "jurOrgao", "jurFonte", "jurPrecedentes"].concat(JUR_CAMPOS_CHECAGEM).map(v).concat([JSON.stringify(jurTagsColadas || [])]));
}
async function jurCancelarEdicao() {
  const id = jurEditando;
  if (jurFotoForm() !== jurEdFoto && !(await uiConfirm(t("jur_ed_descartar"), { perigo: true, ok: t("jur_ed_descartar_ok") }))) return false;
  jurLimparForm();
  jurTrocarModo("ler");
  if (id) jurFocarJulgado(id);
  return true;
}
/* leva a lista até o julgado e o destaca por um instante (false = não está nesta lista) */
function jurFocarJulgado(id) {
  if (!jurDe(id)) return false;
  jurFoco = id;
  /* tópico sem julgado abre em "incluir": para LER o aberto (que é de outro tópico), a gaveta fica em leitura */
  if (jurModo === "incluir" && !jurEditando) { jurModo = "ler"; jurPintarModo(); }
  jurPintarLista();
  const el = $("jurItem_" + id);
  try { if (el && el.scrollIntoView) el.scrollIntoView({ block: "center" }); } catch (e) {}
  return !!el;
}

async function jurTirar(id) {
  if (!jurTopicoAtual) return;
  const j = jurDe(id);
  /* DESLIGAR NÃO É APAGAR, e a diferença precisa estar na pergunta: o
   * mesmo julgado costuma servir a meia dúzia de tópicos. */
  const outros = ((j && j.topicos) || []).length - 1;
  if (!(await uiConfirm(t(outros > 0 ? "jur_tirar_conf_varios"
                                     : "jur_tirar_conf"),
        { t: jurTitulo(j), n: outros }))) return;
  jurDesligar(id, jurTopicoAtual.chave);
  reg("JURIS", "julgado desligado do topico",
      jurTitulo(j) + " · " + jurTopicoAtual.nome);
  /* tirou o último: não há mais leitura, e a tela precisa acompanhar */
  if (!jurDoTopico(jurTopicoAtual.chave).length) jurModo = "incluir";
  jurPintarModo();
  jurPintarLista();
  jurRepintarTelas();
}

/* O **NEGRITO** VIRA NEGRITO, sem innerHTML.
 *
 * O extrator novo já tira a marcação do que se cola daqui em diante,
 * mas o que foi guardado ANTES tem os asteriscos gravados no texto — e
 * migrar o armazenamento para consertar aparência é mexer no dado por
 * causa da tela. Desenhar resolve os dois casos e não altera nada do
 * que está guardado.
 *
 * NÃO USA innerHTML: o texto vem de uma colagem de fora, e montar HTML
 * com ele daria a qualquer página copiada a chance de injetar marcação
 * na tela do aplicativo. Aqui só existem nós de texto e <b>. */
function jurEscreverTese(el, txt) {
  el.textContent = "";
  String(txt || "").split(/(\*\*[^*]+\*\*)/g).forEach((p) => {
    if (!p) return;
    if (/^\*\*[^*]+\*\*$/.test(p)) {
      const b = document.createElement("b");
      b.textContent = p.slice(2, -2);
      el.append(b);
    } else {
      el.append(document.createTextNode(p));
    }
  });
}

/* ------------------------------------------------------------------
 * OS REPETIDOS, quando existem
 *
 * "ADI 2405" e "ADI 2.405" viraram dois cartões na mesma tela no uso
 * real. São o mesmo processo, e o que os separou foi o ponto de milhar.
 * Aqui a tela diz isso e oferece a união — sem fazê-la sozinha: unir
 * mistura duas teses num registro só, e desfazer isso na véspera da
 * prova não é possível.
 * ------------------------------------------------------------------ */
function jurPintarRepetidos() {
  const cx = $("jurRepetidos");
  if (!cx || !jurTopicoAtual) return;
  cx.innerHTML = "";
  const pares = jurRepetidosDoTopico(jurTopicoAtual.chave);
  cx.hidden = !pares.length || jurModo !== "ler";
  if (cx.hidden) return;

  const tit = document.createElement("div");
  tit.className = "jur-rep-tit";
  /* O TÍTULO CONTA QUANTOS PROCESSOS, e não quantos registros.
   *
   * "Parece o mesmo julgado guardado duas vezes" sobre uma lista de
   * DUAS linhas se lê como "estas duas linhas são a mesma coisa" — e as
   * duas linhas eram um RE e uma ADI, processos evidentemente
   * diferentes. Quem lia concluía, com razão, que o app estava propondo
   * uma besteira.
   *
   * Cada linha é UM processo que está guardado duas vezes. O aviso
   * inteiro nunca comparou uma linha com a outra. */
  tit.textContent = t(pares.length > 1 ? "jur_rep_tit_n" : "jur_rep_tit",
                      { n: pares.length });
  cx.append(tit);
  const exp = document.createElement("div");
  exp.className = "nota";
  exp.textContent = t("jur_rep_exp");
  cx.append(exp);

  pares.forEach((p) => {
    const li = document.createElement("div");
    li.className = "jur-rep-li";

    const esq = document.createElement("div");
    esq.className = "jur-rep-txt";
    const nome = document.createElement("div");
    nome.className = "jur-rep-nome";
    nome.textContent = t("jur_rep_um", { t: jurTitulo(p.fica), n: 2 });
    esq.append(nome);

    /* AS DUAS CÓPIAS, ESCRITAS.
     *
     * Sem elas, "unir os dois" pedia um ato de fé: não dava para ver o
     * que ia ser unido nem conferir que são mesmo o mesmo processo. Com
     * as duas teses lado a lado, a decisão se toma olhando — e o caso
     * em que o app se engana (dois julgados de números iguais em
     * tribunais diferentes) fica visível antes de unir, não depois. */
    [p.fica, p.vai].forEach((x, i) => {
      const l = document.createElement("div");
      l.className = "jur-rep-copia";
      const tese = String(x.tese || x.texto || "").replace(/\s+/g, " ").trim();
      l.textContent = t("jur_rep_copia", { i: i + 1 })
        + " " + (tese ? tese.slice(0, 110) + (tese.length > 110 ? "…" : "")
                      : t("jur_rep_sem_tese"));
      l.title = tese;
      esq.append(l);
    });

    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-min";
    b.textContent = t("jur_rep_unir");
    b.title = t("jur_rep_unir_aj", { t: jurTitulo(p.fica) });
    b.onclick = () => jurUnirPar(p.fica.id, p.vai.id);
    li.append(esq, b);
    cx.append(li);
  });
}

async function jurUnirPar(idFica, idVai) {
  const a = jurDe(idFica);
  const b = jurDe(idVai);
  if (!a || !b) return;
  /* A PERGUNTA MOSTRA AS DUAS TESES.
   *
   * "Unir os dois registros de STF RE 584.100?" não dá o que conferir:
   * a pessoa está sendo convidada a apagar um registro sem ver o que há
   * dentro dele. Com as duas teses na pergunta, ela vê que são a mesma
   * decisão escrita de dois jeitos — ou vê que NÃO são, e cancela. */
  const corta = (x) => {
    const s2 = String(x.tese || x.texto || "").replace(/\s+/g, " ").trim();
    return s2 ? s2.slice(0, 220) + (s2.length > 220 ? "…" : "")
              : t("jur_rep_sem_tese");
  };
  if (!(await uiConfirm(t("jur_rep_unir_conf", {
        t: jurTitulo(a), a: corta(a), b: corta(b) })))) return;
  const r = jurUnir(idFica, idVai);
  if (!r) return;
  reg("JURIS", "julgados repetidos unidos", jurTitulo(r));
  jurPintarLista();
  jurRepintarTelas();
  await uiAlert(t("jur_rep_uniu", { t: jurTitulo(r) }));
}

/* PEDIR À IA QUE LEIA A EMENTA E PREENCHA.
 *
 * O texto que vai na pergunta é o que está na caixa de colar — o mesmo
 * que a pessoa acabou de colar do tribunal. A resposta volta pela mesma
 * caixa, e o "ler e preencher" a entende porque ela vem em JSON. Um
 * caminho só, sem tela nova. */
async function jurPedirIA() {
  const bruto = String(($("jurColar") || {}).value || "").trim();
  if (!bruto) { await uiAlert(t("jur_prompt_ia_vazio")); return; }
  /* TEXTO CURTO DEMAIS: a IA só consegue identificar o julgado pelo nome e devolve tudo vazio ("tipo_do_texto": "vazio").
   * Melhor dizer isso ANTES de a pessoa sair do app e voltar com uma resposta sem nada. */
  if (bruto.length < JUR_TEXTO_MINIMO && !(await uiConfirm(t("jur_prompt_curto", { n: bruto.length })))) return;
  const txt = jurMontarPedidoLeitura(bruto);
  const ok = await edColarCopiarTexto(txt, "", null);
  reg("JURIS", "prompt de leitura copiado", bruto.length + " caracteres");
  if (ok) await uiAlert(t("jur_prompt_ia_copiado"));
}

/* (v18.97.0) o pedido de leitura, montado num lugar só: o "copiar" e o "Perguntar ao Gemini" mandam o MESMO texto */
function jurMontarPedidoLeitura(bruto) {
  const campos = {};
  Object.keys(JUR_CAMPOS_FORM).forEach((k) => {
    campos[k] = String(($(JUR_CAMPOS_FORM[k]) || {}).value || "").trim();
  });
  /* O TEXTO ENVIADO FICA GUARDADO: a resposta volta pela mesma caixa e a
   * apaga; é contra ele que se confere o que a IA devolver */
  jurUltimoTextoPedido = bruto;
  const txt = jurPromptIA({
    topico: jurTopicoAtual ? jurTopicoAtual.nome : "",
    texto: bruto, campos,
    pedirPrecedentes: /S[UÚ]MULA|REPETITIVO|REPERCUSS/i.test(
      jurCategoriaColada || jurCategoria(campos.classe) || ""),
    tese: String(($("jurTese") || {}).value || "").trim(),
    resumo: String(($("jurResumo") || {}).value || "").trim(),
    tags: jurTagsColadas.slice(),
  }, { memoria: ($("chkJurMemoria") && $("chkJurMemoria").checked) ? "tudo" : "identidade", separar: jurSepararAtivo() });
  return txt;
}

/* =====================================================================
 * COMPLETAR E CONFERIR UM JULGADO JÁ GUARDADO
 *
 * Dois toques, e o segundo é separado do primeiro de propósito: entre
 * copiar a pergunta e colar a resposta a pessoa sai do aplicativo. Um
 * botão só que fizesse as duas coisas teria de adivinhar em qual das
 * duas metades ela está.
 *
 * A GRAVAÇÃO É CEGA PARA CAMPO CHEIO — quem decide isso é jurCompletar,
 * e é lá que a regra tem de morar: aqui é tela, e tela que também
 * decide o que sobrescrever é onde a regra se perde na próxima
 * refatoração.
 * ===================================================================== */
/* =====================================================================
 * COMPLETAR E CONFERIR: OS DOIS PASSOS NUMA TELA SÓ
 *
 * O QUE ESTAVA ERRADO, e era erro meu de leitura da assinatura:
 * uiTexto(titulo, valor, dois, extra) — o terceiro argumento abre uma
 * SEGUNDA caixa de texto, e eu passei "true" achando que pedia caixa
 * alta. Duas consequências, e a segunda escondia a primeira:
 *
 *   1. A tela abria com dois campos idênticos, sem rótulo nenhum, e
 *      ninguém tinha como saber o que ia em cada um.
 *   2. Com "dois" ligado, uiTexto devolve {a, b} — um OBJETO. O
 *      JSON.parse recebia "[object Object]", falhava, e o app dizia
 *      "não entendi essa resposta como JSON" sobre um JSON perfeito.
 *      Ou seja: a mensagem de erro acusava o usuário do meu engano.
 *
 * MAS TROCAR O "true" POR NADA NÃO BASTAVA. A caixa genérica de texto é
 * a ferramenta errada aqui: ela não diz o que colar dentro, não diz de
 * qual julgado se trata, não mostra o que falta, e o resultado saía num
 * alerta que some ao tocar em OK — sendo que o resultado é exatamente o
 * que se lê comparando com o julgado na tela de trás.
 *
 * A TELA PRÓPRIA põe os dois passos na ordem em que se fazem, mostra
 * quais campos estão vazios antes e depois, e deixa o resultado escrito
 * até alguém fechar.
 * ===================================================================== */
let jurCplId = "";           /* julgado aberto nesta tela */

function jurCompletarAbrir(id) {
  const j = jurDe(id);
  if (!j) return;
  jurCplId = id;
  if ($("jurCplAlvo")) {
    $("jurCplAlvo").textContent = jurTitulo(j) || t("jur_sem_titulo");
  }
  if ($("jurCplResposta")) $("jurCplResposta").value = "";
  if ($("jurCplAcoes")) $("jurCplAcoes").innerHTML = "";
  if ($("jurCplSaida")) { $("jurCplSaida").hidden = true; $("jurCplSaida").textContent = ""; }
  jurCplPintarFalta();
  jurCplPintarLer();
  if (typeof jurIaMontar === "function") jurIaMontar("jurCplIa", {
    id: "jurIaCpl", rotulo: "completar julgado", destino: "jurCplResposta",
    busca: () => !String((jurDe(jurCplId) || {}).texto || "").trim(),
    pedido: async () => {
      const j2 = jurDe(jurCplId);
      if (!j2) return "";
      if (!String(j2.texto || "").trim() && !(await uiConfirm(t("jur_cpl_sem_texto")))) return "";
      return jurPromptCompletar(j2, jurTopicoAtual ? jurTopicoAtual.nome : "", { memoria: ($("chkJurCplMemoria") && $("chkJurCplMemoria").checked) ? "tudo" : "identidade" });
    },
    depois: () => { jurCplPintarLer(); if ($("btnJurCplLer") && $("btnJurCplLer").onclick) $("btnJurCplLer").onclick(); },
  });
  abrirModal("dlgJurCompletar");
  reg("JURIS", "tela de completar aberta",
      jurTitulo(j) + " · faltam " + jurFaltando(j).length);
}

/* OS CAMPOS VAZIOS, ESCRITOS. "Faltam 6" não diz quais, e "quais" é o
 * que decide se vale a pena a ida à IA — faltar o relator é uma coisa,
 * faltar o número do processo é outra. Repintado depois de aplicar, é
 * ele que mostra o que a resposta resolveu. */
function jurCplPintarFalta() {
  const cx = $("jurCplFalta");
  if (!cx) return;
  cx.innerHTML = "";
  const j = jurDe(jurCplId);
  if (!j) return;
  const falta = jurFaltando(j);
  const todos = (typeof JUR_CAMPOS_META !== "undefined" ? JUR_CAMPOS_META : [])
    .map((c) => c.k).concat(["tags"]);
  todos.forEach((k) => {
    const vazio = falta.indexOf(k) >= 0;
    const p = document.createElement("span");
    p.className = "jur-cpl-campo" + (vazio ? "" : " jur-cpl-campo-ok");
    p.textContent = (vazio ? "" : "✓ ") + jurNomeCampo(k);
    p.title = t(vazio ? "jur_cpl_vazio_aj" : "jur_cpl_cheio_aj",
                { c: jurNomeCampo(k) });
    cx.append(p);
  });
}

/* O botão de ler só acende com algo na caixa — desabilitado ele diz o
 * que falta fazer sem precisar de um alerta para dizê-lo. */
function jurCplPintarLer() {
  const b = $("btnJurCplLer");
  if (!b) return;
  b.disabled = !String(($("jurCplResposta") || {}).value || "").trim();
}

async function jurCompletarPedir(id) {
  const j = jurDe(id || jurCplId);
  if (!j) return;
  /* SEM EMENTA GUARDADA o pedido vai sem texto — e a IA responde, com razão, "tipo_do_texto: vazio" */
  if (!String(j.texto || "").trim() && !(await uiConfirm(t("jur_cpl_sem_texto")))) return;
  const txt = jurPromptCompletar(j, jurTopicoAtual ? jurTopicoAtual.nome : "",
    { memoria: ($("chkJurCplMemoria") && $("chkJurCplMemoria").checked) ? "tudo" : "identidade" });
  if (!txt) return;
  const ok = await edColarCopiarTexto(txt, "", null);
  const falta = jurFaltando(j);
  reg("JURIS", "prompt de completar copiado",
      jurTitulo(j) + " · faltam " + falta.length + ": " + falta.join(", "));
  if (ok) jurReagirBtn("btnJurCplCopiar", t("jur_cpl_copiado"));
}

/* COLOU, JÁ LÊ — a mesma regra da caixa de entrada. Não existe motivo
 * para colar a resposta da IA aqui e não querer que ela seja lida. */
function jurCplAoColar() {
  setTimeout(() => {
    jurCplPintarLer();
    const v = String(($("jurCplResposta") || {}).value || "").trim();
    if (!v || (typeof jurJsonDoTexto === "function" && !jurJsonDoTexto(v))) return;
    jurCompletarLer();
  }, 0);
}

function jurCompletarLer() {
  const j = jurDe(jurCplId);
  if (!j) return;
  /* GUARDADO ANTES DE CHAMAR jurCompletar: é o que diferencia "não tinha
   * nada para preencher" de "tinha, e a IA preferiu não arriscar". As
   * duas terminam com r.mudou vazio — jurCompletar nem entra num campo
   * que a resposta devolveu em branco (docs/juris.js, "if (!v) return") —
   * e sem esta lista a mensagem dizia "já tinha conteúdo" mesmo quando a
   * IA tinha acabado de recusar, de propósito, preencher o que faltava.
   * SEM "tags": é o único item de jurFaltando que não corresponde a um
   * campo de texto do formulário (assuntos se SOMAM, nunca "faltam" no
   * mesmo sentido), e quase todo julgado nasce sem etiqueta — contá-lo
   * aqui faria "recusou" aparecer até quando a IA nunca foi questionada
   * sobre isso. */
  const faltaAntes = jurFaltando(j).filter((k) => k !== "tags");
  const bruto = String(($("jurCplResposta") || {}).value || "").trim();
  /* jurJsonDoTexto e não JSON.parse: a resposta chega com cerca de
   * markdown ou com uma frase de cortesia em volta na maioria das
   * vezes, e recusá-la era mandar a pessoa editar texto para agradar o
   * programa. Quatro recusas seguidas no registro do usuário, todas com
   * o objeto lá dentro. */
  const dados = (typeof jurJsonDoTexto === "function")
    ? jurJsonDoTexto(bruto) : null;
  if (!dados) {
    reg("JURIS", "resposta de completar recusada", "não era JSON");
    jurCplMostrarErroJson(bruto);
    return;
  }
  const r = jurCompletar(jurCplId, dados);
  const partes = [];
  /* a IA diz, no próprio JSON, que não recebeu o que ler: isso explica o "nada mudou" e vem antes de tudo */
  if (/^(vazio|so_identificacao)$/i.test(String(dados.tipo_do_texto || ""))) {
    partes.push("⚠ " + t("jur_resp_vazia", { motivo: t(/^vazio$/i.test(String(dados.tipo_do_texto)) ? "jur_resp_motivo_vazio" : "jur_resp_motivo_ident") })
      + "\n" + t("jur_resp_proximo_cpl") + "\n\n");
  }
  partes.push(r.mudou.length
    ? t("jur_completar_fez", { q: r.mudou.map(jurNomeCampo).join(", ") })
    : (faltaAntes.length ? t("jur_completar_recusou") : t("jur_completar_zero")));
  if (r.ignorados.length) {
    partes.push(t("jur_completar_ignorou",
      { q: r.ignorados.map(jurNomeCampo).join(", ") }));
  }
  /* A CONFERÊNCIA É AVISO, NUNCA CORREÇÃO.
   * A tese é transcrição do tribunal e o resumo é texto de estudo: uma
   * troca automática apagaria a palavra certa achando que era a errada,
   * e o erro sairia gravado com a autoridade de "o app corrigiu". */
  const conf = Array.isArray(dados.conferencia) ? dados.conferencia : [];
  jurCplPintarAcoes(conf);
  if (conf.length) {
    partes.push("\n\n" + t("jur_conferencia_tit") + "\n"
      + conf.slice(0, 8).map((c) => t("jur_conferencia_linha", {
          c: String((c && c.campo) || "?"),
          p: String((c && c.problema) || ""),
          tr: String((c && c.trecho) || ""),
          sg: String((c && c.sugestao) || ""),
        })).join("\n\n")
      + t("jur_conferencia_aviso"));
  } else {
    partes.push(t("jur_conferencia_nada"));
  }
  if (dados.identificacao) {
    partes.push(t("jur_ident_tit", { q: String(dados.identificacao) }));
  }
  if (r.aConferir && r.aConferir.length) {
    partes.push(t("jur_completar_conferir",
      { q: r.aConferir.map(jurNomeCampo).join(", ") }));
  }
  reg("JURIS", "resposta de completar aplicada",
      jurTitulo(j) + " · preenchidos " + r.mudou.length
      + " · a conferir " + ((r.aConferir || []).length)
      + " · apontamentos " + conf.length);
  jurCplEscrever(partes.join(""));
  jurCplPintarFalta();
  jurPintarLista();
}

/* A TESE NUNCA É TROCADA SOZINHA — mas apontar o erro e deixar a pessoa
 * copiar a redação sugerida à mão era pedir um passo que o app sabe fazer.
 * O botão mostra ANTES e DEPOIS, e só troca com o "sim"; a nova redação
 * vem da memória da IA e entra marcada "a conferir" (campo "tese"). */
function jurCplPintarAcoes(conf) {
  const cx = $("jurCplAcoes");
  if (!cx) return;
  cx.innerHTML = "";
  (conf || []).forEach((c) => {
    if (!c || String(c.campo || "").toLowerCase() !== "tese") return;
    const nova = String(c.sugestao || "").trim();
    if (!nova) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-min";
    b.textContent = t("jur_tese_subst_btn");
    b.onclick = () => jurTeseSubstituir(jurCplId, nova);
    cx.append(b);
  });
}

async function jurTeseSubstituir(id, nova) {
  const j = jurDe(id);
  if (!j || !String(nova || "").trim()) return false;
  const antes = String(j.tese || "").trim();
  if (antes === String(nova).trim()) return false;
  if (!(await uiConfirm(t("jur_tese_subst_conf", { a: antes || "(vazia)", d: nova })))) return false;
  const atuais = Array.isArray(j.aConferir) ? j.aConferir : [];
  jurGravar({ id, tese: String(nova).trim(),
    aConferir: atuais.indexOf("tese") >= 0 ? atuais : atuais.concat(["tese"]) });
  reg("JURIS", "tese trocada pela redação sugerida (a conferir)", jurTitulo(j));
  jurCplPintarFalta();
  jurPintarLista();
  toast("jur_tese_subst_feito");
  return true;
}

function jurCplEscrever(txt, erro) {
  const cx = $("jurCplSaida");
  if (!cx) return;
  cx.hidden = false;
  cx.textContent = txt;
  cx.className = "jur-cpl-saida" + (erro ? " jur-cpl-saida-erro" : "");
}

/* A SELEÇÃO NA PRÓPRIA CAIXA É O FEEDBACK VISUAL: jurDiagnosticoJson diz
 * onde o JSON.parse desistiu de entender, e setSelectionRange faz o
 * navegador pintar esse trecho sozinho — sem overlay, sem reinventar
 * destaque de texto. A pessoa vê exatamente qual pedaço colado quebrou
 * tudo, em vez de reler a resposta inteira à procura do erro. */
function jurCplMostrarErroJson(bruto) {
  const d = (typeof jurDiagnosticoJson === "function") ? jurDiagnosticoJson(bruto) : null;
  let msg = t("jur_completar_nada");
  if (d && d.motivo === "sem_fechamento") {
    msg = t("jur_completar_erro_truncado");
  } else if (d && d.motivo === "sintaxe") {
    msg = t(d.causa === "aspas" ? "jur_completar_erro_aspas" : "jur_completar_erro_sintaxe",
      { l: d.linha, trecho: d.trecho });
  }
  const ta = $("jurCplResposta");
  if (ta && d && d.ini != null && d.fim != null && typeof ta.setSelectionRange === "function") {
    try { ta.focus(); ta.setSelectionRange(d.ini, d.fim); } catch (e) {}
  }
  jurCplEscrever(msg, true);
}

function jurNomeCampo(k) {
  const c = (typeof JUR_CAMPOS_META !== "undefined" ? JUR_CAMPOS_META : [])
    .filter((x) => x.k === k)[0];
  if (c) return t(c.i);
  if (k === "tese") return t("jur_f_tese");
  return k === "tags" ? t("jur_f_tags") : k;
}

/* =====================================================================
 * MELHORAR O RESUMO — antes/depois, e só aplica quem confirma
 *
 * "Completar e conferir" (acima) preenche o que falta e aponta erro,
 * sem reescrever nada — era o que faltava para "corrigir lacunas". O
 * que ainda faltava de verdade era MELHORAR A REDAÇÃO de um resumo que
 * já existe, mas saiu mal escrito. Mesmo formato do "cartão-melhorar"
 * (docs/cartao-melhorar.js, mesmas classes ".qm-*"): gera o prompt,
 * você cola a resposta, vê o antes/depois, e só então aplica.
 *
 * DIFERENÇA DE PROPÓSITO: a resposta aqui é texto simples — um campo
 * só, não um cartão com frente/verso — e "aplicar" escreve na caixa do
 * formulário, não grava sozinho. Salvar continua sendo o "Guardar" de
 * sempre, a mesma regra de "marcar é experimentar" que já vale para
 * grifos na lei seca: aplicar é olhar o resultado, não é comprometer-se
 * com ele. */
let jurMelAntes = "";
let jurMelDepois = "";

function jurMelAbrir() {
  if (!$("dlgJurMelhorar")) return;
  const resumo = String(($("jurResumo") || {}).value || "").trim();
  const tese = String(($("jurTese") || {}).value || "").trim();
  const ementa = String(($("jurColar") || {}).value || "").trim();
  jurMelAntes = resumo;
  jurMelDepois = "";
  $("jurMelPrompt").value = jurPromptMelhorar(
    jurTopicoAtual ? jurTopicoAtual.nome : "", tese, ementa, resumo);
  $("jurMelColar").value = "";
  $("jurMelComparar").hidden = true;
  $("btnJurMelAplicar").hidden = true;
  if (typeof jurIaMontar === "function") jurIaMontar("jurMelIa", {
    id: "jurIaMel", rotulo: "melhorar o resumo", destino: "jurMelColar", busca: false,
    pedido: () => String(($("jurMelPrompt") || {}).value || ""),
    depois: () => jurMelConferir(),
  });
  abrirModal("dlgJurMelhorar");
  reg("JURIS", "melhorar o resumo aberto", jurTopicoAtual ? jurTopicoAtual.nome : "");
}

function jurMelConferir() {
  const cru = String(($("jurMelColar") || {}).value || "").trim();
  if (!cru) { uiAlert(t("jur_mel_vazio")); return false; }
  jurMelDepois = cru;

  const cx = $("jurMelComparar");
  cx.innerHTML = "";
  [["cm_mel_antes", jurMelAntes || t("jur_mel_antes_vazio"), "qm-antes"],
   ["cm_mel_depois", jurMelDepois, "qm-depois"]].forEach(([rot, texto, cls]) => {
    const r1 = document.createElement("div");
    r1.className = "qm-rot";
    r1.textContent = t(rot);
    const d = document.createElement("div");
    d.className = "qm-lado " + cls;
    d.textContent = texto;
    cx.append(r1, d);
  });
  cx.hidden = false;
  $("btnJurMelAplicar").hidden = false;
  reg("JURIS", "antes/depois do resumo conferido", jurTopicoAtual ? jurTopicoAtual.nome : "");
  return true;
}

/* NÃO GRAVA — escreve na caixa do formulário, igual toda marcação
 * "experimental" deste app. Quem confirma de verdade é o "Guardar". */
function jurMelAplicar() {
  if (!jurMelDepois || !$("jurResumo")) return false;
  $("jurResumo").value = jurMelDepois;
  $("dlgJurMelhorar").close();
  reg("JURIS", "resumo melhorado aplicado ao formulário (ainda não salvo)",
      jurTopicoAtual ? jurTopicoAtual.nome : "");
  return true;
}

/* O PROMPT, para quando a aritmética não responde. */
async function jurCopiarPrompt() {
  if (!jurTopicoAtual) return;
  const lista = jurDoTopico(jurTopicoAtual.chave);
  if (lista.length < 2) { await uiAlert(t("jur_prompt_poucos")); return; }
  /* QUAIS JULGADOS VÃO ENTRAR, escritos antes de copiar.
   * "Criar prompt" sem dizer sobre o quê obriga a colar numa IA para
   * descobrir o que foi perguntado — e o prompt sai com o texto inteiro
   * das teses, que é o que se manda para fora do aparelho. */
  if (!(await uiConfirm(t("jur_prompt_escopo", {
        n: lista.length,
        l: lista.map((x) => jurTitulo(x) || t("jur_sem_titulo")).join("\n· "),
      })))) return;
  const txt = jurPromptComparar(lista);
  const ok = await edColarCopiarTexto(txt, "", null);
  reg("JURIS", "prompt de comparacao copiado",
      lista.length + " julgados de " + jurTopicoAtual.nome);
  if (ok) jurReagirBtn("btnJurPrompt", t("jur_prompt_copiado"));
}

function jurPintarLista() {
  const box = $("jurLista");
  /* (v18.95.0) todos os julgados uma vez só: o selo precisa deles para achar repetidos */
  const todosQ = jurLista();
  if (!box || !jurTopicoAtual) return;
  jurPintarLista._memo = {};
  box.innerHTML = "";
  let lista = jurDoTopico(jurTopicoAtual.chave);
  /* Q3 — aberta por um ramo: só os julgados LIGADOS a ele, com a faixa que diz isso e leva de volta ao tópico inteiro */
  const faixa = $("jurRamoFaixa");
  if (faixa) {
    faixa.hidden = !jurRamoAlvo;
    if (jurRamoAlvo) $("jurRamoFaixaTxt").textContent = t(jurModo === "ler" ? "jur_ramo_faixa" : "jur_ramo_faixa_incluir", { r: jurRamoAlvo.nome });
  }
  if (jurRamoAlvo) lista = lista.filter((x) => { const r = jurRamoDe(x, jurTopicoAtual.chave); return r && r.id === jurRamoAlvo.id; });
  /* O FILTRO POR ETIQUETA vale só enquanto a gaveta está aberta: é uma
   * lente de leitura, não uma preferência que se guarda. */
  if (jurFiltroTag) {
    const alvo = jurTagNormal(jurFiltroTag);
    lista = lista.filter((x) =>
      jurTagsDe(x).some((tg) => jurTagNormal(tg) === alvo));
  }
  const conta = $("jurConta");
  if (conta) {
    conta.textContent = lista.length
      ? t("jur_conta", { n: lista.length })
      : t(jurFoco && jurDe(jurFoco) ? "jur_conta_zero_visit" : "jur_conta_zero");
  }
  jurPintarRepetidos();
  /* CRIANDO OU EDITANDO, A LISTA FICA RECOLHIDA (e os avisos de repetidos junto): é do que se escreve, não dos outros,
   * que a tela precisa. Os elementos continuam desenhados e só ficam escondidos — o botão os traz de volta. */
  const todosDoTopico = jurDoTopico(jurTopicoAtual.chave).length;
  /* (JM2) quem chega pela primeira vez a um tópico sem julgado: os três jeitos de guardar o primeiro */
  if ($("jurComecar")) $("jurComecar").hidden = !(jurModo !== "ler" && !todosDoTopico);
  const recolhida = jurModo !== "ler" && !jurOutrosAberto;
  const bOutros = $("btnJurOutros");
  if (bOutros) {
    bOutros.hidden = jurModo === "ler" || !todosDoTopico;
    bOutros.textContent = t(jurOutrosAberto ? "jur_outros_ocultar" : "jur_outros_ver", { n: todosDoTopico });
    bOutros.title = t("jur_outros_aj");
  }
  if (conta) conta.hidden = recolhida;
  box.hidden = recolhida;
  if ($("jurRepetidos") && recolhida) $("jurRepetidos").hidden = true;
  /* O prompt de comparação só faz sentido com dois ou mais. */
  if ($("btnJurPrompt")) $("btnJurPrompt").hidden = lista.length < 2 || jurModo !== "ler";
  /* (v18.62.0) corrigir com a IA os julgados DESTE tópico que têm pendência */
  if ($("btnJurCorrigirIA")) {
    const pend = jurComPendencia(jurLista()).filter((j) => lista.some((x) => x.id === j.id));
    $("btnJurCorrigirIA").hidden = !pend.length || jurModo !== "ler";
    $("btnJurCorrigirIA").textContent = t("jur_corrigir_btn", { n: pend.length });
    $("btnJurCorrigirIA").title = t("jur_corrigir_btn_aj");
    /* (v18.96.0) o mesmo fluxo único da biblioteca, só com os pendentes deste tópico: catálogo → repetidos → IA */
    $("btnJurCorrigirIA").onclick = () => { $("dlgJuris").close(); jurBibAbrir(); return jurAudAbrir(pend.map((j) => j.id)); };
  }
  /* (v19.22.0) O ABERTO QUE É DE OUTRO TÓPICO. A citação de um resumo aponta para um julgado guardado onde quer que
   * esteja (no backup real, as súmulas citadas em "Administração tributária municipal" estavam ligadas a outros tópicos):
   * ele entra NO TOPO da lista, em destaque, dizendo onde está guardado e oferecendo ligá-lo a este — e os julgados
   * deste tópico seguem logo abaixo. A contagem acima continua sendo a do tópico. */
  const visitante = jurFoco && !lista.some((x) => x.id === jurFoco) ? jurDe(jurFoco) : null;
  if (!lista.length && !visitante) return;

  (visitante ? [visitante] : []).concat(lista).forEach((j) => {
    const li = document.createElement("div");
    li.className = "jur-item" + (j === visitante ? " jur-visitante" : "");
    li.id = "jurItem_" + j.id;   /* "abrir na gaveta" leva a lista até aqui (jurFocarJulgado) */
    /* (v19.22.0) O ABERTO FICA EM DESTAQUE no meio dos outros (pedido do usuário): ver a lista inteira sem perder de
     * vista qual é o que se está olhando — ou editando */
    const emFoco = jurFoco && j.id === jurFoco;
    if (emFoco) li.className += " jur-foco";

    const cab = document.createElement("div");
    cab.className = "jur-cab";

    /* ETIQUETAS, NÃO UMA FRASE.
     *
     * "STF ADI 2.405 19/12/2003" é uma linha de texto em que os três
     * dados têm o mesmo peso e nenhum se acha de relance. Separados, o
     * olho pula direto para a corte — que é como se procura julgado
     * numa lista de dez. */
    const sel = (txt, cls) => {
      const b = document.createElement("span");
      b.className = "jur-sel " + cls;
      b.textContent = txt;
      cab.append(b);
      return b;
    };
    if (emFoco) sel(t(jurModo === "editar" ? "jur_foco_editando" : "jur_foco_aberto"), "jur-foco-selo");
    if (j.tribunal) sel(j.tribunal, "trib");
    /* Q3 — o ramo deste julgado neste tópico */
    const rJ = jurRamoDe(j, jurTopicoAtual.chave);
    if (rJ) sel(t("qs_ramo_tag", { r: rJ.nome || rJ.id }), "ramo");
    const idp = jurIdentPartes(j);
    if (idp.proc) sel(idp.proc, "proc");
    if (idp.tema) sel("Tema " + idp.tema, "proc jur-sel-tema").title = t("jur_sel_tema_aj");
    /* DOIS PROCESSOS NUMA FICHA SÓ. Só aponta — dividir é decisão de
     * quem estuda, a mesma regra dos outros avisos desta tela. */
    if (typeof jurPareceDoisProcessos === "function" && jurPareceDoisProcessos(j)) {
      sel(t("jur_dois_proc"), "dois-proc").title = t("jur_dois_proc_aj");
    }
    /* A CATEGORIA MUDA O JEITO DE ESTUDAR, e por isso vale um selo
     * próprio: súmula vinculante se decora literal, tema repetitivo se
     * decora pela tese, acórdão isolado se lê pelo raciocínio.
     * Deduzida da classe quando ninguém a informou. */
    const cat = j.categoria || (typeof jurCategoria === "function"
      ? jurCategoria(j.classe) : "");
    if (cat) {
      const c = sel(cat, "cat cat-" + cat.split(" ")[0].toLowerCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
      c.title = t("jur_cat_aj");
    }
    /* (JM4) superada / cancelada / alterada: dito no próprio julgado, com a fonte no balão */
    const svG = typeof jurSeloSituacao === "function" ? jurSeloSituacao(j) : null;
    if (svG) cab.append(svG);
    if (j.data) {
      const d = document.createElement("span");
      d.className = "jur-data";
      d.textContent = String(j.data).split("-").reverse().join("/");
      cab.append(d);
    }
    if (j.orgao) {
      const o = document.createElement("span");
      o.className = "jur-orgao";
      o.textContent = j.orgao;
      cab.append(o);
    }
    /* (v18.39.0→JM2, v18.40.0) UMA SITUAÇÃO POR JULGADO, E O RESTO NUM ⋯.
     *
     * Eram até oito controles mudos no cabeçalho de cada julgado — 🩹N, ✅, "⚠ N a conferir", "conferir ↗", 🃏, ✏️, 📋,
     * 🗑️ — e mais uma linha inteira de "Ramo deste julgado" em todo cartão. Três falavam da mesma coisa (conferir), e o
     * 🩹 com número aparecia em quase todo julgado só porque a ementa é opcional: parecia erro onde não havia.
     * Agora: UM selo de situação (só quando há algo a fazer: tese de memória ou campos a conferir), que abre um painel
     * com o porquê e as ações (conferi · site oficial · completar com a IA); à vista só o 🃏 (o que se faz com um julgado
     * bom) e o ⋯, que abre editar, completar/conferir com a IA, copiar, ramo e excluir — com nome escrito. */
    const conferir = Array.isArray(j.aConferir) ? j.aConferir : [];
    const falta = (typeof jurFaltando === "function") ? jurFaltando(j) : [];
    const sit = document.createElement("div");
    sit.className = "jur-situacao";
    sit.hidden = true;
    const abreSit = (el) => {
      el.setAttribute("role", "button");
      el.setAttribute("tabindex", "0");
      el.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); sit.hidden = !sit.hidden; };
      el.onkeydown = (ev) => { if (ev && (ev.key === "Enter" || ev.key === " ")) { if (ev.preventDefault) ev.preventDefault(); sit.hidden = !sit.hidden; } };
    };
    /* (v18.36.0) A TESE VEIO DA MEMÓRIA DA IA (criada pela citação, sem ementa): o selo fica até alguém conferir */
    if (j.deMemoria) {
      const m = sel(t("jur_mem_selo") + " ▾", "conferir jur-mem");
      m.title = t("jur_mem_selo_aj", { c: j.certeza ? t("jur_cn_certeza_" + j.certeza) : "?" });
      abreSit(m);
      const p = document.createElement("p");
      p.className = "nota";
      p.textContent = t("jur_sit_mem", { c: j.certeza ? t("jur_cn_certeza_" + j.certeza) : "?" });
      const ok = document.createElement("button");
      ok.type = "button";
      ok.className = "btn-min btn-min-ok jur-mem-ok";
      ok.id = "btnJurMemOk_" + j.id;
      ok.textContent = t("jur_cn_conferi");
      ok.title = t("jur_mem_ok_aj");
      ok.onclick = (ev) => {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        jurGravar({ id: j.id, deMemoria: false });
        try { reg("JURIS", "tese de memória conferida (gaveta)", jurTitulo(j)); } catch (e) {}
        jurPintarLista();
        try { jurRepintarTelas(); } catch (e) {}
      };
      sit.append(p, ok);
    }
    /* O QUE A IA TROUXE E NINGUÉM CONFERIU: sem o selo, um dado lembrado e um dado lido do tribunal têm a mesma cara */
    if (conferir.length) {
      const c = sel(t("jur_a_conferir_n", { n: conferir.length }) + " ▾", "conferir");
      c.title = t("jur_a_conferir_aj", { q: conferir.map(jurNomeCampo).join(", ") });
      abreSit(c);
      const p = document.createElement("p");
      p.className = "nota";
      p.textContent = t("jur_sit_conferir", { q: conferir.map(jurNomeCampo).join(", ") });
      const bOk = document.createElement("button");
      bOk.type = "button";
      bOk.className = "btn-min btn-min-ok jur-ic-conferi";
      bOk.id = "btnJurConferi_" + j.id;
      bOk.textContent = t("jur_sit_conferi_btn");
      bOk.title = t("jur_conferi_aj");
      bOk.onclick = (ev) => {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        jurMarcarConferido(j.id);
        reg("JURIS", "campos conferidos na fonte", jurTitulo(j) + " · " + conferir.join(", "));
        jurPintarLista();
        toast("jur_conferi_feito");
      };
      sit.append(p, bOk);
      const portal = typeof jurPortalOficial === "function" ? jurPortalOficial(j.tribunal) : null;
      if (portal) {
        const a = document.createElement("a");
        a.className = "jur-oficial-lnk";
        a.href = portal.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = t("jur_oficial_lnk");
        a.title = t("jur_oficial_rot") + " " + portal.nome;
        sit.append(a);
      }
    }
    /* (v18.62.0) a IA já corrigiu: diz quando e com que fonte — o selo continua até a pessoa conferir */
    if (j.corrigidoIA && (j.deMemoria || conferir.length)) {
      const pc = document.createElement("p");
      pc.className = "nota jur-corrigido-ia";
      pc.textContent = t("jur_corrigido_ia", { d: String(j.corrigidoIA).split("-").reverse().join("/"), f: j.corrigidoNota || "—" })
        + (j.teseAnterior ? " " + t("jur_sit_tese_antiga", { t: j.teseAnterior }) : "");
      sit.append(pc);
    }
    if (j.deMemoria || conferir.length) {
      const bIA = document.createElement("button");
      bIA.type = "button";
      bIA.className = "btn-min";
      bIA.textContent = t("jur_sit_ia_btn");
      bIA.title = t("jur_completar_ok");
      bIA.onclick = () => jurCompletarAbrir(j.id);
      sit.append(bIA);
    }

    const acoes = document.createElement("div");
    acoes.className = "jur-acoes";
    const bt = (icone, rot, cls, fn) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "jur-ic" + (cls ? " " + cls : "");
      b.textContent = icone;
      b.title = rot;
      b.setAttribute("aria-label", rot);
      b.onclick = fn;
      acoes.append(b);
      return b;
    };
    bt("🃏", t("jur_card_dica"), "", () => jurGerarCartao(j.id));
    /* O ⋯: as ações com NOME (um ícone mudo só se lê para quem já sabe o que ele faz) */
    const mais = document.createElement("div");
    mais.className = "jur-mais-painel";
    mais.hidden = true;
    const bMais = bt("⋯", t("jur_mais_aj"), "jur-ic-mais", (ev) => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      mais.hidden = !mais.hidden;
      bMais.setAttribute("aria-expanded", mais.hidden ? "false" : "true");
    });
    bMais.setAttribute("aria-expanded", "false");
    const item = (rot, dica, cls, fn) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn-min jur-mais-item" + (cls ? " " + cls : "");
      b.textContent = rot;
      b.title = dica;
      b.onclick = fn;
      mais.append(b);
      return b;
    };
    item("✏️ " + t("jur_mais_editar"), t("jur_ed"), "", () => jurEditar(j.id));
    /* completar com a IA: o que falta, escrito (era o 🩹 com número, que parecia erro) */
    item("🩹 " + (falta.length ? t("jur_mais_completar_n", { q: falta.map(jurNomeCampo).join(", ") }) : t("jur_mais_conferir_ia")),
      falta.length === 1 ? t("jur_completar_falta_um", { q: jurNomeCampo(falta[0]) })
        : falta.length ? t("jur_completar_falta", { n: falta.length, q: falta.map(jurNomeCampo).join(", ") }) : t("jur_completar_ok"),
      "", () => jurCompletarAbrir(j.id));
    item("📋 " + t("jur_mais_copiar"), t("jur_cp"), "", async () => {
      const ok = await edColarCopiarTexto(jurTexto([j]), "", null);
      if (ok) toast("toast_copied");
    });
    /* Q3 — escolher o ramo deste julgado (quando o tópico tem ramos): dentro do ⋯, e não uma linha em todo julgado */
    const ramosT = typeof qsUiRamosDoTopico === "function" ? qsUiRamosDoTopico(jurTopicoAtual.chave, jurPintarLista._memo || (jurPintarLista._memo = {})) : [];
    if (ramosT.length && j !== visitante) {
      const lb = document.createElement("label");
      lb.className = "jur-ramo-sel";
      const sp = document.createElement("span");
      sp.textContent = t("jur_ramo_rot") + " ";
      const sl = document.createElement("select");
      [["", t("qs_ramo_nenhum")]].concat(ramosT.map((r) => [r.id, r.nome])).forEach(([v, rot]) => {
        const o = document.createElement("option"); o.value = v; o.textContent = rot; sl.append(o);
      });
      sl.value = rJ && ramosT.some((r) => r.id === rJ.id) ? rJ.id : "";
      sl.onchange = () => {
        const r = ramosT.find((x) => x.id === sl.value);
        jurLigarRamo(j.id, jurTopicoAtual.chave, sl.value, r ? r.nome : "");
        jurPintarLista();
      };
      lb.append(sp, sl);
      mais.append(lb);
    }
    item("🛡 " + t("jur_q_menu"), t("jur_q_menu_aj"), "", () => { qPainel.hidden = false; });
    /* (v19.22.0) o aberto de outro tópico não está ligado a este: "excluir deste tópico" não teria o que tirar */
    if (j !== visitante) item("🗑️ " + t("jur_mais_excluir"), t("jur_tr"), "jur-mais-perigo", () => jurTirar(j.id));
    /* (v18.95.0) O SELO DE QUALIDADE: um veredito só (oficial · conferido · a conferir · problema · vencido), com o
     * porquê e as ações num painel que abre no próprio cartão */
    const q = jurQualidade(j, { lista: todosQ });
    const qChip = jurQualidadeChip(q);
    const qPainel = jurQualidadePainel(j, q);
    const abreQ = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); qPainel.hidden = !qPainel.hidden; };
    qChip.onclick = abreQ;
    qChip.onkeydown = (ev) => { if (ev && (ev.key === "Enter" || ev.key === " ")) { if (ev.preventDefault) ev.preventDefault(); abreQ(ev); } };
    /* o selo marca o que FOI conferido (ou o que tem problema); o nunca conferido fica sem selo — como no JM2, selo só
     * quando diz algo — e o painel abre pelo ⋯ ("Qualidade · conferir na fonte") */
    if (q.nivel !== "aconferir") cab.append(qChip);
    cab.append(acoes);
    li.append(cab, sit, qPainel, mais);

    /* A TESE COMO CITAÇÃO. É o que se revisa; a ementa é onde se
     * confere. Com a mesma tipografia, os dois viravam um bloco só de
     * texto e a tese se perdia dentro dele. */
    if (j.tese) {
      const p = document.createElement("blockquote");
      p.className = "jur-tese";
      jurEscreverTese(p, j.tese);
      li.append(p);
    }

    /* OS PRECEDENTES: de onde a súmula/o tema saiu. Uma linha, discreta —
     * é para conferir, não para decorar. */
    if (j.precedentes) {
      const pr = document.createElement("div");
      pr.className = "jur-prec";
      pr.textContent = t("jur_prec_rot") + " " + j.precedentes;
      li.append(pr);
    }

    /* (v19.352.0) O ENTENDIMENTO NO MATERIAL: o que o material diz que o julgado sustenta, rotulado para não passar
     * por tese oficial; e o que a pesquisa deixou pendente, até a pessoa conferir. */
    if (j.entendimento) {
      const en = document.createElement("div");
      en.className = "jur-resumo jur-entend";
      en.textContent = t("jur_entend_rot") + ": " + j.entendimento;
      li.append(en);
    }
    if ((j.pendente || []).length) {
      const pe = document.createElement("div");
      pe.className = "jur-prec jur-chk-pend";
      pe.textContent = t("jur_chk_pendente") + " " + j.pendente.join("; ");
      li.append(pe);
    }

    /* O RESUMO VEM DEPOIS DA TESE, e menor.
     * A tese é o que se decora; o resumo é o que se lê quando a tese
     * sozinha não basta. Invertendo o tamanho, a explicação roubaria a
     * atenção da frase que cai na prova. */
    if (j.resumo) {
      const rs = document.createElement("div");
      rs.className = "jur-resumo";
      rs.textContent = j.resumo;
      li.append(rs);
    }

    /* AS ETIQUETAS DE ASSUNTO, clicáveis.
     *
     * Elas cruzam julgados de tópicos diferentes: a mesma etiqueta liga
     * uma ADI estudada em Tributário a um repetitivo estudado em
     * Administrativo — o que a árvore do edital, por ser árvore, não
     * consegue fazer. Clicar filtra a lista por ela. */
    const tags = (typeof jurTagsDe === "function") ? jurTagsDe(j) : [];
    if (tags.length) {
      const cx2 = document.createElement("div");
      cx2.className = "jur-tags";
      tags.forEach((tg) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "jur-tag"
          + (jurTagNormal(tg) === jurTagNormal(jurFiltroTag) ? " sel" : "");
        b.textContent = "#" + tg;
        b.title = t("jur_tag_aj", { t: tg });
        b.onclick = (ev) => {
          if (ev && ev.stopPropagation) ev.stopPropagation();
          jurFiltroTag = (jurTagNormal(tg) === jurTagNormal(jurFiltroTag))
            ? "" : tg;
          jurPintarLista();
        };
        cx2.append(b);
      });
      li.append(cx2);
    }

    /* EM QUANTOS TÓPICOS ELE ESTÁ. É o que impede o susto de "tirei
     * daqui e sumiu de lá também" — e mostra que a mesma tese está
     * fazendo trabalho em mais de um lugar. */
    const n = (j.topicos || []).length;
    if (n > 1) {
      const em = document.createElement("div");
      em.className = "jur-em";
      em.textContent = t("jur_em_varios", { n });
      li.append(em);
    }

    /* A EMENTA INTEIRA, sob demanda e só na leitura.
     *
     * A tese cabe em três linhas e é o que se revisa; a ementa tem
     * trinta e é o que se consulta quando a tese sozinha não basta.
     * Mostrar as duas sempre faria a lista de cinco julgados virar uma
     * rolagem de página inteira. No formulário ela já está na caixa de
     * colar, e repeti-la ali seria o mesmo texto duas vezes na tela. */
    if (jurModo === "ler" && j.texto && j.texto.trim() !== (j.tese || "").trim()) {
      const cheia = document.createElement("pre");
      cheia.className = "jur-ementa";
      cheia.textContent = j.texto;
      cheia.hidden = true;
      const bVer = document.createElement("button");
      bVer.type = "button";
      bVer.className = "btn-min jur-ementa-btn";
      bVer.textContent = t("jur_ver_ementa");
      /* o próprio botão, não o alvo do evento: o simulador dos testes
       * chama onclick sem evento, e "ev.target" seria undefined lá */
      bVer.onclick = () => {
        cheia.hidden = !cheia.hidden;
        bVer.textContent = t(cheia.hidden ? "jur_ver_ementa"
                                          : "jur_esconder_ementa");
      };
      li.append(bVer, cheia);
    }

    if (j === visitante) {
      const nota = document.createElement("div");
      nota.className = "jur-visit-nota";
      const onde = (typeof jurBibTopicosDe === "function" ? jurBibTopicosDe(j) : []).map((x) => x.topico).filter(Boolean);
      const tx = document.createElement("span");
      tx.textContent = onde.length ? t("jur_visit_onde", { t: onde.join(", ") }) : t("jur_visit_sem");
      const bl = document.createElement("button");
      bl.type = "button";
      bl.className = "btn-min btn-min-ok";
      bl.id = "btnJurVisitLigar";
      bl.textContent = t("jur_visit_ligar");
      bl.title = t("jur_visit_ligar_aj", { t: jurTopicoAtual.nome });
      bl.onclick = () => {
        jurLigar(j.id, jurTopicoAtual.chave, jurTopicoAtual.disciplina, jurTopicoAtual.nome);
        try { reg("JURIS", "julgado aberto pela citação ligado a este tópico", jurTitulo(j) + " · " + jurTopicoAtual.nome); } catch (e) {}
        jurPintarModo();
        jurPintarLista();
        try { jurRepintarTelas(); } catch (e) {}
      };
      nota.append(tx, " ", bl);
      li.append(nota);
    }
    box.append(li);
  });
}

/* ------------------------------------------------------------------
 * DO JULGADO PARA O CARTÃO
 *
 * Guardar a tese é metade do trabalho; a outra metade é reencontrá-la
 * na semana que vem sem abrir esta gaveta. O cartão nasce da TESE, não
 * da ementa: um verso de trinta linhas não se responde, e cartão que
 * não se responde não se revisa.
 *
 * NÃO É CLOZE. O formato do app é "frente :: verso :: etiquetas", com
 * dois lados; a omissão de trecho do Anki ({{c1::…}}) atravessaria o
 * separador e chegaria mutilada na tela de estudo. Pergunta direta é o
 * que este app sabe guardar inteiro.
 *
 * E NÃO GRAVA SOZINHO: mostra frente e verso e pergunta. Um cartão
 * gerado sem confirmação vira lixo que só aparece na revisão, quando
 * já não se sabe de onde veio.
 * ------------------------------------------------------------------ */
function jurCartaoDe(j, topico) {
  if (!j || !String(j.tese || "").trim()) return null;
  const quem = [j.tribunal, jurIdentTexto(j)]
    .filter(Boolean).join(" ");
  const frente = t("jur_card_frente", {
    q: quem ? "do " + quem : "do tribunal", tp: topico });
  return { frente, verso: String(j.tese).trim() };
}

async function jurGerarCartao(id) {
  const j = jurDe(id);
  if (!jurTopicoAtual || !j) return;
  const c = jurCartaoDe(j, jurTopicoAtual.nome);
  if (!c) { await uiAlert(t("jur_card_sem_tese")); return; }

  const ch = jurTopicoAtual.chave;
  const atual = String(((typeof matResumos !== "undefined" && matResumos[ch])
    || {}).cartoes || "");
  /* IDEMPOTENTE, como o resto do app: gerar duas vezes o mesmo julgado
   * não cria dois cartões iguais. A comparação é pela FRENTE, que é o
   * que identifica a pergunta. */
  const jaTem = atual.split("\n").some((l) =>
    l.split("::")[0].trim().toLowerCase() === c.frente.trim().toLowerCase());
  if (jaTem) { await uiAlert(t("jur_card_repetido")); return; }

  if (!(await uiConfirm(t("jur_card_conf",
      { tp: jurTopicoAtual.nome, f: c.frente, v: c.verso })))) return;

  const tags = [jurTopicoAtual.disciplina, jurTopicoAtual.nome, "jurisprudencia"]
    .concat(j.tribunal ? [j.tribunal] : [])
    .map((x) => String(x).replace(/::/g, "_").replace(/\s+/g, "_"))
    .filter(Boolean);
  const linha = c.frente.replace(/\s*::\s*/g, " — ") + " :: "
    + c.verso.replace(/\s*::\s*/g, " — ").replace(/\r?\n+/g, " ")
    + " :: " + tags.join(" ");
  matGravarCartoes(ch, (atual.trim() ? atual.replace(/\s*$/, "") + "\n" : "") + linha,
    { disciplina: jurTopicoAtual.disciplina, topico: jurTopicoAtual.nome });

  reg("JURIS", "cartão gerado do julgado",
      jurTitulo(j) + " › " + jurTopicoAtual.nome);
  jurRepintarTelas();
  jurPintarLista();
  toast("jur_card_feito");
}

/* ------------------------------------------------------------------
 * DO RESUMO, COM O TEXTO SELECIONADO
 *
 * O gesto principal: lendo o resumo, você encontra a frase que o
 * tribunal decidiu, seleciona e guarda como tese. Sem isso, guardar
 * jurisprudência exigiria sair da leitura, abrir outra tela e redigitar
 * — e ninguém faz isso no meio de um estudo.
 * ------------------------------------------------------------------ */
/* =====================================================================
 * O JULGADO CITADO VIRA LINK (v18.33.0)
 *
 * "(Súmula 430 do STJ)" no resumo, no cartão ou no comentário da questão:
 * tocar abre a PRÉVIA do julgado guardado (tese, resumo, ementa) por cima de
 * onde se está. Sem julgado guardado, "Criar agora" abre a gaveta já com
 * tribunal, classe e número; ao guardar, o link passa a achar o julgado
 * sozinho (a identidade é a mesma), sem vínculo manual.
 * base = {disciplina, topico, chave?, aoVoltar} — de onde veio a citação.
 * ===================================================================== */
function jurCitChave(base) {
  const b = base || {};
  if (b.disciplina && b.topico && typeof matChave === "function") return matChave(b.disciplina, b.topico);
  return b.chave || "";
}
/* onde (em caracteres, no texto normalizado) as teses deixam de ser iguais — 0 quando já diferem no começo */
function jurCitPontoDeDiferenca(textos) {
  const ts = (textos || []).map((s) => String(s || "").replace(/\s+/g, " ").trim()).filter(Boolean);
  if (ts.length < 2) return 0;
  let i = 0;
  while (i < ts[0].length && ts.every((s) => s[i] === ts[0][i])) i++;
  return i;
}
function jurCitNome(j) {
  return [String(j.tribunal || "").trim(), jurIdentTexto(j)].filter(Boolean).join(" · ");
}
function jurCitTrecho(s, n) {
  const x = String(s || "").replace(/\s+/g, " ").trim();
  return x.length > n ? x.slice(0, n - 1) + "…" : x;
}

function jurCitLink(c, base) {
  const b = document.createElement("button");
  b.type = "button";
  let ach = { julgado: null };
  try { ach = jurAcharCitado(c, null, jurCitChave(base)); } catch (e) {}
  const j = ach.julgado;
  b.className = "jur-cit-link" + (j ? "" : " jur-cit-sem") + (c.permanente ? " jur-cit-perm" : "") + (base && base.onde === "cartao" ? " car-jur-link" : "");
  b.textContent = c.texto;
  b.title = j ? t("jur_cit_ir", { j: jurCitNome(j), t: jurCitTrecho(j.tese || j.resumo, 140) })
    : ach.ambiguos ? t("jur_cit_amb", { n: ach.ambiguos.length, j: c.texto })
    : t("jur_cit_sem", { j: c.texto });
  b.onclick = (ev) => {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    jurCitIr(c, base);
  };
  return b;
}

/* =====================================================================
 * O JULGADO NASCIDO DE UMA CITAÇÃO, COM TEMA E PROCESSO (v19.6.0)
 *
 * O RELATO: "o ARE está com vínculo mas o tema aparece para preencher; ao tentar vincular não consigo". Criar pelo "Tema
 * 1140" gravava o processo que a IA devolveu e perdia o tema — e o link do tema continuava "não guardado". Aqui:
 *  · a identidade do novo junta o que a citação diz, o que a vizinha diz ("Tema 1140 (RE 1320054)") e o que a IA trouxe;
 *  · depois de guardar, se a citação ainda não chega ao julgado sozinha, o trecho fica ligado a ele (nunca "não guardado"
 *    logo depois de criar).
 * ===================================================================== */
function jurCitIdentidadeDe(c, ach) {
  const a = ach || {};
  const temaDe = (x) => (x && x.classe && jurEhTemaClasse(x.classe) ? jurNumChave(x.numero) : "");
  const procDe = (x) => (x && x.classe && jurEhProcessoClasse(x.classe) ? x : null);
  const citTema = temaDe(c) || temaDe(c && c._par);
  const citProc = procDe(c) || procDe(c && c._par);
  let classe = String(a.classe || "").trim() || (citProc ? citProc.classe : String((c && c.classe) || ""));
  let numero = String(a.numero || "").trim() || (citProc ? String(citProc.numero) : jurSoDigitos(c && c.numero));
  let tema = String(a.tema || "").trim();
  if (jurEhTemaClasse(classe)) {
    const tn = jurTemaNums(numero);
    if (citProc && tn.length === 1) { tema = tn[0]; classe = citProc.classe; numero = String(citProc.numero); }
    else tema = "";
  } else if (jurEhProcessoClasse(classe) && !tema && citTema) tema = citTema;
  return { classe, numero, tema };
}
/* a citação chega ao julgado j? Se não (outro número guardado, a IA trocou o processo), liga o trecho a ele */
function jurCitGarantirLink(c, base, j) {
  if (!c || !j || !String(c.texto || "").trim()) return null;
  const ch = jurCitChave(base);
  let ach = {};
  try { ach = jurAcharCitado(Object.assign({}, c, { jurId: "" }), null, ch) || {}; } catch (e) { ach = {}; }
  if (ach.julgado && ach.julgado.id === j.id) return null;
  return jurLigarTrechoA({ trecho: c.texto, chave: ch }, j);
}
/* o catálogo oficial liga este tema a OUTRO processo? (aviso antes de juntar) — "" quando não sabe ou quando confere */
function jurCitParConflito(temaCit, procCit, tribunal) {
  try {
    if (typeof jurCatPronto !== "function" || !jurCatPronto() || typeof jurCatEquivalentes !== "function") return "";
    const eq = jurCatEquivalentes({ cc: "tema", numero: jurNumChave(temaCit.numero), tribunal: tribunal || temaCit.tribunal || "" })
      .filter((e) => e.cc !== "tema");
    if (!eq.length) return "";
    const pc = jurClasseChave(procCit.classe), pn = jurNumChave(procCit.numero);
    if (eq.some((e) => e.cc === pc && e.numero === pn)) return "";
    return eq.map((e) => (e.classe || e.cc.toUpperCase()) + " " + e.numero).join(", ");
  } catch (e) { return ""; }
}
/* JUNTAR na prévia: a citação "cit" passa a ser identidade do julgado j (o tema no campo tema, ou o processo) */
function jurCitJuntarPar(cit, j, cOrig, base) {
  if (!cit || !j) return false;
  let r = { ok: false, motivo: "sem_dados" };
  try { r = jurJuntarIdentidade(j.id, cit); } catch (e) { r = { ok: false, motivo: "gravar" }; }
  if (!r.ok) {
    const m = t("jur_cit_par_m_" + (["outro_tema", "tribunal", "ja_tem_processo", "varios_temas"].indexOf(r.motivo) >= 0 ? r.motivo : "outro"), { t: r.tema || "" });
    try { toastMsg(t("jur_cit_par_falhou", { m }), 6000); } catch (e) {}
    try { reg("JURIS", "juntar tema e processo recusado", (cit.texto || "") + " → " + jurCitNome(j) + " · " + r.motivo); } catch (e) {}
    return false;
  }
  const jj = jurDe(j.id) || r.j;
  try { reg("JURIS", "tema e processo juntados no mesmo julgado", (cit.texto || "") + " → " + jurCitNome(jj)); } catch (e) {}
  const c0 = cOrig || cit;
  let ach = { julgado: jj };
  try { ach = jurAcharCitado(Object.assign({}, c0, { jurId: c0.jurId || "" }), null, jurCitChave(base)); } catch (e) {}
  jurCitPreviewAbrir(c0, ach && ach.julgado ? ach : { julgado: jj }, base);
  try { if (base && typeof base.aoVoltar === "function") base.aoVoltar(); } catch (e) {}
  try { toastMsg(t("jur_cit_par_feito", { c: jurCitTitulo(cit), j: jurCitNome(jj) }), 6000); } catch (e) {}
  return true;
}
/* o par desta citação ("Tema 1140" ao lado de "RE 1320054"): o que ele é e se está guardado */
function jurCitParInfo(c, chave) {
  if (!c || !c._par) return null;
  let ach = { julgado: null };
  try { ach = jurAcharCitado(c._par, null, chave) || { julgado: null }; } catch (e) {}
  return { par: c._par, j: ach.julgado || null, amb: !!(ach.ambiguos && ach.ambiguos.length) };
}

let jurCitaAlvo = null;
function jurCitIr(c, base) {
  let ach = { julgado: null };
  try { ach = jurAcharCitado(c, null, jurCitChave(base)); } catch (e) {}
  jurCitPreviewAbrir(c, ach, base);
}

function jurCitPreviewAbrir(c, ach, base) {
  if (!$("dlgJurCitaPreview")) return;
  const j = ach && ach.julgado;
  jurCitaAlvo = { c, base: base || {}, j: j || null };
  $("jurCitaTit").textContent = String(c.texto || "").replace(/[\s.;,]+$/g, "");
  const corpo = $("jurCitaCorpo");
  corpo.innerHTML = "";
  const bloco = (rot, txt, cls) => {
    if (!String(txt || "").trim()) return;
    const d = document.createElement("div");
    d.className = "jur-cita-bloco" + (cls ? " " + cls : "");
    const r = document.createElement("div");
    r.className = "jur-cita-rot";
    r.textContent = rot;
    const x = document.createElement("div");
    x.className = "jur-cita-txt";
    x.textContent = txt;
    d.append(r, x);
    corpo.append(d);
  };
  if ($("jurCitaNovo")) $("jurCitaNovo").hidden = true;
  if ($("dlgJurCitaPreview").classList) $("dlgJurCitaPreview").classList.remove("criando");
  if ($("btnJurCitaGuardar")) $("btnJurCitaGuardar").hidden = true;
  if ($("btnJurCitaGaveta")) $("btnJurCitaGaveta").hidden = true;
  if ($("btnJurCitaConferi")) $("btnJurCitaConferi").hidden = !(j && j.deMemoria);
  if (j) {
    $("jurCitaMeta").textContent = [jurCitNome(j), j.orgao, j.relator, j.data].filter((x) => String(x || "").trim()).join(" · ");
    /* (v18.94.0) COMO FOI ACHADO: o texto cita o processo e o julgado está guardado como o tema (ou o contrário) —
     * dito na tela, para ninguém achar que o link abriu o julgado errado */
    /* (v18.95.0) o selo e a página oficial, à vista antes do "✓ conferi" */
    {
      const q = jurQualidade(j);
      const linha = document.createElement("div");
      linha.className = "jur-cita-bloco jur-cita-q";
      linha.append(jurQualidadeChip(q));
      const lk = jurLinkOficial(j);
      if (lk) { const a = document.createElement("a"); a.href = lk.url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.className = "jur-oficial-lnk"; a.textContent = "↗ " + lk.nome; linha.append(" ", a); }
      corpo.append(linha);
    }
    /* (v19.6.0) o vizinho citado junto ("Tema 1140" ao lado deste RE) ainda não abre este julgado: juntar num toque */
    {
      const pi = jurCitParInfo(c, jurCitChave(base));
      const compl = pi && !pi.j && !pi.amb && ((jurEhTemaClasse(pi.par.classe) && jurEhProcessoClasse(j.classe) && !jurTemaNums(j.tema).length)
        || (jurEhProcessoClasse(pi.par.classe) && jurEhTemaClasse(j.classe) && !jurIdentidadesDe(j).some((x) => x.paradigma)));
      if (compl) {
        bloco("", t("jur_cit_par_neste", { p: jurCitTitulo(pi.par), j: jurCitNome(j) }), "jur-cita-dica jur-cita-par");
        const tm = jurEhTemaClasse(pi.par.classe) ? pi.par : c, pr = jurEhTemaClasse(pi.par.classe) ? c : pi.par;
        const conf = jurCitParConflito(tm, pr, j.tribunal);
        if (conf) bloco("", t("jur_cit_par_catalogo", { c: jurCitTitulo(tm), l: conf, p: jurCitTitulo(pr) }), "jur-cita-fora");
        const bt = document.createElement("button");
        bt.type = "button";
        bt.className = "btn-min btn-min-ok";
        bt.id = "btnJurCitaJuntar";
        bt.textContent = t("jur_cit_par_juntar_neste", { p: jurCitTitulo(pi.par) });
        bt.title = t("jur_cit_par_juntar_aj", { c: jurCitTitulo(pi.par), j: jurCitNome(j) });
        bt.onclick = () => jurCitJuntarPar(pi.par, j, c, base);
        corpo.append(bt);
      }
    }
    if (ach && ach.via === "paradigma") bloco("", t("jur_cit_via_paradigma", { c: $("jurCitaTit").textContent, j: jurCitNome(j) }), "jur-cita-dica");
    else if (ach && ach.via === "catalogo") bloco("", t("jur_cit_via_catalogo", { c: $("jurCitaTit").textContent, j: jurCitNome(j) }), "jur-cita-dica");
    else if (ach && ach.via === "cita") bloco("", t("jur_cit_via_cita", { c: $("jurCitaTit").textContent, j: jurCitNome(j) }), "jur-cita-dica");
    /* (v18.35.0) a tese que a IA trouxe de memória, sem ementa: fica dito, até a pessoa conferir */
    if (j.deMemoria) bloco("", t("jur_cn_mem_aviso", { c: j.certeza ? t("jur_cn_certeza_" + j.certeza) : "?" }), "jur-cita-mem");
    /* (JM4) a tese guardada não é (só) o que vale hoje */
    if (typeof jurForaDeVigor === "function" && jurForaDeVigor(j)) bloco("", t("jur_cit_fora", { s: t("jur_sit_" + j.situacao), f: j.situacaoFonte || "—" }) + (j.teseAnterior ? " " + t("jur_sit_tese_antiga", { t: j.teseAnterior }) : ""), "jur-cita-fora");
    bloco(t("jur_cit_tese"), j.tese, "jur-cita-tese");
    bloco(t("jur_entend_rot"), j.entendimento, "jur-cita-entend");
    bloco(t("jur_cit_resumo"), j.resumo);
    /* (v19.352.0) o que a pesquisa deixou pendente fica dito até a pessoa conferir */
    if ((j.pendente || []).length) bloco(t("jur_chk_pendente"), j.pendente.join("; "), "jur-cita-mem");
    bloco(t("jur_cit_ementa"), jurCitTrecho(j.texto, 900));
    if ((j.tags || []).length) bloco(t("jur_cit_tags"), j.tags.join(" · "));
    if (!String(j.tese || j.resumo || j.texto || j.entendimento || "").trim()) bloco("", t("jur_cit_vazio"));
  } else if (ach && ach.ambiguos && ach.ambiguos.length) {
    $("jurCitaMeta").textContent = t("jur_cit_amb_meta", { n: ach.ambiguos.length });
    /* (v18.61.0) teses que começam igual (Temas 981 e 962 do STJ: "O redirecionamento da execução fiscal, quando fundado
     * na dissolução irregular…") pareciam a MESMA nos 110 primeiros caracteres. Cada opção mostra agora o trecho a partir de
     * onde as teses se separam, e o porquê de casar (é o julgado citado, ou só o menciona no texto). */
    const difDe = jurCitPontoDeDiferenca(ach.ambiguos.map((x) => String(x.tese || x.resumo || "")));
    ach.ambiguos.forEach((x, i) => {
      const bt = document.createElement("button");
      bt.type = "button";
      bt.className = "jur-cita-opcao";
      bt.id = "jurCitaOpcao_" + i;
      const tx = String(x.tese || x.resumo || "").replace(/\s+/g, " ").trim();
      const corte = difDe > 30 ? "…" + tx.slice(Math.max(0, difDe - 20)) : tx;
      const eh = jurClasseChave(x.classe) === jurClasseChave(c.classe) && jurNumChave(x.numero) === jurNumChave(c.numero);
      bt.textContent = jurCitNome(x) + " — " + jurCitTrecho(corte, 170) + " (" + t(eh ? "jur_cit_amb_eh" : "jur_cit_amb_cita") + ")";
      /* (v18.67.0) ESCOLHER LIGA: antes a escolha só abria a prévia, e o link continuava "casam 2 julgados" — perguntando de
       * novo a cada toque. Agora a escolha vira o vínculo do trecho (o mesmo do "ligar a outro julgado…"); quem errou
       * desfaz por "ligar a outro…" ou "desligar este link". */
      bt.onclick = () => {
        let ok = false;
        try { ok = !!citVinculoSalvar({ trecho: c.texto, tipo: "jur", jurId: x.id, chave: jurCitChave(base) }); } catch (e) { ok = false; }
        try { reg("JURIS", ok ? "citação ambígua: escolha guardada" : "citação ambígua: escolha (sem guardar)", (c.texto || "") + " → " + jurCitNome(x)); } catch (e) {}
        jurCitPreviewAbrir(c, { julgado: x }, base);
        if (ok) {
          try { if (base && typeof base.aoVoltar === "function") base.aoVoltar(); } catch (e) {}
          try { toastMsg(t("jur_cit_amb_guardado", { c: c.texto || "", j: jurCitNome(x) }), 6000); } catch (e) {}
        }
      };
      corpo.append(bt);
    });
  } else {
    $("jurCitaMeta").textContent = "";
    bloco("", t("jur_cit_nao_guardado", { j: $("jurCitaTit").textContent }));
    /* (v19.6.0) "Tema 1140 (RE 1320054)": o vizinho está guardado — é o mesmo precedente? juntar, em vez de criar outro */
    const pi = jurCitParInfo(c, jurCitChave(base));
    if (pi && pi.j) {
      const pj = pi.j;
      const compl = (jurEhTemaClasse(c.classe) && jurEhProcessoClasse(pj.classe) && !jurTemaNums(pj.tema).length)
        || (jurEhProcessoClasse(c.classe) && jurEhTemaClasse(pj.classe) && !jurIdentidadesDe(pj).some((x) => x.paradigma));
      if (compl) {
        bloco("", t("jur_cit_par_dica", { c: $("jurCitaTit").textContent, p: jurCitTitulo(pi.par), j: jurCitNome(pj) }), "jur-cita-dica jur-cita-par");
        const tm = jurEhTemaClasse(c.classe) ? c : pi.par, pr = jurEhTemaClasse(c.classe) ? pi.par : c;
        const conf = jurCitParConflito(tm, pr, pj.tribunal);
        if (conf) bloco("", t("jur_cit_par_catalogo", { c: jurCitTitulo(tm), l: conf, p: jurCitTitulo(pr) }), "jur-cita-fora");
        const bt = document.createElement("button");
        bt.type = "button";
        bt.className = "btn-min btn-min-ok";
        bt.id = "btnJurCitaJuntar";
        bt.textContent = t("jur_cit_par_juntar");
        bt.title = t("jur_cit_par_juntar_aj", { c: $("jurCitaTit").textContent, j: jurCitNome(pj) });
        bt.onclick = () => jurCitJuntarPar(c, pj, c, base);
        corpo.append(bt);
      }
    } else if (pi && !pi.amb) {
      bloco("", t("jur_cit_par_ambos", { c: $("jurCitaTit").textContent, p: jurCitTitulo(pi.par) }), "jur-cita-dica jur-cita-par");
    }
    /* (v18.94.0) o mesmo processo guardado em outra decisão ("REsp 123" × "AgRg no REsp 123"): não é ele, mas existe */
    if (ach && ach.parentes && ach.parentes.length) bloco("", t("jur_cit_parentes", { c: $("jurCitaTit").textContent, j: ach.parentes.map(jurCitNome).join("; ") }), "jur-cita-dica");
    const temTopico = !!(base && base.disciplina && base.topico);
    /* (v18.95.0) O TEXTO OFICIAL, SE O CATÁLOGO TEM: a pessoa lê a tese de verdade e pode guardá-la num toque */
    const ofs = typeof jurCatEntradasDe === "function" && c.classe ? jurCatEntradasDe({ cc: jurClasseChave(c.classe), numero: c.numero, tribunal: c.tribunal }) : [];
    if (ofs.length === 1 && String(ofs[0].item.tese || "").trim()) {
      const it = ofs[0].item;
      bloco(t("jur_cit_oficial_rot", { t: jurCatNome(it), d: jurDataBr(jurCat && jurCat.geradoEm) || "—" }), it.tese, "jur-cita-tese jur-cita-oficial");
      if (ofs[0].via === "paradigma") bloco("", t("jur_cit_oficial_paradigma", { c: $("jurCitaTit").textContent, t: jurCatNome(it) }), "jur-cita-dica");
      if (it.situacao && it.situacao !== "vigente") bloco("", t("jur_cit_fora", { s: t("jur_sit_" + it.situacao), f: t("jur_q_catalogo") }), "jur-cita-fora");
      if (jurCatUrl(it)) { const a = document.createElement("a"); a.href = jurCatUrl(it); a.target = "_blank"; a.rel = "noopener noreferrer"; a.className = "jur-oficial-lnk"; a.textContent = "↗ " + t("jur_q_link_oficial", { t: jurCatNome(it) }); corpo.append(a); }
      if (temTopico) {
        const bt = document.createElement("button");
        bt.type = "button";
        bt.className = "btn-min btn-min-ok";
        bt.id = "btnJurCitaGuardarOficial";
        bt.textContent = t("jur_cit_guardar_oficial");
        bt.title = t("jur_cit_guardar_oficial_aj");
        bt.onclick = () => jurCitGuardarOficial(c, it, base);
        corpo.append(bt);
      }
    } else if (ofs.length > 1) {
      bloco("", t("jur_cit_oficial_amb", { n: ofs.map((x) => jurCatNome(x.item)).join(" · ") }), "jur-cita-dica");
    }
    bloco("", t(temTopico ? "jur_cit_criar_dica" : "jur_cit_sem_topico"), "jur-cita-dica");
  }
  const temTopico = !!(base && base.disciplina && base.topico);
  $("btnJurCitaCriar").hidden = !!j || !temTopico || !!(ach && ach.ambiguos && ach.ambiguos.length);
  $("btnJurCitaAbrir").hidden = !j || !temTopico;
  /* (v18.36.0) outros julgados citados e não guardados no mesmo texto: todos de uma vez */
  if ($("btnJurCitaLote")) {
    let pend = [];
    try { if (!j && temTopico && base && typeof base.textoTodo === "function") pend = jurCitPendentes(base.textoTodo(), jurCitChave(base)); } catch (e) { pend = []; }
    jurCitaAlvo.pend = pend;
    $("btnJurCitaLote").hidden = pend.length < 2;
    $("btnJurCitaLote").textContent = t("jur_cl_btn", { n: pend.length });
  }
  /* (v18.34.0) a citação errada se desliga, ou se liga a outro julgado */
  $("btnJurCitaDesligar").hidden = false;
  $("btnJurCitaOutro").hidden = false;
  abrirModal("dlgJurCitaPreview");
  try { reg("JURIS", "prévia de julgado citado", c.texto + (j ? " · achado" : ach && ach.ambiguos ? " · dúvida" : " · não guardado")); } catch (e) {}
}

/* "usar a gaveta completa": a gaveta de sempre, já com a identidade do citado */
function jurCitCriarNaGaveta() {
  const a = jurCitaAlvo;
  if (!a || !a.base || !a.base.disciplina || !a.base.topico) return false;
  $("dlgJurCitaPreview").close();
  jurAbrir(a.base.disciplina, a.base.topico, "incluir");
  const c = a.c;
  /* (v19.6.0) o julgado que nasce de uma citação sempre abre por ela: se a identidade sozinha não chegar (a pessoa
   * guardou outro número), o trecho fica ligado ao novo */
  jurLigarAoSalvar = a.base.ligarTrecho ? { trecho: a.base.ligarTrecho, chave: jurCitChave(a.base) }
    : { trecho: c.texto, chave: jurCitChave(a.base), cit: c };
  const idc = jurCitIdentidadeDe(c, null);
  if ($("jurTribunal")) $("jurTribunal").value = c.tribunal || JUR_CASA[idc.classe] || JUR_CASA[c.classe] || "";
  if ($("jurClasse")) $("jurClasse").value = idc.classe || "";
  if ($("jurNumero")) $("jurNumero").value = jurEhTemaClasse(idc.classe) ? jurSoDigitos(idc.numero) : String(idc.numero || "").trim();
  if ($("jurTema")) $("jurTema").value = idc.tema || "";
  /* a identidade preenchida fica À VISTA (os campos moram numa parte recolhida), e o aviso diz de onde veio */
  if (typeof jurMeta === "function") jurMeta(true);
  const av = $("jurColarAviso");
  if (av) { av.hidden = false; av.className = "ed-mud"; av.textContent = t("jur_cit_criado_aviso", { j: String(c.texto || "").replace(/[\s.;,]+$/g, "") }); }
  jurVoltaPara = a.base.aoVoltar || null;
  try { reg("JURIS", "julgado citado: criar agora", c.texto); } catch (e) {}
  return true;
}

function jurCitAbrirGaveta() {
  const a = jurCitaAlvo;
  if (!a || !a.j || !a.base || !a.base.disciplina || !a.base.topico) return false;
  $("dlgJurCitaPreview").close();
  jurAbrir(a.base.disciplina, a.base.topico, "ler");
  /* (v19.22.0) ABRIR É PARA LER: a gaveta em leitura, levada até o julgado e com ele em destaque — editar é um passo
   * à parte (⋯ › editar). Antes caía direto no formulário de criar, preenchido: difícil de entender. Se o julgado não
   * está na lista deste tópico, abre a edição (tela própria), para não ficar sem ele. */
  if (!jurFocarJulgado(a.j.id)) jurEditar(a.j.id);
  jurVoltaPara = a.base.aoVoltar || null;
  return true;
}

/* =====================================================================
 * CRIAR O JULGADO DENTRO DA PRÉVIA (v18.35.0)
 *
 * Antes: prévia → gaveta → SITE DO TRIBUNAL (achar a ementa) → gaveta →
 * IA → gaveta → guardar → fechar → resumo. Agora, na própria prévia:
 * (1) copiar o pedido — já com a citação, o tribunal e o trecho do material;
 * a ementa é OPCIONAL; (2) colar a resposta — lida na hora, com semáforo;
 * conferir a tese e o resumo; Guardar. Sem ementa, o que a IA trouxe fica
 * marcado "de memória" até a pessoa conferir (✓ conferi).
 * ===================================================================== */
let jurCitaLido = null;   /* o que a resposta colada trouxe: {achado, certeza} */

function jurCitCriar() {
  const a = jurCitaAlvo;
  if (!a || !a.base || !a.base.disciplina || !a.base.topico) return false;
  jurCitaLido = null;
  $("jurCitaNovo").hidden = false;
  /* a explicação de "criar agora" já cumpriu o papel: sai de cena enquanto se cria */
  if ($("dlgJurCitaPreview").classList) $("dlgJurCitaPreview").classList.add("criando");
  $("btnJurCitaCriar").hidden = true;
  $("btnJurCitaGaveta").hidden = false;
  $("jurCitaEmenta").value = "";
  $("jurCitaResp").value = "";
  if ($("jurCitaEntend")) $("jurCitaEntend").value = "";
  $("jurCitaPedidoMsg").textContent = "";
  $("jurCitaPedidoTxt").hidden = true;
  /* (v18.97.0) a página OFICIAL quando o app a conhece (catálogo ou tribunal); a busca aberta só em último caso */
  const lkOf = typeof jurLinkOficial === "function" ? jurLinkOficial({ tribunal: a.c.tribunal, classe: a.c.classe, numero: a.c.numero }) : null;
  $("jurCitaBuscar").href = lkOf && lkOf.url ? lkOf.url : "https://www.google.com/search?q=" + encodeURIComponent(jurCitTitulo(a.c) + " " + (a.c.tribunal || "") + " enunciado tese");
  $("jurCitaBuscar").textContent = lkOf && lkOf.url ? "↗ " + lkOf.nome : t("jur_cn_buscar");
  if (typeof jurIaMontar === "function") jurIaMontar("jurCitaIa", {
    id: "jurIaCita", rotulo: "julgado citado", destino: "jurCitaResp",
    busca: () => !String(($("jurCitaEmenta") || {}).value || "").trim(),
    pedido: () => jurCitaPedido(jurCitaAlvo, String(($("jurCitaEmenta") || {}).value || "").trim()),
    depois: () => jurCitaPintarResp(),
  });
  jurCitaPintarResp();
  try { reg("JURIS", "julgado citado: criar na prévia", a.c.texto); } catch (e) {}
  return true;
}
function jurCitTitulo(c) { return String((c && c.texto) || "").replace(/[\s.;,]+$/g, ""); }

/* (v19.352.0) O TRECHO EM VOLTA DA CITAÇÃO. Selecionar "TRF4, AC 9504435076/RS" num cartão e pedir o julgado mandava à
 * IA só a própria citação: sem a frase ("é preço público, e não tributo… arts. 127 a 133 do DL 9.760"), ela não sabia
 * do que o julgado tratava e devolvia tudo vazio. Agora o pedido leva a frase do texto inteiro (o cartão, o resumo) onde
 * a citação aparece. Sem o texto inteiro, ou sem achar a citação nele, fica o que havia. */
function jurCitFraseEm(todo, trecho, folga) {
  const norm = (x) => String(x || "").replace(/\s+/g, " ").trim();
  const T = norm(todo), alvo = norm(trecho);
  if (!T || !alvo) return "";
  let i = T.indexOf(alvo);
  if (i < 0) i = T.toLowerCase().indexOf(alvo.toLowerCase());
  if (i < 0) return "";
  const f = folga || 400;
  let ini = Math.max(0, i - f), fim = Math.min(T.length, i + alvo.length + f);
  /* corta em fim de frase quando dá, para não começar nem acabar no meio de uma palavra */
  if (ini > 0) { const p = T.slice(ini, i).search(/[.;!?]\s/); ini = p >= 0 ? ini + p + 2 : T.indexOf(" ", ini) + 1 || ini; }
  if (fim < T.length) { const q = T.slice(i + alvo.length, fim).lastIndexOf(". "); fim = q >= 0 ? i + alvo.length + q + 1 : (T.lastIndexOf(" ", fim) > i ? T.lastIndexOf(" ", fim) : fim); }
  return (ini > 0 ? "… " : "") + T.slice(ini, fim).trim() + (fim < T.length ? " …" : "");
}
function jurCitContexto(c, base) {
  const proprio = String((c && (c._frase || c.texto)) || "").trim();
  /* a frase já veio da leitura automática (mais longa que a citação): é ela */
  if (c && c._frase && String(c._frase).replace(/\s+/g, " ").trim().length > String(c.texto || "").replace(/\s+/g, " ").trim().length + 20) return proprio;
  let todo = "";
  try { todo = base && typeof base.textoTodo === "function" ? base.textoTodo() : ""; } catch (e) { todo = ""; }
  return jurCitFraseEm(todo, proprio || (c && c.texto)) || proprio;
}

function jurCitaPedido(a, ementa) {
  const c = a.c;
  const vals = {
    tp: (a.base && a.base.topico) || "",
    cit: jurCitTitulo(c) + (c.tribunal && jurCitTitulo(c).indexOf(c.tribunal) < 0 ? " (" + c.tribunal + ")" : ""),
    ctx: jurCitContexto(c, a.base).slice(0, 1200),
    ementa_bloco: ementa ? t("jur_cn_ementa_bloco").replace("{ementa}", String(ementa).slice(0, 6000)) : "",
    regra_tese: t(ementa ? "jur_cn_regra_com_ementa" : "jur_cn_regra_sem_ementa"),
    par: c._par ? t("jur_cn_par_bloco", { p: jurCitTitulo(c._par) }) : "",
  };
  return t("jur_prompt_citado").replace(/\{(\w+)\}/g, (m, k) => (Object.prototype.hasOwnProperty.call(vals, k) ? vals[k] : m));
}

function jurCitaCopiarPedido() {
  const a = jurCitaAlvo;
  if (!a) return "";
  const p = jurCitaPedido(a, String($("jurCitaEmenta").value || "").trim());
  $("jurCitaPedidoTxt").value = p;
  $("jurCitaPedidoTxt").hidden = false;
  $("jurCitaPedidoMsg").textContent = t("jur_cn_copiado");
  try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(p).catch(() => {}); } catch (e) {}
  try { reg("JURIS", "pedido do julgado citado copiado", a.c.texto + (String($("jurCitaEmenta").value || "").trim() ? " · com ementa" : " · sem ementa")); } catch (e) {}
  return p;
}

/* o semáforo da resposta: vazio · é o pedido · não deu para ler · leu (com ressalvas) · leu */
function jurCitaEstado(resp, c) {
  const s = String(resp || "").trim();
  if (!s) return { est: "vazio", msg: t("jur_cn_sem_vazio") };
  if (/aparece citado assim no meu material|appears cited like this in my material/i.test(s)) return { est: "erro", msg: t("jur_cn_sem_pedido") };
  let ach = null, obj = null;
  try { ach = jurDoJson(s); obj = jurObjetoDoJson(s); } catch (e) { ach = null; }
  if (!ach) return { est: "erro", msg: t("jur_cn_sem_ilegivel") };
  const certeza = String((obj && !Array.isArray(obj) && obj.certeza_da_tese) || "").toLowerCase().replace(/é/g, "e").trim();
  const lido = { achado: ach, certeza: /^(alta|media|baixa)$/.test(certeza) ? certeza : "" };
  const outro = ach.numero && c && c.numero && jurNumChave(ach.numero) !== jurNumChave(c.numero);
  if (outro) return { est: "atencao", msg: t("jur_cn_sem_outro", { a: [ach.tribunal, ach.classe, ach.numero].filter(Boolean).join(" "), c: jurCitTitulo(c) }), lido };
  if (!ach.tese && !ach.resumo && !ach.entendimento) return { est: "atencao", msg: t("jur_cn_sem_vazia"), lido };
  if (!ach.tese && ach.entendimento) return { est: "atencao", msg: t("jur_cn_sem_so_entend"), lido };
  if (!ach.tese) return { est: "atencao", msg: t("jur_cn_sem_sem_tese"), lido };
  return { est: "ok", msg: t("jur_cn_sem_ok", { a: [ach.tribunal, ach.classe, ach.numero].filter(Boolean).join(" ") || jurCitTitulo(c) }), lido };
}

function jurCitaPintarResp() {
  const a = jurCitaAlvo;
  const e = jurCitaEstado($("jurCitaResp").value, a && a.c);
  const sem = $("jurCitaSem");
  sem.textContent = e.msg;
  sem.className = "nota jur-cita-sem " + (e.est === "ok" ? "ok" : e.est === "atencao" ? "atencao" : e.est === "erro" ? "erro" : "");
  const mudou = !jurCitaLido || !e.lido || jurCitaLido.achado !== e.lido.achado;
  jurCitaLido = e.lido || null;
  $("jurCitaLido").hidden = !jurCitaLido;
  if (jurCitaLido && mudou) {
    $("jurCitaTese").value = jurCitaLido.achado.tese || "";
    $("jurCitaResumo").value = jurCitaLido.achado.resumo || "";
    if ($("jurCitaEntend")) $("jurCitaEntend").value = jurCitaLido.achado.entendimento || "";
  }
  jurCitaPintarChecagem(jurCitaLido && jurCitaLido.achado);
  jurCitaPintarGuardar();
}
/* (v19.353.0) "A TESE VEIO DA MEMÓRIA" SÓ QUANDO HÁ TESE. Com o campo da tese vazio, o aviso contradizia a tela. Segue
 * o campo: quem escreve a tese à mão, sem ementa colada, vê o aviso sumir e voltar conforme o que está ali. */
function jurCitaPintarMem() {
  const semEmenta = !String($("jurCitaEmenta").value || "").trim();
  const temTese = !!String($("jurCitaTese").value || "").trim();
  $("jurCitaMemAviso").textContent = jurCitaLido && semEmenta && temTese
    ? t("jur_cn_mem_aviso", { c: jurCitaLido.certeza ? t("jur_cn_certeza_" + jurCitaLido.certeza) : "?" }) : "";
}
/* (v19.352.0) o que a pesquisa da IA confirmou, o que ficou pendente e os links que ela abriu: à vista antes de guardar */
function jurCitaPintarChecagem(ach) {
  const cx = $("jurCitaChecagem");
  if (!cx) return;
  cx.innerHTML = "";
  const a = ach || {};
  /* (v19.353.0) o campo que a própria resposta pôs em "pendente" aparece "a conferir", não como certo */
  const pend = new Set(jurCamposPendentes(a.pendente || []));
  const mc = (k, txt) => txt + (pend.has(k) ? " " + t("jur_chk_a_conferir") : "");
  const meta = [a.relator ? mc("relator", t("jur_chk_relator", { r: a.relator })) : "",
    a.orgao ? mc("orgao", a.orgao) : "",
    a.data ? mc("data", t("jur_chk_julgado", { d: jurDataBr(a.data) })) : "",
    a.dataPublicacao ? mc("dataPublicacao", t("jur_chk_publicado", { d: jurDataBr(a.dataPublicacao) })) : ""].filter(Boolean);
  const linha = (rot, txt, cls) => {
    if (!txt) return;
    const p = document.createElement("p");
    p.className = "nota jur-chk" + (cls ? " " + cls : "");
    const b = document.createElement("b");
    b.textContent = rot + " ";
    const sp = document.createElement("span");
    sp.textContent = txt;
    p.append(b, sp);
    cx.append(p);
  };
  linha(t("jur_chk_ident"), meta.join(" · "));
  linha(t("jur_chk_confirmado"), (a.confirmado || []).join("; "), "jur-chk-ok");
  linha(t("jur_chk_pendente"), (a.pendente || []).join("; "), "jur-chk-pend");
  if ((a.fontes || []).length) {
    const p = document.createElement("p");
    p.className = "nota jur-chk jur-chk-fontes";
    const b = document.createElement("b");
    b.textContent = t("jur_chk_fontes") + " ";
    p.append(b);
    a.fontes.forEach((u, i) => {
      const lk = document.createElement("a");
      lk.href = u; lk.target = "_blank"; lk.rel = "noopener noreferrer";
      lk.textContent = jurFonteNome(u);
      if (i) { const sep = document.createElement("span"); sep.textContent = " · "; p.append(sep); }
      p.append(lk);
    });
    cx.append(p);
  } else if (ach) {
    linha(t("jur_chk_fontes"), t("jur_chk_sem_fontes"), "jur-chk-pend");
  }
  cx.hidden = !cx.childNodes.length;
}
/* o nome do site do link, para a linha não virar um endereço comprido */
function jurFonteNome(u) {
  const m = String(u || "").match(/^https?:\/\/(?:www\.)?([^/?#]+)/i);
  return m ? m[1] : String(u || "");
}

function jurCitaPintarGuardar() {
  jurCitaPintarMem();
  const pode = !!jurCitaLido && !!(String($("jurCitaTese").value || "").trim() || String($("jurCitaResumo").value || "").trim()
    || String(($("jurCitaEntend") || {}).value || "").trim());
  $("btnJurCitaGuardar").hidden = !jurCitaLido;
  $("btnJurCitaGuardar").disabled = !pode;
}

function jurCitaGuardar() {
  const a = jurCitaAlvo;
  if (!a || !a.base || !a.base.disciplina || !a.base.topico || !jurCitaLido) return null;
  const ach = jurCitaLido.achado;
  const c = a.c;
  const tese = String($("jurCitaTese").value || "").trim();
  const resumo = String($("jurCitaResumo").value || "").trim();
  const entendimento = String(($("jurCitaEntend") || {}).value || "").trim();
  if (!tese && !resumo && !entendimento) return null;
  const ementa = String($("jurCitaEmenta").value || "").trim();
  /* (v19.6.0) A IA DEVOLVEU O PROCESSO E A CITAÇÃO ERA O TEMA (ou o contrário): o julgado guarda os dois */
  const idc = jurCitIdentidadeDe(c, ach);
  const dados = {
    tribunal: ach.tribunal || c.tribunal || JUR_CASA[idc.classe] || JUR_CASA[c.classe] || "",
    classe: idc.classe,
    numero: idc.numero,
    tema: idc.tema,
    tese, resumo, texto: ach.texto || ementa,
    data: ach.data || "", orgao: ach.orgao || "", relator: ach.relator || "",
    fonte: ach.fonte || "", precedentes: ach.precedentes || "", categoria: ach.categoria || "",
    tags: (ach.tags || []).slice(),
  };
  /* (v19.352.0) a checagem que veio na resposta: só entra o que veio (julgado antigo não ganha campos vazios) */
  if (entendimento) dados.entendimento = entendimento;
  if (ach.dataPublicacao) dados.dataPublicacao = ach.dataPublicacao;
  if ((ach.fontes || []).length) dados.fontes = ach.fontes.slice();
  if ((ach.confirmado || []).length) dados.confirmado = ach.confirmado.slice();
  if ((ach.pendente || []).length) dados.pendente = ach.pendente.slice();
  if (!ementa) {
    /* (v19.353.0) "de memória" é sobre a TESE: sem tese, não há o que conferir nela (e o aviso contradiria a ficha) */
    if (tese) dados.deMemoria = true;
    dados.certeza = jurCitaLido.certeza || "";
    dados.aConferir = ["data", "dataPublicacao", "orgao", "relator", "fonte", "precedentes"].filter((k) => String(dados[k] || "").trim());
  }
  /* (v19.353.0) o que a própria resposta disse não ter confirmado fica "a conferir", com ementa ou sem */
  jurCamposPendentes(ach.pendente || []).filter((k) => String(dados[k] || "").trim()).forEach((k) => {
    dados.aConferir = dados.aConferir || [];
    if (dados.aConferir.indexOf(k) < 0) dados.aConferir.push(k);
  });
  /* (v19.353.0) OS ASSUNTOS LIMPOS: em minúsculas ("ctN" vinha assim) e sem repetir o nome do tópico, que o julgado já
   * tem por estar nele ("assuntos gerais" no tópico "(assuntos gerais)") */
  const tpK = jurChaveComparavel(String(a.base.topico || "").replace(/[()[\]]/g, " "));
  dados.tags = dados.tags.map((x) => String(x).toLocaleLowerCase("pt-BR").replace(/\s+/g, " ").trim())
    .filter((x, i, L) => x && L.indexOf(x) === i && jurChaveComparavel(x.replace(/[()[\]]/g, " ")) !== tpK);
  /* (v18.52.0) já existe igual ou parecido? */
  const par = typeof jurParecidos === "function" ? jurParecidos(dados) : [];
  if (par.length) {
    return jurConfirmarParecidos(dados, par, jurCitChave(a.base)).then((r) => {
      if (r.acao === "usar") return jurCitaUsarExistente(r.id, (par.filter((p) => p.j.id === r.id)[0] || {}).motivo);
      if (r.acao === "criar") return jurCitaGuardarFim(dados);
      return null;
    });
  }
  return jurCitaGuardarFim(dados);
}

function jurCitaUsarExistente(id, motivo) {
  const a = jurCitaAlvo;
  const j = jurDe(id);
  if (!a || !a.base || !j) return null;
  jurLigar(j.id, jurCitChave(a.base), a.base.disciplina, a.base.topico);
  /* (v19.6.0) É O MESMO PRECEDENTE (mesma identidade): a citação que faltava — o tema, ou o processo — entra no julgado,
   * e passa a abri-lo em todo o material, não só neste trecho. Parecido só pela tese não junta: só liga o trecho. */
  if (!a.base.ligarTrecho && (motivo === "mesmo" || motivo === "numero")) {
    try { jurJuntarIdentidade(j.id, a.c); } catch (e) {}
    if (a.c._par) try { jurJuntarIdentidade(j.id, a.c._par); } catch (e) {}
  }
  if (a.base.ligarTrecho) jurLigarTrechoA({ trecho: a.base.ligarTrecho, chave: jurCitChave(a.base) }, j);
  else jurCitGarantirLink(a.c, a.base, jurDe(j.id));
  try { reg("JURIS", "julgado já guardado reaproveitado pela citação", jurCitNome(j)); } catch (e) {}
  jurCitaLido = null;
  jurCitPreviewAbrir(a.c, { julgado: jurDe(j.id) }, a.base);
  try { if (typeof a.base.aoVoltar === "function") a.base.aoVoltar(); } catch (e) {}
  return j;
}

function jurCitaGuardarFim(dados) {
  const a = jurCitaAlvo;
  if (!a || !a.base) return null;
  const c = a.c;
  const j = jurGravar(dados);
  if (!j) { $("jurCitaSem").textContent = t("qs_vinc_erro_gravar"); return null; }
  jurLigar(j.id, jurCitChave(a.base), a.base.disciplina, a.base.topico);
  if (a.base.ligarTrecho) jurLigarTrechoA({ trecho: a.base.ligarTrecho, chave: jurCitChave(a.base) }, j);
  else jurCitGarantirLink(c, a.base, j);
  try { reg("JURIS", "julgado criado pela citação", jurCitNome(j) + (dados.deMemoria ? " · de memória (" + (dados.certeza || "?") + ")" : " · com ementa")); } catch (e) {}
  jurCitaLido = null;
  /* a prévia passa a mostrar o julgado; quem está atrás repinta (o link acha o julgado) */
  jurCitPreviewAbrir(c, { julgado: jurDe(j.id) }, a.base);
  try { if (typeof a.base.aoVoltar === "function") a.base.aoVoltar(); } catch (e) {}
  return j;
}

function jurCitaConferi() {
  const a = jurCitaAlvo;
  if (!a || !a.j) return false;
  jurGravar({ id: a.j.id, deMemoria: false });
  try { reg("JURIS", "tese de memória conferida", jurCitNome(a.j)); } catch (e) {}
  jurCitPreviewAbrir(a.c, { julgado: jurDe(a.j.id) }, a.base);
  return true;
}

/* =====================================================================
 * TODOS OS JULGADOS CITADOS DE UMA VEZ (v18.36.0)
 *
 * Três súmulas citadas e não guardadas eram três voltas inteiras. Agora um
 * pedido só, com a lista e o trecho de cada uma; a resposta {"julgados":[…]}
 * cai no painel de várias fichas da gaveta (conferir e guardar todas). O que
 * vier sem ementa fica "de memória", como no criar um por um.
 * ===================================================================== */
let jurLoteDeCitacoes = false;
let jurCitLoteUltimo = "";

/* as citações de julgado deste texto que AINDA não têm julgado guardado (sem repetir; sem os desligados) */
function jurCitPendentes(txt, chave) {
  let cs = [];
  try { cs = citJuntarJulgados(String(txt || ""), [], chave); } catch (e) { cs = []; }
  const vistos = {};
  return cs.filter((c) => {
    if (!c._jur || c.jurId) return false;
    let ach = { julgado: null };
    try { ach = jurAcharCitado(c, null, chave); } catch (e) {}
    if (ach.julgado || (ach.ambiguos && ach.ambiguos.length)) return false;
    const pi = jurCitParInfo(c, chave);
    if (pi && pi.j) return false;
    const k = [c.tribunal, jurClasseChave(c.classe), jurNumChave(c.numero)].join("|");
    if (vistos[k]) return false;
    vistos[k] = true;
    if (pi) vistos[[pi.par.tribunal || c.tribunal, jurClasseChave(pi.par.classe), jurNumChave(pi.par.numero)].join("|")] = true;
    return true;
  });
}

function jurCitLotePedido(pend, base) {
  const lista = pend.map((c, i) => (i + 1) + ". " + jurCitTitulo(c) + (c._par ? " = " + jurCitTitulo(c._par) : "") + (c.tribunal && jurCitTitulo(c).indexOf(c.tribunal) < 0 ? " (" + c.tribunal + ")" : "")
    + " — " + t("jur_cl_trecho") + ": \"" + String(c._frase || c.texto || "").replace(/\s+/g, " ").trim().slice(0, 500) + "\"").join("\n");
  return t("jur_prompt_citados_lote").replace(/\{(\w+)\}/g, (m, k) => ({ tp: (base && base.topico) || "", lista, n: String(pend.length) }[k] !== undefined
    ? { tp: (base && base.topico) || "", lista, n: String(pend.length) }[k] : m));
}

/* começa: copia o pedido e abre a gaveta pronta para receber a resposta (o painel de fichas) */
function jurCitLoteIniciar(pend, base) {
  const b = base || {};
  if (!pend || !pend.length || !b.disciplina || !b.topico) return false;
  if (pend.length === 1) {
    /* um só: o caminho da prévia (L2) é mais curto */
    jurCitPreviewAbrir(pend[0], { julgado: null }, b);
    jurCitCriar();
    return true;
  }
  const p = jurCitLotePedido(pend, b);
  jurCitLoteUltimo = p;
  if ($("dlgJurCitaPreview") && $("dlgJurCitaPreview").open) $("dlgJurCitaPreview").close();
  jurAbrir(b.disciplina, b.topico, "incluir");
  /* a régua da conferência: as citações (a identidade vem delas); é o que volta à caixa depois de ler a resposta */
  jurUltimoTextoPedido = pend.map((c) => jurCitTitulo(c)).join("\n");
  jurLoteDeCitacoes = true;
  const av = $("jurColarAviso");
  if (av) { av.hidden = false; av.className = "ed-mud"; av.textContent = t("jur_cl_aviso", { n: pend.length, l: pend.map(jurCitTitulo).join(", ") }); }
  jurVoltaPara = b.aoVoltar || null;
  /* o pedido fica À VISTA (copiar à mão), e o aviso muda se a cópia automática não der */
  if ($("jurClPedidoTxt")) { $("jurClPedidoTxt").value = p; $("jurClPedidoTxt").hidden = false; }
  const falhou = () => { if (av) av.textContent = t("jur_cl_aviso_manual", { n: pend.length }); };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(p).catch(falhou);
    else falhou();
  } catch (e) { falhou(); }
  try { reg("JURIS", "pedido dos julgados citados copiado", pend.length + " · " + pend.map(jurCitTitulo).join(" | ")); } catch (e) {}
  return true;
}

/* ---------- (v18.34.0) DESLIGAR E LIGAR A OUTRO ---------- */
function jurCitDesligar() {
  const a = jurCitaAlvo;
  if (!a || !a.c) return false;
  const r = citVinculoSalvar({ trecho: a.c.texto, tipo: "jur", nenhum: true, chave: jurCitChave(a.base) });
  if ($("dlgJurCitaPreview").open) $("dlgJurCitaPreview").close();
  try { reg("JURIS", "link de julgado desligado", a.c.texto); } catch (e) {}
  try { if (a.base && typeof a.base.aoVoltar === "function") a.base.aoVoltar(); } catch (e) {}
  return !!r;
}
function jurCitOutro() {
  const a = jurCitaAlvo;
  if (!a || !a.c) return false;
  if ($("dlgJurCitaPreview").open) $("dlgJurCitaPreview").close();
  jurEscAbrir(a.c.texto, a.base);
  return true;
}

/* LIGAR UM TRECHO A UM JULGADO GUARDADO, À MÃO: a lista (os do tópico primeiro),
 * a busca e a prévia do escolhido, antes de ligar. O vínculo vale neste tópico. */
let jurEscCtx = null;
function jurEscAbrir(trecho, base) {
  if (!$("dlgJurEscolher")) return;
  jurEscCtx = { trecho: String(trecho || "").trim(), base: base || {}, sel: "" };
  $("jurEscTrecho").textContent = t("jur_esc_trecho", { t: jurEscCtx.trecho });
  $("jurEscBusca").value = "";
  $("jurEscAviso").textContent = "";
  jurEscPintar();
  abrirModal("dlgJurEscolher");
}
function jurEscPintar() {
  const c = jurEscCtx;
  if (!c) return;
  const ch = jurCitChave(c.base);
  const k = ch ? jurChaveComparavel(ch) : "";
  const doT = (j) => !!k && (j.topicos || []).some((x) => jurChaveComparavel(x) === k);
  const q = jurSemAcento(String($("jurEscBusca").value || "")).toLowerCase().trim();
  let L = jurLista();
  if (q) L = L.filter((j) => jurSemAcento([j.tribunal, j.classe, j.numero, j.tema ? "tema " + j.tema : "", j.tese, j.resumo, (j.tags || []).join(" ")].join(" ")).toLowerCase().indexOf(q) >= 0);
  L = L.filter(doT).concat(L.filter((j) => !doT(j))).slice(0, 40);
  const cx = $("jurEscLista");
  cx.innerHTML = "";
  if (!L.length) {
    const p = document.createElement("p");
    p.className = "nota";
    p.textContent = q ? t("jur_esc_nada", { q: $("jurEscBusca").value }) : t("jur_esc_vazio");
    cx.append(p);
  }
  L.forEach((j, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "jur-cita-opcao" + (c.sel === j.id ? " sel" : "");
    b.id = "jurEscOpcao_" + i;
    b.setAttribute("aria-pressed", c.sel === j.id ? "true" : "false");
    b.textContent = jurCitNome(j) + (doT(j) ? " ★" : "") + " — " + jurCitTrecho(j.tese || j.resumo, 100);
    b.onclick = () => { c.sel = j.id; jurEscPintar(); };
    cx.append(b);
  });
  const pv = $("jurEscPrev");
  pv.innerHTML = "";
  const j = c.sel ? jurDe(c.sel) : null;
  pv.hidden = !j;
  if (j) {
    const h = document.createElement("div");
    h.className = "jur-cita-rot";
    h.textContent = jurCitNome(j);
    const x = document.createElement("div");
    x.className = "jur-cita-txt";
    x.textContent = String(j.tese || j.resumo || "").trim() || t("jur_cit_vazio");
    pv.append(h, x);
  }
}
/* (v18.52.0) NÃO ACHOU NA LISTA? Cria aqui: a mesma criação da prévia (pedido à IA, colar, guardar), e o trecho
 * já fica ligado ao julgado novo. A identidade vem da citação no trecho, quando há uma. */
function jurEscCriar() {
  const c0 = jurEscCtx;
  if (!c0) return false;
  const base = Object.assign({}, c0.base, { ligarTrecho: c0.trecho });
  if (!base.disciplina || !base.topico) { $("jurEscAviso").textContent = t("jur_cit_sem_topico"); return false; }
  let cit = null;
  try { cit = (typeof jurCitacoesNoTexto === "function" && jurCitacoesNoTexto(c0.trecho)[0]) || null; } catch (e) { cit = null; }
  /* (v19.352.0) a frase do texto inteiro (o cartão, o resumo) em volta do trecho, não só o trecho selecionado */
  let frase = "";
  try { frase = jurCitFraseEm(typeof base.textoTodo === "function" ? base.textoTodo() : "", c0.trecho); } catch (e) { frase = ""; }
  if (!frase || frase.replace(/\s+/g, " ").length <= c0.trecho.replace(/\s+/g, " ").length) frase = c0.trecho;
  if (cit) cit = Object.assign({}, cit, { texto: cit.texto, _jur: true, _frase: frase });
  else {
    let idp = {};
    try { idp = (typeof jurIdentificarProcesso === "function" && jurIdentificarProcesso(c0.trecho)) || {}; } catch (e) { idp = {}; }
    cit = { texto: c0.trecho, tribunal: idp.tribunal || "", classe: idp.classe || "", numero: idp.numero || "", _jur: true, _frase: frase };
  }
  $("dlgJurEscolher").close();
  jurCitPreviewAbrir(cit, { julgado: null }, base);
  jurCitCriar();
  try { reg("JURIS", "ligar a outro: criar um julgado novo para o trecho", c0.trecho); } catch (e) {}
  return true;
}
function jurEscLigar() {
  const c = jurEscCtx;
  if (!c) return false;
  if (!c.sel || !jurDe(c.sel)) { $("jurEscAviso").textContent = t("jur_esc_sem"); return false; }
  const r = citVinculoSalvar({ trecho: c.trecho, tipo: "jur", jurId: c.sel, chave: jurCitChave(c.base) });
  if (!r) { $("jurEscAviso").textContent = t("qs_vinc_erro_gravar"); return false; }
  $("dlgJurEscolher").close();
  try { reg("JURIS", "trecho ligado a um julgado à mão", c.trecho + " → " + jurCitNome(jurDe(c.sel))); } catch (e) {}
  try { if (c.base && typeof c.base.aoVoltar === "function") c.base.aoVoltar(); } catch (e) {}
  /* (v18.53.0) a confirmação que confere a tela, como a do vínculo de lei */
  const jj = jurDe(c.sel);
  try { if (typeof citConfirmarNaTela === "function") citConfirmarNaTela(c.trecho, t("jur_esc_criado_feito", { tr: jurCitTrecho(c.trecho, 60), j: jurCitNome(jj) || jurTitulo(jj) })); } catch (e) {}
  return true;
}

/* os julgados citados (e os ligados/desligados à mão), juntados às citações de lei:
 * o que a pessoa FIXOU vence o automático do outro tipo; no resto, vence a lei */
function citJuntarJulgados(txt, cits, chave) {
  let jcs = [];
  try { if (typeof jurTemCitacao === "function" && jurTemCitacao(txt)) jcs = jurCitacoesNoTexto(txt); } catch (e) { jcs = []; }
  try { if (typeof citVinculosAplicarJur === "function") jcs = citVinculosAplicarJur(txt, jcs, chave); } catch (e) {}
  try { if (typeof jurParesTemaProcesso === "function") jurParesTemaProcesso(txt, jcs); } catch (e) {}
  jcs = jcs.map((j) => Object.assign(j, { _jur: true,
    _frase: String(txt || "").slice(Math.max(0, j.ini - 240), Math.min(String(txt || "").length, j.fim + 240)).trim() }));
  const sobre = (a, b) => a.ini < b.fim && b.ini < a.fim;
  const leis = (cits || []).filter((c) => c.permanente || !jcs.some((j) => j.permanente && sobre(c, j)));
  const juls = jcs.filter((j) => !leis.some((c) => sobre(c, j)));
  return leis.concat(juls).sort((a, b) => a.ini - b.ini);
}

if (typeof document !== "undefined" && $("dlgJurCitaPreview")) {
  $("btnJurCitaCriar").onclick = () => jurCitCriar();
  if ($("btnJurCitaGaveta")) $("btnJurCitaGaveta").onclick = () => jurCitCriarNaGaveta();
  if ($("btnJurCitaLote")) $("btnJurCitaLote").onclick = () => { const a = jurCitaAlvo; if (a && a.pend) jurCitLoteIniciar(a.pend, a.base); };
  if ($("btnJurCitaGuardar")) $("btnJurCitaGuardar").onclick = () => jurCitaGuardar();
  if ($("btnJurCitaConferi")) $("btnJurCitaConferi").onclick = () => jurCitaConferi();
  if ($("btnJurCitaPedido")) $("btnJurCitaPedido").onclick = () => jurCitaCopiarPedido();
  if ($("jurCitaResp")) $("jurCitaResp").oninput = () => jurCitaPintarResp();
  if ($("jurCitaEmenta")) $("jurCitaEmenta").oninput = () => jurCitaPintarResp();
  if ($("jurCitaTese")) $("jurCitaTese").oninput = () => jurCitaPintarGuardar();
  if ($("jurCitaResumo")) $("jurCitaResumo").oninput = () => jurCitaPintarGuardar();
  if ($("jurCitaEntend")) $("jurCitaEntend").oninput = () => jurCitaPintarGuardar();
  $("btnJurCitaAbrir").onclick = () => jurCitAbrirGaveta();
  $("btnJurCitaFechar").onclick = () => $("dlgJurCitaPreview").close();
  if ($("btnJurCitaDesligar")) $("btnJurCitaDesligar").onclick = () => jurCitDesligar();
  if ($("btnJurCitaOutro")) $("btnJurCitaOutro").onclick = () => jurCitOutro();
  if ($("btnJurEscOk")) $("btnJurEscOk").onclick = () => jurEscLigar();
  if ($("btnJurEscCriar")) $("btnJurEscCriar").onclick = () => jurEscCriar();
  if ($("btnJurParCriar")) $("btnJurParCriar").onclick = () => _uiFechar(true);
  if ($("btnJurParVoltar")) $("btnJurParVoltar").onclick = () => _uiFechar(false);
  if ($("btnJurParX")) $("btnJurParX").onclick = () => _uiFechar(false);
  if ($("dlgJurParecido") && $("dlgJurParecido").addEventListener) $("dlgJurParecido").addEventListener("cancel", () => _uiFechar(false));
  if ($("btnJurEscCancelar")) $("btnJurEscCancelar").onclick = () => $("dlgJurEscolher").close();
  if ($("btnJurEscX")) $("btnJurEscX").onclick = () => $("dlgJurEscolher").close();
  if ($("jurEscBusca")) $("jurEscBusca").oninput = () => jurEscPintar();
}

function jurDaSelecao() {
  if (typeof matLembrarSelecao === "function") matLembrarSelecao("matLeitura");
  /* O TÓPICO É O QUE ESTÁ ABERTO NO EDITOR, e a seleção é a que o
   * material acabou de guardar. Os dois já existem — reimplementá-los
   * aqui criaria uma segunda leitura da mesma coisa, que é como as
   * divergências nascem. */
  const trecho = (typeof matSelGuardadaAtual === "function")
    ? matSelGuardadaAtual() : "";
  const alvo = (typeof matAtualAtual === "function") ? matAtualAtual() : null;
  if (!alvo || !alvo.disciplina) { uiAlert(t("jur_sem_topico")); return; }
  jurAbrir(alvo.disciplina, alvo.topico || alvo.nome, "incluir");
  if (trecho && $("jurTese")) {
    $("jurTese").value = trecho;
    const av = $("jurColarAviso");
    if (av) {
      av.hidden = false;
      av.className = "ed-mud";
      av.textContent = t("jur_da_selecao", { n: trecho.length });
    }
  }
}

/* =====================================================================
 * VÁRIOS JULGADOS DE UMA VEZ (J3/J4)
 *
 * O CASO REAL: um resumo colado dizia "Resumo do Entendimento do STF (ADPF 499 e ADI 5835)" — dois julgados num texto só.
 * A tela só sabia guardar UM por vez, e o que a IA devolvesse sobre os dois virava uma ficha misturada.
 *
 * AGORA há um marcador "Separar julgados se houver mais de um", ligado por padrão. Ligado, o pedido manda a IA separar
 * (um objeto por julgado, cada um com o trecho do texto que lhe pertence); a resposta com 2+ julgados abre um PAINEL com
 * uma ficha por julgado, onde se confere, se edita e se marca o que guardar — e um botão guarda todas de uma vez.
 *
 * E O SEMÁFORO diz, em cima da caixa, em que pé está a colagem (vazia, pedido colado por engano, JSON que não abre,
 * texto com vários julgados, resposta lida) — o mesmo desenho do "Novo edital": o erro é dito ANTES de custar um clique.
 * ===================================================================== */
let jurLoteFichas = null;     /* null = nenhum lote aberto */
let jurLoteCandidatos = [];   /* JM5: os tópicos para onde cada julgado do lote pode ir */

function jurSepararAtivo() {
  const c = $("chkJurSeparar");
  return c ? !!c.checked : true;
}

function jurLoteAtivo() { return !!(jurLoteFichas && jurLoteFichas.length); }

function jurLoteMarcados() { return (jurLoteFichas || []).filter((f) => f.marcado); }

function jurLoteLimpar() {
  jurLoteFichas = null;
  jurLoteCandidatos = [];
  if ($("jurLote")) $("jurLote").hidden = true;
  if ($("jurLoteCards")) $("jurLoteCards").innerHTML = "";
  if ($("btnJurMeta")) $("btnJurMeta").hidden = false;
}

/* o semáforo da colagem: { nivel: vazio | ok | aviso | erro, msg } */
function jurEstadoColagem() {
  if (jurLoteAtivo()) return { nivel: "ok", msg: t("jur_sem_lote", { n: jurLoteFichas.length }) };
  const bruto = String(($("jurColar") || {}).value || "").trim();
  if (!bruto) return { nivel: "vazio", msg: t("jur_sem_vazia") };
  if (typeof jurEhPedido === "function" && jurEhPedido(bruto)) return { nivel: "erro", msg: t("jur_sem_pedido"), pedido: true };
  if (/^\s*(```|\{|\[)/.test(bruto)) {
    const lote = typeof jurDoJsonLote === "function" ? jurDoJsonLote(bruto) : null;
    if (lote) return { nivel: "ok", msg: t("jur_sem_resposta", { n: lote.length }) };
    if (typeof jurJsonDoTexto === "function" && jurJsonDoTexto(bruto)) return { nivel: "erro", msg: t("jur_sem_json_outro") };
    const d = typeof jurDiagnosticoJson === "function" ? jurDiagnosticoJson(bruto) : null;
    let msg = t("jur_completar_nada");
    if (d && d.motivo === "sem_fechamento") msg = t("jur_completar_erro_truncado");
    else if (d && d.motivo === "sintaxe") {
      msg = t(d.causa === "aspas" ? "jur_completar_erro_aspas" : "jur_completar_erro_sintaxe", { l: d.linha, trecho: d.trecho });
    }
    return { nivel: "erro", msg };
  }
  const procs = typeof jurProcessosNoTexto === "function" ? jurProcessosNoTexto(bruto) : [];
  if (procs.length >= 2) {
    return { nivel: jurSepararAtivo() ? "ok" : "aviso", msg: t(jurSepararAtivo() ? "jur_sem_varios" : "jur_sem_varios_off", { n: procs.length, q: procs.map((p) => p.rotulo).join(", ") }) };
  }
  if (bruto.length < JUR_TEXTO_MINIMO) return { nivel: "aviso", msg: t("jur_sem_curto", { n: bruto.length }) };
  return { nivel: "ok", msg: t("jur_sem_ementa") };
}

function jurPintarSemaforo() {
  const el = $("jurSem");
  if (!el) return;
  const e = jurEstadoColagem();
  el.className = "jur-sem sem-" + e.nivel;
  el.textContent = ({ vazio: "○ ", ok: "✓ ", aviso: "⚠ ", erro: "⛔ " }[e.nivel] || "") + e.msg;
  if (el.setAttribute) el.setAttribute("data-nivel", e.nivel);
  return e;
}

/* a ficha de um julgado achado: o que a IA trouxe, conferido no texto enviado, e se o app já o tem */
function jurLoteFicha(a, todos) {
  const f = { tribunal: a.tribunal || "", classe: a.classe || "", numero: a.numero || "", data: a.data || "", orgao: a.orgao || "",
    fonte: a.fonte || "", precedentes: a.precedentes || "", tese: a.tese || "", resumo: a.resumo || "", texto: a.texto || "",
    tags: (a.tags || []).slice(), categoria: a.categoria || "", ident: a.identificacao || "", certeza: a.certeza || "",
    compartilhado: !!a.compartilhado, semConteudo: !!a.semConteudo, conferir: {}, jaExiste: null, marcado: true };
  /* o que a IA lembrou entra onde o texto não trouxe, e tudo é conferido no texto que foi enviado (a mesma régua de jurColar) */
  const mem = a.deMemoria || {};
  Object.keys(JUR_CAMPOS_FORM).forEach((k) => { if (!f[k] && mem[k]) f[k] = mem[k]; });
  if (!f.classe && !f.numero && f.ident && typeof jurIdentificarProcesso === "function") {
    const idp = jurIdentificarProcesso(f.ident);
    ["tribunal", "classe", "numero"].forEach((k) => { if (!f[k] && idp[k]) f[k] = idp[k]; });
  }
  const vals = {};
  Object.keys(JUR_CAMPOS_FORM).forEach((k) => { if (f[k] && !(k === "tribunal" && a.tribunalDeduzido)) vals[k] = f[k]; });
  const base = [jurUltimoTextoPedido, a.texto].filter(Boolean).join("\n");
  jurVerificarNoTexto(vals, base).aConferir.forEach((k) => { f.conferir[k] = f[k]; });
  const iguais = jurIguaisA(f, todos);
  f.jaExiste = iguais.length ? iguais[0] : null;
  /* (v18.52.0) não é o mesmo processo, mas parece: a ficha mostra qual, com a tese, para a pessoa decidir */
  f.parecido = null;
  if (!f.jaExiste && typeof jurParecidos === "function") f.parecido = jurParecidos(f, todos, { max: 1 })[0] || null;
  f.marcado = !f.jaExiste && !f.semConteudo && !(f.parecido && f.parecido.motivo !== "tese");
  return f;
}

function jurLoteMostrar(achados) {
  const todos = typeof jurLista === "function" ? jurLista() : [];
  jurLoteFichas = achados.map((a) => jurLoteFicha(a, todos));
  /* JM5: o destino de cada um. Os CITADOS num resumo ficam no tópico do resumo; os de um informativo vão para o tópico
   * do edital que mais combina com o assunto deles (sugestão — a pessoa confere e troca na ficha) */
  const atual = jurTopicoAtual ? { chave: jurTopicoAtual.chave, disciplina: jurTopicoAtual.disciplina, topico: jurTopicoAtual.nome } : null;
  jurLoteCandidatos = atual && !jurLoteDeCitacoes ? jurCandidatosDestino(jurTopicoAtual) : (atual ? [atual] : []);
  jurLoteFichas.forEach((f) => {
    const s = atual && !jurLoteDeCitacoes ? jurSugerirTopico(f, jurLoteCandidatos, atual.chave) : null;
    f.destino = s ? { chave: s.chave, disciplina: s.disciplina, topico: s.topico } : atual;
    f.sugerido = !!s;
  });
  /* o JSON sai da caixa (é transporte, não ementa); o texto que foi enviado volta, para quem quiser pedir de novo */
  if ($("jurColar")) $("jurColar").value = jurUltimoTextoPedido || "";
  jurPilulaLimpar();
  jurConteudoVisivel(false);
  jurMeta(false);
  if ($("jurConteudo")) $("jurConteudo").hidden = true;
  if ($("btnJurMeta")) $("btnJurMeta").hidden = true;
  if ($("btnJurAMao")) $("btnJurAMao").hidden = true;
  jurLotePintar();
  reg("JURIS", "lote de julgados separado pela IA", jurLoteFichas.map(jurTitulo).join(" | "));
  jurPintarPrincipal();
  jurBotaoSalvar();
}

function jurLotePintar() {
  const cx = $("jurLote");
  if (!cx) return;
  cx.hidden = !jurLoteAtivo();
  if (!jurLoteAtivo()) return;
  if ($("jurLoteTit")) $("jurLoteTit").textContent = t("jur_lote_tit", { n: jurLoteFichas.length });
  const box = $("jurLoteCards");
  box.innerHTML = "";
  jurLoteFichas.forEach((f, idx) => {
    const card = document.createElement("div");
    card.className = "jur-lote-card" + (f.marcado ? "" : " desmarcado");
    const cab = document.createElement("label");
    cab.className = "jur-lote-cab";
    const ck = document.createElement("input");
    ck.type = "checkbox"; ck.checked = f.marcado;
    ck.onchange = () => { f.marcado = ck.checked; card.className = "jur-lote-card" + (f.marcado ? "" : " desmarcado"); jurBotaoSalvar(); };
    const nome = document.createElement("strong");
    nome.className = "jur-lote-nome";
    nome.textContent = jurTitulo(f) || t("jur_sem_titulo");
    cab.append(ck, nome);
    /* (v18.36.0) lote dos julgados CITADOS: quão certa está a tese que veio de memória */
    if (jurLoteDeCitacoes && !String(f.texto || "").trim()) {
      const tm = document.createElement("span");
      tm.className = "jur-lote-tag mem" + (f.certeza === "baixa" || !String(f.tese || "").trim() ? " baixa" : "");
      tm.textContent = t("jur_lote_mem", { c: f.certeza ? t("jur_cn_certeza_" + f.certeza) : "?" });
      tm.title = t("jur_mem_selo_aj", { c: f.certeza ? t("jur_cn_certeza_" + f.certeza) : "?" });
      cab.append(tm);
    }
    if (f.sugerido) {
      const tg = document.createElement("span");
      tg.className = "jur-lote-tag sugerido";
      tg.textContent = t("jur_lote_sugerido", { tp: f.destino.topico });
      tg.title = t("jur_lote_sugerido_aj");
      cab.append(tg);
    }
    if (f.jaExiste) {
      const tg = document.createElement("span");
      tg.className = "jur-lote-tag ja";
      tg.textContent = t("jur_lote_ja");
      tg.title = t("jur_lote_ja_aj", { q: jurTitulo(f.jaExiste) });
      cab.append(tg);
    }
    if (f.parecido) {
      const tg = document.createElement("span");
      tg.className = "jur-lote-tag ja";
      tg.textContent = t("jur_lote_parecido", { m: t("jur_par_" + f.parecido.motivo, { p: f.parecido.pct }) });
      cab.append(tg);
    }
    if (Object.keys(f.conferir).length) {
      const tg = document.createElement("span");
      tg.className = "jur-lote-tag conferir";
      tg.textContent = t("jur_lote_conferir");
      tg.title = t("jur_pilula_memoria", { q: Object.keys(f.conferir).map(jurNomeCampo).join(", ") });
      cab.append(tg);
    }
    card.append(cab);
    if (f.parecido) {
      const pv = document.createElement("div");
      pv.className = "nota jur-lote-parecido";
      pv.id = "jurLoteParecido_" + idx;
      pv.textContent = t("jur_lote_parecido_txt", { n: jurCitNome(f.parecido.j) || jurTitulo(f.parecido.j), t: jurCitTrecho(f.parecido.j.tese || f.parecido.j.resumo, 220) });
      card.append(pv);
    }
    /* identidade: o que mais se corrige */
    const id = document.createElement("div");
    id.className = "jur-lote-ident";
    [["tribunal", "jur_c_tribunal", "text"], ["classe", "jur_c_classe", "text"], ["numero", "jur_c_numero", "text"], ["data", "jur_c_data", "date"]].forEach(([k, rot, tipo]) => {
      const lab = document.createElement("label");
      const sp = document.createElement("span"); sp.textContent = t(rot);
      const inp = document.createElement("input");
      inp.type = tipo; inp.value = f[k] || "";
      inp.oninput = () => { f[k] = inp.value.trim(); nome.textContent = jurTitulo(f) || t("jur_sem_titulo"); };
      lab.append(sp, inp);
      id.append(lab);
    });
    card.append(id);
    /* JM5: para onde vai — o tópico aberto, ou o que o app sugeriu pelo assunto; dá para trocar */
    if (jurLoteCandidatos.length > 1 && f.destino) {
      const lb = document.createElement("label");
      lb.className = "jur-lote-destino";
      const sp = document.createElement("span");
      sp.textContent = t("jur_lote_destino") + " ";
      const sl = document.createElement("select");
      sl.id = "jurLoteDestino_" + idx;
      jurLoteCandidatos.forEach((c) => {
        const o = document.createElement("option");
        o.value = c.chave;
        o.textContent = c.disciplina + " › " + c.topico + (jurTopicoAtual && jurChaveComparavel(c.chave) === jurChaveComparavel(jurTopicoAtual.chave) ? " " + t("jur_lote_destino_aberto") : "");
        sl.append(o);
      });
      sl.value = f.destino.chave;
      sl.onchange = () => {
        const c = jurLoteCandidatos.find((x) => x.chave === sl.value);
        if (c) { f.destino = { chave: c.chave, disciplina: c.disciplina, topico: c.topico }; f.sugerido = false; jurLotePintar(); jurBotaoSalvar(); }
      };
      lb.append(sp, sl);
      card.append(lb);
    }
    const campo = (rot, k, linhas) => {
      const l = document.createElement("label"); l.className = "jur-lote-campo";
      const sp = document.createElement("span"); sp.textContent = t(rot);
      const ta = document.createElement("textarea"); ta.rows = linhas; ta.value = f[k] || "";
      /* a caixa cresce com o texto (a regra geral de textarea reserva 260px, que aqui é só espaço vazio) */
      const cresce = () => { ta.style.height = "auto"; const h = ta.scrollHeight; if (h) ta.style.height = Math.min(h + 2, 240) + "px"; };
      ta.oninput = () => { f[k] = ta.value; cresce(); };
      setTimeout(cresce, 0);
      l.append(sp, ta);
      card.append(l);
    };
    campo("jur_tese_rot", "tese", 3);
    campo("jur_resumo_rot", "resumo", 2);
    if (f.compartilhado) {
      const n = document.createElement("div"); n.className = "jur-lote-nota"; n.textContent = t("jur_lote_compartilhado");
      card.append(n);
    }
    if (f.semConteudo) {
      const n = document.createElement("div"); n.className = "jur-lote-nota"; n.textContent = t("jur_lote_sem_conteudo");
      card.append(n);
    }
    box.append(card);
  });
}

async function jurSalvarLote() {
  if (!jurTopicoAtual || !jurLoteAtivo()) return;
  const marcadas = jurLoteMarcados();
  if (!marcadas.length) { await uiAlert(t("jur_lote_nenhum")); return; }
  /* UM só aviso, para o conjunto: ficha marcada sem tese e sem texto não tem o que revisar depois */
  const vazias = marcadas.filter((f) => !String(f.tese || "").trim() && !String(f.texto || "").trim());
  if (vazias.length && !(await uiConfirm(t("jur_lote_sem_tese", { n: vazias.length })))) return;
  const feitos = [];
  const porTopico = {};
  marcadas.forEach((f) => {
    /* JM5: cada um no SEU destino (o aberto, se não houver outro) */
    const dest = f.destino || { chave: jurTopicoAtual.chave, disciplina: jurTopicoAtual.disciplina, topico: jurTopicoAtual.nome };
    const noAberto = jurChaveComparavel(dest.chave) === jurChaveComparavel(jurTopicoAtual.chave);
    const concursoJ = typeof matConcursoDoTopico === "function"
      ? matConcursoDoTopico(dest.disciplina, dest.topico, (typeof concursoAtual === "function" ? concursoAtual().nome : "")) : "";
    const j = jurGravar({
      concurso: concursoJ, tribunal: f.tribunal, classe: f.classe, numero: f.numero, data: f.data, orgao: f.orgao,
      fonte: f.fonte, precedentes: f.precedentes, tese: String(f.tese || "").trim(), texto: String(f.texto || "").trim(),
      resumo: String(f.resumo || "").trim(),
      categoria: f.categoria || (typeof jurCategoria === "function" ? jurCategoria(f.classe) : ""),
      tags: f.tags.slice(),
      /* o que a IA trouxe e a pessoa não corrigiu continua "a conferir" */
      aConferir: Object.keys(f.conferir).filter((k) => String(f[k] || "").trim() === String(f.conferir[k] || "").trim()),
      topicos: [dest.chave],
      /* (v18.36.0) veio dos julgados CITADOS, sem ementa: a tese é da memória da IA */
      ...(jurLoteDeCitacoes && !String(f.texto || "").trim() ? { deMemoria: true, certeza: f.certeza || "" } : {}),
    });
    if (!j) return;
    jurLigar(j.id, dest.chave, dest.disciplina, dest.topico);
    if (jurRamoAlvo && noAberto) jurLigarRamo(j.id, jurTopicoAtual.chave, jurRamoAlvo.id, jurRamoAlvo.nome);
    porTopico[dest.topico] = (porTopico[dest.topico] || 0) + 1;
    feitos.push(j);
  });
  if (!feitos.length) { await uiAlert(t("jur_nao_salvou")); return; }
  jurLoteDeCitacoes = false;
  reg("JURIS", "lote de julgados guardado", feitos.length + " de " + jurLoteFichas.length + " · " + feitos.map(jurTitulo).join(" | ") + " · " + Object.keys(porTopico).map((k) => k + " (" + porTopico[k] + ")").join(", "));
  const outros = Object.keys(porTopico).filter((k) => k !== jurTopicoAtual.nome);
  jurLimparForm();
  jurModo = "ler";
  jurPintarModo();
  jurPintarLista();
  jurRepintarTelas();
  jurReagirBtn("btnJurSalvar", t("jur_lote_feito", { n: feitos.length }));
  /* JM5: os que foram para OUTROS tópicos não aparecem nesta lista — fica dito onde estão */
  if (outros.length) { try { toastMsg(t("jur_lote_outros", { q: outros.map((k) => k + " (" + porTopico[k] + ")").join(", ") }), 4000); } catch (e) {} }
}

function jurIniciarTela() {
  /* CONSERTA O QUE FOI GUARDADO ERRADO, uma vez, no arranque.
   * Corrigir a entrada não conserta o que entrou antes dela. */
  try { jurRepararJson(); } catch (e) {}
  const liga = (id, fn) => { if ($(id)) $(id).onclick = fn; };
  liga("btnJurColar", jurColar);
  liga("btnJurPrincipal", jurPrincipal);
  liga("btnJurCplCopiar", () => jurCompletarPedir());
  liga("btnJurCplLer", () => jurCompletarLer());
  liga("btnJurCplFechar", () => $("dlgJurCompletar").close());
  liga("btnJurCplX", () => $("dlgJurCompletar").close());
  liga("btnJurMelhorarResumo", () => jurMelAbrir());
  liga("btnJurMelCopiar", () => {
    try { navigator.clipboard.writeText($("jurMelPrompt").value); } catch (e) {}
  });
  liga("btnJurMelConferir", () => jurMelConferir());
  liga("btnJurMelAplicar", () => jurMelAplicar());
  liga("btnJurMelFechar", () => $("dlgJurMelhorar").close());
  if ($("jurCplResposta")) {
    $("jurCplResposta").oninput = jurCplPintarLer;
    if ($("jurCplResposta").addEventListener) {
      $("jurCplResposta").addEventListener("paste", jurCplAoColar);
    }
  }
  liga("btnJurSalvar", jurSalvar);
  liga("btnJurLimpar", () => {
    jurLimparForm();
    jurReagirBtn("btnJurLimpar", t("jur_limpou"));
  });
  liga("btnJurMais", () => jurTrocarModo("incluir"));
  /* O MARCADOR "separar julgados" VEM LIGADO, e a escolha fica lembrada */
  if ($("chkJurSeparar")) {
    let lig = true;
    try { lig = localStorage.getItem("eac_jur_separar") !== "0"; } catch (e) { lig = true; }
    $("chkJurSeparar").checked = lig;
    $("chkJurSeparar").onchange = () => {
      try { localStorage.setItem("eac_jur_separar", $("chkJurSeparar").checked ? "1" : "0"); } catch (e) {}
      jurPintarPrincipal();
    };
  }
  liga("btnJurOutros", () => { jurOutrosAberto = !jurOutrosAberto; jurPintarLista(); });
  liga("btnJurMeta", () => jurMeta(!jurMetaAberta()));
  dicaLigar("btnJurAjuda", "jur_ajuda");
  liga("btnJurPrompt", jurCopiarPrompt);
  liga("btnJurPromptIA", jurPedirIA);
  liga("btnJurAMao", () => jurConteudoVisivel(true));
  /* a caixa acompanha o que se digita */
  ["jurTese", "jurResumo"].forEach((id) => {
    if ($(id)) $(id).oninput = jurCrescer;
  });
  /* A CAIXA DE COLAR TEM DOIS OUVINTES, E POR ISSO SAIU DA LISTA ACIMA.
   *
   * Ela precisa crescer (como as outras) E redesenhar o botão
   * principal, que muda de rótulo conforme o que está dentro dela.
   * Enquanto estava na lista, a atribuição de lá sobrescrevia a daqui —
   * o último "oninput = ..." apaga o anterior sem erro nenhum, e o
   * botão simplesmente não se atualizava. É o mesmo motivo de o
   * "paste" ser addEventListener e não onpaste. */
  if ($("jurColar")) {
    $("jurColar").oninput = () => { jurCrescer(); jurPintarPrincipal(); };
    if ($("jurColar").addEventListener) {
      $("jurColar").addEventListener("paste", jurAoColarNaCaixa);
    }
  }
  /* PASSOS E ORIGEM ACOMPANHAM O QUE SE DIGITA nos campos */
  ["jurTese", "jurResumo"].forEach((id) => {
    if (!$(id)) return;
    const antes = $(id).oninput;
    $(id).oninput = () => { if (antes) antes(); jurPintarPassos(); };
  });
  Object.keys(JUR_CAMPOS_FORM).forEach((k) => {
    const el = $(JUR_CAMPOS_FORM[k]);
    if (el) el.oninput = () => { jurPintarOrigem(); jurPintarPassos(); };
  });
  jurPintarPrincipal();
  liga("btnJurVoltarLer", () => jurTrocarModo("ler"));
  liga("btnJurCancelarEd", () => jurCancelarEdicao());
  /* ESCOLHEU UM ITEM DO "MAIS", O MENU FECHA — senão ele ficaria aberto por
   * cima do que o item acabou de mostrar. A caixa de "sugerir de memória"
   * não fecha: é uma opção, não uma ação, e quem a marca ainda vai pedir. */
  if ($("jurMaisCorpo")) {
    $("jurMaisCorpo").onclick = (e) => {
      const alvo = e && e.target;
      if (alvo && String(alvo.tagName || "").toUpperCase() === "BUTTON" && $("jurMais")) {
        $("jurMais").open = false;
      }
    };
  }
  liga("btnJurFechar", () => jurFechar());
  liga("btnJurFecharTopo", () => jurFechar());
  /* ESC E O ✖ TÊM DE ACABAR NO MESMO LUGAR.
   * Enquanto só o botão chamava a volta, fechar com Esc deixava a tela
   * de trás com o número velho de julgados — o mesmo desfecho por dois
   * caminhos, e um deles mentindo. O evento "close" é o único ponto por
   * onde os dois passam. */
  if ($("dlgJuris") && $("dlgJuris").addEventListener) {
    $("dlgJuris").addEventListener("close", () => jurVoltarPara());
  }
  liga("btnMatJuris", jurDaSelecao);
}

/* =====================================================================
 * JM3 — A BIBLIOTECA DE JULGADOS (v18.41.0)
 *
 * Cartões e leis tinham a sua biblioteca; julgados, não: cada um só era
 * visto de dentro do SEU tópico, e "quais súmulas do STF eu já guardei?"
 * não tinha resposta. Aqui estão todos, com busca (tribunal, número, tese,
 * etiqueta, tópico), filtros (tribunal e situação), agrupados por tópico ou
 * por tribunal. Daqui: abrir o julgado no tópico, ligá-lo a mais um tópico,
 * criar os cartões das teses filtradas de uma vez (com desfazer) e estudar
 * as teses (vê o tribunal e o número, lembra a tese, confere).
 * ===================================================================== */
let jurBib = { busca: "", trib: "", sit: "", grupo: "topico", estudo: null, ligando: "" };

function jurBibTopicosDe(j) {
  return (j.topicos || []).map((c) => {
    /* o nome com as maiúsculas certas vem do material, quando o tópico está lá; senão, do rótulo do julgado (que pode ser
     * só a chave, em minúsculas) — e o GRUPO é pela chave comparável, para o mesmo tópico não virar dois */
    const k = jurChaveComparavel(c);
    let m = null;
    if (typeof matResumos === "object") m = matResumos[c] || Object.keys(matResumos).map((x) => matResumos[x]).find((x) => x && x.disciplina && x.topico && jurChaveComparavel(x.disciplina + "›" + x.topico) === k) || null;
    const r = typeof jurRotuloDe === "function" ? jurRotuloDe(j, c) : {};
    return { chave: c, k, disciplina: (m && m.disciplina) || r.disciplina || "", topico: (m && m.topico) || r.topico || c };
  }).filter((x) => x.topico);
}

function jurBibSituacao(j) {
  if (j.deMemoria) return "memoria";
  if (Array.isArray(j.aConferir) && j.aConferir.length) return "conferir";
  return "";
}

/* =====================================================================
 * (19.126.0) A BUSCA NO JULGADO INTEIRO, ANO, RELATOR E ORDEM
 *
 * A caixa só olhava tribunal, número, tese, resumo, etiqueta e tópico: a ementa guardada, o relator e o órgão existiam
 * no julgado e não eram procurados. Agora: várias palavras (todas têm de aparecer, em qualquer campo), "frase entre
 * aspas" para a expressão exata, e a linha mostra ONDE achou quando não foi no que está à vista.
 * ===================================================================== */
function jurBibTermos(q) {
  const out = [];
  jurSemAcento(q).replace(/"([^"]+)"|(\S+)/g, (m, frase, pal) => {
    const x = String(frase || pal || "").replace(/"/g, "").replace(/\s+/g, " ").trim();
    if (x) out.push(x);
    return "";
  });
  return out;
}
/* sem acento e em minúsculas, mas com o MESMO comprimento do original (para recortar o trecho no texto de verdade) */
function jurBibNormal(s) {
  return String(s || "").split("").map((c) => { const n = jurSemAcento(c); return n.length === 1 ? n : c.toLowerCase().length === 1 ? c.toLowerCase() : c; }).join("").replace(/\s/g, " ");
}
function jurBibAno(j) { const m = String((j && j.data) || "").match(/(19|20)\d{2}/); return m ? m[0] : ""; }
/* "Min. Luís Roberto Barroso", "Rel. Ministro LUIS ROBERTO BARROSO" e "Luís Roberto Barroso" são o mesmo relator */
function jurBibRelatorChave(nome) {
  return jurSemAcento(nome).replace(/\b(min|ministr[oa]|rel|relator|relatora|des|desembargador|desembargadora|dr|dra|conv|convocad[oa]|p\/ ?acordao)\b\.?/g, " ")
    .replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ").trim();
}
/* { ok, onde } — onde = { campo, antes, achado, depois } quando alguma palavra só aparece no que a linha NÃO mostra */
function jurBibAchar(j, termos) {
  if (!termos || !termos.length) return { ok: true, onde: null };
  const aVista = jurBibNormal([j.tribunal, j.classe, j.numero, j.tema ? "tema " + j.tema : "", (j.tags || []).join(" "),
    jurBibTopicosDe(j).map((x) => x.disciplina + " " + x.topico).join(" "), jurBibAno(j), j.tese || j.resumo].join(" "));
  const ocultos = [["relator", j.relator], ["orgao", j.orgao], ["resumo", j.tese ? j.resumo : ""], ["ementa", j.texto], ["precedentes", j.precedentes]]
    .map(([campo, v]) => ({ campo, v: String(v || ""), n: jurBibNormal(v) })).filter((x) => x.v);
  let onde = null;
  for (let i = 0; i < termos.length; i++) {
    const tm = termos[i];
    if (aVista.indexOf(tm) >= 0) continue;
    const c = ocultos.find((x) => x.n.indexOf(tm) >= 0);
    if (!c) return { ok: false, onde: null };
    if (!onde) {
      const k = c.n.indexOf(tm), a = Math.max(0, k - 70), b = Math.min(c.v.length, k + tm.length + 110);
      onde = { campo: c.campo, antes: (a > 0 ? "…" : "") + c.v.slice(a, k).replace(/\s+/g, " "), achado: c.v.slice(k, k + tm.length),
        depois: c.v.slice(k + tm.length, b).replace(/\s+/g, " ") + (b < c.v.length ? "…" : "") };
    }
  }
  return { ok: true, onde };
}
function jurBibOrdenar(L) {
  const o = jurBib.ordem || "";
  if (!o) return L;
  const c = L.slice();
  const dt = (j) => (/^\d{4}/.test(String(j.data || "")) ? String(j.data) : jurBibAno(j));
  if (o === "recente") c.sort((a, b) => (dt(a) ? 0 : 1) - (dt(b) ? 0 : 1) || dt(b).localeCompare(dt(a)));
  if (o === "antigo") c.sort((a, b) => (dt(a) ? 0 : 1) - (dt(b) ? 0 : 1) || dt(a).localeCompare(dt(b)));
  /* quem nunca foi verificado vem primeiro; depois, a verificação mais velha */
  if (o === "verif") c.sort((a, b) => String(a.conferidoEm || "").localeCompare(String(b.conferidoEm || "")));
  return c;
}
function jurBibTemFiltro() {
  return !!(String(jurBib.busca || "").trim() || jurBib.trib || jurBib.sit || jurBib.assunto || jurBib.tag || jurBib.ano || jurBib.anos || jurBib.relator || jurBib.pasta);
}
function jurBibLimparFiltros() {
  Object.assign(jurBib, { busca: "", trib: "", sit: "", assunto: "", tag: "", ano: "", anos: "", relator: "", pasta: "" });
  if ($("jurBibBusca")) $("jurBibBusca").value = "";
  if ($("jurBibSit")) $("jurBibSit").value = "";
  jurBibPintar();
}
/* os anos e os relatores que EXISTEM no acervo, com a contagem */
function jurBibPintarAnoRelator(todos) {
  const op = (sel, v, r) => { const o = document.createElement("option"); o.value = v; o.textContent = r; sel.append(o); };
  const sa = $("jurBibAno");
  if (sa) {
    const anos = new Map();
    let sem = 0;
    todos.forEach((j) => { const a = jurBibAno(j); if (a) anos.set(a, (anos.get(a) || 0) + 1); else sem++; });
    sa.innerHTML = "";
    op(sa, "", t("jur_bib_ano_todos"));
    [...anos.keys()].sort().reverse().forEach((a) => op(sa, a, a + " (" + anos.get(a) + ")"));
    if (sem && anos.size) op(sa, "sem", t("jur_bib_ano_sem", { n: sem }));
    if (jurBib.ano && jurBib.ano !== "sem" && !anos.has(jurBib.ano)) jurBib.ano = "";
    if (jurBib.ano === "sem" && !(sem && anos.size)) jurBib.ano = "";
    sa.value = jurBib.ano || "";
    sa.hidden = !anos.size;
  }
  const sr = $("jurBibRelator");
  if (sr) {
    const rels = new Map();
    todos.forEach((j) => {
      const k = jurBibRelatorChave(j.relator);
      if (!k) return;
      const nome = String(j.relator).trim();
      if (!rels.has(k)) rels.set(k, { nome, n: 0 });
      const R = rels.get(k);
      /* das grafias do mesmo relator, fica a menos gritada (menos maiusculas; no empate, a mais curta) */
      const mai = (x) => x.replace(/[^A-ZÀ-Þ]/g, "").length;
      if (mai(nome) < mai(R.nome) || (mai(nome) === mai(R.nome) && nome.length < R.nome.length)) R.nome = nome;
      R.n++;
    });
    sr.innerHTML = "";
    op(sr, "", t("jur_bib_rel_todos"));
    [...rels.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([k, R]) => op(sr, k, R.nome + " (" + R.n + ")"));
    if (jurBib.relator && !rels.has(jurBib.relator)) jurBib.relator = "";
    sr.value = jurBib.relator || "";
    sr.hidden = !rels.size;
  }
  if ($("jurBibOrdem")) $("jurBibOrdem").value = jurBib.ordem || "";
}
/* "SEU ACERVO, HOJE": de onde vêm os números e o que a busca NÃO alcança */
function jurBibAcervo(todos, hoje) {
  const L = todos || jurLista();
  const r = { n: L.length, ementa: 0, data: 0, verif: 0, nunca: 0, fora: 0 };
  L.forEach((j) => {
    if (String(j.texto || "").trim()) r.ementa++;
    if (jurBibAno(j)) r.data++;
    if (!j.conferidoEm) r.nunca++;
    else if (!jurPrecisaRever(j, hoje)) r.verif++;
    if (jurForaDeVigor(j)) r.fora++;
  });
  r.vencida = r.n - r.nunca - r.verif;
  return r;
}
function jurBibPintarAcervo(todos) {
  const cx = $("jurBibAcervo");
  if (!cx) return;
  cx.hidden = !todos.length;
  if (!todos.length) { cx.textContent = ""; return; }
  const a = jurBibAcervo(todos);
  const d = typeof jurHojeISO === "function" ? jurHojeISO().split("-").reverse().join("/") : "";
  cx.textContent = t("jur_bib_acervo", { d, n: a.n, e: a.ementa, v: a.verif, x: a.vencida, s: a.nunca, f: a.fora })
    + (a.ementa < a.n ? " " + t("jur_bib_acervo_limite", { n: a.n - a.ementa }) : "") + " " + t("jur_bib_acervo_so_aqui");
}

function jurBibFiltrados() {
  const termos = jurBibTermos(jurBib.busca);
  const todos = jurLista();
  return jurBibOrdenar(todos.filter((j) => {
    if (jurBib.ano && (jurBib.ano === "sem" ? !!jurBibAno(j) : jurBibAno(j) !== jurBib.ano)) return false;
    /* (19.146.0) o período escolhido na linha do tempo do mapa: "2018-2021" */
    if (jurBib.anos) { const p = String(jurBib.anos).split("-"), a = jurBibAno(j); if (!a || a < p[0] || a > p[1]) return false; }
    if (jurBib.relator && jurBibRelatorChave(j.relator) !== jurBib.relator) return false;
    /* (v18.95.0) pelo selo de qualidade */
    if (/^q_/.test(jurBib.sit || "") && jurQualidade(j, { lista: todos }).nivel !== jurBib.sit.slice(2)) return false;
    if (jurBib.trib && String(j.tribunal || "") !== jurBib.trib) return false;
    /* (v19.12.0) a pasta escolhida (pastas.js) */
    if (jurBib.pasta && typeof pasContem === "function" && !pasContem(jurBib.pasta, { t: "jur", id: j.id, topicos: j.topicos || [] }, jurBib._idx)) return false;
    /* (v18.96.0) pelo assunto: "d:<disciplina>" (todos os tópicos dela) ou "t:<chave do tópico>" */
    if (jurBib.assunto) {
      const tops = jurBibTopicosDe(j);
      const [tipo, val] = [jurBib.assunto.slice(0, 2), jurBib.assunto.slice(2)];
      if (tipo === "d:" && !tops.some((x) => jurChaveComparavel(x.disciplina) === val)) return false;
      if (tipo === "t:" && !tops.some((x) => x.k === val)) return false;
    }
    /* (v18.96.0) pela etiqueta (#) */
    if (jurBib.tag && !jurTagsDe(j).some((x) => jurTagNormal(x) === jurBib.tag)) return false;
    if (jurBib.sit === "conferir" && !jurBibSituacao(j)) return false;
    if (jurBib.sit === "memoria" && !j.deMemoria) return false;
    if (jurBib.sit === "sem_ementa" && String(j.texto || "").trim()) return false;
    if (jurBib.sit === "sem_topico" && (j.topicos || []).length) return false;
    /* (JM4) a rever: nunca verificado ou há mais de 180 dias; fora de vigor: superada, cancelada ou alterada */
    if (jurBib.sit === "rever" && !jurPrecisaRever(j)) return false;
    if (jurBib.sit === "fora" && !jurForaDeVigor(j)) return false;
    return jurBibAchar(j, termos).ok;
  }));
}

function jurBibAbrir(opc) {
  if (!$("dlgJurBib")) return false;
  const o = opc || {};
  jurBib = { busca: o.busca || "", trib: "", sit: o.sit || "", assunto: o.assunto || "", tag: o.tag || "", grupo: "topico", estudo: null, ligando: "", atual: false,
    ano: "", anos: "", relator: "", ordem: (jurBib && jurBib.ordem) || "",
    pasta: o.pasta || (jurBib && jurBib.pasta) || "", sel: o.sel || "" };
  /* (v18.96.0) tela cheia por padrão (a escolha é lembrada) */
  jurBibCheiaTrocar(jurBibCheiaPreferida(), false);
  $("jurBibBusca").value = jurBib.busca;
  $("jurBibSit").value = jurBib.sit;
  $("jurBibGrupo").value = jurBib.grupo;
  $("jurBibMsg").textContent = "";
  $("btnJurBibDesfazer").hidden = true;
  jurBibPintar();
  abrirModal("dlgJurBib");
  try { reg("JURIS", "biblioteca de julgados aberta", jurLista().length + " julgados"); } catch (e) {}
  return true;
}

function jurBibPintar() {
  if (!$("dlgJurBib")) return;
  const todos = jurLista();
  /* (v19.12.0) as pastas: a fileira acima da lista */
  if (typeof pasFileira === "function" && $("jurBibPastas")) {
    jurBib._idx = typeof pasIndice === "function" ? pasIndice() : null;
    if (jurBib.pasta && !pasTodas(jurBib._idx).some((p) => p.id === jurBib.pasta)) jurBib.pasta = "";
    pasFileira({ cx: $("jurBibPastas"), idx: jurBib._idx, itens: todos.map((j) => ({ t: "jur", id: j.id, topicos: j.topicos || [] })), sel: jurBib.pasta,
      escolher: (id) => { jurBib.pasta = id; jurBibPintar(); } });
  }
  /* tribunais: só os que existem */
  const st = $("jurBibTrib");
  const tribs = [...new Set(todos.map((j) => String(j.tribunal || "").trim()).filter(Boolean))].sort();
  st.innerHTML = "";
  [["", t("jur_bib_trib_todos")]].concat(tribs.map((x) => [x, x])).forEach(([v, r]) => {
    const op = document.createElement("option"); op.value = v; op.textContent = r; st.append(op);
  });
  if (jurBib.trib && tribs.indexOf(jurBib.trib) < 0) jurBib.trib = "";
  st.value = jurBib.trib;
  jurBibPintarFiltros(todos);
  jurBibPintarAnoRelator(todos);
  const L = jurBibFiltrados();
  if ($("btnJurBibLimpar")) $("btnJurBibLimpar").hidden = !jurBibTemFiltro();
  const nTop = new Set(todos.flatMap((j) => (j.topicos || []).map(jurChaveComparavel))).size;
  $("jurBibConta").textContent = t("jur_bib_conta", { n: todos.length, k: nTop });
  $("jurBibFiltro").textContent = L.length === todos.length ? "" : t("jur_bib_filtrados", { n: L.length });
  const comTese = L.filter((j) => String(j.tese || "").trim());
  $("btnJurBibCartoes").textContent = t("jur_bib_cartoes", { n: comTese.filter((j) => (j.topicos || []).length).length });
  $("btnJurBibCartoes").disabled = !comTese.some((j) => (j.topicos || []).length);
  $("btnJurBibEstudar").textContent = t("jur_bib_estudar", { n: comTese.length });
  $("btnJurBibEstudar").disabled = !comTese.length;
  /* (JM4) verificar se continuam valendo: vale para os filtrados */
  if ($("btnJurBibAtual")) {
    $("btnJurBibAtual").textContent = t("jur_atual_btn", { n: L.length });
    $("btnJurBibAtual").disabled = !L.length;
    $("btnJurBibAtual").title = t("jur_atual_btn_aj", { r: todos.filter((j) => jurPrecisaRever(j)).length });
  }
  /* (v18.62.0) corrigir com a IA os que têm pendência */
  if ($("btnJurBibCorrigir")) {
    const np = jurComPendencia(todos).length;
    $("btnJurBibCorrigir").textContent = t("jur_corrigir_btn", { n: np });
    $("btnJurBibCorrigir").disabled = !np;
    $("btnJurBibCorrigir").title = t("jur_corrigir_btn_aj");
  }
  /* (v18.95.0) a qualidade da coleção, um botão por selo (tocar filtra) */
  jurBibPintarQualidade(todos);
  /* (v18.96.0) UM BOTÃO SÓ: "Conferir julgados" (catálogo → repetidos → IA para o resto). Os três antigos ficam
   * escondidos (o código deles é o mesmo, usado pelos passos do fluxo único) */
  if ($("btnJurBibConferir")) {
    $("btnJurBibConferir").textContent = t("jur_conf_btn", { n: L.length });
    $("btnJurBibConferir").disabled = !L.length;
  }
  ["btnJurBibAuditar", "btnJurBibAtual", "btnJurBibCorrigir"].forEach((id) => { if ($(id)) $(id).hidden = true; });
  /* (19.144.0) a fila "Conferir um a um": os filtrados com algo a resolver */
  if ($("btnJurBibFila") && typeof jcfFila === "function") {
    const fila = jcfFila(L);
    $("btnJurBibFila").hidden = !fila.length;
    $("btnJurBibFila").textContent = t("jcf_bt", { n: fila.length });
    $("btnJurBibFila").onclick = () => jcfAbrir(jcfFila(jurBibFiltrados()));
  }
  const est = !!jurBib.estudo, atu = !!jurBib.atual;
  $("jurBibEstudo").hidden = !est;
  if ($("jurBibAtual")) $("jurBibAtual").hidden = !atu;
  $("jurBibLista").hidden = est || atu;
  $("jurBibBarra").hidden = est || atu;
  /* (19.143.0) a tela de três colunas some durante o estudo e a verificação (que ocupam a janela) */
  ["jurBibCorpo", "jurBibTopo"].forEach((id) => { if ($(id)) $(id).hidden = est || atu; });
  jurBibPintarMoldura(L, est || atu);
  if (est || atu) { if ($("jurBibAcervo")) $("jurBibAcervo").hidden = true; } else jurBibPintarAcervo(todos);
  if (est) { jurBibPintarEstudo(); return; }
  if (atu) { jurBibAtualPintar(); return; }

  /* (19.146.0) LISTA OU MAPA: o mapa (temas e linha do tempo) no lugar da lista; a leitura continua ao lado */
  const vMapa = typeof jmpVista === "function" && jmpVista() === "mapa";
  [["btnJurBibVistaLista", !vMapa], ["btnJurBibVistaMapa", vMapa]].forEach(([id, on]) => {
    const b = $(id);
    if (!b) return;
    b.setAttribute("aria-pressed", String(on));
    if (b.classList) b.classList.toggle("ativa", on);
  });
  if ($("jurBibMapa")) $("jurBibMapa").hidden = !vMapa;
  $("jurBibLista").hidden = vMapa;
  if (vMapa) { jmpPintar(); jurBibPintarLeitor(L); return; }

  const cx = $("jurBibLista");
  cx.innerHTML = "";
  if (!L.length) {
    const p = document.createElement("p");
    p.className = "nota";
    p.textContent = todos.length ? t("jur_bib_nada") : t("jur_bib_vazio");
    cx.append(p);
    return;
  }
  /* grupos: por tópico (um julgado em dois tópicos aparece nos dois), por tribunal, ou lista única */
  const grupos = new Map();
  /* chave do grupo = a comparável (sem acento/caixa); o rótulo é o primeiro nome visto, preferindo um com maiúscula */
  const rotulos = new Map();
  const porNo = (rot, j, kc) => {
    const k = kc || rot;
    if (!grupos.has(k)) grupos.set(k, []);
    if (!rotulos.has(k) || (rotulos.get(k) === rotulos.get(k).toLowerCase() && rot !== rot.toLowerCase())) rotulos.set(k, rot);
    grupos.get(k).push(j);
  };
  L.forEach((j) => {
    if (jurBib.grupo === "tribunal") porNo(j.tribunal || t("jur_bib_sem_trib"), j);
    else if (jurBib.grupo === "topico") {
      const tps = jurBibTopicosDe(j);
      if (!tps.length) porNo(t("jur_bib_sem_topico"), j);
      tps.forEach((x) => porNo((x.disciplina ? x.disciplina + " › " : "") + x.topico, j, x.k));
    } else porNo("", j);
  });
  [...grupos.keys()].sort((a, b) => String(rotulos.get(a)).localeCompare(String(rotulos.get(b)))).forEach((k) => {
    if (rotulos.get(k)) {
      const h = document.createElement("div");
      h.className = "jur-bib-grupo";
      h.textContent = rotulos.get(k) + " (" + grupos.get(k).length + ")";
      cx.append(h);
    }
    grupos.get(k).forEach((j) => cx.append(jurBibLinha(j)));
  });
  jurBibPintarLeitor(L);
}

/* =====================================================================
 * (19.143.0) A MOLDURA: o botão dos filtros (com quantos estão ativos), os chips dos filtros ativos, os rótulos que
 * somem com o campo, e o painel aberto ou fechado (lembrado neste aparelho; numa tela larga ele nasce aberto)
 * ===================================================================== */
const JBB_FILTROS_CH = "eac_jbb_filtros";
function jurBibFiltrosAbertos() {
  try { const v = localStorage.getItem(JBB_FILTROS_CH); if (v === "1" || v === "0") return v === "1"; } catch (e) {}
  return typeof window !== "undefined" && window.innerWidth ? window.innerWidth >= 1100 : false;
}
function jurBibFiltrosTrocar(sim) {
  const quer = sim === undefined ? !jurBibFiltrosAbertos() : !!sim;
  try { localStorage.setItem(JBB_FILTROS_CH, quer ? "1" : "0"); } catch (e) {}
  jurBibPintar();
  return quer;
}
/* os filtros ativos, um chip por filtro: { k, rot } (a busca não conta: ela está à vista no campo) */
function jurBibChipsAtivos() {
  const txtSel = (id, v) => { const s = $(id); const ops = s ? Array.from(s.options || s.children || []) : []; const o = ops.find((x) => x.value === v); return o ? String(o.textContent || "").replace(/\s*\(\d+\)\s*$/, "") : v; };
  const out = [];
  if (jurBib.trib) out.push({ k: "trib", rot: t("jbb_rot_trib") + ": " + jurBib.trib });
  if (jurBib.sit) out.push({ k: "sit", rot: txtSel("jurBibSit", jurBib.sit) });
  if (jurBib.assunto) out.push({ k: "assunto", rot: txtSel("jurBibAssunto", jurBib.assunto) });
  if (jurBib.tag) out.push({ k: "tag", rot: txtSel("jurBibTag", jurBib.tag) });
  if (jurBib.ano) out.push({ k: "ano", rot: t("jbb_rot_ano") + ": " + txtSel("jurBibAno", jurBib.ano) });
  if (jurBib.anos) { const p = String(jurBib.anos).split("-"); out.push({ k: "anos", rot: t("jmp_chip_periodo", { a: p[0] === p[1] ? p[0] : p[0] + "–" + p[1] }) }); }
  if (jurBib.relator) out.push({ k: "relator", rot: txtSel("jurBibRelator", jurBib.relator) });
  if (jurBib.pasta) {
    let nome = jurBib.pasta;
    try { const p = pasTodas(jurBib._idx).find((x) => x.id === jurBib.pasta); if (p) nome = (p.edital ? "📋 " : "📁 ") + p.nome; } catch (e) {}
    out.push({ k: "pasta", rot: nome });
  }
  return out;
}
function jurBibPintarMoldura(L, escondida) {
  const dlg = $("dlgJurBib");
  const aberto = jurBibFiltrosAbertos();
  if (dlg && dlg.classList) dlg.classList.toggle("jbb-filtros-aberto", aberto && !escondida);
  const chips = jurBibChipsAtivos();
  const bf = $("btnJurBibFiltros");
  if (bf) {
    bf.textContent = t(aberto ? "jbb_filtros_esconder" : "jbb_filtros_mostrar") + (chips.length ? " · " + chips.length : "");
    bf.setAttribute("aria-expanded", String(aberto));
    if (bf.classList) bf.classList.toggle("btn-min-ok", !!chips.length);
  }
  /* o rótulo acompanha o campo (ano e relator só aparecem quando o acervo os tem) */
  Array.from(($("jurBibBarra") && $("jurBibBarra").querySelectorAll) ? $("jurBibBarra").querySelectorAll(".jbb-campo") : []).forEach((lab) => {
    const s = lab.querySelector && lab.querySelector("select");
    if (s) lab.hidden = !!s.hidden;
  });
  const cx = $("jurBibChips");
  if (cx) {
    cx.innerHTML = "";
    cx.hidden = escondida || !chips.length;
    chips.forEach((c) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "jbb-chip";
      b.id = "btnJbbChip_" + c.k;
      b.title = t("jbb_chip_tirar");
      const r = document.createElement("span"); r.textContent = c.rot;
      const x = document.createElement("span"); x.className = "jbb-chip-x"; x.textContent = "✕"; x.setAttribute("aria-hidden", "true");
      b.append(r, x);
      b.onclick = () => {
        jurBib[c.k] = "";
        if (c.k === "sit" && $("jurBibSit")) $("jurBibSit").value = "";
        jurBibPintar();
      };
      cx.append(b);
    });
  }
}

/* =====================================================================
 * (19.143.0) A LEITURA DE UM JULGADO — tocar numa linha da lista abre aqui: a tese, a ementa inteira, os dados, a
 * fonte, a qualidade (com o "conferi na fonte" e o link oficial), as etiquetas, os tópicos e as pastas. Navega pela
 * lista filtrada (‹ anterior · próximo ›) sem fechar.
 * ===================================================================== */
function jurBibSelecionar(id) {
  jurBib.sel = id || "";
  jurBib.ligando = "";
  jurBibPintar();
  try { const lt = $("jurBibLeitor"); if (lt) lt.scrollTop = 0; } catch (e) {}
  try { if (id) reg("JURIS", "biblioteca: julgado aberto para leitura", jurTitulo(jurDe(id) || {})); } catch (e) {}
}
function jurBibCab(j) {
  const cab = document.createElement("div");
  cab.className = "jur-cab";
  const sel = (txt, cls) => { const s = document.createElement("span"); s.className = "jur-sel " + cls; s.textContent = txt; cab.append(s); return s; };
  if (j.tribunal) sel(j.tribunal, "trib");
  const idp = jurIdentPartes(j);
  if (idp.proc) sel(idp.proc, "proc");
  if (idp.tema) sel("Tema " + idp.tema, "proc jur-sel-tema").title = t("jur_sel_tema_aj");
  const cat = j.categoria || (typeof jurCategoria === "function" ? jurCategoria(j.classe) : "");
  if (cat) sel(cat, "cat");
  cab.append(jurQualidadeChip(jurQualidade(j)));
  const s = jurBibSituacao(j);
  if (s === "memoria") sel(t("jur_mem_selo"), "conferir jur-mem");
  if (s === "conferir") sel(t("jur_a_conferir_n", { n: j.aConferir.length }), "conferir");
  const sv = jurSeloSituacao(j);
  if (sv) cab.append(sv);
  /* (JM4) quando foi verificado se continua valendo */
  const vf = document.createElement("span");
  vf.className = "jur-data jur-verif" + (jurPrecisaRever(j) ? " rever" : "");
  vf.textContent = j.conferidoEm ? t("jur_verif_em", { d: j.conferidoEm.split("-").reverse().join("/") }) : t("jur_verif_nunca");
  cab.append(vf);
  return cab;
}
function jurBibPintarLeitor(L) {
  const lt = $("jurBibLeitor");
  const dlg = $("dlgJurBib");
  if (!lt) return;
  const j = jurBib.sel ? jurDe(jurBib.sel) : null;
  const visivel = !!j && !jurBib.estudo && !jurBib.atual;
  lt.hidden = !visivel;
  if (dlg && dlg.classList) dlg.classList.toggle("jbb-com-leitor", visivel);
  if (!visivel) { if (jurBib.sel && !j) jurBib.sel = ""; return; }
  lt.innerHTML = "";
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  /* a barra: posição na lista, anterior, próximo, fechar */
  const pos = (L || []).findIndex((x) => x.id === j.id);
  const barra = el("div", "jbb-lt-barra");
  const nav = el("div", "jbb-lt-nav");
  const bA = el("button", "btn-min", "‹ " + t("jbb_lt_ant")); bA.type = "button"; bA.id = "btnJurBibLtAnt";
  bA.disabled = pos <= 0;
  bA.onclick = () => { if (pos > 0) jurBibSelecionar(L[pos - 1].id); };
  const bP = el("button", "btn-min", t("jbb_lt_prox") + " ›"); bP.type = "button"; bP.id = "btnJurBibLtProx";
  bP.disabled = pos < 0 || pos >= L.length - 1;
  bP.onclick = () => { if (pos >= 0 && pos < L.length - 1) jurBibSelecionar(L[pos + 1].id); };
  nav.append(bA, el("span", "nota", pos >= 0 ? t("jbb_lt_pos", { k: pos + 1, n: L.length }) : t("jbb_lt_fora")), bP);
  const bX = el("button", "dlg-x", "✖"); bX.type = "button"; bX.id = "btnJurBibLtX"; bX.title = t("jbb_lt_fechar"); bX.setAttribute("aria-label", t("jbb_lt_fechar"));
  bX.onclick = () => jurBibSelecionar("");
  barra.append(nav, bX);
  lt.append(barra);
  lt.append(jurBibCab(j));
  lt.append(el("div", "jbb-lt-tit", jurCitNome(j) || jurTitulo(j)));
  const dados = [j.orgao, j.relator, j.data ? jurDataBr(String(j.data).slice(0, 10)) : ""].filter((x) => String(x || "").trim());
  lt.append(el("p", "jbb-lt-dados", dados.length ? dados.join(" · ") : t("jbb_lt_sem_dados")));
  const sec = (rot, corpo) => { const s = el("section", "jbb-lt-sec"); s.append(el("div", "jbb-lt-rot", rot)); s.append(corpo); lt.append(s); return s; };
  sec(t("jbb_lt_tese"), el("blockquote", "jbb-lt-tese", String(j.tese || "").trim() || t("jur_bib_sem_tese")));
  const ementa = String(j.texto || "").trim();
  sec(t("jbb_lt_ementa"), ementa ? el("p", "jbb-lt-ementa", ementa) : el("p", "jbb-lt-vazio", t("jbb_lt_sem_ementa")));
  if (String(j.resumo || "").trim() && String(j.resumo).trim() !== String(j.tese || "").trim()) sec(t("jbb_lt_resumo"), el("p", "jbb-lt-ementa", String(j.resumo).trim()));
  if (String(j.precedentes || "").trim()) sec(t("jbb_lt_precedentes"), el("p", "jbb-lt-ementa", String(j.precedentes).trim()));
  /* a fonte, e o link oficial quando o app sabe montar */
  const fonte = el("div", "");
  fonte.append(el("p", "jbb-lt-ementa", String(j.fonte || "").trim() || t("jbb_lt_sem_fonte")));
  if (String(j.fonteUrl || "").trim()) { const a = el("a", "btn-min jur-oficial-lnk", "↗ " + t("jcf_l_sua")); a.href = String(j.fonteUrl).trim(); a.target = "_blank"; a.rel = "noopener noreferrer"; a.id = "jurBibLtFonteUrl"; fonte.append(a); }
  const lk = typeof jurLinkOficial === "function" ? jurLinkOficial(j) : null;
  if (lk) { const a = el("a", "btn-min jur-oficial-lnk", "↗ " + lk.nome); a.href = lk.url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.id = "jurBibLtOficial"; fonte.append(a); }
  sec(t("jbb_lt_fonte"), fonte);
  /* (19.144.0) as verificações deste julgado, e a fila só com ele */
  if (typeof jcfVerificacoes === "function") {
    const ver = jcfVerificacoes(j);
    const box = el("div", "");
    const ul = el("ul", "jcf-ver");
    if (!ver.length) ul.append(el("li", "jcf-ok", t("jcf_v_nada")));
    ver.forEach((x) => ul.append(el("li", "jcf-p" + x.peso, x.txt)));
    box.append(ul);
    const bc = el("button", "btn-min btn-min-ok", t("jcf_bt_este"));
    bc.type = "button"; bc.id = "btnJurBibLtConferir";
    bc.onclick = () => jcfAbrir([j.id]);
    box.append(bc);
    sec(t("jcf_verificacoes", { n: ver.length }), box);
  }
  /* a qualidade: o porquê, e o que fazer */
  const q = jurQualidade(j, { lista: jurLista() });
  const qp = jurQualidadePainel(j, q);
  qp.hidden = false;
  sec(t("jbb_rot_qualidade"), qp);
  /* as etiquetas: tocar filtra a biblioteca */
  const tg = jurTagsDe(j);
  if (tg.length) {
    const box = el("div", "jur-bib-tags");
    tg.forEach((x) => {
      const b = el("button", "btn-min jur-tag-chip" + (jurBib.tag === jurTagNormal(x) ? " ativo" : ""), "#" + x);
      b.type = "button";
      b.title = t("jur_bib_tag_filtrar_aj", { t: x });
      b.onclick = () => { jurBib.tag = jurBib.tag === jurTagNormal(x) ? "" : jurTagNormal(x); jurBibPintar(); };
      box.append(b);
    });
    sec(t("jbb_rot_tag"), box);
  }
  /* os tópicos (tocar abre o julgado lá), mais um tópico e as pastas */
  const tps = el("div", "jur-bib-tops");
  jurBibTopicosDe(j).forEach((x) => {
    const b = el("button", "btn-min jur-bib-top", "⚖ " + x.topico);
    b.type = "button";
    b.title = t("jur_bib_abrir_aj", { tp: (x.disciplina ? x.disciplina + " › " : "") + x.topico });
    b.onclick = () => { $("dlgJurBib").close(); jurAbrir(x.disciplina, x.topico, "ler"); };
    tps.append(b);
  });
  const bL = el("button", "btn-min jur-bib-ligar", t("jur_bib_ligar"));
  bL.type = "button";
  bL.id = "btnJurBibLigar_" + j.id;
  bL.title = t("jur_bib_ligar_aj");
  bL.onclick = () => { jurBib.ligando = jurBib.ligando === j.id ? "" : j.id; jurBibPintar(); };
  tps.append(bL);
  /* (v19.12.0) em que pastas está (e pôr/tirar) */
  if (typeof pasBotaoItem === "function") tps.append(pasBotaoItem("jur", j.id, jurTitulo(j), () => jurBibPintar()));
  if (jurBib.ligando === j.id) {
    const ja = new Set((j.topicos || []).map(jurChaveComparavel));
    const op = (typeof matListaCheia === "function" ? matListaCheia() : [])
      .filter((x) => x.disciplina && x.topico && !ja.has(jurChaveComparavel(x.chave)));
    const sl = document.createElement("select");
    sl.className = "jur-bib-ligar-sel";
    sl.id = "jurBibLigarSel_" + j.id;
    [["", t("jur_bib_ligar_escolha")]].concat(op.map((x) => [x.chave, x.disciplina + " › " + x.topico])).forEach(([v, r]) => {
      const o = document.createElement("option"); o.value = v; o.textContent = r; sl.append(o);
    });
    sl.onchange = () => {
      const x = op.find((y) => y.chave === sl.value);
      if (!x) return;
      jurLigar(j.id, x.chave, x.disciplina, x.topico);
      try { reg("JURIS", "julgado ligado a mais um tópico (biblioteca)", jurTitulo(j) + " › " + x.topico); } catch (e) {}
      jurBib.ligando = "";
      jurBibPintar();
      try { jurRepintarTelas(); } catch (e) {}
    };
    tps.append(sl);
  }
  sec(t("jbb_lt_topicos"), tps);
}

function jurBibLinha(j) {
  /* (19.143.0) A LINHA É PARA ACHAR, NÃO PARA FAZER: o cabeçalho (tribunal, processo, qualidade), a tese em duas linhas,
   * o trecho achado pela busca e uma linha discreta com os tópicos e as etiquetas. Tocar abre a LEITURA ao lado, onde
   * moram as ações (etiquetas, tópicos, + outro tópico, pastas) — eram quatro ou cinco botões em cada linha. */
  const li = document.createElement("div");
  li.className = "jur-bib-item" + (jurBib.sel === j.id ? " sel" : "");
  li.id = "jurBibItem_" + j.id;
  li.setAttribute("role", "button");
  li.setAttribute("tabindex", "0");
  li.setAttribute("aria-label", t("jbb_item_aria", { j: jurCitNome(j) || jurTitulo(j) }));
  li.onclick = () => jurBibSelecionar(j.id);
  li.onkeydown = (ev) => { if (ev && (ev.key === "Enter" || ev.key === " ")) { if (ev.preventDefault) ev.preventDefault(); jurBibSelecionar(j.id); } };
  li.append(jurBibCab(j));
  const tese = document.createElement("div");
  tese.className = "jur-bib-tese";
  tese.textContent = String(j.tese || j.resumo || t("jur_bib_sem_tese")).trim();
  li.append(tese);
  /* (19.126.0) a palavra procurada só está na ementa (ou no relator, no órgão…): a linha mostra o trecho */
  const onde = jurBibAchar(j, jurBibTermos(jurBib.busca)).onde;
  if (onde) {
    const ac = document.createElement("div");
    ac.className = "jur-bib-achado";
    const rot = document.createElement("b");
    rot.textContent = t("jur_bib_achado_" + onde.campo) + " ";
    const mk = document.createElement("mark");
    mk.textContent = onde.achado;
    ac.append(rot, document.createTextNode(onde.antes), mk, document.createTextNode(onde.depois));
    li.append(ac);
  }
  const meta = jurBibTopicosDe(j).map((x) => "⚖ " + x.topico).concat(jurTagsDe(j).slice(0, 4).map((x) => "#" + x));
  if (meta.length) {
    const m = document.createElement("div");
    m.className = "jbb-meta";
    m.textContent = meta.join(" · ");
    li.append(m);
  }
  return li;
}

/* os cartões das teses filtradas, de uma vez: um cartão por julgado e por tópico, com o mesmo formato do 🃏 da gaveta;
 * os que o tópico já tem ficam de fora (cmAplicar) e o recibo permite desfazer */
async function jurBibCartoes() {
  const L = jurBibFiltrados().filter((j) => String(j.tese || "").trim());
  const destinos = [];
  L.forEach((j) => jurBibTopicosDe(j).forEach((x) => {
    const c = jurCartaoDe(j, x.topico);
    if (!c) return;
    const tags = [x.disciplina, x.topico, "jurisprudencia"].concat(j.tribunal ? [j.tribunal] : [])
      .map((v) => String(v).replace(/::/g, "_").replace(/\s+/g, "_")).filter(Boolean);
    const linha = c.frente.replace(/\s*::\s*/g, " — ") + " :: " + c.verso.replace(/\s*::\s*/g, " — ").replace(/\r?\n+/g, " ") + " :: " + tags.join(" ");
    let card = null;
    try { card = (parseText(linha).cards || [])[0]; } catch (e) { card = null; }
    if (card) destinos.push({ card, destino: { disciplina: x.disciplina, topico: x.topico } });
  }));
  if (!destinos.length) return null;
  if (!(await uiConfirm(t("jur_bib_cartoes_conf", { n: destinos.length })))) return null;
  const rec = cmAplicar(destinos, "", matGravarCartoes);
  try { cmReciboGuardar(rec); } catch (e) {}
  try { reg("JURIS", "cartões das teses (biblioteca de julgados)", rec.novos + " novos, " + rec.repetidos + " já existiam"); } catch (e) {}
  $("jurBibMsg").textContent = t("jur_bib_cartoes_feito", { n: rec.novos, r: rec.repetidos });
  $("btnJurBibDesfazer").hidden = !rec.novos;
  try { jurRepintarTelas(); } catch (e) {}
  return rec;
}

async function jurBibDesfazer() {
  await cmDesfazerUltimo();
  $("btnJurBibDesfazer").hidden = true;
  $("jurBibMsg").textContent = "";
  try { jurRepintarTelas(); } catch (e) {}
}

/* ESTUDAR AS TESES: vê o tribunal, o número e as etiquetas; lembra a tese; toca para conferir */
function jurBibEstudarIniciar() {
  const L = jurBibFiltrados().filter((j) => String(j.tese || "").trim());
  if (!L.length) return false;
  jurBib.estudo = { ids: L.map((j) => j.id), i: 0, ver: false };
  try { reg("JURIS", "estudo das teses (biblioteca de julgados)", L.length + " teses"); } catch (e) {}
  jurBibPintar();
  return true;
}
function jurBibEstudoIr(d) {
  const e = jurBib.estudo;
  if (!e) return;
  e.i = Math.max(0, Math.min(e.ids.length - 1, e.i + d));
  e.ver = false;
  jurBibPintar();
}
function jurBibEstudoSair() { jurBib.estudo = null; jurBibPintar(); }
/* (v18.96.0) O ESTUDO DAS TESES, REFEITO: a frente diz tudo o que NÃO entrega a resposta (selo, tribunal, classe, número,
 * categoria, data, órgão, relator, tópico); o verso, depois de "mostrar", traz a tese, o resumo, as etiquetas (que quase
 * entregam a tese — por isso só no verso), os precedentes, a fonte, a ementa recolhida e a página oficial. ✏️ Editar
 * abre o julgado no formulário e, ao fechar a gaveta, volta a este mesmo ponto do estudo. */
function jurBibPintarEstudo() {
  const e = jurBib.estudo;
  const j = jurDe(e.ids[e.i]);
  if (!j) { jurBibEstudoSair(); return; }
  $("jurBibEstPos").textContent = t("jur_bib_est_pos", { i: e.i + 1, n: e.ids.length });
  if ($("jurBibEstProg")) $("jurBibEstProg").value = Math.round((e.i + 1) / e.ids.length * 100);
  const quem = [j.tribunal, jurIdentTexto(j)].filter(Boolean).join(" · ");
  $("jurBibEstFrente").textContent = t("jur_bib_est_frente", { q: quem || "?" });
  /* a frente: selo, categoria e os dados que não entregam a tese */
  const cab = $("jurBibEstCab");
  if (cab) {
    cab.innerHTML = "";
    cab.append(jurQualidadeChip(jurQualidade(j)));
    const sel = (txt, cls) => { const s = document.createElement("span"); s.className = "jur-sel " + cls; s.textContent = txt; cab.append(s); };
    if (j.tribunal) sel(j.tribunal, "trib");
    const cat = j.categoria || (typeof jurCategoria === "function" ? jurCategoria(j.classe) : "");
    if (cat) sel(cat, "cat");
    const sv = jurSeloSituacao(j);
    if (sv) cab.append(sv);
  }
  const meta = $("jurBibEstMeta");
  if (meta) {
    meta.innerHTML = "";
    [["data", j.data ? jurDataBr(j.data) : ""], ["orgao", j.orgao], ["relator", j.relator]].forEach(([k, v]) => {
      if (!String(v || "").trim()) return;
      const d = document.createElement("div");
      d.className = "jur-est-campo";
      const r = document.createElement("span"); r.className = "jur-est-rot"; r.textContent = jurNomeCampo(k);
      const x = document.createElement("span"); x.textContent = v;
      d.append(r, x);
      meta.append(d);
    });
  }
  /* só o tópico como pista: as etiquetas ("#cartão de crédito #planos de saúde") quase entregam a tese */
  const pistas = jurBibTopicosDe(j).map((x) => x.topico).join(", ");
  $("jurBibEstPistas").textContent = pistas;
  $("jurBibEstTese").hidden = !e.ver;
  $("jurBibEstTese").textContent = "";
  if (typeof jurEscreverTese === "function") jurEscreverTese($("jurBibEstTese"), String(j.tese || "").trim());
  else $("jurBibEstTese").textContent = String(j.tese || "").trim();
  /* o verso */
  const vs = $("jurBibEstVerso");
  if (vs) {
    vs.hidden = !e.ver;
    vs.innerHTML = "";
    const bloco = (rot, txt, cls) => {
      if (!String(txt || "").trim()) return null;
      const d = document.createElement("div");
      d.className = "jur-est-bloco" + (cls ? " " + cls : "");
      const r = document.createElement("div"); r.className = "jur-est-rot"; r.textContent = rot;
      const x = document.createElement("div"); x.className = "jur-est-txt"; x.textContent = txt;
      d.append(r, x);
      vs.append(d);
      return d;
    };
    bloco(t("jur_cit_resumo"), j.resumo, "jur-est-resumo");
    const tg = jurTagsDe(j);
    if (tg.length) {
      const d = document.createElement("div");
      d.className = "jur-est-bloco jur-bib-tags";
      tg.forEach((x) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "btn-min jur-tag-chip"; b.textContent = "#" + x;
        b.title = t("jur_bib_tag_filtrar_aj", { t: x });
        b.onclick = () => { jurBib.estudo = null; jurBib.tag = jurTagNormal(x); jurBibPintar(); };
        d.append(b);
      });
      vs.append(d);
    }
    bloco(t("jur_prec_rot"), j.precedentes);
    bloco(jurNomeCampo("fonte"), j.fonte);
    if (String(j.texto || "").trim()) {
      const det = document.createElement("details");
      det.className = "jur-est-bloco jur-est-ementa";
      const s = document.createElement("summary"); s.textContent = t("jur_cit_ementa");
      const x = document.createElement("div"); x.className = "jur-est-txt"; x.textContent = String(j.texto).trim();
      det.append(s, x);
      vs.append(det);
    }
    const lk = jurLinkOficial(j);
    if (lk) { const a = document.createElement("a"); a.href = lk.url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.className = "jur-oficial-lnk"; a.textContent = "↗ " + lk.nome; vs.append(a); }
  }
  $("btnJurBibEstVer").hidden = e.ver;
  $("btnJurBibEstAnt").disabled = e.i === 0;
  $("btnJurBibEstProx").disabled = e.i >= e.ids.length - 1;
  if ($("btnJurBibEstConferi")) $("btnJurBibEstConferi").hidden = !e.ver || jurSeloValido(j);
}

/* ✏️ editar a partir do estudo: abre o julgado no formulário (gaveta do tópico dele) e, ao fechar, volta a este ponto */
function jurBibEstudoEditar() {
  const e = jurBib.estudo;
  const j = e && jurDe(e.ids[e.i]);
  if (!j) return false;
  const tp = jurBibTopicosDe(j)[0];
  if (!tp) { try { uiAlert(t("jur_aud_editar_sem_topico")); } catch (x) {} return false; }
  const guardado = Object.assign({}, jurBib, { estudo: Object.assign({}, e, { ver: true }) });
  $("dlgJurBib").close();
  jurAbrir(tp.disciplina, tp.topico, "ler");
  jurEditar(j.id);
  jurVoltaPara = () => { jurBibAbrir(); Object.assign(jurBib, guardado); jurBibPintar(); };
  try { reg("JURIS", "estudo das teses: editar", jurTitulo(j)); } catch (x) {}
  return true;
}

/* ---- tela cheia (como o Domínio) ---- */
const JUR_BIB_CH_CHEIA = "eac_jur_bib_cheia";
let jurBibCheia = false;
function jurBibCheiaPreferida() { try { return localStorage.getItem(JUR_BIB_CH_CHEIA) !== "0"; } catch (e) { return true; } }
function jurBibCheiaTrocar(sim, lembrar) {
  jurBibCheia = sim === undefined ? !jurBibCheia : !!sim;
  const dlg = $("dlgJurBib");
  if (dlg && dlg.classList) dlg.classList.toggle("jur-bib-cheia", jurBibCheia);
  const b = $("btnJurBibCheia");
  if (b) { b.textContent = t(jurBibCheia ? "dom_cheia_sair" : "dom_cheia"); b.setAttribute("aria-pressed", String(jurBibCheia)); }
  if (jurBibCheia) { if (typeof telaCheiaPedir === "function") telaCheiaPedir("jurbib", () => { if (jurBibCheia) jurBibCheiaTrocar(false, false); }); }
  else if (typeof telaCheiaSair === "function") telaCheiaSair("jurbib");
  if (lembrar) { try { localStorage.setItem(JUR_BIB_CH_CHEIA, jurBibCheia ? "1" : "0"); } catch (e) {} }
  return jurBibCheia;
}

/* ---- os filtros de assunto e de etiqueta (só o que existe, com quantos) ---- */
function jurBibPintarFiltros(todos) {
  const sa = $("jurBibAssunto");
  if (sa) {
    sa.innerHTML = "";
    const op = (v, r, pai) => { const o = document.createElement("option"); o.value = v; o.textContent = r; (pai || sa).append(o); return o; };
    op("", t("jur_bib_assunto_todos"));
    const discs = new Map();
    (todos || []).forEach((j) => jurBibTopicosDe(j).forEach((x) => {
      const dk = jurChaveComparavel(x.disciplina || "—");
      if (!discs.has(dk)) discs.set(dk, { nome: x.disciplina || "—", n: 0, tops: new Map() });
      const D = discs.get(dk);
      D.n++;
      if (!D.tops.has(x.k)) D.tops.set(x.k, { nome: x.topico, n: 0 });
      D.tops.get(x.k).n++;
    }));
    [...discs.entries()].sort((a, b) => a[1].nome.localeCompare(b[1].nome)).forEach(([dk, D]) => {
      const g = document.createElement("optgroup");
      g.label = D.nome;
      op("d:" + dk, t("jur_bib_assunto_disc", { d: D.nome, n: D.n }), g);
      [...D.tops.entries()].sort((a, b) => a[1].nome.localeCompare(b[1].nome)).forEach(([k, T]) => op("t:" + k, T.nome + " (" + T.n + ")", g));
      sa.append(g);
    });
    sa.value = jurBib.assunto || "";
    if (sa.value !== (jurBib.assunto || "")) { jurBib.assunto = ""; sa.value = ""; }
  }
  const sg = $("jurBibTag");
  if (sg) {
    sg.innerHTML = "";
    const o0 = document.createElement("option"); o0.value = ""; o0.textContent = t("jur_bib_tag_todas"); sg.append(o0);
    jurTagsTodas().forEach((x) => { const o = document.createElement("option"); o.value = x.chave; o.textContent = "#" + x.nome + " (" + x.n + ")"; sg.append(o); });
    sg.value = jurBib.tag || "";
    if (sg.value !== (jurBib.tag || "")) { jurBib.tag = ""; sg.value = ""; }
  }
}

if (typeof document !== "undefined" && $("dlgJurBib")) {
  $("jurBibBusca").oninput = () => { jurBib.busca = $("jurBibBusca").value; jurBibPintar(); };
  $("jurBibTrib").onchange = () => { jurBib.trib = $("jurBibTrib").value; jurBibPintar(); };
  $("jurBibSit").onchange = () => { jurBib.sit = $("jurBibSit").value; jurBibPintar(); };
  $("jurBibGrupo").onchange = () => { jurBib.grupo = $("jurBibGrupo").value; jurBibPintar(); };
  if ($("jurBibAno")) $("jurBibAno").onchange = () => { jurBib.ano = $("jurBibAno").value; jurBib.anos = ""; jurBibPintar(); };
  /* (19.146.0) lista ou mapa */
  if ($("btnJurBibVistaLista")) $("btnJurBibVistaLista").onclick = () => jmpVistaTrocar("lista");
  if ($("btnJurBibVistaMapa")) $("btnJurBibVistaMapa").onclick = () => jmpVistaTrocar("mapa");
  if ($("jurBibRelator")) $("jurBibRelator").onchange = () => { jurBib.relator = $("jurBibRelator").value; jurBibPintar(); };
  if ($("jurBibOrdem")) $("jurBibOrdem").onchange = () => { jurBib.ordem = $("jurBibOrdem").value; jurBibPintar(); };
  if ($("btnJurBibLimpar")) $("btnJurBibLimpar").onclick = () => jurBibLimparFiltros();
  if ($("btnJurBibFiltros")) $("btnJurBibFiltros").onclick = () => jurBibFiltrosTrocar();
  $("btnJurBibCartoes").onclick = () => jurBibCartoes();
  $("btnJurBibDesfazer").onclick = () => jurBibDesfazer();
  $("btnJurBibEstudar").onclick = () => jurBibEstudarIniciar();
  $("btnJurBibEstVer").onclick = () => { if (jurBib.estudo) { jurBib.estudo.ver = true; jurBibPintar(); } };
  $("btnJurBibEstAnt").onclick = () => jurBibEstudoIr(-1);
  $("btnJurBibEstProx").onclick = () => jurBibEstudoIr(1);
  $("btnJurBibEstSair").onclick = () => jurBibEstudoSair();
  if ($("btnJurBibEstEditar")) $("btnJurBibEstEditar").onclick = () => jurBibEstudoEditar();
  if ($("btnJurBibEstConferi")) $("btnJurBibEstConferi").onclick = async () => { const e = jurBib.estudo; const j = e && jurDe(e.ids[e.i]); if (!j) return false; const r = await jurConferiNaFonte(j.id); jurBibPintar(); return r; };
  if ($("btnJurBibCheia")) $("btnJurBibCheia").onclick = () => jurBibCheiaTrocar(undefined, true);
  if ($("jurBibAssunto")) $("jurBibAssunto").onchange = () => { jurBib.assunto = $("jurBibAssunto").value; jurBibPintar(); };
  if ($("jurBibTag")) $("jurBibTag").onchange = () => { jurBib.tag = $("jurBibTag").value; jurBibPintar(); };
  /* sair da biblioteca devolve a tela cheia do navegador */
  if ($("dlgJurBib").addEventListener) $("dlgJurBib").addEventListener("close", () => { if (typeof telaCheiaSair === "function") telaCheiaSair("jurbib"); });
  /* teclado no estudo: ← anterior · → próxima · espaço/Enter mostra a tese */
  if ($("dlgJurBib").addEventListener) $("dlgJurBib").addEventListener("keydown", (ev) => {
    if (!jurBib || !jurBib.estudo || !ev) return;
    const alvo = ev.target && ev.target.tagName;
    if (/INPUT|TEXTAREA|SELECT/.test(alvo || "")) return;
    if (ev.key === "ArrowRight") { ev.preventDefault && ev.preventDefault(); jurBibEstudoIr(1); }
    else if (ev.key === "ArrowLeft") { ev.preventDefault && ev.preventDefault(); jurBibEstudoIr(-1); }
    else if ((ev.key === " " || ev.key === "Enter") && !jurBib.estudo.ver && alvo !== "BUTTON") { ev.preventDefault && ev.preventDefault(); jurBib.estudo.ver = true; jurBibPintar(); }
  });
  $("btnJurBibX").onclick = () => $("dlgJurBib").close();
  $("btnJurBibFechar").onclick = () => $("dlgJurBib").close();
  if ($("btnMatJurBib")) $("btnMatJurBib").onclick = () => jurBibAbrir();
  if ($("btnJurBib")) $("btnJurBib").onclick = () => { $("dlgJuris").close(); jurBibAbrir(); };
}

/* =====================================================================
 * JM4 — "VERIFICAR SE CONTINUAM VALENDO", na biblioteca de julgados (v18.42.0)
 * Vale para os julgados FILTRADOS (o filtro "a rever" junta os nunca verificados e os de mais de 180 dias). Dois passos,
 * como os outros pedidos: copiar o pedido · colar a resposta → conferir um a um (marcar/desmarcar, antes/depois da tese)
 * → aplicar, com desfazer.
 * ===================================================================== */
let jurAtualCtx = null;

function jurBibAtualIniciar(modo, ids) {
  const corrigir = modo === "corrigir";
  const unico = modo === "unico";
  /* (v18.62.0) "corrigir": os julgados COM PENDÊNCIA (os de um tópico, quando vem da gaveta; senão todos)
   * (v18.96.0) "unico": o passo 6 do Conferir julgados — só os que o catálogo não resolve, num pedido só */
  const L = unico ? (ids || []).map(jurDe).filter(Boolean)
    : corrigir ? jurComPendencia(jurLista()).filter((j) => !ids || ids.indexOf(j.id) >= 0) : jurBibFiltrados();
  if (!L.length) return false;
  jurAtualCtx = { ids: L.map((j) => j.id), pedido: "", lidos: null, recibo: null, modo: unico ? "unico" : corrigir ? "corrigir" : "atual" };
  jurBib.estudo = null;
  jurBib.atual = true;
  $("jurBibAtualResp").value = "";
  $("jurBibAtualPedidoTxt").hidden = true;
  $("jurBibAtualPedidoMsg").textContent = "";
  $("jurBibAtualFeito").textContent = "";
  $("btnJurBibAtualDesfazer").hidden = true;
  $("jurBibAtualIntro").textContent = unico
    ? t("jur_unico_intro", { n: L.length, l: L.map((j) => jurCitNome(j)).join("; ") })
    : corrigir
    ? t("jur_corrigir_intro", { n: L.length, l: L.map((j) => [j.tribunal, j.classe, j.numero].filter(Boolean).join(" ") + " (" + jurPendencias(j).map((p) => t("jur_pend_" + p)).join(", ") + ")").join("; ") })
    : t("jur_atual_intro", { n: L.length });
  try { reg("JURIS", corrigir ? "corrigir com IA: aberto" : "verificar atualidade: aberto", L.length + " julgados"); } catch (e) {}
  if (typeof jurIaMontar === "function") jurIaMontar("jurBibAtualIa", {
    id: "jurIaBib", rotulo: "conferir julgados (" + jurAtualCtx.modo + ")", destino: "jurBibAtualResp", busca: true,
    pedido: () => {
      const c = jurAtualCtx;
      if (!c) return "";
      const lista = c.ids.map(jurDe).filter(Boolean);
      c.pedido = c.modo === "unico" ? jurUnicoPedido(lista) : c.modo === "corrigir" ? jurCorrecaoPedido(lista) : jurAtualPedido(lista);
      return c.pedido;
    },
    depois: () => jurBibAtualLerResp(),
  });
  jurBibPintar();
  return true;
}
function jurBibAtualSair() { jurAtualCtx = null; jurBib.atual = false; jurBibPintar(); }

function jurBibAtualPedido() {
  const c = jurAtualCtx;
  if (!c) return "";
  const lista = c.ids.map(jurDe).filter(Boolean);
  c.pedido = c.modo === "unico" ? jurUnicoPedido(lista) : c.modo === "corrigir" ? jurCorrecaoPedido(lista) : jurAtualPedido(lista);
  $("jurBibAtualPedidoTxt").value = c.pedido;
  $("jurBibAtualPedidoTxt").hidden = false;
  $("jurBibAtualPedidoMsg").textContent = t("jur_atual_copiado");
  try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(c.pedido).catch(() => { $("jurBibAtualPedidoMsg").textContent = t("jur_atual_copiar_mao"); }); else $("jurBibAtualPedidoMsg").textContent = t("jur_atual_copiar_mao"); } catch (e) { $("jurBibAtualPedidoMsg").textContent = t("jur_atual_copiar_mao"); }
  return c.pedido;
}

function jurBibAtualLerResp() {
  const c = jurAtualCtx;
  if (!c) return null;
  const bruto = $("jurBibAtualResp").value;
  if (c.pedido && String(bruto).trim().slice(0, 100) === String(c.pedido).trim().slice(0, 100)) {
    c.lidos = { est: "pedido", itens: [] };
  } else {
    const L2 = c.ids.map(jurDe).filter(Boolean);
    c.lidos = c.modo === "unico" ? jurUnicoLer(bruto, L2) : c.modo === "corrigir" ? jurCorrecaoLer(bruto, L2) : jurAtualLer(bruto, L2);
  }
  jurBibAtualPintar();
  return c.lidos;
}

function jurBibAtualPintar() {
  const c = jurAtualCtx;
  if (!c) return;
  if (c.modo === "corrigir") { jurBibCorrigirPintar(); return; }
  if (c.modo === "unico") { jurBibUnicoPintar(); return; }
  const r = c.lidos || { est: "vazio", itens: [] };
  const sem = $("jurBibAtualSem");
  sem.className = "nota jur-cita-sem " + (r.est === "ok" ? "ok" : r.est === "vazio" ? "" : "erro");
  const n = (s) => r.itens.filter((x) => x.situacao === s).length;
  sem.textContent = r.est === "vazio" ? t("jur_atual_sem_vazio")
    : r.est === "pedido" ? t("jur_atual_sem_pedido")
    : r.est === "erro" ? t("jur_atual_sem_erro") + (r.erro ? " " + r.erro : "")
    : t("jur_atual_sem_ok", { n: r.itens.length, v: n("vigente"), m: n("alterada") + n("superada") + n("cancelada"), d: n("nao_sei") })
      + (r.faltam > 0 ? " " + t("jur_atual_sem_faltam", { n: r.faltam }) : "");
  const cx = $("jurBibAtualPrev");
  cx.innerHTML = "";
  r.itens.forEach((x, i) => {
    const it = document.createElement("div");
    it.className = "jur-atual-item sit-" + x.situacao;
    const cab = document.createElement("label");
    cab.className = "jur-cab";
    const ck = document.createElement("input");
    ck.type = "checkbox";
    ck.id = "jurAtualCk_" + i;
    ck.checked = x.marcado;
    ck.disabled = x.situacao === "nao_sei";
    ck.onchange = () => { x.marcado = ck.checked; jurBibAtualPintarAplicar(); };
    const nome = document.createElement("b");
    nome.textContent = [x.j.tribunal, jurIdentTexto(x.j)].filter(Boolean).join(" ");
    const s = document.createElement("span");
    s.className = "jur-sel jur-sit sit-" + x.situacao;
    s.textContent = t("jur_sit_" + x.situacao);
    cab.append(ck, nome, s);
    it.append(cab);
    if (x.explicacao || x.fonte) {
      const p = document.createElement("p");
      p.className = "nota";
      p.textContent = [x.explicacao, x.fonte ? t("jur_atual_fonte", { f: [x.fonte, x.data].filter(Boolean).join(" · ") }) : ""].filter(Boolean).join(" ");
      it.append(p);
    }
    if (x.muda) {
      const ant = document.createElement("div");
      ant.className = "jur-atual-antes";
      ant.textContent = t("jur_atual_antes") + " " + String(x.j.tese || "").trim();
      const dep = document.createElement("div");
      dep.className = "jur-atual-depois";
      dep.textContent = t("jur_atual_depois") + " " + x.teseAtual;
      it.append(ant, dep);
    }
    cx.append(it);
  });
  jurBibAtualPintarAplicar();
}
function jurBibAtualPintarAplicar() {
  const c = jurAtualCtx;
  const itens = (c && c.lidos && c.lidos.itens) || [];
  const corr = c && c.modo === "corrigir";
  const un = c && c.modo === "unico";
  const n = itens.filter((x) => x.marcado && (un ? true : corr ? x.mudancas.length : x.situacao !== "nao_sei")).length;
  const b = $("btnJurBibAtualAplicar");
  b.hidden = !itens.length;
  b.disabled = !n;
  b.textContent = t(un ? "jur_unico_aplicar" : corr ? "jur_corrigir_aplicar" : "jur_atual_aplicar", { n });
}
/* (v18.62.0) o antes × depois da correção, campo a campo; o repetido oferece "unir" */
function jurBibCorrigirPintar() {
  const c = jurAtualCtx;
  const r = c.lidos || { est: "vazio", itens: [] };
  const sem = $("jurBibAtualSem");
  sem.className = "nota jur-cita-sem " + (r.est === "ok" ? "ok" : r.est === "vazio" ? "" : "erro");
  sem.textContent = r.est === "vazio" ? t("jur_atual_sem_vazio")
    : r.est === "pedido" ? t("jur_atual_sem_pedido")
    : r.est === "erro" ? t("jur_atual_sem_erro") + (r.erro ? " " + r.erro : "")
    : t("jur_corrigir_sem_ok", { n: r.itens.length, m: r.itens.filter((x) => x.mudancas.length).length, k: r.itens.filter((x) => x.confere === "sim" && !x.mudancas.length).length })
      + (r.faltam > 0 ? " " + t("jur_atual_sem_faltam", { n: r.faltam }) : "");
  const cx = $("jurBibAtualPrev");
  cx.innerHTML = "";
  /* sem resposta ainda: os repetidos já podem ser unidos (a IA não resolve repetição) */
  const lista = c.ids.map(jurDe).filter(Boolean);
  const repetidos = lista.filter((j) => jurPendencias(j, jurLista()).indexOf("repetido") >= 0);
  const vistos = new Set();
  repetidos.forEach((j) => {
    const outro = jurIguaisA(j, jurLista())[0];
    if (!outro || vistos.has(outro.id) || vistos.has(j.id)) return;
    vistos.add(j.id); vistos.add(outro.id);
    const it = document.createElement("div");
    it.className = "jur-atual-item jur-corr-rep";
    const p = document.createElement("p");
    p.className = "nota";
    p.textContent = t("jur_corrigir_repetido", { n: [j.tribunal, j.classe, j.numero].filter(Boolean).join(" ") });
    const bu = document.createElement("button");
    bu.type = "button";
    bu.className = "btn-min";
    bu.id = "btnJurCorrUnir_" + j.id;
    bu.textContent = t("jur_corrigir_unir");
    bu.onclick = () => {
      /* fica o de tese mais longa (a regra de jurUnir); o outro some, sem perder texto nem tópicos */
      const [fica, vai] = String(j.tese || "").length >= String(outro.tese || "").length ? [j, outro] : [outro, j];
      jurUnir(fica.id, vai.id);
      c.ids = c.ids.filter((id) => id !== vai.id);
      try { reg("JURIS", "corrigir com IA: repetidos unidos", jurTitulo(fica)); } catch (e) {}
      $("jurBibAtualFeito").textContent = t("jur_corrigir_unido", { n: [fica.tribunal, fica.classe, fica.numero].filter(Boolean).join(" ") });
      try { jurRepintarTelas(); } catch (e) {}
      jurBibCorrigirPintar();
    };
    p.append(document.createTextNode(" "), bu);
    it.append(p);
    cx.append(it);
  });
  r.itens.forEach((x, i) => {
    const it = document.createElement("div");
    it.className = "jur-atual-item jur-corr-item";
    const cab = document.createElement("label");
    cab.className = "jur-cab";
    const ck = document.createElement("input");
    ck.type = "checkbox";
    ck.id = "jurCorrCk_" + i;
    ck.checked = x.marcado;
    ck.disabled = !x.mudancas.length;
    ck.onchange = () => { x.marcado = ck.checked; jurBibAtualPintarAplicar(); };
    const nome = document.createElement("b");
    nome.textContent = [x.j.tribunal, jurIdentTexto(x.j)].filter(Boolean).join(" ");
    const s = document.createElement("span");
    s.className = "jur-sel jur-corr-conf conf-" + x.confere;
    s.textContent = t("jur_corrigir_conf_" + x.confere) + (x.certeza ? " · " + t("jur_cn_certeza_" + x.certeza) : "");
    cab.append(ck, nome, s);
    it.append(cab);
    if (x.explicacao || x.fonte) {
      const p = document.createElement("p");
      p.className = "nota";
      p.textContent = [x.explicacao, x.fonte ? t("jur_atual_fonte", { f: x.fonte }) : ""].filter(Boolean).join(" ");
      it.append(p);
    }
    x.mudancas.forEach((m) => {
      const ant = document.createElement("div");
      ant.className = "jur-atual-antes";
      ant.textContent = t("jur_corrigir_campo_" + m.campo) + " — " + t("jur_corrigir_antes") + " " + (m.antes || "—");
      const dep = document.createElement("div");
      dep.className = "jur-atual-depois";
      dep.textContent = t("jur_corrigir_campo_" + m.campo) + " — " + t("jur_corrigir_depois") + " " + m.depois;
      it.append(ant, dep);
    });
    if (!x.mudancas.length) {
      const p = document.createElement("p");
      p.className = "nota";
      p.textContent = t(x.confere === "sim" ? "jur_corrigir_nada_ok" : "jur_corrigir_nada");
      it.append(p);
    }
    cx.append(it);
  });
  jurBibAtualPintarAplicar();
}

function jurBibAtualAplicar() {
  const c = jurAtualCtx;
  if (!c || !c.lidos || !c.lidos.itens) return null;
  const corr = c.modo === "corrigir";
  if (c.modo === "unico") {
    const ru = jurUnicoAplicar(c.lidos.itens);
    c.recibo = ru;
    const nT = (ru.corr || []).length + (ru.atual || []).length;
    try { reg("JURIS", "conferir julgados · IA: aplicado", (ru.corr || []).length + " correções · " + (ru.atual || []).length + " vigências"); } catch (e) {}
    $("jurBibAtualFeito").textContent = t("jur_unico_feito", { c: (ru.corr || []).length, v: (ru.atual || []).length });
    $("btnJurBibAtualDesfazer").hidden = !nT;
    c.lidos = null;
    $("jurBibAtualResp").value = "";
    jurBibAtualPintar();
    try { jurRepintarTelas(); } catch (e) {}
    return ru;
  }
  const rec = corr ? jurCorrecaoAplicar(c.lidos.itens) : jurAtualAplicar(c.lidos.itens);
  c.recibo = rec;
  const mud = corr ? c.lidos.itens.filter((x) => x.marcado && x.mudancas.some((m) => m.campo === "tese")).length
    : c.lidos.itens.filter((x) => x.marcado && x.muda).length;
  try { reg("JURIS", corr ? "corrigir com IA: aplicado" : "verificar atualidade: aplicado", rec.length + " julgados · " + mud + " tese(s) trocada(s)"); } catch (e) {}
  $("jurBibAtualFeito").textContent = t(corr ? "jur_corrigir_feito" : "jur_atual_feito", { n: rec.length, m: mud });
  $("btnJurBibAtualDesfazer").hidden = !rec.length;
  c.lidos = null;
  $("jurBibAtualResp").value = "";
  jurBibAtualPintar();
  try { jurRepintarTelas(); } catch (e) {}
  return rec;
}
function jurBibAtualDesfazer() {
  const c = jurAtualCtx;
  if (!c || !c.recibo) return 0;
  const n = c.modo === "unico" ? jurUnicoDesfazer(c.recibo) : jurAtualDesfazer(c.recibo);
  c.recibo = null;
  $("btnJurBibAtualDesfazer").hidden = true;
  $("jurBibAtualFeito").textContent = t("jur_atual_desfeito", { n });
  try { reg("JURIS", "verificar atualidade: desfeito", n + " julgados"); } catch (e) {}
  try { jurRepintarTelas(); } catch (e) {}
  return n;
}

/* o selo da situação (para a gaveta, a biblioteca e a prévia da citação): só quando a tese não é (só) o que vale hoje */
function jurSeloSituacao(j) {
  if (!jurForaDeVigor(j)) return null;
  const s = document.createElement("span");
  s.className = "jur-sel jur-sit sit-" + j.situacao;
  s.textContent = t("jur_sit_" + j.situacao);
  s.title = t("jur_sit_selo_aj", { f: j.situacaoFonte || "—", n: j.situacaoNota || "", d: j.conferidoEm ? j.conferidoEm.split("-").reverse().join("/") : "—" })
    + (j.teseAnterior ? " " + t("jur_sit_tese_antiga", { t: j.teseAnterior }) : "");
  return s;
}

if (typeof document !== "undefined" && $("jurBibAtual")) {
  $("btnJurBibAtual").onclick = () => jurBibAtualIniciar();
  if ($("btnJurBibCorrigir")) $("btnJurBibCorrigir").onclick = () => jurBibAtualIniciar("corrigir");
  /* (v18.95.0) auditoria pelo catálogo oficial, passo a passo */
  if ($("btnJurBibAuditar")) $("btnJurBibAuditar").onclick = () => jurAudAbrir(jurBibFiltrados().map((j) => j.id));
  if ($("btnJurBibConferir")) $("btnJurBibConferir").onclick = () => jurAudAbrir(jurBibFiltrados().map((j) => j.id));
  if ($("btnJurAudSeguir")) $("btnJurAudSeguir").onclick = () => jurAudPassoRepetidos();
  if ($("btnJurAudX")) $("btnJurAudX").onclick = () => $("dlgJurAud").close();
  if ($("btnJurAudFechar")) $("btnJurAudFechar").onclick = () => $("dlgJurAud").close();
  if ($("btnJurAudDesfazer")) $("btnJurAudDesfazer").onclick = () => jurAudDesfazer();
  $("btnJurBibAtualPedido").onclick = () => jurBibAtualPedido();
  $("jurBibAtualResp").oninput = () => jurBibAtualLerResp();
  $("btnJurBibAtualAplicar").onclick = () => jurBibAtualAplicar();
  $("btnJurBibAtualDesfazer").onclick = () => jurBibAtualDesfazer();
  $("btnJurBibAtualSair").onclick = () => jurBibAtualSair();
}

/* JM5 — os destinos possíveis de um julgado do lote: os tópicos do(s) edital(is) que têm o tópico aberto (sem edital,
 * os tópicos da estante). O aberto vem primeiro. Cada um: {chave, disciplina, topico}. */
function jurCandidatosDestino(atual) {
  const vistos = new Set(), out = [];
  const porDest = (disciplina, topico) => {
    if (!disciplina || !topico) return;
    const chave = typeof matChave === "function" ? matChave(disciplina, topico) : (disciplina + "›" + topico).toLowerCase();
    const k = jurChaveComparavel(chave);
    if (vistos.has(k)) return;
    vistos.add(k);
    out.push({ chave, disciplina, topico });
  };
  if (atual) porDest(atual.disciplina, atual.nome);
  const kAtual = atual ? jurChaveComparavel(atual.chave) : "";
  let achouEdital = false;
  (typeof editais !== "undefined" && Array.isArray(editais) ? editais : []).forEach((e) => {
    let r = null;
    try { r = lerEdital(e.texto || ""); } catch (x) { return; }
    const ds = (r && r.disciplinas) || [];
    const tem = ds.some((d) => (d.topicos || []).some((tp) => jurChaveComparavel(matChave(d.nome, tp.nome)) === kAtual));
    if (!tem) return;
    achouEdital = true;
    ds.forEach((d) => (d.topicos || []).forEach((tp) => porDest(d.nome, tp.nome)));
  });
  if (!achouEdital && typeof matListaCheia === "function") matListaCheia().forEach((x) => porDest(x.disciplina, x.topico));
  return out;
}


/* =====================================================================
 * (v18.95.0) O SELO DE QUALIDADE NA TELA, A PRÉVIA OFICIAL E A AUDITORIA PELO CATÁLOGO
 * O motor está em juris-catalogo.js; aqui só o desenho e os botões.
 * ===================================================================== */
function jurQualidadeChip(q) {
  const s = document.createElement("span");
  s.className = "jur-sel jur-q jur-q-" + q.nivel;
  s.setAttribute("role", "button");
  s.setAttribute("tabindex", "0");
  s.textContent = JUR_Q_ICONE[q.nivel] + " " + t("jur_q_" + q.nivel);
  s.title = (q.motivos || []).map((m) => "• " + m.txt).join("\n") || t("jur_q_" + q.nivel + "_aj");
  return s;
}

/* antes × depois, palavra a palavra (o que sai riscado, o que entra sublinhado) */
function jurDiffEl(antes, depois) {
  const d = document.createElement("div");
  d.className = "jur-diff";
  jurDiffPalavras(antes, depois).forEach((p, i) => {
    if (i) d.append(" ");
    const el = document.createElement(p.t === "-" ? "del" : p.t === "+" ? "ins" : "span");
    el.textContent = p.s;
    d.append(el);
  });
  return d;
}

function jurQualidadePainel(j, q) {
  const p = document.createElement("div");
  p.className = "jur-qpainel jur-q-" + q.nivel;
  p.hidden = true;
  const tit = document.createElement("div");
  tit.className = "jur-qpainel-tit";
  tit.textContent = JUR_Q_ICONE[q.nivel] + " " + t("jur_q_" + q.nivel + "_aj");
  p.append(tit);
  const ul = document.createElement("ul");
  (q.motivos || []).forEach((m) => { const li = document.createElement("li"); li.textContent = m.txt; ul.append(li); });
  p.append(ul);
  const of = q.oficial && q.oficial.item;
  if (of && String(of.tese || "").trim() && String(j.tese || "").trim() && jurCatComparar(j.tese, of.tese) !== "igual") {
    const r = document.createElement("div");
    r.className = "jur-cita-rot";
    r.textContent = t("jur_q_diff_rot", { t: jurCatNome(of) });
    p.append(r, jurDiffEl(j.tese, of.tese));
  }
  const bts = document.createElement("div");
  bts.className = "qm-bts";
  const bt = (rot, aj, cls, fn, id) => { const b = document.createElement("button"); b.type = "button"; b.className = "btn-min " + (cls || ""); b.textContent = rot; b.title = aj || ""; if (id) b.id = id; b.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); return fn(); }; bts.append(b); return b; };
  const lk = jurLinkOficial(j);
  if (lk) {
    const a = document.createElement("a");
    a.href = lk.url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.className = "btn-min jur-oficial-lnk";
    a.textContent = "↗ " + lk.nome;
    bts.append(a);
  }
  if (of && String(of.tese || "").trim() && jurCatComparar(j.tese, of.tese) === "diferente")
    bt(t("jur_q_usar_oficial"), t("jur_q_usar_oficial_aj"), "btn-min-ok", () => jurUsarTeseOficial(j.id), "btnJurQOficial_" + j.id);
  if (q.nivel !== "oficial" && q.nivel !== "conferido" && String(j.tese || "").trim())
    bt(t("jur_q_conferi"), t("jur_q_conferi_aj"), "", () => jurConferiNaFonte(j.id), "btnJurQConferi_" + j.id);
  if (jurSeloValido(j)) bt(t("jur_q_tirar"), t("jur_q_tirar_aj"), "", () => { jurSeloTirar(j.id); try { reg("JURIS", "selo de qualidade tirado", jurTitulo(j)); } catch (e) {} jurPintarLista(); try { jurRepintarTelas(); } catch (e) {} });
  bt("✏️ " + t("jur_mais_editar"), t("jur_ed"), "", () => jurEditar(j.id), "btnJurQEditar_" + j.id);
  p.append(bts);
  return p;
}

/* "✓ conferi na fonte": a pessoa leu a página oficial e a tese é aquela — selo azul, preso a este texto */
async function jurConferiNaFonte(id) {
  const j = jurDe(id);
  if (!j) return false;
  const ok = await uiConfirm(t("jur_q_conferi_conf", { j: jurCitNome(j) }));
  if (!ok) return false;
  jurSeloConceder(id, "pessoa", t("jur_q_fonte_pessoa"));
  try { reg("JURIS", "selo: conferido na fonte pela pessoa", jurTitulo(j)); } catch (e) {}
  try { jurPintarLista(); } catch (e) {}
  try { jurRepintarTelas(); } catch (e) {}
  try { toastMsg(t("jur_q_conferi_feito"), 4000); } catch (e) {}
  return true;
}

/* trocar a tese pela do catálogo, num julgado só: a de antes vai para teseAnterior (dá para voltar editando) */
async function jurUsarTeseOficial(id) {
  const j = jurDe(id);
  const of = j && jurCatDoJulgado(j);
  if (!of || !of.item || !of.item.tese) return false;
  const ok = await uiConfirm(t("jur_q_usar_conf", { j: jurCitNome(j), o: of.item.tese }));
  if (!ok) return false;
  jurGravar({ id, teseAnterior: j.tese || "", tese: of.item.tese });
  jurSeloConceder(id, "oficial", t("jur_q_fonte_cat", { t: jurCatNome(of.item), d: jurDataBr(jurCat && jurCat.geradoEm) || "—" }));
  try { reg("JURIS", "tese trocada pela oficial do catálogo", jurTitulo(j) + " → " + jurCatNome(of.item)); } catch (e) {}
  try { jurPintarLista(); } catch (e) {}
  try { jurRepintarTelas(); } catch (e) {}
  return true;
}

/* guardar, da prévia de uma citação, a tese oficial do catálogo no tópico do texto */
async function jurCitGuardarOficial(c, it, base) {
  if (!it || !base || !base.disciplina || !base.topico) return null;
  const ok = await uiConfirm(t("jur_cit_guardar_oficial_conf", { t: jurCatNome(it), p: base.topico }));
  if (!ok) return null;
  const chave = jurCitChave(base);
  const g = jurGravar({
    tribunal: it.tribunal, classe: it.classe, numero: it.numero, tese: it.tese,
    data: it.data || "", orgao: it.orgao || "", relator: it.relator || "", fonte: it.fonte || "",
    precedentes: (it.paradigmas || []).join("; "), situacao: it.situacao && it.situacao !== "vigente" ? it.situacao : "",
    categoria: typeof jurCategoria === "function" ? jurCategoria(it.classe) : "", topicos: [chave], aConferir: [],
  });
  if (!g) return null;
  jurLigar(g.id, chave, base.disciplina, base.topico);
  jurSeloConceder(g.id, "oficial", t("jur_q_fonte_cat", { t: jurCatNome(it), d: jurDataBr(jurCat && jurCat.geradoEm) || "—" }));
  try { reg("JURIS", "julgado guardado do catálogo oficial (prévia)", jurCatNome(it) + " · " + base.topico); } catch (e) {}
  try { jurRepintarTelas(); } catch (e) {}
  try { if (typeof base.aoVoltar === "function") base.aoVoltar(); } catch (e) {}
  jurCitPreviewAbrir(c, { julgado: jurDe(g.id), via: "eh" }, base);
  return g;
}

/* a qualidade da coleção na biblioteca: um botão por selo, com a contagem; tocar filtra */
function jurBibPintarQualidade(todos) {
  const cx = $("jurBibQualidade");
  if (!cx) return;
  cx.innerHTML = "";
  const n = {};
  (todos || jurLista()).forEach((j) => { const q = jurQualidade(j, { lista: todos }).nivel; n[q] = (n[q] || 0) + 1; });
  const rot = document.createElement("span");
  rot.className = "nota";
  rot.textContent = t("jur_q_rot") + " ";
  cx.append(rot);
  JUR_Q_ORDEM.forEach((nv) => {
    if (!n[nv]) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-min jur-q jur-q-" + nv + (jurBib.sit === "q_" + nv ? " ativo" : "");
    b.id = "btnJurBibQ_" + nv;
    b.textContent = JUR_Q_ICONE[nv] + " " + t("jur_q_" + nv) + " · " + n[nv];
    b.title = t("jur_q_" + nv + "_aj");
    b.onclick = () => { jurBib.sit = jurBib.sit === "q_" + nv ? "" : "q_" + nv; if ($("jurBibSit")) $("jurBibSit").value = jurBib.sit; jurBibPintar(); };
    cx.append(b);
  });
}

/* ---------- A AUDITORIA, PASSO A PASSO ----------
 * 1 carregar o catálogo (com a barra de progresso) · 2 comparar · 3 revisar um a um · 4 gravar · 5 pronto (desfazer).
 * Cada passo diz o que está acontecendo; nada é gravado antes do passo 4, e o passo 4 pede confirmação. */
let jurAud = null;      /* { ids, aud, decisoes, passo } */

function jurAudPasso(n, msg, pct) {
  jurAud.passo = n;
  if ($("jurAudPassos")) [...$("jurAudPassos").children].forEach((li, i) => { li.className = i + 1 < n ? "feito" : i + 1 === n ? "atual" : ""; });
  if ($("jurAudEtapa")) $("jurAudEtapa").textContent = msg || "";
  if ($("jurAudProg")) {
    if (pct == null) { $("jurAudProg").removeAttribute("value"); }
    else $("jurAudProg").value = Math.max(0, Math.min(100, pct));
  }
}
const jurAudTique = () => new Promise((r) => setTimeout(r, 0));

async function jurAudAbrir(ids) {
  if (!$("dlgJurAud")) return false;
  jurAud = { ids: (ids || jurLista().map((j) => j.id)).slice(), aud: null, decisoes: {}, passo: 0 };
  $("jurAudLista").innerHTML = "";
  $("jurAudResumo").textContent = "";
  $("btnJurAudAplicar").hidden = true;
  $("btnJurAudDesfazer").hidden = !jurCatReciboLer();
  $("btnJurAudDesfazer").textContent = t("jur_aud_desfazer");
  abrirModal("dlgJurAud");
  try { reg("JURIS", "auditoria pelo catálogo aberta", jurAud.ids.length + " julgados"); } catch (e) {}
  /* 1 · catálogo */
  jurAudPasso(1, t("jur_aud_e_baixando", { p: "" }), 0);
  try {
    await jurCatCarregar((o) => {
      if (o.fase === "baixando") {
        const pct = o.total ? Math.round(o.feito / o.total * 100) : null;
        jurAudPasso(1, t("jur_aud_e_baixando", { p: o.total ? pct + "% · " + Math.round(o.feito / 1024) + " de " + Math.round(o.total / 1024) + " KB" : Math.round(o.feito / 1024) + " KB" }), pct);
      } else if (o.fase === "lendo") jurAudPasso(1, t("jur_aud_e_lendo"), 100);
    });
  } catch (e) {
    /* sem o catálogo (sem internet e ainda não guardado): dá para tentar de novo ou seguir sem ele (repetidos e IA) */
    jurAudPasso(1, t("jur_aud_e_erro", { e: String(e && e.message || e) }), 0);
    $("btnJurAudAplicar").hidden = false;
    $("btnJurAudAplicar").disabled = false;
    $("btnJurAudAplicar").textContent = t("jur_aud_tentar");
    $("btnJurAudAplicar").onclick = () => jurAudAbrir(jurAud.ids);
    if ($("btnJurAudSeguir")) { $("btnJurAudSeguir").hidden = false; $("btnJurAudSeguir").textContent = t("jur_aud_sem_catalogo"); }
    return false;
  }
  /* 2 · comparar */
  const lista = jurAud.ids.map(jurDe).filter(Boolean);
  jurAudPasso(2, t("jur_aud_e_comparando", { a: 0, n: lista.length }), 0);
  await jurAudTique();
  jurAud.aud = jurCatAuditar(lista, (o) => jurAudPasso(2, t("jur_aud_e_comparando", { a: o.feito, n: o.total }), Math.round(o.feito / o.total * 100)));
  jurAud.aud.linhas.forEach((l) => { if (l.sugestao) jurAud.decisoes[l.id] = l.sugestao; });
  jurAud.plano = jurConferirPlano(lista);
  /* 3 · revisar */
  jurAudPintarRevisao();
  return true;
}

function jurAudPendentes() {
  return jurAud.aud.linhas.filter((l) => l.estado === "difere" && !jurAud.decisoes[l.id]).length;
}

function jurAudPintarRevisao() {
  const a = jurAud.aud;
  const falta = jurAudPendentes();
  jurAudPasso(3, falta ? t("jur_aud_e_revisar", { n: falta }) : t("jur_aud_e_revisado"), 100);
  $("jurAudResumo").textContent = t("jur_aud_resumo", { n: a.total, c: a.confere, d: a.difere, f: a.fora + a.outros, g: jurDataBr(a.geradoEm) || "—" });
  const box = $("jurAudLista");
  box.innerHTML = "";
  const grupo = (titulo, linhas, aberto) => {
    if (!linhas.length) return;
    const d = document.createElement("details");
    d.className = "jur-aud-grupo";
    d.open = !!aberto;
    const s = document.createElement("summary");
    s.textContent = titulo + " (" + linhas.length + ")";
    d.append(s);
    linhas.forEach((l) => d.append(jurAudItem(l)));
    box.append(d);
  };
  const L = a.linhas;
  grupo(t("jur_aud_g_difere"), L.filter((l) => l.estado === "difere"), true);
  grupo(t("jur_aud_g_confere"), L.filter((l) => l.estado === "confere"), false);
  grupo(t("jur_aud_g_outros"), L.filter((l) => /composto|ambiguo|sem_tese_oficial/.test(l.estado)), false);
  grupo(t("jur_aud_g_fora"), L.filter((l) => l.estado === "fora"), false);
  const n = Object.keys(jurAud.decisoes).filter((k) => jurAud.decisoes[k]).length;
  const bA = $("btnJurAudAplicar");
  bA.hidden = false;
  bA.disabled = !n;
  bA.textContent = t("jur_aud_aplicar", { n });
  bA.onclick = () => jurAudAplicar();
  if ($("btnJurAudSeguir")) { $("btnJurAudSeguir").hidden = false; $("btnJurAudSeguir").textContent = t("jur_aud_seguir"); }
}

function jurAudItem(l) {
  const j = l.j;
  const d = document.createElement("div");
  d.className = "jur-aud-item jur-aud-" + l.estado;
  d.id = "jurAudItem_" + j.id;
  const cab = document.createElement("div");
  cab.className = "jur-aud-cab";
  const nome = document.createElement("b");
  nome.textContent = jurCitNome(j) + (l.of ? " → " + jurCatNome(l.of) : "");
  cab.append(nome);
  if (l.of && jurCatUrl(l.of)) { const a = document.createElement("a"); a.href = jurCatUrl(l.of); a.target = "_blank"; a.rel = "noopener noreferrer"; a.className = "jur-oficial-lnk"; a.textContent = " ↗ " + t("jur_q_pagina_oficial"); cab.append(a); }
  d.append(cab);
  if (l.estado === "difere" || l.cmp === "forma") {
    const r = document.createElement("div");
    r.className = "jur-cita-rot";
    r.textContent = l.cmp === "forma" ? t("jur_aud_so_forma") : l.cmp === "vazia" ? t("jur_aud_vazia") : t("jur_aud_diff_rot");
    d.append(r, jurDiffEl(j.tese, l.of.tese));
  } else if (l.estado === "confere") {
    const r = document.createElement("div");
    r.className = "nota";
    r.textContent = t("jur_aud_igual");
    d.append(r);
  }
  (l.avisos || []).forEach((x) => { const p = document.createElement("div"); p.className = "nota jur-aud-aviso"; p.textContent = "⚠ " + x; d.append(p); });
  const metas = Object.keys(l.meta || {});
  if (metas.length) {
    const p = document.createElement("div");
    p.className = "nota";
    p.textContent = t("jur_aud_meta", { c: metas.map((k) => (typeof jurNomeCampo === "function" ? jurNomeCampo(k) : k) + ": " + l.meta[k]).join(" · ") });
    d.append(p);
  }
  if (l.of && (l.estado === "difere" || l.estado === "confere")) {
    const bts = document.createElement("div");
    bts.className = "jur-aud-escolha";
    bts.setAttribute("role", "radiogroup");
    const ops = l.estado === "confere"
      ? [["selo", t("jur_aud_op_selo")], ["", t("jur_aud_op_pular")]]
      : (l.outroTribunal ? [["tribunal", t("jur_aud_op_tribunal", { b: l.outroTribunal.tribunal })]] : [])
        .concat([["oficial", t(l.outroAssunto || l.outroTribunal ? "jur_aud_op_oficial_assunto" : "jur_aud_op_oficial")], ["manter", t("jur_aud_op_manter")], ["", t("jur_aud_op_depois")]]);
    ops.forEach(([v, rot]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn-min" + ((jurAud.decisoes[j.id] || "") === v ? " ativo" : "");
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", (jurAud.decisoes[j.id] || "") === v ? "true" : "false");
      b.id = "jurAudOp_" + (v || "nada") + "_" + j.id;
      b.textContent = rot;
      b.onclick = () => { jurAud.decisoes[j.id] = v; jurAudPintarRevisao(); };
      bts.append(b);
    });
    /* corrigir à mão (número, tribunal, texto): abre o julgado no formulário, no tópico dele */
    if (l.estado === "difere") {
      const ed = document.createElement("button");
      ed.type = "button";
      ed.className = "btn-min";
      ed.id = "jurAudEditar_" + j.id;
      ed.textContent = "✏️ " + t("jur_aud_op_editar");
      ed.title = t("jur_aud_op_editar_aj");
      ed.onclick = () => jurAudEditar(j.id);
      bts.append(ed);
    }
    d.append(bts);
  }
  return d;
}

/* abrir o julgado para corrigir à mão: fecha a auditoria (nada gravado) e abre a gaveta do tópico dele no formulário */
function jurAudEditar(id) {
  const j = jurDe(id);
  if (!j) return false;
  const ch = (j.topicos || [])[0];
  const r = ch && typeof jurRotuloDe === "function" ? jurRotuloDe(j, ch) : null;
  if (!r || !r.topico) { try { uiAlert(t("jur_aud_editar_sem_topico")); } catch (e) {} return false; }
  try { $("dlgJurAud").close(); } catch (e) {}
  try { if ($("dlgJurBib") && $("dlgJurBib").open) $("dlgJurBib").close(); } catch (e) {}
  jurAbrir(r.disciplina, r.topico, "ler");
  jurEditar(id);
  try { reg("JURIS", "auditoria: julgado aberto para corrigir à mão", jurTitulo(j)); } catch (e) {}
  return true;
}

/* 4 · gravar (com confirmação que diz o que vai acontecer) e 5 · pronto */
async function jurAudAplicar() {
  const a = jurAud.aud, dec = jurAud.decisoes;
  const ids = Object.keys(dec).filter((k) => dec[k]);
  if (!ids.length) return false;
  const conta = (v) => ids.filter((k) => dec[k] === v).length;
  const linhas = a.linhas.filter((l) => dec[l.id]);
  const nSit = linhas.filter((l) => l.situacao).length;
  const nMeta = linhas.reduce((s, l) => s + Object.keys(l.meta || {}).length, 0);
  const nAss = linhas.filter((l) => l.outroAssunto && dec[l.id] === "oficial").length;
  const ok = await uiConfirm((nAss ? "⚠ " + t("jur_aud_conf_assunto", { n: nAss }) + "\n\n" : "")
    + t("jur_aud_conf", { o: conta("oficial"), s: conta("selo"), m: conta("manter"), t: conta("tribunal"), x: nSit, c: nMeta, p: jurAudPendentes() }));
  if (!ok) { jurAudPasso(3, t("jur_aud_e_cancelado"), 100); return false; }
  jurAudPasso(4, t("jur_aud_e_gravando", { a: 0, n: ids.length }), 0);
  await jurAudTique();
  const r = jurCatAplicar(a, dec, {}, (o) => jurAudPasso(4, t("jur_aud_e_gravando", { a: o.feito, n: o.total }), Math.round(o.feito / o.total * 100)));
  $("btnJurAudAplicar").hidden = true;
  $("btnJurAudDesfazer").hidden = false;
  $("jurAudLista").innerHTML = "";
  jurAudPassoRepetidos(t("jur_aud_e_pronto", { o: r.feitos.oficial || 0, s: r.feitos.selo || 0, m: r.feitos.manter || 0, t: r.feitos.tribunal || 0 }));
  try { jurRepintarTelas(); } catch (e) {}
  try { if ($("dlgJurBib") && $("dlgJurBib").open) jurBibPintar(); } catch (e) {}
  return r;
}

async function jurAudDesfazer() {
  const r = jurCatReciboLer();
  if (!r) return 0;
  const ok = await uiConfirm(t("jur_aud_desfazer_conf", { n: r.itens.length, d: new Date(r.em).toLocaleString() }));
  if (!ok) return 0;
  const n = jurCatDesfazer();
  if (jurAud) jurAudPasso(5, t("jur_aud_e_desfeito", { n }), 100);
  $("btnJurAudDesfazer").hidden = true;
  try { jurRepintarTelas(); } catch (e) {}
  try { if ($("dlgJurBib") && $("dlgJurBib").open) jurBibPintar(); } catch (e) {}
  return n;
}


/* ---------- (v18.96.0) O FLUXO ÚNICO: PASSO 5 (repetidos) E PASSO 6 (a IA para o resto) ---------- */
function jurAudPassoRepetidos(antes) {
  if (!jurAud) return false;
  const lista = jurAud.ids.map(jurDe).filter(Boolean);
  jurAud.plano = jurConferirPlano(lista);
  const pares = jurAud.plano.pares.filter(([a, b]) => jurDe(a) && jurDe(b));
  jurAudPasso(5, (antes ? antes + " " : "") + (pares.length ? t("jur_aud_e_repetidos", { n: pares.length }) : t("jur_aud_e_sem_repetidos")), 100);
  $("btnJurAudAplicar").hidden = true;
  if ($("btnJurAudSeguir")) $("btnJurAudSeguir").hidden = true;
  const box = $("jurAudLista");
  box.innerHTML = "";
  pares.forEach(([a, b]) => {
    const A = jurDe(a), B = jurDe(b);
    const d = document.createElement("div");
    d.className = "jur-aud-item jur-aud-rep";
    d.id = "jurAudRep_" + A.id;
    const p = document.createElement("div");
    p.innerHTML = "";
    const nome = document.createElement("b");
    nome.textContent = jurCitNome(A) + "  ≡  " + jurCitNome(B);
    p.append(nome);
    d.append(p);
    [A, B].forEach((x) => { const q = document.createElement("div"); q.className = "nota"; q.textContent = "• " + jurCitNome(x) + ": " + String(x.tese || x.resumo || "—").slice(0, 220); d.append(q); });
    const bt = document.createElement("button");
    bt.type = "button";
    bt.className = "btn-min";
    bt.id = "btnJurAudUnir_" + A.id;
    bt.textContent = t("jur_aud_unir");
    bt.title = t("jur_aud_unir_aj");
    bt.onclick = async () => {
      const [fica, vai] = String(A.tese || "").length >= String(B.tese || "").length ? [A, B] : [B, A];
      const ok = await uiConfirm(t("jur_aud_unir_conf", { a: jurCitNome(fica), b: jurCitNome(vai) }));
      if (!ok) return false;
      jurUnir(fica.id, vai.id);
      jurAud.ids = jurAud.ids.filter((x) => x !== vai.id);
      try { reg("JURIS", "conferir julgados: repetidos unidos", jurCitNome(fica) + " ← " + jurCitNome(vai)); } catch (e) {}
      try { jurRepintarTelas(); } catch (e) {}
      jurAudPassoRepetidos();
      return true;
    };
    d.append(bt);
    box.append(d);
  });
  /* o passo 6: só o que o catálogo não resolve e ainda não tem selo */
  const ia = jurConferirPlano(jurAud.ids.map(jurDe).filter(Boolean)).ia;
  const seguir = document.createElement("div");
  seguir.className = "jur-aud-seguir";
  const txt = document.createElement("p");
  txt.className = "nota";
  txt.textContent = ia.length ? t("jur_aud_ia_resto", { n: ia.length, l: ia.map((id) => jurCitNome(jurDe(id))).join("; ") }) : t("jur_aud_ia_nada");
  seguir.append(txt);
  if (ia.length) {
    const b6 = document.createElement("button");
    b6.type = "button";
    b6.className = "btn-min btn-min-ok";
    b6.id = "btnJurAudIA";
    b6.textContent = t("jur_aud_ia_btn", { n: ia.length });
    b6.onclick = () => jurAudPassoIA(ia);
    seguir.append(b6);
  }
  box.append(seguir);
  return pares.length;
}

/* passo 6: fecha a janela do fluxo e abre, na biblioteca, o pedido único à IA só com o resto */
function jurAudPassoIA(ids) {
  jurAudPasso(6, t("jur_aud_e_ia", { n: ids.length }), 100);
  try { $("dlgJurAud").close(); } catch (e) {}
  if (!($("dlgJurBib") && $("dlgJurBib").open)) jurBibAbrir();
  return jurBibAtualIniciar("unico", ids);
}

/* o que a IA respondeu, julgado a julgado: vigência + texto + campos, com o antes × depois por palavra */
function jurBibUnicoPintar() {
  const c = jurAtualCtx;
  const r = c.lidos || { est: "vazio", itens: [] };
  const sem = $("jurBibAtualSem");
  sem.className = "nota jur-cita-sem " + (r.est === "ok" ? "ok" : r.est === "vazio" ? "" : "erro");
  sem.textContent = r.est === "vazio" ? t("jur_atual_sem_vazio")
    : r.est === "pedido" ? t("jur_atual_sem_pedido")
    : r.est === "erro" ? t("jur_atual_sem_erro") + (r.erro ? " " + r.erro : "")
    : t("jur_unico_sem_ok", { n: r.itens.length }) + (r.faltam > 0 ? " " + t("jur_atual_sem_faltam", { n: r.faltam }) : "");
  const cx = $("jurBibAtualPrev");
  cx.innerHTML = "";
  r.itens.forEach((o, i) => {
    const it = document.createElement("div");
    it.className = "jur-atual-item";
    const cab = document.createElement("label");
    cab.className = "jur-cab";
    const ck = document.createElement("input");
    ck.type = "checkbox";
    ck.id = "jurUnicoCk_" + i;
    ck.checked = o.marcado;
    ck.onchange = () => { o.marcado = ck.checked; jurBibAtualPintarAplicar(); };
    const nome = document.createElement("b");
    nome.textContent = jurCitNome(o.j);
    cab.append(ck, nome);
    if (o.atual) { const s = document.createElement("span"); s.className = "jur-sel jur-sit sit-" + o.atual.situacao; s.textContent = t("jur_sit_" + o.atual.situacao); cab.append(" ", s); }
    if (o.corr && o.corr.certeza) { const s = document.createElement("span"); s.className = "jur-sel"; s.textContent = t("jur_cn_certeza_" + o.corr.certeza); cab.append(" ", s); }
    it.append(cab);
    const expl = [o.corr && o.corr.explicacao, o.atual && o.atual.explicacao].filter(Boolean).filter((x, k, a) => a.indexOf(x) === k).join(" ");
    const fonte = [o.corr && o.corr.fonte, o.atual && o.atual.fonte].filter(Boolean).filter((x, k, a) => a.indexOf(x) === k).join(" · ");
    if (expl || fonte) { const p = document.createElement("p"); p.className = "nota"; p.textContent = [expl, fonte ? t("jur_atual_fonte", { f: fonte }) : ""].filter(Boolean).join(" "); it.append(p); }
    const novaTese = o.atual && o.atual.muda ? o.atual.teseAtual : ((o.corr && o.corr.mudancas.find((m) => m.campo === "tese")) || {}).depois;
    if (novaTese) {
      const rot = document.createElement("div");
      rot.className = "jur-cita-rot";
      rot.textContent = t(o.atual && o.atual.muda ? "jur_unico_tese_atual" : "jur_unico_tese_oficial");
      it.append(rot, jurDiffEl(o.j.tese || "", novaTese));
    }
    ((o.corr && o.corr.mudancas) || []).filter((m) => m.campo !== "tese").forEach((m) => {
      const p = document.createElement("div");
      p.className = "nota";
      p.textContent = t("jur_corrigir_campo_" + m.campo) + ": " + (m.antes || "—") + " → " + m.depois;
      it.append(p);
    });
    const aviso = document.createElement("p");
    aviso.className = "nota jur-aud-aviso";
    aviso.textContent = t("jur_unico_sem_selo");
    it.append(aviso);
    cx.append(it);
  });
  jurBibAtualPintarAplicar();
}
