/* =====================================================================
 * O PLANO PELOS COMANDOS (v19.309.0): a agenda e o diagnóstico, só leitura
 *
 * POR QUE EXISTE. O agente produzia material (cartões, resumos, questões) sem ver o que o app calcula: o que a agenda
 * põe hoje, onde o diagnóstico aponta risco. Podia caprichar no assunto errado e ainda entregar "proposta bem feita".
 * Estes dois comandos devolvem o MESMO cálculo da tela, em dados, para ele escolher onde trabalhar.
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ pnAgenda, pnItem          a última pintura da agenda, item a item │
 * │ plano.agenda              o comando: meta da semana, hoje, depois │
 * │ pnDiagnostico, pnRiscos   o plano do edital, como o Raio-X o monta │
 * │ plano.diagnostico         o comando: prova, tempo, disciplinas…   │
 * │ pnContextoIA              o trecho do pedido de "🤖 Pedir à IA"   │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. NENHUMA CONTA NOVA. plano.agenda lê a lista que a pessoa vê (hubUltimaAgenda); plano.diagnostico monta o plano
 *     como o Raio-X (plPlanoDe) e usa as funções do painel (panoramaDisciplinas, plSinais, edRiscoDiscursiva,
 *     diagnosticoPlano, edConfPendencias, domNiveisDoEdital, hubRitmoReal). Número diferente da tela é defeito.
 *  2. LER NÃO MUDA NADA: nem proposta, nem dado salvo.
 *  3. CADA RISCO VEM COM A FRASE QUE A PESSOA LÊ e com os números por trás dela (dados).
 * ===================================================================== */

function pnHoje() { return typeof hojeISO === "function" ? hojeISO() : new Date().toISOString().slice(0, 10); }
function pnEditais() { return typeof editais !== "undefined" && Array.isArray(editais) ? editais : []; }
function pnNomeEd(e) { return e ? e.nome || (lerEdital(e.texto || "").cfg || {}).concurso || "" : ""; }
function pnNum(x) { return x === null || x === undefined || x === "" || isNaN(Number(x)) ? null : Number(x); }

/* ---------------- a agenda ---------------- */
/* a última pintura; pinta de novo se não há, se é de outro dia ou se veio de antes desta versão (sem as linhas) */
function pnAgenda() {
  const a = typeof hubUltimaAgenda !== "undefined" ? hubUltimaAgenda : null;
  if (!a || !Array.isArray(a.linhas) || a.dia !== pnHoje()) hubPintarAgenda();
  const b = typeof hubUltimaAgenda !== "undefined" ? hubUltimaAgenda : null;
  if (!b || !Array.isArray(b.linhas)) throw new Error(t("pn_sem_agenda"));
  return b;
}
/* um item, com o que a linha da tela diz: o tipo, o tempo, o porquê e o ramo por onde começar */
function pnItem(i) {
  let porque = "", tipo = i.ehRevisao ? "revisao" : "novo", comeca = "";
  try { porque = edPorque(i, true); } catch (e) {}
  try { tipo = fdTipo(i); } catch (e) {}
  try { comeca = fdComecePor(i); } catch (e) {}
  const f = i.porque && i.porque.fatia != null && i.porque.fatia !== "" ? i.porque.fatia : i.fatiaDisc;
  return { edital: String(i.edital), concurso: i.editalNome || "", disciplina: i.disciplina || "", topico: i.nome || i.titulo || "",
    chave: i.chave || "", tipo, minutos: Number(edMinSemana(i)) || 0, valeNaProva: pnNum(f), porque, comecePor: comeca || "",
    /* a trava de corte: a disciplina ganhou mais presença na semana porque o bloco dela está em risco (a tela diz o mesmo) */
    reforco: i.trava ? t("ed_trava", { b: i.travaBloco || "?" }) : "",
    semanaDaTrilha: i.semana || null, tambemEm: (i.tambem || []).map((x) => String(x.edital)) };
}

eacComando("plano.agenda", {
  titulo: "Ver a agenda de hoje e da semana",
  descricao: "A agenda que a pessoa vê: a meta da semana (prevista, feita, o que falta e cada dia) e os tópicos de HOJE e de DEPOIS, NESTA SEMANA, na ordem da tela. Cada item traz o tipo (novo, revisao, vencida, fraco, andamento), o dia sugerido (diaSugerido: a data em que ele cai na visão Semana, pela cota de cada dia; null = não cabe nesta semana), os minutos, quanto a disciplina vale na prova (%), o porquê e o ramo por onde começar. A meta é a da agenda inteira, mesmo filtrando um edital. Só leitura.",
  esquema: { type: "object", properties: {
    edital: { type: "string", description: "id (de editais.listar): só os itens dele. Sem ele: a agenda inteira." },
    periodo: { type: "string", enum: ["hoje", "semana"], description: "hoje: só o que cabe na cota de hoje. Sem ele: a semana." },
  } },
  simular: ({ edital, periodo }) => {
    const dia = pnHoje();
    if (edital && !pnEditais().some((e) => String(e.id) === String(edital))) throw new Error("edital não encontrado: " + edital);
    const ativos = pnEditais().filter((e) => edSituacao(e).grupo !== "encerrado");
    const vazio = (aviso) => ({ dia, aviso, editais: [], semana: null, cotaHojeMin: 0, atraso: null, hoje: [], depois: periodo === "hoje" ? undefined : [], total: 0 });
    if (!ativos.length) return vazio(t(pnEditais().length ? "pn_ag_encerrados" : "pn_ag_sem_edital"));
    const a = pnAgenda();
    const naAgenda = (a.editais || []).map(String);
    if (edital && naAgenda.indexOf(String(edital)) < 0) return vazio(t("pn_ag_fora", { e: pnNomeEd(pnEditais().find((e) => String(e.id) === String(edital))) }));
    const S = hubSemanaDeEstudo(dia);
    /* (19.311.0) o dia de cada posição da lista, pela mesma repartição da visão Semana */
    const rep = a.reparte || edRepartirSemana(a.linhas, S.dias, a.nHoje || 0, a.cotaHoje || 0);
    const diaDe = {};
    (rep.dias || []).forEach((d) => { for (let k = d.ini; k < d.fim; k++) diaDe[k] = d.iso; });
    const comDia = (x) => Object.assign(pnItem(x.i), { diaSugerido: diaDe[x.k] || null },
      x.i.partes ? { partes: x.i.partes.map((p) => ({ data: p.iso, minutos: p.min })) } : {});
    const itens = a.linhas.map((i, k) => ({ i, k, hoje: k < (a.nHoje || 0) })).filter((x) => !edital || String(x.i.edital) === String(edital));
    const hoje = itens.filter((x) => x.hoje).map(comDia);
    const depois = periodo === "hoje" ? undefined : itens.filter((x) => !x.hoje).map(comDia);
    return {
      dia,
      editais: naAgenda.map((id) => { const e = pnEditais().find((x) => String(x.id) === id); let res = 0; try { res = e && typeof dagReservaMin === "function" ? dagReservaMin(e) || 0 : 0; } catch (x) {} return { id, nome: pnNomeEd(e), reservaDiscursivaMin: res }; }),
      semana: { inicio: S.semana.ini, fim: S.semana.fim, metaMin: S.metaMin, feitoMin: S.feitoMin, faltaMin: S.faltaMin, porDiaNecessarioMin: S.porDiaNecessario,
        dias: S.dias.map((d) => ({ data: d.iso, dia: d.cod, estudo: d.estudo, estado: d.estado, previstoMin: d.previstoMin, feitoMin: d.feitoMin,
          horarios: d.faixas ? d.faixas.map((f) => f.ini + "-" + f.fim) : undefined })) },
      cotaHojeMin: a.cotaHoje || 0,
      atraso: a.atraso ? { min: a.atraso.min, foraDaTrilhaMin: a.atraso.fora } : null,
      hoje, depois, total: hoje.length + (depois ? depois.length : 0),
      naoCabemNaSemana: itens.filter((x) => !diaDe[x.k]).length,
      aviso: !a.nHoje && itens.length ? t("pn_ag_hoje_vazio") : "",
    };
  },
});

/* ---------------- o diagnóstico ---------------- */
function pnRisco(L, tipo, grave, frase, dados) { L.push({ tipo, grave: !!grave, frase, dados: dados || null }); }
function pnRiscos(o) {
  const { e, plano, r, pan, rd, rr, ficha } = o;
  const L = [];
  /* zerar elimina e há disciplina sem nenhum tópico estudado: é a eliminação mais barata de evitar */
  if (ficha.zerar === "elimina") {
    const zero = pan.filter((d) => !d.feitos).map((d) => d.nome);
    if (zero.length) pnRisco(L, "zerar", true, t("pn_r_zerar", { n: zero.length, l: zero.join(", ") }), { disciplinas: zero });
  }
  (plano.blocos || []).filter((b) => b.minPct !== null && b.minPct !== undefined && (b.abaixo || b.apertado)).forEach((b) => pnRisco(L, "bloco", !!b.abaixo,
    t(b.abaixo ? "pn_r_bloco_abaixo" : "pn_r_bloco_apertado", { b: b.nome || "?", m: b.minPct, c: b.pct }),
    { bloco: b.nome || "", cortePct: b.minPct, coberturaPct: b.pct, acertoPct: pnNum(b.acerto), questoes: b.acertoAmostra || 0, disciplinas: (b.disciplinas || []).slice() }));
  if (rd && (rd.abaixo || rd.apertado)) pnRisco(L, "discursiva", !!rd.abaixo, t(rd.abaixo ? "pn_r_disc_abaixo" : "pn_r_disc_apertado", { m: rd.minPct, c: rd.cobertura }),
    { minimoPct: rd.minPct, coberturaPct: rd.cobertura, disciplinas: rd.disciplinas });
  if (rd && rd.semTreino) pnRisco(L, "discursiva_treino", false, t("pn_r_disc_treino"), { treinos4Semanas: 0 });
  try { diagnosticoPlano(r, plano).forEach((x) => pnRisco(L, "plano_" + x.id, x.grave, x.msg, x.dado || null)); } catch (x) {}
  const pctTop = plano.total ? Math.round((plano.feitos / plano.total) * 100) : 0;
  if (plano.feitos >= 5 && pctTop - plano.peso.pctFeito >= 10)
    pnRisco(L, "esforco_desalinhado", false, t("ed_desalinhado", { top: pctTop, peso: plano.peso.pctFeito }), { topicosPct: pctTop, pesoPct: plano.peso.pctFeito });
  if (rr && rr.semanas >= 2 && plano.porSemana && rr.ref < plano.porSemana * 0.75)
    pnRisco(L, "ritmo", false, t("pn_r_ritmo", { r: horasTexto(rr.ref), p: horasTexto(plano.porSemana) }), { ritmoMinSemana: rr.ref, planejadoMinSemana: plano.porSemana });
  const fora = (plano.fora || []).length;
  if (fora) pnRisco(L, "nao_cabe", false, t("pn_r_fora", { n: fora }), { topicos: fora });
  const lac = lacunasCriticas(plano, 5);
  if (lac.length) pnRisco(L, "peso_alto_parado", false, t("pn_r_lacunas", { l: lac.map((i) => i.disciplina + " › " + i.nome).join("; ") }),
    { topicos: lac.map((i) => ({ disciplina: i.disciplina, topico: i.nome, chave: i.chave })) });
  const venc = (plano.itens || []).filter((i) => i.feito && i.venceu).length;
  if (venc) pnRisco(L, "revisoes_vencidas", false, t("pn_r_vencidas", { n: venc }), { revisoes: venc });
  let pend = [];
  try { pend = edConfPendencias(r, plano, e.id) || []; } catch (x) { pend = []; }
  if (pend.length) pnRisco(L, "estimativa", false, t("pn_r_estimativa", { l: pend.map((k) => t("pn_pend_" + k)).join(", ") }), { falta: pend });
  /* o grave primeiro; entre iguais, a ordem acima */
  return L.map((x, k) => ({ x, k })).sort((a, b) => (b.x.grave - a.x.grave) || a.k - b.k).map((y) => y.x);
}
function pnDiagnostico(e) {
  const { plano, r, s } = plPlanoDe(e);
  const pan = panoramaDisciplinas(plano);
  const diario = (typeof edDiario !== "undefined" && edDiario) || [];
  const banco = (typeof qsBanco !== "undefined" && qsBanco) || [];
  let sin = [], rd = null, rr = null, dom = null;
  try { sin = plSinais(plano, diario, banco); } catch (x) { sin = []; }
  try { rd = edRiscoDiscursiva(plano, e.id); } catch (x) { rd = null; }
  try { rr = hubRitmoReal(); } catch (x) { rr = null; }
  try { dom = typeof domNiveisDoEdital === "function" ? domNiveisDoEdital(e.id) : null; } catch (x) { dom = null; }
  const ficha = typeof gcFichaDoTexto === "function" ? gcFichaDoTexto(e.texto || "") : {};
  const eq = plano.recente && plano.recente.total >= ED_RECENTE_MIN ? plano.equilibrio || [] : [];
  const niveis = (nome) => {
    if (!dom) return null;
    const c = {};
    Object.keys(dom.porTopico).forEach((k) => { const x = dom.porTopico[k]; if (x.disciplina === nome) c[x.nivel] = (c[x.nivel] || 0) + 1; });
    return c;
  };
  const disciplinas = pan.map((d) => {
    const si = sin.find((x) => x.disciplina === d.nome) || {}, q = eq.find((x) => x.disciplina === d.nome);
    return { nome: d.nome, valeNaProva: pnNum(d.fatia), pesoEstudadoPct: d.pesoFeito, pesoRevisadoPct: d.pesoRevisado, faltaPct: d.lacuna,
      topicos: d.total, estudados: d.feitos, pesoAltoNuncaEstudado: d.altaIntocada,
      questoes: { feitas: si.qFeitas || 0, acertoPct: si.pct == null ? null : si.pct, anotadoPct: si.pctAnotado == null ? null : si.pctAnotado },
      dominio: niveis(d.nome),
      recente: q ? { minutos: q.min, tempoPct: q.tempo, provaPct: q.prova, desvio: q.desvio } : null,
      revisoesVencidas: d.itens.filter((i) => i.feito && i.venceu).length };
  });
  const pctTop = plano.total ? Math.round((plano.feitos / plano.total) * 100) : 0;
  return {
    edital: { id: e.id, nome: pnNomeEd(e) },
    prova: { data: s.prova || "", dias: s.dias === undefined ? null : s.dias, fase: plano.fase ? plano.fase.nome || "" : "", passou: !!plano.vencida },
    tempo: { planejadoMinSemana: plano.porSemana || 0, topicosQueNaoCabem: (plano.fora || []).length,
      ritmo: rr && rr.semanas ? { mediaMinSemana: rr.min, ultimas2MinSemana: rr.ult2, referenciaMinSemana: rr.ref, tendencia: rr.tendencia, semanasFechadas: rr.semanas } : null },
    esforco: { topicosPct: pctTop, pesoPct: plano.peso.pctFeito },
    zerarElimina: ficha.zerar ? ficha.zerar === "elimina" : null,
    discursiva: rd ? { pontos: rd.pontos, valeNaNotaPct: rd.share, minimoPct: rd.minPct, coberturaPct: rd.cobertura, treinos4Semanas: rd.treinos, disciplinas: rd.disciplinas } : null,
    disciplinas,
    riscos: pnRiscos({ e, plano, r, pan, rd, rr, ficha }),
  };
}

eacComando("plano.diagnostico", {
  titulo: "Ver o diagnóstico do plano",
  descricao: "O diagnóstico do plano de um edital, com os números da tela: a prova (data, dias), o tempo (planejado contra o ritmo real), esforço contra peso, cada disciplina (quanto vale na prova, quanto do peso foi estudado e revisado, o que falta, tópicos de peso alto nunca estudados, acertos nas questões, domínio por cor, tempo recente) e os riscos, do grave para o leve, cada um com a frase que a pessoa lê e os dados. Comece por aqui para escolher onde trabalhar. Só leitura.",
  esquema: { type: "object", properties: { edital: { type: "string", description: "id (de editais.listar). Sem ele: o aberto, ou o primeiro." } } },
  simular: ({ edital }) => pnDiagnostico(eacEditalObrigatorio(edital)),
});

/* ---------------- o trecho do pedido de "🤖 Pedir à IA" ---------------- */
/* o que o plano diz da disciplina e do tópico pedidos, para a IA de fora calibrar o material (vazio se não há dado) */
function pnContextoIA(ctx) {
  try {
    const e = ctx && ctx.editalId ? eacEditalPorId(ctx.editalId) : null;
    if (!e) return "";
    const D = pnDiagnostico(e);
    const d = D.disciplinas.find((x) => edNormalizar(x.nome) === edNormalizar(ctx.disciplina));
    if (!d) return "";
    const L = [t("pn_ia_tit")];
    L.push("- " + t("pn_ia_disc", { d: d.nome, v: d.valeNaProva == null ? "?" : d.valeNaProva, e: d.pesoEstudadoPct }));
    L.push("- " + (d.questoes.acertoPct == null ? t("pn_ia_sem_q") : t("pn_ia_q", { a: d.questoes.acertoPct, n: d.questoes.feitas })));
    let nv = null;
    try { nv = domNivelDoTopico(e.id, ctx.disciplina, ctx.topico); } catch (x) { nv = null; }
    if (nv && nv.nivel) L.push("- " + t("pn_ia_nivel", { n: t("dom_n_" + nv.nivel) }));
    const grave = D.riscos.find((x) => x.grave && JSON.stringify(x.dados || "").indexOf(d.nome) >= 0);
    if (grave) L.push("- " + t("pn_ia_risco", { f: grave.frase }));
    L.push(t("pn_ia_uso"));
    return L.join("\n");
  } catch (x) {
    try { reg("ERRO", "pedir à IA: o trecho do plano falhou", (x && x.message) || String(x)); } catch (y) {}
    return "";
  }
}

if (typeof module !== "undefined" && module.exports) module.exports = { pnAgenda, pnItem, pnDiagnostico, pnRiscos, pnContextoIA };
