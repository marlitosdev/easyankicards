/* =====================================================================
 * O BOTÃO IA E A JANELA "PREPARAR O CLAUDE" (19.321.0; por cliques desde a 19.331.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  C1. O botão IA abre o menu; Gemini leva ao preparo (sem chave) ou à chave, Claude à janela, e a terceira linha às
 *      permissões. Escape e o toque fora fecham.
 *  C2. As duas luzes são independentes: a do Gemini é a chave guardada, a do Claude é estar conectado agora.
 *  C3. O caminho por cliques, do começo ao fim: baixar liga a conexão e mostra como instalar; o passo 2 fica verde sozinho
 *      quando o Claude aparece; no fim, pedir. Só um botão azul por vez, e nenhum passo pede o que já foi feito.
 *  C4. O que impede a conexão aparece num aviso só, com o botão que resolve: desligada, bloqueada pelo navegador, prestes a
 *      perguntar. A permissão tenta os dois nomes; o bloqueio vai para o registro uma vez; liberar tenta de novo na hora.
 *  C5. "Avançado": o comando copia num toque, e diz o que falhou sem esconder o comando. Fica fechado para quem não o procurou.
 *  C6. No celular não há passos: só a explicação. C7. O pedido pronto cita ferramentas que existem.
 *  C9. Várias conversas: a lista no passo 3. Programa velho demais pede troca pelo caminho certo (extensão: baixar a nova;
 *      PowerShell: o comando); velho que ainda serve não incomoda ninguém.
 *      Mais de uma conexão não é pendência: a janela diz isso, mas não quando há um aviso pedindo para mexer nelas.
 *  C14. Um jeito só de instalar: o app diz qual já viu, avisa antes de oferecer o outro, e não afirma o que não sabe.
 *  C15. Conferir, instalar, atualizar e remover: o que fazer em cada jeito, com o pedido pronto; o comando de remover desfaz o de
 *      instalar; a versão instalada e a atual, sem confundir com a do app; "Já removi um" tira o aviso na hora, sem mentir.
 *  C10. A ajuda do PowerShell diz no fim o que cada comando mostra.
 *  C11. O /easyankicards: oferecido só ao Claude Code em dia que ainda não o tem; quem tem é avisado de como usar.
 *  C12. Onde o Claude abre: no chat ou no Claude Code, conforme quem conecta; o pedido vai inteiro no endereço.
 *  C13. Como instalar, com imagens: o botão abre a página Extensões direto; os quadros se veem a qualquer hora, sem um segundo
 *      botão azul; as imagens são do próprio app e não levam dado escondido.
 *  C8. Tudo ligado no index.html e no sw.js; cada texto e cada peça da janela existe; o arquivo da extensão também.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");
const src = (a) => fs.readFileSync(path.join(__dirname, "..", "docs", a), "utf8");
const PG = /const VERSAO = "([^"]+)"/.exec(src("mcp/eac-mcp.js"))[1];
const MIN = /const PM_MIN = "([^"]+)"/.exec(src("ponte-mcp.js"))[1];

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const cria = (loja) => {
    const ws = [];
    class W { constructor(u) { this.u = u; ws.push(this); } send() {} close() {} }
    const r = rodar({ WebSocket: W, lojaInicial: loja || {}, setTimeout: () => 1 });   /* os prazos ficam parados, só nesta janela */
    const el = (id) => r.janela.document.getElementById(id), nav = r.janela.navigator;
    const log = () => r.api.registroAtual().filter((x) => x.tipo === "AGENTES").map((x) => x.msg);
    const lista = (l, mais) => ws[ws.length - 1].onmessage({ data: JSON.stringify(Object.assign({ t: "conversas", lista: l }, mais)) });
    return { api: r.api, janela: r.janela, el, nav, ws, log, lista, loja: (k) => r.janela.localStorage.getItem(k) };
  };
  const passo = (el, n) => /cnc-(vez|ok|alerta|depois)/.exec(el("cncP" + n).className)[1];
  const passos = (el) => [1, 2, 3].map((n) => passo(el, n)).join();
  /* os botões azuis à vista: o de um passo que não aparece não conta */
  const azuis = (el) => ["btnCncAviso", "btnCncBaixar", "btnCncAbrir", "btnCncPedir", "btnCncAbrir3"].filter((id) => !el(id).hidden
    && !(id === "btnCncAviso" && el("cncAviso").hidden) && !(id === "btnCncAbrir" && el("cncQuadros").hidden) && (id === "btnCncAviso" || /btn-azul/.test(el(id).className))).join();
  const conecta = (w, nome) => { w.onopen(); w.onmessage({ data: JSON.stringify({ t: "ola", agente: nome || "Claude Code", versao: PG }) }); };
  const permite = (nav, f) => { nav.permissions = { query: async ({ name }) => { const x = f(name); if (!x) throw new TypeError("nome desconhecido"); return x; } }; };
  const EXT = (v) => ({ id: "x", nome: "claude-ai", pasta: "", versao: v || PG, jeito: "extensao" });
  const COD = (v, id) => ({ id: id || "a", nome: "Claude Code", pasta: "estudos", versao: v || PG });

  /* ---- C1, C2 ---- */
  {
    const { api, janela, el } = cria();
    api.cncIniciar(); api.iacPintarSelo();
    ok(el("hdrIaTxt").textContent === "🔌 Agentes" && !/\b(tem|claude)\b/.test(el("btnHdrIa").className) && /colar a chave/.test(el("btnHdrIa").title) && /preparar/.test(el("btnHdrIa").title), "C1a o botão apagado: " + el("btnHdrIa").title);
    /* (19.343.0) um toque abre a janela Agentes, com o Gemini, o Claude e as permissões */
    el("btnHdrIa").onclick();
    ok(el("dlgAgentes").open && el("iamGemEst").textContent === "colar a chave" && el("iamClaEst").textContent === "preparar", "C1b a janela Agentes: " + el("iamClaEst").textContent);
    el("iamGemini").onclick();
    ok(el("dlgJeitoIA").open && !el("jeiGemini").hidden && !el("dlgVzChave").open && !el("dlgAgentes").open, "C1d Gemini sem chave não abriu o preparo");
    el("btnHdrIa").onclick(); el("iamClaude").onclick();
    ok(el("dlgClaude").open && !el("dlgAgentes").open, "C1e Claude não abriu a janela");
    el("dlgJeitoIA").close(); el("dlgClaude").close();
    /* e "Pedir à IA" está ao lado, também a um toque */
    ok(/^Pedir à IA — /.test(el("btnHdrPedir").getAttribute("aria-label")) && el("hdrPedEst").hidden === true, "C1f o botão Pedir à IA: " + el("btnHdrPedir").getAttribute("aria-label"));
    el("btnHdrPedir").onclick();
    ok(el("dlgPedirIA").open || el("dlgPedidos").open || el("dlgJeitoIA").open, "C1g Pedir à IA não abriu nada");
    const pg = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8"), topo = pg.slice(pg.indexOf("<header>"), pg.indexOf("</header>")), dentro = (id, de, ate) => pg.indexOf(de) < pg.indexOf('id="' + id + '"') && pg.indexOf('id="' + id + '"') < pg.indexOf(ate, pg.indexOf(de));
    ok(["btnEsteira", "btnHdrPedir", "btnHdrIa", "btnHdrFuga", "btnHdrConfig"].map((x) => topo.indexOf('id="' + x + '"')).every((x, i, l) => x > 0 && (!i || x > l[i - 1])) && !/id="iaMenu"/.test(pg), "C1i a ordem dos botões no alto");
    ok(["iamGemini", "iamClaude", "pmChave"].every((x) => dentro(x, 'id="dlgAgentes"', "</dialog>")), "C1j a janela Agentes não reúne tudo");
    ok(["btnEstPedir", "btnEstSugerir", "btnEstAgentes"].every((x) => dentro(x, 'id="estIa"', "</div>") && !dentro(x, 'id="estMaisMenu"', "</div>")), "C1k em Para conferir, os três botões não estão à vista");
    api.vzGuardarChave("AIzaTESTE123456"); api.iacPintarSelo();
    ok(/\btem\b/.test(el("btnHdrIa").className) && !/\bclaude\b/.test(el("btnHdrIa").className) && /acesa/.test(el("iamGemLuz").className) && !/acesa/.test(el("iamClaLuz").className), "C2a a chave acendeu a luz errada: " + el("btnHdrIa").className);
  }

  {
    const { api, el } = cria({ eac_chave_gemini: "AIzaTESTE-0000000000000000" });
    api.cncIniciar(); api.iacPintarSelo();
    el("btnHdrIa").onclick(); el("iamGemini").onclick();
    ok(el("dlgVzChave").open && !el("dlgJeitoIA").open, "C1h Gemini com chave não abriu a chave");
  }

  /* ---- C3: do começo ao fim, só com cliques ---- */
  {
    const { api, el, nav, ws, log, lista, loja } = cria();
    nav.permissions = undefined;
    api.pmIniciar(); api.pdIniciar(); api.jeiIniciar(); api.cncIniciar(); api.cncAbrir();
    ok(passos(el) === "vez,depois,depois" && azuis(el) === "btnCncBaixar" && el("btnCncBaixar").textContent === "Baixar a extensão" && el("cncAviso").hidden === true && el("cncQuadros").hidden === true
      && el("btnCncDesligar").hidden === true && el("cncSemClaude").hidden === false && el("cncAv").open === false && ws.length === 0, "C3a nunca preparou: " + passos(el) + " " + azuis(el));
    ok(/conta gratuita/.test(el("cncT1").textContent), "C3a2 não diz que serve a conta gratuita: " + el("cncT1").textContent);
    const b = el("btnCncBaixar").onclick();
    ok(b !== false && api.pmLigado() && ws.length === 1 && loja("eac_mcp_baixou") === PG && /Extensão baixada/.test(el("toast").textContent) && log().some((x) => /extensão do Claude baixada/.test(x)), "C3b baixar não ligou a conexão, ou calou: " + el("toast").textContent);
    await b;
    ok(passos(el) === "ok,vez,depois" && azuis(el) === "btnCncAbrir" && el("cncQuadros").hidden === false && el("btnCncBaixar").textContent === "Baixar de novo" && el("iamClaEst").textContent === "falta instalar" && el("cncN1").textContent === "✓", "C3c baixada: " + passos(el) + " " + azuis(el) + " " + el("iamClaEst").textContent);
    ok(el("btnCncAbrir").href === "claude://claude.ai/settings/desktop/extensions" && el("btnCncAbrir").onclick() === true && /na página Extensões/.test(el("toast").textContent)
      && api.registroAtual().some((x) => /Claude aberto pelo app/.test(x.msg) && x.extra === "na página Extensões"), "C3d o botão não leva à página Extensões: " + el("btnCncAbrir").href + " · " + el("toast").textContent);
    ws[0].onopen(); lista([EXT()]);
    ok(passos(el) === "ok,ok,ok" && azuis(el) === "btnCncPedir" && el("cncQuadros").hidden === true && el("cncTit3").textContent === "Claude conectado" && /Permitir sempre/.test(el("cncT3").textContent) && loja("eac_mcp_visto") === "1" && el("cncSemClaude").hidden === true
      && el("btnCncDesligar").hidden === false, "C3e instalada, e os passos não ficaram verdes sozinhos: " + passos(el) + " " + azuis(el) + " " + el("cncT3").textContent);
    ok(Array.from(el("cncLista").children[0].children).map((x) => x.textContent).join("|") === "|Claude|ainda não usou o app" && /\bclaude\b/.test(el("btnHdrIa").className) && el("iamClaEst").textContent === "conectado" && api.pmAgenteAtual() === "Claude", "C3f o nome técnico foi para a tela: " + el("cncLista").textContent);
    await el("btnCncPedir").onclick();
    ok(!el("dlgClaude").open && el("dlgPedidos").open && loja("eac_pia_jeito") === "claude", "C3g o último passo não leva ao pedido");
    el("dlgPedidos").close(); api.cncAbrir(); ws[0].onclose();
    ok(passos(el) === "ok,ok,vez" && azuis(el) === "btnCncAbrir3" && /fechado ou ainda não respondeu/.test(el("cncT3").textContent) && el("iamClaEst").textContent === "esperando" && !/\bclaude\b/.test(el("btnHdrIa").className) && el("cncLista").hidden === true, "C3h o Claude fechou: " + passos(el) + azuis(el));
    el("btnCncVoltar").onclick();
    ok(!el("dlgClaude").open && el("dlgJeitoIA").open && !el("jeiEscolha").hidden, "C3i voltar às opções");
    /* a página recarregada antes de instalar continua no passo 2 */
    const z = cria({ eac_mcp_ligado: "1", eac_mcp_baixou: PG });
    z.nav.permissions = undefined; z.api.pmIniciar(); z.api.cncIniciar(); z.api.cncAbrir();
    ok(passos(z.el) === "ok,vez,depois" && azuis(z.el) === "btnCncAbrir" && z.el("iamClaEst").textContent === "falta instalar", "C3j recarregou e voltou ao começo: " + passos(z.el));
    /* desistiu da extensão e foi pelo PowerShell: nada fica esperando */
    await z.el("btnCncBaixar").onclick(); await z.api.cncInstalar("code"); conecta(z.ws[z.ws.length - 1]);
    ok(passos(z.el) === "ok,ok,ok" && azuis(z.el) === "btnCncPedir", "C3k conectou pelo outro caminho, e o passo 2 ainda pede a extensão: " + passos(z.el));
  }

  /* ---- C4 ---- */
  {
    const { api, janela, el, nav, ws, log } = cria({ eac_mcp_ligado: "1" });
    let aviso = "";
    const p = { state: "denied", onchange: null };
    permite(nav, (n) => n === "local-network-access" ? p : null);
    api.pmIniciar(); api.cncIniciar(); api.cncAbrir(); await api.cncVerPermissao(); api.cncPintar();
    ok(el("cncAviso").hidden === false && /bloqueando/.test(el("cncAvTit").textContent) && /à esquerda do endereço/.test(el("cncAvTx").textContent) && azuis(el) === "btnCncAviso" && el("iamClaEst").textContent === "bloqueado", "C4a o bloqueio calado: " + el("cncAvTx").textContent + azuis(el));
    ok(!el("btnCncBaixar").hidden && /btn-min/.test(el("btnCncBaixar").className), "C4a2 bloqueado, e baixar sumiu ou disputa a atenção: " + el("btnCncBaixar").className);
    await el("btnCncAviso").onclick(); aviso = el("toast").textContent;
    ok(/está bloqueando/.test(aviso), "C4g tentar de novo, ainda bloqueado, prometeu procurar: " + aviso);
    await api.cncVerPermissao(); await api.cncVerPermissao();
    ok(log().filter((x) => /bloqueou/.test(x)).length === 1 && api.rtNivel("AGENTES", log().find((x) => /bloqueou/.test(x)), "") === "aviso", "C4b o registro do bloqueio: " + log().join(" | "));
    ws[0].onclose();
    const n = ws.length;
    p.state = "granted"; p.onchange();
    ok(ws.length === n + 1 && el("cncAviso").hidden === true && azuis(el) === "btnCncBaixar", "C4c liberar não tentou de novo: " + ws.length + azuis(el));
    p.state = "prompt"; await api.cncVerPermissao(); api.cncPintar();
    ok(el("cncAviso").hidden === false && /cnc-av-info/.test(el("cncAviso").className) && el("btnCncAviso").hidden === true && /“Permitir”/.test(el("cncAvTx").textContent) && azuis(el) === "btnCncBaixar", "C4i o navegador vai perguntar, e ninguém avisou: " + el("cncAvTx").textContent + azuis(el));
    p.state = "denied"; await api.cncVerPermissao(); conecta(ws[ws.length - 1]); api.cncPintar();
    ok(el("cncAviso").hidden === true && passo(el, 3) === "ok", "C4d conectado e 'bloqueado' ao mesmo tempo");
    permite(nav, () => null);
    ok((await api.cncVerPermissao()) === "", "C4e nome desconhecido virou permissão");
    const casa = janela.location.hostname;
    permite(nav, () => ({ state: "denied" })); janela.location.hostname = "localhost";
    ok((await api.cncVerPermissao()) === "", "C4h servido do próprio computador não há trava: acusou bloqueio à toa");
    janela.location.hostname = casa;
    const visto = [];
    permite(nav, (nm) => { visto.push(nm); return nm === "loopback-network" ? { state: "granted" } : { state: "denied" }; });
    ok((await api.cncVerPermissao()) === "granted" && visto[0] === "loopback-network", "C4f o nome novo vem primeiro: " + visto);
    /* desligada: quem já preparou é avisado, com o botão; ligar procura na hora */
    el("btnCncDesligar").onclick();
    ok(!api.pmLigado() && /desligada/.test(el("cncAvTit").textContent) && azuis(el) === "btnCncAviso" && el("btnCncAviso").textContent === "Ligar a conexão" && el("btnCncAbrir3").hidden === true, "C4j desligada: " + azuis(el));
    const m = ws.length; await el("btnCncAviso").onclick();
    ok(api.pmLigado() && ws.length === m + 1 && el("cncAviso").hidden === true && azuis(el) === "btnCncAbrir3", "C4k ligar de novo: " + azuis(el));
  }
  {
    const { api, el, nav } = cria({ eac_mcp_visto: "1" });
    permite(nav, () => ({ state: "denied" }));
    api.pmIniciar(); api.cncIniciar(); api.cncAbrir();
    await el("btnCncAviso").onclick();
    ok(/está bloqueando/.test(el("toast").textContent) && azuis(el) === "btnCncAviso" && /bloqueando/.test(el("cncAvTit").textContent), "C4l ligar, com o navegador bloqueando, prometeu procurar: " + el("toast").textContent);
  }

  /* ---- C5, C7 ---- */
  {
    const { api, janela, el } = cria({ eac_mcp_ligado: "1" });
    api.cncIniciar(); api.cncAbrir();
    ok(el("cncCmdCx").hidden === true && el("cncAv").open === false && el("cncPs").open === false, "C5a o comando antes da hora");
    api.cncAbrir("avancado"); ok(el("cncAv").open === true && el("cncPs").open === false, "C5a2 pediu o caminho por comando e não o encontrou");
    ok((await el("btnCncInstalar").onclick()) === true && janela.__area === api.pmTextoCode() && el("cncCmdCx").hidden === false && el("cncPs").open === true && el("cncCmd").textContent === api.pmTextoCode() && /Comando copiado/.test(el("cncInstRes").textContent), "C5b instalar: " + el("cncInstRes").textContent);
    await el("btnCncDesktop").onclick();
    ok(janela.__area === api.pmTextoDesktop() && /reinicie o Claude Desktop/.test(el("cncCmdAj").textContent), "C5c o do Claude Desktop");
    janela.navigator.clipboard.writeText = async () => { throw new Error("negado"); };
    ok((await api.cncInstalar("code")) === false && /selecione o comando/.test(el("cncInstRes").textContent) && el("cncCmd").textContent === api.pmTextoCode(), "C5e a falha de copiar: " + el("cncInstRes").textContent);
    api.cncAbrir(); ok(el("cncAv").open === false && el("cncCmdCx").hidden === true, "C5f reabriu com o comando de antes à vista");
    const cop = []; janela.navigator.clipboard.writeText = async (x) => { cop.push(x); };
    await el("btnCncPedReg").onclick();
    ok(/cole na conversa do Claude/.test(el("toast").textContent), "C7b o aviso fala de outra coisa: " + el("toast").textContent);
    const nomes = janela.eac.comandos().map((c) => c.nome.replace(/\./g, "_")).concat("app_estado");
    const cit = cop.join(" ").match(/\b[a-z]+[_][a-z]+\b/g) || [], cp = cop.join(" ").match(/\bregistros\.\w+|\bmelhorias\.\w+/g) || [];
    ok(cop.length === 1 && cit.length + cp.length >= 2 && cit.every((x) => nomes.indexOf(x) >= 0) && cp.every((x) => nomes.indexOf(x.replace(".", "_")) >= 0) && /Não mude nada/.test(cop[0]), "C7 o pedido: " + cit.concat(cp).filter((x) => nomes.indexOf(x.replace(".", "_")) < 0));
  }

  /* ---- C9: várias conversas e o programa velho ---- */
  {
    const { api, janela, el, nav, ws, lista, loja } = cria({ eac_mcp_ligado: "1" });
    nav.permissions = undefined;
    api.pmIniciar(); api.cncIniciar(); api.cncAbrir();
    ws[0].onopen();
    lista([COD(PG, "a"), Object.assign(COD(PG, "b"), { pasta: "leis" })]);
    const L = Array.from(el("cncLista").children).map((li) => Array.from(li.children).map((x) => x.textContent).join("|"));
    ok(el("cncTit3").textContent === "Conectado, com 2 conexões" && L.length === 2 && L[1] === "|Claude Code · leis|ainda não usou o app" && el("iamClaEst").textContent === "2 conexões", "C9a a lista: " + JSON.stringify(L) + el("iamClaEst").textContent);
    ok(passos(el) === "ok,ok,ok" && azuis(el) === "btnCncPedir" && el("cncAviso").hidden === true, "C9b em dia, e a janela reclama: " + passos(el) + azuis(el));
    /* (19.350.0) mais de uma conexão não é pendência: a janela diz isso, e cala quando há mesmo o que resolver ou é uma só */
    ok(el("cncVarias").hidden === false && el("cncVariasPq").open !== true, "C9j duas conexões, e nada explica");
    lista([COD("19.321.0", "a"), COD(PG, "b")]);
    ok(el("cncVarias").hidden === true && el("cncAviso").hidden === false, "C9m pede para fechar as antigas e diz que não precisa");
    lista([COD(MIN)]);
    ok(el("cncAviso").hidden === true && passos(el) === "ok,ok,ok", "C9b2 o programa de antes ainda serve, e a janela pede para trocar");
    lista([COD("19.321.0")]);
    ok(el("cncAvTit").textContent === "Há um programa mais novo" && el("cncAvTx").textContent.indexOf("19.321.0") > 0 && el("cncAvTx").textContent.indexOf(PG) > 0 && azuis(el) === "btnCncAviso" && !/btn-azul/.test(el("btnCncBaixar").className), "C9c o programa velho calado: " + el("cncAvTx").textContent + azuis(el));
    ok((await el("btnCncAviso").onclick()) === true && janela.__area === api.pmTextoAtualizar() && !/mcp add/.test(janela.__area) && el("cncAv").open === true && /feche as conversas antigas/.test(el("cncCmdAj").textContent), "C9d o comando de atualizar: " + janela.__area);
    lista([Object.assign(COD(), { id: "z" })]);
    ok(el("cncAviso").hidden === true && el("cncCmdCx").hidden === true, "C9e trocado o programa, o aviso ficou");
    /* a extensão velha se troca baixando a nova, sem PowerShell */
    lista([EXT("19.300.0")]);
    ok(passo(el, 1) === "alerta" && el("cncAviso").hidden === true && azuis(el) === "btnCncBaixar" && el("cncT1").textContent.indexOf("19.300.0") > 0 && el("cncT1").textContent.indexOf(PG) > 0 && /instale por cima/.test(el("cncT1").textContent), "C9g a extensão velha: " + el("cncT1").textContent + azuis(el));
    await el("btnCncBaixar").onclick();
    ok(passos(el) === "ok,vez,ok" && azuis(el) === "btnCncAbrir" && el("cncQuadros").hidden === false, "C9h baixou a nova, e não ensina a instalar: " + passos(el) + azuis(el));
    lista([EXT()]);
    ok(passos(el) === "ok,ok,ok" && azuis(el) === "btnCncPedir" && loja("eac_mcp_baixou") === PG, "C9i a nova entrou, e a janela não percebeu: " + passos(el));
    ws[0].onclose();
    ok(el("cncLista").hidden === true && el("cncLista").children.length === 0, "C9f a lista depois da queda");
  }
  {
    const z = cria({ eac_mcp_ligado: "1" });
    z.nav.permissions = undefined; z.api.pmIniciar(); z.api.cncIniciar(); z.api.cncAbrir(); z.ws[0].onopen();
    z.lista([EXT(), Object.assign(EXT(), { id: "y" })]);
    ok(z.el("cncVarias").hidden === false && Array.from(z.el("cncLista").children).map((li) => li.children[1].textContent).join() === "Claude (conexão 1),Claude (conexão 2)", "C9k as duas do mesmo Claude");
    z.lista([EXT()]);
    ok(z.el("cncVarias").hidden === true, "C9l uma só, e a janela explica várias");
    z.lista([EXT(), COD(MIN)]);
    ok(z.el("cncVarias").hidden === true && z.el("cncDoisBts").hidden === false, "C9n os dois jeitos conectados, e a janela diz que não precisa mexer");
    z.lista([EXT(), Object.assign(EXT(), { id: "y" })]);
    ok(z.el("cncVarias").hidden === false && z.el("cncDoisBts").hidden === false, "C9o o do PowerShell saiu, e a explicação ficou escondida enquanto o aviso dura");
  }
  /* o Claude Code já estava aberto pelo PowerShell quando a pessoa instalou a extensão: é o programa DELE que atende o app */
  {
    const semJeito = Object.assign(EXT(), { id: "n", jeito: undefined }), quem = (v) => ({ t: "ola", agente: "claude-code", versao: v });
    /* o programa antigo não sabe repassar que a outra conversa veio da extensão */
    const a = cria({ eac_mcp_ligado: "1", eac_mcp_visto: "1" }); a.nav.permissions = undefined;
    a.api.pmIniciar(); a.api.cncIniciar(); a.api.cncAbrir(); a.ws[0].onopen();
    a.ws[0].onmessage({ data: JSON.stringify(Object.assign(quem(MIN), { conversas: [COD(MIN)] })) });
    ok(passos(a.el) === "ok,ok,ok" && a.el("btnCncBaixar").textContent === "Baixar a extensão" && a.el("btnCncBaixar").hidden === false, "C9j quem veio do PowerShell não vê como baixar: " + a.el("btnCncBaixar").textContent);
    await a.el("btnCncBaixar").onclick();
    a.lista([COD(MIN)]);
    ok(passos(a.el) === "ok,vez,ok" && a.el("cncQuadros").hidden === false, "C9k não ensina a instalar: " + passos(a.el));
    a.lista([COD(MIN), semJeito]);
    ok(passos(a.el) === "ok,ok,ok" && azuis(a.el) === "btnCncPedir" && a.loja("eac_mcp_onde") === "chat", "C9l instalada, e o passo 2 espera para sempre: " + passos(a.el) + " " + a.loja("eac_mcp_onde"));
    /* uma conversa do PowerShell já trocado, aberta antes de baixar, também não é a extensão */
    a.ws[0].onmessage({ data: JSON.stringify(Object.assign(quem(MIN), { conversas: [COD(MIN), COD(PG, "trocada")] })) });
    await a.el("btnCncBaixar").onclick();
    ok(passos(a.el) === "ok,vez,ok", "C9o tomou por extensão quem já estava conectado: " + passos(a.el));
    /* o programa novo repassa: uma conversa nova do PowerShell não é a extensão que se espera */
    const b = cria({ eac_mcp_ligado: "1", eac_mcp_visto: "1" }); b.nav.permissions = undefined;
    b.api.pmIniciar(); b.api.cncIniciar(); b.api.cncAbrir(); b.ws[0].onopen();
    b.ws[0].onmessage({ data: JSON.stringify(Object.assign(quem(PG), { conversas: [COD()] })) });
    await b.el("btnCncBaixar").onclick();
    b.lista([COD(), COD(PG, "outra")]);
    ok(passos(b.el) === "ok,vez,ok", "C9m uma conversa do PowerShell passou por extensão: " + passos(b.el));
    b.lista([COD(), COD(PG, "outra"), EXT()]);
    ok(passos(b.el) === "ok,ok,ok", "C9n a extensão entrou, e a janela não percebeu: " + passos(b.el));
  }

  /* ---- C10 (19.323.0): a ajuda do PowerShell ---- */
  {
    const { api, el } = cria({ eac_mcp_ligado: "1" });
    api.cncIniciar(); api.cncAbrir("avancado"); await api.cncInstalar("code");
    ok(el("cncPs").open === true && /“Added”/.test(el("cncPsFimT").textContent) && /^Added/.test(el("cncPsFim").textContent) && /Ctrl e V/.test(el("cncPsI2").getAttribute("aria-label")), "C10a quem copiou o comando não encontra os passos: " + el("cncPsFimT").textContent);
    await api.cncInstalar("desktop");
    ok(/chaves/.test(el("cncPsFimT").textContent), "C10b o fim do Claude Desktop");
    const { api: a2, el: e2, ws } = cria({ eac_mcp_ligado: "1", eac_mcp_visto: "1" });
    a2.pmIniciar(); a2.cncIniciar(); a2.cncAbrir();
    ok(e2("cncPs").open === false && e2("cncAv").open === false, "C10c já instalado, a ajuda sobra na tela");
    ws[0].onopen(); ws[0].onmessage({ data: JSON.stringify({ t: "conversas", lista: [COD("19.321.0")] }) }); await e2("btnCncAviso").onclick();
    ok(e2("cncPs").open === true && /“Pronto”/.test(e2("cncPsFimT").textContent), "C10d o programa velho pede troca sem ensinar: " + e2("cncPsFimT").textContent);
  }

  /* ---- C11 (19.326.0): o comando /easyankicards ---- */
  {
    const { api, janela, el, nav, ws } = cria({ eac_mcp_ligado: "1" });
    nav.permissions = undefined;
    api.pmIniciar(); api.cncIniciar(); api.cncAbrir();
    const diz = (skill, nome, versao) => ws[0].onmessage({ data: JSON.stringify({ t: "conversas", lista: [{ id: "a", nome: nome || "Claude Code", pasta: "", versao: versao || PG }], skill }) });
    ws[0].onopen();
    ok(el("btnCncSkill").hidden === true, "C11a oferecido antes de conectar");
    diz(""); ok(el("btnCncSkill").hidden === false && !/easyankicards/.test(el("cncT3").textContent), "C11b quem não tem não recebe a oferta");
    ok((await el("btnCncSkill").onclick()) === true && janela.__area === api.pmTextoSkill() && /digite \/easyankicards/.test(el("cncCmdAj").textContent) && /^Pronto/.test(el("cncPsFim").textContent) && el("cncPs").open === true, "C11c o comando: " + janela.__area);
    diz("nossa"); ok(el("btnCncSkill").hidden === true && el("cncCmdCx").hidden === true && /Digite \/easyankicards/.test(el("cncT3").textContent), "C11d criado, e a tela não soube: " + el("cncT3").textContent);
    diz("outra"); ok(el("btnCncSkill").hidden === true && !/Digite/.test(el("cncT3").textContent), "C11e por cima do arquivo de outra pessoa");
    diz("", "claude-ai"); ok(el("btnCncSkill").hidden === true, "C11f oferecido no programa Claude, que não lê a pasta");
    diz(undefined); ok(el("btnCncSkill").hidden === true, "C11h o programa não disse, e a tela ofereceu");
    diz(undefined, "Claude Code", "19.325.0"); ok(el("btnCncSkill").hidden === true && el("cncAvTit").textContent === "Há um programa mais novo", "C11g programa velho: primeiro atualizar");
  }

  /* ---- C12: onde o Claude abre ---- */
  {
    const novo = cria(), velho = cria({ eac_mcp_visto: "1", eac_mcp_ligado: "1" });
    novo.nav.permissions = velho.nav.permissions = undefined;
    ok(novo.api.cncOnde() === "chat" && velho.api.cncOnde() === "code", "C12a quem já usava veio pelo Claude Code; quem começa agora, pela extensão: " + novo.api.cncOnde() + velho.api.cncOnde());
    const txt = "Faça os pedidos: \"crase\" & 100% #1\nlinha 2", a = velho.api.cncAbreEl(txt, "btn", "x");
    ok(a.href.indexOf("claude://code/new?q=") === 0 && decodeURIComponent(a.href.split("?q=")[1]) === txt && !/[ \n"#]/.test(a.href) && a.textContent === "Abrir no Claude", "C12b o pedido não vai inteiro: " + a.href);
    velho.api.pmIniciar(); velho.api.cncIniciar(); velho.ws[0].onopen();
    velho.lista([COD()]); ok(velho.api.cncOnde() === "code" && velho.loja("eac_mcp_onde") === "code", "C12c");
    velho.lista([COD(), EXT()]); ok(velho.api.cncOnde() === "chat" && velho.log().some((x) => /passam a abrir no chat/.test(x)), "C12d com a extensão, o pedido abre no chat");
    velho.ws[0].onclose(); ok(velho.api.cncOnde() === "chat", "C12e o Claude fechou e o app esqueceu onde abrir");
    velho.ws[velho.ws.length - 1].onopen(); velho.lista([Object.assign(COD(), { jeito: "extensao" })]);
    ok(velho.api.cncOnde() === "chat" && velho.log().filter((x) => /passam a abrir/.test(x)).length === 2, "C12f a extensão no Claude Code também serve ao chat, e anota só quando muda: " + velho.log().join(" | "));
  }

  /* ---- C6 ---- */
  {
    const { api, el, nav } = cria({ eac_mcp_visto: "1" });
    nav.userAgent = "Mozilla/5.0 (Linux; Android 14) Mobile";
    api.cncIniciar(); api.cncAbrir();
    ok(el("cncPassos").hidden === true && el("cncCelular").hidden === false && el("cncAv").hidden === true && el("cncAviso").hidden === true && el("iamClaEst").textContent === "só no computador", "C6 o celular mostra os passos");
  }

  /* ---- C13: os quadros a qualquer hora ---- */
  {
    const { api, el, nav, ws, log, lista } = cria(), bt = el("btnCncVer"), aberto = () => bt.getAttribute("aria-expanded") + "," + !el("cncQuadros").hidden;
    nav.permissions = undefined;
    api.pmIniciar(); api.cncIniciar(); api.cncAbrir();
    ok(bt.hidden === false && bt.textContent === "Ver como instalar, com imagens" && aberto() === "false,false", "C13a quem ainda não baixou não pode ver como é: " + bt.textContent + " " + aberto());
    bt.onclick();
    ok(aberto() === "true,true" && bt.textContent === "Esconder as imagens" && azuis(el) === "btnCncBaixar" && el("btnCncAbrir").hidden === false && log().filter((x) => /imagens abertas/.test(x)).length === 1, "C13b ver os quadros antes da hora: " + aberto() + " " + azuis(el));
    bt.onclick();
    ok(aberto() === "false,false" && log().filter((x) => /imagens abertas/.test(x)).length === 1, "C13c esconder: " + aberto());
    bt.onclick(); await el("btnCncBaixar").onclick();
    ok(aberto() === "true,true" && bt.hidden === true && azuis(el) === "btnCncAbrir", "C13d baixou, e os quadros não são o passo da vez: " + aberto() + " " + azuis(el));
    ws[0].onopen(); lista([EXT()]);
    ok(aberto() === "false,false" && bt.hidden === false && azuis(el) === "btnCncPedir", "C13e instalada, e os quadros ficaram: " + aberto() + " " + azuis(el));
    ok([1, 2, 3, 4].every((n) => /^Tela d/.test(el("cncQ" + n).getAttribute("alt"))), "C13f imagem sem descrição para quem não a vê");
    /* já tinha o conector antigo e recarregou a página no meio da instalação: a explicação não some */
    const v = cria({ eac_mcp_ligado: "1", eac_mcp_visto: "1", eac_mcp_baixou: PG });
    v.nav.permissions = undefined; v.api.pmIniciar(); v.api.cncIniciar(); v.api.cncAbrir(); conecta(v.ws[0]);
    ok(v.el("cncQuadros").hidden === true && v.el("btnCncVer").hidden === false && azuis(v.el) === "btnCncPedir", "C13g com o conector antigo: " + azuis(v.el));
    v.el("btnCncVer").onclick();
    ok(v.el("cncQuadros").hidden === false && azuis(v.el) === "btnCncPedir", "C13h os quadros trouxeram um segundo botão azul: " + azuis(v.el));
    v.el("btnCncX").onclick(); v.api.cncAbrir();
    ok(v.el("cncQuadros").hidden === true, "C13i abriu a janela de novo já com os quadros");
  }

  /* ---- C14 (19.334.0): não instalar duas vezes ---- */
  {
    const abre = (loja) => { const x = cria(Object.assign({ eac_mcp_ligado: "1" }, loja)); x.nav.permissions = undefined; x.api.pmIniciar(); x.api.cncIniciar(); x.api.cncAbrir(); return x; };
    const entra = (x, l, prog) => { x.ws[0].onopen(); x.ws[0].onmessage({ data: JSON.stringify({ t: "ola", versao: prog || PG, conversas: l }) }); };
    const zero = abre();
    ok(/ainda não apareceu/.test(zero.el("cncJaExt").textContent) && /ainda não apareceu/.test(zero.el("cncJaCmd").textContent) && zero.el("cncPwJa").hidden && zero.el("cncAviso").hidden, "C14a sem nada visto, o app afirmou algo");
    const e = abre(); entra(e, [EXT()]);
    ok(/pela extensão\. Não instale também por comando/.test(e.el("cncT1").textContent) && /✓ instalado/.test(e.el("cncJaExt").textContent) && e.el("cncPwJa").hidden === false && e.el("cncAviso").hidden, "C14b com a extensão: " + e.el("cncT1").textContent);
    e.ws[0].onclose();
    ok(/pela extensão/.test(e.el("cncT1").textContent) && e.el("cncPwJa").hidden === false, "C14c o Claude fechou e o app esqueceu o que viu");
    const c = abre(); entra(c, [COD()]);
    ok(/por comando.*Não baixe também a extensão/.test(c.el("cncT1").textContent) && c.el("cncPwJa").hidden && /✓ instalado/.test(c.el("cncJaCmd").textContent), "C14d por comando: " + c.el("cncT1").textContent);
    c.lista([COD(), EXT()]);
    ok(!c.el("cncAviso").hidden && /duas vezes/.test(c.el("cncAvTit").textContent) && c.el("btnCncAviso").hidden && /cnc-av-info/.test(c.el("cncAviso").className) && azuis(c.el) === "btnCncPedir" && c.el("cncPwJa").hidden, "C14e os dois jeitos: " + c.el("cncAvTit").textContent + " " + azuis(c.el));
    ok(c.log().filter((x) => /conector instalado/.test(x)).length === 2, "C14f o registro: " + c.log().join(" | "));
    /* quem atende é o programa antigo: ele não repassa o jeito, e a conversa nova pode ser a extensão */
    const g = abre(); entra(g, [{ id: "z", nome: "claude-ai", pasta: "", versao: PG }], "19.326.0");
    ok(!g.loja("eac_mcp_jeitos") && /já está preparado/.test(g.el("cncT1").textContent), "C14g o app afirmou o jeito sem saber: " + g.loja("eac_mcp_jeitos"));
    g.lista([COD("19.326.0")]);
    ok(/"cmd"/.test(g.loja("eac_mcp_jeitos")), "C14h antes da 19.331.0 só havia o comando");
    /* tirou um deles há mais de uma semana: o aviso some */
    const dia = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10), j = (a, b) => ({ eac_mcp_visto: "1", eac_mcp_jeitos: JSON.stringify({ ext: { v: PG, d: dia(a) }, cmd: { v: PG, d: dia(b) } }) });
    ok(!abre(j(1, 3)).el("cncAviso").hidden && abre(j(1, 20)).el("cncAviso").hidden, "C14i o aviso de dois jeitos não acompanha o que a pessoa fez");
    ok(abre({ eac_mcp_jeitos: "quebrado" }).el("dlgClaude").open, "C14j anotação quebrada derrubou a janela");
    ok((await e.el("btnCncJaCop").onclick()) === true && e.janela.__area === "claude mcp list" && e.el("cncJaCod").textContent === "claude mcp list", "C14k o comando de conferir não foi copiado");
  }

  /* ---- C15 (19.345.0): conferir, instalar, atualizar e remover ---- */
  {
    const abre = (loja, l) => { const x = cria(Object.assign({ eac_mcp_ligado: "1" }, loja)); x.nav.permissions = undefined; x.api.pmIniciar(); x.api.cncIniciar(); x.api.cncAbrir(); x.ws[0].onopen(); x.ws[0].onmessage({ data: JSON.stringify({ t: "ola", versao: PG, conversas: l }) }); return x; };
    const bts = ["btnCncFazVer", "btnCncFazPor", "btnCncFazAtu", "btnCncFazTirar"], marcado = (x) => bts.filter((b) => x.el(b).getAttribute("aria-pressed") === "true").join();
    const x = abre({}, [EXT()]), APP = /const VERSAO = "([^"]+)"/.exec(src("app.js"))[1];
    ok(marcado(x) === "btnCncFazVer" && /é só consulta/i.test(x.el("cncJaFrase").textContent) && x.el("cncJaFrase").textContent.indexOf("claude mcp list") > 0, "C15a a janela não abre em Conferir: " + marcado(x));
    ok(x.el("cncJaVer").textContent.indexOf(PG) > 0 && x.el("cncJaVer").textContent.indexOf(APP) > 0 && new RegExp("versão " + PG.replace(/\./g, "\\.") + ", a atual").test(x.el("cncJaExt").textContent), "C15b a versão: " + x.el("cncJaExt").textContent);
    const y = abre({}, [EXT("19.331.0")]);
    ok(/versão 19\.331\.0 \(já existe a /.test(y.el("cncJaExt").textContent), "C15c a versão anterior passou por atual: " + y.el("cncJaExt").textContent);
    x.el("btnCncFazPor").onclick();
    ok(marcado(x) === "btnCncFazPor" && x.el("cncJaCod").textContent === x.api.pmTextoCode() && x.el("cncJaFrase").textContent.indexOf(x.api.pmTextoCode()) > 0 && x.el("btnCncJaExt").hidden && /Não instale também por comando/.test(x.el("cncJaNota").textContent), "C15d instalar, já com a extensão: " + x.el("cncJaNota").textContent);
    x.el("btnCncFazAtu").onclick();
    ok(x.el("cncJaCod").textContent === x.api.pmTextoAtualizar() && !/mcp add/.test(x.el("cncJaFrase").textContent) && /por cima/.test(x.el("cncJaExtT").textContent) && !x.el("btnCncJaExt").hidden, "C15e atualizar");
    x.el("btnCncFazTirar").onclick();
    const tira = x.el("cncJaCod").textContent, poe = / mcp add (--scope \w+) (\w+) /.exec(x.api.pmTextoCode());
    ok(tira === "claude mcp remove " + poe[1] + " " + poe[2] && /Desinstalar/.test(x.el("cncJaExtT").textContent) && /não apaga nada do app/.test(x.el("cncJaNota").textContent), "C15f remover não desfaz o instalar: " + tira);
    ok((await x.el("btnCncJaPed").onclick()) === true && x.janela.__area === x.el("cncJaFrase").textContent && x.janela.__area.indexOf(tira) > 0, "C15g o pedido não foi copiado");
    /* quem usa o chat também é levado ao Claude Code: o chat não roda comandos */
    ok(x.api.cncOnde() === "chat" && x.el("btnCncJaCode").href === "claude://code/new?q=" + encodeURIComponent(x.el("cncJaFrase").textContent), "C15h o pedido abre no lugar errado: " + x.el("btnCncJaCode").href.slice(0, 40));
    ok(x.el("cncDoisBts").hidden && x.api.cncAbrir() && marcado(x) === "btnCncFazVer", "C15i reabrir não volta a Conferir");
    /* do aviso para remover, e o aviso que sai na hora */
    const d = abre({}, [EXT(), COD()]);
    ok(!d.el("cncAviso").hidden && !d.el("cncDoisBts").hidden, "C15j o aviso não oferece como remover");
    d.el("btnCncDoisVer").onclick();
    ok(d.el("cncJa").open === true && marcado(d) === "btnCncFazTirar", "C15k o aviso não leva a Remover");
    ok(d.el("btnCncDoisJa").onclick() === false && !d.el("cncAviso").hidden && /ainda estão conectados/.test(d.el("toast").textContent), "C15l com os dois conectados, o app disse que estava resolvido");
    d.lista([EXT()]);
    ok(!d.el("cncAviso").hidden, "C15m o app adivinhou que um foi removido");
    ok(d.el("btnCncDoisJa").onclick() === true && d.el("cncAviso").hidden && d.el("cncDoisBts").hidden && /ainda não apareceu/.test(d.el("cncJaCmd").textContent) && /✓ instalado/.test(d.el("cncJaExt").textContent), "C15n o aviso ficou depois de remover: " + [d.el("cncAviso").hidden, d.el("cncDoisBts").hidden, d.el("cncJaCmd").textContent, d.el("cncJaExt").textContent, d.el("toast").textContent, d.loja("eac_mcp_jeitos")].join(" / "));
    d.lista([EXT(), COD()]);
    ok(!d.el("cncAviso").hidden, "C15o os dois voltaram e ninguém avisou");
  }

  /* ---- C8 ---- */
  const h = src("index.html"), m = src("conectar-claude.js"), i = src("i18n.js"), ag = h.slice(h.indexOf('<dialog id="dlgAgentes"')), dag = ag.slice(0, ag.indexOf("</dialog>"));
  ok(/<script src="conectar-claude\.js">/.test(h) && /cncIniciar\(\)/.test(h) && /"conectar-claude\.js"/.test(src("sw.js")) && h.indexOf('src="ponte-mcp.js"') < h.indexOf('src="conectar-claude.js"'), "C8a falta ligar");
  ok(/id="pmChave"/.test(dag) && /id="btnPmGuiar"/.test(dag) && !/pm_passo/.test(dag), "C8b a tela Agentes não leva à janela");
  { const { api, el } = cria(); api.pmIniciar(); api.cncIniciar(); api.agAbrir ? api.agAbrir() : 0; el("btnPmGuiar").onclick(); ok(el("dlgClaude").open, "C8c o botão da tela Agentes"); el("pmSelo").onclick(); ok(el("dlgClaude").open, "C8d o selo"); }
  const d = h.slice(h.indexOf('<dialog id="dlgClaude"')), dlg = d.slice(0, d.indexOf("</dialog>"));
  const naJanela = new Set(Array.from(dlg.matchAll(/ id="([^"]+)"/g), (x) => x[1]));
  Array.from(m.matchAll(/["']((?:cnc|btnCnc)[A-Z][A-Za-z0-9]*)["']/g), (x) => x[1]).forEach((id) => ok(/^cnc(P|N|T|Q|PsI)$/.test(id) || naJanela.has(id), "C8e o código procura uma peça que a janela não tem: " + id));
  ["cncP", "cncN", "cncT", "cncQ", "cncPsI"].forEach((p) => [1, 2, 3].concat(p === "cncQ" ? 4 : []).forEach((n) => ok(naJanela.has(p + n), "C8f falta " + p + n)));
  const usadas = new Set(Array.from((m + h).matchAll(/["'](cnc_[a-z0-9_]+)["']/g), (x) => x[1]));
  ["cnc_av_off", "cnc_av_bloq", "cnc_av_perg", "cnc_av_velho", "cnc_av_dois"].forEach((k) => { usadas.add(k); usadas.add(k + "_tit"); });
  usadas.add("cnc_p1_inst_ext"); usadas.add("cnc_p1_inst_cmd");
  [1, 2, 3, 4].forEach((n) => usadas.add("cnc_img" + n)); ["code", "desktop", "atualizar", "skill"].forEach((j) => usadas.add("cnc_cmd_" + j));
  usadas.delete("cnc_img");      /* só o começo: o número vem do código */
  usadas.forEach((k) => { if (!/_$/.test(k)) ok(i.split('"' + k + '":').length === 3, "C8g texto fora dos dois idiomas: " + k); });
  const outros = fs.readdirSync(path.join(__dirname, "..", "docs")).filter((f) => /\.js$/.test(f) && f !== "i18n.js").map(src).join("\n");
  new Set(Array.from(i.matchAll(/^ {2}"(cnc_[a-z0-9_]+)":/gm), (x) => x[1])).forEach((k) => ok(usadas.has(k) || outros.indexOf('"' + k + '"') > 0, "C8h texto que ninguém usa mais: " + k));
  ok(/<a [^>]*id="btnCncBaixar"[^>]*href="mcp\/easyankicards\.mcpb"[^>]*download/.test(dlg) && fs.existsSync(path.join(__dirname, "..", "docs", "mcp", "easyankicards.mcpb")), "C8i o botão de baixar não aponta para a extensão");
  ok(/<a [^>]*href="https:\/\/claude\.com\/download"[^>]*rel="noopener noreferrer"/.test(dlg) && !/src="(https?:)?\/\//.test(dlg), "C8j o endereço do Claude, ou imagem de fora");
  ok((dlg.slice(dlg.indexOf('id="cncPs"')).match(/<li>/g) || []).length === 3 && (dlg.slice(dlg.indexOf('cnc-guia'), dlg.indexOf('id="cncAjuda"')).match(/<li>/g) || []).length === 4, "C8k os quadros de cada caminho");
  ok(!/PowerShell|Node\b|\bMCP\b|terminal/i.test(["cnc_explica", "cnc_p1", "cnc_p2", "cnc_p3", "cnc_p3_con", "cnc_p3_abra", "cnc_atalho", "cnc_p2_depois", "cnc_q1t", "cnc_q2t", "cnc_q3t", "cnc_q3u", "cnc_q4t", "cnc_aj1t", "cnc_aj2t", "cnc_aj3t", "cnc_aj4t", "cnc_av_off", "cnc_av_bloq", "cnc_av_perg"].map((k) => new RegExp('"' + k + '": "([^\\n]*)"').exec(i)[1]).join(" ")), "C8l palavra técnica no caminho de quem só quer estudar");
  /* as telas do Claude: do próprio app, no tamanho declarado, guardadas para uso sem internet, e só com a imagem dentro do arquivo */
  const fotos = Array.from(dlg.matchAll(/<img [^>]*>/g), (x) => x[0]);
  ok(fotos.length === 4 && fotos.every((f) => /class="cnc-foto"/.test(f) && /loading="lazy"/.test(f)), "C8n as telas do guia: " + fotos.length);
  fotos.forEach((f) => {
    const a = /src="([^"]+)"/.exec(f)[1], cam = path.join(__dirname, "..", "docs", a);
    if (!fs.existsSync(cam)) { falhas.push("C8o falta a imagem " + a); return; }
    const b = fs.readFileSync(cam), partes = [];
    for (let p = 8; p < b.length; p += 12 + b.readUInt32BE(p)) partes.push(b.toString("latin1", p + 4, p + 8));
    ok(f.includes('width="' + b.readUInt32BE(16) + '" height="' + b.readUInt32BE(20) + '"'), "C8p tamanho declarado de " + a + ": o real é " + b.readUInt32BE(16) + " x " + b.readUInt32BE(20));
    ok(partes.every((x) => ["IHDR", "sRGB", "gAMA", "pHYs", "PLTE", "tRNS", "IDAT", "IEND"].includes(x)), "C8q dado escondido em " + a + ": " + partes.join());
    ok(b.length < 60000 && src("sw.js").includes('"' + a + '"'), "C8r " + a + ": pesada (" + b.length + ") ou fora do sw.js");
  });
  ok(!/Aplicativo de desktop/.test(i), "C8s no programa Claude o nome é “Aplicativo para desktop”");
  ok(!/eac_mcp_(baixou|onde|visto|jeitos)/.test(src("backup.js") + src("backup-ui.js") + src("backup-auto.js")), "C8m o que vale só para este computador foi para o backup");
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
