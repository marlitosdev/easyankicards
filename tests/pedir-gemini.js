/* =====================================================================
 * O GEMINI FAZENDO OS PEDIDOS DENTRO DO APP (19.330.0) — docs/pedir-gemini.js, docs/pedidos.js
 *
 * O QUE PRECISA SER VERDADE:
 *  G1. Pedir manda só o que serve, com as palavras da pessoa; o que vem vira proposta ligada ao pedido, e nada entra no
 *      material. A linha diz o que veio.
 *  G2. Pedido de material sem o tópico do edital não sai: o app diz o que falta.
 *  G3. A pergunta: a resposta fica na linha, em texto simples; a agenda e os números só vão quando a pergunta é sobre o estudo.
 *  G4. O limite do dia: a linha diz, os outros esperam sem gastar tentativa, e "Tentar de novo" continua de onde parou.
 *      Virado o dia do Google, o pedido volta à lista e é feito sem a pessoa pedir de novo.
 *  G5. O limite do minuto, o servidor ocupado e a queda: o app espera e tenta de novo sozinho.
 *  G6. Fora do formato: pergunta mais uma vez, e só. G7. Resposta cortada: pede a continuação uma vez.
 *  G8. Cancelar para na hora e tira da lista; o que já chegou continua em Para conferir.
 *  G9. A mesma linha por copiar e colar, de onde parou, em qualquer IA.
 *  G10. Revisar cartões, avaliar repetidos e as leis que faltam, pelos mesmos comandos de um agente.
 *  G11. A página fechou no meio: continua sozinha, sem repetir o que já entregou. Duas abas não fazem o mesmo pedido.
 *  G12. Desligar o uso ou apagar a chave para tudo. Sem o "Entendi", nada sai.
 *  G13. O Claude não pega o que é da vez do Gemini; o que falhou, pode. O texto, a resposta e a chave não vão ao registro.
 *  G14. O defeito que a conferência achou volta uma vez para o próprio Gemini.
 *  G15. "Escolher os detalhes": o mesmo pedido vai ao Gemini, com o botão azul nele.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");
const CHAVE = "AQ.TesteFalsa-0000_1111.2222aaaa";
const DF = "Direito Financeiro";
const LONGA = " Ela existe para proteger o equilíbrio das contas do ente e vale para todos, sem distinção de porte ou de receita.";
const card = (f, v) => f + " :: " + (v || "É a operação em que o ente toma dinheiro emprestado e assume o dever de devolver com juros.") + LONGA + "\n+ Saiba mais — quem autoriza é a lei, e o controle cabe ao tribunal de contas.";
const deCartoes = (tp, L, d) => "TOPICO: " + (d || DF) + " › " + tp + "\n[CARTOES]\n" + L.join("\n") + "\n[/CARTOES]";

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const daqui = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
  const cria = async (o) => {
    const P = Object.assign({}, o), ws = [], dormiu = [];
    class W { constructor() { this.idas = []; ws.push(this); } send(x) { this.idas.push(JSON.parse(x)); } close() {} }
    /* as esperas passam na hora, e ficam anotadas; o prazo da consulta (minutos) não dispara */
    const r = rodar({ WebSocket: W, lojaInicial: P.loja || {}, setTimeout: (f, ms) => { dormiu.push(ms); if (typeof f === "function" && (ms || 0) < 60000) setImmediate(f); return 1; } });
    const { api, janela } = r, el = (id) => janela.document.getElementById(id);
    let copias = [];
    api.bkAntesLojaDefinir({ ler: async () => copias, gravar: async (l) => { copias = l; } });
    const fila = P.fila || { lista: [], ler: async () => JSON.parse(JSON.stringify(fila.lista)), gravar: async (l) => { fila.lista = JSON.parse(JSON.stringify(l)); } };
    api.estLojaDefinir(fila);
    /* um Gemini de mentira: responde com a lista de respostas, ou com o que a função mandar */
    const g = { idas: [], resp: [], sempre: null, corpo: (i) => { const c = g.idas[i < 0 ? g.idas.length + i : i]; return c ? c.contents[c.contents.length - 1].parts[0].text : ""; } };
    janela.fetch = async (u, op) => {
      const corpo = JSON.parse(op.body); g.idas.push(corpo);
      let x = g.resp.length ? g.resp.shift() : g.sempre;
      if (typeof x === "function") x = await x(corpo, op);
      if (x instanceof Error) throw x;
      if (x === undefined || x === null) throw new Error("o teste não esperava esta pergunta");
      if (typeof x === "string") x = { status: 200, json: { candidates: [{ finishReason: "STOP", content: { parts: [{ text: x }] } }] } };
      return { ok: x.status === 200, status: x.status, json: async () => x.json };
    };
    api.matIniciar(); api.edIniciar(); api.hubIniciar(); api.masIniciar(); api.pmIniciar(); api.cncIniciar(); await api.estIniciar(); api.piaIniciar(); api.pdIniciar(); api.jeiIniciar();
    if (P.edital) api.edCriar("Edital", P.edital.join("\n"));
    else if (!P.loja) api.edCriar("ISS", ["# ISS | prova: " + daqui(60) + " | horas: 20", "@ " + DF + " :: 5", "+ Receita pública orçamentária :: 5", "+ Crédito público :: 3", "+ Despesa pública :: 3", "+ Restos a pagar :: 2"].join("\n"));
    if (!P.cru) { api.vzGuardarChave(CHAVE); api.jeiAceitar(true); api.jeiGravar("gemini"); }
    let w = null, seq = 0;
    const claude = async (nome, args) => {
      if (!w) { api.pmLigar(true); w = ws[ws.length - 1]; w.onopen(); w.onmessage({ data: JSON.stringify({ t: "ola", versao: "19.326.0", conversas: [{ id: "c1", nome: "Claude Code", pasta: "", versao: "19.326.0" }] }) }); }
      const id = "q" + (++seq);
      w.onmessage({ data: JSON.stringify({ t: "executar", id, nome, args: args || {}, conversa: "c1", simular: false }) });
      for (let i = 0; i < 2000; i++) { const x = w.idas.find((y) => y.t === "resposta" && y.id === id); if (x) return x.resposta; await new Promise((s) => setImmediate(s)); }
      throw new Error("sem resposta: " + nome);
    };
    const ate = async (fn, n) => { for (let i = 0; i < (n || 3000) && !fn(); i++) await new Promise((s) => setImmediate(s)); return !!fn(); };
    const parado = () => ate(() => !api.pgFoiAgora());      /* a volta inteira, e não só o pedido da vez */
    const L = () => api.pdLer(), est = (i) => api.pdEstado(L()[i]);
    const pede = async (txt) => { el("pdTexto").value = txt; el("pdTexto").oninput(); const f = await api.pdAdd(); await parado(); return f; };
    const props = () => api.estPendentes(), linha = (i) => el("pdP_" + L()[i].id).textContent, stt = (i) => el("pdEst_" + L()[i].id).textContent;
    /* só o que está na linha AGORA: na bancada, um botão trocado continua achável pelo id */
    const acha = (no, id) => { if (!no) return null; if (no.id === id) return no; for (const c of Array.from(no.children || [])) { const x = acha(c, id); if (x) return x; } return null; };
    const bt = (i, pre) => acha(el("pdP_" + L()[i].id), pre + "_" + L()[i].id);
    const log = () => api.registroAtual().map((x) => JSON.stringify(x)).join("\n");
    return { r, api, janela, el, bt, g, L, est, pede, props, linha, stt, log, parado, ate, claude, fila, dormiu, loja: () => { const o = {}; for (let i = 0; i < janela.localStorage.length; i++) { const k = janela.localStorage.key(i); o[k] = janela.localStorage.getItem(k); } return o; } };
  };
  const cota = (dia) => ({ status: 429, json: { error: { message: "Resource exhausted", details: dia === "" ? [] : [{ violations: [{ quotaId: dia ? "GenerateRequestsPerDayPerProjectPerModel-FreeTier" : "GenerateRequestsPerMinutePerProjectPerModel-FreeTier" }] }].concat(dia ? [] : [{ retryDelay: "7s" }]) } } });
  const tres = (x) => [x, x, x];      /* uma recusa por modelo tentado */

  /* ---- G1 ---- */
  {
    const z = await cria(), { api, el, g, L } = z;
    await api.pdAbrir();
    ok(el("dlgPedidos").open && el("pdMandar").hidden && el("btnPdAdd").textContent === "Pedir" && el("btnPdOutra").textContent === "Escolher os detalhes", "G1a a janela do Gemini");
    const antes = api.cqTexto(api.matChave(DF, "Crédito público"));
    let durante = "";
    g.resp = [() => { durante = z.stt(0) + "|" + /A resposta chega aqui/.test(el("pdMsg").textContent) + "|" + !!z.bt(0, "btnPgCancelar") + "|" + !!z.bt(0, "btnPdTirar"); return deCartoes("Crédito público", [card("O que é crédito público?"), card("Quem autoriza a operação de crédito?")]); }];
    ok(await z.pede("5 cartões de crédito público"), "G1b não pediu");
    ok(g.idas.length === 1 && /5 cartões de crédito público/.test(g.corpo(0)) && /valem mais do que as regras/.test(g.corpo(0)) && /Tópico: Crédito público/.test(g.corpo(0)) && /não há material/.test(g.corpo(0)), "G1c a pergunta: " + g.corpo(0).slice(0, 200));
    ok(/^Gemini fazendo… \d+ s\|true\|true\|false$/.test(durante), "G1d enquanto faz: " + durante);
    ok(z.props().length === 1 && z.props()[0].pedido === L()[0].id && z.props()[0].autor.tipo === "gemini" && z.props()[0].itens.length === 2, "G1e a proposta: " + JSON.stringify(z.props().map((p) => [p.pedido, p.autor, p.itens.length])));
    ok(el("pdMsg").hidden && !el("pdMsg").textContent, "G1n a resposta chegou e a tela ainda diz que vai chegar: " + el("pdMsg").textContent);
    ok(z.est(0) === "pronto" && z.stt(0) === "✓ Pronto: 2 cartões" && z.bt(0, "btnPdVer").textContent === "Conferir", "G1f a linha: " + z.linha(0));
    ok(z.props()[0].itens.every((it) => it.avisos.some((a) => a.c === "sem_fonte")), "G1g o que veio da memória da IA não levou o alerta");
    ok(api.cqTexto(api.matChave(DF, "Crédito público")) === antes, "G1h entrou no material sem o aceite");
    ok(z.log().indexOf(CHAVE) < 0 && !/crédito público\?|5 cartões de crédito/.test(z.log()) && /pedido pronto/.test(z.log()), "G13a o texto ou a chave foram para o registro");
    ok(api.pdConta().fila === 0 && api.pdConta().prontos === 1, "G1i a conta do menu: " + JSON.stringify(api.pdConta()));
    await api.pdConferir(L()[0].id);
    ok(el("dlgEsteira").open && !el("dlgPedidos").open, "G1j Conferir não levou à proposta");
  }
  /* com resumo guardado, ele é a fonte; o ramo de vários tópicos anda um por vez */
  {
    const z = await cria(), { api, el, g, L } = z;
    api.matGravar(api.matChave(DF, "Despesa pública"), "A despesa pública tem fases. ".repeat(20), { disciplina: DF, topico: "Despesa pública" });
    await api.pdAbrir();
    g.sempre = (c) => { const tp = /TOPICO: [^›]+› (.+)/.exec(c.contents[0].parts[0].text)[1]; return deCartoes(tp, [card("Pergunta sobre " + tp + "?")]); };
    el("btnPdSug_0").onclick(); await z.parado();
    ok(L()[0].alvos.length === 3 && g.idas.length === 3 && z.props().length === 3 && z.stt(0) === "✓ Pronto: 3 cartões", "G1k os três tópicos: " + g.idas.length + " " + z.linha(0));
    ok(!/O QUE A PESSOA PEDIU/.test(g.corpo(0)), "G1l o rótulo da sugestão foi como se ela tivesse escrito");
    const d = g.idas.map((x) => x.contents[0].parts[0].text).find((x) => /Tópico: Despesa pública/.test(x)) || "";
    ok(/A despesa pública tem fases/.test(d) && !/não há material/.test(d), "G1m não usou o resumo que ela tem");
  }

  /* ---- G2 ---- */
  {
    const z = await cria(), { api, el, g, L } = z;
    await api.pdAbrir();
    ok(!(await z.pede("10 cartões de botânica")) && !L().length && !g.idas.length && /Não achei o tópico no edital/.test(el("pdMsg").textContent), "G2a saiu sem tópico: " + el("pdMsg").textContent);
    el("pdTexto").value = "cartões de despesa pública"; el("pdTexto").oninput();
    ok(!/vai como escrevi/.test(el("pdEntendi").textContent), "G2b ofereceu 'nenhum destes', que com o Gemini não tem para onde ir");
  }

  /* ---- G3 ---- */
  {
    const z = await cria(), { api, el, g, L } = z;
    await api.pdAbrir();
    g.resp = ["## Hoje\n**Comece** por Receita pública.\n* depois, Crédito público\n```\nfim\n```"];
    await z.pede("O que devo estudar hoje e por quê?");
    ok(/A AGENDA DELA/.test(g.corpo(0)) && /OS NÚMEROS E OS RISCOS/.test(g.corpo(0)) && g.corpo(0).length < 40000, "G3a faltaram os dados do estudo");
    ok(z.est(0) === "pronto" && L()[0].resposta === "Hoje\nComece por Receita pública.\n• depois, Crédito público\n\nfim" && /Comece por Receita/.test(z.linha(0)) && !z.props().length, "G3b a resposta: " + JSON.stringify(L()[0].resposta));
    ok(z.stt(0) === "Pronto" && !/Nenhum item chegou/.test(z.linha(0)), "G3c a linha: " + z.linha(0));
    g.resp = ["É a dívida que passa de um ano. Isto é da memória da IA: confira na fonte."];
    await z.pede("Explique restos a pagar em uma frase");
    ok(!/A AGENDA DELA|OS NÚMEROS E OS RISCOS/.test(g.corpo(1)) && /TÓPICO CITADO:\nDireito Financeiro › Restos a pagar/.test(g.corpo(1)), "G3d mandou dados do estudo numa pergunta de conteúdo: " + g.corpo(1).slice(-400));
    ok(z.log().indexOf("Comece por") < 0 && z.log().indexOf("restos a pagar em uma") < 0, "G13b a pergunta ou a resposta no registro");
  }

  /* ---- G4 ---- */
  {
    const z = await cria(), { api, el, g, L } = z;
    await api.pdAbrir();
    api.pdAdicionar({ tipo: "livre", texto: "segunda pergunta", via: "gemini", editalId: "" });
    g.resp = tres(cota(true));
    await z.pede("cartões de crédito público");
    const i = L().findIndex((p) => p.tipo === "topicos"), o = 1 - i;
    ok(z.est(i) === "falhou" || z.est(o) === "falhou", "G4a ninguém falhou");
    const f = z.est(i) === "falhou" ? i : o, n = 1 - f;
    ok(g.idas.length === 3 && z.stt(f) === "O Google recusou: limite gratuito de hoje" && /volta de madrugada/.test(z.linha(f)) && !!z.bt(f, "btnPgColar") && z.bt(f, "btnPgDeNovo").textContent === "Tentar de novo", "G4b a linha do limite: " + g.idas.length + " " + z.linha(f));
    ok(z.est(n) === "fila" && z.bt(n, "btnPgDeNovo").textContent === "Fazer agora", "G4c o outro gastou uma tentativa, ou ficou sem saída: " + z.linha(n));
    ok(api.pdConta().fila === 2, "G4d a conta: " + JSON.stringify(api.pdConta()));
    g.sempre = (c) => (/\[CARTOES\]/.test(c.contents[0].parts[0].text) ? deCartoes("Crédito público", [card("O que é crédito público?")]) : "resposta curta");
    await z.bt(f, "btnPgDeNovo").onclick(); await z.parado();
    ok(z.est(0) === "pronto" && z.est(1) === "pronto" && !L()[f].erro, "G4e tentar de novo não seguiu a lista: " + z.est(0) + " " + z.est(1));
    /* com a janela fechada, o aviso chega assim mesmo */
    el("dlgPedidos").close(); g.sempre = null; g.resp = tres(cota("")).concat(tres(cota("")));
    api.pdAdicionar({ tipo: "livre", texto: "terceira", via: "gemini", editalId: "" }); await api.pgRodar(); await z.parado();
    ok(/O Gemini não fez/.test(el("toast").textContent) && /limite de uso gratuito/.test(el("toast").textContent), "G4f falhou calado: " + el("toast").textContent);
  }

  {
    const z = await cria(), { api, el, g, L } = z;
    await api.pdAbrir(); g.resp = tres(cota(true)); await z.pede("uma pergunta");
    ok(z.est(0) === "falhou" && /o app tenta de novo sozinho/.test(z.linha(0)), "G4g não disse que tenta sozinho: " + z.linha(0));
    el("dlgPedidos").close(); await api.pdAbrir(); await z.parado();
    ok(z.est(0) === "falhou" && g.idas.length === 3, "G4h no mesmo dia, gastou outra tentativa sem ninguém pedir");
    const ontem = () => { const X = L(); X[0].erro.em = Date.now() - 26 * 3600000; api.pdGravar(X); };
    ontem(); el("dlgPedidos").close(); g.resp = ["feito no dia seguinte"]; await api.pdAbrir(); await z.parado();
    ok(z.est(0) === "pronto" && g.idas.length === 4, "G4i virou o dia e o pedido continuou parado: " + z.linha(0));
    /* e ao abrir o app, sem nem abrir a janela; só se o Gemini ainda é o jeito em uso */
    g.resp = tres(cota(true)); await z.pede("outra pergunta");
    { const X = L(); X[1].erro.em = Date.now() - 26 * 3600000; api.pdGravar(X); }
    el("dlgPedidos").close(); api.jeiGravar("colar"); api.pgIniciar(); await z.ate(() => false, 30);
    ok(z.est(1) === "falhou" && g.idas.length === 7, "G4j trocou para copiar e colar e o Gemini fez mesmo assim");
    { const X = L(); delete X[1].erro; api.pdGravar(X); } api.pgIniciar(); await z.ate(() => false, 30);
    ok(z.est(1) === "fila" && g.idas.length === 7, "G4m o que esperava na lista foi ao Google, com outro jeito escolhido");
    api.jeiGravar("gemini"); g.resp = ["feito ao abrir"]; api.pgIniciar(); await z.ate(() => z.est(1) === "pronto");
    ok(z.est(1) === "pronto" && L()[1].resposta === "feito ao abrir", "G4k não retomou ao abrir o app: " + z.est(1));
    /* a meia-noite que vale é a da Califórnia, e não a daqui */
    ok(api.pgDiaG(Date.UTC(2026, 11, 24, 7, 59)) === "2026-12-23" && api.pgDiaG(Date.UTC(2026, 11, 24, 8, 1)) === "2026-12-24", "G4l o dia do Google: " + api.pgDiaG(Date.UTC(2026, 11, 24, 8, 1)));
  }

  /* ---- G5 ---- */
  {
    const z = await cria(), { api, el, g, dormiu } = z;
    await api.pdAbrir();
    let vista = "";
    g.resp = tres(cota(false)).concat([() => { vista = "respondeu"; return "ok agora"; }]);
    dormiu.length = 0;
    await z.pede("uma pergunta");
    ok(vista && z.est(0) === "pronto" && dormiu.filter((x) => x === 1000).length === 8, "G5a o limite do minuto: esperou " + dormiu.filter((x) => x === 1000).length + " s · " + z.linha(0));
    g.resp = tres({ status: 503, json: {} }).concat([new Error("Failed to fetch"), "voltou"]);
    await z.pede("outra pergunta");
    ok(z.est(1) === "pronto", "G5b o servidor ocupado e a queda: " + z.linha(1));
    ok(api.pgEspera({}, "servidor", 3) === 0 && api.pgEspera({ limite: "dia", espera: 9 }, "cota", 0) === 0 && api.pgEspera({ espera: 900 }, "cota", 1) === 0 && api.pgEspera({}, "chave_recusada", 0) === 0, "G5c espera sem fim, ou por algo que não passa");
    g.sempre = new Error("Failed to fetch");
    await z.pede("mais uma");
    ok(z.stt(2) === "Sem conexão com o Google", "G5d sem internet: " + z.linha(2));
  }

  /* ---- G6, G7 ---- */
  {
    const z = await cria(), { api, g, L } = z;
    await api.pdAbrir();
    g.resp = ["Claro! Aqui vão algumas ideias soltas.", deCartoes("Crédito público", [card("O que é crédito público?")])];
    await z.pede("cartões de crédito público");
    ok(g.idas.length === 2 && z.est(0) === "pronto", "G6a não perguntou de novo: " + z.linha(0));
    g.sempre = "Desculpe, não entendi.";
    const n = g.idas.length;
    await z.pede("cartões de despesa pública");
    ok(g.idas.length === n + 2 && z.stt(1) === "A resposta veio fora do formato", "G6b insistiu demais, ou calou: " + (g.idas.length - n) + " " + z.linha(1));
  }
  {
    const z = await cria(), { api, g } = z;
    await api.pdAbrir();
    const inteira = deCartoes("Crédito público", [card("O que é crédito público?"), card("Quem autoriza a operação de crédito?")]);
    const cortada = { status: 200, json: { candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: inteira.replace("\n[/CARTOES]", "").slice(0, -60) }] } }] } };
    g.resp = [cortada, deCartoes("Crédito público", [card("Qual o limite da operação de crédito?")])];
    await z.pede("cartões de crédito público");
    const c = g.idas[1] && g.idas[1].contents;
    ok(g.idas.length === 2 && c.length === 3 && c[1].role === "model" && /parou antes do fim/.test(c[2].parts[0].text) && z.props().length === 2 && z.stt(0) === "✓ Pronto: 3 cartões", "G7a a continuação: " + g.idas.length + " " + z.linha(0));
    ok(!/veio cortada/.test(z.linha(0)), "G7b avisou do corte já resolvido");
    g.resp = [cortada].concat(tres(cota(true)));
    await z.pede("faça mais cartões de crédito público, sobre limites");
    ok(z.est(1) === "pronto" && /veio cortada no fim/.test(z.linha(1)), "G7c a continuação falhou e o que veio se perdeu, ou ninguém avisou: " + z.est(1) + " " + z.linha(1));
  }

  /* ---- G8 ---- */
  {
    const z = await cria(), { api, el, g, L } = z;
    await api.pdAbrir();
    let abortou = false;
    g.sempre = (c, op) => new Promise((s, n) => { op.signal.addEventListener("abort", () => { abortou = true; n(new Error("aborted")); }); });
    el("pdTexto").value = "uma pergunta comprida"; el("pdTexto").oninput(); await api.pdAdd();
    await z.ate(() => g.idas.length === 1);
    z.bt(0, "btnPgCancelar").onclick(); await z.ate(() => !api.pgAgora());
    ok(abortou && !L().length && /Pedido cancelado\.$/.test(el("pdMsg").textContent) && !api.jurIaEmCursoAtual(), "G8a não cancelou: " + abortou + " " + L().length + " " + el("pdMsg").textContent);
    /* cancelar o segundo tópico deixa o primeiro em Para conferir */
    g.sempre = (c, op) => (g.idas.length === 2 ? deCartoes("Receita pública orçamentária", [card("O que é receita pública?")]) : new Promise((s, n) => { op.signal.addEventListener("abort", () => n(new Error("aborted"))); }));
    el("btnPdSug_0").onclick(); await z.ate(() => g.idas.length === 3);
    ok(/Tópico 2 de 3/.test(z.linha(0)), "G8b o andamento dos tópicos: " + z.linha(0));
    z.bt(0, "btnPgCancelar").onclick(); await z.ate(() => !api.pgAgora());
    ok(!L().length && z.props().length === 1 && /já chegou está em Para conferir/.test(el("pdMsg").textContent), "G8c o que chegou sumiu: " + z.props().length);
  }

  /* ---- G9 ---- */
  {
    const z = await cria(), { api, el, g, L, janela } = z;
    await api.pdAbrir();
    g.resp = [deCartoes("Receita pública orçamentária", [card("O que é receita pública?")])].concat(tres(cota(true)));
    const primeiro = api.pdDaAgenda(3).alvos.map((a) => a.topico);
    g.resp[0] = deCartoes(primeiro[0], [card("Pergunta um?")]);
    el("btnPdSug_0").onclick(); await z.parado();
    const id = L()[0].id;
    ok(z.est(0) === "falhou" && /já veio está em Para conferir/.test(z.linha(0)) && L()[0].feitos.length === 1, "G9a parou no segundo tópico: " + z.linha(0));
    await el("btnPgColar_" + id).onclick();
    ok(new RegExp("Tópico: " + primeiro[1]).test(janela.__area) && !new RegExp("Tópico: " + primeiro[0]).test(janela.__area) && /Pedido copiado/.test(z.linha(0)), "G9b copiou o tópico errado: " + /Tópico: .*/.exec(janela.__area));
    await api.pgColar();
    ok(/Isto é o pedido/.test(z.linha(0)), "G9c colou o próprio pedido: " + z.linha(0));
    janela.__area = "não sei"; await api.pgColar();
    ok(/Não achei cartão/.test(z.linha(0)) && z.est(0) === "falhou", "G9d a resposta que não serve: " + z.linha(0));
    janela.__area = deCartoes(primeiro[1], [card("Pergunta dois?")]); await api.pgColar();
    ok(z.props().length === 2 && z.props().some((p) => p.autor.tipo === "colada" && p.pedido === id) && new RegExp("Falta o pedido de " + primeiro[2]).test(z.linha(0)), "G9e o próximo: " + z.linha(0));
    await el("btnPgProximo").onclick();
    janela.navigator.clipboard.readText = async () => { throw new Error("negado"); };
    await api.pgColar(); ok(!!el("pgResposta"), "G9f sem poder ler a área de transferência, faltou a caixa");
    el("pgResposta").value = deCartoes(primeiro[2], [card("Pergunta três?")]); await el("btnPgLer").onclick();
    ok(z.est(0) === "pronto" && z.stt(0) === "✓ Pronto: 3 cartões" && !api.pgColaAgora() && g.idas.length === 4, "G9g não terminou: " + z.linha(0));
  }
  /* no jeito copiar e colar, os pedidos já feitos continuam ao alcance */
  {
    const z = await cria(), { api, el, g, L, janela } = z;
    await api.pdAbrir(); g.resp = tres(cota(true)); await z.pede("o que é ARO?");
    el("dlgPedidos").close(); api.jeiGravar("colar"); await api.pdAbrir();
    ok(el("dlgPedirIA").open && /Ver seu pedido/.test(el("piaUso").textContent), "G9h perdeu de vista: " + el("piaUso").textContent);
    await el("btnJeiSeus").onclick();
    ok(el("dlgPedidos").open && el("pdNovo").hidden && el("pdMandar").hidden && el("btnPdOutra").hidden && el("pdSugTit").hidden, "G9i a lista sozinha");
    await z.bt(0, "btnPgColar").onclick();
    ok(/o que é ARO\?/.test(janela.__area), "G9j a pergunta copiada");
    janela.__area = "É a antecipação da **receita**."; await api.pgColar();
    ok(z.est(0) === "pronto" && L()[0].resposta === "É a antecipação da receita.", "G9k a resposta colada: " + z.linha(0));
  }

  /* ---- G10 ---- */
  {
    const z = await cria(), { api, el, g, L } = z, K = api.matChave(DF, "Crédito público");
    api.cqGravar(K, "O que é ARO? :: Uma antecipação.\n" + card("O que é crédito público?"), { disciplina: DF, topico: "Crédito público" });
    await api.pdAbrir(); await api.rvcPreparar(); api.pdPintar();
    const s = api.pdSugestoes().find((x) => x.cod === "revisar");
    ok(!!s, "G10a a sugestão de revisar");
    g.resp = [(c) => { const p = c.contents[0].parts[0].text; ok(/@@ 1/.test(p) && /DEFEITO:/.test(p) && /O que é ARO\?/.test(p) && !/O que é crédito público\?/.test(p), "G10b o pedido de revisão: " + p.slice(-300)); return "@@ 1\n" + card("O que é ARO?", "É a operação de crédito por antecipação da receita, para cobrir falta de caixa no exercício."); }];
    api.pdPor(s.novo); await z.parado();
    ok(z.est(0) === "pronto" && z.props().length === 1 && z.props()[0].tipo === "cartao_alterado" && z.props()[0].autor.tipo === "gemini" && z.stt(0) === "✓ Pronto: 1 cartão" && /O que é ARO\? :: Uma antecipação\./.test(api.cqTexto(K)), "G10c a revisão: " + z.linha(0) + JSON.stringify(z.props().map((p) => p.tipo)));
    /* nada a mudar: diz, e não fica pendurado */
    api.cqGravar(K, "O que é ARO? :: Uma antecipação.\nO que é ERF? :: Uma lei.", { disciplina: DF, topico: "Crédito público" });
    g.resp = ["@@ 1\nO que é ERF? :: Uma lei."];
    await api.rvcPreparar(); api.pdPor({ tipo: "revisar", texto: "de novo" }); await z.parado();
    ok(L().length === 2 && z.est(1) === "pronto" && /deixou como estava/.test(z.linha(1)), "G10d nada mudou: " + z.linha(1));
  }
  {
    const z = await cria(), { api, g, L } = z;
    api.edCriar("SEFAZ", ["# SEFAZ | prova: " + daqui(90) + " | horas: 20", "@ Noções de Direito Financeiro :: 5", "+ Receita pública orçamentária :: 5", "+ Crédito público :: 3", "+ Despesa pública :: 3"].join("\n"));
    await api.pdAbrir();
    const s = api.pdSugestoes().find((x) => x.cod === "pares");
    ok(!!s, "G10e a sugestão dos repetidos");
    if (s) {
      g.resp = [(c) => { const cods = Array.from(c.contents[0].parts[0].text.matchAll(/^\[([A-Z0-9]{5})\]$/gm), (x) => x[1]); return cods.slice(0, -1).map((x) => x + " | MESMO | cobram a mesma coisa").join("\n"); }];
      api.pdPor(s.novo); await z.parado();
      ok(z.est(0) === "pronto" && z.props().some((p) => p.tipo === "assunto" && p.pedido === L()[0].id) && /1 par ficou sem avaliação/.test(z.linha(0)) && /pares avaliados|par avaliado/.test(z.stt(0)) && api.vinculosAtual().length === 0, "G10f os repetidos: " + z.linha(0));
    }
  }
  {
    const z = await cria({ edital: ["# Leis | prova: " + daqui(90) + " | horas: 20", "@ Direito Administrativo :: 5", "+ Improbidade administrativa: Lei nº 8.429/1992 :: 5", "+ Processo administrativo: Lei nº 9.784/1999 :: 3"] }), { api, g } = z;
    await api.pdAbrir();
    const s = api.pdSugestoes().find((x) => x.cod === "leis");
    ok(!!s, "G10g a sugestão das leis: " + api.pdSugestoes().map((x) => x.cod));
    if (s) {
      api.pdPor(s.novo); await z.parado();
      ok(g.idas.length === 0 && z.est(0) === "pronto" && z.props().filter((p) => p.tipo === "lei_nova").length === 2 && /2 leis/.test(z.stt(0)) && /arquivo oficial/.test(z.linha(0)), "G10h as leis, sem IA: " + g.idas.length + " " + z.linha(0));
      ok(!api.pdSugestoes().some((x) => x.cod === "leis"), "G10i ofereceu de novo o que já está no painel");
    }
  }

  /* ---- G11 ---- */
  {
    const z = await cria(), { api, el, g, L } = z;
    await api.pdAbrir();
    const nomes = api.pdDaAgenda(3).alvos.map((a) => a.topico);
    g.resp = [deCartoes(nomes[0], [card("Pergunta um?")]), () => new Promise(() => {})];
    el("btnPdSug_0").onclick(); await z.ate(() => g.idas.length === 2);
    /* a página recarrega no meio do segundo tópico: a mesma loja, um app novo */
    const y = await cria({ loja: z.loja(), fila: z.fila, cru: true });
    y.g.sempre = (c) => { const tp = /TOPICO: [^›]+› (.+)/.exec(c.contents[0].parts[0].text)[1]; return deCartoes(tp, [card("Pergunta de " + tp + "?")]); };
    ok(y.est(0) === "fazendo", "G11a outra aba, com sinal de vida recente, foi dada como parada");
    ok((await y.api.pgRodar()) === 0 && y.g.idas.length === 0, "G11b duas abas no mesmo pedido");
    const X = y.L(); X[0].vivo = Date.now() - 100000; y.api.pdGravar(X);
    ok(y.est(0) === "parou", "G11c a aba morreu e o pedido ficou preso: " + y.est(0));
    y.api.pgIniciar(); await y.ate(() => y.est(0) === "pronto");
    ok(y.g.idas.length === 2 && y.est(0) === "pronto" && y.L()[0].oque === "3 cartões", "G11d não continuou de onde parou: " + y.g.idas.length + " " + y.est(0) + " " + y.L()[0].oque);
  }

  /* ---- G12 ---- */
  {
    const z = await cria(), { api, el, g, L } = z;
    await api.pdAbrir();
    let abortou = false;
    g.sempre = (c, op) => new Promise((s, n) => { op.signal.addEventListener("abort", () => { abortou = true; n(new Error("aborted")); }); });
    el("pdTexto").value = "uma pergunta"; el("pdTexto").oninput(); await api.pdAdd(); await z.ate(() => g.idas.length === 1);
    api.jeiOptin(false); await z.ate(() => !api.pgAgora());
    ok(abortou && z.est(0) === "fila" && !L()[0].erro && !api.jeiGemPronto(), "G12a desligou e continuou: " + z.est(0));
    ok((await api.pgRodar()) === 0 && g.idas.length === 1, "G12b sem o Entendi, saiu mesmo assim");
    el("dlgPedidos").close(); await api.pdAbrir();
    ok(el("dlgJeitoIA").open, "G12c a próxima vez não pergunta de novo");
  }
  {
    const z = await cria(), { api, el, g, L } = z;
    await api.pdAbrir();
    g.resp = [{ status: 401, json: { error: { message: "API key not valid." } } }];
    await z.pede("uma pergunta");
    ok(z.stt(0) === "O Google recusou a chave" && !!z.bt(0, "btnPgChave") && !z.bt(0, "btnPgDeNovo"), "G12d a chave recusada: " + z.linha(0));
    z.bt(0, "btnPgChave").onclick();
    ok(el("dlgJeitoIA").open && !el("dlgPedidos").open && api.jeiEstado().trocar && !g.idas[1], "G12e não levou a trocar");
    ok(api.pgLiberar() === 1 && z.est(0) === "fila", "G12f trocada a chave, o pedido não voltou à lista");
  }

  /* ---- G13 ---- */
  {
    const z = await cria(), { api, el, g, L } = z;
    await api.pdAbrir();
    let solta;
    g.sempre = () => new Promise((s) => { solta = () => s("pronto"); });
    el("pdTexto").value = "primeira"; el("pdTexto").oninput(); await api.pdAdd(); await z.ate(() => g.idas.length === 1);
    api.pdPor({ tipo: "livre", texto: "segunda", editalId: "" });
    ok(/Começa quando o de agora terminar/.test(el("pdMsg").textContent), "G13c a segunda: " + el("pdMsg").textContent);
    const q = await z.claude("pedidos.proximo");
    ok(q.resultado.fim === true && api.pdConta().fazendo === 1, "G13d o Claude pegou o que era da vez do Gemini: " + JSON.stringify(q.resultado).slice(0, 120));
    g.sempre = null; g.resp = tres(cota(true)); solta(); await z.parado();
    ok(z.est(0) === "pronto" && z.est(1) === "falhou", "G13e " + z.est(0) + " " + z.est(1));
    const q2 = await z.claude("pedidos.proximo");
    ok(q2.resultado.pedido && q2.resultado.pedido.texto === "segunda" && z.est(1) === "fazendo" && !L()[1].erro, "G13f o que falhou não pôde ir pelo Claude: " + JSON.stringify(q2.resultado).slice(0, 160));
    api.pdPintar();
    ok(!z.bt(1, "btnPgCancelar") && !!z.bt(1, "btnPdTirar"), "G13g os botões do que o Claude faz");
  }

  /* ---- G14 ---- */
  {
    const z = await cria(), { api, g } = z;
    await api.pdAbrir();
    g.resp = [deCartoes("Crédito público", [card("O que é crédito público?"), "Quem autoriza? :: A lei."]), (c) => { ok(/DEFEITO:/.test(c.contents[0].parts[0].text) && /Quem autoriza\?/.test(c.contents[0].parts[0].text), "G14a o que voltou para corrigir"); return "@@ 1\n" + card("Quem autoriza a operação de crédito?", "A lei autoriza, e o Senado fixa o limite."); }];
    await z.pede("cartões de crédito público");
    const it = z.props()[0].itens;
    ok(g.idas.length === 2 && it.length === 2 && (it[1].corrigido || []).length > 0 && z.est(0) === "pronto", "G14b a correção automática: " + g.idas.length + " " + JSON.stringify(it.map((x) => x.corrigido)));
  }

  /* ---- G15 ---- */
  {
    const z = await cria(), { api, el, g, L } = z;
    await api.pdAbrir(); await el("btnPdOutra").onclick();
    ok(el("dlgPedirIA").open && !el("btnPiaFila").hidden && el("btnPiaFila").textContent === "Pedir ao Gemini" && /btn-azul/.test(el("btnPiaFila").className) && !/btn-azul/.test(el("btnPiaCopiar").className) && api.piaEstado().fonte === "saber", "G15a a tela dos detalhes: " + el("btnPiaFila").className + " " + api.piaEstado().fonte);
    api.piaEstado().fonte = "anexo"; api.piaPintar();
    ok(el("btnPiaFila").hidden && /btn-azul/.test(el("btnPiaCopiar").className), "G15b com arquivo para anexar, só copiar e colar");
    api.piaEstado().fonte = "saber"; api.piaPintar();
    const tp = api.piaEstado().T.topico; g.resp = [deCartoes(tp, [card("Uma pergunta?")])];
    await el("btnPiaFila").onclick(); await z.parado();
    ok(el("dlgPedidos").open && !el("dlgPedirIA").open && L()[0].via === "gemini" && z.est(0) === "pronto" && z.props().length === 1, "G15c o pedido dos detalhes: " + JSON.stringify(L()[0]).slice(0, 200));
    /* o mesmo pedido, parado na lista, depois de recarregar a página: é feito, e não recusado como repetido */
    await el("btnPdOutra").onclick(); api.piaEstado().fonte = "saber"; api.piaPintar();
    const tp2 = api.piaEstado().T.topico; g.resp = tres(cota(true)); await el("btnPiaFila").onclick(); await z.parado();
    const y = await cria({ loja: z.loja(), fila: z.fila, cru: true });
    ok(y.L().length === 2 && y.est(1) === "falhou", "G15d a preparação: " + y.est(1));
    await y.api.piaAbrir(); y.api.piaEstado().fonte = "saber";
    y.api.piaEscolher(y.api.piaEstado().topicos.find((x) => x.topico === tp2)); y.api.piaEstado().fonte = "saber"; y.api.piaPintar();
    y.g.resp = [deCartoes(tp2, [card("Outra pergunta?")])];
    let quebrou = ""; try { await y.el("btnPiaFila").onclick(); } catch (e) { quebrou = e.message; }
    await y.parado();
    ok(!quebrou && y.L().length === 2 && y.est(1) === "pronto" && y.el("dlgPedidos").open, "G15e o repetido depois de recarregar: " + quebrou + " " + y.L().length + " " + y.est(1));
  }
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
