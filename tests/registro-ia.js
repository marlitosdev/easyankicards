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
 * (19.339.0) CADA CONEXÃO:
 *  V10. Cada conversa vira uma linha com o conector, o app, as leituras, as propostas e os erros; saiu, a linha diz até quando.
 *  V11. A mesma conversa que volta logo continua a linha: queda conta, recarregar a página não. Depois de 2 minutos, linha nova.
 *  V12. O navegador bloqueou, ou o conector é antigo demais: fica na lista e no registro. Bloqueios seguidos somam.
 *  V13. São 30; sem nome de pasta; fora do backup; anotação quebrada não derruba a tela.
 *  V14. A proposta guarda o conector que a enviou, e mostra. Pela porta pública ninguém finge um.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");
const PG = /PM_PROG = "([\d.]+)"/.exec(fs.readFileSync(path.join(__dirname, "..", "docs", "ponte-mcp.js"), "utf8"))[1];

function cria(loja, fechada) {
  const ws = [];
  class FakeWS { constructor() { ws.push(this); } send() {} close() {} }
  const r = rodar({ WebSocket: FakeWS, lojaInicial: Object.assign({ eac_mcp_ligado: "1" }, loja) });
  const el = (id) => r.janela.document.getElementById(id);
  r.api.matIniciar(); r.api.edIniciar(); r.api.cncIniciar(); r.api.rclIniciar();
  r.api.pmIniciar();
  if (ws[0] && !fechada) ws[0].onopen();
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
    ok(/--- IA E CONEXÃO DO CLAUDE ---/.test(tx) && /registradas: nenhuma/.test(tx) && /conexão agora: desligada/.test(tx), "V1b o relatório sem a seção da IA");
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
    ok(/Em uso: conector 19\.331\.0 \(Claude\), com o app \d+\.\d+/.test(el("rclAgora").textContent) && linhas(el).length === 1 && /^\|?Conector 19\.331\.0 · Claude · pela extensão\|em uso · desde/.test(linhas(el)[0]), "V2c o quadro: " + el("rclAgora").textContent + " " + linhas(el));
    ok(/· conector 19\.331\.0 \| Claude \| pela extensão \|.*em uso agora/.test(tx), "V2d o relatório sem a versão");
    lista([]); lista([EXT("19.331.0", "7")]);
    ok(guardado().length === 1 && eventos().length === 1, "V2e reconectar repetiu a linha: " + JSON.stringify(guardado()));
    /* a tela aberta acompanha */
    lista([]);
    ok(/Última conexão: conector 19\.331\.0/.test(el("rclAgora").textContent), "V2f saiu, e o quadro continua dizendo em uso: " + el("rclAgora").textContent);
    lista([EXT(PG, "8")]);
    g = guardado();
    ok(g.length === 2 && g[0].v === PG && eventos().length === 2 && /antes era a 19\.331\.0/.test(eventos()[1].extra), "V3a a troca de versão: " + JSON.stringify(eventos()));
    ok(new RegExp("Em uso: conector " + PG.replace(/\./g, "\\.") + ".*É o conector mais novo").test(el("rclAgora").textContent) && linhas(el).length === 2 && el("btnRclPreparar").hidden === true, "V3b o quadro depois da troca: " + el("rclAgora").textContent);
    ok(!/há um mais novo|PRECISA ATUALIZAR/.test(await diag()), "V3c a versão que já foi trocada pede atualização no relatório");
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
    ok(/Há um mais novo, o [\d.]+; este ainda funciona/.test(b.el("rclAgora").textContent) && !/rcl-alerta/.test(b.el("rclAgora").className), "V6c a que ainda serve virou alarme: " + b.el("rclAgora").textContent);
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

  /* ---- V10 ---- */
  const cons = (x) => JSON.parse(x.janela.localStorage.getItem("eac_mcp_conexoes") || "null");
  const tela = (x) => Array.from(x.el("rclConLista").children).map((li) => Array.from(li.children).map((s) => s.textContent).join("|"));
  const pede = (x, comando, args, conversa, simular) => x.ws[0].onmessage({ data: JSON.stringify({ t: "executar", id: "p" + Math.random(), nome: comando, args: args || {}, conversa, simular }) });
  const espera = async (f) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 10)); };
  {
    const x = cria();
    await x.diag();
    ok(x.el("rclCon").hidden === true, "V10a sem conexão, mostrou a lista");
    x.lista([EXT("19.331.0", "1"), CMD(PG, "2")]);
    ok(cons(x).length === 2 && cons(x).every((c) => !c.fim && c.app === x.janela.eac.versao), "V10b as linhas: " + JSON.stringify(cons(x)));
    pede(x, "estado.resumo", {}, "1"); pede(x, "estado.resumo", {}, "1"); pede(x, "nao.existe", {}, "1");
    await espera(() => { const c = cons(x).filter((y) => y.c === "1")[0]; return c.l === 2 && Object.keys(c.e).length; });
    const c1 = cons(x).filter((y) => y.c === "1")[0], c2 = cons(x).filter((y) => y.c === "2")[0];
    ok(c1.l === 2 && Object.keys(c1.e).length === 1 && c2.l === 0, "V10c a conta: " + JSON.stringify(cons(x)));
    x.lista([EXT("19.331.0", "1")]);
    ok(cons(x).filter((y) => y.c === "2")[0].fim === "saiu" && !cons(x).filter((y) => y.c === "1")[0].fim, "V10d o fim: " + JSON.stringify(cons(x)));
    const tx = await x.diag(), L = tela(x).filter((s) => /Claude\|/.test(s))[0] || "";
    ok(x.el("rclCon").hidden === false && /\(2\)/.test(x.el("rclConTit").textContent) && /aberta agora · Claude\|conector 19\.331\.0, pela extensão · app [\d.]+\|.*1 com erro/.test(L), "V10e a tela: " + tela(x));
    ok(/últimas conexões/.test(tx) && /aberta \| Claude · conector 19\.331\.0 · pela extensão \| app [\d.]+ \| leituras 2, propostas 0, simulações 0 \| erros: \w+ 1/.test(tx) && /conversa encerrada/.test(tx), "V10f o relatório: " + tx.split("últimas conexões")[1]);
    const r = await x.janela.eac.executar("registros.resumo", {}), C = r.resultado.conexaoDoClaude.conexoes;
    ok(C.length === 2 && C.some((c) => c.conector === "19.331.0" && c.aberta && c.leituras === 2) && r.resultado.conexaoDoClaude.versaoDoApp === x.janela.eac.versao, "V10g o agente: " + JSON.stringify(C));
  }

  /* ---- V11 ---- */
  {
    const x = cria();
    x.lista([EXT(PG, "1")]);
    x.ws[0].onclose();
    ok(cons(x)[0].fim === "fechou", "V11a caiu: " + JSON.stringify(cons(x)));
    const y = cria({ eac_mcp_conexoes: JSON.stringify(cons(x)) });
    y.lista([EXT(PG, "1")]);
    ok(cons(y).length === 1 && cons(y)[0].q === 1 && cons(y)[0].fim === "" && y.api.registroAtual().some((e) => /caiu e voltou/.test(e.msg)), "V11b a queda: " + JSON.stringify(cons(y)));
    const z = cria({ eac_mcp_conexoes: JSON.stringify([Object.assign(cons(x)[0], { fim: "pagina" })]) });
    z.lista([EXT(PG, "1")]);
    ok(cons(z).length === 1 && cons(z)[0].q === 0, "V11c recarregar a página virou queda: " + JSON.stringify(cons(z)));
    const velho = Object.assign(cons(x)[0], { ate: new Date(Date.now() - 5 * 60000).toISOString(), de: new Date(Date.now() - 9 * 60000).toISOString() });
    const w = cria({ eac_mcp_conexoes: JSON.stringify([velho]) });
    w.lista([EXT(PG, "1")]);
    ok(cons(w).length === 2, "V11d depois de 5 minutos, continuou a mesma linha");
  }

  /* ---- V12 ---- */
  {
    /* a conexão nem abre, e a janela Preparar o Claude está fechada: o app olha a permissão sozinho */
    const x = cria({}, true), p = { state: "denied", onchange: null };
    x.janela.navigator.permissions = { query: async () => p };
    x.ws[0].onclose();
    await espera(() => cons(x));
    p.state = "granted"; await x.api.cncVerPermissao(); p.state = "denied"; await x.api.cncVerPermissao();
    ok(cons(x) && cons(x).length === 1 && cons(x)[0].f === "bloqueio" && cons(x)[0].n === 2, "V12a o bloqueio: " + JSON.stringify(cons(x)));
    const tx = await x.diag();
    ok(/O navegador bloqueou a conexão \(2 vezes\)/.test(tela(x)[0]) && /O NAVEGADOR BLOQUEOU A CONEXÃO ×2/.test(tx), "V12b o bloqueio na tela: " + tela(x));
    const y = cria(); y.lista([CMD("19.322.0")], "19.322.0"); await y.diag();
    ok(cons(y)[0].velho === true && /Conector antigo demais/.test(tela(y)[0]) && y.api.registroAtual().filter((e) => /conector antigo demais/.test(e.msg)).length === 1, "V12c o conector antigo: " + tela(y));
  }

  /* ---- V13 ---- */
  {
    const x = cria();
    for (let i = 0; i < 40; i++) x.lista([CMD(PG, "k" + i)]);
    ok(cons(x).length === 30 && cons(x)[0].c === "k39", "V13a o limite: " + cons(x).length);
    ok(!/PastaSecreta/.test(JSON.stringify(cons(x))) && !/eac_mcp_conexoes/.test(JSON.stringify(x.api.gruposBackup)), "V13b pasta ou backup");
    for (const ruim of ["quebrado", "{}", '[null,1,{"a":"x"},{"f":"bloqueio"}]', '[{"a":"x","de":"2026-12-26T10:00:00Z","ate":"2026-12-26T10:00:00Z","e":7}]']) {
      const y = cria({ eac_mcp_conexoes: ruim }); await y.diag(); y.lista([EXT(PG)]); pede(y, "estado.resumo", {}, "1");
      await espera(() => cons(y)[0].l === 1);
      ok(y.el("dlgDiagnostico").open && cons(y)[0].l === 1, "V13c anotação quebrada: " + ruim);
    }
  }

  /* ---- V14 ---- */
  {
    const EDITAL = ["# Concurso Teste | prova: 2027-03-14 | horas: 20", "@ Português :: 5q", "+ Crase :: 2"].join("\n");
    const x = cria({ eac_editais: JSON.stringify([{ id: "ed1", nome: "Concurso Teste", texto: EDITAL, progresso: {} }]), eac_edital_atual: "ed1" });
    const fila = { lista: [], ler: async () => JSON.parse(JSON.stringify(fila.lista)), gravar: async (l) => { fila.lista = JSON.parse(JSON.stringify(l)); } };
    x.api.estLojaDefinir(fila);
    x.api.bkAntesLojaDefinir({ ler: async () => [], gravar: async () => {} });
    const args = (q) => ({ disciplina: "Português", topico: "Crase", texto: q + " :: Sim.", motivo: "teste" });
    x.lista([EXT("19.331.0", "1"), Object.assign(CMD(PG, "2"), {})]);
    pede(x, "material.anexarCartoes", args("Usa-se crase em 'à medida que'?"), "1");
    await espera(() => fila.lista.length === 1);
    pede(x, "material.anexarCartoes", args("Usa-se crase em 'à noite'?"), "2");
    await espera(() => fila.lista.length === 2 && cons(x).every((c) => c.p === 1));
    const cs = fila.lista.map((p) => JSON.stringify(p.con)).sort();
    ok(cs.length === 2 && cs.indexOf('{"v":"19.331.0","j":"ext"}') >= 0 && cs.indexOf(JSON.stringify({ v: PG, j: "cmd" })) >= 0, "V14a as propostas: " + cs);
    ok(cons(x).every((c) => c.p === 1), "V14b a conta das propostas: " + JSON.stringify(cons(x)));
    const p = x.api.estListaVer().filter((y) => y.con && y.con.v === "19.331.0")[0];
    ok(p && /conector 19\.331\.0, pela extensão/.test(x.api.estTextoDecisoes([p], true)), "V14c o texto copiado: " + (p && x.api.estTextoDecisoes([p], true)));
    const textos = (e) => String(e.children && e.children.length ? Array.from(e.children).map(textos).join(" ") : e.textContent || "");
    x.api.estAbrirProp(p.id);
    const meta = textos(x.api.estPropostaEl(p));
    ok(/conector 19\.331\.0, pela extensão/.test(meta), "V14d a proposta aberta não mostra: " + meta);
    await x.janela.eac.executar("material.anexarCartoes", args("Usa-se crase em 'às vezes'?"), { agente: "Outro", conector: { v: "1.2.3", j: "ext" } });
    ok(fila.lista.length === 3 && fila.lista.filter((y) => y.con).length === 2, "V14e pela porta pública, fingiu um conector: " + JSON.stringify(fila.lista.map((y) => y.con)));
    ok(x.api.rclConTxt({}) === "" && x.api.rclConTxt({ con: { v: "<b>", j: "ext" } }) === "", "V14f conector inválido apareceu");
  }
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
