/* =====================================================================
 * O QUE A REFERÊNCIA DIZ, AO LADO DELA (19.218.0)
 *
 * O RELATO: "a nota explicativa sobre a lei deveria poder ser visualizada antes de abrir a citação" — e, mais preciso:
 * "não se trata da existência da nota, mas de como ela é exibida para facilitar a vida de quem está lendo uma lei longa
 * e precisa ficar voltando para entender o que é aquela referência citada". "Nos termos do art. 195", "ressalvado o
 * inciso V", "art. 149-B, II, da CF": quem lê tem de voltar no texto (ou abrir a prévia) para lembrar do que se trata.
 *
 * O QUE PRECISA SER VERDADE:
 *  G1. o gancho de uma referência é a NOTA do artigo, se houver; sem nota, a primeira linha do trecho citado, limpa das
 *      remissões de redação ("(Incluído pela…)") e curta; o artigo inteiro dá o caput sem o "Art. N."; sem o artigo,
 *      nada (não se inventa);
 *  G2. no resumo, no cartão e na questão: sem nota, "≈ trecho" (em itálico, classe própria) ao lado do link; com nota,
 *      "📝 nota" como antes; tocar no "≈" abre a prévia já com a caixa da nota;
 *  G3. no leitor de lei seca: cada referência ganha a glosa ao lado (uma vez por alvo em cada artigo); a referência
 *      solta ("o inciso II") diz o inciso do próprio artigo; tocar na glosa abre a prévia;
 *  G4. as referências de dentro da prévia também ganham glosa;
 *  G5. o "Aa" do leitor liga e desliga (a mesma escolha do resumo), e desligado não há glosa nem gancho.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const achar = (raiz, f, acc) => { const out = acc || []; if (!raiz) return out; Array.from(raiz.children || []).forEach((x) => { if (f(x)) out.push(x); achar(x, f, out); }); return out; };
  const cls = (el, c) => (" " + String((el && el.className) || "") + " ").indexOf(" " + c + " ") >= 0;
  const CF = [
    "Art. 149-B. Os tributos previstos nos arts. 156-A e 195, II, observarão as mesmas regras em relação a:     (Incluído pela Emenda Constitucional nº 132, de 2023)",
    "I - fatos geradores, bases de cálculo, hipóteses de não incidência e sujeitos passivos;       (Incluído pela Emenda Constitucional nº 132, de 2023)",
    "II - imunidades;       (Incluído pela Emenda Constitucional nº 132, de 2023)",
    "Parágrafo único. Os tributos de que trata o caput observarão as imunidades previstas no inciso II e no art. 150, II, e também no art. 150, II.",
    "Art. 150. Sem prejuízo de outras garantias asseguradas ao contribuinte, é vedado à União, aos Estados, ao Distrito Federal e aos Municípios:",
    "I - exigir ou aumentar tributo sem lei que o estabeleça;",
    "II - instituir impostos sobre:",
    "a) patrimônio, renda ou serviços, uns dos outros;",
    "Art. 156-A. Lei complementar instituirá imposto sobre bens e serviços de competência compartilhada entre Estados, Distrito Federal e Municípios.     (Incluído pela Emenda Constitucional nº 132, de 2023)",
    "Art. 195. A seguridade social será financiada por toda a sociedade, de forma direta e indireta.",
    "I - do empregador, da empresa e da entidade a ela equiparada;",
    "II - sobre bens e serviços, nos termos de lei complementar.     (Incluído pela Emenda Constitucional nº 132, de 2023)",
  ].join("\n");
  const montar = () => {
    const { api } = rodar();
    api.matIniciar(); api.leiIniciar();
    api.loja.removeItem("eac_cit_notas");
    api.leiGuardar({ id: "cf88", nome: "Constituição Federal de 1988", apelido: "CF/88", especie: "Constituição", texto: CF });
    return api;
  };
  const gl = (x) => String((x && x.getAttribute && x.getAttribute("data-glosa")) || "");
  const sub = (num, o) => Object.assign({ num, incisos: [], paragrafos: [], alineas: [] }, o || {});

  /* G1: o gancho */
  {
    const api = montar();
    const cf = api.leiDe("cf88");
    const g1 = api.leiGancho(cf, sub("149-B", { incisos: ["II"] }));
    ok(g1 && g1.de === "lei" && g1.texto === "II – imunidades", "G1 sem nota, o inciso citado, limpo da remissão: " + JSON.stringify(g1));
    const g2 = api.leiGancho(cf, sub("156-A"));
    ok(g2 && /^Lei complementar instituirá imposto sobre bens e serviços/.test(g2.texto) && g2.texto.length <= 70 && /…$/.test(g2.texto) && !/Art\./.test(g2.texto),
      "G1a o artigo inteiro: o caput sem o 'Art. N.', cortado numa palavra: " + (g2 && g2.texto));
    const g3 = api.leiGancho(cf, sub("150", { incisos: ["II"], alineas: ["a"] }));
    ok(g3 && /^II – instituir impostos sobre · a\) patrimônio/.test(g3.texto), "G1b inciso e alínea citados, os dois: " + (g3 && g3.texto));
    ok(api.leiGancho(cf, sub("999")) === null && api.leiGancho(null, sub("150")) === null, "G1c sem o artigo (ou sem a lei), nada");
    api.leiNotaGuardar("cf88", "149-B", "IBS e CBS: mesmas regras de imunidade");
    const g4 = api.leiGancho(api.leiDe("cf88"), sub("149-B", { incisos: ["II"] }));
    ok(g4 && g4.de === "nota" && g4.texto === "IBS e CBS: mesmas regras de imunidade", "G1d com nota, a nota vale mais que o trecho");
    ok(api.leiGanchoLimpar("II - imunidades;  (Redação dada pela Emenda Constitucional nº 42, de 2003) ") === "II – imunidades", "G1e a limpeza tira a remissão de redação e o ';' do fim");
  }

  /* G2: no resumo (citLigarEm) */
  {
    const api = montar();
    const div = api.document.createElement("div");
    { const p = api.document.createElement("p"); p.textContent = "por disposição expressa do art. 149-B, II, da CF/88, e do art. 150, VI, da CF/88."; div.append(p); }
    api.citLigarEm(div, { disciplina: "Tributário", topico: "IBS", onde: "resumo" });
    const gs = achar(div, (x) => cls(x, "cit-gancho"));
    ok(gs.length === 2 && achar(div, (x) => cls(x, "cit-nota")).length === 0 && gl(gs[0]) === "≈ II – imunidades", "G2 sem nota, '≈ trecho' ao lado de cada link: " + gs.map(gl).join(" | "));
    ok(div.textContent === "por disposição expressa do art. 149-B, II, da CF/88, e do art. 150, VI, da CF/88.", "G2' o gancho não entra no texto do resumo (vem do CSS): " + div.textContent);
    gs[0].onclick({ stopPropagation() {} });
    ok(api.$("dlgLeiCitaPreview").open === true && api.$("leiCitaNotaBox").hidden === false && api.$("leiCitaNotaEd").hidden === false,
      "G2a tocar no '≈' abre a prévia já com a caixa da nota");
    api.$("dlgLeiCitaPreview").close();
    api.leiNotaGuardar("cf88", "149-B", "IBS e CBS: mesmas regras de imunidade");
    const div2 = api.document.createElement("div");
    { const p = api.document.createElement("p"); p.textContent = "por disposição expressa do art. 149-B, II, da CF/88."; div2.append(p); }
    api.citLigarEm(div2, { disciplina: "Tributário", topico: "IBS", onde: "cartao" });
    const n2 = achar(div2, (x) => cls(x, "cit-nota"));
    ok(n2.length === 1 && achar(div2, (x) => cls(x, "cit-gancho")).length === 0 && /^📝 IBS e CBS/.test(n2[0].textContent), "G2b com nota, '📝 nota' (no cartão também)");
    api.loja.setItem("eac_cit_notas", "0");
    const div3 = api.document.createElement("div");
    { const p = api.document.createElement("p"); p.textContent = "art. 150, VI, da CF/88"; div3.append(p); }
    api.citLigarEm(div3, { disciplina: "Tributário", topico: "IBS", onde: "resumo" });
    ok(achar(div3, (x) => cls(x, "cit-nota") || cls(x, "cit-gancho")).length === 0, "G5a com a nota ao lado desligada, nem nota nem gancho");
  }

  /* G3 + G4 + G5: o leitor e a prévia */
  {
    const api = montar();
    api.leiAbrirNoArtigo("", "", "cf88", "149-B");
    const leitura = api.$("leiLeitura");
    const glosas = achar(leitura, (x) => cls(x, "lei-glosa"));
    const txts = glosas.map(gl);
    ok(glosas.length && glosas.every((x) => !x.textContent), "G3' a glosa não entra no texto da lei (vem do CSS)");
    ok(txts.some((x) => /^≈ Lei complementar instituirá/.test(x)) && txts.some((x) => x === "≈ II – sobre bens e serviços, nos termos de lei complementar."),
      "G3 no leitor, 'arts. 156-A e 195, II' dizem o que são: " + txts.join(" | "));
    ok(txts.filter((x) => /^≈ II – instituir impostos sobre/.test(x)).length === 1, "G3a o art. 150, II citado duas vezes no mesmo artigo ganha uma glosa só: " + txts.join(" | "));
    ok(txts.some((x) => x === "≈ II – imunidades"), "G3b a referência solta ('o inciso II') diz o inciso do próprio artigo");
    const g = glosas.find((x) => /Lei complementar/.test(gl(x)));
    g.onclick({ stopPropagation() {} });
    ok(api.$("dlgLeiCitaPreview").open === true && /156-A/.test(api.$("leiCitaPreviewArtigo").textContent), "G3c tocar na glosa abre a prévia do artigo citado");
    api.$("dlgLeiCitaPreview").close();
    const c = api.leiCitacoesNoTexto("art. 149-B da CF/88")[0];
    api.leiCitacaoPreviewAbrir(c, "", { lei: api.leiDe("cf88") });
    const gp = achar(api.$("leiCitaPreviewTexto"), (x) => cls(x, "lei-glosa"));
    ok(gp.length >= 2, "G4 as referências de dentro da prévia também dizem o que são: " + gp.map(gl).join(" | "));
    api.$("dlgLeiCitaPreview").close();
    ok(api.$("btnLeiGlosas") && api.$("btnLeiGlosas").getAttribute("aria-pressed") === "true", "G5 o 'Aa' do leitor tem o botão, ligado por padrão");
    api.$("btnLeiGlosas").onclick();
    ok(api.loja.getItem("eac_cit_notas") === "0" && api.$("btnLeiGlosas").getAttribute("aria-pressed") === "false"
      && achar(api.$("leiLeitura"), (x) => cls(x, "lei-glosa")).length === 0, "G5b desligado, a leitura se redesenha sem glosas");
    api.$("btnLeiGlosas").onclick();
    ok(achar(api.$("leiLeitura"), (x) => cls(x, "lei-glosa")).length === glosas.length, "G5c religado, elas voltam");
  }

  {
    const html = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
    ok(/\.cit-gancho,\.lei-glosa\{/.test(html) && /\.cit-gancho::after,\.lei-glosa::after\{content:attr\(data-glosa\)\}/.test(html) && /id="btnLeiGlosas"/.test(html), "G6 as classes novas têm CSS e o botão mora no 'Aa' do leitor");
  }
  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
