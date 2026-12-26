/* =====================================================================
 * JUNTAR OS DOIS LADOS, EM CASOS SORTEADOS (19.335.0)
 *
 * Dois aparelhos partem da mesma cópia. Cada um trabalha um pouco (responde, marca, edita, muda de lugar, apaga: OPS), e os dois se
 * juntam. "conferir" diz o que não pode falhar olhando só o conteúdo, sem usar o motor (docs/backup-juntar.js):
 *  1.  o computador junta o do celular: nada do que era dele some, o que é do outro entra, o que ele apagou não volta;
 *  1b. o mesmo arquivo de novo não traz nada, com a cópia de partida ou sem ela, e até quando as cópias daqui já são todas de depois;
 *  2.  o celular junta o resultado do computador, com trabalho novo nos casos ímpares, e sem a cópia de partida em um de cada quatro;
 *  3.  o computador olha o celular: sem trabalho novo, não há novidade (senão os dois trocariam a mesma coisa para sempre).
 *
 * Quem usa: backup-juntar.js, com poucos casos. Para muitos: node tests/juntar-sorteio.js 5000 [semente]
 * ===================================================================== */
const { rodar } = require("./fumaca.js");
const J = (x) => JSON.stringify(x), copia = (x) => JSON.parse(J(x));

/* N casos a partir da semente; devolve { falhas: [{ c, erros }], perguntas, iguais } e para na quarta falha */
function sortear(N, semente, fala) {
  const { api } = rodar(), GR = {};
  Object.keys(api.gruposBackup).forEach((g) => api.gruposBackup[g].forEach((k) => { GR[k] = g; }));
  const falhas = [];
  let s, rel, n;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const int = (m) => Math.floor(rnd() * m), um = (L) => L[int(L.length)];
  const q = () => { rel += 60000 * (1 + int(300)); return new Date(rel).toISOString(); };
  const nome = (p) => p + (++n).toString(36);
  const T = ["dir›t1", "dir›t2", "dir›t3", "con›c1", "con›c2"];
  const VAZIO = () => ({ texto: "", editais: [], resumos: {}, questoes: [], leis: {}, juris: {}, diario: [], fatos: [], vinculos: [], agenda: {}, pastas: [], hist: [], lidas: {}, ocultos: [] });
  const CH = { editais: "eac_editais", resumos: "eac_resumos", questoes: "eac_questoes", leis: "eac_leis", juris: "eac_juris", diario: "eac_edital_diario", fatos: "eac_fatos", vinculos: "eac_vinculos", agenda: "eac_cartao_estudo", pastas: "eac_pastas", hist: "eac_qs_hist", lidas: "eac_mat_lidas", ocultos: "eac_ag_editais_ocultos" };
  const dados = (S) => { const D = { cartoes: { eac_texto: S.texto }, edital: { eac_edital_atual: (S.editais[0] || {}).id || "", eac_edital_texto: (S.editais[0] || {}).texto || "", eac_edital_progresso: J((S.editais[0] || {}).progresso || {}) }, material: {}, preferencias: {} }; Object.keys(CH).forEach((c) => { D[GR[CH[c]]][CH[c]] = J(S[c]); }); return D; };
  const abrir = (D) => { const S = VAZIO(); S.texto = D.cartoes.eac_texto || ""; Object.keys(CH).forEach((c) => { const b = D[GR[CH[c]]][CH[c]]; if (b) S[c] = JSON.parse(b); }); return S; };
  const linhasCartao = (t) => String(t || "").split("\n").filter((l) => l.indexOf(" :: ") > 0 && !/^[@+#]/.test(l));
  const R0 = (S, t) => (S.resumos[t] = S.resumos[t] || { disciplina: t.split("›")[0], topico: t.split("›")[1], texto: "", cartoes: "", criado: q(), tocado: "" });
  const trocaLinha = (txt, f) => { const L = txt.split("\n"), i = int(L.length); L[i] = f(L[i]); return L.join("\n"); };
  const OPS = {
    questao: (S) => S.questoes.push({ id: nome("q"), enunciado: nome("enun "), gabarito: "C", topico: um(T), tentativas: [], criado: q() }),
    responder: (S) => { const x = um(S.questoes); if (x) { x.tentativas.push({ q: q(), resp: um(["C", "E"]), acertou: rnd() < 0.5 }); x.tocado = q(); } },
    corrigir: (S) => { const x = um(S.questoes); if (x) { x.gabarito = nome("G"); x.tocado = q(); } },
    apagarQ: (S) => { if (S.questoes.length > 3) S.questoes.splice(int(S.questoes.length), 1); },
    marcar: (S) => { const e = um(S.editais); if (e) { e.progresso[um(T)] = { e: um(["feito", "revisado"]), d: q() }; e.tocado = q(); } },
    plano: (S) => { const e = um(S.editais); if (e) { e.texto = rnd() < 0.5 ? e.texto + "\n+ " + nome("Top") + " :: 3" : trocaLinha(e.texto, (l) => (/^\+/.test(l) ? "+ " + nome("Novo") + " :: 4" : l)); e.tocado = q(); } },
    edital: (S) => { const c = nome("Conc"); S.editais.push({ id: "e" + nome("ditalxx"), nome: c, texto: "# " + c + "\n@ Dir :: 5\n+ T1 :: 5\n+ T2 :: 4\n+ T3 :: 3", progresso: {}, criado: q(), tocado: q() }); },
    estudar: (S) => { const t = um(T), h = q(); S.diario.push({ d: h.slice(0, 10), hu: h.slice(11, 16), c: t, n: t, a: "feito", m: 10 + int(50) }); },
    fato: (S) => S.fatos.push({ id: nome("f"), t: q() }),
    texto: (S) => { const r = R0(S, um(T)); r.texto = r.texto && rnd() < 0.6 ? trocaLinha(r.texto, () => nome("linha ")) : (r.texto ? r.texto + "\n" : "") + nome("linha ") + "\n" + nome("linha "); r.tocado = q(); },
    cartao: (S) => { const r = R0(S, um(T)); r.cartoes = (r.cartoes ? r.cartoes + "\n" : "") + (rnd() < 0.3 ? "@ " + nome("tit") + "\n" : "") + nome("pergunta numero ") + " :: " + nome("resposta comprida ") + (rnd() < 0.3 ? "\n+ " + nome("exp") : ""); r.tocado = q(); },
    resposta: (S) => { const c = Object.keys(S.resumos).filter((t) => linhasCartao(S.resumos[t].cartoes).length); if (!c.length) return; const r = S.resumos[um(c)], l = um(linhasCartao(r.cartoes)); r.cartoes = r.cartoes.replace(l, l.split(" :: ")[0] + " :: " + nome("resposta trocada ")); r.tocado = q(); },
    pergunta: (S) => { const c = Object.keys(S.resumos).filter((t) => linhasCartao(S.resumos[t].cartoes).length); if (!c.length) return; const r = S.resumos[um(c)], l = um(linhasCartao(r.cartoes)); r.cartoes = r.cartoes.replace(l, nome("pergunta trocada ") + " :: " + l.split(" :: ")[1]); r.tocado = q(); },
    apagarC: (S) => { const c = Object.keys(S.resumos).filter((t) => linhasCartao(S.resumos[t].cartoes).length > 1); if (!c.length) return; const r = S.resumos[um(c)], b = um(api.bkcBlocos(r.cartoes)); const L = r.cartoes.split("\n"); b.ds.forEach((i) => { L[i] = null; }); r.cartoes = L.filter((x) => x !== null).join("\n"); r.tocado = q(); },
    mover: (S) => { const c = Object.keys(S.resumos).filter((t) => linhasCartao(S.resumos[t].cartoes).length); if (!c.length) return; const de = um(c), para = um(T); if (de === para) return; const r = S.resumos[de], b = um(api.bkcBlocos(r.cartoes)), L = r.cartoes.split("\n"); b.ds.forEach((i) => { L[i] = null; }); r.cartoes = L.filter((x) => x !== null).join("\n"); r.tocado = q(); const p = R0(S, para); p.cartoes = (p.cartoes ? p.cartoes + "\n" : "") + b.b.join("\n"); p.tocado = q(); },
    lei: (S) => { const i = nome("lei-"); S.leis[i] = { id: i, nome: i, texto: "Art. 1 " + nome("x") + "\nArt. 2 " + nome("x") + "\nArt. 3 " + nome("x"), notasTrechos: [], topicos: [um(T)], criado: q(), tocado: q() }; },
    leiTexto: (S) => { const l = S.leis[um(Object.keys(S.leis))]; if (l) { l.texto = trocaLinha(l.texto, () => "Art. " + nome("n")); l.tocado = q(); } },
    leiNota: (S) => { const l = S.leis[um(Object.keys(S.leis))]; if (l) { l.notasTrechos.push({ id: nome("nt"), texto: nome("nota"), criado: q() }); l.tocado = q(); } },
    leiLer: (S) => { const l = S.leis[um(Object.keys(S.leis))]; if (l) { l.parei = nome("p"); l.pareiEm = q(); l.pareiIndice = int(9); } },
    leiTopico: (S) => { const l = S.leis[um(Object.keys(S.leis))]; if (l) { const t = um(T); if (l.topicos.indexOf(t) < 0) l.topicos.push(t); l.tocado = q(); } },
    julgado: (S) => { const i = nome("stj-"); S.juris[i] = { id: i, tribunal: "STJ", numero: i, tese: nome("tese"), topicos: [um(T)], tags: [], rotulos: {}, criado: q(), tocado: q() }; },
    etiqueta: (S) => { const x = S.juris[um(Object.keys(S.juris))]; if (x) { x.tags.push(nome("tag")); x.rotulos[nome("r")] = "v"; x.tocado = q(); } },
    ligar: (S) => { const e = um(S.editais); if (e) S.vinculos.push({ a: nome("va"), b: nome("vb"), editalB: e.id, conf: 1, criado: q() }); },
    desligar: (S) => { if (S.vinculos.length) S.vinculos.splice(int(S.vinculos.length), 1); },
    revisar: (S) => { const k = "g" + int(12), v = S.agenda[k] || { n: 0 }; S.agenda[k] = { s: 1, n: v.n + 1, due: q().slice(0, 10), h: [1], t: q() }; },
    pasta: (S) => S.pastas.push({ id: nome("pst"), nome: nome("Pasta "), itens: [], criado: q() }),
    naPasta: (S) => { const p = um(S.pastas); if (p) p.itens.push({ t: "lei", id: nome("i") }); },
    rodada: (S) => S.hist.unshift({ id: nome("h"), q: q(), n: 5 }),
    ler: (S) => { const t = um(T); S.lidas[t] = S.lidas[t] || {}; S.lidas[t]["s" + int(5)] = { em: q(), h: nome("h") }; },
    esconder: (S) => { const i = "ed" + int(4), p = S.ocultos.indexOf(i); if (p < 0) S.ocultos.push(i); else S.ocultos.splice(p, 1); },
    rascunho: (S) => { S.texto += (S.texto ? "\n" : "") + nome("rasc ") + " :: " + nome("r"); },
  };
  const NOMES = Object.keys(OPS);
  const trabalhar = (S, k) => { for (let i = 0; i < k; i++) OPS[um(NOMES)](S); return S; };
  const juntar = (eu, arq, base, escolhe) => {
    const io = api.bkcItens(arq.D), ic = api.bkcItens(eu.D), dif = api.bkcComparar(io, ic, base && api.bkcItens(base));
    let cand = api.bkcCandidatos(dif, eu.fora);
    eu.copias.forEach((c) => { cand = api.bkcNuncaVistos(cand, api.bkcItens(c)); });
    const opc = { decididos: arq.fora, de: "outro" };
    let R = api.bkjMontar(arq.D, eu.D, base, cand, opc);
    const P = R.feitos.filter((f) => f.disputa);
    if (escolhe && P.length) { opc.escolhas = {}; P.forEach((f) => { opc.escolhas[f.id] = um(["ca", "la"]); }); R = api.bkjMontar(arq.D, eu.D, base, cand, opc); }
    const D = copia(eu.D);
    Object.keys(R.dados).forEach((g) => Object.assign(D[g], R.dados[g]));
    return { R, D, cand, fora: Object.assign({}, arq.fora, eu.fora, api.bkjFora(arq.D, D)) };
  };
  /* o que não pode falhar, escrito sem usar o motor */
  const conferir = (A, O, B, N, R, diz) => {
    const p = (m) => diz(m), id = (L) => new Map(L.map((x) => [x.id, x])), disp = new Map(R.feitos.filter((f) => f.disputa).map((f) => [f.id, f.disputa.escolha]));
    R.problemas.forEach((x) => p("a prova recusou: " + x));
    const qa = id(A.questoes), qo = id(O.questoes), qb = id(B.questoes), qn = id(N.questoes);
    qa.forEach((x, i) => { const y = qn.get(i); if (!y) return p("sumiu a questão " + i); x.tentativas.forEach((t) => { if (!y.tentativas.some((u) => u.q === t.q)) p("sumiu a resposta daqui em " + i); }); });
    qo.forEach((x, i) => { const y = qn.get(i); if (!y) { if (!qb.has(i)) p("não entrou a questão " + i); return; } x.tentativas.forEach((t) => { if (!y.tentativas.some((u) => u.q === t.q)) p("não entrou a resposta de lá em " + i); }); });
    qb.forEach((x, i) => { if (!qa.has(i) && qo.has(i) && J(qo.get(i)) === J(x) && qn.has(i)) p("voltou a questão apagada " + i); });
    if (qn.size !== N.questoes.length) p("questão repetida");
    N.questoes.forEach((x) => { const t = x.tentativas.map((u) => u.q); if (J(t) !== J(t.slice().sort())) p("respostas fora de ordem em " + x.id); });
    ["fatos", "hist"].forEach((c) => { const m = id(N[c]); A[c].forEach((x) => { if (!m.has(x.id)) p("sumiu de " + c); }); O[c].forEach((x) => { if (!m.has(x.id)) p("não entrou em " + c); }); if (m.size !== N[c].length) p("repetido em " + c); });
    if (J(N.fatos.map((x) => x.t)) !== J(N.fatos.map((x) => x.t).sort())) p("fatos fora de ordem");
    if (J(N.hist.map((x) => x.q)) !== J(N.hist.map((x) => x.q).sort().reverse())) p("rodadas fora de ordem");
    const dia = (S) => S.diario.map((x) => J(x));
    dia(A).forEach((x) => { if (dia(N).indexOf(x) < 0) p("sumiu do diário"); }); dia(O).forEach((x) => { if (dia(N).indexOf(x) < 0) p("não entrou no diário"); });
    A.editais.forEach((e) => { const y = N.editais.filter((x) => x.id === e.id)[0]; if (!y) return p("sumiu o edital " + e.id); const o = O.editais.filter((x) => x.id === e.id)[0] || { progresso: {}, texto: "" }, b = B.editais.filter((x) => x.id === e.id)[0] || { texto: "" };
      Object.keys(Object.assign({}, e.progresso, o.progresso)).forEach((k) => { const ds = [(e.progresso[k] || {}).d || "", (o.progresso[k] || {}).d || ""].sort(); if (!y.progresso[k] || y.progresso[k].d !== ds[1]) p("marca errada em " + k); });
      linhas("plano", "eac_editais|e:" + e.id, e.texto, o.texto, b.texto, y.texto); });
    O.editais.forEach((e) => { if (!N.editais.some((x) => x.id === e.id)) p("não entrou o edital"); });
    function linhas(que, i, a, o, b, r) { const L = (x) => String(x || "").split("\n").filter(Boolean), lb = L(b), lr = L(r), e = disp.get(i);
      if (e !== "la") L(a).filter((l) => lb.indexOf(l) < 0).forEach((l) => { if (lr.indexOf(l) < 0) p("sumiu a linha daqui: " + que + " " + l); });
      if (e !== "ca") L(o).filter((l) => lb.indexOf(l) < 0).forEach((l) => { if (lr.indexOf(l) < 0) p("não entrou a linha de lá: " + que + " " + l); });
      if (e && r !== (e === "la" ? o : a)) p("a escolha não valeu: " + que); }
    T.forEach((t) => { const x = (S) => (S.resumos[t] || {}).texto || ""; linhas("resumo " + t, "eac_resumos|r:" + t, x(A), x(O), x(B), x(N)); });
    const cs = (S) => [].concat(...Object.keys(S.resumos).map((t) => linhasCartao(S.resumos[t].cartoes).map((l) => ({ t, l, f: l.split(" :: ")[0], r: l.split(" :: ")[1] })))), ca = cs(A), co = cs(O), cb = cs(B), cn = cs(N);
    const la = new Set(ca.map((c) => c.l)), lb = new Set(cb.map((c) => c.l)), ln = new Set(cn.map((c) => c.l));
    const perdeu = (c) => R.feitos.some((f) => f.disputa && f.disputa.escolha === "la" && f.disputa.campo === "cartao" && f.disputa.meu.split("\n").indexOf(c.l) >= 0), recusou = (c) => R.feitos.some((f) => f.disputa && f.disputa.escolha === "ca" && f.disputa.campo === "cartao" && f.disputa.dele.split("\n").indexOf(c.l) >= 0);
    ca.forEach((c) => { if (perdeu(c)) return; if (!ln.has(c.l) && !cn.some((x) => x.f === c.f || x.r === c.r)) p("sumiu o cartão " + c.l); if (!ln.has(c.l) && !lb.has(c.l)) p("perdeu a edição daqui no cartão " + c.l); });
    co.forEach((c) => { if (!ln.has(c.l) && !lb.has(c.l) && !recusou(c)) p("não entrou o cartão " + c.l); });
    cb.forEach((c) => { if (!la.has(c.l) && ln.has(c.l) && co.some((x) => x.t === c.t && x.l === c.l)) p("voltou o cartão apagado " + c.l); });
    const lo = new Set(co.map((c) => c.l));
    cb.forEach((c) => { if (ln.has(c.l) && la.has(c.l) && !lo.has(c.l) && co.some((x) => !lb.has(x.l) && (x.f === c.f || x.r === c.r))) p("o cartão editado lá virou dois: " + c.l); });
    ca.forEach((c) => { if (!lb.has(c.l)) cb.forEach((v) => { if ((v.f === c.f || v.r === c.r) && !la.has(v.l) && lo.has(v.l) && ln.has(v.l)) p("o cartão editado aqui virou dois: " + v.l); }); });
    if (ln.size !== cn.length) p("cartão repetido");
    ["leis", "juris"].forEach((c) => { Object.keys(A[c]).forEach((i) => { if (!N[c][i]) p("sumiu de " + c); }); Object.keys(O[c]).forEach((i) => { if (!N[c][i]) p("não entrou em " + c); }); });
    Object.keys(N.leis).forEach((i) => { const a = A.leis[i], o = O.leis[i], y = N.leis[i]; if (!a || !o) return; linhas("lei", "eac_leis|" + i, a.texto, o.texto, (B.leis[i] || {}).texto, y.texto);
      a.notasTrechos.concat(o.notasTrechos).forEach((x) => { if (!y.notasTrechos.some((z) => z.id === x.id)) p("nota da lei perdida"); }); a.topicos.concat(o.topicos).forEach((x) => { if (y.topicos.indexOf(x) < 0) p("tópico da lei perdido"); });
      const m = [a.pareiEm || "", o.pareiEm || ""].sort()[1]; if (R.feitos.some((f) => f.id === "eac_leis|" + i && f.como) && (y.pareiEm || "") !== m) p("o ponto de leitura não é o mais novo"); });
    Object.keys(N.juris).forEach((i) => { const a = A.juris[i], o = O.juris[i], y = N.juris[i]; if (a && o) { a.tags.concat(o.tags).forEach((x) => { if (y.tags.indexOf(x) < 0) p("etiqueta perdida"); }); Object.keys(Object.assign({}, a.rotulos, o.rotulos)).forEach((x) => { if (!y.rotulos[x]) p("rótulo perdido"); }); } });
    const vk = (S) => S.vinculos.map((x) => [x.a, x.b, x.editalB].join());
    vk(A).forEach((x) => { if (vk(N).indexOf(x) < 0) p("ligação daqui perdida"); }); vk(O).forEach((x) => { if (vk(N).indexOf(x) < 0 && vk(B).indexOf(x) < 0) p("ligação de lá não entrou"); }); vk(B).forEach((x) => { if (vk(A).indexOf(x) < 0 && vk(N).indexOf(x) >= 0) p("voltou a ligação desfeita"); });
    Object.keys(Object.assign({}, A.agenda, O.agenda)).forEach((k) => { const m = [(A.agenda[k] || {}).t || "", (O.agenda[k] || {}).t || ""].sort()[1], f = [A.agenda[k], O.agenda[k]].filter((x) => x && x.t === m)[0]; if (J(N.agenda[k]) !== J(f)) p("a agenda do cartão não é a mais nova, inteira"); });
    A.pastas.concat(O.pastas).forEach((x) => { const y = N.pastas.filter((z) => z.id === x.id)[0]; if (!y) return p("pasta perdida"); x.itens.forEach((i) => { if (!y.itens.some((z) => z.id === i.id)) p("item da pasta perdido"); }); });
    Object.keys(Object.assign({}, A.lidas, O.lidas)).forEach((t) => Object.keys(Object.assign({}, A.lidas[t], O.lidas[t])).forEach((k) => { const m = [((A.lidas[t] || {})[k] || {}).em || "", ((O.lidas[t] || {})[k] || {}).em || ""].sort()[1]; if (((N.lidas[t] || {})[k] || {}).em !== m) p("a parte lida não é a mais nova"); }));
    { const v = (S) => J(S.ocultos.slice().sort()), a = v(A), certo = a === v(B) ? v(O) : a; if (v(N) !== certo) p("o que está escondido da agenda: partida " + v(B) + ", daqui " + a + ", de lá " + v(O) + ", ficou " + v(N)); }
    linhasCartao(A.texto).concat(linhasCartao(O.texto)).forEach((l) => { if (linhasCartao(N.texto).indexOf(l) < 0) p("rascunho da bancada perdido"); });
  };
  const igual = (a, b) => api.bkcItens(a).size === api.bkcItens(b).size && !api.bkcSoma(api.bkcContar(api.bkcComparar(api.bkcItens(a), api.bkcItens(b)).traz));
  let perguntas = 0, iguais = 0;
  for (let c = 0; c < N; c++) {
    s = (semente || 1) + c * 7919; rel = Date.parse("2026-12-01T08:00:00Z"); n = 0;
    const erros = [], diz = (fase) => (m) => { if (erros.length < 6) erros.push(fase + ": " + m); };
    const B0 = VAZIO(); OPS.edital(B0); trabalhar(B0, 30 + int(50));
    const BD = dados(B0);
    /* a hora corre junto nos dois: metade do trabalho de um, metade do outro, em voltas */
    const a = copia(B0), o = copia(B0);
    for (let v = 0; v < 3; v++) { trabalhar(a, int(7)); trabalhar(o, int(7)); }
    const pc = { D: dados(a), fora: {}, copias: [BD] }, cel = { D: dados(o), fora: {}, copias: [] };
    const arq1 = copia(cel);
    const r1 = juntar(pc, arq1, BD, true);
    conferir(a, o, B0, abrir(r1.D), r1.R, diz("1"));
    perguntas += r1.R.feitos.filter((f) => f.disputa).length;
    /* de novo, o mesmo arquivo: nada */
    const pc2 = { D: r1.D, fora: r1.fora, copias: [BD, pc.D] };
    const r1b = juntar(c % 3 === 2 ? { D: r1.D, fora: r1.fora, copias: [r1.D] } : pc2, arq1, c % 3 === 1 ? BD : null, false);
    if (api.bkcSoma(api.bkjContar(r1b.R)) || r1b.R.feitos.some((f) => f.disputa)) diz("1b")("o mesmo arquivo trouxe de novo: " + J(r1b.R.feitos.filter((f) => f.como).map((f) => [f.id, f.como]).slice(0, 4)));
    /* o celular trabalhou mais um pouco e junta o que o computador já juntou */
    const mais = c % 2 ? trabalhar(copia(o), int(6)) : o;
    const cel2 = { D: dados(mais), fora: {}, copias: [cel.D] };
    const semBase = c % 4 === 0;
    const r2 = juntar(cel2, pc2, semBase ? null : cel.D, true);
    if (!semBase) conferir(mais, abrir(r1.D), o, abrir(r2.D), r2.R, diz("2"));
    if (!(c % 2) && r2.R.feitos.some((f) => f.disputa && pc2.fora[f.id])) diz("2")("perguntou de novo: " + J(r2.R.feitos.filter((f) => f.disputa && pc2.fora[f.id]).map((f) => [f.id, f.disputa.campo]).slice(0, 3)));
    /* e o computador olha o celular: só o que o celular fez depois */
    const cel3 = { D: r2.D, fora: r2.fora };
    const r3 = juntar(pc2, cel3, r1.D, false);
    const quis = new Set(r2.R.feitos.filter((f) => f.disputa).map((f) => f.id)), volta = r3.R.feitos.filter((f) => f.como && !quis.has(f.id));
    if (!(c % 2) && volta.length) diz("3")("vai e volta sem fim: " + J(volta.map((f) => [f.id, f.como]).slice(0, 4)));
    if (igual(r3.D, r2.D)) iguais++;
    if (erros.length) { falhas.push({ c, erros }); if (fala) console.log("caso " + c + "\n   " + erros.join("\n   ")); if (falhas.length >= 4) break; }
  }
  return { falhas, perguntas, iguais };
}
module.exports = { sortear };
if (require.main === module) {
  const t0 = Date.now(), r = sortear(Number(process.argv[2] || 200), Number(process.argv[3] || 1), true);
  console.log("falhas:", r.falhas.length, "· perguntas:", r.perguntas, "· terminaram iguais:", r.iguais, "·", Date.now() - t0, "ms");
  process.exit(r.falhas.length ? 1 : 0);
}
