/* =====================================================================
 * A FILA DE PEDIDOS (19.325.0) — docs/pedidos.js
 *
 * O QUE PRECISA SER VERDADE:
 *  P1. Pedir põe na fila e sobrevive a recarregar; o mesmo pedido não entra duas vezes; as sugestões são só as que servem.
 *  P2. O texto livre: o app acha o tópico e o que fazer; "do meu resumo" é fonte, não pedido; sem certeza, vai como escrito.
 *  P3. proximo entrega o contexto pronto e marca "fazendo"; a proposta nasce ligada ao pedido; concluir guarda a resposta.
 *      Fila vazia devolve fim. Simular não muda nada. Nada entra no material.
 *  P4. Pedido feito NA CONVERSA do agente: o mesmo caminho, a mesma lista; ao terminar, não emenda na fila sem a pessoa querer.
 *  P5. A conversa fechou ou ficou muda: "parou no meio", outra conversa retoma e sabe o que já foi entregue.
 *  P6. A cada 5 pedidos o agente para, mesmo com fila.
 *  P7. A janela: o que colar (comando ou frase), conectar, conferir, tirar; no celular, a escolha de como pedir (jeito-ia.js).
 *  P8. Tudo ligado, nos dois idiomas; o texto do pedido e a resposta não vão para o registro.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");
const src = (a) => fs.readFileSync(path.join(__dirname, "..", a), "utf8");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const daqui = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
  const cria = (extra) => {
    const ws = [];
    class W { constructor(u) { this.u = u; this.idas = []; ws.push(this); } send(x) { this.idas.push(JSON.parse(x)); } close() {} }
    const r = rodar(Object.assign({ WebSocket: W, setTimeout: () => 1 }, extra)), api = r.api, el = (id) => r.janela.document.getElementById(id);
    let copias = [];
    api.bkAntesLojaDefinir({ ler: async () => copias, gravar: async (l) => { copias = l; } });
    const fila = { lista: [], ler: async () => JSON.parse(JSON.stringify(fila.lista)), gravar: async (l) => { fila.lista = JSON.parse(JSON.stringify(l)); } };
    api.estLojaDefinir(fila);
    api.matIniciar(); api.edIniciar(); api.hubIniciar(); api.masIniciar(); api.pmIniciar(); api.cncIniciar(); api.estIniciar(); api.piaIniciar(); api.pdIniciar(); api.jeiIniciar();
    r.janela.localStorage.setItem("eac_mcp_visto", "1");      /* (19.330.0) quem já conectou o Claude abre direto nele */
    api.edCriar("ISS", ["# ISS | prova: " + daqui(60) + " | horas: 20", "@ Direito Financeiro :: 5", "+ Receita pública orçamentária :: 5", "+ Crédito público :: 3", "+ Despesa pública :: 3", "+ Restos a pagar :: 2"].join("\n"));
    let w = null, seq = 0;
    const conecta = (lista) => { if (!w) { api.pmLigar(true); w = ws[ws.length - 1]; w.onopen(); } w.onmessage({ data: JSON.stringify({ t: "ola", versao: "19.325.0", conversas: lista || [{ id: "c1", nome: "Claude Code", pasta: "", versao: "19.325.0" }] }) }); return w; };
    /* o agente, como ele chega de verdade: pela ponte, com o id da conversa */
    const pede = async (nome, args, conv, simular) => {
      const id = "q" + (++seq);
      w.onmessage({ data: JSON.stringify({ t: "executar", id, nome, args: args || {}, conversa: conv || "c1", simular: !!simular }) });
      for (let i = 0; i < 400; i++) { const x = w.idas.find((y) => y.t === "resposta" && y.id === id); if (x) return x.resposta; await new Promise((s) => setImmediate(s)); }
      throw new Error("sem resposta: " + nome);
    };
    const cartao = (topico, frente, conv) => pede("material.anexarCartoes", { disciplina: "Direito Financeiro", topico, texto: frente + " :: resposta de " + frente, motivo: "m", fonte: "f" }, conv);
    return { r, api, el, conecta, pede, cartao, ws, janela: r.janela, L: () => api.pdLer(), log: () => api.registroAtual().map((x) => JSON.stringify(x)).join("\n") };
  };
  const livre = (texto) => ({ tipo: "livre", texto });
  const est = (api, i) => api.pdEstado(api.pdLer()[i]);

  /* ---- P1 ---- */
  {
    const { api, L, janela } = cria();
    const S = api.pdSugestoes();
    ok(S.map((s) => s.cod).join() === "agenda,hoje,fraco", "P1a sugestões: " + S.map((s) => s.cod + "=" + s.rot).join(" | "));
    ok(S[0].novo.alvos.length === 3 && /3 próximos tópicos/.test(S[0].rot) && S[0].novo.partes.cartoes, "P1b a da agenda: " + JSON.stringify(S[0]).slice(0, 200));
    ok(!!api.pdAdicionar(S[0].novo).p && !!api.pdAdicionar(S[0].novo).ja && L().length === 1, "P1c o mesmo pedido entrou duas vezes");
    ok(!api.pdSugestoes().some((s) => s.cod === "agenda"), "P1d a sugestão já pedida continua à vista");
    ok(JSON.parse(janela.localStorage.getItem("eac_pedidos")).length === 1 && est(api, 0) === "fila", "P1e não ficou guardado");
    ok(!!api.pdAdicionar(livre("um")).p && !!api.pdAdicionar(livre("UM ")).ja && !!api.pdAdicionar(livre("dois")).p, "P1f o igual em outra caixa");
    for (let i = 0; i < 40; i++) api.pdAdicionar(livre("x" + i));
    ok(L().length === 30 && api.pdAdicionar(livre("mais um")).cheia === true, "P1g a fila sem limite: " + L().length);
    janela.localStorage.setItem("eac_pedidos", "{quebrado");
    ok(L().length === 0 && !!api.pdAdicionar(livre("volta")).p, "P1h fila corrompida travou");
    /* pronto há mais de três dias sai sozinho */
    api.pdGravar([{ id: "a", estado: "pronto", fim: Date.now() - 4 * 86400000, texto: "v" }, { id: "b", estado: "pronto", fim: Date.now(), texto: "n" }]);
    ok(L().map((p) => p.id).join() === "b", "P1i o pronto antigo ficou");
  }

  /* ---- P2 ---- */
  {
    const { api } = cria(), T = api.piaTopicos(api.editaisLista()[0].id), e = (s) => { const x = api.pdEntender(s, T); return x.tipo + ":" + Object.keys(x.partes).filter((p) => x.partes[p]).join("+") + ":" + (x.achados[0] ? x.achados[0].topico : ""); };
    const casos = [["Faça 5 cartões de credito publico", "topicos:cartoes:Crédito público"], ["5 flashcards de Despesa Pública usando o meu resumo", "topicos:cartoes:Despesa pública"],
      ["resumo e questões sobre restos a pagar", "topicos:resumo+questoes:Restos a pagar"], ["resuma a receita pública orçamentária", "topicos:resumo:Receita pública orçamentária"],
      ["o que estudo hoje?", "livre::"], ["me explique crédito público", "livre::Crédito público"], ["faça cartões do que eu erro mais", "livre:cartoes:"],
      ["avalie os assuntos repetidos", "pares::"], ["quais leis faltam no edital?", "leis::"], ["cartões das leis que faltam", "livre:cartoes:"], ["", "livre::"]];
    casos.forEach(([s, q]) => ok(e(s) === q, "P2 \"" + s + "\" → " + e(s) + " (esperado " + q + ")"));
  }

  /* ---- P3 ---- */
  {
    const { api, conecta, pede, cartao, L, log, janela } = cria();
    conecta();
    const nada = await pede("pedidos.proximo");
    ok(nada.ok && nada.resultado.fim === true && /Pare aqui/.test(nada.resultado.mensagem) && /Não espere/.test(nada.resultado.mensagem), "P3a fila vazia: " + JSON.stringify(nada));
    const T = api.piaTopicos(api.editaisLista()[0].id), cp = T.find((x) => /Crédito/.test(x.topico)), dp = T.find((x) => /Despesa/.test(x.topico));
    api.pdAdicionar({ tipo: "topicos", texto: "SEGREDOPEDIDO de crédito", partes: { cartoes: true }, alvos: [cp, dp], editalId: api.editaisLista()[0].id });
    api.pdAdicionar(livre("o que estudo hoje"));
    const s = (await pede("pedidos.proximo", {}, "c1", true));
    ok(s.ok && s.resultado.pedido.id === L()[0].id && est(api, 0) === "fila", "P3b simular pegou o pedido");
    const r = (await pede("pedidos.proximo")).resultado;
    ok(r.pedido.id === L()[0].id && r.topicos.map((x) => x.topico).join() === "Crédito público,Despesa pública" && r.edital.nome === "ISS" && r.restamDepois === 1 && r.continuacao === false, "P3c o pacote: " + JSON.stringify(r).slice(0, 400));
    ok(/material_anexarCartoes/.test(r.comoFazer) && !/resumo_escrever|questoes_adicionar/.test(r.comoFazer) && /Nunca invente/.test(r.comoFazer) && /pedidos_concluir/.test(r.comoFazer), "P3d como fazer: " + r.comoFazer);
    ok(est(api, 0) === "fazendo" && L()[0].por === "Claude Code" && api.pdConta().fazendo === 1 && api.pdConta().fila === 1, "P3e não ficou fazendo: " + JSON.stringify(api.pdConta()));
    const c = await cartao("Crédito público", "Limite do crédito");
    ok(c.ok && api.estPendentes()[0].pedido === L()[0].id && api.pdProps(L()[0]).length === 1, "P3f a proposta sem o pedido: " + JSON.stringify(c).slice(0, 200));
    ok(!/Limite do crédito/.test(api.cqTexto(cp.chave) || ""), "P3g entrou no material sem aceite");
    /* pegar de novo sem concluir: o mesmo, com o que já entregou */
    const de = (await pede("pedidos.proximo")).resultado;
    ok(de.pedido.id === r.pedido.id && de.continuacao === true && de.jaEntregue.length === 1, "P3h pegou outro sem concluir o primeiro");
    const ruim = await pede("pedidos.concluir", { pedido: L()[1].id, resposta: "x" });
    ok(!ruim.ok && /pedidos\.proximo/.test(ruim.mensagem), "P3i concluiu o que não pegou: " + JSON.stringify(ruim));
    ok((await pede("pedidos.concluir", { pedido: r.pedido.id, resposta: "x" }, "c1", true)).ok && est(api, 0) === "fazendo", "P3j simular concluiu");
    const f = (await pede("pedidos.concluir", { pedido: r.pedido.id, resposta: "  SEGREDORESPOSTA fiz 1 cartão " })).resultado;
    ok(f.concluido && f.continuar === true && f.restam === 1 && est(api, 0) === "pronto" && L()[0].resposta === "SEGREDORESPOSTA fiz 1 cartão" && L()[0].n === 1, "P3k concluir: " + JSON.stringify(f));
    ok(!(await pede("pedidos.concluir", { pedido: r.pedido.id, resposta: "x" })).ok, "P3l concluiu duas vezes");
    const c2 = await cartao("Despesa pública", "Empenho");
    ok(c2.ok && api.estPendentes().find((p) => /Despesa/.test(p.onde)).pedido === "", "P3m proposta solta ganhou pedido");
    const q = (await pede("pedidos.proximo")).resultado;
    ok(/plano_diagnostico/.test(q.comoFazer) && q.topicos.length === 0, "P3n o livre: " + q.comoFazer);
    /* a pessoa tirou enquanto o agente fazia */
    api.pdTirar(q.pedido.id);
    const sumiu = (await pede("pedidos.concluir", { pedido: q.pedido.id, resposta: "x" })).resultado;
    ok(sumiu.concluido === false && /retirou/.test(sumiu.mensagem) && sumiu.continuar === false, "P3o o retirado: " + JSON.stringify(sumiu));
    ok(/pedido na fila/.test(log()) && /pedido pronto/.test(log()) && !/SEGREDO/.test(log()), "P8a o registro: " + log().split("\n").filter((x) => /SEGREDO/.test(x))[0]);
    ok(!/eac_pedidos/.test(src("docs/backup.js")) && janela.localStorage.getItem("eac_pedidos"), "P3p a fila foi para o backup");
  }

  /* ---- P4: o pedido feito na conversa do agente ---- */
  {
    const { api, conecta, pede, cartao, L, el } = cria();
    conecta();
    api.pdAdicionar(livre("o que já estava na fila"));
    const s = await pede("pedidos.criar", { texto: "5 cartões de crédito público" }, "c1", true);
    ok(s.ok && s.resultado.entendi.topicos.join() === "Crédito público" && s.resultado.entendi.entregar.join() === "cartoes" && L().length === 1, "P4a simular criou: " + JSON.stringify(s));
    const r = (await pede("pedidos.criar", { texto: "5 cartões de crédito público" })).resultado, p = L()[1];
    ok(r.criado && r.pedido.id === p.id && r.topicos[0].topico === "Crédito público" && /material_anexarCartoes/.test(r.comoFazer) && api.pdEstado(p) === "fazendo" && p.deFora === "Claude Code", "P4b não seguiu o mesmo caminho: " + JSON.stringify(r).slice(0, 300));
    await cartao("Crédito público", "ARO");
    ok(api.pdProps(p).length === 1, "P4c a proposta não se ligou ao pedido da conversa");
    const oc = (await pede("pedidos.criar", { texto: "resumo de despesa pública" })).resultado;
    ok(oc.criado && !oc.comoFazer && /Termine antes/.test(oc.mensagem) && oc.mensagem.indexOf(p.id) > 0 && api.pdEstado(L()[2]) === "fila", "P4d dois ao mesmo tempo: " + JSON.stringify(oc));
    const f = (await pede("pedidos.concluir", { pedido: p.id, resposta: "feito" })).resultado;
    ok(f.concluido && f.continuar === false && f.restam === 2 && /não comece sem o sim/.test(f.mensagem), "P4e emendou na fila sozinho: " + JSON.stringify(f));
    await api.pdAbrir();
    ok(/Pedido na conversa \(Claude Code\)/.test(el("pdLista").textContent) && /Pronto: 1 cartão.*Conferir/.test(el("pdLista").textContent), "P4f não apareceu na tela: " + el("pdLista").textContent);
    /* o agente diz que fez, mas o app não recebeu nada */
    {
      const z = cria(); z.conecta();
      const zc = (await z.pede("pedidos.criar", { texto: "cartões de crédito público" })).resultado, zf = (await z.pede("pedidos.concluir", { pedido: zc.pedido.id, resposta: "Fiz tudo" })).resultado;
      await z.api.pdAbrir();
      ok(/Nenhuma proposta chegou/.test(zf.aviso || "") && /Nenhum item chegou/.test(z.el("pdLista").textContent), "P4o disse que fez e a tela acreditou: " + JSON.stringify(zf));
      ok(f.aviso === undefined, "P4p avisou à toa");
    }
    /* da fila, o mesmo pedido volta a emendar no próximo */
    const q = (await pede("pedidos.proximo")).resultado;
    ok(q.pedido.id === L()[0].id, "P4g a ordem da fila");
    ok((await pede("pedidos.concluir", { pedido: q.pedido.id, resposta: "ok" })).resultado.continuar === true, "P4h a fila não continua");
    const m = (await pede("pedidos.listar")).resultado;
    ok(m.pedidos.length === 3 && m.naFila === 1 && m.pedidos[1].itensPorConferir === 1 && m.pedidos[1].feitoNaConversa && m.sugestoes.some((x) => x.codigo === "agenda"), "P4i listar: " + JSON.stringify(m).slice(0, 400));
    const g = (await pede("pedidos.criar", { sugestao: "agenda", depois: true })).resultado;
    ok(g.criado && !g.comoFazer && L()[3].alvos.length >= 2 && api.pdEstado(L()[3]) === "fila", "P4j a sugestão pelo código: " + JSON.stringify(g));
    const erros = [[{ sugestao: "agenda" }, /não vale agora/], [{}, /'texto'/], [{ texto: "x", edital: "nao" }, /edital não encontrado/], [{ texto: "x", entregar: ["video"] }, /só aceita/], [{ sugestao: "outra" }, /um de/]];
    for (const [a, re] of erros) { const x = await pede("pedidos.criar", a); ok(!x.ok && re.test(x.mensagem), "P4k erro sem caminho: " + JSON.stringify(a) + " → " + JSON.stringify(x).slice(0, 160)); }
    const n = L().length, t = (await pede("pedidos.criar", { texto: "material disto", topicos: [{ disciplina: "direito financeiro", topico: "restos a pagar" }], entregar: ["questoes"], depois: true })).resultado;
    ok(t.criado && L()[n].tipo === "topicos" && L()[n].alvos[0].topico === "Restos a pagar" && L()[n].partes.questoes && !L()[n].partes.cartoes, "P4l tópico e entrega ditos pelo agente: " + JSON.stringify(L()[n]));
    /* o mesmo que já está na fila: pega aquele, sem repetir */
    const n2 = L().length, ig = (await pede("pedidos.criar", { texto: "resumo de despesa pública" })).resultado;
    ok(L().length === n2 && ig.criado === false && !!ig.comoFazer && ig.pedido.id === L()[2].id, "P4m repetiu o que já estava na fila: " + JSON.stringify(ig).slice(0, 200));
    ok(api.vinculosAtual().length === 0, "P4n mudou algo");
  }

  /* ---- P5: parou no meio ---- */
  {
    const { api, conecta, pede, cartao, L, el } = cria();
    const dois = [{ id: "c1", nome: "Claude Code", pasta: "", versao: "19.325.0" }, { id: "c2", nome: "Claude Code", pasta: "x", versao: "19.325.0" }];
    conecta(dois);
    api.pdAdicionar({ tipo: "topicos", texto: "cartões", partes: { cartoes: true }, alvos: [api.piaTopicos(api.editaisLista()[0].id)[0]], editalId: api.editaisLista()[0].id });
    const a = (await pede("pedidos.proximo")).resultado;
    await cartao(a.topicos[0].topico, "Conceito");
    ok((await pede("pedidos.proximo", {}, "c2")).resultado.fim === true, "P5a outra conversa pegou o que está sendo feito");
    const idade = (ms) => { const X = L(); X[0].vivo = Date.now() - ms; api.pdGravar(X); };
    idade(10 * 60000); ok(est(api, 0) === "fazendo", "P5b aberta e pensando há 10 min virou parada");
    await pede("plano.agenda"); ok(Date.now() - L()[0].vivo < 60000, "P5c chamar um comando não renovou");
    idade(16 * 60000); ok(est(api, 0) === "parou", "P5d muda há 16 min continua fazendo");
    idade(60000); conecta([dois[1]]);
    ok(est(api, 0) === "fazendo", "P5e a conexão mal caiu e já desistiu");
    idade(3 * 60000); ok(est(api, 0) === "parou" && api.pdConta().fila === 1, "P5f a conversa fechou e o pedido ficou preso");
    await api.pdAbrir();
    ok(/Parou no meio/.test(el("pdLista").textContent) && /já veio está em Para conferir/.test(el("pdLista").textContent), "P5g a tela não diz: " + el("pdLista").textContent);
    const b = (await pede("pedidos.proximo", {}, "c2")).resultado;
    ok(b.pedido.id === a.pedido.id && b.continuacao === true && b.jaEntregue.length === 1 && est(api, 0) === "fazendo", "P5h não retomou: " + JSON.stringify(b).slice(0, 200));
    conecta(dois);
    const x = await pede("pedidos.concluir", { pedido: a.pedido.id, resposta: "x" }, "c1");
    ok(!x.ok && /outra conversa/.test(x.mensagem), "P5i a antiga concluiu o da outra");
  }

  /* ---- P6: a rodada ---- */
  {
    const { api, conecta, pede } = cria();
    conecta();
    for (let i = 0; i < 7; i++) api.pdAdicionar(livre("pedido " + i));
    const v = [];
    for (let i = 0; i < 7; i++) { const p = (await pede("pedidos.proximo")).resultado; v.push((await pede("pedidos.concluir", { pedido: p.pedido.id, resposta: "ok" })).resultado); }
    ok(v.map((x) => x.continuar).join() === "true,true,true,true,false,true,false" && /restam 2/.test(v[4].mensagem) && /Pare aqui/.test(v[6].mensagem), "P6 a rodada: " + v.map((x) => x.continuar).join());
  }

  /* ---- P7: a janela ---- */
  {
    const { api, el, conecta, pede, cartao, L, janela } = cria();
    await api.pdAbrir();
    ok(el("dlgPedidos").open && /Nenhum pedido ainda/.test(el("pdLista").textContent) && el("pdMandar").hidden && el("btnPdSug_0"), "P7a vazia: " + el("pdLista").textContent);
    await api.pdAdd(); ok(/Escreva o pedido/.test(el("pdMsg").textContent) && !L().length, "P7b vazio entrou");
    el("pdTexto").value = "5 cartões de crédito público"; el("pdTexto").oninput();
    ok(!el("pdEntendi").hidden && /Entendi: .*artões.*Tópico/.test(el("pdEntendi").textContent) && /Crédito/.test(el("pdTopico").value.length ? el("pdEntendi").textContent : "") && /btn-azul/.test(el("btnPdAdd").className), "P7c o que entendeu: " + el("pdEntendi").textContent);
    el("btnPdAdd").onclick(); await 0;
    ok(L().length === 1 && L()[0].tipo === "topicos" && el("pdTexto").value === "" && /Na fila/.test(el("pdMsg").textContent), "P7d não entrou: " + JSON.stringify(L()));
    el("pdTexto").value = "cartões de despesa pública"; el("pdTexto").oninput();
    el("pdTopico").value = "-"; el("pdTopico").onchange(); el("btnPdAdd").onclick(); await 0;
    ok(L()[1].tipo === "livre" && !L()[1].alvos.length, "P7e 'nenhum destes' ignorado: " + JSON.stringify(L()[1]));
    /* (19.331.0) desligada ou bloqueada, nada de abrir o Claude: ele não acharia o app */
    ok(/2 pedidos esperando/.test(el("pdMandar").textContent) && /ainda não está conectado/.test(el("pdMandar").textContent) && !!el("btnPdConectar") && !/Abrir no Claude/.test(el("pdMandar").textContent), "P7f sem conexão: " + el("pdMandar").textContent);
    conecta([{ id: "c1", nome: "Claude Code", pasta: "", versao: "19.322.0" }]);
    ok(api.pdParaColar() === "Faça os pedidos que deixei na fila do conector EasyAnkiCards.", "P7g programa velho não tem o comando: " + api.pdParaColar());
    conecta([{ id: "c1", nome: "claude-ai", pasta: "", versao: "19.325.0" }]);
    ok(/^Faça os pedidos/.test(api.pdParaColar()), "P7h no Claude Desktop o comando não vale");
    const link = () => decodeURIComponent(el("btnPdAbrir").href);
    ok(link() === "claude://claude.ai/new?q=" + api.pdParaColar() && /btn-azul/.test(el("btnPdAbrir").className) && !/btn-azul/.test(el("btnPdCopiar").className), "P7h2 o botão que abre o chat com o pedido: " + link());
    ok(/Não abriu\? Copie e cole/.test(el("pdMandar").textContent) && el("pdMandar").textContent.indexOf(api.pdParaColar()) > 0, "P7h6 se o Claude não abrir, não há saída: " + el("pdMandar").textContent);
    await api.pdAbrir(); ok(el("btnPdAjuda").hidden === true, "P7h7 a ajuda do /easyankicards para quem usa o chat, onde ele não existe");
    conecta([{ id: "c1", nome: "Claude Code", pasta: "", versao: "19.331.0", jeito: "extensao" }]);
    ok(/^Faça os pedidos/.test(api.pdParaColar()) && /^claude:\/\/claude\.ai\//.test(link()), "P7h3 pela extensão o comando tem outro nome: " + api.pdParaColar());
    conecta();
    ok(/^claude:\/\/code\/new\?q=Faça os pedidos/.test(link()), "P7h4 só o Claude Code conectado, e abre no chat, que não tem a conexão: " + link());
    await api.pdAbrir(); ok(el("btnPdAjuda").hidden === false, "P7h8 no Claude Code, a ajuda do /easyankicards sumiu");
    ok(el("btnPdAbrir").onclick() === true && /Abrindo o Claude com o pedido escrito/.test(el("toast").textContent) && /Claude aberto pelo app com o pedido escrito · code/.test(api.registroAtual().map((x) => x.msg + " " + (x.extra || "")).join("\n")), "P7h5 abriu calado: " + el("toast").textContent);
    ok(/\/mcp__easyankicards__pedidos/.test(el("pdMandar").textContent), "P7i a janela não se atualizou ao conectar: " + el("pdMandar").textContent);
    await api.pdCopiar();
    ok(janela.__area === "/mcp__easyankicards__pedidos" && /cole na conversa/.test(el("pdMsg").textContent), "P7j copiou: " + janela.__area);
    const p = (await pede("pedidos.proximo")).resultado; await cartao("Crédito público", "Conceito");
    ok(/está fazendo seus pedidos/.test(el("pdMandar").textContent) && /Claude Code fazendo/.test(el("pdLista").textContent) && /1 item já entregue/.test(el("pdLista").textContent), "P7k fazendo: " + el("pdLista").textContent);
    await pede("pedidos.concluir", { pedido: p.pedido.id, resposta: "Fiz um. " + "bla ".repeat(100) });
    ok(el("btnPdVer_" + p.pedido.id).textContent === "Conferir" && /1 item/.test(el("btnPdVer_" + p.pedido.id).getAttribute("aria-label")) && /Pronto: 1 cartão/.test(el("pdEst_" + p.pedido.id).textContent) && /ver tudo/.test(el("btnPdMais_" + p.pedido.id).textContent), "P7l pronto: " + el("pdLista").textContent);
    el("btnPdMais_" + p.pedido.id).onclick(); ok(/ver menos/.test(el("btnPdMais_" + p.pedido.id).textContent), "P7m ver tudo não abriu");
    await api.pdConferir(p.pedido.id);
    ok(!el("dlgPedidos").open && el("dlgEsteira").open && !!el("estP_" + api.estPendentes()[0].id), "P7n conferir não levou à proposta");
    await api.pdAbrir();
    const q = (await pede("pedidos.proximo")).resultado, id = q.pedido.id;
    const tira = api.pdTirarPedindo(id); await 0;
    ok(L().some((x) => x.id === id) && /fazendo este pedido/.test(el("uiModalTexto") ? el("uiModalTexto").textContent : "fazendo este pedido"), "P7o tirou sem perguntar");
    el("uiModalOk").onclick(); await tira; ok(!L().some((x) => x.id === id), "P7p não tirou depois do sim");
    /* da tela de escolher os detalhes para a fila */
    el("dlgPedidos").close(); await api.piaAbrir();
    ok(!el("btnPiaFila").hidden, "P7q o botão da fila não apareceu");
    const n = L().length; await el("btnPiaFila").onclick();
    ok(L().length === n + 1 && L()[n].tipo === "topicos" && L()[n].fonte && el("dlgPedidos").open && !el("dlgPedirIA").open, "P7r da tela para a fila: " + JSON.stringify(L()[n]));
    api.iamPintar && api.iamPintar();
    ok(!el("hdrPedEst").hidden && /^\d+$/.test(el("hdrPedEst").textContent) && /na fila|pronto/.test(el("btnHdrPedir").title), "P7s o botão no alto não conta: " + el("btnHdrPedir").title);
  }
  {
    const { api, el, r } = cria({ navigator: undefined });
    if (r.janela.navigator) { Object.defineProperty(r.janela.navigator, "userAgent", { value: "Mozilla/5.0 (Linux; Android 14) Mobile", configurable: true }); await api.pdAbrir();
      ok(el("dlgJeitoIA").open && !el("dlgPedidos").open && !el("btnJei_claude"), "P7t no celular: a escolha, sem o Claude");
      await el("btnJei_colar").onclick();
      ok(el("dlgPedirIA").open && !el("dlgPedidos").open && el("btnPiaFila").hidden, "P7u no celular, copiar e colar"); }
  }

  /* ---- P8 ---- */
  {
    const h = src("docs/index.html"), m = src("docs/pedidos.js"), i = src("docs/i18n.js");
    ["dlgPedidos", "pdSug", "pdSugTit", "pdTexto", "btnPdAdd", "pdEntendi", "pdMsg", "pdLista", "pdMandar", "btnPdOutra", "btnPdX", "btnPiaFila"].forEach((id) => ok(h.indexOf('id="' + id + '"') > 0 && m.indexOf('"' + id + '"') > 0, "P8b sem " + id));
    ok(/pdIniciar\(\)/.test(h) && /src="pedidos\.js"/.test(h) && /"pedidos\.js"/.test(src("docs/sw.js")), "P8c não está ligado");
    const usadas = new Set(Array.from((m + h).matchAll(/["'](pd_[a-z0-9_]+)["']/g), (x) => x[1]));
    ["pdE", "fila", "fazendo", "parou", "pronto"].slice(1).forEach((e) => usadas.add("pd_est_" + e)); ["pares", "leis"].forEach((e) => usadas.add("pd_e_" + e)); ["cartoes", "resumo", "questoes"].forEach((e) => usadas.add("pd_c_" + e));
    usadas.forEach((k) => { if (/_$/.test(k)) return; ok(i.split('"' + k + '":').length === 3, "P8d texto fora dos dois idiomas: " + k); });
    ok(/const PD_PROG = "([\d.]+)"/.exec(m)[1] === "19.325.0", "P8e a versão que tem o comando");
  }
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
