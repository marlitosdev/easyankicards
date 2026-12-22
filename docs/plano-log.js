/* =====================================================================
 * RAIO-X DA RECOMENDAÇÃO
 *
 * A agenda diz O QUE estudar. Este painel diz POR QUÊ — e, principalmente,
 * mostra onde a explicação e o resultado não batem.
 *
 * Ele existe para uma finalidade específica: redesenhar a fórmula. Então
 * não é um resumo bonito do plano; é a máquina aberta, com os números
 * intermediários à vista e um confronto explícito entre o que o app diz
 * que está fazendo e o que ele de fato faz.
 *
 * O CONFRONTO QUE MOTIVOU ISTO. O app calcula a "fatia da prova" de cada
 * disciplina, exibe essa fatia no motivo de cada item, e depois monta a
 * semana num rodízio que pega UM tópico de cada disciplina por rodada.
 * Resultado: 40 questões contra 5 viram 50% e 50% do tempo. A fatia é
 * verdadeira, é exibida, e não move nada. Nenhuma tela mostrava isso
 * porque nenhuma tela punha os dois números lado a lado.
 *
 * Aqui eles ficam na mesma linha, com a diferença calculada.
 *
 * E MAIS: o que o app mede e não usa. Percentual de acerto em questões,
 * humor das sessões, minutos gastos — tudo isso existe, por tópico, e não
 * entra no cálculo. A coluna "não entra" é a lista de matéria-prima
 * disponível para a próxima versão do motor.
 * ===================================================================== */

/* ------------------------------------------------------------------
 * 1. A CONTA DE CADA ITEM
 * ------------------------------------------------------------------ */

/* Um item do plano, com a conta desmontada. Nada é recalculado: os
 * valores vêm do motor. Recalcular aqui criaria uma segunda
 * implementação da mesma regra, e um painel que explica uma conta
 * diferente da que roda é pior do que painel nenhum. */
function plItemConta(i) {
  return {
    ordem: i.ordemFila || null,
    rodada: i.rodada || null,
    disciplina: i.disciplina,
    topico: i.nome,
    pesoDisc: i.disciplinaPeso,
    pesoTop: i.peso,
    bruto: i.bruto,
    fator: i.fator == null ? 1 : i.fator,
    fatorOrigem: i.fatorOrigem || "",
    acertoPct: i.acertoTopico ? i.acertoTopico.pct : null,
    brutoOrdem: i.brutoOrdem == null ? i.bruto : i.brutoOrdem,
    prioridade: i.prioridade,
    faixa: i.faixa,
    minutos: i.minutos,
    semana: i.semana === undefined ? null : i.semana,
    estado: i.estado || "",
    ehRevisao: !!i.ehRevisao,
    andamento: !!i.andamento,
    fatiaDisc: i.fatiaDisc == null ? null : i.fatiaDisc,
    fase2: !!i.fase2,
  };
}

/* ------------------------------------------------------------------
 * 2. FATIA DA PROVA × FATIA DO TEMPO
 *
 * As duas medidas que deveriam andar juntas. A primeira é quanto a
 * disciplina vale na prova; a segunda é quanto do seu tempo ela recebe.
 * A diferença entre elas é o erro de alocação, em pontos percentuais.
 * ------------------------------------------------------------------ */
function plPorDisciplina(plano, r) {
  if (!plano) return [];
  const linhas = {};
  const pega = (nome) => {
    if (!linhas[nome]) {
      linhas[nome] = { disciplina: nome, fatiaProva: null, abs: null,
                       pesoDisc: null, topicos: 0, pendentes: 0,
                       minutos: 0, minutosSemana1: 0, naFila: 0, fora: 0 };
    }
    return linhas[nome];
  };
  /* tópico com ramos = vários itens: conta o TÓPICO uma vez; pendente se algum ramo falta */
  const contados = new Set(), pendentesDe = new Set();
  (plano.itens || []).forEach((i) => {
    const L = pega(i.disciplina);
    L.fatiaProva = i.fatiaDisc == null ? L.fatiaProva : i.fatiaDisc;
    L.pesoDisc = i.disciplinaPeso;
    const k = i.disciplina + "|" + (i.topicoChave || i.chave);
    if (!contados.has(k)) { contados.add(k); L.topicos++; }
    if (!i.feito && !pendentesDe.has(k)) { pendentesDe.add(k); L.pendentes++; }
  });
  ((r && r.disciplinas) || []).forEach((d) => {
    if (linhas[d.nome]) {
      linhas[d.nome].abs = d.abs || null;
      linhas[d.nome].unidade = d.unidade || "";
    }
  });
  (plano.fila || []).forEach((i) => {
    const L = pega(i.disciplina);
    L.minutos += i.minutos; L.naFila++;
    if (i.semana === 1) L.minutosSemana1 += i.minutos;
  });
  (plano.fora || []).forEach((i) => { pega(i.disciplina).fora++; });

  const lista = Object.keys(linhas).map((k) => linhas[k]);
  const totMin = lista.reduce((a, x) => a + x.minutos, 0) || 1;
  const totS1 = lista.reduce((a, x) => a + x.minutosSemana1, 0) || 1;
  lista.forEach((x) => {
    x.fatiaTempo = Math.round((x.minutos / totMin) * 100);
    x.fatiaSemana1 = Math.round((x.minutosSemana1 / totS1) * 100);
    /* O NÚMERO DO PAINEL. Positivo = a disciplina recebe mais tempo do
     * que vale na prova; negativo = recebe menos. Zero é o alvo. */
    x.desvio = x.fatiaProva == null ? null : x.fatiaTempo - x.fatiaProva;
  });
  lista.sort((a, b) => (b.fatiaProva || 0) - (a.fatiaProva || 0)
    || b.fatiaTempo - a.fatiaTempo);
  return lista;
}

/* ------------------------------------------------------------------
 * 3. SINAIS QUE O APP MEDE E O PLANO IGNORA
 *
 * Por disciplina: acertos em questões (do banco de questões e do
 * diário), sessões registradas, minutos, e como você avaliou o
 * rendimento. Tudo isto já está gravado. NADA disto entra na
 * prioridade — e é exatamente por isso que a coluna existe.
 * ------------------------------------------------------------------ */
function plSinais(plano, diario, banco) {
  const porDisc = {};
  const pega = (d) => {
    if (!porDisc[d]) {
      porDisc[d] = { disciplina: d, qFeitas: 0, qCertas: 0, sessoes: 0,
                     minutos: 0, humorRuim: 0, humorBom: 0, pctDiario: [] };
    }
    return porDisc[d];
  };
  (plano && plano.itens || []).forEach((i) => pega(i.disciplina));

  /* do diário: o que você anotou ao registrar o estudo */
  (diario || []).forEach((x) => {
    if (!x || !x.disc || x.a === "pendente") return;
    if (!porDisc[x.disc]) return;          /* disciplina de outro edital */
    const L = porDisc[x.disc];
    L.sessoes++;
    L.minutos += Number(x.m) || 0;
    if (x.hu === "ruim") L.humorRuim++;
    if (x.hu === "boa") L.humorBom++;
    if (x.q && x.q.feitas) { L.qFeitas += x.q.feitas; L.qCertas += x.q.certas || 0; }
    else if (x.q && x.q.pct != null) L.pctDiario.push(x.q.pct);
  });

  /* do banco de questões: tentativa a tentativa */
  (banco || []).forEach((q) => {
    const d = q.disciplina || "";
    if (!porDisc[d]) return;
    (q.tentativas || []).forEach((tt) => {
      porDisc[d].qFeitas++;
      porDisc[d].qCertas += (typeof qsValorAcerto === "function" ? qsValorAcerto(tt) : (tt && tt.acertou ? 1 : 0));
    });
  });

  return Object.keys(porDisc).map((k) => {
    const L = porDisc[k];
    /* PERCENTUAL SÓ COM CONTAGEM. Misturar "85%" anotado à mão com
     * "17 de 20" contado exigiria pesar os dois, e o primeiro não tem
     * peso — não se sabe de quantas questões ele fala. Os dois ficam
     * lado a lado, cada um dizendo de onde veio. */
    L.pct = L.qFeitas ? Math.round((L.qCertas / L.qFeitas) * 100) : null;
    L.pctAnotado = L.pctDiario.length
      ? Math.round(L.pctDiario.reduce((a, b) => a + b, 0) / L.pctDiario.length)
      : null;
    delete L.pctDiario;
    return L;
  }).sort((a, b) => {
    /* pior desempenho primeiro: é a ordem de quem procura dificuldade */
    if (a.pct == null && b.pct == null) return 0;
    if (a.pct == null) return 1;
    if (b.pct == null) return -1;
    return a.pct - b.pct;
  });
}

/* ------------------------------------------------------------------
 * 4. INSTANTÂNEOS — o histórico das recomendações
 *
 * Um por dia, por edital. Guardar a cada montagem encheria o
 * armazenamento com dezenas de cópias idênticas de um mesmo dia (o
 * plano se remonta a cada render), e a série ficaria ilegível.
 * ------------------------------------------------------------------ */
/* qual edital o painel esta olhando — o relatorio precisa saber de
 * qual serie falar, e ele e chamado de fora da tela nos testes */
let plSnapEdAtual = "";

const PL_SNAP_CHAVE = "eac_plano_snaps";
const PL_SNAP_MAX = 120;
let plSnaps = null;

function plSnapsLer() {
  if (plSnaps) return plSnaps;
  try { plSnaps = JSON.parse(localStorage.getItem(PL_SNAP_CHAVE) || "[]"); }
  catch (e) { plSnaps = []; }
  if (!Array.isArray(plSnaps)) plSnaps = [];
  return plSnaps;
}

function plSnapsSalvar() {
  const txt = JSON.stringify(plSnaps || []);
  if (typeof guardar === "function") guardar(PL_SNAP_CHAVE, txt);
  else { try { localStorage.setItem(PL_SNAP_CHAVE, txt); } catch (e) {} }
}

function plHojeISO() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0")
    + "-" + String(d.getDate()).padStart(2, "0");
}

/* O QUE ENTRA NO INSTANTÂNEO: a semana 1 (o que foi recomendado hoje) e
 * os números de contexto. Guardar o plano inteiro seria multiplicar 231
 * tópicos por 120 dias por edital — e a pergunta que o histórico responde
 * é "o que estava na agenda naquele dia", não "qual era a prioridade do
 * item 173". */
function plSnapDe(plano, cfg, editalId) {
  if (!plano) return null;
  const semana1 = (plano.fila || []).filter((i) => i.semana === 1);
  return {
    d: plHojeISO(),
    ed: editalId || "",
    cc: (cfg && cfg.concurso) || "",
    prazo: plano.prazo || "",
    fase: plano.fase ? plano.fase.n : 1,
    semanas: plano.semanas,
    porSemana: plano.porSemana,
    total: plano.total,
    feitos: plano.feitos,
    fora: (plano.fora || []).length,
    exata: !!plano.fatiaExata,
    itens: semana1.map((i) => ({
      c: i.chave, n: i.nome, disc: i.disciplina,
      b: i.bruto, p: i.prioridade, m: i.minutos,
      r: i.ehRevisao ? 1 : 0,
    })),
  };
}

/* Grava, no máximo um por dia e por edital. Devolve true se gravou. */
function plSnapGravar(plano, cfg, editalId) {
  const s = plSnapDe(plano, cfg, editalId);
  if (!s || !s.itens.length) return false;
  const lista = plSnapsLer();
  const iguais = lista.filter((x) => x.d === s.d && String(x.ed) === String(s.ed));
  if (iguais.length) {
    /* MESMO DIA: substitui. O último estado do dia é o que vale — quem
     * registrou estudo às 15h quer ver a agenda das 15h, não a das 8h. */
    const idx = lista.indexOf(iguais[iguais.length - 1]);
    lista[idx] = s;
  } else {
    lista.push(s);
  }
  lista.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  while (lista.length > PL_SNAP_MAX) lista.shift();
  plSnaps = lista;
  plSnapsSalvar();
  return true;
}

/* O QUE MUDOU ENTRE DOIS DIAS. Não é diferença de texto: é quem entrou
 * na semana, quem saiu, e quem continua lá — que é a pergunta de quem
 * desconfia que a agenda não está andando. */
function plSnapDiferenca(a, b) {
  const chaves = (s) => (s && s.itens || []).map((x) => x.c);
  const A = chaves(a), B = chaves(b);
  const nomeDe = {};
  ((a && a.itens) || []).concat((b && b.itens) || [])
    .forEach((x) => { nomeDe[x.c] = x.disc + " › " + x.n; });
  return {
    entraram: B.filter((k) => A.indexOf(k) < 0).map((k) => nomeDe[k]),
    sairam: A.filter((k) => B.indexOf(k) < 0).map((k) => nomeDe[k]),
    ficaram: B.filter((k) => A.indexOf(k) >= 0).map((k) => nomeDe[k]),
  };
}

function plSnapsDoEdital(editalId) {
  return plSnapsLer().filter((x) => !editalId || String(x.ed) === String(editalId));
}

/* ------------------------------------------------------------------
 * 5. O RELATÓRIO EM TEXTO
 *
 * Para colar numa conversa com uma IA, que é o uso declarado: melhorar a
 * fórmula. Por isso é texto puro, com os números crus, e não uma tabela
 * desenhada — desenho não sobrevive a copiar e colar.
 * ------------------------------------------------------------------ */
/* (19.71.0) O RELATÓRIO VIROU UM DIAGNÓSTICO. Além do plano (prova × tempo, semana 1, sinais), ele leva o que o app
 * aprendeu a medir depois: a pontuação (exata, híbrida ou estimada, com a discursiva), os RISCOS DE CORTE (blocos e
 * discursiva), os BURACOS, o TEMPO REAL, o que está DEIXADO DE LADO, as revisões vencidas, os materiais e o que falta
 * cadastrar — e começa com o pedido à IA, para colar e receber um diagnóstico. */
function plRelatorioDiagnostico(plano, r, editalId) {
  const L = [];
  const pct = (x) => (x == null ? "?" : x + "%");
  const pan = typeof panoramaDisciplinas === "function" ? panoramaDisciplinas(plano) : [];

  L.push("== PONTUACAO ==");
  const h = plano.fatiaHibrida;
  L.push("fatia: " + (plano.fatiaSuposta ? "SUPOSICAO: os pesos da objetiva repartidos entre as disciplinas que caem na 2a fase (o edital nao diz quanto cada uma vale na discursiva)" : plano.fatiaExata ? "EXATA (numero do edital em todas)" : h ? "HIBRIDA (" + h.numeradas + " de " + h.total + " pontos do edital; o resto, " + Math.round(h.resto) + " pontos, ESTIMADO entre: " + h.estimadas.join(", ") + ")" : "ESTIMADA (peso 1-5)"));
  L.push("disciplina | numero do edital | peso 1-5 | vale%");
  const foraF = plano.fase && plano.fase.so2 ? ((r && r.disciplinas) || []).filter((d) => !d.inativa && !pan.some((x) => x.nome === d.nome)) : [];
  ((r && r.disciplinas) || []).filter((d) => !d.inativa && foraF.indexOf(d) < 0).forEach((d) => {
    const pd = pan.find((x) => x.nome === d.nome) || {};
    L.push([d.nome, d.abs > 0 ? d.abs + (d.unidade === "p" ? " pontos" : " questoes") : "-", d.peso, pct(pd.fatia)].join(" | "));
  });
  if (foraF.length) L.push("fora da 2a fase (so da objetiva, que ja passou): " + foraF.map((d) => d.nome).join(", "));
  const dc = plano.discursivaCfg;
  if (dc && dc.pontos > 0) {
    L.push("discursiva: " + dc.pontos + " pontos" + (dc.objetiva ? " (objetiva " + dc.objetiva + ")" : "")
      + (plano.discursiva ? " = " + plano.discursiva.s + "% da nota final" : "")
      + " | cai em: " + (dc.disciplinas || []).join(", ")
      + (dc.minimo ? " | minimo " + (dc.minimo.tipo === "pct" ? dc.minimo.valor + "%" : dc.minimo.valor) : "")
      + (dc.linhas && dc.linhas.max ? " | linhas " + edLinhasTxt(dc.linhas, true) : "")
      + (dc.corrigida ? " | corrigida so para os " + dc.corrigida + " primeiros da objetiva" : ""));
  } else L.push("discursiva: nao cadastrada");
  L.push("");

  L.push("== RISCOS DE CORTE (eliminacao) ==");
  const blocos = (plano.blocos || []).filter((b) => b.minPct !== null && b.minPct !== undefined);
  if (!blocos.length) L.push(plano.fase && plano.fase.so2 ? "os cortes por bloco eram da objetiva, que ja passou" : "nenhum bloco com nota minima cadastrada");
  blocos.forEach((b) => {
    L.push("bloco " + b.nome + " | corte " + b.minPct + "% | cobertura " + b.pct + "% (" + b.feitos + "/" + b.topicos + " topicos)"
      + " | acerto " + (b.acerto == null ? "sem amostra" : b.acerto + "% em " + b.acertoAmostra + "q (meta " + b.metaAcerto + "%)")
      + " | vale " + b.fatia + "% da prova | " + (b.abaixo ? "ABAIXO DO CORTE" : b.apertado ? "APERTADO" : "ok"));
    (b.linhas || []).forEach((x) => L.push("   - " + x.nome + ": cobertura " + x.cobertura + "% | acerto " + (x.acerto == null ? "-" : x.acerto + "% (" + x.acertoAmostra + "q)") + (x.acertoAnotado != null ? " | anotado " + x.acertoAnotado + "%" : "")));
  });
  let rd = null;
  try { rd = typeof edRiscoDiscursiva === "function" ? edRiscoDiscursiva(plano, editalId) : null; } catch (e) { rd = null; }
  if (rd) L.push("discursiva | corte " + (rd.minPct == null ? "-" : rd.minPct + "%") + " | cobertura das disciplinas dela " + rd.cobertura + "%"
    + " | treino de escrita: " + rd.treinos + " das ultimas 4 semanas" + (rd.corrigida ? " | so os " + rd.corrigida + " primeiros sao corrigidos" : "")
    + " | " + (rd.abaixo ? "ABAIXO DO CORTE" : rd.apertado ? "APERTADO" : rd.minPct == null ? "sem minimo" : "ok"));
  /* (19.74.0) as redações escritas: é o único sinal de DESEMPENHO na discursiva */
  try {
    const dcR = plano.discursivaCfg;
    if (dcR && typeof dsRedacoesResumo === "function") {
      const rr = dsRedacoesResumo(editalId, dcR);
      L.push("redacoes escritas: " + rr.n + (rr.n ? " | media das ultimas 5: " + (rr.media5 == null ? "-" : rr.media5 + "%") + " | tendencia: " + (rr.tendencia || "-")
        + " | abaixo do minimo: " + rr.abaixo + " | fora do tamanho: " + rr.fora + (rr.ultima ? " | ultima: " + rr.ultima.d + " (" + rr.ultima.tema + ")" : "") : ""));
      /* (19.75.0) a estratégia e as propostas guardadas */
      if (typeof dsEstrategia === "function") {
        let dias = null;
        try { const ed = (typeof editais !== "undefined" ? editais : []).find((x) => x.id === editalId); if (ed) dias = dsDiasProva(ed).dias; } catch (e2) {}
        const es = dsEstrategia(dias, rr, dcR);
        const pr = dsPropostas(editalId);
        L.push("estrategia da discursiva: fase " + es.fase + " | meta " + es.meta + " redacao(oes)/semana | feitas esta semana: " + dsFeitasSemana(editalId)
          + " | propostas guardadas: " + pr.length + " (" + pr.filter((x) => !x.escrita).length + " por escrever)");
      }
    }
  } catch (e) {}
  L.push("");

  L.push("== BURACOS (o que falta estudar, pelo peso na prova) ==");
  L.push("disciplina | feito% | vale% | falta% | estudar-primeiro parados | intocados/total");
  pan.forEach((d) => L.push([d.nome, pct(d.pesoFeito), pct(d.fatia), pct(d.lacuna), d.altaIntocada, d.intocados + "/" + d.total].join(" | ")));
  L.push("");

  L.push("== TEMPO REAL (registrado no diario) ==");
  try {
    const rr = typeof hubRitmoReal === "function" ? hubRitmoReal() : null;
    if (rr && rr.semanas) {
      L.push("media das ultimas " + rr.semanas + " semanas fechadas (com as zeradas): " + rr.min + " min/semana | ultimas 2: " + rr.ult2 + " | tendencia: " + rr.tendencia
        + " | planejado: " + plano.porSemana + " min/semana (" + Math.round((rr.ref || rr.min) / (plano.porSemana || 1) * 100) + "% cumprido)");
      L.push("semanas: " + rr.lista.map((w) => (w.ini || w.semana || "") + "=" + w.min + "min").join(" | "));
    } else L.push("sem registro suficiente no diario");
  } catch (e) { L.push("sem registro suficiente no diario"); }
  L.push("");

  /* (19.78.0) o padrão semanal (o mapa de calor em texto): semana a semana, com a meta da época, os dias com estudo e as
   * disciplinas; os totais por dia da semana e a leitura. É o que mostra se o problema é tempo, constância ou foco. */
  try {
    const diarioT = (typeof edDiario !== "undefined" && edDiario) || [];
    if (diarioT.length && typeof edMapaDeCalor === "function") {
      const diasE = typeof hubPref === "function" ? hubPref("dias", 5) : 5;
      const Mt = typeof mpMapaDoDiario === "function" ? mpMapaDoDiario(8, null, plano.porSemana, diasE)
        : edMapaDeCalor(plHojeISO(), diasE, diarioT, { metaMin: plano.porSemana, semanas: 8 });
      L.push("== PADRAO SEMANAL (ultimas 8 semanas, da mais recente) ==");
      L.push("semana (segunda) | estudado | meta da epoca | % | dias com estudo | disciplinas (min)");
      Mt.semanas.forEach((s) => {
        const pd = {};
        s.dias.forEach((d) => Object.keys(d.porDisc || {}).forEach((k) => { pd[k] = (pd[k] || 0) + d.porDisc[k]; }));
        const dd = Object.keys(pd).sort((a, b) => pd[b] - pd[a]).map((k) => k + " " + pd[k]).join(", ");
        L.push([s.ini, s.totalMin + " min", s.metaMin ? s.metaMin + " min" + (s.metaAprox ? " (aprox.)" : "") : "-", s.pct == null ? "-" : s.pct + "%",
          s.dias.filter((d) => d.feitoMin > 0).length, dd || "-"].join(" | "));
      });
      const Lt = edMapaLeitura(Mt);
      L.push("por dia da semana (soma): " + Object.keys(Lt.porDow).map((k) => k + "=" + Lt.porDow[k] + "min").join(" | "));
      L.push("leitura: media " + Lt.media + " min/semana nas " + Lt.semanasN + " ultimas fechadas | " + Lt.diasMedia + " dias com estudo/semana"
        + (Lt.tendencia ? " | tendencia " + Lt.tendencia : "") + (Lt.forte ? " | dia mais forte " + Lt.forte.cod + ", mais fraco " + Lt.fraco.cod : "")
        + (Lt.zerado ? " | " + Lt.zerado.cod + " sem estudo em " + Lt.zerado.n + " de " + Lt.zerado.t + " semanas" : "")
        + (Lt.meta ? " | meta batida em " + Lt.meta.n + " de " + Lt.meta.t + " semanas" : ""));
      L.push("");
    }
  } catch (e) {}

  L.push("== DEIXADO DE LADO ==");
  const semSemana = pan.filter((d) => d.intocados && !d.itens.some((i) => !i.feito && i.semana === 1)).map((d) => d.nome);
  L.push("disciplinas com topicos pendentes e NADA na agenda desta semana: " + (semSemana.join(", ") || "nenhuma"));
  const foraPorDisc = {};
  (plano.fora || []).forEach((i) => { foraPorDisc[i.disciplina] = (foraPorDisc[i.disciplina] || 0) + 1; });
  L.push("topicos que nao cabem ate a prova: " + ((plano.fora || []).length ? Object.keys(foraPorDisc).map((k) => k + " " + foraPorDisc[k]).join(", ") : "nenhum"));
  try {
    const disp = typeof faDispensados === "function" ? faDispensados() : [];
    const adi = typeof faAdiados === "function" ? faAdiados() : [];
    const doEdital = (x) => (plano.itens || []).some((i) => (i.topicoChave || i.chave) === x.chave);
    const ds = disp.filter(doEdital), ad = adi.filter(doEdital);
    L.push("tirados da agenda por voce: " + ds.length + " dispensado(s), " + ad.length + " adiado(s)"
      + (ds.length + ad.length ? " — " + ds.concat(ad).slice(0, 12).map((x) => x.chave.replace("›", " > ") + " (" + (x.motivo || x.tipo) + (x.ate ? " ate " + x.ate : "") + ")").join("; ") : ""));
  } catch (e) {}
  const pulados = [];
  (plano.itens || []).forEach((i) => (i.ramos || []).forEach((rm) => { if (rm.pulado) pulados.push(i.disciplina + " > " + i.nome + " > " + rm.nome); }));
  L.push("ramos pulados: " + (pulados.length ? pulados.length + " — " + pulados.slice(0, 10).join("; ") : "nenhum"));
  const altos = (plano.itens || []).filter((i) => !i.feito && i.faixa === "alta" && i.semana !== 1);
  L.push("topicos de prioridade alta intocados e fora desta semana: " + altos.length + (altos.length ? " — " + altos.slice(0, 10).map((i) => i.disciplina + " > " + i.nome).join("; ") : ""));
  L.push("");

  L.push("== REVISOES ==");
  const venc = {};
  (plano.itens || []).forEach((i) => { if (i.feito && i.venceu) venc[i.disciplina] = (venc[i.disciplina] || 0) + 1; });
  L.push("revisoes vencidas: " + (Object.keys(venc).length ? Object.keys(venc).map((k) => k + " " + venc[k]).join(", ") : "nenhuma"));
  L.push("");

  L.push("== MATERIAIS POR DISCIPLINA ==");
  L.push("disciplina | resumo | cartoes | questoes | lei | julgados");
  pan.forEach((d) => {
    const ms = d.itens.map((i) => (typeof dscMaterialDoTopico === "function" ? dscMaterialDoTopico(i) : { chave: "", tipos: [] }));
    const n = (tp) => ms.filter((x) => x.tipos.indexOf(tp) >= 0).length;
    const cart = ms.reduce((a, x) => a + (typeof matContarCartoes === "function" && x.chave ? matContarCartoes(x.chave) : 0), 0);
    const qs = ms.reduce((a, x) => a + (typeof qsContarDoTopico === "function" && x.chave ? qsContarDoTopico(x.chave) : 0), 0);
    L.push([d.nome, n("resumo") + "/" + d.total + " topicos", cart, qs, n("lei"), n("juris")].join(" | "));
  });
  L.push("");

  L.push("== O QUE AINDA E ESTIMATIVA (falta cadastrar) ==");
  try {
    const pend = typeof edConfPendencias === "function" ? edConfPendencias(r, plano, editalId) : [];
    const nomes = { corte: "pontos de corte", pesos: "numero de questoes/pontos de cada disciplina", discursiva: "discursiva" };
    L.push(pend.length ? pend.map((x) => nomes[x] || x).join(", ") : "nada — pontuacao, cortes e discursiva cadastrados");
  } catch (e) { L.push("?"); }
  L.push("");
  return L;
}

function plRelatorio(plano, r, diario, banco, cfg) {
  if (!plano) return "";
  const L = [];
  const pct = (x) => (x == null ? "?" : x + "%");
  /* (19.71.0) o pedido à IA no topo: o relatório é para colar numa conversa e receber um diagnóstico */
  L.push("PEDIDO: Voce e um orientador de estudos para concursos. Com os dados abaixo (gerados pelo meu app de estudos), diagnostique como estou estudando e planejando:");
  L.push("1) o que estou deixando de lado; 2) os riscos de eliminacao (cortes por bloco e discursiva); 3) se o meu tempo vai para o que mais vale na prova; 4) o que mudar nas proximas 2 semanas, de forma concreta.");
  L.push("Trate como SUPOSICAO o que estiver marcado como ESTIMADO ou em \"O QUE AINDA E ESTIMATIVA\". Nao invente numeros que nao estao aqui.");
  L.push("");
  L.push("RAIO-X DA RECOMENDACAO — " + plHojeISO());
  L.push("concurso: " + ((cfg && cfg.concurso) || "?")
    + " | prova: " + (plano.prazo || "?")
    + " | fase: " + (plano.fase ? plano.fase.n : 1));
  L.push("orcamento: " + plano.porSemana + " min/semana x "
    + plano.semanas + " semanas = " + (plano.orcamento || 0) + " min");
  /* (19.47.0) tópico com ramos só conta como estudado com TODOS os ramos: os começados aparecem à parte */
  const parciais = (plano.itens || []).filter((i) => !i.feito && i.ramos && i.ramos.length && (i.ramosFeitos || 0) > 0).length;
  L.push("topicos: " + plano.total + " | estudados: " + plano.feitos
    + (parciais ? " | com ramos comecados: " + parciais : "")
    + " | nao cabem: " + (plano.fora || []).length);
  /* (19.51.0) a decisão sobre o ritmo (meta própria, ritmo real, ou "manter" o edital) explica as horas acima */
  try { const dr = typeof hubRitmoDecisaoTexto === "function" ? hubRitmoDecisaoTexto() : ""; if (dr) L.push("ritmo: " + dr); } catch (e) {}
  L.push("fatia da prova: " + (plano.fatiaSuposta ? "SUPOSICAO (pesos da objetiva entre as disciplinas da 2a fase)" : plano.fatiaExata
    ? "EXATA (numeros do edital)" : plano.fatiaHibrida ? "HIBRIDA (parte do edital, parte estimada)" : "ESTIMADA (peso 1-5)"));
  L.push("");
  try { plRelatorioDiagnostico(plano, r, plSnapEdAtual).forEach((x) => L.push(x)); } catch (e) { L.push("(diagnostico indisponivel: " + (e && e.message) + ")"); L.push(""); }

  L.push("== POR DISCIPLINA ==");
  L.push("disciplina | prova% | tempo% | desvio | pesoD | topicos | min");
  plPorDisciplina(plano, r).forEach((d) => {
    L.push([d.disciplina, pct(d.fatiaProva), pct(d.fatiaTempo),
            (d.desvio == null ? "?" : (d.desvio > 0 ? "+" : "") + d.desvio + "pp"),
            d.pesoDisc, d.topicos, d.minutos].join(" | "));
  });
  L.push("");

  if (plano.equilibrio && plano.recente) {
    L.push("== EQUILIBRIO PROVA x TEMPO (" + plano.recente.dias + " dias, " + plano.recente.total + " min) — "
      + (plano.recente.total >= ED_RECENTE_MIN ? "ORDENA O RODIZIO" : "amostra pequena, rodizio pela fatia") + " ==");
    L.push("disciplina | prova% | tempo% | desvio | min" + (plano.recente.hoje ? " | (hoje: " + plano.recente.hoje + ")" : ""));
    plano.equilibrio.forEach((x) => L.push([x.disciplina, x.prova + "%", x.tempo + "%", (x.desvio > 0 ? "+" : "") + x.desvio + "pp", x.min].join(" | ")));
    L.push("");
  }
  if (plano.modos) {
    L.push("== MODO DE ESTUDO (sugerido pela data: " + (plano.modoSugerido || "?") + (plano.semBase ? "; menos de " + ED_BASE_MIN + "% do peso estudado: primeira passada, nao revisao" : "") + ") ==");
    Object.keys(plano.modos).forEach((d) => L.push(d + " | " + plano.modos[d].modo + (plano.modos[d].auto ? " (automatico)" : " (escolhido)")));
    L.push("");
  }
  L.push("== SEMANA 1, NA ORDEM ==");
  L.push("# | rodada | disciplina | topico | pesoD x pesoT = bruto"
    + " | prio | faixa | min");
  (plano.fila || []).filter((i) => i.semana === 1).forEach((i) => {
    const c = plItemConta(i);
    L.push([c.ordem, "r" + c.rodada, c.disciplina, c.topico,
            c.pesoDisc + "x" + c.pesoTop + "=" + c.bruto,
            c.prioridade, c.faixa, c.minutos + "min"
            + (c.ehRevisao ? " (revisao)" : "") + (c.andamento ? " (em andamento)" : "")
            + (i.modoRitmo ? " [" + i.modoRitmo + "]" : "")].join(" | "));
  });
  L.push("");

  L.push("== SINAIS MEDIDOS QUE NAO ENTRAM NO CALCULO ==");
  L.push("disciplina | acerto | anotado | sessoes | min | rendeu mal/bem");
  plSinais(plano, diario, banco).forEach((s) => {
    L.push([s.disciplina,
            (s.pct == null ? "-" : s.pct + "% (" + s.qCertas + "/" + s.qFeitas + ")"),
            (s.pctAnotado == null ? "-" : s.pctAnotado + "%"),
            s.sessoes, s.minutos,
            s.humorRuim + "/" + s.humorBom].join(" | "));
  });

  const snaps = plSnapsDoEdital(plSnapEdAtual);
  if (snaps.length > 1) {
    L.push("");
    L.push("== HISTORICO ==");
    L.push("dias com registro: " + snaps.length
      + " (de " + snaps[0].d + " a " + snaps[snaps.length - 1].d + ")");
    const dif = plSnapDiferenca(snaps[snaps.length - 2], snaps[snaps.length - 1]);
    L.push("desde o anterior: entraram " + dif.entraram.length
      + ", sairam " + dif.sairam.length + ", ficaram " + dif.ficaram.length);
  }
  return L.join("\n");
}

/* ------------------------------------------------------------------
 * 6. ARMAZENAMENTO — o que pode sair, e o que jamais
 *
 * Tudo isto mora no navegador, num espaço de poucos megabytes, e quando
 * ele acaba a gravação falha. O rascunho já sabe disso: rsGravarTudo
 * avisa "sem espaço" em vez de fingir que salvou. Mas avisar no momento
 * do estouro é tarde — a essa altura você está no meio de uma questão.
 *
 * A pergunta certa não é "o que é grande", é O QUE PODE SER PERDIDO.
 * Três classes, e a diferença entre elas é o que autoriza um botão:
 *
 *  · DIAGNÓSTICO — os logs de geração, de material, de lei. Existem para
 *    explicar o que aconteceu numa importação de ontem. Apagar não perde
 *    nada que o app precise: nenhuma conta os lê.
 *
 *  · RASTRO DE TRABALHO — rascunhos de questões, sessão interrompida,
 *    instantâneos do plano. São seus, mas são de uso momentâneo: um
 *    rascunho de uma questão respondida há quatro meses é um desenho que
 *    ninguém vai reabrir, ocupando o lugar do desenho de amanhã.
 *
 *  · TESTEMUNHO — o diário, o progresso, os editais, os resumos, os
 *    cartões, as questões e as tentativas. Isto NÃO tem botão. O diário
 *    é a única prova do que você estudou e de quanto rendeu; as
 *    tentativas são o sinal de dificuldade que a próxima versão do motor
 *    vai usar. Apagá-los para ganhar espaço seria vender exatamente a
 *    matéria-prima que este painel existe para mostrar.
 *
 * O botão nunca apaga antes de dizer quanto libera e o que leva junto.
 * ------------------------------------------------------------------ */

/* rótulo, classe e a chave de tradução de cada gaveta conhecida */
const PL_GAVETAS = [
  { k: "eac_rascunhos", classe: "rastro", i18n: "plog_g_rascunhos" },
  { k: "eac_ger_log", classe: "diag", i18n: "plog_g_gerlog" },
  { k: "eac_mat_log", classe: "diag", i18n: "plog_g_matlog" },
  { k: "eac_lei_log", classe: "diag", i18n: "plog_g_leilog" },
  { k: "eac_plano_snaps", classe: "rastro", i18n: "plog_g_snaps" },
  { k: "eac_qs_sessao", classe: "rastro", i18n: "plog_g_sessao" },
  { k: "eac_qs_hist", classe: "rastro", i18n: "plog_g_qshist" },
  { k: "eac_recortes", classe: "rastro", i18n: "plog_g_recortes" },
  { k: "eac_hist", classe: "rastro", i18n: "plog_g_hist" },
  { k: "eac_questoes", classe: "testemunho", i18n: "plog_g_questoes" },
  { k: "eac_resumos", classe: "testemunho", i18n: "plog_g_resumos" },
  { k: "eac_edital_diario", classe: "testemunho", i18n: "plog_g_diario" },
  { k: "eac_edital_progresso", classe: "testemunho", i18n: "plog_g_progresso" },
  { k: "eac_editais", classe: "testemunho", i18n: "plog_g_editais" },
  { k: "eac_leis", classe: "testemunho", i18n: "plog_g_leis" },
  { k: "eac_decisoes", classe: "testemunho", i18n: "plog_g_decisoes" },
  { k: "eac_juris", classe: "testemunho", i18n: "plog_g_juris" },
  { k: "eac_cit_vinculos", classe: "testemunho", i18n: "plog_g_citvinc" },
  { k: "eac_vinculos", classe: "testemunho", i18n: "plog_g_vinculos" },
  { k: "eac_deck", classe: "testemunho", i18n: "plog_g_deck" },
];

function plBytes(k) {
  let v = null;
  try { v = localStorage.getItem(k); } catch (e) { v = null; }
  if (v == null) return 0;
  /* UTF-16: o navegador conta dois bytes por caractere na cota. Medir em
   * comprimento de string subestimaria pela metade — e a conversa toda
   * aqui é sobre chegar ou não no limite. */
  return (String(k).length + String(v).length) * 2;
}

function plTamanho(n) {
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + " kB";
  return (n / (1024 * 1024)).toFixed(2) + " MB";
}

/* Todas as gavetas, medidas, maiores primeiro. As desconhecidas entram
 * como "outros" — uma chave nova não pode sumir do inventário só porque
 * a lista acima não foi atualizada. */
/* "eac_leis" (17.38.0) pode já ter migrado para o IndexedDB — plBytes(k) mede o
 * localStorage e mostraria 0 (a linha some do inventário, parecendo que as leis
 * sumiram). leisLerTudo() lê de onde quer que estejam de verdade (cache em
 * memória ou localStorage) — mede por aí, do mesmo jeito que plBytes mede as
 * outras (UTF-16, dois bytes por caractere). */
function plBytesLeis() {
  if (typeof leisLerTudo !== "function") return plBytes("eac_leis");
  try { return JSON.stringify(leisLerTudo()).length * 2; } catch (e) { return plBytes("eac_leis"); }
}

/* mesma história para "eac_decisoes" (17.39.0, Fase B) */
function plBytesDecisoes() {
  if (typeof decLer !== "function") return plBytes("eac_decisoes");
  try { return JSON.stringify(decLer()).length * 2; } catch (e) { return plBytes("eac_decisoes"); }
}

/* e para "eac_juris" (18.44.0, JM6) */
function plBytesJuris() {
  if (typeof jurLerTudo !== "function") return plBytes("eac_juris");
  try { return JSON.stringify(jurLerTudo()).length * 2; } catch (e) { return plBytes("eac_juris"); }
}

function plArmazenamento() {
  const vistas = {};
  const linhas = PL_GAVETAS.map((g) => {
    vistas[g.k] = 1;
    return { chave: g.k, classe: g.classe, i18n: g.i18n,
              bytes: g.k === "eac_leis" ? plBytesLeis()
                : g.k === "eac_decisoes" ? plBytesDecisoes() : g.k === "eac_juris" ? plBytesJuris() : plBytes(g.k) };
  });
  let outros = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || vistas[k]) continue;
      outros += plBytes(k);
    }
  } catch (e) {}
  if (outros) {
    linhas.push({ chave: "", classe: "outros", i18n: "plog_g_outros",
                  bytes: outros });
  }
  const total = linhas.reduce((a, x) => a + x.bytes, 0);
  linhas.forEach((x) => {
    x.pct = total ? Math.round((x.bytes / total) * 100) : 0;
  });
  linhas.sort((a, b) => b.bytes - a.bytes);
  return { linhas, total };
}

/* ---- as podas, cada uma dizendo o que faria ANTES de fazer ----
 * Toda poda tem a mesma forma: (fazer) => se falso, só calcula. É o que
 * permite ao botão prometer um número exato em vez de "libera espaço". */

function plPodaLogs(fazer) {
  let bytes = 0, itens = 0;
  ["eac_ger_log", "eac_mat_log", "eac_lei_log"].forEach((k) => {
    const b = plBytes(k);
    if (!b) return;
    bytes += b;
    try { itens += (JSON.parse(localStorage.getItem(k) || "[]") || []).length; }
    catch (e) {}
    if (fazer) {
      try { localStorage.removeItem(k); } catch (e) {}
    }
  });
  if (fazer) {
    /* as listas em memória também: o módulo não relê do armazenamento a
     * cada uso, e deixá-las cheias faria o log reaparecer na próxima
     * gravação como se nada tivesse sido apagado */
    try { if (typeof gerLog !== "undefined") gerLog.length = 0; } catch (e) {}
    try { if (typeof matLog !== "undefined") matLog.length = 0; } catch (e) {}
    try { if (typeof leiLog !== "undefined") leiLog.length = 0; } catch (e) {}
  }
  return { bytes, itens };
}

/* Rascunhos de questões que você já respondeu há mais de N dias.
 * NUNCA os de questão sem resposta: aquele desenho é trabalho em curso. */
function plPodaRascunhos(dias, fazer, bancoDado) {
  let tudo = {};
  /* (19.115.0) pela gaveta: depois da migração os rascunhos moram no IndexedDB, não no localStorage */
  if (typeof rsLerTudo === "function") tudo = rsLerTudo();
  else {
    try { tudo = JSON.parse(localStorage.getItem("eac_rascunhos") || "{}") || {}; }
    catch (e) { tudo = {}; }
  }
  const limite = Date.now() - (dias || 90) * 86400000;
  const banco = bancoDado
    || (typeof qsBanco !== "undefined" && qsBanco) || [];
  const porId = {};
  banco.forEach((q) => { porId[String(q.id)] = q; });

  let bytes = 0, itens = 0;
  const ficam = {};
  Object.keys(tudo).forEach((id) => {
    const r = tudo[id];
    const q = porId[String(id)];
    const ts = (q && q.tentativas) || [];
    /* a data que decide é a da ÚLTIMA resposta, não a do desenho: quem
     * refez a questão ontem com um rascunho de março ainda o usa */
    const ultima = ts.length ? Date.parse(ts[ts.length - 1].q) : NaN;
    const velho = ts.length && isFinite(ultima) && ultima < limite;
    if (velho) {
      bytes += JSON.stringify(r).length * 2;
      itens++;
      if (!fazer) ficam[id] = r;
    } else {
      ficam[id] = r;
    }
  });
  if (fazer && itens) {
    if (typeof rsGravarTudo === "function") rsGravarTudo(ficam);
    else { try { localStorage.setItem("eac_rascunhos", JSON.stringify(ficam)); } catch (e) {} }
  }
  return { bytes, itens };
}

/* Instantâneos do plano além dos N dias mais recentes. */
function plPodaSnaps(manter, fazer) {
  const lista = plSnapsLer();
  const n = Math.max(0, lista.length - (manter || 30));
  if (!n) return { bytes: 0, itens: 0 };
  const bytes = JSON.stringify(lista.slice(0, n)).length * 2;
  if (fazer) {
    plSnaps = lista.slice(n);
    plSnapsSalvar();
  }
  return { bytes, itens: n };
}

/* A lista do painel: cada poda com o que ela faria, agora. */
function plPodasDisponiveis() {
  const logs = plPodaLogs(false);
  const rasc = plPodaRascunhos(90, false);
  const snaps = plPodaSnaps(30, false);
  return [
    { id: "logs", i18n: "plog_poda_logs", ajuda: "plog_poda_logs_aj",
      bytes: logs.bytes, itens: logs.itens, fazer: () => plPodaLogs(true) },
    { id: "rascunhos", i18n: "plog_poda_rasc", ajuda: "plog_poda_rasc_aj",
      bytes: rasc.bytes, itens: rasc.itens,
      fazer: () => plPodaRascunhos(90, true) },
    { id: "snaps", i18n: "plog_poda_snaps", ajuda: "plog_poda_snaps_aj",
      bytes: snaps.bytes, itens: snaps.itens,
      fazer: () => plPodaSnaps(30, true) },
  ];
}

/* ------------------------------------------------------------------
 * 7. A TELA
 * ------------------------------------------------------------------ */
/* (19.149.0) A ANÁLISE DO ESTUDO: "geral" (a visão geral, analise-estudo.js), "fila" · "disc" · "hist" (como o plano
 * decide) e "sinais" (desempenho por disciplina). O armazenamento saiu daqui: ⚙ Configurações (plArmazemAbrir).
 * O "Por que isto?" da agenda abre em "disc"; o botão da análise, em "geral". */
const PL_ABAS_PLANO = ["fila", "disc", "hist"];
let plAba = "geral";
let plDados = null;      /* { plano, r, cfg, editalId } do último abrir */

/* De onde saem os dados: o edital em vista na agenda. Se houver mais de
 * um ativo, vale o primeiro visível — o painel diz qual, em vez de somar
 * dois editais e produzir uma fatia que não é de prova nenhuma. */
function plContexto() {
  if (typeof editais === "undefined" || !Array.isArray(editais)) return null;
  let ativos = editais.filter((e) =>
    typeof edSituacao === "function" && edSituacao(e).grupo !== "encerrado");
  if (typeof hubEdVisivel === "function") {
    const vis = ativos.filter((e) => hubEdVisivel(e.id));
    if (vis.length) ativos = vis;
  }
  const e = ativos[0];
  if (!e) return null;
  const { plano, r, cfg } = plPlanoDe(e);
  return { plano, r, cfg, editalId: e.id, nome: e.nome || cfg.concurso || "",
           quantos: ativos.length };
}
/* (19.309.0) O PLANO DE UM EDITAL, montado como a agenda o monta: o Raio-X e o comando plano.diagnostico usam este */
function plPlanoDe(e) {
  const r = lerEdital(e.texto || "");
  const cfg = r.cfg || {};
  const s = typeof edSituacao === "function" ? edSituacao(e) : { prova: cfg.prova };
  /* (19.48.0) o mesmo modo de estudo da agenda: o raio-X explica a ordem que a pessoa vê */
  const plano = montarPlano(r, {
    /* (19.152.0) a mesma reserva da discursiva que a agenda desconta */
    horasFase: true, horas: Math.max(0.5, edHorasDaFase(cfg) - (typeof dagReservaMin === "function" ? dagReservaMin(e) : 0) / 60), prova: s.prova, feitos: e.progresso || {},
    modos: typeof hubModosLer === "function" ? hubModosLer() : undefined,
  });
  return { plano, r, cfg, s };
}

function plEl(tag, cls, txt) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (txt != null) el.textContent = String(txt);
  return el;
}

function plTiras(d) {
  const cx = plEl("div", "plog-tiras");
  const tira = (valor, rotulo) => {
    const t1 = plEl("div", "plog-tira");
    t1.append(plEl("b", "", valor), plEl("span", "", rotulo));
    cx.append(t1);
  };
  const p = d.plano;
  tira(p.total, t("plog_t_topicos"));
  tira(p.feitos, t("plog_t_feitos"));
  tira((p.fila || []).filter((i) => i.semana === 1).length, t("plog_t_semana"));
  tira((p.fora || []).length, t("plog_t_fora"));
  tira(p.semanas == null ? "?" : p.semanas, t("plog_t_semanas"));
  tira(Math.round(p.porSemana) + "min", t("plog_t_orcamento"));
  return cx;
}

/* A CLASSE DA COLUNA VALE PARA O CABEÇALHO E PARA A CÉLULA.
 *
 * Numa tela de 540 px esta tabela tem nove colunas e não cabe. A saída é
 * o CSS esconder algumas e fixar a do tópico — e para isso as células
 * precisam de classe, não de posição.
 *
 * Se cabeçalho e célula recebessem a classe em lugares diferentes do
 * código, uma hora um esconderia a coluna e o outro não: a tabela
 * continuaria desenhando, alinhada, com os números embaixo do rótulo
 * errado. Uma tabela que mente alinhada é pior que uma tabela quebrada,
 * porque parece certa. Por isso a lista de colunas é uma só, e a linha
 * se monta a partir dela. */
function plColCls(c) {
  return [c.num ? "plog-num" : "", c.cls || ""].filter(Boolean).join(" ");
}

function plTabela(cabecalhos) {
  const tab = plEl("table", "plog-tab");
  const thead = plEl("thead");
  const tr = plEl("tr");
  cabecalhos.forEach((c) => {
    const th = plEl("th", plColCls(c), c.txt);
    if (c.ajuda) th.title = c.ajuda;
    tr.append(th);
  });
  thead.append(tr);
  const tbody = plEl("tbody");
  tab.append(thead, tbody);
  return { tab, tbody, cols: cabecalhos };
}

/* Uma linha, montada a partir das MESMAS colunas do cabeçalho. Cada
 * valor pode ser um texto ou um nó — o tópico precisa de dois pedaços
 * dentro da mesma célula. */
function plLinha(tbody, cols, valores, clsLinha) {
  const tr = plEl("tr", clsLinha || "");
  cols.forEach((c, k) => {
    const v = valores[k];
    const td = plEl("td", plColCls(c));
    if (v && v.nodeType) td.append(v);
    else td.textContent = v == null ? "" : String(v);
    tr.append(td);
  });
  tbody.append(tr);
  return tr;
}

/* ---- aba: a fila da semana, item a item ---- */
function plPintarFila(box, d) {
  const semana1 = (d.plano.fila || []).filter((i) => i.semana === 1);
  if (!semana1.length) {
    box.append(plEl("div", "plog-vazio", t("plog_sem_fila")));
    return;
  }
  /* "plog-so-largo" some em tela estreita: a ordem já é a ordem das
   * linhas, e ler "#3" na terceira linha não acrescenta nada num espaço
   * que faz falta. "plog-col-top" é a coluna que fica FIXA ao rolar
   * para o lado — sem ela, três colunas adiante ninguém sabe mais de
   * qual tópico é a linha, e a tabela vira uma grade de números. */
  const { tab, tbody, cols } = plTabela([
    { txt: "#", num: true, cls: "plog-so-largo" },
    { txt: t("plog_c_rodada"), num: true, ajuda: t("plog_c_rodada_aj") },
    { txt: t("plog_c_disc"), cls: "plog-so-largo" },
    { txt: t("plog_c_topico"), cls: "plog-col-top" },
    { txt: t("plog_c_conta"), ajuda: t("plog_c_conta_aj"), cls: "plog-conta" },
    { txt: t("dif_col"), num: true, ajuda: t("dif_col_aj") },
    { txt: t("plog_c_prio"), num: true, ajuda: t("plog_c_prio_aj") },
    { txt: t("plog_c_faixa"), ajuda: t("plog_c_faixa_aj") },
    { txt: t("plog_c_min"), num: true },
  ]);
  semana1.forEach((i) => {
    const c = plItemConta(i);
    /* A DISCIPLINA VAI JUNTO DO TÓPICO, sempre — e o CSS decide qual
     * das duas cópias aparece. Em tela larga vale a coluna própria; em
     * tela estreita, a coluna some e sobra esta linha de cima, para a
     * identidade do item caber numa célula só e poder ser fixada.
     *
     * Montar isto por largura, no JavaScript, criaria um desenho que
     * muda com o tamanho da janela sem ninguém repintar — e um redimensionar
     * deixaria a tabela sem disciplina em lugar nenhum. */
    const cel = plEl("div", "plog-top-cel");
    cel.append(plEl("span", "plog-top-disc", c.disciplina));
    cel.append(plEl("span", "", c.topico + (c.ehRevisao ? " ↻" : "")));
    plLinha(tbody, cols, [
      c.ordem,
      c.rodada == null ? "?" : "r" + c.rodada,
      c.disciplina,
      cel,
      plContaTxt(c),
      (c.fator === 1 ? "—" : "×" + String(c.fator).replace(".", ","))
        + (c.fatorOrigem === "acerto" && c.acertoPct != null ? " · " + t("plog_fator_acerto", { p: c.acertoPct }) : ""),
      c.prioridade,
      t("plog_faixa_" + c.faixa),
      c.minutos,
    ], c.ehRevisao ? "plog-rev" : "");
  });
  box.append(tab);
}

/* ---- aba: disciplinas, prova × tempo ---- */
function plPintarDisc(box, d) {
  const linhas = plPorDisciplina(d.plano, d.r);
  if (!linhas.length) {
    box.append(plEl("div", "plog-vazio", t("plog_sem_fila")));
    return;
  }
  /* O AVISO QUE ESTE PAINEL EXISTE PARA DAR. Só aparece quando o desvio
   * é real: com duas disciplinas de peso parecido não há nada a dizer. */
  const pior = linhas.slice().sort((a, b) =>
    Math.abs(b.desvio || 0) - Math.abs(a.desvio || 0))[0];
  if (pior && Math.abs(pior.desvio || 0) >= 8) {
    const av = plEl("div", "plog-aviso");
    av.append(plEl("b", "", t("plog_desvio_tit") + " "));
    av.append(document.createTextNode(t("plog_desvio_txt", {
      d: pior.disciplina, p: pior.fatiaProva, tm: pior.fatiaTempo,
      x: (pior.desvio > 0 ? "+" : "") + pior.desvio,
    })));
    box.append(av);
  }

  const leg = plEl("div", "plog-legenda");
  const lp = plEl("span", "lp"); lp.append(plEl("i"), document.createTextNode(t("plog_leg_prova")));
  const lt = plEl("span", "lt"); lt.append(plEl("i"), document.createTextNode(t("plog_leg_tempo")));
  leg.append(lp, lt);
  box.append(leg);

  const { tab, tbody } = plTabela([
    { txt: t("plog_c_disc") },
    { txt: t("plog_c_barras") },
    { txt: t("plog_c_prova"), num: true, ajuda: t("plog_c_prova_aj") },
    { txt: t("plog_c_tempo"), num: true, ajuda: t("plog_c_tempo_aj") },
    { txt: t("plog_c_desvio"), num: true, ajuda: t("plog_c_desvio_aj") },
    { txt: t("plog_c_pesod"), num: true },
    { txt: t("plog_c_tops"), num: true },
    { txt: t("plog_c_min"), num: true },
  ]);
  const maior = linhas.reduce((m, x) =>
    Math.max(m, x.fatiaProva || 0, x.fatiaTempo || 0), 1) || 1;
  linhas.forEach((x) => {
    const tr = plEl("tr");
    tr.append(plEl("td", "", x.disciplina));

    const tdB = plEl("td");
    const bs = plEl("div", "plog-barras");
    [["prova", x.fatiaProva], ["tempo", x.fatiaTempo]].forEach(([k, v]) => {
      const b = plEl("div", "plog-barra " + k);
      const i2 = plEl("i");
      i2.style.width = Math.round(((v || 0) / maior) * 100) + "%";
      b.append(i2); bs.append(b);
    });
    tdB.append(bs); tr.append(tdB);

    tr.append(plEl("td", "plog-num",
      x.fatiaProva == null ? "—" : x.fatiaProva + "%"));
    tr.append(plEl("td", "plog-num", x.fatiaTempo + "%"));
    const cls = x.desvio == null ? "" : (x.desvio > 2 ? "mais"
      : (x.desvio < -2 ? "menos" : "zero"));
    tr.append(plEl("td", "plog-num plog-desvio " + cls,
      x.desvio == null ? "—" : (x.desvio > 0 ? "+" : "") + x.desvio + "pp"));
    tr.append(plEl("td", "plog-num", x.pesoDisc));
    tr.append(plEl("td", "plog-num", x.topicos));
    tr.append(plEl("td", "plog-num", x.minutos));
    tbody.append(tr);
  });
  box.append(tab);
}

/* ---- aba: sinais que não entram ---- */
function plPintarSinais(box, d) {
  const diario = (typeof edDiario !== "undefined" && edDiario) || [];
  const banco = (typeof qsBanco !== "undefined" && qsBanco) || [];
  const linhas = plSinais(d.plano, diario, banco);
  const av = plEl("div", "plog-aviso");
  av.append(plEl("b", "", t("plog_sinais_tit") + " "));
  av.append(document.createTextNode(t("plog_sinais_txt")));
  box.append(av);
  if (!linhas.length) {
    box.append(plEl("div", "plog-vazio", t("plog_sem_fila")));
    return;
  }
  const { tab, tbody } = plTabela([
    { txt: t("plog_c_disc") },
    { txt: t("plog_c_acerto"), num: true, ajuda: t("plog_c_acerto_aj") },
    { txt: t("plog_c_anotado"), num: true, ajuda: t("plog_c_anotado_aj") },
    { txt: t("plog_c_sessoes"), num: true },
    { txt: t("plog_c_min"), num: true },
    { txt: t("plog_c_rendeu"), ajuda: t("plog_c_rendeu_aj") },
  ]);
  linhas.forEach((s) => {
    const tr = plEl("tr");
    tr.append(plEl("td", "", s.disciplina));
    tr.append(plEl("td", "plog-num", s.pct == null ? "—"
      : s.pct + "% (" + Math.round(s.qCertas) + "/" + s.qFeitas + ")"));
    tr.append(plEl("td", "plog-num", s.pctAnotado == null ? "—" : s.pctAnotado + "%"));
    tr.append(plEl("td", "plog-num", s.sessoes));
    tr.append(plEl("td", "plog-num", s.minutos));
    tr.append(plEl("td", "", s.humorRuim + " / " + s.humorBom));
    tbody.append(tr);
  });
  /* (19.150.0) seis colunas não cabem no celular: a tabela rola de lado dentro da caixa, a página não */
  const cx = plEl("div", "plog-tab-cx");
  cx.append(tab);
  box.append(cx);
}

/* ---- aba: armazenamento ---- */
function plPintarArmazem(box) {
  const a = plArmazenamento();
  const tiras = plEl("div", "plog-tiras");
  const t1 = plEl("div", "plog-tira");
  t1.append(plEl("b", "", plTamanho(a.total)), plEl("span", "", t("plog_a_total")));
  tiras.append(t1);
  const guardadas = a.linhas.filter((x) => x.bytes > 0).length;
  const t2 = plEl("div", "plog-tira");
  t2.append(plEl("b", "", guardadas), plEl("span", "", t("plog_a_gavetas")));
  tiras.append(t2);
  box.append(tiras);

  /* AS PODAS PRIMEIRO, com o numero exato. Uma lista de tamanhos sem
   * acao e um diagnostico que nao ajuda; um botao "limpar" sem o numero
   * e um pedido de confianca no escuro. */
  const podas = plPodasDisponiveis();
  const total = podas.reduce((x, y) => x + y.bytes, 0);
  const cx = plEl("div", "plog-podas");
  const cab = plEl("div", "plog-poda-cab");
  cab.append(plEl("b", "", t("plog_poda_tit")));
  cab.append(plEl("span", "plog-naoentra", " " + t("plog_poda_sub")));
  cx.append(cab);

  podas.forEach((p2) => {
    const li = plEl("div", "plog-poda" + (p2.bytes ? "" : " vazia"));
    const esq = plEl("div");
    esq.append(plEl("div", "plog-poda-nome", t(p2.i18n)));
    esq.append(plEl("div", "plog-naoentra", t(p2.ajuda)));
    const dir = plEl("div", "plog-poda-dir");
    dir.append(plEl("span", "plog-poda-tam",
      p2.bytes ? plTamanho(p2.bytes) : t("plog_poda_nada")));
    if (p2.bytes) {
      const b = plEl("button", "btn-min", t("plog_poda_fazer"));
      b.onclick = async () => {
        /* CONFIRMACAO COM O NUMERO DENTRO. "Tem certeza?" nao informa
         * nada; "libera 480 kB e apaga 37 rascunhos" e uma decisao. */
        const ok = typeof uiConfirm === "function"
          ? await uiConfirm(t("plog_poda_conf", {
              n: p2.itens, tam: plTamanho(p2.bytes), o: t(p2.i18n) }))
          : true;
        if (!ok) return;
        p2.fazer();
        plArmazemRepintar();
        if (typeof toast === "function") toast(t("plog_poda_ok", { tam: plTamanho(p2.bytes) }));
      };
      dir.append(b);
    }
    li.append(esq, dir);
    cx.append(li);
  });
  if (total) {
    cx.append(plEl("div", "plog-poda-total",
      t("plog_poda_total", { tam: plTamanho(total) })));
  }
  box.append(cx);

  /* o inventario, para quem quer ver onde o espaco esta de fato */
  const { tab, tbody } = plTabela([
    { txt: t("plog_c_gaveta") },
    { txt: t("plog_c_classe"), ajuda: t("plog_c_classe_aj") },
    { txt: t("plog_c_tamanho"), num: true },
    { txt: t("plog_c_pct"), num: true },
  ]);
  a.linhas.forEach((x) => {
    if (!x.bytes) return;
    const tr = plEl("tr");
    tr.append(plEl("td", "", t(x.i18n)));
    tr.append(plEl("td", "", t("plog_classe_" + x.classe)));
    tr.append(plEl("td", "plog-num", plTamanho(x.bytes)));
    tr.append(plEl("td", "plog-num", x.pct + "%"));
    tbody.append(tr);
  });
  box.append(tab);

  const nota = plEl("div", "plog-aviso");
  nota.append(plEl("b", "", t("plog_nunca_tit") + " "));
  nota.append(document.createTextNode(t("plog_nunca_txt")));
  box.append(nota);
}

/* ---- aba: histórico ---- */
function plPintarHist(box, d) {
  const snaps = plSnapsDoEdital(d.editalId);
  if (snaps.length < 2) {
    box.append(plEl("div", "plog-vazio", t("plog_hist_pouco", { n: snaps.length })));
    return;
  }
  const { tab, tbody } = plTabela([
    { txt: t("plog_c_dia") },
    { txt: t("plog_c_semana"), num: true },
    { txt: t("plog_c_feitos"), num: true },
    { txt: t("plog_c_fora"), num: true },
    { txt: t("plog_c_entraram") },
    { txt: t("plog_c_sairam") },
  ]);
  snaps.slice().reverse().forEach((s, k, arr) => {
    const antes = arr[k + 1];
    const dif = antes ? plSnapDiferenca(antes, s) : null;
    const tr = plEl("tr");
    tr.append(plEl("td", "", s.d));
    tr.append(plEl("td", "plog-num", (s.itens || []).length));
    tr.append(plEl("td", "plog-num", s.feitos));
    tr.append(plEl("td", "plog-num", s.fora));
    tr.append(plEl("td", "", dif ? (dif.entraram.join(", ") || "—") : "—"));
    tr.append(plEl("td", "", dif ? (dif.sairam.join(", ") || "—") : "—"));
    tbody.append(tr);
  });
  box.append(tab);
}

function plPintar() {
  const box = document.getElementById("plogCorpo");
  if (!box) return;
  box.innerHTML = "";
  if (plAba === "armazem") plAba = "geral";
  const d = plDados;
  const sub = document.getElementById("plogSub");
  if (sub) {
    sub.textContent = d ? t("plog_sub", {
      c: d.nome || "?", p: d.plano.prazo || "?",
      f: d.plano.fase ? d.plano.fase.n : 1,
    }) + (d.quantos > 1 ? " · " + t("plog_sub_varios", { n: d.quantos }) : "") : "";
  }
  const avLeit = d && d.r && typeof edAvisoLeitura === "function" ? edAvisoLeitura(d.r, { semBotao: true }) : null;
  if (avLeit) box.append(avLeit);
  /* A VISÃO GERAL não depende de edital: o diário, as questões e os cartões são seus, com ou sem prova marcada */
  if (plAba === "geral") {
    plRede(box, () => { if (typeof aePintar === "function") aePintar(box, d); });
    plAbasPintar();
    return;
  }
  /* (19.150.0) TEMPO e DESEMPENHO também valem sem edital (o diário, as questões e os cartões são seus); a tabela por
   * disciplina do desempenho, essa sim, é do edital em vista */
  if (plAba === "tempo") {
    plRede(box, () => { if (typeof aePintarTempo === "function") aePintarTempo(box, d); });
    plAbasPintar();
    return;
  }
  /* (19.153.0) COBERTURA: domínio, resumos, cartões, leis e questões por disciplina — do edital em vista */
  if (plAba === "cobertura") {
    plRede(box, () => { if (typeof aePintarCobertura === "function") aePintarCobertura(box, d); });
    plAbasPintar();
    return;
  }
  if (plAba === "sinais") {
    plRede(box, () => {
      if (typeof aePintarDesemp === "function") aePintarDesemp(box, d);
      if (d) {
        box.append(plEl("h4", "plog-sec-tit", t("plog_sinais_sec")));
        plPintarSinais(box, d);
      }
    });
    plAbasPintar();
    return;
  }
  if (!d) {
    box.append(plEl("div", "plog-vazio", t("plog_sem_edital")));
    plAbasPintar();
    return;
  }
  if (PL_ABAS_PLANO.indexOf(plAba) >= 0) {
    /* as três vistas da conta da agenda, como sub-abas */
    const sa = plEl("div", "plog-sub-abas");
    sa.setAttribute("role", "tablist");
    PL_ABAS_PLANO.forEach((a) => {
      const b = plEl("button", "plog-sub-aba" + (a === plAba ? " ativa" : ""), t("plog_aba_" + a));
      b.type = "button";
      b.id = "btnPlogSub_" + a;
      b.setAttribute("aria-selected", a === plAba ? "true" : "false");
      b.onclick = () => plAbaTrocar(a);
      sa.append(b);
    });
    box.append(sa);
    box.append(plTiras(d));
    /* O SELO DA FATIA. "Exata" e "estimada" mudam o significado de toda a
     * coluna da prova, e sem dizer qual é a tabela mente por omissão. */
    const selo = plEl("div");
    selo.append(plEl("span", "plog-selo" + (d.plano.fatiaExata && !d.plano.fatiaSuposta ? "" : " estimada"),
      t(d.plano.fatiaSuposta ? "plog_suposta" : d.plano.fatiaExata ? "plog_exata" : "plog_estimada")));
    box.append(selo);
    box.append(plEl("div", "", " "));
  }
  if (plAba === "fila") plPintarFila(box, d);
  else if (plAba === "sinais") plPintarSinais(box, d);
  else if (plAba === "hist") plPintarHist(box, d);
  else plPintarDisc(box, d);

  plAbasPintar();
}

/* (19.150.0) A REDE DE CADA ABA. Um número estranho nos seus dados não pode deixar a análise em branco e calada: o
 * erro vai para o registro (Diagnóstico e registro), com a aba e a versão, e a aba diz o que houve e abre o registro
 * num toque — é de lá que se copia para relatar. */
function plRede(box, fn) {
  try { fn(); return true; } catch (e) {
    const msg = (e && e.message) || String(e);
    const pilha = e && e.stack ? String(e.stack).split("\n").slice(0, 3).join(" | ") : "";
    try { if (typeof reg === "function") reg("ERRO", "análise do estudo: a aba «" + plAba + "» falhou ao desenhar", msg + (pilha ? " · " + pilha : "")); } catch (e2) {}
    const av = plEl("div", "plog-aviso plog-falha");
    av.append(plEl("b", "", t("plog_falha_tit") + " "), document.createTextNode(t("plog_falha_txt", { m: msg })));
    const b = plEl("button", "btn-min", t("plog_registro"));
    b.type = "button";
    b.onclick = plRegistroAbrir;
    av.append(document.createTextNode(" "), b);
    box.append(av);
    return false;
  }
}
/* o registro do app (Diagnóstico e registro): o que aconteceu, com copiar · baixar · compartilhar para relatar */
function plRegistroAbrir() {
  try { if (typeof reg === "function") reg("ANALISE", "abriu o registro pela análise do estudo", "aba " + plAba); } catch (e) {}
  if (typeof abrirDiagnostico === "function") { abrirDiagnostico(); return true; }
  return false;
}

/* as três abas principais, pelos ids (a busca por classe não enxerga a marcação estática no simulador dos testes) */
const PL_ABAS_IDS = { btnPlogAbaGeral: "geral", btnPlogAbaTempo: "tempo", btnPlogAbaSinais: "sinais", btnPlogAbaCob: "cobertura", btnPlogAbaPlano: "plano" };
function plAbasBotoes() {
  return Object.keys(PL_ABAS_IDS).map((id) => document.getElementById(id)).filter(Boolean);
}
/* a aba principal acende pelo grupo: "Como o plano decide" vale para a semana, a prova × tempo e o histórico */
function plAbasPintar() {
  const grupo = PL_ABAS_PLANO.indexOf(plAba) >= 0 ? "plano" : plAba;
  plAbasBotoes().forEach((b) => {
    const ativa = PL_ABAS_IDS[b.id] === grupo;
    b.classList.toggle("ativa", ativa);
    if (b.setAttribute) b.setAttribute("aria-selected", ativa ? "true" : "false");
  });
}

/* (19.149.0) a conta do item: "5 × 5 = 25". Quando o tópico tem ramos, o peso dele se divide entre eles (e na 2ª fase
 * vale o peso dela) — antes saía "5 × 5 = 10.384615384615385", conta que parecia errada e número sem arredondar */
function plContaTxt(c) {
  const prod = (Number(c.pesoDisc) || 0) * (Number(c.pesoTop) || 0);
  const b = Number(c.bruto) || 0;
  const fmt = (x) => String(Math.round(x * 10) / 10).replace(".", ",");
  if (Math.abs(prod - b) < 0.05) return c.pesoDisc + " × " + c.pesoTop + " = " + fmt(prod);
  return c.pesoDisc + " × " + c.pesoTop + " → " + fmt(b) + " " + t("plog_conta_ramo");
}

/* =====================================================================
 * (19.149.0) O ARMAZENAMENTO, EM ⚙ CONFIGURAÇÕES
 *
 * Era a quinta aba da análise — e não é estudo, é manutenção do app. Mora numa janela própria, aberta pelas
 * Configurações; quem pedir a aba antiga (plAbaTrocar("armazem")) é levado até ela.
 * ===================================================================== */
function plArmazemRepintar() {
  const box = document.getElementById("armazemCorpo");
  if (!box) return false;
  box.innerHTML = "";
  plPintarArmazem(box);
  return true;
}
function plArmazemAbrir() {
  if (!plArmazemRepintar()) return false;
  if (typeof abrirModal === "function") abrirModal("dlgArmazem");
  try { if (typeof reg === "function") reg("ARMAZEN", "armazenamento aberto pelas configurações", ""); } catch (e) {}
  return true;
}

/* =====================================================================
 * TELA CHEIA
 *
 * Este painel é uma tabela de nove colunas e algumas centenas de linhas.
 * Numa janela de 500 px ele fica com duas barras de rolagem aninhadas —
 * uma da página, outra do corpo — e um corpo de 66vh que só mostra sete
 * linhas por vez. Não é um problema de estilo: é o painel não cabendo no
 * lugar onde foi posto.
 *
 * ABAIXO DE 760 px ELE JÁ ABRE EM TELA CHEIA. Deixar a escolha para o
 * usuário nesse tamanho seria oferecer uma opção cuja resposta certa é
 * sempre a mesma — e ele descobriria isso depois de tentar ler a tabela
 * na janela pequena.
 *
 * Acima disso a escolha é dele e fica guardada, porque numa tela grande
 * a janela flutuante tem uma vantagem real: dá para ver a agenda atrás
 * enquanto se lê a conta que a produziu.
 * ===================================================================== */
const PL_TELA_CHAVE = "eac_plog_cheia";
const PL_TELA_ESTREITA = 760;
let plTelaCheia = false;

function plTelaEstreita() {
  const l = (typeof window !== "undefined" && window.innerWidth) || 1024;
  return l < PL_TELA_ESTREITA;
}

/* O TAMANHO QUE O DEDO DEIXOU GRAVADO.
 *
 * O diálogo tem "resize: both": arrastar o canto é um gesto legítimo, e
 * o navegador guarda o resultado como estilo INLINE no elemento —
 * style="width: 550px; height: 700px".
 *
 * Estilo inline vence qualquer regra de classe, inclusive
 * ".plog-cheia{width:100vw}". Foi por isso que a tela cheia parecia só
 * esticar para baixo: a altura vinha de "height:100dvh" numa janela
 * onde o inline de altura já tinha sido substituído pela rolagem, mas a
 * LARGURA continuava presa nos 550 px de um arrasto feito semanas
 * antes. Nenhum ajuste de CSS resolve isso, porque o problema não está
 * no CSS.
 *
 * Entrar em tela cheia guarda esse tamanho e o apaga; sair devolve
 * exatamente o que estava lá. O arrasto da pessoa não se perde. */
let plTamanhoGuardado = null;

function plSoltarTamanho(dlg) {
  if (!dlg || !dlg.style) return;
  /* GUARDA UMA VEZ SÓ. plTelaAplicar roda a cada repintura, e na segunda
   * o que ele leria já seria o vazio que ele mesmo escreveu — o
   * tamanho original iria embora e "sair da tela cheia" devolveria uma
   * caixa sem largura nenhuma. */
  if (plTamanhoGuardado) return;
  plTamanhoGuardado = { w: dlg.style.width || "", h: dlg.style.height || "" };
  dlg.style.width = "";
  dlg.style.height = "";
}

function plDevolverTamanho(dlg) {
  if (!dlg || !dlg.style || !plTamanhoGuardado) return;
  dlg.style.width = plTamanhoGuardado.w;
  dlg.style.height = plTamanhoGuardado.h;
  plTamanhoGuardado = null;
}

function plTelaAplicar() {
  const dlg = document.getElementById("dlgPlanoLog");
  const bt = document.getElementById("btnPlogTela");
  if (dlg && dlg.classList) dlg.classList.toggle("plog-cheia", plTelaCheia);
  if (dlg) {
    if (plTelaCheia) plSoltarTamanho(dlg);
    else plDevolverTamanho(dlg);
  }
  if (bt) {
    bt.textContent = t(plTelaCheia ? "plog_tela_sair" : "plog_tela_cheia");
    bt.title = t(plTelaCheia ? "plog_tela_sair_aj" : "plog_tela_cheia_aj");
    /* NUMA TELA ESTREITA O BOTÃO SOME em vez de ficar desligado: ele
     * ofereceria voltar para um formato em que a tabela não se lê. */
    bt.hidden = plTelaEstreita();
  }
}

function plTelaAlternar() {
  plTelaCheia = !plTelaCheia;
  try { localStorage.setItem(PL_TELA_CHAVE, plTelaCheia ? "1" : "0"); }
  catch (e) {}
  if (typeof reg === "function") {
    reg("PLANO-LOG", "raio-X " + (plTelaCheia ? "em tela cheia" : "em janela"));
  }
  plTelaAplicar();
}

function plAbrir(opc) {
  if (opc && opc.aba) plAba = opc.aba === "armazem" ? "geral" : opc.aba;
  try { if (typeof reg === "function") reg("ANALISE", "análise do estudo aberta", "aba " + plAba); } catch (e) {}
  /* a largura manda; a preferência só decide o que a largura não decide */
  try {
    plTelaCheia = plTelaEstreita()
      || localStorage.getItem(PL_TELA_CHAVE) === "1";
  } catch (e) { plTelaCheia = plTelaEstreita(); }
  plTelaAplicar();
  plDados = plContexto();
  /* GRAVA AO ABRIR, não a cada render da agenda: o plano se remonta
   * dezenas de vezes por sessão, e gravar em todas encheria a série de
   * cópias do mesmo minuto. Abrir o painel é um ato deliberado, e é o
   * momento em que a foto do dia interessa. */
  if (plDados) {
    plSnapEdAtual = plDados.editalId;
    try { plSnapGravar(plDados.plano, plDados.cfg, plDados.editalId); }
    catch (e) {}
  }
  plPintar();
  if (typeof abrirModal === "function") abrirModal("dlgPlanoLog");
}

function plCopiar() {
  if (!plDados) return;
  const diario = (typeof edDiario !== "undefined" && edDiario) || [];
  const banco = (typeof qsBanco !== "undefined" && qsBanco) || [];
  const txt = plRelatorio(plDados.plano, plDados.r, diario, banco, plDados.cfg);
  if (typeof copiar === "function") copiar(txt, t("plog_copiado"));
  else if (navigator.clipboard) navigator.clipboard.writeText(txt);
}

/* Trocar de aba é uma função, não um trecho dentro de um onclick: o
 * teste precisa poder pedir a aba da semana sem depender de o
 * simulador achar o botão por seletor de classe. */
function plAbaTrocar(nome) {
  if (nome === "armazem") { plArmazemAbrir(); return plAba; }
  plAba = nome === "plano" ? "disc" : (nome || "geral");
  /* (19.150.0) a aba vista fica no registro: quem relata um número estranho já leva onde ele estava */
  try { if (typeof reg === "function") reg("ANALISE", "aba da análise do estudo", plAba); } catch (e) {}
  plPintar();
  return plAba;
}

function plIniciar() {
  const liga = (id, fn) => {
    const b = document.getElementById(id);
    if (b) b.onclick = fn;
  };
  liga("btnPlogFechar", () => {
    if (typeof fecharModal === "function") fecharModal("dlgPlanoLog");
    else { const d = document.getElementById("dlgPlanoLog"); if (d) d.close(); }
  });
  /* (19.154.0) o botão do cabeçalho abre "Pedir análise à IA" (seções, período, pergunta; copiar ou Gemini) */
  liga("btnPlogCopiar", () => (typeof aeIaAbrir === "function" ? aeIaAbrir() : plCopiar()));
  liga("btnPlogTela", plTelaAlternar);
  liga("btnCfgArmazem", plArmazemAbrir);
  liga("btnPlogRegistro", plRegistroAbrir);
  liga("btnArmazemFechar", () => { const d = document.getElementById("dlgArmazem"); if (d) d.close(); });
  /* GIRAR O APARELHO É TROCAR DE TELA.
   * Sem isto, quem abre o painel em pé (estreito, portanto em tela
   * cheia) e deita o telefone fica com uma janela de 100vh dentro de
   * uma tela mais larga, e o botão de sair continuaria escondido. */
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("resize", () => {
      const d = document.getElementById("dlgPlanoLog");
      if (!d || !d.open) return;
      if (plTelaEstreita()) plTelaCheia = true;
      plTelaAplicar();
    });
  }
  plAbasBotoes().forEach((b) => {
    b.onclick = () => plAbaTrocar(PL_ABAS_IDS[b.id]);
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    plItemConta, plPorDisciplina, plSinais,
    plSnapDe, plSnapGravar, plSnapsLer, plSnapsDoEdital, plSnapDiferenca,
    plRelatorio, plHojeISO, PL_SNAP_CHAVE, PL_SNAP_MAX,
    plContexto, plAbrir, plPintar, plIniciar, plCopiar,
    plArmazenamento, plPodasDisponiveis, plPodaLogs, plPodaRascunhos,
    plPodaSnaps, plTamanho, plBytes, PL_GAVETAS,
    plTelaAplicar, plTelaAlternar, plTelaEstreita, plColCls, plAbaTrocar,
    plTabela, plLinha, PL_TELA_ESTREITA, PL_TELA_CHAVE,
    plTelaCheiaAtual: () => plTelaCheia, plArmazemAbrir, plContaTxt, plAbaAtual: () => plAba, plRede, plRegistroAbrir,
  };
}
