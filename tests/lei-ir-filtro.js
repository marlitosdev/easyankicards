/* =====================================================================
 * IR AO ARTIGO COM O FILTRO LIGADO; O RELATÓRIO DE UM PONTO SÓ (19.238.0)
 *
 * Na LC 214, "ir ao art. 544, onde você parou" não fazia nada: o filtro "★ importantes" estava ligado e o art. 544 (que
 * não é importante) ficava escondido (display:none) — o salto rolava até um elemento invisível, sem aviso. E o
 * "📋 relatório" do mapa só copiava a lei inteira (25 pontos, 75 ajustes, a árvore, o registro) para relatar um erro.
 *
 * O QUE PRECISA SER VERDADE:
 *  F1. com o filtro ligado, ir a um artigo que ele esconde volta para a lei inteira (e avisa);
 *  F2. ir a um artigo que o filtro mostra não mexe no filtro;
 *  F3. o "ir ao art. N" do "onde parei" chega ao artigo escondido pelo filtro;
 *  R1. o relatório de um ponto: a lei, o ponto, o trecho com a linha marcada — e nada da árvore, dos outros pontos
 *      nem do registro;
 *  R2. cada ponto do mapa tem o "📋 relatório" que copia só ele.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const arts = (k) => Array.from({ length: k }, (_, i) => "Art. " + (i + 1) + (i < 9 ? "º" : ".") + " Texto do artigo " + (i + 1) + " sobre processo.").join(NL);
  const DISC = "Direito Administrativo", TOP = "Atos administrativos (Lei 9.784/1999)";
  const montar = (texto) => {
    const r = rodar();
    const { api } = r;
    api.matIniciar(); api.edIniciar(); api.leiIniciar(); api.ledIniciar && api.ledIniciar();
    const e = api.edCriar("TJ PB", ["# TJ PB | prova: 2027-06-01 | horas: 20", "@ " + DISC + " :: 4", "+ " + TOP + " :: 5"].join(NL));
    const l = api.leiGuardar({ id: "lei_9784", nome: "Lei 9.784/1999", texto: texto || arts(30), topicos: [] });
    const ch = api.matChave(DISC, TOP);
    api.matGravar(ch, "Resumo.", { disciplina: DISC, topico: TOP, concurso: "TJ" });
    api.leiLigar(l.id, ch);
    return Object.assign(r, { e, l });
  };

  /* F1–F3 */
  {
    const { api, e, l } = montar();
    api.liMarcar(l.id, e.id, "2", true, "voce");
    api.leiAbrir(DISC, TOP, l.id);
    api.leiVerDefinir("imp");
    ok(api.leiVerAtual() === "imp" && /lei-ver-imp/.test(api.$("leiLeitura").className), "F-pre o filtro dos importantes ligado");
    api.leiIrArtigo("2");
    ok(api.leiVerAtual() === "imp", "F2 ir a um artigo que o filtro mostra não mexe no filtro");
    api.leiIrArtigo("20");
    ok(api.leiVerAtual() === "" && !/lei-ver-imp/.test(api.$("leiLeitura").className), "F1 ir ao art. 20 (escondido pelo filtro) volta para a lei inteira: " + api.leiVerAtual());
    api.leiVerDefinir("imp");
    api.leiParar(l.id, "20", 19);
    api.leiPintar && api.leiPintar();
    const bt = api.$("leiLeitura") && api.$("leiOnde") ? Array.from(api.$("leiOnde").querySelectorAll("button")).find((b) => /lei-onde-marc/.test(b.className)) : null;
    if (bt) {
      bt.onclick();
      ok(api.leiVerAtual() === "", "F3 o 'ir ao art. 20' do onde parei chega ao artigo escondido pelo filtro");
    } else {
      api.leiIrArtigo("20", 19);
      ok(api.leiVerAtual() === "", "F3 ir ao art. 20 pela posição do marcador chega ao artigo escondido pelo filtro");
    }
  }

  /* L1–L3: o localizador na barra da leitura */
  {
    const { api, l } = montar();
    api.leiAbrir(DISC, TOP, l.id);
    const b = api.$("btnLeiLocBarra");
    ok(b && b.getAttribute("aria-pressed") === "true" && /✓/.test(b.textContent) && /btn-min-ok/.test(b.className) && /LIGADO/.test(b.title),
      "L1 o 📍 na barra da leitura, ligado (verde, ✓) por padrão: " + (b && b.textContent));
    b.onclick();
    ok(!api.leiLocLigado() && b.getAttribute("aria-pressed") === "false" && !/✓/.test(b.textContent) && !/btn-min-ok/.test(b.className) && /DESLIGADO/.test(b.title)
      && /desligado/.test(api.$("btnLeiLoc").textContent), "L2 um toque desliga — e o botão do 'Aa' acompanha: " + b.textContent);
    api.$("btnLeiLoc").onclick();
    ok(api.leiLocLigado() && /✓/.test(b.textContent), "L3 religar pelo 'Aa' acende o 📍 da barra");
    ok(/📍/.test(api.t("lei_loc_desligado")), "L3a o aviso de desligado aponta o 📍");
  }

  /* R1–R2 */
  {
    const texto = arts(12).split(NL).map((x, i) => i === 6 ? x + NL + "PROCESSO ADMINISTRATIVO FEDERAL" : x).join(NL);
    const { api, l } = montar(texto);
    const lei = api.leiDe(l.id);
    const dg = api.leiDiagnosticarLei(lei.texto, api.leiOpcDaLei(lei));
    const it = dg.itens.find((x) => x.tipo === "titulo_no_artigo") || dg.itens[0];
    ok(!!it, "R-pre o mapa acha um ponto a conferir: " + dg.itens.map((x) => x.tipo).join(","));
    if (it) {
      const rel = api.leiRelatorioPonto(lei, it);
      const lin = rel.split(NL);
      ok(/relatório de um ponto da lei/.test(lin[0]) && /^Lei: Lei 9\.784\/1999 \(lei_9784\)/.test(lin[1]) && /^Ponto: \[/.test(lin[2]),
        "R1 o cabeçalho: a versão, a lei e o ponto: " + lin.slice(0, 3).join(" | "));
      ok(lin.some((x) => new RegExp("^  >\\s*" + it.linha + "\\| ").test(x)), "R1a o trecho com a linha do ponto marcada");
      ok(!/árvore de divisões|Registro \(últimas|a conferir: \d+/.test(rel), "R1b nada da árvore, da lista dos pontos nem do registro");
      ok(rel.length < 4000, "R1c curto: " + rel.length + " caracteres");
      const el = api.leiMapaItemEl(lei, it);
      const b = Array.from(el.querySelectorAll("button")).find((x) => /relatório/.test(x.textContent));
      ok(b && /só deste ponto/.test(b.title), "R2 o ponto do mapa tem o '📋 relatório' deste ponto");
      if (b) { b.onclick(); ok(true, "R2a o botão copia sem erro"); }
    }
  }

  /* H1–H2: o relatório das últimas 24 horas */
  {
    const { api, janela } = montar();
    const agora = Date.now();
    const q = (h) => new Date(agora - h * 3600 * 1000).toISOString();
    janela.localStorage.setItem("eac_lei_log", JSON.stringify([
      { q: q(30), t: "lei", o: "linha de 30 horas atrás", d: "" },
      { q: q(23), t: "lei", o: "linha de 23 horas atrás", d: "detalhe" },
      { q: q(1), t: "erro", o: "linha de 1 hora atrás", d: "" }]));
    api.leiLogCarregar();
    const rel = api.leiRelatorio24h(new Date(agora));
    ok(/relatório das últimas 24 horas/.test(rel) && /Período: .+ a .+ \(horário local\)/.test(rel), "H1 o cabeçalho diz o período, no horário local");
    ok(/23 horas atrás — detalhe/.test(rel) && /1 hora atrás/.test(rel) && !/30 horas atrás/.test(rel) && /2 linha\(s\) · 1 com erro/.test(rel),
      "H1a só as linhas das últimas 24 horas (a de 30 h fica fora), com a conta dos erros: " + rel);
    ok(!/árvore de divisões|a conferir:/.test(rel), "H1b sem a tela nem a árvore");
    ok(api.$("btnLeiRel24Mapa") && api.$("btnLeiRel24Log") && typeof api.$("btnLeiRel24Mapa").onclick === "function", "H2 o botão das últimas 24 h no mapa e no registro");
  }

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
