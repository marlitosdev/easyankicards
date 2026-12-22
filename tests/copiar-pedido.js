/* =====================================================================
 * O BOTÃO ÚNICO DE "COPIAR O PEDIDO" (19.312.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  C1. O rótulo é sempre "📋 Copiar o pedido", com o complemento da tela embaixo; o leitor de tela ouve os dois.
 *  C2. Copiou depois do toque: o botão fica verde e diz para colar na IA, ganha a setinha ▾, e o registro diz onde e
 *      quanto. Depois de 3 s volta ao rótulo.
 *  C3. Cópia que não veio de um botão de copiar não mexe em botão nenhum.
 *  C4. O navegador recusou: o botão fica laranja, o painel abre com o texto inteiro e o aviso, e o registro diz.
 *  C5. O painel: copiar de novo (copia e fecha), baixar em .txt (arquivo com nome de onde e quando, aviso e registro),
 *      fechar e Esc.
 *  C6. No HTML, todo botão de copiar usa data-cp (sem data-i18n por cima) e nenhuma cor antiga; nenhuma tela escreve
 *      mais o rótulo antigo à mão.
 *  C7. Tela real: o pedido do colar do edital usa o botão único, com o complemento do modo.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const { api, janela } = rodar();
  const doc = janela.document;
  const log = () => JSON.stringify(api.registroAtual().slice(-6));

  /* ---- C1 ---- */
  const caixa = doc.createElement("div");
  doc.body.append(caixa);
  const bt = doc.createElement("button");
  bt.id = "btnTesteCp";
  caixa.append(bt);
  /* um vizinho depois do botão: a setinha tem de nascer ENTRE os dois, colada no botão */
  const viz = doc.createElement("span");
  caixa.append(viz);
  api.cpVestir(bt, "do lote 2");
  ok(/📋 Copiar o pedido/.test(bt.textContent) && /do lote 2/.test(bt.textContent) && bt.getAttribute("data-cp-comp") === "do lote 2"
    && bt.getAttribute("aria-label") === "📋 Copiar o pedido do lote 2", "C1 o rótulo único: " + bt.textContent + " / " + bt.getAttribute("aria-label"));
  api.cpVestir(bt, "");
  ok(bt.textContent === "📋 Copiar o pedido" && bt.children.length === 1, "C1a sem complemento sobrou texto: " + bt.textContent);
  api.cpVestir(bt, "de avaliação");

  /* ---- C2 ---- */
  const PED = "Você é um professor. Monte 10 cartões sobre crase.";
  bt.onclick = () => janela.navigator.clipboard.writeText(PED);
  /* o "volta ao rótulo em 3 s" fica preso até o teste soltar */
  api.segurarAdiados();
  api.cpAnotar({ target: bt });
  await bt.onclick();
  await espera(5);
  const rot = () => (bt.querySelector(".cp-rot") || {}).textContent;
  ok(janela.__area === PED, "C2 a cópia da tela não aconteceu");
  ok(bt.getAttribute("data-cp-estado") === "ok" && /Copiado: cole na sua IA/.test(rot()), "C2a o botão não ficou verde: " + bt.className + " · " + rot());
  let seta = doc.getElementById("btnTesteCp_cpMais");
  const cx = bt.parentNode;
  ok(seta && cx && / cp-cx/.test(" " + cx.className) && cx.children[0] === bt && cx.children[1] === seta && caixa.children.indexOf(cx) === 0 && caixa.children[1] === viz
    && caixa.children.indexOf(bt) < 0 && seta.getAttribute("aria-expanded") === "false", "C2b a setinha não nasceu colada ao botão, no lugar dele");
  ok(/PEDIDO IA/.test(log()) && /pedido copiado/.test(log()) && /btnTesteCp · 50 caracteres/.test(log()), "C2c o registro: " + log());
  ok(api.adiadosPresos() >= 1, "C2d a volta ao rótulo não foi adiada");
  api.soltarAdiados();
  ok(bt.getAttribute("data-cp-estado") !== "ok" && rot() === "📋 Copiar o pedido", "C2d não voltou ao rótulo depois de 3 s");
  api.cpVestir(bt, "de avaliação");
  ok(bt.getAttribute("data-cp-estado") !== "ok" && doc.getElementById("btnTesteCp_cpMais") === seta && cx.children.length === 2, "C2e vestir de novo duplicou a setinha");

  /* a tela que reescreve className ao redesenhar não tira o botão do acompanhamento */
  bt.className = "btn btn-cinza";
  api.segurarAdiados();
  janela.__area = "";
  api.cpAnotar({ target: bt.querySelector(".cp-rot") });
  await bt.onclick();
  await espera(5);
  ok(/Copiado: cole na sua IA/.test(rot()) && bt.getAttribute("data-cp-estado") === "ok", "C2f a classe reescrita pela tela tirou o botão do acompanhamento: " + rot());
  /* a tela tirou a setinha (redesenhou a caixinha por dentro): a próxima cópia põe outra na MESMA caixinha */
  cx.removeChild(seta);
  bt._cpSeta = null;
  api.cpAnotar({ target: bt });
  await bt.onclick();
  await espera(5);
  ok(bt.parentNode === cx && cx.children.length === 2 && cx.children[1].id === "btnTesteCp_cpMais" && caixa.children.indexOf(cx) === 0, "C2g caixinha dentro de caixinha, ou setinha perdida");
  seta = cx.children[1];
  api.soltarAdiados();
  api.segurarAdiados();

  /* ---- C3 ---- */
  const nLog = api.registroAtual().length;
  await janela.navigator.clipboard.writeText("outra coisa");
  ok(api.registroAtual().length === nLog && bt.getAttribute("data-cp-estado") !== "ok", "C3 cópia sem toque mexeu no botão");

  /* ---- C4 ---- */
  const cb = janela.navigator.clipboard, orig = cb.__cpOrig;
  cb.__cpOrig = async () => { throw new Error("negado"); };
  const PED2 = "Pedido longo de correção " + "x".repeat(300);
  bt.onclick = () => janela.navigator.clipboard.writeText(PED2).catch(() => {});
  api.segurarAdiados();
  api.cpAnotar({ target: bt });
  await bt.onclick();
  await espera(5);
  const pn = doc.getElementById("cpPainel");
  const ta = doc.getElementById("cpPainelTexto");
  ok(bt.getAttribute("data-cp-estado") === "falhou" && /Não deu para copiar/.test(rot()), "C4 o botão não avisou a recusa");
  ok(pn && ta && ta.value === PED2 && /Ctrl\+C/.test(pn.textContent) && /325 caracteres/.test(pn.textContent) && api.cpAbertoAtual(), "C4a o painel não abriu com o texto: " + (pn && pn.textContent.slice(0, 120)));
  ok(/cópia recusada pelo navegador/.test(log()), "C4b a recusa não foi registrada");
  cb.__cpOrig = orig;
  api.soltarAdiados();
  api.segurarAdiados();

  /* ---- C5 ---- */
  janela.__area = "";
  await api.cpCopiarDeNovo(bt);
  ok(janela.__area === PED2 && !api.cpAbertoAtual() && bt.getAttribute("data-cp-estado") === "ok", "C5 copiar de novo");
  api.soltarAdiados();
  seta.onclick({ stopPropagation() {} });
  ok(api.cpAbertoAtual() && seta.getAttribute("aria-expanded") === "true" && !/Ctrl\+C/.test(doc.getElementById("cpPainel").textContent), "C5a a setinha não abriu o painel (ou mostrou o aviso de recusa)");
  const blobs = [], urlEra = janela.URL.createObjectURL;
  janela.URL.createObjectURL = (b) => { blobs.push(b); return "blob:"; };
  const nome = api.cpBaixar(bt);
  janela.URL.createObjectURL = urlEra;
  ok(blobs.length === 1 && /^easyankicards-pedido-btnTesteCp-\d{4}-\d\d-\d\d\.txt$/.test(nome), "C5b baixar: " + nome + " · " + blobs.length);
  ok(/pedido baixado/.test(log()) && new RegExp(nome.replace(/\./g, "\\.")).test(log()), "C5c o download não foi registrado");
  doc.getElementById("btnCpFechar").onclick();
  ok(!api.cpAbertoAtual() && seta.getAttribute("aria-expanded") === "false", "C5d fechar");
  seta.onclick({ stopPropagation() {} });
  let parou = 0;
  api.cpTecla({ key: "Escape", preventDefault() { parou++; }, stopPropagation() { parou++; } });
  ok(!api.cpAbertoAtual() && parou === 2, "C5e Esc não fechou o painel, ou fechou também a janela em volta");
  let mexeu = 0;
  api.cpTecla({ key: "Escape", preventDefault() { mexeu++; }, stopPropagation() { mexeu++; } });
  ok(mexeu === 0, "C5f sem painel aberto, o Esc tem de seguir para a janela");

  /* ---- C6 ---- */
  const html = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
  const comCp = [...html.matchAll(/<button\b[^>]*\bdata-cp="[^"]*"[^>]*>/g)].map((m) => m[0]);
  ok(comCp.length >= 22, "C6 poucos botões com data-cp: " + comCp.length);
  ok(comCp.every((b) => !/data-i18n="/.test(b) && !/btn-roxo|btn-verde|btn-min-ok|btn-cinza/.test(b)), "C6a botão de copiar com rótulo do idioma por cima, ou cor antiga: " + comCp.filter((b) => /data-i18n="|btn-roxo|btn-verde|btn-min-ok|btn-cinza/.test(b)).join(" | "));
  ok(/<script src="copiar-pedido.js"><\/script>/.test(html), "C6b o módulo não carrega na página");
  const js = fs.readdirSync(path.join(__dirname, "..", "docs")).filter((f) => /\.js$/.test(f) && f !== "i18n.js")
    .map((f) => fs.readFileSync(path.join(__dirname, "..", "docs", f), "utf8")).join("\n");
  const velhos = ["pia_bt_continua", "ce_b_prompt", "ds_f_copiar", "lei_dup_ia_copiar", "qm_copiar", "nd_copiar", "ep_ia_copiar", "ed_colar_pedir_cor"]
    .filter((k) => js.indexOf('"' + k + '"') >= 0);
  ok(!velhos.length, "C6c rótulo antigo ainda escrito à mão: " + velhos.join(", "));
  /* o leitor dos textos do HTML veste quem tem data-cp */
  const est = doc.createElement("div");
  const b2 = doc.createElement("button");
  b2.setAttribute("data-cp", "cp_c_falta");
  est.append(b2);
  ok(api.cpVestirTodos(est) === 1 && /Copiar o pedido/.test(b2.textContent) && /do que falta/.test(b2.textContent), "C6d data-cp não vestiu: " + b2.textContent);

  /* ---- C7: telas reais ---- */
  api.matIniciar(); api.edIniciar();
  api.edColarPedidoRotulo();
  const bEd = doc.getElementById("btnEdColarPedido");
  ok(bEd && /📋 Copiar o pedido/.test(bEd.textContent) && /plano/.test(bEd.textContent), "C7 o pedido do edital não usa o botão único: " + (bEd && bEd.textContent));
  return falhas;
}

module.exports = { testes };
