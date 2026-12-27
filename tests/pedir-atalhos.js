/* =====================================================================
 * OS ATALHOS DO "PEDIR À IA" (19.344.0) — docs/pedir-atalhos.js
 *
 * O QUE PRECISA SER VERDADE:
 *  PA1. O tópico é achado no edital dele, mesmo com outro edital indicado. Fora de todo edital, o resumo vai à tela de antes.
 *  PA2. O atalho abre a janela com o tópico e o tipo marcados; sem tipo, marca o que falta.
 *  PA3. Na primeira vez pergunta o jeito e, escolhido, continua no mesmo tópico. Trocar o jeito ali dentro também.
 *  PA4. Com o Claude, o botão em destaque é o de pôr na fila; o pedido leva o tópico e o tipo.
 *  PA5. A ficha oferece em Resumo, Cartões e Questões; no ramo, o resumo continua na tela que escreve uma seção.
 *  PA6. Os fracos: até 15, sem os que já esperam ou já estão num pedido; copiar e colar abre "Melhorar cartões".
 *  PA7. O pedido de rever leva só os cartões apontados, e chega ao agente com o motivo.
 *  PA8. O botão da biblioteca só aparece com uma pasta aberta e com fracos.
 *  PA9. Tudo ligado, nos dois idiomas, sem texto sobrando.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");
const src = (a) => fs.readFileSync(path.join(__dirname, "..", a), "utf8");
const E1 = "# Um | horas: 20\n@ Direito Tributário :: 10\n+ Impostos da União :: 3";
const E2 = "# Dois | horas: 20\n@ Português :: 5\n+ Crase :: 2\n+ Pontuação :: 2";
const CR = { disciplina: "Português", topico: "Crase" }, K = "português›crase";
const BOM = "Há crase antes de palavra masculina? :: Não. A palavra masculina não aceita o artigo feminino, e sem ele não há o que fundir com a preposição.\n+ Saiba mais — a exceção é “à moda de”, que fica subentendida.";

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const cria = (loja) => {
    const r = rodar({ lojaInicial: Object.assign({ eac_editais: JSON.stringify([{ id: "e1", nome: "Um", texto: E1, progresso: {} }, { id: "e2", nome: "Dois", texto: E2, progresso: {} }]), eac_edital_atual: "e1" }, loja) });
    const { api, janela } = r, el = (id) => janela.document.getElementById(id);
    api.bkAntesLojaDefinir({ ler: async () => [], gravar: async () => {} });
    api.estLojaDefinir({ ler: async () => [], gravar: async () => {} });
    api.matIniciar(); api.edIniciar(); api.hubIniciar(); api.vkIniciarTela(); api.cncIniciar(); api.estIniciar(); api.piaIniciar(); api.pdIniciar(); api.jeiIniciar(); api.pgIniciar();
    const espera = async (fn) => { for (let i = 0; i < 400 && !fn(); i++) await new Promise((s) => setImmediate(s)); return fn(); };
    const partes = () => ["cartoes", "resumo", "questoes"].filter((p) => api.piaEstado().partes[p]).join();
    const pedidos = () => JSON.parse(janela.localStorage.getItem("eac_pedidos") || "[]");
    return { r, api, janela, el, espera, partes, pedidos };
  };
  const achar = (x, f, acc) => { acc = acc || []; Array.from((x && x.children) || []).forEach((c) => { if (f(c)) acc.push(c); achar(c, f, acc); }); return acc; };
  const COLAR = { eac_pia_jeito: "colar" }, CLAUDE = { eac_pia_jeito: "claude", eac_mcp_visto: "1" };

  /* ---- PA1, PA2 ---- */
  {
    const { api, el, partes } = cria(COLAR);
    ok(api.patEdital(K, "e1") === "e2" && api.patEdital(K, "e2") === "e2" && api.patEdital("português›regência", "") === "", "PA1a o edital do tópico");
    await api.patAbrir(Object.assign({ partes: ["questoes"], editalId: "e1", de: "ficha" }, CR));
    ok(el("dlgPedirIA").open && api.piaEstado().T.topico === "Crase" && api.piaEstado().editalId === "e2" && partes() === "questoes" && !el("btnPiaRamos"), "PA2a a janela não veio preenchida: " + partes());
    ok(/TOPICO: Português › Crase/.test(await api.piaCopiar()), "PA2b o pedido não é do tópico");
    el("dlgPedirIA").close();
    api.cqGravar(K, BOM, CR);
    await api.patAbrir(Object.assign({ de: "agenda" }, CR));
    ok(partes() === "resumo,questoes", "PA2c não marcou o que falta: " + partes());
    el("dlgPedirIA").close();
    await api.patAbrir({ disciplina: "Português", topico: "Regência", partes: ["resumo"] });
    ok(el("dlgResIA").open && !el("dlgPedirIA").open, "PA1b fora do edital, o resumo não abriu a tela de antes");
  }

  /* ---- PA3 ---- */
  {
    const { api, el, espera, partes } = cria();
    await api.patAbrir(Object.assign({ partes: ["cartoes"] }, CR));
    ok(el("dlgJeitoIA").open && !el("dlgPedirIA").open, "PA3a não perguntou o jeito");
    el("btnJei_colar").onclick(); await espera(() => el("dlgPedirIA").open);
    ok(el("dlgPedirIA").open && !el("dlgJeitoIA").open && api.piaEstado().T.topico === "Crase" && partes() === "cartoes", "PA3b escolhido o jeito, perdeu o tópico");
    api.jeiAbrir(); el("btnJei_colar").onclick(); await espera(() => el("dlgPedirIA").open && !el("dlgJeitoIA").open);
    ok(api.piaEstado().T.topico === "Crase", "PA3c trocar o jeito perdeu o tópico");
    el("dlgPedirIA").close(); await api.piaAbrir(); api.jeiAbrir(); el("btnJei_colar").onclick(); await espera(() => el("dlgPedirIA").open && !el("dlgJeitoIA").open);
    ok(!api.piaEstado().atalho, "PA3d o atalho antigo voltou sem ser chamado");
  }

  /* ---- PA4 ---- */
  {
    const { api, el, pedidos } = cria(CLAUDE);
    await api.patAbrir(Object.assign({ partes: ["cartoes"] }, CR));
    ok(!el("btnPiaFila").hidden && /btn-azul/.test(el("btnPiaFila").className) && !/btn-azul/.test(el("btnPiaCopiar").className), "PA4a o destaque não é o da fila");
    await el("btnPiaFila").onclick();
    const p = pedidos()[0];
    ok(p && p.tipo === "topicos" && p.editalId === "e2" && p.alvos[0].topico === "Crase" && p.partes.cartoes && !p.partes.resumo && el("dlgPedidos").open, "PA4b o pedido: " + JSON.stringify(p));
  }

  /* ---- PA5 ---- */
  {
    const { api, el, espera, partes } = cria(COLAR);
    const bts = () => achar(el("matFichaLista"), (b) => typeof b.onclick === "function" && b.textContent === "Pedir à IA");
    api.edAbrirFicha("Português", "Crase", { editalId: "e2" });
    ok(bts().length === 3, "PA5a faltam atalhos na ficha: " + bts().length);
    for (const [i, x] of ["resumo", "cartoes", "questoes"].entries()) {
      api.edAbrirFicha("Português", "Crase", { editalId: "e2" });
      bts()[i].onclick(); await espera(() => el("dlgPedirIA").open);
      ok(!el("dlgMatFicha").open && partes() === x && (achar(el("piaCorpo"), (b) => b.id === "btnPiaRamos").length === 1) === (x === "resumo"), "PA5b o atalho de " + x + " marcou: " + partes());
      el("dlgPedirIA").close();
    }
    const ramos = [{ id: "r1", nome: "Casos proibidos" }];
    api.edAbrirFicha("Português", "Crase", { editalId: "e2", ramos, ramo: "r1" });
    bts()[0].onclick();
    ok(el("dlgResIA").open && !el("dlgPedirIA").open, "PA5c o resumo de um ramo saiu da tela dele");
    el("dlgResIA").close();
    api.edAbrirFicha("Português", "Regência", {});
    ok(bts().length === 1, "PA5d fora do edital, só o resumo se pede: " + bts().length);
  }

  /* ---- PA6, PA7 ---- */
  const FRACOS = Array.from({ length: 17 }, (_, i) => "Pergunta fraca número " + (i + 1) + "? :: Sim " + (i + 1)).join("\n");
  const ids = (api) => new Set(api.estNotas().map((n) => n.id));
  const fracos = (api) => api.estNotas().filter((n) => n.chave === K && api.ceAbaixo(n.card));
  {
    const { api, el, pedidos } = cria(CLAUDE);
    api.cqGravar(K, FRACOS + "\n" + BOM, CR);
    const F = fracos(api);
    ok(F.length === 17 && api.patOnde(F) === "Crase" && api.patFracosDe(F).length === 15 && api.patFracosDe(F).every((x) => ids(api).has(x.id)), "PA6a a escolha: " + F.length);
    ok(await api.patFracos(F, { chave: K }) === true && el("dlgPedidos").open, "PA6b não pôs na fila");
    const p = pedidos()[0];
    ok(p.tipo === "revisar" && p.so.length === 15 && p.texto === "Melhorar 15 cartões fracos de Crase" && p.conta.fraco === 15, "PA6c o pedido: " + JSON.stringify(p).slice(0, 300));
    const C = api.rvcPacote(p);
    ok(C.length === 15 && C.every((x) => p.so.indexOf(x.id) >= 0 && x.porque.length), "PA7a o pacote do agente: " + C.length);
    ok(await api.patFracos(F, { chave: K }) === true && pedidos()[1].so.length === 2 && pedidos()[1].so.every((id) => p.so.indexOf(id) < 0), "PA6d a segunda vez não levou os que faltavam");
    ok(await api.patFracos(F, { chave: K }) === false && pedidos().length === 2, "PA6e pediu de novo o que já está pedido");
  }
  {
    const { api, el } = cria(COLAR);
    api.cqGravar(K, FRACOS, CR);
    await api.patFracos(fracos(api), { chave: K });
    ok(el("dlgCartElevar").open, "PA6f copiar e colar não abriu o Melhorar cartões");
    ok(!el("dlgPedidos").open, "PA6g copiar e colar abriu a fila");
  }

  /* ---- PA8 ---- */
  {
    const { api, el } = cria(COLAR);
    api.cqGravar(K, FRACOS + "\n" + BOM, CR);
    api.gerAbrir();
    ok(el("btnGerIaFracos").hidden === true, "PA8a sem pasta aberta, o botão aparece");
    api.gerAbrirNoTopico("Português", "Crase");
    ok(el("btnGerIaFracos").hidden === false && el("btnGerIaFracos").textContent === "✨ Melhorar os fracos com a IA (17)", "PA8b na pasta: " + el("btnGerIaFracos").textContent);
  }

  /* ---- PA9 ---- */
  {
    const h = src("docs/index.html"), i = src("docs/i18n.js"), usa = ["pedir-atalhos", "pedir-ia", "material", "edital-ui", "gerenciador"].map((f) => src("docs/" + f + ".js")).join("\n");
    ok(h.indexOf('src="pedir-atalhos.js"') > 0 && src("docs/sw.js").indexOf('"pedir-atalhos.js"') > 0, "PA9a não está ligado");
    const usadas = new Set(Array.from(usa.matchAll(/["'](pat_[a-z0-9_]+)["']/g), (x) => x[1]).filter((k) => !/_$/.test(k)));
    ["resumo", "cartoes", "questoes"].forEach((p) => usadas.add("pat_tip_" + p));
    usadas.forEach((k) => ok(i.split('"' + k + '":').length === 3, "PA9b texto fora dos dois idiomas: " + k));
    Array.from(i.matchAll(/"(pat_[a-z0-9_]+)":/g), (x) => x[1]).forEach((k) => ok(usadas.has(k) || usadas.has(k.replace(/1$/, "")), "PA9c texto que ninguém usa: " + k));
  }
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
