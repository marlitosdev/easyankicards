/* ===================================================================
 * RAMIFICAÇÕES DO TÓPICO — o editor livre e a ligação com os cartões
 *
 * Um tópico como "Lei de Licitações" é extenso demais para ser uma unidade
 * só de estudo. Os RAMOS (edital.js: "++ Ramo :: peso :: nota") o dividem
 * em pedaços que a pessoa cria, renomeia, reordena, pesa e apaga QUANDO
 * quiser — as prioridades de estudo mudam, e os ramos mudam junto.
 *
 * O ramo mora no TEXTO DO EDITAL (é dele que o plano de estudo lê), e o
 * cartão se liga a ele por uma etiqueta reservada, ram_<id>, sem mudar
 * nada no armazenamento. Este módulo cuida do que junta as duas pontas:
 *  · a etiqueta (ler, trocar, tirar) nos cartões de um tópico;
 *  · a EDIÇÃO dos ramos (uma função só: aplica no texto do edital, acompanha
 *    o que foi renomeado/apagado nos cartões, e deixa UM recibo para desfazer);
 *  · a janela do editor, aberta da Biblioteca (e, depois, do plano).
 * =================================================================== */
const RAM_PREFIXO = "ram_";
const RAM_GERAL = "_geral";     /* o "geral do tópico": cartões sem ramo */

/* o ramo de um cartão (o id da etiqueta ram_<id>), ou "" */
function ramIdDoCartao(card) {
  const tags = ((card && card.ownTags) || []).concat((card && card.tags) || []);
  const t1 = tags.find((x) => /^ram_/i.test(String(x)));
  return t1 ? String(t1).slice(RAM_PREFIXO.length).toLowerCase() : "";
}

/* o cartão com a etiqueta de ramo trocada: id "" só tira. Não mexe nas outras etiquetas. */
function ramCartaoComRamo(card, id) {
  const sem = (l) => (l || []).filter((x) => !/^ram_/i.test(String(x)));
  const own = sem(card.ownTags), tags = sem(card.tags);
  if (id) { own.push(RAM_PREFIXO + id); tags.push(RAM_PREFIXO + id); }
  return Object.assign({}, card, { ownTags: own, tags });
}

/* Troca, no texto do tópico \`chave\`, a etiqueta de ramo de cada cartão de \`cards\` por fn(idAtual) (id novo, ou "" para tirar).
 * Devolve quantos mudaram. O texto é regravado pelo mesmo caminho dos outros gestos (cqGravar). */
function ramRetagar(chave, cards, fn) {
  let texto = cqTexto(chave), mudou = 0;
  (cards || []).forEach((c) => {
    const atual = ramIdDoCartao(c);
    const novo = fn(atual);
    if (novo === atual) return;
    const linha = cardToLine(ramCartaoComRamo(c, novo));
    const t2 = ceSubstituir(texto, c, linha);
    if (t2 === null) return;
    texto = t2; mudou++;
  });
  if (mudou) cqGravar(chave, texto, { disciplina: (matResumos[chave] || {}).disciplina, topico: (matResumos[chave] || {}).topico });
  return mudou;
}

/* Liga os cartões a um ramo (id "" = geral do tópico). Cartão de OUTRO tópico é movido para ele antes.
 * Um recibo só (mover + etiquetar): desfazer volta tudo. Devolve { movidos, ligados, repetidos }. */
function ramAtribuir(notas, chave, id, concurso) {
  const dest = gerPastaInfo(chave);
  const r = { movidos: 0, repetidos: 0, naoAchou: 0 };
  const antes = {};
  if (!dest) return { movidos: 0, ligados: 0, repetidos: 0 };
  const fora = (notas || []).filter((n) => n.chave !== chave);
  if (fora.length) gerMoverNucleo(fora, chave, concurso, dest, antes, r);
  if (!(chave in antes)) { antes[chave] = gerTexto(chave); cqVersaoBancada("antes de ligar cartões a um ramo", [chave]); }
  /* depois do mover, os cartões estão no destino: reencontra-os pelo texto (raw) */
  const cards = (notas || []).map((n) => n.card);
  const ligados = ramRetagar(chave, cards, () => id);
  gerRegistrar(antes);
  try { matReg("cartoes", "ramos: cartões ligados a um ramo", ligados + " ligado(s), " + r.movidos + " movido(s)"); } catch (e) {}
  return { movidos: r.movidos, ligados, repetidos: r.repetidos };
}

/* A EDIÇÃO dos ramos de UM tópico do plano de um edital, num gesto só:
 *  · troca as linhas "++" no texto do edital (edEditarRamos — o resto do texto não é tocado);
 *  · o que foi RENOMEADO leva as etiquetas dos cartões junto; o que foi APAGADO devolve os cartões ao geral do tópico;
 *  · UM recibo (texto do edital + cartões): desfazer volta os dois.
 * ctx: { editalId, disciplina, topico, chave }; linhas: [{ idOrig?, nome, peso?, nota? }] na ordem desejada. */
/* T5 — O RESUMO ACOMPANHA O RAMO: a seção "## Ramo — <nome antigo>" ganha o nome novo (o nível do título fica); a seção
 * de um ramo APAGADO fica como está — vira "seção sem ramo", que a ficha e o editor continuam mostrando: nada se perde.
 * Puro: devolve o texto novo (igual ao de entrada quando nada muda). */
function ramSecoesRenomeadas(texto, atuais, mapa, nomesNovos) {
  const s = String(texto || "");
  if (typeof matSecoesDeRamo !== "function" || !s) return s;
  const sc = matSecoesDeRamo(s, atuais || []);
  let out = s;
  sc.secoes.slice().reverse().forEach((x) => {
    const novo = mapa && mapa.has(x.id) ? mapa.get(x.id) : null;
    if (!novo || !nomesNovos[novo]) return;
    const linha = out.slice(x.ini, x.corpoIni).replace(/\n$/, "");
    const nivel = (linha.match(/^#{1,6}/) || ["##"])[0];
    out = out.slice(0, x.ini) + nivel + " Ramo — " + nomesNovos[novo] + (x.corpoIni > x.ini + linha.length ? "\n" : "") + out.slice(x.corpoIni);
  });
  return out;
}
/* aplica no resumo do tópico e devolve o recibo { chave, antes, depois } (null quando nada mudou) */
function ramRenomearSecoesDoResumo(ctx, atuais, mapa, nomesNovos) {
  if (typeof matObter !== "function" || !mapa || !mapa.size) return null;
  const chave = (typeof matChaveViva === "function" ? matChaveViva(ctx.disciplina, ctx.topico) : ctx.chave) || ctx.chave;
  const r = matObter(chave) || (ctx.chave ? matObter(ctx.chave) : null);
  if (!r || !String(r.texto || "").trim()) return null;
  const ch = matObter(chave) ? chave : ctx.chave;
  const antes = String(r.texto);
  const depois = ramSecoesRenomeadas(antes, atuais, mapa, nomesNovos);
  if (depois === antes) return null;
  matGravar(ch, depois, { disciplina: ctx.disciplina, topico: ctx.topico });
  return { chave: ch, antes, depois };
}

function ramAplicar(ctx, linhas) {
  const ed = (typeof editais !== "undefined" ? editais : []).find((e) => e.id === ctx.editalId);
  if (!ed) return { ok: false, motivo: "sem_edital" };
  const antesTexto = ed.texto || "";
  const atuais = edRamosDoTopico(antesTexto, ctx.disciplina, ctx.topico);
  const res = edEditarRamos(antesTexto, ctx.disciplina, ctx.topico, (linhas || []).map((l) => ({ nome: l.nome, peso: l.peso, nota: l.nota })));
  if (!res) return { ok: false, motivo: "sem_topico" };
  /* quem é quem: a linha i do formulário virou o ramo res.ramos[?] — o nome (limpo) leva ao id novo */
  const idNovoDe = new Map();
  (linhas || []).forEach((l) => {
    const nome = String(l.nome || "").replace(/\s*::\s*/g, " - ").replace(/\s+/g, " ").trim();
    if (l.idOrig && nome) idNovoDe.set(l.idOrig, edRamoId(nome));
  });
  const idsNovos = new Set(res.ramos.map((x) => x.id));
  const mapa = new Map();        /* id antigo → id novo ("" = tirou) */
  atuais.forEach((a) => {
    const novo = idNovoDe.get(a.id);
    if (novo && idsNovos.has(novo)) { if (novo !== a.id) mapa.set(a.id, novo); }
    else mapa.set(a.id, "");
  });
  const nomesNovos = {};
  res.ramos.forEach((x) => { nomesNovos[x.id] = x.nome; });
  const m = ramMigrarDados(ed, ctx, atuais, mapa, nomesNovos, antesTexto);
  ed.texto = res.texto;
  /* Q4 — o retrato dos ramos passa a ser o do texto novo (a edição pelo editor não é "renomeação à mão") */
  ed.ramosBase = ramBaseDe(res.texto);
  try { edSalvarLista(); } catch (e) {}
  try {
    if (typeof editalAtual !== "undefined" && editalAtual === ed.id && $("editalTexto")) { $("editalTexto").value = res.texto; edRender(); }
  } catch (e) {}
  const extra = { edital: { id: ed.id, antes: antesTexto, depois: res.texto,
    ramos: { mig: m.mig, migAberto: m.migAberto, histAntes: m.histAntes, qs: m.recQs, resumo: m.recRes, jur: m.recJur } } };
  gerRegistrar(m.antes, extra);
  try { matReg("ramos", "ramos editados: " + ctx.topico, res.ramos.length + " ramo(s), " + m.retag + " cartão(ões) e "
    + m.mig.prog.length + " marca(s) de estudo acompanharam"); } catch (e) {}
  return { ok: true, ramos: res.ramos, avisos: res.avisos, retag: m.retag, mapa, marcas: m.mig.prog.length, diario: m.mig.diario.length, questoes: m.recQs.length, resumo: !!m.recRes,
    recibo: gerMontarRecibo(m.antes, extra) };
}

/* O QUE ACOMPANHA UM RAMO RENOMEADO/APAGADO (mapa id antigo → novo; "" = apagado): a marca de estudado e o diário (Q0), as
 * questões (Q1), a seção do resumo (T5), os julgados (Q3), as etiquetas dos cartões e o histórico de renomeações. Uma
 * função só, usada pelo editor de ramos (ramAplicar) e pela renomeação feita à mão no texto (Q4) — dois caminhos, a
 * mesma migração. Devolve os recibos (para o desfazer) e "antes" (o texto dos cartões, para gerRegistrar). */
function ramMigrarDados(ed, ctx, atuais, mapa, nomesNovos, textoDoEdital) {
  /* Q0 — a MARCA DE ESTUDADO e o DIÁRIO acompanham o ramo renomeado (antes ficavam presos ao nome antigo) */
  const tKey = (ctx.disciplina + "›" + ctx.topico).toLowerCase();
  const concursoDoEd = (lerEdital(textoDoEdital || ed.texto || "").cfg || {}).concurso || "";
  const prog = ed.progresso || (ed.progresso = {});
  const diario = typeof edDiario !== "undefined" ? edDiario : [];
  const mig = edMigrarRamos(prog, diario, tKey, mapa, concursoDoEd);
  /* o edital ABERTO trabalha numa cópia do progresso; quando ela não é o mesmo objeto, acompanha também */
  const aberto = typeof editalAtual !== "undefined" && editalAtual === ed.id;
  const migAberto = (aberto && typeof edProgresso !== "undefined" && edProgresso !== prog)
    ? edMigrarRamos(edProgresso, [], tKey, mapa) : null;
  const histAntes = (ed.ramosHist || []).length;
  const novasHist = Array.from(mapa.entries()).map(([de, para]) => ({ c: tKey, de, para, quando: new Date().toISOString() }));
  if (novasHist.length) ed.ramosHist = (ed.ramosHist || []).concat(novasHist);
  if (mig.diario.length && typeof salvarDiario === "function") { try { salvarDiario(); } catch (e) {} }
  if (aberto && typeof edProgresso !== "undefined") { try { localStorage.setItem("eac_edital_progresso", JSON.stringify(edProgresso)); } catch (e) {} }
  /* Q1 — as questões ligadas a um ramo renomeado/apagado acompanham */
  const recQs = typeof qsMigrarRamos === "function" ? qsMigrarRamos(ctx.chave, mapa, nomesNovos) : [];
  /* T5 — e a seção do resumo de cada ramo renomeado */
  const recRes = ramRenomearSecoesDoResumo(ctx, atuais, mapa, nomesNovos);
  /* Q3 — e os julgados ligados ao ramo */
  const recJur = typeof jurMigrarRamos === "function" ? jurMigrarRamos(ctx.chave, mapa, nomesNovos) : [];
  /* os cartões do tópico (só quem tem etiqueta que mudou) */
  const antes = {};
  antes[ctx.chave] = gerTexto(ctx.chave);
  const cards = cqLerBiblioteca().filter((n) => n.chave === ctx.chave).map((n) => n.card);
  const retag = ramRetagar(ctx.chave, cards, (id) => (mapa.has(id) ? mapa.get(id) : id));
  return { mig, migAberto, histAntes, recQs, recRes, recJur, retag, antes };
}

/* =====================================================================
 * Q4 — RENOMEAR UM RAMO À MÃO, NO TEXTO DO EDITAL
 *
 * Trocar a linha "++ Modalidades" por "++ Modalidades de licitação" direto no texto deixava tudo preso ao nome antigo
 * (o id do ramo É o nome): a marca de estudado, as questões e os julgados ligados, os cartões, a seção do resumo. Cada
 * edital guarda um RETRATO dos ramos (ramosBase, por tópico). Enquanto se edita, o app compara o texto com o retrato:
 * num tópico, se ramos COM MATERIAL sumiram e o mesmo número de ramos novos apareceu, ele pergunta se foi renomeação
 * (pareando na ordem do texto). Sim → a mesma migração do editor de ramos (ramMigrarDados), com desfazer. Não → o retrato
 * passa a ser o texto atual (o material fica com o nome antigo, como antes). Ramo sem material: nada a perguntar.
 * ===================================================================== */
function ramBaseDe(texto) {
  const b = {};
  let r = null;
  try { r = lerEdital(String(texto || "")); } catch (e) { return b; }
  (r.disciplinas || []).forEach((d) => (d.topicos || []).forEach((tp) => {
    if (tp.ramos && tp.ramos.length) b[(d.nome + "›" + tp.nome).toLowerCase()] = { d: d.nome, t: tp.nome, ramos: tp.ramos.map((x) => ({ id: x.id, nome: x.nome })) };
  }));
  return b;
}
function ramGarantirBase(ed) {
  if (ed && !ed.ramosBase) ed.ramosBase = ramBaseDe(ed.texto || "");
  return ed ? ed.ramosBase : null;
}
/* o que está ligado a um ramo (para só perguntar quando há o que levar, e para dizer o que vai junto) */
function ramDadosDoRamo(ed, chave, tKey, id, nome) {
  const k = tKey + "›#" + id;
  const aberto = typeof editalAtual !== "undefined" && ed && editalAtual === ed.id;
  const marcas = (ed && ed.progresso && ed.progresso[k]) || (aberto && typeof edProgresso !== "undefined" && edProgresso && edProgresso[k]) ? 1 : 0;
  const questoes = typeof qsContarPorRamo === "function" ? (qsContarPorRamo(chave)[id] || 0) : 0;
  const julgados = typeof jurContarPorRamo === "function" ? (jurContarPorRamo(chave)[id] || 0) : 0;
  let cartoes = 0;
  try { cartoes = cqLerBiblioteca().filter((n) => n.chave === chave && ramIdDoCartao(n.card) === id).length; } catch (e) { cartoes = 0; }
  let resumo = 0;
  try {
    const r = typeof matObter === "function" ? matObter(chave) : null;
    resumo = r && typeof matTextoDaSecao === "function" && matTextoDaSecao(r.texto || "", id, [{ id, nome }]) !== null ? 1 : 0;
  } catch (e) { resumo = 0; }
  return { marcas, questoes, julgados, cartoes, resumo, total: marcas + questoes + julgados + cartoes + resumo };
}
function ramDetectarRenomeacoes(ed, texto) {
  if (!ed || !ed.ramosBase) return [];
  const agora = ramBaseDe(texto);
  const out = [];
  Object.keys(ed.ramosBase).forEach((k) => {
    const b = ed.ramosBase[k], a = agora[k];
    if (!b || !a) return;
    const idsA = new Set(a.ramos.map((x) => x.id)), idsB = new Set(b.ramos.map((x) => x.id));
    const sumiram = b.ramos.filter((x) => !idsA.has(x.id)), novos = a.ramos.filter((x) => !idsB.has(x.id));
    if (!sumiram.length || sumiram.length !== novos.length) return;
    const chave = typeof matChaveViva === "function" ? matChaveViva(a.d, a.t) : k;
    sumiram.forEach((de, i) => {
      const dados = ramDadosDoRamo(ed, chave, k, de.id, de.nome);
      if (dados.total) out.push({ tKey: k, chave, disciplina: a.d, topico: a.t, de, para: novos[i], dados, atuais: b.ramos, depois: a.ramos });
    });
  });
  return out;
}
/* "sim, renomeei": a mesma migração do editor de ramos, um tópico de cada vez; o retrato passa a ser o texto atual */
function ramConfirmarRenomeacoes(ed, itens, texto) {
  if (!ed || !itens || !itens.length) return 0;
  const porTopico = {};
  itens.forEach((x) => { (porTopico[x.tKey] = porTopico[x.tKey] || []).push(x); });
  let n = 0;
  Object.keys(porTopico).forEach((k) => {
    const its = porTopico[k];
    const ctx = { editalId: ed.id, disciplina: its[0].disciplina, topico: its[0].topico, chave: its[0].chave };
    const mapa = new Map(its.map((x) => [x.de.id, x.para.id]));
    const nomesNovos = {};
    its[0].depois.forEach((x) => { nomesNovos[x.id] = x.nome; });
    const m = ramMigrarDados(ed, ctx, its[0].atuais, mapa, nomesNovos, texto);
    gerRegistrar(m.antes, { edital: { id: ed.id, antes: texto, depois: texto,
      ramos: { mig: m.mig, migAberto: m.migAberto, histAntes: m.histAntes, qs: m.recQs, resumo: m.recRes, jur: m.recJur, base: ed.ramosBase } } });
    n += its.length;
  });
  ed.ramosBase = ramBaseDe(texto);
  try { edSalvarLista(); } catch (e) {}
  try { matReg("ramos", "renomeação feita no texto do edital", itens.map((x) => x.de.nome + " → " + x.para.nome).join("; ")); } catch (e) {}
  return n;
}
function ramIgnorarRenomeacoes(ed, texto) {
  if (!ed) return;
  ed.ramosBase = ramBaseDe(texto);
  try { edSalvarLista(); } catch (e) {}
}
/* a faixa na bancada do edital: aparece só quando há renomeação provável com material a levar */
let ramRenItens = [];
function ramPintarRenomeacao() {
  const cx = $("edRamoRenCx");
  if (!cx) return;
  const ed = typeof edAberto === "function" ? edAberto() : null;
  if (!ed) { cx.hidden = true; return; }
  ramGarantirBase(ed);
  const texto = ($("editalTexto") || {}).value || "";
  ramRenItens = ramDetectarRenomeacoes(ed, texto);
  cx.hidden = !ramRenItens.length;
  if (!ramRenItens.length) return;
  const partes = (d) => [d.marcas ? t("ram_ren_marcas") : "", d.questoes ? t("ram_ren_questoes", { n: d.questoes }) : "",
    d.julgados ? t("ram_ren_julgados", { n: d.julgados }) : "", d.cartoes ? t("ram_ren_cartoes", { n: d.cartoes }) : "",
    d.resumo ? t("ram_ren_resumo") : ""].filter(Boolean).join(", ");
  $("edRamoRenTxt").textContent = t("ram_ren_tit") + " " + ramRenItens.map((x) => t("ram_ren_item", { a: x.de.nome, b: x.para.nome, tp: x.topico, o: partes(x.dados) })).join(" · ");
}

/* PROPOR RAMOS PELO ÍNDICE DA LEI (local, sem IA): as divisões da lei carregada no tópico (títulos, capítulos…)
 * viram ramos. Devolve { ramos:[{nome, peso, nota, total, inc}], cortou, divisoes, base, juntou }.
 *
 * (19.271.0) A ÁRVORE DA LEI, CORTADA NOS ASSUNTOS. Antes o corte parava assim que havia 3 divisões: na LC 214 isso dava
 * "LIVRO I", "LIVRO II" e "LIVRO III" — o Livro I sozinho com 408 artigos, um ramo-guarda-chuva que não diz o que estudar.
 * Agora a divisão GRANDE (mais de RAM_CORTE_TETO dos artigos da lei) se abre nas de dentro, até cada ramo ser um assunto
 * ("Da Sujeição Passiva", "Dos Regimes Diferenciados"); os artigos soltos de uma divisão que se abriu viram um ramo
 * próprio ("… — artigos gerais"); as partes MIÚDAS (menos de RAM_CORTE_MIN) se juntam em "Demais assuntos", com as
 * faixas de artigos de cada uma; e o teto continua RAM_MAX_SUGESTAO.
 * O NOME é o assunto da divisão, não o rótulo ("Da sujeição passiva", não "CAPÍTULO II — DA SUJEIÇÃO PASSIVA"); nome
 * repetido ("Disposições gerais" em vários capítulos) leva o da divisão de cima entre parênteses.
 * O PESO (1 a 5): com opc.incidencia ({ numDoArtigo: n }) e dados bastantes (RAM_INC_MIN), pelo quanto as SUAS questões
 * de prova citam os artigos do ramo e pelas marcas "caiu em prova" (base "dados"); sem isso, pelo tamanho em artigos
 * (base "tamanho"). Quem sabe o que mais cai continua sendo a pessoa, que ajusta antes de salvar.
 * A NOTA é a faixa de artigos ("arts. 21 a 26"; no "Demais", "arts. 1 a 3; 58 a 62"): é por ela que o app encaixa no
 * ramo a questão e o cartão que citam o artigo (ramRamoPorArtigos). */
const RAM_MAX_SUGESTAO = 20;
const RAM_CORTE_TETO = 0.15;
const RAM_CORTE_MIN = 0.02;
const RAM_INC_MIN = 5;
/* as siglas ficam em maiúsculas quando o nome da divisão vem todo em CAIXA ALTA */
const RAM_SIGLAS = /^(IBS|CBS|IS|ICMS|ISS|ISSQN|IPI|IR|IRPF|IRPJ|CF|PIS|PASEP|COFINS|CIDE|IOF|ITR|ITCMD|IPVA|IPTU|ITBI|SAF|CGIBS|ZFM|UPF|RFB|LC|EC|ADCT|SUS|MEI|ME|EPP|CNPJ|CPF|NF|DF|UF|CTN|LRF|SIMPLES|II|IE)$/;
const RAM_ROMANO = /^[IVXLCDM]+$/;
function ramNomeDivisao(s) {
  const x = String(s || "").replace(/\s+/g, " ").trim();
  if (!x || /[a-zà-ú]/.test(x)) return x;
  const peq = { de: 1, da: 1, do: 1, das: 1, dos: 1, e: 1, em: 1, na: 1, no: 1, nas: 1, nos: 1, a: 1, o: 1, as: 1, os: 1, para: 1, com: 1, ao: 1, aos: 1, "à": 1, "às": 1, sobre: 1, ou: 1, por: 1, pelo: 1, pela: 1 };
  return x.split(" ").map((p, i) => {
    const limpo = p.replace(/[^A-Za-zÀ-ú]/g, "");
    if (RAM_SIGLAS.test(limpo) || (RAM_ROMANO.test(limpo) && limpo.length > 1)) return p;
    const m = p.toLowerCase();
    return i === 0 ? m.charAt(0).toUpperCase() + m.slice(1) : (peq[m] ? m : m);
  }).join(" ");
}
/* "arts. 4 a 7" / "art. 10" / "arts. 1 a 3; 58 a 62": a faixa escrita a partir dos índices dos artigos */
function ramNotaDeFaixas(faixas, artigos) {
  const num = (i) => (artigos[i] ? artigos[i].num : "");
  /* faixas encostadas (a 2ª começa no artigo seguinte ao fim da 1ª) viram uma só: "arts. 1 a 6", não "arts. 1; 2; 3…" */
  const juntas = [];
  (faixas || []).slice().sort((a, b) => a.de - b.de).forEach((f) => {
    const u = juntas[juntas.length - 1];
    if (u && f.de <= u.ate + 1) u.ate = Math.max(u.ate, f.ate); else juntas.push({ de: f.de, ate: f.ate });
  });
  const partes = juntas.map((f) => { const a = num(f.de), b = num(f.ate); return !a ? "" : (a === b ? a : a + " a " + b); }).filter(Boolean);
  if (!partes.length) return "";
  return (partes.length === 1 && partes[0].indexOf(" a ") < 0 ? "art. " : "arts. ") + partes.join("; ");
}
function ramSugerirDaLei(texto, opc) {
  if (typeof leiEstruturaLei !== "function" || !String(texto || "").trim()) return { ramos: [], cortou: 0, divisoes: 0, base: "tamanho", juntou: 0 };
  const o = opc || {};
  const est = leiEstruturaLei(String(texto));
  const topo = est.raiz.filter((n) => !n.virtual && n.total > 0);
  const divisoes = topo.length;
  const N = topo.reduce((s, n) => s + n.total, 0) || 1;
  const com = (n) => (n.filhos || []).filter((f) => f.total > 0);
  /* os artigos SOLTOS de uma divisão que se abre (antes das divisões de dentro) viram uma parte própria */
  const proprio = (n) => ({ id: n.id + "#proprio", nome: n.nome, rotulo: n.rotulo, pai: n.pai, filhos: [], artigos: n.artigos.slice(),
    de: n.artigos[0], ate: n.artigos[n.artigos.length - 1], total: n.artigos.length, proprio: true, de0: n });
  let nivel = topo.slice();
  for (let volta = 0; volta < 12; volta++) {
    const poucas = nivel.length < 3;
    let mudou = false;
    const prox = [];
    nivel.forEach((n) => {
      const fs = com(n);
      if (fs.length && (poucas || n.total / N > RAM_CORTE_TETO)) {
        mudou = true;
        if ((n.artigos || []).length) prox.push(proprio(n));
        fs.forEach((f) => prox.push(f));
      } else prox.push(n);
    });
    nivel = prox;
    if (!mudou) break;
  }
  /* o peso: o quanto as suas questões de prova citam os artigos da parte (+ "caiu em prova"), ou o tamanho */
  const inc = o.incidencia || null;
  const incDe = (n) => {
    if (!inc) return 0;
    let s = 0;
    const idx = n.proprio ? n.artigos : (() => { const l = []; for (let i = n.de; i >= 0 && i <= n.ate; i++) l.push(i); return l; })();
    idx.forEach((i) => { const a = est.artigos[i]; if (a) s += Number(inc[a.num] || 0); });
    return s;
  };
  nivel.forEach((n) => { n._inc = incDe(n); });
  /* as miúdas viram "Demais assuntos" (uma miúda sozinha fica como está); o teto de ramos manda o resto para lá, menor primeiro */
  let miudas = nivel.filter((n) => n.total / N < RAM_CORTE_MIN);
  if (miudas.length < 2) miudas = [];
  let fica = nivel.filter((n) => miudas.indexOf(n) < 0);
  const vaga = () => RAM_MAX_SUGESTAO - (miudas.length ? 1 : 0);
  let cortou = 0;
  while (fica.length > vaga()) {
    const menor = fica.slice().sort((a, b) => (a._inc - b._inc) || (a.total - b.total))[0];
    fica = fica.filter((n) => n !== menor);
    miudas.push(menor);
    cortou++;
  }
  const totInc = nivel.reduce((s, n) => s + n._inc, 0);
  const base = inc && totInc >= RAM_INC_MIN ? "dados" : "tamanho";
  const valor = (x) => (base === "dados" ? x.inc : x.total);
  const nomeDe = (n) => {
    const nm = ramNomeDivisao(n.nome || "") || String(n.rotulo || "").replace(/\s+/g, " ").trim();
    return n.proprio ? nm + " — " + t("ram_lei_gerais") : nm;
  };
  const ramos = fica.map((n) => ({ nome: nomeDe(n).slice(0, 70), nota: ramNotaDeFaixas([{ de: n.de, ate: n.ate }], est.artigos), total: n.total, inc: n._inc, de: n.de, pai: n.pai }))
    .filter((r) => r.nome);
  /* nome repetido: o da divisão de cima entre parênteses */
  const vezes = {};
  ramos.forEach((r) => { const k = edRamoId(r.nome); vezes[k] = (vezes[k] || 0) + 1; });
  ramos.forEach((r) => {
    if (vezes[edRamoId(r.nome)] < 2 || !r.pai || !est.nos[r.pai]) return;
    const p = ramNomeDivisao(est.nos[r.pai].nome || "") || est.nos[r.pai].rotulo;
    if (p) r.nome = (r.nome + " (" + p + ")").slice(0, 90);
  });
  if (miudas.length) {
    const ord = miudas.slice().sort((a, b) => a.de - b.de);
    ramos.push({ nome: t("ram_lei_demais", { n: ord.length }), nota: ramNotaDeFaixas(ord.map((n) => ({ de: n.de, ate: n.ate })), est.artigos),
      total: ord.reduce((s, n) => s + n.total, 0), inc: ord.reduce((s, n) => s + n._inc, 0), de: ord[0].de, demais: true });
  }
  /* na ordem da lei; "Demais assuntos" sempre no fim */
  ramos.sort((a, b) => (a.demais ? 1 : 0) - (b.demais ? 1 : 0) || a.de - b.de);
  const maior = ramos.reduce((m, r) => Math.max(m, valor(r)), 0) || 1;
  ramos.forEach((r) => { r.peso = String(Math.max(1, Math.min(5, Math.round(5 * valor(r) / maior)))); delete r.pai; });
  return { ramos, cortou, divisoes, base, juntou: miudas.length };
}

/* (19.271.0) A INCIDÊNCIA PELOS SEUS DADOS, por artigo de uma lei: { numDoArtigo: n } — cada questão DE PROVA que cita o
 * artigo conta 1 (qsEhDeProva: a origem traz o ano; a questão escrita pela IA mede o que a IA escreveu, não o que a banca
 * cobrou) e cada marca "caiu em prova" no texto da lei conta 2 (a mesma régua do ranking da lei). */
function ramIncidenciaDaLei(leiId) {
  const out = {};
  if (!leiId || leiId === "__topico") return out;
  let banco = [];
  try { banco = typeof qsTodas === "function" ? qsTodas() || [] : []; } catch (e) { banco = []; }
  banco.forEach((q) => {
    if (typeof qsEhDeProva === "function" && !qsEhDeProva(q)) return;
    let arts = [];
    try { arts = typeof qsArtigosDaQuestao === "function" ? qsArtigosDaQuestao(q) : []; } catch (e) { arts = []; }
    arts.forEach((a) => { if (a.leiId === leiId) out[a.num] = (out[a.num] || 0) + 1; });
  });
  /* as marcas "caiu em prova" vêm do ranking da lei (o mesmo da Cobertura da lei) */
  try { (typeof leiRanking === "function" ? leiRanking(leiId) || [] : []).forEach((r) => { if (r.prova) out[r.num] = (out[r.num] || 0) + 2 * r.prova; }); } catch (e) {}
  return out;
}

/* (19.271.0) A FAIXA DE ARTIGOS DE UM RAMO, lida da nota ("arts. 4 a 7", "art. 10", "arts. 12 e 13", "arts. 1 a 3; 58 a 62",
 * "arts. 84 a 98-B"): [{ de, ate }] em chaves comparáveis (o número × 100 + a letra: 98-B = 9802). Sem faixa: []. */
function ramNumChave(num) {
  const m = String(num || "").toUpperCase().replace(/\s+/g, "").match(/^(\d{1,4})[ºO°ª]?(?:-?([A-Z]))?$/);
  if (!m) return null;
  return Number(m[1]) * 100 + (m[2] ? m[2].charCodeAt(0) - 64 : 0);
}
const ramFaixasMemo = new Map();
function ramFaixasDoRamo(r) {
  const nota = String((r && r.nota) || "");
  if (ramFaixasMemo.has(nota)) return ramFaixasMemo.get(nota);
  const out = [];
  const NUM = "\\d{1,4}\\s*[ºo°ª]?(?:\\s*-\\s*[A-Z](?![a-zà-ú]))?";
  const reTrecho = /\barts?\.?\s+([^()]*)/gi;
  let m;
  while ((m = reTrecho.exec(nota))) {
    /* (19.273.1) a faixa acaba no fim da frase: "Arts. 2º a 11. Conceito de operação…" — o resto é descrição, não artigo */
    String(m[1]).split(/\.\s+(?=[A-ZÀ-Úa-zà-ú])/)[0].split(/\s*[;,]\s*|\s+e\s+(?=\d)/).forEach((p) => {
      const f = p.match(new RegExp("^(" + NUM + ")(?:\\s*(?:a|até|-|–)\\s*(" + NUM + "))?"));
      if (!f) return;
      const a = ramNumChave(f[1].replace(/\s+/g, "")), b = f[2] ? ramNumChave(f[2].replace(/\s+/g, "")) : a;
      if (a !== null && b !== null) out.push({ de: Math.min(a, b), ate: Math.max(a, b) });
    });
  }
  ramFaixasMemo.set(nota, out);
  return out;
}
/* o ramo dos artigos citados: o que tem MAIS artigos citados na faixa; empate ou nenhum = null.
 * nums: os números dos artigos (como a lei os escreve). Devolve { id, nome, art } (art = o 1º citado na faixa). */
function ramRamoPorArtigos(nums, ramos) {
  const rs = (ramos || []).map((r) => ({ r, f: ramFaixasDoRamo(r) })).filter((x) => x.f.length);
  if (!rs.length || !(nums || []).length) return null;
  const conta = new Map();
  (nums || []).forEach((n) => {
    const k = ramNumChave(n);
    if (k === null) return;
    rs.forEach((x) => {
      if (!x.f.some((f) => k >= f.de && k <= f.ate)) return;
      const c = conta.get(x.r) || { n: 0, art: n };
      c.n++;
      conta.set(x.r, c);
    });
  });
  let melhor = null, empate = false;
  conta.forEach((c, r) => {
    if (!melhor || c.n > melhor.c.n) { melhor = { r, c }; empate = false; }
    else if (c.n === melhor.c.n) empate = true;
  });
  return melhor && !empate ? { id: melhor.r.id, nome: melhor.r.nome, art: melhor.c.art } : null;
}
/* a faixa escrita na nota ("arts. 21 a 26"), para mostrar; e o 1º artigo dela, para abrir a lei ali */
/* (19.273.1) o texto da faixa é MONTADO dos números lidos ("arts. 2 a 11"), nunca copiado da nota: a nota pode trazer
 * a descrição do ramo junto ("Arts. 2º a 11. Conceito de operação…") e o botão ficava com a frase inteira */
function ramChaveNum(k) {
  const n = Math.floor(k / 100), l = k % 100;
  return String(n) + (l ? "-" + String.fromCharCode(64 + l) : "");
}
function ramFaixaTexto(r) {
  const fs = ramFaixasDoRamo(r);
  if (!fs.length) return "";
  if (fs.length === 1 && fs[0].de === fs[0].ate) return "art. " + ramChaveNum(fs[0].de);
  /* só artigos soltos: "arts. 12 e 13", "arts. 1, 5 e 9"; com faixas: "arts. 1 a 3; 58 a 62" */
  if (fs.every((f) => f.de === f.ate)) { const ns = fs.map((f) => ramChaveNum(f.de)); return "arts. " + ns.slice(0, -1).join(", ") + " e " + ns[ns.length - 1]; }
  return "arts. " + fs.map((f) => (f.de === f.ate ? ramChaveNum(f.de) : ramChaveNum(f.de) + " a " + ramChaveNum(f.ate))).join("; ");
}
function ramPrimeiroArtigo(r) {
  const m = ramFaixaTexto(r).match(/\d{1,4}\s*[ºo°ª]?(?:\s*-\s*[A-Z](?![a-zà-ú]))?/);
  return m ? m[0].replace(/\s+/g, "") : "";
}
/* as leis do tópico (a preferida e as ligadas): só os artigos DELAS encaixam no ramo — o art. 4 do CTN não é o da LC 214 */
function ramLeisIdsDoTopico(chave) {
  const ids = new Set();
  if (!chave) return ids;
  try { const l = typeof leiDoTopicoAtual === "function" ? leiDoTopicoAtual(chave) : null; if (l) ids.add(l.id); } catch (e) {}
  try { (typeof leisDoTopico === "function" ? leisDoTopico(chave) : []).forEach((l) => ids.add(l.id)); } catch (e) {}
  return ids;
}
/* o ramo de uma QUESTÃO pelos artigos que ela cita (da lei do tópico): { id, nome, art, via: "artigo" } ou null */
function ramRamoDaQuestaoPorArtigo(q, ramos) {
  if (!q || !(ramos || []).some((r) => ramFaixasDoRamo(r).length)) return null;
  const leis = ramLeisIdsDoTopico(q.chave);
  if (!leis.size) return null;
  let arts = [];
  try { arts = typeof qsArtigosDaQuestao === "function" ? qsArtigosDaQuestao(q) : []; } catch (e) { arts = []; }
  const r = ramRamoPorArtigos(arts.filter((a) => leis.has(a.leiId)).map((a) => a.numCru || a.num), ramos);
  return r ? Object.assign(r, { via: "artigo" }) : null;
}
/* o ramo de um CARTÃO pelos artigos que ele cita (etiqueta do "virar cartões" ou citação no texto), da lei do tópico */
function ramRamoDoCartaoPorArtigo(card, ramos, chave) {
  if (!card || !chave || !(ramos || []).some((r) => ramFaixasDoRamo(r).length) || typeof covLeiArtigosDoCartao !== "function") return null;
  const ids = ramLeisIdsDoTopico(chave);
  if (!ids.size) return null;
  let leis = [];
  try { leis = leisLista(); } catch (e) { leis = []; }
  const nums = [];
  leis.filter((l) => ids.has(l.id)).forEach((l) => {
    try { covLeiArtigosDoCartao({ card, chave }, l, leis).forEach((n) => nums.push(n)); } catch (e) {}
  });
  const r = ramRamoPorArtigos(nums, ramos);
  return r ? Object.assign(r, { via: "artigo" }) : null;
}

/* ASSISTÊNCIA DE IA: o app monta o pedido (com o índice da lei e o que a pessoa já tem), a IA responde com linhas
 * "++ Ramo :: peso :: nota", a pessoa cola, e o app CONFERE antes de acrescentar. Quem calcula é o app; a IA só sugere
 * ramos e pesos, e nada entra sem passar pelo editor (onde a pessoa ajusta e só então salva). */
/* QUAL LEI ALIMENTA O ÍNDICE. O app usava, calado, a "lei do tópico" (a preferida ou a primeira ligada a ele): um tópico
 * ligado à Constituição e à emenda que a altera entregava o índice da Constituição inteira — Títulos I a IX e ADCT — para
 * quem estudava só a emenda, e ninguém via de onde vinha. Agora a pessoa vê e escolhe (ctx.leiId) antes de qualquer proposta. */
function ramTextoDaLei(ctx) {
  if (!ctx) return "";
  if (ctx.leiId === "__topico") {
    const r = (typeof matResumos !== "undefined" && matResumos[ctx.chave]) || {};
    return String(r.leiTexto || "");
  }
  if (ctx.leiId && typeof leiDe === "function") {
    const l = leiDe(ctx.leiId);
    if (l) return String(l.texto || "");
  }
  /* no editor (há lista de candidatas), "nenhuma" é nenhuma mesmo: nada de cair, calado, na lei do tópico */
  if (Array.isArray(ctx.leiCands) && !ctx.leiId) return "";
  return typeof leiTextoDoTopico === "function" ? String(leiTextoDoTopico(ctx.chave) || "") : "";
}

/* O NÚMERO (e o ano) que o nome do tópico cita: "Emenda Constitucional nº 132/2023" → { numero: "132", ano: "2023" };
 * "Lei 14.133/2021" → 14133 / 2021; "Lei 8.666" → 8666 sem ano; sem número ("Princípios tributários"), null. */
function ramIdentidadeDoNome(nome) {
  const s = String(nome || "");
  let m = s.match(/(\d{1,3}(?:\.\d{3})+|\d{1,5})\s*\/\s*(\d{4}|\d{2})(?!\d)/);
  if (m) {
    const a = m[2].length === 2 ? (Number(m[2]) > 50 ? "19" : "20") + m[2] : m[2];
    return { numero: m[1].replace(/\./g, "").replace(/^0+/, ""), ano: a };
  }
  m = s.match(/(?:\bn[ºo°.]*\s*|\blei\s+|\blc\s+|\bec\s+|\bmp\s+)(\d{1,3}(?:\.\d{3})+|\d{1,5})(?!\d)/i);
  return m ? { numero: m[1].replace(/\./g, "").replace(/^0+/, ""), ano: "" } : null;
}
/* (19.288.0) TODAS as normas que o nome cita: "Resolução CGIBS nº 6/2026, alterada pela Resolução CGIBS nº 13/2026"
 * cita a 6 E a 13 — a 13 aberta nesse tópico não é "outra lei" (antes só o primeiro número contava e o aviso vermelho
 * ficava na 13) */
function ramIdentidadesDoNome(nome) {
  const s = String(nome || "");
  const out = [];
  const re = /(\d{1,3}(?:\.\d{3})+|\d{1,5})\s*\/\s*(\d{4}|\d{2})(?!\d)/g;
  let m;
  while ((m = re.exec(s))) {
    const a = m[2].length === 2 ? (Number(m[2]) > 50 ? "19" : "20") + m[2] : m[2];
    out.push({ numero: m[1].replace(/\./g, "").replace(/^0+/, ""), ano: a });
  }
  if (out.length) return out;
  const um = ramIdentidadeDoNome(s);
  return um ? [um] : [];
}
/* a lei bate com o nome do tópico? true / false (o nome cita um número e a lei é OUTRA) / null (o nome não cita número:
 * não dá para dizer, então não se alerta). A Constituição não tem número: contra um tópico que cita "nº 132/2023" ela NÃO bate. */
function ramLeiCombina(nomeTopico, lei) {
  const ids = ramIdentidadesDoNome(nomeTopico);
  if (!ids.length || !lei) return null;
  /* A IDENTIDADE VEM DO TEXTO, não dos campos guardados: no backup real a Constituição inteira (700 mil caracteres) estava
   * gravada como "Emenda Constitucional 106/2020" — uma versão antiga do app batizou a lei por uma linha do índice de
   * emendas. Confiar nos campos faria a Constituição "bater" com um tópico da EC 106. Sem cabeçalho no texto, valem os campos. */
  const dig = (v) => String(v || "").replace(/\D/g, "").replace(/^0+/, "");
  const x = typeof leiIdentificar === "function" && lei.texto ? leiIdentificar(lei.texto) : null;
  const num = x ? dig(x.numero) : dig(lei.numero), ano = x ? String(x.ano || "") : String(lei.ano || "");
  if (!num) return /constitui[çc][ãa]o/i.test(String(nomeTopico || ""));
  return ids.some((id) => num === id.numero && !(id.ano && ano && String(id.ano) !== ano));
}
/* as leis que podem alimentar o índice: as ligadas ao tópico e as demais da biblioteca, as que BATEM com o nome primeiro */
function ramLeisCandidatas(chave, nomeTopico) {
  const lista = typeof leisLista === "function" ? leisLista() : [];
  const doTopico = new Set((typeof leisDoTopico === "function" ? leisDoTopico(chave) : []).map((l) => l.id));
  const atual = typeof leiDoTopicoAtual === "function" ? leiDoTopicoAtual(chave) : null;
  const out = lista.filter((l) => String(l.texto || "").trim()).map((l) => ({
    id: l.id, nome: l.nome || l.apelido || l.id, doTopico: doTopico.has(l.id), atual: !!atual && atual.id === l.id,
    combina: ramLeiCombina(nomeTopico, l) }));
  const r = (typeof matResumos !== "undefined" && matResumos[chave]) || null;
  if (r && String(r.leiTexto || "").trim() && !out.some((x) => x.atual)) {
    out.push({ id: "__topico", nome: t("ram_lei_colada"), doTopico: true, atual: true, combina: null });
  }
  const pri = (x) => (x.combina === true ? 0 : x.atual ? 1 : x.doTopico ? 2 : 3);
  return out.sort((a, b) => pri(a) - pri(b) || String(a.nome).localeCompare(String(b.nome)));
}
/* qual delas vem marcada ao abrir: a lei atual do tópico; se ela NÃO bate com o nome e alguma outra bate, a que bate
 * (trocada = true, para a tela avisar). Só marca — nada é proposto até a pessoa mandar. */
function ramLeiPadrao(cands) {
  const lista = cands || [];
  const atual = lista.find((c) => c.atual);
  if (atual && atual.combina !== false) return { id: atual.id, trocada: false };
  const boa = lista.find((c) => c.combina === true);
  if (boa) return { id: boa.id, trocada: !!atual };
  return { id: atual ? atual.id : "", trocada: false };
}
/* a prévia da lei escolhida: o que ela é e o que o índice proporia, antes de aceitar */
function ramLeiResumo(texto) {
  const tx = String(texto || "");
  let artigos = 0, alteradora = false, ramos = [], divisoes = 0;
  try { artigos = typeof leiArtigos === "function" ? leiArtigos(tx).length : 0; } catch (e) {}
  try { alteradora = typeof leiEhAlteradora === "function" ? !!leiEhAlteradora(tx) : false; } catch (e) {}
  try { const s = ramSugerirDaLei(tx); ramos = s.ramos; divisoes = s.divisoes; } catch (e) {}
  return { artigos, alteradora, ramos, divisoes, inicio: tx.slice(0, 2500), tamanho: tx.length };
}

const RAM_MAX_IA = 30;
/* opc.semIndice: o pedido sai sem o índice da lei (a lei é opcional para a IA; nunca a impede de responder) */
/* (19.269.0) OS OUTROS TÓPICOS DA DISCIPLINA, numa função só: o pedido do editor de ramos e o do "preparar o tópico" levam
 * a mesma lista, para as duas regras ("nenhum ramo é outro tópico") não se separarem de novo */
function ramOutrosTopicos(ctx) {
  const ed = (typeof editais !== "undefined" ? editais : []).find((e) => ctx && e.id === ctx.editalId) || {};
  try {
    const d = (lerEdital(ed.texto || "").disciplinas || []).find((x) => edRamoId(x.nome) === edRamoId(ctx.disciplina));
    return d ? d.topicos.map((x) => x.nome).filter((n) => edRamoId(n) !== edRamoId(ctx.topico)) : [];
  } catch (e) { return []; }
}
function ramOutrosTexto(outros) {
  const l = outros || [];
  return l.length ? l.slice(0, 40).join("; ") + (l.length > 40 ? "…" : "") : t("ram_prompt_nenhum");
}
function ramPedidoIA(ctx, atuais, opc) {
  const ed = (typeof editais !== "undefined" ? editais : []).find((e) => e.id === ctx.editalId) || {};
  let indice = "";
  if (!(opc && opc.semIndice)) try {
    const s = ramSugerirDaLei(ramTextoDaLei(ctx));
    if (s.ramos.length) indice = t("ram_prompt_indice") + "\n" + s.ramos.map((r) => "- " + r.nome + (r.nota ? " (" + r.nota + ")" : "")).join("\n") + "\n";
  } catch (e) {}
  let nq = 0;
  try { nq = typeof qsContarDoTopico === "function" ? qsContarDoTopico(ctx.chave) : 0; } catch (e) {}
  /* (19.264.0) os outros tópicos da disciplina vão no pedido: a IA não cria ramo que já é tópico (o assunto em dobro) */
  const outros = ramOutrosTopicos(ctx);
  return t("ram_prompt_ia", {
    t: ctx.topico, d: ctx.disciplina, c: ed.nome || "—",
    atuais: (atuais || []).length ? atuais.join("; ") : t("ram_prompt_nenhum"),
    outros: ramOutrosTexto(outros),
    indice, dados: nq > 0 ? t("ram_prompt_dados", { n: nq }) + "\n" : "",
  });
}

/* lê a resposta da IA: só entram linhas com marcador ("++", "-", "*", "•" ou "1."); o resto (conversa) é ignorado.
 * Devolve { ramos:[{nome, peso, nota}], ignoradas, avisos:[tipo…] } — o "lerEdital" faz a leitura de nome/peso/nota. */
/* frases que só existem no PEDIDO (PT e EN): colado no lugar da resposta, as regras viravam ramos ("Responda SOMENTE…") */
const RAM_PEDIDO_ASSINATURAS = ["Responda SOMENTE com linhas no formato", "em RAMOS de estudo", "Índice da lei do tópico (use como guia",
  "Answer ONLY with lines in the format", "into study BRANCHES", "Law index for the topic (use it as a guide",
  "Devolva a lista CORRIGIDA", "Return the CORRECTED list"];
function ramEhPedido(texto) {
  const s = String(texto || "");
  return RAM_PEDIDO_ASSINATURAS.some((a) => s.indexOf(a) >= 0);
}
function ramLerRespostaIA(texto) {
  if (ramEhPedido(texto)) return { ramos: [], ignoradas: 0, avisos: [], cortou: 0, ehPedido: true };
  const brutas = String(texto || "").split(/\r?\n/);
  const linhas = [];
  let ignoradas = 0;
  brutas.forEach((l) => {
    const x = l.trim();
    if (!x) return;
    const m = x.match(/^(?:\+\+|\+|[-*·•]|\d+[.)])\s*(.+)$/);
    if (!m) { ignoradas++; return; }
    linhas.push("++ " + m[1].replace(/^[+\-*·•\s]+/, ""));
  });
  const r = lerEdital("@ D :: 5\n+ T :: 5\n" + linhas.join("\n"));
  const tp = r.disciplinas[0] && r.disciplinas[0].topicos[0];
  const ramos = ((tp && tp.ramos) || []).slice(0, RAM_MAX_IA).map((x) => ({
    nome: x.nome, peso: x.herdado ? "" : String(x.peso), nota: x.nota || "" }));
  return { ramos, ignoradas, avisos: (r.achados || []).map((a) => a.tipo), cortou: Math.max(0, ((tp && tp.ramos) || []).length - RAM_MAX_IA) };
}

/* PESOS PELOS SEUS REGISTROS: quantas das suas questões e julgados deste tópico falam de cada ramo. É um indício, não
 * uma medida: o ramo "aparece" num texto quando o texto traz o radical da maioria das palavras do nome do ramo. O
 * peso vai de 1 a 5 pela contagem relativa ao ramo mais citado; ramo sem nenhuma citação NÃO recebe peso (falta de
 * registro não é falta de prova). Devolve [{ nome, citacoes, peso }] (peso "" = sem indício). */
const RAM_GENERICAS = new Set(["titulo", "capitulo", "secao", "subsecao", "livro", "parte", "disposicoes", "gerais", "preliminares", "arts", "art"]);
function ramRadicais(s) {
  const r = new Set();
  cqNormal(s).split(" ").forEach((w) => {
    if (w.length > 3 && !RAM_GENERICAS.has(w) && !CQ_STOP.has(w) && !/^[ivxlc]+$/.test(w)) r.add(w.slice(0, 6));
  });
  return r;
}
function ramPesosPorRegistros(nomes, textos) {
  const docs = (textos || []).map((x) => ramRadicais(x)).filter((x) => x.size);
  const conta = (nomes || []).map((nome) => {
    const rad = ramRadicais(nome);
    if (!rad.size) return { nome, citacoes: 0, peso: "" };
    const minimo = Math.max(1, Math.ceil(rad.size * 0.6));
    let n = 0;
    docs.forEach((d) => { let c = 0; rad.forEach((w) => { if (d.has(w)) c++; }); if (c >= minimo) n++; });
    return { nome, citacoes: n, peso: "" };
  });
  const maior = conta.reduce((m, x) => Math.max(m, x.citacoes), 0);
  if (maior > 0) conta.forEach((x) => { if (x.citacoes > 0) x.peso = String(Math.max(1, Math.min(5, Math.round(1 + 4 * x.citacoes / maior)))); });
  return conta;
}

/* DIVERGÊNCIAS: ramos em que o peso que a pessoa pôs difere em 2 estrelas ou mais do que os registros sugerem. Só avisa —
 * o peso dela nunca é trocado. linhas: [{nome, peso}]; res: o resultado de ramPesosPorRegistros (mesma ordem). */
function ramDivergencias(linhas, res) {
  const out = [];
  (linhas || []).forEach((l, i) => {
    const x = (res || [])[i];
    const meu = String((l && l.peso) || "").trim();
    if (!x || !x.peso || !/^[1-5]$/.test(meu)) return;
    if (Math.abs(Number(meu) - Number(x.peso)) >= 2) out.push({ nome: l.nome, meu: Number(meu), sugerido: Number(x.peso), citacoes: x.citacoes });
  });
  return out;
}

/* os textos que a pessoa já registrou deste tópico, POR FONTE: { questoes: [...], juris: [...] } */
function ramTextosPorFonte(chave, soSemRamo) {
  const questoes = [], juris = [];
  try {
    (typeof qsBanco !== "undefined" ? qsBanco : []).filter((q) => !(soSemRamo && q.ramo)).filter((q) => q.chave === chave || (typeof qsChaveNormal === "function" && qsChaveNormal(q.chave) === qsChaveNormal(chave)))
      .forEach((q) => questoes.push([q.enunciado, q.comentario, (q.opcoes || []).join(" ")].join(" ")));
  } catch (e) {}
  try {
    (typeof jurDoTopico === "function" ? jurDoTopico(chave) : []).filter((j) => !(soSemRamo && typeof jurRamoDe === "function" && jurRamoDe(j, chave)))
      .forEach((j) => juris.push([j.tese, j.tese_curta, j.ementa, j.resumo, j.tema].join(" ")));
  } catch (e) {}
  return { questoes, juris };
}
/* os textos de questões e julgados juntos (para os pesos pelos registros) */
function ramTextosDoTopico(chave) {
  const f = ramTextosPorFonte(chave);
  return f.questoes.concat(f.juris);
}
/* quantos dos textos citam o ramo (mesma regra dos pesos: a maioria dos radicais do nome) */
function ramContaCitacoes(nome, textos) {
  const rad = ramRadicais(nome);
  if (!rad.size) return 0;
  const minimo = Math.max(1, Math.ceil(rad.size * 0.6));
  let n = 0;
  (textos || []).map((x) => ramRadicais(x)).filter((x) => x.size).forEach((d) => {
    let c = 0; rad.forEach((w) => { if (d.has(w)) c++; });
    if (c >= minimo) n++;
  });
  return n;
}
/* ACERTO POR RAMO: as tentativas das questões do tópico cujo texto cita o ramo (mesma regra dos pesos). Uma questão que cita
 * dois ramos conta nos dois. Devolve { ramoId: { feitas, certas, pct } } (pct null sem tentativas). O acerto só DIAGNOSTICA:
 * abaixo do corte, com amostra mínima, o painel destaca o ramo — não mexe em peso nem em prioridade. */
const RAM_ACERTO_AMOSTRA = 5, RAM_ACERTO_CORTE = 60;
function ramAcertosDoTopico(chave, ramos, banco) {
  const bq = banco !== undefined ? (banco || []) : (typeof qsBanco !== "undefined" ? qsBanco : []);
  const rs = ramos || [];
  const out = {};
  rs.forEach((r) => { out[r.id] = { feitas: 0, certas: 0, pct: null }; });
  const rads = rs.map((r) => ramRadicais(r.nome));
  const mesma = (q) => q && (q.chave === chave || (typeof qsChaveNormal === "function" && qsChaveNormal(q.chave) === qsChaveNormal(chave)));
  bq.filter(mesma).forEach((q) => {
    const tent = q.tentativas || [];
    if (!tent.length) return;
    /* Q1 — ligada a um ramo: conta só para ele (sem palpite) */
    if (q.ramo) {
      if (out[q.ramo]) tent.forEach((tt) => { out[q.ramo].feitas++; out[q.ramo].certas += (typeof qsValorAcerto === "function" ? qsValorAcerto(tt) : (tt && tt.acertou ? 1 : 0)); });
      return;
    }
    /* (19.271.0) Q1b — sem ramo ligado, o ARTIGO citado (na faixa de um ramo) decide antes das palavras */
    const pa = ramRamoDaQuestaoPorArtigo(q, rs);
    if (pa && out[pa.id]) {
      tent.forEach((tt) => { out[pa.id].feitas++; out[pa.id].certas += (typeof qsValorAcerto === "function" ? qsValorAcerto(tt) : (tt && tt.acertou ? 1 : 0)); });
      return;
    }
    const d = ramRadicais([q.enunciado, q.comentario, (q.opcoes || []).join(" ")].join(" "));
    if (!d.size) return;
    rs.forEach((r, k) => {
      const rad = rads[k];
      if (!rad.size) return;
      let c = 0; rad.forEach((w) => { if (d.has(w)) c++; });
      if (c < Math.max(1, Math.ceil(rad.size * 0.6))) return;
      tent.forEach((tt) => { out[r.id].feitas++; out[r.id].certas += (typeof qsValorAcerto === "function" ? qsValorAcerto(tt) : (tt && tt.acertou ? 1 : 0)); });
    });
  });
  rs.forEach((r) => { const x = out[r.id]; x.pct = x.feitas ? Math.round((x.certas / x.feitas) * 100) : null; });
  return out;
}
/* (v18.84.0) OS RAMOS NO PEDIDO À IA — um formato só, para o resumo e para as questões.
 * O edital em que o tópico mora (é nele que os ramos são escritos): o preferido, se veio; senão o aberto, se tiver o
 * tópico; senão o primeiro que tiver. */
function ramEditalDoTopico(chave, preferido) {
  if (preferido) return preferido;
  if (!chave || typeof lerEdital !== "function") return "";
  const lista = typeof editais !== "undefined" && Array.isArray(editais) ? editais : [];
  const tem = (ed) => {
    try {
      return (lerEdital(ed.texto || "").disciplinas || []).some((d) => (d.topicos || []).some((tp) =>
        matChave(d.nome, tp.nome) === chave || (typeof matChaveViva === "function" && matChaveViva(d.nome, tp.nome) === chave)));
    } catch (e) { return false; }
  };
  const atual = typeof editalAtual !== "undefined" ? lista.find((e) => e.id === editalAtual) : null;
  if (atual && tem(atual)) return atual.id;
  const outro = lista.find(tem);
  return outro ? outro.id : "";
}
/* uma linha por ramo: caixa (vai no pedido) + nome + "o que cobrar". lista = [{ nome, foco, incluir, novo }] — os
 * objetos são os do chamador e mudam no lugar. opc.semCaixa: um ramo só, sem escolher. */
function ramPedidoPintar(box, lista, opc) {
  if (!box) return;
  const o = opc || {};
  box.innerHTML = "";
  (lista || []).forEach((r) => {
    const lin = document.createElement("div");
    lin.className = "res-ia-ramo";
    const lb = document.createElement("label");
    if (!o.semCaixa) {
      const ck = document.createElement("input");
      ck.type = "checkbox"; ck.checked = r.incluir !== false;
      ck.onchange = () => { r.incluir = ck.checked; if (typeof o.aoMudar === "function") o.aoMudar(); };
      lb.append(ck);
    }
    const nm = document.createElement("b");
    nm.textContent = " " + r.nome;
    lb.append(nm);
    if (r.novo) { const tg = document.createElement("span"); tg.className = "res-ia-novo-tag"; tg.textContent = t("ria_novo_tag"); lb.append(tg); }
    const fc = document.createElement("input");
    fc.type = "text"; fc.className = "mat-busca res-ia-foco"; fc.placeholder = t(o.ph || "ria_foco_ph"); fc.value = r.foco || "";
    fc.oninput = () => { r.foco = fc.value; if (typeof o.aoMudar === "function") o.aoMudar(); };
    lin.append(lb, fc);
    box.append(lin);
  });
}
/* os marcados, no formato do pedido */
function ramPedidoEscolhidos(lista) {
  return (lista || []).filter((r) => r && r.nome && r.incluir !== false).map((r) => ({ nome: r.nome, foco: r.foco || "", novo: !!r.novo }));
}

/* (v18.85.0) A LISTA DE RAMOS COLADA NO LUGAR ERRADO.
 * A resposta do pedido de ramos ("++ Nome :: peso :: nota") colada na caixa do RESUMO (ou das questões) era lida como
 * texto do resumo — e "aplicar" a gravava no resumo. "++" no começo da linha não aparece em resumo nem em questão: com
 * 2 ou mais linhas assim, e elas sendo a maioria, é a lista de ramos. Quem a recebe oferece usá-la como ramos. */
function ramPareceListaDeRamos(texto) {
  const ls = String(texto || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const mais = ls.filter((l) => /^\+\+\s*\S/.test(l)).length;
  if (mais < 2 || mais < ls.length * 0.6) return null;
  const r = ramLerRespostaIA(texto);
  return r.ramos.length ? r : null;
}
/* O PEDIDO DE RAMOS SEM PASSAR PELO EDITOR (resumo, questões): o mesmo texto do editor; o índice da lei só vai quando a
 * lei do tópico combina com o nome dele — a mesma regra do editor. A resposta volta na caixa da própria tela, que a
 * reconhece (ramPareceListaDeRamos) e abre o editor já com ela, só para conferir e salvar. */
function ramPedidoForaDoEditor(ctx) {
  const c = Object.assign({}, ctx || {});
  let comLei = false;
  try {
    c.leiCands = ramLeisCandidatas(c.chave, c.topico);
    c.leiId = ramLeiPadrao(c.leiCands).id;
    const c0 = c.leiCands.find((x) => x.id === c.leiId);
    comLei = !!(c0 && c0.combina === true);
  } catch (e) { comLei = false; }
  return ramPedidoIA(c, [], { semIndice: !comLei });
}
/* abre o editor de ramos do tópico com a lista já colada e lida no passo 2 dele: a pessoa confere nome, peso e nota
 * e salva (ctx.depois é chamado ao salvar, como sempre) */
function ramAbrirComLista(ctx, texto) {
  if (!ramAbrirEditor(ctx)) return null;
  $("ramColar").value = String(texto || "");
  const fazer = (modo) => {
    if (modo === "cancelar") { $("ramMsg").textContent = t("ram_lista_cancelado"); try { ramIaSemaforo(); } catch (e) {} return null; }
    const r = ramConferirIA(modo);
    try { ramIaSemaforo(); } catch (e) {}
    if ($("ramCaminhos")) $("ramCaminhos").open = false;
    return r;
  };
  /* o tópico já tem ramos que ficariam de fora: pergunta antes (manter e acrescentar, ou substituir) */
  if (ramCompararLista(texto).perguntar) return ramPerguntarModoLista(texto).then(fazer);
  return fazer("acrescentar");
}

/* Q2b — O RAMO PROVÁVEL DE UMA QUESTÃO, pelas palavras (a mesma regra dos pesos: a maioria dos radicais do nome do ramo
 * aparece no enunciado/comentário/opções). Ganha o ramo com a maior proporção citada; EMPATE = sem sugestão (melhor
 * perguntar do que chutar). É só sugestão: nada é ligado sem a pessoa confirmar. */
function ramSugerirRamoDaQuestao(q, ramos) {
  if (!q) return null;
  /* (19.271.0) o artigo citado, quando cai na faixa de um ramo, vem antes das palavras: { …, via: "artigo", art } */
  const pa = ramRamoDaQuestaoPorArtigo(q, ramos);
  if (pa) return pa;
  const d = ramRadicais([q.enunciado, q.comentario, (q.opcoes || []).join(" ")].join(" "));
  if (!d.size) return null;
  let melhor = null, empate = false;
  (ramos || []).forEach((r) => {
    const rad = ramRadicais(r.nome);
    if (!rad.size) return;
    let c = 0; rad.forEach((w) => { if (d.has(w)) c++; });
    if (c < Math.max(1, Math.ceil(rad.size * 0.6))) return;
    const nota = c / rad.size + c * 0.001;
    if (!melhor || nota > melhor.nota) { melhor = { id: r.id, nome: r.nome, nota }; empate = false; }
    else if (nota === melhor.nota) empate = true;
  });
  return melhor && !empate ? { id: melhor.id, nome: melhor.nome } : null;
}

/* o ramo está FRACO quando há amostra suficiente e o acerto está abaixo do corte */
function ramAcertoFraco(x) { return !!x && x.feitas >= RAM_ACERTO_AMOSTRA && x.pct !== null && x.pct < RAM_ACERTO_CORTE; }

/* O MATERIAL DE CADA RAMO de um tópico: { ramoId: { lei, cartoes, questoes, juris } } (quantidades; lei = 1 se o tópico tem lei
 * carregada). Cartões pela etiqueta ram_; questões e julgados pelas palavras do nome do ramo. */
function ramMaterialDoTopico(chave, ramos) {
  const rs = ramos || [];
  const out = {};
  let cards = [];
  try { cards = parseText(String((typeof matResumos !== "undefined" && (matResumos[chave] || {}).cartoes) || ""), []).cards; } catch (e) { cards = []; }
  /* Q1 — questão LIGADA ao ramo conta por ele de verdade; o palpite pelas palavras fica só para as que ainda não têm ramo */
  const fontes = ramTextosPorFonte(chave, true);
  const ligadas = typeof qsContarPorRamo === "function" ? qsContarPorRamo(chave) : {};
  /* Q3 — julgado LIGADO ao ramo conta por ele; o palpite pelas palavras só para os que ainda não têm ramo */
  const jurLig = typeof jurContarPorRamo === "function" ? jurContarPorRamo(chave) : {};
  const temLei = (typeof leiTem === "function") ? !!leiTem(chave) : false;
  rs.forEach((r) => {
    out[r.id] = {
      lei: temLei ? 1 : 0,
      cartoes: cards.filter((c) => ramIdDoCartao(c) === r.id).length,
      questoes: (ligadas[r.id] || 0) + ramContaCitacoes(r.nome, fontes.questoes),
      juris: (jurLig[r.id] || 0) + ramContaCitacoes(r.nome, fontes.juris),
    };
  });
  return out;
}

/* ---- a janela do editor (livre: nada aqui trava, tudo se desfaz) ---- */
let ramCtx = null, ramLinhas = [];

const RAM_DICAS = {
  btnRamLei: "ram_tip_lei", btnRamLeiVer: "ram_tip_lei_ver", btnRamLeiFixar: "ram_tip_lei_fixar", btnRamPesos: "ram_tip_pesos", btnRamIa: "ram_tip_ia", btnRamConferir: "ram_tip_conferir", btnRamMais: "ram_tip_mais", btnRamEdital: "ram_tip_edital", btnRamSalvar: "ram_tip_salvar", btnRamFechar: "ram_tip_fechar",
  btnRamCorrigirIA: "ram_corr_btn_tip",
  btnRamLeiRedividir: "ram_lei_redividir_tip", btnRamRedividirEngloba: "ram_lei_redividir_tip",
};

function ramEl(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
}

function ramPintar() {
  const cx = $("ramLista");
  cx.innerHTML = "";
  if (!ramLinhas.length) cx.append(ramEl("p", "nota", t("ram_vazio")));
  /* (19.264.0) quando o texto do tópico enumera as partes, o ramo fora dele leva a etiqueta (sem enumerar, todo ramo é
   * detalhamento — a nota de origem diz isso uma vez, em vez de etiquetar tudo) */
  const enumera = !!(ramCtx && ramPartesDoTopico(ramCtx.topico).length);
  ramLinhas.forEach((l, i) => {
    const lin = ramEl("div", "ram-linha");
    const nome = ramEl("input", "ram-nome"); nome.type = "text"; nome.value = l.nome; nome.maxLength = 80;
    nome.placeholder = t("ram_nome_ph"); nome.title = t("ram_tip_nome");
    const tag = ramEl("span", "ram-fora-tag", t("ram_fora_tag")); tag.title = t("ram_fora_tip");
    const pintaTag = () => { tag.hidden = !enumera || !String(l.nome || "").trim() || ramNoTextoDoTopico(l.nome, ramCtx.topico, ramCtx.disciplina); };
    pintaTag();
    nome.oninput = () => { l.nome = nome.value; pintaTag(); ramEditalPintar(); };
    const peso = ramEl("select", "ram-peso"); peso.title = t("ram_tip_peso");
    [["", t("ram_peso_igual")], ["1", "★ 1"], ["2", "★ 2"], ["3", "★ 3"], ["4", "★ 4"], ["5", "★ 5"]].forEach(([v, rot]) => {
      const o = document.createElement("option"); o.value = v; o.textContent = rot; peso.append(o);
    });
    peso.value = l.peso === undefined || l.peso === null ? "" : String(l.peso);
    peso.onchange = () => { l.peso = peso.value; };
    const nota = ramEl("input", "ram-nota"); nota.type = "text"; nota.value = l.nota || ""; nota.maxLength = 160;
    nota.placeholder = t("ram_nota_ph"); nota.title = t("ram_tip_nota");
    nota.oninput = () => { l.nota = nota.value; };
    const sobe = ramEl("button", "btn-min", "▲"); sobe.type = "button"; sobe.title = t("ram_tip_sobe"); sobe.disabled = i === 0;
    sobe.onclick = () => { ramMover(i, -1); };
    const desce = ramEl("button", "btn-min", "▼"); desce.type = "button"; desce.title = t("ram_tip_desce"); desce.disabled = i === ramLinhas.length - 1;
    desce.onclick = () => { ramMover(i, 1); };
    const fora = ramEl("button", "btn-min btn-min-perigo", "✕"); fora.type = "button"; fora.title = t("ram_tip_apagar");
    fora.onclick = () => { ramLinhas.splice(i, 1); ramPintar(); flashBotao($("btnRamMais")); };
    lin.append(nome, peso, nota, sobe, desce, fora, tag);
    cx.append(lin);
  });
  try { ramEditalPintar(); } catch (e) {}
  ramAvisoApagar();
  ramPesosPintar();
  ramIaSemaforo();
  try { ramProblemasPintar(); } catch (e) {}
  try { const rd = $("btnRamLeiRedividir"); if (rd) rd.hidden = !(ramLinhas.length && String(ramTextoDaLei(ramCtx) || "").trim()); } catch (e) {}
}

/* =====================================================================
 * (v18.93.0) PROBLEMAS NOS RAMOS — e a correção pela IA
 *
 * O caso real (19/10): ramos criados mais de uma vez, e ramos iguais em tópicos vizinhos ("Extinção do crédito
 * tributário" em "Crédito tributário" E em "Suspensão, extinção e exclusão…"). O editor aponta, para o tópico aberto:
 *  · repetido / parecido — dois ramos do tópico com o mesmo nome, ou quase (os mesmos radicais);
 *  · em outro tópico — o ramo também é ramo de um tópico vizinho da mesma disciplina;
 *  · nome de tópico — o ramo tem o nome de outro tópico da disciplina.
 * E monta o pedido de correção: os ramos de agora, os dos tópicos vizinhos e os problemas; a IA devolve a lista
 * CORRIGIDA deste tópico, que passa pela mesma conferência (substituir / acrescentar) e só vale ao salvar.
 * ===================================================================== */
const RAM_PARECIDO = 0.75;
/* 1 = o mesmo nome. Senão, o maior entre a sobreposição dos radicais (Jaccard) e a CONTENÇÃO — um nome de 2+ radicais
 * todo dentro do outro ("Extinção do crédito" ⊂ "Extinção do crédito tributário"). soJaccard: só a sobreposição
 * (para comparar com nomes de TÓPICO, que estão contidos em quase todo ramo do próprio assunto). ignorar: radicais que
 * não distinguem nada ali (os do nome da disciplina: "tribut" em "Sistema Tributário" está em todo ramo). */
function ramSemelhanca(a, b, soJaccard, ignorar) {
  if (edRamoId(a) === edRamoId(b)) return 1;
  const tira = (S) => { if (ignorar) ignorar.forEach((w) => S.delete(w)); return S; };
  const A = tira(ramRadicais(a)), B = tira(ramRadicais(b));
  if (!A.size || !B.size) return 0;
  let c = 0;
  A.forEach((w) => { if (B.has(w)) c++; });
  const jac = c / (A.size + B.size - c);
  const menor = Math.min(A.size, B.size);
  return soJaccard || menor < 2 ? jac : Math.max(jac, c / menor);
}
function ramProblemas(texto, disciplina, topico, nomesAtuais) {
  let r = null;
  try { r = lerEdital(texto || ""); } catch (e) { return []; }
  const d = (r.disciplinas || []).find((x) => edRamoId(x.nome) === edRamoId(disciplina));
  const atuais = (nomesAtuais || edRamosDoTopico(texto || "", disciplina, topico).map((x) => x.nome)).map((s) => String(s || "").trim()).filter(Boolean);
  const out = [];
  const visto = new Set();
  /* um aviso por ramo e tópico vizinho (o 1º ramo parecido de lá basta para explicar) */
  const por = (p) => { const k = p.tipo + "|" + edRamoId(p.ramo) + "|" + (p.tipo === "outro_topico" ? "" : edRamoId(p.outro || "")) + "|" + edRamoId(p.topico || ""); if (!visto.has(k)) { visto.add(k); out.push(p); } };
  const ign = ramRadicais(disciplina);
  /* linhas "++" repetidas no TEXTO do edital (o leitor guarda uma só e avisa "ramo_repetido"): as do tópico são as que
   * ficam entre a linha dele e a próxima linha de tópico ou de disciplina. Ao salvar pelo editor, fica uma só. */
  const tp0 = d && d.topicos.find((x) => edRamoId(x.nome) === edRamoId(topico));
  if (tp0) {
    const marcos = [];
    (r.disciplinas || []).forEach((x) => { marcos.push(x.linha); x.topicos.forEach((y) => marcos.push(y.linha)); });
    const fim = Math.min(Infinity, ...marcos.filter((n) => n > tp0.linha));
    const vezes = new Map();
    (r.achados || []).filter((ac) => ac.tipo === "ramo_repetido" && ac.linha > tp0.linha && ac.linha < fim)
      .forEach((ac) => vezes.set(edRamoId(ac.txt), { nome: ac.txt, n: ((vezes.get(edRamoId(ac.txt)) || {}).n || 1) + 1 }));
    /* só enquanto o ramo continua na lista (tirado no editor, o aviso não tem mais objeto) */
    const ids = new Set(atuais.map(edRamoId));
    vezes.forEach((v, id) => { if (ids.has(id)) por({ tipo: "repetido_texto", ramo: v.nome, n: v.n }); });
  }
  for (let i = 0; i < atuais.length; i++) for (let j = i + 1; j < atuais.length; j++) {
    const s = ramSemelhanca(atuais[i], atuais[j], false, ign);
    if (edRamoId(atuais[i]) === edRamoId(atuais[j])) por({ tipo: "repetido", ramo: atuais[i], outro: atuais[j] });
    else if (s >= RAM_PARECIDO) por({ tipo: "parecido", ramo: atuais[i], outro: atuais[j] });
  }
  if (d) d.topicos.forEach((tp) => {
    if (edRamoId(tp.nome) === edRamoId(topico)) return;
    atuais.forEach((a) => {
      if (ramSemelhanca(a, tp.nome, true, ign) >= 0.8 || ramEhTopico(a, tp.nome, true, ign)) por({ tipo: "nome_de_topico", ramo: a, topico: tp.nome });
      (tp.ramos || []).forEach((rm) => { if (ramSemelhanca(a, rm.nome, false, ign) >= RAM_PARECIDO) por({ tipo: "outro_topico", ramo: a, topico: tp.nome, outro: rm.nome }); });
    });
  });
  /* (19.270.0) O RAMO-GUARDA-CHUVA: uma divisão da lei ("LIVRO I", "TÍTULO II") numa lista que também divide por assunto —
   * o assunto do "LIVRO I" é o dos outros ramos, e estudar os dois conta a mesma coisa duas vezes */
  if (typeof edRamosGuardaChuva === "function") {
    edRamosGuardaChuva(atuais.map((n) => ({ id: edRamoId(n), nome: n }))).forEach((id) => {
      const nome = atuais.find((n) => edRamoId(n) === id);
      if (nome) por({ tipo: "engloba", ramo: nome });
    });
  }
  /* (19.264.0) e os tópicos das OUTRAS disciplinas (só nome com 2+ radicais: "Conceitos" cai em qualquer matéria) */
  (r.disciplinas || []).forEach((od) => {
    if (d && od === d) return;
    (od.topicos || []).forEach((tp) => atuais.forEach((a) => {
      if (ramEhTopico(a, tp.nome, false, null)) por({ tipo: "nome_de_topico_outra", ramo: a, topico: tp.nome, disciplina: od.nome });
    }));
  });
  return out;
}
function ramProblemaTexto(p) {
  return t("ram_prob_" + p.tipo, { r: p.ramo, o: p.outro || "", t: p.topico || "", n: p.n || 2, d: p.disciplina || "" });
}

/* =====================================================================
 * (19.264.0) RAMOS FIÉIS AO EDITAL
 *
 * O caso real (12/12): ramos criados pela IA fugiam do edital, e alguns eram OUTROS tópicos do próprio edital — o mesmo
 * assunto contado duas vezes. Três defesas, todas sem IA:
 *  · a lista pode nascer do TEXTO do tópico: o edital costuma enumerar as partes ("Modelo relacional e álgebra relacional,
 *    Linguagem SQL - DDL e DML, Modelagem entidade-relacionamento (DER/MER)") — cada parte vira um ramo com as palavras
 *    do edital (com dois-pontos, "Licitações: modalidades, fases", cada parte leva o começo: "Licitações: fases");
 *  · ramo que é outro tópico do edital (de QUALQUER disciplina) não entra pela conferência; a revisão do plano aponta os
 *    que já estão no texto e tira a linha "++" (os que têm estudo marcado ficam, e o aviso diz onde);
 *  · quando o tópico enumera as partes, o ramo que não cita NADA do texto dele leva a etiqueta "fora do texto do edital".
 * ===================================================================== */
const RAM_EDITAL_MAX = 12;
/* os radicais sem os números ("9.784/1999" não diz de que assunto se trata) e COM as siglas ("IBS", "SQL", "DER" — curtas
 * demais para o radical comum, mas são elas que distinguem "Base de cálculo do IBS" de "Base de cálculo") */
function ramRadicaisSemNumero(s) {
  const r = ramRadicais(s);
  r.forEach((w) => { if (/^\d+$/.test(w)) r.delete(w); });
  (String(s || "").match(/\b[A-Z]{2,6}\b/g) || []).forEach((sg) => { if (!/^[IVXLC]+$/.test(sg)) r.add(sg.toLowerCase()); });
  return r;
}
/* "Modelo relacional e álgebra relacional" → 2 partes; "Direitos e garantias" → 1 (cada lado precisa de 2+ radicais) */
function ramDividirNoE(p) {
  const pedacos = p.split(/\s+e\s+/i);
  if (pedacos.length < 2) return [p];
  const out = [];
  let cur = pedacos[0];
  for (let k = 1; k < pedacos.length; k++) {
    const resto = pedacos.slice(k).join(" e ");
    if (ramRadicaisSemNumero(cur).size >= 2 && ramRadicaisSemNumero(pedacos[k]).size >= 2 && ramRadicaisSemNumero(resto).size >= 2) {
      out.push(cur); cur = pedacos[k];
    } else cur += " e " + pedacos[k];
  }
  out.push(cur);
  return out;
}
/* As partes que o próprio texto do tópico enumera (vírgula, ponto e vírgula, " e " entre dois assuntos), com as palavras
 * do edital. Parêntese não é cortado; pedaço sem assunto ("6º e 7º", "de 21 de junho de 1993") volta para o vizinho;
 * com dois-pontos ("Licitações: modalidades, fases"), cada parte leva o começo junto. Menos de 2 partes = [] (o
 * tópico não se divide pelo texto). */
function ramPartesDoTopico(nome) {
  let s = String(nome || "").replace(/\s+/g, " ").trim();
  if (!s) return [];
  let cab = "";
  const dp = s.search(/:(?!\d)/);
  if (dp > 0 && dp < s.length - 1) { cab = s.slice(0, dp).trim(); s = s.slice(dp + 1).trim(); }
  const pedacos = [];
  let prof = 0, cur = "";
  for (const ch of s) {
    if (ch === "(" || ch === "[") prof++;
    else if ((ch === ")" || ch === "]") && prof > 0) prof--;
    if (prof === 0 && (ch === "," || ch === ";")) { pedacos.push(cur); cur = ""; continue; }
    cur += ch;
  }
  pedacos.push(cur);
  /* pedaço sem assunto: junta ao anterior; o 1º sem assunto ("Arts. 5º") espera e vai na frente do seguinte */
  const juntos = [];
  let espera = "";
  pedacos.forEach((p) => {
    const x = p.trim();
    if (!x) return;
    const semAssunto = !ramRadicaisSemNumero(x).size || /^de\s+\d/i.test(x);
    if (semAssunto && juntos.length) juntos[juntos.length - 1] += ", " + x;
    else if (semAssunto) espera += (espera ? ", " : "") + x;
    else { juntos.push(espera ? espera + ", " + x : x); espera = ""; }
  });
  if (espera) { if (juntos.length) juntos[juntos.length - 1] += ", " + espera; else juntos.push(espera); }
  const partes = [];
  const vistos = new Set();
  juntos.forEach((p) => ramDividirNoE(p).forEach((x) => {
    let y = x.trim().replace(/^(e|ou)\s+/i, "").replace(/[\s.;:,]+$/, "").trim();
    if (!y) return;
    if (cab) y = cab + ": " + y;
    y = y.charAt(0).toUpperCase() + y.slice(1);
    const id = edRamoId(y);
    if (!id || vistos.has(id)) return;
    vistos.add(id);
    partes.push(y);
  }));
  return partes.length >= 2 ? partes.slice(0, RAM_EDITAL_MAX) : [];
}
/* o ramo toca o texto do tópico? Basta UMA palavra de assunto em comum: "Fato gerador – hipótese de incidência" detalha a
 * parte "Fato gerador" e está dentro; "Moratória", num tópico que só fala de "suspensão, extinção e exclusão", não cita
 * nada do edital — é detalhamento de fora (útil ou não: a pessoa confere). As palavras do nome da DISCIPLINA não contam
 * ("tributária" está em todo ramo de Direito Tributário). */
function ramNoTextoDoTopico(ramo, topico, disciplina) {
  const r = cqNormal(ramo), tp = cqNormal(topico);
  if (!r) return true;
  if (tp.indexOf(r) >= 0) return true;
  const ign = disciplina ? ramRadicais(disciplina) : new Set();
  const A = ramRadicaisSemNumero(ramo), B = ramRadicaisSemNumero(topico);
  let toca = false;
  A.forEach((w) => { if (B.has(w) && !ign.has(w)) toca = true; });
  return toca;
}
/* O ramo É outro tópico? A regra prefere deixar passar a acusar à toa (o que ela acusa é barrado e tirado do plano):
 *  · o mesmo nome (em outra disciplina, só com 2+ radicais: "Conceitos" cai em qualquer matéria);
 *  · fora isso, os dois precisam de 2+ radicais ("Bem de família" ≠ "Direito de família") e:
 *    - os radicais quase iguais (Jaccard ≥ 0,8): "LIVRO II — Do imposto seletivo" = "Imposto seletivo";
 *    - só na MESMA disciplina, as contenções: o TÓPICO todo dentro do ramo, com no máximo 1 radical a mais ("Imposto
 *      seletivo (IS)" = "Imposto seletivo"); ou o ramo todo dentro do tópico, que tem no máximo 2 radicais a mais
 *      ("Extinção do crédito tributário" ⊂ "Suspensão, extinção e exclusão do crédito tributário"). Entre disciplinas
 *      elas acusavam à toa ("Contratos administrativos" ⊂ "…atos CONTRA a ADMINIStração…"; "Conceitos fundamentais e
 *      princípios" ⊃ "Princípios fundamentais").
 * Na mesma disciplina os radicais do nome dela não contam (estão em tudo). A0, B0: radicais já calculados (opcional). */
function ramEhTopico(ramo, topico, mesmaDisc, ign, A0, B0) {
  return ramMesmoAssunto(ramNomeLido(ramo, ign, A0), ramNomeLido(topico, ign, B0), mesmaDisc);
}
/* (19.349.0) o que a comparação usa de um nome: o id, os radicais e os radicais sem os da disciplina (ign). Quem compara muitos
 * nomes lê cada um uma vez só: a revisão relia os mesmos nomes a cada par, e era o que mais demorava ao abrir um edital */
function ramNomeLido(nome, ign, R0) {
  const todos = R0 || ramRadicaisSemNumero(nome), sem = new Set(todos);
  if (ign) ign.forEach((w) => sem.delete(w));
  return { id: edRamoId(nome), todos, sem };
}
function ramMesmoAssunto(a, b, mesmaDisc) {
  if (a.id === b.id) return mesmaDisc || a.todos.size >= 2;
  const A = mesmaDisc ? a.sem : a.todos, B = mesmaDisc ? b.sem : b.todos;
  if (A.size < 2 || B.size < 2) return false;
  let c = 0;
  A.forEach((w) => { if (B.has(w)) c++; });
  if (c / (A.size + B.size - c) >= 0.8) return true;
  if (!mesmaDisc) return false;
  return (c === B.size && A.size - c <= 1) || (c === A.size && B.size - c <= 2);
}
/* o primeiro tópico do edital (fora o próprio) que o ramo repete: { topico, disciplina, mesma } ou null */
function ramTopicoQueORamoRepete(lido, disciplina, topico, nomeRamo) {
  const ds = (lido && lido.disciplinas) || [];
  const A = ramRadicaisSemNumero(nomeRamo);
  for (const d of ds) {
    const mesma = edRamoId(d.nome) === edRamoId(disciplina);
    const ign = mesma ? ramRadicais(d.nome) : null;
    for (const tp of d.topicos || []) {
      if (mesma && edRamoId(tp.nome) === edRamoId(topico)) continue;
      /* o próprio tópico do ramo já é aquele (o assunto em duas disciplinas): o ramo é parte dele, não cópia */
      if (ramEhTopico(topico, tp.nome, mesma, ign)) continue;
      if (ramEhTopico(nomeRamo, tp.nome, mesma, ign, A, null)) return { topico: tp.nome, disciplina: d.nome, mesma };
    }
  }
  return null;
}
/* todos os ramos do edital que repetem outro tópico: [{ ramo, linha, topicoDoRamo, disciplinaDoRamo, topico, disciplina,
 * estudado }]. estudado: o ramo tem marca própria no progresso (chave "disciplina›tópico›#id"). */
function ramRamosQueSaoTopicos(lido, progresso) {
  const ds = (lido && lido.disciplinas) || [];
  const tops = [];
  ds.forEach((d) => { const ign = ramRadicais(d.nome); (d.topicos || []).forEach((tp) => tops.push({ d, tp, n: ramNomeLido(tp.nome, ign) })); });
  const out = [];
  ds.forEach((d) => {
    const ign = ramRadicais(d.nome);
    (d.topicos || []).forEach((tp) => (tp.ramos || []).forEach((rm) => {
      const n = ramNomeLido(rm.nome, ign), meu = tops.find((o) => o.tp === tp);
      const achou = tops.find((o) => o.tp !== tp && ramMesmoAssunto(n, o.n, o.d === d) && !ramMesmoAssunto(meu.n, o.n, o.d === d));
      if (!achou) return;
      const chave = (d.nome + "›" + tp.nome).toLowerCase() + "›#" + rm.id;
      out.push({ ramo: rm.nome, id: rm.id, linha: rm.linha, topicoDoRamo: tp.nome, disciplinaDoRamo: d.nome,
        topico: achou.tp.nome, disciplina: achou.d.nome, estudado: !!(progresso && progresso[chave]) });
    }));
  });
  return out;
}
/* tira do texto as linhas "++" dos ramos que repetem outro tópico — só os SEM estudo marcado (o estudo não se perde) */
function edTirarRamosTopico(raw, progresso) {
  const texto = String(raw || "");
  const prog = progresso !== undefined ? progresso : (typeof edProgresso !== "undefined" ? edProgresso : null);
  let lido = null;
  try { lido = lerEdital(texto); } catch (e) { return texto; }
  const linhas = new Set(ramRamosQueSaoTopicos(lido, prog).filter((x) => !x.estudado && x.linha).map((x) => x.linha));
  if (!linhas.size) return texto;
  return texto.split("\n").filter((l, i) => !linhas.has(i + 1)).join("\n");
}
/* separa a lista que chega (da IA, da lei) em: fica / barrado (é outro tópico do edital) */
function ramFiltrarOutrosTopicos(ctx, nomes) {
  const ed = (typeof editais !== "undefined" ? editais : []).find((e) => ctx && e.id === ctx.editalId);
  let lido = null;
  try { lido = ed ? lerEdital(ed.texto || "") : null; } catch (e) { lido = null; }
  const fica = [], barrados = [];
  (nomes || []).forEach((x) => {
    const nome = typeof x === "string" ? x : x.nome;
    const rep = lido ? ramTopicoQueORamoRepete(lido, ctx.disciplina, ctx.topico, nome) : null;
    if (rep) barrados.push({ nome, topico: rep.topico, disciplina: rep.disciplina, mesma: rep.mesma, item: x });
    else fica.push(x);
  });
  return { fica, barrados };
}
function ramBarradosTexto(barrados) {
  if (!barrados.length) return "";
  const um = (b) => t(b.mesma ? "ram_barrado_um" : "ram_barrado_um_outra", { r: b.nome, t: b.topico, d: b.disciplina });
  return t("ram_barrados", { n: barrados.length, l: barrados.slice(0, 4).map(um).join("; ") + (barrados.length > 4 ? "…" : "") });
}
/* o botão "Tirar do texto do edital": acrescenta as partes que ainda não estão na lista (nem algo parecido) */
function ramProporDoEdital() {
  if (!ramCtx) return null;
  const partes = ramPartesDoTopico(ramCtx.topico);
  if (!partes.length) { $("ramMsg").textContent = t("ram_edital_nada"); return { partes, novos: 0 }; }
  const f = ramFiltrarOutrosTopicos(ramCtx, partes);
  let novos = 0;
  f.fica.forEach((p) => {
    if (ramLinhas.some((l) => edRamoId(l.nome) === edRamoId(p) || ramSemelhanca(l.nome, p) >= RAM_PARECIDO)) return;
    ramLinhas.push({ nome: p, peso: "", nota: "" }); novos++;
  });
  ramPintar();
  const msg = t("ram_edital_ok", { n: novos, d: partes.length }) + (f.barrados.length ? " " + ramBarradosTexto(f.barrados) : "");
  $("ramMsg").textContent = msg;
  if (novos) toastMsg(t("ram_edital_toast", { n: novos }), 3000);
  reg("RAMOS", "do texto do edital: " + novos + " novo(s) de " + partes.length + " parte(s)" + (f.barrados.length ? " · " + f.barrados.length + " barrado(s) (outro tópico)" : "") + " · " + ramCtx.topico);
  return { partes, novos, barrados: f.barrados };
}
/* o botão e a nota de origem do editor: quantas partes o texto enumera; e, quando enumera, quantos ramos estão fora dele */
function ramEditalPintar() {
  if (!ramCtx) return;
  const partes = ramPartesDoTopico(ramCtx.topico);
  const b = $("btnRamEdital");
  if (b) {
    b.disabled = !partes.length;
    b.textContent = partes.length ? t("ram_edital", { n: partes.length }) : t("ram_edital_sem");
    b.title = t(partes.length ? "ram_tip_edital" : "ram_tip_edital_sem");
  }
  const nota = $("ramOrigem");
  if (!nota) return;
  const nomes = ramLinhas.map((l) => String(l.nome || "").trim()).filter(Boolean);
  if (!nomes.length) { nota.hidden = true; nota.textContent = ""; return; }
  nota.hidden = false;
  if (!partes.length) { nota.className = "nota ram-origem"; nota.textContent = t("ram_origem_detalhe"); return; }
  const fora = nomes.filter((n) => !ramNoTextoDoTopico(n, ramCtx.topico, ramCtx.disciplina)).length;
  nota.className = "nota ram-origem" + (fora ? " fora" : " dentro");
  nota.textContent = fora ? t("ram_origem_fora", { n: nomes.length, f: fora }) : t("ram_origem_dentro", { n: nomes.length });
}
/* o quadro dos problemas no editor (repintado a cada mudança da lista) */
function ramProblemasPintar() {
  const box = $("ramProblemas");
  if (!box || !ramCtx) return [];
  const ed = (typeof editais !== "undefined" ? editais : []).find((e) => e.id === ramCtx.editalId);
  const ps = ed ? ramProblemas(ed.texto || "", ramCtx.disciplina, ramCtx.topico, ramLinhas.map((l) => l.nome)) : [];
  box.hidden = !ps.length;
  /* (19.271.0) guarda-chuva com lei à mão: "redividir pela lei" ao lado do problema */
  const rdE = $("btnRamRedividirEngloba");
  if (rdE) rdE.hidden = !(ps.some((p) => p.tipo === "engloba") && String(ramTextoDaLei(ramCtx) || "").trim() && !ramLeiBloqueada());
  const lista = $("ramProblemasLista");
  if (lista) {
    lista.innerHTML = "";
    ps.slice(0, 12).forEach((p) => lista.append(ramEl("li", "", ramProblemaTexto(p))));
    if (ps.length > 12) lista.append(ramEl("li", "nota", t("ram_prob_mais", { n: ps.length - 12 })));
  }
  if ($("ramProblemasTit")) $("ramProblemasTit").textContent = t("ram_prob_tit", { n: ps.length });
  return ps;
}
/* o pedido de correção: os ramos de agora (com peso e nota), os dos tópicos vizinhos e os problemas */
function ramPedidoCorrecao(ctx, linhas) {
  const ed = (typeof editais !== "undefined" ? editais : []).find((e) => e.id === ctx.editalId) || {};
  let r = null;
  try { r = lerEdital(ed.texto || ""); } catch (e) { r = { disciplinas: [] }; }
  const d = (r.disciplinas || []).find((x) => edRamoId(x.nome) === edRamoId(ctx.disciplina));
  const atuais = (linhas || []).filter((l) => String(l.nome || "").trim())
    .map((l) => "++ " + l.nome + (l.peso ? " :: " + l.peso : " :: 3") + (l.nota ? " :: " + l.nota : "")).join("\n");
  const irmaos = d ? d.topicos.filter((tp) => edRamoId(tp.nome) !== edRamoId(ctx.topico))
    .map((tp) => "- " + tp.nome + ((tp.ramos || []).length ? ": " + tp.ramos.map((x) => x.nome).join("; ") : "")).join("\n") : "";
  const ps = ramProblemas(ed.texto || "", ctx.disciplina, ctx.topico, (linhas || []).map((l) => l.nome));
  return t("ram_prompt_corrigir", {
    t: ctx.topico, d: ctx.disciplina, c: ed.nome || "—",
    atuais: atuais || t("ram_prompt_nenhum"),
    irmaos: irmaos || "—",
    problemas: ps.length ? ps.map((p) => "- " + ramProblemaTexto(p)).join("\n") : t("ram_corr_sem_prob"),
  });
}
async function ramPedirCorrecaoIA() {
  if (!ramCtx) return null;
  const pedido = ramPedidoCorrecao(ramCtx, ramLinhas);
  if ($("ramCaminhos")) $("ramCaminhos").open = true;
  if ($("ramIaPasso1")) { $("ramIaPasso1").className = "ednovo-passo feito"; $("ramIaBox").className = "ednovo-passo ativo"; }
  const ver = $("ramPedidoTxt");
  if (ver) ver.value = pedido;
  const msg = $("ramProblemasMsg");
  try {
    await navigator.clipboard.writeText(pedido);
    if (msg) msg.textContent = t("ram_corr_copiado");
    if (ver) ver.hidden = true;
  } catch (e) {
    if (msg) msg.textContent = t("ram_ia_copie_manual");
    if (ver) ver.hidden = false;
  }
  try { reg("RAMOS", "pedido de correção dos ramos copiado", ramCtx.topico); } catch (e) {}
  return pedido;
}

/* "Pesos pelas minhas questões" não cria ramos: só aparece com ramos na lista e diz do que precisa */
function ramPesosPintar() {
  const lin = $("ramPesosLin");
  if (!lin || !ramCtx) return;
  lin.hidden = !ramLinhas.length;
  let n = 0;
  try { n = ramTextosDoTopico(ramCtx.chave).length; } catch (e) { n = 0; }
  const pr = $("ramPesosPrecisa");
  pr.textContent = n ? t("ram_pesos_precisa_ok", { n }) : t("ram_pesos_precisa_sem");
  pr.className = "ram-precisa " + (n ? "ok" : "falta");
  $("btnRamPesos").disabled = !n;
}

/* Q0 — "Ao salvar, sai: «X» (2 cartões vão para o geral do tópico; a marca de estudado fica guardada)". Sem travar o
 * salvar (o desfazer existe): é para a pessoa ver o que está ligado ao ramo antes de tirá-lo. */
function ramAvisoApagar() {
  const el = $("ramAvisoApagar");
  if (!el || !ramCtx) return "";
  const ficam = new Set(ramLinhas.map((l) => l.idOrig).filter(Boolean));
  const saem = (ramCtx.originais || []).filter((r) => !ficam.has(r.id));
  if (!saem.length) { el.hidden = true; el.textContent = ""; return ""; }
  const ed = (typeof editais !== "undefined" ? editais : []).find((e) => e.id === ramCtx.editalId) || {};
  const tKey = (ramCtx.disciplina + "›" + ramCtx.topico).toLowerCase();
  let mat = {};
  try { mat = ramMaterialDoTopico(ramCtx.chave, saem); } catch (e) { mat = {}; }
  const partes = saem.map((r) => {
    const nC = (mat[r.id] || {}).cartoes || 0;
    const marca = !!((ed.progresso || {})[tKey + "›#" + r.id]);
    const o = [];
    if (nC) o.push(t("ram_apagar_cartoes", { n: nC }));
    if (marca) o.push(t("ram_apagar_marca"));
    return "«" + r.nome + "»" + (o.length ? " (" + o.join("; ") + ")" : "");
  });
  el.textContent = t("ram_apagar_aviso", { l: partes.join(", ") });
  el.hidden = false;
  return el.textContent;
}

function ramMover(i, d) {
  const j = i + d;
  if (j < 0 || j >= ramLinhas.length) return;
  const x = ramLinhas[i]; ramLinhas[i] = ramLinhas[j]; ramLinhas[j] = x;
  ramPintar();
}

/* ctx: { editalId, disciplina, topico, chave, depois() } */
function ramAbrirEditor(ctx) {
  const ed = (typeof editais !== "undefined" ? editais : []).find((e) => e.id === ctx.editalId);
  if (!ed) return false;
  ramCtx = ctx;
  try {
    ctx.leiCands = ramLeisCandidatas(ctx.chave, ctx.topico);
    const pad = ramLeiPadrao(ctx.leiCands);
    ctx.leiId = pad.id; ctx.leiTrocada = pad.trocada;
  } catch (e) { ctx.leiCands = []; ctx.leiId = ""; ctx.leiTrocada = false; }
  if ($("ramLeiMesmo")) $("ramLeiMesmo").checked = false;
  if ($("ramLeiPrev")) $("ramLeiPrev").hidden = true;
  ctx.originais = edRamosDoTopico(ed.texto || "", ctx.disciplina, ctx.topico).map((r) => ({ id: r.id, nome: r.nome }));
  ramLinhas = edRamosDoTopico(ed.texto || "", ctx.disciplina, ctx.topico).map((r) => ({
    idOrig: r.id, nome: r.nome, peso: r.herdado ? "" : (r.abs > 0 ? r.abs + (r.unidade === "p" ? "p" : "q") : String(r.peso)), nota: r.nota || "" }));
  /* (v18.78.0) quem abriu pode trazer nomes para acrescentar (os ramos que a IA sugeriu no resumo): entram no fim, para
   * conferir nome e peso antes de salvar; o que já existe não se repete */
  (ctx.acrescentar || []).forEach((nome) => {
    const n = String(nome || "").trim();
    if (n && !ramLinhas.some((l) => edRamoId(l.nome) === edRamoId(n))) ramLinhas.push({ nome: n, peso: "", nota: "" });
  });
  $("ramTit").textContent = t("ram_titulo", { t: ctx.topico });
  $("ramMsg").textContent = "";
  $("ramColar").value = "";
  if ($("ramPedidoTxt")) { $("ramPedidoTxt").hidden = true; $("ramPedidoTxt").value = ""; }
  if ($("ramIaMsg")) $("ramIaMsg").textContent = "";
  if ($("ramIaPasso1")) { $("ramIaPasso1").className = "ednovo-passo"; $("ramIaBox").className = "ednovo-passo"; }
  /* a lei é opcional para a IA: o índice só vai junto, de saída, quando a lei bate com o nome do tópico */
  if ($("ramIaComLei")) { const c0 = (ctx.leiCands || []).find((x) => x.id === ctx.leiId); $("ramIaComLei").checked = !!(c0 && c0.combina === true); }
  const cam = $("ramCaminhos");
  if (cam) { cam.open = !ramLinhas.length; $("ramCaminhosSum").textContent = t(ramLinhas.length ? "ram_cam_sum_mais" : "ram_cam_sum_vazio"); }
  ramPintar();
  ramLeiPintar();
  ramIaSemaforo();
  /* (19.271.0) com lei que bate, o caminho da lei vem primeiro — e aberto quando não há ramos ou há guarda-chuva */
  if (ramLeiPrimeiroPintar() && cam && (!ramLinhas.length || ramProblemasPintar().some((p) => p.tipo === "engloba"))) cam.open = true;
  abrirModal("dlgRamos");
  return true;
}

/* a caixa "Lei usada para o índice": escolha, alerta e prévia */
function ramLeiEscolhida() {
  const c = ramCtx && (ramCtx.leiCands || []).find((x) => x.id === ramCtx.leiId);
  return c || null;
}
/* lei que NÃO bate com o nome do tópico só serve depois de a pessoa ver o texto e marcar "usar mesmo assim" */
function ramLeiBloqueada() {
  const c = ramLeiEscolhida();
  return !!c && c.combina === false && !($("ramLeiMesmo") && $("ramLeiMesmo").checked);
}
function ramLeiPintar() {
  if (!ramCtx) return;
  const cands = ramCtx.leiCands || [];
  const box = $("ramLeiBox");
  if (box) box.hidden = !cands.length;
  const sel = $("ramLeiSel");
  if (sel) {
    sel.innerHTML = "";
    /* "nenhuma" está sempre na lista: a lei é opcional, dá para desistir dela */
    const o0 = document.createElement("option"); o0.value = ""; o0.textContent = t("ram_lei_nenhuma"); sel.append(o0);
    cands.forEach((c) => {
      const o = document.createElement("option");
      o.value = c.id;
      o.textContent = c.nome + (c.combina === true ? " ✓" : c.combina === false ? " ⚠" : "") + (c.doTopico ? "" : " · " + t("ram_lei_de_fora"));
      sel.append(o);
    });
    sel.value = ramCtx.leiId;
  }
  const c = ramLeiEscolhida();
  const av = $("ramLeiAviso");
  if (av) {
    av.textContent = !c ? "" : c.combina === false ? t("ram_lei_nao_combina", { t: ramCtx.topico, l: c.nome })
      : (ramCtx.leiTrocada && c.combina === true ? t("ram_lei_trocada", { l: c.nome }) : (c.combina === true ? t("ram_lei_combina", { l: c.nome }) : ""));
    av.className = "nota" + (c && c.combina === false ? " ger-np-erro" : "");
  }
  if ($("ramLeiMesmoLinha")) $("ramLeiMesmoLinha").hidden = !(c && c.combina === false);
  const fixar = $("btnRamLeiFixar");
  if (fixar) fixar.hidden = !c || c.atual || c.id === "__topico";
  const tem = String(ramTextoDaLei(ramCtx) || "").trim().length > 0;
  $("btnRamLei").disabled = !tem;
  if ($("ramLeiSemNada")) $("ramLeiSemNada").hidden = !!cands.length;
  const pr = $("ramLeiPrecisa");
  if (pr) {
    pr.textContent = !cands.length ? t("ram_lei_precisa_sem") : tem && c ? t("ram_lei_precisa_ok", { l: c.nome }) : t("ram_lei_precisa_escolher");
    pr.className = "ram-precisa " + (tem ? "ok" : "falta");
  }
  ramIaComLeiPintar();
  dicasDosBotoes(Object.assign({}, RAM_DICAS, { btnRamLei: tem ? "ram_tip_lei" : "ram_tip_lei_sem", btnRamEdital: ramPartesDoTopico(ramCtx.topico).length ? "ram_tip_edital" : "ram_tip_edital_sem" }));
  const prev = $("ramLeiPrev");
  if (prev && !prev.hidden) ramLeiPintarPrevia();
}
/* "mandar junto o índice" (opcional): some sem leis; desligada com "(nenhuma)"; avisa quando a lei não bate */
function ramIaComLeiPintar() {
  const lin = $("ramIaComLeiLin");
  if (!lin || !ramCtx) return;
  lin.hidden = !(ramCtx.leiCands || []).length;
  const c = ramLeiEscolhida();
  const cx = $("ramIaComLei");
  cx.disabled = !c;
  if (!c) cx.checked = false;
  $("ramIaComLeiRot").textContent = c ? t("ram_ia_comlei", { l: c.nome }) + (ramLeiBloqueada() ? " " + t("ram_ia_comlei_trava") : "") : t("ram_ia_comlei_sem");
}
function ramLeiPintarPrevia() {
  const prev = $("ramLeiPrev");
  if (!prev || !ramCtx) return;
  const x = ramLeiResumo(ramTextoDaLei(ramCtx));
  const c = ramLeiEscolhida();
  $("ramLeiPrevCab").textContent = t("ram_lei_prev_cab", { l: c ? c.nome : "—", a: x.artigos, d: x.divisoes, k: Math.round(x.tamanho / 1000) })
    + (x.alteradora ? " " + t("ram_lei_prev_alteradora") : "")
    + (x.ramos.length ? " " + t("ram_lei_prev_indice", { r: x.ramos.slice(0, 4).map((r) => r.nome).join("; ") + (x.ramos.length > 4 ? "…" : "") }) : " " + t("ram_lei_prev_sem_indice"));
  $("ramLeiPrevTexto").textContent = x.inicio + (x.tamanho > x.inicio.length ? "\n…" : "");
}
function ramLeiTrocar(id) {
  if (!ramCtx) return;
  ramCtx.leiId = id; ramCtx.leiTrocada = false;
  if ($("ramLeiMesmo")) $("ramLeiMesmo").checked = false;
  ramLeiPintar();
}
function ramLeiVer() {
  const prev = $("ramLeiPrev");
  if (!prev) return;
  prev.hidden = !prev.hidden;
  if (!prev.hidden) ramLeiPintarPrevia();
}
/* guarda a escolha como a lei do tópico (liga a lei ao tópico e a torna a preferida dele) */
function ramLeiFixar() {
  const c = ramLeiEscolhida();
  if (!c || !ramCtx || c.id === "__topico") return false;
  leiLigar(c.id, ramCtx.chave);
  /* o ponteiro mora no registro do tópico; sem registro, ele nasce aqui — sem ele a "lei do tópico" continua sendo a
   * primeira da lista em ordem alfabética, que era justamente o defeito */
  if (typeof matResumos !== "undefined") {
    const ed = (typeof editais !== "undefined" ? editais : []).find((e) => e.id === ramCtx.editalId) || {};
    const antigo = matResumos[ramCtx.chave] || { disciplina: ramCtx.disciplina, topico: ramCtx.topico, concurso: ed.nome || "", criado: new Date().toISOString() };
    matResumos[ramCtx.chave] = Object.assign({}, antigo, { leiId: c.id, tocado: new Date().toISOString() });
    try { matSalvar(); } catch (e) {}
  }
  ramCtx.leiCands = ramLeisCandidatas(ramCtx.chave, ramCtx.topico);
  ramCtx.leiId = c.id;
  ramLeiPintar();
  $("ramMsg").textContent = t("ram_lei_fixada", { l: c.nome });
  return true;
}

/* acrescenta (nunca substitui) os ramos propostos pela lei: o que a pessoa já tem fica como está.
 * (19.271.0) modo "redividir": a lista passa a ser a da árvore da lei — o ramo que já existia com o mesmo nome continua
 * sendo ele (marcas, questões e cartões ficam), com a faixa e o peso novos; os que saem aparecem no aviso de antes de
 * salvar (ramAvisoApagar), e nada é gravado antes do "Salvar". O peso vem das suas questões de prova quando há dados. */
function ramProporDaLei(modo) {
  if (!ramCtx) return null;
  if (ramLeiBloqueada()) { $("ramMsg").textContent = t("ram_lei_bloqueada"); return { ramos: [], cortou: 0, divisoes: 0, bloqueada: true }; }
  let inc = {};
  try {
    const idLei = ramCtx.leiId || ((typeof leiDoTopicoAtual === "function" ? leiDoTopicoAtual(ramCtx.chave) : null) || {}).id || "";
    inc = ramIncidenciaDaLei(idLei);
  } catch (e) { inc = {}; }
  const s = ramSugerirDaLei(ramTextoDaLei(ramCtx), { incidencia: inc });
  if (!s.ramos.length) { $("ramMsg").textContent = t("ram_lei_nada"); return s; }
  /* (19.264.0) título da lei que é outro tópico do edital não vira ramo */
  const fl = ramFiltrarOutrosTopicos(ramCtx, s.ramos);
  s.barrados = fl.barrados;
  const redividir = modo === "redividir" && ramLinhas.length > 0;
  let novos = 0, mantidos = 0, saem = 0;
  if (redividir) {
    const antes = new Map(ramLinhas.map((l) => [edRamoId(l.nome), l]));
    ramLinhas = fl.fica.map((r) => {
      const v = antes.get(edRamoId(r.nome));
      if (v) { mantidos++; antes.delete(edRamoId(r.nome)); return Object.assign({}, v, { peso: r.peso, nota: r.nota }); }
      novos++;
      return { nome: r.nome, peso: r.peso, nota: r.nota };
    });
    saem = antes.size;
  } else {
    const tem = new Set(ramLinhas.map((l) => edRamoId(l.nome)));
    fl.fica.forEach((r) => {
      if (tem.has(edRamoId(r.nome))) return;
      ramLinhas.push({ nome: r.nome, peso: r.peso, nota: r.nota }); tem.add(edRamoId(r.nome)); novos++;
    });
  }
  ramPintar();
  $("ramMsg").textContent = (redividir ? t("ram_lei_redividiu", { n: ramLinhas.length, m: mantidos, s: saem }) : t("ram_lei_ok", { n: novos, d: s.ramos.length }))
    + " " + t(s.base === "dados" ? "ram_lei_base_dados" : "ram_lei_base_tamanho")
    + (s.juntou ? " " + t("ram_lei_juntou", { n: s.juntou }) : "")
    + (fl.barrados.length ? " " + ramBarradosTexto(fl.barrados) : "");
  s.novos = novos; s.mantidos = mantidos; s.saem = saem; s.redividiu = redividir;
  try { reg("RAMOS", redividir ? "ramos redivididos pela árvore da lei" : "ramos propostos pela árvore da lei", ramCtx.topico + " · " + ramLinhas.length + " ramos · peso: " + s.base + (s.juntou ? " · " + s.juntou + " juntadas em Demais" : "")); } catch (e) {}
  return s;
}
/* (19.271.0) o caminho da lei vem PRIMEIRO (e aberto) quando o tópico tem lei que bate com o nome; o "redividir" aparece
 * com ramos na lista; no aviso de guarda-chuva, o mesmo "redividir" ao lado do problema */
function ramLeiPrimeiroPintar() {
  if (!ramCtx) return false;
  const c = ramLeiEscolhida();
  const tem = String(ramTextoDaLei(ramCtx) || "").trim().length > 0;
  const primeiro = !!(c && c.combina !== false && tem);
  const cam = $("ramCaminhos"), cl = $("ramCamLei"), ci = $("ramCamIa");
  if (cam && cl && ci) {
    try { if (primeiro) cam.insertBefore(cl, ci); else cam.insertBefore(ci, cl); } catch (e) {}
    cl.classList.toggle("ram-cam-primeiro", primeiro);
  }
  const rd = $("btnRamLeiRedividir");
  if (rd) rd.hidden = !(tem && ramLinhas.length);
  return primeiro;
}

/* dá peso aos ramos SEM peso (igual) pelo que a pessoa já registrou; os que ela pesou ficam como estão */
function ramPesosDosRegistros() {
  if (!ramCtx) return null;
  const textos = ramTextosDoTopico(ramCtx.chave);
  if (!textos.length) { $("ramMsg").textContent = t("ram_pesos_nada"); return { textos: 0, aplicados: 0 }; }
  const res = ramPesosPorRegistros(ramLinhas.map((l) => l.nome), textos);
  let aplicados = 0, jaTinham = 0, semIndicio = 0;
  ramLinhas.forEach((l, i) => {
    const x = res[i];
    if (!x.peso) { semIndicio++; return; }
    if (String(l.peso || "") !== "") { jaTinham++; return; }
    l.peso = x.peso; aplicados++;
  });
  ramPintar();
  const divergencias = ramDivergencias(ramLinhas, res);
  $("ramMsg").textContent = t("ram_pesos_ok", { a: aplicados, n: textos.length, s: semIndicio, j: jaTinham })
    + (divergencias.length ? " " + t("ram_pesos_diverg", { l: divergencias.map((d) => d.nome + " (★" + d.meu + " → " + d.sugerido + ")").join("; ") }) : "");
  return { textos: textos.length, aplicados, semIndicio, jaTinham, res, divergencias };
}

/* copia o pedido para a IA e abre a caixa onde se cola a resposta */
async function ramPedirIA() {
  if (!ramCtx) return null;
  /* a lei que não bate com o tópico não trava a IA: o pedido sai sem o índice dela */
  const comLei = !!($("ramIaComLei") && $("ramIaComLei").checked);
  const trava = comLei && ramLeiBloqueada();
  const semIndice = !comLei || trava;
  const pedido = ramPedidoIA(ramCtx, ramLinhas.map((l) => String(l.nome || "").trim()).filter(Boolean), { semIndice });
  const msg = $("ramIaMsg") || $("ramMsg");
  if ($("ramIaPasso1")) { $("ramIaPasso1").className = "ednovo-passo feito"; $("ramIaBox").className = "ednovo-passo ativo"; }
  /* o pedido fica à vista numa caixa SÓ DE LEITURA — nunca na caixa da resposta (lá ele virava ramos falsos) */
  const ver = $("ramPedidoTxt");
  if (ver) { ver.value = pedido; }
  try {
    await navigator.clipboard.writeText(pedido);
    msg.textContent = t(trava ? "ram_ia_copiado_sem_indice" : "ram_ia_copiado");
    if (ver) ver.hidden = true;
  } catch (e) {
    msg.textContent = t("ram_ia_copie_manual");
    if (ver) ver.hidden = false;
  }
  return pedido;
}

/* confere a resposta colada e ACRESCENTA ao editor só o que é novo; o que a pessoa já tem não é tocado */
/* (v18.92.0) A LISTA CHEGA E O TÓPICO JÁ TEM RAMOS: o que fazer com os atuais. Só se pergunta quando a escolha muda algo
 * — quando ramos ATUAIS ficariam de fora da lista nova. Lista igual (nada novo) ou só com acréscimos: segue sem pergunta. */
function ramCompararLista(texto) {
  const r = ramLerRespostaIA(texto);
  /* (19.264.0) o que é outro tópico do edital não vai entrar: não conta como "novo" na pergunta */
  if (ramCtx && r.ramos.length) r.ramos = ramFiltrarOutrosTopicos(ramCtx, r.ramos).fica;
  const atuais = ramLinhas.filter((l) => String(l.nome || "").trim());
  if (r.ehPedido || !r.ramos.length || !atuais.length) return { perguntar: false, r, atuais: atuais.length, novos: r.ramos.length, saem: 0 };
  const idsNovos = new Set(r.ramos.map((x) => edRamoId(x.nome)));
  const idsAt = new Set(atuais.map((l) => edRamoId(l.nome)));
  const novos = r.ramos.filter((x) => !idsAt.has(edRamoId(x.nome))).length;
  const saem = atuais.filter((l) => !idsNovos.has(edRamoId(l.nome))).length;
  return { perguntar: saem > 0, r, atuais: atuais.length, novos, saem };
}
async function ramPerguntarModoLista(texto) {
  const c = ramCompararLista(texto);
  if (!c.perguntar) return "acrescentar";
  const v = await uiEscolha(t("ram_lista_pergunta", { n: c.atuais, m: c.r.ramos.length, s: c.saem, k: c.novos }), [
    { rot: t("ram_lista_acrescentar", { k: c.novos }), valor: "acrescentar", classe: "btn-verde" },
    { rot: t("ram_lista_substituir", { s: c.saem }), valor: "substituir", classe: "btn-cinza" },
    { rot: t("cancel_btn"), valor: "cancelar", classe: "btn-cinza" }]);
  return v || "cancelar";
}
/* sem pergunta a fazer, conferir é imediato (como sempre foi); só a pergunta espera a resposta */
function ramConferirComPergunta() {
  if (!ramCompararLista($("ramColar").value).perguntar) return ramConferirIA("acrescentar");
  return ramPerguntarModoLista($("ramColar").value).then((modo) => {
    if (modo === "cancelar") { $("ramMsg").textContent = t("ram_lista_cancelado"); return null; }
    return ramConferirIA(modo);
  });
}
function ramConferirIA(modo) {
  if (!ramCtx) return null;
  const r = ramLerRespostaIA($("ramColar").value);
  if (r.ehPedido) { $("ramMsg").textContent = t("ram_ia_eh_pedido"); return r; }
  if (!r.ramos.length) { $("ramMsg").textContent = t("ram_ia_nada"); return r; }
  /* (19.264.0) o ramo que é OUTRO tópico do edital não entra: o assunto seria estudado (e contado) duas vezes */
  const filtro = ramFiltrarOutrosTopicos(ramCtx, r.ramos);
  r.barrados = filtro.barrados;
  if (filtro.barrados.length) {
    r.ramos = filtro.fica;
    reg("RAMOS", "conferência: " + filtro.barrados.length + " ramo(s) barrado(s) por serem outro tópico do edital · " + filtro.barrados.map((b) => b.nome + " = " + b.topico).join("; "));
    if (!r.ramos.length) { $("ramMsg").textContent = ramBarradosTexto(filtro.barrados); return r; }
  }
  const barr = filtro.barrados.length ? " " + ramBarradosTexto(filtro.barrados) : "";
  /* SUBSTITUIR: fica só a lista nova; o ramo de mesmo nome leva o que era dele (id de origem, peso e nota se a lista não
   * trouxer); os que saem são apagados ao salvar — o editor avisa, e o salvar tem desfazer */
  if (modo === "substituir") {
    const antes = ramLinhas.filter((l) => String(l.nome || "").trim());
    const saem = antes.filter((l) => !r.ramos.some((x) => edRamoId(x.nome) === edRamoId(l.nome))).length;
    ramLinhas = r.ramos.map((x) => {
      const at = antes.find((l) => edRamoId(l.nome) === edRamoId(x.nome));
      const lin = { nome: x.nome, peso: x.peso || (at ? at.peso : ""), nota: x.nota || (at ? at.nota : "") };
      if (at && at.idOrig) lin.idOrig = at.idOrig;
      return lin;
    });
    ramPintar();
    $("ramMsg").textContent = t("ram_lista_substituida", { n: ramLinhas.length, s: saem }) + barr;
    r.novos = r.ramos.length; r.jaExistiam = 0; r.substituiu = saem;
    return r;
  }
  const tem = new Set(ramLinhas.map((l) => edRamoId(l.nome)));
  let novos = 0, ja = 0;
  r.ramos.forEach((x) => {
    if (tem.has(edRamoId(x.nome))) { ja++; return; }
    ramLinhas.push({ nome: x.nome, peso: x.peso, nota: x.nota }); tem.add(edRamoId(x.nome)); novos++;
  });
  ramPintar();
  const avisos = r.avisos.filter((a) => /peso|ramo_repetido|ramo_sem_nome/.test(a)).length;
  $("ramMsg").textContent = t("ram_ia_ok", { n: novos, j: ja, i: r.ignoradas, a: avisos }) + (r.cortou ? " " + t("ram_lei_cortou", { c: r.cortou }) : "") + barr;
  r.novos = novos; r.jaExistiam = ja;
  return r;
}

/* O SEMÁFORO do passo 2, a cada tecla: vazio · é o pedido · sem linhas de ramo · nada novo · N novos para acrescentar */
function ramIaEstado(texto, linhas) {
  if (!String(texto || "").trim()) return { est: "vazio", msg: t("ram_ia_sem_vazio"), novos: 0 };
  const r = ramLerRespostaIA(texto);
  if (r.ehPedido) return { est: "erro", msg: t("ram_ia_eh_pedido"), novos: 0 };
  if (!r.ramos.length) return { est: "atencao", msg: t("ram_ia_nada"), novos: 0 };
  const tem = new Set((linhas || []).map((l) => edRamoId(l.nome)));
  /* (19.264.0) os que são outro tópico do edital não vão entrar: o semáforo já diz quantos */
  const barr = ramCtx ? ramFiltrarOutrosTopicos(ramCtx, r.ramos).barrados : [];
  const idsBarr = new Set(barr.map((b) => edRamoId(b.nome)));
  const notaBarr = barr.length ? " " + t("ram_ia_sem_barrados", { b: barr.length }) : "";
  let novos = 0;
  r.ramos.forEach((x) => { const id = edRamoId(x.nome); if (!tem.has(id) && !idsBarr.has(id)) { novos++; tem.add(id); } });
  if (!novos) return { est: "atencao", msg: t("ram_ia_sem_nada_novo", { r: r.ramos.length }) + notaBarr, novos: 0 };
  return { est: barr.length ? "atencao" : "ok", novos,
    msg: t("ram_ia_sem_ok", { r: r.ramos.length, n: novos, j: r.ramos.length - novos - barr.length }) + notaBarr + (r.ignoradas ? " " + t("ram_ia_sem_ignoradas", { i: r.ignoradas }) : "") };
}
function ramIaSemaforo() {
  const sem = $("ramIaSem");
  if (!sem) return null;
  const e = ramIaEstado($("ramColar").value, ramLinhas);
  sem.className = "ednovo-sem sem-" + e.est;
  $("ramIaSemIco").textContent = e.est === "ok" ? "✓" : e.est === "erro" ? "✕" : e.est === "atencao" ? "!" : "○";
  $("ramIaSemTxt").textContent = e.msg;
  const b = $("btnRamConferir");
  b.disabled = e.est !== "ok";
  b.textContent = e.est === "ok" ? t("ram_ia_acrescentar_n", { n: e.novos }) : t("ram_ia_conferir");
  return e;
}

function ramAdicionar() {
  ramLinhas.push({ nome: "", peso: "", nota: "" });
  ramPintar();
  try { const ins = achar1($("ramLista"), "ram-nome"); if (ins) ins.focus(); } catch (e) {}
}
function achar1(cx, cls) {
  const l = Array.from((cx && cx.children) || []);
  const ultimo = l[l.length - 1];
  return ultimo ? Array.from(ultimo.children || []).find((x) => String(x.className || "").indexOf(cls) >= 0) : null;
}

function ramSalvar() {
  if (!ramCtx) return null;
  const r = ramAplicar(ramCtx, ramLinhas);
  if (!r.ok) { $("ramMsg").textContent = t("ram_erro"); return r; }
  $("dlgRamos").close();
  const ctxS = ramCtx;
  const depois = ramCtx.depois; ramCtx = null;
  /* (v18.92.0) o resumo (e a ficha) abertos neste tópico passam a mostrar os ramos na hora */
  try { if (typeof matRamosRecarregar === "function") matRamosRecarregar(ctxS.disciplina, ctxS.topico); } catch (e) {}
  /* (19.199.0) e o pedido do resumo pela IA aberto no mesmo tópico (quando não foi ele que abriu o editor: aí é o "depois") */
  try { if (typeof depois !== "function" && typeof riaRamosRecarregar === "function") riaRamosRecarregar(ctxS.disciplina, ctxS.topico); } catch (e) {}
  if (typeof depois === "function") depois(r);
  return r;
}

if (typeof document !== "undefined" && $("btnRamSalvar")) {
  $("btnRamMais").onclick = ramAdicionar;
  $("btnRamLei").onclick = () => ramProporDaLei();
  if ($("btnRamEdital")) $("btnRamEdital").onclick = ramProporDoEdital;
  if ($("ramLeiSel")) {
    $("ramLeiSel").onchange = () => ramLeiTrocar($("ramLeiSel").value);
    $("btnRamLeiVer").onclick = ramLeiVer;
    $("btnRamLeiFixar").onclick = ramLeiFixar;
    $("ramLeiMesmo").onchange = () => ramLeiPintar();
  }
  $("btnRamIa").onclick = ramPedirIA;
  $("btnRamPesos").onclick = ramPesosDosRegistros;
  $("btnRamConferir").onclick = () => ramConferirComPergunta();
  if ($("btnRamCorrigirIA")) $("btnRamCorrigirIA").onclick = () => ramPedirCorrecaoIA();
  if ($("btnRamLeiRedividir")) $("btnRamLeiRedividir").onclick = () => ramProporDaLei("redividir");
  if ($("btnRamRedividirEngloba")) $("btnRamRedividirEngloba").onclick = () => ramProporDaLei("redividir");
  $("ramColar").oninput = ramIaSemaforo;
  $("btnRamSalvar").onclick = ramSalvar;
  $("btnRamFechar").onclick = () => $("dlgRamos").close();
}

/* =====================================================================
 * (19.142.0) O RAMO DE CADA CARTÃO — quando ele chega sem a etiqueta ram_
 *
 * O RELATO: 35 cartões salvos no tópico pela bancada, e cada ramo dizia "nenhum ainda neste ramo (o tópico tem 35)" —
 * a ficha e a agenda contam os cartões do ramo pela etiqueta ram_, e o "Salvar neste tópico" gravava sem ela.
 * Duas portas, uma regra só:
 *  · ao salvar num tópico com ramos, cada cartão sem ram_ ganha o ramo sugerido (o tópico-alvo pode já trazer um ramo);
 *  · na ficha, "Distribuir pelos ramos" faz o mesmo com os cartões que já estão no tópico sem ramo.
 * A SUGESTÃO: o título do cartão diz o ramo quase sempre ("CTN > Suspensão da Exigibilidade > Moratória"): cada pedaço
 * do título, do último ao primeiro, é comparado com o nome dos ramos; sem isso, as palavras da pergunta e da resposta
 * (a mesma régua das questões: a maioria dos radicais do nome do ramo). Empate ou nada claro = fica no geral do tópico.
 * ===================================================================== */

/* os ramos de um tópico no edital: o aberto primeiro, depois os outros; [] quando o tópico não tem ramos */
function ramRamosDoTopico(disciplina, topico) {
  const lista = typeof editais !== "undefined" && Array.isArray(editais) ? editais.slice() : [];
  const aberto = typeof edAberto === "function" && edAberto() ? String(edAberto().id) : "";
  lista.sort((a, b) => (String(a.id) === aberto ? -1 : 0) - (String(b.id) === aberto ? -1 : 0));
  const dN = cqNormal(disciplina), tN = cqNormal(topico);
  for (const e of lista) {
    let r = null;
    try { r = lerEdital(e.texto || ""); } catch (x) { r = null; }
    const d = ((r && r.disciplinas) || []).find((x) => cqNormal(x.nome) === dN);
    const tp = d && (d.topicos || []).find((x) => cqNormal(x.nome) === tN);
    if (tp && (tp.ramos || []).length) return tp.ramos.map((x) => ({ id: x.id, nome: x.nome, nota: x.nota || "" }));
  }
  return [];
}

/* o ramo sugerido para UM cartão: { id, nome, via: "titulo"|"palavras" } ou null */
function ramSugerirRamoDoCartao(card, ramos, chave) {
  const rs = (ramos || []).filter((r) => r && r.id && r.nome);
  if (!card || !rs.length) return null;
  const pa0 = chave ? ramRamoDoCartaoPorArtigo(card, rs, chave) : null;
  /* 1. o título, do pedaço mais específico (o último) para o mais geral */
  const pedacos = String(card.titulo || "").split(/\s*[>›»]\s*/).map((p) => cqNormal(p)).filter((p) => p.length >= 5).reverse();
  for (const p of pedacos) {
    const achados = rs.filter((r) => { const n = cqNormal(r.nome); return n === p || n.indexOf(p) >= 0 || p.indexOf(n) >= 0; });
    if (achados.length === 1) return { id: achados[0].id, nome: achados[0].nome, via: "titulo" };
    if (achados.length > 1) {
      const exato = achados.filter((r) => cqNormal(r.nome) === p);
      if (exato.length === 1) return { id: exato[0].id, nome: exato[0].nome, via: "titulo" };
      break;
    }
    /* as mesmas palavras em outra ordem: "Prescrição e Decadência" é o ramo "Decadência e prescrição" */
    const radP = ramRadicais(p);
    if (radP.size) {
      const porPalavras = rs.filter((r) => {
        const radR = ramRadicais(r.nome);
        if (!radR.size) return false;
        let c = 0; radR.forEach((w) => { if (radP.has(w)) c++; });
        return c === Math.min(radR.size, radP.size) && c >= Math.min(2, radR.size);
      });
      if (porPalavras.length === 1) return { id: porPalavras[0].id, nome: porPalavras[0].nome, via: "titulo" };
    }
  }
  /* (19.271.0) 1b. o artigo que o cartão cobre (etiqueta do "virar cartões" ou citação), na faixa de um ramo */
  if (pa0) return pa0;
  /* 2. as palavras do título, da pergunta e da resposta (as etiquetas ficam de fora: repetem o nome do tópico) */
  const d = ramRadicais([card.titulo, card.front, card.back].filter(Boolean).join(" "));
  if (!d.size) return null;
  let melhor = null, empate = false;
  rs.forEach((r) => {
    const rad = ramRadicais(r.nome);
    if (!rad.size) return;
    let c = 0; rad.forEach((w) => { if (d.has(w)) c++; });
    if (c < Math.max(1, Math.ceil(rad.size * 0.6))) return;
    const nota = c / rad.size + c * 0.001;
    if (!melhor || nota > melhor.nota) { melhor = { id: r.id, nome: r.nome, nota }; empate = false; }
    else if (nota === melhor.nota) empate = true;
  });
  return melhor && !empate ? { id: melhor.id, nome: melhor.nome, via: "palavras" } : null;
}

/* a distribuição de uma lista de cartões: [{ card, id }] (id "" = geral) e o resumo { nomeDoRamo: n } */
function ramDistribuicao(cards, ramos, fixo, chave) {
  const itens = (cards || []).map((c) => {
    const ja = ramIdDoCartao(c);
    if (ja) return { card: c, id: ja, ja: true };
    if (fixo) return { card: c, id: fixo };
    const s = ramSugerirRamoDoCartao(c, ramos, chave);
    return { card: c, id: s ? s.id : "" };
  });
  const nomeDe = {};
  (ramos || []).forEach((r) => { nomeDe[r.id] = r.nome; });
  const resumo = {};
  itens.forEach((x) => { const k = x.id ? (nomeDe[x.id] || x.id) : ""; resumo[k] = (resumo[k] || 0) + 1; });
  return { itens, resumo };
}

/* o resumo em linhas: "• Moratória · 2" …, o geral por último */
function ramDistribuicaoTexto(resumo, rotGeral) {
  const ks = Object.keys(resumo || {});
  return ks.filter((k) => k).sort((a, b) => resumo[b] - resumo[a] || a.localeCompare(b)).map((k) => "• " + k + " · " + resumo[k])
    .concat(resumo[""] ? ["• " + rotGeral + " · " + resumo[""]] : []).join("\n");
}

/* DISTRIBUIR os cartões que já estão no tópico sem ramo. Guarda o texto de antes para o "desfazer". */
let ramDistUltima = null;
function ramCartoesSemRamo(chave) {
  let cards = [];
  try { cards = parseText(String(((typeof matResumos !== "undefined" && matResumos[chave]) || {}).cartoes || ""), []).cards; } catch (e) { cards = []; }
  return cards.filter((c) => !ramIdDoCartao(c));
}
async function ramDistribuirCartoes(chave, disciplina, topico, ramos, aoTerminar) {
  const sem = ramCartoesSemRamo(chave);
  const rs = ramos && ramos.length ? ramos : ramRamosDoTopico(disciplina, topico);
  if (!sem.length || !rs.length) return 0;
  const dist = ramDistribuicao(sem, rs, "", chave);
  const comRamo = dist.itens.filter((x) => x.id);
  if (!comRamo.length) { await uiAlert(t("ram_dist_nada", { n: sem.length })); return 0; }
  if (!(await uiConfirm(t("ram_dist_conf", { n: comRamo.length, t: topico, lista: ramDistribuicaoTexto(dist.resumo, t("ram_dist_geral")) }), { ok: t("ram_dist_ok", { n: comRamo.length }) }))) return 0;
  const antes = cqTexto(chave);
  let texto = antes, mudou = 0;
  comRamo.forEach((x) => {
    const t2 = ceSubstituir(texto, x.card, cardToLine(ramCartaoComRamo(x.card, x.id)));
    if (t2 === null) return;
    texto = t2; mudou++;
  });
  if (mudou) {
    cqGravar(chave, texto, { disciplina, topico });
    ramDistUltima = { chave, antes, n: mudou, em: Date.now() };
    try { matReg("cartoes", "cartões distribuídos pelos ramos", topico + " · " + mudou + " de " + sem.length); } catch (e) {}
    try { toastMsg(t("ram_dist_feito", { n: mudou }), 6000); } catch (e) {}
  }
  if (typeof aoTerminar === "function") { try { aoTerminar(mudou); } catch (e) {} }
  return mudou;
}
function ramDistDesfazer(chave, aoTerminar) {
  if (!ramDistUltima || ramDistUltima.chave !== chave) return false;
  const r = matResumos[chave] || {};
  cqGravar(chave, ramDistUltima.antes, { disciplina: r.disciplina, topico: r.topico });
  try { matReg("cartoes", "distribuição pelos ramos desfeita", (r.topico || chave) + " · " + ramDistUltima.n); } catch (e) {}
  ramDistUltima = null;
  if (typeof aoTerminar === "function") { try { aoTerminar(); } catch (e) {} }
  return true;
}
