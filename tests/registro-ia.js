/* =====================================================================
 * OS REGISTROS DA IA: A VERSÃO DA CONEXÃO DO CLAUDE
 *
 * O QUE PRECISA SER VERDADE:
 *  V1. Nunca conectou: o quadro diz isso e oferece Preparar o Claude; o relatório também diz.
 *  V2. Conectou: a versão, o agente e o jeito ficam guardados, vão para o registro e para o quadro. Reconectar não repete a linha.
 *  V3. Trocou de versão: linha nova, e o registro diz qual era a anterior.
 *  V4. A versão guardada sobrevive à rotação do registro e a recarregar a página.
 *  V5. Quem já se conectava antes começa com o que o registro ainda conta.
 *  V6. Versão velha pede troca; a que só não é a mais nova diz que ainda funciona. Quem instalou por comando vai ao comando.
 *  V7. O nome da pasta não sai no histórico; nada disto vai no backup; anotação quebrada não derruba a tela.
 *  V8. O botão leva o relatório e a linha do tempo ao assunto "IA e agentes"; o agente recebe o histórico em registros.resumo.
 *  V9. Duas conversas com versões diferentes, entrando e saindo, não enchem a lista.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");
const PG = /PM_PROG = "([\d.]+)"/.exec(fs.readFileSync(path.join(__dirname, "..", "docs", "ponte-mcp.js"), "utf8"))[1];

function cria(loja) {
  const ws = [];
  class FakeWS { constructor() { ws.push(this); } send() {} close() {} }
  const r = rodar({ WebSocket: FakeWS, lojaInicial: Object.assign({ eac_mcp_ligado: "1" }, loja) });
  const el = (id) => r.janela.document.getElementById(id);
  r.api.matIniciar(); r.api.edIniciar(); r.api.cncIniciar(); r.api.rclIniciar();
  r.api.pmIniciar();
  if (ws[0]) ws[0].onopen();
  const lista = (L, prog) => ws[0].onmessage({ data: JSON.stringify({ t: "conversas", versao: prog || PG, lista: L }) });
  const diag = async () => { await r.api.abrirDiagnostico(); return el("diagPre").innerHTML; };
  return { api: r.api, janela: r.janela, el, ws, lista, diag, guardado: () => JSON.parse(r.janela.localStorage.getItem("eac_mcp_versoes") || "null"), eventos: () => r.api.registroAtual().filter((x) => /^versão da conexão/.test(x.msg)) };
}
const EXT = (v, id) => ({ id: id || "1", nome: "claude-ai", pasta: "", versao: v, jeito: "extensao" });
const CMD = (v, id) => ({ id: id || "2", nome: "Claude Code", pasta: "PastaSecreta", versao: v });
const linhas = (el) => Array.from(el("rclLista").children).map((li) => Array.from(li.children).map((x) => x.textContent).join("|"));

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };

  /* ---- V1 ---- */
  {
    const { el, diag, guardado } = cria({ eac_mcp_ligado: "" });
    const tx = await diag();
    ok(/ainda não se conectou/.test(el("rclAgora").textContent) && el("rclLista").hidden === true && el("btnRclPreparar").hidden === false, "V1a nunca conectou: " + el("rclAgora").textContent);
    ok(/--- IA E CONEXÃO DO CLAUDE ---/.test(tx) && /versões registradas: nenhuma/.test(tx) && /conexão agora: desligada/.test(tx), "V1b o relatório sem a seção da IA");
    ok(guardado() === null, "V1c olhar a tela gravou alguma coisa");
    el("btnRclPreparar").onclick();
    ok(!el("dlgDiagnostico").open && el("dlgClaude").open, "V1d o botão não abre Preparar o Claude");
  }

  /* ---- V2 e V3 ---- */
  {
    const { el, lista, diag, guardado, eventos } = cria();
    lista([EXT("19.331.0")]);
    let g = guardado();
    ok(g && g.length === 1 && g[0].v === "19.331.0" && g[0].a === "Claude" && g[0].j === "ext" && /^\d+\./.test(g[0].app), "V2a a versão não ficou guardada: " + JSON.stringify(g));
    ok(eventos().length === 1 && /19\.331\.0/.test(eventos()[0].msg) && /pela extensão/.test(eventos()[0].extra) && !/antes/.test(eventos()[0].extra), "V2b o evento: " + JSON.stringify(eventos()));
    const tx = await diag();
    ok(/em uso: versão 19\.331\.0/.test(el("rclAgora").textContent) && linhas(el).length === 1 && /19\.331\.0 · Claude · pela extensão\|em uso · desde/.test(linhas(el)[0]), "V2c o quadro: " + el("rclAgora").textContent + " " + linhas(el));
    ok(/· 19\.331\.0 \| Claude \| pela extensão \|.*em uso agora/.test(tx), "V2d o relatório sem a versão");
    lista([]); lista([EXT("19.331.0", "7")]);
    ok(guardado().length === 1 && eventos().length === 1, "V2e reconectar repetiu a linha: " + JSON.stringify(guardado()));
    /* a tela aberta acompanha */
    lista([]);
    ok(/Última conexão: versão 19\.331\.0/.test(el("rclAgora").textContent), "V2f saiu, e o quadro continua dizendo em uso: " + el("rclAgora").textContent);
    lista([EXT(PG, "8")]);
    g = guardado();
    ok(g.length === 2 && g[0].v === PG && eventos().length === 2 && /antes era a 19\.331\.0/.test(eventos()[1].extra), "V3a a troca de versão: " + JSON.stringify(eventos()));
    ok(new RegExp("em uso: versão " + PG.replace(/\./g, "\\.") + ".*É a mais nova").test(el("rclAgora").textContent) && linhas(el).length === 2 && el("btnRclPreparar").hidden === true, "V3b o quadro depois da troca: " + el("rclAgora").textContent);
    ok(!/há uma mais nova|PRECISA ATUALIZAR/.test(await diag()), "V3c a versão que já foi trocada pede atualização no relatório");
  }

  /* ---- V4 ---- */
  {
    const a = cria(); a.lista([EXT("19.331.0")]);
    const b = cria({ eac_mcp_versoes: JSON.stringify(a.guardado()), eac_registro: "[]" });
    await b.diag();
    ok(linhas(b.el).length === 1 && /19\.331\.0/.test(linhas(b.el)[0]), "V4 o histórico dependia do registro");
  }

  /* ---- V5 ---- */
  {
    const ev = (d, h, extra, msg) => ({ d, h, s: "x", v: "19.332.0", tipo: "AGENTES", msg: msg || "MCP: agente conectado", extra });
    const reg = [ev("2026-12-20", "10:00:00", "Claude Code · PastaSecreta · programa 19.322.0"), ev("2026-12-24", "10:00:00", "Claude · programa 19.331.0 · extensao"), ev("2026-12-25", "10:00:00", "Claude · programa 19.331.0 · extensao"),
      ev("2026-12-25", "11:00:00", "Claude Code · programa 19.334.0"), ev("2026-12-25", "12:00:00", "Claude Code", "MCP: agente conectado"), ev("2026-12-25", "13:00:00", "Claude · programa 9.9.9", "MCP: conversa saiu")];
    const x = cria({ eac_registro: JSON.stringify(reg) }), L = x.api.rclLer();
    ok(L.map((y) => y.v + y.j + "/" + y.a).join() === "19.334.0/Claude Code,19.331.0ext/Claude,19.322.0cmd/Claude Code", "V5a o que o registro já sabia: " + JSON.stringify(L));
    ok(L[1].de === "2026-12-24T10:00:00Z" && L[1].ate === "2026-12-25T10:00:00Z", "V5b as datas: " + JSON.stringify(L[1]));
    x.lista([EXT(PG)]);
    ok(x.guardado().length === (PG === "19.331.0" ? 3 : 4) && /antes era a 19\.331\.0/.test((x.eventos()[0] || {}).extra), "V5c a primeira conexão nova perdeu o passado: " + JSON.stringify(x.eventos()));
    /* o jeito que faltava se completa */
    x.lista([CMD("19.334.0")]);
    ok(x.guardado().filter((y) => y.v === "19.334.0" && y.a === "Claude Code").map((y) => y.j).join() === "cmd", "V5d o jeito não se completou: " + JSON.stringify(x.guardado()));
  }

  /* ---- V6 ---- */
  {
    const { el, lista, diag } = cria();
    lista([CMD("19.322.0")], "19.322.0");
    const tx = await diag();
    ok(/não serve mais/.test(el("rclAgora").textContent) && /rcl-alerta/.test(el("rclAgora").className) && el("btnRclPreparar").hidden === false && /PRECISA ATUALIZAR/.test(tx), "V6a a velha: " + el("rclAgora").textContent);
    el("btnRclPreparar").onclick();
    ok(el("dlgClaude").open && el("cncAv").open === true, "V6b quem instalou por comando não chegou ao comando");
    const b = cria(); b.lista([EXT("19.331.0")]); await b.diag();
    ok(/Há uma mais nova, a [\d.]+; esta ainda funciona/.test(b.el("rclAgora").textContent) && !/rcl-alerta/.test(b.el("rclAgora").className), "V6c a que ainda serve virou alarme: " + b.el("rclAgora").textContent);
    /* duas ao mesmo tempo: fala da que precisa de atenção */
    const c = cria(); c.lista([EXT(PG), CMD("19.322.0")]); await c.diag();
    ok(/19\.322\.0/.test(c.el("rclAgora").textContent), "V6d a velha ficou escondida atrás da nova: " + c.el("rclAgora").textContent);
  }

  /* ---- V7 ---- */
  {
    const { api, lista, janela } = cria();
    lista([CMD(PG)]);
    ok(!/PastaSecreta/.test(janela.localStorage.getItem("eac_mcp_versoes")) && !/PastaSecreta/.test(JSON.stringify(api.rclDados())), "V7a o nome da pasta foi para o histórico");
    ok(!/eac_mcp_versoes/.test(JSON.stringify(api.gruposBackup)), "V7b foi para o backup");
    for (const ruim of ["quebrado", "{}", '[null,1,{"a":"x"},{"a":"x","v":"1.2.3","de":"ontem","ate":"hoje"}]']) {
      const x = cria({ eac_mcp_versoes: ruim });
      const tx = await x.diag();
      ok(x.el("dlgDiagnostico").open && /ainda não se conectou/.test(x.el("rclAgora").textContent) && /nenhuma neste aparelho/.test(tx), "V7c anotação quebrada: " + ruim);
      x.lista([EXT(PG)]);
      ok(x.guardado().length === 1, "V7d depois da anotação quebrada, não gravou: " + ruim);
    }
    const s = cria(); s.lista([{ id: "1", nome: "Outro", versao: "" }]);
    ok(s.guardado() === null && s.api.pmEstadoAtual() === "conectado", "V7e sem versão, anotou ou não conectou");
  }

  /* ---- V8 ---- */
  {
    const { el, lista, diag, janela } = cria();
    lista([EXT(PG)]);
    await diag();
    el("btnRclVer").onclick();
    ok(/assunto: IA e agentes/.test(el("diagPre").innerHTML) && el("diagTempo").open === true && /versão da conexão/.test(Array.from(el("rtLista").children).map((li) => Array.from(li.children).map((x) => x.textContent).join(" ")).join("\n")), "V8a o botão não mostra os registros da IA");
    const r = await janela.eac.executar("registros.resumo", {}), c = r.ok && r.resultado.conexaoDoClaude;
    ok(c && c.conectado && c.versaoMaisNova === PG && c.versoes.length === 1 && c.versoes[0].versao === PG && c.versoes[0].emUso === true && c.versoes[0].instalada === "pela extensão", "V8b o agente não recebe a versão: " + JSON.stringify(c || r).slice(0, 300));
  }

  /* ---- V9 ---- */
  {
    const { lista, guardado, eventos } = cria();
    for (let i = 0; i < 6; i++) { lista([CMD("19.331.0", "a" + i)]); lista([CMD("19.331.0", "a" + i), CMD(PG, "b" + i)]); lista([]); }
    ok(guardado().length === 2 && eventos().length === 2, "V9a as conversas encheram a lista: " + guardado().length + " " + eventos().length);
    for (let i = 0; i < 60; i++) lista([CMD("19.400." + i, "z" + i)]);
    ok(guardado().length === 40 && guardado()[0].v === "19.400.59", "V9b o limite: " + guardado().length + " " + guardado()[0].v);
  }
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
