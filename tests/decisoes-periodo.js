/* =====================================================================
 * DECISÕES — COPIAR/BAIXAR SÓ AS ÚLTIMAS 24 H OU OS ÚLTIMOS 7 DIAS, NA HORA LOCAL (19.229.0)
 *
 * O histórico inteiro passa de 400 decisões (meio megabyte) e quase sempre só interessa o que acabou de
 * acontecer. E as datas saíam em UTC: uma decisão das 21h59 de 1º/12 (Brasília) aparecia como 02/12 00:59.
 *
 * O QUE PRECISA SER VERDADE:
 *  1. "24h" e "7d" levam só as decisões do período (pelo instante, não pelo dia do calendário); o
 *     cabeçalho diz o período, desde quando, quantas há no aparelho, e as contagens por regra são as
 *     DO PERÍODO. "tudo" é o de sempre (com as contagens já dobradas).
 *  2. A tela mostra o seletor com a contagem de cada período; o padrão é "24h"; a escolha muda o texto
 *     dos dois botões e fica lembrada neste aparelho.
 *  3. Sem nada no período, avisa em vez de copiar um arquivo só com o cabeçalho.
 *  4. A hora é a local: "gerado"/"desde" no cabeçalho (com o fuso), "quando" em cada decisão, a data na
 *     lista da tela e a do nome do arquivo baixado. O "q" de cada registro continua o ISO de sempre.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const achar = (el, pred, acc) => {
    acc = acc || [];
    Array.from((el && el.children) || []).forEach((c) => { if (pred(c)) acc.push(c); achar(c, pred, acc); });
    return acc;
  };
  const porId = (el, id) => achar(el, (c) => c.id === id)[0];
  const conduzir = async (api, aceitar) => {
    for (let i = 0; i < 25; i++) { await Promise.resolve(); try { api._uiFechar(aceitar); } catch (e) {} }
    await new Promise((r) => setTimeout(r, 5));
  };
  const iniciar = () => { const r = rodar(); r.api.matIniciar(); r.api.leiIniciar(); return r.api; };
  const base = (o) => Object.assign({ area: "colagem", regra: "colagem.pagina", lei: "Lei 1/2020", motivo: "teste",
    decisao: "aceitou", proposta: { acao: "tirar", linhas: [{ linha: 1, texto: "x" }] } }, o || {});
  const H = 3600 * 1000;
  const p2 = (x) => String(x).padStart(2, "0");
  const localDe = (ms) => { const d = new Date(ms); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()) + " " + p2(d.getHours()) + ":" + p2(d.getMinutes()) + ":" + p2(d.getSeconds()); };

  /* três decisões: 2 h atrás (regra A), 3 dias atrás (regra B), 20 dias atrás (regra C) */
  const montar = () => {
    const api = iniciar();
    const agora = Date.now();
    api.decRegistrar(base({ regra: "colagem.cabecalho", decisao: "recusou" }));
    api.decRegistrar(base({ regra: "colagem.grafia" }));
    api.decRegistrar(base({ regra: "colagem.pagina" }));
    const L = api.decLer();
    L[0].q = new Date(agora - 20 * 24 * H).toISOString();
    L[1].q = new Date(agora - 3 * 24 * H).toISOString();
    L[2].q = new Date(agora - 2 * H).toISOString();
    return { api, agora };
  };

  {
    const { api, agora } = montar();
    ok(api.decDoPeriodo("24h").length === 1 && api.decDoPeriodo("7d").length === 2 && api.decDoPeriodo("tudo").length === 3,
      "P1 o periodo conta pelo instante: 1 em 24 h, 2 em 7 dias, 3 no todo");
    const l24 = api.decExportar("24h", agora).split("\n");
    const c24 = JSON.parse(l24[0]);
    ok(l24.length === 3 && c24.registros === 1 && c24.periodo === "24h" && c24.totalNoAparelho === 3,
      "P1a 24h: cabecalho + 1 decisao, com o periodo e o total do aparelho: " + JSON.stringify({ n: l24.length, r: c24.registros, p: c24.periodo, t: c24.totalNoAparelho }));
    ok(c24.regras.length === 1 && c24.regras[0].regra === "colagem.pagina" && JSON.parse(l24[1]).regra === "colagem.pagina",
      "P1b as contagens por regra sao as DO PERIODO: " + JSON.stringify(c24.regras.map((r) => r.regra)));
    const c7 = JSON.parse(api.decExportar("7d", agora).split("\n")[0]);
    ok(c7.registros === 2 && c7.regras.length === 2 && c7.periodo === "7d", "P1c 7d: as duas decisoes da semana");
    const ct = JSON.parse(api.decExportar("tudo", agora).split("\n")[0]);
    ok(ct.registros === 3 && ct.regras.length === 3 && !("periodo" in ct) && !("totalNoAparelho" in ct), "P1d tudo: o historico inteiro, sem campo de periodo");
    ok(JSON.parse(api.decExportar().split("\n")[0]).registros === 3, "P1e sem periodo, exportar leva tudo (como antes)");
    /* um registro sem data legivel nao entra nas 24 h */
    api.decLer()[2].q = "";
    ok(api.decDoPeriodo("24h").length === 0 && api.decDoPeriodo("tudo").length === 3, "P1f registro sem data fica fora de 24h/7d");
  }

  {
    /* a tela: o seletor, o padrao, os botoes e a escolha lembrada */
    const { api } = montar();
    api.decAbrir();
    const px = api.$("decPeriodo");
    const b24 = porId(px, "btnDecP_24h"), b7 = porId(px, "btnDecP_7d"), bt = porId(px, "btnDecP_tudo");
    ok(!!b24 && !!b7 && !!bt, "P2 o seletor tem 24h, 7 dias e tudo");
    ok(/últimas 24 h \(1\)/.test(b24.textContent) && /últimos 7 dias \(2\)/.test(b7.textContent) && /tudo \(3\)/.test(bt.textContent),
      "P2a cada opcao diz quantas decisoes leva: " + [b24.textContent, b7.textContent, bt.textContent].join(" | "));
    ok(/mat-ligado/.test(b24.className) && !/mat-ligado/.test(b7.className), "P2b o padrao e' 24 h");
    ok(api.$("btnDecCopiar").textContent === "copiar últimas 24 h" && api.$("btnDecBaixar").textContent === "baixar últimas 24 h (.jsonl)",
      "P2c os botoes dizem o periodo: " + api.$("btnDecCopiar").textContent);
    const t24 = api.decCopiar();
    ok(JSON.parse(t24.split("\n")[0]).registros === 1, "P2d copiar sem argumento leva o periodo escolhido (24 h)");
    b7.onclick();
    ok(api.decPeriodoAtual() === "7d" && api.lojaLer("eac_dec_periodo") === "7d", "P2e escolher 7 dias fica lembrado neste aparelho");
    ok(api.$("btnDecCopiar").textContent === "copiar últimos 7 dias" && /mat-ligado/.test(porId(api.$("decPeriodo"), "btnDecP_7d").className),
      "P2f o botao e a selecao acompanham a escolha");
    ok(JSON.parse(api.decCopiar().split("\n")[0]).registros === 2 && JSON.parse(api.decBaixar().split("\n")[0]).registros === 2,
      "P2g copiar e baixar levam os 7 dias");
    porId(api.$("decPeriodo"), "btnDecP_tudo").onclick();
    ok(JSON.parse(api.decCopiar().split("\n")[0]).registros === 3 && api.$("btnDecCopiar").textContent === "copiar histórico todo",
      "P2h tudo leva o historico inteiro");
    ok(api.decDefinirPeriodo("ontem") === false && api.decPeriodoAtual() === "tudo", "P2i periodo desconhecido e' recusado");
  }

  {
    /* nada no periodo: avisa e nao copia */
    const api = iniciar();
    api.decRegistrar(base());
    api.decLer()[0].q = new Date(Date.now() - 10 * 24 * H).toISOString();
    api.decAbrir();
    const r = api.decCopiar("24h");
    const msg = api.$("uiModalMsg").textContent || "";
    ok(r === "" && /Nenhuma decisão nas últimas 24 horas/.test(msg), "P3 sem nada em 24 h, avisa em vez de copiar: " + msg.slice(0, 80));
    await conduzir(api, true);
    ok(api.decBaixar("7d") === "" && /Nenhuma decisão nos últimos 7 dias/.test(api.$("uiModalMsg").textContent || ""), "P3a o mesmo para baixar 7 dias");
    await conduzir(api, true);
    ok(JSON.parse(api.decCopiar("tudo").split("\n")[0]).registros === 1, "P3b tudo continua copiando");
  }

  {
    /* a hora local */
    const { api, agora } = montar();
    const meiaNoiteUtc = Date.UTC(2026, 11, 2, 0, 59, 16);
    ok(api.decLocal(meiaNoiteUtc) === localDe(meiaNoiteUtc), "P4 decLocal usa a hora do aparelho: " + api.decLocal(meiaNoiteUtc));
    ok(api.decLocal(meiaNoiteUtc, true) === localDe(meiaNoiteUtc).slice(0, 10), "P4a so a data, tambem local");
    if (new Date(meiaNoiteUtc).getTimezoneOffset() !== 0)
      ok(api.decLocal(meiaNoiteUtc) !== "2026-12-02 00:59:16", "P4b fora do UTC, a hora mostrada nao e' a UTC");
    const lin = api.decExportar("7d", agora).split("\n");
    const cab = JSON.parse(lin[0]);
    ok(cab.gerado === localDe(agora) && cab.desde === localDe(agora - 7 * 24 * H) && /^UTC[+-]\d\d:\d\d$/.test(cab.fuso),
      "P4c gerado e desde na hora local, com o fuso: " + JSON.stringify({ g: cab.gerado, d: cab.desde, f: cab.fuso }));
    const d1 = JSON.parse(lin[1]);
    const ks = Object.keys(d1);
    ok(d1.quando === localDe(Date.parse(d1.q)) && /Z$/.test(d1.q) && ks.indexOf("quando") === ks.indexOf("q") + 1,
      "P4d cada decisao traz \"quando\" local logo depois do \"q\" (que continua ISO): " + d1.quando);
    ok(api.decDataCurta(d1.q) === localDe(Date.parse(d1.q)).slice(0, 16), "P4e a lista da tela mostra a hora local");
    api.decAbrir();
    ok(api.$("decLista").textContent.indexOf(localDe(Date.parse(api.decLer()[2].q)).slice(0, 16)) >= 0, "P4f e ela aparece na tela");
  }

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
