/* =====================================================================
 * O HISTÓRICO DA FUGA E O AVISO DOS IMPORTANTES NO LEITOR (19.222.0)
 *
 * O RELATO: "as pegadinhas e dicas se repetem com elevada frequência na fuga rápida… dar oportunidade para outros
 * assuntos aparecerem. Ao exibir um conteúdo repetido deve haver aviso: conteúdo já estudado em xx/xx/xx (há x dias)".
 * E: "ao acessar uma lei seca no leitor, deve haver indicador visível de que não foram indicados os artigos mais
 * importantes daquela lei".
 *
 * O QUE PRECISA SER VERDADE:
 *  H1. o item MOSTRADO entra no histórico (primeira vez, última e quantas), uma vez por fuga;
 *  H2. o repetido diz que é: "🔁 Já estudado em dd/mm/aa (há N dias) · Nª vez"; o nunca visto não tem aviso;
 *  H3. o sorteio: nunca vistos antes, depois os que descansaram (do mais antigo ao mais novo); o que ainda descansa só
 *      entra se a rodada não tiver mais nada — antes, outro tipo toma o lugar;
 *  H4. no ⚙: o descanso (1, 3, 7, 14 dias, lembrado), quantos itens nunca apareceram e "zerar o histórico";
 *  L1. no leitor, com edital em jogo e zero importantes, a faixa diz que não foram indicados, com "✦ pedir à IA";
 *      com um ★ marcado, ela some; "agora não" a esconde para esta lei e este edital.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const vazio = (o) => Object.assign({ cartoes: [], questoes: [], artigos: [], marcas: [], julgados: [], mapa: [], prazos: [], dicas: [], discs: new Set() }, o);
  const diasAtras = (d) => new Date(Date.now() - d * 86400000).toISOString();

  /* H1 + H2 */
  {
    const { api } = rodar();
    api.loja.removeItem("eac_fuga_hist");
    const peg = { tipo: "pegadinha", disciplina: "Português", topico: "Textos", texto: "Confundir dissertação expositiva com argumentativa." };
    const chave = api.fugaChave(peg);
    api.loja.setItem("eac_fuga_hist", JSON.stringify({ [chave]: [diasAtras(10), diasAtras(4), 2] }));
    api.fugaAbrir({ fontes: vazio({ marcas: [peg] }), disc: "", rnd: () => 0 });
    const aviso = api.$("fugaLista").querySelectorAll("[id=fugaJaVisto]")[0];
    const d4 = new Date(Date.now() - 4 * 86400000);
    const dd = String(d4.getDate()).padStart(2, "0") + "/" + String(d4.getMonth() + 1).padStart(2, "0") + "/" + String(d4.getFullYear()).slice(-2);
    ok(aviso && aviso.textContent === "🔁 Já estudado em " + dd + " (há 4 dias) · 3ª vez", "H2 o repetido diz quando e quantas vezes: " + (aviso && aviso.textContent));
    const h = JSON.parse(api.loja.getItem("eac_fuga_hist"))[chave];
    ok(h && h[2] === 3 && h[0] === diasAtras(10).slice(0, 10) + h[0].slice(10) && api.fugaDiasDesde(h[1]) === 0, "H1 mostrado, entra no histórico (3ª vez, última = hoje): " + JSON.stringify(h));
    api.fugaPintar();
    ok(JSON.parse(api.loja.getItem("eac_fuga_hist"))[chave][2] === 3, "H1a repintar o mesmo item na mesma fuga não conta de novo");
    api.$("dlgFuga").close();
    const novo = { tipo: "dica", disciplina: "Português", topico: "Crase", texto: "Antes de palavra masculina não há crase." };
    api.fugaAbrir({ fontes: vazio({ dicas: [novo] }), disc: "", rnd: () => 0 });
    ok(!api.$("fugaLista").querySelectorAll("[id=fugaJaVisto]")[0], "H2a o nunca visto não tem aviso");
    api.$("dlgFuga").close();
    ok(api.fugaDiasDesde(new Date().toISOString()) === 0 && api.fugaDataCurta("2026-11-25T12:00:00") === "25/11/26", "H2b dias de calendário e a data curta");
  }

  /* H3: o sorteio */
  {
    const { api } = rodar();
    const peg = (k) => ({ tipo: "pegadinha", disciplina: "D" + k, topico: "T", texto: "Pegadinha número " + k + " com texto suficiente." });
    const dica = (k) => ({ tipo: "dica", disciplina: "E" + k, topico: "T", texto: "Dica número " + k + " com texto suficiente." });
    const P = [peg(1), peg(2), peg(3)], Dc = [dica(1)];
    const hist = {
      [api.fugaChave(P[0])]: [diasAtras(20), diasAtras(1), 1],   /* descansando (1 dia < 3) */
      [api.fugaChave(P[1])]: [diasAtras(30), diasAtras(10), 4],  /* descansou (10 dias) */
      [api.fugaChave(P[2])]: [diasAtras(30), diasAtras(5), 1],   /* descansou (5 dias) */
    };
    const r = api.fugaSortear({ fontes: vazio({ marcas: P, dicas: Dc }), disc: "", rnd: () => 0, ativas: { marcas: true, dicas: true }, hist, espaco: 3, vistos: [], n: 3, inicio: 3 });
    ok(r.itens.length === 3 && r.itens[0] === P[1] && r.itens.indexOf(P[2]) >= 0 && r.itens.indexOf(Dc[0]) >= 0 && r.itens.indexOf(P[0]) < 0,
      "H3 o que descansou há mais tempo vem antes; o que ainda descansa não entra quando há outro: " + r.itens.map((x) => x.texto.slice(0, 14)).join(" | "));
    const r2 = api.fugaSortear({ fontes: vazio({ marcas: [P[0]] }), disc: "", rnd: () => 0, ativas: { marcas: true }, hist, espaco: 3, vistos: [], n: 2 });
    ok(r2.itens.length === 1 && r2.itens[0] === P[0], "H3a sem mais nada, o que descansa completa a rodada (a fuga não fica vazia)");
    const r3 = api.fugaSortear({ fontes: vazio({ marcas: [P[0], peg(9)] }), disc: "", rnd: () => 0, ativas: { marcas: true }, hist, espaco: 3, vistos: [], n: 1 });
    ok(r3.itens[0].texto.indexOf("número 9") >= 0, "H3b o nunca visto vem antes do que descansa");
    const r4 = api.fugaSortear({ fontes: vazio({ marcas: [P[0], P[1]] }), disc: "", rnd: () => 0, ativas: { marcas: true }, hist, espaco: 14, vistos: [], n: 1 });
    ok(r4.itens[0] === P[1], "H3c com descanso de 14 dias, os dois descansam: vem o visto há mais tempo");
  }

  /* H4: o ⚙ */
  {
    const { api } = rodar();
    api.loja.removeItem("eac_fuga_hist"); api.loja.removeItem("eac_fuga_pref");
    const itens = [1, 2, 3].map((k) => ({ tipo: "dica", disciplina: "E" + k, topico: "T", texto: "Dica número " + k + " com texto suficiente." }));
    api.fugaAbrir({ fontes: vazio({ dicas: itens }), disc: "", rnd: () => 0 });
    api.$("btnFugaOpcoes").onclick();
    ok(api.fugaPref().espaco === 3 && /^✓ /.test(api.$("btnFugaEspaco_3").textContent), "H4 o descanso padrão é 3 dias");
    api.$("btnFugaEspaco_7").onclick();
    ok(api.fugaPref().espaco === 7 && /^✓ /.test(api.$("btnFugaEspaco_7").textContent) && !/^✓/.test(api.$("btnFugaEspaco_3").textContent), "H4a escolher 7 dias fica lembrado");
    const st = api.$("fugaChips").querySelectorAll("[id=fugaHistSt]")[0];
    ok(st && /^2 de 3 itens nunca apareceram · 1 descansando agora$/.test(st.textContent), "H4b quanto ainda não apareceu (um já foi mostrado): " + (st && st.textContent));
    const p = api.$("btnFugaHistZerar").onclick();
    if (api.uiPerguntando && api.uiPerguntando()) api.uiModalResponder(true);
    await p;
    ok(api.loja.getItem("eac_fuga_hist") === null, "H4c 'zerar o histórico' (confirmado) apaga o histórico");
    api.$("dlgFuga").close();
  }

  /* L1: o aviso dos importantes no leitor */
  {
    const { api } = rodar();
    api.matIniciar(); api.edIniciar(); api.leiIniciar(); api.ledIniciar && api.ledIniciar();
    const arts = Array.from({ length: 12 }, (_, i) => "Art. " + (i + 1) + (i < 9 ? "º" : ".") + " Texto do artigo " + (i + 1) + ".").join(NL);
    const e = api.edCriar("TJ PB", ["# TJ PB | prova: 2027-06-01 | horas: 20", "@ Direito Administrativo :: 4", "+ Atos administrativos (Lei 9.784/1999) :: 5"].join(NL));
    const l = api.leiGuardar({ id: "lei_9784", nome: "Lei 9.784/1999 Lei de Processo Administrativo", texto: arts, topicos: [] });
    const ch = api.matChave("Direito Administrativo", "Atos administrativos (Lei 9.784/1999)");
    api.matGravar(ch, "Resumo.", { disciplina: "Direito Administrativo", topico: "Atos administrativos (Lei 9.784/1999)", concurso: "TJ" });
    api.leiLigar(l.id, ch);
    api.loja.removeItem("eac_lei_imp_aviso_fora");
    api.leiAbrir("Direito Administrativo", "Atos administrativos (Lei 9.784/1999)", l.id);
    const av = api.$("leiImpAviso");
    ok(av && av.hidden === false && /ainda não foram indicados/.test(av.textContent) && /TJ PB/.test(av.textContent) && !!api.$("btnLeiImpAvisoIA"),
      "L1 sem importantes, a faixa diz que não foram indicados (com o edital) e oferece a IA: " + (av && av.textContent.slice(0, 120)));
    api.$("btnLeiImpAvisoIA").onclick();
    ok(api.$("dlgLeiImp") && api.$("dlgLeiImp").open === true, "L1a '✦ pedir à IA' abre a janela dos importantes");
    api.$("dlgLeiImp").close();
    api.liAlternar("1");
    api.leiPintarLeitura();
    ok(api.$("leiImpAviso").hidden === true, "L1b com um ★ marcado, a faixa some");
    api.liAlternar("1");
    api.leiPintarLeitura();
    ok(api.$("leiImpAviso").hidden === false, "L1c sem nenhum de novo, ela volta");
    api.$("btnLeiImpAvisoNao").onclick();
    api.leiPintarLeitura();
    ok(api.$("leiImpAviso").hidden === true && /lei_9784\|/.test(api.loja.getItem("eac_lei_imp_aviso_fora") || ""), "L1d 'agora não' a esconde para esta lei e este edital");
    void e;
  }

  {
    const { api } = rodar();
    ["fuga_chips_rep", "fuga_espaco", "fuga_espaco_1", "fuga_hist_st", "fuga_hist_zerar", "fuga_ja_visto", "fuga_ja_visto_hoje", "fuga_ja_visto_ontem",
      "fuga_ja_visto_vezes", "li_aviso_sem", "li_aviso_nao"].forEach((k) => ["pt", "en"].forEach((lg) => {
      api.setLanguage(lg);
      ok(api.t(k) && api.t(k) !== k, "T falta " + k + " em " + lg);
    }));
    api.setLanguage("pt");
  }
  falhas.quantas = n;
  return falhas;
}

module.exports = { testes };
