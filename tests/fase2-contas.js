/* =====================================================================
 * AS CONTAS DA SEGUNDA FASE E DO RITMO (19.304.0)
 *
 * O RELATO: o diagnóstico de um edital com a objetiva já feita. A fatia da prova dividia por todas as disciplinas da
 * objetiva, a agenda "reforçava" tudo por um corte que já tinha passado, o ritmo dizia "5h05, subindo" a quem fez 3h num
 * mês, e o modo mandava consolidar 1% de estudo.
 *
 * O QUE PRECISA SER VERDADE:
 *  F1. na 2ª fase, só contam as disciplinas que caem nela (fatia, relatório, cobertura, domínio), e a fatia se diz suposta;
 *  F2. os cortes por bloco da objetiva não valem mais na 2ª fase;
 *  R1. o ritmo conta as semanas sem estudo; "subindo" com a última zerada não existe;
 *  M1. "consolidar" sem base estudada tem outro nome e outra orientação;
 *  D1. objetiva e discursiva no mesmo dia não são duas fases.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const somar = (iso, d) => { const x = new Date(iso + "T12:00:00"); x.setDate(x.getDate() + d); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const h0 = new Date();
  const HOJE = h0.getFullYear() + "-" + String(h0.getMonth() + 1).padStart(2, "0") + "-" + String(h0.getDate()).padStart(2, "0");
  const dia = (d) => somar(HOJE, d);
  const linhas = (nome, k, d) => Array.from({ length: k }, (_, i) => "+ " + nome + " " + (i + 1) + " :: 3 :: cai" + (i < d ? " !d" : ""));
  /* quatro disciplinas com o número de questões; só duas caem na discursiva */
  const texto = (p1, p2) => ["# SEFAZ | prova: " + p1 + " | horas: 20"].concat(p2 ? ["# fase 2: Discursivas | prova: " + p2 + " | horas: 20"] : [],
    ["# discursiva | pontos: 40 | objetiva: 100 | minimo: 50% | disciplinas: Dados; Auditoria", "& Basicos | minimo: 40%",
      "@ Lingua :: 30q"], linhas("Lingua", 10, 0), ["@ Leis :: 30q"], linhas("Leis", 10, 0), ["& Especificos | minimo: 40%", "@ Dados :: 30q"], linhas("Dados", 10, 5), ["@ Auditoria :: 10q"], linhas("Auditoria", 10, 5)).join(NL);
  const abrir = (p1, p2, progresso) => {
    const { api } = rodar();
    api.matIniciar(); api.edIniciar(); api.hubIniciar();
    const e = api.edCriar("SEFAZ", texto(p1, p2));
    if (progresso) { e.progresso = progresso; api.edProgressoDefinir(progresso); }
    return { api, e, r: api.lerEdital(e.texto) };
  };

  /* F1 e F2 */
  {
    const { api, e, r } = abrir(dia(-1), dia(20));
    const p1 = api.montarPlano(r, { fase: 1 }), p = api.montarPlano(r, {});
    ok(p1.fatia.Dados === 30 && p1.fatia.Auditoria === 10 && Object.keys(p1.fatia).length === 4 && !p1.fatiaSuposta, "F1 na 1ª fase, as quatro: " + JSON.stringify(p1.fatia));
    ok(p.fase.so2 && Object.keys(p.fatia).sort().join() === "Auditoria,Dados" && p.fatia.Dados === 75 && p.fatia.Auditoria === 25, "F1a na 2ª, só as duas que caem, somando 100: " + JSON.stringify(p.fatia));
    ok(p.fatiaSuposta === true, "F1b e a fatia se diz suposta");
    ok(p1.blocos.length === 2 && p.blocos.length === 0, "F2 os cortes por bloco só na 1ª: " + p1.blocos.length + "/" + p.blocos.length);
    ok(!p.fila.some((i) => i.emRisco || /corte/.test(JSON.stringify(i.motivos || ""))), "F2a nenhum tópico reforçado por risco de corte");
    api.panoramaDisciplinas(p, r).forEach((d) => ok(d.lacuna <= p.fatia[d.nome] && d.lacuna > 0, "F1c o que falta de " + d.nome + " não passa do que ela vale: " + d.lacuna + " de " + p.fatia[d.nome]));
    const rel = [].concat(api.plRelatorioDiagnostico(p, r, e.id)).join(NL);
    ok(/fatia: SUPOSICAO/.test(rel) && !/fatia: EXATA/.test(rel), "F1d o relatório diz que é suposição");
    ok(/fora da 2a fase[^\n]*Lingua, Leis/.test(rel) && !rel.split(NL).some((l) => /Lingua/.test(l) && !/fora da 2a fase/.test(l)), "F1e e tira da tabela as que já passaram");
    ok(/os cortes por bloco eram da objetiva/.test(rel), "F2b e explica a falta dos cortes");
    ok(/fatia: EXATA/.test(api.plRelatorioDiagnostico(p1, r, e.id)), "F1f na 1ª fase, continua exata");
    ok(api.covFaseDe(e) === 2, "F1g a fase em que o edital está");
    const nomes = (m) => m.disciplinas.map((d) => d.nome + ":" + Math.round(d.pesoPct)).sort().join();
    ok(nomes(api.covDoEdital(e, [])) === "Auditoria:25,Dados:75", "F1h a cobertura abre na 2ª fase, com a mesma fatia: " + nomes(api.covDoEdital(e, [])));
    ok(nomes(api.covDoEdital(e, [], { fase: 1 })).indexOf("Dados:30") >= 0, "F1i e a 1ª continua ao alcance: " + nomes(api.covDoEdital(e, [], { fase: 1 })));
    ok(nomes(api.domDoEdital(e)) === "Auditoria:25,Dados:75", "F1j o domínio também: " + nomes(api.domDoEdital(e)));
    ok(/Dados:30.*Lingua:30/.test(nomes(api.domDoEdital(e, { fase: 1 }))), "F1k e a 1ª, pedida: " + nomes(api.domDoEdital(e, { fase: 1 })));
    const cob = api.aeCoberturaModelo(e);
    ok(cob.lista.map((x) => x.nome).sort().join() === "Auditoria,Dados", "F1l a análise do estudo só com as da 2ª fase: " + cob.lista.map((x) => x.nome).join());
    api.hubAbrirEdital(e.id); api.agdAba("agenda"); api.hubRender();
    const tx = api.$("edAgendaTopo").textContent;
    ok(!/risco de corte/.test(tx) && /Dados/.test(tx), "F2c nem na agenda");
    ok(/Automático: Primeira passada/.test(tx) && !/Automático: Consolidar/.test(tx), "M1 o automático sem base se chama primeira passada: " + (tx.match(/Automático[^)]*\)/) || [])[0]);
  }
  {
    const { api, e } = abrir(dia(30), dia(50));
    ok(api.covFaseDe(e) === 1 && api.covDoEdital(e, []).disciplinas.length === 4, "F1m antes da objetiva, tudo na 1ª fase");
  }

  /* R1: o ritmo (segunda a domingo; "hoje" é quarta, 16/12/2026) */
  {
    const { api } = rodar();
    api.matIniciar(); api.edIniciar(); api.hubIniciar();
    const H = "2026-12-16";
    const D = (o) => Object.keys(o).map((d) => ({ d, m: o[d], a: "feito" }));
    const rel = api.edRitmoSemanas(D({ "2026-11-02": 180, "2026-11-09": 164, "2026-11-16": 430, "2026-11-30": 180, "2026-12-15": 300 }), H);
    ok(rel.lista.map((x) => x.min).join() === "430,0,180,0" && rel.min === 153 && rel.semanas === 4, "R1 as quatro últimas fechadas, com as zeradas e sem a atual: " + JSON.stringify(rel));
    const irr = api.edRitmoSemanas(D({ "2026-11-02": 180, "2026-11-30": 180 }), H);
    ok(irr.min === 45 && irr.ult2 === 90 && irr.tendencia === "irregular" && irr.ref === 45, "R1a a última zerada não é subida, e vale a média: " + JSON.stringify(irr));
    const sobe = api.edRitmoSemanas(D({ "2026-11-16": 60, "2026-11-23": 60, "2026-11-30": 300, "2026-12-07": 300 }), H);
    ok(sobe.tendencia === "subindo" && sobe.ref === 300 && sobe.min === 180, "R1b a subida de verdade continua: " + JSON.stringify(sobe));
    const cai = api.edRitmoSemanas(D({ "2026-11-16": 300, "2026-11-23": 300, "2026-11-30": 60, "2026-12-07": 60 }), H);
    ok(cai.tendencia === "caindo" && cai.ref === 60, "R1c a queda também: " + JSON.stringify(cai));
    const parou = api.edRitmoSemanas(D({ "2026-10-19": 400, "2026-10-26": 400 }), H);
    ok(parou.semanas === 8 && parou.min === 100 && parou.tendencia === "caindo", "R1d quem parou há um mês é medido em oito semanas, não some: " + JSON.stringify(parou));
    const novo = api.edRitmoSemanas(D({ "2026-12-07": 300 }), H);
    ok(novo.semanas === 1 && novo.min === 300 && novo.tendencia === "estavel", "R1e quem começou na semana passada não leva zeros de antes: " + JSON.stringify(novo));
    ok(api.edRitmoSemanas([], H).semanas === 0 && api.edRitmoSemanas([{ d: "?", m: 90 }, { d: "2026-12-07", m: 90, a: "pendente" }], H).semanas === 0, "R1f sem registro válido, sem ritmo");
    /* o mesmo número no diagnóstico e na agenda */
    const diario = [{ d: dia(-14), m: 180, a: "feito" }, { d: dia(-42), m: 180, a: "feito" }];
    const r = api.lerEdital(texto(dia(30), ""));
    api.edDiarioDefinir(diario);
    ok(api.ritmoDoPlano(api.montarPlano(r, {}), diario).observadoMin === api.hubRitmoReal().min && api.hubRitmoReal().min === 45, "R1g o Diagnóstico e a agenda dão o mesmo ritmo: " + api.hubRitmoReal().min);
    const hojeSo = api.ritmoDoPlano(api.montarPlano(r, {}), [{ d: HOJE, m: 50, a: "feito" }]);
    ok(hojeSo.observadoMin === 50 && hojeSo.semanasComRegistro === 1, "R1h quem começou hoje já vê o que fez: " + JSON.stringify(hojeSo.observadoMin));
    const L = api.edMapaLeitura;
    ok(typeof L === "function", "R1i a leitura do mapa existe");
    ["pt", "en"].forEach((g) => { api.setLanguage(g); ok(api.t("hub_tend_irregular") !== "hub_tend_irregular" && api.t("ed_mp_leit_tend_irregular", { u: "1h" }).indexOf("1h") > 0, "R1j o texto do irregular em " + g); });
  }

  /* R1: o aviso compara com as horas do edital de prova mais próxima, em qualquer ordem de cadastro */
  for (const ordem of [0, 1]) {
    const { api } = rodar();
    api.matIniciar(); api.edIniciar(); api.hubIniciar();
    const cria = [["Longe", dia(90), 30], ["Perto", dia(25), 41]];
    if (ordem) cria.reverse();
    cria.forEach(([nome, p, h]) => api.edCriar(nome, ["# " + nome + " | prova: " + p + " | horas: " + h, "@ Materia " + nome + " :: 5"].concat(linhas("T" + nome, 40, 0)).join(NL)));
    api.edDiarioDefinir([14, 21, 28, 35].map((k) => ({ d: dia(-k), m: 60, a: "feito" })));
    api.agdAba("agenda"); api.hubRender();
    const m = api.$("edAgendaTopo").textContent.match(/Ritmo: [^▾]*/);
    ok(m && /41h do plano/.test(m[0]), "R2 (" + ordem + ") o aviso usa as horas do edital mais próximo: " + (m && m[0]));
  }

  /* M1 */
  {
    const { api, r } = abrir(dia(-1), dia(15));
    const p = api.montarPlano(r, { modos: { geral: "auto", disc: {} } });
    ok(p.semBase === true && p.modoSugerido === "consolidar" && p.itens.every((i) => i.modoSemBase), "M1a perto da prova, sem estudo: sem base");
    const q = api.montarPlano(r, { modos: { geral: "consolidar", disc: {} } });
    ok(q.semBase && q.itens.every((i) => !i.modoSemBase), "M1b quem escolheu consolidar vê consolidar");
    const feitos = {};
    p.itens.slice(0, 3).forEach((i) => { feitos[i.chave] = { e: "feito", d: dia(-3) }; });
    const c = api.montarPlano(r, { feitos });
    ok(c.peso.pctFeito >= 20 && !c.semBase, "M1c com 20% do peso estudado, há o que consolidar: " + c.peso.pctFeito);
    ok(!api.montarPlano(api.lerEdital(texto(dia(80), "")), {}).semBase, "M1d longe da prova, não se fala nisso");
    ok(api.edModoNome("consolidar", true) === "passada" && api.edModoNome("consolidar", false) === "consolidar" && api.edModoNome("avancar", true) === "avancar", "M1e só o consolidar muda de nome");
    /* a orientação da reta final */
    const m = api.aeModelo({ diario: [], banco: [], regs: {}, metaMin: 0, agora: Date.now(), periodo: "30" });
    const reta = (plano, dias) => { try { const x = api.aeOrientacoes({ m, T: null, D: null, diasProva: dias == null ? 15 : dias, plano }).find((y) => /Reta final/i.test(y.tit)); return x ? x.txt : ""; } catch (err) { return "ERRO " + err.message; } };
    ok(/primeira passada/.test(reta(p)) && /escreva desde já/.test(reta(p)) && !/Revise/.test(reta(p)), "M2 sem base na 2ª fase: primeira passada e escrita: " + reta(p));
    ok(/Revise/.test(reta(c)) && /prova agora é escrita/.test(reta(c)), "M2a com base na 2ª fase: revisar e escrever: " + reta(c));
    const obj = api.montarPlano(api.lerEdital(texto(dia(15), "")), {});
    ok(/primeira passada/.test(reta(obj)) && !/escreva/.test(reta(obj)), "M2b na objetiva, sem falar de escrita: " + reta(obj));
    ok(/Revise/.test(reta(null)) && !/escrita/.test(reta(null)), "M2c sem plano, o texto de sempre: " + reta(null));
    ok(reta(p, 40) === "", "M2d longe da prova, nada");
  }

  /* D1 */
  {
    const p1 = dia(60);
    const { api, e, r } = abrir(p1, p1);
    ok(!api.edTemFase2(r.cfg) && api.edTemFase2({ prova: "2027-01-01", fase2: { prova: "2027-01-20" } }) && !api.edTemFase2({ prova: "2027-01-01" }), "D1 fase 2 é só em outra data");
    const p = api.montarPlano(r, {});
    ok(p.fase.n === 1 && !p.fase.temFase2 && !!p.discursiva, "D1a uma fase só, com a discursiva dentro dela");
    ok(!api.dsDiasProva(e).separada && api.dsDiasProva(e).prova === p1, "D1b sem data própria: " + JSON.stringify(api.dsDiasProva(e)));
    ok(!api.dsDiscursivaDe(e).dc.fase2, "D1c nem no cadastro da discursiva");
    api.hubAbrirEdital(e.id);
    ok(api.$("edProvaRot").textContent === "Data da prova", "D1d e a data da prova é uma: " + api.$("edProvaRot").textContent);
    const o = abrir(dia(30), dia(50));
    ok(o.api.dsDiasProva(o.e).separada && o.api.dsDiscursivaDe(o.e).dc.fase2.prova === dia(50), "D1e em datas diferentes, continua separada");
  }
  falhas.quantas = n;
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
