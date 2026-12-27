/* =====================================================================
 * O DIA PESADO E O REGISTRO DE UM DIA QUE JÁ PASSOU (19.347.0; dia-pesado.js, regDia… em edital-ui.js)
 *
 * O QUE PRECISA SER VERDADE:
 *  D1. o aviso só existe quando o que ficou para trás deixou o dia pesado; semana em dia, começo de semana e horários ligados: nada;
 *  D2. num domingo com a semana sem registro, ele está logo abaixo dos sete dias, no lugar do "Trilha atrasada" do pé;
 *  D3. fechar vale para o dia, e a conta da agenda não muda;
 *  D4. "Registrar outro dia" abre o registro com a busca à vista e SEM dia: sem escolher, não grava;
 *  D5. o registro de ontem entra em ontem (diário, na ordem dos dias, e a marca do tópico), e a cota de hoje encolhe;
 *  D6. o futuro e a data pela metade não valem; o registro comum continua sendo de hoje;
 *  D7. um registro antigo não puxa para trás a marca mais nova, e o desfazer tira só ele;
 *  D8. com vários tópicos, todos vão para o mesmo dia, e o desfazer tira todos;
 *  D9. os textos existem nas duas línguas.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

/* sempre num domingo ao meio-dia: a semana vai de segunda a domingo */
async function testes() {
  const Real = Date, alvo = new Real(2030, 0, 13, 12, 0, 0).getTime(), salto = alvo - Real.now();
  global.Date = class extends Real {
    constructor(...a) { super(...(a.length ? a : [Real.now() + salto])); }
    static now() { return Real.now() + salto; }
  };
  try { return await conferir(); } finally { global.Date = Real; }
}
async function conferir() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const HOJE = "2030-01-13", ONTEM = "2030-01-12", SEG = "2030-01-07", TER = "2030-01-08";
  const EDITAL = ["# Alfa | prova: 2030-06-01 | horas: 39", "@ Contabilidade :: 5", "+ PCASP :: 5", "+ Balanço :: 4", "+ Receita :: 4", "+ Despesa :: 3",
    "@ Português :: 3", "+ Crase :: 3", "+ Regência :: 2", "+ Verbos :: 2", "@ Direito :: 4", "+ Licitações :: 5", "+ Contratos :: 4"].join("\n");
  const novo = () => {
    const { api } = rodar();
    api.matIniciar(); api.edIniciar(); api.hubIniciar();
    ["eac_ag_pesado_fechado", "eac_estudo_grade", "eac_edital_diario", "eac_ag_editais_ocultos"].forEach((k) => api.loja.removeItem(k));
    api.loja.setItem("eac_estudo_dias", "7");
    api.diarioPor([]);
    const a = api.edCriar("Alfa", EDITAL);
    a.criado = "2029-12-01T12:00:00";
    api.hubAbrirEdital(a.id);
    api.edAbaDefinir("agenda");
    api.hubRender();
    return { api, a };
  };
  const cotaHoje = (api) => api.hubSemanaDeEstudo(HOJE).dias.find((d) => d.iso === HOJE).previstoMin;

  /* ---- D1: quando avisa ---- */
  {
    const { api } = novo();
    const S = (feitos, meta, extra) => {
      const dias = [7, 8, 9, 10, 11, 12, 13].map((n, k) => ({ iso: "2030-01-" + String(n).padStart(2, "0"), cod: "x" + n, estudo: true, feitoMin: feitos[k] || 0, previstoMin: 0 }));
      return Object.assign({ metaMin: meta, dias, cota(h) {
        const antes = dias.filter((d) => d.iso < h).reduce((a, d) => a + d.feitoMin, 0), r = dias.filter((d) => d.iso >= h);
        r.forEach((d) => { d.previstoMin = Math.ceil(Math.max(0, meta - antes) / r.length); });
        return this;
      } }, extra);
    };
    const sit = (f, meta, h, desde, extra) => api.dpSituacao(S(f, meta, extra).cota(h), h, desde);
    const p = sit([], 2340, HOJE);
    ok(p && p.min === 2340 && p.normal === 334 && p.n === 1 && p.ehHoje && p.antes === 0 && !p.nova, "D1a domingo com a semana vazia: " + JSON.stringify(p));
    ok(sit([334, 334, 334, 334, 334, 334], 2340, HOJE) === null, "D1b semana em dia não tem aviso");
    ok(sit([], 2340, SEG) === null, "D1c na segunda nada ficou para trás");
    ok(sit([], 420, HOJE) && sit([60, 60, 60, 60], 420, HOJE) === null, "D1d pouco tempo não é dia pesado");
    const sx = sit([], 2340, "2030-01-11");
    ok(sx && sx.n === 3 && sx.min === 780, "D1e na sexta, os três dias que restam: " + JSON.stringify(sx));
    ok(sit([], 2340, HOJE, "", { grade: {} }) === null, "D1f com horários por dia não há aviso");
    ok(sit([], 2340, HOJE, HOJE).nova === true && sit([], 2340, HOJE, TER).nova === false, "D1g a agenda que nasceu hoje é outra história");
    ok(sit([0, 0, 0, 0, 0, 0, 2200], 2340, HOJE) === null, "D1h o que já foi feito hoje desconta");
  }

  /* ---- D2 e D3: na tela ---- */
  {
    const { api } = novo();
    const av = api.$("agDiaPesado"), antes = cotaHoje(api);
    ok(av && av.textContent.indexOf(api.horasTexto(antes)) >= 0 && antes >= 240, "D2a o aviso diz quanto ficou em hoje: " + antes + " · " + (av && av.textContent));
    ok(av && /nenhum estudo/.test(av.textContent), "D2b e por quê");
    const cx = av && av.parentNode && av.parentNode.parentNode, F = cx ? Array.from(cx.children) : [];
    const pos = F.indexOf(av && av.parentNode);
    ok(pos > 0 && /ed-ag-semana/.test(F[pos - 1].className), "D2c logo abaixo dos sete dias: " + (F[pos - 1] || {}).className);
    ok(!api.$("hubTrilhaAtraso") || !api.$("hubTrilhaAtraso").parentNode || !/Trilha atrasada/.test(cx.textContent), "D2d sem dizer duas vezes no pé");
    ok(api.$("btnDpRegistrar").className === "btn-min" && api.$("btnDpHorarios").className === "btn-min", "D2e botões secundários: o azul é o da primeira tarefa");
    api.$("btnDpHorarios").onclick();
    ok(api.$("dlgHorarios").open === true, "D2f o segundo botão abre Meus horários");
    api.$("btnDpFechar").onclick();
    ok(!/dp-aviso/.test(JSON.stringify(Array.from(api.$("edAgendaTopo").children).map(function f(c) { return [c.className, Array.from(c.children || []).map(f)]; }))) && cotaHoje(api) === antes, "D3a fechar some com o aviso e não mexe na conta");
    ok(api.loja.getItem("eac_ag_pesado_fechado") === HOJE, "D3b e vale só para hoje");
  }

  /* ---- D4 e D5: registrar um dia que passou ---- */
  {
    const { api, a } = novo();
    const cota0 = cotaHoje(api);
    api.$("btnDpRegistrar").onclick();
    ok(api.$("dlgRegistro").open === true && api.regDiaIso() === "", "D4a abre sem dia escolhido");
    ok(api.$("regSomarBusca").hidden === false && api.$("regDiaData").hidden === false && api.$("regDiaData").max === HOJE, "D4b com a busca do tópico e a data à vista");
    ok(Array.from(api.$("regSomarSug").children).length === 3 && /falta o dia/.test(api.regRodapeTexto()), "D4b2 três sugestões, para o dia caber na tela, e o rodapé diz o que falta: " + api.regRodapeTexto());
    ok(api.$("regDiaSel").children.length === 7, "D4c os sete dias da semana até hoje: " + api.$("regDiaSel").children.length);
    api.$("regMinutos").value = "120";
    await api.$("btnRegEstudo").onclick();
    ok(api.diarioAtual().length === 0 && api.$("dlgRegistro").open === true && /Escolha o dia/.test(api.$("regDiaNota").textContent), "D4d sem o dia não grava");
    const it = api.regAtualLer();
    api.regDiaDefinir(SEG);
    ok(/seg 07\/01/.test(api.regRodapeTexto()) && api.$("regDiaSel").children[6].getAttribute("aria-pressed") === "true", "D4e o rodapé diz o dia: " + api.regRodapeTexto());
    await api.$("btnRegEstudo").onclick();
    const D = api.diarioAtual();
    ok(D.length === 1 && D[0].d === SEG && D[0].m === 120, "D5a entra na segunda: " + JSON.stringify(D[0]));
    ok((a.progresso || {})[it.chave] && (a.progresso || {})[it.chave].d === SEG || api.edProgresso[it.chave].d === SEG, "D5b a marca do tópico também é da segunda");
    ok(cotaHoje(api) <= cota0 - 120, "D5c o domingo encolhe com o que foi registrado: " + cota0 + " → " + cotaHoje(api));
    /* outro, de hoje, e depois um de terça: o diário fica na ordem dos dias */
    const abrir = (disc, nome) => api.abrirRegistro({ disciplina: disc, nome, chave: api.matChave(disc, nome), minutos: 30 });
    abrir("Português", "Crase"); api.$("regMinutos").value = "30"; api.confirmarRegistro("feito");
    abrir("Português", "Regência"); api.$("regMinutos").value = "30"; api.regDiaDefinir(TER); api.confirmarRegistro("feito");
    ok(api.diarioAtual().map((x) => x.d).join() === [SEG, TER, HOJE].join(), "D5d na ordem dos dias: " + api.diarioAtual().map((x) => x.d).join());
    api.edDesfazerUltimoRegistro();
    ok(api.diarioAtual().map((x) => x.n).join() === [it.nome, "Crase"].join() && !api.edProgresso[api.matChave("Português", "Regência")], "D5e o desfazer tira o de terça, que não é o último da lista");
  }

  /* ---- D6: o dia ---- */
  {
    const { api } = novo();
    api.abrirRegistro({ disciplina: "Português", nome: "Crase", chave: api.matChave("Português", "Crase"), minutos: 30 });
    ok(api.regDiaIso() === HOJE && api.$("regDiaData").hidden === true && api.$("regDiaSel").children.length === 3 && !/\/01/.test(api.regRodapeTexto()), "D6a o registro comum é de hoje, com três botões");
    ["2030-01-14", "0002-01-07", "2030-02-31", "abc", ""].forEach((v) => ok(api.regDiaDefinir(v) === "", "D6b " + v + " não é um dia que passou"));
    ok(api.regDiaDefinir(HOJE) === null && api.regDiaDefinir(ONTEM) === ONTEM, "D6c hoje e ontem valem");
    api.$("btnRegDiaOutro").onclick();
    ok(api.$("regDiaData").hidden === false && api.regDiaIso() === ONTEM, "D6d abrir os outros dias não perde a escolha");
    api.edMarcar({ disciplina: "Português", nome: "Verbos", chave: api.matChave("Português", "Verbos"), minutos: 30 }, "feito", { minutos: 10, dia: "2030-01-20" }, true);
    ok(api.diarioAtual()[0].d === HOJE, "D6e o futuro nunca é gravado");
    api.abrirRegistro({ disciplina: "Português", nome: "Crase", chave: api.matChave("Português", "Crase"), minutos: 30 });
    ok(api.regDiaIso() === HOJE, "D6f a janela seguinte volta para hoje");
  }

  /* ---- D7: a marca mais nova fica ---- */
  {
    const { api } = novo();
    const ch = api.matChave("Português", "Crase"), it = () => ({ disciplina: "Português", nome: "Crase", chave: ch, minutos: 30 });
    const M = api.edMarcaNova;
    ok(M({ e: "feito", d: HOJE }, "feito", SEG).d === HOJE && JSON.stringify(M({ e: "revisado", d: HOJE }, "revisado", SEG)) === JSON.stringify({ e: "revisado", d: HOJE, n: 2 })
      && M({ e: "feito", d: HOJE }, "revisado", SEG).e === "feito" && M({ e: "feito", d: SEG }, "revisado", HOJE).e === "revisado", "D7a a marca mais nova vale");
    api.abrirRegistro(it()); api.$("regMinutos").value = "30"; api.confirmarRegistro("feito");
    const antes = JSON.stringify(api.edProgresso[ch]);
    api.abrirRegistro(it()); api.$("regMinutos").value = "45"; api.regDiaDefinir(SEG); api.confirmarRegistro("feito");
    ok(JSON.stringify(api.edProgresso[ch]) === antes && api.diarioAtual().map((x) => x.d).join() === [SEG, HOJE].join(), "D7b a marca continua a de hoje");
    api.edDesfazerUltimoRegistro();
    ok(JSON.stringify(api.edProgresso[ch]) === antes && api.diarioAtual().length === 1 && api.diarioAtual()[0].d === HOJE, "D7c o desfazer tira o antigo e deixa o de hoje");
  }

  /* ---- D8: vários tópicos ---- */
  {
    const { api } = novo();
    api.abrirRegistro({ disciplina: "Português", nome: "Crase", chave: api.matChave("Português", "Crase"), minutos: 30 });
    const o = api.regPlanoItens().find((x) => x.nome === "Verbos");
    ok(!!o, "D8 o teste precisa do tópico Verbos");
    if (o) api.regSomarTopico(o);
    api.$("regMinutos").value = "60"; api.regDiaDefinir(TER); api.confirmarRegistro("feito");
    const D = api.diarioAtual();
    ok(D.length === 2 && D.every((x) => x.d === TER && x.g === D[0].g), "D8a os dois na terça: " + JSON.stringify(D.map((x) => [x.n, x.d])));
    api.edDesfazerUltimoRegistro();
    ok(api.diarioAtual().length === 0, "D8b o desfazer tira os dois");
  }

  /* ---- D9: textos ---- */
  {
    const { api } = rodar(), i = require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "i18n.js"), "utf8");
    const ks = new Set(Array.from(i.matchAll(/^ {2}"((?:dp_|ed_reg_dia_)[a-z0-9_]*)":/gm), (x) => x[1]));
    ok(ks.size === 20, "D9a chaves achadas: " + ks.size);
    ks.forEach((k) => ["pt", "en"].forEach((l) => { api.setLanguage(l); ok(api.t(k) && api.t(k) !== k, "D9 falta " + k + " em " + l); }));
    api.setLanguage("pt");
  }
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
