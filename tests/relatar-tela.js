/* =====================================================================
 * REPORTAR ESTA TELA (19.317.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  R1. O texto da pessoa sai como "[texto de N letras]"; o do app e os números saem inteiros, também dentro de um modelo.
 *  R2. Chave de IA, e-mail, CPF e telefone saem mascarados sempre, até com os textos incluídos e no comentário.
 *  R3. À vista, cortado pela borda e fora da vista são coisas diferentes; menu fechado e parte dobrada aparecem à parte.
 *  R4. Checagens: botão principal fora da vista, dois principais, texto cortado, alvo pequeno e pouco contraste.
 *  R5. "Para conferir": as contas batem com a fila, e a proposta aberta diz a aba e o que a barra vai fazer.
 *  R6. A janela abre com as marcas e o comentário limpos, a prévia acompanha, e copiar leva exatamente a prévia.
 *  R7. Alt+R abre; com Ctrl, Shift ou com a janela já aberta, não.
 *  R8. Melhorias: guarda, compara com o anterior da mesma tela, resolve, reabre, apaga; cheia só de abertas, avisa.
 *  R9. A janela fechada é medida sem ficar aberta e sem perder o estilo que tinha.
 *  R10. A lista entra no backup, e a tela, o menu e o script estão no index.html e no sw.js.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");
const src = (a) => fs.readFileSync(path.join(__dirname, "..", "docs", a), "utf8");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const copiado = [];
  const r = rodar({});
  const { api, janela } = r, doc = janela.document, el = (id) => doc.getElementById(id);
  const fila = { lista: [], ler: async () => JSON.parse(JSON.stringify(fila.lista)), gravar: async (l) => { fila.lista = JSON.parse(JSON.stringify(l)); } };
  api.bkAntesLojaDefinir({ c: [], ler: async () => [], gravar: async () => {} });
  janela.navigator.clipboard = { writeText: async (x) => { copiado.push(x); } };
  janela.innerWidth = 1000; janela.innerHeight = 800;
  const estilos = new Map();
  janela.getComputedStyle = (e) => Object.assign({ getPropertyValue: () => "" }, estilos.get(e) || {});
  const no = (tag, cls, txt, rect, st) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; e._rect = rect || { top: 10, left: 10, width: 200, height: 40 }; if (st) estilos.set(e, st); return e; };
  const janelaCom = (...f) => { const d = no("dialog", "", "", { top: 0, left: 0, width: 1000, height: 800 }); d.id = "dlgProva"; d.open = true; d.append(...f); return d; };

  /* ---- R1 ---- */
  ok(api.relSoDoApp("Fechar") === "Fechar", "R1a escondeu um texto do app: " + api.relSoDoApp("Fechar"));
  ok(api.relSoDoApp("A capital do Amapá") === "[texto de 18 letras]", "R1b não escondeu o texto da pessoa: " + api.relSoDoApp("A capital do Amapá"));
  ok(api.relSoDoApp("12 de 30") === "[texto de 8 letras]" || /12/.test(api.relSoDoApp("12 de 30")), "R1c número");
  ok(api.relSoDoApp("⚠ 45%") === "⚠ 45%", "R1d escondeu o que não tem letra");
  ok(api.relSoDoApp("🃏 Cartões repetidos 3") === "🃏 Cartões repetidos 3" && api.relSoDoApp("Aula do Zé 3") === "[texto de 12 letras]", "R1f a etiqueta com a conta: " + api.relSoDoApp("🃏 Cartões repetidos 3"));
  ok(["de 5h43", "45min", "v19.317.0", "8h"].every((x) => api.relSoDoApp(x) === x) && api.relSoDoApp("Aula 5h") === "[texto de 7 letras]", "R1g os tempos: " + api.relSoDoApp("de 5h43") + " / " + api.relSoDoApp("Aula 5h"));
  const lig = api.relSoDoApp("Ligar Segredo da Maria a 3 tópicos");
  ok(lig === "Ligar [texto de 16 letras] a 3 tópicos", "R1e o modelo com o dado da pessoa: " + lig);

  /* ---- R2 ---- */
  const m = api.relMascarar("fulano@exemplo.com 123.456.789-09 12345678909 (96) 99999-1234 AIzaSyA1234567890abcdef Lei 14.133/2021");
  ok(!/exemplo|456|12345678909|99999|567890abc/.test(m) && /Lei 14\.133\/2021/.test(m), "R2 a máscara: " + m);

  /* ---- R3 e R4 ---- */
  const claro = { color: "rgb(200, 200, 200)", backgroundColor: "rgb(255, 255, 255)", fontSize: "13px" };
  const cortado = no("p", "", "Texto da pessoa que não cabe", null, { overflowX: "hidden" });
  cortado.scrollWidth = 400; cortado.clientWidth = 200;
  const menu = no("div", "", ""); menu.setAttribute("role", "menu"); menu.hidden = true; menu.append(no("button", "", "Fechar"));
  const det = no("details", "", ""); det.open = false; det.append(no("summary", "", "Fechar"), no("p", "", "dentro"));
  const d1 = janelaCom(no("h3", "", "Fechar"), no("button", "btn btn-azul", "Copiar", { top: 1200, left: 10, width: 100, height: 40 }), no("p", "", "meio", { top: 780, left: 0, width: 100, height: 100 }),
    no("button", "btn-min", "✖", { top: 0, left: 0, width: 12, height: 12 }), no("p", "", "apagado", null, claro), cortado, menu, det);
  const r1 = api.relRetrato(d1), t1 = api.relMontar(r1, {});
  const secao = (t, a, b) => t.slice(t.indexOf(a), b ? t.indexOf(b) : undefined);
  ok(r1.linhas.filter((l) => l.v === "nao").length === 1 && /\[botão principal\] Copiar/.test(secao(t1, "FORA DA VISTA", "FECHADO")), "R3a o que está fora da vista: " + secao(t1, "FORA DA VISTA", "FECHADO"));
  ok(r1.linhas.some((l) => l.v === "parte" && l.p[0] === "meio") && /cortado pela borda/.test(t1), "R3b o cortado pela borda");
  const esc = no("span", "", "Fechar"), bdup = no("button"); estilos.set(esc, { display: "none" }); bdup.append(no("span", "", "Copiar"), esc);
  const vazio = no("div"); vazio.setAttribute("role", "menu"); vazio.hidden = true;
  const rd = api.relRetrato(janelaCom(bdup, vazio));
  ok(rd.linhas[0].p.join() === "Copiar" && !rd.dobras.length, "R3f o rótulo invisível ou o menu vazio saiu: " + JSON.stringify(rd));
  const cxm = no("input"); cxm.type = "checkbox"; cxm.checked = true; cxm.setAttribute("type", "checkbox"); const lab = no("label"); lab.append(cxm, no("span", "", "Fechar"));
  const rl = api.relRetrato(janelaCom(lab));
  ok(rl.linhas.length === 1 && rl.linhas[0].c === "marca" && rl.linhas[0].est[0] === "marcada", "R3e a caixa e o rótulo saíram duas vezes: " + JSON.stringify(rl.linhas));
  ok(/FECHADO[\s\S]*menu: Fechar/.test(t1) && r1.dobras.length === 2 && !secao(t1, "O QUE ESTÁ À VISTA", "FORA DA VISTA").includes("dentro"), "R3c o menu e a dobra: " + JSON.stringify(r1.dobras));
  const ck = secao(t1, "4. CHECAGENS", "O QUE ESTÁ");
  ok(/botão principal está fora da vista: “Copiar”/.test(ck), "R4a o principal fora da vista: " + ck);
  ok(/1 texto cortado/.test(ck) && !/Texto da pessoa/.test(t1), "R4b o texto cortado: " + ck);
  ok(/1 alvo menor que 24 px/.test(ck) && /12×12/.test(ck), "R4c o alvo pequeno: " + ck);
  ok(/1 com pouco contraste/.test(ck), "R4d o contraste: " + ck);
  const t2 = api.relMontar(api.relRetrato(janelaCom(no("button", "btn btn-azul", "Copiar"), no("button", "btn btn-verde", "Fechar"))), {});
  ok(/2 botões principais à vista/.test(t2) && !/fora da vista:/.test(t2), "R4e dois principais: " + secao(t2, "4. CHECAGENS", "O QUE ESTÁ"));
  ok(Math.round(api.relContraste([0, 0, 0, 1], [255, 255, 255, 1])) === 21 && api.relCor("color(srgb 1 0 0 / 0.5)").join() === "255,0,0,0.5" && api.relCor("oklch(1 0 0)") === null, "R4f a conta do contraste");
  const t3 = api.relMontar(api.relRetrato(janelaCom(no("p", "", "Minha frase"), no("p", "", "eu@casa.com"))), { textos: true, comentario: "fale com eu@casa.com", chips: ["achar"] });
  ok(/Minha frase/.test(t3) && !/casa\.com/.test(t3) && /incluídos a pedido/.test(t3) && /Difícil de achar/.test(t3), "R2b com os textos incluídos: " + t3.slice(0, 500));
  const muito = janelaCom(...Array.from({ length: 400 }, (_, i) => no("p", "", "Frase minha número " + i + " " + "x".repeat(200))));
  const t4 = api.relMontar(api.relRetrato(muito), { textos: true });
  ok(t4.length <= api.REL_TXT_MAX + 60 && /PEDIDO À IA/.test(t4), "R3d o relatório sem limite ou sem o pedido: " + t4.length);

  /* ---- R5 ---- */
  const item = (k, av) => ({ k, avisos: av ? [{ c: "resposta" }] : [], marcado: !av, antes: "antes", depois: "depois", forma: "texto" });
  const rep = (k, av) => Object.assign(item(k, av), { forma: "repetido", lista: [{ onde: "A › B", bloco: "Frente " + k + "? :: Verso" }, { onde: "A › C", bloco: "Frente " + k + "? :: Outro" }] });
  fila.lista = [
    { id: "p1", tipo: "repetido", comando: "teste.juntar", estado: "pendente", titulo: "Meu título secreto", onde: "Português", q: "2026-12-01T10:00:00Z", itens: Array.from({ length: 12 }, (_, i) => rep("k" + i, i > 5)) },
    { id: "p2", tipo: "lei", comando: "leis.ligar", estado: "pendente", titulo: "Ligar", onde: "x", q: "2026-12-01T10:00:00Z", itens: [item("a"), item("b")] },
    { id: "p3", tipo: "lei", comando: "leis.ligar", estado: "pendente", adiada: true, titulo: "Depois", onde: "x", q: "2026-12-01T10:00:00Z", itens: [item("a")] },
  ];
  api.eacComando("teste.juntar", { titulo: "Teste", altera: true, tipo: "repetido", simular: () => ({}), conferir: () => "", aplicar: () => ({}), desfazer: () => ({ ok: true }) });
  api.estLojaDefinir(fila);
  await api.estCarregar();
  await api.estAbrir();
  const f5 = secao(api.relMontar(api.relRetrato(el("dlgEsteira")), {}), "3. OS NÚMEROS", "O QUE ESTÁ");
  ok(/ainda não aberta, o botão é “Conferir”/.test(f5) && /o botão do rodapé aceita 1 decisão sem alerta, com 2 itens/.test(f5), "R5d a lista fechada: " + f5);
  el("btnEstConf_p1").onclick();
  const r5 = api.relRetrato(el("dlgEsteira")), t5 = api.relMontar(r5, {}), n5 = secao(t5, "3. OS NÚMEROS", "O QUE ESTÁ");
  ok(/2 decisões = 1 de “cartões repetidos” \+ 1 de “leis ligadas aos tópicos”/.test(n5), "R5a as decisões: " + n5);
  ok(/14 itens = 12 \+ 2/.test(n5) && /1 deixadas para depois/.test(n5), "R5b os itens: " + n5);
  ok(/12 itens, 6 marcados para entrar, 6 com alerta \(as respostas são diferentes[^)]*: 6\)/.test(n5), "R5c a proposta grande: " + n5);
  ok(/decisão 1 aberta na aba “Com alerta”: 4 de 6 itens à mostra; a barra de baixo diz 6 para entrar, 0 recusados, 6 para depois/.test(n5), "R5d a proposta aberta: " + n5);
  ok(!/o botão do rodapé aceita/.test(n5), "R5d com a barra aberta não há aceitar de uma vez: " + n5);
  ok(!/Meu título secreto/.test(t5) && /Tela: Para conferir \(dlgEsteira\)/.test(t5), "R5e o nome da tela ou texto vazado: " + t5.slice(0, 200));

  /* ---- R6 e R7 ---- */
  api.relIniciar();
  el("relComentario").value = "velho";
  const tecla = (o) => { let p = 0; const x = api.relTecla(Object.assign({ key: "r", code: "KeyR", altKey: true, preventDefault: () => { p++; } }, o)); return { x, p }; };
  ok(!tecla({ ctrlKey: true }).x && !tecla({ shiftKey: true }).x && !tecla({ altKey: false }).x && !el("dlgRelatar").open, "R7a abriu com a combinação errada");
  const tk = tecla({});
  ok(tk.x === true && tk.p === 1 && el("dlgRelatar").open === true, "R7b Alt+R não abriu");
  ok(tecla({}).x === false, "R7c abriu duas vezes");
  ok(el("relComentario").value === "" && /Para conferir, versão 19\./.test(el("relQual").textContent) && el("relPre").textContent === api.relTextoVer(), "R6a a janela ao abrir: " + el("relQual").textContent);
  el("relChip_entendi").onclick();
  el("relComentario").value = "o botão some"; el("relComentario").oninput();
  ok(/O que atrapalhou: Não entendi/.test(el("relPre").textContent) && /Comentário: o botão some/.test(el("relPre").textContent), "R6b a prévia não acompanhou");
  ok(el("relChip_entendi").getAttribute("aria-pressed") === "true", "R6c a marca não ficou ligada");
  await el("btnRelCopiar").onclick();
  ok(copiado.length === 1 && copiado[0] === el("relPre").textContent, "R6d copiou outra coisa");

  /* ---- R8 ---- */
  ok(!/EM COMPARAÇÃO/.test(api.relTextoVer()), "R8a comparou com nada");
  el("btnRelGuardar").onclick();
  const L = api.relLista();
  ok(L.length === 1 && L[0].tela === "dlgEsteira" && L[0].comentario === "o botão some" && L[0].chips.join() === "entendi" && L[0].estado === "aberta" && L[0].rel === copiado[0], "R8b não guardou: " + JSON.stringify(L).slice(0, 200));
  ok(/EM COMPARAÇÃO COM O ÚLTIMO RELATÓRIO GUARDADO \(versão 19\./.test(api.relMontar(api.relRetrato(el("dlgEsteira")), {})), "R8c não comparou com o anterior");
  api.relPintarDiag();
  ok(/Melhorias \(abertas: 1, resolvidas: 0\)/.test(el("relDiagTit").textContent) && /Para conferir/.test(el("relDiagLista").textContent) && /Reportar “Para conferir”/.test(el("relDiagBts").textContent), "R8d a lista no Diagnóstico: " + el("relDiagTit").textContent + " | " + el("relDiagBts").textContent);
  api.relMudar(L[0].id);
  ok(api.relLista()[0].estado === "resolvida" && /^19\./.test(api.relLista()[0].rv) && /resolvida na 19\./.test(el("relDiagLista").textContent), "R8e não resolveu");
  api.relMudar(L[0].id);
  ok(api.relLista()[0].estado === "aberta" && !api.relLista()[0].rv, "R8f não reabriu");
  const cheia = Array.from({ length: api.REL_MAX }, (_, i) => Object.assign({}, L[0], { id: "x" + i, q: "2026-01-" + String(i % 28 + 1).padStart(2, "0"), estado: "aberta" }));
  api.relGravar(cheia);
  ok(api.relGuardar() === "" && api.relLista().length === api.REL_MAX, "R8g a lista cheia de abertas aceitou mais uma ou perdeu alguma");
  cheia[7].estado = "resolvida"; api.relGravar(cheia);
  ok(api.relGuardar() !== "" && api.relLista().length === api.REL_MAX && !api.relLista().some((x) => x.id === "x7"), "R8h não abriu espaço com a resolvida");
  api.relGravar([L[0]]);
  janela.uiConfirm = null;
  const pa = api.relApagar(L[0].id);
  el("uiModalOk").onclick && el("uiModalOk").onclick();
  await pa;
  ok(api.relLista().length === 0 && /Nada guardado ainda/.test(el("relDiagLista").textContent), "R8i não apagou: " + api.relLista().length);

  /* ---- R9 ---- */
  const f = el("dlgAgentes"); f.open = false; f.setAttribute("style", "color:red");
  f.append(no("p", "", "Fechar"));
  const r9 = api.relRetratoFechada("dlgAgentes");
  ok(r9 && r9.fechada && r9.linhas.length && !f.open && !f.hasAttribute("open") && f.getAttribute("style") === "color:red", "R9 a janela fechada: " + (r9 && r9.linhas.length) + " " + f.open + " " + f.getAttribute("style"));

  /* ---- R10 ---- */
  const h = src("index.html");
  janela.localStorage.setItem("eac_melhorias", "[]");
  ok(JSON.stringify(api.montarBackup()).includes("eac_melhorias"), "R10a a lista fora do backup");
  ok(/id="btnEstRelatar"/.test(h) && /id="dlgRelatar"/.test(h) && /id="relDiagLista"/.test(h) && /<script src="relatar-tela\.js">/.test(h) && /relIniciar\(\)/.test(h) && /"relatar-tela\.js"/.test(src("sw.js")), "R10b falta uma ligação na tela");
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
