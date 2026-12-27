/* =====================================================================
 * OS NÚMEROS EXPLICADOS DA AGENDA E DO EDITAL (19.320.0)
 *
 * O relatório de tela (relatar-tela.js) copia o que se lê; esta parte diz DE ONDE vem cada número: a conta, e não só o
 * resultado. Quem avalia a tela (uma IA ou o desenvolvedor) deixa de adivinhar se "40h" está certo.
 *
 * REGRAS
 *  1. Nenhuma conta nova: os valores saem das mesmas funções da tela. Onde dois números da tela deveriam bater e não batem,
 *     isso vira uma checagem ("ck").
 *  2. Sem nome de concurso, disciplina ou tópico: o relatório esconde os textos da pessoa, e aqui eles sairiam inteiros.
 * ===================================================================== */
function relH(min) { return horasTexto(Math.max(0, Math.round(Number(min) || 0))); }
function relMin(i) { return Number(edMinSemana(i)) || 0; }
function relSoma(L) { return (L || []).reduce((a, i) => a + relMin(i), 0); }
function relQt(n, um, varios) { return n + " " + (n === 1 ? um : varios); }
/* "o edital aberto", "outro edital (2)": sem o nome */
function relNomeEd(id, outros) {
  if (typeof editalAtual !== "undefined" && String(id) === String(editalAtual)) return "o edital aberto";
  if (outros.indexOf(String(id)) < 0) outros.push(String(id));
  return "outro edital (" + (outros.indexOf(String(id)) + 1) + ")";
}

function relFichaAgenda() {
  const a = typeof hubUltimaAgenda !== "undefined" ? hubUltimaAgenda : null;
  if (!a || !Array.isArray(a.linhas) || !a.linhas.length) return { n: ["a agenda está vazia: nenhum tópico pedido nesta semana"], ck: [], filtro: ["aba: Agenda"] };
  const n = [], ck = [], L = a.linhas, S = hubSemanaDeEstudo(a.dia), nH = a.nHoje || 0, outros = [], por = new Map();
  L.forEach((i) => { const k = String(i.edital), x = por.get(k) || por.set(k, { n: 0, min: 0 }).get(k); x.n++; x.min += relMin(i); });
  n.push(relH(S.metaMin) + " planejadas = soma do tempo dos " + relQt(L.length, "tópico", "tópicos") + " da semana (" + [...por].map(([k, x]) => relNomeEd(k, outros) + ": " + relQt(x.n, "tópico", "tópicos") + ", " + relH(x.min)).join("; ") + ")");
  n.push(relH(S.feitoMin) + " registradas = o diário de segunda a domingo, de todos os editais; " + relH(S.faltaMin) + " que faltam = planejadas menos registradas");
  if (S.grade) n.push("horários por dia: " + relH(S.grade.total) + " por semana; a cota de cada dia é proporcional ao tempo dele, e até domingo ainda há " + relH(S.livreMin) + (S.naoCabeMin ? " (" + relH(S.naoCabeMin) + " da meta já não cabem)" : ""));
  else n.push("por dia: " + relH(S.porDiaNecessario) + " = o que falta ÷ " + relQt(S.diasRestantes, "dia de estudo que resta", "dias de estudo que restam") + ", contando hoje");
  n.push("os dias (feito de cota): " + S.dias.map((d) => d.cod + " " + relH(d.feitoMin) + (d.estudo ? " de " + relH(d.previstoMin) : ", folga")).join("; ") + (S.grade ? "" : ". Nos dias que passaram a cota é a meta ÷ os dias de estudo da semana; de hoje em diante, é o que falta ÷ os dias que restam"));
  const minH = S.grade ? a.minHoje || 0 : relSoma(L.slice(0, nH)), disc = a.discHojeMin || 0;
  n.push("Hoje: cabem " + relH(a.cotaHoje) + " (a cota de hoje menos o já feito); entram os " + nH + " primeiros da lista, " + relH(minH) + (disc ? ", mais 1 tarefa de discursiva de " + relH(disc) + ", que não ocupa a cota: por isso o título diz " + relQt(nH + 1, "tarefa", "tarefas") + " e " + relH(minH + disc) : ""));
  const nc = a.nCartoes == null ? nH : a.nCartoes;
  n.push("Depois: " + (L.length - nc) + " tópicos, " + relH(relSoma(L.slice(nc))) + " = o resto da mesma lista, na mesma ordem" + (!hubAgendaAberta && L.length > HUB_AGENDA_CURTA ? "; a lista começa recolhida e o botão mostra os outros" : ""));
  if (a.reservaDiscMin) n.push("discursiva: " + relH(a.reservaDiscMin) + " reservadas nesta semana, fora das " + relH(S.metaMin) + " planejadas");
  if (a.dispMin) n.push(relH(a.dispMin) + " dispensadas nesta semana: não contam como feitas nem como atraso");
  const fora = [a.tirados ? relQt(a.tirados, "adiado ou dispensado", "adiados ou dispensados") : "", a.escondidas ? relQt(a.escondidas, "escondido", "escondidos") + " pelo filtro de disciplinas" : "", a.fundidos ? relQt(a.fundidos, "assunto ligado", "assuntos ligados") + " entre editais, contado uma vez" : ""].filter(Boolean);
  if (fora.length) n.push("fora da lista: " + fora.join("; "));
  if (a.atraso) n.push("trilha atrasada " + relH(a.atraso.min) + " = " + relH(a.atraso.esperado) + " pedidas até ontem menos " + relH(a.atraso.naTrilha) + " feitas na trilha" + (a.atraso.fora ? "; " + relH(a.atraso.fora) + " foram de estudo fora dela" : ""));
  const caem = new Set();
  ((a.reparte && a.reparte.dias) || []).forEach((d) => { for (let k = d.ini; k < d.fim; k++) caem.add(k); });
  if (a.reparte && caem.size < L.length) n.push(relQt(L.length - caem.size, "tópico não cabe", "tópicos não cabem") + " em nenhum dia desta semana, pela cota de cada dia");
  /* o que deveria bater */
  if (Math.abs(relSoma(L) - S.metaMin) > 1) ck.push("a soma dos tópicos (" + relH(relSoma(L)) + ") não bate com as horas planejadas (" + relH(S.metaMin) + ")");
  const cotas = S.dias.filter((d) => d.estudo && d.iso >= a.dia).reduce((x, d) => x + d.previstoMin, 0), pede = S.faltaMin + ((S.dias.find((d) => d.iso === a.dia) || {}).feitoMin || 0);
  if (S.diasRestantes && !S.naoCabeMin && Math.abs(cotas - pede) > 7) ck.push("as cotas de hoje em diante somam " + relH(cotas) + ", e o que falta fazer é " + relH(pede));
  if (minH > (a.cotaHoje || 0) + 10 && nH > 1) ck.push("Hoje tem " + relH(minH) + " de tópicos para " + relH(a.cotaHoje) + " de cota (o último passa do dia e continua amanhã)");
  return { n, ck, filtro: ["aba: Agenda", hubPref("vista", "lista") === "semana" ? "visão Semana" : "visão Lista", relQt((a.editais || []).length, "edital", "editais") + " na agenda"] };
}

function relFichaPlano(e) {
  const n = [], ck = [], { plano, r, cfg, s } = plPlanoDe(e), d = (r.disciplinas || []).filter((x) => !x.inativa).length;
  n.push(relQt(d, "disciplina", "disciplinas") + " e " + relQt(plano.total, "tópico", "tópicos") + " = as linhas com @ e com + do texto do plano");
  n.push(relQt(plano.feitos, "tópico estudado", "tópicos estudados") + "; " + plano.peso.pctFeito + "% do peso = o peso dos estudados ÷ o peso de todos (por isso pode ser 0% com algum estudado)");
  const hg = hrGrade() ? Math.round(hrHorasEdital(e, cfg) * 100) / 100 : 0, h = hg || Number(($("edHorasSlider") || {}).value) || edHorasDaFase(cfg), res = typeof dagReservaMin === "function" ? dagReservaMin(e) || 0 : 0;
  if (s.dias != null) n.push(relQt(s.dias, "dia", "dias") + " até a prova = da data de hoje até a do edital");
  const sim = montarPlano(lerEdital(($("editalTexto") || {}).value || e.texto || ""), { horas: h, horasFase: true, prova: edProvaDaBancada(r), feitos: e.progresso || {} });
  if (sim.semanas != null) n.push("com " + h + "h por semana: " + (sim.fora.length ? relQt(sim.fora.length, "tópico não cabe", "tópicos não cabem") + " até a prova; precisaria de " + sim.horasNecessarias + "h" : "todos os " + sim.fila.length + " cabem até a prova") + " (as horas do controle, vezes as semanas que faltam)");
  if (res) {
    n.push("a agenda usa " + relH(h * 60 - res) + " deste edital: as " + h + "h menos " + relH(res) + " reservadas para a discursiva. O controle desta aba não desconta a reserva");
    if (!sim.fora.length && (plano.fora || []).length) ck.push("esta aba diz que tudo cabe, mas com a reserva da discursiva " + relQt(plano.fora.length, "tópico não cabe", "tópicos não cabem"));
  }
  const D = panoramaDisciplinas(plano), soma = D.reduce((x, y) => x + (Number(y.fatia) || 0), 0);
  if (D.length) n.push("quanto cada disciplina vale: " + (plano.fatiaExata ? "pelas questões do edital" : "estimado pelos pesos, porque falta o número de questões") + "; as fatias somam " + Math.round(soma) + "%");
  if (D.length && Math.abs(soma - 100) > D.length) ck.push("as fatias das disciplinas somam " + Math.round(soma) + "%, e não 100%");
  return { n, ck, filtro: ["aba: Plano"] };
}

function relFichaDiag(e) {
  const n = [], ck = [], D = pnDiagnostico(e), { plano } = plPlanoDe(e), B = (plano.blocos || []).filter((b) => b.minPct !== null && b.minPct !== undefined);
  const abaixo = B.filter((b) => b.abaixo).length, risco = typeof edDiagRiscos !== "undefined" ? edDiagRiscos : 0;
  n.push("o número na aba Diagnóstico (" + risco + ") = blocos da prova com nota mínima em risco");
  B.forEach((b, i) => n.push("bloco " + (i + 1) + ": " + b.pct + "% coberto, corte em " + b.minPct + "%: " + (b.abaixo ? "abaixo" : b.apertado ? "apertado" : "acima") + ". “Coberto” é o peso do que foi estudado, não o acerto; acerto medido em " + relQt(b.acertoAmostra || 0, "questão", "questões")));
  const c = {};
  D.riscos.forEach((x) => { c[x.tipo] = (c[x.tipo] || 0) + 1; });
  n.push(relQt(D.riscos.length, "risco", "riscos") + " no diagnóstico, " + D.riscos.filter((x) => x.grave).length + " graves: " + (Object.keys(c).map((k) => k.replace(/_/g, " ") + (c[k] > 1 ? " ×" + c[k] : "")).join(", ") || "nenhum"));
  n.push(D.esforco.topicosPct + "% dos tópicos e " + D.esforco.pesoPct + "% do peso estudados: se o primeiro passa muito do segundo, o tempo foi para o que vale menos");
  const p = hubPortasPintar();
  if (p) n.push("Pontos fracos: " + p.v + " em vermelho e " + relQt(p.venc, "revisão vencida", "revisões vencidas") + ", contados por tópico pelo Domínio");
  n.push("Análise do estudo: " + relH(minutosDaSemana()) + " nesta semana, pelo diário, de todos os editais" + (p && p.atraso ? "; " + relH(p.atraso.min) + " atrás da trilha" : ""));
  const r = D.tempo.ritmo;
  n.push(r ? "ritmo real: " + relH(r.referenciaMinSemana) + " por semana, em " + relQt(r.semanasFechadas, "semana fechada", "semanas fechadas") + "; o plano pede " + relH(D.tempo.planejadoMinSemana) : "sem ritmo real: ainda não há semana fechada no diário");
  if (abaixo > risco) ck.push("há " + abaixo + " blocos abaixo do corte, e a aba mostra " + risco);
  return { n, ck, filtro: ["aba: Diagnóstico"] };
}

REL_FICHAS["pagina:edital"] = () => {
  const e = edAberto(), porta = typeof portaVistaAtual === "function" ? portaVistaAtual() : "";
  if (porta) return { n: [], ck: [], filtro: ["vista aberta: " + (porta === "fracos" ? "Pontos fracos" : "Panorama da prova")] };
  if (edAbaAtual === "agenda") return relFichaAgenda();
  if (!e) { const L = piaEditais(), g = {}; L.forEach((x) => { const k = edSituacao(x).grupo; g[k] = (g[k] || 0) + 1; }); return { n: [relQt(L.length, "edital", "editais") + " = " + (Object.keys(g).map((k) => g[k] + " em “" + k + "”").join(" + ") || "nenhum")], ck: [], filtro: ["lista de editais"] }; }
  return edAbaAtual === "diag" ? relFichaDiag(e) : relFichaPlano(e);
};
