/* (19.98.0) A BIBLIOTECA DE LEIS MAIS FÁCIL
 *
 *   BT1  tela cheia (lembrada) e uma rolagem só (a da lista); o ✖ é o único fechar
 *   BT2  uma fileira de filtros: as pastas e "🔗 sem tópico" no fim (saíram "Todas / Do concurso atual / Sem vínculo")
 *   BT3  cada lei em uma linha: "Abrir", o 📁 e o "⋯" — mapa, ligar a tópico e apagar estão no "⋯"
 *   BT4  a frase de como funciona fala de tópico, pasta 📋 do edital e pastas 📁
 */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = []; let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const todos = (el, acc) => { acc = acc || []; Array.from((el && el.children) || []).forEach((f) => { acc.push(f); todos(f, acc); }); return acc; };
  const html = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
  const dlgHtml = html.slice(html.indexOf('<dialog id="dlgLeiBib"'), html.indexOf("</dialog>", html.indexOf('<dialog id="dlgLeiBib"')));

  const { api } = rodar();
  api.matIniciar(); api.edIniciar(); api.leiIniciar && api.leiIniciar();
  const ch = api.matChave("D", "T");
  api.leiGuardar({ id: "la", nome: "Lei A", texto: "Art. 1º Um.\nArt. 2º Dois.", topicos: [ch] });
  api.leiGuardar({ id: "lb", nome: "Lei B", texto: "Art. 1º Um.", topicos: [] });
  api.loja.removeItem("eac_lb_cheia");
  api.leiBibAbrir();

  ok(/id="btnLeiBibCheia"/.test(dlgHtml) && /id="btnLeiBibX"/.test(dlgHtml) && !/id="btnLeiBibFechar"/.test(dlgHtml)
    && /dialog\.lb-dlg\[open\] #leiBibLista\{flex:1 1 auto;min-height:0;max-height:none;overflow:auto\}/.test(html) && /dialog\.lb-dlg\.lb-cheia\[open\]\{width:100vw/.test(html),
    "BT1 tela cheia, um só fechar (✖) e a lista é a única rolagem");
  api.$("btnLeiBibCheia").onclick();
  ok(api.$("dlgLeiBib").classList.contains("lb-cheia") && api.loja.getItem("eac_lb_cheia") === "1" && api.$("btnLeiBibCheia").textContent === api.t("dom_cheia_sair"), "BT1b o botão liga a tela cheia e a escolha fica lembrada");
  api.$("btnLeiBibCheia").onclick();

  ok(!/id="btnLeiBibTodas"|id="btnLeiBibConcurso"/.test(html), "BT2 saíram 'Todas' e 'Do concurso atual' (as pastas fazem isso)");
  const sem = api.$("btnLeiBibSem");
  ok(sem && /sem tópico · 1/.test(sem.textContent) && todos(api.$("leiBibPastas")).includes(sem), "BT2b '🔗 sem tópico · 1' está na fileira das pastas: " + (sem && sem.textContent));
  sem.onclick();
  const nomes = () => todos(api.$("leiBibLista")).filter((x) => /(^| )lei-bib-tit( |$)/.test(x.className || "")).map((x) => x.childNodes ? x.textContent : "").join("|");
  ok(/^Lei B/.test(nomes()) && !/Lei A/.test(nomes()), "BT2c o filtro mostra só a lei sem tópico: " + nomes());
  api.$("btnLeiBibSem").onclick();

  const linha = api.$("leiBib_la");
  const bts = todos(linha).filter((x) => x.tag === "button" && !todos(todos(linha).find((y) => /lei-bib-usos/.test(y.className || "")) || null).includes(x));
  const rot = bts.map((b) => b.textContent);
  ok(/lb-linha/.test(linha.className) && rot[0] === api.t("lei_bib_abrir") && rot.indexOf("⋯") >= 0 && !rot.some((x) => /apagar|ligar|mapa/i.test(x)),
    "BT3 a linha tem Abrir, 📁 e ⋯ (sem mapa/ligar/apagar soltos): " + rot.join(" | "));
  api.$("btnLeiBibMais_la").onclick({ stopPropagation() {} });
  const itens = todos(linha).filter((x) => /(^| )ed-menu-item( |$)/.test(x.className || ""));
  ok(itens.map((x) => x.id).join(",") === "btnLeiBibMapa_la,btnLeiBibLigar_la,btnLeiBibApagar_la" && /ed-menu-perigo/.test(itens[2].className), "BT3b o ⋯ traz mapa, ligar e apagar (em vermelho)");
  api.edMenuFechar();

  ok(/pasta 📋/.test(api.t("lei_bib_ajuda")) && /📁/.test(api.t("lei_bib_ajuda")) && /tópico/.test(api.t("lei_bib_ajuda")), "BT4 a frase explica tópico, pasta do edital e pastas suas");
  /* (19.292.0) BT5 OS FILTROS NUMA LINHA: recolhidos de início, a linha diz o que está escolhido (sem as contagens),
   * abrir/recolher é lembrado */
  {
    const caixa = api.$("leiBibFiltrosBox"), sum = api.$("leiBibFiltrosSum");
    ok(/<details class="lb-filtros-box" id="leiBibFiltrosBox">\s*<summary class="lb-filtros-sum" id="leiBibFiltrosSum"><\/summary>\s*<div class="lb-filtros" id="leiBibFiltros">/.test(dlgHtml)
      && /\.lb-filtros-box\[open\] \.lb-filtros-mudar,\.lb-filtros-box:not\(\[open\]\) \.lb-filtros-fechar\{display:none\}/.test(html),
      "BT5 os filtros moram numa caixa que abre (details), com 'mudar ▾' / 'recolher ▴'");
    api.leiBibLimparFiltros && api.leiBibLimparFiltros();
    api.leiBibPintar();
    ok(!caixa.open && /^Filtros:/.test(sum.textContent) && /Todas/.test(sum.textContent) && !/·\s*\d/.test(sum.textContent.replace(/mudar.*$/, "")) && /mudar ▾/.test(sum.textContent)
      && !/lb-filtros-ativo/.test(sum.className), "BT5b recolhidos de início; a linha mostra o escolhido sem contagem: " + sum.textContent);
    api.$("btnLeiBibE_nao").onclick();
    ok(/Não começadas/.test(api.$("leiBibFiltrosSum").textContent) && /lb-filtros-ativo/.test(api.$("leiBibFiltrosSum").className),
      "BT5c escolher um filtro: a linha mostra e destaca: " + api.$("leiBibFiltrosSum").textContent);
    caixa.open = true; caixa.ontoggle();
    ok(api.loja.getItem("eac_lb_filtros_abertos") === "1" && /filtros abertos/.test(api.loja.getItem("eac_registro") || ""), "BT5d abrir fica lembrado e no registro");
    api.leiBibLimparFiltros && api.leiBibLimparFiltros();
    const r2 = rodar({ lojaInicial: { eac_lb_filtros_abertos: "1" } }).api;
    r2.matIniciar(); r2.edIniciar(); r2.leiIniciar && r2.leiIniciar();
    r2.leiGuardar({ id: "lx", nome: "Lei X", texto: "Art. 1º Um.", topicos: [] });
    r2.leiBibAbrir();
    ok(r2.$("leiBibFiltrosBox").open === true, "BT5e na próxima abertura do app, os filtros voltam abertos");
    r2.$("dlgLeiBib").close();
  }
  /* (19.292.0) BT6 UMA ROLAGEM SÓ abaixo dos filtros: o resumo e a faixa das pendências sobem com a lista; a posição volta
   * quando a pessoa volta da lei seca; outra pasta começa do topo */
  {
    const ini = dlgHtml.indexOf('<div id="leiBibRolagem" class="lb-rolagem">');
    const dentro = dlgHtml.slice(ini);
    ok(ini > dlgHtml.indexOf('id="leiBibFiltrosBox"') && ["leiBibResumo", "ledTopo", "leiBibLista", "ledCorpo"].every((id) => dentro.indexOf('id="' + id + '"') > 0)
      && /dialog\.lb-dlg\[open\]>\.lb-rolagem\{flex:1 1 auto;min-height:0;overflow:auto/.test(html)
      && /dialog\.lb-dlg\[open\] \.lb-rolagem #leiBibLista,dialog\.lb-dlg\[open\] \.lb-rolagem #ledCorpo\{flex:none;min-height:auto;max-height:none;overflow:visible/.test(html),
      "BT6 abaixo dos filtros, uma caixa só rola: resumo, topo do edital, lista e corpo");
    api.leiBibAbrir();
    api.$("leiBibRolagem").scrollTop = 140;
    const st = api.leiBibEstadoAgora();
    api.$("dlgLeiBib").close();
    api.$("leiBibRolagem").scrollTop = 0;
    api.leiBibReabrir(st);
    ok(st.rolCaixa === 140 && api.$("leiBibRolagem").scrollTop === 140, "BT6b voltar da lei seca: a rolagem volta onde estava (" + st.rolCaixa + ")");
    /* como no navegador: esvaziar a lista encolhe a caixa e a rolagem vai a zero */
    const lst = api.$("leiBibLista");
    /* o DOM de teste põe o innerHTML no próprio elemento (espionável) */
    const dsc = Object.getOwnPropertyDescriptor(lst, "innerHTML");
    if (dsc && dsc.set) Object.defineProperty(lst, "innerHTML", { configurable: true, get() { return dsc.get.call(this); }, set(v) { api.$("leiBibRolagem").scrollTop = 0; dsc.set.call(this, v); } });
    api.$("btnLeiBibE_nao").onclick();
    ok(!!(dsc && dsc.set) && api.$("leiBibRolagem").scrollTop === 140, "BT6c mudar um filtro não joga para o topo (" + api.$("leiBibRolagem").scrollTop + ")");
    if (dsc && dsc.set) Object.defineProperty(lst, "innerHTML", dsc);
    api.leiBibEscolherPasta("");
    ok(api.$("leiBibRolagem").scrollTop === 0, "BT6d trocar de pasta começa do topo");
    api.leiBibLimparFiltros && api.leiBibLimparFiltros();
  }
  api.$("dlgLeiBib").close();
  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
