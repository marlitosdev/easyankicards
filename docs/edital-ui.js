/* =====================================================================
 * A TELA DO EDITAL
 * Espelha a bancada de cartões de propósito: mesma caixa com números de
 * linha, mesmos botões de topo, mesma lista de sugestões com quem corrige
 * o quê, mesmo registro. Quem aprendeu um lado já sabe usar o outro.
 * ===================================================================== */

let edProgresso = {};      /* nome do tópico -> true */
let edCorrecaoPendente = null;

/* A marcação em lote (H5, "Buscar tópico") virou parte da sanfona de "Horas por
 * assunto" (docs/horas-assunto.js); o estado que sobrevive é só a seleção em si. */
let edSelecao = new Set();

/* (19.320.0) ANTES DE LER O QUE ESTÁ GUARDADO, NÃO SE GRAVA. Numa abertura lenta (a primeira depois de uma atualização), a
 * repintura marcada por edAvisarMudanca caía antes do edIniciar: a caixa ainda vazia era gravada por cima da cópia de
 * trabalho, e o edital aberto perdia as marcações (a trava de edSalvarLista só segura de 3 marcações para cima). */
let edPronto = false;

function edSalvar() {
  if (!edPronto) return;
  try {
    /* Os dois slots antigos continuam sendo a cópia de trabalho do edital
     * ABERTO — é o que a bancada inteira já lê e escreve. O que mudou em
     * 8.68 é que eles deixaram de ser o destino final: cada gravação também
     * cai dentro do registro do edital na lista. Sem esse espelho, trocar
     * de edital sobrescreveria o outro. */
    guardar("eac_edital_texto", $("editalTexto").value);
    guardar("eac_edital_progresso", JSON.stringify(edProgresso));
  } catch (e) {}
  if (typeof edAberto === "function") {
    const alvo = edAberto();
    const txt = $("editalTexto").value;
    /* GRAVAR PODE MUDAR O CONTEÚDO DE UM EDITAL; NÃO PODE MUDAR DE QUAL
     * EDITAL ELE É. A regra mora em edPodeGravarNo, e é a mesma que
     * hubGravarAberto usa — escrita duas vezes, um dia divergiriam, e a
     * divergência aqui custa um edital inteiro. */
    const pode = (typeof edPodeGravarNo === "function")
      ? edPodeGravarNo(alvo, txt) : { ok: !!alvo, motivo: "sem-alvo" };
    if (alvo && pode.ok) {
      alvo.texto = txt;
      alvo.progresso = edProgresso;
      alvo.tocado = new Date().toISOString();
      /* o nome segue o cabeçalho do edital enquanto ninguém renomear à mão */
      const cfg = (lerEdital(alvo.texto).cfg) || {};
      if (cfg.concurso && !alvo.renomeado) alvo.nome = cfg.concurso;
      edSalvarLista();
      if (typeof edMarcarDonoDoTexto === "function") edMarcarDonoDoTexto(alvo.id);
    } else if (alvo && pode.motivo !== "sem-alvo") {
      edAvisarGravacaoRecusada(alvo, txt, pode.motivo);
    }
  }
}

/* NÃO GRAVAR EM SILÊNCIO TAMBÉM É PERDER TRABALHO.
 *
 * A recusa protege o edital do outro lado; quem está digitando precisa
 * saber que o que está na tela não foi para lugar nenhum, e por quê. O
 * aviso sai uma vez por sessão para cada motivo — repetido a cada
 * tecla, viraria ruído que se aprende a fechar sem ler. */
let edRecusasAvisadas = {};

function edAvisarGravacaoRecusada(alvo, texto, motivo) {
  try {
    reg("EDITAL", "gravacao recusada (" + motivo + ")",
        "bancada: " + (edConcursoDoTexto(texto) || "sem cabeçalho")
        + " · aberto: " + (alvo && alvo.nome));
  } catch (e) {}
  if (edRecusasAvisadas[motivo]) return;
  edRecusasAvisadas[motivo] = true;
  try {
    uiAlert(t("ed_recusa_" + motivo, {
      a: (alvo && alvo.nome) || "",
      b: edConcursoDoTexto(texto) || "" }));
  } catch (e) {}
}

function edChave(it) { return (it.disciplina + "›" + it.nome).toLowerCase(); }

/* OS RAMOS DENTRO DA LINHA DO TÓPICO. Uma linha por tópico (a agenda não se enche de itens do mesmo assunto); o
 * resumo diz quantos ramos já foram e qual vem agora, e os chips mostram cada ramo por relevância e por estado:
 * a estudar, estudado, revisão vencida ou revisado. O da sessão da vez ganha destaque. */
/* A TRILHA do ramo em texto: "lei ✓ · questões ○ (5) · cartões ○ (3) · julgados —" (✓ feito, ○ falta, — não há material) */
function edTrilhaTexto(trilha) {
  return (trilha ? trilha.passos : []).map((p) => t("ed_passo_" + p.id) + " "
    + (p.feito ? "✓" : p.disponivel ? "○" + (p.id !== "lei" && p.n > 1 ? " (" + p.n + ")" : "") : "—")).join(" · ");
}
function edMaterialDosRamos(i) {
  try {
    return typeof ramMaterialDoTopico === "function"
      ? ramMaterialDoTopico(typeof matChaveViva === "function" ? matChaveViva(i.disciplina, i.nome) : matChave(i.disciplina, i.nome), i.ramos) : {};
  } catch (e) { return {}; }
}
function edTrilhaDoRamoUI(i, r, mat) {
  return edTrilhaDoRamo(edCoberturaDoRamo(typeof edDiario !== "undefined" ? edDiario : [], i.chave, r.id), (mat || {})[r.id]);
}

const ED_RAMOS_LIM = 6;
/* (19.270.0) O TEXTO DO INDICADOR, por estado do tópico:
 *  · nada visto: "Ramos: 0 de 12 vistos · ▶ comece por: X"; em andamento: "4 de 12 vistos · ▶ siga por: X";
 *  · o porquê do próximo, quando não é a ordem do edital: onde você parou, acerto baixo ou reta final;
 *  · todos vistos sem "terminei": falta dizer que terminou; estudado: "tópico estudado", e na revisão os de acerto baixo. */
function edRamosResumoTexto(i, nVis, nAt) {
  const rs = i.ramos || [];
  const nome = (id) => ((rs.find((r) => r.id === id) || {}).nome || "");
  if (i.feito) {
    const fr = (i.ramosFracos || []).map(nome).filter(Boolean);
    return fr.length ? t("ed_ramos_rev_fracos", { f: nVis, n: nAt, p: fr[0], m: fr.length > 1 ? t("ed_ramos_e_mais", { n: fr.length - 1 }) : "" })
      : t("ed_ramos_revisar", { f: nVis, n: nAt });
  }
  const prox = (i.ramosOrdem || [])[0] || (i.sessao || [])[0] || "";
  if (!prox) return t("ed_ramos_todos_vistos", { n: nAt });
  const base = t(nVis ? "ed_ramos_siga" : "ed_ramos_comece", { f: nVis, n: nAt, p: nome(prox) });
  return i.ramosMotivo && i.ramosMotivo !== "edital" ? base + " · " + t("ed_ramos_mot_" + i.ramosMotivo) : base;
}
/* o tópico sem material nenhum (sem resumo, cartões nem questões): o "preparar o tópico" faz tudo de uma vez */
function edTopicoSemMaterial(i) {
  try {
    const ch = typeof matChaveViva === "function" ? matChaveViva(i.disciplina, i.nome) : matChave(i.disciplina, i.nome);
    const reg0 = (typeof matObter === "function" && matObter(ch)) || {};
    const nC = typeof matContarCartoes === "function" ? matContarCartoes(ch) : 0;
    const nQ = typeof qsContarDoTopico === "function" ? qsContarDoTopico(ch) : 0;
    return !String(reg0.texto || "").trim() && !nC && !nQ;
  } catch (e) { return false; }
}
function edRamosAcao(i) {
  const edId = i.edital || (typeof editalAtual !== "undefined" ? editalAtual : "") || "";
  const bt = (rot, dica, fn, cls) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "btn-min ed-ramos-acao" + (cls ? " " + cls : ""); b.textContent = rot; b.title = dica;
    b.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); fn(); };
    return b;
  };
  /* todos os ramos vistos e o tópico ainda "em andamento": o registro já sugere "Sim, terminei" */
  if (!i.feito && !(i.ramosOrdem || []).length && (i.ramosAtivos || 0) > 0) {
    return bt(t("ed_ramos_terminei"), t("ed_ramos_terminei_tip"), () => {
      try { reg("EDITAL-PROGRESSO", "ramos: todos vistos → registrar 'terminei'", i.nome); } catch (e) {}
      abrirRegistro(i);
    }, "btn-min-ok");
  }
  if (!i.feito && edTopicoSemMaterial(i) && typeof edAbrirFicha === "function") {
    return bt(t("ed_ramos_preparar"), t("ed_ramos_preparar_tip"), () => {
      try { reg("PREPARAR", "aberto pela agenda (tópico sem material)", i.nome); } catch (e) {}
      edAbrirFicha(i.disciplina, i.nome, { ramos: i.ramos || [], item: i, editalId: edId });
      if (typeof prepAbrirDaFicha === "function") prepAbrirDaFicha();
    });
  }
  return null;
}
const edRamosAbertos = new Set();
function edRamosNaLinha(i) {
  const rs = i.ramos || [];
  const cx = document.createElement("div");
  cx.className = "ed-ramos";
  /* (19.94.0) O RESUMO ABRE OS CHIPS. Fechados por padrão: o resumo já diz quantos foram e qual é o da vez, e seis a
   * onze chips por linha eram o que mais alongava a agenda. Aberto fica lembrado por tópico até recarregar. */
  const resumo = document.createElement("button");
  resumo.type = "button";
  resumo.className = "ed-ramos-resumo ed-ramos-alt";
  /* (19.266.0) a lista de checagem: quantos ramos vistos e por onde seguir; estudado, só a contagem */
  const nAt = i.ramosAtivos !== undefined ? i.ramosAtivos : rs.filter((r) => !r.pulado).length;
  const nVis = i.ramosVistos !== undefined ? i.ramosVistos : rs.filter((r) => r.feito).length;
  /* (19.270.0) UM NOME SÓ: o próximo da ordem única (edOrdemDosRamos), com o porquê quando não é a ordem do edital */
  const txtRes = edRamosResumoTexto(i, nVis, nAt);
  resumo.title = t("ed_ramos_tip") + " " + t("ed_ramos_abrir_tip") + (i.ramosMotivo ? " " + t("ed_ramos_mot_tip_" + i.ramosMotivo) : "");
  cx.append(resumo);
  /* (19.270.0) a AÇÃO do estado: todos vistos sem "terminei" → registrar; tópico sem material → preparar */
  const acao = edRamosAcao(i);
  if (acao) cx.append(acao);
  const det = document.createElement("div");
  det.className = "ed-ramos-det";
  cx.append(det);
  const chaveAb = String(i.chave || i.nome || "");
  const abrirDet = (sim) => {
    det.hidden = !sim;
    resumo.textContent = txtRes + (sim ? " ▴" : " ▾");
    resumo.setAttribute("aria-expanded", sim ? "true" : "false");
    if (sim) edRamosAbertos.add(chaveAb); else edRamosAbertos.delete(chaveAb);
  };
  resumo.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); abrirDet(det.hidden); };
  /* a LEGENDA das marcas e cores fica no balão do (?): ocupa um ícone, não uma linha */
  const leg = document.createElement("button");
  leg.type = "button";
  leg.className = "selo-ajuda ed-ramos-leg";
  leg.textContent = "?";
  leg.title = t("ed_ramos_leg_tip");
  leg.setAttribute("aria-label", leg.title);
  leg.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); dicaMostrar(leg, t("ed_ramos_legenda")); };
  const chips = document.createElement("span");
  chips.className = "ed-ramos-chips";
  det.append(chips, leg);
  let aberto = false;
  const matRamos = edMaterialDosRamos(i);
  /* (19.266.0) o chip diz VISTO (marca própria) ou não; o tópico estudado não pinta os não vistos de verde */
  const estadoDe = (r) => (r.pulado ? "pulado" : r.visto ? "feito" : "pend");
  /* (19.270.0) a lista na ORDEM RECOMENDADA: os não vistos na ordem única, depois os vistos, depois os pulados */
  const ordemIds = i.ramosOrdem || [];
  const posR = (r) => { const k = ordemIds.indexOf(r.id); return k >= 0 ? k : (r.pulado ? 2000 : 1000) + rs.indexOf(r); };
  const rsOrd = rs.slice().sort((a, b) => posR(a) - posR(b));
  const proxId = i.feito ? "" : (ordemIds[0] || "");
  const pintar = () => {
    chips.innerHTML = "";
    rsOrd.slice(0, aberto ? rsOrd.length : ED_RAMOS_LIM).forEach((r) => {
      const c = document.createElement("span");
      const est = estadoDe(r);
      /* O ANEL AZUL É "DA VEZ" — o que a agenda propõe para ESTA sessão —, e não "marcado": quem o lia como "já estudado" via
       * dois ramos estudados onde nenhum tinha sido. O sinal agora tem forma (▶) e o estudado tem a sua (✓). */
      /* (19.270.0) ▶ só no PRÓXIMO (o primeiro da ordem única) */
      const vez = r.id === proxId && !r.visto;
      c.className = "ed-ramo ed-ramo-" + est + (vez ? " ed-ramo-vez" : "");
      const marca = vez ? "▶ " : est === "feito" ? "✓ " : "";
      c.textContent = marca + (r.nome.length > 30 ? r.nome.slice(0, 29) + "…" : r.nome) + " ★" + (r.peso || 3);
      const ultR = typeof edUltimaVez === "function" ? edUltimaVez(typeof edDiario !== "undefined" ? edDiario : [], i.chave, r.id, hojeISO()) : null;
      c.title = r.nome + " — " + (vez ? t("ed_ramo_vez") : t("ed_ramo_" + est)) + (r.quando ? " (" + r.quando + ")" : "") + " — " + t("ed_ramo_peso", { p: r.peso || 3 })
        + (ultR ? " — " + edUltimaVezTexto(ultR) : "")
        + (r.nota ? " — " + r.nota : "") + (r.marcaHerdada ? " — " + t("ed_ramo_herdado") : "")
        + " — " + t("ed_trilha_tit") + ": " + edTrilhaTexto(edTrilhaDoRamoUI(i, r, matRamos))
        + " — " + t("ram_materiais_ajuda");
      /* clicar no chip abre cartões/questões/jurisprudência DESTE ramo — a mesma sistemática de "Horas por
       * assunto" (edLigarMenuDoRamo), sem precisar de outro botão espremido na linha. */
      if (typeof edLigarMenuDoRamo === "function") edLigarMenuDoRamo(c, cx, i.disciplina, i.nome, r, null, { ramos: i.ramos, item: i, editalId: i.edital || (typeof editalAtual !== "undefined" ? editalAtual : "") });
      chips.append(c);
    });
    if (rs.length > ED_RAMOS_LIM) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn-min ed-ramos-mais";
      b.textContent = aberto ? t("ed_ramos_menos") : t("ed_ramos_todos", { n: rs.length });
      b.title = t("ed_ramos_todos_tip");
      b.onclick = (ev) => { ev.stopPropagation(); aberto = !aberto; pintar(); };
      chips.append(b);
    }
  };
  pintar();
  abrirDet(edRamosAbertos.has(chaveAb));
  return cx;
}

/* "Da última vez: questões + flashcards · 05/10 (há 6 dias)" */
/* o texto da linha do histórico (ver edHistoricoDoTopico). A forma "revisão" não entra ("revisado com revisão"
 * não diz nada); as outras dizem como foi a última sessão — o que ajuda a variar o método. */
function edHistoricoTexto(h, nRev, totalMin) {
  if (!h) return "";
  const dm = (d) => String(d).slice(8, 10) + "/" + String(d).slice(5, 7);
  const partes = [];
  if (h.estudoD) partes.push({ d: h.estudoD, txt: t("ed_hist_estudo", { d: dm(h.estudoD) }) });
  if (h.revD && (!h.estudoD || h.revD >= h.estudoD)) {
    partes.push({ d: h.revD, txt: Number(nRev) > 0 ? t("ed_hist_rev_n", { n: Number(nRev), d: dm(h.revD) }) : t("ed_hist_rev", { d: dm(h.revD) }) });
  }
  const formas = (h.formas || []).filter((f) => f !== "revisao").map((f) => String(t("ed_forma_" + f) || "").toLowerCase()).filter(Boolean).join(" + ");
  const quando = h.dias === 0 ? t("ed_ult_hoje") : h.dias === 1 ? t("ed_ult_ontem") : h.dias !== null && h.dias !== undefined ? t("ed_ult_ha", { n: h.dias }) : "";
  const cauda = (formas ? t("ed_hist_com", { f: formas }) : "") + (quando ? " (" + quando + ")" : "");
  const ultima = partes[partes.length - 1];
  /* (19.265.0) o último registro foi um DOMÍNIO DECLARADO, não estudo: a linha diz isso, sem "estudado com domínio declarado" */
  const soDominio = (h.formas || []).length === 1 && h.formas[0] === "dominio";
  if (soDominio && ultima && ultima.d === h.ultD) ultima.txt = t("ed_hist_dominio", { d: dm(h.ultD) }) + (quando ? " (" + quando + ")" : "");
  else if (ultima && ultima.d === h.ultD) ultima.txt += cauda;
  else partes.push({ d: h.ultD, txt: t("ed_hist_sessao", { d: dm(h.ultD) }) + cauda });
  const txt = partes.map((p) => p.txt);
  if (totalMin > 0) txt.push(t("ed_hist_total", { t: horasTexto(totalMin) }));
  return txt.join(" · ");
}

function edUltimaVezTexto(ult) {
  if (!ult) return "";
  const formas = (ult.formas || []).map((f) => String(t("ed_forma_" + f) || "").toLowerCase()).filter(Boolean).join(" + ");
  const data = String(ult.d).slice(8, 10) + "/" + String(ult.d).slice(5, 7);
  const quando = ult.dias === 0 ? t("ed_ult_hoje") : ult.dias === 1 ? t("ed_ult_ontem") : ult.dias !== null ? t("ed_ult_ha", { n: ult.dias }) : "";
  return t(ult.acao === "revisado" ? "ed_ult_rev" : "ed_ult_est", { f: formas || t("ed_ult_sem_forma"), d: data, q: quando });
}

function edNumeros(n) {
  const g = $("editalNums");
  if (!g) return;
  let h = "";
  for (let i = 1; i <= n; i++) h += '<div class="lnum">' + i + "</div>";
  g.innerHTML = h;
  g.scrollTop = $("editalTexto").scrollTop;
}

function edSugestoes(r) {
  const box = $("editalSug");
  box.innerHTML = "";
  const itens = [];
  const semPeso = r.disciplinas.reduce(
    (s, d) => s + d.topicos.filter((t) => t.herdado).length, 0);
  const ignoradas = r.achados.filter((a) => a.tipo === "linha_ignorada");
  if (ignoradas.length)
    itens.push({ dot: "dot-red", txt: t("ed_crit_ignorada", { n: ignoradas.length }),
                 linha: ignoradas[0].linha });
  /* O TEXTO NÃO É UM EDITAL: o prompt colado no lugar da resposta, ou nomes de exemplo dele — vem ANTES de tudo */
  const susp = edTextoSuspeito($("editalTexto").value, r);
  if (susp && susp.tipo === "prompt")
    itens.unshift({ dot: "dot-red", txt: t("ed_crit_prompt"), fixTxt: t("ed_fix_prompt"), fix: edTirarPrompt });
  else if (susp && susp.tipo === "modelo")
    itens.unshift({ dot: "dot-red", txt: t("ed_crit_modelo", { n: susp.nomes.slice(0, 3).join(", ") }) });
  const qual = edQualidadeLeitura(r);
  if (qual.rep.length)
    itens.push({ dot: "dot-org", txt: t("ed_crit_rep", { n: qual.rep.length, l: qual.rep.slice(0, 3).map((g) => g.nome + " (" + g.vezes + "×)").join(", ") }),
                 linha: qual.rep[0].linhas[1], fixTxt: t("ed_fix_rep"), fix: edUnirRepetidas });
  if (qual.sem.length)
    itens.push({ dot: "dot-org", txt: t("ed_crit_sem_topico", { n: qual.sem.length, l: qual.sem.slice(0, 3).map((g) => g.nome).join(", ") }),
                 linha: qual.sem[0].linhas[0] });
  if (temNumeracaoEdital($("editalTexto").value))
    itens.push({ dot: "dot-org", txt: t("ed_crit_numeracao"),
                 fixTxt: t("ed_fix_numeracao"), fix: tirarNumeracaoEdital });
  if (temMarcadorTorto($("editalTexto").value))
    itens.push({ dot: "dot-org", txt: t("ed_crit_marcador"),
                 fixTxt: t("ed_fix_marcador"), fix: normalizarMarcadores });
  if (temPesosIguais(r))
    itens.push({ dot: "dot-org", txt: t("ed_crit_pesos_iguais",
      { n: r.disciplinas.length, p: r.disciplinas[0].peso }),
      linha: r.disciplinas[0].linha });
  if (semPeso)
    itens.push({ dot: "dot-blue", txt: t("ed_crit_peso", { n: semPeso }) });
  /* Sempre em primeiro lugar, mesmo quando está tudo certo: é o número que
   * responde "o edital chegou inteiro?" sem precisar contar à mão. */
  const tops = r.disciplinas.reduce((s, d) => s + d.topicos.length, 0);
  /* "Lido" só é verde quando nada ficou de fora nem veio suspeito: verde ao lado de um vermelho é o que enganava */
  if (tops || r.disciplinas.length)
    itens.unshift({ dot: (susp || ignoradas.length || qual.rep.length || qual.sem.length) ? "dot-org" : "dot-green", conta: true,
      txt: t("ed_lido", { d: qual.unicas, t: tops }) });
  /* com problema de leitura, a ação que importa é revisar com a IA: o botão ganha destaque */
  const bRev = $("btnEditalColar");
  if (bRev) bRev.className = String(bRev.className || "").replace(/\s*ed-acao-destaque/g, "") + (qual.provisorio ? " ed-acao-destaque" : "");
  if (!itens.length) itens.push({ dot: "dot-green", txt: t("ed_crit_ok") });

  itens.forEach((it) => {
    const div = document.createElement("div");
    div.className = "sug";
    const dot = document.createElement("span");
    dot.className = "dot " + it.dot;
    const quem = document.createElement("span");
    const daIA = !it.fix && it.dot !== "dot-green" && !it.conta;
    quem.className = "sug-quem " + (daIA ? "quem-ia" : "quem-app");
    if (it.dot !== "dot-green") quem.textContent = t(daIA ? "quem_ia" : "quem_app");
    const sp = document.createElement("span");
    sp.textContent = it.txt;
    div.append(dot, quem, sp);
    if (it.linha || it.fix) {
      const acoes = document.createElement("div");
      acoes.className = "sug-acao";
      if (it.linha) acoes.append(botaoMini("goto_error", "btn-cinza",
        () => edIrParaLinha(it.linha)));
      if (it.fix) acoes.append(botaoMini(null, "btn-azul",
        () => edAplicar(it.fix), it.fixTxt));
      div.append(acoes);
    }
    box.append(div);
  });

  edCorrecaoPendente = edCorrecaoDeTudo($("editalTexto").value);
  const b = $("btnEditalCorrigir");
  b.disabled = !edCorrecaoPendente;
  b.textContent = t(edCorrecaoPendente ? "ed_corrigir" : "ed_nada");
}

function edIrParaLinha(n) {
  const ed = $("editalTexto");
  const L = ed.value.split("\n");
  let ini = 0;
  for (let i = 0; i < n - 1 && i < L.length; i++) ini += L[i].length + 1;
  ed.focus();
  ed.setSelectionRange(ini, ini + (L[n - 1] || "").length);
  ed.scrollTop = Math.max(0, (n - 3) * 19);
  edNumeros(L.length);
}

async function edAplicar(fn) {
  const antes = lerEdital($("editalTexto").value);
  const novo = fn($("editalTexto").value);
  const depois = lerEdital(novo);
  /* mesma rede da bancada de cartões: correção que perde tópico é recusada */
  const contar = (r) => r.disciplinas.reduce((s, d) => s + d.topicos.length, 0);
  if (contar(depois) < contar(antes)) {
    uiAlert(t("fix_would_lose", { a: contar(antes), d: contar(depois) }));
    reg("EDITAL", "correção cancelada: perderia tópicos");
    return;
  }
  $("editalTexto").value = novo;
  reg("EDITAL-CORRIGIR", fn.name || "corrigir",
      contar(antes) + "→" + contar(depois) + " tópicos");
  edRender();
}

/* O registro do edital não tinha NENHUM evento de conteúdo: dava para ver
 * o prompt sendo aberto e nada mais. Quando o usuário perguntou "o edital
 * veio completo?", não havia como responder. Agora cada mudança de peso
 * anota as contagens — e é o histórico delas que mostra o edital chegando
 * pela metade, ou encolhendo sem ninguém mandar. */
let edUltimaMarca = "";
let edTimerLog = null;
function edRegistrarConteudo(r) {
  const tops = r.disciplinas.reduce((s, d) => s + d.topicos.length, 0);
  const ign = r.achados.filter((x) => x.tipo === "linha_ignorada").length;
  const semPeso = r.disciplinas.reduce(
    (s, d) => s + d.topicos.filter((t) => t.herdado).length, 0);
  const marca = r.disciplinas.length + "/" + tops + "/" + ign + "/" + semPeso;
  if (marca === edUltimaMarca) return;      /* digitar não gera 200 linhas */
  edUltimaMarca = marca;
  clearTimeout(edTimerLog);
  edTimerLog = setTimeout(() => {
    /* edUltimaMarca é variável de módulo: zera a cada recarga e por isso
     * só segura a digitação. Contra "abri o app 24 vezes e o edital não
     * mudou nenhuma" quem segura é regSeMudou, que consulta o registro
     * gravado — o único estado que sobrevive à recarga. */
    regSeMudou("EDITAL-TEXTO",
        r.disciplinas.length + " disciplinas, " + tops + " tópicos",
        ign + " linhas ignoradas, " + semPeso + " sem peso");
  }, 800);
}

/* ==================================================================
 * O PAINEL
 * Responde "e agora?", que se faz todo dia — por isso é a única vista.
 * ================================================================== */
let edAbertas = {};
/* "Mapa das disciplinas": recolhido por padrão, e a ordem escolhida —
 * nenhum dos dois é lembrado entre sessões, igual edAbertas: é estado de
 * leitura da tela aberta agora, não preferência. */
let edMapaAberto = false;
let edMapaOrdem = "lacuna";        /* "lacuna" | "fatia" | "edital" */

/* Uma barra, duas camadas: o verde claro é o que foi estudado, o escuro
 * dentro dele é o que já foi revisado. Duas barras separadas fariam parecer
 * que são coisas somáveis — revisado é um SUBCONJUNTO de estudado. */
function edBarra(feitos, revisados, total, cls) {
  const d = document.createElement("div");
  d.className = "ed-barra" + (cls ? " " + cls : "");
  const f = document.createElement("div");
  f.className = "ed-barra-fill";
  f.style.width = (total ? Math.round((feitos / total) * 100) : 0) + "%";
  const rv = document.createElement("div");
  rv.className = "ed-barra-rev";
  rv.style.width = (total ? Math.round((revisados / total) * 100) : 0) + "%";
  d.append(f, rv);
  return d;
}

/* As duas réguas lado a lado. Contar tópicos e somar peso respondem
 * perguntas diferentes, e é a diferença entre elas que informa: "67% dos
 * tópicos, 7% do peso" quer dizer que o esforço foi para o lugar errado. */
function edMedida(rot, nTop, nTotal, pctPeso, cls) {
  const d = document.createElement("button");
  d.type = "button";
  d.className = "ed-medida " + (cls || "");
  d.title = t("ed_med_abrir");
  d.onclick = abrirDiario;
  const r = document.createElement("span");
  r.className = "ed-med-rot"; r.textContent = rot;
  const a = document.createElement("b");
  a.textContent = t("ed_med_top", { f: nTop, t: nTotal,
    p: nTotal ? Math.round((nTop / nTotal) * 100) : 0 });
  const b = document.createElement("b");
  b.className = "ed-med-peso";
  b.textContent = t("ed_med_peso", { p: pctPeso });
  d.append(r, a, b);
  return d;
}

function edPontos(itens) {
  const box = document.createElement("div");
  box.className = "ed-pontos";
  ["alta", "media", "baixa"].forEach((f) => {
    const n = itens.filter((i) => i.faixa === f).length;
    if (!n) return;
    const s = document.createElement("span");
    s.className = "faixa-" + f;
    s.textContent = "● " + n + " " + t("ed_faixa_" + f);
    box.append(s);
  });
  return box;
}

/* A linha era um <label> com a caixa dentro: clicar em qualquer lugar dela
 * alternava a marca, inclusive no botão "R", e o resultado era um estado que
 * parecia não desfazer. Agora é um <div>, e cada controle responde só por
 * si — quem clica na caixa marca a caixa; quem clica no R marca o R. */
/* Minutos já registrados NAQUELE tópico. A agenda dizia quanto o tópico
 * pede e nunca quanto você já pôs nele — e a diferença entre "1h de 1h" e
 * "10min de 1h" é o que decide se você continua ou passa para o próximo. */
function minutosDoTopico(chave) {
  return (edDiario || []).reduce((a, x) => {
    if (!x || x.a === "pendente") return a;
    const k = x.c || (typeof matChave === "function"
      ? matChave(x.disc, x.n) : "");
    return k === chave ? a + (Number(x.m) || 0) : a;
  }, 0);
}

/* =====================================================================
 * TEMPO DE REVISÃO — uma conta separada, porque é outra coisa
 *
 * O defeito: numa linha de REVISÃO, a tela mostrava "1h15 de 30min".
 * Os dois números existem, e nenhum dos dois está errado sozinho — o
 * problema é que eles não falam da mesma coisa:
 *
 *   1h15  = tudo o que já foi gasto neste tópico desde sempre, incluindo
 *           o estudo original de semanas atrás;
 *   30min = o orçamento SÓ DA REVISÃO (metade do tempo de um tópico
 *           novo, porque revisar custa menos que aprender).
 *
 * Compará-los dá "250% cumprido" numa revisão que ainda não começou. É
 * a mesma família de erro do "1h15 de 30min · 100%" corrigido antes:
 * dois números verdadeiros postos lado a lado como se fossem
 * comparáveis.
 *
 * A régua certa para uma revisão é o tempo gasto DEPOIS da última vez em
 * que o tópico foi dado por estudado. É isso que estas funções separam —
 * e é isso que permite responder "quanto de revisão eu já cumpri?", que
 * antes não tinha resposta em lugar nenhum do app.
 * ================================================================== */

/* MINUTOS DE REVISÃO = o que foi registrado COMO revisão.
 *
 * Cheguei a escrever isto com aritmética de datas — "o tempo gasto
 * depois da última conclusão". Era rebuscado e ambíguo: a própria sessão
 * que conclui a revisão fica de fora do intervalo, e o número zerava
 * justamente quando a revisão acabava de ser feita.
 *
 * O app já distingue os dois gestos no momento do registro: estudar um
 * tópico novo entra como "feito", reestudar um já concluído entra como
 * "revisado". A informação sempre esteve lá; bastava somá-la. */
/* DESDE: a data da última conclusão (estudo ou revisão anterior). Com a revisão espaçada (S3, 18.9.0) um tópico volta
 * várias vezes — e somar TODAS as revisões fazia a 2ª nascer "35min de 30min", com o tempo da 1ª (já concluída). Cada
 * registro de revisão conclui aquela revisão; o que conta para a da vez é só o registrado depois (sessões parciais,
 * por ramos). Sem "desde", soma tudo (o comportamento antigo, para quem chama sem saber a data). */
function minutosDeRevisao(chave, desde) {
  const d0 = desde ? String(desde).slice(0, 10) : "";
  return (edDiario || []).reduce((a, x) => {
    if (!x || x.a !== "revisado") return a;
    if (d0 && !(String(x.d || "").slice(0, 10) > d0)) return a;
    const k = x.c || (typeof matChave === "function" ? matChave(x.disc, x.n) : "");
    return k === chave ? a + (Number(x.m) || 0) : a;
  }, 0);
}

/* FATOR DE REALIDADE — quanto o plano erra, medido pelo que já aconteceu.
 *
 * O plano reparte as horas da semana por peso: "Direito Financeiro vale
 * 15% da prova, então 6h; são 12 tópicos, 30min cada". A conta é honesta
 * e a premissa é chute — 30min por tópico é o que sobrou da divisão, não
 * uma estimativa de quanto aquele tópico leva.
 *
 * Quem estuda descobre a verdade e não tem como contá-la ao app. Este
 * número conta: pega os tópicos JÁ estudados de uma disciplina e compara
 * o tempo real com o previsto. Se der 2,4, o plano dessa disciplina está
 * pedindo menos da metade do que ela custa — e as horas restantes são
 * ficção.
 *
 * De propósito, ele NÃO reescreve o plano sozinho. Um número desses,
 * calculado sobre três tópicos, ainda é frágil; aplicá-lo em silêncio
 * refaria a agenda inteira sem ninguém pedir. Ele informa, e quem decide
 * mudar as horas da semana é a pessoa.
 */
function edFatorReal(disciplina, itens) {
  const lista = (itens || []).filter((x) => x && x.disciplina === disciplina);
  let prev = 0, real = 0, n = 0;
  lista.forEach((x) => {
    const f = minutosDoTopico(x.chave);
    if (!f || !x.minutos) return;
    prev += x.minutos; real += f; n++;
  });
  /* menos de três tópicos é anedota, não medida: uma sessão longa num
   * tópico difícil viraria "a disciplina inteira custa o triplo" */
  if (n < 3 || !prev) return null;
  return { fator: real / prev, topicos: n, previsto: prev, real };
}

/* OS CINCO MATERIAIS DE UM TÓPICO — resumo, cartões, lei seca, jurisprudência, questões —, partilhados entre a
 * Agenda da semana (edLinhaTopico) e a sanfona de "Horas por assunto" (horas-assunto.js): um lugar só decide o que
 * "existe" para cada tipo e o que cada ícone faz, para as duas telas nunca divergirem. */
function edRecursosDoTopico(disciplina, nome, editalId) {
  const ch = (typeof matChaveViva === "function")
    ? matChaveViva(disciplina, nome) : matChave(disciplina, nome);
  const temTxt = !!(matObter(ch) && String(matObter(ch).texto || "").trim());
  const nCards = matContarCartoes(ch);
  const temLei = typeof leiTem === "function" && leiTem(ch);
  const nJur = typeof jurContarDoTopico === "function" ? jurContarDoTopico(ch) : 0;
  const nQ = typeof qsContarDoTopico === "function" ? qsContarDoTopico(ch) : 0;

  const doc = document.createElement("button");
  doc.type = "button";
  doc.className = "ed-doc" + (temTxt || nCards ? " tem" : "") + (nCards ? " cards" : "");
  doc.textContent = nCards ? "🗂" : "📄";
  doc.title = nCards ? t("mat_ver_cards", { n: nome, c: nCards })
    : t(temTxt ? "mat_ver" : "mat_criar", { n: nome });
  if (nCards) {
    const sel = document.createElement("span");
    sel.className = "ed-doc-n";
    sel.textContent = nCards;
    doc.append(sel);
  }
  doc.onclick = (ev) => { if (ev) ev.stopPropagation(); matAbrirEditor({ disciplina, nome, chave: ch }); };

  const crt = document.createElement("button");
  crt.type = "button";
  crt.className = "ed-crt" + (nCards ? " tem" : "");
  crt.textContent = "🃏";
  crt.title = t(nCards ? "ed_crt_ver" : "ed_crt_novo", { n: nome, c: nCards });
  crt.onclick = (ev) => {
    if (ev) ev.stopPropagation();
    try {
      if (nCards) { estcEstudarTopico(disciplina, nome); return; }
      bancAlvoDefinir(disciplina, nome);
    } catch (e) {}
  };

  const lei = document.createElement("button");
  lei.type = "button";
  lei.className = "ed-lei" + (temLei ? " tem" : "");
  lei.textContent = "⚖";
  lei.title = t(temLei ? "ed_lei_ver" : "ed_lei_novo", { n: nome });
  /* (19.138.0) com o edital da linha conhecido (a agenda), o ⚖ abre as LEIS DO EDITAL com este tópico em destaque no
   * topo: a lei dele a um toque, e as do resto do edital por disciplina e peso, com o que falta ler (leis-edital.js) */
  lei.onclick = (ev) => {
    if (ev) ev.stopPropagation();
    if (editalId && typeof ledAbrir === "function" && ledAbrir(editalId, { disciplina, topico: nome })) return;
    if (typeof leiAbrir === "function") leiAbrir(disciplina, nome);
  };

  const jur = document.createElement("button");
  jur.type = "button";
  jur.className = "ed-jur" + (nJur ? " tem" : "");
  jur.textContent = "§";
  jur.title = t(nJur ? "ed_jur_ver" : "ed_jur_novo", { n: nJur, tp: nome });
  jur.onclick = (ev) => { if (ev) ev.stopPropagation(); if (typeof jurAbrir === "function") jurAbrir(disciplina, nome); };

  const qst = document.createElement("button");
  qst.type = "button";
  qst.className = "ed-qst" + (nQ ? " tem" : "");
  qst.textContent = "❓";
  qst.title = t(nQ ? "ed_qst_ver" : "ed_qst_novo", { n: nQ, tp: nome });
  qst.onclick = (ev) => { if (ev) ev.stopPropagation(); try { qsUiResponderDireto(disciplina, nome); } catch (x) {} };

  return { ch, doc, crt, lei, jur, qst, temTxt, nCards, nQ, temLei, nJur };
}

/* T1 — a ficha do tópico (material.js) aberta da Agenda ou de "Horas por assunto"; opc = { ramo, ramos, item, editalId } */
function edAbrirFicha(disciplina, nome, opc) {
  if (typeof matAbrirFicha !== "function") return null;
  if ($("dlgHoras") && $("dlgHoras").open) $("dlgHoras").close();
  const ch = (typeof matChaveViva === "function") ? matChaveViva(disciplina, nome) : matChave(disciplina, nome);
  const reg = (typeof matObter === "function" && matObter(ch)) || {};
  return matAbrirFicha(Object.assign({}, reg, { chave: ch, disciplina, topico: nome }), opc || {});
}

/* Monta, a partir do que `edRecursosDoTopico` achou, a etiqueta de status (o que EXISTE, clicável), o "⋮" com o
 * que FALTA (e o editor de ramos, quando a tela o tiver) e o botão único "Estudar" para quando não há nada ainda.
 * `container` é a linha/cartão onde o menu "⋮" será anexado (e que fecha os outros menus da mesma lista). */
function edMontarStatusEMenu(container, disciplina, nome, ramos, editalId, r, item) {
  const status = document.createElement("div");
  status.className = "ed-status";
  /* o RESUMO aparece sempre: "resumo" quando existe, "+ resumo" quando falta (criar não pode morar escondido no fim da linha) */
  const atalhos = [
    { tem: true, cls: "ed-st-doc" + (r.temTxt ? "" : " ed-st-falta"), rot: t(r.temTxt ? "ed_st_resumo" : "ed_st_resumo_novo"),
      dica: t(r.temTxt ? "ed_menu_resumo" : "ed_menu_resumo_novo"), alvo: r.doc },
    /* sem resumo: ao lado do "+ resumo" (escrever), o caminho de pedir o resumo a uma IA */
    { tem: !r.temTxt && typeof riaAbrirDoTopico === "function", cls: "ed-st-ia ed-st-falta", rot: t("ed_st_resumo_ia"),
      dica: t("ria_btn_ficha_tip"), alvo: { onclick: () => riaAbrirDoTopico(disciplina, nome, r.ch, { ramos: ramos || [], editalId: editalId || "" }) } },
    { tem: r.nCards, cls: "ed-st-crt",
      rot: r.nCards === 1 ? t("ed_st_cartao") : t("ed_st_cartoes", { n: r.nCards }),
      dica: r.nCards === 1 ? t("ed_menu_cartoes_1") : t("ed_menu_cartoes_n", { n: r.nCards }),
      alvo: r.crt },
    { tem: r.nQ, cls: "ed-st-qst",
      rot: r.nQ === 1 ? t("ed_st_questao") : t("ed_st_questoes", { n: r.nQ }),
      dica: r.nQ === 1 ? t("ed_menu_questoes_1") : t("ed_menu_questoes_n", { n: r.nQ }),
      alvo: r.qst },
    { tem: r.temLei, cls: "ed-st-lei", rot: t("ed_st_lei"),
      dica: t("ed_menu_lei"), alvo: r.lei },
    { tem: r.nJur, cls: "ed-st-jur",
      rot: r.nJur === 1 ? t("ed_st_juris_1") : t("ed_st_juris", { n: r.nJur }),
      dica: t("ed_menu_juris_ver", { n: r.nJur }), alvo: r.jur },
  ];
  atalhos.filter((x) => x.tem).forEach((x, k) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ed-st-item" + (/ed-st-falta/.test(x.cls) ? " " : " tem ") + x.cls + (k === 0 ? " ed-st-1" : "");
    b.textContent = x.rot;
    b.title = x.dica;
    b.onclick = (ev) => { if (ev) ev.stopPropagation(); x.alvo.onclick(ev); };
    status.append(b);
  });

  const estudar = document.createElement("button");
  estudar.type = "button";
  estudar.hidden = !!(r.temTxt || r.nCards || r.nQ || r.temLei);
  estudar.className = "btn-min ed-estudar" + (r.temTxt || r.nCards ? " tem" : "");
  estudar.textContent = t(r.temTxt || r.nCards ? "ed_estudar" : "ed_estudar_criar");
  estudar.title = t(r.temTxt ? "ed_estudar_resumo" : (r.nCards ? "ed_estudar_cartoes"
    : "ed_estudar_vazio"), { n: nome, c: r.nCards });
  estudar.onclick = (ev) => {
    if (ev) ev.stopPropagation();
    if (r.temTxt) { matAbrirEditor({ disciplina, nome, chave: r.ch }, "ler"); return; }
    if (r.nCards) { try { estcEstudarTopico(disciplina, nome); } catch (e) {} return; }
    matAbrirEditor({ disciplina, nome, chave: r.ch });
  };

  const mais = document.createElement("button");
  mais.type = "button";
  mais.className = "btn-min ed-materiais";
  mais.textContent = t("ed_materiais_btn");
  mais.title = t("ed_materiais_tip");
  mais.onclick = (ev) => {
    if (ev) ev.stopPropagation();
    edAbrirFicha(disciplina, nome, { ramos: ramos || [], item, editalId: editalId || "" });
  };

  return { status, estudar, mais };
}

/* T1 — A FICHA DE UM RAMO abre a FICHA DO TÓPICO já nesse ramo (Agenda da semana e "Horas por assunto"). Antes abria um
 * menu escondido, sem título e com a cara da fileira do tópico logo abaixo — ninguém sabia de quem eram aqueles botões, e o
 * resumo nem estava lá. extra = { ramos, item, editalId }. */
function edLigarMenuDoRamo(trigger, container, disciplina, topico, ramo, ch, extra) {
  const ex = extra || {};
  trigger.classList.add("ed-ramo-clic");
  if (!trigger.title) trigger.title = t("ram_materiais_ajuda", { r: ramo.nome });
  trigger.onclick = (ev) => {
    if (ev) ev.stopPropagation();
    edAbrirFicha(disciplina, topico, { ramo: ramo.id, ramos: ex.ramos || [ramo], item: ex.item, editalId: ex.editalId });
  };
}

function edLinhaTopico(i, semDisciplina) {
  const li = document.createElement("div");
  li.className = "ed-item" + (i.feito ? " feito" : "")
    + (i.revisado && !i.ehRevisao ? " revisado" : "") + (i.ehRevisao ? " ehrev" : "");
  /* a chave na própria linha: é o que permite reencontrá-la depois de
   * uma repintura, para piscar exatamente a que mudou */
  if (i.chave) li.dataset.chave = i.chave;

  /* (19.94.0) O REGISTRO SAIU DA FRENTE DA LINHA. O "+", o "⤳" e o "↺" eram três alvos de 22 px antes do nome, em
   * todas as linhas; agora "registrar", "tirar da agenda" e "desfazer" moram no menu "⋯" da linha (edItensDaLinha) e no
   * rodapé da ficha do tópico, que é para onde "▶ Estudar" leva. O que o botão dizia com o sinal (+, ✓, ✓✓, ↻) virou
   * selo, ao lado do título. */
  /* O PONTO COLORIDO TEM DE SE EXPLICAR.
   * Ele carrega a decisão inteira do plano — por que este tópico está
   * na frente dos outros — e era a única coisa da linha sem nada ao
   * passar o mouse. Cor sem legenda é enfeite; com legenda, é o
   * argumento que faz a pessoa aceitar (ou contestar) a ordem. */
  const pt = document.createElement("span");
  pt.className = "ed-ponto ponto-" + i.faixa;
  pt.title = edExplicarCor(i);

  const meio = document.createElement("div");
  meio.className = "ed-item-meio";
  const nome = document.createElement("div");
  nome.className = "ed-item-nome";
  /* O TÍTULO NUM ELEMENTO PRÓPRIO, e não solto como texto.
   *
   * Os selos — revisão, trava, "já estudei", "também cai em" — são
   * acrescentados aqui dentro. Enquanto o título era um nó de texto
   * solto numa linha com "white-space: nowrap", tudo ficava na mesma
   * linha e as reticências cortavam o fim: numa tela estreita, com três
   * selos, quem sumia era o selo da trava — a informação mais
   * importante da linha. Com o título num span, a linha vira flex e os
   * selos passam para baixo quando não cabem, em vez de serem cortados. */
  const tit = document.createElement("span");
  tit.className = "ed-item-titulo";
  tit.textContent = i.titulo || i.nome;
  nome.append(tit);
  /* (19.94.0) o estado que o botão de registro dizia com o sinal: estudado (✓) ou revisado (✓✓). A revisão da vez já
   * tem o selo dela logo abaixo ("2ª revisão"). */
  if (i.feito && !i.ehRevisao) {
    const sf = document.createElement("span");
    sf.className = "ed-selo-feito" + (i.revisado ? " rev" : "");
    sf.textContent = t(i.revisado ? "ed_selo_revisado" : "ed_selo_estudado");
    sf.title = t("ed_selo_feito_tip");
    nome.append(sf);
  }
  /* Selo além da cor: quem imprime em preto e branco, ou não distingue
   * azul de cinza, continua sabendo o que é revisão. */
  if (i.ehRevisao) {
    const selo = document.createElement("span");
    selo.className = "ed-selo-rev";
    selo.textContent = t("ed_selo_revisao_n", { k: (Number(i.nRev) || 0) + 1 });
    selo.title = t("ed_selo_revisao_ajuda");
    nome.append(selo);
  }
  /* (v19.28.0) EM ANDAMENTO: começado nos últimos dias e ainda não registrado — o que já foi feito, para continuar */
  if (i.andamento) {
    const selo = document.createElement("span");
    selo.className = "ed-selo-andamento";
    const pr = [];
    if (i.andamento.qFeitas) pr.push(t("ed_andamento_q", { f: i.andamento.qFeitas, t: i.andamento.qTotal || "?" }));
    if (i.andamento.secoes) pr.push(t("ed_andamento_s", { n: i.andamento.secoes }));
    selo.textContent = t("ed_selo_andamento") + (pr.length ? " · " + pr.join(" · ") : "");
    selo.title = t("ed_selo_andamento_ajuda");
    nome.append(selo);
  }
  /* O SELO DO NÍVEL. Sem ele, a dificuldade mexeria na ordem da agenda
   * sem nada na tela explicando por quê — e ordem que muda sozinha é
   * ordem em que ninguém confia. Vencida aparece riscada: continua à
   * vista para você reavaliar, e já não pesa. */
  const dSelo = (typeof difSeloDe === "function") ? difSeloDe(i) : null;
  if (dSelo) nome.append(dSelo);
  /* (v18.88.0) A COR DO DOMÍNIO na linha: se a semana vai revisar o que já é verde ou atacar o que está em vermelho */
  const domS = (typeof domSeloDaLinha === "function") ? domSeloDaLinha(i) : null;
  if (domS) nome.append(domS);

  /* "JÁ ESTUDEI ISTO" — o selo que abre a porta para o outro concurso.
   *
   * Ele NÃO diz que o tópico está feito, e não marca nada: diz que
   * existe material seu sobre este assunto, de outra prova. A decisão de
   * pular ou revisar continua sendo tomada por quem estudou, na hora em
   * que olhar o que já escreveu. */
  /* O MESMO VÍNCULO, TRÊS FRASES — porque ele atravessa três momentos.
   *
   * Ligado antes de qualquer estudo (modo "vou estudar os dois"), o selo
   * avisa que o assunto cai nas duas provas: é a hora em que isso muda
   * o que você faz, porque um estudo pode render por dois.
   * Depois que o diário registrar, ele passa a dizer onde e quando.
   * E quando houver resumo, cartões ou questões do outro lado, ele abre
   * a porta para eles.
   *
   * Nenhum dos três marca coisa alguma como estudada: quem decide pular
   * ou revisar é quem estudou. */
  const jaEst = (typeof vkAcervoDoTopico === "function")
    ? vkAcervoDoTopico(i.disciplina, i.nome) : null;
  /* (19.87.0) na linha da agenda que já junta os dois editais, o selo "+ outro edital" diz o mesmo que "também cai em" */
  const soCoincideJunto = !!(jaEst && !jaEst.temAlgo && !jaEst.temEstudo && i.tambem && i.tambem.length);
  if (jaEst && jaEst.temVinculo && !soCoincideJunto) {
    const b = document.createElement("button");
    b.type = "button";
    /* O NOME DO CONCURSO VEM DE ONDE A FRASE VAI FALAR.
     * Dizendo "já estudei", o nome tem de sair do diário; dizendo
     * "também cai em", tem de sair do edital onde o tópico consta. Um
     * campo só para os dois foi exatamente o que produziu a afirmação
     * falsa. */
    const doEstudo = (jaEst.itens || []).filter((x) => x.estudado)[0];
    const doOutro = (jaEst.itens || []).filter((x) => x.ondeConsta)[0];
    b.className = "ed-item-jaestudei"
      + (jaEst.temAlgo ? "" : (jaEst.temEstudo ? " sem-material" : " so-coincide"));
    b.textContent = jaEst.temAlgo ? t("vka_selo")
      : (jaEst.temEstudo ? t("vka_selo_sem_material")
                         : t("vka_selo_coincide",
                             { c: edNomeCurtoConcurso((doOutro && doOutro.ondeConsta)
                                  || (doEstudo && doEstudo.concurso) || "?") }));
    b.title = jaEst.temAlgo ? t("vka_selo_aj") : t("vka_selo_coincide_aj");
    /* o nome inteiro do outro concurso continua dito: no balão e para quem usa leitor de tela */
    if (!jaEst.temAlgo && !jaEst.temEstudo) {
      const inteiro = t("vka_selo_coincide", { c: (doOutro && doOutro.ondeConsta) || (doEstudo && doEstudo.concurso) || "?" });
      b.title = inteiro + " — " + b.title;
      if (b.setAttribute) b.setAttribute("aria-label", inteiro);
    }
    b.onclick = (ev) => { ev.stopPropagation(); vkaAbrir(i.disciplina, i.nome, i.edital || ""); };
    nome.append(b);
  }

  /* A TRAVA DIZ QUE ATUOU. Ela dobra a presença da disciplina na semana;
   * fazer isso calado seria a agenda mudando sozinha, que é exatamente a
   * reclamação que deu origem a tudo isto. */
  if (i.trava) {
    const tv = document.createElement("span");
    tv.className = "ed-item-trava";
    tv.textContent = t("ed_trava", { b: i.travaBloco || "?" });
    tv.title = t("ed_trava_aj");
    nome.append(tv);
  }

  /* E QUANDO ELA CEDE, TAMBÉM DIZ.
   *
   * O bloco desta disciplina encolheu de 60 para 45 minutos porque ela
   * já está coberta com folga e revisada. Encolher calado seria a
   * agenda mudando sozinha — a mesma reclamação que deu origem à trava,
   * do outro lado do sinal. */
  if (i.cedeu) {
    const cd = document.createElement("span");
    cd.className = "ed-item-cede";
    cd.textContent = t("ed_cede");
    cd.title = t("ed_cede_aj", {
      c: i.cedeu.cobertura, a: i.cedeu.alvo, r: i.cedeu.revisao,
      de: i.faixaAntes, para: i.faixa });
    nome.append(cd);
  }

  const porq = document.createElement("div");
  porq.className = "ed-item-porque";
  if (!semDisciplina) {
    /* (19.94.0) a disciplina é texto: "ver a disciplina" está no menu "⋯" da linha (era um link sublinhado no meio da
     * frase, um alvo a mais em cada linha) */
    const bd = document.createElement("span");
    bd.className = "ed-item-dnome";
    bd.textContent = i.disciplina;
    porq.append(bd, document.createTextNode(" · " + edPorque(i, true, { curto: true })));
  } else porq.textContent = edPorque(i, true, { curto: true });
  meio.append(nome, porq);

  const min = document.createElement("b");
  min.className = "ed-item-min";
  /* "1h" diz quanto; "seg 19:00 · 1h" diz quando, e é o quando que vira
   * compromisso. A agenda só aparece na semana atual, onde faz sentido. */
  /* SÓ O DIA. O horário de início era invenção do app: ninguém estuda às
   * 05:40 porque uma conta de divisão disse isso, e o número dava ao plano
   * uma precisão que ele não tem. O que serve é o dia e quanto tempo. */
  /* (19.119.0) NEM O DIA. "seg · 30min" era o mesmo defeito do horário: um dia que ninguém escolheu, e que ficava velho
   * no dia seguinte. A linha diz quanto; o QUANDO é a ordem da lista e os grupos "Hoje" / "Depois, nesta semana". */
  min.textContent = horasTexto(edMinSemana(i));
  /* (v18.92.0) só parte dos ramos coube nesta semana: diz quantos e quanto o tópico pede ao todo */
  if (i.ramosSemana && i.ramosSemana.length) {
    const pend = (i.ramos || []).filter((r) => !r.feito && !r.pulado).length;
    min.title = t("ed_ramos_semana_tip", { n: i.ramosSemana.length, p: pend, t: horasTexto(i.minutos) });
    min.textContent += " · " + t("ed_ramos_semana", { n: i.ramosSemana.length, p: pend });
  }

  /* BARRA DO TÓPICO: o que você já pôs contra o que ele pede.
   *
   * A BARRA TRAVA EM 100%, O NÚMERO NÃO PODE TRAVAR.
   * Uma barra não sabe passar da própria caixa, e tudo bem. Mas o rótulo
   * dizia "1h15 de 30min · 100%", que é falso de duas formas: 1h15 de
   * 30min são 250%, e o "100%" faz parecer que o plano foi cumprido na
   * medida — quando o tópico custou duas vezes e meia o previsto.
   *
   * Isso não é detalhe estético. O plano inteiro é uma conta de horas: se
   * cada tópico consome 2,5× o reservado, as 40h da semana rendem 16h de
   * matéria, e a pessoa chega na prova com um terço do edital que a tela
   * jurava estar coberto. Esconder o excedente esconde exatamente o dado
   * que denuncia isso. */
  /* NUMA REVISÃO, A CONTA É OUTRA.
   * O orçamento da linha (i.minutos) é o da revisão — metade do de um
   * tópico novo. Medir contra ele o tempo de TODA a vida do tópico dava
   * "1h15 de 30min" numa revisão que sequer tinha começado. */
  /* tópico com ramos em estudo: o orçamento da barra é o do tópico INTEIRO (o plano reserva só o que falta) */
  const orcMin = (!i.ehRevisao && i.minutosTotal) ? i.minutosTotal : i.minutos;
  const totalMin = minutosDoTopico(i.chave);
  const feitoMin = i.ehRevisao ? minutosDeRevisao(i.chave, i.quando) : totalMin;
  const pctReal = orcMin ? Math.round((feitoMin / orcMin) * 100) : 0;
  const pctT = Math.min(100, pctReal);
  const excedeu = pctReal > 115;      /* folga: 34min de 30min não é notícia */
  const barraT = document.createElement("div");
  barraT.className = "it-barra";
  const fillT = document.createElement("div");
  fillT.className = "it-fill" + (excedeu ? " excedeu"
    : (pctT >= 100 ? " cheio" : (pctT > 0 ? " parcial" : "")));
  fillT.style.width = pctT + "%";
  barraT.append(fillT);
  /* revisão que ainda não começou: sem barra e sem "0 de 30min" — o "seg · 30min" à direita já diz quanto ela pede */
  if (i.ehRevisao && !feitoMin) barraT.hidden = true;
  barraT.title = excedeu
    ? t("ed_it_barra_mais", { f: horasTexto(feitoMin), p: horasTexto(orcMin),
        pct: pctReal, extra: horasTexto(feitoMin - orcMin) })
    : t("ed_it_barra", { f: horasTexto(feitoMin), p: horasTexto(orcMin), pct: pctT });
  meio.append(barraT);
  /* O NÚMERO AO LADO DA BARRA. Barra sozinha se lê "mais ou menos pela
   * metade" — e "25min de 1h" é uma decisão diferente de "50min de 1h".
   * Só aparece quando há tempo registrado: escrever "0min de 1h · 0%" em
   * 230 linhas seria ruído em cima do que ainda não começou. */
  /* NUMA REVISÃO, SÓ COM TEMPO DESTA REVISÃO. O "0 de 30min de revisão" repetia o "seg · 30min" da direita, e a
   * soma de TODAS as revisões fazia a 2ª nascer cumprida ("35min de 30min") — ver minutosDeRevisao. */
  if (feitoMin > 0) {
    const num = document.createElement("div");
    num.className = "it-num" + (excedeu ? " excedeu" : (pctT >= 100 ? " cheio" : ""));
    num.textContent = (excedeu
      ? t("ed_it_num_mais", { f: horasTexto(feitoMin), p: horasTexto(orcMin),
          extra: horasTexto(feitoMin - orcMin) })
      : t("ed_it_num", { f: horasTexto(feitoMin), p: horasTexto(orcMin), pct: pctT }))
      + (i.ehRevisao ? " " + t("ed_it_de_revisao") : "");
    meio.append(num);
  }
  /* O TEMPO TOTAL CONTINUA VISÍVEL — em outra linha, e nomeado.
   * Ele é informação boa ("já pus 1h15 neste tópico ao todo"); o erro
   * era usá-lo como se fosse o tempo da revisão. Numa revisão que ainda
   * não começou, esta é a única linha que aparece. */
  /* O HISTÓRICO EM UMA LINHA: "Estudado em 13/09 · 1ª revisão em 21/09 com questões (há 21 dias) · 1h40 no tópico".
   * Eram três linhas com a mesma data em formatos diferentes. O total só numa revisão (no estudo, a barra já é ele). */
  const hist = typeof edHistoricoDoTopico === "function" ? edHistoricoDoTopico(typeof edDiario !== "undefined" ? edDiario : [], i.chave, hojeISO()) : null;
  if (hist) {
    const ul = document.createElement("div");
    ul.className = "it-num ed-item-ultima";
    ul.textContent = edHistoricoTexto(hist, i.nRev, i.ehRevisao ? totalMin : 0);
    ul.title = t("ed_hist_ajuda");
    meio.append(ul);
  }

  /* Os cinco materiais (resumo, cartões, lei seca, jurisprudência, questões) vêm de edRecursosDoTopico, o mesmo lugar
   * que a sanfona de "Horas por assunto" usa — as duas telas nunca divergem sobre o que "existe". */
  const r = edRecursosDoTopico(i.disciplina, i.nome, i.edital || (typeof editalAtual !== "undefined" ? editalAtual : "") || "");
  if (i.ramos && i.ramos.length) meio.append(edRamosNaLinha(i));
  /* (19.94.0) O MATERIAL EM TEXTO. Eram até cinco etiquetas clicáveis ("resumo", "lei seca", "+ resumo", "🤖 resumo pela
   * IA"…) e mais "📚 materiais" e "começar" — três caminhos para a mesma ficha. A linha diz o que existe; abrir é com
   * "▶ Estudar". */
  meio.append(edTemTexto(r));

  /* a despedida precisa reencontrar esta linha depois; sem a chave aqui ela
   * teria de comparar por texto, que quebra com nomes parecidos */
  li._itemChave = i.chave;

  /* (19.94.0) UM BOTÃO E UM MENU. A linha tinha cerca de dez alvos (registrar, tirar, o link da disciplina, o "?" dos
   * ramos, "ver os N ramos", as etiquetas de material, "começar", "📚 materiais", "↺" e os selos de edital). Agora:
   * "▶ Estudar" abre a ficha do tópico — já no ramo da vez —, onde estão o material, o próximo passo do Domínio e o
   * registro; o "⋯" guarda o resto, por extenso. */
  const acoes = document.createElement("div");
  acoes.className = "ed-item-acoes";
  const est = document.createElement("button");
  est.type = "button";
  est.className = "btn-min btn-min-ok ed-estudar";
  est.textContent = t("ed_estudar_bt");
  /* (19.270.0) o ramo da vez é o PRIMEIRO da ordem única (a mesma do indicador e do "Próximo ramo" da ficha) */
  const vezId = i.feito ? "" : ((i.ramosOrdem || [])[0] || (i.sessao || [])[0] || "");
  const vez = vezId ? (i.ramos || []).find((x) => x.id === vezId && !x.visto && !x.pulado) : null;
  est.title = vez ? t("ed_estudar_bt_ramo_tip", { r: vez.nome }) : t("ed_estudar_bt_tip");
  est.onclick = (ev) => {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    edAbrirFicha(i.disciplina, i.nome, { ramo: vez ? vez.id : "", ramos: i.ramos || [], item: i,
      editalId: i.edital || (typeof editalAtual !== "undefined" ? editalAtual : "") || "" });
  };
  const bm = document.createElement("button");
  bm.type = "button";
  bm.className = "btn-min ed-mais-bt";
  bm.textContent = "⋯";
  bm.title = t("ed_mais_tip");
  bm.setAttribute("aria-label", t("ed_mais_aria", { n: i.titulo || i.nome }));
  bm.setAttribute("aria-haspopup", "menu");
  bm.setAttribute("aria-expanded", "false");
  const menu = document.createElement("div");
  menu.className = "ed-menu";
  menu.setAttribute("role", "menu");
  menu.hidden = true;
  bm.onclick = (ev) => {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    edMenuAbrir(bm, menu, () => edItensDaLinha(li, i, semDisciplina, jaEst, bm));
  };
  acoes.append(min, est, bm, menu);

  li.append(pt, meio, acoes);
  return li;
}

/* (19.94.0) o material do tópico em uma linha de texto: "tem: resumo · lei seca · 12 cartões" ou "ainda sem material" */
function edTemTexto(r) {
  const p = [];
  if (r.temTxt) p.push(t("ed_st_resumo"));
  if (r.temLei) p.push(t("ed_st_lei"));
  if (r.nCards) p.push(r.nCards === 1 ? t("ed_st_cartao") : t("ed_st_cartoes", { n: r.nCards }));
  if (r.nQ) p.push(r.nQ === 1 ? t("ed_st_questao") : t("ed_st_questoes", { n: r.nQ }));
  if (r.nJur) p.push(r.nJur === 1 ? t("ed_st_juris_1") : t("ed_st_juris", { n: r.nJur }));
  const d = document.createElement("div");
  d.className = "ed-item-tem" + (p.length ? "" : " vazio");
  d.textContent = p.length ? t("ed_tem", { l: p.join(" · ") }) : t("ed_tem_nada");
  return d;
}

/* (19.94.0) O "⋯" DA LINHA, por extenso. A ordem é a do uso: registrar (o que se faz depois de estudar), desfazer,
 * tirar da agenda, o porquê e, por fim, ir a outro lugar (a disciplina, o outro edital, o edital da linha). */
function edItensDaLinha(li, i, semDisciplina, jaEst, ancora) {
  const itens = [];
  itens.push({ cls: "ed-menu-reg", rot: t(i.ehRevisao ? "ed_menu_reg_rev" : i.feito ? "ed_menu_reg_mais" : "ed_menu_reg"),
    dica: t(i.feito ? "ed_reg_mais" : "ed_reg_novo"), faz: () => abrirRegistro(i) });
  if (i.feito) itens.push({ cls: "ed-menu-desfazer", rot: t("ed_menu_desfazer"), dica: t("ed_desmarcar"), faz: () => edMarcar(i, null, null) });
  itens.push({ cls: "ed-menu-fora", rot: t("ed_menu_fora"), dica: t("fa_btn_ajuda"), faz: () => faAbrir(i) });
  if (i.disciplina && i.nome && typeof patAbrir === "function") itens.push({ cls: "ed-menu-ia", rot: t("pia_titulo"), dica: t("pat_tip_faltam", { tp: i.nome }), faz: () => patAbrir({ disciplina: i.disciplina, topico: i.nome, editalId: i.edital || (typeof editalAtual !== "undefined" ? editalAtual : "") || "", de: "agenda" }) });
  itens.push({ cls: "ed-menu-porque", rot: t("ed_menu_porque"), faz: () => { if (typeof dicaMostrar === "function") dicaMostrar(ancora || li, edPorQueAgora(i)); } });
  if (!semDisciplina && i.disciplina) itens.push({ cls: "ed-menu-disc", rot: t("ed_menu_disc", { d: i.disciplina }), dica: t("ed_abrir_disc", { d: i.disciplina }), faz: () => edAbrirDisciplinaDaLinha(i) });
  if (jaEst && jaEst.temVinculo && typeof vkaAbrir === "function") itens.push({ cls: "ed-menu-vinc", rot: t("ed_menu_vinc"), faz: () => vkaAbrir(i.disciplina, i.nome, i.edital || "") });
  (li && li._menuMais || []).forEach((o) => itens.push(o));
  return itens;
}

/* a cor do ponto e o motivo, por extenso — o que antes só aparecia ao passar o mouse no ponto */
function edPorQueAgora(i) {
  return [edPorque(i, true), edExplicarCor(i)].filter(Boolean).join("\n\n");
}

/* (19.94.0) UM MENU ABERTO POR VEZ, que fecha com um clique fora ou com Esc e devolve o foco ao botão. `itens` é uma lista
 * (ou uma função que a devolve, para o menu nascer com o estado da hora) de {rot, faz, dica, cls, id}. */
let edMenuAtual = null;
function edMenuFechar() {
  const m = edMenuAtual;
  edMenuAtual = null;
  if (!m) return;
  m.menu.hidden = true;
  try { m.bt.setAttribute("aria-expanded", "false"); } catch (e) {}
  try { document.removeEventListener("click", m.fora, true); document.removeEventListener("keydown", m.tecla); } catch (e) {}
}
function edMenuAbrir(bt, menu, itens) {
  const jaAberto = !!(edMenuAtual && edMenuAtual.menu === menu);
  edMenuFechar();
  if (jaAberto || !bt || !menu) return null;
  menu.innerHTML = "";
  (typeof itens === "function" ? itens() : (itens || [])).filter(Boolean).forEach((o) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ed-menu-item" + (o.cls ? " " + o.cls : "");
    b.setAttribute("role", "menuitem");
    if (o.id) b.id = o.id;
    b.textContent = o.rot;
    if (o.dica) b.title = o.dica;
    b.onclick = (ev) => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      /* FECHA ANTES DE AGIR: a ação costuma abrir outra janela, e um menu aberto atrás dela reaparece sem contexto */
      edMenuFechar();
      try { o.faz(); } catch (e) { try { reg("ERRO", "menu ⋯", String(e && e.message)); } catch (e2) {} }
    };
    menu.append(b);
  });
  menu.hidden = false;
  try { bt.setAttribute("aria-expanded", "true"); } catch (e) {}
  const dentro = (n) => { for (let x = n; x; x = x.parentNode) { if (x === menu || x === bt) return true; } return false; };
  const fora = (ev) => { if (ev && dentro(ev.target)) return; edMenuFechar(); };
  const tecla = (ev) => { if (ev && ev.key === "Escape") { edMenuFechar(); try { bt.focus(); } catch (e) {} } };
  edMenuAtual = { menu, bt, fora, tecla };
  try { document.addEventListener("click", fora, true); document.addEventListener("keydown", tecla); } catch (e) {}
  try { const p = menu.querySelector(".ed-menu-item"); if (p && p.focus) p.focus(); } catch (e) {}
  return menu;
}

/* A AGENDA PERGUNTA "ESTE SAIU?" NUM LUGAR SÓ.
 * O hub e a lista do edital desenham linhas por caminhos diferentes;
 * cada um consultando a gaveta por conta própria era como nasceriam
 * dois critérios para a mesma pergunta. */
/* A COR, EM PALAVRAS. Uma frase que diz o que a cor significa e de onde
 * ela veio — peso da disciplina × peso do tópico — para a ordem da
 * agenda poder ser conferida em vez de obedecida no escuro. */
function edExplicarCor(i) {
  const faixa = i && i.faixa ? t("ed_faixa_" + i.faixa) : null;
  if (!faixa) return t("ed_cor_sem_plano");
  const temPeso = i.disciplinaPeso != null && i.peso != null;
  return t("ed_cor_ajuda", { faixa })
    + (temPeso ? " " + t("ed_cor_conta",
        { d: i.disciplinaPeso, p: i.peso, b: i.disciplinaPeso * i.peso }) : "");
}

function edEstaFora(chave) {
  return typeof faEstaFora === "function" ? faEstaFora(chave) : false;
}

/* ---------------- TIRAR DA AGENDA, COM O PORQUÊ ---------------- */
let faItemAlvo = null;

function faAbrir(item) {
  if (!item || !$("dlgForaAgenda")) return;
  faItemAlvo = item;
  $("faAlvo").textContent = t("fa_alvo", {
    d: item.disciplina || "?", t: item.nome || item.topico || "?" });

  [["faTempo", "adiado"], ["faVez", "dispensado"]].forEach(([id, tipo]) => {
    const cx = $(id);
    if (!cx) return;
    cx.innerHTML = "";
    FA_MOTIVOS.filter((m) => m.tipo === tipo).forEach((m) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn-min";
      b.textContent = t("fa_motivo_" + m.id)
        + (m.dias ? "  \u00b7  " + t("ed_fa_dias", { n: m.dias }) : "");
      b.onclick = () => faConfirmar(m.id);
      cx.append(b);
    });
  });
  abrirModal("dlgForaAgenda");
}

function faConfirmar(motivoId) {
  const item = faItemAlvo;
  const m = faMotivo(motivoId);
  if (!item || !m) return;
  const r = faTirar(item, motivoId);
  $("dlgForaAgenda").close();
  faItemAlvo = null;
  if (!r) return;
  /* recibo: o que aconteceu e o que esperar. "Sumiu da tela" sozinho
   * não distingue adiado de dispensado, que é justamente a diferença
   * que este gesto criou. */
  uiAlert(t(r.tipo === "adiado" ? "fa_feito_adiado" : "fa_feito_dispensado",
    { t: item.nome || item.topico || "?", d: r.ate || "" }));
  try { edRender(); } catch (e) {}
  try { hubPintarAgenda(); } catch (e) {}
}

function faListaAbrir() {
  const box = $("faListaCx");
  if (!box) return;
  box.innerHTML = "";
  const ad = faAdiados(), di = faDispensados();
  $("faListaResumo").textContent = (ad.length || di.length)
    ? t("fa_lista_resumo", { a: ad.length, d: di.length,
        h: horasTexto(faMinutosDispensados()) })
    : t("fa_lista_vazia");

  ad.concat(di).forEach((r) => {
    const li = document.createElement("div");
    li.className = "duv-item";
    const tit = document.createElement("div");
    tit.className = "duv-trecho";
    tit.textContent = (r.disciplina ? r.disciplina + " › " : "") + (r.topico || r.chave);
    const mot = document.createElement("div");
    mot.className = "fa-item-motivo";
    mot.textContent = t("fa_motivo_" + r.motivo)
      + (r.ate ? " · " + t("fa_volta_em", { d: r.ate })
               : " · " + t("fa_dispensado_rot"));
    const b = document.createElement("button");
    b.type = "button"; b.className = "btn-min";
    b.textContent = t("fa_voltar");
    b.title = t("fa_voltar_ajuda");
    b.onclick = () => {
      faVoltar(r.chave);
      faListaAbrir();
      try { edRender(); } catch (e) {}
      try { hubPintarAgenda(); } catch (e) {}
    };
    li.append(tit, mot, b);
    box.append(li);
  });
  abrirModal("dlgForaLista");
}

/* A frase que explica a recomendação. Sem ela, "Esta semana" é uma ordem sem
 * argumento — e ordem sem argumento a pessoa ignora, ou pior, segue sem
 * perceber que está errada. */
/* opc.curto (a linha da agenda): sem "2ª revisão: última sessão há N dias" — o selo diz qual revisão e a linha do
 * histórico diz quando; repetir era o que deixava a linha difícil de ler. O registro e o Raio-X usam a versão longa. */
/* "SEFAZ Alagoas - Auditor Fiscal 2026" → "SEFAZ Alagoas"; "TCE-PE Auditor de Controle Externo - Contas Públicas" →
 * "TCE-PE Auditor": o que vem antes do " - ", até duas palavras. O selo de "também cai em" disputava atenção com o título. */
function edNomeCurtoConcurso(c) {
  const s = String(c || "").split(/\s[-–—]\s/)[0].trim();
  const p = s.split(/\s+/).filter(Boolean);
  return p.length ? p.slice(0, 2).join(" ") : String(c || "");
}

function edPorque(i, semDisciplina, opc) {
  const p = i.porque || {};
  const curto = !!(opc && opc.curto);
  const disc = semDisciplina ? "" : i.disciplina + " · ";
  /* "disciplina vale X% da prova" era a informação mais fraca da linha: é da
   * disciplina, não do tópico, e já aparece no painel e no mapa. Quando há
   * histórico em outro concurso, ela cede o lugar — porque "já vi isto há 9
   * dias" muda o que você faz agora, e a fatia da disciplina não. */
  const h = edMarcaHistorico(i);
  const fatia = h || t("ed_pq_fatia", { p: p.fatia });
  if (curto && (p.tipo === "rev_vencida" || p.tipo === "rev_pendente")) return disc + fatia;
  if (p.tipo === "rev_vencida")
    return disc + (p.nRev ? t("ed_pq_rev_n", { k: p.nRev + 1, n: p.dias }) : t("ed_pq_rev_vencida", { n: p.dias })) + " · " + fatia;
  if (p.tipo === "rev_pendente") return disc + t("ed_pq_rev_pendente") + " · " + fatia;
  if (p.tipo === "concluido") return disc + t("ed_pq_concluido");
  /* SEM DADO, DIZER QUE NAO HA — nao imprimir a moldura vazia.
   * Faltando "porque", isto saia como "peso , · ed_faixa_undefined ·
   * disciplina vale ,% da prova": tres campos com cara de informacao e
   * nenhum conteudo, o que e pior do que uma linha curta e verdadeira. */
  if (p.peso == null || !i.faixa) return disc + t("ed_pq_sem_plano");
  return disc + t("ed_pq_peso", { peso: p.peso, faixa: t("ed_faixa_" + i.faixa) })
    + " · " + fatia;
}

/* A marca de histórico, em texto curto. Devolve vazio quando não há
 * vínculo — e vazio é a resposta certa: inventar "sem histórico" em toda
 * linha só encheria a tela de ruído. */
function edMarcaHistorico(i) {
  if (typeof vkHistorico !== "function") return "";
  const h = vkHistorico(i.disciplina, i.nome, i.estado, edDiario);
  if (!h || h.marca === "sem_historico" || h.marca === "estudado_aqui"
      || h.marca === "revisado_aqui") return "";
  return t("vk_marca_" + h.marca, { c: h.concurso || "?", n: h.dias });
}

/* ------------------------------------------------------------------
 * DIÁRIO DE ESTUDOS
 * O progresso diz ONDE você está; o diário diz COMO chegou lá. É ele que
 * responde "quanto rendeu esta semana?" — pergunta que o estado atual não
 * sabe responder, porque ele só guarda o resultado. Append-only.
 * ------------------------------------------------------------------ */
let edDiario = [];
const DIARIO_MAX = 1500;

function carregarDiario() {
  try { edDiario = JSON.parse(localStorage.getItem("eac_edital_diario") || "[]"); }
  catch (e) { edDiario = []; }
  if (!Array.isArray(edDiario)) edDiario = [];
}
function salvarDiario() {
  while (edDiario.length > DIARIO_MAX) edDiario.shift();
  try { guardar("eac_edital_diario", JSON.stringify(edDiario)); }
  catch (e) {}
}
/* O DIA DE HOJE, NO FUSO DE QUEM ESTUDA.
 *
 * Era "toISOString().slice(0, 10)", que devolve o dia em UTC. No Brasil
 * isso significa que TODO REGISTRO FEITO DEPOIS DAS 21H é gravado com a
 * data de amanhã — e quem estuda para concurso estuda à noite.
 *
 * O estrago é silencioso e composto: a sessão aparece no diário num dia
 * que ainda não chegou; a revisão passa a ser contada a partir da data
 * errada; e "dias desde que estudei" fica negativo, o que nenhuma tela
 * espera. Nada disso avisa, e nada disso se corrige depois — a data que
 * foi gravada é a que ficou.
 *
 * Aqui o dia vem dos componentes LOCAIS, que é o que a pessoa vê no
 * relógio dela. */
function hojeISO() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0")
    + "-" + String(d.getDate()).padStart(2, "0");
}

/* Para QUAL concurso foi este estudo. Hoje o app tem um edital só, mas o
 * registro é para sempre: sem esta marca, o dia em que existirem dois planos
 * os históricos se misturam e não há como separá-los depois — informação que
 * não foi gravada na hora não se recupera. Enquanto os planos com nome não
 * existem, a identidade vem do cabeçalho "#" do edital. */
function concursoAtual() {
  try {
    const c = lerEdital($("editalTexto").value).cfg;
    return { nome: c.concurso || "", prova: c.prova || "" };
  } catch (e) { return { nome: "", prova: "" }; }
}

/* o tópico está fora da agenda desta semana? (pela última lista que a agenda desenhou; sem agenda, não se sabe: não) */
function edForaDaTrilha(i) {
  try {
    const ag = typeof hubUltimaAgenda !== "undefined" ? hubUltimaAgenda : null;
    const ed = typeof editalAtual !== "undefined" ? String(editalAtual || "") : "";
    if (!ag || !Array.isArray(ag.itens) || !Array.isArray(ag.editais) || !ed || ag.editais.indexOf(ed) < 0 || !i || !i.chave) return false;
    const casa = (x) => x && String(x.edital) === ed && x.chave === i.chave;
    return !ag.itens.some((x) => casa(x) || (x.tambem || []).some(casa));
  } catch (e) { return false; }
}
/* (19.347.0) o dia do registro: detalhe.dia, quando a pessoa disse que foi antes; senão, hoje. Nunca o futuro. */
function edDiaDoRegistro(detalhe) {
  const d = String((detalhe && detalhe.dia) || ""), h = hojeISO();
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && d < h ? d : h;
}
let edUltimaLinha = null;     /* a linha que anotarDiario acabou de gravar: com dia escolhido, ela pode não ser a última da lista */
function anotarDiario(i, acao, detalhe) {
  const dia = edDiaDoRegistro(detalhe), hoje = hojeISO();
  const linha = { d: dia, c: i.chave, n: i.nome, disc: i.disciplina,
                  /* (19.265.0) o domínio declarado não é estudo: zero minutos (sem cair no tempo previsto do tópico) */
                  p: i.bruto, m: detalhe && detalhe.dom ? 0 : ((detalhe && detalhe.minutos) || i.minutos),
                  dom: (detalhe && detalhe.dom) || undefined,
                  f: (detalhe && detalhe.formas) || null,
                  hu: (detalhe && detalhe.humor) || null, a: acao,
                  q: (detalhe && detalhe.questoes) || null,
                  onde: (detalhe && detalhe.onde) || null,
                  obs: (detalhe && detalhe.obs) || null,
                  /* ramos afetados por este registro (e a marca de ANTES de cada um, para o desfazer) */
                  rm: (detalhe && detalhe.rm && detalhe.rm.length) ? detalhe.rm : undefined,
                  /* (v18.58.0) de onde veio o tempo: "voce" (digitado), "medido" (sessão de questões/leitura), "plano" */
                  mo: (detalhe && detalhe.mo) || undefined,
                  /* (19.255.0) registro conjunto: as linhas de uma mesma sessão com vários tópicos levam o mesmo g */
                  g: (detalhe && detalhe.g) || undefined,
                  /* (19.257.0) TROCADO: a tela sugeriu este outro tópico (chave) e a pessoa registrou o que estudou de fato */
                  tr: (detalhe && detalhe.tr) || undefined, trn: (detalhe && detalhe.tr && detalhe.trn) || undefined,
                  /* (19.216.0) FORA DA TRILHA: o tópico não estava na agenda desta semana (estudado pelos pontos fracos,
                   * pelo painel ou adiantando a semana seguinte). O tempo conta na meta igual; a marca é para a trilha
                   * dizer de onde ele veio. */
                  /* a agenda é a DESTA semana: de uma semana que passou, não se sabe o que estava nela */
                  ft: dia >= edSemanaCalendario(hoje).ini && edForaDaTrilha(i) ? 1 : undefined,
                  cc: concursoAtual().nome };
  /* o diário fica na ordem dos dias (a tela, a marca e o desfazer contam com isso): o dia que passou entra no lugar dele */
  let k = edDiario.length;
  if (dia < hoje) while (k > 0 && edDiario[k - 1] && edDiario[k - 1].d !== "?" && String(edDiario[k - 1].d) > dia) k--;
  edDiario.splice(k, 0, linha);
  edUltimaLinha = linha;
  salvarDiario();
}

/* O diário nasceu na v8.58; quem já tinha progresso marcado via o contador
 * cheio e o diário vazio — dois números do mesmo app se contradizendo. Aqui
 * o que já estava marcado entra como registro, com a data que houver. */
function completarDiario(itens) {
  const tem = new Set(edDiario.map((x) => x.c));
  let n = 0;
  (itens || []).forEach((i) => {
    /* MARCA DE RAMO NÃO VIRA REGISTRO. Uma versão antiga passou os ramos por aqui como se fossem tópicos: cada ramo
     * marcado ganhou um registro com o tempo PREVISTO dele — 4h09 de estudo inventado num dia de 1h05. O estudo de
     * verdade já está no registro do tópico (com os ramos em "rm"). */
    if (!i.estado || tem.has(i.chave) || String(i.chave || "").indexOf("›#") >= 0) return;
    edDiario.push({ d: i.quando || "?", c: i.chave, n: i.nome, disc: i.disciplina,
                    p: i.bruto, m: i.minutos, f: null, a: i.estado, retro: true,
                    cc: concursoAtual().nome });
    n++;
  });
  if (n) { salvarDiario(); reg("EDITAL-DIARIO", n + " marca(s) antigas viraram registro"); }
}

/* Períodos do diário. "Últimos 7 dias" era a única janela, e ela não
 * responde "quanto rendi este mês" nem "quanto já pus neste ciclo". */
const DIARIO_PERIODOS = [1, 7, 30, 90, 0];   /* 0 = tudo, 1 = hoje */
let diarioPeriodo = 7;

function estatisticasDiario(dias) {
  const n = dias === undefined ? 7 : dias;
  const limite = n ? Date.now() - n * 86400000 : 0;
  const recentes = edDiario.filter((x) => (!limite
      || new Date(x.d + "T00:00:00") >= limite)
    && x.a !== "pendente");
  return {
    eventos: recentes.length,
    topicos: new Set(recentes.map((x) => x.c)).size,
    peso: recentes.reduce((a, x) => a + (x.p || 0), 0),
    minutos: recentes.reduce((a, x) => a + (x.m || 0), 0),
    revisoes: recentes.filter((x) => x.a === "revisado").length,
    /* média por dia com estudo — "12h em 30 dias" e "12h em 3 dias" são
     * situações opostas, e o total sozinho não distingue as duas */
    dias: new Set(recentes.map((x) => x.d)).size,
  };
}

/* Apagar um registro do diário desfaz a marca, quando ele for o ÚLTIMO
 * daquele tópico: o estado volta a ser o que o registro anterior dizia, ou
 * pendente se não houver. Sem isso o diário viraria um arquivo de coisas
 * erradas que ninguém consegue consertar. */
function apagarDoDiario(idx) {
  const x = edDiario[idx];
  if (!x) return;
  const ultimoDoTopico = edDiario.reduce(
    (m, y, k) => (y.c === x.c ? k : m), -1) === idx;
  edDiario.splice(idx, 1);
  const eraEspelho = !!x.esp;
  edEspelhosDesfazer(x);
  if (eraEspelho) {
    /* a linha de espelho é de OUTRO edital: já foi devolvida lá; nada a fazer no progresso deste */
  } else if (ultimoDoTopico && x.rm && x.rm.length) {
    /* registro de um tópico COM ramos: devolve a marca de antes de cada ramo que ele tocou */
    edRamosDesfazer(edProgresso, { chave: x.c }, x.rm);
  } else if (ultimoDoTopico) {
    /* a marca do registro anterior, com o número de revisões contado no diário (revisão espaçada) */
    const antM = edMarcaDoDiario(edDiario, x.c);
    if (antM) edProgresso[x.c] = antM;
    else delete edProgresso[x.c];
  }
  salvarDiario();
  /* GRAVAR e REPINTAR A AGENDA DO TOPO.
   * Faltavam as duas: sem edSalvar() a mudança de progresso ficava só na
   * memória e voltava ao recarregar; sem hubPintarAgenda() a barra do
   * tópico continuava cheia e o item seguia sumido da agenda, porque o
   * topo é montado por outra função. É a mesma armadilha do edMarcar na
   * v8.88 — quem muda progresso tem de gravar E repintar os dois lugares. */
  edSalvar();
  reg("EDITAL-DIARIO", "registro apagado: " + x.n,
      x.a + " de " + x.d + " · " + (x.m || 0) + "min"
      + (ultimoDoTopico ? " · era o último do tópico" : ""));
  edRender();
  if (typeof hubPintarAgenda === "function") hubPintarAgenda();
  abrirDiario();
}

/* =====================================================================
 * PASSO 0 DA REVISÃO — O QUE O APP ACHOU (Y2)
 *
 * A fonte é edAchadosDeRevisao (edital.js): diagnóstico de planejamento + problemas de leitura numa lista só, cada item dizendo
 * QUEM resolve. Aqui só se desenha: o que o app corrige ganha o botão de corrigir, o que é decisão da pessoa leva à linha, e o
 * que é da IA fica anotado como tal. Calculado uma vez por texto (memo) — o selo do botão e o diálogo usam o mesmo resultado.
 * ===================================================================== */
let edAchMemo = null;
function edAchadosAtuais() {
  const raw = $("editalTexto").value;
  const r = lerEdital(raw);
  /* o texto manda: data e horas do cabeçalho vencem os campos (que só acompanham o texto) */
  const prova = r.cfg.prova || ($("edProva") ? $("edProva").value : "");
  const horas = Number(r.cfg.horas || ($("edHoras") ? $("edHoras").value : 0));
  const chave = [raw, prova, horas, Object.keys(edProgresso || {}).length].join("\u0001");
  if (edAchMemo && edAchMemo.chave === chave) return edAchMemo.lista;
  const plano = montarPlano(r, { horas, prova, feitos: edProgresso });
  const lista = edAchadosDeRevisao(raw, r, plano);
  edAchMemo = { chave, lista };
  return lista;
}

/* o selo "· 4" no botão da bancada: quantos pontos a revisão tem a mostrar */
function edAchadosSelo() {
  const b = $("btnEditalColar");
  if (!b || !b.setAttribute) return;
  const n = $("editalTexto").value.trim() ? edAchadosAtuais().length : 0;
  if (n) b.setAttribute("data-n", String(n)); else b.removeAttribute("data-n");
}

const ED_ACH_FIXTXT = { numeracao: "ed_fix_numeracao", marcador: "ed_fix_marcador", unir: "ed_fix_rep", tirar_prompt: "ed_fix_prompt", tirar_ramo_topico: "ed_fix_ramo_topico" };
function edAchadosPintar() {
  const cx = $("edAchCx"), lista = $("edAchLista");
  if (!cx || !lista) return;
  const itens = $("editalTexto").value.trim() ? edAchadosAtuais() : [];
  const res = edResumoAchados(itens);
  const resumo = $("edAchRes");
  resumo.textContent = "";
  resumo.className = "";
  if (!itens.length) {
    resumo.textContent = $("editalTexto").value.trim() ? "· " + t("ed_ach_nenhum") : "";
    resumo.className = "ed-ach-ok";
  } else {
    /* (19.308.0) "1 ponto a revisar", e os graves só quando há */
    resumo.textContent = "· " + t(res.total === 1 ? "ed_ach_resumo1" : "ed_ach_resumo", { n: res.total })
      + (res.graves ? " · " + t(res.graves === 1 ? "ed_ach_grave1" : "ed_ach_graves", { g: res.graves }) : "");
    if (res.graves) resumo.className = "ed-ach-grave";
  }
  lista.innerHTML = "";
  if (!itens.length) {
    const p = document.createElement("div");
    p.className = "nota";
    p.textContent = $("editalTexto").value.trim() ? t("ed_ach_limpo") : t("ed_ach_vazio");
    lista.append(p);
  }
  itens.forEach((a) => {
    const div = document.createElement("div");
    div.className = "sug";
    const dot = document.createElement("span");
    dot.className = "dot " + (a.grave ? "dot-red" : "dot-org");
    const quem = document.createElement("span");
    quem.className = "sug-quem quem-" + a.quem;
    quem.textContent = t(a.quem === "app" ? "quem_app" : a.quem === "ia" ? "quem_ia" : "ed_ach_quem_voce");
    const tx = document.createElement("span");
    tx.textContent = a.msg || t(a.chave, a.params || {});
    div.append(dot, quem, tx);
    if (a.fix || a.linha) {
      const acoes = document.createElement("div");
      acoes.className = "sug-acao";
      /* (19.262.0) este botão muda o plano NA HORA (fora dos passos 1-2-3): o aviso diz isso, para não parecer que nada houve */
      if (a.fix && edFixDe(a.fix)) acoes.append(botaoMini(null, "btn-azul", async () => {
        const antes = $("editalTexto").value;
        await edAplicar(edFixDe(a.fix));
        edAchadosPintar();
        if ($("editalTexto").value !== antes) toastMsg(t("ed_ach_corrigiu", { o: t(ED_ACH_FIXTXT[a.fix]) }), 3500);
      }, t(ED_ACH_FIXTXT[a.fix])));
      if (a.linha) acoes.append(botaoMini("goto_error", "btn-cinza", () => {
        $("dlgEdColar").close();
        edIrParaLinha(a.linha);
      }));
      div.append(acoes);
    }
    lista.append(div);
  });
  if (edAchadosParaIA(itens).length) {
    const nota = document.createElement("div");
    nota.className = "nota";
    nota.textContent = t("ed_ach_ia_nota", { n: edAchadosParaIA(itens).length });
    lista.append(nota);
  }
  /* (19.308.0) é a tela de abertura da revisão: com algo a mostrar, a lista já vem aberta */
  edAchadosAbrir(itens.length > 0);
  if (typeof edColarPe === "function") edColarPe();
}

function edAchadosAbrir(abrir) {
  const lista = $("edAchLista"), b = $("btnEdAchAbrir"), seta = $("edAchSeta");
  if (!lista) return;
  lista.hidden = !abrir;
  if ($("edAchDica")) $("edAchDica").hidden = !abrir;
  if (b) b.setAttribute("aria-expanded", abrir ? "true" : "false");
  if (seta) seta.textContent = abrir ? "▾" : "▸";
}

/* =====================================================================
 * ONDE COPIAR, ONDE COLAR (Y2b)
 *
 * O desenho do Novo edital, na revisão: dois cartões (1 vai PARA a IA, 2 volta DA IA), o campo de colar como SEMÁFORO
 * (cinza = vazio, verde = entendi, âmbar = confira, vermelho = isto não é a resposta) e "Substituir" desligado enquanto o que
 * está na caixa não puder ser uma resposta. E a guarda do outro lado: colar a resposta da IA direto no editor da bancada
 * (que mistura/substitui sem conferência) pergunta antes e leva o texto para a caixa do passo 2.
 * ===================================================================== */
let edColarCruOriginal = null;
let edColarModo = "organizar";

/* "organizar" = monta o plano a partir do edital oficial (o ed_prompt de sempre); "corrigir" = a IA recebe o plano atual e
 * os pontos que são dela. O padrão é o que a pessoa provavelmente quer: com plano lido, corrigir; sem plano, organizar. */
function edColarTemPlano() {
  const raw = $("editalTexto").value;
  return !!raw.trim() && lerEdital(raw).disciplinas.length > 0 && !(edTextoSuspeito(raw) && edTextoSuspeito(raw).tipo === "prompt");
}
function edColarModoDefinir(modo) {
  const tem = edColarTemPlano();
  edColarModo = modo === "corrigir" && tem ? "corrigir" : "organizar";
  const o = $("btnEdColarModoOrg"), c = $("btnEdColarModoCor"), ex = $("edColarModoExp");
  if (o) o.setAttribute("aria-pressed", edColarModo === "organizar" ? "true" : "false");
  if (c) { c.setAttribute("aria-pressed", edColarModo === "corrigir" ? "true" : "false"); c.disabled = !tem; }
  if (ex) ex.textContent = t(edColarModo === "corrigir" ? "ed_colar_modo_exp_cor" : "ed_rev_pedir_exp");
  edColarPedidoRotulo();
  return edColarModo;
}
/* (19.262.0) O BOTÃO DIZ O QUE VAI COPIAR. Era sempre "Copiar o pedido para a IA", e trocar o modo só mudava uma linha
 * de texto miúda — a pessoa apertava "Corrigir o plano que já tenho" e não sabia se algo tinha acontecido. */
function edColarPedidoSoPesos() { return !!($("edColarSoPesos") && $("edColarSoPesos").checked && edColarTemPlano()); }
function edColarPedidoRotulo() {
  const b = $("btnEdColarPedido");
  if (!b) return "";
  const r = t(edColarPedidoSoPesos() ? "cp_c_pesos" : edColarModo === "corrigir" ? "cp_c_corrigir" : "cp_c_montar");
  cpVestir(b, r);
  if (b.classList) b.classList.remove("copiado");
  return r;
}
/* a escolha feita pelo toque: confirma com um aviso, e o pedido copiado antes deixa de valer (era do outro modo) */
function edColarModoEscolher(modo) {
  const antes = edColarModo;
  const m = edColarModoDefinir(modo);
  if (m !== modo) { toastMsg(t("ed_colar_modo_sem_plano"), 3500); return m; }
  if (m !== antes) {
    edColarPassos(false);
    if ($("edColarPedidoMsg")) $("edColarPedidoMsg").textContent = "";
  }
  toastMsg(t(m === "corrigir" ? "ed_colar_modo_ok_cor" : "ed_colar_modo_ok_org"), 2600);
  reg("EDITAL", "revisão com a IA: pedido escolhido", m);
  return m;
}
/* (19.308.0) AS TRÊS TELAS da revisão, uma por vez na mesma janela: "ver" (o que o app achou), "colar" (a resposta da IA)
 * e "conf" (o que muda). O título, o subtítulo, o rodapé e o único botão principal acompanham a tela. */
let edColarTela = "ver";
let edColarCopiado = false;
function edColarIr(tela) {
  edColarTela = tela;
  [["ver", "edColarTelaVer"], ["colar", "edColarTelaColar"], ["conf", "edColarTelaConf"]].forEach(([n, id]) => { if ($(id)) $(id).hidden = n !== tela; });
  if ($("edColarTit")) $("edColarTit").textContent = t(tela === "ver" ? "ed_colar_tit" : tela === "colar" ? "ed_colar_tit2" : "ed_colar_tit3");
  edColarPe();
  if ($("edColarCorpo")) $("edColarCorpo").scrollTop = 0;
  if (tela === "colar") try { setTimeout(() => { if ($("edColarTexto").focus) $("edColarTexto").focus(); }, 0); } catch (e) {}
  try { reg("EDITAL", "revisão com a IA: tela", tela); } catch (e) {}
  return tela;
}
/* "15 disciplinas · 312 tópicos · 41 estudados" */
function edColarResumoPlano() {
  const raw = $("editalTexto").value;
  if (!raw.trim()) return "";
  const r = lerEdital(raw);
  const itens = priorizar(r);
  const f = itens.filter((i) => edProgresso[edChave(i)]).length;
  return t(f === 1 ? "ed_colar_sub_ver1" : "ed_colar_sub_ver", { d: r.disciplinas.length, t: itens.length, f });
}
function edColarPe() {
  const tl = edColarTela, mostra = (id, sim) => { if ($(id)) $(id).hidden = !sim; };
  mostra("btnEdColarFechar", tl === "ver");
  mostra("btnEdColarVoltar", tl !== "ver");
  mostra("btnEdColarRevisar", tl === "ver");
  mostra("btnEdColarAplicar", tl === "colar");
  mostra("btnEdMudAplicar", tl === "conf");
  const nIA = tl === "ver" && $("editalTexto").value.trim() ? edAchadosParaIA(edAchadosAtuais()).length : 0;
  if ($("edColarPe")) $("edColarPe").textContent = tl === "ver" ? t(nIA ? "ed_colar_pe_ver" : "ed_colar_fechar_exp") : tl === "colar" ? t("ed_colar_pe_colar") : t("ep_pe_conf");
  if ($("edColarSub") && tl !== "conf") {
    const nomeEd = (() => { try { const e = (typeof editais !== "undefined" ? editais : []).find((x) => x.id === editalAtual); return e ? e.nome : ""; } catch (e) { return ""; } })();
    const sub = tl === "ver" ? edColarResumoPlano()
      : t(edColarPedidoSoPesos() ? "ed_colar_sub_pesos" : edColarModo === "corrigir" ? "ed_colar_sub_cor" : "ed_colar_sub_org");
    $("edColarSub").textContent = [nomeEd, sub].filter(Boolean).join(" · ");
  }
  return tl;
}
/* colou e está tudo certo: nada some sem herdeiro, nada estudado fica sem dono, e o app entendeu o texto */
function edColarSegueSozinho(c) {
  const ap = $("btnEdColarAplicar");
  return !!(c && !c.vazio && !c.suspeito && !(c.soPesos && c.soPesos.erro) && ap && !ap.disabled
    && !(c.orfaos || []).length && !(c.semHerdeiro || []).length && !c.ignoradas);
}
/* o texto que o botão do passo 1 copia, conforme o modo */
function edColarPedidoTexto() {
  /* (19.60.0) o marcador "só disciplinas e pesos": pedido curto, vale nos dois modos (com o plano já lido) */
  if (edColarPedidoSoPesos() && typeof edPromptSoPesos === "function")
    return edPromptSoPesos($("editalTexto").value);
  if (edColarModo === "corrigir") return edPromptRevisao($("editalTexto").value, edAchadosAtuais());
  /* (19.56.0) montar de novo a partir do edital: o MESMO pedido da criação — com a regra dos ramos quando o plano atual
   * já os tem (sem ela, a IA devolvia os tópicos sem as ramificações, que sumiriam) */
  let temRamos = false;
  try { temRamos = lerEdital($("editalTexto").value).disciplinas.some((d) => d.topicos.some((tp) => (tp.ramos || []).length)); } catch (e) {}
  const temDisc = /^\s*#\s*discursiva\b/im.test($("editalTexto").value || "");
  return typeof edPromptEdital === "function" ? edPromptEdital(temRamos, undefined, { tem: temDisc }) : t("ed_prompt");
}
const ED_COLAR_BLOQUEIA = { vazio: 1, prompt: 1, igual: 1, cru: 1 };

function edColarPassos(copiado) {
  edColarCopiado = !!copiado;
  edColarPe();
}

function edColarSemaforo() {
  const sem = $("edColarSem");
  if (!sem) return null;
  const novo = $("edColarTexto").value;
  let est = hubColarEstado(novo, $("editalTexto").value);
  /* (19.60.0) resposta "só pesos": disciplinas sem tópicos não é defeito — é o pedido curto; os tópicos do plano ficam */
  if (typeof edColarSoPesosResp === "function" && edColarSoPesosResp(novo, $("editalTexto").value))
    est = Object.assign(est, { estado: "ok", soPesos: true, ign: 0, rep: 0, sem: 0, esc: 0 });
  const cls = HUB_SEM_CLASSE[est.estado] || "sem-vazio";
  sem.className = "ednovo-sem " + cls;
  $("edColarSemIco").textContent = HUB_SEM_ICONE[cls];
  const partes = [];
  if (est.ign) partes.push(t("ed_novo_p_ign", { n: est.ign }));
  if (est.rep) partes.push(t("ed_novo_p_rep", { n: est.rep }));
  if (est.sem) partes.push(t("ed_novo_p_sem", { n: est.sem }));
  if (est.esc) partes.push(t("ed_novo_p_escolha", { n: est.esc, l: (est.escNomes || []).slice(0, 2).join(", ") }));
  $("edColarSemTxt").textContent = est.estado === "vazio" ? t("ed_colar_sem_vazio")
    : est.estado === "igual" ? t("ed_colar_sem_igual")
    : est.soPesos ? t("ed_colar_sem_pesos", { d: est.d })
    : est.estado === "ok" ? t("ed_colar_sem_ok", { d: est.d, t: est.t })
    : est.estado === "atencao" ? t("ed_novo_sem_atencao", { p: partes.join(", ") })
    : est.estado === "cru" ? t("ed_novo_sem_cru", { i: est.ign })
    : est.estado === "modelo" ? t("ed_novo_sem_modelo", { n: est.nomes.slice(0, 2).join(", ") })
    : t("ed_novo_sem_prompt");
  $("edColarTexto").className = "ednovo-ta " + cls.replace("sem-", "ta-");
  /* ações do semáforo: o que dá para fazer com ESTE texto */
  const ac = $("edColarSemAcoes");
  ac.innerHTML = "";
  const botao = (id, chave, fn) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "btn-min"; b.id = id; b.textContent = t(chave); b.onclick = fn;
    ac.append(b);
  };
  if (est.estado === "cru" && typeof edEstruturarCru === "function" && edEstruturarCru(novo).disciplinas > 0)
    botao("btnEdColarEstruturar", "ed_novo_btn_estruturar", edColarEstruturar);
  if (edColarCruOriginal !== null && est.estado !== "cru") botao("btnEdColarDesestruturar", "ed_novo_btn_desestruturar", edColarDesestruturar);
  if (est.estado === "cru" || est.estado === "prompt" || est.estado === "igual") botao("btnEdColarLimparSem", "ed_novo_btn_limpar", edColarLimpar);
  /* "Substituir o plano" só liga quando o que está na caixa PODE ser uma resposta */
  const ap = $("btnEdColarAplicar");
  if (ap) ap.disabled = !!ED_COLAR_BLOQUEIA[est.estado];
  /* (19.60.0) "só pesos" não substitui o plano: o botão e a explicação dizem o que acontece de fato */
  if (ap) ap.textContent = t(est.soPesos ? "ed_colar_aplicar_pesos" : "ed_colar_aplicar");
  if ($("edColarAplicarExp")) $("edColarAplicarExp").textContent = t(est.soPesos ? "ed_colar_aplicar_pesos_exp" : "ed_colar_aplicar_exp");
  /* (19.308.0) o botão da tela 2 é "Conferir": diz o que vai conferir */
  if (ap) ap.textContent = t(est.soPesos ? "ed_colar_conferir_pesos" : "ed_colar_conferir");
  edColarPe();
  return est;
}

function edColarEstruturar() {
  const bruto = $("edColarTexto").value;
  const r = edEstruturarCru(bruto, { ramos: true });
  if (!r.disciplinas) return false;
  edColarCruOriginal = bruto;
  $("edColarTexto").value = r.texto;
  edConferirColagem();
  return true;
}

function edColarDesestruturar() {
  if (edColarCruOriginal === null) return false;
  $("edColarTexto").value = edColarCruOriginal;
  edColarCruOriginal = null;
  edConferirColagem();
  return true;
}

/* colar no EDITOR da bancada: se já há plano e o texto colado parece a resposta da IA, pergunta antes */
async function edColarNoEditor(ev) {
  const txt = ev && ev.clipboardData && ev.clipboardData.getData ? ev.clipboardData.getData("text") : "";
  const ed = $("editalTexto");
  if (!txt || !ed.value.trim()) return false;
  if (typeof epPareceResposta === "function" && epPareceResposta(txt, ed.value)) { ev.preventDefault(); epTrazerResposta(txt); return "pontuacao"; }
  const linhas = txt.split(/\r?\n/).filter((l) => l.trim()).length;
  if (linhas < 6) return false;
  /* (19.58.0) copiado da tela do chat também é a resposta da IA */
  const lido = lerEdital(typeof edConsertarColagem === "function" ? edConsertarColagem(txt).texto : txt);
  if (!lido.disciplinas.length) return false;
  ev.preventDefault();
  if (await uiConfirm(t("ed_colar_desvio", { d: lido.disciplinas.length, l: linhas }))) {
    $("edColarTexto").value = txt;
    edAchadosPintar();
    edColarPassos(true);
    edColarModoDefinir("corrigir");
    edConferirColagem();
    edColarIr("colar");
    abrirModal("dlgEdColar");
    return "revisar";
  }
  /* "não": cola do jeito de sempre, no ponto do cursor */
  const ini = ed.selectionStart || 0, fim = ed.selectionEnd === undefined ? ini : ed.selectionEnd;
  ed.value = ed.value.slice(0, ini) + txt + ed.value.slice(fim);
  edRender();
  return "colou";
}

/* Abrir a revisão com a IA: passo 0 (o que o app achou), passo 1 (copiar o pedido) e passo 2 (trazer a resposta). Tudo no zero.
 * É o ÚNICO caminho do antigo "Procurar erros no plano", que era meia jornada: listava e não dizia para onde a resposta voltava. */
function edRevisaoAbrir() {
  $("edColarTexto").value = "";
  $("edColarAviso").hidden = true;
  edColarCruOriginal = null;
  if ($("edColarPedidoMsg")) $("edColarPedidoMsg").textContent = "";
  edColarPassos(false);
  edColarModoDefinir(edColarTemPlano() ? "corrigir" : "organizar");
  edColarSemaforo();
  edColarIr("ver");
  edAchadosPintar();
  const graves = edAchadosAtuais().filter((a) => a.grave).length;
  reg("EDITAL-DIAG", edAchadosAtuais().length + " achado(s)", graves + " grave(s)");
  abrirModal("dlgEdColar");
}

/* Quantos registros a lista mostra de uma vez. Sem limite, um diário de
 * meses monta milhares de linhas de uma vez: a janela demora a abrir e a
 * rolagem engasga. O limite cresce sob demanda. */
const DIARIO_PAGINA = 60;
let diarioMostrar = DIARIO_PAGINA;
let diarioBusca = "";

/* ---- O DIÁRIO: filtros (D2), dia a dia e tela ampliada (D1) ---------------------------------------------------- */
let diarioDisc = "";
let diarioCc = "";
let diarioTipo = "";
let diarioDe = "";
let diarioAte = "";
let diarioAmplo = false;
const DIARIO_SEM_EDITAL = "__sem__";

/* PURA. Filtra o diário (ordem original) e devolve [{x, idx}] do mais recente para o mais antigo.
 * f = { dias, de, ate, disc, cc, tipo, q }. "de/ate" (AAAA-MM-DD, inclusivos) mandam no período: valendo qualquer um
 * dos dois, os "últimos N dias" saem de cena — um intervalo escolhido à mão não deve ser cortado por outro. */
function diarioFiltrar(entradas, f) {
  const q = String(f.q || "").trim().toLowerCase();
  const faixa = !!(f.de || f.ate);
  const lim = !faixa && f.dias ? Date.now() - f.dias * 86400000 : 0;
  return (entradas || []).map((x, idx) => ({ x, idx })).reverse().filter(({ x }) => {
    const d = String(x.d);
    if (faixa) {
      if (f.de && d < f.de) return false;
      if (f.ate && d > f.ate) return false;
    } else if (lim && !(new Date(d + "T00:00:00") >= lim)) return false;
    if (f.disc && x.disc !== f.disc) return false;
    if (f.cc && (x.cc || "") !== (f.cc === DIARIO_SEM_EDITAL ? "" : f.cc)) return false;
    if (f.tipo && x.a !== f.tipo) return false;
    if (!q) return true;
    return ((x.n || "") + " " + (x.disc || "") + " " + (x.cc || "") + " " + (x.obs || "")).toLowerCase().includes(q);
  });
}

/* PURA. Os números do que está FILTRADO (a marca "desmarcou" não conta como estudo). */
function diarioTotais(itens) {
  const v = (itens || []).map((i) => i.x).filter((x) => x.a !== "pendente");
  const q = v.reduce((a, x) => (x.q && x.q.feitas ? { n: a.n + x.q.feitas, c: a.c + (x.q.certas || 0) } : a), { n: 0, c: 0 });
  return {
    minutos: v.reduce((a, x) => a + (x.m || 0), 0),
    /* (v18.60.0) quanto desse tempo veio do SUGERIDO (plano/estimativa) sem a pessoa conferir */
    minPlano: v.filter((x) => x.mo === "plano").reduce((a, x) => a + (x.m || 0), 0),
    eventos: v.length,
    topicos: new Set(v.map((x) => x.c)).size,
    revisoes: v.filter((x) => x.a === "revisado").length,
    dias: new Set(v.map((x) => x.d)).size,
    qn: q.n, qc: q.c,
  };
}

/* PURA. Os registros automáticos de RAMO (ver completarDiario): "retro" e chave de ramo (tópico›#ramo). [{x, idx}] */
function diarioRetroDeRamo(diario) {
  return (diario || []).map((x, idx) => ({ x, idx })).filter(({ x }) => !!(x && x.retro && String(x.c || "").indexOf("›#") >= 0));
}

/* PURA. Quantos dias o período tem — para "19 de 90 dias com estudo". f = { dias, de, ate }; sem período ("tudo"),
 * do primeiro registro até hoje. */
function diarioDiasDoPeriodo(f, entradas, hoje) {
  const dia = (d) => new Date(String(d).slice(0, 10) + "T00:00:00");
  const datas = (entradas || []).map((x) => x && x.d).filter((d) => d && d !== "?").sort();
  const h = String(hoje || "").slice(0, 10);
  const conta = (de, ate) => { const a = dia(de), b = dia(ate); return isNaN(a) || isNaN(b) || b < a ? 0 : Math.round((b - a) / 86400000) + 1; };
  if (f && (f.de || f.ate)) return conta(f.de || datas[0] || h, f.ate || h);
  if (f && f.dias) return f.dias;
  return datas.length ? conta(datas[0], h) : 0;
}

/* PURA. Sessões do MESMO tópico, MESMA ação e MESMO dia viram um bloco (10 linhas iguais num dia ocupavam a
 * tela sem dizer nada a mais). itens = [{x, idx}] na ordem da lista; devolve [{d, c, a, itens}] na mesma ordem. */
function diarioAgrupar(itens) {
  const out = [];
  /* dentro do MESMO dia (a lista já vem por data), mesmo tópico + mesma ação juntam mesmo que não estejam lado a lado */
  let dia = null, doDia = {};
  (itens || []).forEach((it) => {
    const x = it.x;
    if (x.d !== dia) { dia = x.d; doDia = {}; }
    const k = x.c + "|" + x.a;
    if (x.a !== "pendente" && doDia[k]) { doDia[k].itens.push(it); return; }
    const g = { d: x.d, c: x.c, a: x.a, itens: [it] };
    if (x.a !== "pendente") doDia[k] = g;
    out.push(g);
  });
  return out;
}
/* "3 sessões: 1h + 2h + 40min" (≈ na parte que veio do sugerido) */
function diarioSessoesTexto(xs) {
  const partes = (xs || []).filter((y) => y.a !== "pendente").map((y) => (y.mo === "plano" ? "≈" : "") + horasTexto(y.m || 0));
  return t("ed_diario_n_sessoes_partes", { n: (xs || []).length, p: partes.join(" + ") });
}
/* as formas de um ou mais registros, sem repetir; a forma "revisão" não aparece num registro de revisão (diria duas vezes) */
function diarioFormasDosRegs(xs) {
  const vistos = [];
  (xs || []).forEach((x) => (x.f || []).forEach((f) => { if (!(f === "revisao" && x.a === "revisado") && vistos.indexOf(f) < 0) vistos.push(f); }));
  return vistos.map((f) => t("ed_forma_" + f)).filter(Boolean).join(" + ");
}
function diarioQDosRegs(xs) {
  return (xs || []).reduce((a, x) => (x.q && x.q.feitas ? { n: a.n + x.q.feitas, c: a.c + (x.q.certas || 0) } : a), { n: 0, c: 0 });
}
/* a cor do acerto: verde a partir de 80%, amarelo de 60% a 79%, vermelho abaixo — para achar o tópico fraco de relance */
function diarioQClasse(pct) { return pct >= 80 ? "di-q-bom" : pct >= 60 ? "di-q-medio" : "di-q-fraco"; }

/* PURA. Uma linha do "Copiar": tempo, a ação com o tópico, o contexto entre parênteses e os detalhes — um separador só */
function diarioLinhaCopia(xs) {
  const x = xs[0];
  const min = xs.filter((y) => y.a !== "pendente").reduce((a, y) => a + (y.m || 0), 0);
  const ctx = (x.disc || "") + (x.cc ? " · " + x.cc : "");
  const q = diarioQDosRegs(xs);
  const partes = [
    (min ? horasTexto(min) + " · " : "") + t("ed_acao_" + x.a) + " " + x.n + (ctx ? " (" + ctx + ")" : ""),
    xs.length > 1 ? diarioSessoesTexto(xs) : (x.mo === "plano" ? t("ed_diario_copia_plano") : ""),
    diarioFormasDosRegs(xs),
    q.n ? t("ed_diario_questoes", { c: q.c, n: q.n, pct: Math.round((q.c / q.n) * 100) }) : "",
    xs.length === 1 && x.obs ? String(x.obs).slice(0, 220) : "",
  ];
  return "• " + partes.filter(Boolean).join(" · ");
}

function diarioFiltrosAtivos() { return !!(diarioBusca.trim() || diarioDisc || diarioCc || diarioTipo || diarioDe || diarioAte); }

function diarioLimparFiltros() {
  diarioBusca = ""; diarioDisc = ""; diarioCc = ""; diarioTipo = ""; diarioDe = ""; diarioAte = "";
  if ($("diarioBusca")) $("diarioBusca").value = "";
  if ($("diarioDe")) $("diarioDe").value = "";
  if ($("diarioAte")) $("diarioAte").value = "";
}

/* dia da semana + dia/mês no idioma do aparelho; se algo falhar, a data crua */
function diarioDiaTexto(d) {
  try {
    const dt = new Date(String(d) + "T00:00:00");
    if (isNaN(dt.getTime())) return String(d);
    return dt.toLocaleDateString(undefined, { weekday: "short", day: "2-digit", month: "2-digit" });
  } catch (e) { return String(d); }
}

/* ---- D3: levar o diário filtrado para fora (texto, planilha) e ver o total por disciplina ------------------------ */

/* PURA. Uma linha por disciplina, da que mais consumiu tempo para a que menos. A marca "desmarcou" não conta. */
function diarioResumoPorDisc(itens) {
  const m = new Map();
  (itens || []).forEach(({ x }) => {
    if (x.a === "pendente") return;
    const k = x.disc || "";
    const g = m.get(k) || { disc: k, minutos: 0, registros: 0, topicos: new Set(), revisoes: 0, qn: 0, qc: 0 };
    g.minutos += x.m || 0;
    g.registros++;
    g.topicos.add(x.c);
    if (x.a === "revisado") g.revisoes++;
    if (x.q && x.q.feitas) { g.qn += x.q.feitas; g.qc += x.q.certas || 0; }
    m.set(k, g);
  });
  return Array.from(m.values())
    .map((g) => ({ disc: g.disc, minutos: g.minutos, registros: g.registros, topicos: g.topicos.size, revisoes: g.revisoes, qn: g.qn, qc: g.qc }))
    .sort((a, b) => (b.minutos - a.minutos) || a.disc.localeCompare(b.disc));
}

function diarioQuestoesTexto(qn, qc) {
  return qn ? t("ed_diario_resumo_q", { c: qc, n: qn, pct: Math.round((qc / qn) * 100) }) : "";
}

/* PURA. O resumo por disciplina como texto para colar: "Direito Penal — 2h30 · 3 registros · …" */
function diarioTextoPorDisc(itens) {
  return diarioResumoPorDisc(itens).map((g) => (g.disc || t("ed_sem_disciplina")) + " — "
    + [horasTexto(g.minutos), t("ed_diario_n_reg", { n: g.registros }), t("ed_diario_n_top", { n: g.topicos }), diarioQuestoesTexto(g.qn, g.qc)]
      .filter(Boolean).join(" · ")).join("\n");
}

function diarioFormasDe(x) {
  return (x.f && x.f.length ? x.f : []).map((f) => t("ed_forma_" + f)).filter(Boolean).join(" + ");
}

/* PURA. O diário filtrado como texto, dia a dia, para colar em um e-mail, nota ou conversa. */
function diarioTextoCopia(itens, titulo) {
  const L = [];
  if (titulo) L.push(titulo, "");
  const porDia = new Map();
  (itens || []).forEach(({ x }) => { (porDia.get(x.d) || porDia.set(x.d, []).get(x.d)).push(x); });
  porDia.forEach((xs, d) => {
    const min = xs.filter((x) => x.a !== "pendente").reduce((a, x) => a + (x.m || 0), 0);
    L.push(d + " (" + diarioDiaTexto(d) + ") — " + horasTexto(min));
    /* as mesmas sessões agrupadas da tela */
    diarioAgrupar(xs.map((x) => ({ x }))).forEach((g) => L.push(diarioLinhaCopia(g.itens.map((i) => i.x))));
    L.push("");
  });
  return L.join("\n").replace(/\n+$/, "");
}

/* um campo de CSV: aspas quando preciso, e uma aspa simples na frente de quem começa como fórmula (=, +, -, @), para
 * a planilha não executar texto que veio de uma anotação */
function diarioCsvCampo(v) {
  let s = v === undefined || v === null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/* PURA. Planilha (separador ";", que o Excel em português abre direto; o BOM faz os acentos chegarem certos). */
function diarioCsv(itens) {
  const cab = t("ed_diario_csv_cab");
  const linhas = (itens || []).map(({ x }) => [x.d, t("ed_acao_" + x.a), x.disc, x.n, x.cc || "", x.m || 0, diarioFormasDe(x),
    x.q && x.q.feitas ? x.q.feitas : "", x.q && x.q.feitas ? (x.q.certas || 0) : "", x.hu ? t("ed_humor_" + x.hu) : "",
    x.p ? Math.round(Number(x.p) * 10) / 10 : "", x.onde || "", x.obs || ""].map(diarioCsvCampo).join(";"));
  return "\uFEFF" + [cab].concat(linhas).join("\r\n") + "\r\n";
}

let diarioUltimo = [];
let diarioPorDiscAberto = false;

/* os botões de saída e o painel "por disciplina" acompanham o que está filtrado */
function diarioPintarSaidas(todos) {
  diarioUltimo = todos;
  const vazio = !todos.length;
  ["btnDiarioCopiar", "btnDiarioCsv", "btnDiarioPorDisc"].forEach((id) => { if ($(id)) $(id).disabled = vazio; });
  const bt = $("btnDiarioPorDisc");
  if (bt) bt.textContent = t(diarioPorDiscAberto ? "ed_diario_pd_fechar" : "ed_diario_pd");
  const px = $("diarioPorDisc");
  if (!px) return;
  px.hidden = !diarioPorDiscAberto || vazio;
  px.innerHTML = "";
  if (px.hidden) return;
  diarioResumoPorDisc(todos).forEach((g) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "di-pd-lin";
    b.title = t("ed_diario_pd_filtrar");
    const nome = document.createElement("span");
    nome.className = "di-pd-nome"; nome.textContent = g.disc || t("ed_sem_disciplina");
    const num = document.createElement("span");
    num.className = "di-pd-num";
    num.textContent = [horasTexto(g.minutos), t("ed_diario_n_reg", { n: g.registros }), t("ed_diario_n_top", { n: g.topicos }), diarioQuestoesTexto(g.qn, g.qc)].filter(Boolean).join(" · ");
    b.append(nome, num);
    b.onclick = () => { diarioDisc = g.disc; diarioMostrar = DIARIO_PAGINA; abrirDiario(); };
    px.append(b);
  });
  const cp = document.createElement("button");
  cp.type = "button"; cp.className = "btn-min"; cp.id = "btnDiarioPdCopiar";
  cp.textContent = t("ed_diario_pd_copiar");
  cp.onclick = () => diarioCopiar(diarioTextoPorDisc(diarioUltimo));
  px.append(cp);
}

function diarioCopiar(txt) {
  try {
    navigator.clipboard.writeText(txt).then(() => toast(t("copied"))).catch(() => uiAlert(t("toast_copy_fail")));
  } catch (e) { uiAlert(t("toast_copy_fail")); }
}

let diarioResumoTxt = "";
function diarioTituloCopia() {
  return t("ed_diario_tit") + " — " + diarioResumoTxt;
}

/* =====================================================================
 * (v18.59.0) CORRIGIR O TEMPO DE UM REGISTRO
 *
 * O registro de 3h40 que foi 1h (o planejado dos ramos tinha entrado no
 * campo) não tinha conserto: só apagar e registrar de novo. Agora cada
 * registro tem "✎ tempo": aceita "1h", "1h30", "90", "1:30", "35min"; o
 * tempo dos ramos (rm) é repartido de novo na mesma proporção (o último
 * leva o resto — a soma fecha); a origem vira "voce" e o registro guarda
 * de quanto era (mc.de). Uma faixa no alto do diário confirma, com desfazer.
 * ===================================================================== */
function diarioLerTempo(s) {
  const x = String(s || "").trim().toLowerCase().replace(/\s+/g, "");
  if (!x) return null;
  let m = /^(\d{1,2}):(\d{2})$/.exec(x);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = /^(\d{1,2})h(\d{1,2})?(?:min|m)?$/.exec(x);
  if (m) return Number(m[1]) * 60 + (Number(m[2]) || 0);
  m = /^(\d{1,3})(?:min|m)?$/.exec(x);
  if (m) return Number(m[1]);
  return null;
}
let diarioUltimaCorrecao = null;
function diarioTempoCorrigir(x, novo) {
  const n = Math.round(Number(novo) || 0);
  if (!x || !(n > 0) || n > 900 || x.esp) return null;
  const rec = { x, m: x.m, rm: x.rm ? x.rm.map((r) => Object.assign({}, r)) : undefined, mo: x.mo, mc: x.mc };
  const ant = Number(x.m) || 0;
  x.m = n;
  const tocados = (x.rm || []).filter((r) => r.id !== "_topo");
  if (tocados.length) {
    const soma = tocados.reduce((a, r) => a + (Number(r.m) || 0), 0);
    let acum = 0;
    tocados.forEach((r, k) => {
      const v = k === tocados.length - 1 ? n - acum : Math.round(n * (soma ? (Number(r.m) || 0) / soma : 1 / tocados.length));
      r.m = v;
      acum += v;
    });
  }
  x.mo = "voce";
  x.mc = { de: rec.mc && rec.mc.de != null ? rec.mc.de : ant, q: hojeISO() };
  salvarDiario();
  diarioUltimaCorrecao = rec;
  try { reg("EDITAL-DIARIO", "tempo de um registro corrigido", x.n + " · " + x.d + " · " + horasTexto(ant) + " → " + horasTexto(n)); } catch (e) {}
  return rec;
}
function diarioTempoDesfazer() {
  const r = diarioUltimaCorrecao;
  diarioUltimaCorrecao = null;
  if (!r || edDiario.indexOf(r.x) < 0) return false;
  r.x.m = r.m;
  ["rm", "mo", "mc"].forEach((k) => { if (r[k] === undefined) delete r.x[k]; else r.x[k] = r[k]; });
  salvarDiario();
  try { reg("EDITAL-DIARIO", "correção de tempo desfeita", r.x.n + " · " + r.x.d + " · " + horasTexto(r.m || 0)); } catch (e) {}
  return true;
}
async function diarioCorrigirTempoPerguntar(idx) {
  const x = edDiario[idx];
  if (!x) return null;
  const v = await uiPrompt(t("ed_diario_tempo_pergunta", { n: x.n, d: diarioDiaTexto(x.d), h: horasTexto(x.m || 0) }), horasTexto(x.m || 0));
  if (v === null || v === false) return null;
  const novo = diarioLerTempo(v);
  if (!novo || novo > 900) { await uiAlert(t("ed_diario_tempo_invalido", { v })); return null; }
  if (novo === x.m) return null;
  const rec = diarioTempoCorrigir(x, novo);
  try { edRender(); } catch (e) {}
  if (typeof hubPintarAgenda === "function") { try { hubPintarAgenda(); } catch (e) {} }
  abrirDiario();
  return rec;
}
function diarioPintarCorrecao() {
  const cx = $("diarioCorrecao");
  if (!cx) return;
  const r = diarioUltimaCorrecao;
  cx.hidden = !r || edDiario.indexOf(r.x) < 0;
  if (cx.hidden) return;
  $("diarioCorrecaoTxt").textContent = t("ed_diario_tempo_feito", { n: r.x.n, de: horasTexto(r.m || 0), para: horasTexto(r.x.m || 0) });
}

/* ---- o conserto dos registros automáticos de ramo (uma faixa no alto do diário; nada sai sem o clique; dá para desfazer) ---- */
const DIARIO_RETRO_RECIBO = "eac_diario_retro_recibo";
function diarioRetroRecibo() {
  try { const r = JSON.parse(localStorage.getItem(DIARIO_RETRO_RECIBO) || "null"); return Array.isArray(r) && r.length ? r : null; }
  catch (e) { return null; }
}
function diarioPintarConserto() {
  const cx = $("diarioConserto");
  if (!cx) return;
  const lst = diarioRetroDeRamo(edDiario);
  const rec = lst.length ? null : diarioRetroRecibo();
  const min = (l) => l.reduce((a, i) => a + ((i.x && i.x.m) || 0), 0);
  cx.hidden = !lst.length && !rec;
  if (cx.hidden) return;
  if (lst.length) {
    const dias = Array.from(new Set(lst.map((i) => String(i.x.d)))).sort().map((d) => d.slice(8, 10) + "/" + d.slice(5, 7)).join(", ");
    $("diarioConsertoTxt").textContent = t("ed_diario_retro_aviso", { n: lst.length, h: horasTexto(min(lst)), d: dias });
  } else {
    $("diarioConsertoTxt").textContent = t("ed_diario_retro_feito", { n: rec.length, h: horasTexto(min(rec)) });
  }
  $("btnDiarioRetroTirar").hidden = !lst.length;
  $("btnDiarioRetroDesfazer").hidden = !rec;
}
function diarioRetirarRetro() {
  const lst = diarioRetroDeRamo(edDiario);
  if (!lst.length) return 0;
  /* no lugar (de trás para a frente): o mesmo array que o resto do app enxerga */
  lst.slice().sort((a, b) => b.idx - a.idx).forEach((i) => edDiario.splice(i.idx, 1));
  try { localStorage.setItem(DIARIO_RETRO_RECIBO, JSON.stringify(lst)); } catch (e) {}
  salvarDiario();
  const min = lst.reduce((a, i) => a + (i.x.m || 0), 0);
  reg("EDITAL-DIARIO", "registros automáticos de ramo retirados", lst.length + " · " + min + "min");
  try { edRender(); } catch (e) {}
  if (typeof hubPintarAgenda === "function") { try { hubPintarAgenda(); } catch (e) {} }
  abrirDiario();
  return lst.length;
}
function diarioDesfazerRetro() {
  const rec = diarioRetroRecibo();
  if (!rec) return 0;
  rec.slice().sort((a, b) => a.idx - b.idx).forEach((i) => edDiario.splice(Math.min(i.idx, edDiario.length), 0, i.x));
  try { localStorage.removeItem(DIARIO_RETRO_RECIBO); } catch (e) {}
  salvarDiario();
  reg("EDITAL-DIARIO", "registros automáticos de ramo devolvidos", String(rec.length));
  try { edRender(); } catch (e) {}
  if (typeof hubPintarAgenda === "function") { try { hubPintarAgenda(); } catch (e) {} }
  abrirDiario();
  return rec.length;
}

/* ---- D4.2: A SEMANA DE ESTUDO À VISTA — meta, falta, e os dias da agenda -------------------------------------------- */

/* a versão CURTA, que cabe na linha do medidor da agenda: "2h52/dia nos 7 dias que restam". Meta batida ou sem dias
 * restantes: a frase longa (já é curta). */
function edSemanaDicaCurta(S) {
  if (!S || !S.metaMin) return "";
  if (S.faltaMin <= 0 || !S.diasRestantes) return edSemanaDicaTexto(S);
  /* (19.341.0) com horários por dia não há uma média: quanto tempo eles ainda têm, ou o que já não cabe neles */
  if (S.grade) return t(S.naoCabeMin ? "hr_dica_nao_cabe" : "hr_dica_curta", { f: horasTexto(S.faltaMin), l: horasTexto(S.livreMin), n: S.diasRestantes });
  return t("ed_sem_dica_curta", { h: horasTexto(S.porDiaNecessario), n: S.diasRestantes });
}

/* uma frase do que falta: quanto por dia nos dias que restam, ou que já não restam dias, ou que a meta foi batida */
function edSemanaDicaTexto(S) {
  if (!S || !S.metaMin) return "";
  if (S.faltaMin <= 0) return t("ed_sem_batida");
  if (!S.diasRestantes) return t("ed_sem_sem_dia", { falta: horasTexto(S.faltaMin) });
  if (S.grade) {
    const l = S.dias.filter((d) => d.estudo && d.estado !== "passado").map((d) => [d.cod, d.previstoMin - (d.estado === "hoje" ? d.feitoMin : 0)]).filter((x) => x[1] > 0);
    return t("hr_dica", { f: horasTexto(S.faltaMin), l: l.map((x) => x[0] + " " + horasTexto(x[1])).join(", ") || "–" })
      + (S.naoCabeMin ? " " + t("hr_dica_fora", { h: horasTexto(S.naoCabeMin) }) : "");
  }
  return t("ed_sem_dica", { h: horasTexto(S.porDiaNecessario), n: S.diasRestantes, dias: S.restantes.join(", ") });
}

/* os 7 dias, na ordem e com os dias de estudo da agenda: o que se fez, o que a agenda pedia, e quem é folga.
 * Clicar num dia chama aoClicar(dia). A cor nunca vai sozinha: o tempo está escrito em cada célula. */
function edSemanaCelulas(S, aoClicar) {
  const cx = document.createElement("div");
  cx.className = "di-sem-cels";
  S.dias.forEach((d) => {
    const b = document.createElement("button");
    b.type = "button";
    const meta = d.estudo && d.previstoMin > 0;
    b.className = "di-sem-dia"
      + (d.estado === "hoje" ? " di-sem-hoje" : "")
      + (!d.estudo ? " di-sem-folga" : "")
      + (meta && d.feitoMin >= d.previstoMin ? " di-sem-ok" : "")
      + (meta && d.feitoMin < d.previstoMin && d.estado === "passado" ? " di-sem-falta" : "")
      + (!d.estudo && d.feitoMin > 0 ? " di-sem-extra" : "");
    const cod = document.createElement("span");
    cod.className = "di-sem-cod"; cod.textContent = d.cod;
    const min = document.createElement("span");
    min.className = "di-sem-min";
    min.textContent = (meta && d.feitoMin >= d.previstoMin ? "✓ " : "") + (d.feitoMin ? horasTexto(d.feitoMin) : "–");
    b.append(cod, min);
    if (meta) {
      const pv = document.createElement("span");
      pv.className = "di-sem-prev"; pv.textContent = t("ed_sem_de", { p: horasTexto(d.previstoMin) });
      b.append(pv);
      /* a barrinha do dia: o quanto do previsto já foi feito (para em 100%) */
      const br = document.createElement("span");
      br.className = "di-sem-barra";
      const fl = document.createElement("span");
      fl.className = "di-sem-barra-fill";
      fl.style.width = Math.min(100, Math.round(100 * d.feitoMin / d.previstoMin)) + "%";
      br.append(fl);
      b.append(br);
    }
    b.title = t(d.estudo ? "ed_sem_dia_tip" : "ed_sem_folga_tip", { dia: d.cod, f: d.feitoMin ? horasTexto(d.feitoMin) : t("ed_sem_nada"), p: horasTexto(d.previstoMin) })
      + (d.faixas && d.faixas.length ? "\n" + t("hr_cel_tip", { h: hrFaixasTexto(d.faixas) }) : "");
    if (aoClicar) b.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); aoClicar(d); };
    cx.append(b);
  });
  return cx;
}

/* abrir o diário só com os registros de UM dia (vindo da faixa, do mapa ou da agenda) */
function diarioIrParaDia(iso) {
  diarioLimparFiltros();
  diarioDe = iso; diarioAte = iso;
  diarioPeriodo = 0;
  diarioMostrar = DIARIO_PAGINA;
  abrirDiario();
}

/* a faixa "Meta da semana" no alto do diário: texto, barra, a frase do que falta e os 7 dias */
function diarioPintarSemana() {
  const cx = $("diarioSemana");
  if (!cx) return;
  cx.innerHTML = "";
  if (typeof hubSemanaDeEstudo !== "function") { cx.hidden = true; return; }
  const S = hubSemanaDeEstudo();
  cx.hidden = false;
  const lin = document.createElement("div");
  lin.className = "di-sem-lin";
  const tit = document.createElement("strong");
  tit.className = "di-sem-tit"; tit.textContent = t("ed_sem_tit");
  tit.title = t("ed_sem_tit_aj");
  const res = document.createElement("span");
  res.className = "di-sem-res";
  res.textContent = S.metaMin
    ? t("ed_sem_resumo", { f: horasTexto(S.feitoMin), m: horasTexto(S.metaMin), pct: S.pct, falta: horasTexto(S.faltaMin) })
    : t("ed_sem_resumo_f", { f: horasTexto(S.feitoMin) });
  lin.append(tit, res);
  cx.append(lin);
  if (S.metaMin) {
    const barra = document.createElement("div");
    barra.className = "ag-barra";
    const fill = document.createElement("div");
    fill.className = "ag-fill" + (S.pct >= 100 ? " cheio" : (S.pct >= 50 ? " meio" : ""));
    fill.style.width = Math.min(100, S.pct) + "%";
    barra.append(fill);
    cx.append(barra);
  }
  const dica = edSemanaDicaTexto(S);
  if (dica) {
    const d = document.createElement("div");
    d.className = "di-sem-dica"; d.textContent = dica;
    cx.append(d);
  }
  cx.append(edSemanaCelulas(S, (d) => diarioIrParaDia(d.iso)));
}

/* ---- D4.3: O MAPA DE CALOR — semanas × dias da agenda ----------------------------------------------------------- */
let diarioMapaAberto = false;
let diarioMapaSemanas = 8;
const DIARIO_MAPA_SEMANAS = [4, 8, 12, 26];

/* o mapa mostra o que está nos filtros de ASSUNTO (disciplina, edital, ação, busca) — não o período, que é o que o próprio
 * mapa escolhe. Com algum desses filtros a meta da semana (que é de tudo) não serve de régua: a escala vira a do seu
 * melhor dia dentro do que foi filtrado, e o mapa diz isso. */
function diarioMapaFiltrado() {
  return !!(diarioBusca.trim() || diarioDisc || diarioCc || diarioTipo);
}

/* =====================================================================
 * (19.78.0) O MAPA COMPACTO — o mesmo mapa do diário, em miniatura, para outras telas (agenda, disciplina, discursivas).
 * M = edMapaDeCalor(...). opc:
 *   celula(d) → { cls, txt, tip } para trocar o que a célula mostra (padrão: a cor pelas horas, sem texto);
 *   total(s)  → { txt, sub, pct, tip } da coluna da semana (padrão: horas e, com meta, "· 42%" com barra);
 *   onDia(iso) → o que tocar num dia faz (padrão: abrir o diário naquele dia);
 *   legenda   → texto da legenda (padrão: as faixas de horas).
 * ===================================================================== */
function mpMini(M, opc) {
  const o = opc || {};
  const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
  const box = el("div", "mp-mini");
  const grade = el("div", "mp-mini-grade");
  grade.append(el("span", ""));
  M.semanas[0].dias.forEach((d) => grade.append(el("span", "mp-mini-cab" + (d.estudo ? "" : " mp-mini-cab-folga"), d.cod)));
  grade.append(el("span", ""));
  const onDia = o.onDia || ((iso) => { if (typeof diarioIrParaDia === "function") diarioIrParaDia(iso); });
  M.semanas.forEach((s) => {
    const lab = el("span", "mp-mini-sem", s.ini.slice(8) + "/" + s.ini.slice(5, 7));
    lab.title = t("ed_mp_sem_rot", { a: s.ini.split("-").reverse().join("/"), b: s.fim.split("-").reverse().join("/") });
    grade.append(lab);
    s.dias.forEach((d) => {
      const c = el("button", "mp-mini-cel");
      c.type = "button";
      const quando = d.cod + " " + d.iso.slice(8) + "/" + d.iso.slice(5, 7);
      const pad = { cls: "di-mp-n" + d.nivel + (d.bateu ? " di-mp-bateu" : ""), txt: "",
        tip: t("ed_mp_cel2", { q: quando, f: d.feitoMin ? horasTexto(d.feitoMin) : t("ed_sem_nada") }) };
      const v = o.celula ? Object.assign({}, pad, o.celula(d) || {}) : pad;
      c.className += " " + v.cls + (d.estudo ? "" : " di-mp-folga") + (d.futuro ? " di-mp-futuro" : "") + (d.falta && !v.semFalta && !o.semFalta ? " di-mp-falta" : "") + (d.hoje ? " mp-mini-hoje" : "");
      c.textContent = d.futuro ? "" : v.txt || "";
      c.title = d.futuro ? quando : v.tip;
      if (d.futuro) c.disabled = true;
      else c.onclick = () => onDia(d.iso);
      grade.append(c);
    });
    const tv = o.total ? o.total(s) : { txt: s.totalMin ? horasTexto(s.totalMin) : "—", pct: s.pct, sub: s.pct !== null ? s.pct + "%" : "",
      tip: s.pct !== null ? t(s.metaAprox ? "ed_mp_sem_tip_aprox" : "ed_mp_sem_tip", { f: horasTexto(s.totalMin), m: horasTexto(s.metaMin), p: s.pct }) : "" };
    const tot = el("span", "mp-mini-tot");
    tot.append(el("strong", "", tv.txt || ""));
    if (tv.sub) tot.append(el("span", "mp-mini-sub", tv.sub));
    if (tv.pct != null) {
      const br = el("span", "di-mp-tot-barra");
      const fl = el("span", "di-mp-tot-fill " + (tv.pct >= 100 ? "ok" : tv.pct >= 50 ? "meio" : "baixo"));
      fl.style.width = Math.min(100, tv.pct) + "%";
      br.append(fl); tot.append(br);
    }
    if (tv.tip) tot.title = tv.tip;
    grade.append(tot);
  });
  box.append(grade);
  const leg = el("div", "mp-mini-leg");
  if (o.legenda) leg.append(el("span", "", o.legenda));
  else {
    [0, 1, 2, 3, 4].forEach((n) => { const w = el("span", "di-mp-leg-it"); w.append(el("span", "di-mp-sw di-mp-n" + n), el("span", "", t("ed_mp_leg_h" + n))); leg.append(w); });
  }
  box.append(leg);
  return box;
}
/* o mapa do diário (todo, ou só o que passa no filtro), com a meta da época por semana quando não há filtro */
function mpMapaDoDiario(n, filtro, metaMin, diasDeEstudo) {
  const hoje = typeof hojeISO === "function" ? hojeISO() : new Date().toISOString().slice(0, 10);
  const diario = ((typeof edDiario !== "undefined" && edDiario) || []).filter((x) => !filtro || filtro(x));
  const dias = diasDeEstudo || (typeof hrDias === "function" ? hrDias() : 5);
  let metas = {};
  if (!filtro && metaMin) {
    try {
      const M0 = edMapaDeCalor(hoje, dias, [], { semanas: n });
      const ids = typeof hubEditaisNaVista === "function" ? hubEditaisNaVista().map((e) => e.id) : null;
      metas = edMetasDasSemanas(typeof plSnapsLer === "function" ? plSnapsLer() : [], ids, M0.semanas.slice(1).map((x) => x.ini));
    } catch (e) { metas = {}; }
  }
  return edMapaDeCalor(hoje, dias, diario, { metaMin: filtro ? 0 : metaMin || 0, semanas: n, relativa: !!filtro || !metaMin, metasSemana: metas });
}

/* (19.77.0) o que o mapa mostra (tempo, disciplinas ou questões) e o dia aberto no painel embaixo da grade */
let diarioMapaVista = "tempo";
let diarioMapaDia = null;
const DIARIO_MAPA_CORES = ["#60a5fa", "#f472b6", "#34d399", "#fbbf24", "#a78bfa", "#f87171", "#22d3ee", "#fb923c"];
function diarioMapaVistaLer() {
  try { const v = localStorage.getItem("eac_diario_mapa_vista"); if (v === "tempo" || v === "disc" || v === "q") diarioMapaVista = v; } catch (e) {}
  return diarioMapaVista;
}
/* a cor de cada disciplina, pela ordem do tempo dela no período (a que mais estudou é a primeira cor); da 9ª em diante, "outras" */
function diarioMapaCoresDisc(M) {
  const tot = {};
  M.semanas.forEach((s) => s.dias.forEach((d) => Object.keys(d.porDisc || {}).forEach((k) => { tot[k] = (tot[k] || 0) + d.porDisc[k]; })));
  const ordem = Object.keys(tot).sort((a, b) => tot[b] - tot[a]);
  const cor = {};
  ordem.forEach((k, i) => { cor[k] = i < DIARIO_MAPA_CORES.length ? DIARIO_MAPA_CORES[i] : null; });
  return { cor, ordem, tot };
}
function diarioMapaNivelQ(q) {
  if (!q || !q.feitas) return 0;
  const p = q.certas / q.feitas;
  return p < 0.5 ? 1 : p < 0.7 ? 2 : p < 0.85 ? 3 : 4;
}

function diarioPintarMapa() {
  const bt = $("btnDiarioMapa");
  if (bt) {
    bt.textContent = t(diarioMapaAberto ? "ed_mp_fechar" : "ed_mp_btn");
    bt.disabled = !edDiario.length;
  }
  const cx = $("diarioMapa");
  if (!cx) return;
  cx.hidden = !diarioMapaAberto || !edDiario.length;
  cx.innerHTML = "";
  if (cx.hidden) return;
  const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
  const curto = (m) => (m < 60 ? m + "m" : horasTexto(m));
  const itens = diarioFiltrar(edDiario, { dias: 0, disc: diarioDisc, cc: diarioCc, tipo: diarioTipo, q: diarioBusca }).map((i) => i.x);
  const hoje = hojeISO();
  const S = typeof hubSemanaDeEstudo === "function" ? hubSemanaDeEstudo(hoje) : null;
  const filtrado = diarioMapaFiltrado();
  const vista = diarioMapaVistaLer();
  /* a meta de cada semana passada, das fotos do plano (a de hoje vale só para esta semana) */
  let metas = {};
  try {
    const M0 = edMapaDeCalor(hoje, S ? S.grade || S.diasDeEstudo.length : 5, [], { semanas: diarioMapaSemanas });
    const ids = typeof hubEditaisNaVista === "function" ? hubEditaisNaVista().map((e) => e.id) : null;
    metas = edMetasDasSemanas(typeof plSnapsLer === "function" ? plSnapsLer() : [], ids, M0.semanas.slice(1).map((x) => x.ini));
  } catch (e) { metas = {}; }
  const M = edMapaDeCalor(hoje, S ? S.grade || S.diasDeEstudo.length : 5, itens, { metaMin: S ? S.metaMin : 0, semanas: diarioMapaSemanas, relativa: filtrado, metasSemana: metas });
  const L = edMapaLeitura(M);
  const cores = diarioMapaCoresDisc(M);

  /* barra: quantas semanas · o que mostrar */
  const barra = el("div", "di-mp-barra");
  DIARIO_MAPA_SEMANAS.forEach((n) => {
    const b = el("button", "di-per" + (n === diarioMapaSemanas ? " ativa" : ""), t("ed_mp_semanas_n", { n }));
    b.type = "button";
    b.onclick = () => {
      diarioMapaSemanas = n;
      try { localStorage.setItem("eac_diario_mapa_n", String(n)); } catch (e) {}
      diarioPintarMapa();
    };
    barra.append(b);
  });
  cx.append(barra);
  const vb = el("div", "di-mp-vistas");
  vb.setAttribute("role", "group");
  [["tempo", "ed_mp_vista_tempo"], ["disc", "ed_mp_vista_disc"], ["q", "ed_mp_vista_q"]].forEach(([v, k]) => {
    const b = el("button", "di-per" + (v === vista ? " ativa" : ""), t(k));
    b.type = "button"; b.id = "btnMapaVista_" + v;
    b.setAttribute("aria-pressed", v === vista ? "true" : "false");
    b.onclick = () => { diarioMapaVista = v; try { localStorage.setItem("eac_diario_mapa_vista", v); } catch (e) {} diarioPintarMapa(); };
    vb.append(b);
  });
  cx.append(vb);

  /* a grade: cabeçalho + uma linha por semana (a mais recente em cima) + a linha dos totais por dia da semana */
  const grade = el("div", "di-mp-grade");
  const cab = (txt, cls) => grade.append(el("span", "di-mp-cab" + (cls ? " " + cls : ""), txt));
  cab("");
  M.semanas[0].dias.forEach((d) => cab(d.cod, d.estudo ? "" : "di-mp-cab-folga"));
  cab(t("ed_mp_total"));
  const topicosDoDia = {};
  (itens || []).forEach((x) => { if (x && x.d && x.a !== "pendente") (topicosDoDia[x.d] || (topicosDoDia[x.d] = new Set())).add(x.n); });
  M.semanas.forEach((s) => {
    const lab = el("span", "di-mp-sem", s.ini.slice(8) + "/" + s.ini.slice(5, 7));
    lab.title = t("ed_mp_sem_rot", { a: s.ini.split("-").reverse().join("/"), b: s.fim.split("-").reverse().join("/") });
    grade.append(lab);
    s.dias.forEach((d) => {
      const mD = Math.round(d.metaMin || 0);
      const c = el("button", "di-mp-cel");
      c.type = "button";
      const cls = [];
      if (vista === "q") cls.push("di-mp-q" + diarioMapaNivelQ(d.q));
      else if (vista === "tempo") cls.push("di-mp-n" + d.nivel);
      else cls.push("di-mp-n0");
      if (!d.estudo) cls.push("di-mp-folga");
      if (d.hoje) cls.push("di-mp-hoje");
      if (d.futuro) cls.push("di-mp-futuro");
      if (d.falta) cls.push("di-mp-falta");
      if (d.bateu && vista === "tempo" && !filtrado) cls.push("di-mp-bateu");
      if (diarioMapaDia === d.iso) cls.push("di-mp-sel");
      c.className += " " + cls.join(" ");
      if (d.hoje) c.dataset.rot = t("ed_mp_hoje");
      if (vista === "q") c.textContent = d.futuro ? "" : d.q ? d.q.certas + "/" + d.q.feitas : (d.falta ? "—" : "");
      else c.textContent = d.futuro ? "" : d.feitoMin ? curto(d.feitoMin) : (d.falta ? "—" : "");
      /* disciplinas: uma faixa por disciplina, do tamanho do tempo dela no dia */
      if (vista === "disc" && !d.futuro && d.feitoMin) {
        const fx = el("span", "di-mp-faixa");
        Object.keys(d.porDisc).sort((a, b) => d.porDisc[b] - d.porDisc[a]).forEach((k) => {
          const pz = el("span", "di-mp-pz");
          pz.style.flexGrow = String(d.porDisc[k]);
          pz.style.background = cores.cor[k] || "var(--sutil)";
          fx.append(pz);
        });
        c.append(fx);
      }
      const quando = d.cod + " " + d.iso.slice(8) + "/" + d.iso.slice(5, 7);
      let tip = t("ed_mp_cel2", { q: quando, f: d.feitoMin ? horasTexto(d.feitoMin) : t("ed_sem_nada") });
      if (d.bateu && !filtrado) tip += " " + t("ed_mp_cel_bateu", { m: horasTexto(mD) });
      if (d.falta) tip += " " + t("ed_mp_cel_falta");
      if (!d.estudo) tip += " " + t("ed_mp_cel_folga");
      const doD = topicosDoDia[d.iso];
      if (!d.futuro && doD && doD.size) {
        const nomes = Array.from(doD);
        tip += " " + t("ed_mp_cel_top", { n: nomes.length, l: nomes.slice(0, 3).join(", ") + (nomes.length > 3 ? "…" : "") });
      }
      c.title = d.futuro ? quando : tip;
      if (!d.futuro) c.onclick = () => { diarioMapaDia = diarioMapaDia === d.iso ? null : d.iso; diarioPintarMapa(); };
      else c.disabled = true;
      grade.append(c);
    });
    /* a coluna da semana: horas, "de 25h · 42%" e a barrinha (com a meta daquela semana) */
    const tot = el("span", "di-mp-tot");
    if (vista === "q") {
      tot.append(el("strong", "", s.q ? s.q.certas + "/" + s.q.feitas : "—"));
      if (s.q) tot.append(el("span", "di-mp-tot-sub", Math.round((s.q.certas / s.q.feitas) * 100) + "%"));
    } else {
      tot.append(el("strong", "", horasTexto(s.totalMin)));
      if (s.pct !== null) {
        tot.append(el("span", "di-mp-tot-sub", t("ed_mp_sem_meta", { m: horasTexto(s.metaMin), p: s.pct }) + (s.metaAprox ? "*" : "")));
        const br = el("span", "di-mp-tot-barra");
        const fl = el("span", "di-mp-tot-fill " + (s.pct >= 100 ? "ok" : s.pct >= 50 ? "meio" : "baixo"));
        fl.style.width = Math.min(100, s.pct) + "%";
        br.append(fl);
        tot.append(br);
        tot.title = t(s.metaAprox ? "ed_mp_sem_tip_aprox" : "ed_mp_sem_tip", { f: horasTexto(s.totalMin), m: horasTexto(s.metaMin), p: s.pct });
      }
    }
    grade.append(tot);
  });
  /* os totais por dia da semana: quanto rende cada dia */
  grade.append(el("span", "di-mp-dow-rot", t("ed_mp_dow_tit")));
  /* na vista de questões, o total de cada dia da semana é certas/feitas */
  const qDow = {};
  if (vista === "q") M.semanas.forEach((s) => s.dias.forEach((d) => { if (d.q) { const x = qDow[d.cod] || (qDow[d.cod] = { feitas: 0, certas: 0 }); x.feitas += d.q.feitas; x.certas += d.q.certas; } }));
  if (vista === "q") M.semanas[0].dias.forEach((d) => {
    const x = qDow[d.cod];
    const c = el("span", "di-mp-dow", x ? Math.round((x.certas / x.feitas) * 100) + "%" : "—");
    c.title = x ? d.cod + ": " + x.certas + "/" + x.feitas : d.cod;
    grade.append(c);
  });
  else M.semanas[0].dias.forEach((d) => {
    const v = L.porDow[d.cod] || 0;
    const c = el("span", "di-mp-dow" + (L.forte && L.forte.cod === d.cod ? " di-mp-dow-forte" : "") + (L.fraco && L.fraco.cod === d.cod && v < (L.forte ? L.forte.min : 0) ? " di-mp-dow-fraco" : ""), v ? curto(v) : "—");
    c.title = t("ed_mp_dow_tip", { d: d.cod, f: horasTexto(v), n: M.semanas.length });
    grade.append(c);
  });
  grade.append(el("span", "di-mp-tot", ""));
  cx.append(grade);

  /* o dia aberto: o que foi estudado, sem sair do mapa */
  if (diarioMapaDia) {
    const dd = M.semanas.reduce((a, s) => a || s.dias.find((d) => d.iso === diarioMapaDia), null);
    if (dd) {
      const pn = el("div", "di-mp-dia");
      pn.id = "diarioMapaDia";
      const topo = el("div", "di-mp-dia-topo");
      topo.append(el("strong", "", t("ed_mp_dia_tit", { d: dd.cod + " " + dd.iso.split("-").reverse().join("/"), f: dd.feitoMin ? horasTexto(dd.feitoMin) : t("ed_sem_nada") })));
      const xf = el("button", "btn-min", "✕");
      xf.type = "button"; xf.title = t("ed_mp_dia_fechar");
      xf.onclick = () => { diarioMapaDia = null; diarioPintarMapa(); };
      topo.append(xf);
      pn.append(topo);
      const ks = Object.keys(dd.porDisc).sort((a, b) => dd.porDisc[b] - dd.porDisc[a]);
      if (!ks.length && !dd.q) pn.append(el("p", "nota", t("ed_mp_dia_vazio")));
      ks.forEach((k) => {
        const ln = el("div", "di-mp-dia-lin");
        const sw = el("span", "di-mp-sw");
        sw.style.background = cores.cor[k] || "var(--sutil)";
        ln.append(sw, el("span", "di-mp-dia-n", k), el("span", "di-mp-dia-m", horasTexto(dd.porDisc[k])));
        pn.append(ln);
      });
      const tops = Array.from(topicosDoDia[dd.iso] || []);
      if (tops.length) pn.append(el("p", "nota", t("ed_mp_dia_top", { l: tops.slice(0, 8).join(" · ") + (tops.length > 8 ? " …" : "") })));
      if (dd.q) pn.append(el("p", "nota", t("ed_mp_dia_q", { c: dd.q.certas, f: dd.q.feitas, p: Math.round((dd.q.certas / dd.q.feitas) * 100) })));
      const ver = el("button", "btn-min btn-min-ok", t("ed_mp_dia_ver"));
      ver.type = "button"; ver.id = "btnMapaDiaVer";
      ver.onclick = () => { const iso = dd.iso; diarioMapaDia = null; diarioIrParaDia(iso); };
      pn.append(ver);
      cx.append(pn);
    }
  }

  /* a legenda, com o texto embaixo de cada cor */
  const leg = el("div", "di-mp-leg");
  const caixa = (cls, rot, cor) => { const w = el("span", "di-mp-leg-it"); const sw = el("span", "di-mp-sw " + cls); if (cor) sw.style.background = cor; w.append(sw, el("span", "", rot)); leg.append(w); };
  if (vista === "tempo") {
    [0, 1, 2, 3, 4].forEach((n) => caixa("di-mp-n" + n, t("ed_mp_leg_h" + n)));
    if (!filtrado) caixa("di-mp-n2 di-mp-bateu", t("ed_mp_leg_bateu"));
  } else if (vista === "q") {
    [0, 1, 2, 3, 4].forEach((n) => caixa("di-mp-q" + n, t("ed_mp_leg_q" + n)));
  } else {
    cores.ordem.slice(0, DIARIO_MAPA_CORES.length).forEach((k) => caixa("", k + " · " + horasTexto(cores.tot[k]), cores.cor[k]));
    if (cores.ordem.length > DIARIO_MAPA_CORES.length) caixa("", t("ed_mp_outras"), "var(--sutil)");
  }
  caixa("di-mp-n0 di-mp-falta", t("ed_mp_leg_falta"));
  caixa("di-mp-n0 di-mp-folga", t("ed_mp_leg_folga"));
  cx.append(leg);
  const nota = [];
  if (vista === "tempo") nota.push(t(filtrado ? "ed_mp_leg_filtrado" : "ed_mp_leg_tempo"));
  if (vista === "q") nota.push(t("ed_mp_leg_q"));
  if (vista === "disc") nota.push(t("ed_mp_leg_disc"));
  if (!filtrado && vista !== "q" && M.semanas.some((x) => x.metaAprox)) nota.push(t("ed_mp_leg_aprox"));
  cx.append(el("p", "di-mp-nota", nota.join(" ")));

  /* a leitura: o mapa em frases */
  const fr = [];
  if (L.semanasN) fr.push(t("ed_mp_leit_media", { n: L.semanasN, m: horasTexto(L.media), d: String(L.diasMedia).replace(".", ",") }));
  if (L.tendencia) fr.push(t("ed_mp_leit_tend_" + L.tendencia, { u: horasTexto(L.ult2) }));
  if (L.forte && L.fraco && L.forte.cod !== L.fraco.cod) fr.push(t("ed_mp_leit_forte", { a: L.forte.cod, fa: horasTexto(L.forte.min), b: L.fraco.cod, fb: horasTexto(L.fraco.min) }));
  if (L.zerado) fr.push(t("ed_mp_leit_zerado", { d: L.zerado.cod, n: L.zerado.n, t: L.zerado.t }));
  if (L.meta && !filtrado) fr.push(t("ed_mp_leit_meta", { n: L.meta.n, t: L.meta.t }));
  if (fr.length) {
    const lt = el("div", "di-mp-leitura");
    lt.id = "diarioMapaLeitura";
    lt.append(el("strong", "", t("ed_mp_leit_tit")));
    const ul = el("ul", "");
    fr.forEach((f) => ul.append(el("li", "", f)));
    lt.append(ul);
    cx.append(lt);
  }
}

function diarioPintarPeriodos() {
  const cx = $("diarioPeriodos");
  if (!cx) return;
  cx.innerHTML = "";
  const faixa = !!(diarioDe || diarioAte);
  DIARIO_PERIODOS.forEach((d) => {
    const b = document.createElement("button");
    b.type = "button";
    /* com um intervalo de datas valendo, nenhum "últimos N dias" está em uso */
    b.className = "di-per" + (d === diarioPeriodo && !faixa ? " ativa" : "");
    b.textContent = t("ed_diario_per_" + d);
    b.onclick = () => { diarioPeriodo = d; diarioDe = ""; diarioAte = ""; diarioMostrar = DIARIO_PAGINA; abrirDiario(); };
    cx.append(b);
  });
}

/* preenche os três seletores com o que EXISTE no diário (não com todas as disciplinas do edital) */
function diarioPintarFiltros() {
  const preencher = (id, vazio, opcoes, atual) => {
    const s = $(id);
    if (!s) return "";
    s.innerHTML = "";
    const o0 = document.createElement("option");
    o0.value = ""; o0.textContent = vazio;
    s.append(o0);
    opcoes.forEach(([v, rot]) => {
      const o = document.createElement("option");
      o.value = v; o.textContent = rot;
      s.append(o);
    });
    const ok = !atual || opcoes.some(([v]) => v === atual);
    s.value = ok ? atual : "";
    return ok ? atual : "";
  };
  const discs = [...new Set(edDiario.map((x) => x.disc).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const ccs = [...new Set(edDiario.map((x) => x.cc || ""))].sort((a, b) => a.localeCompare(b));
  diarioDisc = preencher("diarioDisc", t("ed_diario_f_disc"), discs.map((d) => [d, d]), diarioDisc);
  diarioCc = preencher("diarioCc", t("ed_diario_f_cc"), ccs.map((c) => [c || DIARIO_SEM_EDITAL, c || t("ed_sem_concurso")]), diarioCc);
  diarioTipo = preencher("diarioTipo", t("ed_diario_f_tipo"), ["feito", "revisado", "pendente"].map((a) => [a, t("ed_acao_" + a)]), diarioTipo);
  if ($("diarioDe")) $("diarioDe").value = diarioDe;
  if ($("diarioAte")) $("diarioAte").value = diarioAte;
  const lim = $("btnDiarioLimpar");
  if (lim) lim.hidden = !diarioFiltrosAtivos();
}

/* tela ampliada: o mesmo diálogo, em tela cheia (o padrão do painel do plano) */
function diarioAplicarAmplo() {
  const dlg = $("dlgDiario");
  if (dlg && dlg.classList) dlg.classList.toggle("di-cheia", diarioAmplo);
  const bt = $("btnDiarioAmpliar");
  if (bt) {
    bt.textContent = t(diarioAmplo ? "ed_diario_reduzir" : "ed_diario_ampliar");
    bt.title = t(diarioAmplo ? "ed_diario_reduzir_aj" : "ed_diario_ampliar_aj");
  }
}

/* UM REGISTRO do diário (sub = dentro de um bloco aberto, recuado) */
function diarioLinha(it, sub) {
  const x = it.x, idx = it.idx;
  const li = document.createElement("div");
  /* A COR É UM ACENTO, NÃO UM CRACHÁ: uma barrinha na lateral diz a ação; o texto continua legível */
  li.className = "diario-item di-b-" + x.a + (sub ? " di-sub" : "");
  const ac = document.createElement("span");
  ac.className = "di-acao acao-" + x.a;
  ac.textContent = t("ed_acao_" + x.a);
  const nm = document.createElement("span");
  nm.className = "di-nome"; nm.textContent = x.n;
  const tempo = document.createElement("span");
  tempo.className = "di-tempo"; tempo.textContent = x.m ? horasTexto(x.m) : "";
  if (x.mc && x.mc.de != null) { tempo.textContent += " ✎"; tempo.title = t("ed_diario_tempo_corrigido_tip", { de: horasTexto(x.mc.de || 0) }); }
  else if (x.mo === "plano") { tempo.textContent = "≈ " + tempo.textContent; tempo.className += " di-tempo-plano"; tempo.title = t("ed_diario_tempo_plano_tip"); }
  else if (x.mo === "medido") tempo.title = t("ed_diario_tempo_medido_tip");
  const ds = document.createElement("span");
  ds.className = "di-disc";
  ds.textContent = x.disc + (x.cc ? " · " + x.cc : " · " + t("ed_sem_concurso"));
  ds.title = x.cc ? t("ed_para_concurso", { c: x.cc }) : t("ed_sem_concurso_ajuda");
  /* O DIÁRIO PRECISA LEVAR DE VOLTA AO MATERIAL.
   * Ele registrava o que você fez e não dava caminho nenhum para rever —
   * a única ação da linha era APAGAR o registro. Quem marca "estudei
   * Restos a pagar" e três dias depois quer reler o resumo tinha de sair
   * do diário, achar a disciplina, achar o tópico. */
  const acoes = document.createElement("div");
  acoes.className = "di-acoes";
  const bt = botaoMini("ed_diario_apagar", "btn-cinza", () => apagarDoDiario(idx));
  diarioAcoesComuns(x).forEach((b) => acoes.append(b));
  /* (v18.59.0) corrigir o tempo deste registro */
  if (!x.esp && x.a !== "pendente") {
    const bTempo = botaoMini("ed_diario_corrigir_tempo", "btn-cinza", () => diarioCorrigirTempoPerguntar(idx));
    bTempo.className += " di-bt-tempo";
    bTempo.title = t("ed_diario_corrigir_tempo_tip");
    acoes.append(bTempo);
  }
  acoes.append(bt);
  /* Os botões ficam ABAIXO da linha, não ao lado. Em coluna estreita o
   * grid os espremia a ponto de cada rótulo virar uma letra por linha
   * ("r-e-v-e-r"), e a barra de rolagem horizontal escondia a metade
   * direita da informação. */
  const cima = document.createElement("div");
  cima.className = "di-cima";
  cima.append(nm, tempo);
  const meio = document.createElement("div");
  meio.className = "di-meio";
  meio.append(ds, ac);
  /* (19.255.0) linha de um registro conjunto: a marca diz com quantos tópicos ela foi gravada */
  if (x.g) {
    const irmas = edDiario.filter((y) => y && y.g === x.g);
    const cj = document.createElement("span");
    cj.className = "di-conj";
    cj.textContent = t("ed_diario_conj", { n: irmas.length });
    cj.title = t("ed_diario_conj_tip", { l: irmas.map((y) => y.n).join(" · ") });
    meio.append(cj);
  }
  /* (19.257.0) registrado em outro tópico que não o sugerido: a marca diz qual era a sugestão */
  if (x.tr) {
    const tr = document.createElement("span");
    tr.className = "di-troca";
    tr.textContent = t("ed_diario_troca");
    tr.title = t("ed_diario_troca_tip", { n: x.trn || String(x.tr).split("›").slice(1).join("›") || String(x.tr) });
    meio.append(tr);
  }
  /* O QUE O REGISTRO DIZ DE VERDADE.
   * A linha mostrava data, ação, tópico e disciplina — e escondia
   * justamente o que se quer saber ao reler o diário: de que jeito se
   * estudou e como foi nas questões. Sem isso, "estudou Leis
   * Orçamentárias" não distingue leitura de uma bateria de questões.
   * (O tempo já está no alto da linha.) */
  const det = document.createElement("div");
  det.className = "di-det";
  const pedacos = [];
  const formas = diarioFormasDosRegs([x]);
  if (formas) pedacos.push(formas);
  if (x.q && x.q.feitas) {
    const pct = x.q.feitas ? Math.round((x.q.certas / x.q.feitas) * 100) : 0;
    pedacos.push({ txt: t("ed_diario_questoes", { c: x.q.certas, n: x.q.feitas, pct }), cls: diarioQClasse(pct) });
  } else if (x.q && x.q.pct != null) {
    /* sem contagem: o diário diz isso em vez de fingir um "0 de 0" */
    pedacos.push(t("ed_diario_questoes_pct", { pct: x.q.pct }));
  }
  if (x.hu && x.hu !== "media") pedacos.push(t("ed_humor_" + x.hu));
  if (x.p) pedacos.push(t("ed_diario_peso", { p: (Math.round(Number(x.p) * 10) / 10).toLocaleString() }));
  if (x.onde) pedacos.push(String(x.onde).slice(0, 40));
  diarioPintarDet(det, pedacos);
  if (pedacos.length) meio.append(det);
  if (x.obs) {
    const ob = document.createElement("div");
    ob.className = "di-obs";
    ob.textContent = String(x.obs).slice(0, 220);
    meio.append(ob);
  }
  li.append(cima, meio, acoes);
  return li;
}

/* os pedaços do detalhe: texto, e o acerto num span com a cor dele */
function diarioPintarDet(det, pedacos) {
  pedacos.forEach((p, k) => {
    if (k) det.append(document.createTextNode(" · "));
    if (p && typeof p === "object") {
      const e = document.createElement("span");
      e.className = "di-q " + p.cls;
      e.textContent = p.txt;
      det.append(e);
    } else det.append(document.createTextNode(String(p)));
  });
}

/* rever o material (ou escrever / pedir à IA quando não há) e ir à disciplina */
function diarioAcoesComuns(x) {
  const temMat = typeof matTem === "function" && matTem(x.c);
  const rever = botaoMini(temMat ? "ed_diario_rever" : "ed_diario_escrever",
    temMat ? "btn-verde" : "btn-cinza", () => {
      $("dlgDiario").close();
      matAbrirEditor({ disciplina: x.disc, nome: x.n, chave: x.c }, false);
    });
  const irDisc = botaoMini("ed_diario_disciplina", "btn-cinza", () => {
    $("dlgDiario").close();
    abrirDisciplina(x.disc);
  });
  const out = [rever];
  /* sem material: além de escrever, pedir o resumo a uma IA */
  if (!temMat && typeof riaAbrirDoTopico === "function") {
    out.push(botaoMini("ed_diario_ia", "btn-cinza", () => { $("dlgDiario").close(); riaAbrirDoTopico(x.disc, x.n, x.c); }));
  }
  out.push(irDisc);
  return out;
}

/* UM BLOCO: as sessões iguais do mesmo dia numa linha — tempo somado, quantas foram, as formas e o acerto somado.
 * "ver as N sessões" abre cada uma (é nelas que fica o "apagar" — é assim que se desfaz um registro errado). */
let diarioGruposAbertos = new Set();
function diarioLinhaGrupo(g, chave, aberto) {
  const xs = g.itens.map((i) => i.x), x = xs[0];
  const li = document.createElement("div");
  li.className = "diario-item di-grupo di-b-" + x.a;
  const cima = document.createElement("div");
  cima.className = "di-cima";
  const nm = document.createElement("span");
  nm.className = "di-nome"; nm.textContent = x.n;
  const tempo = document.createElement("span");
  tempo.className = "di-tempo"; tempo.textContent = horasTexto(xs.reduce((a, y) => a + (y.m || 0), 0));
  cima.append(nm, tempo);
  const meio = document.createElement("div");
  meio.className = "di-meio";
  const ds = document.createElement("span");
  ds.className = "di-disc";
  ds.textContent = x.disc + (x.cc ? " · " + x.cc : " · " + t("ed_sem_concurso"));
  const ac = document.createElement("span");
  ac.className = "di-acao acao-" + x.a;
  ac.textContent = t("ed_acao_" + x.a);
  meio.append(ds, ac);
  /* (v18.60.0) AS PARTES DA SOMA: "3 sessões: 1h + 2h + 40min" — a soma sozinha parecia um registro só */
  const pedacos = [diarioSessoesTexto(xs)];
  if (xs.some((y) => y.mo === "plano")) { tempo.textContent = "≈ " + tempo.textContent; tempo.title = t("ed_diario_tempo_plano_tip"); }
  const formas = diarioFormasDosRegs(xs);
  if (formas) pedacos.push(formas);
  const q = diarioQDosRegs(xs);
  if (q.n) { const pct = Math.round((q.c / q.n) * 100); pedacos.push({ txt: t("ed_diario_questoes", { c: q.c, n: q.n, pct }), cls: diarioQClasse(pct) }); }
  const det = document.createElement("div");
  det.className = "di-det";
  diarioPintarDet(det, pedacos);
  meio.append(det);
  const acoes = document.createElement("div");
  acoes.className = "di-acoes";
  const tg = botaoMini("", "btn-cinza", () => {
    if (diarioGruposAbertos.has(chave)) diarioGruposAbertos.delete(chave); else diarioGruposAbertos.add(chave);
    abrirDiario();
  }, t(aberto ? "ed_diario_grupo_fechar" : "ed_diario_grupo_abrir", { n: xs.length }));
  tg.className += " di-grupo-tg";
  tg.setAttribute("aria-expanded", aberto ? "true" : "false");
  acoes.append(tg);
  diarioAcoesComuns(x).forEach((b) => acoes.append(b));
  li.append(cima, meio, acoes);
  return li;
}

function abrirDiario() {
  const lista = $("diarioLista");
  lista.innerHTML = "";
  diarioPintarConserto();
  diarioPintarCorrecao();
  diarioPintarSemana();
  diarioPintarPeriodos();
  diarioPintarFiltros();
  diarioAplicarAmplo();
  if (!edDiario.length) {
    const p = document.createElement("div");
    p.className = "nota"; p.textContent = t("ed_diario_vazio");
    lista.append(p);
  }
  /* mais recente primeiro: o registro errado costuma ser o que acabou de
   * ser feito, e obrigar a rolar até o fim para achá-lo seria hostil.
   * Filtra e LIMITA antes de desenhar: um diário de meses tem milhares de
   * registros, e montar todos de uma vez trava a abertura da janela. */
  const todos = diarioFiltrar(edDiario, { dias: diarioPeriodo, de: diarioDe, ate: diarioAte, disc: diarioDisc, cc: diarioCc, tipo: diarioTipo, q: diarioBusca });
  const tot = diarioTotais(todos);
  /* HORAS NA FRENTE, com rótulo. Antes elas apareciam soltas no meio de
   * "7 tópicos · 0 revisões · 1h30 · 3 registros": um número sem nome,
   * espremido entre outros. Agora o resumo acompanha o FILTRO. */
  const med = tot.dias ? Math.round(tot.minutos / tot.dias) : 0;
  const perTxt = (diarioDe || diarioAte)
    ? t("ed_diario_per_faixa", { de: diarioDe || "…", ate: diarioAte || "…" })
    : t("ed_diario_per_" + (diarioPeriodo || 0));
  /* OS NÚMEROS LADO A LADO, cada um com nome — e a constância ("19 de 90 dias com estudo"), que faltava */
  const res = $("diarioResumo");
  res.innerHTML = "";
  const partesR = [];
  const chipR = (txt, cls) => { const e = document.createElement("span"); e.className = "di-res-n" + (cls ? " " + cls : ""); e.textContent = txt; res.append(e); partesR.push(txt); };
  chipR(t("ed_diario_res_h", { h: horasTexto(tot.minutos), p: perTxt }), "di-res-h");
  /* (v18.60.0) quanto do total é o sugerido que entrou sem conferir: dito ao lado, para o número não enganar */
  if (tot.minPlano) chipR(t("ed_diario_res_plano", { h: horasTexto(tot.minPlano) }), "di-res-plano");
  chipR(t("ed_diario_res_dias", { d: tot.dias, y: diarioDiasDoPeriodo({ dias: diarioPeriodo, de: diarioDe, ate: diarioAte }, edDiario, hojeISO()) }));
  chipR(t("ed_diario_res_media", { med: horasTexto(med) }));
  chipR(t("ed_diario_res_top", { t: tot.topicos, r: tot.revisoes, e: tot.eventos }));
  if (tot.qn) { const pq = Math.round((tot.qc / tot.qn) * 100); chipR(t("ed_diario_resumo_q", { c: tot.qc, n: tot.qn, pct: pq }), "di-q " + diarioQClasse(pq)); }
  diarioResumoTxt = partesR.join(" · ");
  /* o total de cada DIA vem de todos os registros do dia, não só dos que a página já desenhou */
  const porDia = {};
  todos.forEach(({ x }) => {
    if (x.a === "pendente") return;
    const g = porDia[x.d] || (porDia[x.d] = { m: 0, n: 0 });
    g.m += x.m || 0; g.n++;
  });
  diarioPintarSaidas(todos);
  diarioPintarMapa();
  const visiveis = todos.slice(0, diarioMostrar);
  let diaAtual = null;
  diarioAgrupar(visiveis).forEach((g) => {
    if (g.d !== diaAtual) {
      diaAtual = g.d;
      const cab = document.createElement("div");
      cab.className = "di-dia";
      const nomeDia = document.createElement("span");
      nomeDia.className = "di-dia-nome"; nomeDia.textContent = diarioDiaTexto(g.d);
      nomeDia.title = g.d;
      const gd = porDia[g.d];
      const totDia = document.createElement("span");
      totDia.className = "di-dia-tot";
      totDia.textContent = gd ? t("ed_diario_dia_tot", { h: horasTexto(gd.m), n: gd.n }) : "";
      cab.append(nomeDia, totDia);
      lista.append(cab);
    }
    if (g.itens.length === 1) { lista.append(diarioLinha(g.itens[0])); return; }
    const chave = g.d + "|" + g.c + "|" + g.a;
    const aberto = diarioGruposAbertos.has(chave);
    lista.append(diarioLinhaGrupo(g, chave, aberto));
    if (aberto) g.itens.forEach((it) => lista.append(diarioLinha(it, true)));
  });

  if (todos.length > visiveis.length) {
    const mais = document.createElement("button");
    mais.type = "button";
    mais.className = "btn-min";
    mais.style.marginTop = "8px";
    mais.textContent = t("ed_diario_mais", {
      n: Math.min(DIARIO_PAGINA, todos.length - visiveis.length),
      r: todos.length - visiveis.length });
    mais.onclick = () => { diarioMostrar += DIARIO_PAGINA; abrirDiario(); };
    lista.append(mais);
  }
  const conta = $("diarioConta");
  if (conta) {
    conta.textContent = todos.length
      ? t("ed_diario_mostrando", { v: visiveis.length, t: todos.length })
      : t("ed_diario_sem_filtro");
  }
  abrirModal("dlgDiario");
}

/* Formas de estudo. A lista é curta de propósito: dez opções viram uma
 * decisão a cada registro, e decisão a cada registro é o que faz a pessoa
 * parar de registrar. */
/* Ler a letra da lei e rodar cartões são dinâmicas diferentes de ler um PDF
 * teórico — e é a diferença entre elas que explica por que um tópico "com
 * 3h de estudo" continua caindo. */
const ED_FORMAS = ["leitura", "videoaula", "questoes", "leiseca",
                   "flashcards", "resumo", "mapa", "revisao", "juris"];
let regAtual = null;
/* QUEM ABRIU O FORMULÁRIO PODE QUERER SABER QUE ELE FOI CONFIRMADO.
 *
 * A lei seca precisa disto para anotar "leitura registrada" com os
 * minutos QUE A PESSOA CONFIRMOU, e não com os que o app sugeriu.
 * Anotar na abertura diria que houve registro mesmo quando o
 * formulário fosse fechado sem gravar — e é justamente para o registro
 * que se olha quando alguma conta não bate.
 *
 * É de UM USO SÓ, e zerado tanto na confirmação quanto no fechamento:
 * um retorno que sobrevive ao cancelamento dispararia no registro
 * seguinte, vindo de outra tela. */
let regDepois = null;
let regFormas = [];
let regHumor = "media";

/* O NÍVEL ESCOLHIDO NESTE REGISTRO. Vazio = você não opinou agora, e
 * então a avaliação anterior fica de pé: não opinar não é o mesmo que
 * dizer "médio", e tratar os dois igual apagaria silenciosamente o que
 * você tinha declarado. */
let regDif = "";

function regDifAtual() { return regDif; }

function regDifPintar(item) {
  const cx = $("regDificuldade");
  if (!cx) return;
  cx.innerHTML = "";
  const atual = (typeof difDe === "function" && item)
    ? difDe(item.disciplina, item.nome) : null;
  (typeof DIF_NIVEIS !== "undefined" ? DIF_NIVEIS : []).forEach((nv) => {
    const b = document.createElement("button");
    b.type = "button";
    /* o que vale AGORA aparece aceso mesmo sem você tocar em nada:
     * é como se vê que já existe uma avaliação para confirmar ou mudar */
    const aceso = regDif ? regDif === nv.id
      : !!(atual && atual.nivel === nv.id && !atual.vencida);
    b.className = "reg-humor dif-" + nv.id + (aceso ? " ativa" : "");
    b.setAttribute("aria-pressed", aceso ? "true" : "false");
    b.textContent = t("ed_cf_" + nv.id);
    b.title = t("ed_cf_" + nv.id + "_tip");
    b.onclick = () => {
      /* tocar de novo no que já está aceso desmarca: é como se tira uma
       * opinião sem ter de escolher outra */
      regDif = (regDif === nv.id) ? "" : nv.id;
      regDifPintar(item);
    };
    cx.append(b);
  });
  const eco = $("regDifEco");
  /* o acerto medido no tópico (S2): vale quando você não responde, e é lembrado quando você responde outra coisa */
  let med = null;
  try {
    if (item && typeof edAcertosPorTopico === "function")
      med = edAcertosPorTopico(typeof edDiario !== "undefined" ? edDiario : [], typeof qsBanco !== "undefined" ? qsBanco : [])[(item.disciplina + "›" + item.nome).toLowerCase()] || null;
  } catch (e) { med = null; }
  /* a próxima revisão: o degrau depois DESTA sessão (estudo = 1ª; revisão = a seguinte), no nível respondido — ou, sem
   * resposta, no que vale hoje para o plano (declaração, acerto ou normal) */
  let prox = null;
  try { prox = edIntervaloRevisao(regNRevDepois(), regDif || edNivelDoFator(item && item.fator)); } catch (e) { prox = null; }
  if (eco) eco.textContent = regComoFoiEfeito(atual, regDif, med, prox);
  if (typeof regRodapePintar === "function") regRodapePintar();
}

/* O EFEITO DE CADA RESPOSTA DO "COMO FOI?", escrito: sem ele a pessoa escolhe sem saber o que muda. "atual" é a avaliação
 * que vale hoje (difDe); "escolha" é o que foi tocado agora ("" = não respondeu, e então a anterior continua de pé). */
/* quantas revisões o que está sendo lançado terá DEPOIS desta sessão: estudo = 0; revisão = as de antes + 1 (do tópico:
 * desde 19.266.0 a revisão é sempre do tópico inteiro) */
function regNRevDepois() {
  if (regTipo !== "revisado" || !regAtual) return 0;
  const antes = regAtual.nRev || (regAtual.revisado ? 1 : 0);
  return antes + 1;
}
function regComoFoiEfeito(atual, escolha, med, prox) {
  /* (19.266.0) tópico com ramos e "ainda não terminei": nenhuma revisão começa a contar agora */
  const naoTerminou = !!regAtual && typeof regTerminouVale === "function" && regTerminouVale(regAtual) && !regTerminouValor(regAtual);
  const px = naoTerminou ? t("ed_cf_prox_term") : prox ? t("ed_cf_prox", { r: prox }) : "";
  const nv = (typeof DIF_NIVEIS !== "undefined" ? DIF_NIVEIS : []).find((x) => x.id === escolha);
  const dias = typeof DIF_VALIDADE !== "undefined" ? DIF_VALIDADE : 45;
  const fx = (n) => String(n).replace(".", t("ed_cf_dec"));
  const medNv = med && med.valido ? med.nivel : "";
  /* respondeu diferente do que o acerto diz: vale a resposta, mas a tela lembra o número */
  const diverge = (e) => (medNv && medNv !== e ? t("ed_cf_ef_diverge", { p: med.pct, n: med.feitas, nv: t("ed_cf_" + medNv) }) : "");
  if (nv && escolha === "alta") return t("ed_cf_ef_alta", { f: fx(nv.fator), d: dias }) + px + diverge("alta");
  if (nv && escolha === "baixa") return t("ed_cf_ef_baixa", { f: fx(nv.fator), d: dias }) + px + diverge("baixa");
  if (nv) return t("ed_cf_ef_media") + (atual && atual.nivel && atual.nivel !== "media" && !atual.vencida ? t("ed_cf_ef_tira", { n: t("ed_cf_" + atual.nivel) }) : "") + px + diverge("media");
  /* sem resposta e sem declaração sua valendo: quem fala é o acerto (10+ questões) */
  const declarada = atual && atual.nivel && !atual.vencida && atual.origem !== "sessao";
  if (!declarada && medNv) return t("ed_cf_eco_acerto", { p: med.pct, n: med.feitas, nv: t("ed_cf_" + medNv) }) + px;
  if (!atual || !atual.nivel || atual.nivel === "media") return t("ed_cf_eco_nada") + px;
  if (atual.vencida) return t("ed_cf_eco_venceu", { n: t("ed_cf_" + atual.nivel), d: atual.dias }) + px;
  return t("ed_cf_eco_vale", { n: t("ed_cf_" + atual.nivel), o: t("dif_origem_" + atual.origem), d: atual.dias }) + px;
}

/* Preenche o registro com o resultado de uma sessão de questões.
 * Chamado DEPOIS de abrirRegistro, que limpa os campos ao abrir — por isso
 * é uma função à parte e não um parâmetro. O que ela põe é sugestão: a
 * pessoa confirma e pode mudar tudo antes de gravar. */
/* Preenche o registro com uma forma e um tempo sugeridos.
 * É a base de regDeQuestoes e de regDeLeitura: as duas sugerem, nenhuma
 * decide — quem confirma é quem estudou. */
function regSugerir(formas, minutos) {
  regFormas = (formas && formas.length ? formas : ["leitura"]).slice();
  /* (v18.58.0) a leitura do material ESTIMA pelo tamanho do texto: é sugestão (a um toque), não o tempo estudado */
  if (minutos) { regTempoPlanejado = Math.max(0, Math.round(Number(minutos) || 0)); regPintarTempo(); }
  const cx = $("regFormas");
  if (cx && cx.querySelectorAll) {
    const botoes = cx.querySelectorAll("button");
    ED_FORMAS.forEach((f, k) => {
      if (botoes[k]) botoes[k].classList.toggle("ativa", regFormas.indexOf(f) >= 0);
    });
  }
  if (typeof regPintarQuestoes === "function") regPintarQuestoes();
  if (typeof regPintarPct === "function") regPintarPct();
}

function regDeLeitura(minutos) { regSugerir(["resumo"], minutos); }

function regDeQuestoes(feitas, certas, minutos, medido) {
  regFormas = ["questoes"];
  regQDoApp = { feitas: Number(feitas) || 0, certas: Number(certas) || 0 };
  if ($("regQFeitas")) $("regQFeitas").value = String(feitas || 0);
  if ($("regQCertas")) $("regQCertas").value = String(certas || 0);
  /* medido (o tempo ativo da rodada) entra no campo; estimado (rodada antiga) fica como sugestão */
  if (minutos && $("regMinutos")) {
    if (medido === false) { regTempoPlanejado = Math.max(0, Math.round(Number(minutos) || 0)); regPintarTempo(); }
    else regTempoDefinir(minutos, "medido");
  }
  /* Repinta A PARTIR de regFormas, não de um rótulo escolhido à mão.
   * Comparar com o texto do botão deixava a tela dizer "Questões" enquanto
   * a variável guardava outra coisa — e é a variável que vai para o diário.
   * Tela e dado têm de vir da mesma fonte, senão um dia divergem e quem
   * lê a tela grava outra coisa sem saber. */
  const cx = $("regFormas");
  if (cx && cx.querySelectorAll) {
    const botoes = cx.querySelectorAll("button");
    ED_FORMAS.forEach((f, k) => {
      if (botoes[k]) botoes[k].classList.toggle("ativa", regFormas.indexOf(f) >= 0);
    });
  }
  if (typeof regPintarQuestoes === "function") regPintarQuestoes();
  if (typeof regPintarPct === "function") regPintarPct();
}

/* O ITEM DE VERDADE, VINDO DO PLANO.
 *
 * Quem chega ao registro por fora da agenda — o fim de uma sessao de
 * questoes, o resumo — so sabe disciplina e topico, e montava um item
 * a mao, sem peso, sem faixa e sem "porque". Dai vinham duas coisas
 * ruins e visiveis: o cabecalho do registro saia quebrado, e o diario
 * gravava o estudo com peso nulo, estragando toda conta por peso
 * depois. Procurar no plano e barato; inventar sai caro. */
function edItemDoPlano(disciplina, nome) {
  try {
    const r = lerEdital($("editalTexto").value);
    const plano = montarPlano(r, {
      horas: Number($("edHoras").value) || r.cfg.horas,
      prova: $("edProva").value, feitos: edProgresso });
    const alvo = matChaveNormal(matChave(disciplina, nome));
    return plano.itens.filter((x) => matChaveNormal(x.chave) === alvo)[0]
      || plano.itens.filter((x) => matChaveNormal(x.topicoChave || x.chave) === alvo)[0] || null;
  } catch (e) { return null; }
}

/* Qual dos dois lançamentos está preparado neste momento. Começa pelo
 * que o plano diz, e só muda se a pessoa discordar explicitamente. */
let regTipo = "feito";

/* As formas de estudo, num lugar só — antes esta lista era montada
 * dentro de abrirRegistro, e por isso não havia como repintá-la quando o
 * tipo do lançamento mudava. */
function regPintarFormas() {
  const cx = $("regFormas");
  if (!cx) return;
  cx.innerHTML = "";
  ED_FORMAS.forEach((f) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "reg-forma" + (regFormas.includes(f) ? " ativa" : "");
    b.textContent = t("ed_forma_" + f);
    /* (v18.55.0) "REVISÃO" AQUI É O MESMO QUE "ESTA SESSÃO FOI: REVISÃO". Era só um rótulo para o diário — a pergunta foi
     * "marcar revisão no 'como estudou' conta como revisão?" e a resposta era não. Agora tocar nela troca o tipo do registro
     * (e tocar de novo volta para estudo): uma escolha só, nos dois lugares. */
    if (f === "revisao") {
      b.title = t("ed_forma_revisao_aj");
      b.onclick = () => {
        /* troca o tipo, e as OUTRAS formas marcadas (questões, lei seca…) continuam marcadas */
        const outras = regFormas.filter((x) => x !== "revisao" && x !== "leitura");
        regTipoTrocar();
        outras.forEach((x) => { if (!regFormas.includes(x)) regFormas.push(x); });
        regPintarFormas();
        regPintarQuestoes();
      };
      cx.append(b);
      return;
    }
    /* várias formas por sessão: quase ninguém só lê — lê, assiste e resolve
     * questão na mesma hora, e obrigar a escolher uma falsifica o registro */
    b.onclick = () => {
      const k = regFormas.indexOf(f);
      if (k >= 0) { if (regFormas.length > 1) regFormas.splice(k, 1); }
      else regFormas.push(f);
      b.classList.toggle("ativa", regFormas.includes(f));
      regPintarQuestoes();
    };
    cx.append(b);
  });
}

/* OS RAMOS NA JANELA DE REGISTRO (19.266.0: lista de checagem). Tópico com ramos, no ESTUDO: uma lista com caixas ("que
 * ramos você cobriu?"); o que a agenda propôs já vem marcado. Só entra ramo ainda não visto. A revisão é do tópico
 * inteiro: a lista some. Os minutos sugeridos acompanham a escolha e o tempo gravado é repartido entre os ramos pelo peso. */
let regRamosSel = new Set();
/* (19.254.0) quantos ramos ficam à vista antes do "+ N ramos", e se a pessoa abriu a lista inteira (vale até fechar a janela) */
const REG_RAMOS_VISIVEIS = 8;
let regRamosVerTodos = false;
function regRamosElegivel(r) { return regTipo !== "revisado" && !!r && !r.visto && !r.pulado; }
/* (19.266.0) "TERMINOU O TÓPICO?" — quem decide é você; a resposta vem sugerida pela lista (todos os ramos vistos ou
 * marcados agora = sim). null = ainda não tocou (segue a sugestão); true/false = a sua resposta. */
let regTerminou = null;
function regTerminouSugerido(i) {
  const at = ((i && i.ramos) || []).filter((r) => !r.pulado);
  return at.length > 0 && at.every((r) => r.visto || regRamosSel.has(r.id));
}
function regTerminouValor(i) { return regTerminou === null ? regTerminouSugerido(i) : regTerminou; }
/* a pergunta só vale no ESTUDO de um tópico com ramos que ainda não foi dado como estudado */
function regTerminouVale(i) { return !!(i && i.ramos && i.ramos.length && regTipo !== "revisado" && !i.feito); }
function regTerminouPintar(i) {
  const lin = $("regTerminouLin");
  if (!lin) return;
  lin.hidden = !regTerminouVale(i);
  if (lin.hidden) return;
  const sim = regTerminouValor(i);
  $("btnRegTermSim").textContent = t("ed_reg_term_sim");
  $("btnRegTermNao").textContent = t("ed_reg_term_nao");
  $("btnRegTermSim").setAttribute("aria-pressed", sim ? "true" : "false");
  $("btnRegTermNao").setAttribute("aria-pressed", sim ? "false" : "true");
  const at = i.ramos.filter((r) => !r.pulado);
  const v = at.filter((r) => r.visto || regRamosSel.has(r.id)).length;
  $("regTerminouEco").textContent = (sim ? t("ed_reg_term_sim_eco") : t("ed_reg_term_nao_eco", { f: v, n: at.length }))
    + (regTerminou === null ? " " + t("ed_reg_term_sugerido") : "");
}
function regTerminouEscolher(sim) {
  regTerminou = !!sim;
  if (regAtual) { regTerminouPintar(regAtual); try { regDifPintar(regAtual); } catch (e) {} }
  try { reg("EDITAL-PROGRESSO", "registro: terminou o tópico? " + (sim ? "sim" : "ainda não"), regAtual ? regAtual.nome : ""); } catch (e) {}
}
function regRamosPadrao(i) {
  const rs = i.ramos || [];
  /* (19.266.0) a revisão é do TÓPICO: nenhum ramo entra nela */
  if (regTipo === "revisado") return [];
  return (i.sessao || []).filter((id) => { const r = rs.find((x) => x.id === id); return r && regRamosElegivel(r); });
}
function regRamosMinutos(i) {
  return (i.ramos || []).filter((r) => regRamosSel.has(r.id)).reduce((a, r) => a + (r.minutos || 0), 0);
}
function regRamosPintar(i, refazerMinutos) {
  const bl = $("regRamosBloco");
  if (!bl) return;
  const rs = (i && i.ramos) || [];
  bl.hidden = !rs.length;
  if (!rs.length) { regTerminouPintar(i); regMaisPintar(); return; }
  /* (19.266.0) a revisão é do tópico inteiro: a lista de ramos não entra */
  if (regTipo === "revisado") {
    bl.hidden = true;
    if ($("regTrilha")) $("regTrilha").hidden = true;
    regTerminouPintar(i); regPintarTempo(); regMaisPintar();
    $("regTitulo").textContent = i.nome;
    return;
  }
  $("regRamosRot").textContent = t("ed_reg_ramos_estudo");
  const cx = $("regRamos");
  cx.innerHTML = "";
  /* (19.254.0) UMA ROLAGEM SÓ. A lista tinha altura máxima e barra própria dentro da janela que também rola. Agora, com
   * muitos ramos, ficam à vista os marcados e os primeiros (até REG_RAMOS_VISIVEIS); o resto, a um toque. Os escondidos
   * continuam na lista (hidden), então "Todos" e as contas valem para todos. */
  const recolher = !regRamosVerTodos && rs.length > REG_RAMOS_VISIVEIS + 2;
  const visiveis = new Set();
  if (recolher) {
    rs.forEach((r) => { if (regRamosElegivel(r) && regRamosSel.has(r.id)) visiveis.add(r.id); });
    rs.forEach((r) => { if (visiveis.size < REG_RAMOS_VISIVEIS) visiveis.add(r.id); });
  }
  const bMais = $("btnRegRamosMais");
  if (bMais) {
    bMais.hidden = rs.length <= REG_RAMOS_VISIVEIS + 2;
    bMais.textContent = regRamosVerTodos ? t("ed_reg_ramos_recolher") : t("ed_reg_ramos_mais", { n: rs.length - visiveis.size });
    bMais.setAttribute("aria-expanded", regRamosVerTodos ? "true" : "false");
  }
  rs.forEach((r) => {
    const el = regRamosElegivel(r);
    const lin = document.createElement("label");
    const marcado = el && regRamosSel.has(r.id);
    lin.className = "reg-ramo-lin" + (el ? "" : " reg-ramo-indisp") + (marcado ? " marcado" : "");
    const ck = document.createElement("input");
    ck.type = "checkbox"; ck.checked = marcado; ck.disabled = !el;
    ck.onchange = () => {
      if (ck.checked) regRamosSel.add(r.id); else regRamosSel.delete(r.id);
      regRamosPintar(i, true);
    };
    const nm = document.createElement("span");
    nm.className = "reg-ramo-nome";
    /* a ficha é curta: o nome e, só quando marcada, o tempo; o peso e a situação ficam no balão */
    nm.textContent = r.nome;
    const st = document.createElement("span");
    st.className = "reg-ramo-est";
    st.textContent = r.pulado ? t("ed_ramo_pulado")
      : el ? (marcado ? "≈ " + horasTexto(r.minutos) : "") : t(r.visto ? "ed_reg_ramo_indisp_est" : "ed_ramo_herdado_curto");
    lin.title = r.nome + " — " + (r.pulado ? t("ed_ramo_pulado") : r.visto ? t("ed_ramo_feito") : r.feito ? t("ed_ramo_herdado_curto") : t("ed_ramo_pend"))
      + " — " + t("ed_ramo_peso", { p: r.peso || 3 }) + (el ? " — ≈ " + horasTexto(r.minutos) : "") + (r.nota ? " — " + r.nota : "");
    lin.append(ck, nm, st);
    if (recolher && !visiveis.has(r.id)) lin.hidden = true;
    cx.append(lin);
  });
  const n = regRamosSel.size, min = regRamosMinutos(i);
  $("regRamosResumo").textContent = n ? t("ed_reg_ramos_resumo", { n, m: horasTexto(min) }) : t("ed_reg_ramos_nenhum");
  /* a ficha "Todos" fica acesa quando todos os ramos que cabem neste registro estão marcados */
  const eleg = rs.filter(regRamosElegivel);
  if ($("btnRegRamosTodos")) $("btnRegRamosTodos").setAttribute("aria-pressed", eleg.length && eleg.every((r) => regRamosSel.has(r.id)) ? "true" : "false");
  /* (v18.58.0) a escolha dos ramos muda o PLANEJADO (referência), nunca o tempo que está no campo */
  if (refazerMinutos && n) regTempoPlanejado = min;
  regPintarTempo();
  regTrilhaPintar(i);
  regTerminouPintar(i);
  try { if (regAtual) regDifPintar(regAtual); } catch (e) {}
  regMaisPintar();
  const nomes = rs.filter((r) => regRamosSel.has(r.id)).map((r) => r.nome);
  /* até 3 nomes; com mais, só a contagem (o título não vira um parágrafo) */
  $("regTitulo").textContent = i.nome + (nomes.length ? " › " + (nomes.length > 3 ? t("ed_reg_ramos_n", { n: nomes.length }) : nomes.join(", ")) : "");
}
/* A TRILHA dos ramos marcados (até 3): o que já foi feito (lei, questões, cartões, jurisprudência) e a sessão combinada sugerida
 * para o que falta, com o tempo do ramo repartido entre os passos. Só no estudo (na revisão não há trilha). */
/* ABRIR O MATERIAL DE UM PASSO da trilha (lei seca, questões, cartões, julgados) do tópico do item. Devolve o id do passo
 * quando abriu, ou "" quando o destino não existe. A janela de registro se fecha antes: aberta, ela deixaria o resto inerte. */
function edAbrirPasso(i, passo) {
  if (!i) return "";
  const alvo = {
    /* (19.182.0) pela porta única: sem lei ligada, as Leis do edital com o tópico em destaque */
    lei: () => (typeof lvAbrirLeiDoTopico === "function" ? lvAbrirLeiDoTopico(i.disciplina, i.nome, { editalId: i.edital, origem: "trilha" })
      : typeof leiAbrir === "function" ? leiAbrir(i.disciplina, i.nome) : null),
    questoes: () => (typeof qsUiResponderDireto === "function" ? qsUiResponderDireto(i.disciplina, i.nome) : null),
    cartoes: () => (typeof estcEstudarTopico === "function" ? estcEstudarTopico(i.disciplina, i.nome) : null),
    juris: () => (typeof jurAbrir === "function" ? jurAbrir(i.disciplina, i.nome) : null),
  }[passo];
  if (!alvo) return "";
  try { const dlg = $("dlgRegistro"); if (dlg && dlg.open) dlg.close(); } catch (e) {}
  try { alvo(); } catch (e) { return ""; }
  return passo;
}

function regTrilhaPintar(i) {
  const bl = $("regTrilha");
  if (!bl) return;
  bl.innerHTML = "";
  const rs = ((i && i.ramos) || []).filter((r) => regRamosSel.has(r.id)).slice(0, 3);
  bl.hidden = !rs.length || regTipo === "revisado";
  if (bl.hidden) return;
  const mat = edMaterialDosRamos(i);
  rs.forEach((r) => {
    const tr = edTrilhaDoRamoUI(i, r, mat);
    if (!tr.passos.some((p) => p.disponivel)) return;
    const lin = document.createElement("div");
    lin.className = "reg-trilha-lin";
    /* o balão guarda a trilha inteira (lei ✓ · questões ○ …); a linha diz só o que falta — ou que não falta nada */
    lin.title = t("ed_trilha_tit") + ": " + edTrilhaTexto(tr);
    const nm = document.createElement("b"); nm.textContent = r.nome;
    const st = document.createElement("span");
    st.textContent = " — " + (tr.faltam.length
      ? t("ed_dsc_ramo_falta", { x: tr.passos.filter((p) => tr.faltam.indexOf(p.id) >= 0).map((p) => t("ed_passo_" + p.id)).join(", ") })
      : t("ed_dsc_ramo_trilha_ok"));
    lin.append(nm, st);
    const usaveis = tr.passos.filter((p) => p.disponivel && !p.feito);
    if (usaveis.length) {
      const ab = document.createElement("div");
      ab.className = "reg-trilha-abrir";
      usaveis.forEach((p) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn-min reg-trilha-abrir-btn";
        b.textContent = t("ed_passo_abrir", { x: t("ed_passo_" + p.id) });
        b.title = t("ed_passo_abrir_tip");
        b.onclick = () => { b.abriu = edAbrirPasso(i, p.id); };
        ab.append(b);
      });
      lin.append(ab);
    }
    bl.append(lin);
  });
  if (!bl.children.length) bl.hidden = true;
}
/* "MAIS DETALHES": o resumo diz o que há lá dentro, para ninguém precisar abrir para descobrir */
function regMaisPintar() {
  const sm = $("regMaisResumo");
  if (!sm) return;
  const partes = [t("ed_reg_mais_onde"), t("ed_reg_mais_obs")];
  if (regEspelhoDests && regEspelhoDests.length) partes.push(t("ed_reg_mais_esp", { n: regEspelhoDests.length }));
  sm.textContent = t("ed_reg_detalhes", { x: partes.join(", ") });
}

function regRamosIniciar(i) {
  regRamosSel = new Set(regRamosPadrao(i));
  regTerminou = null;
  regRamosPintar(i, false);
}

function regPintarBotoes() {
  const b = $("btnRegEstudo");
  if (b) {
    b.textContent = t(regTipo === "revisado" ? "ed_reg_revisao" : "ed_reg_estudo");
    b.title = t(regTipo === "revisado" ? "ed_reg_revisao_ajuda"
                                       : "ed_reg_estudo_ajuda");
  }
  /* o seletor "Esta sessão foi: Estudo | Revisão" e o PORQUÊ da sugestão do app */
  const be = $("btnRegTipoEstudo"), br = $("btnRegTipoRevisao");
  if (be) be.setAttribute("aria-pressed", regTipo !== "revisado" ? "true" : "false");
  if (br) br.setAttribute("aria-pressed", regTipo === "revisado" ? "true" : "false");
  const pq = $("regTipoPorque");
  if (pq) pq.textContent = regTipoPorqueTexto(regTipoSugerido, regTipo);
  regRodapePintar();
}

/* =====================================================================
 * ESTUDO OU REVISÃO? — a sugestão do app, pela situação real
 *
 *  · nunca estudado → estudo;
 *  · já revisado → revisão (outra sessão é nova revisão);
 *  · estudado e a revisão VENCEU (REV_DIAS dias, ou sem data) → revisão;
 *  · estudado há MENOS de REV_DIAS dias (hoje, inclusive) → estudo: é continuação, não revisão.
 * A pessoa troca no seletor quando discordar; o texto do porquê diz de onde veio a sugestão.
 * ===================================================================== */
let regTipoSugerido = null;
function regTipoPadrao(x, intervalo) {
  const lim = intervalo || REV_DIAS;
  if (!x || !x.feito) return { tipo: "feito", motivo: "novo", dias: null };
  if (x.revisado) return { tipo: "revisado", motivo: "revisado", dias: null };
  let dias = typeof x.dias === "number" ? x.dias : null;
  if (dias === null && x.quando) {
    const d0 = new Date(String(x.quando).slice(0, 10) + "T00:00:00"), d1 = new Date(hojeISO() + "T00:00:00");
    if (!isNaN(d0) && !isNaN(d1)) dias = Math.max(0, Math.round((d1 - d0) / 86400000));
  }
  if (dias === null || dias >= lim) return { tipo: "revisado", motivo: "vencida", dias };
  return { tipo: "feito", motivo: "recente", dias, intervalo: lim };
}
function regTipoPorqueTexto(s, tipoAtual) {
  if (!s) return "";
  const txt = s.motivo === "novo" ? t("ed_reg_porque_novo")
    : s.motivo === "revisado" ? t("ed_reg_porque_revisado")
    : s.motivo === "vencida" ? (s.dias === null ? t("ed_reg_porque_vencida_sem") : t("ed_reg_porque_vencida", { n: s.dias }))
    : t("ed_reg_porque_recente", { q: s.dias === 0 ? t("ed_reg_hoje") : t("ed_reg_ha_dias", { n: s.dias }), r: Math.max(1, (s.intervalo || REV_DIAS) - s.dias) });
  return tipoAtual && tipoAtual !== s.tipo ? t("ed_reg_porque_trocou", { s: txt }) : txt;
}
/* trocar estudo ↔ revisão (o seletor chama; tocar no que já está escolhido não faz nada) */
function regTipoTrocar() {
  regTipo = regTipo === "revisado" ? "feito" : "revisado";
  /* TROCAR O TIPO TROCA A FORMA PADRÃO.
   * Quem troca está declarando "esta sessão foi da outra natureza". Manter "leitura" marcada num lançamento de
   * revisão — ou o contrário — mandaria o tempo para a conta errada. */
  regFormas = regTipo === "revisado" ? ["revisao"] : ["leitura"];
  regPintarFormas();
  regPintarQuestoes();
  regPintarBotoes();
  if (regAtual && regAtual.ramos) {
    regRamosIniciar(regAtual);
    if (regRamosSel.size) regTempoPlanejado = regRamosMinutos(regAtual);
  }
  regPintarTempo();
  /* estudo ↔ revisão muda o degrau da próxima revisão que o "Como foi?" anuncia */
  if (regAtual) regDifPintar(regAtual);
}
/* o que está sendo lançado nunca foi estudado? (os ramos marcados, quando há; senão o tópico) */
function regAlvoNuncaEstudado() {
  if (!regAtual) return false;
  /* (19.266.0) tópico com ramos: nunca estudado = tópico não estudado e nenhum ramo visto */
  if ((regAtual.ramos || []).length) return !regAtual.feito && !regAtual.ramos.some((r) => r.visto);
  return !regAtual.feito;
}

function abrirRegistro(i, opc) {
  /* enriquece AQUI, num lugar so: qualquer porta de entrada nova ganha
   * o mesmo tratamento sem precisar lembrar disto */
  const aberto = (typeof edAberto === "function") ? edAberto() : null;
  const deOutroEdital = i && i.edital && (!aberto
    || String(i.edital) !== String(aberto.id));
  /* NÃO ENRIQUECER COM O PLANO DE OUTRO EDITAL. O plano aqui é o do
   * edital ABERTO; para uma linha que veio de outro, ele descreveria um
   * tópico homônimo — mesma disciplina, mesmo nome, outro concurso — e
   * o registro sairia com o peso, os minutos e o estado do vizinho. */
  if (i && i.porque == null && !deOutroEdital) {
    const real = edItemDoPlano(i.disciplina, i.nome);
    if (real) i = Object.assign({}, real, {
      minutos: i.minutos != null ? i.minutos : real.minutos,
      feito: i.feito != null ? i.feito : real.feito,
      /* de qual edital veio a linha SOBREVIVE ao enriquecimento: é ele
       * que decide onde a marca vai ser gravada */
      edital: i.edital != null ? i.edital : real.edital,
    });
  }
  regAtual = i;
  /* (19.257.0) o que a tela sugeriu: é para ele que o «voltar ao sugerido» volta, e o diário diz quando houve troca */
  regOriginal = i;
  regDeOutroEdital = !!deOutroEdital;
  /* O TIPO (estudo × revisão) E A FORMA PADRÃO SEGUEM A SITUAÇÃO REAL — do ramo, quando aberto por um ramo. Era só
   * "já foi estudado?": a 2ª sessão no MESMO dia virava revisão, e o diário contava uma revisão que não houve. */
  const rEsc0 = opc && opc.ramo ? (i.ramos || []).find((x) => x.id === opc.ramo) : null;
  /* (19.266.0) a revisão é do TÓPICO: o tipo segue o tópico, mesmo aberto por um ramo */
  regTipoSugerido = regTipoPadrao(rEsc0 && !(i.ramos || []).length ? rEsc0 : i, edIntervaloRevisao(i.nRev || 0, edNivelDoFator(i.fator)));
  regTipo = regTipoSugerido.tipo;
  regRamosVerTodos = false;
  /* (19.255.0) cada janela começa com um tópico só; os somados da janela anterior não sobrevivem */
  regExtrasZerar();
  regFormas = regTipo === "revisado" ? ["revisao"] : ["leitura"];
  regHumor = "media";
  regDif = "";
  /* (19.347.0) o dia: hoje, a não ser que a janela tenha sido aberta para um dia que já passou (aí a pessoa escolhe) */
  regDia = opc && opc.passado ? "" : null;
  regDiaAberto = !!(opc && opc.passado);
  regDiaPintar();
  const minReg = i.minutosSessao || i.minutos;
  $("regTitulo").textContent = i.nome;
  $("regSub").textContent = regSubTexto(i);
  regTempoPlanejado = Math.max(0, Math.round(Number(minReg) || 0));
  regTempoDefinir(0, "");
  ["regQFeitas", "regQCertas", "regQPctCampo", "regOnde", "regObs"].forEach((id) => {
    if ($(id)) $(id).value = "";
  });
  regQSoPct = false;
  regQDoApp = null;
  if ($("regObs")) $("regObs").hidden = true;
  regPintarAtalhos();
  regPintarQuestoes();

  regPintarFormas();

  /* "Como rendeu" deixou de ser pergunta: o "Como foi?" (regDif) responde pelos dois e o diário deriva o humor dele */
  if ($("regMais")) { try { $("regMais").open = localStorage.getItem("eac_reg_mais") === "1"; } catch (e) { $("regMais").open = false; } }

  /* O BOTÃO DIZ O QUE VAI FAZER.
   * Um tópico já estudado que volta é revisão; um tópico novo é estudo.
   * O app sabe a diferença — e dizê-la no rótulo é o que transforma uma
   * decisão silenciosa numa informação. O segundo botão continua
   * existindo para quando a pessoa discordar (reler um tópico que ela
   * mal viu é estudo novo, não revisão), mas em cinza e à direita: é a
   * exceção, não a escolha de todo dia. */
  regDifPintar(i);

  /* aberto por um ramo especifico (painel da disciplina): o tipo e a marca seguem o estado DELE (já decidido acima) */
  const rEsc = rEsc0;
  if (rEsc) {
    regPintarFormas();
    regPintarQuestoes();
  }
  regPintarBotoes();
  regRamosIniciar(i);
  regPintarTempo();
  /* o espelho (vínculos) é pintado UMA vez ao abrir: repintar a cada ramo marcado apagaria a escolha dele */
  try { regEspelhoPintar(i); } catch (e) {}
  regMaisPintar();
  if (rEsc && regRamosElegivel(rEsc)) {
    regRamosSel = new Set([rEsc.id]);
    regRamosPintar(i, true);
  }
  /* o miolo rola sozinho (19.254.0): cada registro novo começa do topo, não de onde o anterior parou */
  if ($("regCorpo")) $("regCorpo").scrollTop = 0;
  regTrocaPintar();
  regRodapePintar();
  /* (19.265.0) "já domino": só para um tópico ainda não coberto por domínio declarado */
  if ($("btnRegDominio")) {
    const bd = $("btnRegDominio");
    bd.hidden = !!i.dominio;
    bd.textContent = t("ed_reg_dominio"); bd.title = t("ed_reg_dominio_tip");
    bd.onclick = () => edDomAbrir(regAtual);
  }
  abrirModal("dlgRegistro");
}
/* o subtítulo não pode dizer "revisão" quando a sugestão é continuar o estudo (estudado há menos de REV_DIAS dias) */
function regSubTexto(i) {
  return i.disciplina + " · " + (regTipoSugerido && regTipoSugerido.motivo === "recente"
    ? t("ed_reg_sub_recente", { q: regTipoSugerido.dias === 0 ? t("ed_reg_hoje") : t("ed_reg_ha_dias", { n: regTipoSugerido.dias }) })
    : edPorque(i, true));
}

/* Os campos de questão só existem quando "questões" está marcado. */
/* PERCENTUAL SOZINHO É UM DADO LEGÍTIMO.
 * "34 de 40" ninguém lembra depois de fechar o caderno; "uns 85%" todo
 * mundo lembra. Sem esta saída, o campo ficava vazio (perdendo o dado)
 * ou era chutado com números inventados — que depois entram nas contas
 * como se tivessem sido contados. O diário guarda o percentual e diz
 * que não houve contagem. */
let regQSoPct = false;
/* a contagem que regDeQuestoes trouxe do app (null = digitada à mão) */
let regQDoApp = null;

function regPintarQuestoes() {
  const bl = $("regQuestoesBloco");
  if (!bl) return;
  bl.hidden = regFormas.indexOf("questoes") < 0;
  /* (19.257.0) com mais de um tópico, as questões viram UMA LISTA (uma linha por tópico): o formulário do principal some
   * e a linha dele escreve nos mesmos campos. Assim ninguém digita o total no principal e as do somado de novo. */
  /* na lista, cada linha tem o seu "Como foi?" (a do principal escreve no mesmo regDif): o geral sai para não haver dois */
  if ($("regComoFoiBloco")) $("regComoFoiBloco").hidden = regQListaAtiva();
  if (regQListaAtiva()) {
    regQSoPct = false;
    if ($("regQContagem")) $("regQContagem").hidden = true;
    if ($("regQSoPctCx")) $("regQSoPctCx").hidden = true;
    if ($("btnRegQSoPct")) $("btnRegQSoPct").hidden = true;
    regQListaPintar();
    return;
  }
  if ($("regQLista")) { $("regQLista").hidden = true; $("regQLista").innerHTML = ""; }
  if ($("btnRegQSoPct")) $("btnRegQSoPct").hidden = false;
  const par = $("regQSoPctCx");
  const btn = $("btnRegQSoPct");
  /* dois blocos irmãos, cada um com o seu id: esconder pelo parentNode do
   * campo parecia mais curto, mas amarra o comportamento à forma do HTML
   * e não dá para o teste afirmar nada sobre ele. */
  if ($("regQContagem")) $("regQContagem").hidden = regQSoPct;
  if (par) par.hidden = !regQSoPct;
  if (btn) {
    btn.textContent = t(regQSoPct ? "ed_reg_conta_exata" : "ed_reg_so_pct");
    btn.title = t(regQSoPct ? "ed_reg_conta_ajuda" : "ed_reg_so_pct_ajuda");
  }
  regPintarPct();
}

/* o que vai para o diário: contagem, percentual puro, ou nada */
function regQuestoesDoFormulario() {
  if (regQSoPct) {
    const v = Number(($("regQPctCampo") || {}).value);
    if (!isFinite(v) || String(($("regQPctCampo") || {}).value).trim() === "") return null;
    const pct = Math.max(0, Math.min(100, Math.round(v)));
    return { pct, semContagem: true };
  }
  const qf = Number(($("regQFeitas") || {}).value) || 0;
  const qc = Math.min(qf, Number(($("regQCertas") || {}).value) || 0);
  if (!qf) return null;
  /* os mesmos números que a sessão do app trouxe: são as questões que já estão nas tentativas do banco */
  return regQDoApp && regQDoApp.feitas === qf && regQDoApp.certas === qc ? { feitas: qf, certas: qc, app: true } : { feitas: qf, certas: qc };
}

function regPintarPct() {
  if (regQSoPct) {
    const eco = $("regQPctEco");
    if (eco) {
      const v = Number(($("regQPctCampo") || {}).value);
      const vazio = String(($("regQPctCampo") || {}).value).trim() === "";
      const pct = vazio ? null : Math.max(0, Math.min(100, Math.round(v)));
      eco.textContent = pct == null ? "" : pct + "%";
      eco.className = "reg-q-pct" + (pct == null ? ""
        : (pct < 60 ? " baixo" : (pct < 80 ? " medio" : "")));
    }
    return;
  }
  const el = $("regQPct");
  if (!el) return;
  const f = Number(($("regQFeitas") || {}).value) || 0;
  const c = Number(($("regQCertas") || {}).value) || 0;
  if (!f) { el.textContent = ""; return; }
  /* acerto acima de 100% é erro de digitação, e mostrar 130% seria fingir
   * que o número faz sentido */
  const pct = Math.round((Math.min(c, f) / f) * 100);
  el.textContent = pct + "%";
  el.className = "reg-q-pct" + (pct < 60 ? " baixo" : (pct < 80 ? " medio" : ""));
}

/* Atalhos que SOMAM ao valor atual: quem estudou 45min costuma clicar
 * +30 e +15, não arrastar o cursor até o número exato. */
/* "= 1h10 · a agenda reservou 1h30 para esta sessão": o tempo do registro em horas e minutos, e o reservado na agenda */
let regTempoPlanejado = 0;
function regTempoPlanejadoTotal() {
  if (!regExtras.length || !regTempoPlanejado) return regTempoPlanejado;
  return regTempoPlanejado + regExtras.reduce((a, x) => a + regExtraMinPlano(x.item), 0);
}
/* (v18.58.0) DE ONDE VEIO O TEMPO. O relato: "registrei 1 hora de estudo mas contou como 3h40". Marcar ramos (ou "Todos",
 * ou trocar estudo/revisão) REESCREVIA o campo com a soma do tempo PLANEJADO dos ramos — por cima do que a pessoa tinha
 * digitado. Agora o campo nasce VAZIO (a pessoa diz quanto estudou); o planejado fica ao lado, a um toque ("usar o
 * planejado"); o que vem MEDIDO (sessão de questões, leitura) já vem preenchido; e nada reescreve o que a pessoa pôs.
 * A origem vai para o diário (x.mo): "voce" | "medido" | "plano". */
let regTempoOrigem = "";
function regTempoDefinir(m, origem) {
  const v = Math.max(0, Math.min(600, Math.round(Number(m) || 0)));
  if ($("regMinutos")) $("regMinutos").value = v ? String(v) : "";
  regTempoOrigem = v ? (origem || "voce") : "";
  regPintarTempo();
  return v;
}
function regTempoAtual() { return Math.max(0, Math.round(Number(($("regMinutos") || {}).value) || 0)); }
function regPintarTempo() {
  const el = $("regMinFmt");
  if (!el) return "";
  const m = regTempoAtual();
  let txt = m ? t("ed_reg_min_fmt", { h: horasTexto(m) }) + (regTempoOrigem === "medido" ? t("ed_reg_min_medido")
    : regTempoOrigem === "plano" ? t("ed_reg_min_do_plano") : "") : t("ed_reg_min_vazio");
  /* (19.255.0) com tópicos somados, o reservado é a soma do de todos */
  const plan = regTempoPlanejadoTotal();
  if (plan > 0 && regTempoOrigem !== "plano") {
    txt += plan === m ? t("ed_reg_min_plan_igual")
      : t("ed_reg_min_plan", { p: horasTexto(plan) });
  }
  el.textContent = txt;
  el.classList && el.classList.toggle("reg-tempo-falta", !m);
  /* o planejado num toque (quando difere do que está no campo) */
  const bu = $("btnRegUsarPlano");
  if (bu) {
    bu.hidden = !(plan > 0) || plan === m;
    bu.textContent = t("ed_reg_usar_plano", { p: horasTexto(plan || 0) });
  }
  regPartilhaPintar();
  regRodapePintar();
  return txt;
}

/* =====================================================================
 * (19.347.0) O DIA DO REGISTRO
 *
 * O registro gravava sempre a data de hoje: o estudo esquecido de segunda, anotado no domingo, contava no domingo, e a semana
 * continuava dizendo que segunda foi vazia. Agora o dia é uma escolha: hoje (o de sempre), ontem, ou outro dia, que abre os
 * dias desta semana e um campo de data. O futuro não entra. regDia: null = hoje; "" = ainda não escolhido; "AAAA-MM-DD".
 * ===================================================================== */
let regDia = null, regDiaAberto = false;
function regDiaMenos(n) {
  const d = new Date(hojeISO() + "T12:00:00"); d.setDate(d.getDate() - n);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function regDiaIso() { return regDia === null ? hojeISO() : regDia; }
/* "seg 21/12"; o ano só quando não é o de hoje */
function regDiaTexto(iso) {
  const p = String(iso).split("-");
  return DIAS_SEMANA[new Date(iso + "T12:00:00").getDay()] + " " + p[2] + "/" + p[1] + (p[0] === hojeISO().slice(0, 4) ? "" : "/" + p[0]);
}
function regDiaDefinir(iso) {
  const h = hojeISO(), v = String(iso || "");
  regDia = v === h ? null : /^20\d{2}-\d{2}-\d{2}$/.test(v) && v < h && !isNaN(new Date(v + "T12:00:00")) ? v : "";
  regDiaMarcar();
  return regDia;
}
/* acende o dia escolhido sem refazer os botões: o foco no campo de data não cai */
function regDiaMarcar() {
  const cx = $("regDiaSel"), v = regDiaIso();
  if (cx) Array.from(cx.children).forEach((b) => { if (b._dia) b.setAttribute("aria-pressed", b._dia === v ? "true" : "false"); });
  if ($("regDiaData")) $("regDiaData").value = regDia === null || (cx && Array.from(cx.children).some((b) => b._dia === v)) ? "" : regDia;
  const nt = $("regDiaNota");
  if (nt) { nt.textContent = regDia === null ? "" : regDia ? t("ed_reg_dia_eco", { d: regDiaTexto(regDia) }) : t("ed_reg_dia_falta"); nt.classList && nt.classList.toggle("reg-tempo-falta", regDia === ""); }
  regRodapePintar();
}
function regDiaPintar() {
  const cx = $("regDiaSel");
  if (!cx) return;
  cx.innerHTML = "";
  const bt = (rot, dia, fn) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "btn-min"; b.textContent = rot; b._dia = dia;
    b.onclick = fn || (() => regDiaDefinir(dia));
    cx.append(b);
    return b;
  };
  const hoje = hojeISO(), ontem = regDiaMenos(1);
  bt(t("ed_reg_dia_hoje"), hoje);
  bt(t("ed_reg_dia_ontem"), ontem);
  if (regDiaAberto) {
    const ini = edSemanaCalendario(hoje).ini;
    for (let k = 2; k < 7 && regDiaMenos(k) >= ini; k++) bt(regDiaTexto(regDiaMenos(k)), regDiaMenos(k));
  } else {
    const o = bt(t("ed_reg_dia_outro"), "", () => { regDiaAberto = true; regDiaPintar(); try { $("regDiaData").focus(); } catch (e) {} });
    o.id = "btnRegDiaOutro"; o.title = t("ed_reg_dia_outro_tip");
  }
  if ($("regDiaData")) { $("regDiaData").max = hoje; $("regDiaData").hidden = !regDiaAberto; }
  regDiaMarcar();
}
/* sem o dia escolhido não grava: o app não adivinha quando foi */
function regDiaFalta() {
  if (regDia !== "") return false;
  regDiaMarcar();
  try { toastMsg(t("ed_reg_dia_falta"), 4000); } catch (e) {}
  try { $("regDiaBox").scrollIntoView({ block: "center" }); } catch (e) {}
  return true;
}

/* (19.254.0) O RODAPÉ DIZ O QUE VAI SER GRAVADO, numa linha que acompanha cada toque: "Estudo · 45min · 3 ramos · Difícil".
 * Com o botão de salvar sempre à vista, é a conferência final sem precisar rolar a janela de volta. */
function regRodapeTexto() {
  const partes = [t(regTipo === "revisado" ? "ed_reg_tipo_revisao" : "ed_reg_tipo_estudo")];
  const m = regTempoAtual();
  partes.push(m ? horasTexto(m) : t("ed_reg_rod_sem_tempo"));
  if (regDia !== null) partes.push(regDia ? regDiaTexto(regDia) : t("ed_reg_rod_sem_dia"));
  if (regExtras.length) partes.push(t("ed_reg_rod_topicos", { n: regExtras.length + 1 }));
  const rs = (regAtual && regAtual.ramos) || [];
  if (rs.length) partes.push(t("ed_reg_ramos_n", { n: rs.filter((r) => regRamosSel.has(r.id)).length }));
  if (regDif) partes.push(t("ed_cf_" + regDif));
  return partes.join(" · ");
}
function regRodapePintar() {
  const el = $("regRodapeResumo");
  if (!el) return "";
  const txt = regAtual ? regRodapeTexto() : "";
  el.textContent = txt;
  el.classList && el.classList.toggle("reg-tempo-falta", !!regAtual && (!regTempoAtual() || regDia === "" || (regExtras.length > 0 && !regPartilha().ok)));
  return txt;
}

/* =====================================================================
 * (19.255.0) VÁRIOS TÓPICOS NUM REGISTRO
 *
 * O relato: uma sessão de estudo real raramente fica num tópico só — e a rodada de questões de um caderno com
 * vários assuntos era recusada (ou lançada só no tópico principal). Agora o registro soma outros tópicos do edital:
 *  · "Somar outro tópico do edital…" abre uma busca; as sugestões vêm primeiro da mesma disciplina, da agenda desta
 *    semana e do que foi estudado nos últimos 14 dias;
 *  · cada tópico somado é um cartão: estudo/revisão decidido pelo app pela situação dele (regTipoPadrao; um toque
 *    troca), os ramos que entram (os da agenda no estudo; os a revisar na revisão) a um toque, e ✕ para tirar;
 *  · o tempo é dito UMA vez e repartido pelo que a agenda reservou para cada um (ou pelas questões de cada um, quando
 *    todos vêm de uma rodada do app); "ajustar" abre um campo por tópico somado, e o principal fica com o resto;
 *  · "Como foi?" e "Como estudou" valem para todos; questões digitadas à mão ficam no principal (são dele);
 *  · no diário: uma linha por tópico (as contas por tópico continuam exatas), unidas pelo campo g; o desfazer
 *    desfaz o grupo inteiro.
 * ===================================================================== */
let regExtras = [];
let regPartilhaManual = false;
let regPlanoCache = null;
const REG_SOMAR_SUG = 8;

/* =====================================================================
 * (19.257.0) TROCAR O TÓPICO PRINCIPAL · QUESTÕES POR TÓPICO · "COMO FOI?" DE CADA UM
 *
 *  · «trocar» no cartão do tópico: a mesma busca do «somar». Troca SÓ o que depende do tópico (estudo/revisão, ramos,
 *    o reservado na agenda, o subtítulo, os outros editais); o tempo, as formas, as questões e as notas ficam.
 *    «↩ voltar ao sugerido» desfaz. Se o novo já estava somado, os dois trocam de lugar.
 *  · rodada de questões do app: as questões já estão no banco com o tópico de onde vieram — a troca não as leva junto.
 *    O tópico original entra como somado, com elas, e o app diz isso.
 *  · com mais de um tópico e "Questões" marcada, as questões viram uma lista: uma linha por tópico (feitas, certas, %),
 *    o total embaixo e o tempo repartido por elas. É o que impede contar em dobro.
 *  · na lista, cada tópico tem o seu "Como foi?": sugerido pelo acerto (abaixo de 60% difícil, de 80% fácil) e trocado
 *    num toque. Tocado = declarado; só sugerido = "sessao" (não pisa numa declaração que ainda vale).
 *  · o diário guarda a troca (tr = a chave que a tela sugeriu): é dado para a orientação honesta.
 * ===================================================================== */
let regOriginal = null;
let regDeOutroEdital = false;
let regBuscaModo = "somar", regBuscaCurta = false;
const REG_MAX_DISC = 3;
const REG_DIF_MIN_Q = 3;

function regQListaAtiva() { return regFormas.indexOf("questoes") >= 0 && regExtras.length > 0; }
/* o "Como foi?" que o acerto sugere (vazio com poucas questões: 1 de 2 não diz nada) */
function regDifSugerida(q) {
  if (!q || !(q.feitas >= REG_DIF_MIN_Q)) return "";
  const p = Math.round(Math.min(q.certas || 0, q.feitas) / q.feitas * 100);
  return p < 60 ? "alta" : p >= 80 ? "baixa" : "media";
}
/* põe uma contagem no formulário do principal (a de uma rodada do app volta a ser "do app") */
function regQFormDefinir(q) {
  regQSoPct = !!(q && q.semContagem);
  if ($("regQFeitas")) $("regQFeitas").value = q && q.feitas ? String(q.feitas) : "";
  if ($("regQCertas")) $("regQCertas").value = q && q.feitas ? String(Math.min(q.certas || 0, q.feitas)) : "";
  if ($("regQPctCampo")) $("regQPctCampo").value = q && q.semContagem && q.pct != null ? String(q.pct) : "";
  regQDoApp = q && q.app && q.feitas ? { feitas: q.feitas, certas: q.certas || 0 } : null;
}
function regQLerNum(v) { const n = Math.round(Number(v)); return isFinite(n) && n > 0 ? Math.min(999, n) : 0; }

/* a lista de questões por tópico. As linhas não são refeitas a cada tecla (o foco cairia): cada campo atualiza a sua
 * linha, o total e a repartição do tempo. */
function regQListaPintar() {
  const box = $("regQLista");
  if (!box) return;
  box.innerHTML = "";
  box.hidden = false;
  const aj = document.createElement("p");
  aj.className = "nota reg-ql-aj";
  aj.textContent = t("ed_reg_ql_aj");
  box.append(aj);
  const linhas = [{
    nome: regAtual ? regAtual.nome : "", disc: regAtual ? regAtual.disciplina : "",
    ler: () => regQuestoesDoFormulario(),
    gravar: (f, c) => {
      if ($("regQFeitas")) $("regQFeitas").value = f ? String(f) : "";
      if ($("regQCertas")) $("regQCertas").value = f ? String(c) : "";
      regPintarPct();
    },
    dif: () => regDif,
    difDefinir: (v) => { regDif = v; if (regAtual) regDifPintar(regAtual); },
  }].concat(regExtras.map((ex) => ({
    nome: ex.item.nome, disc: ex.item.disciplina,
    ler: () => ex.q,
    gravar: (f, c) => {
      ex.q = f ? (ex.qApp && ex.qApp.feitas === f && ex.qApp.certas === c ? { feitas: f, certas: c, app: true } : { feitas: f, certas: c }) : null;
    },
    dif: () => ex.dif,
    difDefinir: (v) => { ex.dif = v; },
  })));
  const total = document.createElement("p");
  total.className = "nota reg-ql-total";
  const pintarTotal = () => {
    let n = 0, c = 0, todos = true;
    linhas.forEach((l) => { const q = l.ler(); if (q && q.feitas) { n += q.feitas; c += Math.min(q.certas || 0, q.feitas); } else todos = false; });
    total.textContent = (n ? t("ed_reg_ql_total", { n, p: Math.round(c / n * 100) }) : t("ed_reg_ql_total_vazio"))
      + t(todos ? "ed_reg_ql_rateio" : "ed_reg_ql_rateio_falta");
  };
  linhas.forEach((l, k) => {
    const lin = document.createElement("div");
    lin.className = "reg-ql-lin";
    lin.setAttribute("data-k", String(k));
    const nm = document.createElement("span");
    nm.className = "reg-ql-nome";
    nm.textContent = l.nome;
    nm.title = l.disc + " › " + l.nome;
    const ds = document.createElement("span");
    ds.className = "nota reg-ql-disc";
    ds.textContent = l.disc;
    nm.append(ds);
    const q0 = l.ler() || {};
    const campo = (rot, val) => {
      const lb = document.createElement("label");
      lb.className = "reg-ql-campo";
      const sp = document.createElement("span");
      sp.textContent = t(rot);
      const inp = document.createElement("input");
      inp.type = "number"; inp.min = "0"; inp.max = "999"; inp.step = "1"; inp.placeholder = "0";
      inp.value = val ? String(val) : "";
      lb.append(sp, inp);
      return { lb, inp };
    };
    const cf = campo("ed_reg_ql_feitas", q0.feitas), cc = campo("ed_reg_ql_certas", q0.feitas ? Math.min(q0.certas || 0, q0.feitas) : 0);
    const pct = document.createElement("span");
    pct.className = "reg-q-pct reg-ql-pct";
    const difs = document.createElement("span");
    difs.className = "reg-ql-dif";
    difs.setAttribute("role", "group");
    difs.title = t("ed_reg_ql_dif_tip");
    const pintarLinha = () => {
      const q = l.ler();
      if (q && q.feitas) {
        const p = Math.round(Math.min(q.certas || 0, q.feitas) / q.feitas * 100);
        pct.textContent = p + "%";
        pct.className = "reg-q-pct reg-ql-pct" + (p < 60 ? " baixo" : p < 80 ? " medio" : "");
      } else { pct.textContent = ""; pct.className = "reg-q-pct reg-ql-pct"; }
      difs.innerHTML = "";
      const sug = regDifSugerida(q);
      (typeof DIF_NIVEIS !== "undefined" ? DIF_NIVEIS : []).forEach((nv) => {
        const b = document.createElement("button");
        b.type = "button";
        const escolhido = l.dif() === nv.id, sugerido = !l.dif() && sug === nv.id;
        b.className = "reg-ql-dif-btn dif-" + nv.id + (escolhido ? " ativa" : "") + (sugerido ? " reg-ql-sug" : "");
        b.setAttribute("aria-pressed", escolhido ? "true" : "false");
        b.textContent = t("ed_cf_" + nv.id);
        b.title = sugerido ? t("ed_reg_ql_dif_sug") : t("ed_cf_" + nv.id + "_tip");
        b.onclick = () => {
          l.difDefinir(l.dif() === nv.id ? "" : nv.id);
          try { reg("EDITAL-PROGRESSO", "registro: Como foi? por tópico", l.nome + " → " + (l.dif() || "(sem resposta)")); } catch (e) {}
          pintarLinha();
          regRodapePintar();
        };
        difs.append(b);
      });
    };
    const aoDigitar = () => {
      const f = regQLerNum(cf.inp.value);
      const c = Math.min(f, regQLerNum(cc.inp.value));
      l.gravar(f, c);
      pintarLinha();
      pintarTotal();
      regPintarTempo();
    };
    cf.inp.addEventListener("input", aoDigitar);
    cc.inp.addEventListener("input", aoDigitar);
    pintarLinha();
    lin.append(nm, cf.lb, cc.lb, pct, difs);
    box.append(lin);
  });
  pintarTotal();
  box.append(total);
}

/* o cartão do tópico: «trocar» (some no registro de outro edital) e, depois de uma troca, o que a tela sugeriu */
function regTrocaPintar() {
  const bt = $("btnRegTrocar");
  if (bt) bt.hidden = !regAtual || regDeOutroEdital;
  const box = $("regTrocaInfo");
  if (!box) return;
  const trocado = !!(regAtual && regOriginal && regChaveN(regAtual.chave) !== regChaveN(regOriginal.chave));
  box.hidden = !trocado;
  if (trocado && $("regTrocaTxt")) $("regTrocaTxt").textContent = t("ed_reg_trocar_txt", { n: regOriginal.nome });
}

/* TROCA O TÓPICO PRINCIPAL. opc.volta = o «voltar ao sugerido» (o principal de agora sai, em vez de virar somado). */
function regTrocarPrincipal(novo, opc) {
  opc = opc || {};
  if (!regAtual || !novo || !novo.chave) return false;
  if (regDeOutroEdital) { try { toastMsg(t("ed_reg_trocar_outro"), 4500); } catch (e) {} return false; }
  const k = regChaveN(novo.chave);
  if (k === regChaveN(regAtual.chave)) return false;
  const velho = regAtual;
  const qForm = regQuestoesDoFormulario();
  const qVelhoApp = qForm && qForm.app ? qForm : null;
  const ix = regExtras.findIndex((x) => regChaveN(x.item.chave) === k);
  const exNovo = ix >= 0 ? regExtras.splice(ix, 1)[0] : null;
  /* o principal de agora continua no registro quando as questões da rodada são dele, ou quando é uma troca de lugar */
  const manterVelho = !!qVelhoApp || (!!exNovo && !opc.volta);
  let it = exNovo ? exNovo.item : novo;
  if (it.porque == null) {
    const real = edItemDoPlano(it.disciplina, it.nome);
    if (real) it = Object.assign({}, real, { edital: it.edital != null ? it.edital : real.edital });
  }
  if (manterVelho) {
    regExtras.unshift({ item: Object.assign({}, velho), tipo: regTipo, sug: regTipoSugerido, sel: new Set(regRamosSel), min: null,
      q: qForm || null, qApp: qVelhoApp ? { feitas: qVelhoApp.feitas, certas: qVelhoApp.certas } : null, aberto: false, dif: regDif });
    regQFormDefinir(exNovo ? exNovo.q : null);
    regDif = exNovo ? exNovo.dif || "" : "";
  } else if (exNovo) {
    /* o «voltar ao sugerido» com o original somado: as questões e o "Como foi?" dele voltam para o principal */
    regQFormDefinir(exNovo.q);
    regDif = exNovo.dif || regDif;
  }
  /* sem nenhum dos dois casos, é correção ("estudei Y, não X"): o que foi digitado continua — agora é de Y */
  regAtual = it;
  regTipoSugerido = regTipoPadrao(it, edIntervaloRevisao(0, edNivelDoFator(it.fator)));
  regTipo = exNovo ? exNovo.tipo : regTipoSugerido.tipo;
  /* a forma de base acompanha o tipo; as outras (questões, lei seca…) ficam como estão */
  if (regFormas.some((x) => x === "leitura" || x === "revisao")) {
    regFormas = [regTipo === "revisado" ? "revisao" : "leitura"].concat(regFormas.filter((x) => x !== "leitura" && x !== "revisao"));
  }
  regRamosVerTodos = false;
  regTempoPlanejado = Math.max(0, Math.round(Number(it.minutosSessao || it.minutos) || 0));
  $("regTitulo").textContent = it.nome;
  $("regSub").textContent = regSubTexto(it);
  regPintarFormas();
  regPintarBotoes();
  regRamosIniciar(it);
  if (exNovo && (it.ramos || []).length && exNovo.sel && exNovo.sel.size) { regRamosSel = new Set(exNovo.sel); regRamosPintar(it, true); }
  try { regEspelhoPintar(it); } catch (e) {}
  regMaisPintar();
  regDifPintar(it);
  regExtrasPintar();
  regPintarTempo();
  regTrocaPintar();
  try {
    reg("EDITAL-PROGRESSO", opc.volta ? "registro: de volta ao tópico sugerido" : "registro: tópico principal trocado",
      velho.disciplina + " › " + velho.nome + " → " + it.disciplina + " › " + it.nome
      + (manterVelho ? " · o anterior ficou somado" + (qVelhoApp ? " com as " + qVelhoApp.feitas + " questões da rodada" : "") : ""));
  } catch (e) {}
  try {
    toastMsg(opc.volta ? t("ed_reg_trocar_volta_ok", { n: it.nome })
      : qVelhoApp ? t("ed_reg_trocar_ok_q", { n: it.nome, q: qVelhoApp.feitas, o: velho.nome })
      : t("ed_reg_trocar_ok", { n: it.nome }), qVelhoApp ? 6000 : 2500);
  } catch (e) {}
  return true;
}
function regChaveN(c) { return typeof matChaveNormal === "function" ? matChaveNormal(String(c || "")) : String(c || "").toLowerCase(); }
function regNormTxt(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
/* os tópicos do plano do edital aberto (uma conta por janela: o plano não muda enquanto ela está aberta) */
function regPlanoItens() {
  if (regPlanoCache) return regPlanoCache;
  try {
    const r = lerEdital($("editalTexto").value);
    const plano = montarPlano(r, { horas: Number($("edHoras").value) || r.cfg.horas, prova: $("edProva").value, feitos: edProgresso });
    regPlanoCache = ((plano && plano.itens) || []).filter((x) => x && x.chave && String(x.chave).indexOf("›#") < 0);
  } catch (e) { regPlanoCache = []; }
  return regPlanoCache;
}
function regSomarSugestoes(q, lim, modo) {
  const base = regAtual;
  const trocar = modo === "trocar";
  /* no "trocar", os somados também servem (viram o principal e trocam de lugar com ele) */
  const ja = new Set([regChaveN(base && base.chave)].concat(trocar ? [] : regExtras.map((x) => regChaveN(x.item.chave))));
  /* (19.257.0) no "somar", com 3 disciplinas no registro só entram tópicos delas */
  const ds = regDiscsDoRegistro();
  const cheio = !trocar && ds.size >= REG_MAX_DISC;
  const corte = Date.now() - 14 * 86400000;
  const recentes = new Set();
  (typeof edDiario !== "undefined" ? edDiario : []).forEach((x) => { if (x && x.c && new Date(String(x.d) + "T00:00:00") >= corte) recentes.add(regChaveN(x.c)); });
  const termos = regNormTxt(q).split(/\s+/).filter(Boolean);
  const out = [];
  regPlanoItens().forEach((it, ordem) => {
    const k = regChaveN(it.chave);
    if (ja.has(k)) return;
    if (cheio && !ds.has(regNormTxt(it.disciplina))) return;
    const txt = regNormTxt(it.disciplina + " " + it.nome);
    if (termos.length && !termos.every((w) => txt.indexOf(w) >= 0)) return;
    const pts = (base && it.disciplina === base.disciplina ? 4 : 0) + (it.semana === 1 ? 3 : 0) + (recentes.has(k) ? 2 : 0);
    out.push({ it, pts, ordem });
  });
  out.sort((a, b) => b.pts - a.pts || a.ordem - b.ordem);
  return out.slice(0, lim || REG_SOMAR_SUG).map((x) => x.it);
}
/* os ramos que entram por padrão num tópico somado: estudo = os ainda não vistos que a agenda propôs (sem proposta, o
 * primeiro não visto); revisão = nenhum (19.266.0: a revisão é do tópico inteiro). A mesma regra do tópico principal. */
function regExtraElegivel(r, tipo) { return tipo !== "revisado" && !!r && !r.visto && !r.pulado; }
function regExtraRamosPadrao(it, tipo) {
  const rs = (it && it.ramos) || [];
  const eleg = rs.filter((r) => regExtraElegivel(r, tipo));
  if (tipo === "revisado") return new Set(eleg.map((r) => r.id));
  const daAgenda = eleg.filter((r) => (it.sessao || []).indexOf(r.id) >= 0);
  return new Set((daAgenda.length ? daAgenda : eleg.slice(0, 1)).map((r) => r.id));
}
function regExtraMinPlano(it) { return Math.max(5, Math.round(Number(it && (it.minutosSessao || it.minutos)) || 30)); }
/* as disciplinas que já estão no registro (principal + somados), sem acento e em minúsculas */
function regDiscsDoRegistro() {
  return new Set([regAtual && regAtual.disciplina].concat(regExtras.map((x) => x.item.disciplina)).filter(Boolean).map(regNormTxt));
}
/* soma um tópico ao registro aberto. opc.q = a contagem de questões dele (vinda de uma rodada do app). */
function regSomarTopico(it, opc) {
  if (!regAtual || !it || !it.chave) return null;
  const k = regChaveN(it.chave);
  if (k === regChaveN(regAtual.chave) || regExtras.some((x) => regChaveN(x.item.chave) === k)) return null;
  /* (19.257.0) ATÉ 3 DISCIPLINAS POR REGISTRO quando é você que soma: mais do que isso a janela vira formulário de novo,
   * e o "Como foi?" de cada uma perde sentido. A rodada do app (opc.q) não tem limite: as questões já foram feitas. */
  if (!(opc && (opc.q || opc.semLimite))) {
    const ds = regDiscsDoRegistro();
    if (!ds.has(regNormTxt(it.disciplina)) && ds.size >= REG_MAX_DISC) {
      try { reg("EDITAL-PROGRESSO", "registro: tópico não somado (limite de disciplinas)", it.disciplina + " › " + it.nome + " · já há " + ds.size); } catch (e) {}
      try { toastMsg(t("ed_reg_somar_limite", { n: REG_MAX_DISC }), 4500); } catch (e) {}
      return null;
    }
  }
  let sug = null;
  try { sug = regTipoPadrao(it, edIntervaloRevisao(0, edNivelDoFator(it.fator))); } catch (e) { sug = regTipoPadrao(it); }
  const ex = { item: Object.assign({}, it), tipo: sug.tipo, sug, sel: regExtraRamosPadrao(it, sug.tipo), min: null,
    q: (opc && opc.q) || null, aberto: false,
    /* (19.257.0) a contagem que veio da rodada do app (para saber se ainda é a dela depois de editada) e o "Como foi?" dele */
    qApp: opc && opc.q && opc.q.app ? { feitas: opc.q.feitas, certas: opc.q.certas } : null, dif: "" };
  regExtras.push(ex);
  try { reg("EDITAL-PROGRESSO", "registro: tópico somado", it.disciplina + " › " + it.nome + " · " + sug.tipo + (ex.q ? " · " + ex.q.certas + "/" + ex.q.feitas + " questões" : "")); } catch (e) {}
  regExtrasPintar();
  regPintarTempo();
  return ex;
}
function regExtraTirar(ex) {
  const k = regExtras.indexOf(ex);
  if (k < 0) return;
  regExtras.splice(k, 1);
  try { reg("EDITAL-PROGRESSO", "registro: tópico tirado", ex.item.nome); } catch (e) {}
  if (!regExtras.length) regPartilhaManual = false;
  regExtrasPintar();
  regPintarTempo();
}
/* COMO O TEMPO SE REPARTE. Total = o campo. Pesos: as questões de cada um quando TODOS vêm de uma rodada do app; senão o
 * que a agenda reservou para cada um. No "ajustar", os tópicos somados ficam com o que a pessoa digitou e o principal com
 * o resto. ok = todo tópico com pelo menos 1 minuto. */
function regPartilha() {
  const T = regTempoAtual();
  if (!regExtras.length) return { main: T, extras: [], ok: T > 0, manual: false };
  /* (19.257.0) pelas questões de cada um também quando foram DIGITADAS (não só as de uma rodada do app): "2h em 30 + 10
   * questões" vira 1h30 + 30min. Só quando a sessão teve questões e TODOS os tópicos têm a sua contagem. */
  const qMain = regFormas.indexOf("questoes") >= 0 ? regQuestoesDoFormulario() : null;
  const porQ = !!(qMain && qMain.feitas) && regExtras.every((x) => x.q && x.q.feitas);
  const wMain = porQ ? qMain.feitas : (regTempoPlanejado || regExtraMinPlano(regAtual));
  const ws = regExtras.map((x) => (porQ ? x.q.feitas : regExtraMinPlano(x.item)));
  const soma = wMain + ws.reduce((a, b) => a + b, 0) || 1;
  const prop = ws.map((w) => Math.round(T * w / soma));
  const extras = regExtras.map((x, k) => (regPartilhaManual && x.min != null ? Math.max(0, Math.round(x.min)) : prop[k]));
  const main = T - extras.reduce((a, b) => a + b, 0);
  return { main, extras, ok: T > 0 && main >= 1 && extras.every((m) => m >= 1), manual: regPartilhaManual, porQ };
}
function regExtraSubTexto(ex, m) {
  const rs = (ex.item.ramos || []);
  const partes = [ex.item.disciplina];
  if (rs.length) partes.push(ex.sel.size ? t("ed_reg_extra_ramos", { n: ex.sel.size, m: rs.length }) : t("ed_reg_extra_sem_ramo"));
  if (m) partes.push("≈ " + horasTexto(m));
  if (ex.q) partes.push(t("ed_reg_extra_q", { c: ex.q.certas, n: ex.q.feitas }));
  return partes.join(" · ");
}
function regExtrasPintar() {
  const box = $("regExtras");
  if (!box) return;
  box.innerHTML = "";
  box.hidden = !regExtras.length;
  const p = regPartilha();
  regExtras.forEach((ex, k) => {
    const card = document.createElement("div");
    card.className = "reg-extra";
    card.setAttribute("data-chave", ex.item.chave);
    const cab = document.createElement("div");
    cab.className = "reg-extra-cab";
    const nm = document.createElement("b");
    nm.className = "reg-extra-nome";
    nm.textContent = ex.item.nome;
    const tg = document.createElement("button");
    tg.type = "button";
    tg.className = "reg-extra-tipo" + (ex.tipo === "revisado" ? " reg-extra-tipo-rev" : "");
    tg.textContent = t(ex.tipo === "revisado" ? "ed_reg_tipo_revisao" : "ed_reg_tipo_estudo");
    tg.title = regTipoPorqueTexto(ex.sug, ex.tipo) + " " + t("ed_reg_extra_tipo_tip");
    tg.onclick = () => {
      ex.tipo = ex.tipo === "revisado" ? "feito" : "revisado";
      ex.sel = regExtraRamosPadrao(ex.item, ex.tipo);
      try { reg("EDITAL-PROGRESSO", "registro: tópico somado trocou de tipo", ex.item.nome + " → " + ex.tipo); } catch (e) {}
      regExtrasPintar();
      regPintarTempo();
    };
    const tr = document.createElement("button");
    tr.type = "button";
    tr.className = "reg-extra-tirar";
    tr.textContent = "✕";
    tr.setAttribute("aria-label", t("ed_reg_extra_tirar", { n: ex.item.nome }));
    tr.title = t("ed_reg_extra_tirar", { n: ex.item.nome });
    tr.onclick = () => regExtraTirar(ex);
    cab.append(nm, tg, tr);
    const sub = document.createElement("div");
    sub.className = "nota reg-extra-sub";
    sub.textContent = regExtraSubTexto(ex, p.extras[k]);
    ex._sub = sub;
    card.append(cab, sub);
    /* no "ajustar": um campo de minutos por tópico somado */
    if (regPartilhaManual) {
      const lin = document.createElement("label");
      lin.className = "reg-extra-min";
      const rot = document.createElement("span");
      rot.textContent = t("ed_reg_extra_min");
      const inp = document.createElement("input");
      inp.type = "number"; inp.min = "1"; inp.max = "600"; inp.step = "5";
      inp.value = String(ex.min != null ? ex.min : p.extras[k] || "");
      inp.addEventListener("input", () => {
        const v = Number(inp.value);
        ex.min = String(inp.value).trim() === "" || !isFinite(v) ? 0 : Math.max(0, Math.round(v));
        regPintarTempo();
      });
      lin.append(rot, inp);
      card.append(lin);
    }
    /* os ramos, a um toque: só os que cabem no tipo escolhido */
    const eleg = (ex.item.ramos || []).filter((r) => regExtraElegivel(r, ex.tipo));
    if (eleg.length) {
      const ab = document.createElement("button");
      ab.type = "button";
      ab.className = "btn-link reg-extra-ramos-abrir";
      ab.textContent = t(ex.aberto ? "ed_reg_extra_ramos_fechar" : "ed_reg_extra_ramos_abrir");
      ab.setAttribute("aria-expanded", ex.aberto ? "true" : "false");
      ab.onclick = () => { ex.aberto = !ex.aberto; regExtrasPintar(); };
      card.append(ab);
      if (ex.aberto) {
        const fila = document.createElement("div");
        fila.className = "reg-extra-ramos";
        eleg.forEach((r) => {
          const lin = document.createElement("label");
          const marcado = ex.sel.has(r.id);
          lin.className = "reg-ramo-lin" + (marcado ? " marcado" : "");
          const ck = document.createElement("input");
          ck.type = "checkbox"; ck.checked = marcado;
          ck.onchange = () => { if (ck.checked) ex.sel.add(r.id); else ex.sel.delete(r.id); regExtrasPintar(); regPintarTempo(); };
          const n2 = document.createElement("span");
          n2.className = "reg-ramo-nome";
          n2.textContent = r.nome;
          lin.append(ck, n2);
          fila.append(lin);
        });
        card.append(fila);
      }
    } else if ((ex.item.ramos || []).length) {
      const av = document.createElement("div");
      av.className = "nota reg-extra-aviso";
      av.textContent = t(ex.tipo === "revisado" ? "ed_reg_extra_nada_rev" : "ed_reg_extra_nada_est");
      card.append(av);
    }
    box.append(card);
  });
  /* a lista de questões acompanha os tópicos (somar, tirar, trocar) */
  regPintarQuestoes();
}
/* a linha "como o tempo se reparte" (e o "ajustar") — repintada a cada mudança de tempo, sem refazer os cartões (o foco
 * no campo de minutos de um cartão não pode cair enquanto se digita) */
function regPartilhaPintar() {
  const el = $("regPartilha");
  if (!el) return;
  el.innerHTML = "";
  el.hidden = !regExtras.length;
  if (!regExtras.length) return;
  const p = regPartilha();
  regExtras.forEach((ex, k) => { if (ex._sub) ex._sub.textContent = regExtraSubTexto(ex, p.extras[k]); });
  const tx = document.createElement("span");
  tx.className = "nota reg-partilha-txt";
  const curto = (s) => (String(s).length > 28 ? String(s).slice(0, 26) + "…" : String(s));
  if (!regTempoAtual()) tx.textContent = t("ed_reg_partilha_sem_tempo", { n: regExtras.length + 1 });
  else if (p.manual) tx.textContent = t(p.main >= 1 ? "ed_reg_partilha_resto" : "ed_reg_partilha_falta", { t: curto(regAtual ? regAtual.nome : ""), m: horasTexto(Math.max(0, p.main)) });
  else {
    const lista = [curto(regAtual ? regAtual.nome : "") + " " + horasTexto(p.main)].concat(regExtras.map((x, k) => curto(x.item.nome) + " " + horasTexto(p.extras[k])));
    tx.textContent = t(p.porQ ? "ed_reg_partilha_q" : "ed_reg_partilha", { l: lista.join(" + ") });
  }
  if (regTempoAtual() && !p.ok) tx.className += " reg-tempo-falta";
  const aj = document.createElement("button");
  aj.type = "button";
  aj.className = "btn-link reg-partilha-ajustar";
  aj.textContent = t(regPartilhaManual ? "ed_reg_partilha_auto" : "ed_reg_partilha_ajustar");
  aj.onclick = () => {
    const p0 = regPartilha();
    regPartilhaManual = !regPartilhaManual;
    regExtras.forEach((x, k) => { x.min = regPartilhaManual ? p0.extras[k] : null; });
    try { reg("EDITAL-PROGRESSO", "registro: repartição do tempo " + (regPartilhaManual ? "ajustada à mão" : "de volta à automática"), String(regExtras.length + 1) + " tópicos"); } catch (e) {}
    regExtrasPintar();
    regPintarTempo();
  };
  el.append(tx, aj);
}
function regSomarPintarSug() {
  const cx = $("regSomarSug");
  if (!cx) return;
  cx.innerHTML = "";
  const trocar = regBuscaModo === "trocar";
  const q = ($("regSomarCampo") || {}).value || "";
  /* aberta junto com a janela: três sugestões, para o dia e o tempo não saírem da tela; digitando, vêm todas */
  const lista = regSomarSugestoes(q, regBuscaCurta && !q ? 3 : 0, regBuscaModo);
  const ds = regDiscsDoRegistro();
  if (!trocar && ds.size >= REG_MAX_DISC) {
    const nt = document.createElement("div");
    nt.className = "nota reg-somar-limite";
    const nomes = [regAtual && regAtual.disciplina].concat(regExtras.map((x) => x.item.disciplina)).filter((d, k, a) => d && a.indexOf(d) === k);
    nt.textContent = t("ed_reg_somar_limite_nota", { n: REG_MAX_DISC, l: nomes.join(", ") });
    cx.append(nt);
  }
  if (!lista.length) {
    const v = document.createElement("div");
    v.className = "nota";
    v.textContent = t("ed_reg_somar_nada");
    cx.append(v);
    return;
  }
  lista.forEach((it) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "reg-somar-item";
    b.setAttribute("role", "option");
    const n = document.createElement("span");
    n.className = "reg-somar-nome";
    n.textContent = it.nome;
    const d = document.createElement("span");
    d.className = "nota reg-somar-disc";
    d.textContent = it.disciplina + (it.semana === 1 ? " · " + t("ed_reg_somar_agenda") : "");
    b.append(n, d);
    b.onclick = () => {
      if ($("regSomarCampo")) $("regSomarCampo").value = "";
      regSomarFechar();
      if (trocar) { regTrocarPrincipal(it); return; }
      if (regSomarTopico(it)) { try { toastMsg(t("ed_reg_somar_ok", { n: it.nome }), 2500); } catch (e) {} }
    };
    cx.append(b);
  });
}
/* modo "somar" (o botão de baixo) ou "trocar" (o «trocar» do cartão do tópico): a mesma busca, para os dois */
function regSomarAbrir(modo, semFoco) {
  const bx = $("regSomarBusca");
  if (!bx) return;
  regBuscaModo = modo === "trocar" ? "trocar" : "somar";
  regBuscaCurta = !!semFoco;
  bx.hidden = false;
  if ($("btnRegSomar")) $("btnRegSomar").hidden = true;
  if ($("btnRegTrocar")) $("btnRegTrocar").setAttribute("aria-expanded", regBuscaModo === "trocar" ? "true" : "false");
  if ($("regSomarCampo")) {
    $("regSomarCampo").placeholder = t(regBuscaModo === "trocar" ? "ed_reg_trocar_ph" : "ed_reg_somar_ph");
    /* aberta junto com a janela, sem o foco: no celular o teclado taparia o resto */
    if (!semFoco) try { $("regSomarCampo").focus(); } catch (e) {}
  }
  regSomarPintarSug();
}
function regSomarFechar() {
  if ($("regSomarBusca")) $("regSomarBusca").hidden = true;
  if ($("btnRegSomar")) $("btnRegSomar").hidden = false;
  if ($("btnRegTrocar")) $("btnRegTrocar").setAttribute("aria-expanded", "false");
  regBuscaModo = "somar";
}
function regExtrasZerar() {
  regExtras = [];
  regPartilhaManual = false;
  regPlanoCache = null;
  if ($("regSomarCampo")) $("regSomarCampo").value = "";
  regSomarFechar();
  regExtrasPintar();
  regPartilhaPintar();
}

function regPintarAtalhos() {
  const cx = $("regAtalhos");
  if (!cx) return;
  cx.innerHTML = "";
  [15, 30, 45, 60].forEach((n) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "reg-atalho";
    b.textContent = "+" + n + "m";
    b.title = t("ed_reg_atalho_ajuda", { n });
    b.onclick = () => {
      regTempoDefinir(Math.min(600, regTempoAtual() + n), "voce");
    };
    cx.append(b);
  });
  const zerar = document.createElement("button");
  zerar.type = "button";
  zerar.className = "reg-atalho";
  zerar.textContent = t("ed_reg_zerar");
  zerar.title = t("ed_reg_zerar_ajuda");
  zerar.onclick = () => regTempoDefinir(0, "");
  cx.append(zerar);
}

/* ---- espelhar o registro em outro edital (vínculos): a pessoa marca, o app pergunta, o desfazer devolve ---- */
let regEspelhoDests = [];
const regEspelhoSel = new Set();
function regEspelhoChave(d) { return d.editalId + "|" + d.chave; }
function regEspelhoPintar(i) {
  const box = $("regEspelho"), cx = $("regEspelhoLista");
  regEspelhoSel.clear();
  regEspelhoDests = [];
  if (!box || !cx) return;
  cx.innerHTML = "";
  box.hidden = true;
  if (!i || typeof vkEspelhosDe !== "function") return;
  const origem = i.edital || ((typeof edAberto === "function" && edAberto()) ? edAberto().id : "");
  let dests = [];
  try { dests = vkEspelhosDe(i.disciplina, i.nome, origem, typeof editais !== "undefined" ? editais : []); } catch (e) { dests = []; }
  regEspelhoDests = dests;
  if (!dests.length) return;
  box.hidden = false;
  dests.forEach((d) => {
    const lin = document.createElement("label");
    lin.className = "reg-espelho-lin";
    const ck = document.createElement("input");
    ck.type = "checkbox";
    ck.onchange = () => { if (ck.checked) regEspelhoSel.add(regEspelhoChave(d)); else regEspelhoSel.delete(regEspelhoChave(d)); };
    const tx = document.createElement("span");
    tx.textContent = " " + t("ed_esp_lin", { e: d.editalNome || "—", t: d.disciplina + " › " + d.topico })
      + (d.estadoAtual ? " · " + t("ed_esp_ja", { s: t(d.estadoAtual === "revisado" ? "ed_ramo_revisado" : "ed_topico_estudado") }) : "");
    lin.append(ck, tx);
    cx.append(lin);
  });
}
function edEspelhoRestaurar(y) {
  const E = (typeof editais !== "undefined" ? editais : []).find((e) => String(e.id) === String(y.edE));
  if (!E) return false;
  const aberto = typeof edAberto === "function" && edAberto() && String(edAberto().id) === String(E.id);
  const prog = aberto ? edProgresso : (E.progresso = E.progresso || {});
  edEspelhoDesfazerMarcas(prog, y.esm);
  if (aberto) edSalvar(); else { E.tocado = new Date().toISOString(); if (typeof edSalvarLista === "function") edSalvarLista(); }
  return true;
}
/* desfaz o que um registro do diário espelhou: se x é o registro de ORIGEM, todos os espelhos dele (e as linhas deles no diário);
 * se x é um espelho, só ele. Devolve quantos desfez. */
function edEspelhosDesfazer(x) {
  if (!x) return 0;
  if (x.esp) { edEspelhoRestaurar(x); return 1; }
  if (!x.eid) return 0;
  let n = 0;
  for (let k = edDiario.length - 1; k >= 0; k--) {
    const y = edDiario[k];
    if (y && y.espDe === x.eid) { edEspelhoRestaurar(y); edDiario.splice(k, 1); n++; }
  }
  return n;
}
/* grava as marcas nos editais escolhidos, DEPOIS de edMarcar (que já anotou o registro de origem no diário). As linhas de
 * espelho entram no diário logo ANTES da de origem (o "último registro do tópico" continua sendo o de origem) com minutos 0
 * — o tempo não conta duas vezes — e sem elas o diário "completaria" o tópico do outro edital com minutos inventados. */
function edEspelharRegistro(item, estado, dests, idsRamos) {
  if (!estado || !dests || !dests.length) return [];
  let idx = -1;
  /* a linha que acabou de ser gravada: num dia que já passou, pode haver outra do tópico depois dela */
  if (edUltimaLinha && edUltimaLinha.c === item.chave && edUltimaLinha.a === estado) idx = edDiario.indexOf(edUltimaLinha);
  for (let k = edDiario.length - 1; k >= 0 && idx < 0; k--) { if (edDiario[k] && edDiario[k].c === item.chave && edDiario[k].a === estado) idx = k; }
  if (idx < 0) return [];
  const src = edDiario[idx];
  const hoje = src.d;
  const origem = item.edital || ((typeof edAberto === "function" && edAberto()) ? edAberto().id : "") || "-";
  const feitos = [];
  dests.forEach((d) => {
    const E = (typeof editais !== "undefined" ? editais : []).find((e) => String(e.id) === String(d.editalId));
    if (!E) return;
    const aberto = typeof edAberto === "function" && edAberto() && String(edAberto().id) === String(E.id);
    const prog = aberto ? edProgresso : (E.progresso = E.progresso || {});
    const mud = edEspelharMarcas(prog, d, estado, idsRamos || [], hoje, origem);
    if (mud.length) feitos.push({ E, aberto, d, mud });
  });
  if (!feitos.length) return [];
  src.eid = "e" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  feitos.forEach((f) => {
    edDiario.splice(idx, 0, { d: hoje, c: f.d.chave, n: f.d.topico, disc: f.d.disciplina, p: 0, m: 0, f: null, a: estado,
      esp: origem, espDe: src.eid, edE: f.E.id, esm: f.mud, cc: f.E.nome || "" });
    idx++;
    if (f.aberto) edSalvar(); else { f.E.tocado = new Date().toISOString(); }
  });
  if (feitos.some((f) => !f.aberto) && typeof edSalvarLista === "function") edSalvarLista();
  salvarDiario();
  try { reg("EDITAL-PROGRESSO", "espelho: " + estado + " · " + item.nome, feitos.map((f) => f.E.nome + " › " + f.d.topico).join("; ")); } catch (e) {}
  return feitos;
}

function confirmarRegistro(estado) {
  if (!regAtual) return;
  if (estado && regDiaFalta()) return;
  const item = regAtual, dia = regDiaIso();
  /* (19.255.0) os tópicos somados e a repartição do tempo, lidos ANTES de a janela fechar */
  const extras = estado ? regExtras.slice() : [];
  const part = regPartilha();
  if (extras.length && !part.ok) {
    regPintarTempo();
    try { toastMsg(t("ed_reg_partilha_corrigir"), 4500); } catch (e) {}
    try { reg("EDITAL-PROGRESSO", "registro conjunto recusado: repartição sem tempo para algum tópico", "principal " + part.main + " · somados " + part.extras.join("/")); } catch (e) {}
    return;
  }
  const espSel = estado ? regEspelhoDests.filter((d) => regEspelhoSel.has(regEspelhoChave(d))) : [];
  /* (19.257.0) a troca de tópico e a lista de questões por tópico, lidas ANTES de a janela fechar */
  const original = regOriginal;
  const trocado = !!(original && regChaveN(original.chave) !== regChaveN(item.chave));
  const lista = regQListaAtiva();
  /* tópico com ramos: a escolha vai junto (e sem nenhum ramo marcado não há o que registrar) */
  if (item.ramos && item.ramos.length && estado) {
    const eleg = item.ramos.filter(regRamosElegivel);
    const escolha = eleg.filter((r) => regRamosSel.has(r.id)).map((r) => r.id);
    /* (19.266.0) marcar ramo é opcional (a lista é de checagem); a resposta de "Terminou o tópico?" vai junto */
    item.terminou = estado === "feito" ? (item.feito ? true : regTerminouValor(item)) : undefined;
    item.ramosEscolhidos = escolha;
  }
  const depois = regDepois;
  regDepois = null;
  $("dlgRegistro").close();
  regAtual = null;
  regOriginal = null;
  /* A ORDEM IMPORTA: edMarcar redesenha a agenda, e a linha que eu queria
   * animar deixa de existir. Na primeira versão a animação nunca aparecia —
   * medi: zero linhas recebiam a classe. Agora a linha é marcada primeiro,
   * o dado é salvo em seguida (sem redesenhar), e o redesenho fica para o
   * fim da animação. Salvar nunca depende do efeito. */
  const linhas = edMarcarLinhasSaindo(item, estado);
  const qDados = regQuestoesDoFormulario();
  /* A DIFICULDADE ANTES DE MARCAR: edMarcar redesenha a agenda, e a
   * agenda mostra o selo do nível. Gravar depois pintaria a tela com o
   * valor velho até a próxima repintura. */
  /* "Como foi?" respondido = declaração (vale 45 dias); sem resposta, a avaliação anterior fica de pé. O humor do diário
   * vem da mesma resposta: difícil = rendeu pouco, fácil = rendeu bem. */
  if (typeof difDefinir === "function" && regDif) difDefinir(item.disciplina, item.nome, regDif, "declarada");
  /* (19.257.0) na lista por tópico, sem resposta o acerto sugere — e a sugestão entra como "sessao" (não pisa no declarado) */
  else if (typeof difDefinir === "function" && lista && regDifSugerida(regQuestoesDoFormulario())) {
    difDefinir(item.disciplina, item.nome, regDifSugerida(regQuestoesDoFormulario()), "sessao");
  }
  const difMainH = regDif || (lista ? regDifSugerida(regQuestoesDoFormulario()) : "");
  regHumor = difMainH === "alta" ? "ruim" : difMainH === "baixa" ? "boa" : "media";
  const minCerto = Math.max(1, Number($("regMinutos").value) || item.minutos);
  const origemTempo = Number($("regMinutos").value) ? (regTempoOrigem || "voce") : "plano";
  /* o grupo: as linhas do diário de um registro conjunto levam o mesmo g (o desfazer e o diário as reconhecem juntas) */
  const gid = extras.length ? "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) : undefined;
  const formasSessao = regFormas.slice();
  edMarcar(item, estado, {
    g: gid, dia,
    minutos: extras.length ? part.main : minCerto,
    formas: regFormas.slice(),
    humor: regHumor,
    /* só grava questões quando houve questões: campo vazio não vira zero,
     * porque "0 de 0" e "não fiz questões" são coisas diferentes na conta
     * de acerto depois */
    questoes: qDados,
    mo: origemTempo,
    /* (19.257.0) a tela sugeriu outro tópico: o diário guarda qual (orientação honesta: quanto você foge do plano) */
    tr: trocado ? original.chave : undefined, trn: trocado ? original.nome : undefined,
    onde: String(($("regOnde") || {}).value || "").trim() || null,
    obs: String(($("regObs") || {}).value || "").trim() || null,
  }, linhas.length > 0);
  const linhaDiario = edUltimaLinha;
  if (espSel.length) {
    /* (19.266.0) o tópico ganhou a marca (terminou, ou revisão): o espelho leva a marca do TÓPICO; senão, os ramos vistos */
    const topSet = (edUltimasMudancasRamos || []).some((x) => x.id === "_topo" && x.set);
    const ids = topSet ? [] : (edUltimasMudancasRamos || []).filter((x) => x.id !== "_topo").map((x) => x.id);
    try { edEspelharRegistro(item, estado, espSel, ids); } catch (e) { try { reg("ERRO", "espelho falhou", (e && e.message) || ""); } catch (x) {} }
  }
  /* (19.255.0) os tópicos somados: cada um com a sua parte do tempo, o seu tipo e os seus ramos; "Como foi?" e as formas
   * são os da sessão; questões só as que vieram contadas para ele (rodada do app) */
  extras.forEach((ex, k) => {
    const it = Object.assign({}, ex.item);
    if (it.ramos && it.ramos.length) it.ramosEscolhidos = Array.from(ex.sel);
    try {
      linhas.push(...edMarcarLinhasSaindo(it, ex.tipo));
      /* (19.257.0) "Como foi?" de cada tópico: o que você tocou na linha dele; sem toque, o que o acerto dele sugere
       * ("sessao"); sem lista de questões, o da sessão vale para todos (como antes) */
      const difEx = lista ? (ex.dif || "") : regDif;
      const difSug = lista && !ex.dif ? regDifSugerida(ex.q) : "";
      if (typeof difDefinir === "function" && difEx) difDefinir(it.disciplina, it.nome, difEx, "declarada");
      else if (typeof difDefinir === "function" && difSug) difDefinir(it.disciplina, it.nome, difSug, "sessao");
      const dH = difEx || difSug;
      const huEx = dH === "alta" ? "ruim" : dH === "baixa" ? "boa" : lista ? "media" : regHumor;
      edMarcar(it, ex.tipo, { g: gid, dia, minutos: part.extras[k], formas: formasSessao, humor: huEx, questoes: ex.q || null, mo: origemTempo }, true);
    } catch (e) { try { reg("ERRO", "registro conjunto: tópico somado não gravou", it.nome + " · " + ((e && e.message) || "")); } catch (x) {} }
  });
  if (trocado) {
    try { reg("EDITAL-PROGRESSO", "registro gravado em tópico trocado", "sugerido: " + original.disciplina + " › " + original.nome + " · gravado: " + item.disciplina + " › " + item.nome); } catch (e) {}
  }
  if (extras.length) {
    try { reg("EDITAL-PROGRESSO", "registro conjunto gravado (" + (extras.length + 1) + " tópicos)",
      [item.nome + " " + part.main + "min"].concat(extras.map((ex, k) => ex.item.nome + " " + part.extras[k] + "min (" + ex.tipo + ")")).join(" · ") + " · g=" + gid); } catch (e) {}
  }
  if (typeof depois === "function") { try { depois(minCerto, estado); } catch (e) {} }
  /* O item some da agenda no mesmo instante em que o diálogo fecha, e some
   * calado: dá a impressão de que sumiu, não de que foi guardado. A saída
   * animada mostra PARA ONDE ele foi. */
  edDespedir(item, estado, linhas);
  edUltimoRegistro.linha = linhaDiario;
  if (dia < hojeISO()) { try { toastMsg(t("ed_reg_dia_ok", { d: regDiaTexto(dia) }), 4500); } catch (e) {} }
  /* (19.266.0) estudou parte e disse que ainda não terminou: o aviso diz que o tempo ficou e o tópico segue na fila */
  if (item.terminou === false && estado === "feito") {
    const at = (item.ramos || []).filter((r) => !r.pulado);
    const v = at.filter((r) => r.visto || (item.ramosEscolhidos || []).indexOf(r.id) >= 0).length;
    try { toastMsg(t("ed_reg_parcial_ok", { t: item.nome, f: v, n: at.length }), 4500); } catch (e) {}
    try { reg("EDITAL-PROGRESSO", "estudo parcial do tópico (continua na fila)", item.nome + " · ramos vistos " + v + "/" + at.length); } catch (e) {}
  }
  if (gid) {
    /* o desfazer de um registro conjunto desfaz o grupo inteiro — e o aviso diz isso */
    edUltimoRegistro.g = gid;
    edUltimoRegistro.n = extras.length + 1;
    if ($("desfazerRegTxt")) $("desfazerRegTxt").textContent = t("ed_desfazer_conj", { n: extras.length + 1 });
    try { toastMsg(t("ed_reg_conj_ok", { n: extras.length + 1, m: horasTexto(minCerto) }), 4500); } catch (e) {}
  }
}

/* Some devagar, com um recado de destino. Se o navegador não animar (ou o
 * teste não tiver animação nenhuma), o efeito é pulado e o resultado é o
 * mesmo — animação nunca pode ser a etapa que decide se o dado foi salvo. */
/* Acha as linhas do item na tela e marca a saída. Separada da despedida
 * porque precisa rodar ANTES de qualquer redesenho. */
/* quantas linhas a última despedida animou — instrumentação de verdade,
 * para o teste poder afirmar que a animação ACONTECEU em vez de supor */
let edUltimaDespedida = 0;

function edMarcarLinhasSaindo(item, estado) {
  const linhas = [];
  const anda = (el) => (el && el.children ? Array.from(el.children) : []).forEach((f) => {
    if ((f.className || "").split(/\s+/).indexOf("ed-item") >= 0
        && f._itemChave === item.chave) linhas.push(f);
    anda(f);
  });
  ["edAgendaTopo", "edPainel"].forEach((id) => anda($(id)));

  linhas.forEach((li) => {
    if (!li.classList || !li.classList.add) return;
    li.classList.add("ed-indo");
    const selo = document.createElement("div");
    selo.className = "ed-indo-selo";
    selo.textContent = t(estado === "revisado" ? "ed_indo_revisao" : "ed_indo_diario");
    if (li.append) li.append(selo);
  });
  edUltimaDespedida = linhas.length;
  return linhas;
}

let edUltimoRegistro = null;

/* Um botão que aparece por alguns segundos e desfaz o último registro:
 * apaga o registro do diário e devolve o tópico à agenda. */
function edMostrarDesfazer(item) {
  const bar = $("barraDesfazerReg");
  if (!bar) return;
  $("desfazerRegTxt").textContent = t("ed_desfazer_reg", { n: item.nome });
  bar.hidden = false;
  if (typeof setTimeout === "function") setTimeout(() => {
    if (bar) bar.hidden = true;
  }, 12000);
}

function edDesfazerUltimoRegistro() {
  const bar = $("barraDesfazerReg");
  if (bar) bar.hidden = true;
  if (!edUltimoRegistro) { uiAlert(t("ed_desfazer_nada")); return; }
  /* (19.255.0) REGISTRO CONJUNTO: desfaz todas as linhas do grupo, da mais nova para a mais velha (cada uma devolve a
   * marca que ela mesma trocou) */
  if (edUltimoRegistro.g) {
    const g = edUltimoRegistro.g;
    const doGrupo = edDiario.map((x, k) => ({ x, k })).filter((o) => o.x && o.x.g === g).reverse();
    if (!doGrupo.length) { uiAlert(t("ed_desfazer_nada")); return; }
    doGrupo.forEach((o) => edDesfazerUmRegistro(edDiario.indexOf(o.x), true));
    salvarDiario();
    edSalvar();
    reg("EDITAL-DIARIO", "registro conjunto desfeito (" + doGrupo.length + " tópicos)", doGrupo.map((o) => o.x.n).join(" · ") + " · g=" + g);
    edUltimoRegistro = null;
    edRender();
    if (typeof hubPintarAgenda === "function") hubPintarAgenda();
    toast("ed_desfeito_reg");
    return;
  }
  /* acha o registro MAIS RECENTE daquele tópico e usa o caminho normal de
   * apagar, que já sabe devolver o progresso anterior */
  let idx = edUltimoRegistro.linha ? edDiario.indexOf(edUltimoRegistro.linha) : -1;
  for (let k = edDiario.length - 1; k >= 0 && idx < 0; k--) {
    if (edDiario[k] && edDiario[k].c === edUltimoRegistro.chave) idx = k;
  }
  if (idx < 0) { uiAlert(t("ed_desfazer_nada")); return; }
  const x = edDesfazerUmRegistro(idx, true);
  salvarDiario();
  edSalvar();
  reg("EDITAL-DIARIO", "último registro desfeito: " + x.n, x.a + " de " + x.d);
  edUltimoRegistro = null;
  edRender();
  if (typeof hubPintarAgenda === "function") hubPintarAgenda();
  toast("ed_desfeito_reg");
}
/* tira UMA linha do diário (pelo índice) e devolve a marca de antes do tópico (ou dos ramos que ela tocou).
 * agora = é o registro que acabou de ser feito: a marca volta mesmo se o dia dele for anterior ao de outro do tópico */
function edDesfazerUmRegistro(idx, agora) {
  const x = edDiario[idx];
  if (!x) return null;
  const ultimoDoTopico = agora || edDiario.reduce(
    (m, y, k) => (y.c === x.c ? k : m), -1) === idx;
  edDiario.splice(idx, 1);
  edEspelhosDesfazer(x);
  if (ultimoDoTopico && x.rm && x.rm.length) {
    /* registro de um tópico COM ramos: devolve a marca de antes de cada ramo que ele tocou */
    edRamosDesfazer(edProgresso, { chave: x.c }, x.rm);
  } else if (ultimoDoTopico) {
    /* a marca do registro anterior, com o número de revisões contado no diário (revisão espaçada) */
    const antM = edMarcaDoDiario(edDiario, x.c);
    if (antM) edProgresso[x.c] = antM;
    else delete edProgresso[x.c];
  }
  return x;
}

function edDespedir(item, estado, linhas) {
  linhas = linhas || [];
  /* DESFAZER À MÃO, no instante seguinte.
   * O erro mais comum aqui é de MIRA: você registra um tópico, ele sai da
   * agenda, a lista sobe, e o próximo clique cai na linha que subiu. Sem um
   * desfazer imediato, corrigir exige abrir o diário e achar o registro. */
  edUltimoRegistro = { chave: item.chave, nome: item.nome, quando: Date.now() };
  toast(estado === "revisado" ? "ed_foi_diario_rev" : "ed_foi_diario");
  edMostrarDesfazer(item);
  reg("EDITAL-PROGRESSO", "item saiu da agenda para o diário",
      item.nome + " · " + (estado || "pendente"));

  /* redesenha DEPOIS da animação. O tempo é curto de propósito: efeito que
   * atrasa o próximo clique vira estorvo na segunda vez. */
  const refazer = () => {
    try { edRender(); } catch (e) {}
    try { if (typeof hubPintarAgenda === "function") hubPintarAgenda(); } catch (e) {}
  };
  if (typeof setTimeout === "function" && linhas.length) setTimeout(refazer, 420);
  else refazer();
}

/* PULAR / VOLTAR um ramo (o edital DONO do item recebe a marca; nenhum registro no diário: não foi estudo). */
function edPularRamo(item, ramoId, pular) {
  const alvo = (typeof edAberto === "function") ? edAberto() : null;
  const deOutro = item.edital && (!alvo || String(item.edital) !== String(alvo.id));
  let prog = edProgresso, dono = null;
  if (deOutro) {
    dono = (typeof editais !== "undefined" ? editais : []).filter((e) => String(e.id) === String(item.edital))[0];
    if (!dono) return [];
    dono.progresso = dono.progresso || {};
    prog = dono.progresso;
  }
  const mud = edRamosPular(prog, item, [ramoId], pular, hojeISO());
  if (!mud.length) return mud;
  if (dono) { dono.tocado = new Date().toISOString(); if (typeof edSalvarLista === "function") edSalvarLista(); } else edSalvar();
  reg("EDITAL-PROGRESSO", (pular ? "pulou o ramo" : "voltou o ramo") + ": " + item.nome + " › " + ramoId, item.disciplina || "");
  if (typeof edRender === "function") edRender();
  return mud;
}

/* Grava o estado no edital DONO do item, que nem sempre é o aberto. */
let edUltimasMudancasRamos = null;
function edMarcarProgresso(i, estado, dia) {
  const quando = dia || hojeISO();
  const alvo = (typeof edAberto === "function") ? edAberto() : null;
  const deOutro = i.edital && (!alvo || String(i.edital) !== String(alvo.id));
  edUltimasMudancasRamos = null;
  const comRamos = !!(i.ramos && i.ramos.length);
  if (!deOutro) {
    if (comRamos) edUltimasMudancasRamos = edRamosRegistrar(edProgresso, i, estado, quando);
    else if (estado) edProgresso[i.chave] = edMarcaNova(edProgresso[i.chave], estado, quando);
    else delete edProgresso[i.chave];
    edSalvar();
    return true;
  }
  /* A AGENDA DO TOPO JUNTA TODOS OS EDITAIS; edProgresso é de UM só.
   *
   * Este era o defeito, e ele não dava nenhum sinal: registrar uma linha
   * do edital B enquanto o A estava aberto escrevia no progresso do A.
   * A linha de B nunca saía da agenda — por mais vezes que se
   * registrasse —, e o A ganhava calado um tópico "revisado" que ninguém
   * estudou lá. O registro dizia "revisado: Leis Orçamentárias" nas duas
   * vezes, e as duas vezes foram no edital errado.
   *
   * A linha já sabe de onde veio (i.edital). Faltava alguém perguntar. */
  const dono = (typeof editais !== "undefined" ? editais : [])
    .filter((e) => String(e.id) === String(i.edital))[0];
  if (!dono) return false;
  dono.progresso = dono.progresso || {};
  if (comRamos) edUltimasMudancasRamos = edRamosRegistrar(dono.progresso, i, estado, quando);
  else if (estado) dono.progresso[i.chave] = edMarcaNova(dono.progresso[i.chave], estado, quando);
  else delete dono.progresso[i.chave];
  dono.tocado = new Date().toISOString();
  if (typeof edSalvarLista === "function") edSalvarLista();
  return true;
}

function edMarcar(i, estado, detalhe, semRender) {
  const gravou = edMarcarProgresso(i, estado, edDiaDoRegistro(detalhe));
  if (!gravou) {
    try { reg("ERRO", "registro sem edital dono: " + i.nome, String(i.edital)); }
    catch (e) {}
  }
  /* o tempo do registro se reparte entre os ramos tocados, pelo peso de cada um */
  let rm = edUltimasMudancasRamos;
  const minTotal = detalhe && detalhe.minutos;
  if (rm && rm.length && minTotal && estado) {
    const ramosTocados = rm.filter((x) => x.id !== "_topo");
    const pesos = ramosTocados.map((x) => { const r = (i.ramos || []).find((y) => y.id === x.id); return r ? r.w : 1; });
    const soma = pesos.reduce((a, b) => a + b, 0) || 1;
    /* o último ramo leva o RESTO: a soma das partes fecha sempre no total registrado */
    let acum = 0;
    rm = rm.map((x) => {
      const k = ramosTocados.indexOf(x);
      if (k < 0) return x;
      const m = k === ramosTocados.length - 1 ? minTotal - acum : Math.round(minTotal * pesos[k] / soma);
      acum += m;
      return Object.assign({}, x, { m });
    });
  }
  anotarDiario(i, estado || "pendente", Object.assign({}, detalhe || {}, { rm }));
  /* Sem pesos, o registro dizia "peso undefined×undefined" — pior que não
   * dizer nada, porque parece dado e não é. */
  const temPeso = i.disciplinaPeso != null && i.peso != null;
  reg("EDITAL-PROGRESSO", (estado || "pendente") + ": " + i.nome,
      /* "peso 25" parecia valor fora de escala; 5×5 mostra de onde veio */
      i.disciplina + (temPeso ? " · peso " + i.disciplinaPeso + "×" + i.peso
                              : " · " + t("ed_sem_peso_reg")));
  /* GRAVAR E REDESENHAR SÃO COISAS DIFERENTES.
   * edSalvar() morava dentro de edRender(). Quando a v8.81 passou a pular o
   * redesenho para poder animar a saída do item, pulou a GRAVAÇÃO junto: o
   * progresso ficava só na memória do edital aberto, e a agenda do topo —
   * que lê "progresso" do registro de cada edital na lista — continuava
   * mostrando o tópico já estudado. Pior: até alguém salvar por outro
   * caminho, a marca não sobrevivia a um recarregamento.
   * Agora a gravação acontece SEMPRE; só o desenho é adiável. */
  if (!semRender) edRender();
  /* A AGENDA DO TOPO é repintada pela despedida (edDespedir chama
   * hubPintarAgenda), que é por onde todo registro passa. Cheguei a pôr
   * um hubRender() aqui também; tirei porque nenhum teste conseguia
   * distinguir as duas versões — e código que ninguém consegue mostrar
   * que faz diferença é código que vai apodrecer sem aviso. */
}

/* =====================================================================
 * (19.265.0) "JÁ DOMINO ESTE TÓPICO" — a declaração, com o motivo e a evidência à vista
 *
 * A pessoa diz que já sabe e por quê ("estudei antes e estou confiante" · "meus acertos recentes"). O app mostra o que
 * ele sabe do tópico ANTES de ela confirmar (último estudo, ramos, questões e acerto), só oferece o motivo dos acertos
 * quando há base, e grava a marca { e: "feito", dom } no edital DONO do tópico: coberto, fora da fila de estudo, com a
 * revisão em 60 dias. O diário guarda o registro (zero minutos, forma "domínio declarado"); o toast tem desfazer.
 * Depois, o AVISO DE QUEDA (acima da agenda) junta todos os editais: domínio declarado e acertos abaixo do corte de risco
 * desde então → reabrir para estudo ou manter (o manter cala o aviso até virem questões novas).
 * ===================================================================== */
let edDomDecItem = null, edDomDecEv = null, edDomAlertaUlt = "";
/* as tentativas do tópico no banco de questões (o mesmo critério do contador do tópico: a chave, normalizada) */
function edDomTentativas(disciplina, topico) {
  if (typeof qsTodas !== "function") return [];
  const chave = (String(disciplina || "") + "›" + String(topico || "")).toLowerCase();
  const norm = typeof qsChaveNormal === "function" ? qsChaveNormal : (x) => String(x || "").toLowerCase();
  const n = norm(chave);
  const out = [];
  (qsTodas() || []).forEach((q) => {
    if (!q || !(q.chave === chave || norm(q.chave) === n)) return;
    (q.tentativas || []).forEach((x) => { if (x) out.push({ q: x.q, acertou: !!x.acertou, chute: !!x.chute }); });
  });
  return out;
}
function edDomLimites() { try { return typeof domLimitesLer === "function" ? domLimitesLer() : null; } catch (e) { return null; } }
function edDomData(iso) { const p = String(iso || "").slice(0, 10).split("-"); return p.length === 3 ? p[2] + "/" + p[1] : "?"; }
/* o progresso do edital DONO do tópico (nem sempre o aberto) e como gravá-lo */
function edDomDono(edId) {
  const alvo = (typeof edAberto === "function") ? edAberto() : null;
  if (!edId || (alvo && String(edId) === String(alvo.id))) return { prog: edProgresso, salvar: () => edSalvar(), aberto: true };
  const dono = (typeof editais !== "undefined" ? editais : []).find((e) => String(e.id) === String(edId));
  if (!dono) return null;
  dono.progresso = dono.progresso || {};
  return { prog: dono.progresso, salvar: () => { dono.tocado = new Date().toISOString(); if (typeof edSalvarLista === "function") edSalvarLista(); }, aberto: false };
}
function edDomRepintar() {
  try { if (typeof edRender === "function" && typeof edAberto === "function" && edAberto()) edRender(); } catch (e) {}
  try { if (typeof hubPintarAgenda === "function") hubPintarAgenda(); } catch (e) {}
  try { edDomAlertaPintar(); } catch (e) {}
}
/* a janela: título, evidência, os dois motivos e o que vai acontecer */
function edDomAbrir(i) {
  if (!i || !i.chave) return false;
  edDomDecItem = i;
  const lim = edDomLimites();
  const ev = edDomEvidencia(edDomTentativas(i.disciplina, i.nome), lim);
  edDomDecEv = ev;
  $("domDecTit").textContent = t("ed_dom_tit", { t: i.nome });
  const ul = $("domDecEvid");
  ul.innerHTML = "";
  const li = (txt, cls) => { const e = document.createElement("li"); e.textContent = txt; if (cls) e.className = cls; ul.append(e); return e; };
  const ult = (typeof edDiario !== "undefined" ? edDiario : []).filter((x) => x && x.c === i.chave && x.a !== "pendente").pop();
  li(ult ? t("ed_dom_ev_estudo", { d: edDomData(ult.d) }) : t("ed_dom_ev_nunca"));
  if (i.ramos && i.ramos.length) li(t("ed_dom_ev_ramos", { f: i.ramosFeitos || 0, n: (i.ramosTotal || i.ramos.length) - (i.ramosPulados || 0) }));
  const c = ev.cortes;
  if (!ev.n) li(t("ed_dom_ev_sem_q"), "dom-dec-neutro");
  else if (!ev.valido) li(t("ed_dom_ev_q_pouco", { n: ev.n, pct: ev.pct, m: c.minQuestoes }), "dom-dec-neutro");
  else li(t("ed_dom_ev_q", { n: ev.n, pct: ev.pct }), ev.base ? "dom-dec-ok" : ev.pct < c.acertoRisco ? "dom-dec-erro" : "dom-dec-atencao");
  const contra = ev.valido && ev.pct < c.acertoRisco;
  $("domDecContra").hidden = !contra;
  if (contra) $("domDecContra").textContent = t("ed_dom_contra", { pct: ev.pct, r: c.acertoRisco });
  $("domDecPrevio").checked = !ev.base;
  $("domDecAcertos").checked = !!ev.base;
  $("domDecAcertos").disabled = !ev.base;
  $("domDecAcertosLin").className = "dom-dec-op" + (ev.base ? "" : " desligado");
  $("domDecAcertosDica").textContent = ev.base ? t("ed_dom_m_acertos_ok", { n: ev.n, pct: ev.pct })
    : t("ed_dom_m_acertos_sem", { m: c.minQuestoes, s: c.acertoSeguro });
  const dias = edIntervaloRevisao(ED_DOM_NREV, edNivelDoFator(i.fator));
  $("domDecEfeito").textContent = t("ed_dom_efeito", { d: dias, r: c.acertoRisco });
  $("btnDomDecOk").onclick = () => edDomConfirmar();
  $("btnDomDecFechar").onclick = () => { try { $("dlgDomDeclarar").close(); } catch (e) {} reg("EDITAL-DOMINIO", "janela fechada sem declarar: " + i.nome); };
  reg("EDITAL-DOMINIO", "janela aberta: " + i.nome, (i.disciplina || "") + " · " + (ev.n ? ev.n + " questões, " + ev.pct + "%" : "sem questões") + (ev.base ? " · com base" : ""));
  abrirModal("dlgDomDeclarar");
  return ev;
}
function edDomConfirmar() {
  const i = edDomDecItem;
  if (!i) return null;
  const motivo = $("domDecAcertos").checked && !$("domDecAcertos").disabled ? "acertos" : "previo";
  const m = edDomDeclarar(i, motivo, edDomDecEv);
  if (!m) return null;
  try { $("dlgDomDeclarar").close(); } catch (e) {}
  try { if ($("dlgRegistro").open) $("dlgRegistro").close(); } catch (e) {}
  return m;
}
/* grava a declaração (o tópico inteiro; os ramos sem marca própria a herdam) */
function edDomDeclarar(i, motivo, ev) {
  const dono = edDomDono(i.edital);
  if (!dono) { reg("ERRO", "domínio sem edital dono: " + i.nome, String(i.edital)); return null; }
  const ant = dono.prog[i.chave] === undefined ? null : dono.prog[i.chave];
  let difAnt = null;
  try { difAnt = (difLer() || {})[difChave(i.disciplina, i.nome)] || null; } catch (e) {}
  const marca = edDomMarca(motivo, hojeISO(), ev);
  dono.prog[i.chave] = marca;
  dono.salvar();
  anotarDiario(i, "feito", { minutos: 0, formas: ["dominio"], dom: marca.dom });
  try { difDefinir(i.disciplina, i.nome, "baixa", "declarada"); } catch (e) {}
  reg("EDITAL-DOMINIO", "declarado (" + marca.dom + "): " + i.nome,
    (i.disciplina || "") + (ev && ev.n ? " · " + ev.n + " questões, " + ev.pct + "%" : " · sem questões") + (ant ? " · marca anterior " + ant.e : ""));
  const dias = edIntervaloRevisao(ED_DOM_NREV, edNivelDoFator(i.fator));
  toastDesfazer(t("ed_dom_ok", { t: i.nome, d: dias }), () => edDomDesfazer(i, ant, difAnt));
  edDomRepintar();
  return marca;
}
function edDomDesfazer(i, ant, difAnt) {
  const dono = edDomDono(i.edital);
  if (!dono) return false;
  if (ant) dono.prog[i.chave] = ant; else delete dono.prog[i.chave];
  dono.salvar();
  /* o registro do diário sai (era o último deste tópico com a marca de domínio) */
  for (let k = edDiario.length - 1; k >= 0; k--) { if (edDiario[k] && edDiario[k].c === i.chave && edDiario[k].dom) { edDiario.splice(k, 1); break; } }
  salvarDiario();
  try { const m = difLer(); const k = difChave(i.disciplina, i.nome); if (difAnt) m[k] = difAnt; else delete m[k]; difSalvar(); } catch (e) {}
  reg("EDITAL-DOMINIO", "desfeito: " + i.nome, i.disciplina || "");
  toastMsg(t("ed_dom_desfeito", { t: i.nome }), 3000);
  edDomRepintar();
  return true;
}
/* OS AVISOS DE QUEDA, de todos os editais (a agenda também é de todos): domínio declarado + acertos abaixo do corte de
 * risco desde a declaração. Os nomes vêm do texto do edital (a chave é minúscula). */
function edDomAlertas() {
  const lim = edDomLimites();
  const aberto = (typeof edAberto === "function") ? edAberto() : null;
  const out = [];
  (typeof editais !== "undefined" ? editais : []).forEach((ed) => {
    const prog = aberto && String(aberto.id) === String(ed.id) ? edProgresso : (ed.progresso || {});
    const chaves = Object.keys(prog || {}).filter((k) => k.indexOf("›#") < 0 && prog[k] && prog[k].e === "feito" && prog[k].dom);
    if (!chaves.length) return;
    let nomes = {};
    try { lerEdital(ed.texto || "").disciplinas.forEach((d) => d.topicos.forEach((tp) => { nomes[(d.nome + "›" + tp.nome).toLowerCase()] = { d: d.nome, t: tp.nome }; })); } catch (e) { nomes = {}; }
    chaves.forEach((k) => {
      const nm = nomes[k];
      if (!nm) return;
      const q = edDomQueda(edDomTentativas(nm.d, nm.t), prog[k], lim);
      if (q) out.push({ edId: ed.id, edNome: ed.nome || "", chave: k, disciplina: nm.d, nome: nm.t, marca: prog[k], q });
    });
  });
  return out;
}
function edDomAlertaPintar() {
  const box = $("edDomAlerta");
  if (!box) return [];
  const lista = edDomAlertas();
  box.innerHTML = "";
  box.hidden = !lista.length;
  const chave = lista.map((x) => x.chave + ":" + x.q.n).join("|");
  if (chave !== edDomAlertaUlt) {
    edDomAlertaUlt = chave;
    if (lista.length) reg("EDITAL-DOMINIO", "queda de acertos depois do domínio declarado: " + lista.length, lista.map((x) => x.nome + " " + x.q.certas + "/" + x.q.n).join("; "));
  }
  if (!lista.length) return lista;
  const tit = document.createElement("b");
  tit.textContent = t("ed_dom_al_tit", { n: lista.length });
  box.append(tit);
  const varios = new Set(lista.map((x) => String(x.edId))).size > 1;
  lista.slice(0, 5).forEach((x) => {
    const lin = document.createElement("div");
    lin.className = "ed-dom-al-lin";
    const tx = document.createElement("span");
    tx.textContent = t("ed_dom_queda", { t: x.nome, d: edDomData(x.marca.d), e: x.q.erradas, n: x.q.n, pct: x.q.pct }) + (varios && x.edNome ? " (" + x.edNome + ")" : "");
    const ab = document.createElement("button");
    ab.type = "button"; ab.className = "btn-min btn-min-ok"; ab.textContent = t("ed_dom_reabrir"); ab.title = t("ed_dom_reabrir_tip");
    ab.onclick = () => edDomReabrir(x);
    const mt = document.createElement("button");
    mt.type = "button"; mt.className = "btn-min"; mt.textContent = t("ed_dom_manter"); mt.title = t("ed_dom_manter_tip");
    mt.onclick = () => edDomManter(x);
    lin.append(tx, ab, mt);
    box.append(lin);
  });
  if (lista.length > 5) { const n = document.createElement("div"); n.className = "nota"; n.textContent = t("ed_dom_al_mais", { n: lista.length - 5 }); box.append(n); }
  return lista;
}
/* reabrir: a marca de domínio sai (o tópico volta à fila de estudo; ramos com marca própria ficam como estão) */
function edDomReabrir(x) {
  const dono = edDomDono(x.edId);
  if (!dono || !dono.prog[x.chave] || !dono.prog[x.chave].dom) return false;
  delete dono.prog[x.chave];
  dono.salvar();
  try { const m = difLer(); const k = difChave(x.disciplina, x.nome); if (m[k] && m[k].n === "baixa") { delete m[k]; difSalvar(); } } catch (e) {}
  if (typeof edDiario !== "undefined") {
    edDiario.push({ d: hojeISO(), c: x.chave, n: x.nome, disc: x.disciplina, m: 0, a: "pendente", dom: "reaberto",
      obs: t("ed_dom_diario_reaberto", { e: x.q.erradas, n: x.q.n }), cc: typeof concursoAtual === "function" ? concursoAtual().nome : undefined });
    salvarDiario();
  }
  reg("EDITAL-DOMINIO", "reaberto para estudo: " + x.nome, x.disciplina + " · " + x.q.certas + "/" + x.q.n + " desde " + x.marca.d);
  toastMsg(t("ed_dom_reaberto", { t: x.nome }), 4000);
  edDomRepintar();
  return true;
}
/* manter: o aviso se cala até chegarem tentativas DEPOIS da última que ele já mostrou */
function edDomManter(x) {
  const dono = edDomDono(x.edId);
  if (!dono || !dono.prog[x.chave] || !dono.prog[x.chave].dom) return false;
  dono.prog[x.chave] = Object.assign({}, dono.prog[x.chave], { ok: x.q.ultima });
  dono.salvar();
  reg("EDITAL-DOMINIO", "mantido apesar da queda: " + x.nome, x.disciplina + " · " + x.q.certas + "/" + x.q.n);
  toastMsg(t("ed_dom_mantido", { t: x.nome }), 4000);
  edDomRepintar();
  return true;
}

/* Ritmo em vez de veredito. "121 ficam de fora" encerra o assunto; ritmo
 * observado ao lado do necessário mostra o tamanho do ajuste — e sobre isso
 * dá para agir. As duas barras usam a MESMA escala, senão a comparação
 * mente. */
/* a meta em ramos que a pessoa escolheu, por edital (0 = a que o tempo da semana comporta) */
function edMetaRamosLer(idEd) {
  try { const m = JSON.parse(localStorage.getItem("eac_meta_ramos") || "{}"); return Math.max(0, Math.floor(Number(m[idEd]) || 0)); } catch (e) { return 0; }
}
function edMetaRamosSalvar(idEd, n) {
  const v = Math.max(0, Math.min(60, Math.floor(Number(n) || 0)));
  try {
    const m = JSON.parse(localStorage.getItem("eac_meta_ramos") || "{}");
    if (v) m[idEd] = v; else delete m[idEd];
    localStorage.setItem("eac_meta_ramos", JSON.stringify(m));
  } catch (e) {}
  return v;
}

function edPintarRitmo(plano) {
  const box = $("edRitmo");
  box.innerHTML = "";
  if (!plano.total || plano.semanas === null) { box.hidden = true; return; }
  box.hidden = false;

  const A = acompanhamento(plano, edDiario, plano.porSemana);

  const tit = document.createElement("div");
  tit.className = "rt-tit";
  tit.textContent = t("ed_ac_titulo");
  box.append(tit);

  /* H3 — O ESCOPO FICA ESCRITO.
   * A agenda logo acima soma todos os editais; este bloco é de UM só. Sem
   * o nome aqui, com dois concursos a tela mostra dois números com o mesmo
   * ar de verdade e nada que os distinga. Foi assim que as duas agendas
   * conviveram. */
  const escopo = document.createElement("div");
  escopo.className = "ac-escopo";
  const qual = (typeof edAberto === "function" && edAberto())
    ? edAberto().nome : (lerEdital($("editalTexto").value).cfg.concurso || t("ed_sem_nome"));
  escopo.textContent = t("ed_ac_escopo", { n: qual });
  box.append(escopo);

  /* H4 — com dois ou mais editais ativos, a comparação vem ANTES do
   * detalhe. Somar a cobertura de dois concursos daria um número que não
   * existe (ninguém presta uma prova média); o que existe é a pergunta
   * "estou abandonando um deles?". */
  if (typeof comparativoEditais === "function") {
    const linhas = comparativoEditais(edDiario);
    if (linhas.length >= 2) box.append(edTabelaComparativa(linhas));
  }

  /* ---------- 1. COBERTURA — por PESO, contagem como legenda ----------
   * Liderar com "0/232 tópicos" inverte a régua: 40% dos tópicos pode ser
   * 12% do peso, e é o peso que decide a prova. */
  const cob = document.createElement("div");
  cob.className = "ac-bloco";
  const cRot = document.createElement("div");
  cRot.className = "ac-rot";
  cRot.textContent = t("ed_ac_cobertura");
  cob.append(cRot);

  /* barra empilhada única: revisado dentro do estudado, na escala da prova */
  const ba = document.createElement("div");
  ba.className = "ac-barra";
  const fRev = document.createElement("div");
  fRev.className = "ac-f-rev";
  fRev.style.width = A.cobertura.pesoRevisado + "%";
  const fEst = document.createElement("div");
  fEst.className = "ac-f-est";
  fEst.style.width = Math.max(0, A.cobertura.pesoEstudado - A.cobertura.pesoRevisado) + "%";
  ba.append(fRev, fEst);
  cob.append(ba);

  const cNum = document.createElement("div");
  cNum.className = "ac-num";
  cNum.textContent = t("ed_ac_cob_num", {
    e: A.cobertura.pesoEstudado, r: A.cobertura.pesoRevisado,
    f: A.cobertura.topicosFeitos, tt: A.cobertura.topicosTotal,
    s: A.cobertura.semanas,
  });
  cob.append(cNum);
  box.append(cob);

  /* ---------- 2. RITMO ---------- */
  const rit = document.createElement("div");
  rit.className = "ac-bloco";
  const rRot = document.createElement("div");
  rRot.className = "ac-rot";
  rRot.textContent = t("ed_ac_ritmo");
  rit.append(rRot);
  const rTxt = document.createElement("div");
  rTxt.className = "ac-num";
  /* sem registro nao se inventa media: a linha vira instrucao, e aparece
   * UMA vez — antes o "nada registrado" ocupava tres lugares na tela */
  rTxt.textContent = A.ritmo.medivel
    ? t("ed_ac_ritmo_txt", { fez: horasTexto(A.ritmo.fezMin),
        n: A.ritmo.semanasComRegistro, meta: horasTexto(A.ritmo.metaMin),
        ag: horasTexto(A.ritmo.agendaMin) })
    : t("ed_ac_ritmo_vazio", { ag: horasTexto(A.ritmo.agendaMin) });
  rit.append(rTxt);
  box.append(rit);

  /* ---------- 2b. META DA SEMANA EM RAMOS (só aparece com ramos no edital) ---------- */
  try {
    const idEd = (typeof edAberto === "function" && edAberto()) ? edAberto().id : "";
    const M = edMetaDeRamos(plano, edDiario, { maxRamos: edMetaRamosLer(idEd) });
    if (M.n) {
      const mb = document.createElement("div");
      mb.className = "ac-bloco ac-meta-ramos";
      const mr = document.createElement("div");
      mr.className = "ac-rot";
      mr.textContent = t("ed_meta_ramos_rot");
      mr.title = t("ed_meta_ramos_tip");
      const mt = document.createElement("div");
      mt.className = "ac-num";
      mt.textContent = t("ed_meta_ramos_txt", { n: M.n, h: horasTexto(M.minutos), f: M.feitos, p: M.parciais })
        + (M.sobra ? " " + t("ed_meta_ramos_sobra", { s: M.sobra }) : "");
      mb.append(mr, mt);
      /* "quero N ramos por semana": vazio = o que o tempo da semana comporta */
      const ql = document.createElement("label");
      ql.className = "nota ac-meta-quero";
      const qi = document.createElement("input");
      qi.type = "number"; qi.min = "0"; qi.max = "60"; qi.step = "1";
      qi.className = "ac-meta-n";
      qi.value = M.maxRamos ? String(M.maxRamos) : "";
      qi.placeholder = "—";
      qi.title = t("ed_meta_ramos_quero_tip");
      qi.onchange = () => { edMetaRamosSalvar(idEd, qi.value); if (typeof edRender === "function") edRender(); };
      ql.append(document.createTextNode(t("ed_meta_ramos_quero") + " "), qi, document.createTextNode(" " + t("ed_meta_ramos_por_semana")));
      mb.append(ql);
      if (M.cumprida) {
        const ok = document.createElement("div");
        ok.className = "nota ac-meta-ok";
        ok.textContent = t("ed_meta_ramos_cumprida");
        mb.append(ok);
      }
      const cs = document.createElement("div");
      cs.className = "ac-meta-chips";
      M.ramos.slice(0, 12).forEach((x) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "ed-ramo ac-meta-chip ed-ramo-" + (x.estado === "feito" ? "feito" : x.estado === "parcial" ? "venceu" : "pend");
        b.textContent = (x.estado === "feito" ? "✓ " : x.estado === "parcial" ? "◐ " : "") + x.nome.slice(0, 32) + " · " + x.topico.slice(0, 24);
        b.title = t("ed_meta_ramos_chip_tip", { r: x.nome, t: x.topico, m: horasTexto(x.minutos), e: t("ed_meta_ramos_e_" + x.estado) });
        b.onclick = () => { if (x.estado === "pend" && typeof abrirRegistro === "function") abrirRegistro(x.item, { ramo: x.ramoId }); };
        cs.append(b);
      });
      mb.append(cs);
      box.append(mb);
    }
  } catch (e) {}

  /* ---------- 3. PROJEÇÃO — a única linha acionável da tela ----------
   * Responde "vale a pena manter este ritmo?". O cálculo ja existia
   * (ritmoDoPlano.alcance) e nunca chegava a ser desenhado. */
  const pj = document.createElement("div");
  pj.className = "ac-proj";
  if (A.projecao) {
    const forte = document.createElement("b");
    forte.textContent = t("ed_ac_proj", { h: horasTexto(A.ritmo.fezMin),
      p: A.projecao.pesoPct });
    pj.append(forte);
    if (A.projecaoMeta && A.projecaoMeta.pesoPct > A.projecao.pesoPct) {
      const segunda = document.createElement("div");
      segunda.className = "ac-proj2";
      segunda.textContent = t("ed_ac_proj_meta", {
        h: horasTexto(A.ritmo.metaMin), p: A.projecaoMeta.pesoPct });
      pj.append(segunda);
    }
    pj.classList.toggle("ruim", A.projecao.pesoPct < 60);
  } else {
    pj.className = "ac-proj ac-proj-vazia";
    pj.textContent = t("ed_ac_proj_sem");
  }
  box.append(pj);

  /* ---------- 4. o alerta, no rodapé: é aviso, nunca meta ---------- */
  if (A.fora.n) {
    const fora = document.createElement("div");
    fora.className = "rt-fora";
    fora.textContent = t("ed_ac_fora", { n: A.fora.n, p: A.fora.pesoPct });
    box.append(fora);
  }
}

/* A tabela que responde "estou abandonando algum concurso?".
 * A coluna que decide é a última: ela mostra qual prova ainda dá tempo de
 * salvar e qual já está fora de alcance no ritmo atual. */
function edTabelaComparativa(linhas) {
  const cx = document.createElement("div");
  cx.className = "ac-comp";
  const h = document.createElement("div");
  h.className = "ac-rot";
  h.textContent = t("ed_ac_comp_tit", { n: linhas.length });
  cx.append(h);

  const cab = document.createElement("div");
  cab.className = "ac-comp-linha ac-comp-cab";
  [t("ed_ac_c_edital"), t("ed_ac_c_prazo"), t("ed_ac_c_coberto"),
   t("ed_ac_c_ritmo"), t("ed_ac_c_proj")].forEach((txt, k) => {
    const c = document.createElement("span");
    c.className = "ac-c c" + k; c.textContent = txt; cab.append(c);
  });
  cx.append(cab);

  linhas.forEach((l) => {
    const li = document.createElement("div");
    li.className = "ac-comp-linha";
    if (typeof edAberto === "function" && edAberto() && edAberto().id === l.id)
      li.classList.add("aberto");

    const nome = document.createElement("button");
    nome.type = "button"; nome.className = "ac-c c0 ac-c-nome";
    nome.textContent = l.nome;
    nome.onclick = () => { if (typeof hubAbrirEdital === "function") hubAbrirEdital(l.id); };

    const prazo = document.createElement("span");
    prazo.className = "ac-c c1";
    /* TRÊS ESTADOS, NÃO DOIS. "sem data" e "já passou" são coisas
     * diferentes, e tratar as duas como "dias === null" fazia uma prova
     * encerrada aparecer como se nunca tivesse tido data marcada. */
    prazo.textContent = l.grupo === "encerrado"
      ? t("hub_prazo_ha_dias", { n: l.desde })
      : (l.dias === null ? t("hub_prazo_sem") : t("hub_prazo_dias", { n: l.dias }));
    if (l.grupo === "encerrado") prazo.classList.add("passou");
    else if (l.dias !== null && l.dias <= 30) prazo.classList.add("urgente");

    const cob = document.createElement("span");
    cob.className = "ac-c c2"; cob.textContent = l.pesoEstudado + "%";

    const rit = document.createElement("span");
    rit.className = "ac-c c3";
    rit.textContent = l.ritmoMin === null ? "—" : horasTexto(l.ritmoMin);

    const pj = document.createElement("span");
    pj.className = "ac-c c4";
    if (l.projecao === null) pj.textContent = "—";
    else {
      pj.textContent = l.projecao + "%";
      /* a cor diz o que a coluna quer dizer: onde o ritmo atual leva */
      pj.classList.add(l.projecao >= 80 ? "bom" : l.projecao >= 50 ? "medio" : "ruim");
    }
    li.append(nome, prazo, cob, rit, pj);
    cx.append(li);
  });

  /* a leitura da tabela, escrita: sem isto, são cinco colunas de números */
  const risco = linhas.filter((l) => l.projecao !== null && l.projecao < 50
                                     && l.dias !== null && l.dias <= 120);
  if (risco.length) {
    const n = document.createElement("div");
    n.className = "ac-comp-nota";
    n.textContent = t("ed_ac_comp_risco", {
      l: risco.map((x) => x.nome).join(", "), n: risco.length });
    cx.append(n);
  }
  return cx;
}

/* Abre a disciplina no painel e leva o olho até ela. Só expandir não basta:
 * com dezessete cartões, o que abriu pode estar fora da tela. */
/* Rolar até o cartão era pior que não fazer nada: o usuário perdia o lugar
 * onde estava e ainda tinha de achar o que abriu. A disciplina passa a ter
 * uma janela própria, com o panorama dela — e fechar devolve a tela intacta. */
/* PINTA O CONTEÚDO DA JANELA, SEM (RE)ABRIR NEM REGISTRAR.
 *
 * Separado de abrirDisciplina por causa do peso: mudar o peso ali dentro
 * precisa repintar os números (peso mexe em fatia, em pesoFeito, em
 * tudo) sem chamar showModal() de novo — o navegador lança erro em
 * <dialog> já aberto — e sem duplicar o registro de "panorama aberto"
 * a cada troca de peso. */
/* OS RAMOS DA DISCIPLINA: cumpridos e pendentes, por relevância, com progresso ponderado. Clicar no botão de um ramo abre
 * o registro já com ele marcado (estudo se está pendente; revisão se já foi estudado). */
let dscRamosFiltro = "todos";
function dscPintarRamos(plano, nome) {
  const bl = $("dscRamosBloco");
  if (!bl) return null;
  const p = edPainelRamos(plano, nome, dscRamosFiltro);
  bl.hidden = !p.total;
  if (!p.total) return p;
  $("dscRamosResumo").textContent = t("ed_dsc_ramos_resumo", { f: p.feitos, n: p.total, p: p.pctFeito, v: p.vencidos }) + (p.pulados ? t("ed_dsc_ramos_pulados", { n: p.pulados }) : "");
  const barra = $("dscRamosBarra");
  barra.innerHTML = "";
  barra.append(edBarra(p.pctFeito, p.pctRevisado, 100));
  const sel = $("dscRamosFiltro");
  if (sel) {
    sel.innerHTML = "";
    /* (19.266.0) sem "a revisar": a revisão é do tópico, não de cada ramo */
    if (dscRamosFiltro === "revisar") dscRamosFiltro = "todos";
    [["todos", t("ed_dsc_ramos_f_todos", { n: p.total })], ["pendentes", t("ed_dsc_ramos_f_pend", { n: p.pendentes })]].concat(p.pulados ? [["pulados", t("ed_dsc_ramos_f_pul", { n: p.pulados })]] : []).forEach(([v, rot]) => {
      const o = document.createElement("option"); o.value = v; o.textContent = rot; sel.append(o);
    });
    sel.value = dscRamosFiltro;
    sel.onchange = () => { dscRamosFiltro = sel.value; dscPintarRamos(plano, nome); };
  }
  const cx = $("dscRamosLista");
  cx.innerHTML = "";
  if (!p.linhas.length) cx.append(Object.assign(document.createElement("p"), { className: "nota", textContent: t("ed_dsc_ramos_vazio") }));
  const matPorTopico = {}, acPorTopico = {};
  const metaSemana = {};
  try { edMetaDeRamos(plano, edDiario).ramos.forEach((m) => { metaSemana[m.topicoChave + "›" + m.ramoId] = m.estado; }); } catch (e) {}
  p.linhas.forEach((x) => {
    const lin = document.createElement("div");
    const ac = (typeof ramAcertosDoTopico === "function")
      ? ((acPorTopico[x.item.chave] || (acPorTopico[x.item.chave] = ramAcertosDoTopico(typeof matChaveViva === "function" ? matChaveViva(x.item.disciplina, x.item.nome) : matChave(x.item.disciplina, x.item.nome), x.item.ramos)))[x.ramo.id]) : null;
    const fraco = typeof ramAcertoFraco === "function" && ramAcertoFraco(ac);
    lin.className = "dsc-ramo-lin dsc-ramo-" + x.estado + (fraco ? " dsc-ramo-fraco" : "");
    const est = document.createElement("span");
    est.className = "ed-ramo ed-ramo-" + x.estado;
    /* (19.266.0) coberto pela marca do tópico não é "visto": diz que veio do tópico */
    est.textContent = x.estado === "feito" && !x.ramo.visto ? t("ed_ramo_herdado_curto") : t("ed_ramo_" + x.estado);
    const tx = document.createElement("span");
    tx.className = "dsc-ramo-nome";
    tx.textContent = x.topico + " › " + x.ramo.nome;
    tx.title = x.ramo.nome + (x.ramo.nota ? " — " + x.ramo.nota : "") + (x.ramo.quando ? " (" + x.ramo.quando + ")" : "");
    const pe = document.createElement("span");
    pe.className = "dsc-ramo-peso";
    pe.textContent = "★" + (x.ramo.peso || 3) + " · " + t("ed_dsc_ramo_vale", { p: String(x.relPct).replace(".", ",") });
    pe.title = t("ed_dsc_ramo_vale_tip");
    if (metaSemana && metaSemana[x.item.chave + "›" + x.ramo.id]) {
      pe.textContent += " · " + t("ed_dsc_ramo_semana");
      lin.className += " dsc-ramo-semana";
    }
    if (ac && ac.feitas) {
      pe.textContent += " · " + t("ed_dsc_ramo_acerto", { p: ac.pct, n: ac.feitas });
      pe.title += " — " + t(fraco ? "ed_dsc_ramo_acerto_fraco_tip" : "ed_dsc_ramo_acerto_tip", { p: ac.pct, n: ac.feitas, c: RAM_ACERTO_CORTE, m: RAM_ACERTO_AMOSTRA });
    }
    const bt = document.createElement("button");
    bt.type = "button";
    bt.className = "btn-min dsc-ramo-btn";
    /* (19.266.0) o registro é do tópico (com este ramo marcado); se é estudo ou revisão, o tópico diz */
    bt.textContent = t("ed_dsc_ramo_estudar");
    bt.title = t("ed_dsc_ramo_btn_tip");
    bt.onclick = () => { $("dlgDisciplina").close(); abrirRegistro(x.item, { ramo: x.ramo.id }); };
    const tr = edTrilhaDoRamoUI(x.item, x.ramo, matPorTopico[x.item.chave] || (matPorTopico[x.item.chave] = edMaterialDosRamos(x.item)));
    const usaveis = tr.passos.filter((p) => p.disponivel).length;
    const falta = document.createElement("span");
    falta.className = "dsc-ramo-falta";
    falta.textContent = usaveis ? (tr.faltam.length ? t("ed_dsc_ramo_falta", { x: tr.passos.filter((p) => tr.faltam.indexOf(p.id) >= 0).map((p) => t("ed_passo_" + p.id)).join(", ") }) : t("ed_dsc_ramo_trilha_ok")) : t("ed_dsc_ramo_sem_material");
    if (!usaveis) falta.className += " dsc-ramo-semmat";
    falta.title = usaveis ? t("ed_trilha_tit") + ": " + edTrilhaTexto(tr) : t("ed_dsc_ramo_sem_material_tip");
    bt.hidden = !!x.ramo.pulado;
    const pl = document.createElement("button");
    pl.type = "button";
    pl.className = "btn-min dsc-ramo-pular";
    pl.hidden = !!x.ramo.feito;
    pl.textContent = t(x.ramo.pulado ? "ed_dsc_ramo_voltar" : "ed_dsc_ramo_pular");
    pl.title = t(x.ramo.pulado ? "ed_dsc_ramo_voltar_tip" : "ed_dsc_ramo_pular_tip");
    pl.onclick = () => { edPularRamo(x.item, x.ramo.id, !x.ramo.pulado); edPintarModalDisciplina(nome); };
    lin.append(est, tx, pe, falta, bt, pl);
    cx.append(lin);
  });
  return p;
}

/* (19.70.0) PANORAMA DA DISCIPLINA — a janela ganhou nome, etiquetas, o que pede atenção, o próximo passo, os materiais
 * (ver e criar o que falta), UMA lista de tópicos com filtros (os ramos recolhidos embaixo) e o menu ⋯ com peso,
 * pontuação e o "excluir" — que saiu do lado do "Fechar", onde um toque por engano bastava. */
let dscFiltroTop = "todos";
function dscMaterialDoTopico(i) {
  const ch = typeof matChaveViva === "function" ? matChaveViva(i.disciplina, i.nome) : matChave(i.disciplina, i.nome);
  const rec = (typeof matResumos !== "undefined" && matResumos[ch]) || {};
  let tipos = [];
  try { tipos = typeof matTiposDe === "function" ? matTiposDe(Object.assign({}, rec, { chave: ch })) : []; } catch (e) { tipos = []; }
  return { chave: ch, tipos };
}
function edPintarModalDisciplina(nome) {
  const r = lerEdital($("editalTexto").value);
  const plano = montarPlano(r, { horas: Number($("edHoras").value),
    prova: $("edProva").value, feitos: edProgresso });
  const d = panoramaDisciplinas(plano).find((x) => x.nome === nome);
  if (!d) return null;
  const discRaw = r.disciplinas.find((x) => x.nome === nome);
  const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };

  $("dscTitulo").textContent = d.nome;
  /* ---- etiquetas: peso, % da prova, tópicos, bloco/mínimo, discursiva, nesta semana / fora do prazo ---- */
  const chips = $("dscSub");
  chips.innerHTML = "";
  const chip = (txt, cls, tip) => { const c = el("span", "dsc-chip" + (cls ? " " + cls : ""), txt); if (tip) c.title = tip; chips.append(c); };
  chip(t("ed_peso_n", { n: d.peso }));
  chip(t("dsc_chip_vale", { f: d.fatia }));
  chip(t("dsc_chip_topicos", { n: d.total }));
  const bloco = (r.blocos || []).find((b) => (b.disciplinas || []).indexOf(nome) >= 0 && b.minimo);
  if (bloco) chip(bloco.nome === nome ? t("dsc_chip_min", { m: epMinTextoSeg(bloco.minimo) }) : t("dsc_chip_bloco", { b: bloco.nome, m: epMinTextoSeg(bloco.minimo) }));
  const disc = r.cfg && r.cfg.discursiva;
  if (disc && (disc.disciplinas || []).some((x) => String(x).toLowerCase() === nome.toLowerCase())) chip(t("dsc_chip_discursiva"));
  const naSemana = d.itens.filter((i) => !i.feito && i.semana === 1).length;
  const foraPrazo = ((plano.fora || []).filter((i) => i.disciplina === nome)).length;
  if (naSemana) chip(t("dsc_chip_semana", { n: naSemana }), "dsc-chip-semana");
  else if (d.intocados) chip(t("dsc_chip_semana0"), "dsc-chip-fora", t("dsc_chip_semana0_tip"));
  let riscos = [];
  try { riscos = (typeof edDiscEmRisco === "function" ? edDiscEmRisco(plano.blocos) : []).filter((x) => x.disciplina === nome); } catch (e) { riscos = []; }
  if (riscos.length) chip(t("dsc_chip_risco"), "dsc-chip-risco");

  /* ---- o menu ⋯: peso (o select de sempre, em #dscAcoes), pontuação e excluir ---- */
  const acoes = $("dscAcoes");
  if (acoes) {
    acoes.innerHTML = "";
    if (discRaw) {
      const sel = document.createElement("select");
      sel.className = "ed-peso" + (temPesosIguais(r) ? " suspeito" : "");
      [1, 2, 3, 4, 5].forEach((n) => {
        const o = document.createElement("option");
        o.value = n; o.textContent = t("ed_peso_n", { n });
        if (n === discRaw.peso) o.selected = true;
        sel.append(o);
      });
      sel.onchange = async () => { await edMudarPeso(discRaw, Number(sel.value)); edPintarModalDisciplina(nome); };
      acoes.append(sel);
    }
  }

  /* ---- o que pede atenção (só quando há motivo) ---- */
  const mats = d.itens.map((i) => ({ i, m: dscMaterialDoTopico(i) }));
  const semNada = mats.filter((x) => !x.m.tipos.length).length;
  const baixa = d.itens.filter((i) => !i.feito && i.faixa === "baixa").length;
  const at = $("dscAtencao");
  at.innerHTML = "";
  const motivos = [];
  riscos.forEach((x) => motivos.push(t(x.motivo.indexOf("acerto") >= 0 && x.motivo.indexOf("cobertura") < 0 ? "dsc_at_risco_acerto" : "dsc_at_risco", { b: x.bloco, m: x.minPct, c: x.cobertura })));
  if (foraPrazo) motivos.push(t("dsc_at_fora", { n: foraPrazo }));
  if (!naSemana && d.intocados) motivos.push(t("dsc_at_semana0", { n: d.intocados }));
  if (baixa) motivos.push(t("dsc_at_baixa", { n: baixa }));
  if (semNada === d.itens.length && d.itens.length) motivos.push(t("dsc_at_sem_material"));
  at.hidden = !motivos.length;
  if (motivos.length) {
    at.append(el("div", "dsc-atencao-tit", t("dsc_at_tit")));
    const ul = el("ul");
    motivos.forEach((m) => ul.append(el("li", "", m)));
    at.append(ul);
  }

  /* ---- o próximo passo, em destaque ---- */
  const px = $("dscProximo");
  px.innerHTML = "";
  const proximo = edProximoDa(d.itens);
  if (proximo) {
    const pr = el("button", "btn btn-azul dsc-proximo-btn ed-card-prox", t("dsc_proximo", { n: proximo.nome }));
    pr.type = "button";
    pr.title = t("ed_card_prox_ajuda", { n: proximo.nome, p: proximo.disciplinaPeso != null ? proximo.disciplinaPeso * proximo.peso : "?" });
    pr.onclick = () => { $("dlgDisciplina").close(); if (typeof matAbrirEditor === "function") matAbrirEditor(proximo, "ler"); };
    px.append(pr);
  } else px.append(el("div", "dsc-proximo-fim ed-card-prox ed-card-prox-fim", t("ed_card_prox_fim")));

  /* ---- os números, numa linha ---- */
  const cx = $("dscResumo");
  cx.innerHTML = "";
  const cartao = (rot, val, cls) => { const b = el("div", "dsc-num " + (cls || "")); b.append(el("b", "", val), el("span", "", rot)); return b; };
  cx.append(
    cartao(t("ed_dsc_estudado"), d.pesoFeito + "%", "n-feito"),
    cartao(t("ed_dsc_revisado"), d.pesoRevisado + "%", "n-rev"),
    cartao(t("ed_dsc_intocado"), d.intocados + "/" + d.total, "n-falta"),
    cartao(t("ed_dsc_alta"), String(d.altaIntocada), d.altaIntocada ? "n-alerta" : ""));
  const pontosCx = $("dscPontos");
  if (pontosCx) { pontosCx.innerHTML = ""; pontosCx.append(edPontos(d.itens)); }

  /* ---- 📚 materiais: o que existe, ver na estante e criar o que falta ---- */
  dscPintarMateriais(d, mats);
  try { dscPintarMapa(d.nome); } catch (e) {}

  /* ---- uma lista de tópicos, com filtros ---- */
  const filtros = $("dscFiltros");
  filtros.innerHTML = "";
  const conta = { todos: d.itens.length, estudar: d.itens.filter((i) => !i.feito).length, feitos: d.itens.filter((i) => i.feito).length, semana: d.itens.filter((i) => !i.feito && i.semana === 1).length, semmat: semNada };
  ["todos", "estudar", "semana", "feitos", "semmat"].forEach((f) => {
    if (f !== "todos" && !conta[f] && dscFiltroTop !== f) return;
    const b = el("button", "di-per" + (dscFiltroTop === f ? " ativa" : ""), t("dsc_f_" + f, { n: conta[f] }));
    b.type = "button";
    b.onclick = () => { dscFiltroTop = f; edPintarModalDisciplina(nome); };
    filtros.append(b);
  });
  const passa = (i) => dscFiltroTop === "estudar" ? !i.feito : dscFiltroTop === "feitos" ? i.feito
    : dscFiltroTop === "semana" ? !i.feito && i.semana === 1 : dscFiltroTop === "semmat" ? !dscMaterialDoTopico(i).tipos.length : true;
  const lista = $("dscLista");
  lista.innerHTML = "";
  /* dentro da disciplina, o intocado de maior peso vem primeiro: é a ordem em que se deveria atacar */
  const vis = d.itens.filter(passa).sort((a, b) => (a.feito - b.feito) || (b.bruto - a.bruto));
  vis.forEach((i) => lista.append(edLinhaTopico(i, true)));
  if (!vis.length) lista.append(el("p", "nota", t("dsc_f_vazio")));

  dscPintarRamos(plano, nome);
  if ($("dscRamosDet")) $("dscRamosDet").hidden = !!($("dscRamosBloco") && $("dscRamosBloco").hidden);
  return d;
}

/* o mínimo em texto curto ("40%" / "6 acertos") sem depender da janela de pontuação estar carregada */
function epMinTextoSeg(m) {
  if (!m) return "";
  if (typeof epMinTexto === "function") return epMinTexto(m);
  return m.tipo === "pct" ? m.valor + "%" : m.valor;
}

/* (19.78.0) QUANDO VOCÊ ESTUDOU ESTA DISCIPLINA: o mapa compacto das últimas 8 semanas, só com ela, e o último estudo.
 * "Onde foi o seu tempo (14 dias)" dizia 0%; aqui dá para ver desde quando e em que dias. */
function dscMapaResumo(nome, diario) {
  const hoje = typeof hojeISO === "function" ? hojeISO() : new Date().toISOString().slice(0, 10);
  const meus = (diario || []).filter((x) => x && x.disc === nome && x.d && x.d !== "?" && x.a !== "pendente" && Number(x.m) > 0);
  const ult = meus.reduce((a, x) => (!a || x.d > a ? x.d : a), null);
  const dias = ult ? Math.round((new Date(hoje + "T00:00:00") - new Date(ult + "T00:00:00")) / 86400000) : null;
  const desde = (n) => { const d = new Date(hoje + "T00:00:00"); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
  const soma = (n) => meus.filter((x) => x.d > desde(n)).reduce((a, x) => a + (Number(x.m) || 0), 0);
  return { ultimo: ult, dias, min28: soma(28), min56: soma(56), total: meus.reduce((a, x) => a + (Number(x.m) || 0), 0) };
}
function dscPintarMapa(nome) {
  const ref = $("dscPontos");
  if (!ref || !ref.parentNode) return;
  let cx = $("dscMapa");
  if (!cx) { cx = document.createElement("details"); cx.id = "dscMapa"; cx.className = "dsc-mapa"; ref.parentNode.insertBefore(cx, ref); }
  cx.innerHTML = "";
  const diario = (typeof edDiario !== "undefined" && edDiario) || [];
  const rs = dscMapaResumo(nome, diario);
  const sm = document.createElement("summary");
  sm.textContent = t("dsc_mapa_tit") + " · " + (rs.ultimo
    ? t("dsc_mapa_ult", { d: rs.ultimo.split("-").reverse().join("/"), n: rs.dias, h4: horasTexto(rs.min28), h8: horasTexto(rs.min56) })
    : t("dsc_mapa_nunca"));
  if (rs.dias === null || rs.dias >= 14) sm.className = "dsc-mapa-alerta";
  cx.append(sm);
  const M = mpMapaDoDiario(8, (x) => x.disc === nome);
  /* só esta disciplina: um dia sem ela não é "dia sem estudo" — sem a borda vermelha */
  cx.append(mpMini(M, { legenda: t("dsc_mapa_leg"), semFalta: true }));
}

function dscPintarMateriais(d, mats) {
  const det = $("dscMateriais");
  if (!det) return;
  const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
  const aberto = det.open;
  det.innerHTML = "";
  const n = (tp) => mats.filter((x) => x.m.tipos.indexOf(tp) >= 0).length;
  const cartoes = mats.reduce((a, x) => a + (typeof matContarCartoes === "function" ? matContarCartoes(x.m.chave) : 0), 0);
  const questoes = mats.reduce((a, x) => a + (typeof qsContarDoTopico === "function" ? qsContarDoTopico(x.m.chave) : 0), 0);
  const sum = el("summary", "", t("dsc_mat_tit"));
  sum.append(el("span", "dsc-mat-cont", t("dsc_mat_cont", { r: n("resumo"), t: mats.length, c: cartoes, q: questoes, l: n("lei"), j: n("juris") })));
  det.append(sum);
  /* ver na estante, já filtrada pela disciplina */
  const ver = el("button", "btn-min", t("dsc_mat_ver"));
  ver.type = "button";
  ver.onclick = () => dscVerMateriais(d.nome);
  det.append(ver);
  const tipo = (tp, rot, criar) => {
    const faltam = mats.filter((x) => x.m.tipos.indexOf(tp) < 0);
    const lin = el("div", "dsc-mat-lin");
    lin.append(el("span", "dsc-mat-rot", rot), el("span", "dsc-mat-falta", faltam.length ? t("dsc_mat_faltam", { n: faltam.length, t: mats.length }) : t("dsc_mat_todos")));
    if (faltam.length) {
      const tops = el("div", "dsc-mat-tops");
      faltam.slice(0, 5).forEach((x) => {
        const tl = el("div", "dsc-mat-top");
        tl.append(el("span", "", x.i.nome));
        criar.forEach(([chaveRot, fn]) => {
          const b = el("button", "btn-min", t(chaveRot));
          b.type = "button";
          b.onclick = () => { $("dlgDisciplina").close(); fn(x); };
          tl.append(b);
        });
        tops.append(tl);
      });
      if (faltam.length > 5) tops.append(el("span", "dsc-mat-falta", t("dsc_mat_mais", { n: faltam.length - 5 })));
      lin.append(tops);
    }
    det.append(lin);
  };
  const abrir = (x) => { if (typeof matAbrirEditor === "function") matAbrirEditor(x.i, "ler"); };
  const resumoIA = (x) => { if (typeof riaAbrirDoTopico === "function") riaAbrirDoTopico(x.i.disciplina, x.i.nome, x.m.chave); else abrir(x); };
  tipo("resumo", t("dsc_mat_resumo"), [["dsc_mat_resumo_ia", resumoIA], ["dsc_mat_abrir", abrir]]);
  tipo("cartoes", t("dsc_mat_cartoes"), [["dsc_mat_abrir", abrir]]);
  tipo("questoes", t("dsc_mat_questoes"), [["dsc_mat_abrir", abrir]]);
  det.open = aberto;
}

/* "ver na estante": o modo Material, com a busca pela disciplina */
function dscVerMateriais(nome) {
  try { $("dlgDisciplina").close(); } catch (e) {}
  if (typeof trocarModo === "function") trocarModo("material");
  const b = $("matBusca");
  if (b) { b.value = nome; try { b.dispatchEvent(new Event("input")); } catch (e) {} }
}

/* Abre a disciplina no painel e leva o olho até ela. Só expandir não basta:
 * com dezessete cartões, o que abriu pode estar fora da tela. */
/* Rolar até o cartão era pior que não fazer nada: o usuário perdia o lugar
 * onde estava e ainda tinha de achar o que abriu. A disciplina passa a ter
 * uma janela própria, com o panorama dela — e fechar devolve a tela intacta. */
/* Clicar no nome da disciplina numa linha da AGENDA DO TOPO (que junta todos os editais): o painel da disciplina lê o
 * edital ABERTO, e ali pode não haver nenhum (ou ser outro). Então a linha abre primeiro o edital DELA — o mesmo gesto
 * de "abrir" do hub, que salva o que estava aberto — e só depois o painel. Com o edital certo já aberto, não recarrega
 * nada (o texto que estiver sendo editado fica como está). */
function edAbrirDisciplinaDaLinha(i) {
  const aberto = (typeof edAberto === "function") ? edAberto() : null;
  if (i.edital && (!aberto || String(aberto.id) !== String(i.edital)) && typeof hubAbrirEdital === "function") {
    hubAbrirEdital(i.edital);
  }
  abrirDisciplina(i.disciplina);
}

function abrirDisciplina(nome) {
  dscFiltroTop = "todos";
  const d = edPintarModalDisciplina(nome);
  if (!d) return;
  /* (19.70.0) o menu ⋯: abre e fecha; fora dele, fecha */
  const menu = $("dscMenu"), mb = $("btnDscMenu");
  const fecharMenu = () => { if (menu) menu.hidden = true; if (mb) mb.setAttribute("aria-expanded", "false"); };
  fecharMenu();
  if (mb) mb.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); const abre = menu.hidden; menu.hidden = !abre; mb.setAttribute("aria-expanded", abre ? "true" : "false"); };
  if ($("dlgDisciplina") && !$("dlgDisciplina").dataset.menuLigado) {
    $("dlgDisciplina").dataset.menuLigado = "1";
    $("dlgDisciplina").addEventListener("click", (ev) => { const m = $("dscMenu"); if (m && !m.hidden && !m.contains(ev.target) && ev.target !== $("btnDscMenu")) { m.hidden = true; $("btnDscMenu").setAttribute("aria-expanded", "false"); } });
  }
  if ($("btnDscX")) $("btnDscX").onclick = () => $("dlgDisciplina").close();
  if ($("btnDscPontua")) $("btnDscPontua").onclick = () => { fecharMenu(); $("dlgDisciplina").close(); if (typeof epAbrir === "function") epAbrir(); };
  if ($("btnDscExcluir")) $("btnDscExcluir").onclick = () => {
    fecharMenu();
    $("dlgDisciplina").close();
    ndExcluir(d.nome);
  };
  abrirModal("dlgDisciplina");
  reg("EDITAL-DISCIPLINA", "panorama aberto: " + nome,
      d.fatia + "% da prova, " + d.intocados + " intocados");
}

/* =====================================================================
 * O PAINEL DOS MÍNIMOS
 *
 * Desenho pensado para uma leitura só, de relance, respondendo na ordem:
 *
 *   1. Estou em risco? — a cor e o rótulo do bloco.
 *   2. Quanto falta?   — a distância entre a barra e a linha do corte.
 *   3. Onde estudar?   — as disciplinas do bloco, listadas.
 *
 * A escolha visual que faz o painel funcionar é a LINHA DO CORTE
 * desenhada dentro da própria barra. Duas barras lado a lado (coberto e
 * mínimo) obrigam a comparar dois comprimentos, e comparar comprimentos
 * separados é justamente o que o olho faz mal. Com a linha por cima, a
 * pergunta vira binária: a barra passou do risco, ou não passou.
 *
 * A ordem é a do risco, não a do edital: o bloco em que você pode ser
 * eliminado vem primeiro, mesmo sendo o menor da prova.
 * ================================================================== */
/* =====================================================================
 * (19.54.0) A CONFERÊNCIA DO EDITAL: O QUE AINDA FALTA CADASTRAR
 *
 * O caso real: o ISS Caruaru elimina quem fizer menos de 2 de 5 em Raciocínio Lógico ou Informática, mas o edital no
 * app não tinha nota mínima nenhuma — e a IA, sem saber, sugeriu zerar as duas. E os pesos eram estimativas de 1 a 5:
 * Português valia 22% da prova (20 de 90 pontos) e o app contava 17%. Nenhuma tela dizia que faltava algo.
 * Agora, enquanto faltar, o edital mostra uma lista de conferência com dois itens:
 *   · PONTOS DE CORTE — nenhum bloco com "| minimo: …";
 *   · PESOS DO EDITAL — a fatia da prova é estimada (alguma disciplina sem "10q"/"20p").
 * Cada item diz o que se perde sem ele, traz o exemplo com as SUAS disciplinas (para copiar) e um "o edital não tem
 * isso" que o tira da lista, guardado por edital. A agenda mostra uma linha por edital pendente, com "conferir".
 * ===================================================================== */
const ED_CONF_CHAVE = "eac_ed_conferencia";
function edConfLer() { try { const v = JSON.parse(localStorage.getItem(ED_CONF_CHAVE) || "{}"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } }
function edConfDispensar(id, item) {
  const v = edConfLer();
  v[id] = Object.assign({}, v[id] || {}, { [item]: new Date().toISOString().slice(0, 10) });
  try { localStorage.setItem(ED_CONF_CHAVE, JSON.stringify(v)); } catch (e) {}
  try { reg("EDITAL", "conferência do edital: " + item + " dispensado", id); } catch (e) {}
}
/* o que falta neste edital: ["corte", "pesos"] (sem os que a pessoa disse que o edital não tem) */
function edConfPendencias(r, plano, id) {
  const disp = (edConfLer()[id]) || {};
  const out = [];
  const temCorte = ((r && r.blocos) || []).some((b) => b.minimo);
  if (!temCorte && !disp.corte) out.push("corte");
  if (plano && !plano.fatiaExata && !disp.pesos) out.push("pesos");
  /* (19.57.0) a discursiva: ninguém respondeu ainda se o concurso tem (em "⚖ Pontuação e cortes") */
  if (!(r && r.cfg && r.cfg.discursiva) && !disp.discursiva) out.push("discursiva");
  return out;
}
function edConfExemplo(item, r) {
  const ds = ((r && r.disciplinas) || []).filter((d) => !d.inativa).map((d) => d.nome);
  const d1 = ds[0] || "Disciplina 1", d2 = ds[1] || "Disciplina 2";
  if (item === "corte") return ["& " + t("ed_conf_ex_bloco1") + " | minimo: 50%", "@ " + d1 + " :: …", "   (+ os tópicos, como estão)", "& " + d2 + " | minimo: 40%", "@ " + d2 + " :: …"].join("\n");
  if (item === "discursiva") return "# discursiva | pontos: 40 | objetiva: 90 | minimo: 50% | linhas: 25-30 | disciplinas: " + d1;
  return ["@ " + d1 + " :: 10q", "@ " + d2 + " :: 20p"].join("\n");
}
function edConferenciaEdital(r, plano, id) {
  const pend = edConfPendencias(r, plano, id);
  if (!pend.length) return null;
  const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
  const cx = el("div", "ed-caixa ed-conf");
  cx.id = "edConferencia";
  cx.append(el("div", "ed-caixa-tit ed-conf-tit", t("ed_conf_tit", { n: pend.length })));
  cx.append(el("p", "nota", t("ed_conf_sub")));
  pend.forEach((item) => {
    const it = el("div", "ed-conf-item");
    it.id = "edConf_" + item;
    it.append(el("div", "ed-conf-nome", "☐ " + t("ed_conf_" + item + "_tit")));
    it.append(el("p", "ed-conf-pq", t("ed_conf_" + item + "_pq")));
    /* (19.58.0) "pesos estimados" diz QUAIS disciplinas ainda estão sem o número do edital: basta uma para o aviso ficar */
    if (item === "pesos") {
      const falta = ((r && r.disciplinas) || []).filter((d) => !d.inativa && !(d.abs > 0)).map((d) => d.nome);
      if (falta.length) { const pf = el("p", "ed-conf-falta", t("ed_conf_pesos_faltam", { n: falta.length, l: falta.join(", ") })); pf.id = "edConfPesosFaltam"; it.append(pf); }
      /* (19.61.0) com o total da objetiva, o app já divide o que sobra entre elas — dito aqui */
      if (plano && plano.fatiaHibrida) {
        const h = plano.fatiaHibrida;
        const ph = el("p", "nota", t("ed_conf_pesos_hibrida", { t: h.total, n: h.numeradas, r: Math.round(h.resto) }));
        ph.id = "edConfPesosHibrida"; it.append(ph);
      }
    }
    const det = el("details", "ed-conf-como");
    det.append(el("summary", "", t("ed_conf_como")));
    det.append(el("p", "nota", t("ed_conf_" + item + "_como")));
    const ex = edConfExemplo(item, r);
    det.append(el("pre", "ed-conf-ex", ex));
    const bc = el("button", "btn-min", t("ed_conf_copiar"));
    bc.type = "button";
    bc.onclick = () => { try { if (navigator.clipboard) navigator.clipboard.writeText(ex).catch(() => {}); toastMsg(t("ed_conf_copiado"), 3000); } catch (e) {} };
    det.append(bc);
    it.append(det);
    /* (19.55.0) o caminho simples primeiro: a janela de perguntas, sem mexer no texto */
    const bf = el("button", "btn-min btn-min-ok", t("ed_conf_resolver"));
    bf.type = "button";
    bf.id = "btnEdConfResolver_" + item;
    bf.onclick = () => { if (typeof epAbrir === "function") epAbrir(); };
    it.insertBefore(bf, det);
    const bd = el("button", "btn-min ed-conf-nao", t("ed_conf_" + item + "_nao"));
    bd.type = "button";
    bd.id = "btnEdConfNao_" + item;
    bd.title = t("ed_conf_nao_tip");
    bd.onclick = () => { edConfDispensar(id, item); try { if (typeof edRender === "function") edRender(); } catch (e) {} try { if (typeof hubPintarAgenda === "function") hubPintarAgenda(); } catch (e) {} cx.remove && cx.remove(); };
    it.append(bd);
    cx.append(it);
  });
  return cx;
}

function edPintarBlocos(plano) {
  if (typeof edDiagRiscos !== "undefined") edDiagRiscos = 0;
  const blocos = (plano && plano.blocos) || [];
  const comMin = blocos.filter((b) => b.minPct !== null);
  /* (19.71.0) a discursiva também tem corte: entra no painel (e sozinha já justifica o painel) */
  let rd = null;
  try { rd = typeof edRiscoDiscursiva === "function" ? edRiscoDiscursiva(plano, typeof editalAtual !== "undefined" ? editalAtual : "") : null; } catch (e) { rd = null; }
  if (rd && rd.minPct === null && !rd.corrigida) rd = null;
  if (!comMin.length && !rd) return null;

  const cx = document.createElement("div");
  cx.className = "ed-caixa ed-min-cx";

  /* (19.71.0) o NOME do painel é o que ele faz; o estado vem logo abaixo, em destaque */
  const nome = document.createElement("div");
  nome.className = "ed-caixa-tit ed-min-nome-painel";
  nome.textContent = t("ed_min_painel_tit");
  cx.append(nome);
  const emRisco = comMin.filter((b) => b.abaixo).length + (rd && rd.abaixo ? 1 : 0);
  /* (19.95.0) o número na aba Diagnóstico */
  if (typeof edDiagRiscos !== "undefined") edDiagRiscos = emRisco;
  const totalCortes = comMin.length + (rd ? 1 : 0);
  const tit = document.createElement("div");
  tit.className = "ed-min-estado-painel" + (emRisco ? " ed-min-alerta" : " ed-min-tudo-ok");
  tit.textContent = emRisco
    ? t("ed_min_tit_risco", { n: emRisco, t: totalCortes })
    : t("ed_min_tit_ok", { n: totalCortes });
  cx.append(tit);

  /* (19.94.0) o botão "ajustar pontuação e cortes" daqui saiu: era o mesmo "⚖ Pontuação e cortes" da bancada, que fica
   * sempre à vista logo acima */

  const sub = document.createElement("p");
  sub.className = "nota";
  /* A RESSALVA VEM JUNTO, não escondida numa ajuda: o mínimo do edital é
   * de ACERTOS e a barra mede COBERTURA. Estar acima da linha é condição
   * necessária, não suficiente — e prometer o contrário seria pior que
   * não ter o painel. */
  sub.textContent = t("ed_min_ajuda");
  cx.append(sub);

  /* risco primeiro, depois apertado, depois o resto — e dentro de cada
   * grupo, o que vale mais na prova na frente */
  const ordem = comMin.slice().sort((a, b) =>
    (b.abaixo ? 2 : b.apertado ? 1 : 0) - (a.abaixo ? 2 : a.apertado ? 1 : 0)
    || b.fatia - a.fatia);

  ordem.forEach((b) => {
    const li = document.createElement("div");
    li.className = "ed-min-bloco"
      + (b.abaixo ? " ed-min-abaixo" : (b.apertado ? " ed-min-apertado" : ""));

    const cab = document.createElement("div");
    cab.className = "ed-min-cab";
    const nm = document.createElement("span");
    nm.className = "ed-min-nome";
    nm.textContent = b.nome;
    const est = document.createElement("span");
    est.className = "ed-min-estado";
    est.textContent = b.abaixo ? t("ed_min_abaixo")
      : (b.apertado ? t("ed_min_apertado") : t("ed_min_ok"));
    cab.append(nm, est);
    li.append(cab);

    /* A BARRA COM A LINHA DO CORTE POR CIMA. */
    const barra = document.createElement("div");
    barra.className = "ed-min-barra";
    const fill = document.createElement("div");
    fill.className = "ed-min-fill";
    fill.style.width = Math.min(100, b.pct) + "%";
    const corte = document.createElement("div");
    corte.className = "ed-min-corte";
    corte.style.left = Math.min(100, b.minPct) + "%";
    corte.title = t("ed_min_corte", { p: b.minPct });
    barra.append(fill, corte);
    barra.title = t("ed_min_barra", { c: b.pct, m: b.minPct, n: b.nome });
    li.append(barra);

    const num = document.createElement("div");
    num.className = "ed-min-num";
    num.textContent = t("ed_min_num", {
      c: b.pct, m: b.minPct, f: b.feitos, tt: b.topicos, fatia: b.fatia });
    li.append(num);

    /* O ACERTO DO BLOCO, quando há questões que o sustentem — e SEMPRE
     * em linha própria, nunca somado à cobertura. Cobrir 100% e acertar
     * 40% é uma situação real, e a média dos dois descreveria alguém que
     * não existe. */
    if (b.acerto !== null && b.acerto !== undefined) {
      const ac = document.createElement("div");
      ac.className = "ed-min-acerto"
        + (b.acertoAbaixo ? " abaixo" : (b.acertoApertado ? " apertado" : ""));
      ac.textContent = t("ed_min_acerto", {
        a: b.acerto, m: b.minPct, meta: b.metaAcerto, n: b.acertoAmostra });
      li.append(ac);
    } else if (b.minPct !== null) {
      const ac = document.createElement("div");
      ac.className = "nota ed-min-semacerto";
      ac.textContent = t("ed_min_sem_acerto", { n: ED_AMOSTRA_MINIMA });
      li.append(ac);
    }

    /* ONDE ESTUDAR: as disciplinas do bloco, uma linha cada, com os DOIS
     * números. Antes era só uma lista de nomes separada por vírgula: o
     * painel dizia que havia risco e não dizia de quê, e com quatro
     * disciplinas dentro isso não é informação, é um enigma. */
    const dl = document.createElement("div");
    dl.className = "ed-min-linhas";
    (b.linhas || []).forEach((L) => {
      const ln = document.createElement("div");
      ln.className = "ed-min-linha"
        + (L.acertoAbaixo ? " abaixo" : (L.acertoApertado ? " apertado" : ""));
      const nm2 = document.createElement("button");
      nm2.type = "button";
      nm2.className = "ed-item-disc-link";
      nm2.textContent = L.nome;
      nm2.title = t("ed_abrir_disc", { d: L.nome });
      nm2.onclick = (ev) => { ev.stopPropagation(); abrirDisciplina(L.nome); };

      const cob = document.createElement("span");
      cob.className = "ed-min-cel";
      cob.textContent = t("ed_min_l_cob", { c: L.cobertura });
      cob.title = t("ed_min_l_cob_aj");

      const acc = document.createElement("span");
      acc.className = "ed-min-cel"
        + (L.acertoAbaixo ? " ruim" : (L.seguro ? " bom" : ""));
      acc.textContent = L.acerto === null ? t("ed_min_l_sem")
        : t("ed_min_l_ac", { a: L.acerto, n: L.acertoAmostra });
      acc.title = L.acerto === null
        ? t("ed_min_sem_acerto", { n: ED_AMOSTRA_MINIMA })
        : t("ed_min_l_ac_aj", { n: L.acertoAmostra });

      ln.append(nm2, cob, acc);
      /* o percentual anotado de cabeça vem à parte, com o nome dele: sem
       * isso, ou ele some (perdendo o dado) ou vira acerto contado
       * (mentindo sobre a origem) */
      if (L.acertoAnotado !== null && L.acertoAnotado !== undefined) {
        const an = document.createElement("span");
        an.className = "ed-min-cel anotado";
        an.textContent = t("ed_min_l_anotado", { a: L.acertoAnotado });
        an.title = t("ed_min_l_anotado_aj");
        ln.append(an);
      }
      dl.append(ln);
    });
    li.append(dl);

    cx.append(li);
  });
  if (rd) cx.append(edPintarRiscoDiscursiva(rd));
  return cx;
}

/* (19.71.0) a linha da DISCURSIVA no painel de riscos: a mesma barra com a linha do corte (cobertura das disciplinas em
 * que ela cai × mínimo), o treino de escrita e o "só os N primeiros são corrigidos" */
function edPintarRiscoDiscursiva(rd) {
  const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
  const li = el("div", "ed-min-disc" + (rd.abaixo ? " ed-min-abaixo" : (rd.apertado ? " ed-min-apertado" : "")));
  const cab = el("div", "ed-min-cab");
  cab.append(el("span", "ed-min-nome", t("ed_min_disc_nome")),
    el("span", "ed-min-estado", rd.minPct === null ? t("ed_min_disc_sem_min") : rd.abaixo ? t("ed_min_abaixo") : rd.apertado ? t("ed_min_apertado") : t("ed_min_ok")));
  li.append(cab);
  if (rd.minPct !== null) {
    const barra = el("div", "ed-min-barra");
    const fill = el("div", "ed-min-fill"); fill.style.width = Math.min(100, rd.cobertura) + "%";
    const corte = el("div", "ed-min-corte"); corte.style.left = Math.min(100, rd.minPct) + "%";
    barra.append(fill, corte);
    li.append(barra);
  }
  li.append(el("div", "ed-min-num", t("ed_min_disc_num", { c: rd.cobertura, m: rd.minPct === null ? "—" : rd.minPct, s: rd.share, d: rd.disciplinas.join(", ") || "—" })));
  const tr = el("div", "ed-min-acerto" + (rd.semTreino ? " abaixo" : rd.treinos < 2 ? " apertado" : ""));
  tr.textContent = rd.semTreino ? t("ed_min_disc_sem_treino") : t("ed_min_disc_treino", { n: rd.treinos });
  li.append(tr);
  if (rd.linhas && rd.linhas.max) li.append(el("div", "nota", t("ed_min_disc_linhas2", { l: edLinhasTxt(rd.linhas) })));
  if (rd.corrigida) li.append(el("div", "nota ed-min-disc-corr", t("ed_min_disc_corrigida", { n: rd.corrigida })));
  return li;
}

/* "O plano tem problemas de leitura — os números abaixo são provisórios": a faixa que vai em cima de tudo o que é CALCULADO
 * (risco de eliminação, buracos, Raio-X). Antes, o app calculava sobre texto errado e mostrava o resultado com a mesma
 * autoridade de um plano limpo. `opc.semBotao`: o Raio-X não tem como abrir o diagnóstico do edital aberto. */
function edTextoDoMotivoLeitura(m) {
  const l = (m.nomes || []).slice(0, 3).join(", ");
  return t("ed_leit_m_" + m.id, { n: m.n, l });
}
function edAvisoLeitura(r, opc) {
  const q = edQualidadeLeitura(r);
  /* a OPTATIVA SEM ESCOLHA também deixa o plano provisório (as duas contam) — mas não é "problema de leitura" */
  const pend = typeof edEscolhasPendentes === "function" ? edEscolhasPendentes(r) : [];
  const motivos = q.motivos.concat(pend.length ? [{ id: "escolha", n: pend.length, nomes: pend.map((g) => g.nome) }] : []);
  if (!motivos.length) return null;
  const grave = q.motivos.some((m) => m.id === "prompt" || m.id === "modelo" || m.id === "cru");
  const cx = document.createElement("div");
  cx.className = "ed-aviso-leitura " + (grave ? "leit-grave" : "leit-leve");
  cx.setAttribute("role", "alert");
  const tit = document.createElement("div");
  tit.className = "ed-aviso-leitura-tit";
  tit.textContent = t(q.provisorio ? "ed_leit_tit" : "ed_leit_tit_escolha");
  const sub = document.createElement("div");
  sub.className = "ed-aviso-leitura-sub";
  sub.textContent = motivos.map(edTextoDoMotivoLeitura).join(" · ");
  cx.append(tit, sub);
  if (!(opc && opc.semBotao)) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "btn-min"; b.textContent = t("ed_leit_ver");
    b.onclick = () => edRevisaoAbrir();
    cx.append(b);
  }
  return cx;
}

/* AS OPTATIVAS: "escolha uma destas" — a escolha vai para o CABEÇALHO do texto (edDefinirEscolha), que é a fonte única */
function edEscolherOptativa(grupo, nome) {
  $("editalTexto").value = edDefinirEscolha($("editalTexto").value, grupo, nome);
  reg("EDITAL", "optativa escolhida", grupo + " = " + (nome || "(nenhuma)"));
  edRender();
}

function edPintarOptativas(r) {
  const cx = $("edOptativas");
  if (!cx) return;
  cx.innerHTML = "";
  const gs = edOptativas(r);
  cx.hidden = !gs.length;
  gs.forEach((g) => {
    const lin = document.createElement("div");
    lin.className = "ed-opt-lin";
    const tit = document.createElement("span");
    tit.className = "ed-opt-tit";
    tit.textContent = t("ed_opt_tit", { g: g.nome });
    tit.title = t("ed_opt_aj");
    const sel = document.createElement("select");
    sel.className = "ed-opt-sel";
    sel.title = t("ed_opt_aj");
    const o0 = document.createElement("option");
    o0.value = ""; o0.textContent = t("ed_opt_nenhuma");
    sel.append(o0);
    g.opcoes.forEach((nome) => {
      const o = document.createElement("option");
      o.value = nome; o.textContent = nome;
      sel.append(o);
    });
    sel.value = g.escolhida;
    sel.onchange = () => edEscolherOptativa(g.nome, sel.value);
    const st = document.createElement("span");
    st.className = "ed-opt-st " + (g.escolhida ? "ok" : "pend");
    st.textContent = g.escolhida
      ? t("ed_opt_fora", { q: g.opcoes.filter((n) => n !== g.escolhida).join(", ") })
      : t("ed_opt_pendente", { n: g.opcoes.length });
    lin.append(tit, sel, st);
    cx.append(lin);
  });
}

function edPintarPainel(r, plano) {
  try { vrAtualizarBotao(); } catch (e) {}
  const box = $("edPainel");
  box.innerHTML = "";
  if (!plano.total) {
    const p = document.createElement("div");
    p.className = "esq-vazio"; p.textContent = t("ed_vazio");
    box.append(p); return;
  }

  /* -------- topo: progresso e contagem regressiva -------- */
  const topo = document.createElement("div");
  topo.className = "ed-topo";
  const nome = document.createElement("div");
  nome.className = "ed-topo-nome";
  nome.textContent = r.cfg.concurso || t("ed_sem_nome");
  /* A barra e os dois quadros ESTUDADO/REVISADO saíram daqui na v8.71:
   * eram os mesmos números do bloco de acompanhamento, logo acima, em
   * outro formato. Dois lugares mostrando o mesmo dado acabam divergindo,
   * e quando divergem ninguém sabe qual acreditar. O topo fica com o que
   * só ele tem: a identidade do edital. */
  /* (19.217.0) O DIAGNÓSTICO ENXUTO. O nome do edital já está no seletor, logo acima das portas, e a linha "últimos 7
   * dias" repetia o diário, que tem botão próprio no topo: os dois saíram. O nome só fica sem o seletor (o texto solto
   * na bancada, sem edital da lista aberto). A aba é o plano até a prova — cortes, buracos e ritmo; o tópico a tópico e
   * o tempo por assunto moram nas portas. */
  const comSeletor = typeof edAberto === "function" && !!edAberto();
  if (!comSeletor) topo.append(nome);
  /* O aviso que dá o recado do painel inteiro: quando a contagem de tópicos
   * anda muito à frente do peso, o esforço está indo para o lado leve. */
  const pctTop = plano.total ? Math.round((plano.feitos / plano.total) * 100) : 0;
  if (plano.feitos >= 5 && pctTop - plano.peso.pctFeito >= 10) {
    const al = document.createElement("div");
    al.className = "ed-alerta-peso";
    al.textContent = t("ed_desalinhado", { top: pctTop, peso: plano.peso.pctFeito });
    topo.append(al);
  }
  /* "esta semana: 82 tópicos · 59h45" saiu: é exatamente o que o cabeçalho
   * da agenda, no topo da tela, já diz — e com o escopo certo (todos os
   * editais), enquanto aqui era só deste. */
  if (topo.children.length) box.append(topo);

  /* -------- plano com problemas de leitura: avisa ANTES de tudo o que é calculado -------- */
  const avLeit = edAvisoLeitura(r);
  if (avLeit) box.append(avLeit);

  /* -------- os mínimos por bloco, LOGO ABAIXO DA IDENTIDADE --------
   * Vem antes de tudo o que fala de peso, e de propósito: peso é uma
   * questão de quanto você pontua, mínimo é uma questão de você ser ou
   * não eliminado. Quem lê a tela de cima para baixo tem de encontrar a
   * eliminação primeiro. */
  const pBloc = edPintarBlocos(plano);
  if (pBloc) box.append(pBloc);
  /* (19.54.0) a conferência do edital: pontos de corte e pesos que ainda faltam cadastrar */
  const pConf = edConferenciaEdital(r, plano, typeof editalAtual !== "undefined" ? editalAtual : "");
  if (pConf) box.append(pConf);

  /* -------- esta semana MORA NO TOPO --------
   * Até a v8.69 existiam DUAS "Agenda da semana": esta, do edital aberto, e
   * a do topo, que junta os editais. Duas listas com o mesmo nome e números
   * diferentes — a de cima somava 82 tópicos de todos os concursos, esta
   * somava os deste. Quem olha não tem como saber qual está certa, e passa
   * a não confiar em nenhuma. Era o mesmo defeito das horas por semana,
   * quando o campo e o controle deslizante discordavam.
   *
   * Ficou uma só, no topo, porque a semana é uma só. O que esta tinha de
   * próprio — ver só o edital aberto — virou um filtro lá em cima. */

  /* -------- (19.69.0) ONDE ESTÃO OS BURACOS + O MAPA DAS DISCIPLINAS, NUMA TABELA SÓ --------
   * Eram duas caixas com as MESMAS linhas: "onde estão os buracos" (feito · vale · falta · 1º, só as 6 com lacuna) e,
   * logo abaixo, o mapa recolhido (peso · feito · vale · 1º, todas, com a ordem trocável). Agora uma tabela com tudo:
   * o resumo do edital no topo, a ordem (lacuna · fatia · edital) e as colunas peso · feito · vale · falta · 1º. A
   * falta continua sendo a ordem padrão — é ela que diz onde estão os buracos. Com muitas disciplinas, mostra as 8
   * primeiras e "ver todas". Os números ganharam coluna própria e largura fixa: "17%58%" grudados não acontece mais. */
  const pan = panoramaDisciplinas(plano);
  if (pan.length) {
    const cxm = document.createElement("div");
    /* "edm-caixa" continua: é por ela que os testes (e quem mais precisar) acham esta tabela */
    cxm.className = "ed-caixa edm-caixa lac-caixa";
    const topo = document.createElement("div");
    topo.className = "lac-topo";
    const h2 = document.createElement("div");
    h2.className = "ed-caixa-tit";
    h2.textContent = t("ed_lacunas_tit");
    const resumo = document.createElement("span");
    resumo.className = "edm-resumo";
    const totalTopicos = pan.reduce((a, d) => a + d.total, 0);
    resumo.textContent = t("edm_resumo", { n: pan.length, t: totalTopicos, p: plano.peso.pctFeito });
    topo.append(h2, resumo);
    cxm.append(topo);
    const s2 = document.createElement("div");
    s2.className = "ed-caixa-sub";
    s2.textContent = t("ed_lacunas_sub");
    cxm.append(s2);

    const ordemBar = document.createElement("div");
    ordemBar.className = "edm-ordem";
    [["lacuna", "edm_ordem_lacuna"], ["fatia", "edm_ordem_fatia"], ["edital", "edm_ordem_edital"]].forEach(([chave, k]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "di-per" + (edMapaOrdem === chave ? " ativa" : "");
      b.textContent = t(k);
      b.onclick = () => { edMapaOrdem = chave; edRender(); };
      ordemBar.append(b);
    });
    cxm.append(ordemBar);

    /* "lacuna" é o padrão de panoramaDisciplinas (edital.js) — pan já vem nessa ordem */
    let ordenadas = pan;
    if (edMapaOrdem === "fatia") ordenadas = pan.slice().sort((a, b) => b.fatia - a.fatia);
    else if (edMapaOrdem === "edital") {
      const linhaDe = {};
      r.disciplinas.forEach((d) => { linhaDe[d.nome] = d.linha; });
      ordenadas = pan.slice().sort((a, b) => (linhaDe[a.nome] || 0) - (linhaDe[b.nome] || 0));
    }

    /* COLUNAS ALINHADAS, com o cabeçalho na MESMA grade da linha (definidas uma vez só no CSS) */
    const cab = document.createElement("div");
    cab.className = "lac-cab";
    [["ed_lac_col_disc", ""], ["ed_lac_col_peso", "lac-num"], ["ed_lac_col_feito", "lac-num"],
     ["ed_lac_col_vale", "lac-num"], ["ed_lac_col_falta", "lac-num"], ["ed_lac_col_prior", "lac-num"]].forEach(([k, cls]) => {
      const c = document.createElement("span");
      c.className = "lac-cab-c " + cls;
      c.textContent = t(k);
      c.title = t(k + "_ajuda");
      cab.append(c);
    });
    cxm.append(cab);

    const LIMITE = 8;
    const visiveis = edMapaAberto || ordenadas.length <= LIMITE ? ordenadas : ordenadas.slice(0, LIMITE);
    visiveis.forEach((d) => {
      const li = document.createElement("button");
      li.type = "button";
      li.className = "lac-linha edm-linha" + (d.lacuna > 0 ? "" : " lac-completa");
      li.onclick = () => abrirDisciplina(d.nome);
      li.title = t("ed_lac_val_ajuda", { d: d.nome, l: d.lacuna, f: d.fatia });
      const nm = document.createElement("span");
      nm.className = "lac-nome edm-nome"; nm.textContent = d.nome;
      const pesoEl = document.createElement("span");
      pesoEl.className = "lac-num edm-peso";
      pesoEl.textContent = String(d.peso);
      pesoEl.title = t("ed_peso_n", { n: d.peso });
      /* a barra e o número do progresso na MESMA coluna: a barra para a leitura de relance, o número para conferir */
      const feito = document.createElement("span");
      feito.className = "lac-num lac-feito edm-feito";
      const ba = document.createElement("div");
      ba.className = "lac-barra";
      const ok = document.createElement("div");
      ok.className = "lac-ok";
      ok.style.width = d.pesoFeito + "%";
      ba.append(ok);
      const pf = document.createElement("i");
      pf.textContent = Math.round(d.pesoFeito) + "%";
      feito.append(ba, pf);
      const vale = document.createElement("span");
      vale.className = "lac-num edm-vale"; vale.textContent = d.fatia + "%";
      /* FALTA é a coluna que explica a ordem padrão; disciplina sem buraco mostra ✓ */
      const falta = document.createElement("span");
      falta.className = "lac-num lac-falta";
      falta.textContent = d.lacuna > 0 ? d.lacuna + "%" : "✓";
      const prior = document.createElement("span");
      prior.className = "lac-num edm-prior" + (d.altaIntocada ? " lac-alerta" : "");
      prior.textContent = d.altaIntocada ? String(d.altaIntocada) : "—";
      li.append(nm, pesoEl, feito, vale, falta, prior);
      cxm.append(li);
    });
    if (ordenadas.length > LIMITE) {
      const mais = document.createElement("button");
      mais.type = "button";
      mais.className = "edm-cab btn-min";
      mais.textContent = edMapaAberto ? t("edm_recolher") : t("edm_ver_todas", { n: ordenadas.length });
      mais.onclick = () => { edMapaAberto = !edMapaAberto; edRender(); };
      cxm.append(mais);
    }
    box.append(cxm);
  }
}

/* O PRÓXIMO TÓPICO DESTA DISCIPLINA.
 * O mesmo critério da agenda — maior peso da disciplina × peso do
 * tópico — restrito ao que ainda não foi feito e não está fora da
 * agenda. Se estiver tudo feito, devolve nulo e o card diz isso. */
function edProximoDa(itens) {
  const livres = (itens || []).filter((i) => !i.feito && !edEstaFora(i.chave));
  if (!livres.length) return null;
  return livres.slice().sort((a, b) => (b.bruto || 0) - (a.bruto || 0))[0];
}

/* Mudar o peso reescreve o TEXTO — nunca um estado paralelo. Enquanto texto
 * e tela puderem divergir, uma das duas está mentindo, e o usuário não tem
 * como saber qual. */
/* As horas moram na linha "#" do texto, igual aos pesos nas linhas "@".
 * Antes o controle mudava só o campo e o edRender seguinte lia o texto e
 * devolvia o valor antigo — arrastar parecia não funcionar, e não funcionava
 * mesmo. Uma fonte da verdade só. */
function edMudarHoras(h) {
  const horas = Math.max(1, Math.min(80, Math.round(Number(h) || 1)));
  const r = lerEdital($("editalTexto").value);
  /* (19.303.0) depois da objetiva, as horas são as da 2ª fase: moram na linha dela */
  if (edFaseAtual(r.cfg).so2) {
    $("editalTexto").value = edCabecalhoTrocar($("editalTexto").value, 2, "horas", horas);
    reg("EDITAL-HORAS", horas + "h por semana (2ª fase)");
    edRender();
    return;
  }
  const L = $("editalTexto").value.split(/\r?\n/);
  const cab = [];
  if (r.cfg.concurso) cab.push(r.cfg.concurso);
  if (r.cfg.prova) cab.push("prova: " + r.cfg.prova);
  cab.push("horas: " + horas);
  /* a data PREVISTA e a ESCOLHA das optativas moram nesta linha e não podem sumir ao mudar as horas */
  if (r.cfg.previsto) cab.push("previsto: " + r.cfg.previsto);
  if (typeof edEscolhasTexto === "function" && edEscolhasTexto(r.cfg.escolhas)) cab.push("escolhas: " + edEscolhasTexto(r.cfg.escolhas));
  /* (19.256.0) só a linha principal: a ficha, a discursiva e a fase 2 ficam como estão */
  const i = L.findIndex((l) => (typeof edLinhaPrincipal === "function" ? edLinhaPrincipal(l) : /^\s*#/.test(l)));
  if (i < 0) L.unshift("# " + cab.join(" | ")); else L[i] = "# " + cab.join(" | ");
  $("editalTexto").value = L.join("\n");
  $("edHoras").value = horas;
  $("edHorasSlider").value = horas;
  reg("EDITAL-HORAS", horas + "h por semana");
  edRender();
}

/* (19.303.0) A DATA TAMBÉM MORA NO TEXTO. O campo só chamava edRender, que lia o texto e devolvia a data antiga: mudar a
 * data por aqui não funcionava. No pré-edital continua como estava (a data de verdade entra pela virada). */
function edMudarProva(valor, fase) {
  const r = lerEdital($("editalTexto").value);
  const tem = (fase === 2 ? r.cfg.fase2 && r.cfg.fase2.prova : r.cfg.prova) || "";
  /* digitando o ano, o campo passa por 0002, 0020, 0202: ainda não é uma data, e redesenhar aqui apagaria o que se digita */
  if (valor && !/^20\d{2}-\d{2}-\d{2}$/.test(valor)) return false;
  const antes = $("editalTexto").value;
  const novo = !valor || valor === tem || r.cfg.fase === "pre" ? antes : edCabecalhoTrocar(antes, fase, "prova", valor);
  if (novo === antes) { edRender(); return false; }
  $("editalTexto").value = novo;
  reg("EDITAL-PROVA", (fase === 2 ? "2ª fase" : "prova") + ": " + (tem || "sem data") + " → " + valor);
  edRender();
  try { hubPintarAgenda(); } catch (e) {}
  toastMsg(t(fase === 2 ? "ed_ok_prova_f2" : "ed_ok_prova", { d: gcDataBr(valor) }), 4000);
  return true;
}

/* Troca o peso no texto. (19.336.0) só o peso: o mínimo que elimina, a confiança do pré-edital e o grupo da optativa,
 * escritos na mesma linha, ficam. E o número de questões do edital ("10q") só sai com o seu "sim": é dado, não palpite,
 * e basta uma disciplina ficar sem ele para a fatia da prova virar estimativa. */
async function edMudarPeso(disc, peso) {
  if (disc.abs > 0) {
    const q = estN(disc.unidade === "p" ? "ed_peso_p" : "ed_peso_q", disc.abs);
    /* só avisa que a conta deixa de ser exata quando hoje ela É exata */
    const exata = !!(montarPlano(lerEdital($("editalTexto").value), {}) || {}).fatiaExata;
    if (!(await uiConfirm(t("ed_peso_num_conf", { n: disc.nome, q, p: peso }) + (exata ? " " + t("ed_peso_num_exata") : ""),
      { ok: t("ed_peso_num_usar", { p: peso }), cancelar: t("ed_peso_num_manter", { q }) }))) {
      reg("EDITAL-PESO", disc.nome, "mantido em " + disc.abs + (disc.unidade || "q"));
      return false;
    }
  }
  const antes = $("editalTexto").value;
  /* a pergunta pode ter ficado aberta enquanto o texto mudava por outro caminho: acha a linha de novo, pelo nome */
  const d = disc.abs > 0 ? lerEdital(antes).disciplinas.find((x) => x.nome === disc.nome) : disc;
  if (!d) { await uiAlert(t("nd_nao_achou", { n: disc.nome })); return false; }
  const novo = edTrocarPeso(antes, d.linha, peso);
  if (novo === antes) return false;
  if (disc.abs > 0) guardarVersao("antes de trocar o número de questões por um peso", antes);
  $("editalTexto").value = novo;
  reg("EDITAL-PESO", disc.nome, (disc.abs > 0 ? disc.abs + (disc.unidade || "q") : disc.peso) + " → " + peso);
  edRender();
  toastMsg(t("ed_peso_trocado", { n: disc.nome, p: peso }), 3000);
  return true;
}

async function edLoteAplicar(marcar) {
  if (!edSelecao.size) return;
  const n = edSelecao.size;
  /* marcar em lote mexe em progresso, que é o dado que não se refaz.
   * Pergunta com o número dentro, não um "tem certeza?" genérico. */
  if (!(await uiConfirm(t(marcar ? "ed_lote_conf" : "ed_lote_conf_des", { n })))) return;
  edSelecao.forEach((chave) => {
    if (marcar) edProgresso[chave] = { e: "feito", d: hojeISO() };
    else delete edProgresso[chave];
  });
  reg("EDITAL", (marcar ? "marcados" : "desmarcados") + " em lote", n + " tópicos");
  edSelecao.clear();
  if (!marcar && typeof edPermitirQueda === "function") edPermitirQueda();
  edSalvar();
  edRender();
  if (typeof hubPintarAgenda === "function") hubPintarAgenda();
  toast(marcar ? "ed_lote_feito_ok" : "ed_colado");
}

/* ------------------------------------------------------------------
 * COLAR O PLANO CORRIGIDO
 * Faltava o outro lado da ponte: o app gerava o prompt e não dizia para
 * onde a resposta volta. Aqui ela volta com CONFERÊNCIA — o número de
 * tópicos antes e depois é comparado, porque a IA resumir um edital de 231
 * linhas é exatamente o que ela faz quando o pedido é longo.
 * ------------------------------------------------------------------ */
/* (19.58.0) conserta a caixa ANTES de conferir: texto copiado da tela do chat e mínimo na linha "@". Avisa o que fez. */
function edConsertarCaixa(ta) {
  if (!ta || typeof edConsertarColagem !== "function") return null;
  const c = edConsertarColagem(ta.value);
  if (!c.mudou) return null;
  ta.value = c.texto;
  const msg = edConsertoTexto(c);
  try { toastMsg(msg, 7000); } catch (e) {}
  try { reg("EDITAL-COLAR", "texto colado consertado", msg); } catch (e) {}
  return c;
}

function edConferirColagem() {
  /* (19.306.0) a resposta de "Pontuação e cortes" colada aqui era recusada como "o edital saiu do PDF": vai para a tela dela */
  const colado = $("edColarTexto").value;
  if (typeof epPareceResposta === "function" && epPareceResposta(colado, $("editalTexto").value)) {
    $("edColarTexto").value = "";
    try { $("dlgEdColar").close(); } catch (e) {}
    epTrazerResposta(colado);
    return null;
  }
  edConsertarCaixa($("edColarTexto"));
  edColarSemaforo();
  const novoTxt = $("edColarTexto").value;
  const av = $("edColarAviso");
  if (!novoTxt.trim()) {
    av.hidden = true;
    /* A SAÍDA ANTECIPADA DEIXAVA A TELA MENTINDO. Com a caixa vazia, o
     * aviso sumia e a lista de "o que some" continuava lá, descrevendo
     * um texto que já não existe — junto com os botões de conserto, que
     * agiriam sobre nada. Apagar o texto tem de apagar tudo o que foi
     * dito sobre ele. */
    edColarPintarLista(null);
    return null;
  }

  /* (19.60.0) resposta "só pesos": compara (e aplica) o plano MESCLADO — os mesmos tópicos, com os pesos novos */
  let efetivo = novoTxt, soPesos = null;
  if (typeof edColarSoPesosResp === "function" && edColarSoPesosResp(novoTxt, $("editalTexto").value)) {
    soPesos = edMesclarPesos($("editalTexto").value, novoTxt);
    if (soPesos.texto) efetivo = soPesos.texto;
  }
  const c = edCompararColagem($("editalTexto").value, efetivo, edProgresso);
  av.hidden = false;
  av.innerHTML = "";
  av.classList.toggle("grave", c.grave || c.vazio || !!(soPesos && soPesos.erro));

  /* A conferência deixou de ser uma frase e virou uma lista. O texto antigo
   * dizia só "perdeu N tópicos" — e não dizia nada quando o número batia,
   * que é justamente o caso perigoso: 3 → 3 tópicos com um deles renomeado
   * apaga a marca de estudado sem aviso nenhum. */
  const linha = (txt, classe) => {
    const d = document.createElement("div");
    d.className = "ed-mud" + (classe ? " " + classe : "");
    d.textContent = txt;
    av.append(d);
    return d;
  };

  linha(t("ed_colar_conf", { a: c.topicosAntes, d: c.topicosDepois,
                             da: c.discAntes, dd: c.discDepois }));
  if (soPesos) {
    if (soPesos.erro) { linha(t("ed_colar_pesos_erro", { e: soPesos.erro }), "perigo"); return Object.assign(c, { novoTxt: efetivo, soPesos }); }
    linha(t("ed_colar_pesos_info", { n: soPesos.casadas }), "ok");
    if (soPesos.faltaram.length) linha(t("ed_colar_pesos_faltaram", { l: soPesos.faltaram.join(", ") }), "aviso");
    if (soPesos.semPar.length) linha(t("ed_colar_pesos_sempar", { l: soPesos.semPar.join(", ") }), "aviso");
    if (soPesos.misto) linha(t("ed_colar_pesos_misto", { l: soPesos.semNumero.join(", ") }), "aviso");
  }

  if (c.suspeito === "prompt") { linha(t("ed_colar_e_o_prompt"), "perigo"); return Object.assign(c, { novoTxt }); }
  if (c.vazio) { linha(t("ed_colar_vazio"), "perigo"); return Object.assign(c, { novoTxt }); }

  /* o dano primeiro: é o único item da lista que não se desfaz */
  if (c.orfaos.length) {
    linha(t("ed_colar_orfaos", { n: c.orfaos.length }), "perigo");
    c.orfaos.slice(0, 6).forEach((o) => linha("· " + o.d + " › " + o.t, "detalhe"));
    if (c.orfaos.length > 6) linha(t("ed_colar_mais", { n: c.orfaos.length - 6 }), "detalhe");
  }
  if (c.discSomem.length)
    linha(t("ed_colar_disc_somem", { l: c.discSomem.slice(0, 4).join(", ") }), "aviso");
  if (c.discSurgem.length)
    linha(t("ed_colar_disc_surgem", { l: c.discSurgem.slice(0, 4).join(", ") }));
  if (c.pesosMudam.length)
    linha(t("ed_colar_pesos", {
      l: c.pesosMudam.slice(0, 4).map((p) => p.nome + " " + p.de + "→" + p.para).join(", "),
    }), "aviso");
  /* DUAS FRASES, DUAS COISAS.
   *
   * "107 tópicos somem" descrevia uma revisão em que nada se perdeu e
   * assustava com razão aparente — dividir "Cassação, anulação,
   * revogação e convalidação" em quatro linhas FAZ o nome antigo deixar
   * de existir, e isso não é perda, é o objetivo.
   *
   * Alarme falso ensina a ignorar o alarme. Então a renomeação vira
   * informação neutra, e a palavra "somem" fica reservada para o que
   * some de verdade. */
  const renomeados = (c.herdados || []).length;
  const perdidos = (c.semHerdeiro || []).length;
  if (renomeados) linha(t("ed_colar_renomeados", { n: renomeados }));
  if (perdidos && !c.orfaos.length)
    linha(t("ed_colar_somem", { n: perdidos }), "aviso");
  /* e o único risco real de uma renomeação: a marca de estudado */
  const marcados = (c.somemDetalhe || []).filter((x) => x.marcado).length;
  if (marcados && !c.orfaos.length)
    linha(t("ed_colar_somem_marcados", { n: marcados }), "perigo");
  edColarPintarLista(c);
  if (c.ignoradas) linha(t("ed_colar_ignoradas", { n: c.ignoradas }), "aviso");
  if (!c.orfaos.length && !c.discSomem.length && !c.pesosMudam.length && !c.somem.length)
    linha(t("ed_colar_sem_perda"), "ok");

  return Object.assign(c, { novoTxt: efetivo, soPesos });
}

/* ------------------------------------------------------------------
 * A LISTA DO QUE SOME — separada em duas, porque são duas coisas.
 *
 * "107 tópicos somem" não é uma informação sobre a qual se possa
 * decidir: aceitar arrisca perder conteúdo, recusar joga fora a revisão
 * inteira. E as duas causas são opostas — dividir uma linha em quatro
 * FAZ o nome antigo sumir, e não perdeu nada.
 * ------------------------------------------------------------------ */
function edColarPintarLista(c) {
  const cx = $("edColarListaCx");
  const box = $("edColarLista");
  if (!cx || !box) return;
  /* "c" nulo é a caixa vazia: some tudo, inclusive as ações */
  const det = (c && c.somemDetalhe) || [];
  cx.hidden = !det.length;
  const bRec = $("btnEdColarRecolocar");
  const bPro = $("btnEdColarPrompt");
  const perdidos = (c && c.semHerdeiro) || [];
  /* A FAIXA INTEIRA aparece com a lista: as três ações só fazem sentido
   * quando há algo que sumiu para conferir. */
  const faixa = $("edColarAcoes");
  if (faixa) faixa.hidden = !det.length;
  /* A EXPLICAÇÃO ACOMPANHA O BOTÃO.
   * Esconder só o botão deixava a frase que o explica sozinha na tela —
   * "Devolve ao texto acima..." sem nada para apertar, descrevendo uma
   * ação que não existe naquele momento. */
  const par = (id, mostrar) => {
    /* pelo ID, não pelo parentNode: depender da forma do HTML amarra o
     * comportamento ao desenho e nenhum teste alcança a relação */
    const el = $(id);
    if (el) el.hidden = !mostrar;
  };
  par("edColarAcaoRecolocar", perdidos.length > 0);
  par("edColarAcaoPrompt", perdidos.length > 0);
  if (bRec) {
    bRec.hidden = !perdidos.length;
    bRec.textContent = t("ed_colar_recolocar", { n: perdidos.length });
  }
  if (bPro) bPro.hidden = !perdidos.length;
  /* copiar a lista serve mesmo quando tudo tem herdeiro: é a conferência */
  par("edColarAcaoCopiar", det.length > 0);
  const bCop = $("btnEdColarCopiarLista");
  if (bCop) bCop.hidden = !det.length;
  if (!det.length) { box.innerHTML = ""; return; }

  const tit = $("edColarListaTit");
  if (tit) {
    tit.textContent = t("ed_colar_lista_tit", {
      h: (c.herdados || []).length, p: perdidos.length });
  }

  box.innerHTML = "";
  const grupo = (rotulo, itens, perdido, explica) => {
    if (!itens.length) return;
    const g = document.createElement("div");
    g.className = "ed-colar-grupo";
    g.textContent = rotulo + " (" + itens.length + ")";
    box.append(g);
    /* O MOTIVO JUNTO DO GRUPO. Sem ele, uma lista de cem linhas
     * intitulada "divididos ou renomeados" ainda parece um problema —
     * a pessoa lê cem nomes desaparecendo e conta com o pior. */
    if (explica) {
      const e = document.createElement("div");
      e.className = "nota ed-colar-grupo-exp";
      e.textContent = explica;
      box.append(e);
    }
    itens.forEach((x) => {
      const li = document.createElement("div");
      li.className = "ed-colar-item" + (perdido ? " perdido" : "");
      const de = document.createElement("span");
      de.className = "de";
      de.textContent = x.d + " › " + x.t;
      li.append(de);
      /* MARCADO COMO ESTUDADO é o que dói: some a linha e some junto a
       * prova de que você já passou por ela */
      if (x.marcado) {
        const m = document.createElement("span");
        m.className = "marca";
        m.textContent = t("ed_colar_marcado");
        li.append(m);
      }
      if (!perdido && x.herdeiros.length) {
        const v = document.createElement("span");
        v.className = "virou";
        v.textContent = t("ed_colar_virou", {
          l: x.herdeiros.map((h) => h.nome).join(" · ") });
        li.append(v);
      }
      box.append(li);
    });
  };
  /* o que não tem para onde ter ido vem PRIMEIRO: é a lista sobre a qual
   * se decide, e enterrá-la depois de noventa divisões legítimas seria
   * escondê-la com aparência de completude */
  grupo(t("ed_colar_g_perdidos"), perdidos, true,
        t("ed_colar_g_perdidos_exp"));
  grupo(t("ed_colar_g_herdados"), (c.herdados || []), false,
        t("ed_colar_g_herdados_exp"));
}

function edColarTextoDaLista(c) {
  const L = [];
  ((c && c.semHerdeiro) || []).forEach((x) => {
    L.push("@ " + x.d + "  >  " + x.t);
  });
  return L.join("\n");
}

/* O CONSERTO MECÂNICO: devolve ao texto colado, na disciplina certa,
 * cada tópico que sumiu sem herdeiro — com o peso e o motivo originais. */
async function edColarRecolocar() {
  const c = edConferirColagem();
  if (!c || !(c.semHerdeiro || []).length) return;
  /* SEGUNDA CONFIRMAÇÃO. O botão mexe no texto que a pessoa colou, e
   * mexer no texto de outra pessoa sem avisar é o tipo de ajuda que
   * ninguém pediu. A frase diz o que muda E o que NÃO muda. */
  if (!(await uiConfirm(t("ed_colar_conf_recolocar",
      { n: c.semHerdeiro.length })))) return;
  const r = edRecolocarPerdidos(c.novoTxt, c.semHerdeiro, $("editalTexto").value);
  $("edColarTexto").value = r.texto;
  /* reconfere na hora: o número que a pessoa vê tem de ser o do texto
   * que está na caixa agora, não o de antes do conserto */
  edConferirColagem();
  const avisos = [t("ed_colar_recolocou", { n: r.postos })];
  if (r.semDisciplina.length) {
    avisos.push(t("ed_colar_recolocou_nao", {
      n: r.semDisciplina.length,
      l: r.semDisciplina.slice(0, 3).map((x) => x.d + " › " + x.t).join(", ") }));
  }
  uiAlert(avisos.join("\n\n"));
  reg("EDITAL-COLAR", "topicos sem herdeiro devolvidos ao texto",
      r.postos + " recolocados, " + r.semDisciplina.length + " sem disciplina");
}

/* COPIAR DE VERDADE.
 * A primeira versão chamava copiar(), que não existe neste app — o
 * botão falhava calado, que é o pior modo de falhar: parece que copiou.
 * Aqui a promessa só é feita depois que o navegador confirma. */
function edColarCopiarTexto(txt, aviso, btn) {
  if (!txt) return Promise.resolve(false);
  const ok = () => {
    if (btn) {
      const antes = btn.textContent;
      btn.textContent = "✓ " + t("diag_copiado");
      btn.disabled = true;
      setTimeout(() => { btn.textContent = antes; btn.disabled = false; }, 1800);
    }
    if (aviso) uiAlert(aviso);
    return true;
  };
  try {
    return navigator.clipboard.writeText(txt).then(ok, () => {
      uiAlert(t("toast_copy_fail"));
      return false;
    });
  } catch (e) {
    uiAlert(t("toast_copy_fail"));
    return Promise.resolve(false);
  }
}

async function edColarPrompt() {
  const c = edConferirColagem();
  if (!c) return;
  const lista = edColarTextoDaLista(c);
  if (!lista) return;
  const n = (c.semHerdeiro || []).length;
  /* SEGUNDA CONFIRMAÇÃO, com o que vai acontecer dentro dela. */
  if (!(await uiConfirm(t("ed_colar_conf_prompt", { n })))) return;
  const txt = t("ed_colar_prompt_txt", { n, l: lista });
  await edColarCopiarTexto(txt, t("ed_colar_prompt_copiado"),
                           $("btnEdColarPrompt"));
  reg("EDITAL-COLAR", "prompt de reinclusao copiado", n + " topicos");
}

/* LIMPAR A CAIXA para colar outra versão.
 *
 * Sem isto, trocar de versão exigia selecionar quinhentas linhas com o
 * cursor dentro de uma caixa de doze linhas de altura — e um "colar"
 * feito sem apagar tudo emenda os dois planos num texto que o leitor
 * aceita e ninguém escreveu. */
async function edColarLimpar() {
  const cx = $("edColarTexto");
  if (!cx) return;
  if (String(cx.value || "").trim()
      && !(await uiConfirm(t("ed_colar_conf_limpar")))) return;
  cx.value = "";
  edConferirColagem();
  if (cx.focus) cx.focus();
  toast("ed_colar_limpou");
}

async function edColarCopiarLista() {
  const c = edConferirColagem();
  if (!c) return;
  const det = c.somemDetalhe || [];
  if (!det.length) return;
  if (!(await uiConfirm(t("ed_colar_conf_copiar", { n: det.length })))) return;
  const L = [];
  (c.semHerdeiro || []).forEach((x) => {
    L.push("SEM CORRESPONDENCIA  " + x.d + " > " + x.t);
  });
  (c.herdados || []).forEach((x) => {
    L.push("virou outro nome      " + x.d + " > " + x.t
      + "  ->  " + x.herdeiros.map((h) => h.nome).join(" | "));
  });
  await edColarCopiarTexto(L.join("\n"), "", $("btnEdColarCopiarLista"));
}

async function edAplicarColagem() {
  const c = edConferirColagem();
  if (!c) return;

  /* Confirmação em degraus: cada pergunta cobre um tipo de mudança, e a
   * mais grave vem por último, com o número dentro dela. Uma pergunta só,
   * genérica, é a que a pessoa aprende a responder no automático. */
  if (c.suspeito === "prompt") {
    await uiAlert(t("ed_colar_e_o_prompt"));
    return;
  }
  if (c.vazio) {
    await uiAlert(t("ed_colar_vazio_erro"));
    return;
  }
  /* (19.60.0) a mescla "só pesos" não fechou a conta de tópicos: nada é aplicado */
  if (c.soPesos && c.soPesos.erro) {
    await uiAlert(t("ed_colar_pesos_erro", { e: c.soPesos.erro }));
    return;
  }
  /* (19.57.0) O PAINEL DAS MUDANÇAS substitui as perguntas em sequência: antes de aplicar, uma tela só com o que SAI
   * (vermelho), o que ENTRA (verde), o que MUDA (âmbar) e o que o app MANTÉM sozinho (azul) — e o progresso que ficaria
   * sem dono em destaque. Aplicar ou voltar; nada muda antes. */
  let previa = c.novoTxt, manteveP = null;
  try { if (typeof edManterPontuacao === "function") { manteveP = edManterPontuacao($("editalTexto").value, c.novoTxt); previa = manteveP.txt; } } catch (e) { previa = c.novoTxt; }
  /* (19.258.0) a ficha do concurso (guia) que o plano atual tem também vai junto — e o painel já mostra o texto com ela */
  let fichaM = null;
  try { if (typeof gcFichaManter === "function") { fichaM = gcFichaManter($("editalTexto").value, previa); previa = fichaM.txt; } } catch (e) { fichaM = null; }
  const mud = edMudancasRevisao($("editalTexto").value, previa, c, manteveP);
  /* (19.308.0) as perguntas em sequência (ramos que somem, estudo sem dono) viraram linhas vermelhas no topo da tela 3:
   * a decisão é uma só, vendo tudo — "Substituir o plano" ou "Voltar" */
  const nRamos = (txt) => lerEdital(txt || "").disciplinas.reduce((s, d) => s + d.topicos.reduce((x, tp) => x + (tp.ramos || []).length, 0), 0);
  const rA = nRamos($("editalTexto").value), rD = nRamos(previa);
  if (rD < rA) mud.alerta.unshift(t("ed_mud_ramos", { a: rA, d: rD }));
  if (!(await edMudancasAbrir(mud, !!c.soPesos))) {
    reg("EDITAL-COLAR", "colagem cancelada na conferência", mud.resumo);
    return;
  }

  const idEd = typeof editalAtual !== "undefined" ? editalAtual : null;
  const antesTxt = $("editalTexto").value, antesProg = JSON.stringify(edProgresso || {});
  guardarVersao("antes de colar o plano corrigido", $("editalTexto").value);
  /* (19.56.0) os cortes, os números e a discursiva de "⚖ Pontuação e cortes" vão junto, se o plano novo não os trouxe */
  const novoTxt = previa, manteve = manteveP;
  $("editalTexto").value = novoTxt;
  if (manteve && (manteve.cortes || manteve.pesos || manteve.discursiva)) {
    try { reg("EDITAL-COLAR", "pontuação e cortes mantidos do plano anterior", (manteve.cortes ? "cortes " : "") + (manteve.pesos ? "pesos" : "")); } catch (e) {}
  }
  if (fichaM && (fichaM.manteve.length || fichaM.completou.length)) {
    try { reg("EDITAL-COLAR", "ficha do concurso na colagem", (fichaM.manteve.length ? "mantidos do plano atual: " + fichaM.manteve.join(", ") : "")
      + (fichaM.manteve.length && fichaM.completou.length ? " · " : "") + (fichaM.completou.length ? "completados pela IA: " + fichaM.completou.join(", ") : "")); } catch (e) {}
  }
  reg("EDITAL-COLAR", "plano corrigido colado",
      c.topicosAntes + " → " + c.topicosDepois + " tópicos, "
      + c.orfaos.length + " marcações órfãs");
  $("dlgEdColar").close();
  edRender();
  /* (19.308.0) desfazer logo depois, como em "Pontuação e cortes" (a versão anterior também fica no histórico) */
  const msgC = t(manteve && (manteve.cortes || manteve.pesos || manteve.discursiva) ? "ed_colado_manteve" : fichaM && fichaM.manteve.length ? "ed_colado_ficha" : "ed_colado");
  try { toastDesfazer(msgC, () => edColarDesfazer(idEd, antesTxt, novoTxt, antesProg), 12000); } catch (e) { toastMsg(msgC, 6000); }
}

/* desfazer a revisão: só se o plano ainda está como a revisão o deixou — senão apagaria o que veio depois. As marcas de
 * estudado de antes voltam junto (as que a troca tirou). */
function edColarDesfazer(id, antes, novo, prog) {
  if (id && typeof editalAtual !== "undefined" && editalAtual !== id && typeof hubAbrirEdital === "function") hubAbrirEdital(id);
  if ($("editalTexto").value !== novo) {
    toastMsg(t("ed_colar_desf_nao"), 6000);
    reg("EDITAL-COLAR", "desfazer a revisão recusado", "o plano mudou depois");
    return false;
  }
  $("editalTexto").value = antes;
  try { const p = JSON.parse(prog || "{}"); Object.keys(p).forEach((k) => { if (!edProgresso[k]) edProgresso[k] = p[k]; }); } catch (e) {}
  edRender();
  toastMsg(t("ed_colar_desfeito"), 4000);
  reg("EDITAL-COLAR", "revisão com a IA desfeita", "");
  return true;
}

/* =====================================================================
 * (19.57.0) O PAINEL DAS MUDANÇAS DA REVISÃO
 *
 * O pedido: "antes de efetivar as mudanças da revisão, mostrar um painel com o que saiu e o que entrou, com cores
 * distintas". As cores têm UM significado cada, sempre com o símbolo junto (para quem não distingue cores):
 *   ✕ VERMELHO — sai (disciplina, tópico sem herdeiro, ramo, corte, discursiva);
 *   ＋ VERDE    — entra (disciplina, tópico, ramo, corte, discursiva);
 *   ↻ ÂMBAR    — muda (tópico renomeado, peso de disciplina ou tópico, mínimo, valor da discursiva);
 *   ✓ AZUL     — o app mantém sozinho (cortes, números e discursiva que o plano novo não trouxe);
 *   ⚠ VERMELHO FORTE, no topo — o que você já estudou e ficaria sem dono.
 * ===================================================================== */
function edMudancasRevisao(antesTxt, depoisTxt, c, manteve) {
  const A = lerEdital(antesTxt || ""), D = lerEdital(depoisTxt || "");
  const sai = [], entra = [], muda = [], mantem = [], alerta = [];
  const k = (x) => String(x || "").toLowerCase().trim();
  (c.discSomem || []).forEach((d) => sai.push(t("ed_mud_disc", { d })));
  (c.discSurgem || []).forEach((d) => entra.push(t("ed_mud_disc", { d })));
  (c.semHerdeiro || []).forEach((x) => sai.push(x.d + " › " + x.t));
  /* (19.263.0) o herdeiro é { nome, … } (edHerdeirosDe), não texto: a linha saía "vira “[object Object]”" e — pior — os
   * herdeiros não eram reconhecidos, e a parte dividida aparecia TAMBÉM em "entra" (a contagem de 06/12: 146 entram) */
  const hNome = (h) => String((h && typeof h === "object" ? h.nome : h) || "");
  (c.herdados || []).forEach((x) => {
    const ns = (x.herdeiros || []).map(hNome).filter(Boolean);
    muda.push(t("ed_mud_renomeado", { d: x.d, a: x.t, b: ns.length ? ns.join("” + “") : "?" }));
  });
  const herdeirosUsados = new Set();
  (c.herdados || []).forEach((x) => (x.herdeiros || []).forEach((h) => herdeirosUsados.add(k(x.d + "›" + hNome(h)))));
  (c.surgem || []).forEach((x) => { if (!herdeirosUsados.has(k(x.d + "›" + x.t))) entra.push(x.d + " › " + x.t); });
  (c.pesosMudam || []).forEach((p) => muda.push(t("ed_mud_peso_disc", { d: p.nome, a: p.de, b: p.para })));
  /* tópicos e ramos que existem nos dois */
  const topA = {}, topD = {};
  A.disciplinas.forEach((d) => d.topicos.forEach((tp) => { topA[k(d.nome + "›" + tp.nome)] = { d: d.nome, tp }; }));
  D.disciplinas.forEach((d) => d.topicos.forEach((tp) => { topD[k(d.nome + "›" + tp.nome)] = { d: d.nome, tp }; }));
  Object.keys(topA).forEach((kk) => {
    const a = topA[kk], b = topD[kk];
    if (!b) return;
    if (a.tp.peso !== b.tp.peso) muda.push(t("ed_mud_peso_top", { d: a.d, t: a.tp.nome, a: a.tp.peso, b: b.tp.peso }));
    const ra = (a.tp.ramos || []).map((r) => r.nome), rb = (b.tp.ramos || []).map((r) => r.nome);
    ra.filter((r) => !rb.some((x) => k(x) === k(r))).forEach((r) => sai.push(t("ed_mud_ramo", { d: a.d, t: a.tp.nome, r })));
    rb.filter((r) => !ra.some((x) => k(x) === k(r))).forEach((r) => entra.push(t("ed_mud_ramo", { d: a.d, t: a.tp.nome, r })));
  });
  /* cortes (blocos com mínimo) */
  const blA = {}, blD = {};
  const minTx = (m) => (!m ? "-" : m.tipo === "pct" ? m.valor + "%" : m.valor + " " + t("ep_acertos"));
  (A.blocos || []).forEach((b) => { blA[k(b.nome)] = b; });
  (D.blocos || []).forEach((b) => { blD[k(b.nome)] = b; });
  Object.keys(blA).forEach((kk) => {
    if (!blD[kk]) sai.push(t("ed_mud_corte", { b: blA[kk].nome, m: minTx(blA[kk].minimo) }));
    else if (minTx(blA[kk].minimo) !== minTx(blD[kk].minimo)) muda.push(t("ed_mud_corte_muda", { b: blA[kk].nome, a: minTx(blA[kk].minimo), c: minTx(blD[kk].minimo) }));
  });
  Object.keys(blD).forEach((kk) => { if (!blA[kk]) entra.push(t("ed_mud_corte", { b: blD[kk].nome, m: minTx(blD[kk].minimo) })); });
  /* discursiva */
  const dA = A.cfg && A.cfg.discursiva, dD = D.cfg && D.cfg.discursiva;
  const dTx = (d) => t("ed_mud_disc_tx", { p: d.pontos || "?", d: (d.disciplinas || []).join(", ") || "?" });
  if (dA && !dD) sai.push(t("ed_mud_discursiva", { x: dTx(dA) }));
  else if (!dA && dD) entra.push(t("ed_mud_discursiva", { x: dTx(dD) }));
  else if (dA && dD && edLinhaDiscursiva(dA) !== edLinhaDiscursiva(dD)) muda.push(t("ed_mud_discursiva_muda", { a: dTx(dA), b: dTx(dD) }));
  /* o que o app manteve sozinho */
  if (manteve) {
    if (manteve.cortes) mantem.push(t("ed_mud_mantem_cortes"));
    if (manteve.pesos) mantem.push(t("ed_mud_mantem_pesos"));
    if (manteve.discursiva) mantem.push(t("ed_mud_mantem_discursiva"));
  }
  /* o dano que não se desfaz colando de novo */
  (c.orfaos || []).forEach((o) => alerta.push(o.d + " › " + o.t));
  const resumo = t("ed_mud_resumo", { s: sai.length, e: entra.length, m: muda.length, a: c.topicosAntes, d: c.topicosDepois });
  return { sai, entra, muda, mantem, alerta, resumo, topicosAntes: c.topicosAntes, topicosDepois: c.topicosDepois };
}

let edMudResolver = null;
function edMudancasAbrir(mud, soPesos) {
  const cx = $("edMudCorpo");
  if (!cx) return Promise.resolve(true);
  cx.innerHTML = "";
  const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
  const sec = (cls, ic, tit, itens, aberto) => {
    if (!itens.length) return;
    const d = el("details", "ed-mud-sec ed-mud-" + cls);
    d.open = aberto !== false;
    d.append(el("summary", "", ic + " " + tit + " (" + itens.length + ")"));
    const ul = el("ul");
    itens.slice(0, 60).forEach((x) => ul.append(el("li", "", x)));
    if (itens.length > 60) ul.append(el("li", "ed-mud-mais", t("hub_ia_cmp_mais", { n: itens.length - 60 })));
    d.append(ul);
    cx.append(d);
  };
  sec("alerta", "⚠", t("ed_mud_tit_alerta"), mud.alerta);
  sec("sai", "✕", t("ed_mud_tit_sai"), mud.sai);
  sec("entra", "＋", t("ed_mud_tit_entra"), mud.entra);
  sec("muda", "↻", t("ed_mud_tit_muda"), mud.muda, mud.muda.length <= 15);
  sec("mantem", "✓", t("ed_mud_tit_mantem"), mud.mantem);
  if (!mud.sai.length && !mud.entra.length && !mud.muda.length && !mud.alerta.length) cx.append(el("p", "nota", t("ed_mud_nada")));
  if ($("btnEdMudAplicar")) $("btnEdMudAplicar").textContent = t(soPesos ? "ed_colar_aplicar_pesos" : "ed_colar_aplicar");
  edColarIr("conf");
  if ($("edColarSub")) $("edColarSub").textContent = mud.resumo;
  if ($("dlgEdColar") && !$("dlgEdColar").open) abrirModal("dlgEdColar");
  return new Promise((res) => { edMudResolver = res; });
}
/* "Substituir o plano" (sim) ou "Voltar" (não). Voltar leva de novo à tela de colar, com o texto como estava. */
function edMudancasFechar(sim) {
  const r = edMudResolver;
  edMudResolver = null;
  if (!sim && edColarTela === "conf") edColarIr("colar");
  if (r) r(!!sim);
}

/* Simulador de horas: a decisão é uma troca, e troca se decide vendo os dois
 * lados ao mesmo tempo. Antes o campo mudava o número e o efeito só aparecia
 * se o usuário fosse ler a tabela inteira. */
/* (19.100.0) O PRAZO DO PRÉ-EDITAL: sem a data da prova, vale a borda mais próxima da janela prevista (a mesma conta da
 * agenda). A bancada dizia "Informe a data da prova" para um concurso que, por definição, ainda não tem data. */
function edProvaDaBancada(r) {
  const v = $("edProva").value;
  if (v) return v;
  return r && r.cfg && r.cfg.fase === "pre" && typeof edDataPlanejada === "function" ? edDataPlanejada(r.cfg) : v;
}
/* (19.341.0) as horas do edital aberto pelos horários por dia, ou null (sem horários, ou o edital está fora da agenda) */
function edHorasDosHorarios() {
  const tot = hrTotalMin(), m = tot === null ? null : hrParteMin(edAberto(), tot);
  return m === null ? null : m / 60;
}
/* as horas que valem nesta aba: as dos horários, ou o campo */
function edHorasEmUso(r) {
  const g = edHorasDosHorarios();
  return g === null ? Number($("edHoras").value) || r.cfg.horas : g;
}
function edSimular() {
  const r = lerEdital($("editalTexto").value);
  /* (19.341.0) com horários por dia não há o que arrastar: a conta é a dos horários */
  const gr = edHorasDosHorarios();
  const horas = gr === null ? Number($("edHorasSlider").value) || 1 : gr;
  const p = montarPlano(r, { horas, horasFase: true, prova: edProvaDaBancada(r), feitos: edProgresso });
  const el = $("edSimTxt");
  el.innerHTML = "";
  if (!p.total) { el.textContent = ""; return; }
  const forte = document.createElement("b");
  forte.textContent = gr === null ? t("ed_sim_horas", { h: horas }) : t("hr_sim", { h: horasTexto(Math.round(gr * 60)) });
  const resto = document.createElement("span");
  if (p.semanas === null) resto.textContent = " " + t("ed_sem_data");
  else if (!p.fora.length) {
    resto.className = "ok";
    resto.textContent = " " + t("ed_sim_cabe", { n: p.fila.length });
  } else {
    resto.className = "falta";
    resto.textContent = " " + t("ed_sim_falta", { n: p.fila.length,
      f: p.fora.length, h: p.horasNecessarias });
  }
  el.append(forte, resto);
}

function edRender() { return naPintura(edRenderJa); }
function edRenderJa() {
  const raw = $("editalTexto").value;
  const r = lerEdital(raw);
  edRegistrarConteudo(r);
  /* Q4 — renomeou um ramo à mão? a faixa pergunta se o material vai junto */
  if (typeof ramPintarRenomeacao === "function") { try { ramPintarRenomeacao(); } catch (e) {} }
  edNumeros(raw.split("\n").length);
  edSugestoes(r);
  edAchadosSelo();
  if (typeof bancResumoPintar === "function") { try { bancResumoPintar(true); } catch (e) {} }
  /* (19.256.0) o guia do concurso: a ficha e a incidência das provas anteriores (guia-concurso.js) */
  if (typeof gcPintarGuia === "function") { try { gcPintarGuia(); } catch (e) { if (typeof reg === "function") reg("ERRO", "guia do concurso", String(e && e.message || e)); } }

  /* config: os campos de data e horas mandam no texto, e vice-versa */
  if (r.cfg.prova && $("edProva").value !== r.cfg.prova) $("edProva").value = r.cfg.prova;
  const na2 = edFaseAtual(r.cfg).so2, tem2 = r.cfg.fase2 && r.cfg.fase2.prova ? r.cfg.fase2 : null;
  if (r.cfg.horas) { const hf = edHorasDaFase(r.cfg); $("edHoras").value = hf; $("edHorasSlider").value = hf; }
  /* (19.303.0) duas datas, dois campos, cada um com o seu nome */
  $("edProvaRot").textContent = t(edTemFase2(r.cfg) ? "ed_prova_obj" : "ed_prova");
  $("edHorasRot").textContent = t(na2 ? "ed_horas_f2" : "ed_horas");
  $("edProva2Cx").hidden = !tem2;
  if (tem2) $("edProva2").value = tem2.prova;

  hrPintarPlano();
  const plano = montarPlano(r, {
    horas: edHorasEmUso(r), horasFase: true,
    prova: edProvaDaBancada(r), feitos: edProgresso,
    /* (19.48.0) a mesma ordem da agenda: o modo de estudo escolhido lá */
    modos: typeof hubModosLer === "function" ? hubModosLer() : undefined,
  });
  const itens = plano.itens;
  const s = semanasAte(na2 ? tem2.prova : edProvaDaBancada(r));
  const prevJ = !$("edProva").value && r.cfg.fase === "pre" && typeof edPrevistoTexto === "function" ? edPrevistoTexto(r.cfg.previsto) : "";
  /* PROVA QUE JÁ FOI NÃO TEM "SEMANAS RESTANTES".
   * Dizia "0 semanas até a prova (−6 dias)" — dois números errados na
   * mesma linha. Agora diz o que é: já foi, há quanto tempo, e que o
   * plano abaixo virou retrato em vez de cronograma. */
  const bRestam = $("edRestam");
  if (plano.vencida) {
    bRestam.textContent = t("ed_prova_passou", {
      d: gcDataBr(na2 ? tem2.prova : $("edProva").value), n: plano.diasDesde });
    if (bRestam.classList) bRestam.classList.add("ed-passou");
  } else {
    bRestam.textContent = s
      ? (na2 ? t("ed_restam_f2", { p: gcDataBr(tem2.prova), s: s.semanas, d: s.dias, o: gcDataBr(r.cfg.prova) }) : prevJ ? t("ed_restam_pre", { s: s.semanas, d: s.dias, j: prevJ }) : t("ed_restam", { s: s.semanas, d: s.dias })) : t("ed_sem_data");
    if (bRestam.classList) bRestam.classList.remove("ed-passou");
    /* CONCURSO DE DUAS DATAS: dizer as duas.
     * O prazo mostrado é o da PRÓXIMA fase; a outra não pode ficar
     * invisível, ou a pessoa planeja dezembro sem saber que janeiro
     * existe — e, passada a objetiva, se assusta com uma agenda que
     * trocou de conteúdo sozinha. */
    const f2 = r.cfg && r.cfg.fase2;
    if (f2 && edTemFase2(r.cfg) && plano.fase && plano.fase.n === 1) {
      bRestam.textContent += "  ·  " + t("ed_fase2_resumo", {
        nome: f2.nome, d: gcDataBr(f2.prova), n: plano.fase2N, h: f2.horas });
    }
  }

  /* MARCAR QUASE TUDO PARA A SEGUNDA FASE ANULA A MARCA.
   * Se 80% dos tópicos voltam em janeiro, a marca deixou de dizer o que
   * priorizar e virou decoração — e a agenda de janeiro fica com o mesmo
   * tamanho da de dezembro, num prazo três vezes menor. */
  /* (19.303.0) só na 1ª fase: na 2ª o plano JÁ é só dos marcados, e a conta dava sempre 100% */
  if (plano.fase && plano.fase.temFase2 && !plano.fase.so2 && plano.total) {
    const pct = Math.round((plano.fase2N / plano.total) * 100);
    if (pct > 40) {
      const av = document.createElement("div");
      av.className = "nota ed-passou";
      av.textContent = t("ed_fase2_muitos", {
        n: plano.fase2N, tot: plano.total, p: pct });
      bRestam.append(av);
    }
  }
  $("edResumo").textContent = itens.length
    ? t("ed_resumo", { d: edNomesUnicos(r) - r.disciplinas.filter((x) => x.inativa).length, t: plano.total, f: plano.feitos,
                       p: plano.peso.pctFeito })
    : "";

  /* "Não cabe" dito com todas as letras. O modelo antigo espalhava minutos
   * até dar a soma certa e o usuário só descobria a impossibilidade quando
   * já tinha perdido semanas seguindo um plano que não fechava. */
  edPintarRitmo(plano);
  try { edDomAlertaPintar(); } catch (e) {}

  edSimular();
  completarDiario(plano.itens);
  edPintarOptativas(r);
  edPintarPainel(r, plano);
  edSalvar();
  if (typeof edAbaAplicar === "function") { try { edAbaAplicar(); } catch (e) {} }
}

/* --------- ligações da tela --------- */
function edIniciar() {
  const guardado = localStorage.getItem("eac_edital_texto");
  if (guardado) $("editalTexto").value = guardado;
  try { edProgresso = JSON.parse(localStorage.getItem("eac_edital_progresso") || "{}"); }
  catch (e) { edProgresso = {}; }
  edPronto = true;
  carregarDiario();

  $("editalTexto").addEventListener("input", edRender);
  if ($("btnRamRenLevar")) $("btnRamRenLevar").onclick = () => {
    const ed = edAberto();
    const n = ramConfirmarRenomeacoes(ed, ramRenItens, $("editalTexto").value);
    ramPintarRenomeacao();
    if (n && $("edRamoRenFeito")) { $("edRamoRenFeito").hidden = false; $("edRamoRenFeitoTxt").textContent = t("ram_ren_feito", { n }); }
  };
  if ($("btnRamRenNao")) $("btnRamRenNao").onclick = () => { ramIgnorarRenomeacoes(edAberto(), $("editalTexto").value); ramPintarRenomeacao(); };
  if ($("btnRamRenDesfazer")) $("btnRamRenDesfazer").onclick = () => {
    if (typeof gerDesfazerUltima === "function") gerDesfazerUltima();
    if ($("edRamoRenFeito")) $("edRamoRenFeito").hidden = true;
    ramPintarRenomeacao();
  };
  $("editalTexto").addEventListener("paste", edColarNoEditor);
  $("editalTexto").addEventListener("scroll", () => {
    $("editalNums").scrollTop = $("editalTexto").scrollTop;
  });
  $("edProva").onchange = () => edMudarProva($("edProva").value, 1);
  $("edProva2").onchange = () => edMudarProva($("edProva2").value, 2);
  $("edHoras").onchange = () => edMudarHoras($("edHoras").value);
  /* "input" e não "change": o valor tem de responder enquanto o dedo arrasta,
   * senão deixa de ser simulação e vira mais um campo para preencher. */
  $("edHorasSlider").addEventListener("input", edSimular);
  $("edHorasSlider").addEventListener("change", () => edMudarHoras($("edHorasSlider").value));
  $("btnDiarioFechar").onclick = () => $("dlgDiario").close();
  if ($("btnDiarioTempoDesfazer")) $("btnDiarioTempoDesfazer").onclick = () => {
    if (diarioTempoDesfazer()) {
      try { edRender(); } catch (e) {}
      if (typeof hubPintarAgenda === "function") { try { hubPintarAgenda(); } catch (e) {} }
    }
    abrirDiario();
  };
  $("btnDscFechar").onclick = () => $("dlgDisciplina").close();
  /* os dois campos de tempo são o MESMO valor: arrastar move o número e
   * digitar move a barra. Dois controles que discordam são um bug esperando. */
  /* (19.254.0) a régua saiu: o campo, com − e + de 5 em 5 colados nele (o − nunca passa do zero, que esvazia o campo) */
  $("regMinutos").addEventListener("input", () => {
    regTempoOrigem = regTempoAtual() ? "voce" : "";
    regPintarTempo();
  });
  if ($("btnRegMenos")) $("btnRegMenos").onclick = () => regTempoDefinir(Math.max(0, Math.ceil(regTempoAtual() / 5) * 5 - 5), "voce");
  if ($("btnRegMais")) $("btnRegMais").onclick = () => regTempoDefinir(Math.min(600, Math.floor(regTempoAtual() / 5) * 5 + 5), "voce");
  /* (19.255.0) somar outro tópico: a busca filtra enquanto se digita; Enter soma a primeira sugestão; Esc fecha a busca */
  if ($("btnRegSomar")) $("btnRegSomar").onclick = () => regSomarAbrir();
  /* (19.257.0) «trocar» abre a mesma busca no modo troca (tocar de novo fecha); «voltar ao sugerido» desfaz a troca */
  if ($("btnRegTrocar")) $("btnRegTrocar").onclick = () => {
    if ($("regSomarBusca") && !$("regSomarBusca").hidden && regBuscaModo === "trocar") regSomarFechar();
    else regSomarAbrir("trocar");
  };
  if ($("btnRegVoltarSug")) $("btnRegVoltarSug").onclick = () => { if (regOriginal) regTrocarPrincipal(regOriginal, { volta: true }); };
  if ($("regSomarCampo")) {
    $("regSomarCampo").addEventListener("input", regSomarPintarSug);
    $("regSomarCampo").addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") { ev.preventDefault && ev.preventDefault(); ev.stopPropagation && ev.stopPropagation(); regSomarFechar(); }
      else if (ev.key === "Enter") {
        ev.preventDefault && ev.preventDefault();
        const b = ($("regSomarSug") && $("regSomarSug").querySelectorAll) ? $("regSomarSug").querySelectorAll(".reg-somar-item")[0] : null;
        if (b) b.onclick();
      }
    });
  }
  if ($("btnRegRamosMais")) $("btnRegRamosMais").onclick = () => {
    regRamosVerTodos = !regRamosVerTodos;
    if (regAtual) regRamosPintar(regAtual, false);
    try { reg("EDITAL-PROGRESSO", "registro: lista de ramos " + (regRamosVerTodos ? "aberta inteira" : "recolhida"), (regAtual && regAtual.nome) || ""); } catch (e) {}
  };
  if ($("btnRegUsarPlano")) $("btnRegUsarPlano").onclick = () => regTempoDefinir(regTempoPlanejadoTotal(), "plano");
  $("edDias").onchange = edRender;
  /* (19.112.0) FECHAR COM ESC TAMBÉM ZERA O RETORNO: o "cancel" do navegador fechava o formulário sem passar pelo botão,
   * e o retorno ficava armado para o PRÓXIMO registro (de outra tela) — a ficha voltaria num ramo que nada tinha a ver */
  if ($("dlgRegistro") && $("dlgRegistro").addEventListener) $("dlgRegistro").addEventListener("cancel", () => { regDepois = null; });
  $("btnRegFechar").onclick = () => {
    $("dlgRegistro").close();
    regAtual = null;
    /* FECHAR SEM GRAVAR TAMBÉM ZERA O RETORNO. Sem isto ele ficaria
     * armado esperando o PRÓXIMO registro — que pode vir da agenda, de
     * outro tópico — e a lei seca anotaria uma leitura que nunca houve. */
    regDepois = null;
  };
  if ($("btnFaFechar")) $("btnFaFechar").onclick = () => {
    $("dlgForaAgenda").close(); faItemAlvo = null;
  };
  if ($("btnFaListaFechar")) $("btnFaListaFechar").onclick = () => $("dlgForaLista").close();
  ["regQFeitas", "regQCertas", "regQPctCampo"].forEach((id) => {
    if ($(id)) $(id).addEventListener("input", regPintarPct);
  });
  if ($("btnRegQSoPct")) $("btnRegQSoPct").onclick = () => {
    /* trocar de modo NÃO joga fora o que já estava preenchido: quem veio
     * de uma sessão de questões chega com a contagem certa e pode querer
     * voltar atrás sem redigitar */
    regQSoPct = !regQSoPct;
    if (regQSoPct && $("regQPctCampo") && !String($("regQPctCampo").value).trim()) {
      const f = Number(($("regQFeitas") || {}).value) || 0;
      const c = Number(($("regQCertas") || {}).value) || 0;
      if (f) $("regQPctCampo").value = String(Math.round((Math.min(c, f) / f) * 100));
    }
    regPintarQuestoes();
  };
  if ($("btnRegObs")) $("btnRegObs").onclick = () => {
    const t2 = $("regObs");
    t2.hidden = !t2.hidden;
    $("btnRegObs").textContent = t(t2.hidden ? "ed_reg_obs_abrir" : "ed_reg_obs_fechar");
  };
  /* REVISAR O QUE NUNCA FOI ESTUDADO pergunta antes: marcaria o tópico direto como revisado (✓✓). Só faz sentido
   * para quem estudou fora do app. Sem a pergunta, o caminho comum segue síncrono. */
  /* (19.266.0) "Terminou o tópico?" */
  if ($("btnRegTermSim")) $("btnRegTermSim").onclick = () => regTerminouEscolher(true);
  if ($("btnRegTermNao")) $("btnRegTermNao").onclick = () => regTerminouEscolher(false);
  $("btnRegEstudo").onclick = async () => {
    /* (v18.58.0) sem tempo informado não grava: o planejado não é o estudado */
    if (!regTempoAtual()) {
      regPintarTempo();
      try { toastMsg(t("ed_reg_min_falta"), 4000); } catch (e) {}
      try { $("regMinutos").focus(); } catch (e) {}
      return null;
    }
    if (regDiaFalta()) return null;
    if (regTipo === "revisado" && regAlvoNuncaEstudado() && !(await uiConfirm(t("ed_reg_rev_sem_estudo")))) return null;
    return confirmarRegistro(regTipo);
  };
  if ($("regDiaData")) $("regDiaData").oninput = () => {
    /* sem repintar o campo: o navegador avisa a cada pedaço da data digitado */
    const v = $("regDiaData").value;
    regDiaDefinir(v); $("regDiaData").value = v;
  };
  if ($("btnRegTipoEstudo")) $("btnRegTipoEstudo").onclick = () => { if (regTipo === "revisado") regTipoTrocar(); };
  if ($("btnRegTipoRevisao")) $("btnRegTipoRevisao").onclick = () => { if (regTipo !== "revisado") regTipoTrocar(); };
  if ($("regMais") && $("regMais").addEventListener) $("regMais").addEventListener("toggle", () => {
    try { localStorage.setItem("eac_reg_mais", $("regMais").open ? "1" : "0"); } catch (e) {}
  });
  if ($("btnRegRamosTodos")) $("btnRegRamosTodos").onclick = () => {
    if (!regAtual || !regAtual.ramos) return;
    regRamosSel = new Set(regAtual.ramos.filter(regRamosElegivel).map((r) => r.id));
    regRamosPintar(regAtual, true);
  };
  $("btnEditalColar").onclick = edRevisaoAbrir;
  if ($("btnEdColarModoOrg")) $("btnEdColarModoOrg").onclick = () => edColarModoEscolher("organizar");
  if ($("btnEdColarModoCor")) $("btnEdColarModoCor").onclick = () => edColarModoEscolher("corrigir");
  if ($("edColarSoPesos")) $("edColarSoPesos").onchange = () => {
    edColarPedidoRotulo();
    edColarPassos(false);
    if ($("edColarPedidoMsg")) $("edColarPedidoMsg").textContent = "";
    toastMsg(t(edColarPedidoSoPesos() ? "ed_colar_so_pesos_ok" : "ed_colar_so_pesos_nao"), 2600);
    reg("EDITAL", "revisão com a IA: só pesos", edColarPedidoSoPesos() ? "sim" : "não");
  };
  if ($("btnEdAchAbrir")) $("btnEdAchAbrir").onclick = () => edAchadosAbrir($("edAchLista").hidden);
  $("edColarTexto").addEventListener("input", edConferirColagem);
  $("btnEdColarAplicar").onclick = edAplicarColagem;
  /* (19.57.0) o painel das mudanças: aplicar ou voltar (fechar pelo X ou Esc também é voltar) */
  if ($("btnEdMudAplicar")) $("btnEdMudAplicar").onclick = () => edMudancasFechar(true);
  /* (19.308.0) as três telas: "Voltar" volta uma tela; fechar (X, Esc) na conferência é desistir dela */
  if ($("dlgEdColar").addEventListener) $("dlgEdColar").addEventListener("close", () => { if (edMudResolver) edMudancasFechar(false); });
  $("btnEdColarFechar").onclick = () => $("dlgEdColar").close();
  if ($("btnEdColarX")) $("btnEdColarX").onclick = () => $("dlgEdColar").close();
  if ($("btnEdColarVoltar")) $("btnEdColarVoltar").onclick = () => { if (edColarTela === "conf") edMudancasFechar(false); else edColarIr("ver"); };
  /* "Revisar com a IA": vai para a tela de colar e já copia o pedido (o toque é o gesto que a área de transferência pede) */
  if ($("btnEdColarRevisar")) $("btnEdColarRevisar").onclick = () => { edColarIr("colar"); return $("btnEdColarPedido").onclick(); };
  /* colou e está tudo certo (nada some, nada estudado fica sem dono): vai sozinho para a conferência */
  $("edColarTexto").addEventListener("paste", () => setTimeout(() => {
    const c = edConferirColagem();
    if (edColarTela === "colar" && edColarSegueSozinho(c)) { reg("EDITAL-COLAR", "resposta colada e entendida: conferência aberta sozinha", ""); edAplicarColagem(); }
  }, 0));
  if ($("btnEdColarRecolocar")) $("btnEdColarRecolocar").onclick = edColarRecolocar;
  if ($("btnEdColarPrompt")) $("btnEdColarPrompt").onclick = edColarPrompt;
  if ($("btnEdColarLimpar")) $("btnEdColarLimpar").onclick = edColarLimpar;
  if ($("btnEdColarCopiarLista")) {
    $("btnEdColarCopiarLista").onclick = edColarCopiarLista;
  }
  $("btnEditalCorrigir").onclick = () => {
    if (edCorrecaoPendente) edAplicar(edCorrecaoPendente);
  };
  /* PASSO 1 DA REVISÃO — copiar o pedido, dentro da mesma caixa em que
   * a resposta vai ser colada.
   *
   * Era um botão separado na bancada que abria uma janela de texto para
   * a pessoa selecionar e copiar à mão; e nada ligava aquele botão ao
   * outro, do outro lado da linha, que recebe a resposta. Agora copia de
   * verdade, confirma que copiou e diz o tamanho — porque "abriu uma
   * janela com texto" não é o mesmo que "está na área de transferência",
   * e essa diferença era descoberta depois, na hora de colar. */
  if ($("btnEdColarPedido")) $("btnEdColarPedido").onclick = async () => {
    const txt = edColarPedidoTexto();
    const copiou = await edColarCopiarTexto(txt, "", $("btnEdColarPedido"));
    const msg = $("edColarPedidoMsg");
    if (copiou) {
      if (msg) msg.textContent = t("ed_rev_pedir_ok", { l: txt.split("\n").length, c: txt.length });
      edColarPassos(true);
      /* (19.262.0) o aviso que se vê, e o caminho: o botão fica verde e a tela desce até a caixa do passo 2 */
      toastMsg(t("ed_colar_pedido_toast"), 3500);
      setTimeout(() => {
        const b = $("btnEdColarPedido");
        if (b && b.classList) { b.textContent = t("ed_colar_pedir_de_novo"); b.classList.add("copiado"); }
      }, 1900);
      try { if ($("edColarTexto").focus) $("edColarTexto").focus(); } catch (e) {}
      reg("EDITAL", "pedido de revisão copiado", txt.length + " caracteres · " + (edColarPedidoSoPesos() ? "só pesos" : edColarModo));
    } else if (msg) msg.textContent = "";
  };
  $("btnEditalCopiar").onclick = async () => {
    try { await navigator.clipboard.writeText($("editalTexto").value); toast("toast_copied"); }
    catch (e) { uiAlert(t("toast_copy_fail")); }
  };
  $("btnEditalLimpar").onclick = async () => {
    const r = lerEdital($("editalTexto").value);
    const itens = priorizar(r);
    const feitos = itens.filter((i) => edProgresso[edChave(i)]).length;
    if (!itens.length && !$("editalTexto").value.trim()) return;
    if (!(await uiConfirm(t("ed_limpar_conf", { t: itens.length, f: feitos })))) return;
    reg("EDITAL", "edital apagado", itens.length + " tópicos");
    $("editalTexto").value = ""; edProgresso = {};
    /* apagar de propósito: a trava do progresso (edSalvarLista) deixa passar */
    if (typeof edPermitirQueda === "function") edPermitirQueda();
    edRender();
  };
  /* o botão existia na tela desde a v8.70 e não estava ligado a nada —
   * eu embarquei um botão morto */
  if ($("btnDesfazerReg")) $("btnDesfazerReg").onclick = edDesfazerUltimoRegistro;
  if ($("btnDesfazerRegNao")) $("btnDesfazerRegNao").onclick = () => {
    const b = $("barraDesfazerReg"); if (b) b.hidden = true;
  };
  if ($("btnDiarioTopo")) $("btnDiarioTopo").onclick = () => {
    diarioMostrar = DIARIO_PAGINA;
    diarioLimparFiltros();
    abrirDiario();
  };
  /* filtros do diário: qualquer mudança volta à primeira página */
  [["diarioDisc", (v) => { diarioDisc = v; }], ["diarioCc", (v) => { diarioCc = v; }], ["diarioTipo", (v) => { diarioTipo = v; }],
   ["diarioDe", (v) => { diarioDe = v; }], ["diarioAte", (v) => { diarioAte = v; }]].forEach(([id, set]) => {
    if (!$(id)) return;
    $(id).onchange = () => { set($(id).value); diarioMostrar = DIARIO_PAGINA; abrirDiario(); };
  });
  dicaLigar("btnDiarioAjuda", "ed_diario_ajuda");
  if ($("btnDiarioRetroTirar")) $("btnDiarioRetroTirar").onclick = () => diarioRetirarRetro();
  if ($("btnDiarioRetroDesfazer")) $("btnDiarioRetroDesfazer").onclick = () => diarioDesfazerRetro();
  if ($("btnDiarioCopiar")) $("btnDiarioCopiar").onclick = () => diarioCopiar(diarioTextoCopia(diarioUltimo, diarioTituloCopia()));
  if ($("btnDiarioCsv")) $("btnDiarioCsv").onclick = () => {
    try { baixarArquivo(diarioCsv(diarioUltimo), "eac-diario-" + hojeISO() + ".csv", "text/csv;charset=utf-8"); toast(t("ed_diario_csv_ok")); }
    catch (e) { uiAlert(t("toast_copy_fail")); }
  };
  try { const nm = Number(localStorage.getItem("eac_diario_mapa_n")); if (DIARIO_MAPA_SEMANAS.indexOf(nm) >= 0) diarioMapaSemanas = nm; } catch (e) {}
  if ($("btnDiarioMapa")) $("btnDiarioMapa").onclick = () => { diarioMapaAberto = !diarioMapaAberto; diarioPintarMapa(); };
  if ($("btnDiarioPorDisc")) $("btnDiarioPorDisc").onclick = () => { diarioPorDiscAberto = !diarioPorDiscAberto; diarioPintarSaidas(diarioUltimo); };
  if ($("btnDiarioLimpar")) $("btnDiarioLimpar").onclick = () => { diarioLimparFiltros(); diarioMostrar = DIARIO_PAGINA; abrirDiario(); };
  try { diarioAmplo = localStorage.getItem("eac_diario_amplo") === "1"; } catch (e) { diarioAmplo = false; }
  if ($("btnDiarioAmpliar")) $("btnDiarioAmpliar").onclick = () => {
    diarioAmplo = !diarioAmplo;
    try { localStorage.setItem("eac_diario_amplo", diarioAmplo ? "1" : "0"); } catch (e) {}
    diarioAplicarAmplo();
  };
  if ($("diarioBusca")) $("diarioBusca").addEventListener("input", () => {
    diarioBusca = $("diarioBusca").value;
    diarioMostrar = DIARIO_PAGINA;
    abrirDiario();
  });
  vrIniciar();
  if ($("btnEdNovaDisc")) $("btnEdNovaDisc").onclick = ndAbrir;
  if ($("btnNdIncluir")) $("btnNdIncluir").onclick = ndIncluir;
  if ($("btnNdPrompt")) {
    $("btnNdPrompt").onclick = () => {
      const cx = $("ndPromptCx");
      cx.hidden = !cx.hidden;
      $("btnNdPrompt").textContent = t(cx.hidden ? "nd_prompt_btn" : "nd_prompt_btn_fechar");
      if (!cx.hidden) ndPintarPrompt();
    };
  }
  if ($("btnNdCopiar")) {
    cpVestir($("btnNdCopiar"), "");
    $("btnNdCopiar").onclick = () => {
      ndPintarPrompt();
      try { navigator.clipboard.writeText($("ndPrompt").value); } catch (e) {}
      const b2 = $("btnNdCopiar");
      const r = b2.textContent;
      b2.textContent = t("copied");
      setTimeout(() => { b2.textContent = r; }, 1800);
    };
  }
  if ($("btnNdAplicarIA")) {
    $("btnNdAplicarIA").textContent = t("nd_aplicar_ia");
    $("btnNdAplicarIA").onclick = () => ndAplicarIA();
  }
  /* o prompt cita a disciplina que se está criando: se o nome muda, ele
   * tem de mudar junto, senão a IA recebe um alvo velho */
  if ($("ndNome")) $("ndNome").addEventListener("input", ndPintarPrompt);
  if ($("btnNdFechar")) $("btnNdFechar").onclick = () => $("dlgNovaDisc").close();
  edRender();
}

/* CSV do plano priorizado — chamado pela sanfona de "Horas por assunto"
 * (docs/horas-assunto.js, #btnHorCsv). */
function edGerarCsv() {
  const r = lerEdital($("editalTexto").value);
  const plano = montarPlano(r, { horas: edHorasEmUso(r), horasFase: !!hrGrade(),
    prova: $("edProva").value, feitos: edProgresso });
  const itens = plano.itens;
  /* ponto e vírgula e vírgula decimal: é o que o Excel em português abre
     com dois cliques, sem assistente de importação */
  const linhas = ["Disciplina;Peso disc.;Tópico;Peso tóp.;Prioridade;Faixa;Semana;Minutos;Feito;Por quê"];
  itens.forEach((i) => linhas.push([i.disciplina, i.disciplinaPeso, i.nome, i.peso,
    i.prioridade, i.faixa, i.semana || "fora", i.minutos,
    i.feito ? "sim" : "não", i.motivo || ""]
    .map((c) => String(c).replace(/;/g, ",")).join(";")));
  const url = URL.createObjectURL(new Blob(["﻿" + linhas.join("\n")],
    { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = "edital-priorizado.csv";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  reg("EDITAL", "csv baixado", itens.length + " tópicos");
}

/* =====================================================================
 * FORMULÁRIO: INCLUIR / EXCLUIR DISCIPLINA
 * ===================================================================== */
let ndPeso = 3;

/* ---------------- O PROMPT DA DISCIPLINA ----------------
 *
 * Preencher 22 tópicos com peso e justificativa à mão é o tipo de
 * trabalho que ninguém faz duas vezes — e quando faz, faz mal: no
 * edital do TCE-PE, 17 disciplinas saíram com peso 3, o que anula a
 * priorização inteira (prioridade é peso da disciplina × peso do
 * tópico; se todos são 3, tudo empata).
 *
 * O prompt não escreve no edital: preenche os CAMPOS desta janela. O
 * texto só entra depois que a pessoa conferir e apertar Incluir — a
 * mesma regra dos outros rituais de IA do app. */
function ndMontarPrompt() {
  let concurso = "", banca = "";
  try {
    const cfg = (lerEdital($("editalTexto").value).cfg) || {};
    concurso = cfg.concurso || "";
    banca = cfg.banca || "";
  } catch (e) {}
  return t("nd_prompt", {
    concurso: concurso || "—",
    banca: banca || "—",
    disc: String(($("ndNome") || {}).value || "").trim() || "—",
  });
}

function ndPintarPrompt() {
  if (!$("ndPrompt")) return;
  $("ndPrompt").value = ndMontarPrompt();
}

/* LÊ A RESPOSTA DA IA.
 * Tolerante com o que muda entre modelos (acento em TÓPICOS, dois
 * pontos ausentes, linha em branco no meio) e rígido com o que
 * importa: sem nome de disciplina não há o que preencher. */
function ndLerRespostaIA(txt) {
  const linhas = String(txt || "").split(/\r?\n/);
  const semAcento = (x) => String(x).normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").toUpperCase();
  let nome = "", peso = null;
  const topicos = [];
  let emTopicos = false;
  linhas.forEach((l0) => {
    const l = String(l0).trim();
    if (!l) return;
    const chave = semAcento(l);
    if (/^DISCIPLINA\s*:?/.test(chave)) {
      nome = l.replace(/^[^:]*:?/, "").trim();
      emTopicos = false; return;
    }
    if (/^PESO\s*:?/.test(chave)) {
      const m = l.match(/(\d+)/);
      if (m) peso = Math.max(1, Math.min(5, Number(m[1])));
      emTopicos = false; return;
    }
    if (/^TOPICOS\s*:?/.test(chave)) { emTopicos = true; return; }
    if (emTopicos) topicos.push(l.replace(/^[-*\u2022]\s*/, ""));
  });
  return { nome, peso, topicos };
}

function ndAplicarIA() {
  const cru = String(($("ndColar") || {}).value || "").trim();
  if (!cru) { uiAlert(t("nd_ia_vazio")); return false; }
  const r = ndLerRespostaIA(cru);
  if (!r.nome) { uiAlert(t("nd_ia_sem_nome")); return false; }
  $("ndNome").value = r.nome;
  if (r.peso) { ndPeso = r.peso; ndPintarPesos(); }
  if (r.topicos.length) $("ndTopicos").value = r.topicos.join("\n");
  ndPintarPrompt();
  reg("EDITAL", "disciplina preenchida pela IA",
      r.nome + " · peso " + (r.peso || "?") + " · " + r.topicos.length + " tópicos");
  uiAlert(t("nd_ia_ok", { d: r.nome, p: r.peso || "?", n: r.topicos.length }));
  return true;
}

function ndAbrir() {
  ndPeso = 3;
  $("ndNome").value = "";
  $("ndTopicos").value = "";
  if ($("ndColar")) $("ndColar").value = "";
  if ($("ndPromptCx")) $("ndPromptCx").hidden = true;
  if ($("btnNdPrompt")) $("btnNdPrompt").textContent = t("nd_prompt_btn");
  ndPintarPrompt();
  ndPintarPesos();
  abrirModal("dlgNovaDisc");
  reg("EDITAL", "formulário de disciplina aberto");
}

/* Os cinco botões de peso, e ao lado o que JÁ existe em cada um.
 * Pedir "peso de 1 a 5" sem mostrar o resto foi o que produziu, no edital
 * do TCE-PE, 17 disciplinas com peso 3 — o que anula a priorização
 * inteira, porque a prioridade é peso da disciplina × peso do tópico. */
function ndPintarPesos() {
  const cx = $("ndPesos");
  cx.innerHTML = "";
  [1, 2, 3, 4, 5].forEach((p) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "nd-peso" + (p === ndPeso ? " ativa" : "");
    b.textContent = String(p);
    b.onclick = () => { ndPeso = p; ndPintarPesos(); };
    cx.append(b);
  });

  const mapa = $("ndMapa");
  mapa.innerHTML = "";
  const r = lerEdital($("editalTexto").value);
  const porPeso = {};
  r.disciplinas.forEach((d) => {
    (porPeso[d.peso] = porPeso[d.peso] || []).push(d.nome);
  });
  [5, 4, 3, 2, 1].forEach((p) => {
    const linha = document.createElement("div");
    linha.className = "nd-mapa-linha";
    const b = document.createElement("span");
    b.className = "nd-mapa-p"; b.textContent = p;
    const n = document.createElement("span");
    n.className = "nd-mapa-n";
    n.textContent = (porPeso[p] || []).join(", ") || t("nd_nenhuma");
    linha.append(b, n);
    mapa.append(linha);
  });
}

async function ndIncluir() {
  const antes = $("editalTexto").value;
  const r = edIncluirDisciplina(antes, $("ndNome").value, ndPeso, $("ndTopicos").value);
  if (r.erro === "sem_nome") { await uiAlert(t("nd_sem_nome")); return; }
  if (r.erro === "sem_topicos") { await uiAlert(t("nd_sem_topicos")); return; }
  if (r.erro === "repetida") { await uiAlert(t("nd_repetida", { n: r.nome })); return; }

  guardarVersao("antes de incluir disciplina", antes);
  $("editalTexto").value = r.texto;
  reg("EDITAL-DISCIPLINA", "incluída à mão: " + r.nome,
      "peso " + r.peso + ", " + r.topicos + " tópicos");
  edRender();
  if (typeof hubPintarAgenda === "function") hubPintarAgenda();
  $("dlgNovaDisc").close();
  /* só DEPOIS de incluir faz sentido falar do peso: agora dá para mostrar de quanto foi o deslocamento real */
  let rd = null;
  try { rd = edRedistribuir(antes, r.texto, r.nome); }
  catch (e) { reg("ERRO", "conta da fatia ao incluir disciplina", (e && e.message) || String(e)); }
  if (rd) await ndOferecerPeso(rd, r);
  else await uiAlert(t(r.topicos === 1 ? "nd_ok1" : "nd_ok", { n: r.nome, t: r.topicos }));
}

/* (19.336.0) A DISCIPLINA ENTROU: quanto ela vale, quanto as outras encolheram e como ficaria com um peso menor.
 *
 * O CASO: a oferta de "redistribuir proporcionalmente" era desenhada na aba Diagnóstico, e a inclusão acontece na aba
 * Plano; o redesenho seguinte a apagava. Quem a achava e tocava no botão não mudava peso nenhum (a busca no texto tinha
 * barras a mais e nunca achava a linha), a tela não dizia nada, e o registro dizia "redistribuídos".
 *
 * Agora é uma janela só, no lugar do "incluída com N tópicos", com os números das duas escolhas. Manter vem primeiro, e
 * fechar sem escolher também mantém: o peso foi você quem deu. A conta está em edRedistribuir (edital.js). */
const ND_FATIAS_MAX = 5;
function ndTabelaFatias(rd) {
  const pc = (x) => Math.round(x) + "%";
  const tab = document.createElement("table");
  tab.className = "nd-fat";
  const linha = (cels, tag, cls) => {
    const tr = document.createElement("tr");
    if (cls) tr.className = cls;
    cels.forEach((x) => { const c = document.createElement(tag); c.textContent = x; tr.append(c); });
    return tr;
  };
  const cab = document.createElement("thead"), corpo = document.createElement("tbody");
  cab.append(linha([t("nd_fat_disc"), t("nd_fat_antes"), t("ed_peso_n", { n: rd.de }), t("ed_peso_n", { n: rd.para })], "th"));
  corpo.append(linha([rd.nome, t("nd_fat_nova"), pc(rd.fatia), pc(rd.fatiaNova)], "td", "nd-fat-nova"));
  rd.outras.slice(0, ND_FATIAS_MAX).forEach((o) => corpo.append(linha([o.nome, pc(o.antes), pc(o.agora), pc(o.novo)], "td")));
  tab.append(cab, corpo);
  const cx = document.createElement("div");
  cx.className = "nd-fat-cx";
  cx.append(tab);
  const mais = rd.outras.length - ND_FATIAS_MAX;
  const nota = document.createElement("p");
  nota.className = "nota";
  nota.textContent = (mais > 0 ? estN("nd_fat_mais", mais) + " " : "") + t("nd_fat_nota");
  cx.append(nota);
  return cx;
}

/* troca o peso pelo NOME, no texto de agora: entre a pergunta e a resposta o texto pode ter mudado por outro caminho */
function ndPorPeso(nome, peso, motivo) {
  const antes = $("editalTexto").value;
  const d = lerEdital(antes).disciplinas.find((x) => x.nome === nome);
  const novo = d ? edTrocarPeso(antes, d.linha, peso) : antes;
  if (novo === antes) return false;
  guardarVersao(motivo, antes);
  $("editalTexto").value = novo;
  edRender();
  if (typeof hubPintarAgenda === "function") hubPintarAgenda();
  return true;
}

async function ndOferecerPeso(rd, r) {
  const f = Math.round(rd.fatia), g = Math.round(rd.fatiaNova);
  const v = await uiEscolha(t(r.topicos === 1 ? "nd_redis_txt1" : "nd_redis_txt",
    { n: rd.nome, t: r.topicos, p: rd.de, f, q: rd.para, g }), [
    { valor: "manter", rot: t("nd_redis_manter", { p: rd.de }), classe: "btn-verde" },
    { valor: "usar", rot: t("nd_redis_usar", { p: rd.para }), classe: "btn-cinza" },
  ], { corpo: ndTabelaFatias(rd) });
  if (v !== "usar") {
    reg("EDITAL-PESO", "peso mantido ao incluir", rd.nome + " " + rd.de + " · " + f + "% da prova");
    toastMsg(t("nd_redis_mantido", { n: rd.nome, p: rd.de }), 3000);
    return;
  }
  if (!ndPorPeso(rd.nome, rd.para, "antes de baixar o peso da disciplina incluída")) {
    reg("ERRO", "peso não trocado ao incluir", rd.nome + ": a linha não foi achada no texto");
    await uiAlert(t("nd_nao_achou", { n: rd.nome }));
    return;
  }
  reg("EDITAL-PESO", "peso baixado ao incluir", rd.nome + " " + rd.de + " → " + rd.para + " · " + f + "% → " + g + "% da prova");
  toastDesfazer(t("nd_redis_ok", { n: rd.nome, p: rd.para, g }), () => {
    const voltou = ndPorPeso(rd.nome, rd.de, "antes de desfazer o peso baixado");
    reg("EDITAL-PESO", voltou ? "peso de volta" : "peso não voltou", rd.nome + " → " + rd.de);
    toastMsg(voltou ? t("nd_redis_desfeito", { n: rd.nome, p: rd.de }) : t("nd_nao_achou", { n: rd.nome }), 3000);
  });
}

async function ndExcluir(nome) {
  const antes = $("editalTexto").value;
  const r = edExcluirDisciplina(antes, nome, edProgresso);
  if (r.erro) { await uiAlert(t("nd_nao_achou", { n: nome })); return; }
  /* (19.70.0) o botão da confirmação diz o que faz, em vermelho — não um "OK" genérico */
  if (!(await uiConfirm(t("nd_excluir_conf", {
    n: r.nome, t: r.topicos, m: r.marcados }), { ok: t("nd_excluir_ok"), perigo: true }))) return;

  guardarVersao("antes de excluir disciplina", antes);
  $("editalTexto").value = r.texto;
  /* NÃO mexe em edProgresso nem no diário: o diário é o histórico do que
   * você fez, e histórico não se reescreve porque o plano mudou. As marcas
   * ficam guardadas pela chave "disciplina›tópico" — se a disciplina
   * voltar, elas voltam com ela. */
  reg("EDITAL-DISCIPLINA", "excluída: " + r.nome,
      r.topicos + " tópicos saíram do plano, " + r.marcados
      + " marcações guardadas para o caso de voltar");
  edRender();
  if (typeof hubPintarAgenda === "function") hubPintarAgenda();
  /* (19.70.0) e dá para voltar atrás com um toque: o aviso traz "Desfazer", que devolve o texto de antes */
  toastDesfazer(t("nd_excluida_desfazer", { n: r.nome }), () => {
    guardarVersao("antes de desfazer a exclusão de disciplina", $("editalTexto").value);
    $("editalTexto").value = antes;
    reg("EDITAL-DISCIPLINA", "exclusão desfeita: " + r.nome, "");
    edRender();
    if (typeof hubPintarAgenda === "function") hubPintarAgenda();
    toast("nd_desfeita");
  });
}

/* =====================================================================
 * TELA "O QUE EU JÁ ESTUDEI DISTO?"
 * ===================================================================== */
let vkTriagem = [];        /* candidatos de nome idêntico + a escolha de cada */
let vkPendentesIa = [];    /* o que vai no prompt */
/* A LISTA DA ESQUERDA QUE FOI MANDADA À IA.
 * A conferência precisa dela para reconhecer as respostas, e não pode
 * recalculá-la: no modo dos dois editais ela depende da disciplina
 * escolhida, e trocar a disciplina depois de copiar o prompt faria a
 * colagem descartar a resposta inteira dizendo "não achei". */
let vkOrigemIa = [];
/* AS DUPLAS QUE A TRIAGEM SEMÂNTICA ESCOLHEU.
 * Vazio = ninguém triou, e o fluxo é o de sempre (duas listas, uma
 * disciplina por vez). Cheio = o prompt passa a classificar duplas
 * prontas, e o log mostra a proximidade de cada uma. */
let vzDuplasAtuais = [];
let vzCortados = 0;

/* ------------------------------------------------------------------
 * O ACERVO DO OUTRO CONCURSO, com os quatro depósitos reais.
 *
 * vinculos.js não conhece material.js nem questoes.js — ele é sobre a
 * LIGAÇÃO, não sobre o que está ligado. É aqui, na camada de tela, que
 * os quatro acervos se juntam; e é por isso que a função lá aceita os
 * mapas de fora e o teste consegue entregar mapas de mentira.
 * ------------------------------------------------------------------ */
function vkAcervoDoTopico(disciplina, topico) {
  /* (19.349.0) os mapas são os mesmos para todas as linhas da agenda: um por pintura. O diário pode crescer no meio dela */
  return vkAcervoDe(disciplina, topico, daPintura("acervo", (edDiario || []).length, vkAcervoMapas));
}
function vkAcervoMapas() {
  /* a chave do vínculo é normalizada; os acervos usam a original. O
   * diário é a ponte: ele guarda a chave real de cada estudo. */
  const chaveReal = {};
  const nomeReal = {};
  const estudo = {};
  (edDiario || []).forEach((x) => {
    if (!x || !x.n || x.a === "pendente") return;
    const norm = vkChave(x.disc, x.n);
    const real = (typeof matChave === "function")
      ? matChave(x.disc, x.n) : (x.disc + "›" + x.n).toLowerCase();
    chaveReal[norm] = real;
    if (!nomeReal[norm]) nomeReal[norm] = (x.disc || "") + "›" + x.n;
    /* o registro MAIS RECENTE manda: um tópico estudado duas vezes tem
     * duas linhas no diário, e a data que importa é a última */
    const antes = estudo[norm];
    if (!antes || String(x.d || "") > String(antes.data || "")) {
      estudo[norm] = { data: x.d || "", concurso: x.cc || "", acao: x.a || "" };
    }
  });

  /* matResumos e a variavel viva do modulo de material; matResumosAtual
   * so existe no simulador de teste, e usa-la aqui daria um objeto vazio
   * no navegador — o acervo apareceria sempre sem resumo nem cartoes. */
  const resumos = (typeof matResumos !== "undefined" && matResumos) || {};
  const leis = {};
  const questoes = {};
  Object.keys(chaveReal).forEach((norm) => {
    const real = chaveReal[norm];
    try {
      leis[real] = (typeof leisDoTopico === "function")
        ? leisDoTopico(real) : [];
    } catch (e) { leis[real] = []; }
    try {
      questoes[real] = (typeof qsContarDoTopico === "function")
        ? qsContarDoTopico(real) : 0;
    } catch (e) { questoes[real] = 0; }
  });

  /* EM QUAL EDITAL CADASTRADO CADA TÓPICO EXISTE.
   *
   * É a resposta certa para "de qual concurso é isto?" quando o diário
   * não registrou nada. O primeiro edital que contém o tópico vence: um
   * mesmo nome em dois editais é raro, e quando acontece qualquer um dos
   * dois é uma resposta melhor do que nenhuma. */
  const editalDoTopico = {};
  /* QUAL DELES AINDA VAI ACONTECER.
   *
   * É o que separa os dois usos do vínculo. De um concurso que já
   * passou só interessa o MATERIAL — o registro de "estudei isto para o
   * TCE-PE" não muda nada hoje. De um concurso que ainda vem, a
   * coincidência é o próprio aviso: você vai estudar isto duas vezes
   * sem perceber. */
  const editalAtivo = {};
  const hoje = hojeISO();
  (typeof editais !== "undefined" ? editais : []).forEach((e) => {
    const nome = vkNomeDoEdital(e.id) || e.nome || "";
    const r = lerEdital(e.texto || "");
    const s3 = typeof edSituacao === "function" ? edSituacao(e) : {};
    /* sem data de prova, conta como ativo: um edital que você ainda não
     * datou é um edital que você ainda pretende fazer, e chamá-lo de
     * encerrado esconderia justamente o aviso que ele deve dar */
    const prova = (s3 && s3.prova) || (r.cfg && r.cfg.prova) || "";
    const vivo = !prova || String(prova).slice(0, 10) >= hoje;
    (r.disciplinas || []).forEach((d) => {
      (d.topicos || []).forEach((tp) => {
        const k = vkChave(d.nome, tp.nome);
        if (!editalDoTopico[k]) editalDoTopico[k] = nome;
        if (vivo) editalAtivo[k] = true;
        if (!chaveReal[k]) chaveReal[k] = matChave(d.nome, tp.nome);
        /* o nome do edital vence o do diário: é o texto que você
         * escreveu no plano, e é como o assunto aparece em toda parte */
        nomeReal[k] = d.nome + "›" + tp.nome;
      });
    });
  });

  return { chaveReal, nomeReal, estudo, resumos, leis, questoes, editalDoTopico, editalAtivo };
}

/* ------------------------------------------------------------------
 * A GAVETA DE CONSULTA
 * ------------------------------------------------------------------ */
/* O GESTO INVERSO DO ESPELHO: "estudei isto para OUTRO edital; dar como estudado AQUI". Só o app propõe; a pessoa confirma, e o
 * desfazer está no diário (a linha nasce como espelho, com 0 minuto). Devolve o que seria/foi gravado. */
function vkaInversoInfo(o, disciplina, topico, aquiId) {
  const lista = typeof editais !== "undefined" ? editais : [];
  const AQUI = lista.find((e) => String(e.id) === String(aquiId));
  if (!AQUI) return null;
  let tp = null;
  try { (lerEdital(AQUI.texto || "").disciplinas || []).forEach((d) => (d.topicos || []).forEach((x) => { if (!tp && vkChave(d.nome, x.nome) === vkChave(disciplina, topico)) tp = { d, x }; })); } catch (e) {}
  if (!tp) return null;
  const aberto = !!(typeof edAberto === "function" && edAberto() && String(edAberto().id) === String(AQUI.id));
  const prog = aberto ? edProgresso : (AQUI.progresso = AQUI.progresso || {});
  const dest = { chave: (tp.d.nome + "›" + tp.x.nome).toLowerCase(), ramos: (tp.x.ramos || []).map((r) => r.id), disciplina: tp.d.nome, topico: tp.x.nome };
  /* o que foi feito LÁ: os ramos estudados (se houver marcas de ramo) ou o tópico inteiro */
  const idsLa = (o.ramosEstudados || []).map((r) => r.id);
  const estado = idsLa.length ? ((o.ramosEstudados || []).every((r) => r.e === "revisado") ? "revisado" : "feito") : (o.estadoAtual === "revisado" ? "revisado" : (o.estadoAtual === "feito" ? "feito" : null));
  if (!estado) return { AQUI, aberto, prog, dest, estado: null, idsLa, muda: false };
  const seco = edEspelharMarcas(JSON.parse(JSON.stringify(prog)), dest, estado, idsLa, hojeISO(), o.editalId);
  return { AQUI, aberto, prog, dest, estado, idsLa, muda: seco.length > 0 };
}
async function edDarComoEstudadoAqui(o, disciplina, topico, aquiId, confirmar) {
  const inf = vkaInversoInfo(o, disciplina, topico, aquiId);
  if (!inf || !inf.estado || !inf.muda) return [];
  const conf = confirmar || uiConfirm;
  if (!(await conf(t("vka_inverso_conf", { e: o.editalNome, t: o.topico, s: t(inf.estado === "revisado" ? "ed_ramo_revisado" : "ed_topico_estudado"), a: inf.AQUI.nome || "" })))) return [];
  const hoje = hojeISO();
  const mud = edEspelharMarcas(inf.prog, inf.dest, inf.estado, inf.idsLa, hoje, o.editalId);
  if (!mud.length) return [];
  edDiario.push({ d: hoje, c: inf.dest.chave, n: inf.dest.topico, disc: inf.dest.disciplina, p: 0, m: 0, f: null, a: inf.estado,
    esp: o.editalId || "-", edE: inf.AQUI.id, esm: mud, cc: inf.AQUI.nome || "" });
  if (inf.aberto) edSalvar(); else { inf.AQUI.tocado = new Date().toISOString(); if (typeof edSalvarLista === "function") edSalvarLista(); }
  salvarDiario();
  try { reg("EDITAL-PROGRESSO", "espelho inverso: " + inf.estado + " · " + inf.dest.topico, "de " + o.editalNome); } catch (e) {}
  if (typeof edRender === "function") edRender();
  if (typeof hubPintarAgenda === "function") hubPintarAgenda();
  return mud;
}

function vkaAbrir(disciplina, topico, editalAqui) {
  const ac = vkAcervoDoTopico(disciplina, topico);
  let outrosEd = [];
  const aquiId = editalAqui || ((typeof edAberto === "function" && edAberto()) ? edAberto().id : "");
  try { outrosEd = vkEspelhosDe(disciplina, topico, aquiId, typeof editais !== "undefined" ? editais : [], { incluirEncerrados: true }); } catch (e) { outrosEd = []; }
  const sub = $("vkaSub");
  if (sub) sub.textContent = t("vka_sub", { d: disciplina, t: topico });
  const box = $("vkaLista");
  if (!box) return;
  box.innerHTML = "";

  (ac.itens || []).forEach((x) => {
    const li = document.createElement("div");
    li.className = "vka-item";
    const cab = document.createElement("div");
    cab.className = "vka-cab";
    cab.textContent = x.disciplina + " › " + x.topico;
    li.append(cab);

    /* QUANDO E PARA QUEM. É o par que decide: "estudei há 40 dias para o
     * TCE-PE" e "estudei há dois anos" pedem coisas diferentes. */
    /* A FRASE SEGUE O DADO, e não o contrário.
     *
     * Havia uma frase só — "Estudado para {c}" — usada tanto para o
     * registro do diário quanto para a dedução de "em qual edital este
     * tópico existe". Resultado: tópico nenhum estudado aparecia como
     * estudado, em dois editais marcando 0%.
     *
     * São três estados e três frases:
     *   · estudado, com data  → "Estudado para X em 12/03, há 40 dias"
     *   · não estudado, edital que ainda vem → "Também cai em X"
     *   · não estudado, edital encerrado → "Consta no edital de X" */
    const q = document.createElement("div");
    q.className = "vka-quando" + (x.estudado ? "" : " vka-so-consta");
    let txt;
    if (x.estudado) {
      txt = t(x.acao === "revisado" ? "vka_revisado_em" : "vka_estudado_em",
              { c: x.concurso || "?", d: x.data || "" });
      if (typeof difDias === "function") {
        const dias = difDias(x.data);
        if (isFinite(dias)) txt += t("vka_ha_dias", { n: dias });
      }
    } else {
      txt = t(x.ativo ? "vka_tambem_cai" : "vka_so_consta",
              { c: x.ondeConsta || x.concurso || "?" });
    }
    q.textContent = txt;
    li.append(q);

    const acervo = document.createElement("div");
    acervo.className = "vka-acervo";
    const botao = (rot, fn) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn-min";
      b.textContent = rot;
      b.onclick = fn;
      acervo.append(b);
    };
    if (x.resumoChars) {
      botao(t("vka_resumo", { n: x.resumoChars }) + " · " + t("vka_abrir"),
            () => vkaIrPara(x, "resumo"));
    }
    if (x.cartoes) {
      botao(t("vka_cartoes", { n: x.cartoes }) + " · " + t("vka_abrir"),
            () => vkaIrPara(x, "cartoes"));
    }
    if (x.leis) {
      botao(t("vka_leis", { n: x.leis }) + " · " + t("vka_abrir"),
            () => vkaIrPara(x, "leis"));
    }
    if (x.questoes) {
      botao(t("vka_questoes", { n: x.questoes }) + " · " + t("vka_abrir"),
            () => vkaIrPara(x, "questoes"));
    }
    if (!x.temAlgo) {
      const n = document.createElement("div");
      n.className = "vka-nada";
      /* "foi estudado mas não sobrou material" só pode ser dito de um
       * tópico que foi mesmo estudado. Para os outros, a verdade é
       * mais simples: não há material daquele lado. */
      n.textContent = t(x.estudado ? "vka_nada" : "vka_sem_material");
      acervo.append(n);
    }
    li.append(acervo);
    /* "dar como estudado aqui": só quando LÁ há estudo marcado no edital e aqui ainda não consta */
    /* o mesmo assunto pode constar em mais de um edital: uma linha para cada um que tem estudo marcado */
    outrosEd.filter((z) => vkChave(z.disciplina, z.topico) === vkChave(x.disciplina, x.topico)).forEach((oLa) => {
    if (oLa.estadoAtual || (oLa.ramosEstudados || []).length) {
      const inf = vkaInversoInfo(oLa, disciplina, topico, aquiId);
      if (inf && inf.estado) {
        const lin = document.createElement("div");
        lin.className = "vka-inverso";
        const bi = document.createElement("button");
        bi.type = "button";
        bi.className = "btn-min vka-inverso-bt";
        bi.disabled = !inf.muda;
        bi.textContent = t(inf.muda ? "vka_inverso" : "vka_inverso_ja");
        bi.title = t("vka_inverso_tip", { e: oLa.editalNome });
        bi.onclick = async () => { const r = await edDarComoEstudadoAqui(oLa, disciplina, topico, aquiId); if (r.length) vkaAbrir(disciplina, topico, editalAqui); };
        lin.append(bi);
        li.append(lin);
      }
    }
    });
    box.append(li);
  });

  abrirModal("dlgVkAcervo");
  reg("VINCULO", "acervo de outro concurso consultado",
      disciplina + " › " + topico + " · " + (ac.itens || []).length + " ligado(s)");
}

/* ABRIR O MATERIAL DO OUTRO TÓPICO — o de lá, no lugar dele.
 *
 * Nunca copiar para cá. Trazer o texto para o tópico desta prova
 * misturaria o recorte de dois concursos num resumo só, e ninguém
 * saberia depois qual parte foi escrita para qual banca. */
function vkaIrPara(item, onde) {
  $("dlgVkAcervo").close();
  const alvo = { disciplina: item.disciplina, nome: item.topico };
  if (onde === "questoes" && typeof qsUiAbrirDoTopico === "function") {
    qsUiAbrirDoTopico(item.chave);
    return;
  }
  if (typeof matAbrirEditor === "function") {
    matAbrirEditor(alvo, true);
    if (onde === "cartoes" && typeof matCartoesAbrir === "function") {
      matCartoesAbrir();
    }
  }
}

function vkPendentesDoEdital() {
  const r = lerEdital($("editalTexto").value);
  const plano = montarPlano(r, { horas: Number($("edHoras").value) || r.cfg.horas,
    prova: $("edProva").value, feitos: edProgresso });
  /* só os PENDENTES: comparar o que já foi estudado aqui é desperdício e
   * ainda polui a conferência com pares inúteis */
  return edTopicosPendentes(plano.itens);
}

/* Os editais que podem entrar na comparação. */
function vkEditaisPara(sel, escolhido) {
  if (!sel) return;
  sel.innerHTML = "";
  (typeof editais !== "undefined" ? editais : []).forEach((e) => {
    const o = document.createElement("option");
    o.value = e.id;
    const cfg = lerEdital(e.texto || "").cfg || {};
    o.textContent = e.nome || cfg.concurso || t("ed_sem_nome");
    if (String(e.id) === String(escolhido)) o.selected = true;
    sel.append(o);
  });
  /* o VALUE explícito, além do "selected" na opção: são duas formas de
   * dizer a mesma coisa, e só a primeira é lida por quem pergunta
   * "sel.value" logo depois — inclusive o próprio app, três linhas
   * abaixo, ao montar o resumo. */
  const primeiro = (typeof editais !== "undefined" ? editais : [])[0];
  sel.value = String(escolhido || (primeiro ? primeiro.id : ""));
}

/* O CABEÇALHO DE UM EDITAL — nome do concurso e cargo, que é o que
 * decide se dois assuntos homônimos são a mesma coisa. */
function vkNomeDoEdital(id) {
  const e = (typeof editais !== "undefined" ? editais : [])
    .filter((x) => String(x.id) === String(id))[0];
  if (!e) return "";
  const cfg = lerEdital(e.texto || "").cfg || {};
  return cfg.concurso || e.nome || "";
}

/* Os pendentes de um edital ESCOLHIDO — não mais só o aberto. */
function vkPendentesDe(id) {
  const e = (typeof editais !== "undefined" ? editais : [])
    .filter((x) => String(x.id) === String(id))[0];
  if (!e) return [];
  const r = lerEdital(e.texto || "");
  const s2 = typeof edSituacao === "function" ? edSituacao(e) : {};
  const plano = montarPlano(r, { horas: (r.cfg || {}).horas || 10,
    prova: s2.prova, feitos: e.progresso || {} });
  return edTopicosPendentes(plano.itens);
}

/* O que foi estudado NUM edital: o diário filtrado pelo concurso dele. */
function vkEstudadosDe(id) {
  const nome = vkNomeDoEdital(id);
  const doEdital = (edDiario || []).filter((x) =>
    !nome || String(x.cc || "") === nome);
  /* sem nome de concurso no diário antigo, vale tudo: registros de antes
   * da marca de concurso não podem sumir da comparação */
  return vkEstudados(doEdital.length ? doEdital : edDiario);
}

/* ------------------------------------------------------------------
 * OS DOIS MODOS
 *
 * "estudei" — a origem é o DIÁRIO. Responde "o que eu não preciso
 *   refazer?", e só enxerga o que já foi estudado.
 * "ambos"   — a origem são os PENDENTES do outro edital. Responde "o que
 *   eu vou estudar duas vezes sem perceber?", que é a pergunta de quem
 *   tem duas provas abertas ao mesmo tempo.
 *
 * O vínculo criado é o mesmo objeto nos dois casos, e é por isso que
 * este segundo modo não trouxe estrutura nova: assim que o diário
 * registrar qualquer um dos lados, o material passa a aparecer do outro
 * lado sozinho.
 * ------------------------------------------------------------------ */
let vkModo = "estudei";

function vkEhAmbos() { return vkModo === "ambos"; }

/* A LISTA DA ESQUERDA. É o único ponto em que os dois modos divergem. */
function vkOrigemDe(id) {
  return vkEhAmbos() ? vkComoOrigem(vkPendentesDe(id)) : vkEstudadosDe(id);
}

/* Trocar de modo ou de edital JOGA FORA A TRIAGEM.
 * As duplas foram calculadas para um par de editais; mantê-las depois
 * de trocar um dos lados montaria um prompt sobre um concurso e uma
 * conferência sobre outro. */
function vzEsquecer() {
  vzDuplasAtuais = [];
  vzCortados = 0;
  if ($("vzEstado")) $("vzEstado").hidden = true;
}

function vkTrocarModo(m) {
  if (vkModo === m) return;
  vkModo = m;
  vzEsquecer();
  reg("VINCULO", "modo da comparacao", m);
  vkPintarModo();
  vkPintarDiscs();
  vkPintarLados();
}

/* O que muda na tela quando o modo muda: os rótulos dos dois lados, a
 * explicação do topo, o texto dos dois passos e a faixa de disciplinas.
 * Deixar qualquer um destes falando do outro modo seria a tela dizendo
 * uma coisa e fazendo outra. */
function vkPintarModo() {
  const amb = vkEhAmbos();
  /* TRIADO, O PASSO 1 MUDA DE ASSUNTO.
   *
   * O prompt deixa de ser "esta disciplina contra aquela" e passa a ser
   * "estas duplas prontas". A tela dizia as duas coisas ao mesmo tempo:
   * o resumo anunciava "a escolha por disciplina não é mais
   * necessária" e o botão logo abaixo continuava "Criar prompt DESTA
   * disciplina". */
  const triado = amb && vzDuplasAtuais.length > 0;
  const liga = (id, on) => {
    const b = $(id);
    if (b && b.classList) b.classList.toggle("vk-modo-on", on);
  };
  liga("btnVkModoEstudei", !amb);
  liga("btnVkModoAmbos", amb);
  const põe = (id, chave) => { if ($(id)) $(id).textContent = t(chave); };
  põe("vkExplica", amb ? "vk_explica_ambos" : "vk_explica");
  põe("vkRotDe", amb ? "vk_de_ambos" : "vk_de_onde");
  põe("vkRotPara", amb ? "vk_para_ambos" : "vk_para_onde");
  põe("btnVkPrompt", triado ? "vk_prompt_btn_duplas"
    : (amb ? "vk_prompt_btn_ambos" : "vk_prompt_btn"));
  põe("vkPromptExp", triado ? "vk_prompt_exp_duplas"
    : (amb ? "vk_prompt_exp_ambos" : "vk_prompt_exp"));
  põe("vkColarExp", amb ? "vk_colar_exp_ambos" : "vk_colar_exp");
  /* O RECORTE À MÃO É O CAMINHO SEM CHAVE. Com as duplas na mesa, a
   * disciplina deixou de ser o modo de encurtar a pergunta, e deixar os
   * dois seletores na tela sugeriria que ainda mandam em alguma coisa. */
  if ($("vkDiscs")) $("vkDiscs").hidden = !amb || vzDuplasAtuais.length > 0;
  if ($("vzPasso")) $("vzPasso").hidden = !amb;
  if (amb) vzPintarChave();
  /* o atalho dos nomes idênticos é do outro modo: ali ele compara o que
   * foi estudado; aqui não há nada estudado para comparar */
  if (amb && $("vkAtalho")) $("vkAtalho").hidden = true;
}

/* AS DISCIPLINAS DOS DOIS LADOS, com o par provável já escolhido.
 * O palpite é do app; a escolha é de quem estuda. */
function vkPintarDiscs() {
  if (!vkEhAmbos()) return;
  const de = ($("vkDeEdital") || {}).value || "";
  const para = ($("vkParaEdital") || {}).value || "";
  const dA = vkDisciplinasDe(vkPendentesDe(de));
  const dB = vkDisciplinasDe(vkPendentesDe(para));
  const encher = (sel, lista, escolhido, pedirEscolha) => {
    if (!sel) return;
    sel.innerHTML = "";
    if (pedirEscolha) {
      const o0 = document.createElement("option");
      o0.value = ""; o0.textContent = t("vk_disc_escolha");
      o0.selected = true;
      sel.append(o0);
    }
    lista.forEach((nome) => {
      const o = document.createElement("option");
      o.value = nome; o.textContent = nome;
      if (nome === escolhido) o.selected = true;
      sel.append(o);
    });
    sel.value = pedirEscolha ? (escolhido || "") : (escolhido || lista[0] || "");
  };
  const antesA = ($("vkDeDisc") || {}).value || "";
  const escolhaA = dA.indexOf(antesA) >= 0 ? antesA : (dA[0] || "");
  encher($("vkDeDisc"), dA, escolhaA);
  /* o outro lado acompanha: trocar a disciplina da esquerda e deixar a
   * direita parada montaria um prompt comparando duas matérias que não
   * têm nada a ver — e a IA responderia alguma coisa */
  /* SEM PAR PLAUSÍVEL, NENHUM. O "|| dB[0]" era um chute com cara de
   * sugestão: na tela real ele casou "Sistema Tributário Brasileiro"
   * com "Ciência de Dados", que é a primeira disciplina do outro
   * edital. A função vkParDisciplina foi escrita justamente para não
   * chutar — e a tela reintroduzia o chute na linha seguinte.
   *
   * Um seletor pedindo escolha é honesto; um seletor já preenchido com
   * disparate parece que o app sabe alguma coisa. */
  const sugerida = vkParDisciplina(escolhaA, dB);
  encher($("vkParaDisc"), dB, sugerida, !sugerida);
}

/* =====================================================================
 * A TRIAGEM SEMÂNTICA (PASSO 0)
 *
 * Ela ORDENA e ENCURTA. Não vincula, não marca, não decide — e a
 * insistência tem motivo: um vínculo errado faz um tópico sumir da
 * agenda, e esse erro não pode nascer de uma multiplicação de vetores.
 * O cosseno mede "falam do mesmo assunto?"; a pergunta do aplicativo é
 * "estudar um cobre o outro, para estes dois cargos?" — e o cargo não
 * está escrito no nome do tópico.
 *
 * O que ela resolve é o tamanho. 533 × 232 = 123.656 duplas viram umas
 * duzentas e cinquenta, de todo o edital de uma vez, e o recorte à mão
 * por disciplina deixa de ser necessário.
 * ===================================================================== */
function vzEstadoTexto(chave, dados, erro) {
  const el = $("vzEstado");
  if (!el) return;
  el.hidden = false;
  el.className = "vz-estado" + (erro ? " vz-erro" : "");
  el.innerHTML = "";
  const b = document.createElement("b");
  b.textContent = t(chave, dados || {});
  el.append(b);
}

function vzPintarChave() {
  const selo = $("vzChaveSelo");
  if (!selo) return;
  const c = (typeof vzChaveApi === "function") ? vzChaveApi() : "";
  selo.textContent = c
    ? t("vz_chave_tem", { c: vzChaveResumida(c) })
    : t("vz_chave_falta");
}

function vzAbrirChave(aba) {
  if ($("vzChaveCampo")) $("vzChaveCampo").value = "";
  const agora = $("vzChaveAgora");
  const c = vzChaveApi();
  if (agora) {
    agora.textContent = c ? "● " + t("vz_chave_tem", { c: vzChaveResumida(c) })
                          : "○ " + t("vz_chave_falta");
    agora.className = "vz-chave-agora" + (c ? " tem" : "");
  }
  /* (v18.97.0) usar a chave também na jurisprudência: escolha da pessoa, desligada por padrão */
  if ($("chkVzJurIa")) $("chkVzJurIa").checked = typeof jurIaLigada === "function" && jurIaLigada();
  /* (19.125.0) e no "preparar o tópico": outra escolha, também desligada por padrão */
  if ($("chkVzPrepIa")) $("chkVzPrepIa").checked = typeof prepIaLigada === "function" && prepIaLigada();
  /* (19.139.0) e nas "Leis do edital": conferir a lista de leis, também desligada por padrão */
  if ($("chkVzLedIa")) $("chkVzLedIa").checked = typeof ledIaLigada === "function" && ledIaLigada();
  if ($("chkVzAeIa")) $("chkVzAeIa").checked = typeof aeIaLigada === "function" && aeIaLigada();
  /* (19.330.0) e no "Pedir à IA": ligada quando a pessoa aceitou o aviso do Google */
  if ($("chkVzPedir")) $("chkVzPedir").checked = typeof jeiAceitou === "function" && jeiAceitou();
  /* (v18.99.0) as abas: chave · consumo · faturas (o selo do cabeçalho e a jurisprudência abrem no consumo) */
  if (typeof iacAba === "function") iacAba(aba === "consumo" || aba === "faturas" ? aba : "chave");
  abrirModal("dlgVzChave");
}

/* A triagem apaga o resultado anterior ANTES de começar.
 * Deixar as duplas velhas na tela durante uma chamada que pode falhar
 * faria a pessoa copiar o prompt do edital errado sem perceber. */
/* "opc" existe para o teste poder responder no lugar da rede E exercer
 * ESTE caminho — o que o botão chama. A primeira versão do teste
 * chamava vzDuplas direto, uma camada abaixo, e com isso a asserção
 * mais importante do arquivo ("a triagem não vincula") passava mesmo
 * com uma linha de vkAplicar plantada bem aqui. Testar a camada de
 * baixo é testar o que eu escolhi testar, não o que a pessoa aperta. */
async function vzTriar(opc) {
  const de = ($("vkDeEdital") || {}).value || "";
  const para = ($("vkParaEdital") || {}).value || "";
  if (String(de) === String(para)) { await uiAlert(t("vk_mesmo_edital")); return; }
  if (!vzChaveApi()) { vzAbrirChave(); return; }

  vzDuplasAtuais = [];
  vzCortados = 0;
  vkPintarLados();

  const a = vkComoOrigem(vkPendentesDe(de));
  const b = vkPendentesDe(para).map((x) =>
    ({ disciplina: x.disciplina, topico: x.nome }));
  if (!a.length || !b.length) { await uiAlert(t("vk_sem_pendentes")); return; }

  const btn = $("btnVzTriar");
  if (btn) { btn.disabled = true; }
  vzEstadoTexto("vz_indo", { n: a.length + b.length });
  try {
    const r = await vzDuplas(a, b, Object.assign({
      andamento: (feitos, total) =>
        vzEstadoTexto("vz_andamento", { f: feitos, t: total }),
    }, opc || {}));
    vzDuplasAtuais = r.pares;
    vzCortados = r.cortados;
    reg("VINCULO", "triagem semantica",
        r.pares.length + " duplas de " + (a.length * b.length)
        + " possiveis, " + r.cortados + " acima do teto");
    if (typeof vzLogGravar === "function") {
      vzLogGravar("triagem", {
        origem: a.length, destino: b.length,
        possiveis: a.length * b.length,
        duplas: r.pares.length, cortados: r.cortados, tokens: r.tokens,
      }, r.pares.slice(0, 6).map((x) =>
        Math.round(x.score * 100) + "%  " + x.de.topico + " ↔ " + x.para.topico));
    }
    vzEstadoTexto("vz_pronto", {
      n: r.pares.length, p: a.length * b.length,
      f: r.pares.filter((x) => x.faixa === "forte").length,
      c: r.cortados,
    });
    /* A TELA INTEIRA MUDA, não só o resumo.
     *
     * Triado, o recorte por disciplina deixa de valer e o passo 1 passa
     * a mandar as duplas prontas. Repintar só o resumo deixava a faixa
     * de disciplinas na tela e o botão dizendo "Criar prompt DESTA
     * disciplina" — a tela afirmando uma coisa e o botão fazendo outra,
     * que é o defeito mais caro que uma ferramenta de decisão pode ter. */
    vkPintarModo();
  } catch (e) {
    /* O MOTIVO NA TELA. "Falhou" manda tentar de novo nos três casos, e
     * só um deles melhora tentando de novo. */
    const q = String((e && e.message) || "rede");
    const chave = q === "chave_recusada" ? "vz_erro_chave"
      : q === "cota" ? "vz_erro_cota"
        : q === "sem_chave" ? "vz_chave_falta"
          : q === "resposta_incompleta" ? "vz_erro_incompleta" : "vz_erro_rede";
    vzEstadoTexto(chave, { d: (e && e.detalhe) || "" }, true);
    reg("VINCULO", "triagem semantica falhou", q);
  }
  if (btn) btn.disabled = false;
  vkPintarLados();
}

/* A proximidade de uma dupla, para o log. Devolve null quando não houve
 * triagem — e null não é 0: "não medi" e "medi e deu zero" viram a
 * mesma coisa se forem o mesmo valor. */
function vzScoreDe(dA, tA, dB, tB) {
  if (!vzDuplasAtuais.length) return null;
  const k = (d, x) => vkChave(d, x);
  const alvo = k(dA, tA) + "|" + k(dB, tB);
  const inv = k(dB, tB) + "|" + k(dA, tA);
  const achou = vzDuplasAtuais.filter((p) => {
    const s = k(p.de.disciplina, p.de.topico) + "|"
      + k(p.para.disciplina, p.para.topico);
    return s === alvo || s === inv;
  })[0];
  return achou ? achou.score : null;
}

function vkAbrir() {
  /* DOIS EDITAIS DIFERENTES, SEMPRE — inclusive quando não há edital
   * aberto.
   *
   * A tela abria com o mesmo concurso dos dois lados e o aviso vermelho
   * "escolha dois editais diferentes" já na cara de quem entrou. O erro
   * estava no caso de borda: sem edital aberto, "abertoId" ficava vazio
   * e os dois seletores caíam no primeiro da lista.
   *
   * Um aviso que aparece antes de a pessoa fazer qualquer coisa não é
   * um aviso — é uma configuração errada com cara de erro do usuário. */
  const lista = (typeof editais !== "undefined" ? editais : []);
  const abertoId = (typeof edAberto === "function" && edAberto())
    ? edAberto().id : (lista[0] ? lista[0].id : "");
  const outro = lista.filter((e) => String(e.id) !== String(abertoId))[0];
  vkEditaisPara($("vkDeEdital"), outro ? outro.id : abertoId);
  vkEditaisPara($("vkParaEdital"), abertoId);
  vkPintarModo();
  vkPintarDiscs();
  vkPintarLados();
  abrirModal("dlgJaEstudei");
  reg("VINCULO", "comparacao entre editais aberta", vkModo);
}

/* O RESUMO SE REESCREVE A CADA MUDANÇA.
 *
 * Antes era escrito uma vez, ao abrir, e a lista se repintava sozinha —
 * dava "1 têm nome idêntico" ao lado de "nenhum tópico tem nome
 * idêntico", as duas frases na mesma tela. Número que não acompanha o
 * que descreve é pior que número nenhum. */
function vkPintarLados() {
  const de = ($("vkDeEdital") || {}).value || "";
  const para = ($("vkParaEdital") || {}).value || "";
  const res = $("vkResumo");
  const at = $("vkAtalho");
  if (String(de) === String(para)) {
    if (res) res.textContent = t("vk_mesmo_edital");
    if (at) at.hidden = true;
    vkTriagem = [];
    vkPendentesIa = [];
    return;
  }
  /* NO MODO DOS DOIS EDITAIS, A COMPARAÇÃO É POR DISCIPLINA.
   * Sem o recorte seriam 533 × 232 combinações num prompt só; com ele,
   * uma disciplina contra a outra — que é o tamanho em que a IA ainda
   * presta atenção e o log ainda dá para ler. */
  /* triado, o recorte por disciplina não se aplica: as duplas vieram de
   * todo o edital, e filtrar aqui esconderia metade das respostas que a
   * IA vai devolver */
  const triado = vkEhAmbos() && vzDuplasAtuais.length > 0;
  const dDe = triado ? "" : (($("vkDeDisc") || {}).value || "");
  const dPara = triado ? "" : (($("vkParaDisc") || {}).value || "");
  const est = vkEhAmbos()
    ? vkSoDaDisciplina(vkOrigemDe(de), dDe) : vkEstudadosDe(de);
  const pend = vkEhAmbos()
    ? vkSoDaDisciplina(vkPendentesDe(para), dPara) : vkPendentesDe(para);
  vkPendentesIa = pend;
  vkTriagem = vkEhAmbos() ? []
    : vkIdenticos(est, pend).map((c) =>
      Object.assign({}, c, { escolha: "igual" }));

  if (res) {
    /* triado, o resumo fala de DUPLAS; sem triagem, de duas listas.
     * São contagens de coisas diferentes e não podem usar a mesma
     * frase — "250" ao lado de "533 × 232" só confunde. */
    res.textContent = (vkEhAmbos() && vzDuplasAtuais.length)
      ? t("vk_resumo_duplas", { n: vzDuplasAtuais.length,
          de: vkNomeDoEdital(de) || "?", para: vkNomeDoEdital(para) || "?" })
      : vkEhAmbos()
        ? t("vk_resumo_ambos", { e: est.length, p: pend.length,
            da: dDe || "?", db: dPara || "?",
            de: vkNomeDoEdital(de) || "?", para: vkNomeDoEdital(para) || "?" })
        : t("vk_resumo_novo", { e: est.length, p: pend.length,
            de: vkNomeDoEdital(de) || "?", para: vkNomeDoEdital(para) || "?" });
  }
  if (at) {
    at.hidden = !vkTriagem.length;
    const txt = $("vkAtalhoTxt");
    if (txt) txt.textContent = t("vk_identicos_txt", { n: vkTriagem.length });
  }
}

/* O ATALHO: aceitar os nomes idênticos sem passar pela IA. Deixou de ser
 * etapa obrigatória — em 7 assuntos contra 533 tópicos ele achou UM par,
 * e ambíguo o bastante para o próprio texto mandar conferir. */
async function vkAceitarIdenticos() {
  if (!vkTriagem.length) return;
  if (!(await uiConfirm(t("vk_identicos_conf", { n: vkTriagem.length })))) return;
  const para = ($("vkParaEdital") || {}).value || "";
  const res = vkAplicar(vkTriagem.map((c) =>
    Object.assign({}, c, { conf: "ALTA" })), para);
  reg("VINCULO", "identicos aceitos sem IA",
      res.novos + " novos, " + res.repetidos + " ja existiam");
  vkPintarBotoes();
  vkPintarLados();
  edRender();
  if (typeof hubPintarAgenda === "function") hubPintarAgenda();
  await uiAlert(t("vk_aplicados_n", { n: res.novos, r: res.repetidos }));
}

async function vkGerarPrompt() {
  const de = ($("vkDeEdital") || {}).value || "";
  const para = ($("vkParaEdital") || {}).value || "";
  if (String(de) === String(para)) { await uiAlert(t("vk_mesmo_edital")); return; }
  const amb = vkEhAmbos();
  const triado = amb && vzDuplasAtuais.length > 0;
  const dDe = triado ? "" : (($("vkDeDisc") || {}).value || "");
  const dPara = triado ? "" : (($("vkParaDisc") || {}).value || "");
  const est = amb ? vkSoDaDisciplina(vkOrigemDe(de), dDe) : vkEstudadosDe(de);
  const pend = amb ? vkSoDaDisciplina(vkPendentesDe(para), dPara)
                   : vkPendentesDe(para);
  if (!est.length) {
    await uiAlert(t(amb ? "vk_sem_pendentes" : "vk_sem_diario")); return;
  }
  if (amb && !pend.length) { await uiAlert(t("vk_sem_pendentes")); return; }
  /* a lista que a IA vai ver é a MESMA que a conferência vai usar para
   * reconhecer as respostas — guardá-la aqui evita o caso em que a
   * pessoa troca a disciplina depois de copiar e a colagem descarta
   * tudo dizendo "não achei" */
  vkPendentesIa = pend;
  vkOrigemIa = est;
  /* COM AS DUPLAS, A PERGUNTA MUDA DE NATUREZA.
   * Sem triagem, manda-se duas listas e pede-se à IA que ache os pares
   * — 123.656 combinações implícitas numa resposta só. Com triagem,
   * chegam duzentas duplas prontas e pergunta-se de cada uma "esta
   * serve?": uma linha entra, uma linha sai, e dá para conferir. */
  const txt = triado
    ? vkPromptDuplas(vzDuplasAtuais, vkNomeDoEdital(de), vkNomeDoEdital(para))
    : (amb
      ? vkPromptAmbos(est, pend, vkNomeDoEdital(de), vkNomeDoEdital(para), dDe)
      : vkPrompt(est, pend, vkNomeDoEdital(para), vkNomeDoEdital(de)));
  reg("VINCULO", "prompt gerado (" + vkModo + (triado ? "/triado" : "") + ")",
      triado ? vzDuplasAtuais.length + " duplas"
             : est.length + " × " + pend.length + (amb ? " · " + dDe : ""));
  /* A REAÇÃO DO BOTÃO. Antes era um toast de dois segundos que passava
   * despercebido, e ficava a dúvida de sempre: copiou? copiou o quê?
   * Agora o botão confirma e a caixa diz o tamanho do que foi copiado e
   * qual é o próximo passo. */
  await edColarCopiarTexto(txt,
    t(amb ? "vk_prompt_copiado_ambos" : "vk_prompt_copiado_n", {
      e: est.length, p: pend.length, l: txt.split("\n").length,
      c: txt.length, d: dDe }),
    $("btnVkPrompt"));
}

/* ------------------------------------------------------------------
 * O LOG DA VINCULAÇÃO, ANTES DE EFETIVAR
 *
 * Aplicar cem pares vindos de uma IA sem olhá-los é confiar sem
 * conferir, e o erro aqui não é simétrico: um vínculo errado faz você
 * PULAR um assunto na prova; um vínculo que faltou só custa reler.
 *
 * Então cada par vira uma linha com o que a IA sugeriu, por quê, e uma
 * caixa para tirar o que você não aceita. O que entra é o que você
 * marcou — não o que a IA mandou.
 * ------------------------------------------------------------------ */
let vkPares = [];

function vkConferirColagem() {
  const de = ($("vkDeEdital") || {}).value || "";
  const para = ($("vkParaEdital") || {}).value || "";
  /* AS LISTAS ENVIADAS SOMADAS ÀS DE AGORA.
   *
   * A resposta da IA foi escrita contra as listas do momento em que o
   * prompt foi copiado, e no modo dos dois editais essas listas são de
   * UMA disciplina — trocar o seletor entre copiar e colar (que é o
   * gesto normal de quem trabalha disciplina a disciplina) faria a
   * conferência descartar a resposta inteira dizendo "não achei". Somar
   * reconhece os dois conjuntos e não recusa nada legítimo. */
  const est = vkUnir(vkOrigemIa, vkOrigemDe(de));
  const pend = vkUnir(vkPendentesIa, vkPendentesDe(para));
  const r = vkLerResposta($("vkColarTexto").value, est, pend);
  const av = $("vkColarAviso");
  av.hidden = false;
  av.innerHTML = "";
  const linha = (txt, cls) => {
    const d = document.createElement("div");
    d.className = "ed-mud" + (cls ? " " + cls : "");
    d.textContent = txt; av.append(d);
  };
  /* "forte" quer dizer coisas diferentes em cada modo — pular um estudo
   * já feito, ou um estudo só servir para as duas provas — e por isso a
   * frase do resumo também muda. */
  const forte = r.pares.filter((p) =>
    p.sugestao === "PULAR" || p.sugestao === "SERVE").length;
  linha(t(vkEhAmbos() ? "vk_conf_resumo_ambos" : "vk_conf_resumo",
          { n: r.pares.length, a: forte, m: r.pares.length - forte }));
  if (r.ignoradas.length)
    linha(t("vk_conf_ignoradas", { n: r.ignoradas.length }), "aviso");
  /* QUANTAS A IA RECUSOU — a medida de quanto a triagem exagerou.
   * Sem este número não há como calibrar o corte, e a impressão que
   * fica é a de que a vizinhança semântica acertou tudo. */
  if ((r.recusados || []).length) {
    linha(t("vk_conf_recusadas", { n: r.recusados.length }));
  }
  if (!r.pares.length) linha(t("vk_conf_nada"), "perigo");

  /* MARCADO POR PADRÃO, mas visível. Desmarcar tudo faria a pessoa
   * clicar cem vezes para usar a resposta que pediu; marcar tudo sem
   * mostrar é o que este painel existe para acabar. */
  vkPares = r.pares.map((x) => Object.assign({}, x, { usar: true }));
  /* O NÚMERO DE ENTRADA E O DE SAÍDA, lado a lado. O defeito deste
   * processo mora sempre na diferença entre os dois: quarenta linhas
   * coladas e oito reconhecidas é uma pergunta que nenhuma linha de log
   * solta responde — e as ignoradas, em amostra, dizem por quê. */
  if (typeof vzLogGravar === "function") {
    vzLogGravar("conferir-colagem", {
      modo: vkModo,
      linhas: String($("vkColarTexto").value || "").split("\n")
        .filter((x) => x.trim()).length,
      pares: r.pares.length,
      ignoradas: r.ignoradas.length,
      recusadas: (r.recusados || []).length,
      origem: est.length, destino: pend.length,
    }, (r.ignoradas || []).map((x) => "linha " + x.linha + ": " + x.txt));
  }
  vkPintarPares();
  return r;
}

function vkPintarPares() {
  const cx = $("vkParesCx");
  const box = $("vkPares");
  if (!cx || !box) return;
  cx.hidden = !vkPares.length;
  box.innerHTML = "";
  const tit = $("vkParesTit");
  if (tit) {
    tit.textContent = t("vk_pares_tit", { n: vkPares.length,
      m: vkPares.filter((x) => x.usar).length });
  }
  vkPares.forEach((x, k) => {
    const li = document.createElement("div");
    li.className = "vk-par-li";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = !!x.usar;
    cb.onchange = () => { vkPares[k].usar = cb.checked; vkPintarPares(); };
    li.append(cb);

    const tx = document.createElement("div");
    tx.className = "vk-par-tx";
    const sug = document.createElement("span");
    /* QUATRO PALAVRAS, DOIS PARES. O modo "já estudei" devolve
     * PULAR/REVISAR; o modo "vou estudar os dois" devolve
     * SERVE/RECORTE. Traduzir um no outro perderia justamente a
     * diferença: "pular" é veredito sobre estudo feito, "serve para os
     * dois" é previsão sobre estudo que ainda vai acontecer. */
    const forte = x.sugestao === "PULAR" || x.sugestao === "SERVE";
    const nova = x.sugestao === "SERVE" || x.sugestao === "RECORTE";
    sug.className = "vk-sug " + (forte ? "pular" : "revisar");
    sug.textContent = t(nova ? (forte ? "vk_sug_serve" : "vk_sug_recorte")
                             : (forte ? "vk_sug_pular" : "vk_sug_revisar"));
    tx.append(sug);
    const de = document.createElement("span");
    de.className = "vk-par-de";
    de.textContent = (x.de.disciplina ? x.de.disciplina + " › " : "")
      + x.de.topico;
    tx.append(de);
    const seta = document.createElement("span");
    seta.className = "vk-par-seta";
    seta.textContent = "→";
    tx.append(seta);
    tx.append(document.createTextNode(x.para.topico));
    if (x.por) {
      const por = document.createElement("span");
      por.className = "vk-par-por";
      por.textContent = x.por;
      tx.append(por);
    }
    /* A PROXIMIDADE, quando houve triagem — e só então.
     *
     * Ela fica cinza e discreta de propósito: é o motivo de a dupla ter
     * sido PERGUNTADA, não a resposta. Um par de 94% que a IA marcou
     * como recorte diferente continua sendo recorte diferente, e dar ao
     * número o destaque do veredito faria a pessoa confiar na medida
     * errada. */
    const sc = vzScoreDe(x.de.disciplina, x.de.topico,
                         x.para.disciplina, x.para.topico);
    if (sc !== null) {
      const s2 = document.createElement("span");
      s2.className = "vk-par-score";
      s2.textContent = Math.round(sc * 100) + "%";
      s2.title = t("vz_score_aj");
      tx.append(s2);
    }
    li.append(tx);
    box.append(li);
  });
}

function vkMarcarTodos(v) {
  vkPares.forEach((x) => { x.usar = v; });
  vkPintarPares();
}

async function vkCopiarLog() {
  if (!vkPares.length) return;
  const L = vkPares.map((x) =>
    (x.usar ? "[x] " : "[ ] ") + (x.sugestao || "?") + "  "
    + (x.de.disciplina ? x.de.disciplina + " > " : "") + x.de.topico
    + "  ->  " + x.para.disciplina + " > " + x.para.topico
    + (x.por ? "   (" + x.por + ")" : ""));
  try { await navigator.clipboard.writeText(L.join("\n")); }
  catch (e) { await uiAlert(t("toast_copy_fail")); return; }
  await uiAlert(t("diag_copiado"));
}

async function vkAplicarColagem() {
  if (!vkPares.length) { vkConferirColagem(); }
  const usar = vkPares.filter((x) => x.usar);
  if (!usar.length) { await uiAlert(t("vk_nada_marcado")); return; }
  /* SEGUNDA CONFIRMAÇÃO, dizendo o que o vínculo faz E o que ele não
   * faz: a confusão entre "vinculado" e "estudado" é a única que pode
   * custar um assunto na prova. */
  if (!(await uiConfirm(t(vkEhAmbos() ? "vk_par_conf_ambos" : "vk_par_conf",
                          { n: usar.length })))) return;
  const para = ($("vkParaEdital") || {}).value || "";
  const res = vkAplicar(usar, para, vkModo);
  vkPintarBotoes();
  reg("VINCULO", "aplicados da IA (" + vkModo + ")",
      res.novos + " novos, " + res.repetidos + " já existiam");
  if (typeof vzLogGravar === "function") {
    vzLogGravar("aplicar-vinculos", {
      modo: vkModo, marcados: usar.length,
      novos: res.novos, repetidos: res.repetidos,
      total: vkCarregar().length,
    }, usar.slice(0, 6).map((x) =>
      (x.sugestao || "?") + "  " + x.de.topico + " ↔ " + x.para.topico));
  }
  $("dlgVkColar").close();
  $("dlgJaEstudei").close();
  edRender();
  if (typeof hubPintarAgenda === "function") hubPintarAgenda();
  await uiAlert(t("vk_aplicados_n", { n: res.novos, r: res.repetidos }));
}

/* =====================================================================
 * A REVISÃO DOS VÍNCULOS
 *
 * Esconder o vínculo mudo resolve a tela de hoje. Não resolve o amanhã:
 * no dia em que você escrever um resumo naquele tópico, ele deixa de
 * ser mudo e volta — apontando o material certo para o assunto errado,
 * com a autoridade de quem tem conteúdo. Por isso existe um lugar para
 * apagar, e por isso apagar continua sendo gesto seu.
 * ===================================================================== */
let vkRevDados = null;
/* QUAL ABA ESTA ABERTA: "todos" | "falam" | "mudos" | "arq".
 * Era um booleano ("so os mudos, sim ou nao"), e com ele nao havia como
 * chegar a "so os que tem historico" nem a "so os arquivados" — dois
 * estados que a lista precisa ter. */
let vkRevAba = "todos";
let vkRevMarcados = {};
/* a proximidade medida de cada vínculo, quando houve medição */
let vkRevScores = {};
/* O CORTE DA FAXINA É RELATIVO À PRÓPRIA BASE, e isso não é preferência
 * de estilo — o corte fixo era CIRCULAR.
 *
 * Os vínculos nascem da triagem semântica, que já descarta tudo abaixo
 * de 0,60. Então, por construção, nenhum vínculo criado por ali pode
 * estar abaixo de 0,60 — e medir de novo com o mesmo número nunca marca
 * coisa alguma. No uso real: 523 vínculos medidos, ZERO abaixo do corte,
 * e o mais frouxo da base inteira em 89%. A ferramenta de faxina
 * respondia "está tudo ótimo" porque estava perguntando com a mesma
 * régua que tinha selecionado.
 *
 * O que se quer é o RODAPÉ DESTA BASE: os 15% mais frouxos entre os que
 * existem, seja qual for o valor absoluto. Se o pior é 89%, os piores
 * 89% é onde começar a olhar; se um dia entrarem vínculos manuais de
 * 40%, eles sobem sozinhos para o topo.
 *
 * O corte absoluto fica como TETO de segurança: nada acima de 0,95 é
 * pré-marcado, por mais que seja o rodapé da distribuição — dois nomes
 * praticamente idênticos não são candidatos a faxina. */
const VK_REV_FRACAO = 0.15;
const VK_REV_TETO = 0.95;

/* O valor abaixo do qual pré-marcar, calculado a partir dos scores
 * desta base. Devolve null quando não há o que marcar. */
function vkRevCorteDe(scores) {
  const L = (scores || []).slice().sort((a, b) => a - b);
  if (!L.length) return null;
  const quantos = Math.max(1, Math.round(L.length * VK_REV_FRACAO));
  const corte = L[Math.min(quantos, L.length) - 1];
  /* o teto: se até o rodapé da base está colado, não há faxina a fazer */
  return corte > VK_REV_TETO ? null : corte;
}

/* =====================================================================
 * O INTERRUPTOR DA CHAVE, no rodapé
 *
 * A chave estava guardada dentro de uma ferramenta, e quem a pusesse lá
 * não tinha como saber que ela vale para o aplicativo inteiro. Agora ela
 * mora onde moram as informações do app, e o estado é a informação
 * principal: ligado ou desligado, visível sem abrir nada.
 * ===================================================================== */
function vkChavePintar() {
  const b = $("btnChaveIA");
  if (!b) return;
  const tem = (typeof vzChaveApi === "function") && vzChaveApi();
  if (b.classList) {
    b.classList.toggle("chave-on", !!tem);
    b.classList.toggle("chave-off", !tem);
  }
  const txt = $("chaveIaTxt");
  if (txt) txt.textContent = t(tem ? "chave_ia_on" : "chave_ia_off");
  b.title = t(tem ? "chave_ia_on_aj" : "chave_ia_off_aj");
}

function vkRevFontes() {
  /* as mesmas fontes do acervo, montadas uma vez */
  const chaveReal = {}, nomeReal = {}, estudo = {}, editalDoTopico = {};
  /* SEM ISTO A REVISÃO MENTE. Ela precisa saber quais editais ainda vão
   * acontecer para aplicar a mesma regra da gaveta — e foi exatamente a
   * falta deste mapa que fez a tela dizer "502 vínculos não levam a
   * nada" sobre um par de concursos futuros. */
  const editalAtivo = {};
  /* de qual EDITAL (o id, não o nome) é cada tópico, e quantos tópicos
   * cada edital tem no total. O id é o que permite ao mapa abrir a
   * comparação já com os dois concursos escolhidos; o total é o
   * denominador da cobertura. */
  const editalIdDoTopico = {};
  const totalDoEdital = {};
  const nomeDoId = {};
  const hojeRev = hojeISO();
  (edDiario || []).forEach((x) => {
    if (!x || !x.n) return;
    const norm = vkChave(x.disc, x.n);
    if (!chaveReal[norm]) chaveReal[norm] = matChave(x.disc, x.n);
    if (!nomeReal[norm]) nomeReal[norm] = (x.disc || "") + "›" + x.n;
    const antes = estudo[norm];
    if (x.a !== "pendente" && (!antes || String(x.d || "") > String(antes.data || ""))) {
      estudo[norm] = { data: x.d || "", concurso: x.cc || "", acao: x.a || "" };
    }
  });
  (typeof editais !== "undefined" ? editais : []).forEach((e) => {
    const nome = vkNomeDoEdital(e.id) || e.nome || "";
    const r = lerEdital(e.texto || "");
    const sr = typeof edSituacao === "function" ? edSituacao(e) : {};
    const prova = (sr && sr.prova) || (r.cfg && r.cfg.prova) || "";
    const vivoR = !prova || String(prova).slice(0, 10) >= hojeRev;
    nomeDoId[e.id] = nome;
    totalDoEdital[e.id] = (r.disciplinas || [])
      .reduce((soma, d) => soma + (d.topicos || []).length, 0);
    (r.disciplinas || []).forEach((d) => {
      (d.topicos || []).forEach((tp) => {
        const k = vkChave(d.nome, tp.nome);
        if (!editalDoTopico[k]) editalDoTopico[k] = nome;
        if (!editalIdDoTopico[k]) editalIdDoTopico[k] = e.id;
        if (vivoR) editalAtivo[k] = true;
        if (!chaveReal[k]) chaveReal[k] = matChave(d.nome, tp.nome);
        nomeReal[k] = d.nome + "›" + tp.nome;
      });
    });
  });
  const resumos = (typeof matResumos !== "undefined" && matResumos) || {};
  const leis = {}, questoes = {};
  Object.keys(chaveReal).forEach((norm) => {
    const real = chaveReal[norm];
    try { leis[real] = (typeof leisDoTopico === "function") ? leisDoTopico(real) : []; }
    catch (e) { leis[real] = []; }
    try {
      questoes[real] = (typeof qsContarDoTopico === "function")
        ? qsContarDoTopico(real) : 0;
    } catch (e) { questoes[real] = 0; }
  });
  return { chaveReal, nomeReal, estudo, resumos, leis, questoes,
           editalDoTopico, editalAtivo, editalIdDoTopico, totalDoEdital,
           nomeDoId };
}

function vkRevAbrir() {
  vkRevDados = vkRevisao(vkRevFontes());
  vkRevMarcados = {};
  vkRevAba = "todos";
  vkRevPintar();
  abrirModal("dlgVkRevisar");
  reg("VINCULO", "revisao de vinculos aberta",
      vkRevDados.total + " vinculos, " + vkRevDados.mudos + " sem nada a dizer");
}

function vkRevChaveDe(x) { return x.a + "|" + x.b; }

/* O QUE CADA ABA MOSTRA. Um lugar so: a contagem escrita na aba e a
 * lista que ela pinta tem de sair da mesma regra, ou a aba diz 246 e a
 * tela mostra outro numero. */
function vkRevDaAba(itens, aba) {
  if (aba === "mudos") return (itens || []).filter((x) => x.mudo);
  if (aba === "falam") return (itens || []).filter((x) => !x.mudo);
  return itens || [];
}

function vkRevVisiveis() {
  if (!vkRevDados) return [];
  if (vkRevAba === "arq") return vkRevDados.arquivados || [];
  const fora = [];
  vkRevDados.grupos.forEach((g) => {
    vkRevDaAba(g.itens, vkRevAba).forEach((x) => fora.push(x));
  });
  return fora;
}

function vkRevAbaTrocar(aba) {
  vkRevAba = aba;
  vkRevPintar();
}

function vkRevPintarAbas() {
  const box = $("vkRevAbas");
  if (!box || !vkRevDados) return;
  box.innerHTML = "";
  const d = vkRevDados;
  const abas = [
    ["todos", "vk_rev_aba_todos", d.total],
    ["falam", "vk_rev_aba_falam", d.falantes],
    ["mudos", "vk_rev_aba_mudos", d.mudos],
    ["arq", "vk_rev_aba_arq", (d.arquivados || []).length],
  ];
  abas.forEach(([id, chave, n]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "vk-rev-aba" + (vkRevAba === id ? " sel" : "")
      + (id === "mudos" && n ? " alerta" : "");
    b.textContent = t(chave, { n });
    b.onclick = () => vkRevAbaTrocar(id);
    box.append(b);
  });
  const aj = $("vkRevAbaAjuda");
  if (aj) {
    aj.hidden = vkRevAba !== "arq";
    aj.textContent = t("vk_rev_arq_ajuda");
  }
}

function vkRevPintar() {
  const box = $("vkRevLista");
  const res = $("vkRevResumo");
  if (!box || !vkRevDados) return;
  if (res) {
    /* O RESUMO EM DUAS FRASES, e a segunda so quando ha o que dizer.
     * "246 deles nao levam a nada" grudado no total virava um paragrafo
     * marrom que ninguem le ate o fim. */
    res.textContent = t("vk_rev_resumo", {
      n: vkRevDados.total, g: vkRevDados.grupos.length }) + " "
      + (vkRevDados.mudos
          ? t("vk_rev_resumo_mudos", { m: vkRevDados.mudos })
          : t("vk_rev_resumo_limpo"));
  }
  vkRevPintarAbas();
  box.innerHTML = "";
  let mostrados = 0;
  /* A ABA DOS ARQUIVADOS nao tem grupos: e uma lista so, e agrupa-la
   * por par de editais espalharia cinco itens por quatro cabecalhos. */
  const grupos = vkRevAba === "arq"
    ? [{ par: "", itens: vkRevDados.arquivados || [], mudos: 0, arq: true }]
    : vkRevDados.grupos;
  grupos.forEach((g) => {
    const itens = g.arq ? g.itens : vkRevDaAba(g.itens, vkRevAba);
    if (!itens.length) return;
    const cx = document.createElement("div");
    cx.className = "vk-rev-grupo";
    if (g.par) {
      const par = document.createElement("div");
      par.className = "vk-rev-par";
      par.textContent = g.par;
      cx.append(par);
      const conta = document.createElement("div");
      conta.className = "vk-rev-conta";
      conta.textContent = t("vk_rev_grupo_conta",
        { n: g.itens.length, m: g.mudos });
      cx.append(conta);
    }

    itens.forEach((x) => {
      mostrados++;
      const li = document.createElement("div");
      li.className = "vk-rev-li" + (x.mudo ? " vk-rev-mudo" : "");
      const cb = document.createElement("input");
      cb.type = "checkbox";
      const k = vkRevChaveDe(x);
      cb.checked = !!vkRevMarcados[k];
      cb.onchange = () => {
        if (cb.checked) vkRevMarcados[k] = x; else delete vkRevMarcados[k];
        vkRevBotao();
      };
      li.append(cb);
      /* DUAS LINHAS, E NAO UMA FRASE COMPRIDA.
       *
       * "Direito Administrativo > Improbidade ↔ Nocoes de Direito
       * Administrativo > Improbidade · Lei 8.429 aplicavel a todos os
       * entes" corre por quatro linhas de texto continuo, e achar onde
       * termina o topico A e comeca o B exige procurar a seta no meio
       * do paragrafo. Empilhados, os dois lados se comparam de relance
       * — que e o gesto desta tela. */
      const tx = document.createElement("div");
      tx.className = "vk-rev-tx";
      const la = document.createElement("div");
      la.className = "vk-rev-lado a";
      la.textContent = x.nomeA.replace("›", " › ");
      const lb = document.createElement("div");
      lb.className = "vk-rev-lado b";
      lb.textContent = "↔  " + x.nomeB.replace("›", " › ");
      tx.append(la, lb);
      if (x.por) {
        const pq = document.createElement("div");
        pq.className = "vk-rev-por";
        pq.textContent = x.por;
        tx.append(pq);
      }
      li.append(tx);
      /* A PROXIMIDADE MEDIDA, quando houve medição. Ela é o motivo de a
       * linha estar no topo da lista — não o veredito. Um par de 40%
       * pode ser "Improbidade administrativa ↔ Lei nº 8.429/1992", que
       * é a mesma coisa escrita de dois jeitos. */
      const sc = vkRevScores[k];
      if (sc !== undefined) {
        const s2 = document.createElement("span");
        s2.className = "vk-par-score";
        s2.textContent = Math.round(sc * 100) + "%";
        s2.title = t("vk_rev_score_aj");
        li.append(s2);
      }
      if (x.mudo) {
        const s = document.createElement("span");
        s.className = "vk-rev-selo";
        s.textContent = t("vk_rev_selo_mudo");
        li.append(s);
      }
      cx.append(li);
    });
    box.append(cx);
  });
  if (!mostrados) {
    const p = document.createElement("div");
    p.className = "hub-mapa-vazio";
    p.textContent = t(vkRevAba === "mudos" ? "vk_rev_sem_mudos"
      : (vkRevAba === "arq" ? "vk_rev_arq_vazio" : "vk_rev_vazio"));
    box.append(p);
  }
  vkRevBotao();
}

/* A BARRA QUE APARECE QUANDO HÁ ALGO MARCADO.
 *
 * Numa lista de quinhentos itens, o botão de apagar fica a três telas
 * de rolagem de onde a pessoa está marcando — e a contagem, que é a
 * única confirmação de que a marcação funcionou, fica junto com ele.
 * A barra traz os dois para perto do dedo e some sozinha quando não há
 * nada marcado, sem ocupar espaço no caso comum. */
function vkRevBotao() {
  const n = Object.keys(vkRevMarcados).length;
  const b = $("btnVkRevApagar");
  if (b) {
    b.textContent = t("vk_rev_apagar", { n });
    b.disabled = n === 0;
  }
  const barra = $("vkRevBarra");
  if (barra) barra.hidden = n === 0;
  const conta = $("vkRevBarraConta");
  if (conta) conta.textContent = t("vk_rev_barra", { n });
  const bd = $("btnVkRevBarraApagar");
  if (bd) bd.textContent = t("vk_rev_apagar", { n });
  /* NA ABA DOS ARQUIVADOS a acao util e a inversa. Deixar "arquivar"
   * ali seria oferecer o que ja foi feito. */
  const naArq = vkRevAba === "arq";
  const ba = $("btnVkRevBarraArquivar");
  if (ba) { ba.hidden = naArq; ba.textContent = t("vk_rev_arquivar", { n }); }
  const br = $("btnVkRevBarraReativar");
  if (br) { br.hidden = !naArq; br.textContent = t("vk_rev_reativar", { n }); }
  const bq = $("btnVkRevArquivar");
  if (bq) {
    bq.hidden = naArq;
    bq.textContent = t("vk_rev_arquivar", { n });
    bq.disabled = n === 0;
  }
  /* "Marcar os N desta aba" carrega o numero da aba aberta: sem ele o
   * botao nao diz sobre quantos voce esta prestes a decidir. */
  const bm = $("btnVkRevMudos");
  if (bm) {
    const v = vkRevVisiveis().length;
    bm.textContent = t("vk_rev_marcar_visiveis", { n: v });
    bm.disabled = v === 0;
  }
}

/* Desmarcar tudo — e dizer que desmarcou. */
function vkRevDesmarcar() {
  const n = Object.keys(vkRevMarcados).length;
  vkRevMarcados = {};
  vkRevPintar();
  vkReagir($("btnVkRevDesmarcar"), t("vk_rev_desmarcou", { n }));
}

async function vkRevApagar() {
  const marcados = Object.keys(vkRevMarcados).map((k) => vkRevMarcados[k]);
  if (!marcados.length) return;
  /* SEGUNDA CONFIRMAÇÃO, com o que se perde e o que não se perde.
   * Apagar vínculo não toca em material, diário nem progresso — e dizer
   * isso é o que permite apagar sem medo. */
  if (!(await uiConfirm(t("vk_rev_conf", { n: marcados.length })))) return;
  const antes = vkCarregar().length;
  const n = vkApagarPares(marcados);
  vkPintarBotoes();
  reg("VINCULO", "vinculos apagados na revisao", n + " de " + marcados.length);
  /* QUAIS ERAM. Apagar quinhentos vínculos sem registro de quais eram
   * torna impossível responder, depois, "por que sumiu o selo daquele
   * tópico?" — e é a única operação irreversível desta ferramenta. */
  if (typeof vzLogGravar === "function") {
    vzLogGravar("faxina-apagar", {
      marcados: marcados.length, apagados: n,
      antes, depois: vkCarregar().length,
    }, marcados.slice(0, 6).map((x) => x.nomeA + " ↔ " + x.nomeB));
  }
  vkRevMarcados = {};
  vkRevDados = vkRevisao(vkRevFontes());
  vkRevPintar();
  edRender();
  if (typeof hubRender === "function") hubRender();
  await uiAlert(t("vk_rev_apagados", { n }));
}

/* ARQUIVAR OS MARCADOS — a saida reversivel.
 *
 * Ela existe porque a irreversivel e cara no caso errado: um vinculo
 * sem historico hoje pode ser o unico aviso util no dia em que voce
 * abrir aquele topico. Arquivar tira da frente sem fechar a porta, e
 * por isso pede confirmacao mais curta que apagar. */
async function vkRevArquivar(arquivar) {
  const marcados = Object.keys(vkRevMarcados).map((k) => vkRevMarcados[k]);
  if (!marcados.length) return;
  const voltando = arquivar === false;
  if (!voltando
      && !(await uiConfirm(t("vk_rev_arquivar_conf", { n: marcados.length })))) {
    return;
  }
  const n = vkArquivar(marcados, !voltando);
  reg("VINCULO", voltando ? "vinculos reativados" : "vinculos arquivados",
      n + " de " + marcados.length);
  if (typeof vzLogGravar === "function") {
    vzLogGravar(voltando ? "faxina-reativar" : "faxina-arquivar",
      { marcados: marcados.length, mudados: n },
      marcados.slice(0, 6).map((x) => x.nomeA + " ↔ " + x.nomeB));
  }
  vkRevMarcados = {};
  vkRevDados = vkRevisao(vkRevFontes());
  vkRevPintar();
  vkPintarBotoes();
  edRender();
  if (typeof hubRender === "function") hubRender();
  await uiAlert(t(voltando ? "vk_rev_reativou" : "vk_rev_arquivou", { n }));
}

/* MEDIR, ORDENAR E PRÉ-MARCAR — a faxina de quinhentos vínculos.
 *
 * O que ela NÃO faz é apagar. A medida erra nos dois sentidos, e o erro
 * caro aqui é o de baixo: "Improbidade administrativa" e "Lei nº
 * 8.429/1992" são a mesma coisa e ficam longe, porque um é conceito e o
 * outro é número de lei. Apagar sozinho abaixo do corte destruiria
 * justamente os vínculos que dão trabalho reconhecer — e que são o
 * motivo de esta ferramenta existir.
 *
 * O que ela faz é pôr os mais frouxos no topo, marcados, com o número
 * ao lado: quinhentas decisões viram uma leitura. */
/* "opc" passa direto para a medição — é o que permite ao teste
 * responder no lugar da rede E exercer ESTE caminho, o que o botão
 * chama. Testar a camada de baixo é testar a camada que eu escolhi. */
async function vkRevMedir(opc) {
  if (!vkRevDados) return;
  if (typeof vzChaveApi !== "function" || !vzChaveApi()) {
    if (typeof vzAbrirChave === "function") vzAbrirChave();
    return;
  }
  const todos = [];
  vkRevDados.grupos.forEach((g) => g.itens.forEach((x) => todos.push(x)));
  if (!todos.length) return;

  const est = $("vkRevEstado");
  const mostra = (chave, dados, erro) => {
    if (!est) return;
    est.hidden = false;
    est.className = "vz-estado" + (erro ? " vz-erro" : "");
    est.textContent = t(chave, dados || {});
  };
  const btn = $("btnVkRevMedir");
  if (btn) btn.disabled = true;
  mostra("vk_rev_medindo", { n: todos.length });
  try {
    const r = await vzMedirVinculos(todos, Object.assign({
      andamento: (f, t2) => mostra("vz_andamento", { f, t: t2 }),
    }, opc || {}));
    vkRevScores = {};
    r.medidos.forEach((m) => { vkRevScores[vkRevChaveDe(m)] = m.score; });
    const corte = vkRevCorteDe(r.medidos.map((m) => m.score));
    const frouxos = corte === null ? 0
      : r.medidos.filter((m) => m.score <= corte).length;
    /* A ORDEM DA TELA PASSA A SER A DA MEDIDA. Sem isto, o número
     * apareceria em cada linha e a pessoa teria de procurar os baixos a
     * olho — que é o trabalho manual que se foi eliminar. */
    vkRevDados.grupos.forEach((g) => {
      g.itens.sort((a, b) =>
        (vkRevScores[vkRevChaveDe(a)] === undefined ? 2
          : vkRevScores[vkRevChaveDe(a)])
        - (vkRevScores[vkRevChaveDe(b)] === undefined ? 2
          : vkRevScores[vkRevChaveDe(b)]));
    });
    /* PRÉ-MARCADOS, e visíveis. Marcar sozinho e apagar sozinho são
     * coisas diferentes: a marca é uma sugestão que se desfaz com um
     * toque, e o botão de apagar continua dizendo o número. */
    vkRevMarcados = {};
    if (corte !== null) {
      r.medidos.filter((m) => m.score <= corte)
        .forEach((m) => { vkRevMarcados[vkRevChaveDe(m)] = m; });
    }
    /* MEDIR MOSTRA TODOS. O corte marca os frouxos, e escondê-los
     * atrás de uma aba deixaria a marcação invisível — a pessoa
     * apertaria "medir" e veria a mesma lista de antes. */
    vkRevAba = "todos";
    vkRevPintar();
    /* DIZER O CORTE QUE FOI USADO. Ele muda de uma base para outra, e um
     * número que se move sem explicação é pior que número nenhum. */
    mostra(corte === null ? "vk_rev_medido_nada" : "vk_rev_medido",
      { n: todos.length, f: frouxos, c: Math.round(corte * 100) });
    reg("VINCULO", "vinculos medidos",
        todos.length + " pares, " + frouxos + " abaixo do corte");
  } catch (e) {
    const q = String((e && e.message) || "rede");
    mostra(q === "chave_recusada" ? "vz_erro_chave"
      : q === "cota" ? "vz_erro_cota" : "vz_erro_rede",
      { d: (e && e.detalhe) || "" }, true);
    if (typeof vzLogGravar === "function") {
      vzLogGravar("medir-vinculos-falhou", { erro: q }, []);
    }
  }
  if (btn) btn.disabled = false;
}

async function vkRevVerLog() {
  const txt = (typeof vzLogTexto === "function") ? vzLogTexto() : "";
  if (typeof abrirTextoSimples === "function") {
    abrirTextoSimples(t("vk_rev_log"), txt);
  } else {
    await uiAlert(txt.slice(0, 1200));
  }
}

/* =====================================================================
 * A REAÇÃO DO BOTÃO
 *
 * "Marcar os que não levam a nada" mudava caixas de seleção lá embaixo,
 * fora da vista, e o botão não dava sinal nenhum: quem apertava não
 * sabia se tinha funcionado, e apertava de novo.
 *
 * Uma frase curta no próprio botão, por um segundo e meio, responde a
 * pergunta no lugar onde ela foi feita — que é o dedo que acabou de
 * tocar. É a mesma ideia do "✓ copiado" que já existia no fluxo do
 * edital; aqui ela vira função para não ser reescrita em cada botão.
 * ===================================================================== */
/* A ÚLTIMA REAÇÃO MOSTRADA, guardada.
 *
 * O texto no botão dura um segundo e meio e some — e some também para
 * quem está diagnosticando um problema pelo relato de outra pessoa.
 * Guardar a última reação custa uma variável e responde "o botão
 * chegou a dizer alguma coisa?", que é a primeira pergunta quando
 * alguém diz "apertei e não aconteceu nada". */
let vkUltimaReacao = "";

function vkReagir(btn, texto) {
  vkUltimaReacao = String(texto || "");
  if (!btn) return;
  if (btn._voltar) clearTimeout(btn._voltar);
  if (btn._antes === undefined) btn._antes = btn.textContent;
  btn.textContent = texto;
  if (btn.classList) btn.classList.add("btn-reagiu");
  btn._voltar = setTimeout(() => {
    btn.textContent = btn._antes;
    btn._antes = undefined;
    if (btn.classList) btn.classList.remove("btn-reagiu");
  }, 1600);
}

/* MARCAR O QUE ESTA NA TELA, e nada mais.
 *
 * A versao anterior marcava "os que nao levam a nada" varrendo a base
 * inteira e SO ENTAO trocava o filtro — marcava coisas que a pessoa
 * ainda nao estava vendo. Com a aba escolhendo quais, marcar so o
 * visivel e a mesma faxina em dois toques, com a diferenca de que o
 * conjunto marcado e exatamente o conjunto na tela. */
function vkRevMarcarVisiveis() {
  if (!vkRevDados) return;
  const v = vkRevVisiveis();
  v.forEach((x) => { vkRevMarcados[vkRevChaveDe(x)] = x; });
  vkRevPintar();
  vkReagir($("btnVkRevMudos"),
    t(v.length ? "vk_rev_marcou" : "vk_rev_nada_mudo",
      { n: Object.keys(vkRevMarcados).length }));
}

async function vkRevCopiar() {
  if (!vkRevDados) return;
  const L = [];
  vkRevDados.grupos.forEach((g) => {
    L.push("== " + g.par + "  (" + g.itens.length + ")");
    g.itens.forEach((x) => {
      L.push((x.mudo ? "[mudo] " : "       ")
        + x.nomeA + "  ->  " + x.nomeB + (x.por ? "   (" + x.por + ")" : ""));
    });
    L.push("");
  });
  await edColarCopiarTexto(L.join("\n"), t("diag_copiado"), $("btnVkRevCopiar"));
}

/* =====================================================================
 * O MAPA DOS EDITAIS LIGADOS
 *
 * A informação é uma rede: qual concurso encosta em qual, e por quantos
 * assuntos. Em lista isso só se descobre abrindo tópico por tópico; em
 * desenho, é uma olhada.
 *
 * SVG à mão, sem biblioteca. Com três ou quatro editais o desenho é uma
 * linha entre dois nomes com um número em cima — trazer um motor de
 * grafos para isso seria carregar um guindaste para levantar uma
 * cadeira.
 * ===================================================================== */
function vkMapaDados() {
  const f = vkRevFontes();
  const idDe = (chave) => f.editalIdDoTopico[chave] || "";
  const ativo = (chave) => !!f.editalAtivo[chave];
  const material = (chave) => {
    const real = f.chaveReal[chave] || chave;
    const res = (f.resumos && f.resumos[real]) || null;
    const cart = res && String(res.cartoes || "").trim() ? 1 : 0;
    return !!(res && String(res.texto || "").trim()) || !!cart
      || ((f.leis && f.leis[real]) || []).length > 0
      || ((f.questoes && f.questoes[real]) || 0) > 0;
  };
  const estudado = (chave) => !!((f.estudo && f.estudo[chave]) || {}).data;
  const lado = (ch) => ({ material: material(ch), estudado: estudado(ch),
                          ativo: ativo(ch) });

  const pares = {};
  (vkCarregar() || []).forEach((v) => {
    const ia = idDe(v.a), ib = idDe(v.b);
    if (!ia || !ib || ia === ib) return;
    /* a ordem do par é estável: A↔B e B↔A são o mesmo par */
    const dupla = [ia, ib].sort();
    const k = dupla.join("|");
    if (!pares[k]) {
      pares[k] = { idA: dupla[0], idB: dupla[1],
        a: f.nomeDoId[dupla[0]] || "?", b: f.nomeDoId[dupla[1]] || "?",
        ligacoes: 0, ativas: 0,
        /* CONJUNTOS, não contadores: um tópico ligado a três do outro
         * lado é UM tópico coberto, não três. Contar arestas responde
         * "quantos vínculos existem"; contar tópicos responde "quanto
         * do meu edital está coberto", que é a pergunta de estudo. */
        topsA: {}, topsB: {} };
    }
    const P = pares[k];
    P.ligacoes++;
    const vivo = vkVinculoUtil(lado(v.a), lado(v.b));
    if (vivo) P.ativas++;
    const chA = idDe(v.a) === P.idA ? v.a : v.b;
    const chB = chA === v.a ? v.b : v.a;
    if (vivo) { P.topsA[chA] = 1; P.topsB[chB] = 1; }
  });

  const lista = Object.keys(pares).map((k) => {
    const P = pares[k];
    const nA = Object.keys(P.topsA).length;
    const nB = Object.keys(P.topsB).length;
    const totA = f.totalDoEdital[P.idA] || 0;
    const totB = f.totalDoEdital[P.idB] || 0;
    /* A COBERTURA É O NÚMERO QUE DECIDE ESTUDO.
     *
     * "191 ligações" impressiona e não informa: 191 entre dois editais
     * de 533 tópicos é uma coisa, entre dois de 60 é outra. A fração de
     * cada edital que o outro cobre é comparável entre pares e entre
     * concursos de tamanhos diferentes.
     *
     * Vale o MAIOR dos dois lados: é o melhor caso de reaproveitamento,
     * e é ele que responde "vale a pena estudar os dois juntos?". */
    const pctA = totA ? Math.round((nA / totA) * 100) : 0;
    const pctB = totB ? Math.round((nB / totB) * 100) : 0;
    return Object.assign(P, {
      topicosA: nA, topicosB: nB, totalA: totA, totalB: totB,
      pctA, pctB, reuso: Math.max(pctA, pctB),
      /* os dois ainda vão acontecer? é o que separa "planejar os dois
       * juntos" de "consultar o que sobrou de um que já passou" */
      ativoA: !!f.editalAtivo[Object.keys(P.topsA)[0]] || P.ativas > 0,
      dosDois: nA > 0 && nB > 0,
      encerrado: P.ativas === 0,
      faixa: vkFaixaReuso(Math.max(pctA, pctB), P.ativas),
    });
  });
  /* os pares vivos primeiro, e dentro deles o de maior reuso */
  lista.sort((x, y) => (x.encerrado ? 1 : 0) - (y.encerrado ? 1 : 0)
    || y.reuso - x.reuso || y.ativas - x.ativas);
  return { nos: [], arestas: lista, pares: lista,
           maior: lista.reduce((m, x) => Math.max(m, x.ativas), 0) };
}

/* AS TRÊS FAIXAS SÃO DE LEITURA, e o corte é arbitrário — dito aqui
 * porque um rótulo como "alta intersecção" soa a medida e não é. Ele só
 * separa a lista em três grupos para o olho: onde vale planejar os dois
 * juntos, onde há sobreposição parcial, e onde quase não há.
 *
 * O número ao lado é que é a medida; a etiqueta é o atalho. */
const VK_REUSO_ALTA = 25;
const VK_REUSO_MEDIA = 10;

function vkFaixaReuso(pct, ativas) {
  if (!ativas) return "encerrado";
  if (pct >= VK_REUSO_ALTA) return "alta";
  if (pct >= VK_REUSO_MEDIA) return "media";
  return "baixa";
}

function vkMapaPintar() {
  const box = $("hubMapa");
  if (!box) return;
  const d = vkMapaDados();
  box.innerHTML = "";
  if (!d.pares.length) { box.hidden = true; return; }
  box.hidden = false;

  /* UMA FRASE ANTES DA TABELA.
   * Sem ela, três barras com números são um enfeite: quem olha não sabe
   * se "191" é bom ou ruim, nem o que fazer com o dado. */
  const intro = document.createElement("div");
  intro.className = "hub-mapa-intro";
  intro.textContent = t("vk_mapa_intro");
  box.append(intro);

  d.pares.forEach((p) => {
    const li = document.createElement("button");
    li.type = "button";
    li.className = "hub-par" + (p.encerrado ? " hub-par-off" : "");

    /* OS DOIS NOMES, cortados com reticências e inteiros no título.
     * Em SVG o texto não quebra nem corta, e os nomes longos passavam
     * por cima da etiqueta do meio — foi o defeito visível na tela. */
    const nomes = document.createElement("div");
    nomes.className = "hub-par-nomes";
    const na = document.createElement("span");
    na.className = "hub-par-n";
    na.textContent = p.a; na.title = p.a;
    const seta = document.createElement("span");
    seta.className = "hub-par-seta";
    seta.textContent = "↔";
    const nb = document.createElement("span");
    nb.className = "hub-par-n";
    nb.textContent = p.b; nb.title = p.b;
    nomes.append(na, seta, nb);
    li.append(nomes);

    /* A BARRA MOSTRA A COBERTURA, e é a mesma grandeza que ordena a
     * lista. Duas razões:
     *
     * · a escala absoluta anterior (1,5 + n/8, teto de 7 px) saturava
     *   acima de 44 ligações — 191, 158 e 138 saíam idênticas;
     * · e uma barra proporcional ao MAIOR par consertaria isso, mas
     *   mediria uma coisa enquanto a ordem da lista mede outra. O olho
     *   leria "esta é maior" e a lista diria "aquela vem primeiro".
     *
     * Cobertura é uma fração de 0 a 100 por construção: não satura, é
     * comparável entre concursos de tamanhos diferentes, e é o número
     * que decide se vale estudar os dois juntos. */
    const trilho = document.createElement("div");
    trilho.className = "hub-par-trilho";
    const cheio = document.createElement("i");
    cheio.style.width = Math.max(3, Math.min(100, p.reuso)) + "%";
    trilho.append(cheio);
    li.append(trilho);

    /* A LINHA QUE EXPLICA O NÚMERO.
     * "191 ligações" não decide nada — 191 entre dois editais de 533
     * tópicos é uma coisa, entre dois de 60 é outra. A cobertura é
     * comparável, e é ela que responde "vale estudar os dois juntos?". */
    const info = document.createElement("div");
    info.className = "hub-par-info";
    const selo = document.createElement("span");
    selo.className = "hub-par-selo faixa-" + p.faixa;
    selo.textContent = t("vk_faixa_" + p.faixa);
    info.append(selo);
    const txt = document.createElement("span");
    txt.className = "hub-par-txt";
    txt.textContent = p.encerrado
      ? t("vk_par_historico", { n: p.ligacoes })
      : t("vk_par_cobre", { n: p.ativas, ta: p.topicosA, tA: p.totalA,
                            tb: p.topicosB, tB: p.totalB, p: p.reuso });
    info.append(txt);
    li.append(info);

    const acao = document.createElement("span");
    acao.className = "hub-par-acao";
    acao.textContent = t(p.encerrado ? "vk_par_ver" : "vk_par_comparar");
    li.append(acao);

    /* CLICAR ABRE A COMPARAÇÃO JÁ COM OS DOIS ESCOLHIDOS. Sem isto, ver
     * o par mais promissor e ter de reencontrá-lo em dois seletores é
     * pedir o mesmo trabalho duas vezes. */
    li.onclick = () => vkAbrirPar(p.idA, p.idB);
    box.append(li);
  });
}

/* Abre a ferramenta de comparação com os dois editais do par já
 * selecionados. */
function vkAbrirPar(idA, idB) {
  vkAbrir();
  if ($("vkDeEdital")) $("vkDeEdital").value = String(idA);
  if ($("vkParaEdital")) $("vkParaEdital").value = String(idB);
  vzEsquecer();
  vkPintarModo();
  vkPintarDiscs();
  vkPintarLados();
  reg("VINCULO", "comparacao aberta pelo mapa",
      vkNomeDoEdital(idA) + " x " + vkNomeDoEdital(idB));
}

/* O BOTÃO DA REVISÃO CARREGA A CONTAGEM, E SOME NO ZERO.
 *
 * "Revisar vínculos" ao lado de "Comparar dois editais" parecia um
 * segundo jeito de fazer a mesma coisa — dois botões, dois verbos
 * vagos, nenhum número. Com "Revisar os 523 vínculos" fica claro que um
 * cria e o outro mexe no que já existe; e num app recém-instalado, onde
 * não há vínculo nenhum, o botão simplesmente não aparece, em vez de
 * abrir uma tela vazia. */
function vkPintarBotoes() {
  const b = $("btnHubRevisar");
  if (!b) return;
  const n = (typeof vinculos !== "undefined" && vinculos) ? vinculos.length : 0;
  b.hidden = !n;
  b.textContent = n === 1 ? t("vk_rev_btn_um") : t("vk_rev_btn", { n });
}

function vkIniciarTela() {
  vkCarregar();
  if ($("btnHubVincular")) $("btnHubVincular").onclick = vkAbrir;
  if ($("btnHubRevisar")) $("btnHubRevisar").onclick = vkRevAbrir;
  vkPintarBotoes();
  if ($("btnVkAjuda")) {
    dicaLigar("btnVkAjuda", "vk_botao_exp");
  }
  if ($("btnVkRevFechar")) {
    $("btnVkRevFechar").onclick = () => $("dlgVkRevisar").close();
  }
  if ($("btnVkRevFecharTopo")) {
    $("btnVkRevFecharTopo").onclick = () => $("dlgVkRevisar").close();
  }
  if ($("btnVkRevApagar")) $("btnVkRevApagar").onclick = vkRevApagar;
  if ($("btnVkRevMudos")) $("btnVkRevMudos").onclick = vkRevMarcarVisiveis;
  if ($("btnVkRevMedir")) $("btnVkRevMedir").onclick = vkRevMedir;
  /* o ⋮ abre e fecha; clicar em qualquer coisa dentro dele fecha junto,
   * porque um menu que fica aberto depois da escolha esconde a lista */
  if ($("btnVkRevMenu")) {
    $("btnVkRevMenu").onclick = () => {
      const m = $("vkRevMenu");
      if (m) m.hidden = !m.hidden;
    };
  }
  ["btnVkRevCopiar", "btnVkRevLog"].forEach((id) => {
    const b = $(id);
    if (!b) return;
    const antes = b.onclick;
    b.addEventListener("click", () => {
      const m = $("vkRevMenu");
      if (m) m.hidden = true;
    });
    if (antes) b.onclick = antes;
  });
  if ($("btnVkRevLog")) $("btnVkRevLog").onclick = vkRevVerLog;
  if ($("btnVkLogAqui")) $("btnVkLogAqui").onclick = vkRevVerLog;
  /* (19.136.0) o interruptor "IA LIGADA" das Configurações saiu: o botão Gemini do cabeçalho mostra a luz e abre a
   * chave (ia-consumo.js). vkChavePintar continua inofensivo sem o botão. */
  vkChavePintar();
  if ($("btnVkRevDesmarcar")) {
    $("btnVkRevDesmarcar").onclick = vkRevDesmarcar;
  }
  if ($("btnVkRevBarraApagar")) {
    $("btnVkRevBarraApagar").onclick = vkRevApagar;
  }
  if ($("btnVkRevArquivar")) $("btnVkRevArquivar").onclick = () => vkRevArquivar(true);
  if ($("btnVkRevBarraArquivar")) {
    $("btnVkRevBarraArquivar").onclick = () => vkRevArquivar(true);
  }
  if ($("btnVkRevBarraReativar")) {
    $("btnVkRevBarraReativar").onclick = () => vkRevArquivar(false);
  }
  if ($("btnVkRevCopiar")) $("btnVkRevCopiar").onclick = vkRevCopiar;
  if ($("btnVkaFecharTopo")) {
    $("btnVkaFecharTopo").onclick = () => $("dlgVkAcervo").close();
  }
  if ($("btnVkaFechar")) $("btnVkaFechar").onclick = () => $("dlgVkAcervo").close();
  if ($("btnVkIdenticos")) $("btnVkIdenticos").onclick = vkAceitarIdenticos;
  if ($("btnVkModoEstudei")) {
    $("btnVkModoEstudei").onclick = () => vkTrocarModo("estudei");
  }
  if ($("btnVkModoAmbos")) {
    $("btnVkModoAmbos").onclick = () => vkTrocarModo("ambos");
  }
  if ($("btnVzTriar")) $("btnVzTriar").onclick = vzTriar;
  if ($("btnVzChave")) $("btnVzChave").onclick = vzAbrirChave;
  if ($("btnVzChaveFechar")) {
    $("btnVzChaveFechar").onclick = () => $("dlgVzChave").close();
  }
  if ($("btnVzChaveOk")) $("btnVzChaveOk").onclick = () => {
    /* (19.330.0) campo vazio não apaga: a tela promete que a chave atual continua, e quem só mexeu nas opções perdia a chave.
     * Para apagar há o botão "Apagar a chave" */
    const nova = String(($("vzChaveCampo") || {}).value || "").trim(), v = nova ? vzGuardarChave(nova) : vzChaveApi();
    /* o REGISTRO nunca vê a chave. Ele é copiado e colado em relatos de
     * problema, e uma chave de API dentro dele vira cobrança de outra
     * pessoa. */
    reg("VINCULO", nova ? "chave da IA guardada" : "opções da chave da IA guardadas", nova ? "sim" : v ? "a chave atual continua" : "sem chave");
    if ($("chkVzJurIa") && typeof jurIaLigar === "function") {
      const antes = jurIaLigada();
      const depois = jurIaLigar(!!$("chkVzJurIa").checked);
      if (antes !== depois) reg("JURIS", depois ? "Gemini direto na jurisprudência: LIGADO pela pessoa" : "Gemini direto na jurisprudência: desligado");
    }
    if ($("chkVzPrepIa") && typeof prepIaLigar === "function") {
      const antesP = prepIaLigada();
      const depoisP = prepIaLigar(!!$("chkVzPrepIa").checked);
      if (antesP !== depoisP) reg("PREPARAR", depoisP ? "Gemini direto no preparar o tópico: LIGADO pela pessoa" : "Gemini direto no preparar o tópico: desligado");
      try { if (typeof prepIaPintar === "function") prepIaPintar(); } catch (e) {}
    }
    if ($("chkVzLedIa") && typeof ledIaLigar === "function") {
      const antesL = ledIaLigada();
      const depoisL = ledIaLigar(!!$("chkVzLedIa").checked);
      if (antesL !== depoisL) reg("LEI", depoisL ? "Gemini direto nas leis do edital: LIGADO pela pessoa" : "Gemini direto nas leis do edital: desligado");
      try { if ($("dlgLeiBib") && $("dlgLeiBib").open && typeof leiBibPintar === "function") leiBibPintar(); } catch (e) {}
    }
    /* (19.154.0) a chave na Análise do estudo: perguntar direto ao Gemini sobre o relatório da análise */
    if ($("chkVzAeIa") && typeof aeIaLigar === "function") {
      const antesA = aeIaLigada();
      const depoisA = aeIaLigar(!!$("chkVzAeIa").checked);
      if (antesA !== depoisA) reg("ANALISE", depoisA ? "Gemini direto na análise do estudo: LIGADO pela pessoa" : "Gemini direto na análise do estudo: desligado");
    }
    $("dlgVzChave").close();
    vzPintarChave();
    vkChavePintar();
    try { if (typeof iacPintarSelo === "function") iacPintarSelo(); } catch (e) {}
    /* (19.330.0) por último: ligar o "Pedir à IA" abre o aviso do Google (jeito-ia.js) */
    if ($("chkVzPedir") && typeof jeiOptin === "function") jeiOptin(!!$("chkVzPedir").checked);
  };
  if ($("btnVzChaveApagar")) $("btnVzChaveApagar").onclick = async () => {
    if (!(await uiConfirm(t("vz_chave_apagar_conf")))) return;
    vzGuardarChave("");
    try { pgParar(); } catch (e) {}
    reg("VINCULO", "chave da IA apagada");
    $("dlgVzChave").close();
    vzPintarChave();
    vkChavePintar();
    try { if (typeof iacPintarSelo === "function") iacPintarSelo(); } catch (e) {}
  };
  ["vkDeEdital", "vkParaEdital"].forEach((id) => {
    /* trocar de edital refaz as listas de disciplina: mantê-las seria
     * oferecer matérias que não existem no edital agora escolhido */
    if ($(id)) $(id).onchange = () => {
      vzEsquecer(); vkPintarModo(); vkPintarDiscs(); vkPintarLados();
    };
  });
  /* trocar a disciplina da ESQUERDA re-sugere a da direita; trocar a da
   * direita é a palavra final de quem estuda e não mexe em mais nada */
  if ($("vkDeDisc")) {
    $("vkDeDisc").onchange = () => { vkPintarDiscs(); vkPintarLados(); };
  }
  if ($("vkParaDisc")) $("vkParaDisc").onchange = vkPintarLados;
  if ($("btnVkPrompt")) $("btnVkPrompt").onclick = vkGerarPrompt;
  if ($("btnVkTodos")) $("btnVkTodos").onclick = () => vkMarcarTodos(true);
  if ($("btnVkNenhum")) $("btnVkNenhum").onclick = () => vkMarcarTodos(false);
  if ($("btnVkCopiarLog")) $("btnVkCopiarLog").onclick = vkCopiarLog;
  if ($("btnVkColar")) $("btnVkColar").onclick = () => {
    $("vkColarTexto").value = "";
    $("vkColarAviso").hidden = true;
    vkPares = [];
    vkPintarPares();
    abrirModal("dlgVkColar");
  };
  if ($("btnVkFechar")) $("btnVkFechar").onclick = () => $("dlgJaEstudei").close();
  if ($("btnVkFecharTopo")) {
    $("btnVkFecharTopo").onclick = () => $("dlgJaEstudei").close();
  }
  if ($("vkColarTexto")) $("vkColarTexto").addEventListener("input", vkConferirColagem);
  if ($("btnVkColarOk")) $("btnVkColarOk").onclick = vkAplicarColagem;
  if ($("btnVkColarFechar")) $("btnVkColarFechar").onclick = () => $("dlgVkColar").close();
}

/* =====================================================================
 * TELA "SALVAR CARTÕES NO MATERIAL DE ESTUDO"
 * ===================================================================== */
let cmItens = [];
let cmPlano = [];
let cmSoSemDestino = false;

/* Toda recusa e toda decisão do fluxo entram no REGISTRO. A lição veio do
 * marca-texto: enquanto a recusa era só um alerta na tela, o defeito
 * acontecia repetidas vezes e o log não tinha uma linha sobre isso —
 * consertei no escuro, e consertei pela metade. */
function cmRecusa(motivo, detalhe) {
  reg("CARTAO-MATERIAL", "recusado: " + motivo, detalhe || "");
  uiAlert(t("cm_" + motivo));
}

function cmEditalEscolhido() {
  const id = $("cmEdital") && $("cmEdital").value;
  return (editais || []).find((e) => e.id === id) || null;
}

function cmPlanoDoEdital(ed) {
  if (!ed) return [];
  const r = lerEdital(ed.texto || "");
  const lista = [];
  r.disciplinas.forEach((d) =>
    d.topicos.forEach((tp) => lista.push({ disciplina: d.nome, nome: tp.nome })));
  return lista;
}

async function cmAbrir() {
  const r = await validar();
  if (!r || !r.cards.length) { cmRecusa("sem_cartoes"); return; }
  if (!(editais || []).length) { cmRecusa("sem_edital"); return; }

  const sel = $("cmEdital");
  sel.innerHTML = "";
  editais.forEach((e) => {
    const o = document.createElement("option");
    o.value = e.id; o.textContent = e.nome;
    sel.append(o);
  });
  /* PRECISA de um padrão explícito. Sem isto, quem exporta com o edital
   * fechado cai num select vazio, a lista de tópicos vem com zero itens e
   * TODOS os cartões aparecem "sem pista" — silenciosamente, como se as
   * etiquetas não servissem para nada. */
  const valido = (editais || []).some((e) => e.id === editalAtual);
  sel.value = valido ? editalAtual : editais[0].id;
  sel.onchange = () => cmRecalcular(r.cards);
  cmPromptCopiado = false;
  cmLotes = null;
  cmRecalcular(r.cards);
  abrirModal("dlgCartaoMat");
  reg("CARTAO-MATERIAL", "conferência aberta", r.cards.length + " cartões");
}

function cmRecalcular(cards) {
  const ed = cmEditalEscolhido();
  cmPlano = cmPlanoDoEdital(ed);
  cmItens = cmClassificarLocal(cards, cmPlano);
  /* outro edital, outra lista de tópicos: as partes de um pedido feito para o anterior não valem mais */
  cmLotes = null;
  cmPromptCopiado = false;
  const dg = $("cmDiscGeral");
  if (dg) {
    dg.innerHTML = "";
    const vazio = document.createElement("option");
    vazio.value = ""; vazio.textContent = t("cm_escolha_disciplina");
    dg.append(vazio);
    const vistas = [];
    cmPlano.forEach((i) => {
      if (vistas.indexOf(i.disciplina) >= 0) return;
      vistas.push(i.disciplina);
      const o = document.createElement("option");
      o.value = i.disciplina; o.textContent = i.disciplina;
      dg.append(o);
    });
  }
  const c = cmContar(cmItens);
  reg("CARTAO-MATERIAL", "classificação local: " + (ed ? ed.nome : "sem edital"),
      c.total + " cartões · " + c.etiqueta + " por tópico, "
      + c.etiqueta_disciplina + " por disciplina, " + c.sem_pista + " sem pista"
      + " (plano: " + cmPlano.length + " tópicos)");
  cmPintar();
}

/* O PASSO DA VEZ:
 *   "sugestoes"  há sugestões pela etiqueta à espera, e a IA ainda não foi chamada: aceitar todas é o caminho curto
 *   1            pedir à IA (há cartões sem destino; com partes, a próxima parte)
 *   2            colar a resposta (o pedido já foi copiado)
 *   3            gravar (todos têm destino)
 * (19.355.0) A COR DIZ QUAL APERTAR: só o botão da vez é cheio (azul, com o contorno que pulsa); os outros passos ficam
 * cinza. Antes o 3 era sempre o azul, mesmo com 12 cartões sem destino, e o olho ia para ele. */
let cmPromptCopiado = false;
/* (19.355.0) o pedido em partes: { partes: [[x.n…]], feitas: [bool], copiada: índice ou -1 }; null = pedido único */
let cmLotes = null;
function cmPassoDaVez() {
  const sem = cmItens.filter((x) => !x.destino).length;
  if (!sem) return 3;
  if (cmPromptCopiado) return 2;
  const sug = cmItens.some((x) => !x.destino && x.sugestao);
  if (sug && !cmLotes) return "sugestoes";
  return 1;
}
/* a próxima parte por pedir: a primeira ainda sem resposta que tem cartão sem destino; -1 = nenhuma */
function cmParteDaVez() {
  if (!cmLotes) return -1;
  const semDestino = {};
  cmItens.forEach((x) => { if (!x.destino) semDestino[x.n] = true; });
  for (let k = 0; k < cmLotes.partes.length; k++) {
    if (!cmLotes.feitas[k] && cmLotes.partes[k].some((n) => semDestino[n])) return k;
  }
  return -1;
}
/* quantas partes o pedido teria agora (para o botão dizer antes de copiar) */
function cmPartesPrevistas() {
  if (cmLotes && cmParteDaVez() >= 0) return cmLotes.partes.length;
  const sem = cmItens.filter((x) => !x.destino).length;
  return sem > CM_PARTE ? Math.ceil(sem / CM_PARTE) : 1;
}
function cmPintarFluxo() {
  const c = cmContar(cmItens);
  const sem = cmItens.filter((x) => !x.destino).length;
  const passo = cmPassoDaVez();
  const kVez = cmParteDaVez();
  const nP = cmLotes ? cmLotes.partes.length : 0;
  if ($("cmGravarTxt")) $("cmGravarTxt").textContent = c.comDestino ? t("cm_gravar_n", { n: c.comDestino }) : t("cm_gravar");
  let dica;
  if (!sem) dica = t("cm_dica_pronto", { n: c.comDestino });
  else if (passo === "sugestoes") dica = t("cm_dica_sugestoes", { n: sem });
  else if (cmPromptCopiado && cmLotes && cmLotes.copiada >= 0) dica = t("cm_dica_colar_parte", { k: cmLotes.copiada + 1, p: nP, n: sem });
  else if (cmPromptCopiado) dica = t("cm_dica_colar", { n: sem });
  else if (cmLotes && kVez >= 0 && cmLotes.feitas.some(Boolean)) dica = t("cm_dica_parte_proxima", { k: kVez + 1, p: nP, n: sem });
  else if (cmLotes && kVez < 0) dica = t("cm_dica_partes_fim", { p: nP, n: sem });
  else if (sem > CM_PARTE) dica = t("cm_dica_partes", { n: sem, p: cmPartesPrevistas(), m: CM_PARTE, k: kVez >= 0 ? kVez + 1 : 1 });
  else dica = t("cm_dica_faltam", { n: sem });
  if ($("cmDica")) $("cmDica").textContent = dica;
  [["btnCmPrompt", 1], ["btnCmColar", 2], ["btnCmGravar", 3]].forEach(([id, n]) => {
    const b = $(id);
    if (!b || !b.classList) return;
    b.classList.toggle("cm-proximo", passo === n);
    b.classList.toggle("btn-verde", passo === n);
    b.classList.toggle("btn-cinza", passo !== n);
  });
  /* o "opcional" embaixo dos passos 1 e 2 vira "parte k de N" enquanto o pedido está dividido */
  const sub = (id, txt) => { if ($(id)) $(id).textContent = txt; };
  const kPedir = kVez >= 0 ? kVez : 0;
  const pPrev = cmPartesPrevistas();
  sub("cmPromptSub", sem && pPrev > 1 ? t("cm_parte_k", { k: kPedir + 1, p: pPrev }) : t("cm_opcional"));
  sub("cmColarSub", cmLotes && cmLotes.copiada >= 0 ? t("cm_parte_k", { k: cmLotes.copiada + 1, p: nP }) : t("cm_opcional"));
  if ($("btnCmUsarSugestoes") && $("btnCmUsarSugestoes").classList) $("btnCmUsarSugestoes").classList.toggle("cm-sugerido", passo === "sugestoes");
  cmPintarSugere(passo, c, sem);
  cmPintarPartes();
}

/* a faixa de sugestão, acima da lista: o que apertar agora, com o número na frente */
function cmPintarSugere(passo, c, sem) {
  const box = $("cmSugere");
  if (!box) return;
  const mostra = passo === "sugestoes" || passo === 1;
  box.hidden = !mostra;
  if (!mostra) return;
  const ac = $("btnCmSugAceitar"), ia = $("btnCmSugIa");
  const p = cmPartesPrevistas();
  if (ia) ia.textContent = p > 1 ? t("cm_sug_ia_partes", { p }) : t("cm_sug_ia");
  if (passo === "sugestoes") {
    const pend = cmItens.filter((x) => !x.destino && x.sugestao);
    const soDisc = pend.every((x) => x.sugestao.topico === CM_GERAL);
    $("cmSugereTxt").textContent = t(soDisc ? "cm_sug_txt_disc" : "cm_sug_txt", { u: c.comSugestao });
    if (ac) { ac.hidden = false; ac.textContent = t("cm_sug_aceitar", { u: c.comSugestao }); }
    /* aceitar é o caminho curto (cheio); a IA é a outra saída (secundário) */
    if (ia) ia.className = "btn-min";
  } else {
    $("cmSugereTxt").textContent = t("cm_sug_txt_ia", { n: sem });
    if (ac) ac.hidden = true;
    /* o cheio da vez é o passo 1 do rodapé; aqui a IA fica como atalho com a cor de ação no contorno */
    if (ia) ia.className = "btn-min cm-sugerido";
  }
}

/* as fichas das partes: ✓ a que já teve resposta, destacada a copiada; tocar copia aquela parte de novo */
function cmPintarPartes() {
  const box = $("cmPartes");
  if (!box) return;
  box.innerHTML = "";
  box.hidden = !cmLotes;
  if (!cmLotes) return;
  const rot = document.createElement("span");
  rot.textContent = t("cm_partes_rot");
  box.append(rot);
  cmLotes.partes.forEach((pt, k) => {
    const b = document.createElement("button");
    b.type = "button";
    const feita = !!cmLotes.feitas[k];
    b.className = "btn-min" + (feita ? " cm-parte-ok" : "") + (cmLotes.copiada === k ? " cm-sugerido" : "");
    b.textContent = (feita ? "✓ " : "") + (k + 1);
    b.title = t(feita ? "cm_parte_feita_tip" : "cm_parte_chip_tip", { k: k + 1 });
    b.onclick = () => cmCopiarParte(k);
    box.append(b);
  });
}

function cmPintar() {
  const c = cmContar(cmItens);
  cmPintarFluxo();
  $("cmResumo").textContent = t("cm_resumo", {
    t: c.total, d: c.comDestino, u: c.comSugestao, s: c.sem_pista });

  const box = $("cmLista");
  box.innerHTML = "";
  const mostrar = cmSoSemDestino ? cmItens.filter((x) => !x.destino) : cmItens;
  if (!mostrar.length) {
    const p = document.createElement("div");
    p.className = "esq-vazio"; p.textContent = t("cm_lista_vazia");
    box.append(p); return;
  }

  mostrar.forEach((x) => {
    const li = document.createElement("div");
    li.className = "cm-item";
    const fr = document.createElement("div");
    fr.className = "cm-frente";
    fr.textContent = "[" + (x.n + 1) + "] " + String(x.card.front || "").slice(0, 110);
    li.append(fr);

    const d = document.createElement("div");
    const geral = x.destino && x.destino.topico === CM_GERAL;
    d.className = "cm-dest" + (geral ? " geral" : (x.destino ? "" : " vazio"));
    d.textContent = x.destino
      ? "→ " + x.destino.disciplina + " › " + x.destino.topico + "  (" + t("cm_via_" + x.via) + ")"
      : t("cm_sem_destino");
    li.append(d);

    /* A sugestão fica visível e desarmada. Aplicar 519 palpites de uma vez,
     * como a v8.76 fazia, é o mesmo que não perguntar nada — e foi assim
     * que perguntas de Orçamento Base Zero foram parar em Português. */
    if (!x.destino && x.sugestao) {
      const sg = document.createElement("div");
      sg.className = "cm-sug";
      const rot = document.createElement("span");
      rot.textContent = t("cm_sugestao") + " ";
      const b = document.createElement("b");
      b.textContent = x.sugestao.disciplina + " › " + x.sugestao.topico;
      const usar = document.createElement("button");
      usar.type = "button"; usar.className = "cm-usar";
      usar.textContent = t("cm_usar");
      usar.onclick = () => { x.destino = x.sugestao; x.via = "manual"; cmPintar(); };
      sg.append(rot, b, usar);
      li.append(sg);
    }

    if (x.inventado) {
      const inv = document.createElement("div");
      inv.className = "cm-inventou";
      inv.textContent = t("cm_inventou", { n: x.inventado });
      li.append(inv);
    }

    /* trocar o destino à mão, sempre — mesmo quando a etiqueta acertou.
     * Etiqueta errada é tão fácil de escrever quanto etiqueta certa. */
    const tr = document.createElement("div");
    tr.className = "cm-troca";
    const sel = document.createElement("select");
    const vazio = document.createElement("option");
    vazio.value = ""; vazio.textContent = t("cm_nao_salvar");
    sel.append(vazio);
    const discs = [];
    cmPlano.forEach((i) => { if (discs.indexOf(i.disciplina) < 0) discs.push(i.disciplina); });
    discs.forEach((disc) => {
      const g = document.createElement("optgroup");
      g.label = disc;
      const og = document.createElement("option");
      og.value = disc + "›" + CM_GERAL;
      og.textContent = CM_GERAL;
      g.append(og);
      cmPlano.filter((i) => i.disciplina === disc).forEach((i) => {
        const o = document.createElement("option");
        o.value = disc + "›" + i.nome;
        o.textContent = i.nome;
        g.append(o);
      });
      sel.append(g);
    });
    sel.value = x.destino ? (x.destino.disciplina + "›" + x.destino.topico) : "";
    sel.onchange = () => {
      if (!sel.value) { x.destino = null; x.via = "sem_pista"; }
      else {
        const p = sel.value.split("›");
        x.destino = { disciplina: p[0], topico: p[1] };
        x.via = "manual";
      }
      delete x.inventado;
      cmPintar();
    };
    tr.append(sel);
    li.append(tr);
    box.append(li);
  });
}

function cmTudoGeral() {
  const disc = $("cmDiscGeral") && $("cmDiscGeral").value;
  if (!disc) { cmRecusa("escolha_disciplina_erro"); return; }
  const semDestino = cmItens.filter((x) => !x.destino).length;
  if (!semDestino) { cmRecusa("nada_para_geral", cmItens.length + " cartões, todos já com destino"); return; }
  const n = cmParaGerais(cmItens, disc, true);
  reg("CARTAO-MATERIAL", "mandados para os gerais de " + disc, n + " cartões");
  cmPintar();
}

/* Aceitar TODAS as sugestões de uma vez continua possível — mas é um gesto
 * seu, com o número na frente, e não o estado inicial da tela. */
async function cmUsarSugestoes() {
  const alvo = cmItens.filter((x) => !x.destino && x.sugestao);
  if (!alvo.length) { cmRecusa("sem_sugestoes"); return; }
  if (!(await uiConfirm(t("cm_conf_sugestoes", { n: alvo.length })))) return;
  alvo.forEach((x) => { x.destino = x.sugestao; });
  reg("CARTAO-MATERIAL", "sugestões aceitas em bloco", alvo.length + " cartões");
  cmPintar();
}

function cmLimpar() {
  const n = cmItens.filter((x) => x.destino).length;
  cmItens.forEach((x) => { x.destino = null; if (x.via !== "etiqueta" && x.via !== "etiqueta_disciplina") x.via = "sem_pista"; });
  cmLotes = null;
  cmPromptCopiado = false;
  reg("CARTAO-MATERIAL", "destinos limpos", n + " cartões voltaram a ficar sem destino");
  cmPintar();
}

/* (19.355.0) Até CM_PARTE cartões sem destino, um pedido só, como sempre. Acima disso, em partes: a primeira cópia monta
 * as partes (na ordem da lista) e cada toque seguinte copia a próxima ainda sem resposta. */
function cmGerarPrompt() {
  const semDestino = cmItens.filter((x) => !x.destino);
  if (!semDestino.length) { cmRecusa("todos_com_destino"); return; }
  if (!cmLotes || cmParteDaVez() < 0) {
    if (semDestino.length <= CM_PARTE) {
      cmLotes = null;
      return cmCopiarPedido(semDestino, null);
    }
    const partes = cmPartes(semDestino, CM_PARTE);
    cmLotes = { partes, feitas: partes.map(() => false), copiada: -1 };
    reg("CARTAO-MATERIAL", "pedido dividido em partes", semDestino.length + " cartões sem destino · " + partes.length + " partes de até " + CM_PARTE);
  }
  cmCopiarParte(cmParteDaVez());
}

/* copia o pedido de uma parte (só os cartões dela que ainda estão sem destino) */
function cmCopiarParte(k) {
  if (!cmLotes || k < 0 || k >= cmLotes.partes.length) return;
  const nums = {};
  cmLotes.partes[k].forEach((n) => { nums[n] = true; });
  const itens = cmItens.filter((x) => nums[x.n] && !x.destino);
  if (!itens.length) { cmRecusa("todos_com_destino", "parte " + (k + 1) + " já sem cartões sem destino"); return; }
  cmLotes.copiada = k;
  cmCopiarPedido(itens, { k: k + 1, de: cmLotes.partes.length });
}

function cmCopiarPedido(itens, parte) {
  const ed = cmEditalEscolhido();
  const txt = cmPrompt(itens, cmPlano, ed ? ed.nome : "", parte);
  try { navigator.clipboard.writeText(txt); } catch (e) {}
  reg("CARTAO-MATERIAL", "prompt gerado", itens.length + " cartões sem destino" + (parte ? " · parte " + parte.k + " de " + parte.de : ""));
  toast("cm_prompt_copiado");
  cmPromptCopiado = true;
  cmPintarFluxo();
}

/* a primeira linha do pedido, no idioma da tela: a marca que denuncia o pedido colado no lugar da resposta */
function cmMarcaPedido() {
  return String(t("cm_prompt") || "").split("\n")[0];
}

function cmConferirColagem() {
  const semDestino = cmItens.filter((x) => !x.destino);
  const bruto = $("cmColarTexto").value;
  const ped = cmConferirPedido(bruto, cmMarcaPedido());
  const r = cmLerResposta(bruto, semDestino, cmPlano);
  r.ehPedido = ped.ehPedido;
  const av = $("cmColarAviso");
  av.hidden = false; av.innerHTML = "";
  const linha = (txt, cls) => {
    const d = document.createElement("div");
    d.className = "ed-mud" + (cls ? " " + cls : "");
    d.textContent = txt; av.append(d);
  };
  const okBt = $("btnCmColarOk");
  /* (19.355.0) colou o PEDIDO: diz isso, com todas as letras, e não deixa aplicar */
  if (ped.ehPedido) {
    linha(t("cm_colar_eh_pedido"), "perigo");
    if (okBt) okBt.disabled = true;
    if (cmColarPedidoDito !== bruto.length) {
      cmColarPedidoDito = bruto.length;
      reg("CARTAO-MATERIAL", "recusado: o pedido foi colado no lugar da resposta", bruto.length + " caracteres");
    }
    return r;
  }
  if (okBt) okBt.disabled = false;
  const inv = r.achados.filter((x) => x.via === "ia_inventou").length;
  linha(t("cm_conf_resumo", { n: r.achados.length, i: inv }));
  if (ped.junto) linha(t("cm_colar_junto"), "aviso");
  /* com partes: a resposta é de outra parte que não a copiada por último? vale (os números são únicos), mas fica dito */
  if (cmLotes && cmLotes.copiada >= 0 && r.achados.length) {
    const conta = cmPartesDaResposta(r.achados, cmLotes.partes);
    const ks = Object.keys(conta).map(Number);
    if (ks.length && ks.indexOf(cmLotes.copiada) < 0) {
      const maisDe = ks.sort((a, b) => conta[b] - conta[a])[0];
      linha(t("cm_colar_outra_parte", { r: maisDe + 1, k: cmLotes.copiada + 1 }), "aviso");
    }
  }
  if (r.ignoradas.length) linha(t("cm_conf_ignoradas", { n: r.ignoradas.length }), "aviso");
  if (!r.achados.length) linha(t("cm_conf_nada"), "perigo");
  /* o que a IA devolveu e o que foi descartado: sem isto, "a IA não
   * classificou nada" é uma queixa sem como investigar */
  if (r.ignoradas.length || inv) {
    reg("CARTAO-MATERIAL", "resposta da IA conferida",
        r.achados.length + " aceitos, " + inv + " com tópico inventado, "
        + r.ignoradas.length + " linhas descartadas"
        + (r.ignoradas[0] ? " (1ª: " + (r.ignoradas[0].motivo || "fora do formato") + ")" : ""));
  }
  return r;
}
let cmColarPedidoDito = -1;

function cmAplicarColagem() {
  const r = cmConferirColagem();
  if (!r || r.ehPedido || !r.achados.length) return;
  r.achados.forEach((a) => {
    const item = cmItens.find((x) => x.n === a.n);
    if (!item) return;
    item.destino = a.destino;
    item.via = a.via;
    if (a.inventado) item.inventado = a.inventado;
  });
  let partesTxt = "";
  if (cmLotes) {
    /* fica marcada (✓) a parte que a resposta trouxe, seja a copiada ou outra: a numeração é única. A copiada que a
     * resposta não trouxe continua sem ✓, e volta a ser a da vez. */
    const conta = cmPartesDaResposta(r.achados, cmLotes.partes);
    Object.keys(conta).forEach((k) => { cmLotes.feitas[Number(k)] = true; });
    cmLotes.copiada = -1;
    partesTxt = " · partes respondidas: " + cmLotes.feitas.filter(Boolean).length + " de " + cmLotes.partes.length;
  }
  reg("CARTAO-MATERIAL", "classificação da IA aplicada", r.achados.length + " cartões" + partesTxt);
  $("dlgCmColar").close();
  cmPromptCopiado = false;
  cmPintar();
}

/* a caixa de colar: limpa, e dizendo de qual parte é a resposta esperada */
function cmAbrirColar() {
  $("cmColarTexto").value = ""; $("cmColarAviso").hidden = true;
  if ($("btnCmColarOk")) $("btnCmColarOk").disabled = false;
  cmColarPedidoDito = -1;
  const pp = $("cmColarParte");
  if (pp) {
    const k = cmLotes ? cmLotes.copiada : -1;
    pp.hidden = k < 0;
    pp.textContent = k >= 0 ? t("cm_colar_parte", { k: k + 1, p: cmLotes.partes.length }) : "";
  }
  abrirModal("dlgCmColar");
}

async function cmGravarTudo() {
  const comDestino = cmItens.filter((x) => x.destino);
  if (!comDestino.length) { cmRecusa("nada_a_gravar", cmItens.length + " cartões, nenhum com destino"); return; }
  const ed = cmEditalEscolhido();
  const geral = comDestino.filter((x) => x.destino.topico === CM_GERAL).length;
  if (!(await uiConfirm(t("cm_conf_gravar", {
    n: comDestino.length, g: geral, c: ed ? ed.nome : "", f: cmItens.length - comDestino.length })))) {
    reg("CARTAO-MATERIAL", "gravação cancelada por você", comDestino.length + " cartões");
    return;
  }

  const r = cmAplicar(comDestino, ed ? ed.nome : "", matGravarCartoes);
  cmReciboGuardar(r);
  reg("CARTAO-MATERIAL", "gravados no material",
      r.novos + " cartões em " + r.topicos + " tópicos, " + r.repetidos + " já existiam");
  if ($("btnCmDesfazer")) $("btnCmDesfazer").hidden = false;
  $("dlgCartaoMat").close();
  if (typeof matRenderLista === "function") { try { matRenderLista(); } catch (e) {} }
  /* UM SÓ TÓPICO, UM CONVITE DIRETO A ESTUDAR — gerar/salvar cartões não
   * pode ser um fim solto; o passo seguinte natural é revisá-los agora,
   * enquanto o assunto ainda está fresco. Com mais de um tópico no mesmo
   * lote não há UM "aqui" óbvio para apontar — o alerta simples de sempre
   * continua bastando nesse caso. */
  const alvo = r.topicos === 1 ? r.recibo[0] : null;
  if (alvo && typeof estcEstudarTopico === "function") {
    const ir = await uiEscolha(t("cm_gravados_estudar",
      { n: r.novos, t: alvo.topico, r: r.repetidos }), [
      { valor: "estudar", rot: t("cm_estudar_agora"), classe: "btn-verde" },
      { valor: "ok", rot: t("help_close") },
    ]);
    if (ir === "estudar") estcEstudarTopico(alvo.disciplina, alvo.topico);
  } else {
    await uiAlert(t("cm_gravados", { n: r.novos, t: r.topicos, r: r.repetidos }));
  }
}

let cmUltimoRecibo = null;

/* DESFAZER a última gravação. Tira do material exatamente as linhas do
 * recibo — não o tópico, não o que já estava lá, não o que você escreveu
 * depois. Sem isto, o primeiro erro é permanente: foi o que aconteceu com
 * 843 cartões no uso real, e não havia caminho de volta. */
async function cmDesfazerUltimo() {
  /* (v19.21.0) o recibo mora no IndexedDB (idb-recibo.js): sem ele na memória, espera chegar */
  if (!cmUltimoRecibo && typeof cmReciboPronto === "function") { try { await cmReciboPronto(); } catch (e) {} }
  if (!cmUltimoRecibo) {
    try { cmUltimoRecibo = JSON.parse(localStorage.getItem("eac_cm_recibo") || "null"); }
    catch (e) { cmUltimoRecibo = null; }
  }
  if (!cmUltimoRecibo || !cmUltimoRecibo.recibo || !cmUltimoRecibo.recibo.length) {
    cmRecusa("nada_a_desfazer"); return;
  }
  const r = cmUltimoRecibo;
  const quantos = r.recibo.reduce((a, x) => a + x.linhas.length, 0);
  if (!(await uiConfirm(t("cm_conf_desfazer", {
    n: quantos, t: r.recibo.length,
    q: String(r.quando || "").slice(0, 16).replace("T", " ") })))) return;

  const d = cmDesfazer(r, matGravarCartoes,
    (ch) => (matResumos[ch] && matResumos[ch].cartoes) || "");
  reg("CARTAO-MATERIAL", "gravação desfeita",
      d.removidas + " cartões retirados de " + d.topicos + " tópicos");
  cmReciboApagar();
  if ($("btnCmDesfazer")) $("btnCmDesfazer").hidden = true;
  await uiAlert(t("cm_desfeito", { n: d.removidas, t: d.topicos }));
}

function cmIniciarTela() {
  try { cmReciboCarregar(); } catch (e) {}
  if ($("btnSalvarMaterial")) $("btnSalvarMaterial").onclick = cmAbrir;
  if ($("btnCmFechar")) $("btnCmFechar").onclick = () => $("dlgCartaoMat").close();
  if ($("btnCmGravar")) $("btnCmGravar").onclick = cmGravarTudo;
  if ($("btnCmTudoGeral")) $("btnCmTudoGeral").onclick = cmTudoGeral;
  if ($("btnCmUsarSugestoes")) $("btnCmUsarSugestoes").onclick = cmUsarSugestoes;
  if ($("btnCmLimpar")) $("btnCmLimpar").onclick = cmLimpar;
  if ($("btnCmDesfazer")) $("btnCmDesfazer").onclick = cmDesfazerUltimo;
  if ($("btnCmSoSemDestino")) $("btnCmSoSemDestino").onclick = () => { cmSoSemDestino = true; cmPintar(); };
  if ($("btnCmTodos")) $("btnCmTodos").onclick = () => { cmSoSemDestino = false; cmPintar(); };
  if ($("btnCmPrompt")) $("btnCmPrompt").onclick = cmGerarPrompt;
  if ($("btnCmColar")) $("btnCmColar").onclick = cmAbrirColar;
  if ($("btnCmSugAceitar")) $("btnCmSugAceitar").onclick = cmUsarSugestoes;
  if ($("btnCmSugIa")) $("btnCmSugIa").onclick = cmGerarPrompt;
  if ($("cmColarTexto")) $("cmColarTexto").addEventListener("input", cmConferirColagem);
  if ($("btnCmColarOk")) $("btnCmColarOk").onclick = cmAplicarColagem;
  if ($("btnCmColarFechar")) $("btnCmColarFechar").onclick = () => $("dlgCmColar").close();
}

/* =====================================================================
 * P4/P5 — O RITUAL DA VIRADA (pré-edital → pós-edital)
 * ===================================================================== */
let vrCmp = null;
let vrOrfaos = [];
let vrConserto = "";      /* (19.294.0) o que foi consertado na resposta colada (a frase, para o quadro) */
let vrConsertoDe = "";    /* …e o texto que saiu desse conserto: trocou o texto, a frase sai */
let vrLinhas = [];        /* (19.300.0) a conferência em texto, linha a linha, para o botão de copiar */
let vrComparadoDito = ""; /* o último texto comparado que já foi para o registro */
let vrVazioDito = "";     /* o último texto sem tópicos que já foi para o registro (não repetir a cada tecla) */

function vrEhPrevisto() {
  try { return lerEdital($("editalTexto").value).cfg.fase === "pre"; }
  catch (e) { return false; }
}

/* O botão só existe quando faz sentido: edital com data publicada não tem
 * virada nenhuma para fazer. */
function vrAtualizarBotao() {
  const b = $("btnVirada");
  if (b) b.hidden = !vrEhPrevisto();
}

function vrAbrir() {
  if (!vrEhPrevisto()) { uiAlert(t("vr_nao_e_previsto")); return; }
  $("vrTexto").value = "";
  if ($("vrEdital")) $("vrEdital").value = "";
  if ($("vrPromptMsg")) { $("vrPromptMsg").textContent = ""; $("vrPromptMsg").className = "nota vr-prompt-msg"; }
  $("vrAviso").hidden = true;
  $("vrOrfaos").innerHTML = "";
  vrCmp = null; vrOrfaos = []; vrConserto = ""; vrVazioDito = ""; vrComparadoDito = ""; vrLinhas = []; vrTamAntes = 0;
  /* quem já copiou o pedido deste edital volta para trazer a resposta: abre direto no passo 2 */
  const ed = edAberto();
  const voltou = !!(ed && vrPedidoDe === ed.id);
  vrPasso(voltou ? 2 : 1);
  if (voltou && $("vrPromptMsg")) $("vrPromptMsg").textContent = t("vr_voltou");
  abrirModal("dlgVirada");
  reg("VIRADA", "ritual aberto", ((ed && ed.nome) || "") + " · passo " + vrPassoAtual);
}

/* (19.294.0) UM PASSO POR VEZ. A janela mostrava os dois campos de colar juntos (o edital cru e a resposta da IA), e a mesma
 * coisa era colada nos dois. Agora: 1 · o edital (só para montar o pedido) → 2 · a resposta da IA → 3 · conferir e aplicar.
 * O "Aplicar" só existe no passo 3, que só abre com tópicos lidos. */
let vrPassoAtual = 1;
let vrPedidoDe = "";      /* o edital cujo pedido já foi copiado nesta sessão */
let vrTamAntes = 0;
let vrArqPasso = 1;
function vrPasso(n) {
  vrPassoAtual = n;
  [1, 2, 3].forEach((k) => {
    const li = $("vrP" + k);
    if (li) li.className = "lei-nova-passo" + (k === n ? " atual" : k < n ? " feito" : "");
  });
  if ($("vrS1")) $("vrS1").hidden = n !== 1;
  if ($("vrS2")) $("vrS2").hidden = n !== 2;
  if ($("vrOrfaos")) $("vrOrfaos").hidden = n !== 3;
  if ($("btnVrAplicar")) $("btnVrAplicar").hidden = n !== 3;
  const v = $("btnVrVoltar");
  if (v) { v.hidden = n === 1; v.textContent = t(n === 3 ? "vr_trocar" : "vr_voltar1"); }
  if (n === 1 && $("vrAviso")) $("vrAviso").hidden = true;
}
function vrDizer(chave, vars, cls) {
  const msg = $("vrPromptMsg");
  if (!msg) return;
  msg.textContent = chave ? t(chave, vars) : "";
  msg.className = "nota vr-prompt-msg" + (cls ? " " + cls : "");
}
/* .txt, .md, .pdf, .docx e .htm → o campo do passo; um plano pronto aberto no passo 1 segue direto para a conferência */
async function vrLerArquivo(file, passo) {
  if (!file) return false;
  const nome = String(file.name || "");
  let tx = "", motivo = "";
  vrDizer("vr_arq_lendo", { n: nome });
  try {
    const bytes = await file.arrayBuffer();
    const r = /\.pdf$/i.test(nome) ? await leiTextoDePdf(bytes) : /\.docx$/i.test(nome) ? await leiTextoDeDocx(bytes)
      : /\.html?$/i.test(nome) ? leiTextoDeArquivoHtml(bytes) : { texto: leiDecodificarArquivoHtml(bytes) };
    tx = String((r && r.texto) || "").replace(/^\uFEFF/, "").replace(/~~/g, "");
    motivo = (r && r.motivo) || "";
  } catch (e) { motivo = String((e && e.message) || e); }
  if (!tx.trim()) {
    vrDizer("vr_arq_falhou", { n: nome }, "atencao");
    reg("VIRADA", "arquivo não lido", nome + " · " + (motivo || "vazio"));
    return false;
  }
  reg("VIRADA", "arquivo lido", nome + " · " + tx.length + " caracteres · passo " + passo);
  vrDizer("vr_arq_lido", { n: nome, c: tx.length }, "ok");
  if (passo === 1) { $("vrEdital").value = tx; vrEditalMudou(); }
  else { $("vrTexto").value = tx; vrConferir(); }
  return true;
}
function vrEscolherArquivo(passo) {
  const a = $("vrArquivo");
  if (!a) return;
  vrArqPasso = passo;
  a.value = "";
  a.click();
}
/* colou (o texto cresceu de uma vez): compara na hora; digitando, espera o "Conferir" */
function vrRespostaMudou(ev) {
  const v = $("vrTexto").value, salto = v.length - vrTamAntes;
  vrTamAntes = v.length;
  const colou = !!ev && /^insertFrom(Paste|Drop)/.test(ev.inputType || "");
  if (!v.trim() || colou || Math.abs(salto) > 30) vrConferir();
}

/* (19.101.0) O PEDIDO DA VIRADA: o MESMO bloco "FORMATO + REGRAS" do pedido do edital (blocos com mínimo, peso em
 * questões, ramos, 2ª fase — o pedido antigo da virada tinha só 6 regras e perdia tudo isso), mais duas: os nomes do
 * previsto valem, e o de-para do que mudou de nome. O previsto vai sem o cabeçalho (a data e as horas são da pessoa).
 * (19.260.0) RAMOS E O TEXTO OFICIAL. O bloco de regras do ed_prompt não tem a dos ramos ("++", que só entra quando
 * pedida): com um previsto que tem ramos, a IA lia "++" como erro de formato e prometia achatá-los em "+" — os ramos e
 * o progresso deles sumiriam. Agora, havendo "++" no previsto, a regra dos ramos entra, com a ordem de mantê-los.
 * E o texto divulgado (edital ou só os assuntos) pode ir DENTRO do pedido, no lugar do "[cole aqui…]": o lembrete no
 * fim do pedido passava despercebido, e a IA recebia o pedido sem nada para converter. */
function vrPrompt(textoPrevisto, textoPublicado) {
  const ed = t("ed_prompt");
  const ini = ed.search(/\n\n(?:FORMATO|FORMAT)\b/);
  const fim = ed.search(/\n\n(?:EXEMPLO DE SAÍDA|SYLLABUS|EDITAL):/);
  const miolo = ini >= 0 && fim > ini ? ed.slice(ini + 2, fim) : "";
  let n = 0;
  miolo.replace(/(?:^|\n)(\d+)\./g, (m, d) => { n = Math.max(n, Number(d)); return m; });
  const corpo = typeof preBaseDoEdital === "function" ? preBaseDoEdital(textoPrevisto || "") : String(textoPrevisto || "");
  const regras = [miolo];
  if (/^\s*\+\+/m.test(corpo)) {
    regras.push(t("ed_prompt_ramos", { n: n + 1 }), t("vr_prompt_ramos", { n: n + 2 }));
    n += 2;
  }
  /* (19.301.0) o formato da discursiva também: o pedido do edital tem esta regra, e o da virada não pedia. O plano saía com
   * a data da 2ª fase e sem quanto ela vale. Vai sempre: o edital publicado manda sobre o que se previa. */
  regras.push(t("ed_prompt_disc", { n: ++n }));
  const pub = String(textoPublicado || "").trim();
  const blocoPub = pub ? t("vr_prompt_publicado").replace(/\[cole aqui o edital que saiu\]|\[paste the notice that came out here\]/, () => pub) : t("vr_prompt_publicado");
  return [t("vr_prompt_intro"), ""].concat(regras, [t("vr_prompt_nomes", { n: n + 1 }), t("vr_prompt_depara", { n: n + 2 }), "",
    t("vr_prompt_previsto"), corpo, "", blocoPub, "", t("vr_prompt_onde")]).join("\n");
}

/* (19.101.0) "copiado" só quando copiou: antes, o aviso saía mesmo com a área de transferência recusada.
 * (19.260.0) com o texto divulgado colado na janela, ele vai dentro do pedido; sem ele, o aviso diz onde colá-lo na IA. */
async function vrGerarPrompt() {
  const pub = String(($("vrEdital") || {}).value || "").trim();
  const txt = vrPrompt($("editalTexto").value, pub);
  try {
    await navigator.clipboard.writeText(txt);
  } catch (e) {
    reg("VIRADA", "prompt de conversão: a cópia falhou", String(e && e.message || e));
    await uiAlert(t("vr_prompt_falhou"));
    return false;
  }
  const ramos = /^\s*\+\+/m.test($("editalTexto").value || "");
  reg("VIRADA", "prompt de conversão gerado", (pub ? "com o texto divulgado (" + pub.length + " caracteres)" : "SEM o texto divulgado — a pessoa cola na IA")
    + (ramos ? " · previsto com ramos: regra dos \"++\" incluída" : ""));
  const msg = $("vrPromptMsg");
  if (msg) {
    msg.textContent = t(pub ? "vr_prompt_msg_com" : "vr_prompt_msg_sem");
    msg.className = "nota vr-prompt-msg " + (pub ? "ok" : "atencao");
  }
  if (pub) toast("vr_prompt_copiado");
  else { try { toastMsg(t("vr_prompt_copiado_sem"), 6000); } catch (e) { toast("vr_prompt_copiado"); } }
  vrPedidoDe = (edAberto() && edAberto().id) || "";
  vrPasso(2);
  return true;
}

/* o texto que será aplicado: o cabeçalho é o seu, o resto é o edital publicado, sem as linhas do de-para */
function vrTextoFinal() {
  return preCabecalhoVirada($("editalTexto").value, $("vrTexto").value);
}

/* (19.294.0) O PASSO 1 RECEBEU A RESPOSTA. O passo 1 é o edital cru, que só serve para montar o pedido; quem cola nele o
 * plano pronto da IA não precisa do pedido: vai direto para a conferência. */
function vrEditalMudou() {
  const v = String($("vrEdital").value || "");
  if (!/^\s*\\?@/m.test(v)) return false;
  const r = lerEdital(edConsertarColagem(v).texto);
  if (edTextoSuspeito(v, r) || r.disciplinas.reduce((a, d) => a + d.topicos.length, 0) < 3) return false;
  $("vrTexto").value = v;
  $("vrEdital").value = "";
  reg("VIRADA", "a resposta da IA veio no passo 1", v.length + " caracteres · seguiu para a conferência");
  vrConferir();
  vrDizer("vr_campo1_movido", null, "ok");
  return true;
}

function vrConferir() {
  /* (19.294.0) conserta a cópia da tela do chat antes de comparar, como a janela de colar o edital já fazia */
  const cons = edConsertarCaixa($("vrTexto"));
  const bruto = $("vrTexto").value;
  if (cons) { vrConserto = edConsertoTexto(cons); vrConsertoDe = bruto; }
  else if (bruto !== vrConsertoDe) vrConserto = "";
  const av = $("vrAviso");
  const cx = $("vrOrfaos");
  cx.innerHTML = "";
  if (!bruto.trim()) { av.hidden = true; vrCmp = null; vrOrfaos = []; vrConserto = ""; vrTamAntes = 0; if (vrPassoAtual === 3) vrPasso(2); return null; }
  vrTamAntes = bruto.length;
  const novo = vrTextoFinal();

  const c = preComparar($("editalTexto").value, novo, edProgresso, edDiario);
  c.depara = preDePara(bruto);
  vrCmp = c;
  av.hidden = false;
  av.innerHTML = "";
  vrLinhas = [];
  const linha = (txt, cls) => {
    const d = document.createElement("div");
    d.className = "vr-resumo";
    const s = document.createElement("span");
    if (cls) s.className = cls;
    s.textContent = txt;
    d.append(s); av.append(d);
    vrLinhas.push(txt);
  };
  if (vrConserto) linha("🔧 " + vrConserto, "vr-ok");
  /* (19.294.0) NENHUM TÓPICO LIDO não é "todos saíram do edital": é um texto que o app não entendeu. Não compara, não deixa
   * aplicar, e mostra uma linha que não foi lida. */
  const lido = lerEdital(novo);
  const foraDoFormato = lido.achados.filter((a) => a.tipo === "linha_ignorada");
  c.vazio = !c.ficam.length && !c.surgem.length;
  if (c.vazio) {
    linha(t("vr_r_vazio"), "vr-perigo");
    if (foraDoFormato.length) linha(t("vr_r_ignoradas", { n: foraDoFormato.length, x: foraDoFormato[0].txt }), "vr-atencao");
    vrOrfaos = [];
    if (vrVazioDito !== bruto) {
      vrVazioDito = bruto;
      reg("VIRADA", "nenhum tópico lido na resposta colada", bruto.length + " caracteres · " + foraDoFormato.length + " linha(s) não lida(s)"
        + (foraDoFormato.length ? " · ex.: " + foraDoFormato[0].txt : ""));
    }
    /* sem nenhuma "@": é o edital cru, que é do passo 1 */
    if (!lido.disciplinas.length && bruto.length > 200) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "btn-min"; b.id = "btnVrEhEdital"; b.textContent = t("vr_eh_edital");
      b.onclick = () => { $("vrEdital").value = $("vrTexto").value; $("vrTexto").value = ""; vrConferir(); vrPasso(1); vrDizer("vr_levado1", null, "ok"); };
      av.append(b);
    }
    vrPasso(2);
    return c;
  }
  if (vrPassoAtual !== 3) { vrPasso(3); vrDizer(""); }
  /* (19.300.0) o que é seu nos tópicos que mudam ou saem (com o destino de cada um) é lido antes: o resumo diz se há algo */
  vrPintarOrfaos(novo, c);
  const g = preClassificar(c, novo);
  c.mudou = g.mudou; c.sai = g.sai; c.novo = g.novo;
  linha(t("vr_r_ficam", { n: c.ficam.length }), "vr-ok");
  /* A LINHA QUE MAIS IMPORTA. Sem ela a pessoa lê "17 tópicos saíram" como
   * "perdi as horas que pus neles". */
  if (c.estudadosQueSomem.length)
    linha(t("vr_r_estudados", { n: c.estudadosQueSomem.length,
      h: Math.round((c.minutosPerdidos / 60) * 10) / 10 }), "vr-atencao");
  else if (c.somem.length && !vrOrfaos.length) linha(t("vr_r_nada_seu", { n: c.somem.length }), "vr-ok");
  vrPintarGrupos(av, c);
  if (vrComparadoDito !== bruto) {
    vrComparadoDito = bruto;
    reg("VIRADA", "comparada", c.ficam.length + " iguais · " + c.mudou.length + " mudaram de lugar (" + c.mudou.filter((x) => x.por === "nome").length
      + " pelo nome parecido) · " + c.novo.length + " novos · " + c.sai.length + " saem de vez · " + c.pesos.length + " pesos · " + vrOrfaos.length + " com coisas suas");
  }
  if (!c.temData) linha(t("vr_r_sem_data"), "vr-perigo");
  if (foraDoFormato.length) linha(t("vr_r_ignoradas", { n: foraDoFormato.length, x: foraDoFormato[0].txt }), "vr-atencao");
  /* o plano tinha ramos e a resposta não tem nenhum: a cópia perdeu os "++" (viraram tópicos soltos) ou a IA os achatou */
  const ramos = (String($("editalTexto").value).match(/^\s*\+\+/gm) || []).length;
  if (ramos && !/^\s*\+\+/m.test(novo)) linha(t("vr_r_sem_ramos", { n: ramos }), "vr-perigo");
  /* (19.259.0) a ficha do concurso vai junto: dizer, para ninguém achar que precisa preencher de novo */
  try { if (typeof gcFichaDoTexto === "function" && !gcFichaVazia(gcFichaDoTexto($("editalTexto").value))) {
      linha(t("vr_r_ficha"), "vr-ok");
      /* (19.294.0) onde o seu dado e o do edital publicado discordam: fica o seu, mas você fica sabendo */
      const fa = gcFichaDoTexto($("editalTexto").value), fn = gcFichaDoTexto(bruto);
      const dif = gcFichaDiferencas(fa, fn);
      if (dif.length) linha(t("vr_r_ficha_dif", { l: dif.map((x) => t("gc_f_" + x.k) + ": " + x.velho + " (" + t("vr_no_edital") + ": " + x.novo + ")").join("; ") }), "vr-atencao");
    } } catch (e) {}
  const bc = document.createElement("button");
  bc.type = "button"; bc.className = "btn-min"; bc.id = "btnVrCopiar"; bc.textContent = t("vr_copiar"); bc.title = t("vr_copiar_aj");
  bc.onclick = () => vrCopiarConferencia(bc);
  av.append(bc);
  return c;
}

/* (19.294.0) OS NOMES, e não só os números. (19.300.0) A linha do resumo É a lista: toca nela e abre. O que mudou de lugar,
 * o que é novo de verdade e o que sai de vez vêm separados, com os tópicos juntos por disciplina; abertos de saída só os
 * dois que pedem conferência, e só enquanto são poucos. */
const VR_ABRE_ATE = 12;
function vrPintarGrupos(av, c) {
  const grupo = (id, rot, cls, aberto, itens) => {
    if (!itens.length) return;
    const d = document.createElement("details"), s = document.createElement("summary"), ul = document.createElement("ul");
    d.className = "vr-lista"; d.id = id; d.open = !!aberto;
    s.textContent = rot; if (cls) s.className = cls;
    vrLinhas.push(rot);
    itens.forEach((x) => {
      const li = document.createElement("li"), b = document.createElement("b"), p = document.createElement("span");
      b.textContent = x.b; p.className = "vr-lista-para"; p.textContent = x.p;
      li.append(b, p); ul.append(li);
      vrLinhas.push("   • " + x.b + x.p);
    });
    d.append(s, ul); av.append(d);
  };
  const total = {};
  c.ficam.concat(c.somem).forEach((x) => { const k = preNormal(x.disciplina); total[k] = (total[k] || 0) + 1; });
  /* junta por uma chave, na ordem em que aparecem */
  const juntar = (lista, chave) => {
    const m = new Map();
    lista.forEach((x) => { const k = chave(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); });
    return [...m.values()];
  };
  const nomes = (l) => l.map((x) => x.topico).join("; ");

  /* mudou: com o mesmo nome e um destino só, junta por "disciplina → disciplina"; o resto, um por linha */
  const igual = (x) => x.por === "ia" && x.para.length === 1 && preNormal(x.para[0].topico) === preNormal(x.topico);
  const mudou = juntar(c.mudou.filter(igual), (x) => preNormal(x.disciplina) + "→" + preNormal(x.para[0].disciplina)).map((l) => {
    const n = total[preNormal(l[0].disciplina)];
    return { b: l[0].disciplina + " → " + l[0].para[0].disciplina,
      p: " (" + t(l.length === n ? "vr_it_todos" : "vr_it_parte", { f: l.length, n }) + "): " + nomes(l) };
  }).concat(c.mudou.filter((x) => !igual(x)).map((x) => ({ b: x.disciplina + " › " + x.topico,
    p: " → " + x.para.map((y) => y.disciplina + " › " + y.topico).join("; ") + (x.por === "nome" ? " (" + t("vr_it_nome") + ")" : "") })));
  grupo("vrListaMudou", t("vr_r_mudou", { n: c.mudou.length }), "vr-ok", false, mudou);

  grupo("vrListaEntram", t("vr_r_novo", { n: c.novo.length }), "", c.novo.length <= VR_ABRE_ATE,
    juntar(c.novo, (x) => preNormal(x.disciplina)).map((l) => ({ b: l[0].disciplina, p: ": " + nomes(l) })));

  /* sai de vez: a disciplina que some inteira é dita na própria linha, para aparecer mesmo com a lista fechada */
  const sai = juntar(c.sai, (x) => preNormal(x.disciplina));
  const inteira = (l) => c.discSomem.find((d) => preNormal(d.nome) === preNormal(l[0].disciplina) && d.topicos === l.length);
  const some = sai.filter(inteira).map((l) => l[0].disciplina);
  grupo("vrListaSaem", t("vr_r_sai", { n: c.sai.length }) + (some.length ? " " + t("vr_r_sai_disc", { l: some.join("; ") }) : ""), "vr-atencao", c.sai.length <= VR_ABRE_ATE,
    sai.map((l) => {
      const d = inteira(l), perdidos = l.filter((x) => x.semDestino.length);
      return { b: l[0].disciplina, p: (d ? " (" + t(d.confianca ? "vr_it_inteira_conf" : "vr_it_inteira", { c: d.confianca }) + ")" : "") + ": " + nomes(l)
        + (perdidos.length ? " (" + t("vr_it_sem_dest", { x: perdidos.map((x) => x.semDestino.map((y) => y.disciplina + " › " + y.topico).join("; ")).join("; ") }) + ")" : "") };
    }));

  const medida = (x) => (x.abs ? t(x.unidade === "p" ? "vr_pt_n" : "vr_qt_n", { n: x.abs }) : t("vr_peso_n", { n: x.peso }));
  const pct = (x) => (Math.round(x * 10) / 10).toLocaleString(t("vr_local")) + "%";
  const novas = c.pesos.filter((x) => !x.antes).length;
  grupo("vrListaPesos", t("vr_r_pesos", { n: c.pesos.length - novas }) + (novas ? " " + t("vr_r_pesos_novas", { n: novas }) : ""), "", false, c.pesos.map((x) => ({ b: x.nome,
    p: ": " + (!x.antes ? t("vr_peso_nova", { p: pct(x.depois.fatia), m: medida(x.depois) })
      : x.antes.fatia !== null && x.depois.fatia !== null
        ? t("vr_peso_fatia", { a: pct(x.antes.fatia), b: pct(x.depois.fatia), ma: medida(x.antes), mb: medida(x.depois) })
        : medida(x.antes) + " → " + medida(x.depois)) })));
}

/* (19.300.0) A CONFERÊNCIA EM TEXTO. Selecionar a tela e copiar deixava em branco as listas fechadas (o navegador leva só os
 * marcadores): o botão leva tudo, aberto ou fechado, com o destino escolhido para o que é seu. */
function vrTextoConferencia() {
  const ed = edAberto();
  const l = [t("vr_copia_tit", { e: (ed && ed.nome) || "", v: VERSAO, d: vrDataCurta(new Date().toISOString()) }), ""].concat(vrLinhas);
  if (vrOrfaos.length) {
    l.push("", t("vr_orfaos_tit", { n: vrOrfaos.length }));
    vrOrfaos.forEach((o) => l.push("   • " + o.disciplina + " › " + o.topico + " → "
      + (o.destino ? o.destino.disciplina + " › " + o.destino.topico : t("vr_o_manter"))));
  }
  return l.join("\n");
}
async function vrCopiarConferencia(btn) {
  const txt = vrTextoConferencia();
  const ok = await edColarCopiarTexto(txt, "", btn);
  reg("VIRADA", ok ? "conferência copiada" : "conferência: a cópia falhou", txt.split("\n").length + " linhas");
  return ok;
}

/* (19.101.0) UMA LINHA POR TÓPICO QUE SAIU, com tudo o que ele tem — o estudo, o resumo e os cartões, as leis, os
 * julgados, as questões, os vínculos de citação — e UM destino para tudo. Antes eram duas linhas soltas (estudo e
 * material), o material listado era o de qualquer edital (até de outro concurso) e as leis e questões ficavam para trás.
 * O destino vem PRÉ-ESCOLHIDO quando a IA disse para onde o tópico foi (ou o nome é claramente parecido), marcado como
 * sugestão; o que a pessoa escolheu nunca é trocado pela sugestão. */
/* (19.342.0) o que é da pessoa num tópico, e a gaveta em que está. Serve à virada e aos comandos dos tópicos */
function vrTemNoTopico(disciplina, topico, estudado) {
  const ch = matChave(disciplina, topico);
  const r = matResumos[ch] || matResumos[Object.keys(matResumos).find((k) => preNormal(k) === preNormal(ch)) || ""] || null;
  const chars = r ? String(r.texto || "").length : 0;
  const cartoes = r ? String(r.cartoes || "").split("\n").filter(Boolean).length : 0;
  const tem = Object.assign({ estudo: !!estudado, material: chars > 0 || cartoes > 0, chars, cartoes }, preLigacoesDe(ch));
  return { tem, algo: tem.estudo || tem.material || !!(tem.leis || tem.jur || tem.qs || tem.cit),
    matChave: r ? Object.keys(matResumos).find((k) => matResumos[k] === r) : ch };
}
/* "estudo · resumo (900 caracteres) · 12 cartão(ões)" */
function vrTemTexto(tem) {
  return [tem.estudo ? t("vr_t_estudo") : "", tem.chars ? t("vr_l_resumo", { c: tem.chars }) : "", tem.cartoes ? t("vr_l_cartoes", { n: tem.cartoes }) : "",
    tem.leis ? t("vr_l_leis", { n: tem.leis }) : "", tem.jur ? t("vr_l_jur", { n: tem.jur }) : "", tem.qs ? t("vr_l_qs", { n: tem.qs }) : "",
    tem.cit ? t("vr_l_cit", { n: tem.cit }) : ""].filter(Boolean).join(" · ");
}
/* os tópicos que saem do plano com coisas da pessoa, cada um com o destino sugerido.
 * escolhido = { chave: destino | "manter" }: o que ela já escolheu na janela */
function vrAcharOrfaos(destinos, c, escolhido) {
  const lista = [], estudados = new Set(c.estudadosQueSomem.map((e) => e.chave));
  c.somem.forEach((s) => {
    const x = vrTemNoTopico(s.disciplina, s.topico, estudados.has(s.chave));
    if (!x.algo) return;
    const o = { chave: s.chave, matChave: x.matChave,
      disciplina: s.disciplina, topico: s.topico, tem: x.tem, destino: null, sugestao: "", tocado: false };
    if (escolhido[o.chave] !== undefined) {
      o.tocado = true;
      o.destino = escolhido[o.chave] === "manter" ? null : escolhido[o.chave];
    } else {
      const sg = preSugerirDestino(o, destinos, c.depara);
      if (sg) { o.destino = { disciplina: sg.destino.disciplina, topico: sg.destino.topico }; o.sugestao = sg.por; }
    }
    lista.push(o);
  });
  return lista;
}

function vrPintarOrfaos(txtPos, c) {
  const cx = $("vrOrfaos");
  const destinos = preDestinos(txtPos);
  /* GUARDA AS ESCOLHAS ANTES DE REDESENHAR (a conferência roda de novo dentro do "Aplicar" e a cada tecla) */
  const escolhido = {};
  vrOrfaos.forEach((o) => { if (o.tocado) escolhido[o.chave] = o.destino || "manter"; });
  vrOrfaos = vrAcharOrfaos(destinos, c, escolhido);
  if (!vrOrfaos.length) return;

  const tit = document.createElement("div");
  tit.className = "nd-rot";
  tit.textContent = t("vr_orfaos_tit", { n: vrOrfaos.length });
  cx.append(tit);
  const nSug = vrOrfaos.filter((o) => o.sugestao).length;
  if (nSug) {
    const p = document.createElement("p");
    p.className = "nota";
    p.textContent = t("vr_sug_aj", { n: nSug });
    cx.append(p);
  }

  const discs = [];
  destinos.forEach((d) => { if (discs.indexOf(d.disciplina) < 0) discs.push(d.disciplina); });
  vrOrfaos.forEach((o, k) => {
    const li = document.createElement("div");
    li.className = "vr-linha";
    li.id = "vrOrf_" + k;
    const nome = document.createElement("div");
    const b = document.createElement("span");
    b.className = "vr-o-nome"; b.textContent = o.topico;
    nome.append(b);
    const sub = document.createElement("div");
    sub.className = "vr-o-sub";
    sub.textContent = o.disciplina + " · " + vrTemTexto(o.tem);
    const esc = document.createElement("div");
    esc.className = "vr-o-esc";
    const sel = document.createElement("select");
    sel.id = "vrOrfSel_" + k;
    const vazio = document.createElement("option");
    vazio.value = ""; vazio.textContent = t("vr_o_manter");
    sel.append(vazio);
    discs.forEach((disc) => {
      const g = document.createElement("optgroup");
      g.label = disc;
      destinos.filter((d) => d.disciplina === disc).forEach((d) => {
        const op = document.createElement("option");
        op.value = disc + "›" + d.topico;
        op.textContent = d.topico;
        g.append(op);
      });
      sel.append(g);
    });
    if (o.destino) sel.value = o.destino.disciplina + "›" + o.destino.topico;
    const tag = document.createElement("span");
    tag.className = "vr-o-sug";
    tag.id = "vrOrfSug_" + k;
    tag.textContent = o.sugestao ? t("vr_sug_" + o.sugestao) : "";
    tag.hidden = !o.sugestao;
    sel.onchange = () => {
      vrOrfaos[k].tocado = true;
      vrOrfaos[k].sugestao = "";
      tag.hidden = true;
      if (!sel.value) { vrOrfaos[k].destino = null; return; }
      const i = sel.value.indexOf("›");
      vrOrfaos[k].destino = { disciplina: sel.value.slice(0, i), topico: sel.value.slice(i + 1) };
    };
    esc.append(sel, tag);
    li.append(nome, sub, esc);
    cx.append(li);
  });
}

/* (19.342.0) A VIRADA EM SI, sem janela: é a mesma para o botão "Aplicar" e para o que se aceita em Para conferir.
 * ed = o edital (null: a bancada sem edital na lista); novo = o texto final (preCabecalhoVirada); c = a comparação;
 * orfaos = vrAcharOrfaos com o destino de cada um. Escreve o plano e devolve { rec, mats, estudos, lig, carimbados }. */
function vrVirar(ed, novo, c, orfaos) {
  const aberto = !ed || ecAberto(ed);
  const antes = String((aberto ? $("editalTexto").value : ed.texto) || "");
  const remanejar = orfaos.filter((o) => o.destino);
  guardarVersao("antes da virada do edital", antes);
  /* (19.102.0) o recibo para o desfazer: o que estava em cada lugar antes de mexer */
  const rec = { id: "vr" + Date.now().toString(36), editalId: ed ? ed.id : "", quando: new Date().toISOString(),
    textoAntes: antes, textoDepois: "", diario: 0, mat: [], vk: [], leis: [], jur: [], qs: [], cit: [] };

  /* 1. carimbar o diário ANTES de mexer no plano — só os registros DESTE concurso (19.101.0) */
  const A = lerEdital(antes);
  const chavesPre = new Set();
  A.disciplinas.forEach((d) => d.topicos.forEach((tp) => chavesPre.add(preNormal(d.nome) + "›" + preNormal(tp.nome))));
  const carimbados = preCarimbarDiario(edDiario, ed ? ed.nome : "", hojeISO(),
    { nomes: [ed ? ed.nome : "", A.cfg.concurso || ""], chaves: chavesPre, virada: rec.id });
  rec.diario = carimbados;
  salvarDiario();

  /* 2. remanejar o que a pessoa apontou (ou aceitou da sugestão): o tópico inteiro */
  let mats = 0, estudos = 0;
  const lig = { leis: 0, jur: 0, qs: 0, cit: 0 };
  remanejar.forEach((o) => {
    if (o.tem.material && matResumos[o.matChave]) {
      const paraCh = matChave(o.destino.disciplina, o.destino.topico);
      const snap = { de: o.matChave, para: paraCh, antesDe: vrCopia(matResumos[o.matChave]), antesPara: vrCopia(matResumos[paraCh]) };
      if (preRemanejarMaterial(matResumos, o.matChave, o.destino.disciplina, o.destino.topico, matSalvar)) { mats++; rec.mat.push(snap); }
    }
    if (o.tem.estudo) {
      const re = preRemanejarEstudo(o.disciplina, o.topico, o.destino.disciplina, o.destino.topico, ed ? ed.id : "");
      if (re) estudos++;
      if (re && re.novos) rec.vk.push({ a: vkChave(o.disciplina, o.topico), b: vkChave(o.destino.disciplina, o.destino.topico) });
    }
    const m = preMoverLigacoes(o.matChave || matChave(o.disciplina, o.topico), o.destino.disciplina, o.destino.topico, rec);
    Object.keys(lig).forEach((k) => { lig[k] += m[k]; });
  });

  /* 3. só então o texto novo. O progresso NÃO é apagado: fica guardado
   * pela chave, como na exclusão de disciplina (v8.73). */
  const texto = preAplicar(novo, c).texto;
  if (aberto) $("editalTexto").value = texto;
  else { ed.texto = texto; ed.tocado = new Date().toISOString(); edSalvarLista(); }
  rec.textoDepois = aberto ? $("editalTexto").value : ed.texto;
  if (ed) vrReciboGuardar(rec);
  if (ed && vrPedidoDe === ed.id) vrPedidoDe = "";

  reg("VIRADA", "aplicada: " + (ed ? ed.nome : ""),
      c.ficam.length + " mantidos, " + c.mudou.length + " mudaram de lugar, " + c.sai.length + " saíram de vez ("
      + c.estudadosQueSomem.length + " estudados entre os dois), " + c.novo.length + " novos · "
      + carimbados + " registros carimbados como pré-edital · "
      + mats + " materiais e " + estudos + " estudos remanejados · "
      + lig.leis + " leis, " + lig.jur + " julgados, " + lig.qs + " questões, " + lig.cit + " citações levadas"
      + (/^\s*#\s*ficha\b/im.test(rec.textoDepois) ? " · ficha do concurso mantida" : ""));
  return { rec, mats, estudos, lig, carimbados };
}

async function vrAplicar() {
  const c = vrConferir();
  if (!c) { uiAlert(t("vr_cole_antes")); return; }
  if (c.vazio) { reg("VIRADA", "não aplicada: nenhum tópico lido", ""); uiAlert(t("vr_r_vazio")); return; }
  if (!c.temData && !(await uiConfirm(t("vr_conf_sem_data")))) return;

  const remanejar = vrOrfaos.filter((o) => o.destino);
  if (!(await uiConfirm(t("vr_conf_aplicar", {
    f: c.ficam.length, m: c.mudou.length, s: c.sai.length, n: c.novo.length,
    e: c.estudadosQueSomem.length, r: remanejar.length })))) {
    reg("VIRADA", "cancelada por você", "");
    return;
  }

  const ed = edAberto();
  const antes = $("editalTexto").value;
  const novo = vrTextoFinal();
  /* (19.301.0) onde a sua ficha e a do edital discordam, fica a sua, e a diferença vai ao painel */
  const difFicha = gcFichaDiferencas(gcFichaDoTexto(antes), gcFichaDoTexto($("vrTexto").value));
  const V = vrVirar(ed, novo, c, vrOrfaos), rec = V.rec, lig = V.lig;

  $("dlgVirada").close();
  edRender();
  if (typeof hubPintarAgenda === "function") hubPintarAgenda();
  vrAtualizarBotao();
  let painel = { ids: [], campos: [] };
  try {
    painel = await ecProporFicha(ed, difFicha);
    if (painel.ids.length && ed) { rec.propostas = painel.ids; vrReciboGuardar(rec); }
  } catch (e) { reg("VIRADA", "a diferença da ficha não foi ao painel", (e && e.message) || String(e)); }
  await uiAlert(t("vr_pronto", {
    f: c.ficam.length, k: c.mudou.length, s: c.sai.length, n: c.novo.length,
    h: Math.round((c.minutosPerdidos / 60) * 10) / 10,
    m: remanejar.length }) + (lig.leis + lig.jur + lig.qs + lig.cit ? " " + t("vr_pronto_lig", lig) : "")
    + (painel.ids.length ? "\n\n" + t("vr_pronto_painel", { l: painel.campos.join(", ") }) : "")
    + "\n\n" + t("vr_pronto_desfazer", { n: VR_RECIBO_DIAS }));
}

/* =====================================================================
 * (19.102.0) DESFAZER A VIRADA — por inteiro
 *
 * A versão guardada antes da virada devolvia só o TEXTO do plano: o resumo que tinha ido para o tópico novo, as leis, as
 * questões, os julgados, os vínculos de citação, o vínculo de estudo e o carimbo do diário ficavam como a virada deixou.
 * Agora a virada grava um RECIBO (o que estava em cada lugar antes de mexer) e o "↶ Desfazer a virada", no ⋯ do topo,
 * devolve tudo — por 30 dias, um recibo por edital (a virada mais recente). Mudou o plano depois da virada? O desfazer
 * avisa que essas mudanças se perdem, antes de fazer.
 * ===================================================================== */
const VR_RECIBOS = "eac_virada_recibos";
const VR_RECIBO_DIAS = 30;
function vrRecibosLer() {
  try { const v = JSON.parse(localStorage.getItem(VR_RECIBOS) || "{}"); return v && typeof v === "object" ? v : {}; }
  catch (e) { return {}; }
}
function vrRecibosGravar(v) {
  try { localStorage.setItem(VR_RECIBOS, JSON.stringify(v || {})); return true; } catch (e) { return false; }
}
function vrReciboDe(editalId) {
  const r = vrRecibosLer()[String(editalId)];
  if (!r || !r.quando) return null;
  const dias = (Date.now() - new Date(r.quando).getTime()) / 86400000;
  return dias <= VR_RECIBO_DIAS ? r : null;
}
function vrReciboGuardar(r) {
  const tudo = vrRecibosLer();
  tudo[String(r.editalId)] = r;
  return vrRecibosGravar(tudo);
}
/* a data do recibo no fuso de quem estuda (o ISO é UTC: depois das 21h, no Brasil, já seria "amanhã") */
function vrDataCurta(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear();
}
function vrCopia(x) { return x === undefined || x === null ? null : JSON.parse(JSON.stringify(x)); }

/* (19.342.0) devolve ao lugar as leis, os julgados, as questões e os vínculos de citação que preMoverLigacoes levou */
function vrDevolverLigacoes(r) {
  try {
    if ((r.cit || []).length && typeof citVinculosLer === "function") {
      const lista = citVinculosLer();
      r.cit.forEach((c) => { const v = lista.find((x) => x.k === c.kNovo); if (v) { v.k = c.kAntigo; v.chave = c.chaveAntiga; } });
      citVinculosGravar(lista);
    }
  } catch (e) {}
  try { if ((r.qs || []).length && typeof qsDesfazerMover === "function") qsDesfazerMover(r.qs); } catch (e) {}
  try { (r.jur || []).slice().reverse().forEach((j) => jurGravar({ id: j.id, topicos: j.topicos || [], rotulos: j.rotulos || {} })); } catch (e) {}
  try { (r.leis || []).slice().reverse().forEach((l) => leiGuardar({ id: l.id, topicos: l.topicos || [] })); } catch (e) {}
}
/* o desfazer da virada, sem pergunta nem janela: o mesmo para o ⋯ do topo e para Para conferir. Devolve os registros do
 * diário que perderam o carimbo */
function vrDevolver(ed, r) {
  /* na ordem inversa da virada: primeiro as ligações, depois o material e o estudo, o diário e, por fim, o texto */
  vrDevolverLigacoes(r);
  try {
    (r.mat || []).slice().reverse().forEach((m) => {
      if (m.antesDe) matResumos[m.de] = m.antesDe; else delete matResumos[m.de];
      if (m.antesPara) matResumos[m.para] = m.antesPara; else delete matResumos[m.para];
    });
    if ((r.mat || []).length && typeof matSalvar === "function") matSalvar();
  } catch (e) {}
  try { (r.vk || []).forEach((v) => vkDesfazer(v.a, v.b)); } catch (e) {}
  let desc = 0;
  (edDiario || []).forEach((x) => {
    if (!x || x.faseVirada !== r.id) return;
    delete x.fase; delete x.faseEdital; delete x.faseAte; delete x.faseVirada; desc++;
  });
  if (desc) salvarDiario();
  if (ecAberto(ed)) $("editalTexto").value = r.textoAntes;
  else { ed.texto = r.textoAntes; ed.tocado = new Date().toISOString(); edSalvarLista(); }
  const tudo = vrRecibosLer();
  delete tudo[String(r.editalId)];
  vrRecibosGravar(tudo);
  reg("VIRADA", "desfeita: " + (ed.nome || ""), (r.mat || []).length + (r.vk || []).length + " remanejamentos e " + ((r.leis || []).length + (r.jur || []).length + (r.qs || []).length + (r.cit || []).length) + " ligações devolvidos · " + desc + " registros sem o carimbo");
  return desc;
}

async function vrDesfazer(confirmar) {
  const ed = edAberto();
  const r = ed ? vrReciboDe(ed.id) : null;
  if (!r) { await uiAlert(t("vr_desf_nada")); return false; }
  const mudou = $("editalTexto").value !== r.textoDepois;
  const n = (r.mat || []).length + (r.vk || []).length;
  const lig = (r.leis || []).length + (r.jur || []).length + (r.qs || []).length + (r.cit || []).length;
  const pergunta = t("vr_desf_conf", { d: vrDataCurta(r.quando), m: n, l: lig, c: (r.diario || 0) })
    + (mudou ? "\n\n" + t("vr_desf_mudou") : "");
  if (!(await (confirmar || uiConfirm)(pergunta))) return false;

  vrDevolver(ed, r);
  /* a diferença que foi ao painel e ainda espera perde o sentido: sai junto (as recusadas ficam no histórico) */
  try { if ((r.propostas || []).length) await estRecusar(r.propostas); } catch (e) {}
  edRender();
  if (typeof hubPintarAgenda === "function") hubPintarAgenda();
  if (typeof hubRender === "function") hubRender();
  vrAtualizarBotao();
  await uiAlert(t("vr_desf_pronto"));
  return true;
}

function vrIniciar() {
  if ($("btnVirada")) $("btnVirada").onclick = vrAbrir;
  if ($("btnVrPrompt")) $("btnVrPrompt").onclick = vrGerarPrompt;
  if ($("btnVrAplicar")) $("btnVrAplicar").onclick = vrAplicar;
  if ($("btnVrFechar")) $("btnVrFechar").onclick = () => $("dlgVirada").close();
  if ($("vrTexto")) $("vrTexto").addEventListener("input", vrRespostaMudou);
  if ($("btnVrConferir")) $("btnVrConferir").onclick = () => { if (!vrConferir()) uiAlert(t("vr_cole_antes")); };
  if ($("btnVrJaTenho")) $("btnVrJaTenho").onclick = () => { vrDizer(""); vrPasso(2); };
  if ($("btnVrVoltar")) $("btnVrVoltar").onclick = () => {
    vrDizer("");
    if (vrPassoAtual === 3 && $("vrAviso")) $("vrAviso").hidden = true;
    vrPasso(vrPassoAtual - 1);
  };
  if ($("btnVrArq1")) $("btnVrArq1").onclick = () => vrEscolherArquivo(1);
  if ($("btnVrArq2")) $("btnVrArq2").onclick = () => vrEscolherArquivo(2);
  if ($("vrArquivo")) $("vrArquivo").onchange = () => vrLerArquivo($("vrArquivo").files && $("vrArquivo").files[0], vrArqPasso);
  if ($("vrEdital")) $("vrEdital").addEventListener("input", vrEditalMudou);
  vrAtualizarBotao();
}
