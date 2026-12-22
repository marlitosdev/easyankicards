/* =====================================================================
 * (19.256.0) GUIA DO CONCURSO — A FICHA E A INCIDÊNCIA DAS PROVAS ANTERIORES
 *
 * O PEDIDO (comparando com os "Guias" do TEC): o edital aberto mostrar, em cima, a ficha do concurso (banca, cargo,
 * vagas, inscrições, salário, taxa, o PDF do edital) e o que a banca mais cobrou nas provas anteriores DESTE concurso,
 * ao lado do tempo que você deu a cada disciplina — "10% das questões e 2% do seu tempo" é o tipo de frase que muda
 * a semana de estudo.
 *
 * A FICHA mora no TEXTO do edital, numa linha própria, como a discursiva:
 *     # ficha | banca: Cebraspe | cargo: Auditor Fiscal | vagas: 40 | inscricoes: 2026-10-21 | salario: 25270,65
 *             | taxa: 300 | edital: https://...
 * Fonte única: sobrevive a backup, exportação e às reescritas de rotina (edParaTexto devolve a linha). Fica fora da
 * linha principal ("# SEFAZ AL | prova: … | horas: …") porque as reescritas dela (horas, escolhas) só conhecem os
 * campos de sempre e apagariam os outros.
 *
 * A INCIDÊNCIA vem de uma tabela "matéria → quantas questões" que a pessoa cola (ou o HTML do guia do TEC salvo no
 * computador). O banco de questões do app NÃO serve de fonte: o campo "concurso" de uma questão guarda o edital em que
 * ela foi encaixada, não a prova de onde veio — contar por ele mediria o que a pessoa importou, não o que a banca
 * cobrou. Cada matéria da tabela é ligada a uma disciplina do edital (sugestão automática por palavras em comum; a
 * pessoa corrige); o que não tem par fica como "fora do edital", contado no total e mostrado à parte.
 * A incidência fica no registro do edital (e.incidencia), que vai junto no backup.
 * ===================================================================== */

/* ---------------------------------------------------------------------
 * A FICHA
 * --------------------------------------------------------------------- */
/* a ordem é a da tela; "chave" é como o campo aparece no texto (sem acento, para digitar fácil) */
const GC_FICHA_CAMPOS = ["banca", "cargo", "vagas", "inscricoes", "salario", "taxa", "zerar", "edital"];
const GC_FICHA_RE = /^#\s*ficha\s*(\||$)/i;

function gcNormal(s) {
  return String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim();
}
/* "inscrições" → "inscricoes"; aceita as grafias que uma pessoa (ou a IA) escreveria */
function gcCampoDe(k) {
  const n = gcNormal(k).replace(/\s+/g, "");
  if (/^banca/.test(n)) return "banca";
  if (/^cargo/.test(n)) return "cargo";
  if (/^vagas?/.test(n)) return "vagas";
  if (/^inscri/.test(n)) return "inscricoes";
  if (/^salario|^remunera|^vencimento/.test(n)) return "salario";
  if (/^taxa/.test(n)) return "taxa";
  if (/^zerar|^notazero|^zero/.test(n)) return "zerar";
  if (/^edital|^link|^url|^pdf/.test(n)) return "edital";
  return "";
}
/* (19.307.0) "zerar: elimina" — tirar zero em uma disciplina elimina? "elimina" | "nao elimina" | "" (o edital não diz) */
function gcZerarDe(v) {
  const n = gcNormal(v);
  if (/^nao (?:diz|informa|consta|especifica|menciona)/.test(n)) return "";
  if (/^(?:nao|pode|livre)\b/.test(n)) return "nao elimina";
  return /^sim\b|elimina|reprova|desclassifica/.test(n) ? "elimina" : "";
}
/* um valor nunca pode quebrar a linha: sem "|" e sem quebra */
function gcLimparValor(v) { return String(v == null ? "" : v).replace(/[|\r\n]+/g, " ").replace(/\s+/g, " ").trim(); }

/* lê as partes depois de "# ficha" (ou a linha inteira). O separador é o PRIMEIRO ":" — o link do edital tem outros. */
function gcLerFicha(partes) {
  const lista = Array.isArray(partes) ? partes : String(partes || "").replace(GC_FICHA_RE, "").split("|");
  const f = {};
  lista.forEach((p) => {
    const s = String(p || "");
    const i = s.indexOf(":");
    if (i < 0) return;
    const campo = gcCampoDe(s.slice(0, i));
    const v = gcLimparValor(s.slice(i + 1));
    if (campo && v) f[campo] = v;
  });
  if (f.vagas && /^\d+$/.test(f.vagas.replace(/\D/g, "")) && /^\s*\d[\d.\s]*$/.test(f.vagas)) f.vagas = f.vagas.replace(/\D/g, "");
  if (f.inscricoes) f.inscricoes = gcDataIso(f.inscricoes) || f.inscricoes;
  if (f.zerar) { f.zerar = gcZerarDe(f.zerar); if (!f.zerar) delete f.zerar; }
  return f;
}
function gcFichaVazia(f) { return !f || !GC_FICHA_CAMPOS.some((k) => f[k]); }
function gcLinhaFicha(f) {
  if (gcFichaVazia(f)) return "";
  const p = ["ficha"];
  GC_FICHA_CAMPOS.forEach((k) => { const v = gcLimparValor(f[k]); if (v) p.push(k + ": " + v); });
  return "# " + p.join(" | ");
}
function gcFichaDoTexto(raw) {
  const l = String(raw || "").split(/\r?\n/).find((x) => GC_FICHA_RE.test(x.trim()));
  return l ? gcLerFicha(l.trim()) : {};
}
/* grava a ficha no texto: troca a linha que existe; senão entra logo depois das linhas "#" do começo (cabeçalho, fase
 * 2, discursiva), nunca antes do cabeçalho — as reescritas de horas e escolhas tocam a PRIMEIRA linha "#". Ficha
 * vazia tira a linha. */
function gcFichaGravar(raw, f) {
  const L = String(raw || "").split(/\r?\n/);
  const nova = gcLinhaFicha(f);
  const i = L.findIndex((x) => GC_FICHA_RE.test(x.trim()));
  if (i >= 0) {
    if (nova) L[i] = nova; else L.splice(i, 1);
    return L.join("\n");
  }
  if (!nova) return L.join("\n");
  let pos = 0;
  while (pos < L.length && /^\s*#/.test(L[pos])) pos++;
  if (pos === 0) {
    /* sem cabeçalho nenhum: a ficha não pode virar a primeira linha "#" (seria lida como o cabeçalho) — fica no fim */
    return L.join("\n").replace(/\s*$/, "") + "\n" + nova;
  }
  L.splice(pos, 0, nova);
  return L.join("\n");
}

/* (19.301.0) O MESMO DADO ESCRITO DE OUTRO JEITO NÃO É DIFERENÇA: "R$ 22.921,71" e "22921,71", "4/2/2027" e "2027-02-04" */
function gcNumero(v) {
  const s = String(v || "").replace(/r\$|reais|\s/gi, "");
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const n = Number(s.indexOf(",") >= 0 ? s.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(?:\.\d{3})+$/.test(s) ? s.replace(/\./g, "") : s);
  return isFinite(n) ? n : null;
}
function gcMesmoDado(campo, a, b) {
  if (gcNormal(a) === gcNormal(b)) return true;
  if (campo === "inscricoes") return !!gcDataIso(a) && gcDataIso(a) === gcDataIso(b);
  if (campo !== "salario" && campo !== "taxa" && campo !== "vagas") return false;
  const x = gcNumero(a), y = gcNumero(b);
  return x !== null && x === y;
}
/* onde as duas fichas têm o campo e dizem coisas diferentes: [{ k, velho, novo }] */
function gcFichaDiferencas(a, b) {
  return GC_FICHA_CAMPOS.filter((k) => a[k] && b[k] && !gcMesmoDado(k, a[k], b[k])).map((k) => ({ k, velho: a[k], novo: b[k] }));
}

/* (19.258.0) A REVISÃO COM IA NÃO APAGA A FICHA. O plano corrigido substitui o texto inteiro; se a IA devolver sem a linha
 * "# ficha" (ou com campos a menos), o que a pessoa já tinha preenchido sumiria. O que JÁ está no plano manda — pode ter
 * sido digitado à mão no guia —, e a resposta da IA só completa os campos vazios. PURA.
 * Devolve { txt, manteve: [campos levados do plano atual], completou: [campos novos que vieram da IA] }. */
function gcFichaManter(antigo, novo) {
  const fa = gcFichaDoTexto(antigo), fn = gcFichaDoTexto(novo);
  const out = { txt: String(novo == null ? "" : novo), manteve: [], completou: [] };
  if (gcFichaVazia(fa)) return out;
  const junta = {};
  GC_FICHA_CAMPOS.forEach((k) => {
    if (fa[k]) { junta[k] = fa[k]; if (fn[k] !== fa[k]) out.manteve.push(k); }
    else if (fn[k]) { junta[k] = fn[k]; out.completou.push(k); }
  });
  if (out.manteve.length) out.txt = gcFichaGravar(out.txt, junta);
  return out;
}

/* "21/10/2026", "21-10-2026", "2026-10-21" → "2026-10-21" ("" quando não é data) */
function gcDataIso(s) {
  const t0 = String(s || "").trim();
  let m = t0.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return m[1] + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0");
  m = t0.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
  return "";
}
/* dias de hoje até a data ISO (negativo = já passou; null = sem data) */
function gcDiasAte(iso, hoje) {
  const d = gcDataIso(iso);
  if (!d) return null;
  const h = hoje || (typeof hojeISO === "function" ? hojeISO() : new Date().toISOString().slice(0, 10));
  return Math.round((new Date(d + "T00:00:00") - new Date(String(h).slice(0, 10) + "T00:00:00")) / 86400000);
}
/* o estilo de prova que a banca usa: Cebraspe = certo/errado; as outras conhecidas = múltipla escolha; "" = não sei */
function gcEstiloDaBanca(banca) {
  const n = gcNormal(banca);
  if (!n) return "";
  if (/cebraspe|cespe/.test(n)) return "ce";
  if (/\b(fcc|fgv|vunesp|cesgranrio|aocp|ibfc|idecan|quadrix|consulplan|iades|fundatec|ibade|cetro|esaf|fumarc|objetiva|cebraspe)\b/.test(n)) return "me";
  return "";
}
/* o link do edital só vale se for http(s): nada de "javascript:" vindo de texto colado */
function gcLinkSeguro(u) {
  const s = String(u || "").trim();
  return /^https?:\/\/[^\s]+$/i.test(s) ? s : "";
}

/* ---------------------------------------------------------------------
 * A INCIDÊNCIA
 * --------------------------------------------------------------------- */
/* LÊ UMA TABELA "MATÉRIA → QUANTIDADE" DE QUALQUER JEITO QUE ELA VENHA COLADA:
 *   "Direito Tributário 134"            (na mesma linha, número no fim)
 *   "Direito Tributário — 134 questões" / "Direito Tributário: 10,74%"
 *   "Direito Tributário" ⏎ "134 Questões" (nome numa linha, número na seguinte — como sai copiando do TEC)
 *   o gráfico do guia do TEC: primeiro a lista de nomes, depois a lista de "N Questões" na mesma ordem.
 * Devolve [{ nome, n, pct }] — n (quantidade) quando houver; pct quando só vier o percentual. Repetidos somam. */
function gcIncLerTexto(txt) {
  const linhas = String(txt || "").split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  /* a cópia da página inteira do guia do TEC traz a tabela "Matéria → %": ela é a fonte exata */
  const tab = gcIncTabelaTec(linhas);
  if (tab) return tab.itens;
  const numDe = (s) => {
    const m = s.match(/^(\d{1,5}(?:[.,]\d+)?)\s*(%|quest(?:ao|ão|oes|ões)\b\.?)?$/i);
    if (!m) return null;
    /* um ano sozinho ("2021", do filtro de anos) não é quantidade */
    if (!m[2] && /^(19|20)\d{2}$/.test(m[1])) return null;
    const v = Number(m[1].replace(",", "."));
    return isFinite(v) ? { v, pct: m[2] === "%" } : null;
  };
  /* cabeçalhos e filtros que aparecem na cópia e não são matéria */
  const ruido = (s) => /^(materia|matéria|todas as materias|todas as matérias|todos os anos|quest(oes|ões)|\d{4})$/i.test(s);
  const pares = [];
  /* 1. número na mesma linha */
  const soltos = [];
  linhas.forEach((l) => {
    const m = l.match(/^(.*?[A-Za-zÀ-ÿ)].*?)\s*[:\-–—=]?\s*(\d{1,5}(?:[.,]\d+)?)\s*(%|quest(?:ao|ão|oes|ões)\b\.?)?$/i);
    if (m && !/^\d{4}$/.test(l) && m[1].trim().length >= 3 && !(!m[3] && /^(19|20)\d{2}$/.test(m[2]))) {
      const v = Number(m[2].replace(",", "."));
      pares.push({ nome: m[1].replace(/[\s:\-–—=]+$/, "").trim(), v, pct: m[3] === "%" });
    } else soltos.push(l);
  });
  /* 2. nome e número em linhas separadas: alterna nome ⏎ número, ou uma lista de nomes seguida da lista de números */
  if (soltos.length) {
    const nomes = [], nums = [];
    let alternado = [];
    for (let k = 0; k < soltos.length; k++) {
      const s = soltos[k];
      const nu = numDe(s);
      if (nu) {
        nums.push(nu);
        if (nomes.length && alternado.length < nomes.length && k > 0 && !numDe(soltos[k - 1])) alternado.push({ nome: nomes[nomes.length - 1], v: nu.v, pct: nu.pct });
      } else if (!ruido(s) && /[A-Za-zÀ-ÿ]/.test(s)) nomes.push(s);
    }
    if (alternado.length && alternado.length === nums.length) alternado.forEach((p) => pares.push(p));
    else if (nomes.length && nums.length) {
      /* listas em blocos: casa os nomes do FIM da lista de nomes com os números (o gráfico repete os nomes no eixo,
       * e os primeiros nomes podem ser o filtro "Todas as matérias" com a lista inteira) */
      const k0 = Math.max(0, nomes.length - nums.length);
      const nn = nomes.slice(k0);
      nn.forEach((nome, k) => { if (nums[k]) pares.push({ nome, v: nums[k].v, pct: nums[k].pct }); });
    }
  }
  const porNome = new Map();
  pares.forEach((p) => {
    const nome = p.nome.replace(/\s+/g, " ").trim();
    if (!nome || ruido(nome)) return;
    const k = gcNormal(nome);
    const a = porNome.get(k) || { nome, n: 0, pct: 0 };
    if (p.pct) a.pct += p.v; else a.n += Math.round(p.v);
    porNome.set(k, a);
  });
  return Array.from(porNome.values()).filter((a) => a.n > 0 || a.pct > 0)
    .map((a) => ({ nome: a.nome, n: a.n || 0, pct: a.n ? null : Math.round(a.pct * 100) / 100 }));
}

/* O HTML DO GUIA DO TEC SALVO NO COMPUTADOR: tira as tags e lê só o trecho "Análise geral dos concursos anteriores"
 * (o resto da página tem números que não são incidência — questões de caderno, preços…). Dentro dele, o gráfico traz
 * o filtro de matérias, os anos, o eixo (0%…12%), os nomes e "N Questões" na ordem das barras. */
function gcIncDoHtml(html) {
  let s = String(html || "")
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, "\n")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, "\"");
  const ini = s.search(/an[áa]lise geral dos concursos anteriores/i);
  if (ini < 0) return { itens: [], achou: false };
  s = s.slice(ini);
  const L = s.split(/\n/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
  const tab = gcIncTabelaTec(L);
  if (tab) return { itens: tab.itens, achou: true, total: tab.total };
  /* sem a tabela (página salva pela metade): o texto do trecho vai para o leitor genérico */
  return { itens: gcIncLerTexto(L.join("\n")), achou: true, total: null };
}
/* A FONTE CERTA NO GUIA DO TEC É A TABELA "Matéria → %" do fim do trecho (a do balão do gráfico): os rótulos
 * "N Questões" das barras saem DOBRADOS nas barras curtas (o gráfico escreve o número dentro e fora delas), e casar
 * nome com número por posição errava do meio da lista em diante. A quantidade sai do percentual, na escala da PRIMEIRA
 * barra (a maior, cujo rótulo nunca dobra): 134 questões a 10,74% → 1248 no total. null = não há a tabela. */
function gcIncTabelaTec(L) {
  const kMat = L.findIndex((x) => /^mat[ée]ria$/i.test(x));
  if (kMat < 0) return null;
  const tabela = [];
  for (let i = kMat + 1; i + 1 < L.length; i += 2) {
    const m = L[i + 1].match(/^(\d{1,3}(?:[.,]\d+)?)\s*%$/);
    if (!m || !/[A-Za-zÀ-ÿ]/.test(L[i])) break;
    tabela.push({ nome: L[i], pct: Number(m[1].replace(",", ".")) });
  }
  if (tabela.length < 2) return null;
  const primeiro = L.slice(0, kMat).find((x) => /^\d{1,5}\s*quest(?:ao|ão|oes|ões)$/i.test(x));
  const n0 = primeiro ? Number(primeiro.match(/^(\d+)/)[1]) : 0;
  const total = n0 && tabela[0].pct ? n0 / (tabela[0].pct / 100) : 0;
  const itens = tabela.map((x) => ({ nome: x.nome, n: total ? Math.max(1, Math.round((x.pct / 100) * total)) : 0, pct: total ? null : x.pct }));
  return { itens, total: total ? Math.round(total) : null };
}

/* palavras que não ajudam a ligar uma matéria a uma disciplina */
const GC_INC_VAZIAS = new Set("de da do das dos e em a o as os para com ti no na nos nas geral gerais doutrina leis federais cf 1988 especial basico basica nocoes".split(" "));
/* as palavras de um nome, reduzidas aos 5 primeiros caracteres ("estados" e "estadual" viram "estad") */
function gcPalavras(s) {
  return Array.from(new Set(gcNormal(s).split(" ").filter((w) => w.length > 1 && !GC_INC_VAZIAS.has(w)).map((w) => w.slice(0, 5))));
}
/* A DISCIPLINA DO EDITAL MAIS PARECIDA COM A MATÉRIA. Palavra que aparece em várias disciplinas ("direito",
 * "tributária", "pública") vale pouco (1 ÷ em quantas aparece) — sem isso "Direito Penal" ia parar em "Direito
 * Constitucional" e "Legislação Tributária Federal" na estadual. A nota é a fatia do nome coberta pelas palavras em
 * comum, a maior das duas (a da matéria e a da disciplina): "Estatística" cobre "Estatística e Probabilidade" pela
 * matéria; "Legislação Tributária dos Estados e do DF" cobre "Legislação Tributária Estadual" pela disciplina.
 * Abaixo de 0,8 devolve "" — melhor "fora do edital" (a pessoa liga à mão) que um par inventado. */
function gcIncSugerir(nomeMateria, disciplinas) {
  const ds = (disciplinas || []).map((d) => ({ d, w: gcPalavras(d) })).filter((x) => x.w.length);
  const df = {};
  ds.forEach((x) => x.w.forEach((w) => { df[w] = (df[w] || 0) + 1; }));
  const peso = (w) => (df[w] ? 1 / df[w] : 1);
  const a = gcPalavras(nomeMateria);
  if (!a.length) return "";
  const pa = a.reduce((s, w) => s + peso(w), 0);
  let melhor = "", nota = 0, desempate = 0;
  ds.forEach((x) => {
    if (gcNormal(x.d) === gcNormal(nomeMateria)) { if (nota < 9) { nota = 9; melhor = x.d; } return; }
    const comum = a.filter((w) => x.w.indexOf(w) >= 0);
    if (!comum.length) return;
    const pc = comum.reduce((s, w) => s + peso(w), 0);
    const pb = x.w.reduce((s, w) => s + peso(w), 0);
    const cobM = pc / pa, cobD = pc / pb;
    const s = Math.max(cobM, cobD), dmp = Math.min(cobM, cobD);
    if (s > nota + 1e-9 || (Math.abs(s - nota) < 1e-9 && dmp > desempate)) { nota = s; desempate = dmp; melhor = x.d; }
  });
  return nota >= 0.8 ? melhor : "";
}
/* monta a incidência guardável: cada item com a disciplina ligada ("" = fora do edital) */
function gcIncMontar(itens, disciplinas, fonte, quando) {
  const ls = (itens || []).map((x) => ({ nome: x.nome, n: x.n || 0, pct: x.pct == null ? null : x.pct, disc: gcIncSugerir(x.nome, disciplinas) }));
  return { fonte: fonte || "colado", quando: quando || (typeof hojeISO === "function" ? hojeISO() : new Date().toISOString().slice(0, 10)), itens: ls };
}
/* a fatia de cada disciplina do edital nas provas anteriores (por quantidade; sem quantidade, pelo percentual) */
function gcIncPorDisciplina(inc) {
  const itens = (inc && inc.itens) || [];
  const porQtd = itens.some((x) => x.n > 0);
  const val = (x) => (porQtd ? (x.n || 0) : (x.pct || 0));
  const total = itens.reduce((s, x) => s + val(x), 0);
  const mapa = new Map();
  let fora = 0;
  itens.forEach((x) => {
    if (!x.disc) { fora += val(x); return; }
    const a = mapa.get(x.disc) || { disc: x.disc, valor: 0, materias: [] };
    a.valor += val(x);
    a.materias.push(x.nome);
    mapa.set(x.disc, a);
  });
  const pct = (v) => (total ? Math.round((v / total) * 1000) / 10 : 0);
  const linhas = Array.from(mapa.values()).map((a) => ({ disc: a.disc, valor: a.valor, pct: pct(a.valor), materias: a.materias }))
    .sort((x, y) => y.valor - x.valor || x.disc.localeCompare(y.disc));
  return { total, porQtd, linhas, fora: { valor: fora, pct: pct(fora) } };
}
/* AO LADO DO SEU TEMPO E DO PESO NO EDITAL: para cada disciplina, a fatia nas provas anteriores, a fatia no seu tempo
 * de estudo e a fatia na prova pelo edital. "alerta" quando a banca cobra bem mais do que o seu tempo acompanha
 * (5 pontos percentuais ou mais de diferença, e a disciplina com pelo menos 3% das questões). */
function gcIncComparar(porDisc, tempoMin, pesoPct) {
  const tempo = tempoMin || {};
  const totalMin = Object.keys(tempo).reduce((s, k) => s + (Number(tempo[k]) || 0), 0);
  const chaveT = {};
  Object.keys(tempo).forEach((k) => { chaveT[gcNormal(k)] = Number(tempo[k]) || 0; });
  const chaveP = {};
  Object.keys(pesoPct || {}).forEach((k) => { chaveP[gcNormal(k)] = Number(pesoPct[k]) || 0; });
  return ((porDisc && porDisc.linhas) || []).map((l) => {
    const min = chaveT[gcNormal(l.disc)] || 0;
    const tempoPct = totalMin ? Math.round((min / totalMin) * 1000) / 10 : null;
    const peso = chaveP[gcNormal(l.disc)];
    const alerta = tempoPct != null && l.pct >= 3 && l.pct - tempoPct >= 5;
    return { disc: l.disc, incPct: l.pct, valor: l.valor, tempoMin: min, tempoPct, pesoPct: peso == null ? null : peso, alerta, materias: l.materias };
  });
}

/* =====================================================================
 * A TELA: o cartão do guia no topo do edital aberto (#edGuia) e uma janela só (#dlgGuia) para as três tarefas —
 * editar a ficha, importar a incidência e ligar as matérias às disciplinas.
 * ===================================================================== */
const GC_INC_VISIVEIS = 8;
let gcIncVerTodas = false;

function gcEl(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
}
function gcBotao(cls, txt, fn, tip) {
  const b = gcEl("button", cls, txt);
  b.type = "button";
  if (tip) b.title = tip;
  b.onclick = fn;
  return b;
}
function gcReg(oque, detalhe) { try { reg("GUIA", oque, detalhe || ""); } catch (e) {} }
function gcToast(txt, ms) { try { toastMsg(txt, ms || 3500); } catch (e) {} }
function gcTextoEdital() { const el = $("editalTexto"); return el ? String(el.value || "") : ""; }
function gcDisciplinas() {
  try { return (lerEdital(gcTextoEdital()).disciplinas || []).map((d) => d.nome).filter(Boolean); } catch (e) { return []; }
}
function gcFichaAtual() {
  try { const c = lerEdital(gcTextoEdital()).cfg || {}; return c.ficha || gcFichaDoTexto(gcTextoEdital()); } catch (e) { return gcFichaDoTexto(gcTextoEdital()); }
}
function gcEditalAberto() { try { return typeof edAberto === "function" ? edAberto() : null; } catch (e) { return null; } }
/* "21/10/2026" para mostrar */
function gcDataBr(iso) { const d = gcDataIso(iso); return d ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4) : String(iso || ""); }

/* o tempo de estudo por disciplina, do diário deste edital (só registro de estudo de verdade) */
function gcTempoPorDisciplina() {
  const out = {};
  try {
    const nome = (typeof concursoAtual === "function" ? concursoAtual().nome : "") || "";
    const disc = new Set(gcDisciplinas().map(gcNormal));
    (typeof edDiario !== "undefined" ? edDiario : []).forEach((x) => {
      if (!x || x.a === "pendente" || x.retro || !x.disc || !(Number(x.m) > 0)) return;
      if (x.cc && nome && gcNormal(x.cc) !== gcNormal(nome)) return;
      if (!disc.has(gcNormal(x.disc))) return;
      out[x.disc] = (out[x.disc] || 0) + Number(x.m);
    });
  } catch (e) {}
  return out;
}
/* a fatia de cada disciplina na prova, pelo plano (a mesma conta que a agenda usa) */
function gcPesoPorDisciplina() {
  const out = {};
  try {
    const r = lerEdital(gcTextoEdital());
    const plano = montarPlano(r, { horas: Number(($("edHoras") || {}).value) || r.cfg.horas, prova: ($("edProva") || {}).value || r.cfg.prova,
      feitos: typeof edProgresso !== "undefined" ? edProgresso : {} });
    (plano.itens || []).forEach((i) => { if (i.disciplina && out[i.disciplina] == null && i.fatiaDisc != null) out[i.disciplina] = Math.round(Number(i.fatiaDisc) * 10) / 10; });
  } catch (e) {}
  return out;
}

/* (19.303.0) AS PROVAS DO CONCURSO, UMA AO LADO DA OUTRA. O guia dizia só "Prova 20/12/2026": passada a objetiva, nada na
 * tela falava da segunda fase nem da data dela, que estavam no edital desde a inclusão.
 * Cada fase: { k, tit, data, dias, estado: "foi" | "agora" | "depois", det } */
function gcFases(cfg, hoje) {
  const c = cfg || {}, f2 = c.fase2 && c.fase2.prova ? c.fase2 : null, d = c.discursiva && c.discursiva.pontos > 0 ? c.discursiva : null;
  if (!c.prova) return [];
  const det = !d ? "" : [t("gc_fase_pts", { n: d.pontos }), d.minimo ? t("gc_fase_min", { m: ecMinTxt(d.minimo) }) : "", d.corrigida ? t("ep_conf_d_corr", { n: d.corrigida }) : ""].filter(Boolean).join(" · ");
  const um = (k, tit, data, dt) => { const dias = gcDiasAte(data, hoje); return { k, tit, data, dias, det: dt || "", estado: dias != null && dias < 0 ? "foi" : "depois" }; };
  const L = !f2 || f2.prova === c.prova ? [um("unica", t(f2 || d ? "gc_fase_juntas" : "gc_f_prova"), c.prova, det)]
    : [um("objetiva", t("gc_fase_1"), c.prova), um("fase2", t("gc_fase_2"), f2.prova, [f2.nome && !/^2ª fase$/i.test(f2.nome) ? f2.nome : "", det].filter(Boolean).join(" · "))];
  const prox = L.find((x) => x.estado !== "foi");
  if (prox) prox.estado = "agora";
  return L;
}
function gcFasesEl(L) {
  const cx = gcEl("div", "gc-fases");
  L.forEach((x) => {
    const el = gcEl("div", "gc-fase gc-fase-" + x.estado);
    el.append(gcEl("span", "gc-fase-tit", x.tit), gcEl("b", "gc-fase-data", gcDataBr(x.data)),
      gcEl("span", "gc-fase-quando", x.estado === "foi" ? t("gc_fase_foi") : x.dias === 0 ? t("gc_fase_hoje") : x.dias == null ? "" : t("gc_em_dias", { n: x.dias })));
    if (x.det) el.append(gcEl("span", "gc-fase-det", x.det));
    cx.append(el);
  });
  return cx;
}

function gcPintarGuia() {
  const box = $("edGuia");
  if (!box) return;
  const e = gcEditalAberto();
  box.innerHTML = "";
  if (!e) { box.hidden = true; return; }
  box.hidden = false;
  let cfg = {};
  try { cfg = lerEdital(gcTextoEdital()).cfg || {}; } catch (x) { cfg = {}; }
  const f = gcFichaAtual();

  const cab = gcEl("div", "gc-cab");
  cab.append(gcEl("h3", "gc-tit", t("gc_tit")));
  const ac = gcEl("span", "gc-cab-acoes");
  ac.append(gcBotao("btn-min gc-btn-ficha", t(gcFichaVazia(f) ? "gc_ficha_preencher" : "gc_ficha_editar"), () => gcAbrirFicha(), t("gc_ficha_tip")),
    gcBotao("btn-min gc-btn-inc", t(e.incidencia ? "gc_inc_trocar" : "gc_inc_importar"), () => gcAbrirImportar(), t("gc_inc_importar_tip")));
  cab.append(ac);
  box.append(cab);

  const fases = gcFases(cfg);
  if (fases.length) box.append(gcFasesEl(fases));

  /* ---- a ficha ---- */
  const fi = gcEl("div", "gc-ficha");
  const item = (rot, val, cls) => {
    if (val == null || val === "") return;
    const d = gcEl("div", "gc-ficha-item" + (cls ? " " + cls : ""));
    d.append(gcEl("span", "gc-ficha-rot", rot));
    if (typeof val === "object") d.append(val); else d.append(gcEl("b", "gc-ficha-val", val));
    fi.append(d);
  };
  const est = gcEstiloDaBanca(f.banca);
  item(t("gc_f_banca"), f.banca ? f.banca + (est ? " · " + t("gc_estilo_" + est) : "") : "");
  item(t("gc_f_cargo"), f.cargo);
  item(t("gc_f_vagas"), f.vagas);
  const di = gcDiasAte(f.inscricoes);
  item(t("gc_f_inscricoes"), f.inscricoes ? gcDataBr(f.inscricoes) + (di == null ? "" : di < 0 ? " · " + t("gc_encerradas") : " · " + t("gc_faltam_dias", { n: di })) : "",
    di != null && di >= 0 && di <= 7 ? "gc-urgente" : "");
  item(t("gc_f_salario"), f.salario);
  item(t("gc_f_taxa"), f.taxa);
  item(t("gc_f_zerar"), f.zerar ? t(f.zerar === "elimina" ? "gc_zerar_sim" : "gc_zerar_nao") : "");
  const link = gcLinkSeguro(f.edital);
  if (link) {
    const a = gcEl("a", "gc-ficha-link", t("gc_abrir_edital"));
    a.href = link; a.target = "_blank"; a.rel = "noopener noreferrer";
    item(t("gc_f_edital"), a);
  }
  if (gcFichaVazia(f)) box.append(gcEl("p", "nota gc-vazio", t("gc_ficha_vazia")));
  else box.append(fi);

  /* ---- a incidência ---- */
  const inc = e.incidencia;
  if (!inc || !(inc.itens || []).length) {
    box.append(gcEl("p", "nota gc-vazio", t("gc_inc_vazia")));
    return;
  }
  const pd = gcIncPorDisciplina(inc);
  const cmp = gcIncComparar(pd, gcTempoPorDisciplina(), gcPesoPorDisciplina());
  const sec = gcEl("div", "gc-inc");
  sec.append(gcEl("div", "gc-inc-tit", t("gc_inc_tit")));
  sec.append(gcEl("div", "nota gc-inc-sub", t(pd.porQtd ? "gc_inc_sub" : "gc_inc_sub_pct", { n: pd.total, f: t("gc_fonte_" + (inc.fonte === "tec" ? "tec" : "colado")), d: gcDataBr(inc.quando) })));
  const maxPct = cmp.reduce((m, x) => Math.max(m, x.incPct, x.tempoPct || 0), 0) || 1;
  const lista = gcEl("div", "gc-inc-lista");
  cmp.forEach((x, k) => {
    const lin = gcEl("div", "gc-inc-lin" + (x.alerta ? " gc-alerta" : ""));
    lin.setAttribute("data-disc", x.disc);
    if (!gcIncVerTodas && k >= GC_INC_VISIVEIS) lin.hidden = true;
    lin.title = x.materias.join(" · ");
    const nm = gcEl("span", "gc-inc-nome", x.disc);
    const barras = gcEl("span", "gc-inc-barras");
    const b1 = gcEl("span", "gc-inc-barra");
    b1.style.width = Math.max(2, Math.round((x.incPct / maxPct) * 100)) + "%";
    barras.append(b1);
    if (x.tempoPct != null) {
      const b2 = gcEl("span", "gc-inc-barra-tempo");
      b2.style.width = Math.max(x.tempoPct ? 2 : 0, Math.round((x.tempoPct / maxPct) * 100)) + "%";
      barras.append(b2);
    }
    const num = gcEl("span", "gc-inc-num", t("gc_inc_pct", { p: String(x.incPct).replace(".", ",") }));
    const det = gcEl("span", "nota gc-inc-det", [t("gc_inc_det_q", { p: String(x.incPct).replace(".", ","), n: x.valor }),
      x.tempoPct == null ? t("gc_inc_det_sem_tempo") : t("gc_inc_det_t", { p: String(x.tempoPct).replace(".", ",") }),
      x.pesoPct == null ? "" : t("gc_inc_det_p", { p: String(x.pesoPct).replace(".", ",") })].filter(Boolean).join(" · "));
    lin.append(nm, barras, num, det);
    lista.append(lin);
  });
  sec.append(lista);
  if (cmp.length > GC_INC_VISIVEIS) {
    sec.append(gcBotao("btn-link gc-inc-mais", gcIncVerTodas ? t("gc_inc_menos") : t("gc_inc_mais", { n: cmp.length - GC_INC_VISIVEIS }), () => {
      gcIncVerTodas = !gcIncVerTodas; gcPintarGuia();
    }));
  }
  /* o que pede atenção, em frase: a banca cobra bem mais do que o seu tempo acompanha */
  const alertas = cmp.filter((x) => x.alerta).slice(0, 3);
  if (alertas.length) {
    const al = gcEl("ul", "gc-inc-alertas");
    alertas.forEach((x) => al.append(gcEl("li", "", t("gc_inc_alerta", { d: x.disc, q: String(x.incPct).replace(".", ","), t: String(x.tempoPct).replace(".", ",") }))));
    sec.append(al);
  }
  if (pd.fora.valor) {
    const nomesFora = inc.itens.filter((x) => !x.disc).map((x) => x.nome);
    sec.append(gcEl("p", "nota gc-inc-fora", t("gc_inc_fora", { p: String(pd.fora.pct).replace(".", ","), n: nomesFora.length, l: nomesFora.slice(0, 4).join(", ") + (nomesFora.length > 4 ? "…" : "") })));
  }
  const rod = gcEl("div", "gc-inc-acoes");
  rod.append(gcBotao("btn-min gc-btn-ligar", t("gc_inc_ligar"), () => gcAbrirLigar(), t("gc_inc_ligar_tip")),
    gcBotao("btn-quieto gc-btn-apagar", t("gc_inc_apagar"), () => gcApagarIncidencia()));
  sec.append(rod);
  box.append(sec);
}

/* ---- a janela única ---- */
function gcDialogo(titulo) {
  const d = $("dlgGuia");
  if (!d) return null;
  $("gcDlgTit").textContent = titulo;
  $("gcDlgCorpo").innerHTML = "";
  $("gcDlgRodape").innerHTML = "";
  return d;
}
function gcFechar() { try { $("dlgGuia").close(); } catch (e) {} }
function gcRodape(okTxt, okFn) {
  const r = $("gcDlgRodape");
  const ok = gcBotao("btn btn-verde gc-dlg-ok", okTxt, okFn);
  r.append(gcBotao("btn btn-cinza gc-dlg-sair", t("cancel_btn"), gcFechar), ok);
  return ok;
}

/* ---- editar a ficha ---- */
function gcPromptFicha() {
  return t("gc_ficha_prompt", { c: (typeof concursoAtual === "function" ? concursoAtual().nome : "") || "?" });
}
function gcAbrirFicha() {
  const d = gcDialogo(t("gc_ficha_dlg_tit"));
  if (!d) return;
  const f = gcFichaAtual();
  const corpo = $("gcDlgCorpo");
  corpo.append(gcEl("p", "nota", t("gc_ficha_dlg_aj")));
  const campos = {};
  const grade = gcEl("div", "gc-ficha-form");
  GC_FICHA_CAMPOS.forEach((k) => {
    const lab = gcEl("label", "gc-campo");
    lab.append(gcEl("span", "gc-campo-rot", t("gc_f_" + k)));
    const inp = gcEl(k === "zerar" ? "select" : "input", "gc-campo-inp");
    if (k === "zerar") {
      [["", "gc_zerar_nada"], ["elimina", "gc_zerar_sim"], ["nao elimina", "gc_zerar_nao"]].forEach(([v, r]) => { const o = gcEl("option", "", t(r)); o.value = v; inp.append(o); });
    } else inp.type = k === "inscricoes" ? "date" : k === "vagas" ? "number" : k === "edital" ? "url" : "text";
    inp.value = k === "inscricoes" ? (gcDataIso(f[k]) || "") : (f[k] || "");
    if (k !== "zerar") inp.placeholder = t("gc_ph_" + k);
    inp.setAttribute("data-campo", k);
    campos[k] = inp;
    lab.append(inp);
    grade.append(lab);
  });
  corpo.append(grade);
  /* a IA lê o edital e devolve a linha pronta; colar preenche os campos (a pessoa confere antes de gravar) */
  const ia = gcEl("details", "gc-ia");
  ia.append(gcEl("summary", "", t("gc_ficha_ia")));
  const copiar = gcBotao("btn-min gc-ia-copiar", t("gc_ficha_ia_copiar"), async () => {
    try { await navigator.clipboard.writeText(gcPromptFicha()); gcToast(t("gc_ficha_ia_copiado")); } catch (e) { try { uiAlert(gcPromptFicha()); } catch (x) {} }
    gcReg("pedido da ficha copiado para a IA");
  });
  cpVestir(copiar, "");
  const colar = gcEl("textarea", "gc-ia-colar");
  colar.rows = 2;
  colar.placeholder = t("gc_ficha_ia_colar");
  const eco = gcEl("p", "nota gc-ia-eco");
  colar.addEventListener("input", () => {
    const lida = gcLerFicha(String(colar.value || "").split(/\r?\n/).find((l) => GC_FICHA_RE.test(l.trim())) || colar.value);
    const ks = Object.keys(lida);
    ks.forEach((k) => { campos[k].value = k === "inscricoes" ? (gcDataIso(lida[k]) || "") : lida[k]; });
    eco.textContent = ks.length ? t("gc_ficha_ia_lidos", { n: ks.length }) : t("gc_ficha_ia_nada");
  });
  ia.append(copiar, colar, eco);
  corpo.append(ia);
  gcRodape(t("gc_ficha_gravar"), () => {
    const nova = {};
    GC_FICHA_CAMPOS.forEach((k) => { const v = gcLimparValor(campos[k].value); if (v) nova[k] = v; });
    if (nova.edital && !gcLinkSeguro(nova.edital)) { try { uiAlert(t("gc_ficha_link_ruim")); } catch (e) {} return; }
    gcGravarFicha(nova);
    gcFechar();
  });
  abrirModal("dlgGuia");
}
function gcGravarFicha(f) {
  const el = $("editalTexto");
  if (!el) return false;
  el.value = gcFichaGravar(el.value, f);
  try { if (typeof edSalvar === "function") edSalvar(); } catch (e) {}
  try { if (typeof edRender === "function") edRender(); else gcPintarGuia(); } catch (e) { gcPintarGuia(); }
  const n = Object.keys(f).length;
  gcReg(n ? "ficha do concurso gravada" : "ficha do concurso apagada", Object.keys(f).join(", "));
  gcToast(n ? t("gc_ficha_ok", { n }) : t("gc_ficha_apagada"));
  return true;
}

/* ---- importar a incidência ---- */
function gcAbrirImportar() {
  const d = gcDialogo(t("gc_inc_dlg_tit"));
  if (!d) return;
  const corpo = $("gcDlgCorpo");
  corpo.append(gcEl("p", "nota", t("gc_inc_dlg_aj")));
  let lidos = { itens: [], fonte: "colado" };
  const arq = gcEl("input", "gc-inc-arq");
  arq.type = "file";
  arq.accept = ".html,.htm,.txt";
  const rotArq = gcEl("label", "btn-min gc-inc-arq-rot");
  rotArq.append(gcEl("span", "", t("gc_inc_arq")), arq);
  const area = gcEl("textarea", "gc-inc-colar");
  area.rows = 6;
  area.placeholder = t("gc_inc_colar_ph");
  const eco = gcEl("p", "nota gc-inc-eco");
  eco.setAttribute("role", "status");
  const ok = gcRodape(t("gc_inc_gravar"), () => {
    if (!lidos.itens.length) { eco.textContent = t("gc_inc_nada"); return; }
    gcGravarIncidencia(lidos.itens, lidos.fonte);
    gcFechar();
  });
  const mostrar = () => {
    const disc = gcDisciplinas();
    const lig = lidos.itens.filter((x) => gcIncSugerir(x.nome, disc)).length;
    eco.textContent = lidos.itens.length ? t("gc_inc_lidos", { n: lidos.itens.length, l: lig, f: lidos.itens.length - lig }) : t("gc_inc_nada");
    ok.disabled = !lidos.itens.length;
  };
  area.addEventListener("input", () => { lidos = { itens: gcIncLerTexto(area.value), fonte: "colado" }; mostrar(); });
  arq.addEventListener("change", () => {
    const file = arq.files && arq.files[0];
    if (!file) return;
    const leitor = new FileReader();
    leitor.onload = () => {
      const txt = String(leitor.result || "");
      const h = /<html|<body|<div/i.test(txt) ? gcIncDoHtml(txt) : { itens: gcIncLerTexto(txt), achou: false };
      lidos = { itens: h.itens, fonte: h.achou ? "tec" : "colado" };
      gcReg("arquivo de incidência lido", file.name + " · " + h.itens.length + " matéria(s)" + (h.total ? " · total " + h.total : ""));
      mostrar();
    };
    leitor.onerror = () => { eco.textContent = t("gc_inc_arq_erro"); gcReg("arquivo de incidência não abriu", file.name); };
    leitor.readAsText(file);
  });
  corpo.append(rotArq, area, eco);
  mostrar();
  abrirModal("dlgGuia");
}
function gcGravarIncidencia(itens, fonte) {
  const e = gcEditalAberto();
  if (!e) return null;
  e.incidencia = gcIncMontar(itens, gcDisciplinas(), fonte);
  e.tocado = new Date().toISOString();
  try { edSalvarLista(); } catch (x) {}
  const fora = e.incidencia.itens.filter((x) => !x.disc).length;
  gcReg("incidência importada", (e.nome || e.id) + " · " + itens.length + " matéria(s) · " + fora + " fora do edital · fonte " + fonte);
  gcToast(t("gc_inc_ok", { n: itens.length, f: fora }), 5000);
  gcIncVerTodas = false;
  gcPintarGuia();
  return e.incidencia;
}
async function gcApagarIncidencia() {
  const e = gcEditalAberto();
  if (!e || !e.incidencia) return;
  let sim = true;
  try { sim = await uiConfirm(t("gc_inc_apagar_conf")); } catch (x) {}
  if (!sim) return;
  delete e.incidencia;
  try { edSalvarLista(); } catch (x) {}
  gcReg("incidência apagada", e.nome || e.id);
  gcToast(t("gc_inc_apagada"));
  gcPintarGuia();
}

/* ---- ligar as matérias às disciplinas ---- */
function gcAbrirLigar() {
  const e = gcEditalAberto();
  if (!e || !e.incidencia) return;
  const d = gcDialogo(t("gc_ligar_tit"));
  if (!d) return;
  const corpo = $("gcDlgCorpo");
  corpo.append(gcEl("p", "nota", t("gc_ligar_aj")));
  const disc = gcDisciplinas();
  const sels = [];
  const lista = gcEl("div", "gc-ligar-lista");
  e.incidencia.itens.forEach((x) => {
    const lin = gcEl("label", "gc-ligar-lin");
    lin.append(gcEl("span", "gc-ligar-nome", x.nome + (x.n ? " · " + x.n : x.pct != null ? " · " + x.pct + "%" : "")));
    const s = gcEl("select", "gc-ligar-sel");
    const o0 = gcEl("option", "", t("gc_fora_edital")); o0.value = ""; s.append(o0);
    disc.forEach((nm) => { const o = gcEl("option", "", nm); o.value = nm; s.append(o); });
    s.value = disc.indexOf(x.disc) >= 0 ? x.disc : "";
    sels.push(s);
    lin.append(s);
    lista.append(lin);
  });
  corpo.append(lista);
  gcRodape(t("gc_ligar_gravar"), () => {
    let mud = 0;
    e.incidencia.itens.forEach((x, k) => { const v = sels[k].value || ""; if (v !== (x.disc || "")) { x.disc = v; mud++; } });
    e.tocado = new Date().toISOString();
    try { edSalvarLista(); } catch (x) {}
    gcReg("matérias religadas às disciplinas", (e.nome || e.id) + " · " + mud + " mudança(s)");
    gcToast(t("gc_ligar_ok", { n: mud }));
    gcFechar();
    gcPintarGuia();
  });
  abrirModal("dlgGuia");
}
