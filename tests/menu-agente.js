/* =====================================================================
 * O MENU EM TEXTO DO /easyankicards (19.326.0) — docs/menu-agente.js
 *
 * O QUE PRECISA SER VERDADE:
 *  N1. O texto diz o edital, os dias até a prova, o que espera a pessoa, e numera só o que serve agora.
 *  N2. Cada número do texto é uma opção com ferramenta que existe, e chamar a ferramenta com os dados dela funciona.
 *  N3. A fila cheia vem primeiro; ver o menu não muda nada; sem edital e sem data, diz isso.
 *  N4. Os dois idiomas; tudo ligado.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");
const src = (a) => fs.readFileSync(path.join(__dirname, "..", a), "utf8");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const daqui = (d) => { const x = new Date(); x.setDate(x.getDate() + d); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const cria = (prova) => {
    const ws = [];
    class W { constructor() { this.idas = []; ws.push(this); } send(x) { this.idas.push(JSON.parse(x)); } close() {} }
    const r = rodar({ WebSocket: W, setTimeout: () => 1 }), api = r.api;
    let copias = [], fila = [];
    api.bkAntesLojaDefinir({ ler: async () => copias, gravar: async (l) => { copias = l; } });
    api.estLojaDefinir({ ler: async () => JSON.parse(JSON.stringify(fila)), gravar: async (l) => { fila = JSON.parse(JSON.stringify(l)); } });
    api.matIniciar(); api.edIniciar(); api.hubIniciar(); api.masIniciar(); api.pmIniciar(); api.cncIniciar(); api.estIniciar(); api.piaIniciar(); api.pdIniciar();
    if (prova !== null) api.edCriar("ISS", ["# ISS" + (prova ? " | prova: " + prova : "") + " | horas: 20", "@ Direito Financeiro :: 5", "+ Receita pública orçamentária :: 5", "+ Crédito público :: 3", "+ Despesa pública :: 3"].join("\n"));
    api.pmLigar(true); const w = ws[ws.length - 1]; w.onopen();
    w.onmessage({ data: JSON.stringify({ t: "ola", versao: "19.326.0", skill: "nossa", conversas: [{ id: "c1", nome: "Claude Code", pasta: "", versao: "19.326.0" }] }) });
    let seq = 0;
    const pede = async (nome, args, simular) => {
      const id = "q" + (++seq);
      w.onmessage({ data: JSON.stringify({ t: "executar", id, nome, args: args || {}, conversa: "c1", simular: !!simular }) });
      for (let i = 0; i < 400; i++) { const x = w.idas.find((y) => y.t === "resposta" && y.id === id); if (x) return x.resposta; await new Promise((s) => setImmediate(s)); }
      throw new Error("sem resposta: " + nome);
    };
    return { api, pede, ferramentas: w.idas[0].comandos.map((c) => c.nome) };
  };
  const linhas = (m) => m.texto.split("\n");
  /* o menu e a lista de opções contam a mesma história */
  const casa = (m, onde) => { const N = linhas(m).filter((l) => /^\d+\. /.test(l)); ok(N.length === m.opcoes.length && m.opcoes.every((o, i) => o.numero === i + 1 && N[i] === o.numero + ". " + o.texto), onde + " números trocados: " + m.texto); };

  /* ---- N1, N2 ---- */
  {
    const { api, pede, ferramentas } = cria(daqui(60));
    const r = await pede("menu.ver"), m = r.resultado;
    ok(r.ok && linhas(m)[0] === "ISS · prova em 60 dias" && linhas(m)[1] === "" && /número ou escreva/.test(m.texto) && !/conferir/.test(m.texto), "N1a o alto: " + JSON.stringify(r).slice(0, 400));
    ok(m.opcoes.map((o) => o.dados.sugestao || o.ferramenta).join() === "hoje,agenda,pedidos_criar" && !/repetido|leis/.test(m.texto), "N1b as opções: " + m.texto); casa(m, "N1c");
    ok(m.opcoes.every((o) => ferramentas.indexOf(o.ferramenta.replace("_", ".")) >= 0) && /Mostre 'texto' como veio e espere/.test(m.comoFazer), "N2a ferramenta que não existe");
    ok(api.pdLer().length === 0 && api.estPendentes().length === 0, "N3a ver o menu criou algo");
    for (const o of m.opcoes) {
      const x = await pede(o.ferramenta.replace("_", "."), o.dados);
      ok(x.ok && x.resultado.pedido && x.resultado.comoFazer, "N2b a opção " + o.numero + " não funciona: " + JSON.stringify(x).slice(0, 200));
      if (x.ok && o.dados.sugestao === "agenda") await pede("material.anexarCartoes", { disciplina: "Direito Financeiro", topico: "Crédito público", texto: "a :: b\n\nc :: d", motivo: "m", fonte: "f" });
      if (x.ok) await pede("pedidos.concluir", { pedido: x.resultado.pedido.id, resposta: "ok" });
    }
    ok(api.pdLer().length === 3 && api.pdLer().every((p) => p.deFora === "Claude Code"), "N2c os pedidos do menu não aparecem na lista");
    api.pdAdicionar({ tipo: "livre", texto: "um" }); api.pdAdicionar({ tipo: "livre", texto: "dois" });
    const n = (await pede("menu.ver")).resultado;
    ok(linhas(n)[1] === "2 itens para conferir no app" && n.opcoes[0].texto === "Fazer a fila (2 pedidos)" && n.opcoes[0].ferramenta === "pedidos_proximo", "N3b a fila e o que espera: " + n.texto); casa(n, "N3c");
    const p = await pede(n.opcoes[0].ferramenta.replace("_", "."), n.opcoes[0].dados);
    ok(p.ok && p.resultado.pedido, "N3d fazer a fila"); ok(/1 pedido em andamento/.test((await pede("menu.ver")).resultado.texto) && /\(1 pedido\)/.test(api.mnuTexto()), "N3e em andamento: " + api.mnuTexto());
  }

  /* ---- N3: os outros casos do alto ---- */
  for (const [prova, re] of [[daqui(1), /^ISS · prova amanhã\n/], [daqui(0), /^ISS · a prova é hoje\n/], ["", /^ISS · sem data de prova\n/], [daqui(-5), /^ISS · a prova já passou\n/]]) {
    const { api } = cria(prova); ok(re.test(api.mnuTexto()), "N3f " + (prova || "sem data") + ": " + api.mnuTexto().split("\n")[0]);
  }
  {
    const { pede } = cria(null), m = (await pede("menu.ver")).resultado;
    ok(/^Nenhum edital aberto/.test(m.texto) && m.opcoes.length === 0 && /Escreva o que precisa\.$/.test(m.texto) && !/número/.test(m.texto), "N3g sem edital: " + JSON.stringify(m));
  }

  /* ---- N4 ---- */
  const h = src("docs/index.html"), i = src("docs/i18n.js"), m = src("docs/menu-agente.js");
  ok(/src="menu-agente\.js"/.test(h) && h.indexOf('src="pedidos.js"') < h.indexOf('src="menu-agente.js"') && /"menu-agente\.js"/.test(src("docs/sw.js")), "N4a não está ligado");
  new Set(Array.from(m.matchAll(/"(mnu_[a-z_]+)"/g), (x) => x[1])).forEach((k) => ok(i.split('"' + k + '":').length === 3, "N4b texto fora dos dois idiomas: " + k));
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
