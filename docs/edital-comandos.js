/* =====================================================================
 * OS DADOS DO EDITAL PELOS COMANDOS (v19.301.0)
 *
 * POR QUE EXISTE. Salário errado na ficha, a discursiva sem formato, uma disciplina com os pontos trocados: eram ajustes
 * que só a pessoa fazia, campo a campo, em duas telas (✎ Ficha e ⚖ Pontuação e cortes). Aqui um agente lê esses dados e
 * propõe a correção, com a fonte; a pessoa vê "como era / como fica" no painel e aceita. A virada do edital usa o mesmo
 * caminho para o que a ficha da pessoa e o edital publicado dizem diferente.
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ ecTexto, ecGravarTexto   o texto do plano: ler e gravar           │
 * │ ecDizer                  um dado do plano, escrito para a pessoa  │
 * │ ecTrocar                 troca UM dado no texto                   │
 * │ edital.ler, edital.ajustar   os comandos                          │
 * │ ecProporFicha            a diferença da virada vai ao painel      │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. TÓPICOS, RAMOS E PROGRESSO NÃO SE TOCAM. Depois de trocar, a contagem tem de ser a mesma; senão nada é gravado.
 *  2. QUEM ESCREVE O TEXTO SÃO AS FUNÇÕES DAS TELAS (gcFichaGravar, epPorDiscursiva, edMesclarPesos): nenhuma cópia.
 *  3. SEM FONTE NÃO HÁ PROPOSTA. Dado oficial sem dizer de onde saiu é palpite: o argumento "fonte" é obrigatório.
 *  4. A DISCURSIVA É UM ITEM SÓ. Aceitar metade do formato deixaria o cálculo da nota errado sem ninguém notar.
 * ===================================================================== */

const EC_VALE_RE = /^(?:[1-5]|\d{1,3}(?:[.,]\d+)?[pq])$/i;

/* ---------------- o texto do plano ---------------- */
function ecAberto(e) { const a = typeof edAberto === "function" ? edAberto() : null; return !!(a && e && a.id === e.id); }
/* o do edital aberto é o da tela: pode ter uma mudança que ainda não foi para a lista */
function ecTexto(e) { return String((ecAberto(e) ? $("editalTexto").value : e.texto) || ""); }
function ecConta(tx) {
  const r = lerEdital(tx);
  return r.disciplinas.map((d) => edNormalizar(d.nome) + ":" + d.topicos.length + ":" + d.topicos.reduce((s, tp) => s + (tp.ramos || []).length, 0)).sort().join("|");
}
/* outraConta: true só para quem muda tópicos de propósito e já conferiu a conta (topicos-comandos.js) */
function ecGravarTexto(e, novo, motivo, outraConta) {
  const antes = ecTexto(e);
  if (!outraConta && ecConta(antes) !== ecConta(novo)) throw new Error(t("ep_erro_conta"));
  const aberto = ecAberto(e);
  /* a primeira pergunta conserta a marca velha da bancada; a segunda diz se o texto novo pode ir para este edital */
  if (aberto && !(edPodeGravarNo(e, antes).ok && edPodeGravarNo(e, novo).ok)) throw new Error(t("ec_outro_dono"));
  guardarVersao(motivo, antes);
  if (aberto) { $("editalTexto").value = novo; edSalvar(); }
  else { e.texto = novo; e.tocado = new Date().toISOString(); edSalvarLista(); }
  if (e.texto !== novo) throw new Error(t("ec_outro_dono"));
  try { if (aberto) edRender(); } catch (x) {}
  try { hubPintarAgenda(); } catch (x) {}
}

/* ---------------- cada dado, dito e trocado ---------------- */
function ecVale(d) { return d && d.abs > 0 ? d.abs + (d.unidade || "q") : ""; }
function ecValeTxt(v) {
  const m = String(v).match(/^([\d.,]+)\s*([pq])$/i);
  return m ? t(/p/i.test(m[2]) ? "ep_vale_pontos" : "ep_vale_questoes", { n: m[1] }) : t("ep_peso15_tx", { n: v });
}
function ecMinTxt(m) { return !m ? "" : m.tipo === "pct" ? epMinTexto(m) : t("ep_vale_pontos", { n: m.valor }); }
function ecDiscTxt(d) {
  if (!d) return "";
  return [d.pontos ? t("ec_d_pontos", { n: d.pontos }) : "", d.objetiva ? t("ec_d_objetiva", { n: d.objetiva }) : "", d.minimo ? t("ec_d_minimo", { m: ecMinTxt(d.minimo) }) : "",
    d.linhas && d.linhas.max ? edLinhasTxt(d.linhas) : "", d.corrigida ? t("ep_conf_d_corr", { n: d.corrigida }) : "",
    (d.disciplinas || []).length ? t("ec_d_disc", { l: d.disciplinas.join("; ") }) : ""].filter(Boolean).join("\n");
}
function ecBlocosTxt(L) { return (L || []).map((b) => t("ec_bloco", { b: b.nome, m: epMinTexto(b.minimo) || t("ep_atual_sem_min"), l: b.disciplinas.join(", ") })).join("\n"); }
/* o valor de agora de um item: { valor, txt }. Para os pesos, só o das disciplinas do item */
function ecAgora(r, texto, k, item) {
  if (k.indexOf("ficha.") === 0) { const v = gcFichaDoTexto(texto)[k.slice(6)] || ""; return { valor: v, txt: ecFichaTxt(k.slice(6), v) }; }
  if (k === "discursiva") { const d = r.cfg.discursiva || null; return { valor: d, txt: ecDiscTxt(d) }; }
  if (k === "blocos") { const L = r.blocos.map((b) => ({ nome: b.nome, minimo: b.minimo || null, disciplinas: b.disciplinas.slice() })); return { valor: L, txt: ecBlocosTxt(L) }; }
  const L = (item || []).map((x) => { const d = r.disciplinas.find((y) => y.nome === x.disciplina); return { disciplina: x.disciplina, vale: d ? ecVale(d) || String(d.peso) : "" }; });
  return { valor: L, txt: ecPesosTxt(L) };
}
function ecPesosTxt(L) { return L.map((x) => x.disciplina + ": " + (x.vale ? ecValeTxt(x.vale) : "?")).join("\n"); }
function ecFichaTxt(campo, v) { return campo === "inscricoes" && v ? gcDataBr(v) : v; }

/* troca UM dado no texto e devolve o texto novo */
function ecTrocar(texto, k, valor) {
  if (k.indexOf("ficha.") === 0) {
    const f = gcFichaDoTexto(texto);
    if (valor) f[k.slice(6)] = valor; else delete f[k.slice(6)];
    return gcFichaGravar(texto, f);
  }
  if (k === "discursiva") return epPorDiscursiva(texto.split(/\r?\n/), valor).join("\n");
  const r = lerEdital(texto);
  if (k === "pesos") {
    const L = texto.split(/\r?\n/);
    valor.forEach((x) => {
      const d = r.disciplinas.find((y) => y.nome === x.disciplina);
      if (!d) throw new Error(t("ec_sem_disc", { d: x.disciplina }));
      /* o que vem depois do "|" (escolha, mínimo da linha) fica como está */
      const m = L[d.linha - 1].match(/^(\s*@\s*[^|]*?)(?:\s*::[^|]*)?(\s*\|.*)?$/);
      L[d.linha - 1] = m[1].trimEnd() + " :: " + x.vale + (m[2] ? " " + m[2].trim() : "");
    });
    return L.join("\n");
  }
  /* blocos: vira uma resposta "só pesos" com os pesos de agora, pela função que a tela já usa para mesclar */
  const linha = (n) => { const d = r.disciplinas.find((y) => y.nome === n); return "@ " + n + " :: " + (ecVale(d) || d.peso); };
  const dentro = new Set([].concat(...valor.map((b) => b.disciplinas)));
  const resp = r.disciplinas.filter((d) => !dentro.has(d.nome)).map((d) => linha(d.nome));
  valor.forEach((b) => { resp.push("& " + b.nome + (b.minimo ? " | minimo: " + b.minimo.valor + (b.minimo.tipo === "pct" ? "%" : "") : "")); b.disciplinas.forEach((n) => resp.push(linha(n))); });
  const x = edMesclarPesos(texto, resp.join("\n"));
  if (x.erro) throw new Error(x.erro);
  return x.texto;
}

/* ---------------- ler ---------------- */
eacComando("edital.ler", {
  titulo: "Ler um edital",
  descricao: "Os dados de um edital: ficha (banca, cargo, vagas, inscrições, salário, taxa, link), data da prova, quanto cada disciplina vale, blocos com nota mínima e o formato da discursiva. 'falta' diz o que o plano não tem.",
  esquema: { type: "object", properties: { edital: { type: "string", description: "id (de editais.listar). Sem ele: o aberto, ou o primeiro." } } },
  simular: ({ edital }) => {
    const e = eacEditalObrigatorio(edital), tx = ecTexto(e), r = lerEdital(tx), f = gcFichaDoTexto(tx), D = r.cfg.discursiva || null, f2 = r.cfg.fase2 || null;
    const min = (m) => (m ? m.valor + (m.tipo === "pct" ? "%" : "") : "");
    const vivas = r.disciplinas.filter((d) => !d.inativa);
    const falta = GC_FICHA_CAMPOS.filter((k) => !f[k]).map((k) => "ficha." + k);
    if (!vivas.every((d) => d.abs > 0)) falta.push("pesos");
    if (!r.blocos.some((b) => b.minimo)) falta.push("blocos");
    if (!D) falta.push("discursiva");
    return { edital: { id: e.id, nome: e.nome || r.cfg.concurso || "", aberto: ecAberto(e) }, prova: r.cfg.prova || "", previsto: r.cfg.previsto || "", fase2: f2 ? { prova: f2.prova || "" } : null, ficha: f,
      disciplinas: r.disciplinas.map((d) => ({ nome: d.nome, peso: d.peso, vale: ecVale(d), bloco: d.bloco || "", naoEscolhida: !!d.inativa })),
      blocos: r.blocos.map((b) => ({ nome: b.nome, minimo: min(b.minimo), disciplinas: b.disciplinas.slice() })),
      discursiva: D ? { pontos: D.pontos, objetiva: D.objetiva, minimo: min(D.minimo), linhas: D.linhas ? (D.linhas.min ? D.linhas.min + "-" : "") + D.linhas.max : "", corrigida: D.corrigida, disciplinas: D.disciplinas.slice() } : null, falta };
  },
});

/* ---------------- ajustar ---------------- */
/* o nome como está no plano; recusa, dizendo qual, o que não existe */
function ecDisc(r, nome) {
  const d = r.disciplinas.find((x) => edNormalizar(x.nome) === edNormalizar(nome));
  if (!d) throw new Error(t("ec_sem_disc", { d: nome }));
  return d.nome;
}
function ecMinLer(v) { const m = edMinimo(v); if (!m) throw new Error(t("ec_min_ruim", { v })); return m; }
/* tudo em pontos, tudo em questões ou tudo de 1 a 5: misturado, a fatia de cada disciplina sairia errada */
function ecMistura(r) {
  const V = r.disciplinas.filter((d) => !d.inativa), com = V.filter((d) => d.abs > 0);
  if (!com.length) return "";
  if (com.length < V.length) return t("ec_mistura", { l: V.filter((d) => !(d.abs > 0)).map((d) => d.nome).join(", ") });
  return com.some((d) => (d.unidade || "q") !== (com[0].unidade || "q")) ? t("ec_mistura_un") : "";
}
function ecSomaPontos(r) { const V = r.disciplinas.filter((d) => !d.inativa); return V.length && V.every((d) => d.abs > 0 && d.unidade === "p") ? V.reduce((s, d) => s + d.abs, 0) : 0; }

const EC_FICHA_DESC = { banca: "", cargo: "", vagas: "só o número", inscricoes: "o último dia, AAAA-MM-DD", salario: "como no edital: R$ 22.921,71", taxa: "como no edital", zerar: "'elimina' ou 'nao elimina': tirar zero em uma disciplina elimina o candidato?", edital: "o endereço (http ou https)" };
eacComando("edital.ajustar", {
  titulo: "Propor correções no edital",
  descricao: "Propõe corrigir dados de um edital a partir do documento oficial: ficha, quanto cada disciplina vale, blocos com nota mínima e o formato da discursiva. Mande só o que muda. Não mexe em tópicos, na data da prova nem no progresso. 'fonte' é obrigatória: o documento e o item de onde o dado saiu.",
  altera: true, tipo: "edital", umaAUma: true,
  esquema: { type: "object", required: ["fonte"], properties: {
    edital: { type: "string", description: "id (de editais.listar). Sem ele: o aberto, ou o primeiro." },
    ficha: { type: "object", properties: GC_FICHA_CAMPOS.reduce((o, k) => Object.assign(o, { [k]: Object.assign({ type: "string", maxLength: 300 }, EC_FICHA_DESC[k] ? { description: EC_FICHA_DESC[k] } : {}) }), {}) },
    pesos: { type: "array", maxItems: 80, items: { type: "object", required: ["disciplina", "vale"], properties: {
      disciplina: { type: "string" }, vale: { type: "string", description: "'24p' = 24 pontos, '10q' = 10 questões, ou 1 a 5 quando o edital não diz" } } } },
    blocos: { type: "array", maxItems: 20, description: "todos os blocos do edital: os de hoje são trocados por estes", items: { type: "object", required: ["nome", "minimo", "disciplinas"], properties: {
      nome: { type: "string", maxLength: 120 }, minimo: { type: "string", description: "'50%', ou o número de acertos" }, disciplinas: { type: "array", maxItems: 80, items: { type: "string" } } } } },
    discursiva: { type: "object", properties: {
      pontos: { type: "number", minimum: 1, maximum: 1000 }, objetiva: { type: "number", minimum: 1, maximum: 1000, description: "quanto vale a prova objetiva inteira" },
      minimo: { type: "string", description: "'50%' ou pontos" }, linhas: { type: "string", maxLength: 20, description: "'20-30' ou só o máximo" },
      corrigida: { type: "integer", minimum: 1, maximum: 100000, description: "quantas provas são corrigidas" }, disciplinas: { type: "array", maxItems: 30, items: { type: "string" } } } } } },
  simular: ({ edital, ficha, pesos, blocos, discursiva }) => {
    const e = eacEditalObrigatorio(edital), tx0 = ecTexto(e), itens = [], iguais = [];
    let tx = tx0;
    const por = (k, rot, valor, avisos) => {
      const a = ecAgora(lerEdital(tx0), tx0, k, valor);
      tx = ecTrocar(tx, k, valor);
      const d = ecAgora(lerEdital(tx), tx, k, valor);
      if (a.txt === d.txt || (k.indexOf("ficha.") === 0 && gcMesmoDado(k.slice(6), a.valor, d.valor))) { iguais.push(k); return; }
      itens.push({ k, forma: "campo", onde: rot, antes: a.txt, depois: d.txt, valor: d.valor, avisos: avisos || [] });
    };
    if (ficha) GC_FICHA_CAMPOS.forEach((k) => {
      let v = gcLimparValor(ficha[k]);
      if (!v) return;
      if (k === "edital" && !gcLinkSeguro(v)) throw new Error(t("gc_ficha_link_ruim"));
      if (k === "inscricoes") { v = gcDataIso(v); if (!v) throw new Error(t("ec_data_ruim", { v: ficha[k] })); }
      if (k === "zerar") { v = gcZerarDe(v); if (!v) throw new Error(t("ec_zerar_ruim", { v: ficha[k] })); }
      por("ficha." + k, t("gc_f_" + k), v);
    });
    if (pesos) {
      const r = lerEdital(tx0), vistos = new Set();
      const L = pesos.map((x) => {
        const disciplina = ecDisc(r, x.disciplina), vale = String(x.vale).replace(/\s+/g, "").replace(",", ".").toLowerCase();
        if (!EC_VALE_RE.test(vale) || /^0+(?:\.0+)?[pq]$/.test(vale)) throw new Error(t("ec_vale_ruim", { d: disciplina, v: x.vale }));
        if (vistos.has(disciplina)) throw new Error(t("ec_disc_dupla", { d: disciplina }));
        vistos.add(disciplina);
        return { disciplina, vale };
      }).filter((x) => { const d = r.disciplinas.find((y) => y.nome === x.disciplina); return (ecVale(d) || String(d.peso)) !== x.vale; });
      if (L.length) {
        por("pesos", t("ec_r_pesos"), L);
        const mist = ecMistura(lerEdital(tx));
        if (mist) return { recusa: mist, resumo: { edital: e.nome || "" } };
      } else iguais.push("pesos");
    }
    if (blocos) {
      const r = lerEdital(tx0), vistos = new Set();
      por("blocos", t("ec_r_blocos"), blocos.map((b) => ({ nome: gcLimparValor(b.nome), minimo: ecMinLer(b.minimo), disciplinas: b.disciplinas.map((n) => {
        const d = ecDisc(r, n);
        if (vistos.has(d)) throw new Error(t("ec_disc_dupla", { d }));
        vistos.add(d); return d;
      }) })));
    }
    if (discursiva && Object.keys(discursiva).length) {
      const r = lerEdital(tx), soma = ecSomaPontos(r), x = discursiva;
      const d = Object.assign({ pontos: 0, objetiva: 0, minimo: null, linhas: null, corrigida: 0, disciplinas: [] }, r.cfg.discursiva || {});
      if (x.pontos) d.pontos = x.pontos;
      if (x.objetiva) d.objetiva = x.objetiva; else if (!d.objetiva) d.objetiva = soma;
      if (x.minimo) d.minimo = ecMinLer(x.minimo);
      if (x.linhas) { d.linhas = edLerDiscursiva(["linhas: " + x.linhas]).linhas; if (!d.linhas) throw new Error(t("ec_linhas_ruim", { v: x.linhas })); }
      if (x.corrigida) d.corrigida = x.corrigida;
      if (x.disciplinas) d.disciplinas = x.disciplinas.map((n) => ecDisc(r, n));
      const f = [d.pontos ? "" : t("ep_disc_f_pontos"), d.objetiva ? "" : t("ep_disc_f_objetiva"), d.disciplinas.length ? "" : t("ep_disc_f_disc")].filter(Boolean);
      if (f.length) return { recusa: t("ec_disc_falta", { f: f.join(", ") }), resumo: { edital: e.nome || "" } };
      por("discursiva", t("ec_r_disc"), d, soma && d.objetiva !== soma ? [{ c: "soma_objetiva", a: d.objetiva, b: soma }] : []);
    }
    const resumo = { edital: e.nome || "", muda: itens.map((x) => x.k), jaEstao: iguais };
    if (!itens.length) return { recusa: t(iguais.length ? "ec_nada_muda" : "ec_nada_pedido"), resumo };
    if (ecConta(tx) !== ecConta(tx0)) return { recusa: t("ep_erro_conta"), resumo };
    return { resumo, planos: [{ titulo: t(itens.length === 1 ? "ec_tit1" : "ec_tit", { n: itens.length, r: itens[0].onde }), onde: e.nome || "", dados: { edital: e.id }, itens }] };
  },
  conferir: (p, it) => {
    const e = eacEditalPorId(p.dados.edital);
    if (!e) return "sem_edital";
    const tx = ecTexto(e), a = ecAgora(lerEdital(tx), tx, it.k, it.valor).txt;
    return a === it.depois ? "repetida" : a === it.antes ? "" : "mudou";
  },
  aplicar: (p, itens) => {
    const e = eacEditalPorId(p.dados.edital), antes = ecTexto(e);
    const volta = itens.map((it) => ({ k: it.k, valor: ecAgora(lerEdital(antes), antes, it.k, it.valor).valor }));
    const novo = itens.reduce((tx, it) => ecTrocar(tx, it.k, it.valor), antes);
    /* o que a pessoa aceitou é o que tem de estar escrito */
    const r = lerEdital(novo);
    if (itens.some((it) => ecAgora(r, novo, it.k, it.valor).txt !== it.depois)) throw new Error(t("ep_erro_conta"));
    ecGravarTexto(e, novo, t("ec_versao", { e: e.nome || "" }));
    reg("EDITAL", "dados ajustados pelo painel: " + (e.nome || e.id), itens.map((it) => it.k + ": " + estCorta(it.antes || "—", 60) + " → " + estCorta(it.depois, 60)).join(" · ") + (p.fonte ? " · fonte: " + p.fonte : ""));
    return { antes, depois: novo, volta };
  },
  desfazer: (p) => {
    const e = eacEditalPorId(p.dados.edital), R = p.recibo;
    if (!e) return { ok: false, motivo: "mudou" };
    const tx = ecTexto(e);
    let novo = R.antes;
    /* o plano mudou depois do aceite: volta só o que o aceite trocou, se ainda estiver como ele deixou */
    if (tx !== R.depois) {
      const r = lerEdital(tx);
      if (R.volta.some((v) => { const it = p.itens.find((x) => x.k === v.k); return ecAgora(r, tx, v.k, it.valor).txt !== it.depois || (v.k === "blocos" && !v.valor.length); })) return { ok: false, motivo: "mudou" };
      novo = R.volta.reduce((a, v) => ecTrocar(a, v.k, v.valor), tx);
    }
    ecGravarTexto(e, novo, t("ec_versao", { e: e.nome || "" }));
    reg("EDITAL", "ajuste do painel desfeito: " + (e.nome || e.id), R.volta.map((v) => v.k).join(", "));
    return { ok: true };
  },
});

/* A VIRADA: onde a ficha da pessoa e a do edital publicado discordam, fica a dela, e a diferença vai ao painel para ela
 * escolher. Antes, só uma linha na conferência avisava, e o dado velho ficava no plano. Devolve { ids, campos }. */
async function ecProporFicha(e, dif) {
  const out = { ids: [], campos: dif.map((x) => t("gc_f_" + x.k)) };
  if (!e || !dif.length) return out;
  const ficha = {};
  dif.forEach((x) => { ficha[x.k] = x.novo; });
  const r = await eacExecutar("edital.ajustar", { edital: e.id, ficha, fonte: t("ec_fonte_virada"), motivo: t("ec_motivo_virada"), trabalho: t("ec_trab_virada") });
  if (r.ok) out.ids = r.ids; else reg("VIRADA", "a diferença da ficha não foi ao painel", r.mensagem);
  return out;
}
