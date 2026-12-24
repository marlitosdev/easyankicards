/* =====================================================================
 * (19.256.0) GUIA DO CONCURSO — A FICHA E A INCIDÊNCIA
 *
 * O QUE PRECISA SER VERDADE:
 *  G1 a ficha lê a linha "# ficha | …" com acento ou sem, data em dd/mm/aaaa, e o link com ":" dentro;
 *  G2 gravar a ficha troca a linha que existe, ou entra logo depois do cabeçalho (nunca antes), e ficha vazia sai;
 *  G3 a linha da ficha não vira o nome do concurso, e as reescritas de rotina (horas, edParaTexto) não a apagam;
 *  G4 link só http(s); a banca diz o estilo da prova; dias até a data;
 *  G5 a incidência lê a tabela colada de vários jeitos, sem confundir ano com quantidade;
 *  G6 o HTML do guia do TEC: a tabela "Matéria → %" na escala da primeira barra;
 *  G7 a ligação matéria → disciplina acerta os pares claros e deixa "fora do edital" o que não tem par;
 *  G8 a fatia por disciplina soma as matérias ligadas; o "fora do edital" fica à parte; o alerta compara com o tempo.
 *  G13 (19.258.0) o pedido do edital novo pede a linha da ficha (PT e EN), e o próprio exemplo dela é lido pelo app;
 *  G14 criar o edital com a resposta da IA guarda a ficha (reescrita no formato do app), sem virar o nome do concurso;
 *  G15 a revisão com IA não apaga a ficha: o que está no plano manda, a IA só completa o que falta.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { rodar, emDias } = require("./fumaca.js");

function carregarPuro() {
  const ctx = { console, hojeISO: () => "2026-12-05" };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "docs", "guia-concurso.js"), "utf8")
    + ";this.api={gcLerFicha,gcLinhaFicha,gcFichaDoTexto,gcFichaGravar,gcFichaManter,gcDataIso,gcDiasAte,gcEstiloDaBanca,gcLinkSeguro,"
    + "gcIncLerTexto,gcIncDoHtml,gcIncSugerir,gcIncMontar,gcIncPorDisciplina,gcIncComparar}", ctx);
  return ctx.api;
}

/* um pedaço do HTML do guia, no formato em que o TEC o salva (o gráfico e a tabela do balão) */
function htmlGuia() {
  const lin = (x) => "<div>" + x + "</div>";
  const nomes = ["Direito Tributário", "Legislação Tributária dos Estados e do Distrito Federal", "Contabilidade Geral", "Direito Penal", "Estatística"];
  const pct = ["10.74%", "10.18%", "8.41%", "3.85%", "2.08%"];
  return "<html><body>" + lin("Cadernos por matéria") + lin("716 Questões") + lin("Análise geral dos concursos anteriores")
    + lin("Todas as matérias") + nomes.map(lin).join("") + lin("Todos os anos") + lin("2021") + lin("2020")
    + ["0%", "2%", "4%", "6%", "8%", "10%", "12%"].map(lin).join("") + nomes.map(lin).join("")
    + ["134 Questões", "127 Questões", "105 Questões", "48 Questões", "26 Questões", "26 Questões"].map(lin).join("")
    + lin("Materia") + nomes.map((n, k) => lin(n) + lin(pct[k])).join("") + lin("1 Questão")
    + "<script>var x = '999 Questões';</script></body></html>";
}

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const g = carregarPuro();

  /* G1 */
  const f = g.gcLerFicha("# ficha | Banca: Cebraspe | cargo: Auditor Fiscal | vagas: 40 | Inscrições: 21/10/2026 | salário: R$ 25.270,65 | taxa: 300 | edital: https://ex.com/a:b?x=1");
  ok(f.banca === "Cebraspe" && f.cargo === "Auditor Fiscal" && f.vagas === "40", "G1 banca, cargo e vagas: " + JSON.stringify(f));
  ok(f.inscricoes === "2026-10-21", "G1a a data das inscrições vira ISO: " + f.inscricoes);
  ok(f.salario === "R$ 25.270,65" && f.taxa === "300", "G1b salário e taxa como escritos: " + f.salario);
  ok(f.edital === "https://ex.com/a:b?x=1", "G1c o link inteiro, com os ':' de dentro: " + f.edital);
  /* (19.307.0) a regra do zero: as respostas de uma pessoa ou da IA viram dois valores só; "não diz" não vira regra */
  const z = (v) => g.gcLerFicha("# ficha | zerar: " + v).zerar;
  ok(["sim", "Elimina", "SIM, elimina", "eliminado"].every((v) => z(v) === "elimina") && ["não", "nao elimina", "Não elimina"].every((v) => z(v) === "nao elimina")
    && ["NAO DIZ", "não informa", "-", "talvez"].every((v) => z(v) === undefined), "G1z zerar: " + ["sim", "não", "NAO DIZ", "talvez"].map(z).join());
  ok(/zerar: elimina/.test(g.gcFichaManter("# X | prova: 2030-01-01\n# ficha | zerar: elimina\n@ A :: 3\n+ a :: 3", "# X | prova: 2030-01-01\n@ A :: 3\n+ a :: 3").txt), "G1z2 a revisão com IA que devolve o plano sem a ficha não apaga a regra");
  ok(Object.keys(g.gcLerFicha("# ficha | cor: azul | | banca:")).length === 0, "G1d campo desconhecido ou vazio não entra");

  /* G2 */
  const base = "# SEFAZ AL | prova: 2026-12-20 | horas: 20\n# discursiva | pontos: 40\n@ Direito Tributário :: 5\n+ Lançamento :: 5";
  const t1 = g.gcFichaGravar(base, { banca: "Cebraspe", vagas: "40" });
  const L1 = t1.split("\n");
  ok(L1[0].indexOf("# SEFAZ AL") === 0 && L1[2] === "# ficha | banca: Cebraspe | vagas: 40", "G2 a ficha entra logo depois das linhas '#' do começo: " + JSON.stringify(L1.slice(0, 3)));
  const t2 = g.gcFichaGravar(t1, { banca: "FGV", cargo: "Auditor | Fiscal" });
  ok(t2.split("\n").filter((l) => /^# ficha/.test(l)).length === 1 && /banca: FGV \| cargo: Auditor Fiscal$/.test(t2.split("\n")[2]), "G2a regravar troca a linha (e o '|' de um valor não quebra a linha): " + t2.split("\n")[2]);
  ok(g.gcFichaGravar(t2, {}) === base, "G2b ficha vazia tira a linha e devolve o texto de antes");
  ok(/\n# ficha \| banca: X$/.test(g.gcFichaGravar("@ Português :: 2", { banca: "X" })), "G2c sem cabeçalho, a ficha vai para o fim (não vira o cabeçalho)");
  ok(g.gcFichaDoTexto(t1).banca === "Cebraspe" && Object.keys(g.gcFichaDoTexto(base)).length === 0, "G2d ler a ficha do texto");

  /* G4 */
  ok(g.gcLinkSeguro("javascript:alert(1)") === "" && g.gcLinkSeguro("https://a.b/c.pdf") === "https://a.b/c.pdf" && g.gcLinkSeguro("ftp://x") === "", "G4 só link http(s)");
  ok(g.gcEstiloDaBanca("CEBRASPE (CESPE)") === "ce" && g.gcEstiloDaBanca("FGV") === "me" && g.gcEstiloDaBanca("Banca Própria") === "", "G4a o estilo pela banca");
  ok(g.gcDiasAte("20/12/2026", "2026-12-05") === 15 && g.gcDiasAte("2026-12-01", "2026-12-05") === -4 && g.gcDiasAte("", "2026-12-05") === null, "G4b dias até a data");

  /* G5 */
  const c1 = g.gcIncLerTexto("Direito Tributário 134\nContabilidade Geral: 105 questões\nEconomia\n75\nTodos os anos 2021\nDireito Tributário 6");
  ok(c1.length === 3 && c1[0].n === 140 && c1[1].n === 105 && c1[2].nome === "Economia" && c1[2].n === 75, "G5 mesma linha, 'N questões', nome ⏎ número, repetido soma, ano não conta: " + JSON.stringify(c1));
  const c2 = g.gcIncLerTexto("Direito Tributário — 10,74%\nContabilidade Geral = 8,41%");
  ok(c2.length === 2 && c2[0].pct === 10.74 && c2[0].n === 0, "G5a só percentual também vale: " + JSON.stringify(c2));
  ok(g.gcIncLerTexto("").length === 0 && g.gcIncLerTexto("texto qualquer sem número").length === 0, "G5b texto sem tabela devolve vazio");

  /* G6 */
  const h = g.gcIncDoHtml(htmlGuia());
  ok(h.achou && h.itens.length === 5, "G6 achou o trecho e leu as 5 matérias: " + h.itens.length);
  ok(h.total === 1248 && h.itens[0].n === 134 && h.itens[3].n === 48 && h.itens[4].n === 26, "G6a a quantidade sai do percentual na escala da primeira barra (134 a 10,74% → 1248): " + JSON.stringify(h.itens.map((x) => x.n)) + " / " + h.total);
  ok(g.gcIncDoHtml("<p>Outra página</p>").achou === false, "G6b página sem o trecho não inventa nada");

  /* G7 */
  const disc = ["Língua Portuguesa", "Direito Constitucional", "Direito Tributário", "Contabilidade Geral", "Contabilidade Pública", "Economia", "Finanças Públicas", "Legislação Tributária Estadual", "Estatística e Probabilidade", "Reforma Tributária", "Auditoria Fiscal"];
  const sug = (m) => g.gcIncSugerir(m, disc);
  ok(sug("Direito Tributário") === "Direito Tributário" && sug("Direito Constitucional (CF/1988 e Doutrina)") === "Direito Constitucional", "G7 os pares claros");
  ok(sug("Legislação Tributária dos Estados e do Distrito Federal") === "Legislação Tributária Estadual" && sug("Estatística") === "Estatística e Probabilidade", "G7a 'Estados' acha 'Estadual'; 'Estatística' acha 'Estatística e Probabilidade'");
  ok(sug("Direito Penal") === "" && sug("Legislação Tributária Federal") === "" && sug("Auditoria Privada") === "", "G7b palavra comum ('direito', 'tributária') não basta: " + [sug("Direito Penal"), sug("Legislação Tributária Federal"), sug("Auditoria Privada")]);

  /* G8 */
  const inc = g.gcIncMontar(h.itens, disc, "tec", "2026-12-05");
  ok(inc.fonte === "tec" && inc.itens.length === 5 && inc.itens[3].disc === "", "G8 a incidência guardável, com 'fora do edital' marcado: " + JSON.stringify(inc.itens.map((x) => x.disc)));
  const pd = g.gcIncPorDisciplina(inc);
  ok(pd.total === 440 && pd.linhas[0].disc === "Direito Tributário" && pd.linhas[0].pct === 30.5 && pd.fora.valor === 48 && pd.fora.pct === 10.9, "G8a a fatia por disciplina e o fora do edital: " + JSON.stringify(pd));
  inc.itens[2].disc = "Direito Tributário";
  const pd2 = g.gcIncPorDisciplina(inc);
  ok(pd2.linhas[0].valor === 239 && pd2.linhas[0].materias.length === 2, "G8b duas matérias na mesma disciplina somam");
  const cmp = g.gcIncComparar(pd, { "direito tributário": 600, "Legislação Tributária Estadual": 30, "Estatística e Probabilidade": 370 }, { "Direito Tributário": 20 });
  const leg = cmp.find((x) => x.disc === "Legislação Tributária Estadual");
  ok(leg && leg.tempoPct === 3 && leg.alerta === true && cmp[0].alerta === false && cmp[0].pesoPct === 20, "G8c o alerta quando a banca cobra bem mais que o seu tempo: " + JSON.stringify(cmp));
  ok(g.gcIncComparar(pd, {}, {}).every((x) => x.tempoPct === null && !x.alerta), "G8d sem tempo registrado não há alerta (nem 0% inventado)");

  /* G3 — dentro do app: a linha da ficha não vira o concurso, e as reescritas de rotina a mantêm */
  {
    const { api } = rodar();
    if (typeof api.gcLerFicha === "function") {
      const r = api.lerEdital(t1);
      ok(r.cfg.concurso === "SEFAZ AL" && r.cfg.ficha && r.cfg.ficha.banca === "Cebraspe", "G3 a ficha é lida à parte, e o concurso continua 'SEFAZ AL': " + r.cfg.concurso);
      ok(/# ficha \| banca: Cebraspe/.test(api.edParaTexto(r)), "G3a edParaTexto devolve a linha da ficha");
    } else ok(false, "G3-pre guia-concurso.js não está carregado no app (fumaca.js / index.html)");
  }

  /* G9–G12 — a tela de verdade (fumaca): o guia pinta, grava no texto do edital aberto e sobrevive às reescritas */
  {
    const { api } = rodar();
    if (typeof api.gcPintarGuia === "function") {
      const box = api.$("edGuia");
      /* o DOM de mentira do fumaca não monta innerHTML: as classes e o texto vêm andando pela árvore */
      const html = (n) => { let out = ""; const ir = (x) => { if (!x) return; const c = x.className || (x.classList && x.classList.value) || ""; out += " ." + String(c).split(/s+/).join(" .") + " "; Array.from(x.children || []).forEach(ir); }; ir(n); return out + " " + String(n && n.textContent || ""); };
      ok(!!box && !!api.$("dlgGuia"), "G9-pre o #edGuia e o #dlgGuia existem no index.html");
      const texto = "# SEFAZ AL | prova: 2027-03-20 | horas: 20\n@ Direito Tributário :: 5\n+ Lançamento :: 5\n@ Contabilidade Geral :: 5\n+ Balanço :: 5\n@ Língua Portuguesa :: 5\n+ Crase :: 5";
      const e = api.edCriar("SEFAZ AL", texto);
      api.edAbrir(e.id);
      api.edIniciar();
      api.$("editalTexto").value = texto;
      api.gcPintarGuia();
      ok(box && !box.hidden && /gc-vazio/.test(html(box)), "G9 edital aberto sem ficha: o guia aparece e diz o que falta");

      /* G10 gravar a ficha escreve a linha no texto, depois do cabeçalho, e a tela mostra banca e estilo */
      api.gcGravarFicha({ banca: "Cebraspe", cargo: "Auditor Fiscal", vagas: "40", inscricoes: emDias(3), edital: "https://ex.com/edital.pdf" });
      const L = api.$("editalTexto").value.split("\n");
      ok(L[0].indexOf("# SEFAZ AL") === 0 && /^# ficha \| banca: Cebraspe/.test(L[1]), "G10 a ficha vai para a 2ª linha do texto: " + JSON.stringify(L.slice(0, 2)));
      ok(e.texto.indexOf("# ficha |") >= 0, "G10a e fica gravada no edital aberto (edSalvar)");
      ok(/Cebraspe/.test(html(box)) && /gc-ficha-link/.test(html(box)) && /gc-urgente/.test(html(box)),
        "G10b a tela mostra a banca, o link do edital e as inscrições perto de acabar em destaque");

      /* G11 mudar as horas não apaga a ficha (a linha principal é a do nome); edital SEM cabeçalho idem */
      api.edMudarHoras(30);
      const v = api.$("editalTexto").value;
      ok(/# SEFAZ AL[^\n]*horas: 30/.test(v) && /# ficha \| banca: Cebraspe/.test(v), "G11 mudar as horas mantém a ficha: " + v.split("\n").slice(0, 2).join(" ⏎ "));
      api.$("editalTexto").value = "@ Direito Tributário :: 5\n+ Lançamento :: 5\n# ficha | banca: FGV";
      api.edMudarHoras(12);
      const v2 = api.$("editalTexto").value;
      ok(/# ficha \| banca: FGV/.test(v2) && /^# [^\n]*horas: 12/.test(v2), "G11a sem cabeçalho, as horas ganham uma linha nova e a ficha fica: " + v2.replace(/\n/g, " ⏎ "));
      api.$("editalTexto").value = L.join("\n");

      /* G12 gravar a incidência: liga as matérias às disciplinas, guarda no edital e pinta as barras */
      const itens = [{ nome: "Direito Tributário", n: 134 }, { nome: "Contabilidade Geral", n: 105 }, { nome: "Língua Portuguesa", n: 65 }, { nome: "Direito Penal", n: 20 }];
      const inc = api.gcGravarIncidencia(itens, "colado");
      ok(inc && e.incidencia === inc && inc.itens.length === 4, "G12 a incidência fica no edital aberto (vai no backup com a lista)");
      ok(inc && inc.itens.filter((x) => x.disc).length === 3 && !inc.itens.find((x) => x.nome === "Direito Penal").disc,
        "G12a três matérias ligadas; Direito Penal fica fora do edital");
      ok((html(box).match(/gc-inc-lin/g) || []).length >= 3 && /gc-inc-fora/.test(html(box)), "G12b a tela pinta as linhas e o 'fora do edital'");
      ok(/gc_inc_trocar|Trocar|Replace/.test(html(box)), "G12c com incidência, o botão vira 'trocar'");
      api.edAbrir(null);
      api.gcPintarGuia();
      ok(box.hidden, "G12d sem edital aberto, o guia some");
    } else ok(false, "G9-pre gcPintarGuia não está exportado (fumaca.js)");
  }

  /* ---- G13 o pedido do edital novo pede a ficha ---- */
  {
    const { api } = rodar();
    const p = api.t("ed_prompt");
    const lf = p.split("\n").find((l) => /^# ficha \|/.test(l));
    ok(/\n13\. FICHA DO CONCURSO/.test(p) && lf && p.indexOf("FICHA DO CONCURSO") < p.indexOf("\n\nEXEMPLO DE SAÍDA:"), "G13 o pedido traz a regra 13 da ficha, antes do exemplo");
    ok(/não invente/.test(p.slice(p.indexOf("FICHA DO CONCURSO"))) && /ÚLTIMO dia/.test(p), "G13a a regra manda não inventar e diz que inscrições é o último dia");
    const f = api.gcLerFicha(lf);
    ok(f.banca && f.cargo && f.vagas === "10" && f.salario && f.taxa && f.edital, "G13b o formato do próprio pedido é lido pelo app: " + JSON.stringify(f));
    ok(api.lerEdital(p).disciplinas.length === 0, "G13c o pedido colado por engano continua sem disciplinas");
    ok(api.edPromptRevisao("# x | horas: 10\n@ A :: 3\n+ t :: 3", []).indexOf("FICHA DO CONCURSO") > 0, "G13d a revisão leva a mesma regra (o bloco de regras é um só)");
    api.setLanguage("en");
    const en = api.t("ed_prompt");
    ok(/\n10\. EXAM FACT SHEET/.test(en) && /# ficha \| banca:/.test(en) && en.indexOf("FACT SHEET") < en.indexOf("\n\nSYLLABUS:"), "G13e em inglês, a regra 10 com os campos em português");
    api.setLanguage("pt");
  }

  /* ---- G14 criar o edital com a resposta da IA guarda a ficha ---- */
  {
    const { api } = rodar();
    const resp = ["# SEFAZ AL Auditor | prova: 2027-03-14 | horas: 15",
      "# ficha | Banca: Cebraspe | cargo: Auditor Fiscal | vagas: 20 | inscrições: 10/01/2027 | salário: R$ 21.000,00 | taxa: R$ 200,00 | edital: https://exemplo.org/edital.pdf",
      "@ Direito Tributário :: 5", "+ Lançamento :: 5 :: cai sempre", "+ Crédito tributário :: 4"].join("\n");
    const tx = api.hubNovoTexto({ nome: "SEFAZ-AL", prova: "2027-03-14", horas: "15", plano: resp });
    const linhas = tx.split("\n");
    ok(/^# SEFAZ-AL \| prova: 2027-03-14/.test(linhas[0]) && linhas.filter((l) => /^#/.test(l) && !/^# ficha/.test(l)).length === 1, "G14 o cabeçalho é o do app (um só): " + linhas[0]);
    ok(linhas[1] === "# ficha | banca: Cebraspe | cargo: Auditor Fiscal | vagas: 20 | inscricoes: 2027-01-10 | salario: R$ 21.000,00 | taxa: R$ 200,00 | edital: https://exemplo.org/edital.pdf",
      "G14a a ficha da IA fica, reescrita no formato do app (campos sem acento, data ISO): " + linhas[1]);
    const r = api.lerEdital(tx);
    ok(r.cfg.concurso === "SEFAZ-AL" && r.cfg.ficha && r.cfg.ficha.banca === "Cebraspe" && r.disciplinas[0].topicos.length === 2, "G14b o edital lido: nome do app, ficha e tópicos: " + JSON.stringify(r.cfg));
    ok(!/# ficha/.test(api.hubNovoTexto({ nome: "X", horas: "10", plano: "# ficha | lixo sem campo\n@ A :: 3\n+ t :: 3" })), "G14c ficha sem nenhum campo conhecido não vira linha");
    ok(!/# ficha/.test(api.hubNovoTexto({ nome: "X", horas: "10", plano: "@ A :: 3\n+ t :: 3" })), "G14d resposta sem ficha: nada é inventado");
  }

  /* ---- G15 a revisão com IA não apaga a ficha ---- */
  {
    const a = carregarPuro();
    const ATUAL = "# C | horas: 10\n# ficha | banca: FGV | cargo: Analista | inscricoes: 2027-02-01\n@ A :: 3\n+ t :: 3";
    const m1 = a.gcFichaManter(ATUAL, "# C | horas: 10\n@ A :: 4\n+ t :: 3\n+ u :: 2");
    ok(m1.manteve.length === 3 && /\n# ficha \| banca: FGV \| cargo: Analista \| inscricoes: 2027-02-01\n@ A :: 4/.test(m1.txt), "G15 o plano da IA sem ficha recebe a do plano atual, logo depois do cabeçalho: " + m1.txt.replace(/\n/g, " ⏎ "));
    const m2 = a.gcFichaManter(ATUAL, "# C | horas: 10\n# ficha | banca: Cebraspe | vagas: 30\n@ A :: 3\n+ t :: 3");
    const f2 = a.gcFichaDoTexto(m2.txt);
    ok(f2.banca === "FGV" && f2.vagas === "30" && f2.cargo === "Analista" && m2.completou.join() === "vagas", "G15a o que está no plano manda (banca FGV); a IA só completa o vazio (vagas): " + JSON.stringify(f2));
    const igual = "# C | horas: 10\n# ficha | banca: FGV | cargo: Analista | inscricoes: 2027-02-01\n@ A :: 3";
    const m3 = a.gcFichaManter(ATUAL, igual);
    ok(m3.txt === igual && !m3.manteve.length, "G15b a IA devolveu a mesma ficha: o texto dela fica intacto");
    const m4 = a.gcFichaManter("# C | horas: 10\n@ A :: 3", "# C | horas: 10\n# ficha | banca: FCC\n@ A :: 3");
    ok(/banca: FCC/.test(m4.txt) && !m4.manteve.length, "G15c plano atual sem ficha: a da IA entra como veio");
  }

  /* ---- G16 (19.259.0) a virada do previsto (assuntos novos, ainda sem data) não apaga a ficha ---- */
  {
    const { api } = rodar();
    const PRE = ["# RFB Auditor | previsto: 2027-03/2027-06 | horas: 20", "# ficha | banca: FGV | cargo: Auditor-Fiscal | vagas: 100",
      "@ Direito Tributário :: 5", "+ Obrigação tributária :: 5 :: provável", "@ Comércio Internacional :: 3", "+ Incoterms :: 3 :: provável"].join("\n");
    const POS = ["# RFB | horas: 12", "@ Direito Tributário :: 5", "+ Obrigação tributária :: 5", "@ Comércio Internacional e Legislação Aduaneira :: 4", "+ Incoterms :: 3",
      "= Comércio Internacional :: Incoterms => Comércio Internacional e Legislação Aduaneira :: Incoterms"].join("\n");
    const fin = api.preCabecalhoVirada(PRE, POS);
    const L = fin.split("\n");
    ok(L[0] === "# RFB Auditor | previsto: 2027-03/2027-06 | horas: 20" && L[1] === "# ficha | banca: FGV | cargo: Auditor-Fiscal | vagas: 100" && api.lerEdital(fin).cfg.fase === "pre",
      "G16 sem data, continua previsto e a ficha fica logo depois do cabeçalho: " + L.slice(0, 2).join(" ⏎ "));
    const comFichaIA = api.preCabecalhoVirada(PRE, POS.replace("# RFB | horas: 12", "# RFB | horas: 12\n# ficha | banca: Cebraspe | inscricoes: 2027-01-20"));
    const f = api.lerEdital(comFichaIA).cfg.ficha;
    ok(f.banca === "FGV" && f.inscricoes === "2027-01-20" && f.vagas === "100" && (comFichaIA.match(/# ficha/g) || []).length === 1,
      "G16a a resposta com ficha: a sua manda (FGV), a da IA completa (inscrições), uma linha só: " + JSON.stringify(f));
    const soFicha = api.preCabecalhoVirada(PRE, "# ficha | banca: Cebraspe\n@ Direito Tributário :: 5\n+ Obrigação tributária :: 5");
    ok(/^# RFB Auditor \| previsto:/.test(soFicha) && api.lerEdital(soFicha).cfg.concurso === "RFB Auditor", "G16b resposta sem cabeçalho e com ficha: a ficha não vira o cabeçalho");
    ok(!/# ficha/.test(api.preCabecalhoVirada("# A | horas: 10\n@ D :: 3\n+ t :: 3", POS)), "G16c sem ficha antes nem na resposta, nada é inventado");
    api.matIniciar(); api.edIniciar(); api.edCarregarLista();
    const e = api.edCriar("RFB Auditor", PRE);
    api.hubAbrirEdital(e.id);
    api.$("editalTexto").value = PRE;
    api.vrAbrir();
    api.$("vrTexto").value = POS;
    api.vrConferir();
    ok(/ficha do concurso/.test(api.$("vrAviso").textContent || ""), "G16d a conferência da virada diz que a ficha vai junto: " + String(api.$("vrAviso").textContent).slice(0, 200));
  }

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
