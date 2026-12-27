/* =====================================================================
 * OS TÓPICOS, OS RAMOS E A VIRADA DO EDITAL PELOS COMANDOS (19.342.0)
 *
 * POR QUE EXISTE. A IA já corrigia os dados de um edital (edital-comandos.js), mas não o que se estuda: tópico que falta,
 * nome errado, tópico dividido em ramos e o dia em que o edital sai de verdade. Isso só se fazia à mão, no texto ou nas
 * janelas. Aqui um agente propõe; a pessoa vê como era e como fica, em Para conferir, e aceita, recusa ou desfaz.
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ tcAchar, tcTrocar, tcInserir, tcTirar   um tópico no texto        │
 * │ tcLevar, tcTrazer   o tópico mudou de nome: o que é da pessoa vai │
 * │ edital.topicos      incluir, mudar e tirar tópicos                │
 * │ ramos.definir       os ramos de um ou mais tópicos                │
 * │ edital.virar        do previsto ao edital publicado               │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. NADA DA PESSOA SE PERDE. Tópico que sai do plano deixa guardados o estudo, o resumo, os cartões e o resto. Tópico que
 *     muda de nome leva tudo junto, porque quase tudo no app é guardado pelo nome do tópico.
 *  2. TÓPICO QUE OUTRO EDITAL TAMBÉM TEM: o material é dos dois. Ele fica no nome antigo, e os dois nomes são ligados.
 *  3. QUEM DEFINE RAMOS É ramAplicar E QUEM VIRA O EDITAL É vrVirar, as funções das telas: nenhuma cópia.
 *  4. SEM FONTE NÃO HÁ PROPOSTA de tópico nem de virada: assunto de prova sem dizer de onde saiu é palpite.
 *  5. O DESFAZER É POR ITEM quando o plano mudou depois do aceite: o que a pessoa fez no meio fica.
 * ===================================================================== */

const TC_MAX = 120;                    /* mudanças de tópico numa proposta */
const TC_RAMOS_TOPICOS = 40;           /* tópicos numa proposta de ramos */
const TC_RAMOS_MAX = 40;               /* ramos de um tópico */

/* ---------------------------------------------------------------------
 * UM TÓPICO NO TEXTO DO PLANO
 * ------------------------------------------------------------------- */
function tcNorm(d, tp) { return matChaveNormal(matChave(d, tp)); }
/* a chave do progresso, do diário e do que ficou fora da agenda (a do edChave) */
function tcK(x) { return (x.disciplina + "›" + x.topico).toLowerCase(); }
function tcOnde(x) { return x.disciplina + " › " + x.topico; }
/* { d, tp } de um tópico, ou null */
function tcAchar(r, disciplina, topico) {
  const alvo = tcNorm(disciplina, topico);
  for (const d of r.disciplinas) for (const tp of d.topicos) if (tcNorm(d.nome, tp.nome) === alvo) return { d, tp };
  return null;
}
function tcAcharDisc(r, nome) { return r.disciplinas.find((d) => edNormalizar(d.nome) === edNormalizar(nome)) || null; }
/* as linhas do tópico com os ramos dele: [início, fim) */
function tcFaixa(L, tp) {
  let fim = tp.linha;
  (tp.ramos || []).forEach((rm) => { fim = Math.max(fim, rm.linha); });
  return [tp.linha - 1, Math.max(fim, tp.linha)];
}
/* a linha do tópico com o nome, o peso ou o motivo trocado; o resto dela (a marca da 2ª fase) fica como está */
function tcLinha(linha, x) {
  const m = String(linha).match(/^(\s*[+\-*·•]\s*)(.*)$/), p = edPartes(m[2]);
  if (x.nome) p[0] = x.nome;
  if (x.peso) p[1] = String(x.peso);
  if (x.motivo !== undefined) { const marca = (String(p[2] || "").match(ED_MARCA_F2_RE) || [""])[0].trim(); p[1] = p[1] || ""; p[2] = [x.motivo, marca].filter(Boolean).join(" "); }
  while (p.length > 1 && !p[p.length - 1]) p.pop();
  return m[1] + p.join(" :: ");
}
/* põe as linhas no fim da disciplina (ou logo depois do tópico `apos`) */
function tcInserir(texto, disciplina, linhas, apos) {
  const r = lerEdital(texto), d = tcAcharDisc(r, disciplina), L = texto.split(/\r?\n/);
  if (!d) throw new Error(t("ec_sem_disc", { d: disciplina }));
  const v = apos && tcAchar(r, disciplina, apos);
  const em = v ? tcFaixa(L, v.tp)[1] : d.topicos.reduce((n, tp) => Math.max(n, tcFaixa(L, tp)[1]), d.linha);
  L.splice(em, 0, ...linhas);
  return L.join("\n");
}
/* tira o tópico (com os ramos) e devolve { texto, linhas, apos } */
function tcTirar(texto, x) {
  const v = tcAchar(lerEdital(texto), x.disciplina, x.topico), L = texto.split(/\r?\n/);
  if (!v) throw new Error(t("tc_sem_topico", { t: tcOnde(x) }));
  const [i, f] = tcFaixa(L, v.tp), n = v.d.topicos.indexOf(v.tp);
  return { linhas: L.splice(i, f - i), texto: L.join("\n"), apos: n > 0 ? v.d.topicos[n - 1].nome : "" };
}
/* a disciplina que ficou sem tópico sai: não entraria na agenda e continuaria pesando na conta */
function tcTirarDiscVazia(texto, nome) {
  const d = tcAcharDisc(lerEdital(texto), nome);
  if (!d || d.topicos.length) return { texto, linha: "" };
  const L = texto.split(/\r?\n/), linha = L.splice(d.linha - 1, 1)[0];
  return { texto: L.join("\n"), linha };
}
/* a disciplina de volta (o desfazer), no fim do plano */
function tcPorDisc(texto, nome, linha) {
  return !linha || tcAcharDisc(lerEdital(texto), nome) ? texto : texto.replace(/\s*$/, "") + "\n" + linha;
}

/* UMA mudança no texto. m = { op, disciplina, topico, para: {disciplina, topico}, peso, motivo, vale }.
 * Devolve { texto, volta }: volta é o que o desfazer precisa para trazer só esta de volta */
function tcTrocar(texto, m) {
  if (m.op === "inc") {
    const linha = "+ " + [m.topico, m.peso || 3, m.motivo || ""].filter((x, i) => i < 2 || x).join(" :: ");
    if (tcAcharDisc(lerEdital(texto), m.disciplina)) return { texto: tcInserir(texto, m.disciplina, [linha]), volta: {} };
    const n = edIncluirDisciplina(texto, m.disciplina, 3, linha);
    if (n.erro) throw new Error(t("ep_erro_conta"));
    return { texto: m.vale ? ecTrocar(n.texto, "pesos", [{ disciplina: n.nome, vale: m.vale }]) : n.texto, volta: { discNova: true } };
  }
  if (m.op === "tir") {
    const x = tcTirar(texto, m), z = tcTirarDiscVazia(x.texto, m.disciplina);
    return { texto: z.texto, volta: { linhas: x.linhas, apos: x.apos, disc: z.linha } };
  }
  const v = tcAchar(lerEdital(texto), m.disciplina, m.topico), L = texto.split(/\r?\n/);
  if (!v) throw new Error(t("tc_sem_topico", { t: tcOnde(m) }));
  const velha = L[v.tp.linha - 1], nova = tcLinha(velha, { nome: m.para.topico !== m.topico ? m.para.topico : "", peso: m.peso, motivo: m.motivo });
  L[v.tp.linha - 1] = nova;
  if (edNormalizar(m.para.disciplina) === edNormalizar(m.disciplina)) return { texto: L.join("\n"), volta: { velha, nova } };
  const x = tcTirar(L.join("\n"), { disciplina: m.disciplina, topico: m.para.topico });
  const y = tcInserir(x.texto, m.para.disciplina, x.linhas), z = tcTirarDiscVazia(y, m.disciplina);
  return { texto: z.texto, volta: { velha, nova, apos: x.apos, disc: z.linha } };
}
/* desfaz UMA mudança num texto que a pessoa pode ter mudado depois. Devolve o texto, ou null se o tópico já não está como
 * o aceite deixou */
function tcDestrocar(texto, m, volta) {
  const r = lerEdital(texto), L = texto.split(/\r?\n/);
  if (m.op === "inc") {
    const v = tcAchar(r, m.disciplina, m.topico);
    if (!v || (v.tp.ramos || []).length || v.tp.peso !== (m.peso || 3)) return null;
    const x = tcTirar(texto, m);
    return volta.discNova ? tcTirarDiscVazia(x.texto, m.disciplina).texto : x.texto;
  }
  if (m.op === "tir") return tcAchar(r, m.disciplina, m.topico) ? null : tcInserir(tcPorDisc(texto, m.disciplina, volta.disc), m.disciplina, volta.linhas, volta.apos);
  const v = tcAchar(r, m.para.disciplina, m.para.topico);
  if (!v || L[v.tp.linha - 1].trim() !== volta.nova.trim() || (tcNorm(m.disciplina, m.topico) !== tcNorm(m.para.disciplina, m.para.topico) && tcAchar(r, m.disciplina, m.topico))) return null;
  L[v.tp.linha - 1] = volta.velha;
  if (edNormalizar(m.para.disciplina) === edNormalizar(m.disciplina)) return L.join("\n");
  const x = tcTirar(L.join("\n"), { disciplina: m.para.disciplina, topico: m.topico });
  return tcInserir(tcPorDisc(x.texto, m.disciplina, volta.disc), m.disciplina, x.linhas, volta.apos);
}

/* ---------------------------------------------------------------------
 * O TÓPICO MUDOU DE NOME OU DE DISCIPLINA: o que é da pessoa vai junto
 * ------------------------------------------------------------------- */
/* os outros editais com o mesmo tópico: o material e as ligações são deles também */
function tcOutros(e, x) {
  return editais.filter((o) => o && o.id !== e.id && tcAchar(lerEdital(o.texto || ""), x.disciplina, x.topico)).map((o) => o.nome || "");
}
function tcProgresso(e) { return ecAberto(e) ? edProgresso : e.progresso || (e.progresso = {}); }
/* o progresso (do tópico e dos ramos), o diário, o retrato dos ramos e, se o tópico é só deste edital, o que estava fora da
 * agenda e o que a pessoa anotou nele. Devolve o que o caminho de volta precisa respeitar: o que já havia no nome novo */
function tcLevarMarcas(e, de, para, so, ja) {
  const k = tcK(de), k2 = tcK(para), out = { prog: {}, dia: [] };
  if (k === k2) return out;
  const prog = tcProgresso(e), J = ja || { prog: {}, dia: [] };
  Object.keys(prog).filter((x) => x === k2 || x.indexOf(k2 + "›#") === 0).forEach((x) => { out.prog[x] = prog[x]; });
  const eraDeLa = (x) => J.prog[x] && JSON.stringify(J.prog[x]) === JSON.stringify(prog[x]);     /* na volta, o que já havia no nome novo fica nele */
  Object.keys(prog).filter((x) => (x === k || x.indexOf(k + "›#") === 0) && !eraDeLa(x)).forEach((x) => { prog[k2 + x.slice(k.length)] = prog[x]; delete prog[x]; });
  Object.keys(J.prog).forEach((x) => { prog[x] = J.prog[x]; });
  const nomes = [e.nome, lerEdital(e.texto || "").cfg.concurso].filter(Boolean).map(preNormal);
  const deste = (x) => (x.cc ? nomes.indexOf(preNormal(x.cc)) >= 0 : so);
  const sinal = (x) => [x.d, x.m, x.a, x.c].join("|");
  let n = 0;
  edDiario.forEach((x) => { if (x && x.c === k2 && deste(x)) out.dia.push(sinal(x)); });
  edDiario.forEach((x) => {
    if (!x || x.c !== k || !deste(x) || J.dia.indexOf(sinal(x)) >= 0) return;
    x.c = k2; x.disc = para.disciplina; x.n = para.topico; n++;
  });
  if (n) salvarDiario();
  if (e.ramosBase && e.ramosBase[k]) { e.ramosBase[k2] = Object.assign({}, e.ramosBase[k], { d: para.disciplina, t: para.topico }); delete e.ramosBase[k]; }
  (e.ramosHist || []).forEach((h) => { if (h.c === k) h.c = k2; });
  if (so) tcLevarAnotacoes(k, k2, para, de);
  return out;
}
/* o que a pessoa marcou no tópico, cada coisa no seu guardado: fora da agenda, seções lidas, dificuldade, e o treino e a
 * conferência do mapa (o do resumo e o da IA). O que já houver no nome novo fica */
function tcLevarAnotacoes(k, k2, para, de) {
  const muda = (o, a, b, mais) => { if (!o[a] || o[b] || a === b) return false; o[b] = mais ? Object.assign({}, o[a], mais) : o[a]; delete o[a]; return true; };
  const fa = faLerTudo(), lidas = rlsLerTudo();
  if (muda(fa, k, k2, { disciplina: para.disciplina, topico: para.topico })) faGravarTudo(fa);
  if (muda(lidas, k, k2)) rlsGravarTudo(lidas);
  if (muda(difLer(), difChave(de.disciplina, de.topico), difChave(para.disciplina, para.topico))) difSalvar();
  [[mmTreinoLer, mmTreinoGravar], [mmCurLer, mmCurGravar]].forEach(([ler, gravar]) => {
    const o = ler();
    if ([muda(o, k, k2), muda(o, k + "|ia", k2 + "|ia")].some(Boolean)) gravar(o);
  });
}
/* as leis, os julgados, as questões e as citações, pela função da virada; o ramo de cada questão e julgado continua */
function tcLevarLigacoes(deChave, para) {
  const lig = { leis: [], jur: [], qs: [], cit: [] };
  preMoverLigacoes(deChave, para.disciplina, para.topico, lig);
  const ramo = new Map(lig.qs.filter((q) => q.ramo).map((q) => [q.id, q]));
  if (ramo.size) { qsBanco.forEach((q) => { const a = ramo.get(q.id); if (a) { q.ramo = a.ramo; q.ramoNome = a.ramoNome; } }); qsSalvar(); }
  tcRamosDosJulgados(lig.jur, deChave, matChave(para.disciplina, para.topico));
  return lig;
}
function tcRamosDosJulgados(L, deChave, paraChave) {
  const a = jurChaveComparavel(deChave), b = jurChaveComparavel(paraChave);
  if (a !== b) L.forEach((j) => jurGravarRamos(j.id, (x) => { if (x.ramos[a]) { x.ramos[b] = x.ramos[a]; delete x.ramos[a]; } }));
}
/* os vínculos com tópicos de outros editais passam a apontar para o nome novo. Devolve [{ antes, agora }] */
function tcLevarVinculos(de, para) {
  const a = vkChave(de.disciplina, de.topico), b = vkChave(para.disciplina, para.topico), rec = [];
  if (a === b) return rec;
  vinculos = vinculos.filter((v) => {
    if (v.a !== a && v.b !== a) return true;
    const antes = vrCopia(v);
    if (v.a === a) v.a = b; else v.b = b;
    const some = v.a === v.b;     /* os dois lados viraram o mesmo nome: não há mais o que ligar */
    rec.push({ antes, agora: some ? null : { a: v.a, b: v.b } });
    return !some;
  });
  if (rec.length) vkSalvar();
  return rec;
}
function tcLevar(e, de, para) {
  const so = !tcOutros(e, de).length, rec = { de, para, so };
  const veio = vrTemNoTopico(de.disciplina, de.topico, false), la = vrTemNoTopico(para.disciplina, para.topico, false);
  rec.marcas = tcLevarMarcas(e, de, para, so);
  if (!so) {
    rec.vkNovo = !!vkAplicar([{ de: { chave: vkChave(de.disciplina, de.topico) }, para: { chave: vkChave(para.disciplina, para.topico) }, conf: "ALTA", por: t("tc_vk_por"), origem: "manual" }], e.id).novos;
    return rec;
  }
  if (matResumos[veio.matChave]) {
    const para2 = matChave(para.disciplina, para.topico), snap = { de: veio.matChave, para: para2, antesDe: vrCopia(matResumos[veio.matChave]), antesPara: vrCopia(matResumos[para2]) };
    if (preRemanejarMaterial(matResumos, veio.matChave, para.disciplina, para.topico, matSalvar)) rec.mat = Object.assign(snap, { ficou: tcMiolo(matResumos[para2]) });
  }
  const havia = la.tem.leis + la.tem.jur + la.tem.qs + la.tem.cit;
  rec.lig = tcLevarLigacoes(veio.matChave, para);
  rec.juntou = havia > 0;
  rec.vk = tcLevarVinculos(de, para);
  return rec;
}
function tcMiolo(r) { return r ? [String(r.texto || ""), String(r.cartoes || "")].join("\u0001") : ""; }
/* o material foi juntado ao que já havia no nome novo e mudou depois: não dá para separar */
function tcDaParaTrazer(rec) { return !(rec && rec.mat && rec.mat.antesPara && tcMiolo(matResumos[rec.mat.para]) !== rec.mat.ficou); }
function tcTrazer(e, rec) {
  tcLevarMarcas(e, rec.para, rec.de, rec.so, rec.marcas);
  if (!rec.so) { if (rec.vkNovo) vkDesfazer(vkChave(rec.de.disciplina, rec.de.topico), vkChave(rec.para.disciplina, rec.para.topico)); return; }
  if (rec.juntou) { vrDevolverLigacoes(rec.lig); tcRamosDosJulgados(rec.lig.jur, matChave(rec.para.disciplina, rec.para.topico), matChave(rec.de.disciplina, rec.de.topico)); }
  else {
    tcLevarLigacoes(matChave(rec.para.disciplina, rec.para.topico), rec.de);
    /* a marca "veio de outro tópico" da questão volta ao que era */
    const era = new Map(rec.lig.qs.map((q) => [q.id, q.movida]));
    if (era.size) { qsBanco.forEach((q) => { if (!era.has(q.id)) return; if (era.get(q.id)) q.movida = era.get(q.id); else delete q.movida; }); qsSalvar(); }
  }
  if (rec.mat) {
    /* o que a pessoa escreveu depois do aceite volta junto */
    const agora = matResumos[rec.mat.para];
    if (rec.mat.antesPara) { matResumos[rec.mat.de] = rec.mat.antesDe; matResumos[rec.mat.para] = rec.mat.antesPara; }
    else if (agora) {
      matResumos[rec.mat.de] = Object.assign({}, agora, { disciplina: rec.mat.antesDe.disciplina, topico: rec.mat.antesDe.topico });
      ["remanejadoDe", "remanejadoEm"].forEach((c) => { if (rec.mat.antesDe[c]) matResumos[rec.mat.de][c] = rec.mat.antesDe[c]; else delete matResumos[rec.mat.de][c]; });
      delete matResumos[rec.mat.para];
    }
    matSalvar();
  }
  rec.vk.slice().reverse().forEach((v) => {
    const i = v.agora ? vinculos.findIndex((x) => x.a === v.agora.a && x.b === v.agora.b) : -1;
    if (i >= 0) { vinculos[i].a = v.antes.a; vinculos[i].b = v.antes.b; } else if (!v.agora) vinculos.push(v.antes);
  });
  if (rec.vk.length) vkSalvar();
}

/* ---------------------------------------------------------------------
 * edital.topicos
 * ------------------------------------------------------------------- */
/* o que se vê de um tópico, só nos pontos que a mudança toca */
function tcTxt(x, m) {
  return [m.nome ? t("tc_l_nome", { x: x.topico }) : "", m.disc ? t("tc_l_disc", { x: x.disciplina }) : "", m.peso ? t("tc_l_peso", { x: x.peso }) : "",
    m.motivo ? t("tc_l_motivo", { x: x.motivo || "—" }) : ""].filter(Boolean).join("\n");
}
function tcAlgoSeu(e, x) { const p = tcProgresso(e), k = tcK(x); return vrTemNoTopico(x.disciplina, x.topico, !!p[k] || edDiario.some((y) => y && y.c === k)); }
function tcNomeDe(v, max) { const n = gerLimparNome(max === 200 ? String(v).replace(/\|/g, "/") : v).replace(/^[@#&=+*·•\-\s]+/, ""); if (!n || n.length > max) throw new Error(t("tc_nome_ruim", { n: estCorta(v, 60) })); return n; }
function tcMotivoDe(v) { return String(v || "").replace(/\s*::\s*/g, " - ").replace(/\s+/g, " ").trim(); }
/* o tópico está aberto no editor: trocar o nome por baixo dele gravaria no nome antigo */
function tcNoEditor(x) { return matEditorAberto(matChaveViva(x.disciplina, x.topico)); }

const TC_ALVO = { disciplina: { type: "string", maxLength: 200 }, topico: { type: "string", maxLength: 400 } };
const TC_PESO = { type: "integer", minimum: 1, maximum: 5, description: "quanto cai dentro da disciplina, de 1 a 5" };
eacComando("edital.topicos", {
  titulo: "Propor mudar tópicos do edital",
  descricao: "Propõe incluir, mudar (nome, disciplina, peso ou motivo) e tirar tópicos de um edital, a partir do documento oficial. Leia topicos.listar antes e mande só o que muda. O tópico que muda de nome leva o estudo, o material e as ligações; o que sai do plano deixa tudo guardado. Para um edital previsto que foi publicado, use edital.virar. 'fonte' é obrigatória.",
  altera: true, tipo: "edital", umaAUma: true,
  esquema: { type: "object", required: ["fonte"], properties: {
    edital: { type: "string", description: "id (de editais.listar). Sem ele: o aberto, ou o primeiro." },
    incluir: { type: "array", maxItems: TC_MAX, items: { type: "object", required: ["disciplina", "topico"], properties: Object.assign({}, TC_ALVO, {
      peso: TC_PESO, motivo: { type: "string", maxLength: 200 }, vale: { type: "string", maxLength: 10, description: "só para disciplina que o plano ainda não tem: '24p' = 24 pontos, '10q' = 10 questões, ou 1 a 5" } }) } },
    mudar: { type: "array", maxItems: TC_MAX, items: { type: "object", required: ["disciplina", "topico"], properties: Object.assign({}, TC_ALVO, {
      novoNome: { type: "string", maxLength: 400 }, novaDisciplina: { type: "string", maxLength: 200, description: "uma disciplina que o plano já tem" }, peso: TC_PESO, motivo: { type: "string", maxLength: 200 } }) } },
    tirar: { type: "array", maxItems: TC_MAX, items: { type: "object", required: ["disciplina", "topico"], properties: TC_ALVO } } } },
  simular: ({ edital, incluir, mudar, tirar }) => {
    const e = eacEditalObrigatorio(edital), tx0 = ecTexto(e), r0 = lerEdital(tx0), itens = [], jaEstao = [], vistos = new Set();
    let tx = tx0;
    if (!incluir && !mudar && !tirar) return { recusa: t("tc_nada_pedido"), resumo: { edital: e.nome || "" } };
    const uma = (x) => { const k = tcNorm(x.disciplina, x.topico); if (vistos.has(k)) throw new Error(t("tc_duas", { t: tcOnde(x) })); vistos.add(k); return k; };
    const achar = (x) => { const v = tcAchar(r0, x.disciplina, x.topico); if (!v) throw new Error(t("tc_sem_topico", { t: tcOnde(x) })); return { disciplina: v.d.nome, topico: v.tp.nome, tp: v.tp }; };
    const por = (k, m, onde, antes, depois, avisos) => { tx = tcTrocar(tx, m).texto; itens.push({ k: m.op + "|" + k, forma: "campo", onde, antes, depois, m, avisos }); };
    /* incluir vem antes: a disciplina que perderia o último tópico pode estar ganhando outro */
    (incluir || []).forEach((x) => {
      const d0 = tcAcharDisc(r0, x.disciplina), alvo = { disciplina: d0 ? d0.nome : tcNomeDe(x.disciplina, 200), topico: tcNomeDe(x.topico, 400) }, k = tcNorm(alvo.disciplina, alvo.topico);
      if (tcAchar(r0, alvo.disciplina, alvo.topico)) { jaEstao.push(tcOnde(alvo)); return; }
      uma(alvo);
      const m = Object.assign({ op: "inc", peso: x.peso || 3, motivo: tcMotivoDe(x.motivo) }, alvo), L = [t("tc_l_peso", { x: m.peso })], avisos = [];
      if (m.motivo) L.push(t("tc_l_motivo", { x: m.motivo }));
      if (!d0) {
        m.vale = String(x.vale || "3").replace(/\s+/g, "").replace(",", ".").toLowerCase();
        if (!EC_VALE_RE.test(m.vale) || /^0+(?:\.0+)?[pq]$/.test(m.vale)) throw new Error(t("ec_vale_ruim", { d: alvo.disciplina, v: x.vale }));
        L.push(t("tc_l_nova", { v: ecValeTxt(m.vale) }));
        avisos.push({ c: "disc_nova", d: alvo.disciplina });
      } else {
        if (x.vale) throw new Error(t("tc_vale_existe", { d: d0.nome }));
        const par = d0.topicos.map((tp) => ({ n: tp.nome, s: preSemelhanca(alvo.topico, tp.nome) })).sort((a, b) => b.s - a.s)[0];
        if (par && par.s >= 0.6) avisos.push({ c: "topico_parecido", t: par.n });
        const rm = d0.topicos.find((tp) => (tp.ramos || []).some((y) => y.id === edRamoId(alvo.topico)));
        if (rm) avisos.push({ c: "topico_e_ramo", t: rm.nome });
      }
      por(k, m, tcOnde(alvo), t("tc_fora_hoje"), L.join("\n"), avisos);
      if (!d0) { const nd = tcAcharDisc(lerEdital(tx), alvo.disciplina); if (nd && nd.bloco) itens[itens.length - 1].depois += "\n" + t("tc_l_bloco", { b: nd.bloco }); }
    });
    (mudar || []).forEach((x) => {
      const de = achar(x), k = uma(de), para = { disciplina: x.novaDisciplina ? ecDisc(r0, x.novaDisciplina) : de.disciplina, topico: x.novoNome ? tcNomeDe(x.novoNome, 400) : de.topico };
      const motivo = x.motivo === undefined ? undefined : tcMotivoDe(x.motivo);
      const f = { nome: para.topico !== de.topico, disc: para.disciplina !== de.disciplina, peso: !!x.peso && x.peso !== de.tp.peso, motivo: motivo !== undefined && motivo !== de.tp.motivo };
      if (!(f.nome || f.disc || f.peso || f.motivo)) { jaEstao.push(tcOnde(de)); return; }
      const avisos = [];
      if (tcNorm(para.disciplina, para.topico) !== k) {
        if (tcAchar(lerEdital(tx), para.disciplina, para.topico)) throw new Error(t("tc_ja_existe", { t: tcOnde(para) }));
        const o = tcOutros(e, de);
        if (o.length) avisos.push({ c: "topico_de_outro", e: o.join(", ") });
        else if (vrTemNoTopico(para.disciplina, para.topico, false).tem.material && vrTemNoTopico(de.disciplina, de.topico, false).tem.material) avisos.push({ c: "junta_material" });
      }
      const m = { op: "mud", disciplina: de.disciplina, topico: de.topico, para, era: { peso: de.tp.peso, motivo: de.tp.motivo } };
      if (f.peso) m.peso = x.peso;
      if (f.motivo) m.motivo = motivo;
      por(k, m, tcOnde(de), tcTxt({ topico: de.topico, disciplina: de.disciplina, peso: de.tp.peso, motivo: de.tp.motivo }, f), tcTxt({ topico: para.topico, disciplina: para.disciplina, peso: x.peso, motivo }, f), avisos);
    });
    (tirar || []).forEach((x) => {
      const de = achar(x), k = uma(de), s = tcAlgoSeu(e, de), avisos = [];
      if (s.algo) avisos.push({ c: "topico_com_algo", x: vrTemTexto(s.tem) });
      const m = { op: "tir", disciplina: de.disciplina, topico: de.topico }, antes = lerEdital(tx).disciplinas.length;
      por(k, m, tcOnde(de), t("tc_no_plano") + ((de.tp.ramos || []).length ? "\n" + t("tc_com_ramos", { n: de.tp.ramos.length }) : ""), t(s.algo ? "tc_fora_guardado" : "tc_fora"), avisos);
      if (lerEdital(tx).disciplinas.length < antes) avisos.push({ c: "disc_sai", d: de.disciplina });
    });
    const conta = (op) => itens.filter((x) => x.m.op === op).length;
    const resumo = { edital: e.nome || "", incluir: conta("inc"), mudar: conta("mud"), tirar: conta("tir"), jaEstao };
    if (!itens.length) return { recusa: t("tc_nada_muda"), resumo };
    const r1 = lerEdital(tx), n = (r) => r.disciplinas.reduce((s, d) => s + d.topicos.length, 0);
    if (n(r1) !== n(r0) + resumo.incluir - resumo.tirar) return { recusa: t("ep_erro_conta"), resumo };
    if (!n(r1)) return { recusa: t("tc_plano_vazio"), resumo };
    const mist = !ecMistura(r0) && ecMistura(r1);
    if (mist) return { recusa: mist, resumo };
    return { resumo, planos: [{ titulo: t(itens.length === 1 ? "tc_tit1" : "tc_tit", { n: itens.length, r: itens[0].onde }), onde: e.nome || "", dados: { edital: e.id }, itens }] };
  },
  conferir: (p, it) => {
    const e = eacEditalPorId(p.dados.edital);
    if (!e) return "sem_edital";
    const r = lerEdital(ecTexto(e)), m = it.m, v = tcAchar(r, m.disciplina, m.topico);
    if (m.op === "inc") return v ? "repetida" : "";
    if (m.op === "tir") return v ? "" : "repetida";
    const novo = tcNorm(m.para.disciplina, m.para.topico) !== tcNorm(m.disciplina, m.topico) && tcAchar(r, m.para.disciplina, m.para.topico);
    if (!v) return novo ? "repetida" : "mudou";
    if (novo || (m.para.disciplina !== m.disciplina && !tcAcharDisc(r, m.para.disciplina))) return "mudou";
    if (tcNoEditor(m)) return "aberto";
    const f = { nome: m.para.topico !== m.topico, disc: m.para.disciplina !== m.disciplina, peso: m.peso !== undefined, motivo: m.motivo !== undefined };
    const agora = tcTxt({ topico: v.tp.nome, disciplina: v.d.nome, peso: v.tp.peso, motivo: v.tp.motivo }, f);
    /* pelos dados, e não pelo texto da proposta: o idioma pode ter mudado */
    if (agora === tcTxt({ topico: m.para.topico, disciplina: m.para.disciplina, peso: m.peso, motivo: m.motivo }, f)) return "repetida";
    return (f.peso && v.tp.peso !== m.era.peso) || (f.motivo && v.tp.motivo !== m.era.motivo) ? "mudou" : "";
  },
  aplicar: (p, itens) => {
    const e = eacEditalPorId(p.dados.edital), antes = ecTexto(e), feitos = [];
    let novo = antes;
    itens.forEach((it) => { const x = tcTrocar(novo, it.m); novo = x.texto; feitos.push({ m: it.m, volta: x.volta }); });
    /* o que a pessoa aceitou é o que tem de estar escrito */
    const r = lerEdital(novo);
    if (itens.some((it) => (it.m.op === "tir") === !!tcAchar(r, (it.m.para || it.m).disciplina, (it.m.para || it.m).topico))) throw new Error(t("ep_erro_conta"));
    ecGravarTexto(e, novo, t("ec_versao", { e: e.nome || "" }), true);
    feitos.forEach((f) => { if (f.m.op === "mud" && tcK(f.m) !== tcK(f.m.para)) f.rec = tcLevar(e, { disciplina: f.m.disciplina, topico: f.m.topico }, f.m.para); });
    tcFechar(e);
    reg("EDITAL", "tópicos mudados pelo painel: " + (e.nome || e.id), itens.map((it) => ({ inc: "+ ", tir: "− ", mud: "" })[it.m.op] + tcOnde(it.m) + (it.m.para ? " → " + tcOnde(it.m.para) : "")).slice(0, 20).join(" · ") + (p.fonte ? " · fonte: " + p.fonte : ""));
    return { antes, depois: novo, feitos };
  },
  desfazer: (p) => {
    const e = eacEditalPorId(p.dados.edital), R = p.recibo;
    if (!e || R.feitos.some((f) => !tcDaParaTrazer(f.rec) || (f.rec && tcNoEditor(f.m.para)))) return { ok: false, motivo: "mudou" };
    let tx = ecTexto(e);
    if (tx === R.depois) tx = R.antes;
    else for (const f of R.feitos.slice().reverse()) { tx = tcDestrocar(tx, f.m, f.volta); if (tx === null) return { ok: false, motivo: "mudou" }; }
    ecGravarTexto(e, tx, t("ec_versao", { e: e.nome || "" }), true);
    R.feitos.slice().reverse().forEach((f) => { if (f.rec) tcTrazer(e, f.rec); });
    tcFechar(e);
    reg("EDITAL", "mudança de tópicos desfeita: " + (e.nome || e.id), R.feitos.length + " item(ns)");
    return { ok: true };
  },
});
/* o progresso e o retrato dos ramos podem ter mudado depois do texto: grava e repinta */
function tcFechar(e) {
  if (ecAberto(e)) { edSalvar(); try { edRender(); } catch (x) {} } else edSalvarLista();
  try { hubPintarAgenda(); } catch (x) {}
}

/* ---------------------------------------------------------------------
 * ramos.definir
 * ------------------------------------------------------------------- */
function tcRamoTxt(x) { return x.nome + (x.herdado ? "" : " · " + (x.abs > 0 ? ecValeTxt(x.abs + (x.unidade || "q")) : t("ep_peso15_tx", { n: x.peso }))) + (x.nota ? " · " + x.nota : ""); }
function tcRamosTxt(L) { return L.map(tcRamoTxt).join("\n"); }
/* o que identifica a lista de ramos de um tópico, sem depender do idioma */
function tcRamosSinal(L) { return L.map((x) => [x.id, x.nome, x.herdado ? "" : x.abs || x.peso, x.nota || ""].join("|")).join("\n"); }
eacComando("ramos.definir", {
  titulo: "Propor ramos dos tópicos",
  descricao: "Propõe a lista de ramos (as partes) de um ou mais tópicos do edital. A lista mandada é a lista inteira: o ramo que não vier sai do tópico. Para trocar o nome de um ramo sem perder o que está ligado a ele, mande o nome antigo em 'era'. Sem peso e nota, ficam os de hoje. Use as palavras do edital e não repita outro tópico do plano.",
  altera: true, tipo: "edital",
  esquema: { type: "object", required: ["topicos"], properties: {
    edital: { type: "string", description: "id (de editais.listar). Sem ele: o aberto, ou o primeiro." },
    topicos: { type: "array", maxItems: TC_RAMOS_TOPICOS, items: { type: "object", required: ["disciplina", "topico", "ramos"], properties: Object.assign({}, TC_ALVO, {
      ramos: { type: "array", maxItems: TC_RAMOS_MAX, items: { type: "object", required: ["nome"], properties: {
        nome: { type: "string", maxLength: 200 }, peso: { type: "integer", minimum: 1, maximum: 5 }, nota: { type: "string", maxLength: 200, description: "por que cai, em poucas palavras" },
        era: { type: "string", maxLength: 200, description: "o nome de hoje, quando o ramo muda de nome" } } } } }) } } } },
  simular: ({ edital, topicos }) => {
    const e = eacEditalObrigatorio(edital), tx = ecTexto(e), r = lerEdital(tx), itens = [], jaEstao = [], vistos = new Set();
    topicos.forEach((x) => {
      const v = tcAchar(r, x.disciplina, x.topico);
      if (!v) throw new Error(t("tc_sem_topico", { t: tcOnde(x) }));
      const alvo = { disciplina: v.d.nome, topico: v.tp.nome }, k = tcNorm(alvo.disciplina, alvo.topico), hoje = v.tp.ramos || [];
      if (vistos.has(k)) throw new Error(t("tc_duas", { t: tcOnde(alvo) }));
      vistos.add(k);
      const usados = new Set();
      const linhas = x.ramos.map((y) => {
        const era = y.era ? hoje.find((h) => h.id === edRamoId(y.era)) : hoje.find((h) => h.id === edRamoId(y.nome));
        if (y.era && !era) throw new Error(t("tc_sem_ramo", { r: y.era, t: tcOnde(alvo) }));
        const o = era && !usados.has(era.id) ? era : null;
        if (o) usados.add(o.id);
        return { idOrig: o ? o.id : "", nome: tcNomeDe(y.nome, 200), peso: y.peso || (o && !o.herdado ? (o.abs > 0 ? o.abs + (o.unidade || "q") : o.peso) : ""), nota: y.nota === undefined ? (o ? o.nota : "") : tcMotivoDe(y.nota) };
      });
      const res = edEditarRamos(tx, alvo.disciplina, alvo.topico, linhas);
      if (tcRamosSinal(res.ramos) === tcRamosSinal(hoje)) { jaEstao.push(tcOnde(alvo)); return; }
      const chave = matChaveViva(alvo.disciplina, alvo.topico);
      /* só o problema que a lista nova traz: o que já havia não é culpa dela */
      const velhos = new Set(ramProblemas(tx, alvo.disciplina, alvo.topico).map(ramProblemaTexto));
      const avisos = ramProblemas(res.texto, alvo.disciplina, alvo.topico).filter((q) => !velhos.has(ramProblemaTexto(q))).slice(0, 4).map((q) => ({ c: "ramo", x: ramProblemaTexto(q) }));
      const sai = hoje.filter((h) => !usados.has(h.id)).map((h) => ({ h, n: ramDadosDoRamo(e, chave, tcK(alvo), h.id, h.nome).total })).filter((y) => y.n);
      if (sai.length) avisos.unshift({ c: "ramo_sai", r: sai.map((y) => y.h.nome).join(", ") });
      itens.push({ k: "ram|" + k, forma: "campo", onde: tcOnde(alvo), antes: tcRamosTxt(hoje) || t("tc_sem_ramos"), depois: tcRamosTxt(res.ramos) || t("tc_sem_ramos"), avisos, alvo, linhas, era: tcRamosSinal(hoje), fica: tcRamosSinal(res.ramos) });
    });
    const resumo = { edital: e.nome || "", topicos: itens.length, ramos: itens.reduce((s, x) => s + x.linhas.length, 0), jaEstao };
    if (!itens.length) return { recusa: t("tc_ramos_iguais"), resumo };
    return { resumo, planos: [{ titulo: t(itens.length === 1 ? "tc_rtit1" : "tc_rtit", { n: itens.length, r: itens[0].onde }), onde: e.nome || "", dados: { edital: e.id }, itens }] };
  },
  conferir: (p, it) => {
    const e = eacEditalPorId(p.dados.edital);
    if (!e) return "sem_edital";
    const v = tcAchar(lerEdital(ecTexto(e)), it.alvo.disciplina, it.alvo.topico), s = v ? tcRamosSinal(v.tp.ramos || []) : null;
    return s === null ? "mudou" : s === it.fica ? "repetida" : s === it.era ? "" : "mudou";
  },
  aplicar: (p, itens) => {
    const e = eacEditalPorId(p.dados.edital);
    tcSincronizar(e);
    const recs = [];
    itens.forEach((it) => {
      const n = (e.ramosHist || []).length;
      const x = ramAplicar({ editalId: e.id, disciplina: it.alvo.disciplina, topico: it.alvo.topico, chave: matChaveViva(it.alvo.disciplina, it.alvo.topico) }, it.linhas);
      if (!x.ok) throw new Error(t("ram_erro"));
      recs.push({ alvo: it.alvo, linhas: it.linhas, fica: it.fica, r: x.recibo, hist: (e.ramosHist || []).slice(n).map((h) => h.quando + h.de) });
    });
    tcRamosNaTela(itens.map((it) => it.alvo));
    return { recs };
  },
  desfazer: (p) => {
    const e = eacEditalPorId(p.dados.edital), R = p.recibo;
    if (!e) return { ok: false, motivo: "mudou" };
    tcSincronizar(e);
    const r = lerEdital(e.texto || "");
    if (R.recs.some((x) => { const v = tcAchar(r, x.alvo.disciplina, x.alvo.topico); return !v || tcRamosSinal(v.tp.ramos || []) !== x.fica; })) return { ok: false, motivo: "mudou" };
    R.recs.slice().reverse().forEach((x) => {
      const rec = vrCopia(x.r), E = rec.edital;
      if (e.texto !== E.depois) {
        /* o plano mudou em outro lugar depois do aceite: voltam só os ramos deste tópico */
        E.antes = edEditarRamos(e.texto, x.alvo.disciplina, x.alvo.topico, edRamosDoTopico(E.antes, x.alvo.disciplina, x.alvo.topico).map((y) => ({ nome: y.nome, nota: y.nota, peso: y.herdado ? "" : y.abs > 0 ? y.abs + (y.unidade || "q") : y.peso }))).texto;
        E.depois = e.texto;
      }
      const hist = new Set(x.hist);
      e.ramosHist = (e.ramosHist || []).filter((h) => !hist.has(h.quando + h.de));
      E.ramos.histAntes = e.ramosHist.length;
      gerDesfazerRecibo(rec);
    });
    e.ramosBase = ramBaseDe(e.texto);
    tcFechar(e);
    tcRamosNaTela(R.recs.map((x) => x.alvo));
    return { ok: true };
  },
});
/* ramAplicar trabalha no edital da lista: com ele aberto, o que está na tela vai para lá antes */
function tcSincronizar(e) {
  if (!ecAberto(e) || $("editalTexto").value === e.texto) return;
  if (!edPodeGravarNo(e, $("editalTexto").value).ok) throw new Error(t("ec_outro_dono"));
  edSalvar();
}
/* o resumo e o pedido à IA abertos num destes tópicos mostram os ramos na hora, como no editor de ramos */
function tcRamosNaTela(L) {
  L.forEach((x) => { try { matRamosRecarregar(x.disciplina, x.topico); } catch (e) {} try { riaRamosRecarregar(x.disciplina, x.topico); } catch (e) {} });
}

/* ---------------------------------------------------------------------
 * edital.virar
 * ------------------------------------------------------------------- */
/* a comparação do previsto com o publicado, sem mudar nada: o que a janela da virada mostra no passo 3 */
function tcViradaLer(e, bruto) {
  const antes = ecTexto(e), novo = preCabecalhoVirada(antes, bruto), c = preComparar(antes, novo, tcProgresso(e), edDiario);
  c.depara = preDePara(bruto);
  Object.assign(c, preClassificar(c, novo));
  return { antes, novo, c, orfaos: vrAcharOrfaos(preDestinos(novo), c, {}) };
}
/* os tópicos juntos por disciplina: "Português: Crase; Sintaxe" */
function tcPorDisciplina(L) {
  const m = new Map();
  L.forEach((x) => { const k = preNormal(x.disciplina); if (!m.has(k)) m.set(k, { d: x.disciplina, n: [] }); m.get(k).n.push(x.topico); });
  return [...m.values()].map((g) => "   • " + g.d + ": " + g.n.join("; "));
}
function tcViradaTxt(V) {
  const c = V.c, L = [t("tc_v_prova", { d: c.prova ? c.prova.split("-").reverse().join("/") : "—" }), t("vr_r_ficam", { n: c.ficam.length })];
  if (c.mudou.length) L.push(t("vr_r_mudou", { n: c.mudou.length }), ...c.mudou.map((x) => "   • " + tcOnde(x) + " → " + x.para.map(tcOnde).join("; ") + (x.por === "nome" ? " (" + t("vr_it_nome") + ")" : "")));
  if (c.novo.length) L.push(t("vr_r_novo", { n: c.novo.length }), ...tcPorDisciplina(c.novo));
  if (c.sai.length) L.push(t("vr_r_sai", { n: c.sai.length }), ...tcPorDisciplina(c.sai));
  if (V.orfaos.length) L.push(t("tc_v_seu", { n: V.orfaos.length }), ...V.orfaos.map((o) => "   • " + tcOnde(o) + " (" + vrTemTexto(o.tem) + ") → " + (o.destino ? tcOnde(o.destino) : t("tc_v_guardado"))));
  return L.join("\n");
}
/* o que o plano ensina: muda com um tópico, um ramo ou uma disciplina, e não com a data ou as horas */
function tcAssina(tx) { return cqHash(lerEdital(tx).disciplinas.map((d) => d.nome + "|" + d.topicos.map((tp) => tp.nome + (tp.ramos || []).map((x) => "#" + x.id).join("")).join("|")).join("\n")); }
eacComando("edital.virar", {
  titulo: "Propor a virada do edital publicado",
  descricao: "O edital previsto foi publicado: propõe trocar o plano previsto pelo publicado, levando junto o que é da pessoa. 'texto' é o edital publicado inteiro no formato do app ('# Concurso | prova: AAAA-MM-DD', '@ Disciplina :: 10q', '+ Tópico :: 5', '++ Ramo'), com os nomes do plano previsto quando o assunto é o mesmo, e, no fim, uma linha '= Disciplina antiga :: Tópico antigo => Disciplina nova :: Tópico novo' para o que mudou de nome. Simule antes: a simulação só compara e devolve o que fica, muda, sai e é novo. A pessoa aceita ou recusa a virada inteira.",
  altera: true, tipo: "edital", umaAUma: true,
  esquema: { type: "object", required: ["texto", "fonte"], properties: {
    edital: { type: "string", description: "id (de editais.listar). Sem ele: o aberto, ou o primeiro." },
    texto: { type: "string", maxLength: EAC_TEXTO_MAX } } },
  simular: ({ edital, texto }) => {
    const e = eacEditalObrigatorio(edital), nome = { edital: e.nome || "" };
    if (lerEdital(ecTexto(e)).cfg.fase !== "pre") return { recusa: t("vr_nao_e_previsto"), resumo: nome };
    const bruto = edConsertarColagem(texto).texto, V = tcViradaLer(e, bruto), c = V.c, lido = lerEdital(V.novo);
    const fora = lido.achados.filter((a) => a.tipo === "linha_ignorada");
    if (!c.ficam.length && !c.surgem.length) return { recusa: t("vr_r_vazio"), resumo: nome };
    const ramos = (V.antes.match(/^\s*\+\+/gm) || []).length, fica = V.orfaos.filter((o) => !o.destino), avisos = [];
    if (!c.temData) avisos.push({ c: "virada_sem_data" });
    if (ramos && !/^\s*\+\+/m.test(V.novo)) avisos.push({ c: "virada_sem_ramos", n: ramos });
    if (fora.length) avisos.push({ c: "virada_ignoradas", n: fora.length, x: estCorta(fora[0].txt, 60) });
    if (fica.length) avisos.push({ c: "virada_sem_destino", n: fica.length });
    const dif = gcFichaDiferencas(gcFichaDoTexto(V.antes), gcFichaDoTexto(bruto)), onde = (x) => ({ disciplina: x.disciplina, topico: x.topico });
    const resumo = Object.assign(nome, { prova: c.prova, ficam: c.ficam.length, mudam: c.mudou.map((x) => Object.assign(onde(x), { para: x.para.map(onde), por: x.por })), novos: c.novo.map(onde), saem: c.sai.map(onde),
      daPessoa: V.orfaos.map((o) => Object.assign(onde(o), { tem: vrTemTexto(o.tem), vaiPara: o.destino ? onde(o.destino) : null })), linhasNaoLidas: fora.map((a) => a.txt).slice(0, 20),
      fichaDiferente: dif.map((x) => ({ campo: x.k, plano: x.velho, publicado: x.novo })) });
    const A = lerEdital(V.antes);
    return { resumo, planos: [{ titulo: t("tc_v_tit", { e: e.nome || "" }), onde: e.nome || "", dados: { edital: e.id, texto: bruto, base: tcAssina(V.antes) }, itens: [{
      k: "virada", forma: "campo", liso: true, onde: t("tc_v_onde"), antes: t("tc_v_antes", { d: A.disciplinas.length, n: A.disciplinas.reduce((s, d) => s + d.topicos.length, 0) }), depois: tcViradaTxt(V), avisos }] }] };
  },
  conferir: (p) => {
    const e = eacEditalPorId(p.dados.edital);
    if (!e) return "sem_edital";
    const tx = ecTexto(e);
    return lerEdital(tx).cfg.fase !== "pre" ? "ja_virou" : tcAssina(tx) !== p.dados.base ? "mudou" : "";
  },
  aplicar: (p) => {
    const e = eacEditalPorId(p.dados.edital), aberto = ecAberto(e), V = tcViradaLer(e, p.dados.texto);
    if (aberto && !(edPodeGravarNo(e, V.antes).ok && edPodeGravarNo(e, V.novo).ok)) throw new Error(t("ec_outro_dono"));
    const x = vrVirar(e, V.novo, V.c, V.orfaos);
    tcFechar(e);
    if (aberto) vrAtualizarBotao();
    return { virada: x.rec.id };
  },
  desfazer: (p) => {
    const e = eacEditalPorId(p.dados.edital), r = e && vrReciboDe(e.id);
    /* o ⋯ do topo desfaz mesmo com o plano mudado, porque pergunta antes; aqui não há pergunta */
    if (!r || r.id !== p.recibo.virada || ecTexto(e) !== r.textoDepois) return { ok: false, motivo: "mudou" };
    vrDevolver(e, r);
    tcFechar(e);
    if (ecAberto(e)) vrAtualizarBotao();
    return { ok: true };
  },
  /* a virada entra inteira; quem quer outro destino para o que é seu escolhe na janela dela */
  rodape: (p) => estBt(t("tc_v_janela"), "btn-min", () => tcViradaNaJanela(p), "btnTcJanela_" + p.id),
});
function tcViradaNaJanela(p) {
  const e = eacEditalPorId(p.dados.edital);
  if (!e || lerEdital(ecTexto(e)).cfg.fase !== "pre") return false;
  $("dlgEsteira").close();
  if (!ecAberto(e)) hubAbrirEdital(e.id);
  vrAbrir();
  $("vrTexto").value = p.dados.texto;
  vrConferir();
  return true;
}
