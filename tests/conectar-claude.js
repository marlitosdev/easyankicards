/* =====================================================================
 * O BOTÃO IA E A JANELA "CONECTAR O CLAUDE" (19.321.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  C1. O botão IA abre o menu; Gemini leva ao preparo (sem chave) ou à chave, Claude à janela, e a terceira linha às
 *      permissões. Escape e o toque fora fecham.
 *  C2. As duas luzes são independentes: a do Gemini é a chave guardada, a do Claude é estar conectado agora.
 *  C3. Cada passo diz o estado de verdade, e só um botão azul aparece por vez. Quem conectou não está "bloqueado".
 *  C4. A permissão: tenta os dois nomes; navegador que não conhece nenhum não vira aviso; o bloqueio vai para o registro
 *      uma vez, como aviso; liberar nas configurações tenta de novo na hora.
 *  C5. Instalar copia e baixa num toque, e diz o que falhou sem esconder o comando.
 *  C9. Várias conversas: a lista no passo 3; o programa velho pede troca no passo 2, com o comando certo.
 *  C10. A ajuda do PowerShell: aberta para quem nunca instalou, e o fim diz o que cada comando mostra.
 *  C11. O /easyankicards: oferecido só ao Claude Code em dia que ainda não o tem; quem tem é avisado de como usar.
 *  C6. No celular não há passos: só a explicação. C7. Os pedidos prontos citam ferramentas que existem.
 *  C8. Tudo ligado no index.html e no sw.js; a tela Agentes leva à janela.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");
const src = (a) => fs.readFileSync(path.join(__dirname, "..", "docs", a), "utf8");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const cria = (loja) => {
    const ws = [];
    class W { constructor(u) { this.u = u; ws.push(this); } send() {} close() {} }
    const r = rodar({ WebSocket: W, lojaInicial: loja || {}, setTimeout: () => 1 });   /* os prazos ficam parados, só nesta janela */
    const el = (id) => r.janela.document.getElementById(id), nav = r.janela.navigator;
    const log = () => r.api.registroAtual().filter((x) => x.tipo === "AGENTES").map((x) => x.msg);
    return { api: r.api, janela: r.janela, el, nav, ws, log };
  };
  const passo = (el, n) => /cnc-(vez|ok|alerta|depois)/.exec(el("cncP" + n).className)[1];
  const azuis = (el) => ["btnCncLigar", "btnCncDeNovo", "btnCncInstalar"].filter((id) => !el(id).hidden && /btn-azul/.test(id === "btnCncInstalar" ? el(id).className : "btn-azul"));
  const conecta = (w, nome) => { w.onopen(); w.onmessage({ data: JSON.stringify({ t: "ola", agente: nome || "Claude Code", versao: "19.321.0" }) }); };
  const permite = (nav, f) => { nav.permissions = { query: async ({ name }) => { const x = f(name); if (!x) throw new TypeError("nome desconhecido"); return x; } }; };

  /* ---- C1, C2 ---- */
  {
    const { api, janela, el } = cria();
    api.cncIniciar(); api.iacPintarSelo();
    el("iaMenu").hidden = true;
    ok(el("hdrIaTxt").textContent === "IA" && !/\b(tem|claude)\b/.test(el("btnHdrIa").className) && /colar a chave/.test(el("btnHdrIa").title) && /conectar/.test(el("btnHdrIa").title), "C1a o botão apagado: " + el("btnHdrIa").title);
    el("btnHdrIa").onclick();
    ok(el("iaMenu").hidden === false && el("btnHdrIa").getAttribute("aria-expanded") === "true" && el("iamGemEst").textContent === "colar a chave" && el("iamClaEst").textContent === "conectar", "C1b o menu: " + el("iamClaEst").textContent);
    el("iaMenu").onkeydown({ key: "Escape", preventDefault() {} });
    ok(el("iaMenu").hidden === true && el("btnHdrIa").getAttribute("aria-expanded") === "false", "C1c Escape não fechou");
    el("btnHdrIa").onclick(); el("iamGemini").onclick();
    ok(el("dlgJeitoIA").open && !el("jeiGemini").hidden && !el("dlgVzChave").open && el("iaMenu").hidden === true, "C1d Gemini sem chave não abriu o preparo");
    el("btnHdrIa").onclick(); el("iamClaude").onclick();
    ok(el("dlgClaude").open && el("iaMenu").hidden === true, "C1e Claude não abriu a janela");
    el("btnHdrIa").onclick(); el("iamAgentes").onclick();
    ok(el("dlgAgentes").open, "C1f as permissões");
    el("btnHdrIa").onclick(); el("iaCx").contains = () => false;
    janela.document._ouvintes.click.forEach((f) => { try { f({ target: el("editor") }); } catch (e) {} });
    ok(el("iaMenu").hidden === true, "C1g o toque fora não fechou");
    api.vzGuardarChave("AIzaTESTE123456"); api.iacPintarSelo();
    ok(/\btem\b/.test(el("btnHdrIa").className) && !/\bclaude\b/.test(el("btnHdrIa").className) && /acesa/.test(el("iamGemLuz").className) && !/acesa/.test(el("iamClaLuz").className), "C2a a chave acendeu a luz errada: " + el("btnHdrIa").className);
  }

  {
    const { api, el } = cria({ eac_chave_gemini: "AIzaTESTE-0000000000000000" });
    api.cncIniciar(); api.iacPintarSelo();
    el("btnHdrIa").onclick(); el("iamGemini").onclick();
    ok(el("dlgVzChave").open && !el("dlgJeitoIA").open, "C1h Gemini com chave não abriu a chave");
  }

  /* ---- C3 ---- */
  {
    const { api, janela, el, nav, ws } = cria();
    nav.permissions = undefined;
    api.pmIniciar(); api.cncIniciar(); api.cncAbrir();
    ok([1, 2, 3].map((n) => passo(el, n)).join() === "vez,depois,depois" && azuis(el).join() === "btnCncLigar" && el("btnCncDesligar").hidden === true && el("cncPedidos").hidden === true, "C3a desligado: " + [1, 2, 3].map((n) => passo(el, n)) + " " + azuis(el));
    await el("btnCncLigar").onclick();
    ok(api.pmLigado() && ws.length === 1 && [1, 2, 3].map((n) => passo(el, n)).join() === "ok,vez,depois" && azuis(el).join() === "btnCncInstalar" && el("btnCncDesligar").hidden === false && el("cncN1").textContent === "✓", "C3b ligado: " + [1, 2, 3].map((n) => passo(el, n)) + " " + azuis(el));
    ws[0].onopen();
    ok(janela.localStorage.getItem("eac_mcp_visto") === "1" && passo(el, 2) === "ok" && passo(el, 3) === "vez" && /Esperando o Claude/.test(el("cncT3").textContent) && azuis(el).length === 0, "C3c o programa achado: " + passo(el, 2) + el("cncT3").textContent);
    conecta(ws[0]);
    ok(passo(el, 3) === "ok" && el("cncPedidos").hidden === false && el("cncTit3").textContent === "Claude conectado" && el("cncLista").children.length === 1 && /\bclaude\b/.test(el("btnHdrIa").className) && !/\btem\b/.test(el("btnHdrIa").className) && el("iamClaEst").textContent === "conectado", "C3d conectado: " + el("cncT3").textContent);
    ws[0].onclose();
    ok(passo(el, 2) === "ok" && passo(el, 3) === "vez" && !/\bclaude\b/.test(el("btnHdrIa").className) && el("iamClaEst").textContent === "esperando" && el("cncPedidos").hidden === true, "C3e a queda: " + el("btnHdrIa").className);
    el("btnCncDesligar").onclick();
    ok(!api.pmLigado() && passo(el, 1) === "vez" && azuis(el).join() === "btnCncLigar", "C3f desligar");
  }

  /* ---- C4 ---- */
  {
    const { api, janela, el, nav, ws, log } = cria({ eac_mcp_ligado: "1" });
    let aviso = "";
    const p = { state: "denied", onchange: null };
    permite(nav, (n) => n === "local-network-access" ? p : null);
    api.pmIniciar(); api.cncIniciar(); api.cncAbrir(); await api.cncVerPermissao(); api.cncPintar();
    ok(passo(el, 1) === "alerta" && /bloqueando/.test(el("cncTit1").textContent) && /à esquerda do endereço/.test(el("cncT1").textContent) && azuis(el).join() === "btnCncDeNovo" && el("iamClaEst").textContent === "bloqueado", "C4a o bloqueio calado: " + el("cncT1").textContent + azuis(el));
    await el("btnCncLigar").onclick(); aviso = el("toast").textContent;
    ok(/está bloqueando/.test(aviso), "C4g ligar bloqueado prometeu procurar: " + aviso);
    await api.cncVerPermissao(); await api.cncVerPermissao();
    ok(log().filter((x) => /bloqueou/.test(x)).length === 1 && api.rtNivel("AGENTES", log().find((x) => /bloqueou/.test(x)), "") === "aviso", "C4b o registro do bloqueio: " + log().join(" | "));
    ws[0].onclose();
    const n = ws.length;
    p.state = "granted"; p.onchange();
    ok(ws.length === n + 1 && passo(el, 1) === "ok", "C4c liberar não tentou de novo: " + ws.length);
    p.state = "denied"; await api.cncVerPermissao(); conecta(ws[ws.length - 1]); api.cncPintar();
    ok(passo(el, 1) === "ok" && passo(el, 3) === "ok", "C4d conectado e 'bloqueado' ao mesmo tempo");
    permite(nav, () => null);
    ok((await api.cncVerPermissao()) === "", "C4e nome desconhecido virou permissão");
    const casa = janela.location.hostname;
    permite(nav, () => ({ state: "denied" })); janela.location.hostname = "localhost";
    ok((await api.cncVerPermissao()) === "", "C4h servido do próprio computador não há trava: acusou bloqueio à toa");
    janela.location.hostname = casa;
    const visto = [];
    permite(nav, (nm) => { visto.push(nm); return nm === "loopback-network" ? { state: "granted" } : { state: "denied" }; });
    ok((await api.cncVerPermissao()) === "granted" && visto[0] === "loopback-network", "C4f o nome novo vem primeiro: " + visto);
  }

  /* ---- C5, C7 ---- */
  {
    const { api, janela, el } = cria({ eac_mcp_ligado: "1" });
    api.cncIniciar(); api.cncAbrir();
    ok(el("cncCmdCx").hidden === true, "C5a o comando antes da hora");
    ok((await el("btnCncInstalar").onclick()) === true && janela.__area === api.pmTextoCode() && el("cncCmdCx").hidden === false && el("cncCmd").textContent === api.pmTextoCode() && /Comando copiado/.test(el("cncInstRes").textContent), "C5b instalar: " + el("cncInstRes").textContent);
    await el("btnCncDesktop").onclick();
    ok(janela.__area === api.pmTextoDesktop() && /reinicie o Claude Desktop/.test(el("cncCmdAj").textContent), "C5c o do Claude Desktop");
    janela.navigator.clipboard.writeText = async () => { throw new Error("negado"); };
    ok((await api.cncInstalar("code")) === false && /selecione o comando/.test(el("cncInstRes").textContent) && el("cncCmd").textContent === api.pmTextoCode(), "C5e a falha de copiar: " + el("cncInstRes").textContent);
    const cop = []; janela.navigator.clipboard.writeText = async (x) => { cop.push(x); };
    await el("btnCncPedHoje").onclick(); await el("btnCncPedFraco").onclick(); await el("btnCncPedReg").onclick();
    const nomes = janela.eac.comandos().map((c) => c.nome.replace(/\./g, "_")).concat("app_estado");
    const cit = cop.join(" ").match(/\b[a-z]+[_][a-z]+\b/g) || [], cp = cop.join(" ").match(/\bregistros\.\w+|\bmelhorias\.\w+/g) || [];
    ok(cop.length === 3 && cit.length >= 4 && cit.every((x) => nomes.indexOf(x) >= 0) && cp.every((x) => nomes.indexOf(x.replace(".", "_")) >= 0) && cop.every((x) => /Não mude nada/.test(x)), "C7 os pedidos: " + cit.concat(cp).filter((x) => nomes.indexOf(x.replace(".", "_")) < 0));
  }

  /* ---- C9: várias conversas e o programa velho ---- */
  {
    const { api, janela, el, nav, ws } = cria({ eac_mcp_ligado: "1" });
    nav.permissions = undefined;
    api.pmIniciar(); api.cncIniciar(); api.cncAbrir();
    const PG = /const VERSAO = "([^"]+)"/.exec(src("mcp/eac-mcp.js"))[1];
    const lista = (l) => ws[0].onmessage({ data: JSON.stringify({ t: "conversas", lista: l }) });
    ws[0].onopen();
    lista([{ id: "a", nome: "Claude Code", pasta: "estudos", versao: PG }, { id: "b", nome: "Claude Code", pasta: "leis", versao: PG }]);
    const L = Array.from(el("cncLista").children).map((li) => Array.from(li.children).map((x) => x.textContent).join("|"));
    ok(el("cncTit3").textContent === "2 conversas conectadas" && L.length === 2 && L[1] === "|Claude Code · leis|0 leitura(s) · 0 proposta(s)" && el("iamClaEst").textContent === "2 conversas", "C9a a lista: " + JSON.stringify(L) + el("iamClaEst").textContent);
    ok(passo(el, 2) === "ok" && azuis(el).length === 0 && el("btnCncDesktop").hidden === false, "C9b em dia, e o passo 2 reclama");
    lista([{ id: "a", nome: "Claude Code", pasta: "estudos", versao: "19.321.0" }]);
    ok(passo(el, 2) === "alerta" && el("cncTit2").textContent === "Há um programa mais novo" && el("cncT2").textContent.indexOf("19.321.0") > 0 && el("cncT2").textContent.indexOf(PG) > 0 && azuis(el).join() === "btnCncInstalar" && el("btnCncDesktop").hidden === true, "C9c o programa velho calado: " + el("cncT2").textContent);
    ok((await el("btnCncInstalar").onclick()) === true && janela.__area === api.pmTextoAtualizar() && !/mcp add/.test(janela.__area) && /feche as conversas antigas/.test(el("cncCmdAj").textContent), "C9d o comando de atualizar: " + janela.__area);
    lista([{ id: "z", nome: "Claude Code", pasta: "estudos", versao: PG }]);
    ok(passo(el, 2) === "ok" && el("cncCmdCx").hidden === true && el("cncTit2").textContent === "Instalar no Claude (uma vez só)", "C9e trocado o programa, o aviso ficou");
    ws[0].onclose();
    ok(el("cncLista").hidden === true && el("cncLista").children.length === 0, "C9f a lista depois da queda");
  }

  /* ---- C10 (19.323.0): a ajuda do PowerShell ---- */
  {
    const { api, el } = cria({ eac_mcp_ligado: "1" });
    api.cncIniciar(); api.cncAbrir();
    ok(el("cncPs").hidden === false && el("cncPs").open === true && /“Added”/.test(el("cncPsFimT").textContent) && /^Added/.test(el("cncPsFim").textContent) && /Ctrl e V/.test(el("cncPsI2").getAttribute("aria-label")), "C10a quem nunca instalou não encontra os passos: " + el("cncPsFimT").textContent);
    await api.cncInstalar("desktop");
    ok(/chaves/.test(el("cncPsFimT").textContent), "C10b o fim do Claude Desktop");
    const { api: a2, el: e2, ws } = cria({ eac_mcp_ligado: "1", eac_mcp_visto: "1" });
    a2.pmIniciar(); a2.cncIniciar(); a2.cncAbrir();
    ok(e2("cncPs").hidden === true && e2("cncPs").open === false, "C10c já instalado, a ajuda sobra na tela");
    ws[0].onopen(); ws[0].onmessage({ data: JSON.stringify({ t: "conversas", lista: [{ id: "a", nome: "Claude Code", pasta: "x", versao: "19.321.0" }] }) });
    ok(e2("cncPs").hidden === false && /“Pronto”/.test(e2("cncPsFimT").textContent), "C10d o programa velho pede troca sem ensinar: " + e2("cncPsFimT").textContent);
    const hh = src("index.html"), dl = hh.slice(hh.indexOf('id="cncPs"'), hh.indexOf('id="cncP3"'));
    ok((dl.match(/<li>/g) || []).length === 3 && !/<img|https?:\/\/[a-z]/.test(dl), "C10e os três desenhos, sem imagem de fora");
  }

  /* ---- C11 (19.326.0): o comando /easyankicards ---- */
  {
    const { api, janela, el, nav, ws } = cria({ eac_mcp_ligado: "1" });
    nav.permissions = undefined;
    api.pmIniciar(); api.cncIniciar(); api.cncAbrir();
    const PG = /const VERSAO = "([^"]+)"/.exec(src("mcp/eac-mcp.js"))[1];
    const diz = (skill, nome, versao) => ws[0].onmessage({ data: JSON.stringify({ t: "conversas", lista: [{ id: "a", nome: nome || "Claude Code", pasta: "", versao: versao || PG }], skill }) });
    ws[0].onopen();
    ok(el("btnCncSkill").hidden === true, "C11a oferecido antes de conectar");
    diz(""); ok(el("btnCncSkill").hidden === false && !/easyankicards/.test(el("cncT3").textContent), "C11b quem não tem não recebe a oferta");
    ok((await el("btnCncSkill").onclick()) === true && janela.__area === api.pmTextoSkill() && /digite \/easyankicards/.test(el("cncCmdAj").textContent) && /^Pronto/.test(el("cncPsFim").textContent) && el("cncPs").hidden === false, "C11c o comando: " + janela.__area);
    diz("nossa"); ok(el("btnCncSkill").hidden === true && el("cncCmdCx").hidden === true && /Digite \/easyankicards/.test(el("cncT3").textContent), "C11d criado, e a tela não soube: " + el("cncT3").textContent);
    diz("outra"); ok(el("btnCncSkill").hidden === true && !/Digite/.test(el("cncT3").textContent), "C11e por cima do arquivo de outra pessoa");
    diz("", "claude-ai"); ok(el("btnCncSkill").hidden === true, "C11f oferecido no Claude Desktop, que não lê a pasta");
    diz(undefined); ok(el("btnCncSkill").hidden === true, "C11h o programa não disse, e a tela ofereceu");
    diz(undefined, "Claude Code", "19.325.0"); ok(el("btnCncSkill").hidden === true && el("cncTit2").textContent === "Há um programa mais novo", "C11g programa velho: primeiro atualizar");
  }

  /* ---- C6 ---- */
  {
    const { api, el, nav } = cria();
    nav.userAgent = "Mozilla/5.0 (Linux; Android 14) Mobile";
    api.cncIniciar(); api.cncAbrir();
    ok(el("cncPassos").hidden === true && el("cncCelular").hidden === false && el("iamClaEst").textContent === "só no computador", "C6 o celular mostra os passos");
  }

  /* ---- C8 ---- */
  const h = src("index.html"), ag = h.slice(h.indexOf('<dialog id="dlgAgentes"')), dag = ag.slice(0, ag.indexOf("</dialog>"));
  ok(/<script src="conectar-claude\.js">/.test(h) && /cncIniciar\(\)/.test(h) && /"conectar-claude\.js"/.test(src("sw.js")) && h.indexOf('src="ponte-mcp.js"') < h.indexOf('src="conectar-claude.js"'), "C8a falta ligar");
  ok(/id="pmChave"/.test(dag) && /id="btnPmGuiar"/.test(dag) && !/pm_passo/.test(dag), "C8b a tela Agentes não leva à janela");
  { const { api, el } = cria(); api.pmIniciar(); api.cncIniciar(); api.agAbrir ? api.agAbrir() : 0; el("btnPmGuiar").onclick(); ok(el("dlgClaude").open, "C8c o botão da tela Agentes"); el("pmSelo").onclick(); ok(el("dlgClaude").open, "C8d o selo"); }
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
