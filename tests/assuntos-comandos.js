/* =====================================================================
 * OS PARES REPETIDOS, AVALIADOS POR UM AGENTE (19.324.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  D1. assuntos.pares lê os pares com o código, os dois lados e o critério, e não muda nada.
 *  D2. assuntos.avaliar só propõe: nenhum vínculo nasce antes do aceite, e a avaliação nunca entra no aceite em lote.
 *  D3. Código desconhecido é devolvido; duas respostas para o mesmo par é erro; o par à espera não entra duas vezes.
 *  D4. Guardar: mesmo = ALTA, em parte = MEDIA, diferente = não volta; o motivo do agente fica no vínculo.
 *  D5. A pessoa corrige: a resposta dela vale, sem o motivo do agente; sem resposta vai para Depois e continua na lista.
 *  D6. O par já respondido na janela não muda. Desfazer volta tudo. Recusar a avaliação não marca o par como diferente.
 *  D7. Na janela: sem conexão leva a conectar; com conexão copia o pedido; quando as respostas chegam, mostra o caminho.
 *  D8. Tudo ligado, nos dois idiomas; os nomes dos tópicos não vão para o registro.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");
const src = (a) => fs.readFileSync(path.join(__dirname, "..", "docs", a), "utf8");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const daqui = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
  const cria = () => {
    const ws = [];
    class W { constructor(u) { this.u = u; ws.push(this); } send() {} close() {} }
    const r = rodar({ WebSocket: W, setTimeout: () => 1 }), api = r.api, el = (id) => r.janela.document.getElementById(id);
    let copias = [];
    api.bkAntesLojaDefinir({ ler: async () => copias, gravar: async (l) => { copias = l; } });
    const fila = { lista: [], ler: async () => JSON.parse(JSON.stringify(fila.lista)), gravar: async (l) => { fila.lista = JSON.parse(JSON.stringify(l)); } };
    api.estLojaDefinir(fila);
    api.matIniciar(); api.edIniciar(); api.hubIniciar(); api.masIniciar(); api.pmIniciar(); api.cncIniciar(); api.estIniciar();
    api.edCriar("ISS", ["# ISS | prova: " + daqui(60) + " | horas: 20", "@ Direito Financeiro :: 5", "+ Receita pública orçamentária :: 5", "+ Crédito público :: 3", "+ Despesa pública :: 3"].join("\n"));
    api.edCriar("SEFAZ", ["# SEFAZ | prova: " + daqui(90) + " | horas: 20", "@ Noções de Direito Financeiro :: 5", "+ Receita pública orçamentária :: 5", "+ Crédito público :: 3", "+ Despesa pública :: 3"].join("\n"));
    api.hubPintarAgenda();
    const eac = r.janela.eac;
    const pares = async () => (await eac.executar("assuntos.pares", {})).resultado;
    const cod = async (re) => (await pares()).pares.find((x) => re.test(x.a.topico)).codigo;
    /* a avaliação de sempre: Receita = mesmo, Crédito = parte, Despesa = diferente */
    const avalia = async (R) => {
      const L = [["mesmo", /Receita/, "mesma lei e mesmo alcance"], ["parte", /Crédito/, "o ISS cobra o limite municipal"], ["diferente", /Despesa/, "só o nome coincide"]].slice(0, R || 3), ps = [];
      for (const [resposta, re, motivo] of L) ps.push({ codigo: await cod(re), resposta, motivo });
      return eac.executar("assuntos.avaliar", { pares: ps, agente: "Claude" });
    };
    const p1 = () => api.estPendentes().filter((p) => p.tipo === "assunto" && !p.adiada)[0];
    const it = (p, re) => p.itens.find((x) => re.test(x.s.de.topico));
    const v = (re) => api.vinculosAtual().find((x) => re.test(x.a));
    const conecta = () => { api.pmLigar(true); const w = ws[ws.length - 1]; w.onopen(); w.onmessage({ data: JSON.stringify({ t: "ola", agente: "Claude Code", versao: "19.322.0" }) }); return w; };
    return { api, el, eac, pares, cod, avalia, p1, it, v, conecta, janela: r.janela, log: () => r.api.registroAtual().map((x) => JSON.stringify(x)) };
  };
  const sugs = (api) => api.hubVinculosSugeridos(api.editaisLista()).length;

  /* ---- D1, D2, D3 ---- */
  {
    const { api, el, eac, pares, cod, avalia, p1, log } = cria();
    const r = await pares(), x = r.pares.find((y) => /Receita/.test(y.a.topico));
    ok(r.total === 3 && r.faltaAvaliar === 3 && r.pares.length === 3 && /^[A-Z][2-9][A-Z][2-9][A-Z]$/.test(x.codigo) && x.jaAvaliado === false, "D1a a leitura: " + JSON.stringify(r).slice(0, 200));
    ok(x.a.edital && x.b.edital && x.a.edital !== x.b.edital && /Financeiro/.test(x.a.disciplina) && Array.isArray(x.a.subtopicos) && x.porqueSugeriu === "mesmo nome", "D1b falta contexto no par: " + JSON.stringify(x));
    ok(/Na dúvida, responda EM PARTE/.test(r.criterio) && !/FORMATO|\{/.test(r.criterio), "D1c o critério: " + String(r.criterio).slice(-120));
    ok((await eac.executar("assuntos.pares", { limite: 1 })).resultado.pares.length === 1 && api.estPendentes().length === 0 && api.vinculosAtual().length === 0, "D1d ler mudou alguma coisa ou ignorou o limite");
    const s = await eac.simular("assuntos.avaliar", { pares: [{ codigo: x.codigo.toLowerCase(), resposta: "mesmo", motivo: "igual" }, { codigo: "Z9Z9Z", resposta: "parte", motivo: "?" }] });
    ok(s.ok && s.resumo.pares === 1 && s.resumo.semAvaliar === 2 && s.detalhes.codigosDesconhecidos.join() === "Z9Z9Z", "D3a código desconhecido: " + JSON.stringify(s).slice(0, 250));
    const so = await eac.executar("assuntos.avaliar", { pares: [{ codigo: "Z9Z9Z", resposta: "parte", motivo: "?" }], agente: "Claude" });
    ok(!so.ok && /Z9Z9Z/.test(JSON.stringify(so)), "D3b só códigos desconhecidos passou: " + JSON.stringify(so));
    const duas = await eac.executar("assuntos.avaliar", { pares: [{ codigo: x.codigo, resposta: "parte", motivo: "a" }, { codigo: x.codigo, resposta: "mesmo", motivo: "b" }], agente: "Claude" });
    ok(!duas.ok && /duas respostas/.test(JSON.stringify(duas)), "D3c duas respostas para o par: " + JSON.stringify(duas));
    ok(!(await eac.executar("assuntos.avaliar", { pares: [{ codigo: x.codigo, resposta: "igual", motivo: "a" }] })).ok && !(await eac.executar("assuntos.avaliar", { pares: [{ codigo: x.codigo, resposta: "mesmo" }] })).ok, "D3d resposta fora da lista ou sem motivo passou");
    const a = await avalia(2);
    ok(a.ok && a.proposto && a.resumo.mesmo === 1 && a.resumo.parte === 1 && api.vinculosAtual().length === 0 && sugs(api) === 3, "D2a avaliar já gravou: " + JSON.stringify(a).slice(0, 200));
    ok(p1().itens.length === 2 && p1().titulo === "Avaliar 2 pares de assuntos" && p1().autor.nome === "Claude", "D2b a proposta: " + p1().titulo);
    await api.estAbrir(); api.estPintar();
    ok(el("btnEstTudo").hidden === true, "D2c a avaliação entrou no aceitar de uma vez");
    const b = await avalia(3);
    ok(api.estPendentes().length === 2 && api.estPendentes()[1].itens.length === 1 && /Despesa/.test(api.estPendentes()[1].itens[0].s.de.topico), "D3e o par à espera entrou duas vezes: " + JSON.stringify(b).slice(0, 200));
    const r2 = await pares();
    ok(r2.total === 3 && r2.faltaAvaliar === 0 && r2.pares.every((y) => y.jaAvaliado), "D3f o avaliado não aparece como avaliado");
    ok(!log().some((l) => /Receita pública|Crédito público/.test(l) && /VINC/.test(l)), "D8a nome de tópico no registro");
  }
  /* os sem avaliação vêm primeiro */
  {
    const { avalia, pares } = cria();
    await avalia(2);
    const r = await pares();
    ok(r.faltaAvaliar === 1 && /Despesa/.test(r.pares[0].a.topico) && !r.pares[0].jaAvaliado, "D3g o que falta não veio primeiro");
  }

  /* ---- D4, D6 (desfazer) ---- */
  {
    const { api, el, avalia, p1, v, log } = cria();
    await avalia();
    const id = p1().id;
    await api.estAbrir();
    const tx = el("estLista").textContent;
    ok(/ISS/.test(tx) && /SEFAZ/.test(tx) && /Receita pública/.test(tx) && /o ISS cobra o limite municipal/.test(tx), "D4a a tela sem os lados ou sem o motivo: " + tx.slice(0, 300));
    ok(el("btnAs_" + id + "_0_mesmo").getAttribute("aria-pressed") === "true" && el("btnAs_" + id + "_0_parte").getAttribute("aria-pressed") === "false" && el("btnEstAc_" + id).textContent === "Guardar 3 respostas", "D4b o botão: " + el("btnEstAc_" + id).textContent);
    ok(!el("estBarra").hidden && /1 decisão de assuntos repetidos/.test(el("dlgEsteira").textContent + el("estResumo").textContent), "D4j a barra ou o resumo do alto: " + el("estResumo").textContent);
    ok(/1 igual · 1 em parte · 1 diferente/.test(el("estBarra").textContent), "D4c a conta: " + el("estBarra").textContent);
    await el("btnEstAc_" + id).onclick();
    ok(api.vinculosAtual().length === 2 && v(/receita/i).conf === "ALTA" && v(/receita/i).origem === "ia" && v(/receita/i).por === "mesma lei e mesmo alcance" && v(/cr[eé]dito/i).conf === "MEDIA" && v(/cr[eé]dito/i).sugestao === "RECORTE", "D4d o que foi gravado: " + JSON.stringify(api.vinculosAtual()));
    ok(sugs(api) === 0 && !p1(), "D4e o diferente voltou a ser sugerido");
    ok(/3 pares resolvidos/.test(el("toast").textContent), "D4f o aviso: " + el("toast").textContent);
    ok(log().some((l) => /avaliação do agente guardada/.test(l) && /2 ligado/.test(l)), "D4g sem registro");
    await api.estAcaoDesfazer(id);
    ok(api.vinculosAtual().length === 0 && sugs(api) === 3 && p1() && p1().itens.length === 3, "D6a desfazer deixou rastro: " + api.vinculosAtual().length + " / " + sugs(api));
  }

  /* ---- D5 ---- */
  {
    const { api, el, eac, avalia, p1, it, v } = cria();
    await avalia();
    const id = p1().id, k = (re) => it(p1(), re).k, i = (re) => p1().itens.findIndex((x) => re.test(x.s.de.topico));
    await api.estAbrir();
    await api.asResponder(id, k(/Receita/), "parte");
    ok(el("btnAs_" + id + "_" + i(/Receita/) + "_parte").getAttribute("aria-pressed") === "true" && /Claude marcaria Mesmo: mesma lei/.test(el("asPq_" + id + "_" + i(/Receita/)).textContent), "D5a a correção não aparece: " + el("asPq_" + id + "_" + i(/Receita/)).textContent);
    await api.asResponder(id, k(/Despesa/), "diferente");
    ok(it(p1(), /Despesa/).r === "" && el("btnEstAc_" + id).textContent === "Guardar 2 respostas" && /1 sem resposta/.test(el("estBarra").textContent), "D5b tocar de novo não tirou a resposta: " + el("estBarra").textContent);
    await api.asGuardar(id);
    ok(v(/receita/i).conf === "MEDIA" && v(/receita/i).origem !== "ia" && !v(/receita/i).por && v(/cr[eé]dito/i).origem === "ia", "D5c a correção gravada como se fosse do agente: " + JSON.stringify(v(/receita/i)));
    const resto = api.estPendentes().filter((p) => p.tipo === "assunto");
    ok(sugs(api) === 1 && resto.length === 1 && !!resto[0].adiada && resto[0].titulo === "Avaliar 1 par de assuntos", "D5d o par sem resposta sumiu ou virou diferente: " + sugs(api) + " " + JSON.stringify(resto.map((p) => p.titulo)));
    const res = (await eac.executar("esteira.resultado", { ids: [id] })).resultado;
    ok(res.conta.entrou === 1 && res.conta.entrou_ajustado === 1 && /= Em parte/.test(JSON.stringify(res)), "D5e o agente não sabe o que mudou: " + JSON.stringify(res.conta));
  }

  /* ---- D6 ---- */
  {
    const { api, el, avalia, p1, eac, cod } = cria();
    await avalia();
    const id = p1().id;
    /* na janela, a pessoa responde os três ao contrário */
    api.masAbrir(api.hubVinculosSugeridos(api.editaisLista()));
    api.masLista().forEach((x, i) => { if (/Receita/.test(x.s.de.topico) !== (x.r === "diferente")) api.masResponder(i, "diferente"); });
    api.masLista().forEach((x, i) => { if (/Despesa/.test(x.s.de.topico) && x.r !== "mesmo") api.masResponder(i, "mesmo"); if (/Crédito/.test(x.s.de.topico) && x.r) api.masResponder(i, x.r); });
    api.masGuardar();
    const antes = JSON.stringify(api.vinculosAtual());
    ok(api.vinculosAtual().length === 1 && api.vkSugRecusados().length === 1, "D6b a partida: " + antes);
    ok(api.asNaJanela().n === 1, "D6k a janela conta os já respondidos: " + api.asNaJanela().n);
    await api.estAbrir();
    ok(el("btnEstAc_" + id).textContent === "Guardar 1 resposta" && /2 você já respondeu/.test(el("estBarra").textContent) && /Você já respondeu este par/.test(el("estLista").textContent), "D6c a tela não diz o que já foi respondido: " + el("estBarra").textContent);
    await api.asGuardar(id);
    ok(api.vinculosAtual().length === 2 && api.vkSugRecusados().length === 1 && api.vinculosAtual().some((x) => /despesa/i.test(x.a) && x.conf === "ALTA") && !api.vinculosAtual().some((x) => /receita/i.test(x.a)), "D6d a avaliação passou por cima da pessoa: " + JSON.stringify(api.vinculosAtual()));
    await api.estAcaoDesfazer(id);
    ok(JSON.stringify(api.vinculosAtual().map((x) => x.a)) === JSON.stringify(JSON.parse(antes).map((x) => x.a)) && api.vkSugRecusados().length === 1, "D6e desfazer tirou o que a pessoa marcou");
  }
  {
    const { api, el, avalia, p1, eac, cod } = cria();
    await avalia();
    /* corrigida antes de recusar: o que se lembra é a resposta que o agente mandou */
    await api.asResponder(p1().id, p1().itens[0].k, "diferente");
    await api.estAcaoRecusar([p1().id]);
    ok(!p1() && sugs(api) === 3 && api.vkSugRecusados().length === 0, "D6f recusar a avaliação mexeu nos pares");
    const c = await cod(/Receita/);
    const r = await eac.executar("assuntos.avaliar", { pares: [{ codigo: c, resposta: "mesmo", motivo: "insisto" }], agente: "Claude" });
    ok(!r.ok && r.jaRecusados && r.jaRecusados.length === 1, "D6g a mesma resposta recusada voltou: " + JSON.stringify(r).slice(0, 200));
    ok((await eac.executar("assuntos.avaliar", { pares: [{ codigo: c, resposta: "parte", motivo: "outra leitura" }], agente: "Claude" })).ok, "D6h a resposta nova foi barrada junto");
    /* todos respondidos na janela: só resta tirar da lista; edital apagado: não dá para aceitar */
    api.masAbrir(api.hubVinculosSugeridos(api.editaisLista()).filter((x) => /Receita/.test(x.de.topico)));
    api.masGuardar();
    await api.estAbrir();
    const p = p1(), b = el("btnEstAc_" + p.id);
    ok(b.textContent === "Tirar da lista" && !b.disabled, "D6i o botão com tudo respondido: " + b.textContent);
    const n = JSON.stringify(api.vinculosAtual());
    await api.asGuardar(p.id);
    ok(!p1() && JSON.stringify(api.vinculosAtual()) === n, "D6j tirar da lista mudou um vínculo");
  }

  /* só a mesma lei: "mesmo" vem com alerta; edital apagado: o par não pode mais entrar */
  {
    const { api, el, eac, p1, janela } = cria();
    janela.localStorage.setItem("eac_leis", JSON.stringify({ lrf: { id: "lrf", nome: "LRF", topicos: ["direito financeiro›receita da união", "nocoes de direito financeiro›gestão fiscal"] } }));
    api.edCriar("TCE", "# TCE | prova: " + daqui(70) + " | horas: 20\n@ Direito Financeiro :: 5\n+ Receita da União :: 5");
    api.edCriar("TCM", "# TCM | prova: " + daqui(80) + " | horas: 20\n@ Nocoes de Direito Financeiro :: 5\n+ Gestão fiscal :: 5");
    const x = (await eac.executar("assuntos.pares", {})).resultado.pares.find((y) => /mesma lei/.test(y.porqueSugeriu));
    ok(!!x, "D3h o par da mesma lei não chegou ao agente");
    await eac.executar("assuntos.avaliar", { pares: [{ codigo: x.codigo, resposta: "mesmo", motivo: "a mesma lei" }, { codigo: (await eac.executar("assuntos.pares", {})).resultado.pares.find((y) => /mesmo nome/.test(y.porqueSugeriu)).codigo, resposta: "mesmo", motivo: "igual" }], agente: "Claude" });
    await api.estAbrir();
    const p = p1(), i = p.itens.findIndex((y) => (y.avisos || []).length), id = p.id;
    ok(p.itens.filter((y) => y.avisos.length).length === 1 && p.itens[i].s.motivo === "lei" && /só achou a mesma lei/.test(el("asAv_" + id + "_" + i).textContent) && el("asAv_" + id + "_" + (1 - i)).hidden, "D3i o 'mesmo' por causa da lei, sem alerta: " + JSON.stringify(p.itens.map((y) => y.avisos)));
    await api.asResponder(id, p.itens[i].k, "parte");
    ok(el("asAv_" + id + "_" + i).hidden, "D3j o alerta ficou depois da correção");
    const L = api.editaisLista(), k = L.findIndex((e) => /TCE/.test(e.texto));
    L.splice(k, 1);
    api.estPintar();
    ok(/este edital não existe mais/.test(el("estLista").textContent) && el("btnEstAc_" + id).textContent === "Guardar 1 resposta", "D4h par de edital apagado: " + el("btnEstAc_" + id).textContent);
    await api.asGuardar(id);
    ok(api.vinculosAtual().length === 1 && api.vinculosAtual()[0].conf === "ALTA", "D4i o par do edital apagado foi ligado: " + JSON.stringify(api.vinculosAtual()));
  }

  /* ---- D7 ---- */
  {
    const { api, el, avalia, p1, conecta, janela, log } = cria();
    const abre = () => api.masAbrir(api.hubVinculosSugeridos(api.editaisLista()));
    const azuis = () => ["btnMasVer", "btnMasClaude", "btnMasGemini"].filter((id) => el("masIa").textContent && /btn-azul/.test((el(id) || {}).className || ""));
    abre();
    ok(el("btnMasClaude").textContent === "Pedir ao Claude" && !/btn-azul/.test(el("btnMasClaude").className), "D7a o botão sem conexão: " + el("btnMasClaude").className);
    await el("btnMasClaude").onclick();
    ok(el("dlgClaude").open && el("dlgMesmoAssunto").open && /não está conectado/.test(el("masMsg").textContent) && !janela.__area, "D7b sem conexão não levou a conectar: " + el("masMsg").textContent);
    conecta();
    ok(/btn-azul/.test(el("btnMasClaude").className) && el("masMsg").hidden === true, "D7c conectou e a janela não acompanhou: " + el("masMsg").textContent);
    el("toast").textContent = ""; await el("btnMasClaude").onclick();
    ok(el("toast").textContent === "", "D7o a janela já avisa, e apareceu um segundo aviso: " + el("toast").textContent);
    ok(/assuntos_pares os 3 pares/.test(janela.__area) && /assuntos_avaliar/.test(janela.__area) && /material_ler/.test(janela.__area) && /Pedido copiado/.test(el("masMsg").textContent), "D7d o pedido: " + janela.__area);
    /* (19.331.0) copiar é a reserva: o botão da mensagem abre o Claude com o mesmo pedido */
    ok(el("btnMasAbrir").textContent === "Abrir no Claude" && decodeURIComponent(el("btnMasAbrir").href.split("?q=")[1]) === janela.__area && /btn-min/.test(el("btnMasAbrir").className), "D7l o botão que abre o Claude: " + el("btnMasAbrir").href);
    await avalia();
    ok(/Claude avaliou 3 pares/.test(el("masIa").textContent) && el("btnMasVer").textContent === "Conferir 3 respostas" && el("masMsg").hidden === true, "D7e as respostas chegaram e a janela não disse: " + el("masIa").textContent);
    ok(azuis().join() === "btnMasVer", "D7f mais de um botão principal: " + azuis());
    ok(api.masLista().every((x) => x.de === "app"), "D7g a resposta do agente mexeu nas da pessoa");
    await el("btnMasVer").onclick();
    ok(!el("dlgMesmoAssunto").open && el("dlgEsteira").open && !!el("btnAs_" + p1().id + "_0_mesmo") && /Guardar 3/.test(el("btnEstAc_" + p1().id).textContent), "D7h o caminho não abriu a avaliação");
    ok(log().some((l) => /sem conexão/.test(l)) && log().some((l) => /pedido copiado/.test(l)), "D7i sem registro");
    /* a caixa de colar aberta não é apagada pela chegada */
    const x = cria();
    x.api.masAbrir(x.api.hubVinculosSugeridos(x.api.editaisLista()));
    x.janela.navigator.clipboard.readText = async () => { throw new Error("não"); };
    await x.api.masColar();
    const ta = x.el("masCola"); ta.value = "meio texto";
    await x.avalia();
    ok(x.el("masCola") === ta && ta.value === "meio texto", "D7j a chegada apagou o que estava sendo colado");
  }
  /* já preparado, só fechado: em vez de mandar preparar de novo, o pedido vai escrito */
  {
    const { api, el, janela, conecta } = cria();
    conecta().onclose();
    api.masAbrir(api.hubVinculosSugeridos(api.editaisLista()));
    await el("btnMasClaude").onclick();
    ok(!el("dlgClaude").open && /Pedido copiado/.test(el("masMsg").textContent) && decodeURIComponent(el("btnMasAbrir").href).indexOf(janela.__area) > 0, "D7m o Claude fechado, e o app manda preparar tudo de novo: " + el("masMsg").textContent);
    api.pmLigar(false); await el("btnMasClaude").onclick();
    ok(el("dlgClaude").open && /não está conectado/.test(el("masMsg").textContent), "D7n desligada, prometeu abrir");
  }
  /* no celular não há conector: o botão não aparece */
  {
    const { api, el, janela } = cria();
    janela.navigator.userAgent = "Mozilla/5.0 (Linux; Android 14) Mobile";
    api.masAbrir(api.hubVinculosSugeridos(api.editaisLista()));
    ok(!/Pedir ao Claude/.test(el("masIa").textContent) && /Copiar o relatório/.test(el("masIa").textContent), "D7k no celular: " + el("masIa").textContent);
  }

  /* ---- D8 ---- */
  {
    const h = src("index.html"), i = src("i18n.js");
    ok(h.indexOf('<script src="assuntos-comandos.js">') > h.indexOf('<script src="comandos.js">') && src("sw.js").indexOf('"assuntos-comandos.js"') > 0, "D8b arquivo sem ligação");
    ["ajuda", "lei_nova", "cartao_novo", "cartao_alterado", "repetido", "lugar", "resumo", "questao", "lei", "edital", "assunto", "pasta"].forEach((x) => ["est_t_", "est_exp_", "est_rs_"].forEach((k) => ok(i.split('"' + k + x + '"').length === 3, "D8e o tipo " + x + " sem o texto " + k)));
    ["est_t_assunto", "est_exp_assunto", "est_av_mesma_lei", "as_tit1", "as_tit", "as_pedido1", "as_pedido", "as_veio", "as_ver1", "as_conecte", "as_tirar", "mas_criterio"].forEach((k) => ok(i.split('"' + k + '"').length === 3, "D8c texto sem os dois idiomas: " + k));
    ok(src("ponte-mcp.js").indexOf("asChegou()") > 0 && src("esteira.js").indexOf("asChegou()") > 0, "D8d a janela não fica sabendo do que chega");
  }
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "assuntos-comandos: tudo certo"); process.exit(f.length ? 1 : 0); });
