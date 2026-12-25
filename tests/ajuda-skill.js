/* =====================================================================
 * COMO USAR O /easyankicards (19.327.0) — docs/ajuda-skill.js
 *
 * O QUE PRECISA SER VERDADE:
 *  K1. A situação é a de verdade, em cada caso, e só diz "pronto" quando o programa disse que o comando existe.
 *  K2. O botão da situação resolve: leva à janela certa e já deixa copiado o comando que falta.
 *  K3. O menu mostrado é o que o Claude vai mostrar; os exemplos usam um tópico da pessoa e copiam o que está escrito.
 *  K4. Abre em IA › Claude e em Pedir à IA; aberta, acompanha a conexão. Só lê: não cria pedido.
 *  K5. O que se promete existe: o --tirar-skill e a pasta. Os dois idiomas; tudo ligado.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");
const src = (a) => fs.readFileSync(path.join(__dirname, "..", a), "utf8");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const PG = /const VERSAO = "([^"]+)"/.exec(src("docs/mcp/eac-mcp.js"))[1];
  const cria = (edital) => {
    const ws = [];
    class W { constructor() { ws.push(this); } send() {} close() {} }
    const r = rodar({ WebSocket: W, setTimeout: () => 1 }), api = r.api, cop = [];
    api.bkAntesLojaDefinir({ ler: async () => [], gravar: async () => {} });
    api.estLojaDefinir({ ler: async () => [], gravar: async () => {} });
    r.janela.navigator.permissions = undefined;
    r.janela.navigator.clipboard.writeText = async (x) => { cop.push(x); };
    api.matIniciar(); api.edIniciar(); api.hubIniciar(); api.masIniciar(); api.pmIniciar(); api.cncIniciar(); api.estIniciar(); api.piaIniciar(); api.pdIniciar(); api.askIniciar();
    if (edital) api.edCriar("ISS", ["# ISS | prova: " + (new Date().getFullYear() + 1) + "-06-30 | horas: 20", "@ Direito Financeiro :: 5", "+ Receita pública orçamentária :: 5"].join("\n"));
    const el = (id) => r.janela.document.getElementById(id);
    const liga = () => { api.pmLigar(true); ws[ws.length - 1].onopen(); };
    const diz = (skill, nome, versao) => ws[ws.length - 1].onmessage({ data: JSON.stringify({ t: "conversas", lista: [{ id: "a", nome: nome || "Claude Code", pasta: "", versao: versao || PG }], skill }) });
    const sit = () => Array.from(el("askSit").children).map((x) => x.textContent).join("|");
    return { api, janela: r.janela, el, ws, liga, diz, sit, cop, log: () => r.api.registroAtual().map((x) => x.msg + " " + (x.extra || "")).join("\n") };
  };

  /* ---- K1, K4: a situação acompanha a conexão com a janela aberta ---- */
  {
    const { api, el, ws, liga, diz, sit, log } = cria(true);
    await el("btnCncAjuda").onclick();
    ok(el("dlgSkill").open && api.askEstado() === "fora" && /não está conectado/.test(sit()) && /Preparar o Claude/.test(sit()), "K1a sem conexão: " + sit());
    ok(/ajuda do \/easyankicards aberta/.test(log()), "K4a não foi para o registro");
    liga(); ok(api.askEstado() === "fora", "K1b só o programa, sem o Claude, não basta: " + api.askEstado());
    diz("nossa"); ok(api.askEstado() === "pronto" && /^✓ Pronto neste computador/.test(sit()) && el("askSit").children.length === 1 && /ask-ok/.test(el("askSit").className), "K1c pronto: " + sit());
    diz(""); ok(api.askEstado() === "falta" && /falta criar/.test(sit()) && /ask-falta/.test(el("askSit").className), "K1d falta: " + sit());
    diz("outra"); ok(api.askEstado() === "outra" && el("askSit").children.length === 1 && !/✓/.test(sit()), "K1e o de outra pessoa: " + sit());
    diz("nossa", "Claude Code", "19.321.0"); ok(api.askEstado() === "velho", "K1f programa velho: " + api.askEstado());
    diz(undefined); ok(api.askEstado() === "velho", "K1g o programa não disse, e a tela afirmou: " + api.askEstado());
    diz("", "claude-ai"); ok(api.askEstado() === "desktop" && el("askSit").children.length === 1, "K1h o Claude Desktop: " + sit());
    ws[ws.length - 1].onclose(); ok(/não está conectado/.test(sit()), "K1i a queda não chegou à janela: " + sit());
    el("btnAskX").onclick(); ok(!el("dlgSkill").open, "K4b o ✖ não fecha");
  }
  {
    const { api, janela, sit } = cria(true);
    janela.navigator.userAgent = "Mozilla/5.0 (Linux; Android 14) Mobile";
    await api.askAbrir();
    ok(api.askEstado() === "cel" && /Só funciona no computador/.test(sit()) && !/Conectar/.test(sit()), "K1j o celular: " + sit());
  }

  /* ---- K2 ---- */
  for (const [skill, versao, txt] of [["", PG, "pmTextoSkill"], ["nossa", "19.321.0", "pmTextoAtualizar"]]) {
    const { api, el, liga, diz, cop } = cria(true);
    liga(); diz(skill, "Claude Code", versao); await api.askAbrir();
    await el("askSit").children[1].onclick();
    ok(!el("dlgSkill").open && el("dlgClaude").open && cop.join() === api[txt]() && el("cncCmdCx").hidden === false, "K2a " + txt + ": " + cop.join());
  }
  {
    const { api, el, cop } = cria(true);
    await api.askAbrir(); await el("askSit").children[1].onclick();
    ok(el("dlgClaude").open && !el("dlgSkill").open && cop.length === 0, "K2b sem conexão, só leva à janela");
  }

  /* ---- K3 ---- */
  {
    const { api, el, cop, janela } = cria(true);
    await el("btnPdAjuda").onclick();
    ok(el("dlgSkill").open, "K4c não abre em Pedir à IA");
    ok(el("askMenu").textContent === api.mnuTexto() && /1\. O que estudo hoje/.test(el("askMenu").textContent), "K3a o menu mostrado não é o real: " + el("askMenu").textContent);
    const J = api.askJeitos();
    ok(J.map((j) => j.cmd).join("|") === "/easyankicards|/easyankicards 5 cartões de Receita pública orçamentária|/easyankicards 2|/easyankicards faça a fila", "K3b os jeitos: " + J.map((j) => j.cmd).join("|"));
    ok(el("askPedido").textContent === "5 cartões de Receita pública orçamentária" && el("askCmdDes").textContent === "/easyankicards", "K3c os desenhos: " + el("askPedido").textContent);
    const L = Array.from(el("askJeitos").children);
    ok(L.length === 4, "K3d as linhas: " + L.length);
    for (const [i, li] of L.entries()) { await Array.from(li.children)[1].onclick(); ok(cop[i] === J[i].cmd && Array.from(li.children)[0].children[0].textContent === J[i].cmd, "K3e copia outra coisa: " + cop[i]); }
    ok(/Copiado: \/easyankicards faça a fila/.test(el("toast").textContent), "K3f sem aviso de que copiou: " + el("toast").textContent);
    janela.navigator.clipboard.writeText = async () => { throw new Error("negado"); };
    ok((await Array.from(L[0].children)[1].onclick()) === false && /Selecione e copie: \/easyankicards$/.test(el("toast").textContent), "K3g a falha calada: " + el("toast").textContent);
    ok(api.pdLer().length === 0 && api.estPendentes().length === 0, "K4d a ajuda criou algo");
  }
  {
    const { api, el } = cria(false); await api.askAbrir();
    ok(/^Nenhum edital aberto/.test(el("askMenu").textContent) && /5 cartões de Crédito público$/.test(api.askJeitos()[1].cmd), "K3h sem edital: " + api.askJeitos()[1].cmd);
  }

  /* ---- K5 ---- */
  {
    const { api, el, cop } = cria(true); await api.askAbrir();
    await el("btnAskTirar").onclick();
    const prog = src("docs/mcp/eac-mcp.js"), i = src("docs/i18n.js"), h = src("docs/index.html"), m = src("docs/ajuda-skill.js");
    ok(cop[0] === api.pmTextoSkill().replace("--skill", "--tirar-skill") && /includes\("--tirar-skill"\)/.test(prog), "K5a apagar: " + cop[0]);
    ok(/"\.claude"\), "skills", "easyankicards"/.test(prog) && i.split(".claude\\\\skills\\\\easyankicards").length === 3, "K5b a pasta dita não é a do programa");
    ok(h.indexOf('src="menu-agente.js"') < h.indexOf('src="ajuda-skill.js"') && /askIniciar\(\)/.test(h) && /"ajuda-skill\.js"/.test(src("docs/sw.js")), "K5c não está ligado");
    const K = new Set(Array.from((m + h).matchAll(/"(ask_[a-z0-9_]+)"/g), (x) => x[1]).filter((k) => !/_$/.test(k) && k !== "ask_img"));
    ["pronto", "falta", "velho", "outra", "desktop", "fora", "cel"].forEach((e) => K.add("ask_e_" + e)); ["falta", "velho", "fora"].forEach((e) => K.add("ask_b_" + e)); ["ask_img1", "ask_img3"].forEach((k) => K.add(k));
    K.forEach((k) => ok(i.split('"' + k + '":').length === 3, "K5d texto fora dos dois idiomas: " + k));
    Array.from(new Set(Array.from(i.matchAll(/"(ask_[a-z0-9_]+)":/g), (x) => x[1]))).forEach((k) => ok(K.has(k), "K5e texto que ninguém usa: " + k));
  }
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
