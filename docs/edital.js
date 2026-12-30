/* =====================================================================
 * EDITAL — leitura, pesos e prioridade
 *
 * Mesma arquitetura do parser.js: SÓ lógica, nada de DOM, para poder ser
 * testado em Node linha a linha. A tela vive em edital-ui.js.
 *
 * O formato reaproveita o que o usuário já sabe da bancada de cartões —
 * "::" separa campos e "@" abre um bloco — em vez de inventar sintaxe:
 *
 *   # TCE-PE | prova: 2026-08-30 | horas: 12
 *   @ Auditoria Governamental :: 5
 *   + Achado de auditoria :: 5 :: cai em quase toda prova da FGV
 *   + Papéis de trabalho :: 3
 *
 * Quem manda o peso da disciplina é o edital (pontuação da prova). O peso
 * do tópico é o que a IA sugere e o usuário corrige — é palpite, e palpite
 * tem de ser fácil de mexer.
 * ===================================================================== */

const ED_CFG_RE = /^#\s*(.*)$/;
const ED_DISC_RE = /^@\s*(.+)$/;
const ED_TOP_RE = /^[+\-*·•]\s*(.+)$/;   /* aceita o que a pessoa digita */
/* RAMIFICAÇÃO DO TÓPICO: "++ Modalidades de licitação :: 5 :: cai sempre". Vem logo abaixo do tópico dela.
 * Precisa ser reconhecida ANTES do tópico: sem isso o regex acima engoliria a linha como um tópico chamado
 * "+ Modalidades…". O tópico continua sendo a unidade (progresso, agenda, vínculos); o ramo só o detalha. */
const ED_RAMO_RE = /^\+\+\s*(.+)$/;

/* identificador estável do ramo (vira a etiqueta ram_<id> dos cartões) */
function edRamoId(nome) {
  return String(nome || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
}

function edPartes(linha) {
  return linha.split("::").map((s) => s.trim());
}

/* =====================================================================
 * (19.336.0) TROCAR O PESO DE UMA DISCIPLINA — e só o peso.
 *
 * A linha "@" leva mais do que o peso: a confiança do pré-edital ("@ Auditoria :: 5 :: provavel"), a nota que elimina
 * ("| minimo: 10") e o grupo da optativa ("| escolha: Língua"). Quatro lugares trocavam o peso, cada um remontando a
 * linha do seu jeito, e três perdiam alguma coisa: mudar 5 para 4 na janela da disciplina tirava do plano a nota de
 * corte dela, sem avisar. Quem troca peso passa por aqui.
 * `conf` só vem quando quem chama tem uma confiança nova; sem ela, fica a que está escrita.
 * ===================================================================== */
const ED_SUFIXO_RE = /\s*\|\s*(?:m[íi]nimo|escolha)\s*:.*$/i;
function edLinhaTrocarPeso(linha, peso, conf) {
  const l = String(linha || "");
  if (!/^\s*@/.test(l)) return l;
  const suf = (l.match(ED_SUFIXO_RE) || [""])[0].trim();
  const p = edPartes(l.replace(ED_SUFIXO_RE, "").replace(/^\s*@\s*/, ""));
  p[1] = String(peso);
  if (conf) p.splice(2, p.length, conf);
  return "@ " + p.join(" :: ") + (suf ? " " + suf : "");
}
/* o mesmo no texto inteiro; `linha` é a do lerEdital (1 = a primeira). Linha que não é de disciplina: nada muda */
function edTrocarPeso(texto, linha, peso) {
  const L = String(texto || "").split(/\r?\n/);
  if (!/^\s*@/.test(L[linha - 1] || "")) return String(texto || "");
  L[linha - 1] = edLinhaTrocarPeso(L[linha - 1], peso);
  return L.join("\n");
}

/* =====================================================================
 * SEGUNDA FASE
 *
 * Alguns concursos têm duas datas na mesma inscrição: a SEFAZ-AL faz a
 * objetiva em dezembro e a discursiva em janeiro. A tentação é cadastrar
 * dois editais — e é a saída errada, por quatro motivos:
 *
 *  · o conteúdo é o mesmo, e duplicá-lo são 200 tópicos repetidos;
 *  · o progresso se parte em dois, e ninguém marca o mesmo tópico duas
 *    vezes pela terceira semana seguida;
 *  · dois editais ativos fazem a agenda dividir as suas horas entre duas
 *    coisas que são uma só;
 *  · a segunda fase é CONDICIONAL — só acontece se você passar na
 *    primeira —, e um edital paralelo trata como certo um evento que
 *    ainda não ocorreu.
 *
 * Então a unidade continua sendo o edital. O que ganha plural é a data.
 *
 *   # SEFAZ-AL Auditor | prova: 2026-12-13 | horas: 20
 *   # fase 2: discursiva | prova: 2027-01-24 | horas: 25
 *
 * E o marcador "!d" no tópico diz que ele volta na segunda fase:
 *
 *   + Obrigação tributária :: 5 :: cai sempre !d
 *   + Responsabilidade tributária :: 3 :: !d5
 *
 * O "!d5" dá peso PRÓPRIO na fase 2: um tópico que vale 2% da objetiva
 * pode ser uma questão discursiva inteira, e herdar o peso da primeira
 * fase apagaria justamente essa diferença.
 *
 * Sem marcador, o tópico é só da primeira fase — que é o caso da maioria
 * e portanto o padrão certo.
 * ================================================================== */

/* =====================================================================
 * BLOCOS COM NOTA MÍNIMA
 *
 * Peso e mínimo respondem perguntas diferentes, e confundi-los é o erro
 * que elimina candidato bem preparado:
 *
 *   PESO diz ONDE ESTÃO OS PONTOS. Estudar o que tem peso alto maximiza
 *   a nota total.
 *
 *   MÍNIMO diz ONDE ESTÁ A ELIMINAÇÃO. O TCE-PE exigia acerto mínimo por
 *   grupo de disciplinas: zerar um bloco pequeno reprova, mesmo com nota
 *   total altíssima.
 *
 * Uma disciplina de peso baixo dentro de um bloco com corte não é um
 * problema de PONTOS — é um problema de SOBREVIVÊNCIA. Otimizar só pelo
 * peso leva direto a negligenciá-la, que foi exatamente o que aconteceu.
 *
 * Sintaxe (a linha "&" abre um bloco; as disciplinas seguintes são dele
 * até o próximo "&"):
 *
 *   & Conhecimentos Básicos | minimo: 50%
 *   @ Português :: 10q
 *   @ Raciocínio Lógico :: 5q
 *   & Conhecimentos Específicos | minimo: 60%
 *   @ Direito Financeiro :: 20q
 *
 * O mínimo aceita "50%" (do bloco) ou "12" (acertos absolutos). Sem
 * blocos declarados, tudo continua como sempre foi: um edital plano.
 * ================================================================== */
const ED_BLOCO_RE = /^&\s*(.+)$/;

function edMinimo(txt) {
  const s = String(txt || "").trim();
  if (!s) return null;
  const pct = s.match(/^(\d{1,3}(?:[.,]\d+)?)\s*%$/);
  if (pct) return { tipo: "pct", valor: Number(pct[1].replace(",", ".")) };
  const abs = s.match(/^(\d{1,4}(?:[.,]\d+)?)\s*(?:qu?e?s?t?[õo]?e?s?|acertos?|pontos?|p)?$/i);
  if (abs) return { tipo: "abs", valor: Number(abs[1].replace(",", ".")) };
  return null;
}

const ED_FASE2_RE = /^fase\s*2\b\s*:?\s*(.*)$/i;

/* (19.56.0) a linha da discursiva, lida e escrita num lugar só */
function edLerDiscursiva(partes) {
  const d = { pontos: 0, objetiva: 0, minimo: null, linhas: null, corrigida: 0, disciplinas: [] };
  (partes || []).forEach((p) => {
    const i = p.indexOf(":");
    const k = (i < 0 ? p : p.slice(0, i)).trim();
    const v = (i < 0 ? "" : p.slice(i + 1)).trim();
    if (!v) return;
    const num = (x) => Number(String(x).replace(",", ".").replace(/[^\d.]/g, "")) || 0;
    if (/^pontos?/i.test(k)) d.pontos = num(v);
    else if (/^objetiva/i.test(k)) d.objetiva = num(v);
    else if (/^m[íi]nimo|^min|^corte/i.test(k)) d.minimo = edMinimo(v);
    else if (/^linhas?/i.test(k)) {
      /* (19.80.0) "25-30" ou só o máximo ("30", "até 30"): editais como o do TJ PB dizem "30 (trinta) linhas" */
      const m = v.match(/(\d+)\s*(?:a|-|–|até)\s*(\d+)/i);
      if (m) d.linhas = { min: Number(m[1]), max: Number(m[2]) };
      else { const m1 = v.match(/(\d+)/); if (m1 && Number(m1[1]) > 0) d.linhas = { min: 0, max: Number(m1[1]) }; }
    }
    else if (/^corrigida|^classific/i.test(k)) d.corrigida = num(v);
    else if (/^disciplinas?/i.test(k)) d.disciplinas = v.split(";").map((x) => x.trim()).filter(Boolean);
  });
  return d;
}
function edLinhaDiscursiva(d) {
  if (!d) return "";
  const p = ["discursiva"];
  if (d.pontos) p.push("pontos: " + d.pontos);
  if (d.objetiva) p.push("objetiva: " + d.objetiva);
  if (d.minimo && d.minimo.valor != null) p.push("minimo: " + (d.minimo.tipo === "pct" ? d.minimo.valor + "%" : d.minimo.valor));
  if (d.linhas && d.linhas.max) p.push("linhas: " + (d.linhas.min ? d.linhas.min + "-" : "") + d.linhas.max);
  if (d.corrigida) p.push("corrigida: " + d.corrigida);
  if ((d.disciplinas || []).length) p.push("disciplinas: " + d.disciplinas.join("; "));
  return "# " + p.join(" | ");
}
/* (19.80.0) o tamanho da resposta em texto: "25 a 30 linhas", ou "até 30 linhas" quando o edital só dá o máximo.
 * curto = "25–30" / "até 30". Sem tamanho: "". */
function edLinhasTxt(l, curto) {
  if (!l || !(l.max > 0)) return "";
  if (l.min > 0) return curto ? l.min + "–" + l.max : t("ds_chip_linhas", { a: l.min, b: l.max });
  return t(curto ? "ed_linhas_ate_curto" : "ed_linhas_ate", { b: l.max });
}
/* "!d" ou "!d4"; sempre no fim do campo, para não competir com o texto
 * do motivo — que é prosa livre e não pode ganhar sintaxe. */
const ED_MARCA_F2_RE = /\s*!d([1-5])?\s*$/i;

/* Separa o marcador do motivo. Devolve o motivo LIMPO, porque ele é
 * exibido na tela e "cai sempre !d" seria ruído para quem lê. */
function edMarcaFase2(motivo) {
  const s = String(motivo || "");
  const m = s.match(ED_MARCA_F2_RE);
  if (!m) return { fase2: false, pesoF2: null, motivo: s.trim() };
  return {
    fase2: true,
    pesoF2: m[1] ? Number(m[1]) : null,
    motivo: s.replace(ED_MARCA_F2_RE, "").trim(),
  };
}

/* Peso ausente vale 3 (meio da escala). Peso fora de 1..5 é registrado como
 * problema, mas o valor é preso na faixa em vez de descartado — perder o
 * tópico seria pior do que aceitar um peso torto. */
/* PESO DA DISCIPLINA EM QUESTÕES OU PONTOS.
 *
 * A escala de 1 a 5 é um juízo comprimido, e é a coisa certa para o
 * TÓPICO — "isto cai muito dentro da disciplina" é opinião informada,
 * não número. Para a DISCIPLINA, porém, o edital costuma dizer o número
 * exato: Português 10 questões, Direito Financeiro 20. Espremer 10 e 20
 * numa escala de cinco pontos perde a razão real (2:1) e produz uma
 * "fatia da prova" estimada onde poderia ser exata.
 *
 * Acrescentar 1,5 e 2,5 dobra a resolução e mantém a compressão. Aceitar
 * o número de questões elimina a compressão — que é o que a pergunta
 * "quero pesos fiéis à pontuação" está de fato pedindo.
 *
 *   @ Português :: 10q        dez questões
 *   @ Direito Financeiro :: 45p   quarenta e cinco pontos
 *   @ Ética :: 3              a escala de sempre, ainda válida
 *
 * Decimais na escala de 1 a 5 continuam aceitos (2,5 sempre funcionou);
 * eles só não resolvem o problema de fidelidade sozinhos. */
function edPesoAbs(txt) {
  const m = String(txt === undefined ? "" : txt).trim()
    .match(/^(\d{1,4}(?:[.,]\d+)?)\s*(q|quest[õo]es?|p|pontos?)$/i);
  if (!m) return null;
  const u = m[2].toLowerCase().charAt(0) === "q" ? "q" : "p";
  const v = Number(m[1].replace(",", "."));
  if (!isFinite(v) || v <= 0) return null;
  return { valor: v, unidade: u };
}

function edPeso(txt, achados, linha) {
  if (txt === undefined || txt === "") return { peso: 3, herdado: true };
  const abs = edPesoAbs(txt);
  if (abs) {
    /* O PESO 1..5 CONTINUA EXISTINDO, derivado — o resto do app depende
     * dele (faixas de tempo, prioridade do tópico). O que muda é que a
     * FATIA da prova passa a ser calculada do número absoluto, e aí ela
     * deixa de ser estimativa. */
    return { peso: 3, herdado: false, abs: abs.valor, unidade: abs.unidade };
  }
  const n = Number(String(txt).replace(",", "."));
  if (!isFinite(n)) {
    achados.push({ linha, tipo: "peso_invalido", txt: String(txt) });
    return { peso: 3, herdado: true };
  }
  if (n < 1 || n > 5) {
    achados.push({ linha, tipo: "peso_fora", txt: String(n) });
    return { peso: Math.min(5, Math.max(1, n)), herdado: false };
  }
  return { peso: n, herdado: false };
}

/* =====================================================================
 * TEXTO QUE NÃO É UM EDITAL.
 *
 * O campo "disciplinas e tópicos" já recebeu o PRÓPRIO PROMPT (o usuário copiou o pedido para a IA e colou no lugar da
 * resposta). O leitor tomou os exemplos do prompt por edital — "Nome da disciplina", Português, Direito Financeiro,
 * Auditoria Governamental, dois blocos "Conhecimentos…" — e tudo o que vem depois (risco de eliminação, buracos, Raio-X)
 * foi calculado em cima de lixo, com ar de autoridade. Errar calado é pior do que falhar alto: texto com a assinatura do
 * prompt NÃO gera disciplina nenhuma, e o achado "texto_e_o_prompt" diz por quê.
 * ===================================================================== */
function edSemAcento(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/* frases que só existem no prompt (PT e EN); duas bastam — o prompt inteiro tem todas */
const ED_ASSINATURAS_PROMPT = [
  /voce vai organizar um edital/, /cole aqui o edital/, /onde colar a resposta/, /formato \(uma linha por item\)/,
  /you will organise an exam syllabus/, /paste the syllabus here/, /where to paste the answer/, /format \(one line per item\)/,
];
function edEhPrompt(raw) {
  const n = edSemAcento(raw);
  return ED_ASSINATURAS_PROMPT.filter((re) => re.test(n)).length >= 2;
}

/* os nomes que o PROMPT usa para mostrar o formato: se aparecem como disciplina ou tópico, ninguém digitou isso */
const ED_NOMES_DE_MODELO = ["nome da disciplina", "nome do topico", "nome do concurso", "nome do ramo",
  "subject name", "topic name", "exam name", "branch name"];
function edNomeDeModelo(nome) {
  return ED_NOMES_DE_MODELO.indexOf(edSemAcento(nome).trim()) >= 0;
}

/* =====================================================================
 * CONFIANÇA NO QUE FOI LIDO (W3).
 *
 * "7 disciplinas" na leitura e "4 matérias" no painel eram o mesmo edital: o leitor contava cada linha "@" e os painéis
 * agrupavam por nome. Português escrito duas vezes é UMA disciplina — e as duas contam à parte, inflando a fatia da prova
 * e dividindo os tópicos entre blocos. Aqui o que o app leu ganha UM jeito de contar e um veredito: "provisório" quando há
 * algo que torna os números dos painéis (risco de eliminação, buracos, Raio-X) pouco confiáveis.
 * ===================================================================== */
function edAgruparDisciplinas(r) {
  const m = new Map();
  ((r && r.disciplinas) || []).forEach((d) => {
    const k = edNormalizar(d.nome);
    if (!m.has(k)) m.set(k, { nome: d.nome, vezes: 0, topicos: 0, linhas: [] });
    const g = m.get(k);
    g.vezes++; g.topicos += d.topicos.length; g.linhas.push(d.linha);
  });
  return [...m.values()];
}

function edNomesUnicos(r) { return edAgruparDisciplinas(r).length; }

/* =====================================================================
 * DISCIPLINAS OPTATIVAS — "escolha 1 de N"
 *
 * O CASO REAL: o edital do CFO PM-PE manda escolher Língua Estrangeira ESPANHOL ou INGLÊS. O app contava as duas: 420 minutos
 * e 4% da prova onde só uma vale, diluindo a fatia das outras e ocupando a agenda.
 *
 * COMO SE ESCREVE: a mesma chave em duas ou mais linhas "@" forma um grupo —
 *   @ Língua Estrangeira Espanhol :: 2 | escolha: Língua Estrangeira
 *   @ Língua Estrangeira Inglês :: 2 | escolha: Língua Estrangeira
 * E a ESCOLHA do aluno mora no cabeçalho, como "previsto:" e "fase 2:" (fonte única, sobrevive a backup e exportação):
 *   # CFO PM-PE | prova: 2027-02-21 | escolhas: Língua Estrangeira=Língua Estrangeira Espanhol
 *
 * O EFEITO: a disciplina NÃO escolhida (d.inativa) continua no texto — nunca se apaga conteúdo — mas sai do plano, da fatia
 * e dos mínimos por bloco. SEM escolha feita, as duas contam como antes e o plano é dito "provisório" (ver edEscolhasPendentes).
 * ===================================================================== */
/* "Grupo=Disciplina; Outro=Disciplina" → { "Grupo": "Disciplina", ... } */
function edLerEscolhas(v) {
  const out = {};
  String(v || "").split(";").forEach((par) => {
    const i = par.indexOf("=");
    if (i < 0) return;
    const g = par.slice(0, i).trim(), d = par.slice(i + 1).trim();
    if (g && d) out[g] = d;
  });
  return out;
}
function edEscolhasTexto(esc) {
  return Object.keys(esc || {}).filter((g) => esc[g]).map((g) => g + "=" + esc[g]).join("; ");
}
/* agrupa as disciplinas pelo "escolha:" e aplica a escolha do cabeçalho; devolve [{nome, opcoes:[nomes], escolhida}] */
function edAplicarEscolhas(disciplinas, cfg, achados, blocos) {
  const grupos = new Map();
  (disciplinas || []).forEach((d) => {
    if (!d.escolha) return;
    const k = edNormalizar(d.escolha);
    if (!grupos.has(k)) grupos.set(k, { nome: d.escolha, opcoes: [], escolhida: "" });
    grupos.get(k).opcoes.push(d);
  });
  const esc = (cfg && cfg.escolhas) || {};
  Object.keys(esc).forEach((g) => {
    const gr = grupos.get(edNormalizar(g));
    if (!gr) { achados.push({ linha: 1, tipo: "escolha_grupo_inexistente", txt: g }); return; }
    const op = gr.opcoes.find((d) => edNormalizar(d.nome) === edNormalizar(esc[g]));
    if (!op) { achados.push({ linha: 1, tipo: "escolha_disciplina_inexistente", txt: esc[g] }); return; }
    gr.escolhida = op.nome;
  });
  const lista = [];
  grupos.forEach((gr) => {
    if (gr.opcoes.length < 2) { achados.push({ linha: gr.opcoes[0].linha, tipo: "escolha_um_so", txt: gr.nome }); return; }
    /* UM GRUPO DE ESCOLHA SUSPEITO NÃO VALE. O caso real: a IA pôs "| escolha: Conhecimentos Básicos" nas CINCO disciplinas
     * obrigatórias de um bloco (usou o nome do bloco como chave). Valendo, o app leria "escolha 1 de 5" e, ao escolher uma,
     * deixaria quatro matérias obrigatórias FORA do plano. Suspeito = a chave é o nome de um bloco "&", o grupo tem opções
     * demais (mais de 3) ou ele é TODO um bloco de 3+ disciplinas. Suspeito: nada é desativado, e o app avisa. */
    const norm = edNormalizar(gr.nome);
    const nomesGr = gr.opcoes.map((d) => edNormalizar(d.nome));
    const ehBloco = (blocos || []).some((b) => edNormalizar(b.nome) === norm
      || ((b.disciplinas || []).length >= 3 && (b.disciplinas || []).every((n) => nomesGr.indexOf(edNormalizar(n)) >= 0)));
    if (ehBloco || gr.opcoes.length > 3) {
      achados.push({ linha: gr.opcoes[0].linha, tipo: "escolha_suspeita", txt: gr.nome });
      return;
    }
    gr.opcoes.forEach((d) => { d.optativa = gr.nome; d.inativa = !!gr.escolhida && d.nome !== gr.escolhida; });
    lista.push({ nome: gr.nome, opcoes: gr.opcoes.map((d) => d.nome), escolhida: gr.escolhida });
  });
  return lista;
}
function edOptativas(r) { return (r && r.optativas) || []; }
/* os grupos em que o aluno ainda não escolheu: o plano é provisório enquanto houver algum */
function edEscolhasPendentes(r) { return edOptativas(r).filter((g) => !g.escolhida); }
/* (19.256.0) a linha "#" PRINCIPAL (nome | prova | horas): nem a fase 2, nem a discursiva, nem a ficha do concurso.
 * Quem reescreve o cabeçalho (horas, escolha das optativas) mexe só nela — antes pegava a primeira "#", e num edital
 * sem cabeçalho a ficha era a primeira e virava "horas: 20". */
function edLinhaPrincipal(l) {
  if (!/^\s*#/.test(String(l || ""))) return false;
  const p0 = String(l).replace(/^\s*#\s*/, "").split("|")[0].trim();
  return !ED_FASE2_RE.test(p0) && !/^(?:discursiva|ficha)$/i.test(p0);
}
/* Reescreve SÓ o cabeçalho: grupo + disciplina escolhida ("" tira a escolha). Devolve o texto novo. */
function edDefinirEscolha(raw, grupo, disciplina) {
  const L = String(raw || "").split(/\r?\n/);
  const i = L.findIndex(edLinhaPrincipal);
  const partes = i >= 0 ? L[i].replace(/^\s*#\s*/, "").split("|").map((x) => x.trim()).filter(Boolean) : [];
  let esc = {};
  const resto = partes.filter((p) => {
    const m = p.match(/^escolhas?\s*:\s*(.*)$/i);
    if (m) { esc = edLerEscolhas(m[1]); return false; }
    return true;
  });
  const chave = Object.keys(esc).find((g) => edNormalizar(g) === edNormalizar(grupo)) || grupo;
  if (disciplina) esc[chave] = disciplina; else delete esc[chave];
  const txt = edEscolhasTexto(esc);
  if (txt) resto.push("escolhas: " + txt);
  const novo = resto.length ? "# " + resto.join(" | ") : "";
  if (i >= 0) { if (novo) L[i] = novo; else L.splice(i, 1); }
  else if (novo) L.unshift(novo);
  return L.join("\n");
}

/* { provisorio, motivos: [{ id, n, nomes }], unicas, rep: [grupos repetidos], sem: [grupos sem tópico], ign }
 * motivos: "prompt" | "modelo" | "cru" | "repetida" | "sem_topico" | "ignoradas" (5 ou mais, e pelo menos 1/4 do que foi lido) */
function edQualidadeLeitura(r) {
  const grupos = edAgruparDisciplinas(r);
  const rep = grupos.filter((g) => g.vezes > 1), sem = grupos.filter((g) => !g.topicos);
  const susp = edTextoSuspeito(null, r);
  const ign = ((r && r.achados) || []).filter((a) => a.tipo === "linha_ignorada").length;
  const uteis = ((r && r.disciplinas) || []).reduce((s, d) => s + 1 + d.topicos.length, 0);
  const motivos = [];
  if (susp) motivos.push({ id: susp.tipo, n: susp.ignoradas || 0, nomes: susp.nomes || [] });
  if (rep.length) motivos.push({ id: "repetida", n: rep.length, nomes: rep.map((g) => g.nome) });
  if (sem.length) motivos.push({ id: "sem_topico", n: sem.length, nomes: sem.map((g) => g.nome) });
  if (!susp && ign >= 5 && ign >= uteis / 4) motivos.push({ id: "ignoradas", n: ign, nomes: [] });
  const esc = ((r && r.achados) || []).filter((a) => a.tipo === "escolha_suspeita");
  if (esc.length) motivos.push({ id: "escolha_suspeita", n: esc.length, nomes: esc.map((a) => a.txt) });
  return { provisorio: motivos.length > 0, motivos, unicas: grupos.length, rep, sem, ign };
}

/* =====================================================================
 * ESTRUTURAR O EDITAL CRU, SEM IA (W4)
 *
 * O edital que sai do Diário Oficial ou do PDF vem assim, num parágrafo por disciplina e com a numeração no meio do texto:
 *   LÍNGUA INGLESA: 1 Compreensão de textos variados: … 2 Itens gramaticais relevantes … 3 Conhecimento e uso …
 *   TECNOLOGIA DA INFORMAÇÃO E DADOS: 1 MSOffice 365 … 2 Redes de computadores. 2.1 Conceitos básicos … 2.2 …
 * É uma estrutura que o app sabe ler SEM IA: o título em CAIXA ALTA abre a disciplina, "1", "2", "3"… são os tópicos e "2.1",
 * "2.2"… são os ramos. Isso resolve o caso em que a IA devolveu as disciplinas e esqueceu os tópicos (os 5 conhecimentos
 * básicos da Câmara) — e dá um ponto de partida quando não se quer gastar uma ida à IA.
 *
 * AS GARANTIAS: nenhum texto é jogado fora (o que não é tópico nem ramo fica no nome do item); um número só vira item se for o
 * PRÓXIMO da sequência e vier antes de maiúscula ("Lei 8.112/1990" e "art. 12" não viram item); e TODOS os pesos saem 3 —
 * o app não inventa prioridade, e o diagnóstico depois diz que estão iguais.
 * ===================================================================== */
const ED_CRU_MAI = "A-ZÁÀÂÃÉÊÍÓÔÕÚÇ";

/* "LÍNGUA PORTUGUESA" → "Língua Portuguesa" (palavras de ligação em minúscula) */
function edCruCapitalizar(s) {
  const peq = { de: 1, da: 1, do: 1, das: 1, dos: 1, e: 1, em: 1, na: 1, no: 1, a: 1, o: 1, para: 1, com: 1, ao: 1, "à": 1 };
  return String(s || "").toLowerCase().replace(/\s+/g, " ").trim().split(" ")
    .map((p, i) => (i > 0 && peq[p]) ? p : p.charAt(0).toUpperCase() + p.slice(1)).join(" ");
}

/* o texto de um item, limpo para virar nome de tópico ("::" é separador do formato e não pode aparecer) */
function edCruNome(s) {
  let n = String(s || "").replace(/::/g, " – ").replace(/\s+/g, " ").replace(/^[\s.;:,–—-]+|[\s.;:,–—-]+$/g, "").trim();
  if (n.length > 240) {
    const corte = n.lastIndexOf(", ", 240);
    n = n.slice(0, corte > 120 ? corte : 240).trim() + "…";
  }
  return n;
}

/* onde começam os itens "<prefixo>1", "<prefixo>2"… (a sequência manda: só o PRÓXIMO número, seguido de maiúscula, abre item) */
function edCruAcha(txt, prefixo) {
  const pre = prefixo ? prefixo.replace(/\./g, "\\.") : "";
  const re = new RegExp("(?:^|[\\s(])" + pre + "(\\d{1,2})(?:[.)])?\\s+(?=[" + ED_CRU_MAI + "\"“(‘'])", "g");
  const marcas = [];
  let esperado = 1, m;
  while ((m = re.exec(txt))) {
    if (Number(m[1]) !== esperado) { re.lastIndex = m.index + 1; continue; }
    marcas.push({ n: esperado, ini: m.index, ini2: m.index + m[0].length });
    esperado++;
  }
  return marcas.map((k, i) => ({ n: k.n, texto: txt.slice(k.ini2, i + 1 < marcas.length ? marcas[i + 1].ini : txt.length) }));
}

/* a linha é o título de uma disciplina/bloco? → { nome, resto } */
function edCruCabecalho(l) {
  const s = String(l || "").trim();
  if (!s) return null;
  const cx = "[" + ED_CRU_MAI + "][" + ED_CRU_MAI + "0-9ªº ,\\-–—/()&]{3,}";
  let m = s.match(new RegExp("^(?:\\d+(?:\\.\\d+)*\\s+)?(" + cx + "?)\\s*:\\s*(.*)$"));
  if (m) return { nome: m[1].trim(), resto: m[2] };
  m = s.match(new RegExp("^(?:\\d+(?:\\.\\d+)*\\s+)?(" + cx + ")$"));
  if (m) return { nome: m[1].trim(), resto: "" };
  m = s.match(new RegExp("^([" + ED_CRU_MAI + "][^:\\n]{3,80}):\\s*(1[.)]?\\s+[" + ED_CRU_MAI + "].*)$"));
  if (m) return { nome: m[1].trim(), resto: m[2] };
  return null;
}

/* O texto cru → { texto (no formato do app), disciplinas, topicos, ramos, blocos, semNumeracao: [nomes] }.
 * opc.ramos (padrão: sim): os itens "2.1", "2.2" viram ramos ("++"); sem ele, ficam dentro do tópico (nada se perde). */
function edEstruturarCru(raw, opc) {
  const o = opc || {};
  const comRamos = o.ramos !== false;
  const linhas = String(raw || "").replace(/ /g, " ").split(/\r?\n/);
  const discs = [];
  let atual = null, blocoPend = "";
  const fecha = () => { if (atual) { atual.bloco = atual.bloco || ""; discs.push(atual); atual = null; } };
  linhas.forEach((l) => {
    const h = edCruCabecalho(l);
    if (h && /^CONHECIMENTOS\b/.test(h.nome) && !h.resto) { fecha(); blocoPend = edCruCapitalizar(h.nome.replace(/\s*\(.*$/, "")); return; }
    if (h) { fecha(); atual = { nome: edCruCapitalizar(h.nome), bloco: blocoPend, txt: h.resto || "" }; return; }
    if (atual && l.trim()) atual.txt += (atual.txt ? " " : "") + l.trim();
  });
  fecha();
  const saida = [];
  let nTop = 0, nRamo = 0, nDisc = 0;
  const semNumeracao = [];
  let blocoEmitido = null;
  let nBlocos = 0;
  discs.forEach((d) => {
    const itens = edCruAcha(d.txt, "");
    if (!itens.length) { if (d.txt.length > 120) semNumeracao.push(d.nome); return; }
    if (d.bloco && d.bloco !== blocoEmitido) { saida.push("& " + d.bloco); blocoEmitido = d.bloco; nBlocos++; }
    saida.push("@ " + edCruNome(d.nome) + " :: 3");
    nDisc++;
    itens.forEach((it) => {
      const subs = edCruAcha(it.texto, it.n + ".");
      const titulo = edCruNome(subs.length ? it.texto.slice(0, it.texto.search(new RegExp("(?:^|[\\s(])" + it.n + "\\.1(?:[.)])?\\s"))) : it.texto);
      if (!titulo) return;
      nTop++;
      if (subs.length && !comRamos) {
        saida.push("+ " + edCruNome(it.texto) + " :: 3");
        return;
      }
      saida.push("+ " + titulo + " :: 3");
      if (comRamos) subs.forEach((sb) => { const nm = edCruNome(sb.texto); if (nm) { saida.push("++ " + nm + " :: 3"); nRamo++; } });
    });
  });
  return { texto: saida.join("\n"), disciplinas: nDisc, topicos: nTop, ramos: nRamo, blocos: nBlocos, semNumeracao };
}

/* Junta as disciplinas escritas mais de uma vez: os tópicos (e ramos) das repetidas vão para o FIM da primeira, que mantém
 * o peso e a posição. Nenhum tópico se perde; só muda de bloco. */
function edUnirRepetidas(raw) {
  const linhas = String(raw || "").split("\n");
  const inicios = [];
  linhas.forEach((l, i) => {
    const m = l.trim().match(ED_DISC_RE);
    if (m) inicios.push({ i, k: edNormalizar(edPartes(m[1])[0]) });
  });
  const ehFim = (l) => { const s = l.trim(); return /^[&#]/.test(s) || ED_DISC_RE.test(s); };
  const chunks = inicios.map((c) => {
    let fim = c.i + 1;
    while (fim < linhas.length && !ehFim(linhas[fim])) fim++;
    return { start: c.i, end: fim, k: c.k };
  });
  const porNome = new Map();
  chunks.forEach((c) => { if (!porNome.has(c.k)) porNome.set(c.k, []); porNome.get(c.k).push(c); });
  const remover = new Set(), depois = new Map();
  porNome.forEach((lista) => {
    if (lista.length < 2) return;
    const [primeiro, ...resto] = lista;
    let ultimo = primeiro.end - 1;
    while (ultimo > primeiro.start && !linhas[ultimo].trim()) ultimo--;
    const extra = depois.get(ultimo) || [];
    resto.forEach((c) => {
      for (let j = c.start; j < c.end; j++) remover.add(j);
      linhas.slice(c.start + 1, c.end).filter((l) => l.trim()).forEach((l) => extra.push(l));
    });
    depois.set(ultimo, extra);
  });
  if (!remover.size) return String(raw || "");
  const saida = [];
  linhas.forEach((l, i) => {
    if (remover.has(i)) return;
    saida.push(l);
    if (depois.has(i)) depois.get(i).forEach((x) => saida.push(x));
  });
  return saida.join("\n");
}

/* Tira o prompt do texto e deixa só o cabeçalho de cima (as linhas "#" e em branco do início): o que o app escreveu. */
function edTirarPrompt(raw) {
  const topo = [];
  for (const l of String(raw || "").split(/\r?\n/)) { if (/^\s*(#|$)/.test(l)) topo.push(l); else break; }
  return topo.join("\n").replace(/\s+$/, "") + (topo.length ? "\n" : "");
}

/* O que há de errado com o texto, em uma palavra — ou null.
 *   "prompt": é o pedido para a IA, não a resposta;
 *   "modelo": tem nomes de exemplo do prompt como se fossem do edital;
 *   "cru": quase nada foi entendido (ignoradas >= 5 e mais que as linhas úteis) — parece o edital como saiu do PDF. */
function edTextoSuspeito(raw, r) {
  const L = r || lerEdital(raw);
  const ach = L.achados || [];
  if (ach.some((a) => a.tipo === "texto_e_o_prompt")) return { tipo: "prompt" };
  const ign = ach.filter((a) => a.tipo === "linha_ignorada").length;
  const uteis = (L.disciplinas || []).reduce((s, d) => s + 1 + d.topicos.length, 0);
  if (ign >= 5 && ign > uteis) return { tipo: "cru", ignoradas: ign, uteis };
  const modelo = ach.filter((a) => a.tipo === "nome_de_modelo");
  if (modelo.length) return { tipo: "modelo", nomes: modelo.map((a) => a.txt) };
  return null;
}

/* =====================================================================
 * (19.349.0) A MESMA CONTA, UMA VEZ POR PINTURA
 *
 * Trocar de edital com cinco na agenda relia os textos dos editais umas 480 vezes, e cada linha da agenda recontava todas as
 * questões. Enquanto UMA tela é desenhada nada muda: o que daPintura calcula ali vale até o fim do desenho, e some com ele.
 * Fora de uma pintura não se guarda nada, então nenhuma conta antiga sobrevive a uma mudança.
 *
 * REGRAS: quem pinta (hubRender, hubPintarAgenda, edRender, matRender, fdTrocaPintar) se veste com naPintura; o que sai de
 * daPintura é de todos, e ninguém o altera (tests/desempenho.js confere); a chave diz tudo de que a conta depende e que a
 * própria pintura pode mudar.
 * ===================================================================== */
let pinturaAtual = null;
function naPintura(fn) {
  if (pinturaAtual) return fn();
  pinturaAtual = new Map();
  try { return fn(); } finally { pinturaAtual = null; }
}
function daPintura(tipo, chave, calc) {
  if (!pinturaAtual) return calc();
  let m = pinturaAtual.get(tipo);
  if (!m) pinturaAtual.set(tipo, m = new Map());
  if (!m.has(chave)) m.set(chave, calc());
  return m.get(chave);
}

function lerEdital(raw) {
  const texto = String(raw || "");
  return daPintura("edital", texto, () => lerEditalAgora(texto));
}
function lerEditalAgora(raw) {
  const linhas = String(raw || "").split(/\r?\n/);
  /* "previsto" é a data que ainda não existe. Concurso planejado não tem
   * data — tem JANELA ("entre março e junho de 2027"). Guardar isso como se
   * fosse uma data faria o painel prometer certeza que não há. */
  const cfg = { concurso: "", prova: "", horas: 10, previsto: "", fase: "pos" };
  const disciplinas = [];
  const blocos = [];
  const achados = [];
  let atual = null;
  let blocoAtual = null;

  linhas.forEach((l, i) => {
    const n = i + 1;
    const s = l.trim();
    if (!s) return;

    const mc = s.match(ED_CFG_RE);
    if (mc) {
      const partes = mc[1].split("|");
      /* SEGUNDA LINHA DE CABEÇALHO = SEGUNDA FASE.
       * O "#" já era o cabeçalho; um edital com duas linhas "#" tinha a
       * segunda sobrescrevendo a primeira em silêncio. Agora, quando ela
       * começa com "fase 2", vira o outro prazo em vez de apagar o
       * primeiro. */
      /* (19.56.0) "# discursiva | pontos: 40 | objetiva: 90 | minimo: 50% | linhas: 25-30 | corrigida: 50 | disciplinas: A; B"
       * — a prova discursiva DO MESMO concurso: quanto vale, o corte, o formato e em quais disciplinas pode cair. Entra
       * no peso das disciplinas (montarPlano) e nas regras que a tela mostra. Não é a "fase 2" (outra data). */
      if (/^discursiva$/i.test(String(partes[0] || "").trim())) {
        cfg.discursiva = edLerDiscursiva(partes.slice(1));
        return;
      }
      /* (19.256.0) "# ficha | banca: … | cargo: … | vagas: … | inscricoes: AAAA-MM-DD | salario: … | taxa: … | edital: URL"
       * — a ficha do concurso (guia-concurso.js). Não mexe no plano: só aparece no topo da bancada. */
      if (/^ficha$/i.test(String(partes[0] || "").trim())) {
        cfg.ficha = typeof gcLerFicha === "function" ? gcLerFicha(partes.slice(1)) : {};
        return;
      }
      const f2 = String(partes[0] || "").trim().match(ED_FASE2_RE);
      if (f2) {
        cfg.fase2 = cfg.fase2 || { nome: "", prova: "", horas: 0 };
        cfg.fase2.nome = (f2[1] || "").trim();
        partes.slice(1).forEach((p) => {
          const i = p.indexOf(":");
          const k = (i < 0 ? p : p.slice(0, i)).trim();
          const v = (i < 0 ? "" : p.slice(i + 1)).trim();
          if (!v) return;
          if (/^prova/i.test(k)) cfg.fase2.prova = v;
          else if (/^horas/i.test(k)) cfg.fase2.horas = Number(v.replace(",", ".")) || 0;
        });
        /* fase 2 sem horas próprias herda as da primeira: é mais provável
         * que a pessoa tenha esquecido de escrever do que que ela pretenda
         * estudar zero hora por semana em janeiro */
        if (!cfg.fase2.horas) cfg.fase2.horas = cfg.horas;
        if (!cfg.fase2.nome) cfg.fase2.nome = "2ª fase";
        return;
      }
      partes.forEach((p) => {
        const [k, v] = p.split(":").map((x) => (x || "").trim());
        if (!v) { if (k) cfg.concurso = k; return; }
        if (/^prova/i.test(k)) cfg.prova = v;
        else if (/^previsto|^previsao/i.test(k)) { cfg.previsto = v; cfg.fase = "pre"; }
        else if (/^horas/i.test(k)) cfg.horas = Number(v.replace(",", ".")) || 10;
        else if (/^concurso|^nome/i.test(k)) cfg.concurso = v;
        else if (/^escolhas?$/i.test(k)) cfg.escolhas = edLerEscolhas(v);
      });
      return;
    }

    const mb = s.match(ED_BLOCO_RE);
    if (mb) {
      const partes = mb[1].split("|");
      const nome = (partes[0] || "").trim();
      let min = null;
      partes.slice(1).forEach((x) => {
        const i2 = x.indexOf(":");
        const k = (i2 < 0 ? x : x.slice(0, i2)).trim();
        const v = (i2 < 0 ? "" : x.slice(i2 + 1)).trim();
        if (/^m[íi]nimo|^min|^corte/i.test(k)) min = edMinimo(v);
      });
      blocoAtual = { nome, minimo: min, linha: n, disciplinas: [] };
      if (!nome) achados.push({ linha: n, tipo: "bloco_sem_nome", txt: s });
      /* BLOCO SEM MÍNIMO NÃO É ERRO — pode ser só agrupamento. Mas é
       * quase sempre esquecimento, e o mínimo é justamente a informação
       * que evita a eliminação: vira aviso, não some calado. */
      if (nome && !min) achados.push({ linha: n, tipo: "bloco_sem_minimo", txt: nome });
      blocos.push(blocoAtual);
      return;
    }

    const md = s.match(ED_DISC_RE);
    if (md) {
      /* "@ Língua Estrangeira Espanhol :: 2 | escolha: Língua Estrangeira" — a MESMA chave em duas ou mais disciplinas é um
       * grupo de escolha ("escolha 1 de N"). Só se separa o sufixo quando é de fato "escolha:": qualquer outra barra vertical
       * continua sendo lida como sempre foi. */
      /* (19.58.0) "@ Português :: 10q | minimo: 10" — o mínimo na linha da disciplina. Antes, o "| minimo" grudava no peso e
       * o 10q se perdia (e com ele a fatia exata: o aviso de "pesos estimados" não saía nunca). Agora é o mínimo DELA, igual
       * a um bloco só dela, sem tirar as disciplinas seguintes do bloco em que estão. */
      let corpoLinha = md[1], minDaLinha = null;
      const mmin = corpoLinha.match(/\s*\|\s*m[íi]nimo\s*:\s*([^|]*)/i);
      if (mmin) { minDaLinha = edMinimo(mmin[1].trim()); corpoLinha = corpoLinha.slice(0, mmin.index) + corpoLinha.slice(mmin.index + mmin[0].length); }
      const mesc = corpoLinha.match(/\s*\|\s*escolha\s*:\s*([^|]*)$/i);
      const corpoD = mesc ? corpoLinha.slice(0, mesc.index) : corpoLinha;
      const p = edPartes(corpoD);
      const { peso, abs, unidade } = edPeso(p[1], achados, n);
      /* terceiro campo da disciplina: a confiança, usada só no pré-edital.
       * "@ Auditoria :: 5 :: provavel" */
      const conf = (typeof preConfiancaDe === "function") ? preConfiancaDe(p[2]) : "";
      /* (19.100.0) "boato · na agenda": o boato que você mandou para a agenda; o resto do campo é o motivo da marca */
      const conf3 = (typeof preNormal === "function") ? preNormal(p[2] || "") : String(p[2] || "").toLowerCase();
      atual = { nome: p[0], peso, linha: n, topicos: [], confianca: conf,
                naAgenda: conf === "boato" && /\bna agenda\b/.test(conf3),
                confNota: conf ? String(p[2] || "").replace(/^\s*(?:confirmada|prov[aá]vel|boato)\b/i, "").replace(/[·,;]?\s*na agenda\b/i, "").replace(/^[\s—–\-·:,;]+/, "").trim() : "",
                escolha: mesc ? mesc[1].trim() : "",
                /* o número real do edital, quando ele foi escrito */
                abs: abs || null, unidade: unidade || "",
                bloco: blocoAtual ? blocoAtual.nome : "" };
      if (minDaLinha && p[0]) {
        atual.bloco = p[0];
        blocos.push({ nome: p[0], minimo: minDaLinha, linha: n, disciplinas: [p[0]], daLinha: true });
      } else if (blocoAtual) blocoAtual.disciplinas.push(p[0]);
      if (!p[0]) achados.push({ linha: n, tipo: "disciplina_sem_nome", txt: s });
      if (edNomeDeModelo(p[0])) achados.push({ linha: n, tipo: "nome_de_modelo", txt: p[0] });
      if (disciplinas.some((d) => d.nome.toLowerCase() === p[0].toLowerCase()))
        achados.push({ linha: n, tipo: "disciplina_repetida", txt: p[0] });
      disciplinas.push(atual);
      return;
    }

    const mr = s.match(ED_RAMO_RE);
    if (mr) {
      const p = edPartes(mr[1]);
      const topo = atual && atual.topicos[atual.topicos.length - 1];
      if (!topo) { achados.push({ linha: n, tipo: "ramo_sem_topico", txt: p[0] }); return; }
      if (!p[0]) { achados.push({ linha: n, tipo: "ramo_sem_nome", txt: s }); return; }
      const id = edRamoId(p[0]);
      topo.ramos = topo.ramos || [];
      if (topo.ramos.some((x) => x.id === id)) { achados.push({ linha: n, tipo: "ramo_repetido", txt: p[0] }); return; }
      const pr = edPeso(p[1], achados, n);
      topo.ramos.push({ id, nome: p[0], peso: pr.peso, herdado: !!pr.herdado, abs: pr.abs || null, unidade: pr.unidade || "",
        /* "!d" é a marca do TOPICO na segunda fase; a IA também a escreve nos ramos, e ela ia parar no texto da nota (e na folha impressa) */
        nota: edMarcaFase2(p.slice(2).join(" :: ")).motivo, linha: n });
      return;
    }

    const mt = s.match(ED_TOP_RE);
    if (mt) {
      const p = edPartes(mt[1]);
      if (!atual) { achados.push({ linha: n, tipo: "topico_sem_disciplina", txt: p[0] }); return; }
      const { peso, herdado } = edPeso(p[1], achados, n);
      const f2 = edMarcaFase2(p[2]);
      atual.topicos.push({
        nome: p[0], peso, herdado, motivo: f2.motivo, linha: n,
        fase2: f2.fase2,
        /* sem peso próprio, a fase 2 herda o da primeira — melhor que
         * inventar um número que a pessoa não escreveu */
        pesoF2: f2.fase2 ? (f2.pesoF2 || peso) : null,
      });
      if (!p[0]) achados.push({ linha: n, tipo: "topico_sem_nome", txt: s });
      if (edNomeDeModelo(p[0])) achados.push({ linha: n, tipo: "nome_de_modelo", txt: p[0] });
      return;
    }

    /* Linha que não é nada disso: o edital colado cru costuma trazer
     * cabeçalho, rodapé e numeração solta. Vira aviso, não some calado. */
    achados.push({ linha: n, tipo: "linha_ignorada", txt: s.slice(0, 80) });
  });

  /* ------------------------------------------------------------------
   * O PESO 1..5 SAI DO NÚMERO DE QUESTÕES, quando ele existe.
   *
   * edPeso devolvia "peso: 3" para TODA disciplina escrita em "Nq" —
   * ela sabe o número absoluto, mas não conhece as outras disciplinas e
   * por isso não tinha como situá-lo numa escala. O 3 era um valor de
   * espera que ninguém trocava depois.
   *
   * A consequência era grave e silenciosa: num edital inteiro escrito
   * com o formato EXATO — 5q, 10q, 15q, 20q — as dezesseis disciplinas
   * saíam com peso 3, o produto "peso da disciplina × peso do tópico"
   * perdia um dos fatores, e a ordenação virava quase um empate. Escrever
   * o número certo do edital dava um plano PIOR do que chutar 1 a 5.
   *
   * A conta só é possível aqui, depois de ler todas: a escala é relativa
   * à maior disciplina da prova, que é a régua com significado. */
  /* AS OPTATIVAS ("escolha 1 de N"): a não escolhida fica no texto, mas FORA do plano e das contas (ver edAplicarEscolhas) */
  const optativas = edAplicarEscolhas(disciplinas, cfg, achados, blocos);
  /* (19.100.0) NO PRÉ-EDITAL, O BOATO FICA FORA DO PLANO até você incluir ("boato · na agenda"): estudar por especulação é
   * o desperdício mais caro de um concurso. A regra (preNaAgenda) existia e não era usada — o boato ganhava horas como as
   * outras. Mesmo mecanismo da optativa não escolhida: fica no texto, sai do plano, da fatia e das contas. */
  if (cfg.fase === "pre" && typeof preNaAgenda === "function") {
    disciplinas.forEach((d) => { if (!d.inativa && !preNaAgenda(d)) { d.inativa = true; d.foraBoato = true; } });
  }
  const absAll = disciplinas.filter((d) => d.abs > 0 && !d.inativa);
  if (absAll.length) {
    const maxAbs = absAll.reduce((m, d) => Math.max(m, d.abs), 0) || 1;
    absAll.forEach((d) => {
      d.peso = Math.max(1, Math.min(5, 1 + Math.round(4 * (d.abs / maxAbs))));
      /* fica dito que este peso foi derivado, e de quê: quem for
       * reescrever o edital precisa saber que o número de origem é o
       * "Nq", não este */
      d.pesoDerivado = true;
    });
  }

  if (edEhPrompt(raw)) {
    /* o cabeçalho que vale é o do TOPO (o que o app escreveu); os "#" do meio do prompt são exemplo do formato */
    const topo = [];
    for (const l of linhas) { if (/^\s*(#|$)/.test(l)) topo.push(l); else break; }
    const c0 = lerEdital(topo.join("\n")).cfg;
    Object.keys(cfg).forEach((k) => { delete cfg[k]; });
    Object.assign(cfg, c0);
    disciplinas.length = 0;
    blocos.length = 0;
    optativas.length = 0;
    achados.push({ linha: 1, tipo: "texto_e_o_prompt", txt: "" });
  }

  return { cfg, disciplinas, blocos, achados, optativas, linhas: linhas.length };
}

/* ------------------------------------------------------------------
 * PRIORIDADE E HORAS
 *
 * Quem calcula é o app, não a IA. A IA sugere PESO — que é juízo sobre o
 * assunto — e o cálculo é aritmética, que máquina faz igual toda vez e
 * teste consegue conferir. Misturar os dois foi o erro que deixou os
 * cartões cheios de "gabarito da questão 17".
 * ------------------------------------------------------------------ */
/* DUAS RÉGUAS, E ELAS NÃO PODEM SE MISTURAR.
 *
 * "bruto" é peso da disciplina × peso do tópico: quanto AQUILO VALE NA
 * PROVA. É com ele que se mede a fatia de cada disciplina, a cobertura
 * do edital e o cumprimento dos mínimos por bloco.
 *
 * "brutoOrdem" é o mesmo número multiplicado pelo quanto VOCÊ ACHA QUE
 * NÃO SABE. É com ele que se decide o que vem primeiro.
 *
 * Deixar a dificuldade entrar no "bruto" seria o erro caro: marcar um
 * tópico como difícil aumentaria o peso dele no edital, e a sua
 * cobertura CAIRIA sem você ter desestudado nada — o painel de
 * eliminação passaria a reagir ao seu humor em vez de ao edital. A prova
 * não fica mais difícil porque você achou que ela é.
 *
 * `fatores` é um mapa "disciplina›topico" (minúsculas) → número. Quem
 * não passa nada continua com o comportamento de sempre. */
/* Pesos dos ramos de um tópico, na mesma régua: as quantidades do edital ("12q") só valem quando TODOS os
 * ramos as trazem (senão as escalas se misturam); do contrário vale a estrela 1–5 (3 quando não há). */
function edPesosDosRamos(ramos) {
  const rs = ramos || [];
  const abs = rs.length > 0 && rs.every((x) => x.abs > 0);
  return rs.map((x) => (abs ? x.abs : (x.peso > 0 ? x.peso : 3)));
}

/* Estado de cada RAMO e do tópico que os contém. O ramo tem progresso PRÓPRIO (chave "tópico›#ramo"); quem não tem
 * marca própria herda a do tópico (o tópico já estudado antes de ganhar ramos continua estudado — e revisado UMA vez,
 * não uma por ramo). O tópico só está "feito" quando TODOS os ramos estão; enquanto houver ramo pendente ele segue na
 * lista de estudo. Devolve o item alterado (item.feito, revisado, estado, quando, dias, parcial + contadores). */
function edEstadoDosRamos(i, marcaDe, hoje) {
  const top = marcaDe(i.chave);
  /* (19.266.0) "andamento": você disse "ainda não terminei" — não é estudo, e os ramos não o herdam */
  const topR = top && top.e === "andamento" ? null : top;
  const agora = hoje !== undefined ? hoje : Date.now();
  const dias = (d) => (d ? Math.floor((agora - new Date(d + "T00:00:00")) / 86400000) : null);
  i.ramos.forEach((r) => {
    const propria = marcaDe(i.chave + "›#" + r.id);
    const m = propria || topR;
    r.chave = i.chave + "›#" + r.id;
    r.marcaHerdada = !propria && !!topR;
    r.estado = (m && m.e) || null;
    r.quando = (m && m.d) || null;
    r.dias = dias(r.quando);
    r.feito = r.estado === "feito" || r.estado === "revisado";
    r.revisado = r.estado === "revisado";
    /* PULADO: a pessoa decidiu não estudar este ramo (não cai, já domina). Não é estudo — não gera crédito — mas sai da
     * lista do que falta, do tempo reservado e da conta de conclusão do tópico. */
    r.pulado = r.estado === "pulado";
    r.dominio = (m && m.e === "feito" && m.dom) || null;
    r.nRev = edNRevDaMarca(m);
    r.venceu = r.feito && edRevisaoVenceu(r.estado, r.dias, r.nRev, edNivelDoFator(i.fator));
    /* (19.266.0) VISTO: o ramo marcado na lista de checagem (marca PRÓPRIA de estudo) — não a herdada do tópico */
    r.visto = !!(propria && (propria.e === "feito" || propria.e === "revisado"));
  });
  const N = i.ramos.length;
  i.ramosTotal = N;
  i.ramosFeitos = i.ramos.filter((r) => r.feito).length;
  i.ramosVencidos = i.ramos.filter((r) => r.venceu).length;
  const ativos = i.ramos.filter((r) => !r.pulado);
  i.ramosPulados = N - ativos.length;
  i.feito = ativos.length > 0 && ativos.every((r) => r.feito);
  i.revisado = ativos.length > 0 && ativos.every((r) => r.revisado);
  i.parcial = i.ramosFeitos > 0 && !i.feito;
  /* (19.265.0) o domínio declarado é do TÓPICO (os ramos sem marca própria o herdam) */
  i.dominio = (top && top.e === "feito" && top.dom) || null;
  i.marcaTopico = top || null;
  i.estado = i.revisado ? "revisado" : (i.feito ? "feito" : null);
  /* a data que conta para a revisão: a do ramo estudado há MAIS tempo e ainda não revisado; sem data = vencido */
  const naoRev = i.ramos.filter((r) => r.feito && !r.revisado);
  i.venceu = i.feito && ativos.some((r) => r.venceu);
  const venc = ativos.filter((r) => r.venceu);
  i.nRev = venc.length ? Math.min(...venc.map((r) => r.nRev || 0)) : (i.revisado ? Math.min(...ativos.map((r) => r.nRev || 1)) : 0);
  if (i.revisado && i.venceu) {
    /* tudo revisado, mas a próxima revisão de algum ramo chegou: conta a data do que venceu há mais tempo */
    i.quando = venc.some((r) => !r.quando) ? null : venc.map((r) => r.quando).sort()[0];
  } else if (i.feito && !i.revisado) {
    i.quando = naoRev.some((r) => !r.quando) ? null : naoRev.map((r) => r.quando).sort()[0];
  } else if (i.revisado) {
    i.quando = ativos.map((r) => r.quando).sort().pop() || null;
  } else i.quando = null;
  i.dias = dias(i.quando);
  i.ramosVistos = i.ramos.filter((r) => r.visto).length;
  i.ramosAtivos = ativos.length;
  /* (19.266.0) OS RAMOS SÃO UMA LISTA DE CHECAGEM DO TÓPICO, não unidades com marca, revisão e tempo próprios.
   * Quem decide que o tópico está estudado é a pessoa, ao registrar ("Terminou o tópico?"): a marca é a do TÓPICO, e a
   * revisão também — uma só, no espaçamento de qualquer tópico. Os ramos não vencem mais um a um.
   * Sem marca do tópico vale o jeito antigo (todos os ramos marcados = estudado), para nada do que já foi registrado se
   * perder; a primeira revisão grava a marca do tópico e daí em diante é ela que conta. */
  if (top && (top.e === "feito" || top.e === "revisado")) {
    i.feito = true;
    i.revisado = top.e === "revisado";
    i.estado = top.e;
    i.quando = top.d || null;
    i.dias = dias(i.quando);
    i.nRev = edNRevDaMarca(top);
    i.venceu = edRevisaoVenceu(top.e, i.dias, i.nRev, edNivelDoFator(i.fator));
    i.ramosMarcaTopico = true;
  } else if (top && top.e === "andamento") {
    /* a resposta "ainda não" vale mais que a lista: mesmo com todos os ramos vistos, o tópico segue pendente */
    i.feito = false; i.revisado = false; i.estado = null; i.quando = null; i.dias = null; i.venceu = false; i.nRev = 0;
    i.ramosMarcaTopico = true;
  } else i.ramosMarcaTopico = false;
  i.ramos.forEach((r) => { r.venceu = false; });
  i.ramosVencidos = 0;
  i.parcial = !i.feito && i.ramosVistos > 0;
  return i;
}

/* (19.270.0) A ORDEM DOS RAMOS — uma regra só para a agenda ("por onde seguir"), o "▶ Estudar", o "Próximo ramo" da
 * ficha e o registro. Com os ramos virando a lista de checagem do tópico (19.266.0), a ordem só por peso pulava pelo
 * assunto ("LIVRO I", depois "Incidência"…) e cada tela tinha a sua. Agora, entre os ramos ainda não vistos:
 *  1. o ramo em que você parou (o último escolhido na ficha do tópico, se ainda não foi visto);
 *  2. os de ACERTO FRACO (questões ligadas ao ramo, com amostra mínima e acerto abaixo do corte);
 *  3. o resto na ORDEM DO EDITAL (a sequência do assunto) — e, na RETA FINAL (até 21 dias da prova), pelo PESO: o que
 *     mais cai primeiro;
 *  4. o ramo-guarda-chuva (uma divisão da lei, "LIVRO I", numa lista que também divide por assunto) vai para o fim
 *     enquanto houver ramo por assunto a ver: estudar os dois contaria o mesmo assunto duas vezes.
 * opc = { parou (id), fracos (ids), reta (bool) }. Devolve { ordem (os ramos), motivo do 1º ("parou" | "fraco" | "reta"
 * | "edital" | ""), reta, guarda (ids), fracos (ids) }. */
const ED_RETA_DIAS = 21;
const ED_RAMO_DIVISAO = /^(livro|t[íi]tulo|cap[íi]tulo|parte|se[çc][ãa]o|subse[çc][ãa]o)\s+([ivxlcdm]+|\d+|[úu]nic[ao])\b/i;
function edRamoEhDivisao(nome) { return ED_RAMO_DIVISAO.test(String(nome || "").trim()); }
/* os guarda-chuvas: divisões da lei numa lista que também tem ramos por assunto (só divisões = irmãs, nada a avisar) */
function edRamosGuardaChuva(ramos) {
  const rs = (ramos || []).filter((r) => r && !r.pulado && String(r.nome || "").trim());
  const div = rs.filter((r) => edRamoEhDivisao(r.nome));
  if (!div.length || div.length === rs.length) return [];
  return div.map((r) => r.id);
}
function edOrdemDosRamos(i, opc) {
  const o = opc || {};
  const rs = (i && i.ramos) || [];
  const pend = rs.filter((r) => !r.visto && !r.pulado);
  const guarda = new Set(edRamosGuardaChuva(rs));
  const temAssuntoPend = pend.some((r) => !guarda.has(r.id));
  const fracos = new Set((o.fracos || []).filter((id) => rs.some((r) => r.id === id)));
  const parou = o.parou && pend.some((r) => r.id === o.parou) ? o.parou : "";
  const reta = !!o.reta;
  const chave = (r) => [r.id === parou ? 0 : 1, fracos.has(r.id) ? 0 : 1, guarda.has(r.id) && temAssuntoPend ? 1 : 0];
  const ordem = pend.map((r, k) => ({ r, k })).sort((a, b) => {
    const A = chave(a.r), B = chave(b.r);
    for (let j = 0; j < A.length; j++) if (A[j] !== B[j]) return A[j] - B[j];
    if (reta) { const d = (Number(b.r.w) || 0) - (Number(a.r.w) || 0); if (d) return d; }
    return (Number(a.r.linha) || 0) - (Number(b.r.linha) || 0) || a.k - b.k;
  }).map((x) => x.r);
  const p = ordem[0];
  const motivo = !p ? "" : p.id === parou ? "parou" : fracos.has(p.id) ? "fraco" : reta ? "reta" : "edital";
  return { ordem, motivo, reta, guarda: Array.from(guarda), fracos: Array.from(fracos) };
}

/* Tempo do tópico com ramos: a faixa vale para o tópico de UM ramo só; com N ramos o tempo cresce devagar
 * (× (1 + log2 N), de 5 em 5 min) e se reparte pelos pesos. A SESSÃO da vez leva os ramos pendentes mais
 * relevantes que cabem na faixa (pelo menos um); sem pendentes, a sessão é a revisão dos ramos estudados. */
function edTempoDosRamos(i, faixaMin, opcOrdem) {
  const N = i.ramos.length;
  const arred = (x) => Math.max(5, Math.round(x / 5) * 5);
  const total = arred(faixaMin * (1 + Math.log2(N)));
  i.ramos.forEach((r) => { r.minutos = Math.max(10, arred(total * r.share)); });
  i.minutos = total;
  i.minutosTotal = total;
  /* (19.266.0) a lista de checagem: o tempo é do TÓPICO. Pendente, o plano reserva a parte dos ramos ainda não vistos (ou
   * um mínimo, se todos estão vistos e você disse que ainda não terminou); os "próximos" são só a sugestão de por onde
   * seguir. Estudado, a revisão é do tópico inteiro, como em qualquer tópico. */
  /* (19.270.0) a ordem única (edOrdemDosRamos): os "próximos" seguem ela */
  const ord = edOrdemDosRamos(i, opcOrdem || i.ramosOpc || {});
  i.ramosOrdem = ord.ordem.map((r) => r.id);
  i.ramosMotivo = i.feito ? "" : ord.motivo;
  i.ramosReta = ord.reta;
  i.ramosGuarda = ord.guarda;
  i.ramosFracos = ord.fracos;
  const pend = i.feito ? [] : ord.ordem;
  let sessao = [], soma = 0;
  if (pend.length) {
    pend.forEach((r) => { if (!sessao.length || soma + r.minutos <= faixaMin) { sessao.push(r); soma += r.minutos; } });
    /* o orçamento do tópico inteiro fica em minutosTotal, para a barra de progresso (tempo já posto x orçamento) não
     * mudar de régua a cada ramo visto */
    i.minutos = pend.reduce((a, r) => a + r.minutos, 0);
  } else if (!i.feito) {
    i.minutos = Math.min(total, arred(faixaMin / 2));
    soma = i.minutos;
  }
  i.sessao = sessao.map((r) => r.id);
  i.sessaoNomes = sessao.map((r) => r.nome);
  i.minutosSessao = soma;
  i.proximo = sessao.length ? sessao[0].nome : "";
  return i;
}

/* Aplica um REGISTRO (estudei / revisei / desmarcar) aos ramos do item, no objeto de progresso `prog`.
 *  · "feito" / "revisado": a lista de checagem (edRamosRegistrarLista, 19.266.0);
 *  · sem estado (desmarcar): todos os ramos e a marca do tópico.
 * Devolve [{ id, ant }] com a marca de ANTES de cada um (o desfazer devolve exatamente isso; id "_topo" = marca do tópico). */
function edRamosRegistrar(prog, item, estado, hoje) {
  const rs = item.ramos || [];
  const ch = (r) => item.chave + "›#" + r.id;
  const escolhidos = Array.isArray(item.ramosEscolhidos) ? item.ramosEscolhidos : null;
  const mud = [];
  if (estado && !rs.length) return mud;
  if (estado) return edRamosRegistrarLista(prog, item, estado, hoje, escolhidos);
  rs.forEach((r) => {
    const k = ch(r);
    mud.push({ id: r.id, ant: prog[k] === undefined ? null : prog[k] });
    delete prog[k];
  });
  mud.push({ id: "_topo", ant: prog[item.chave] === undefined ? null : prog[item.chave] });
  delete prog[item.chave];
  return mud;
}
/* (19.266.0) O REGISTRO NA LISTA DE CHECAGEM.
 *  · estudo: os ramos marcados como cobertos (item.ramosEscolhidos; sem escolha, os "próximos" do plano) ficam VISTOS;
 *    o tópico ganha a marca de estudado se item.terminou — e, quando ninguém disse (outras portas de entrada), se a lista
 *    ficou completa, como antes;
 *  · revisão: a marca do TÓPICO (a revisão é dele; no tópico antigo, sem marca própria, nasce com o espaçamento que os
 *    ramos tinham), sem tocar nos ramos.
 * A entrada "_topo" vai SEMPRE (com a marca de antes): o desfazer devolve o tópico como estava, mesmo quando nada mudou
 * nele; set diz se ele mudou (o espelho em outros editais usa). */
function edRamosRegistrarLista(prog, item, estado, hoje, escolhidos) {
  const rs = item.ramos || [];
  const mud = [];
  const topAnt = prog[item.chave] === undefined ? null : prog[item.chave];
  if (estado === "revisado") {
    let base = topAnt;
    if (!base && item.feito) base = item.nRev > 0 ? { e: "revisado", d: item.quando, n: item.nRev } : { e: "feito", d: item.quando };
    prog[item.chave] = edMarcaNova(base, "revisado", hoje);
    mud.push({ id: "_topo", ant: topAnt, set: true });
    return mud;
  }
  const visto = (r) => { const m = prog[item.chave + "›#" + r.id]; return !!(m && (m.e === "feito" || m.e === "revisado")); };
  const ids = escolhidos || (item.sessao || []);
  rs.filter((r) => ids.indexOf(r.id) >= 0 && !r.pulado && !r.visto && !visto(r)).forEach((r) => {
    const k = item.chave + "›#" + r.id;
    mud.push({ id: r.id, ant: prog[k] === undefined ? null : prog[k] });
    prog[k] = { e: "feito", d: hoje };
  });
  const ativos = rs.filter((r) => !r.pulado);
  const terminou = typeof item.terminou === "boolean" ? item.terminou : (ativos.length > 0 && ativos.every(visto));
  if (terminou) prog[item.chave] = edMarcaNova(topAnt, "feito", hoje);
  /* "ainda não" dito por você fica guardado no tópico (senão a lista completa o daria por estudado) */
  else if (item.terminou === false && !(topAnt && (topAnt.e === "feito" || topAnt.e === "revisado"))) prog[item.chave] = { e: "andamento", d: hoje };
  mud.push({ id: "_topo", ant: topAnt, set: terminou });
  return mud;
}
/* PULAR / VOLTAR: marca (ou desfaz a marca de) ramos que a pessoa decidiu não estudar. Só pula ramo ainda pendente e nunca o
 * último ramo ativo do tópico. Devolve [{ id, ant }] como o registro, e o desfazer é o mesmo. */
function edRamosPular(prog, item, ids, pular, hoje) {
  const rs = item.ramos || [];
  const alvo = rs.filter((r) => (ids || []).indexOf(r.id) >= 0);
  const mud = [];
  let ativos = rs.filter((r) => !r.pulado).length;
  alvo.forEach((r) => {
    const k = item.chave + "›#" + r.id;
    if (pular) {
      if (r.feito || r.pulado || ativos <= 1) return;
      mud.push({ id: r.id, ant: prog[k] === undefined ? null : prog[k] });
      prog[k] = { e: "pulado", d: hoje };
      ativos--;
    } else if (r.pulado) {
      mud.push({ id: r.id, ant: prog[k] === undefined ? null : prog[k] });
      delete prog[k];
    }
  });
  return mud;
}
/* ESPELHAR MARCAS num progresso de OUTRO edital. dest = { chave, ramos:[ids] } (um destino de vkEspelhosDe); estado = "feito" |
 * "revisado"; idsRamosOrigem = os ramos que o registro de origem tocou ([] = o tópico inteiro). Regras:
 *  · com ramos na origem: só os ramos de MESMO id no destino; sem ramo em comum, nada;
 *  · sem ramos na origem: a marca do tópico (que os ramos do destino herdam);
 *  · nunca rebaixa nem repete: quem já está no mesmo estado (ou acima) no destino não é tocado.
 * Devolve [{ k, ant }] — o que havia antes de cada chave, para o desfazer. */
function edEspelharMarcas(prog, dest, estado, idsRamosOrigem, hoje, origemId) {
  const rank = (m) => (m ? (m.e === "revisado" ? 2 : m.e === "feito" ? 1 : 0) : 0);
  const alvo = estado === "revisado" ? 2 : 1;
  const mud = [];
  const grava = (k) => {
    mud.push({ k, ant: prog[k] === undefined ? null : prog[k] });
    prog[k] = { e: estado, d: hoje, esp: origemId };
  };
  if (idsRamosOrigem && idsRamosOrigem.length) {
    idsRamosOrigem.forEach((id) => {
      if ((dest.ramos || []).indexOf(id) < 0) return;
      const k = dest.chave + "›#" + id;
      if (Math.max(rank(prog[k]), rank(prog[dest.chave])) >= alvo) return;
      grava(k);
    });
  } else if (rank(prog[dest.chave]) < alvo) grava(dest.chave);
  return mud;
}
function edEspelhoDesfazerMarcas(prog, mud) {
  (mud || []).forEach((m) => { if (m.ant) prog[m.k] = m.ant; else delete prog[m.k]; });
}

/* o inverso: devolve as marcas de antes */
function edRamosDesfazer(prog, item, mud) {
  (mud || []).forEach((m) => {
    const k = m.id === "_topo" ? item.chave : item.chave + "›#" + m.id;
    if (m.ant) prog[k] = m.ant; else delete prog[k];
  });
}

/* =====================================================================
 * Q0 — RAMO RENOMEADO OU APAGADO: o que estava ligado a ele acompanha
 *
 * O id do ramo é o nome normalizado (edRamoId): renomear muda o id. O editor de ramos já levava as etiquetas dos
 * cartões para o nome novo, mas a MARCA DE ESTUDADO ("tópico›#id") e os registros do DIÁRIO (rm/rp) ficavam presos ao
 * id antigo — renomear um ramo estudado o fazia voltar a "não estudado". Aqui:
 *  · edMigrarRamos leva a marca para o id novo (havendo marca nos dois, fica a mais avançada) e troca o id nos
 *    registros do diário daquele tópico (só os do mesmo concurso, quando o registro diz qual é); devolve o que mudou,
 *    para o desfazer;
 *  · apagar NÃO apaga nada: a marca fica guardada com o id antigo (volta se o ramo voltar com o mesmo nome);
 *  · o histórico de renomeações (edital.ramosHist: { c, de, para }) e edRamoIdAtual seguem a corrente A→B→C, para
 *    quem guardou um id antigo (questões e julgados, nas próximas fases) achar o ramo de hoje ("" = apagado).
 * ===================================================================== */
const ED_RANK_MARCA = { revisado: 3, feito: 2, pulado: 1 };
function edMigrarRamos(prog, diario, topicoChave, mapa, concurso) {
  const out = { prog: [], diario: [] };
  const pares = Array.from(mapa instanceof Map ? mapa.entries() : Object.entries(mapa || {}))
    .filter(([de, para]) => de && para && de !== para);
  const rank = (m) => ED_RANK_MARCA[(m && m.e) || ""] || 0;
  pares.forEach(([de, para]) => {
    const k = topicoChave + "›#" + de, k2 = topicoChave + "›#" + para;
    if (!prog || !prog[k]) return;
    const a = prog[k], b = prog[k2];
    out.prog.push({ k, k2, a, b: b || null });
    if (!b || rank(a) > rank(b) || (rank(a) === rank(b) && String(a.d || "") > String(b.d || ""))) prog[k2] = a;
    delete prog[k];
  });
  const novo = new Map(pares);
  (diario || []).forEach((x, i) => {
    if (!x || x.c !== topicoChave || !novo.size) return;
    if (concurso && x.cc && x.cc !== concurso) return;
    let mud = false;
    const troca = (lst) => (lst || []).map((m) => {
      if (m && novo.has(m.id)) { mud = true; return Object.assign({}, m, { id: novo.get(m.id) }); }
      return m;
    });
    const rm = x.rm ? troca(x.rm) : x.rm, rp = x.rp ? troca(x.rp) : x.rp;
    if (!mud) return;
    out.diario.push({ i, c: x.c, d: x.d, rm: x.rm, rp: x.rp });
    x.rm = rm; x.rp = rp;
  });
  return out;
}
/* volta o que edMigrarRamos fez (na ordem contrária); registro do diário só volta se ainda é o mesmo (tópico e data) */
function edDesfazerMigracaoRamos(prog, diario, mig) {
  ((mig && mig.prog) || []).slice().reverse().forEach((m) => {
    if (!prog) return;
    if (m.b) prog[m.k2] = m.b; else delete prog[m.k2];
    prog[m.k] = m.a;
  });
  ((mig && mig.diario) || []).forEach((d) => {
    const x = (diario || [])[d.i];
    if (!x || x.c !== d.c || x.d !== d.d) return;
    x.rm = d.rm; x.rp = d.rp;
  });
}
/* o id de HOJE de um ramo guardado com um id antigo: segue o histórico de renomeações; "" = o ramo foi apagado */
function edRamoIdAtual(hist, topicoChave, id) {
  let atual = id;
  for (let n = 0; n < 50; n++) {
    const h = (hist || []).filter((x) => x && x.c === topicoChave && x.de === atual).pop();
    if (!h) return atual;
    atual = h.para;
    if (!atual) return "";
  }
  return atual;
}

/* CRÉDITO DE PROGRESSO (0 a 1): quanto do valor do tópico já foi cumprido. Sem ramos é tudo ou nada; com ramos, a soma
 * das partes (share) dos ramos estudados (ou revisados). Por isso estudar o ramo que mais vale conta mais, e um tópico
 * pela metade conta como metade — em vez de valer zero até o último ramo. */
function edCredito(i) {
  if (i && i.ramos && i.ramos.length) {
    const pul = i.ramos.reduce((a, r) => a + (r.pulado ? r.share : 0), 0);
    const f = i.ramos.reduce((a, r) => a + (r.feito ? r.share : 0), 0);
    return pul > 0 ? (pul < 1 ? f / (1 - pul) : 0) : f;
  }
  return i && i.feito ? 1 : 0;
}
function edCreditoRev(i) {
  if (i && i.ramos && i.ramos.length) {
    const pul = i.ramos.reduce((a, r) => a + (r.pulado ? r.share : 0), 0);
    const f = i.ramos.reduce((a, r) => a + (r.revisado ? r.share : 0), 0);
    return pul > 0 ? (pul < 1 ? f / (1 - pul) : 0) : f;
  }
  return i && i.revisado ? 1 : 0;
}
/* Quanto do valor do tópico AINDA FALTA estudar (1 = nada estudado; 0 = tudo). É o que decide a posição na agenda: um
 * tópico de peso alto com quase todos os ramos feitos já não é o mais urgente. */
function edRestante(i) {
  /* (v18.92.0) ARREDONDADO: a soma das partes de 12 ramos dava 0,9999999999999998 em vez de 1 — e o tópico com ramos
   * (24,999… em vez de 25) caía para o FIM do empate com os irmãos de mesmo peso: "Lançamento" ia do 1º ao 49º da fila e
   * sumia da agenda da semana assim que ganhava ramos. */
  if (i && i.ramos && i.ramos.length) {
    const soma = i.ramos.reduce((a, r) => a + (r.feito || r.pulado ? 0 : r.share), 0);
    /* só o resíduo de arredondamento perto de um inteiro (0 ou 1) é corrigido; 1/3 continua 1/3 */
    const inteiro = Math.round(soma);
    return Math.min(1, Math.abs(soma - inteiro) < 1e-9 ? inteiro : soma);
  }
  return i && i.feito ? 0 : 1;
}

/* A TRILHA DE UM RAMO: estudar um assunto é mais que ler — a lei seca, as questões, os cartões e a jurisprudência dele.
 * Cada passo corresponde a uma FORMA de estudo do registro (lei seca, questões, flashcards, jurisprudência). A cobertura sai do
 * DIÁRIO (registros que tocaram o ramo, com as formas usadas); só contam os passos que TÊM material ("disponível"). */
const ED_PASSOS = [
  { id: "lei", forma: "leiseca", peso: 40 },
  { id: "questoes", forma: "questoes", peso: 30 },
  { id: "cartoes", forma: "flashcards", peso: 20 },
  { id: "juris", forma: "juris", peso: 10 },
];
/* DA ÚLTIMA VEZ: o registro mais recente do tópico (ou do ramo, quando ramoId vem) — data, há quantos dias, as formas
 * usadas (leitura, questões, flashcards…) e se foi estudo ou revisão. null = nunca registrado. */
function edUltimaVez(diario, topicoChave, ramoId, hoje) {
  let ult = null;
  (diario || []).forEach((x) => {
    if (!x || x.c !== topicoChave || x.a === "pendente" || !x.d || x.d === "?") return;
    if (ramoId && !((x.rm || []).some((m) => m && m.id === ramoId) || (x.rp || []).some((m) => m && m.id === ramoId))) return;
    if (!ult || String(x.d) >= String(ult.d)) ult = x;
  });
  if (!ult) return null;
  let dias = null;
  if (hoje) {
    const d0 = new Date(String(ult.d).slice(0, 10) + "T00:00:00"), d1 = new Date(String(hoje).slice(0, 10) + "T00:00:00");
    if (!isNaN(d0) && !isNaN(d1)) dias = Math.max(0, Math.round((d1 - d0) / 86400000));
  }
  return { d: ult.d, dias, formas: (ult.f || []).slice(), acao: ult.a };
}

/* O HISTÓRICO DO TÓPICO, para UMA linha na agenda: quando foi estudado (o "feito" mais recente), a revisão mais recente,
 * e a última sessão (data, há quantos dias, formas). Substitui três linhas que repetiam a mesma data em formatos
 * diferentes ("última sessão há 21 dias", "estudado em 2026-09-13", "Da última vez: … 21/09 (há 21 dias)").
 * null = nenhum registro. */
function edHistoricoDoTopico(diario, chave, hoje) {
  let estudoD = "", revD = "", ult = null;
  (diario || []).forEach((x) => {
    if (!x || x.c !== chave || x.a === "pendente" || !x.d || x.d === "?") return;
    const d = String(x.d).slice(0, 10);
    if (x.a === "feito" && d > estudoD) estudoD = d;
    if (x.a === "revisado" && d > revD) revD = d;
    if (!ult || d >= String(ult.d).slice(0, 10)) ult = x;
  });
  if (!ult) return null;
  const ultD = String(ult.d).slice(0, 10);
  let dias = null;
  if (hoje) {
    const d0 = new Date(ultD + "T00:00:00"), d1 = new Date(String(hoje).slice(0, 10) + "T00:00:00");
    if (!isNaN(d0) && !isNaN(d1)) dias = Math.max(0, Math.round((d1 - d0) / 86400000));
  }
  return { estudoD, revD, ultD, dias, formas: (ult.f || []).slice(), acao: ult.a };
}

/* forma -> data do registro mais recente que a usou naquele ramo (rm = ramos marcados; rp = ramos só com progresso parcial) */
function edCoberturaDoRamo(diario, topicoChave, ramoId) {
  const cob = {};
  (diario || []).forEach((x) => {
    if (!x || x.c !== topicoChave || x.a === "pendente") return;
    const tocou = (x.rm || []).some((m) => m.id === ramoId) || (x.rp || []).some((m) => m.id === ramoId);
    if (!tocou) return;
    (x.f || []).forEach((f) => { if (!cob[f] || String(x.d) > String(cob[f])) cob[f] = x.d; });
  });
  return cob;
}
/* disponivel: { lei, questoes, cartoes, juris } (quantidade de material de cada tipo; 0 = não há) */
function edTrilhaDoRamo(cobertura, disponivel) {
  const dis = disponivel || {};
  const passos = ED_PASSOS.map((p) => {
    const n = Number(dis[p.id]) || 0;
    const quando = (cobertura && cobertura[p.forma]) || null;
    return { id: p.id, forma: p.forma, peso: p.peso, disponivel: n > 0, n, feito: !!quando, quando };
  });
  const faltam = passos.filter((p) => p.disponivel && !p.feito).map((p) => p.id);
  return { passos, faltam, completo: faltam.length === 0 };
}
/* A SESSÃO COMBINADA: reparte os minutos do ramo entre os passos que ainda faltam e têm material, pelo peso de cada um
 * (lei 40, questões 30, cartões 20, jurisprudência 10), de 5 em 5 minutos; o último leva o resto. Pouco tempo: só os
 * passos que cabem (5 min cada), os mais pesados primeiro. */
function edSessaoCombinada(trilha, minutos) {
  const ps = ((trilha && trilha.passos) || []).filter((p) => p.disponivel && !p.feito);
  const total = Number(minutos) || 0;
  if (!ps.length || total < 5) return [];
  const usar = ps.slice(0, Math.max(1, Math.min(ps.length, Math.floor(total / 5))));
  const soma = usar.reduce((a, p) => a + p.peso, 0);
  let acum = 0;
  return usar.map((p, k) => {
    const m = k === usar.length - 1 ? Math.max(5, total - acum) : Math.max(5, Math.round((total * p.peso) / soma / 5) * 5);
    acum += m;
    return { id: p.id, forma: p.forma, minutos: m };
  });
}

/* O item do plano de um tópico: o do próprio tópico ou, se ele tem ramos, o primeiro ramo dele. */
function edAcharItemDoTopico(itens, chave) {
  const l = itens || [];
  return l.find((x) => x.chave === chave) || l.find((x) => x.topicoChave === chave) || null;
}
/* Os tópicos PENDENTES de uma lista de itens (um tópico com ramos entra uma vez só). */
function edTopicosPendentes(itens) {
  const vistos = new Set(), out = [];
  (itens || []).forEach((i) => {
    const k = i.topicoChave || i.chave;
    if (i.feito || vistos.has(k)) return;
    vistos.add(k); out.push({ disciplina: i.disciplina, nome: i.nome });
  });
  return out;
}

/* opc.ramos: um tópico COM ramos continua sendo UM item (uma linha na agenda, uma prioridade, uma fatia de prova); os
 * ramos vão DENTRO dele (item.ramos, com o peso e a parte de cada um). A primeira versão dos ramos no plano fazia um
 * item por ramo — e um tópico já estudado, ao ganhar 9 ramos, virou 9 revisões vencidas ocupando a semana inteira. */
function priorizar(r, fatores, opc) {
  const fs = fatores || {};
  const comRamos = !!(opc && opc.ramos);
  const itens = [];
  r.disciplinas.forEach((d) => {
    /* a OPTATIVA NÃO ESCOLHIDA fica no texto e fora do plano */
    if (d.inativa) return;
    d.topicos.forEach((t) => {
      const bruto = d.peso * t.peso;
      const f = Number(fs[(d.nome + "›" + t.nome).toLowerCase()]);
      const fator = isFinite(f) && f > 0 ? f : 1;
      const base = {
        disciplina: d.nome, disciplinaPeso: d.peso,
        nome: t.nome, peso: t.peso, motivo: t.motivo, linha: t.linha,
        bruto,
        fator,
        brutoOrdem: bruto * fator,
        fase2: !!t.fase2, pesoF2: t.pesoF2 || null,
        brutoF2: t.fase2 ? d.peso * (t.pesoF2 || t.peso) : 0,
      };
      if (comRamos && t.ramos && t.ramos.length) {
        const ws = edPesosDosRamos(t.ramos);
        const soma = ws.reduce((a, b) => a + b, 0) || 1;
        /* na ordem de RELEVÂNCIA: o de maior peso primeiro (empate: a ordem em que você escreveu) */
        base.ramos = t.ramos.map((rm, k) => ({ id: rm.id, nome: rm.nome, nota: rm.nota || "", linha: rm.linha || t.linha,
          peso: rm.peso, w: ws[k], share: ws[k] / soma }))
          .sort((a, b) => b.w - a.w || a.linha - b.linha);
      }
      itens.push(base);
    });
  });
  const max = itens.reduce((m, i) => Math.max(m, i.brutoOrdem), 0) || 1;
  itens.forEach((i) => {
    i.prioridade = Math.round((i.brutoOrdem / max) * 100);
  });
  itens.sort((a, b) => b.brutoOrdem - a.brutoOrdem || a.linha - b.linha);
  return itens;
}

/* ------------------------------------------------------------------
 * O PLANO: uma fila ao longo das semanas
 *
 * O modelo anterior dividia o orçamento SEMANAL entre todos os tópicos.
 * Com o edital real do TCE-PE — 231 tópicos, 12h por semana — isso deu 20
 * minutos para cada um, ou seja 77 horas por semana: seis vezes o tempo que
 * existe. O número era aritmeticamente correto e completamente inútil.
 *
 * Ninguém estuda 231 tópicos por semana. Estuda-se uma FATIA por semana, na
 * ordem da prioridade, até a prova. E quando não cabe, o app diz que não
 * cabe — em vez de fingir espalhando minutos que ninguém consegue cumprir.
 * ------------------------------------------------------------------ */

/* Tempo por FAIXA, não proporcional. Proporção entre 231 itens produz "8
 * minutos de Direito Civil", que não é uma sessão de estudo. */
const ED_FAIXAS = [
  { id: "alta", min: 80, minutos: 60 },
  { id: "media", min: 50, minutos: 45 },
  { id: "baixa", min: 0, minutos: 30 },
];
function faixaDe(prioridade) {
  return ED_FAIXAS.find((f) => prioridade >= f.min) || ED_FAIXAS[ED_FAIXAS.length - 1];
}

/* opcoes: { horas, prova, hoje, feitos } — "feitos" é um objeto/Set com as
 * chaves já concluídas, que saem da fila. */
/* "2027-03..2027-06" -> { de: "2027-03-01", ate: "2027-06-30", largura: 4 }
 * Um mês solto ("2027-03") vale como janela daquele mês. */
function edJanela(txt) {
  const s = String(txt || "").trim();
  if (!s) return null;
  const p = s.split("..").map((x) => x.trim()).filter(Boolean);
  const fim = (m) => {
    const [a, b] = m.split("-").map(Number);
    return a + "-" + String(b).padStart(2, "0") + "-"
      + new Date(Date.UTC(a, b, 0)).getUTCDate();
  };
  const ini = (m) => m.length === 7 ? m + "-01" : m;
  const de = ini(p[0]);
  const ate = p[1] ? (p[1].length === 7 ? fim(p[1]) : p[1])
                   : (p[0].length === 7 ? fim(p[0]) : p[0]);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(de) || !/^\d{4}-\d{2}-\d{2}$/.test(ate)) return null;
  const meses = (Number(ate.slice(0, 4)) - Number(de.slice(0, 4))) * 12
    + (Number(ate.slice(5, 7)) - Number(de.slice(5, 7)));
  return { de, ate, meses: Math.max(0, meses) };
}

/* A data de planejamento de um edital previsto é a borda MAIS PRÓXIMA da
 * janela. É a suposição conservadora: se a prova sair em março e você
 * planejou para junho, você é pego; o contrário só sobra tempo. */
function edDataPlanejada(cfg) {
  if (cfg && cfg.prova) return cfg.prova;
  const j = edJanela(cfg && cfg.previsto);
  return j ? j.de : "";
}

/* EM QUE FASE ESTAMOS HOJE.
 *
 * A pergunta não é "qual a última data", é "qual a PRÓXIMA". Enquanto a
 * objetiva não aconteceu, o prazo que importa é dezembro; passada ela,
 * passa a ser janeiro. Contar sempre para a última data seria o erro
 * caro: espalharia o conteúdo da objetiva por semanas que só existem se
 * a pessoa passar, e dezembro — a fase que decide tudo — receberia menos
 * horas do que precisa.
 */
/* (19.304.0) as duas provas em DATAS DIFERENTES? Objetiva e discursiva no mesmo dia (a Receita) é uma prova só: a linha
 * "# fase 2" com a mesma data não cria uma segunda fase, nem "data própria", nem o selo de 1ª fase */
function edTemFase2(cfg) { const c = cfg || {}; return !!(c.fase2 && c.fase2.prova && c.fase2.prova !== c.prova); }

/* (19.304.0) A TENDÊNCIA do ritmo, uma regra só (a agenda e o mapa do diário): `u` = média das 2 últimas semanas, `a` = das
 * anteriores, `ultima` = minutos da última semana fechada. "Subindo" com a última semana zerada é mentira: é irregular. */
function edTendencia(u, a, ultima) {
  if (u < a * 0.8) return "caindo";
  if (u > a * 1.2) return ultima > 0 ? "subindo" : "irregular";
  return "estavel";
}

function edFaseAtual(cfg, hoje) {
  const c = cfg || {};
  const f2 = edTemFase2(c) ? c.fase2 : null;
  const p1 = edDataPlanejada(c);
  const s1 = p1 ? semanasAte(p1, hoje) : null;
  const passouP1 = !!(s1 && s1.dias < 0);

  if (f2 && passouP1) {
    return { n: 2, nome: f2.nome || "2ª fase", prova: f2.prova,
             horas: f2.horas || c.horas, so2: true, temFase2: true };
  }
  return { n: 1, nome: "", prova: p1, horas: c.horas, so2: false,
           temFase2: !!f2, prova2: f2 ? f2.prova : "",
           nome2: f2 ? (f2.nome || "2ª fase") : "" };
}

/* (19.303.0) as horas por semana da fase em que o edital está (na 2ª fase, as da linha "# fase 2") */
function edHorasDaFase(cfg, hoje) { return Number(edFaseAtual(cfg, hoje).horas) || Number((cfg || {}).horas) || 10; }

/* (19.303.0) TROCA UM DADO DO CABEÇALHO (prova, horas) na linha da fase certa, sem tocar no resto dela */
function edCabecalhoTrocar(texto, fase, campo, valor) {
  const L = String(texto || "").split(/\r?\n/);
  const i = L.findIndex((l) => (fase === 2 ? /^\s*#\s*fase\s*2\b/i.test(l) : edLinhaPrincipal(l)));
  if (i < 0) return texto;
  const re = new RegExp("(\\|\\s*" + campo + "\\s*:\\s*)[^|]*?(\\s*(?=\\||$))", "i");
  L[i] = re.test(L[i]) ? L[i].replace(re, (m, a, z) => a + valor + z) : L[i].replace(/\s+$/, "") + " | " + campo + ": " + valor;
  return L.join("\n");
}

/* (19.100.0) o plano devolve `foraBoato`: as disciplinas do pré-edital que estão fora por serem boato (ver lerEdital) */
function montarPlano(r, opcoes) {
  const pl = montarPlanoBase(r, opcoes);
  if (pl && typeof pl === "object") pl.foraBoato = ((r && r.disciplinas) || []).filter((d) => d.foraBoato).map((d) => d.nome);
  return pl;
}
function montarPlanoBase(r, opcoes) {
  const o = opcoes || {};
  const cfg = (r && r.cfg) || {};
  /* A FASE MANDA NO PRAZO E NAS HORAS.
   * Quem chamar sem passar nada continua vendo o comportamento de
   * sempre; quem passar "fase" força uma delas (a tela de simulação
   * precisa disso para mostrar as duas lado a lado). */
  const faseAuto = edFaseAtual(cfg, o.hoje);
  const fase = o.fase === 2
    ? { n: 2, nome: (cfg.fase2 && cfg.fase2.nome) || "2ª fase",
        prova: cfg.fase2 && cfg.fase2.prova,
        horas: (cfg.fase2 && cfg.fase2.horas) || cfg.horas,
        so2: true, temFase2: edTemFase2(cfg) }
    : (o.fase === 1
        ? Object.assign({}, faseAuto, { n: 1, so2: false,
            prova: edDataPlanejada(cfg), horas: cfg.horas })
        : faseAuto);

  /* QUEM MANDA NO PRAZO E NAS HORAS:
   *  · fase forçada pelo chamador → os dados daquela fase;
   *  · fase 2 detectada sozinha   → os dados da fase 2 (o que a tela
   *    passou nos campos "prova" e "horas" é da PRIMEIRA fase e está
   *    velho — usá-lo aqui planejaria janeiro com o prazo de dezembro);
   *    (19.303.0) A MENOS que o chamador diga que as horas já são desta fase (o.horasFase): sem isso, a régua de horas e
   *    a meta da semana não faziam nada depois da objetiva — 5h ou 60h davam os mesmos "cabem 116 tópicos";
   *  · fase 1                     → o que o chamador passou, que é o que
   *    está nos campos da tela e pode estar sendo simulado. */
  const mandaAFase = o.fase !== undefined || fase.so2;
  const horas = Math.max(0, Number(
    mandaAFase && !(o.horasFase && o.horas !== undefined) ? fase.horas : (o.horas !== undefined ? o.horas : fase.horas)) || 0);
  /* (19.152.0) em minutos inteiros: com a reserva da discursiva descontada, horas vem fracionada (6,333…) */
  const porSemana = Math.round(horas * 60);
  const prazo = mandaAFase ? fase.prova
    : (o.prova !== undefined ? o.prova : fase.prova);
  const s = semanasAte(prazo, o.hoje);
  const semanas = s ? Math.max(0, s.semanas) : null;
  /* Aceita o formato antigo (true = estudado) para não perder o progresso de
   * quem já estava usando: migração silenciosa, feita na leitura. */
  const marcaDe = (k) => {
    const v = o.feitos && o.feitos[k];
    if (v === true) return { e: "feito", d: null };            /* formato v8.44 */
    if (v === "feito" || v === "revisado") return { e: v, d: null };  /* v8.55 */
    if (v && typeof v === "object" && v.e) return v;           /* com data */
    return null;
  };

  /* OS FATORES SÃO DADOS DE FORA. Quem chamar sem passar nada continua
   * com o comportamento de sempre; a tela passa o mapa do módulo de
   * dificuldade, e o teste passa um mapa na mão — o motor não sabe de
   * onde veio nem precisa saber. */
  /* sem fatores passados: a sua avaliação ("Como foi?") e, onde você não disse nada, o seu ACERTO no tópico (S2) */
  let fatorOrigem = {}, acertoTop = {};
  let fatores;
  if (o.fatores) fatores = o.fatores;
  else if (o.fatores === null) fatores = {};
  else {
    acertoTop = o.acertosTopico || (o.acertosTopico === null ? {} : edAcertosPorTopico(
      (typeof edDiario !== "undefined" && edDiario) || [],
      (typeof qsBanco !== "undefined" && qsBanco) || []));
    /* estudado = o tópico (ou algum ramo dele) tem marca de feito/revisado neste edital */
    const ok = (m) => !!m && (m.e === "feito" || m.e === "revisado");
    const estudado = (k) => ok(marcaDe(k)) || Object.keys(o.feitos || {}).some((x) => x.indexOf(k + "›#") === 0 && ok(marcaDe(x)));
    const comb = edCombinarFatores(typeof difMapaDetalhado === "function" ? difMapaDetalhado(o.hoje) : {}, acertoTop, undefined, estudado);
    fatores = comb.fatores;
    fatorOrigem = comb.origem;
  }
  /* o mesmo padrão para os acertos: a tela não precisa lembrar de passar,
   * e o teste consegue passar um mapa na mão */
  const acertos = o.acertos || (o.acertos === null ? {} : edAcertos(
    (typeof edDiario !== "undefined" && edDiario) || [],
    (typeof qsBanco !== "undefined" && qsBanco) || []));
  let todos = priorizar(r, fatores, { ramos: true });
  todos.forEach((i) => {
    const k = (i.disciplina + "›" + i.nome).toLowerCase();
    if (fatorOrigem[k]) i.fatorOrigem = fatorOrigem[k];
    if (acertoTop[k] && acertoTop[k].valido) i.acertoTopico = acertoTop[k];
  });
  /* NA SEGUNDA FASE, SÓ O QUE CAI NELA — e com o peso DELA.
   *
   * A discursiva não cobra o edital inteiro: cobra um recorte, e um
   * tópico que vale 2% da objetiva pode ser uma questão discursiva
   * inteira. Manter a lista e o peso da primeira fase produziria uma
   * agenda de janeiro cheia de assunto que não vai ser cobrado, na ordem
   * errada. */
  if (fase.so2) {
    todos = todos.filter((i) => i.fase2);
    /* o máximo tem de ser da MESMA régua que o numerador, senão a
     * prioridade de um tópico difícil passa de 100 */
    const ordemF2 = (i) => i.brutoF2 * (i.fator || 1);
    const maxF2 = todos.reduce((m, i) => Math.max(m, ordemF2(i)), 0) || 1;
    todos.forEach((i) => {
      i.bruto = i.brutoF2;
      /* a dificuldade acompanha o tópico para a segunda fase: é o mesmo
       * assunto e a mesma insegurança, com outro peso de prova */
      i.brutoOrdem = ordemF2(i);
      i.prioridade = Math.round((i.brutoOrdem / maxF2) * 100);
    });
    todos.sort((a, b) => b.brutoOrdem - a.brutoOrdem || a.linha - b.linha);
  }
  /* (19.56.0) A DISCURSIVA ENTRA NO PESO. Ela vale uma parte da nota final (40 de 130 pontos no ISS Caruaru = 31%) e cai
   * em algumas disciplinas. A fatia de cada disciplina passa a ser a da NOTA FINAL: a objetiva encolhe na proporção
   * (1 − s) e a parte da discursiva vai para as disciplinas em que ela cai, na proporção do peso delas. Cada item da
   * disciplina tem o bruto multiplicado pela mesma razão — a ordem DENTRO da disciplina não muda; entre disciplinas, sim.
   * Só na primeira fase (na segunda, o plano já é o da discursiva). */
  /* (19.61.0) A FATIA HÍBRIDA. Edital que dá o número de ALGUMAS disciplinas em pontos ("Português 20p, Lógica 5p")
   * e o total da objetiva (90 pontos, na linha da discursiva), mas não divide o resto ("Conhecimentos Específicos": só o
   * total do grupo). Antes, uma disciplina sem número bastava para tudo virar estimativa — e os números que o edital deu
   * eram jogados fora. Agora: as numeradas valem o número delas; o que sobra da objetiva (90 − 30 = 60) é dividido entre
   * as sem número pela mesma estimativa de sempre (peso da disciplina × pesos dos tópicos). Os pontos de cada uma viram o
   * peso 1-5 do plano na mesma régua (como no edital todo numerado) e a fatia mostrada é a desses pontos. */
  let hibrida = null;
  if (!fase.so2) {
    const ativasH = (r.disciplinas || []).filter((d) => !d.inativa);
    const comN = ativasH.filter((d) => d.abs > 0), semN = ativasH.filter((d) => !(d.abs > 0));
    const T = Number((cfg.discursiva && cfg.discursiva.objetiva) || cfg.objetiva || 0);
    const somaN = comN.reduce((a, d) => a + d.abs, 0);
    if (comN.length && semN.length && comN.every((d) => d.unidade === "p") && T > somaN) {
      const resto = T - somaN;
      const est = {};
      todos.forEach((i) => { if (semN.some((d) => d.nome === i.disciplina)) est[i.disciplina] = (est[i.disciplina] || 0) + i.bruto; });
      const somaE = Object.keys(est).reduce((a, k) => a + est[k], 0) || 1;
      const pts = {};
      comN.forEach((d) => { pts[d.nome] = d.abs; });
      semN.forEach((d) => { pts[d.nome] = resto * (est[d.nome] || 0) / somaE; });
      const maxP = Object.keys(pts).reduce((m, k) => Math.max(m, pts[k]), 0) || 1;
      const multH = {};
      ativasH.forEach((d) => {
        const pH = Math.max(1, Math.min(5, 1 + Math.round(4 * (pts[d.nome] / maxP))));
        multH[d.nome] = d.peso ? pH / d.peso : 1;
      });
      todos.forEach((i) => { const m = multH[i.disciplina] || 1; i.bruto *= m; i.brutoOrdem *= m; });
      const maxH = todos.reduce((m, i) => Math.max(m, i.brutoOrdem), 0) || 1;
      todos.forEach((i) => { i.prioridade = Math.round((i.brutoOrdem / maxH) * 100); });
      todos.sort((a, b) => b.brutoOrdem - a.brutoOrdem || a.linha - b.linha);
      const ptsR = {};
      Object.keys(pts).forEach((k) => { ptsR[k] = Math.round(pts[k] * 10) / 10; });
      hibrida = { total: T, numeradas: somaN, resto, pts: ptsR, estimadas: semN.map((d) => d.nome) };
    }
  }

  const disc = cfg.discursiva;
  let discInfo = null;
  /* (19.76.0) discursiva em DATA PRÓPRIA (fase 2): até a objetiva, o plano é o da objetiva — a escrita tem o plano dela
   * depois (os tópicos "!d"). Misturar o peso dela aqui puxaria horas de dezembro para o que só se cobra em janeiro. */
  if (!fase.so2 && !fase.temFase2 && disc && disc.pontos > 0 && (disc.disciplinas || []).length) {
    const porD = {};
    const ativas = (r.disciplinas || []).filter((d) => !d.inativa);
    const exataD = ativas.length && ativas.every((d) => d.abs > 0);
    if (exataD) ativas.forEach((d) => { porD[d.nome] = d.abs; });
    else if (hibrida) Object.keys(hibrida.pts).forEach((k) => { porD[k] = hibrida.pts[k]; });
    else todos.forEach((i) => { porD[i.disciplina] = (porD[i.disciplina] || 0) + i.bruto; });
    const tot = Object.keys(porD).reduce((a2, k) => a2 + porD[k], 0) || 1;
    const nomeDe = {};
    Object.keys(porD).forEach((k) => { nomeDe[k.toLowerCase()] = k; });
    const escolhidas = disc.disciplinas.map((n) => nomeDe[String(n).toLowerCase()]).filter(Boolean);
    const objPts = disc.objetiva || (exataD && ativas.every((d) => d.unidade === "p") ? tot : 0);
    if (escolhidas.length && objPts > 0) {
      const sD = disc.pontos / (objPts + disc.pontos);
      const fC = escolhidas.reduce((a2, k) => a2 + porD[k] / tot, 0) || 1;
      const mult = {}, antes = {}, depois = {}, depoisFino = {};
      Object.keys(porD).forEach((k) => {
        const f = porD[k] / tot;
        const f2 = f * (1 - sD) + (escolhidas.indexOf(k) >= 0 ? sD * f / fC : 0);
        mult[k] = f ? f2 / f : 1;
        antes[k] = Math.round(f * 100); depois[k] = Math.round(f2 * 100); depoisFino[k] = f2 * 100;
      });
      todos.forEach((i) => { const m = mult[i.disciplina] || 1; i.bruto *= m; i.brutoOrdem *= m; });
      const maxB = todos.reduce((m2, i) => Math.max(m2, i.brutoOrdem), 0) || 1;
      todos.forEach((i) => { i.prioridade = Math.round((i.brutoOrdem / maxB) * 100); });
      todos.sort((a2, b2) => b2.brutoOrdem - a2.brutoOrdem || a2.linha - b2.linha);
      discInfo = { s: Math.round(sD * 100), pontos: disc.pontos, objetiva: objPts, disciplinas: escolhidas, antes, depois, mult, depoisFino };
    }
  }
  /* PASSADA 1: identidade e ESTADO de cada item (o dos ramos sai dos ramos). */
  todos.forEach((i) => {
    i.topicoChave = (i.disciplina + "›" + i.nome).toLowerCase();
    i.chave = i.topicoChave;
    i.titulo = i.nome;
    if (i.ramos && i.ramos.length) {
      /* tópico com ramos: o estado sai dos ramos (o tópico só está feito com todos feitos) */
      edEstadoDosRamos(i, marcaDe);
      return;
    }
    /* dois estados, não um: estudar e revisar são coisas diferentes, e a
     * segunda é a que fixa. "revisado" implica "estudado". */
    const m = marcaDe(i.chave);
    i.estado = m && m.e;
    i.quando = m && m.d;
    i.dias = m && m.d ? Math.floor((Date.now() - new Date(m.d + "T00:00:00")) / 86400000) : null;
    i.feito = i.estado === "feito" || i.estado === "revisado";
    i.revisado = i.estado === "revisado";
    i.dominio = (m && m.e === "feito" && m.dom) || null;
    i.marcaTopico = m || null;
    i.nRev = edNRevDaMarca(m);
    i.venceu = i.feito && edRevisaoVenceu(i.estado, i.dias, i.nRev, edNivelDoFator(i.fator));
  });
  /* A POSIÇÃO PELO QUE AINDA FALTA. Tópico com ramos e pendência vale, na fila de ESTUDO, o que falta dele
   * (bruto × parte pendente × dificuldade): um assunto de peso alto com um ramo pendente já não passa à frente de um
   * assunto médio intocado, e um assunto pesado com tudo pendente segue no topo. Revisão e tópico sem ramos não
   * mudam. Só re-normaliza a prioridade (0-100) quando algum item foi ajustado. */
  let ajustou = false;
  todos.forEach((i) => {
    i.restante = edRestante(i);
    i.prioridadeBase = i.prioridade;
    if (i.ramos && i.ramos.length && !i.feito && i.restante < 1) { i.brutoOrdem *= i.restante; ajustou = true; }
  });
  if (ajustou) {
    const maxO = todos.reduce((m, i) => Math.max(m, i.brutoOrdem), 0) || 1;
    todos.forEach((i) => { i.prioridade = Math.round((i.brutoOrdem / maxO) * 100); });
    todos.sort((a, b) => b.brutoOrdem - a.brutoOrdem || a.linha - b.linha);
  }
  /* (19.270.0) A ORDEM DOS RAMOS precisa de três dados de fora: a reta final (dias até a prova), o acerto por ramo (as
   * questões do tópico) e o ramo em que a pessoa parou (a ficha). Quem chama pode passar à mão (o teste); a tela não. */
  const diasProvaR = s ? s.dias : null;
  const retaR = o.retaRamos !== undefined ? !!o.retaRamos : (diasProvaR != null && diasProvaR >= 0 && diasProvaR <= ED_RETA_DIAS);
  const normQ = (k) => String(typeof qsChaveNormal === "function" ? qsChaveNormal(k) : k || "").toLowerCase();
  let bancoPorChave = null;
  const bancoDe = (ch) => {
    if (o.acertosRamos === null) return [];
    if (!bancoPorChave) {
      bancoPorChave = new Map();
      ((typeof qsBanco !== "undefined" && qsBanco) || []).forEach((q) => {
        if (!q || !q.chave || !(q.tentativas || []).length) return;
        const k = normQ(q.chave);
        if (!bancoPorChave.has(k)) bancoPorChave.set(k, []);
        bancoPorChave.get(k).push(q);
      });
    }
    return bancoPorChave.get(normQ(ch)) || [];
  };
  const chMat = (i) => { try { return typeof matChaveViva === "function" ? matChaveViva(i.disciplina, i.nome) : (typeof matChave === "function" ? matChave(i.disciplina, i.nome) : (i.disciplina + "›" + i.nome).toLowerCase()); } catch (e) { return (i.disciplina + "›" + i.nome).toLowerCase(); } };
  const ramosOpcDe = (i) => {
    const ch = chMat(i);
    let fracos = [];
    const ac = o.acertosRamos && o.acertosRamos[ch] ? o.acertosRamos[ch]
      : (typeof ramAcertosDoTopico === "function" && o.acertosRamos !== null ? (() => { const bq = bancoDe(ch); return bq.length ? ramAcertosDoTopico(ch, i.ramos, bq) : {}; })() : {});
    try { fracos = Object.keys(ac || {}).filter((id) => typeof ramAcertoFraco === "function" && ramAcertoFraco(ac[id])); } catch (e) { fracos = []; }
    let parou = "";
    try {
      parou = o.ramoParou ? (o.ramoParou[ch] || "") : (typeof matFichaRamoLembrado === "function" ? (matFichaRamoLembrado(ch) || "") : "");
    } catch (e) { parou = ""; }
    return { parou, fracos, reta: retaR };
  };
  /* PASSADA 2: faixa e tempo (o tempo dos ramos depende da faixa). */
  todos.forEach((i) => {
    const f = faixaDe(i.prioridade);
    i.faixa = f.id;
    i.minutos = f.minutos;
    /* o TEMPO dos ramos vem da faixa do tópico INTEIRO (a de antes de descontar o que já foi estudado): o tempo de
     * um ramo não encolhe porque outros ficaram prontos; só a posição na fila muda */
    if (i.ramos && i.ramos.length) {
      try { i.ramosOpc = ramosOpcDe(i); } catch (e) { i.ramosOpc = { reta: retaR }; }
      edTempoDosRamos(i, faixaDe(i.prioridadeBase).minutos, i.ramosOpc);
    }
  });

  /* Fatia de cada disciplina na prova: entra no motivo porque é o argumento
   * mais forte a favor de estudar aquilo agora. */
  const fatia = {};
  /* (19.103.0) a MESMA fatia sem arredondar: é o "vale X% da prova" das telas (Horas por assunto, Domínio, Cobertura) */
  const fatiaFina = {};
  /* FATIA EXATA quando o edital trouxe os números.
   * Somar "peso da disciplina × peso do tópico" estima a importância;
   * quando o edital diz "Português 10 questões, Financeiro 20", a razão
   * é 2:1 e ponto final — e a estimativa só pode errar. Basta UMA
   * disciplina sem número para a conta exata deixar de valer para todas,
   * porque a soma teria escalas misturadas. */
  /* (19.304.0) na 2ª fase, só as disciplinas que caem NELA: a fatia dividia por todas as da objetiva que já passou, e a
   * disciplina que vale um terço da discursiva aparecia com 13% */
  const naFase = fase.so2 ? new Set(todos.map((i) => i.disciplina)) : null;
  const discsAtivas = (r.disciplinas || []).filter((d) => !d.inativa && (!naFase || naFase.has(d.nome)));
  const comAbs = discsAtivas.filter((d) => d.abs > 0);
  const exata = comAbs.length > 0
    && comAbs.length === discsAtivas.length;
  if (exata) {
    const somaAbs = comAbs.reduce((a, d) => a + d.abs, 0) || 1;
    comAbs.forEach((d) => {
      fatiaFina[d.nome] = (d.abs / somaAbs) * 100;
      fatia[d.nome] = Math.round(fatiaFina[d.nome]);
    });
    /* com a discursiva, a fatia é a da nota final (a conta foi feita acima) */
    if (discInfo) Object.keys(discInfo.depois).forEach((k) => { fatia[k] = discInfo.depois[k]; fatiaFina[k] = discInfo.depoisFino[k]; });
  } else if (hibrida) {
    /* (19.61.0) a fatia dos pontos (os do edital e os estimados no que sobra da objetiva) */
    Object.keys(hibrida.pts).forEach((k) => { fatiaFina[k] = (hibrida.pts[k] / hibrida.total) * 100; fatia[k] = Math.round(fatiaFina[k]); });
    if (discInfo) Object.keys(discInfo.depois).forEach((k) => { fatia[k] = discInfo.depois[k]; fatiaFina[k] = discInfo.depoisFino[k]; });
  } else {
    const totalBruto = todos.reduce((a, i) => a + i.bruto, 0) || 1;
    todos.forEach((i) => { fatia[i.disciplina] = (fatia[i.disciplina] || 0) + i.bruto; });
    Object.keys(fatia).forEach((k) => {
      fatiaFina[k] = (fatia[k] / totalBruto) * 100;
      fatia[k] = Math.round(fatiaFina[k]);
    });
  }

  /* A fila tem duas fontes: o que nunca foi estudado e o que já passou do
   * prazo de revisão. Revisão vencida entra ANTES de assunto novo de peso
   * igual — reaprender custa mais caro do que manter. */
  const pendentes = todos.filter((i) => !i.feito);
  /* revisão espaçada: volta à fila o que chegou ao degrau de revisão dele (feito OU já revisado) */
  const revVencidas = todos.filter((i) => i.feito && i.venceu);
  revVencidas.forEach((i) => { i.ehRevisao = true; i.minutos = Math.round(i.minutos / 2); if (i.ramos) i.minutosSessao = i.minutos; });
  /* ---- INTERCALAR DISCIPLINAS ----
   * Ordenar só por peso agrupa a semana por disciplina: sete horas seguidas
   * de Direito Administrativo, depois oito de Financeiro. Ninguém estuda
   * assim, e quem tenta esquece o primeiro bloco antes de chegar ao fim.
   *
   * O rodízio pega, a cada rodada, o tópico mais pesado de cada disciplina
   * que ainda tem fila — a ordem por peso continua valendo DENTRO de cada
   * disciplina e entre as rodadas, mas a semana sai misturada. */
  /* a fila ordena pelo brutoOrdem — o peso da prova JÁ multiplicado pela
   * sua dificuldade. É o único lugar onde o seu julgamento manda. */
  /* (v19.28.0) o que você COMEÇOU e não terminou vem primeiro na disciplina — ver edAndamentoPorTopico */
  const anda = o.andamento !== undefined ? (o.andamento || {})
    : edAndamentoPorTopico(typeof qhLerGravado === "function" ? qhLerGravado() : (typeof qhTodos === "function" ? qhTodos() : []), typeof rlsLerTudo === "function" ? rlsLerTudo() : {}, o.hoje,
      (typeof edDiario !== "undefined" && edDiario) || []);
  pendentes.forEach((i) => { const a = anda[i.topicoChave]; if (a) i.andamento = a; });
  /* só a revisão com data (que de fato venceu) fura a vez; a marca antiga, sem data, segue pelo peso, como sempre */
  const revDatada = (i) => (i.ehRevisao && i.dias !== null && i.dias !== undefined ? 1 : 0);
  /* (19.47.0) a revisão vencida vem primeiro DENTRO da disciplina dela (reaprender custa mais que manter), e não à
   * frente da agenda inteira: lá ela furava o rodízio, e quem só estudou uma disciplina via só revisões dela no topo */
  const bruta = revVencidas.concat(pendentes)
    .sort((a, b) => ((b.andamento ? 1 : 0) - (a.andamento ? 1 : 0)) || (revDatada(b) - revDatada(a)) || (b.brutoOrdem - a.brutoOrdem) || (a.ehRevisao ? -1 : 1));
  const porDisc = new Map();
  bruta.forEach((i) => {
    if (!porDisc.has(i.disciplina)) porDisc.set(i.disciplina, []);
    porDisc.get(i.disciplina).push(i);
  });
  /* (19.48.0) O MODO DE ESTUDO (avançar · equilibrado · consolidar), por disciplina — ver edAplicarModo. Só quando o
   * chamador passa o.modos (a agenda passa o que a pessoa escolheu); sem ele, a ordem é a de sempre. */
  const modoDe = o.modos ? edModoResolver(o.modos, s ? s.dias : null) : null;
  /* (19.304.0) CONSOLIDAR O QUÊ? Perto da prova, com menos de 20% do peso estudado, não há o que revisar: a ordem continua a
   * de consolidar (o que pesa mais primeiro, em sessão curta), mas o nome e a explicação são os de uma primeira passada. */
  const semBase = !!s && s.dias >= 0 && edModoAuto(s.dias) === "consolidar" && somarPeso(todos).pctFeito < ED_BASE_MIN;
  if (semBase) todos.forEach((i) => { i.modoSemBase = !modoDe || modoDe(i.disciplina).auto; });
  if (modoDe) porDisc.forEach((lista, d) => porDisc.set(d, edAplicarModo(lista, modoDe(d))));
  /* disciplinas entram no rodízio na ordem da sua fatia da prova */
  let ordemDisc = [...porDisc.keys()].sort((a, b) => (fatia[b] || 0) - (fatia[a] || 0));
  /* (19.47.0) O RODÍZIO COM MEMÓRIA. O plano é refeito do zero a cada registro, e a 1ª rodada sempre abria pela
   * disciplina de maior fatia: terminado um assunto de Tributário (42% da prova), o topo da agenda era outro de
   * Tributário — com 2.507 min nela e zero em todas as outras. Agora, com estudo registrado nos últimos 14 dias, a
   * rodada abre pela disciplina mais ATRASADA (fatia da prova − fatia do seu tempo), e a disciplina da sessão de HOJE
   * não abre a rodada seguinte. Dentro de cada disciplina nada muda: o mais pesado primeiro. */
  const recente = o.tempoRecente !== undefined ? o.tempoRecente
    : edTempoRecente((typeof edDiario !== "undefined" && edDiario) || [], Object.keys(fatia), o.hoje);
  const equilibrio = edEquilibrio(fatia, recente);
  if (recente && recente.total >= ED_RECENTE_MIN && ordemDisc.length > 1) {
    const desv = {};
    equilibrio.forEach((x) => { desv[x.disciplina] = x.desvio; });
    ordemDisc.sort((a, b) => (desv[a] || 0) - (desv[b] || 0) || (fatia[b] || 0) - (fatia[a] || 0));
    if (recente.hoje && ordemDisc[0] === recente.hoje) ordemDisc = [ordemDisc[1], ordemDisc[0]].concat(ordemDisc.slice(2));
    ordemDisc.forEach((d, k) => { (porDisc.get(d) || []).forEach((it) => { it.equilibrio = equilibrio.find((x) => x.disciplina === d) || null; it.posDisc = k; }); });
  }
  /* ---- TRAVA ANTI-ELIMINAÇÃO, COM TETO ----
   *
   * Uma disciplina de bloco com corte, cuja cobertura ou cujo acerto
   * está abaixo da margem, ganha DUAS vagas por rodada em vez de uma.
   *
   * DUAS, E NÃO A FILA INTEIRA. A regra óbvia seria "fura a fila até
   * sair do risco", e ela é uma armadilha: acerto sobe devagar, a
   * disciplina monopolizaria o rodízio por semanas, você não estudaria
   * o resto — e como o resto também tem corte, o remédio criaria a
   * doença no bloco vizinho. É o mesmo defeito de concentração que a
   * agenda tinha por acidente, agora por regra explícita.
   *
   * O teto também se auto-limita: se TODAS as disciplinas estiverem em
   * risco, todas ganham duas vagas e a proporção volta a ser a de
   * antes — que é o comportamento certo, porque nesse caso não há
   * ninguém a quem tirar tempo. */
  /* UMA CONTA SÓ, lida pelos dois lados. A trava e a liberação são
   * decisões opostas sobre a MESMA medida; calcular os blocos duas
   * vezes seria abrir a porta para elas divergirem — que é o defeito
   * que mais voltou neste aplicativo. */
  /* (19.304.0) o mínimo dos blocos é da objetiva: feita ela, não há mais corte de bloco a evitar (o da discursiva é outro,
   * edRiscoDiscursiva). A agenda "reforçava" tudo por um risco que já não existia. */
  const blocos = fase.so2 ? [] : edCumprimentoBlocos(r, todos, acertos);
  const emRisco = {};
  edDiscEmRisco(blocos).forEach((x) => { emRisco[x.disciplina] = x; });

  /* ---- QUEM JÁ PODE CEDER TEMPO ----
   *
   * Um degrau de faixa, e só na DURAÇÃO. Não mexe em brutoOrdem, nem na
   * prioridade, nem na ordem da fila: a disciplina continua entrando na
   * mesma posição do rodízio, com blocos mais curtos. Mexer na ordem
   * seria uma segunda mudança escondida dentro de uma.
   *
   * E NUNCA MEXE EM "bruto" — é dele que saem a cobertura e o
   * cumprimento dos mínimos. Um fator que entrasse ali faria a trava
   * ler uma cobertura que não existe e se desligar sozinha, sem sinal
   * nenhum na tela. */
  const cedem = {};
  edDiscComFolga(blocos, todos, emRisco)
    .forEach((x) => { cedem[x.disciplina] = x; });
  if (Object.keys(cedem).length) {
    todos.forEach((i) => {
      const c = cedem[i.disciplina];
      if (!c || i.feito) return;
      const k = ED_FAIXAS.findIndex((f) => f.id === i.faixa);
      if (k < 0 || k >= ED_FAIXAS.length - 1) return;   /* já é a menor */
      const nova = ED_FAIXAS[k + 1];
      i.faixaAntes = i.faixa;
      i.faixa = nova.id;
      i.minutos = nova.minutos;
      /* o item diz que cedeu, e por quê: tempo que encolhe sem
       * explicação é a mesma reclamação que deu origem à trava */
      i.cedeu = { cobertura: c.cobertura, alvo: c.alvo, revisao: c.revisao };
    });
  }

  const fila = [];
  let restam = true;
  let rodada = 0;
  while (restam) {
    restam = false;
    rodada++;
    ordemDisc.forEach((d) => {
      const vagas = emRisco[d] ? 2 : 1;
      for (let v = 0; v < vagas; v++) {
      const lista = porDisc.get(d);
      if (lista && lista.length) {
        const it = lista.shift();
        /* o item diz que veio pela trava, e por quê: ordem que muda
         * sozinha sem explicação é ordem em que ninguém confia */
        if (emRisco[d]) {
          it.trava = emRisco[d].motivo;
          it.travaBloco = emRisco[d].bloco;
        }
        /* MARCAS DO PERCURSO, para o raio-X do plano poder explicar a
         * posição de um item sem refazer a conta por fora — refazer por
         * fora produz uma segunda implementação da mesma regra, e as
         * duas divergem no primeiro ajuste. Nada aqui entra no cálculo. */
        it.rodada = rodada;
        /* "ordemFila", nao "ordem": a agenda do topo ja usa "ordem" para o
         * seu proprio criterio (bruto x urgencia) e a sobrescreve ao juntar
         * os editais. Dois campos com o mesmo nome e significados
         * diferentes e como o raio-X passaria a mostrar o numero errado
         * sem nenhum sinal de que mudou. */
        it.ordemFila = fila.length + 1;
        fila.push(it);
        restam = true;
      }
      }
    });
  }
  todos.forEach((i) => {
    /* a fatia da disciplina no próprio item: ela já ia dentro de "porque",
     * mas lá é uma mensagem de tela — quem precisa do NÚMERO tinha de
     * abrir o motivo e torcer para o tipo certo ter caído */
    i.fatiaDisc = fatia[i.disciplina] != null ? fatia[i.disciplina] : null;
    i.porque = motivarItem(i, fatia[i.disciplina]);
  });
  const dentro = [], fora = [];
  let semana = 1, usoSemana = 0, usado = 0;

  /* PROVA JÁ REALIZADA — o plano precisa dizer isso, não fingir.
   *
   * Com a data no passado, semanasAte devolve semanas = 0. E a guarda
   * abaixo era "semanas > 0 && semana > semanas": com zero, ela NUNCA
   * disparava, então nenhum tópico ia para o "não cabe" e todos os 232
   * recebiam "semana 1". Ao mesmo tempo o orçamento virava zero e o
   * "horas necessárias" virava null e sumia da tela.
   *
   * O resultado era a pior combinação possível: um plano afirmando que
   * o edital inteiro cabe nesta semana, com orçamento de zero horas — e
   * sem o número que denunciaria a contradição. Quem abrisse o TCE-PE
   * no dia 31 de agosto veria exatamente isso.
   *
   * Agora zero semanas significa o que significa: não há mais janela.
   * Tudo vai para o "fora", que é a lista que o app já sabe mostrar
   * nomeada, nunca escondida. */
  const vencida = semanas === 0 && (s ? s.dias < 0 : false);

  /* (v18.92.0) TÓPICO COM RAMOS NÃO PULA A SEMANA INTEIRO. Antes, um tópico que não coubesse no que sobrava da semana ia
   * todo para a seguinte — e incluir 12 ramos (260 min) num tópico o tirava da agenda desta semana, como se tivesse
   * sumido. Ramo é a unidade de estudo: o tópico entra na semana com os ramos que cabem (na ordem da sessão) e o resto
   * do tempo dele ocupa a(s) semana(s) seguinte(s). Tópico sem ramos continua como sempre. */
  const parteDaSemana = edParteDaSemana;
  fila.forEach((i) => {
    delete i.minutosSemana; delete i.ramosSemana;
    if (!porSemana || semanas === null) {          /* sem data ou sem horas:
      não dá para montar cronograma, mas a ordem continua valendo */
      i.semana = null; dentro.push(i); usado += i.minutos; return;
    }
    if (vencida) { i.semana = null; fora.push(i); return; }
    if (usoSemana + i.minutos > porSemana) {
      const parte = (semanas > 0 && semana > semanas) ? null : parteDaSemana(i, porSemana - usoSemana);
      if (parte) {
        i.semana = semana; i.minutosSemana = parte.minutos; i.ramosSemana = parte.ids;
        usado += i.minutos;
        dentro.push(i);
        /* o resto do tópico ocupa as semanas seguintes */
        let resta = i.minutos - parte.minutos;
        semana++; usoSemana = 0;
        while (resta > porSemana) { semana++; resta -= porSemana; }
        usoSemana = resta;
        return;
      }
      semana++; usoSemana = 0;
    }
    if (semanas > 0 && semana > semanas) { i.semana = null; fora.push(i); return; }
    i.semana = semana; usoSemana += i.minutos; usado += i.minutos;
    dentro.push(i);
  });

  return {
    itens: todos,          /* tudo, na ordem, com faixa e minutos */
    fila: dentro,          /* o que cabe até a prova */
    fora,                  /* o que não cabe — nomeado, nunca escondido */
    /* dito em voz alta, para a tela não ter de deduzir de "semanas === 0"
     * (que também é o valor de uma prova daqui a três dias) */
    vencida,
    /* o dia em que a conta foi feita, quando quem chamou disse qual ("AAAA-MM-DD") */
    hoje: /^\d{4}-\d{2}-\d{2}$/.test(String(o.hoje || "")) ? o.hoje : "",
    diasDesde: vencida && s ? Math.abs(s.dias) : null,
    /* CUMPRIMENTO DOS MÍNIMOS — a pergunta "posso ser eliminado?", que é
     * diferente de "quanto da prova eu cobri?" */
    /* A MESMA conta de lá de cima, e não uma terceira chamada: a
     * liberação e a trava já leram estes blocos, e a tela tem de ver
     * exatamente o que elas viram. */
    blocos,
    /* (19.47.0) fatia da prova × fatia do seu tempo nos últimos 14 dias, por disciplina (a mais atrasada primeiro) */
    equilibrio, recente,
    /* (19.56.0) a discursiva no peso: {s (% da nota final), pontos, objetiva, disciplinas, antes, depois} */
    discursiva: discInfo, discursivaCfg: cfg.discursiva || null,
    /* (19.48.0) o modo de estudo de cada disciplina ({modo, auto, sugerido}) e o que a data sugere */
    modos: modoDe ? [...porDisc.keys()].reduce((acc, d) => { acc[d] = modoDe(d); return acc; }, {}) : null,
    modoSugerido: edModoAuto(s ? s.dias : null), semBase,
    /* a fatia da prova é EXATA quando o edital trouxe os números */
    fatiaExata: exata,
    /* (19.304.0) na 2ª fase, os números são os da objetiva repartidos entre as disciplinas que caem: é uma suposição */
    fatiaSuposta: !!fase.so2,
    /* (19.61.0) { total, numeradas, resto, pts, estimadas } quando parte vem do edital e parte é estimada no que sobra */
    fatiaHibrida: hibrida,
    /* qual fase este plano representa, e o que existe do outro lado */
    fase,
    prazo,
    /* quantos tópicos voltam na segunda fase — o número que responde
     * "vale a pena marcar mais?" e alimenta o aviso de excesso */
    fase2N: todos.filter((i) => i.fase2).length,
    semanas, porSemana, usado,
    orcamento: semanas === null ? null : semanas * porSemana,
    fatia, fatiaFina,
    feitos: todos.filter((i) => i.feito).length,
    revisados: todos.filter((i) => i.revisado).length,
    total: todos.length,
    /* ---- a medida que faltava ----
     * Contar tópicos trata Direito Constitucional e Noções de Direito Penal
     * como iguais. O que decide a prova é PESO: quanto da importância do
     * edital já foi coberta. 18% dos tópicos pode ser 30% da prova, ou 8% —
     * e quem só olha a contagem não tem como saber em qual dos dois está. */
    peso: somarPeso(todos),
    /* quantas horas por semana cobririam TUDO: é a resposta à pergunta
     * "então quanto eu precisaria estudar?" */
    horasNecessarias: semanas ? Math.ceil(
      (fila.reduce((a, i) => a + i.minutos, 0) / semanas) / 60) : null,
  };
}

/* Soma dos pesos brutos (peso da disciplina × peso do tópico) em cada
 * estado. É a régua honesta do progresso: cobrir metade dos tópicos de peso
 * máximo vale mais do que cobrir todos os de peso mínimo. */
function somarPeso(itens) {
  const soma = (f) => itens.filter(f).reduce((a, i) => a + i.bruto, 0);
  const total = soma(() => true) || 1;
  /* com crédito parcial: um tópico com 3 de 9 ramos estudados conta a parte que vale, não zero */
  const feito = itens.reduce((a, i) => a + i.bruto * edCredito(i), 0);
  const revisado = itens.reduce((a, i) => a + i.bruto * edCreditoRev(i), 0);
  return {
    total, feito, revisado,
    pctFeito: Math.round((feito / total) * 100),
    pctRevisado: Math.round((revisado / total) * 100),
  };
}

/* =====================================================================
 * CUMPRIMENTO DOS MÍNIMOS POR BLOCO
 *
 * O que este cálculo responde é diferente do resto do app. Em todo lugar
 * a pergunta é "quanto da prova eu já cobri?" — aqui é "existe algum
 * bloco em que eu posso ser ELIMINADO mesmo indo bem no total?".
 *
 * UMA HONESTIDADE NECESSÁRIA: o mínimo do edital é de ACERTOS, e o app
 * não sabe quanto você vai acertar — sabe quanto você COBRIU. São coisas
 * diferentes, e prometer a primeira medindo a segunda seria mentira.
 *
 * Então a régua aqui é explícita: cobertura abaixo do mínimo é risco
 * DIRETO (não dá para acertar 50% de um bloco que você não estudou), e
 * cobertura acima do mínimo é apenas a condição necessária — não a
 * suficiente. A tela diz isso com todas as letras.
 *
 * A folga existe pelo mesmo motivo: cobrir exatamente 50% para um mínimo
 * de 50% não é ficar em cima da linha, é ficar abaixo dela na prática,
 * porque ninguém acerta tudo o que estudou.
 * ================================================================== */
const ED_FOLGA_MINIMO = 1.25;   /* cobrir 25% acima do corte é o "seguro" */

/* Margem de segurança do ACERTO, em pontos percentuais acima do mínimo.
 * Diferente da folga da cobertura porque a pergunta é outra: ali é
 * "cobri o suficiente para poder acertar"; aqui é "estou acertando com
 * distância bastante do corte para uma prova ruim não me eliminar". */
const ED_MARGEM_ACERTO = 10;

/* ------------------------------------------------------------------
 * QUANTO VOCÊ ACERTA, POR DISCIPLINA
 *
 * Uma função só, porque duas contando a mesma coisa com regras
 * diferentes é o defeito que mais voltou neste app. O painel de blocos,
 * o raio-X e a trava anti-eliminação leem daqui.
 *
 * O QUE ENTRA: questões respondidas no app (tentativa a tentativa) e
 * registros de estudo COM CONTAGEM ("17 de 20"). O que não entra é o
 * percentual anotado de cabeça ("uns 85%"): ele não diz de quantas
 * questões fala, então não tem peso para entrar numa média — e uma
 * média em que uma parcela não tem peso não é uma média, é um chute
 * com aparência de conta. Ele volta à parte, com o nome dele.
 * ------------------------------------------------------------------ */
function edAcertos(diario, banco) {
  const por = {};
  const pega = (d) => {
    if (!por[d]) {
      por[d] = { disciplina: d, feitas: 0, certas: 0, pct: null,
                 anotados: [], pctAnotado: null, amostra: 0 };
    }
    return por[d];
  };
  (diario || []).forEach((x) => {
    /* q.app: a contagem veio de uma sessão de questões FEITA NO APP — as mesmas questões já estão nas tentativas do banco */
    if (!x || !x.disc || x.a === "pendente" || !x.q || x.q.app) return;
    const L = pega(x.disc);
    if (x.q.feitas) { L.feitas += x.q.feitas; L.certas += x.q.certas || 0; }
    else if (x.q.pct != null) L.anotados.push(x.q.pct);
  });
  (banco || []).forEach((q) => {
    if (!q || !q.disciplina) return;
    const L = pega(q.disciplina);
    (q.tentativas || []).forEach((tt) => {
      L.feitas++;
      L.certas += (typeof qsValorAcerto === "function" ? qsValorAcerto(tt) : (tt && tt.acertou ? 1 : 0));       /* (v18.80.0) chute = 1/4 */
    });
  });
  Object.keys(por).forEach((k) => {
    const L = por[k];
    L.pct = L.feitas ? Math.round((L.certas / L.feitas) * 100) : null;
    L.pctAnotado = L.anotados.length
      ? Math.round(L.anotados.reduce((a, b) => a + b, 0) / L.anotados.length)
      : null;
    L.amostra = L.feitas;
    delete L.anotados;
  });
  return por;
}

/* ------------------------------------------------------------------
 * QUANTO VOCÊ ACERTA, POR TÓPICO — e o que isso diz ao plano (S2)
 *
 * O acerto RECENTE do tópico (as últimas ~40 questões: tentativas no app e registros com contagem; o mais novo primeiro)
 * vira um sinal com o mesmo efeito do "Como foi?": com 10 questões ou mais, abaixo de 60% = difícil (sobe na fila), de
 * 85% para cima = fácil (desce). Menos de 10 questões não decide nada — uma tarde ruim não reorganiza a semana. O
 * registro feito no fim de uma sessão do app (q.app) não conta de novo: as questões já estão nas tentativas.
 * ------------------------------------------------------------------ */
const ED_AC_TOP = { min: 10, janela: 40, dificil: 60, facil: 85 };
function edAcertosPorTopico(diario, banco, opc) {
  const o = Object.assign({}, ED_AC_TOP, opc || {});
  const ev = {};
  const add = (ch, d, f, c) => { if (!ch || !(f > 0)) return; (ev[ch] = ev[ch] || []).push({ d: String(d || ""), f, c: Math.max(0, Math.min(c, f)) }); };
  (diario || []).forEach((x) => {
    if (!x || !x.c || x.a === "pendente" || !x.q || x.q.app || !x.q.feitas) return;
    add(String(x.c).toLowerCase(), x.d, Number(x.q.feitas) || 0, Number(x.q.certas) || 0);
  });
  (banco || []).forEach((q) => {
    if (!q || !q.chave) return;
    (q.tentativas || []).forEach((tt) => { if (tt && typeof tt.acertou === "boolean") add(String(q.chave).toLowerCase(), tt.q, 1, (typeof qsValorAcerto === "function" ? qsValorAcerto(tt) : (tt && tt.acertou ? 1 : 0))); });
  });
  const out = {};
  Object.keys(ev).forEach((ch) => {
    const lista = ev[ch].sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
    let feitas = 0, certas = 0;
    for (const e of lista) { if (feitas >= o.janela) break; feitas += e.f; certas += e.c; }
    const pct = feitas ? Math.round((certas / feitas) * 100) : null;
    const valido = feitas >= o.min;
    out[ch] = { feitas, certas, pct, valido, nivel: !valido ? "" : pct < o.dificil ? "alta" : pct >= o.facil ? "baixa" : "media" };
  });
  return out;
}
/* QUEM DECIDE O FATOR DE CADA TÓPICO: a sua declaração ("Como foi?", valendo) > o acerto medido (10+ questões) > o palpite
 * antigo "deduzido da sessão". Devolve o mapa de fatores que o plano usa e, ao lado, de onde veio cada um.
 *
 * (v18.38.0) ACERTO ALTO NÃO TIRA DA FILA O QUE AINDA NÃO FOI ESTUDADO. O relato: "Obrigação tributária" era o próximo da
 * agenda, a pessoa estava no meio das questões do tópico (sem registrar estudo nenhum) e, ao passar de 10 respostas com
 * 100%, o tópico caiu da 1ª posição para a semana 4 — sem aviso. Acertar as primeiras questões não é "já domino": só
 * desce quem já foi estudado (`estudado(chave)`). O acerto BAIXO continua subindo qualquer tópico, e o retido fica
 * registrado em `retidos` para a tela dizer por que ele não desceu. */
function edCombinarFatores(detalhado, acertos, niveis, estudado) {
  const nv = niveis || (typeof DIF_NIVEIS !== "undefined" ? DIF_NIVEIS : []);
  const fatorDe = (n) => (nv.find((x) => x.id === n) || { fator: 1 }).fator;
  const fatores = {}, origem = {};
  Object.keys(detalhado || {}).forEach((k) => {
    const d = detalhado[k];
    if (d && d.origem !== "sessao") { fatores[k] = d.fator; origem[k] = "declarada"; }
  });
  const retidos = {};
  Object.keys(acertos || {}).forEach((k) => {
    const a = acertos[k];
    if (k in origem || !a || !a.valido) return;
    if (a.nivel === "baixa" && typeof estudado === "function" && !estudado(k)) { retidos[k] = true; return; }
    fatores[k] = fatorDe(a.nivel); origem[k] = "acerto";
  });
  Object.keys(detalhado || {}).forEach((k) => {
    if (!(k in origem)) { fatores[k] = detalhado[k].fator; origem[k] = "sessao"; }
  });
  /* retido e sem outro sinal: a origem diz por que o acerto não mexeu (o selo da agenda explica) */
  Object.keys(retidos).forEach((k) => { if (!(k in origem)) origem[k] = "acerto_retido"; });
  return { fatores, origem, retidos };
}

/* AMOSTRA MÍNIMA PARA CHAMAR ALGUÉM DE RISCO.
 * Errar 3 de 5 dá 40% e não diz nada sobre a disciplina — reorganizar a
 * semana por causa disso seria deixar a agenda balançar ao sabor de uma
 * tarde. Abaixo deste número o acerto é exibido e não decide. */
const ED_AMOSTRA_MINIMA = 20;

function edCumprimentoBlocos(r, itens, acertos) {
  const blocos = (r && r.blocos) || [];
  if (!blocos.length) return [];
  const porDisc = {};
  (r.disciplinas || []).forEach((d) => { porDisc[d.nome] = d; });

  return blocos.map((b) => {
    const nomes = b.disciplinas || [];
    const meus = (itens || []).filter((i) => nomes.indexOf(i.disciplina) >= 0);
    const total = meus.reduce((a, i) => a + i.bruto, 0);
    const feito = meus.reduce((a, i) => a + i.bruto * edCredito(i), 0);
    const pct = total ? Math.round((feito / total) * 100) : 0;

    /* o peso do bloco na prova inteira: um bloco com corte que vale 15%
     * da prova é um risco diferente de um que vale 60% */
    const totalGeral = (itens || []).reduce((a, i) => a + i.bruto, 0) || 1;
    const fatia = Math.round((total / totalGeral) * 100);

    /* o mínimo em PERCENTUAL do bloco, seja como veio escrito */
    let minPct = null;
    if (b.minimo) {
      if (b.minimo.tipo === "pct") minPct = b.minimo.valor;
      else {
        /* absoluto: precisa do número de questões do bloco para virar
         * percentual. Sem os números do edital, não dá — e inventar uma
         * conversão seria pior que dizer que não sabe. */
        const q = nomes.reduce((a, x) => {
          const d = porDisc[x];
          return a + (d && d.abs && !d.inativa ? d.abs : 0);
        }, 0);
        minPct = q ? Math.round((b.minimo.valor / q) * 100) : null;
      }
    }

    const abaixo = minPct !== null && pct < minPct;
    const apertado = minPct !== null && !abaixo
      && pct < Math.min(100, minPct * ED_FOLGA_MINIMO);

    /* ---- AS DISCIPLINAS DO BLOCO, uma linha cada ----
     *
     * O bloco em risco dizia "há risco" e não dizia DE QUÊ. Com 4
     * disciplinas dentro, saber que o bloco está a 54% não diz onde
     * estudar — e a pessoa volta a olhar só o peso, que é o hábito que
     * o painel existe para corrigir.
     *
     * DOIS NÚMEROS QUE NÃO SE MISTURAM. "cobertura" é quanto do peso
     * daquela disciplina você já estudou; "acerto" é quanto você acerta
     * quando responde. O mínimo do edital é de ACERTO. O app mede os
     * dois e nunca os soma: cobrir 100% e acertar 40% é uma situação
     * real, e a média dos dois (70%) descreveria alguém que não existe. */
    const ac = acertos || {};
    const linhas = nomes.map((nome) => {
      const dela = meus.filter((i) => i.disciplina === nome);
      const tt = dela.reduce((a, i) => a + i.bruto, 0);
      const ft = dela.reduce((a, i) => a + i.bruto * edCredito(i), 0);
      const a = ac[nome] || {};
      const amostra = a.amostra || 0;
      const acerto = amostra >= ED_AMOSTRA_MINIMA ? a.pct : null;
      const seguro = minPct === null || acerto === null
        ? null : acerto >= minPct + ED_MARGEM_ACERTO;
      return {
        nome,
        topicos: dela.length,
        feitos: dela.filter((i) => i.feito).length,
        cobertura: tt ? Math.round((ft / tt) * 100) : 0,
        peso: tt,
        /* nulo quando não há amostra que sustente o número — e nulo é
         * uma resposta, não um zero */
        acerto,
        acertoAmostra: amostra,
        /* o percentual que você anotou de cabeça, sempre à parte */
        acertoAnotado: a.pctAnotado == null ? null : a.pctAnotado,
        /* abaixo do corte, ou dentro da margem, ou seguro */
        acertoAbaixo: acerto !== null && minPct !== null && acerto < minPct,
        acertoApertado: acerto !== null && minPct !== null
          && acerto >= minPct && acerto < minPct + ED_MARGEM_ACERTO,
        seguro,
      };
    }).sort((a, b) => {
      /* pior primeiro: é a ordem de quem procura onde pode ser cortado */
      const risco = (x) => (x.acertoAbaixo ? 2 : (x.acertoApertado ? 1 : 0));
      return risco(b) - risco(a) || a.cobertura - b.cobertura;
    });

    /* O ACERTO DO BLOCO INTEIRO, ponderado pelo tamanho da amostra de
     * cada disciplina — não pela média das médias, que daria a uma
     * disciplina de 5 questões o mesmo voto de uma de 500. */
    let bFeitas = 0, bCertas = 0;
    nomes.forEach((nome) => {
      const a = ac[nome] || {};
      bFeitas += a.feitas || 0;
      bCertas += a.certas || 0;
    });
    const acertoBloco = bFeitas >= ED_AMOSTRA_MINIMA
      ? Math.round((bCertas / bFeitas) * 100) : null;

    return {
      nome: b.nome, minimo: b.minimo, minPct, fatia,
      disciplinas: nomes, topicos: meus.length,
      feitos: meus.filter((i) => i.feito).length,
      total, feito, pct, abaixo, apertado,
      linhas,
      acerto: acertoBloco,
      acertoAmostra: bFeitas,
      /* a meta que dá margem: o corte mais 10 pontos */
      metaAcerto: minPct === null ? null
        : Math.min(100, minPct + ED_MARGEM_ACERTO),
      acertoAbaixo: acertoBloco !== null && minPct !== null
        && acertoBloco < minPct,
      acertoApertado: acertoBloco !== null && minPct !== null
        && acertoBloco >= minPct && acertoBloco < minPct + ED_MARGEM_ACERTO,
      /* quanto falta cobrir para sair do vermelho, em PESO — é o número
       * que responde "e agora, quanto eu estudo disto?" */
      faltaPeso: abaixo ? Math.max(0, (minPct / 100) * total - feito) : 0,
    };
  });
}

/* QUEM ESTÁ EM RISCO DE CORTE.
 *
 * Só disciplinas de bloco COM mínimo declarado: sem corte no edital não
 * há eliminação por bloco, e tratar todo mundo como risco tornaria a
 * trava inútil por excesso.
 *
 * Dois gatilhos, e o motivo de cada um fica registrado:
 *  · cobertura abaixo do mínimo — você não estudou o bastante para
 *    poder acertar o corte, e isso não depende de medir acerto nenhum;
 *  · acerto abaixo do mínimo + margem — você está respondendo perto
 *    demais da linha, com amostra que sustente o número.
 *
 * A cobertura entra porque ela existe desde o primeiro dia; o acerto,
 * só quando há questões suficientes. Esperar pelo acerto deixaria a
 * trava dormindo justamente nos meses em que ela mais serve. */
/* =====================================================================
 * QUEM JÁ PODE CEDER TEMPO
 *
 * O contrário da trava, e de propósito o contrário APOIADO EM DADO
 * CERTO. A trava reage a risco, e risco pode ser estimado; ceder tempo
 * tira minutos de uma disciplina, e tirar minutos com base em
 * estimativa é o que pode custar a prova.
 *
 * POR QUE COBERTURA E REVISÃO, E NÃO ACERTO. Acerto é sinal derivado:
 * você só responde questão do que o plano mandou estudar, então o
 * número existe justamente onde o plano já investiu — e não existe onde
 * ele não investiu. Medir por ele e realimentar o plano fecha um
 * círculo. Cobertura e revisão são fato: o app sabe exatamente quantos
 * tópicos foram fechados e quantos foram revisados, e são os mesmos
 * números em que a trava já confia.
 *
 * E 90% DE ACERTO EM 10% DA DISCIPLINA NÃO É MOTIVO PARA NADA. Amostra
 * grande em pedaço pequeno continua sendo pedaço pequeno; por isso a
 * régua aqui é a fração da DISCIPLINA, não a contagem de questões.
 *
 * TRÊS CONDIÇÕES, todas necessárias:
 *  1. não estar em risco de corte — e a trava já testa cobertura abaixo
 *     do mínimo, então esta condição sozinha impede o caso pior;
 *  2. cobertura com a folga que o app já usa em todo lugar (25% acima
 *     do mínimo do bloco);
 *  3. a maioria do que foi coberto já revisado — estudar fixa menos que
 *     revisar, e ceder tempo de matéria estudada-e-não-revisada é ceder
 *     do que ainda vai embora.
 * ===================================================================== */
/* Sem mínimo declarado não há corte, e o "×1,25 do mínimo" não tem
 * âncora. Aí a régua é a própria disciplina estar quase fechada: alto o
 * bastante para não liberar tempo de quem mal começou. */
const ED_CEDE_SEM_MINIMO = 80;   /* % da disciplina coberta */
const ED_CEDE_REVISAO = 50;      /* % do coberto que precisa estar revisado */

function edDiscComFolga(blocos, itens, emRisco) {
  const risco = emRisco || {};
  const fora = [];
  const porDisc = {};
  (itens || []).forEach((i) => {
    if (!i || !i.disciplina) return;
    const d = porDisc[i.disciplina] || (porDisc[i.disciplina] =
      { total: 0, feito: 0, revisado: 0 });
    d.total += i.bruto;
    d.feito += i.bruto * edCredito(i);
    d.revisado += i.bruto * edCreditoRev(i);
  });

  /* o mínimo que vale para cada disciplina, quando existe */
  const minDe = {};
  (blocos || []).forEach((b) => {
    if (b.minPct === null || b.minPct === undefined) return;
    (b.linhas || []).forEach((L) => { minDe[L.nome] = b.minPct; });
  });

  Object.keys(porDisc).forEach((nome) => {
    if (risco[nome]) return;                       /* 1 */
    const d = porDisc[nome];
    if (!d.total) return;
    const cob = Math.round((d.feito / d.total) * 100);
    const min = minDe[nome];
    const alvo = (min === undefined)
      ? ED_CEDE_SEM_MINIMO
      : Math.round(min * ED_FOLGA_MINIMO);
    if (cob < alvo) return;                        /* 2 */
    /* 3: a maioria DO QUE FOI COBERTO, e não do total — quem cobriu 90%
     * e revisou 50% desses 90% está em situação diferente de quem
     * cobriu 50% e revisou tudo. */
    const rev = d.feito ? Math.round((d.revisado / d.feito) * 100) : 0;
    if (rev < ED_CEDE_REVISAO) return;
    fora.push({ disciplina: nome, cobertura: cob, alvo, revisao: rev,
                comMinimo: min !== undefined });
  });
  return fora;
}

function edDiscEmRisco(blocos) {
  const fora = [];
  (blocos || []).forEach((b) => {
    if (b.minPct === null || b.minPct === undefined) return;
    (b.linhas || []).forEach((L) => {
      const motivos = [];
      if (L.cobertura < b.minPct) motivos.push("cobertura");
      if (L.acertoAbaixo || L.acertoApertado) motivos.push("acerto");
      if (!motivos.length) return;
      fora.push({ disciplina: L.nome, bloco: b.nome, motivo: motivos.join("+"),
                  minPct: b.minPct, cobertura: L.cobertura, acerto: L.acerto });
    });
  });
  return fora;
}

/* ------------------------------------------------------------------
 * POR QUE ESTE TÓPICO ESTÁ SENDO RECOMENDADO
 *
 * "Esta semana" mostrava oito linhas sem dizer por que aquelas. Recomendação
 * sem justificativa é ordem, e ordem que a pessoa não entende ela ignora —
 * ou pior, segue sem perceber que está errada. Cada item passa a carregar o
 * motivo, na mesma lógica que decidiu a fila.
 * ------------------------------------------------------------------ */
const REV_DIAS = 7;    /* a 1ª revisão de um tópico "normal": 7 dias depois do estudo */

/* REVISÃO ESPAÇADA (S3). Antes havia UMA revisão só (estudado → revisado aos 7 dias) e o tópico saía para sempre. Agora
 * cada revisão empurra a próxima um degrau: 7, 15, 30, 60, 90 dias. O "Como foi?" (ou o acerto medido, S2) muda o degrau:
 * difícil volta um degrau (3, 7, 15…), fácil avança um (15, 30, 60…). nRev = quantas revisões já foram feitas (0 = só
 * estudado). Uma revisão sem data (dado antigo) não volta sozinha: ninguém sabe quando foi. */
/* =====================================================================
 * TÓPICO EM ANDAMENTO (v19.28.0)
 *
 * O RELATO (27/10): "uma disciplina desapareceu da agenda. Estava fazendo questões ontem mas não terminei. Também li
 * parte do resumo. Hoje não apareceu e tem duas revisões do lugar dela." Era "Administração tributária municipal":
 * 4 de 35 questões numa rodada aberta e 7 seções do resumo lidas em 25 e 26/10 — mas nada no diário. Para o plano o
 * tópico continuava "nunca estudado"; de manhã venceram duas revisões da mesma disciplina, que passam à frente de
 * assunto novo de peso igual, e ele caiu para a 3ª rodada (fora da lista curta da agenda).
 *
 * Em andamento = tópico AINDA NÃO REGISTRADO como estudado com atividade no app nos últimos ED_ANDAMENTO_DIAS dias:
 * questões respondidas numa rodada do tópico (histórico de questões) ou seções do resumo marcadas como lidas — e sem
 * registro no diário daquele dia em diante.
 * Ele vai à frente na disciplina dele (antes das revisões) e no topo da agenda: terminar o que começou. Registrar o
 * estudo tira o selo (o tópico passa a "feito"). Pura: recebe o histórico e as marcas.
 * ===================================================================== */
const ED_ANDAMENTO_DIAS = 7;
function edAndamentoPorTopico(hist, lidas, hoje, diario) {
  const agora = hoje ? new Date(String(hoje).length === 10 ? hoje + "T23:59:59" : hoje).getTime() : Date.now();
  const limite = agora - ED_ANDAMENTO_DIAS * 86400000;
  const quando = (s) => { const t = new Date(String(s || "").length === 10 ? s + "T12:00:00" : s).getTime(); return isNaN(t) ? null : t; };
  const out = {};
  const de = (k) => (out[k] = out[k] || { qFeitas: 0, qTotal: 0, secoes: 0, ultimo: "" });
  (hist || []).forEach((b) => {
    const k = String((b.filtro && b.filtro.chave) || (/^topico:/.test(b.escopo || "") ? b.escopo.slice(7) : "")).toLowerCase();
    const t = quando(b.q);
    if (!k || t === null || t < limite || t > agora || !(Number(b.feitas) > 0)) return;
    const a = de(k);
    if (!a.qEm || t > a.qEm) { a.qEm = t; a.qFeitas = Number(b.feitas) || 0; a.qTotal = Number(b.total) || 0; a.qAberta = !b.fim; }
    if (!a.ultimo || b.q > a.ultimo) a.ultimo = String(b.q).slice(0, 10);
  });
  Object.keys(lidas || {}).forEach((k0) => {
    const k = String(k0).toLowerCase();
    const secs = lidas[k0] || {};
    Object.keys(secs).forEach((s) => {
      const t = quando(secs[s] && secs[s].em);
      if (t === null || t < limite || t > agora) return;
      const a = de(k);
      a.secoes++;
      if (!a.ultimo || secs[s].em > a.ultimo) a.ultimo = String(secs[s].em).slice(0, 10);
    });
  });
  Object.keys(out).forEach((k) => { delete out[k].qEm; });
  /* REGISTRADO NO DIÁRIO NO DIA DA ATIVIDADE OU DEPOIS: já foi resolvido pela pessoa (ex.: "Lançamento", 20/20 questões
   * e registro no mesmo 20/10, com ramos deixados para depois) — não é "em andamento" */
  (diario || []).forEach((x) => {
    const k = String(x && x.c || "").toLowerCase();
    if (out[k] && x.d && String(x.d).slice(0, 10) >= out[k].ultimo) delete out[k];
  });
  return out;
}

const REV_PASSOS = [3, 7, 15, 30, 60, 90];
function edNivelDoFator(f) { const n = Number(f); return n > 1 ? "alta" : n > 0 && n < 1 ? "baixa" : "media"; }
function edIntervaloRevisao(nRev, nivel) {
  const k = (Number(nRev) || 0) + 1 + (nivel === "alta" ? -1 : nivel === "baixa" ? 1 : 0);
  return REV_PASSOS[Math.max(0, Math.min(REV_PASSOS.length - 1, k))];
}
function edRevisaoVenceu(estado, dias, nRev, nivel) {
  /* (19.265.0) "feito" tem nRev 0 — menos o DOMÍNIO DECLARADO, que nasce com o espaçamento de quem já revisou (ED_DOM_NREV) */
  if (estado === "feito") return dias === null || dias === undefined || dias >= edIntervaloRevisao(nRev || 0, nivel);
  if (estado === "revisado") return dias !== null && dias !== undefined && dias >= edIntervaloRevisao(nRev || 1, nivel);
  return false;
}
/* quantas revisões uma marca já tem: "revisado" sem n = 1 (o formato de antes desta versão). O domínio declarado vale
 * ED_DOM_NREV: a primeira revisão dele vem em 60 dias (30 se o tópico é difícil), não em 3. */
function edNRevDaMarca(m) {
  if (m && m.e === "feito" && m.dom) return ED_DOM_NREV;
  return m && m.e === "revisado" ? Math.max(1, Number(m.n) || 1) : 0;
}

/* =====================================================================
 * (19.265.0) DOMÍNIO DECLARADO — "já sei este tópico", com o motivo
 *
 * Quem já tem base não precisa reestudar o que domina: declara, diz POR QUÊ, e o tópico sai da fila de estudo como
 * coberto. Mas a autoavaliação é o ponto mais frágil de um método de estudo — a familiaridade engana — e o app existe
 * para orientar com honestidade. Por isso:
 *  · a marca é { e: "feito", d, dom: "previo" | "acertos" }: conta como estudado em todo o app, e nasce com o espaçamento
 *    de quem já revisou (ED_DOM_NREV): volta para revisão em 60 dias, não some para sempre;
 *  · o motivo "meus acertos recentes" só vale com BASE: amostra mínima e acerto no corte "seguro" do Domínio;
 *  · se os acertos CAEM depois da declaração (amostra mínima, abaixo do corte de risco), o app avisa e oferece reabrir —
 *    quem decide continua sendo a pessoa ("manter" cala o aviso até virem questões novas).
 * Funções puras: recebem as tentativas já reunidas ({ q: data ISO, acertou, chute }) e os cortes.
 * ===================================================================== */
const ED_DOM_NREV = 3;
const ED_DOM_MOTIVOS = ["previo", "acertos"];
const ED_DOM_CORTES = { minQuestoes: 5, janela: 10, acertoRisco: 60, acertoSeguro: 75 };
function edDomCortes(lim) {
  const l = Object.assign({}, ED_DOM_CORTES);
  if (lim) ["minQuestoes", "janela", "acertoRisco", "acertoSeguro"].forEach((k) => { if (Number(lim[k]) > 0) l[k] = Number(lim[k]); });
  return l;
}
/* vale 1 o acerto, 1/4 o acerto no chute (o mesmo critério do Domínio) */
function edDomValeAcerto(t) { return typeof qsValorAcerto === "function" ? qsValorAcerto(t) : (t && t.acertou ? (t.chute ? 0.25 : 1) : 0); }
/* O que o app sabe do tópico na hora de declarar: as últimas tentativas (janela), o acerto e se ele dá BASE para o motivo
 * "meus acertos recentes" (amostra mínima e acerto ≥ corte seguro). */
function edDomEvidencia(tentativas, lim) {
  const l = edDomCortes(lim);
  const ord = (tentativas || []).filter((x) => x && typeof x.acertou === "boolean")
    .map((x, k) => ({ x, k })).sort((a, b) => (String(a.x.q || "") < String(b.x.q || "") ? -1 : String(a.x.q || "") > String(b.x.q || "") ? 1 : a.k - b.k)).map((o) => o.x);
  const rec = ord.slice(-l.janela);
  const certas = rec.reduce((s, x) => s + edDomValeAcerto(x), 0);
  const pct = rec.length ? Math.round((certas / rec.length) * 100) : null;
  const valido = rec.length >= l.minQuestoes;
  return { n: rec.length, certas: Math.round(certas * 100) / 100, pct, valido, base: valido && pct >= l.acertoSeguro,
    total: ord.length, ultima: ord.length ? String(ord[ord.length - 1].q || "").slice(0, 10) : "", cortes: l };
}
/* A QUEDA depois da declaração: as tentativas feitas a partir do dia da marca (e depois do "manter", se houve) — com amostra
 * mínima e acerto abaixo do corte de risco, devolve { n, certas, erradas, pct, ultima }; senão null. */
function edDomQueda(tentativas, marca, lim) {
  if (!marca || !marca.dom || !marca.d) return null;
  const l = edDomCortes(lim);
  const desde = String(marca.ok || marca.d);
  const depois = (tentativas || []).filter((x) => x && typeof x.acertou === "boolean" && String(x.q || "") >= desde
    && (!marca.ok || String(x.q || "") > String(marca.ok)));
  if (depois.length < l.minQuestoes) return null;
  const certas = depois.reduce((s, x) => s + edDomValeAcerto(x), 0);
  const pct = Math.round((certas / depois.length) * 100);
  if (pct >= l.acertoRisco) return null;
  const ultima = depois.map((x) => String(x.q || "")).sort().pop();
  return { n: depois.length, certas: Math.round(certas), erradas: depois.length - Math.round(certas), pct, ultima };
}
/* a marca de domínio declarado (pura): o motivo vale só se for um dos dois; "acertos" sem base vira "previo" */
function edDomMarca(motivo, hoje, evidencia) {
  let m = ED_DOM_MOTIVOS.indexOf(motivo) >= 0 ? motivo : "previo";
  if (m === "acertos" && !(evidencia && evidencia.base)) m = "previo";
  const out = { e: "feito", d: hoje, dom: m };
  if (evidencia && evidencia.n) { out.dq = evidencia.n; out.dp = evidencia.pct; }
  return out;
}
/* a marca nova de um registro: cada revisão soma 1 ao n (o 1 fica implícito, como nas marcas antigas) */
function edMarcaNova(ant, estado, hoje) {
  /* (19.347.0) registro de um dia que já passou: a marca de um dia mais novo continua valendo (a revisão antiga só soma na conta) */
  if (ant && String(ant.d || "") > hoje && (ant.e === "revisado" || ant.e === "feito")) {
    return estado === "revisado" && ant.e === "revisado" ? Object.assign({}, ant, { n: edNRevDaMarca(ant) + 1 }) : ant;
  }
  if (estado !== "revisado") return { e: estado, d: hoje };
  const n = edNRevDaMarca(ant) + 1;
  return n > 1 ? { e: "revisado", d: hoje, n } : { e: "revisado", d: hoje };
}
/* desfazer o último registro de um tópico SEM ramos: a marca volta a ser a do registro anterior, com o n contado no diário */
function edMarcaDoDiario(diario, chave) {
  const doTop = (diario || []).filter((y) => y && y.c === chave);
  const ant = doTop[doTop.length - 1];
  /* o último registro é "pendente" (desmarcou): não há marca */
  if (!ant || ant.a === "pendente") return null;
  if (ant.a !== "revisado") return { e: ant.a, d: ant.d };
  /* as revisões SEGUIDAS no fim do diário do tópico: as que vieram depois do último estudo */
  let n = 0;
  for (let k = doTop.length - 1; k >= 0 && doTop[k].a === "revisado"; k--) n++;
  return n > 1 ? { e: "revisado", d: ant.d, n } : { e: "revisado", d: ant.d };
}

/* =====================================================================
 * (19.48.0) O MODO DE ESTUDO: AVANÇAR, EQUILIBRADO OU CONSOLIDAR
 *
 * Revisar ou aprender coisa nova é a decisão que mais pesa na reta de um concurso, e a resposta muda com a distância
 * da prova: longe, o que rende é cobrir o edital; perto, o ganho de assunto novo cai e o de revisar (com questões e
 * cartões — recuperação ativa) sobe. A pessoa escolhe o modo, no geral e por disciplina; "automático" segue a data:
 *   · mais de 90 dias → AVANÇAR: assunto novo pelo peso; a revisão entra pelo peso dela, quando vence;
 *   · de 31 a 90 dias → EQUILIBRADO: a cada dois assuntos novos, uma revisão;
 *   · 30 dias ou menos → CONSOLIDAR: revisões primeiro; de assunto novo, só o de peso alto ainda intocado, em sessão
 *     mais curta; o resto do novo vai para o fim da disciplina.
 * Em qualquer modo: o que está EM ANDAMENTO vem primeiro, e a revisão MUITO atrasada (o dobro do intervalo) também —
 * é a trava contra perder o que já foi estudado. O rodízio entre disciplinas não muda.
 * ===================================================================== */
const ED_BASE_MIN = 20;         /* % do peso estudado abaixo do qual "consolidar" não tem o que consolidar */
/* a chave do nome do modo na tela: "consolidar" escolhido pelo automático sem base estudada é "primeira passada" */
function edModoNome(modo, semBase) { return modo === "consolidar" && semBase ? "passada" : modo; }
const ED_MODOS = ["avancar", "equilibrado", "consolidar"];
function edModoAuto(diasProva) {
  if (diasProva === null || diasProva === undefined) return "equilibrado";
  return diasProva > 90 ? "avancar" : diasProva > 30 ? "equilibrado" : "consolidar";
}
/* modos = {geral: "auto"|modo, disc: {nome: modo}} → (disciplina) → {modo, auto (bool), sugerido} */
function edModoResolver(modos, diasProva) {
  const sug = edModoAuto(diasProva);
  const geral = modos && ED_MODOS.indexOf(modos.geral) >= 0 ? modos.geral : null;
  const disc = (modos && modos.disc) || {};
  return (d) => {
    const m = ED_MODOS.indexOf(disc[d]) >= 0 ? disc[d] : geral;
    return { modo: m || sug, auto: !m, sugerido: sug };
  };
}
function edRevMuitoAtrasada(i) {
  if (!i.ehRevisao || i.dias === null || i.dias === undefined) return false;
  return i.dias >= 2 * edIntervaloRevisao(i.revisado ? (i.nRev || 1) : (i.nRev || 0), edNivelDoFator(i.fator));
}
/* a lista de UMA disciplina (já na ordem de peso), reordenada pelo modo; cada item leva o modo (i.modoRitmo) */
function edAplicarModo(lista, m) {
  const modo = (m && m.modo) || "equilibrado";
  const anda = [], urgente = [], revs = [], novos = [];
  lista.forEach((i) => {
    i.modoRitmo = modo;
    if (i.andamento) anda.push(i);
    else if (edRevMuitoAtrasada(i)) urgente.push(i);
    else if (i.ehRevisao) revs.push(i);
    else novos.push(i);
  });
  let meio;
  if (modo === "avancar") {
    meio = revs.concat(novos).sort((a, b) => (b.brutoOrdem - a.brutoOrdem) || (a.ehRevisao ? -1 : 1));
  } else if (modo === "consolidar") {
    /* de novo, só o pesado e intocado — e numa sessão um degrau mais curta: é o primeiro contato, não o domínio */
    const entra = novos.filter((i) => i.faixa === "alta" && !(i.ramosFeitos > 0));
    const depois = novos.filter((i) => entra.indexOf(i) < 0);
    entra.forEach((i) => {
      if (i.ramos && i.ramos.length) return;     /* o tempo do tópico com ramos é o dos ramos: não se mexe */
      const k = ED_FAIXAS.findIndex((f) => f.id === i.faixa);
      if (k >= 0 && k < ED_FAIXAS.length - 1) { i.minutosAntesModo = i.minutos; i.minutos = ED_FAIXAS[k + 1].minutos; }
    });
    meio = revs.concat(entra, depois);
  } else {
    meio = [];
    let r = 0, k = 0;
    while (k < novos.length || r < revs.length) {
      for (let c = 0; c < 2 && k < novos.length; c++) meio.push(novos[k++]);
      if (r < revs.length) meio.push(revs[r++]);
    }
  }
  return anda.concat(urgente, meio);
}

/* (19.47.0) O TEMPO DE VERDADE, POR DISCIPLINA: minutos do diário nos últimos `dias` dias, só das disciplinas deste
 * edital ("pendente" não é estudo). `hoje` = a disciplina da última sessão registrada HOJE (ou ""). */
const ED_RECENTE_DIAS = 14;
const ED_RECENTE_MIN = 60;      /* menos de uma hora registrada não é amostra: o rodízio fica como era */
function edTempoRecente(diario, discs, hojeIso, dias) {
  const hoje = hojeIso || (typeof hojeISO === "function" ? hojeISO() : new Date().toISOString().slice(0, 10));
  const ini = new Date(hoje + "T00:00:00");
  ini.setDate(ini.getDate() - ((dias || ED_RECENTE_DIAS) - 1));
  const iniIso = ini.getFullYear() + "-" + String(ini.getMonth() + 1).padStart(2, "0") + "-" + String(ini.getDate()).padStart(2, "0");
  const minDe = {};
  const nome = {};
  (discs || []).forEach((d) => { minDe[d] = 0; nome[cqNormalSeguro(d)] = d; });
  let total = 0, ultHoje = "";
  (diario || []).forEach((x) => {
    if (!x || !x.d || x.d === "?" || x.a === "pendente" || x.d < iniIso || x.d > hoje) return;
    const d = nome[cqNormalSeguro(x.disc)];
    if (!d) return;
    const m = Number(x.m) || 0;
    minDe[d] += m; total += m;
    if (x.d === hoje && m > 0) ultHoje = d;
  });
  return { min: minDe, total, hoje: ultHoje, dias: dias || ED_RECENTE_DIAS };
}
function cqNormalSeguro(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim(); }

/* fatia da prova × fatia do tempo: [{disciplina, prova, tempo, desvio (tempo − prova, em pontos), min}], o mais atrasado primeiro */
function edEquilibrio(fatia, recente) {
  const total = (recente && recente.total) || 0;
  return Object.keys(fatia || {}).map((d) => {
    const min = recente && recente.min ? recente.min[d] || 0 : 0;
    const tempo = total ? Math.round((min / total) * 100) : 0;
    return { disciplina: d, prova: fatia[d] || 0, tempo, desvio: tempo - (fatia[d] || 0), min };
  }).sort((a, b) => a.desvio - b.desvio || b.prova - a.prova);
}

function motivarItem(i, fatiaDisc) {
  if (i.feito && (!i.revisado || i.venceu))
    return { tipo: i.dias === null ? "rev_pendente" : "rev_vencida",
             dias: i.dias, nRev: i.nRev || 0, fatia: fatiaDisc };
  if (i.revisado) return { tipo: "concluido", fatia: fatiaDisc };
  return { tipo: i.faixa === "alta" ? "peso_alto"
    : (i.faixa === "media" ? "peso_medio" : "peso_baixo"),
    peso: i.peso, fatia: fatiaDisc };
}

/* ------------------------------------------------------------------
 * RITMO
 * "121 ficam de fora" é um veredito; ritmo é um painel. A diferença
 * importa: o veredito diz que o plano falhou, o ritmo diz o quanto falta
 * acelerar — e essa é a informação sobre a qual se pode agir.
 * ------------------------------------------------------------------ */
/* (19.304.0) AS SEMANAS FECHADAS, DO PRIMEIRO REGISTRO ATÉ A PASSADA, COM AS ZERADAS (n = quantas, no máximo).
 * [{ini, min}], da mais antiga para a mais nova. */
function edSemanasFechadas(diario, n, hoje) {
  const por = {};
  (diario || []).forEach((x) => {
    if (!x || !x.d || x.d === "?" || x.a === "pendente") return;
    const k = edSemanaCalendario(x.d).ini;
    por[k] = (por[k] || 0) + (Number(x.m) || 0);
  });
  const h = hoje || (typeof hojeISO === "function" ? hojeISO() : new Date().toISOString().slice(0, 10));
  const atual = edSemanaCalendario(h).ini;
  const primeira = Object.keys(por).sort()[0];
  const out = [];
  if (!primeira) return out;
  const d = new Date(atual + "T00:00:00");
  while (out.length < (n || 6)) {
    d.setDate(d.getDate() - 7);
    const k = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    if (k < primeira) break;
    out.unshift({ ini: k, min: por[k] || 0 });
  }
  return out;
}
/* O RITMO: média das 4 últimas semanas fechadas (das 8, se as 4 foram zeradas), a das 2 últimas, a tendência e a de
 * REFERÊNCIA (a das 2 últimas quando a tendência é clara — subir de 2h15 para 16h11 não é "7h39 por semana") */
function edRitmoSemanas(diario, hoje) {
  let ws = edSemanasFechadas(diario, 4, hoje);
  if (ws.length === 4 && !ws.some((x) => x.min > 0)) ws = edSemanasFechadas(diario, 8, hoje);
  const media = (xs) => (xs.length ? Math.round(xs.reduce((a, x) => a + x.min, 0) / xs.length) : 0);
  const min = media(ws);
  const ult2 = ws.length >= 2 ? media(ws.slice(-2)) : 0;
  const tendencia = ws.length >= 3 && min > 0 ? edTendencia(ult2, media(ws.slice(0, -2)), ws[ws.length - 1].min) : "estavel";
  const clara = tendencia === "subindo" || tendencia === "caindo";
  return { min, semanas: ws.length, ult2, tendencia, ref: clara && ult2 ? ult2 : min, lista: ws };
}

function ritmoDoPlano(plano, diario) {
  const semanas = plano.semanas;
  const pendentes = plano.total - plano.feitos;
  const minutosNecessarios = plano.itens
    .filter((i) => !i.feito).reduce((a, i) => a + i.minutos, 0);

  /* (19.304.0) observado: a mesma conta da agenda (edRitmoSemanas), COM as semanas zeradas — contar só as semanas em que
   * houve estudo dizia "4h por semana" a quem fez 3h num mês inteiro */
  const hoje = plano.hoje || undefined;
  let obs = edRitmoSemanas(diario, hoje);
  /* quem começou nesta semana ainda não tem semana fechada: vale o que já fez nela */
  if (!obs.semanas) {
    const h = hoje || (typeof hojeISO === "function" ? hojeISO() : new Date().toISOString().slice(0, 10)), sem = edSemanaCalendario(h);
    const deSem = (diario || []).filter((x) => x && x.d && x.d !== "?" && x.a !== "pendente" && x.d >= sem.ini && x.d <= sem.fim);
    if (deSem.length) obs = { min: deSem.reduce((a, x) => a + (Number(x.m) || 0), 0), semanas: 1 };
  }
  const obsMin = obs.min;

  const necMin = semanas ? Math.round(minutosNecessarios / semanas) : null;
  return {
    semanas, pendentes,
    necessarioMin: necMin,
    necessarioTop: semanas ? Math.ceil(pendentes / semanas) : null,
    observadoMin: obsMin,
    semanasComRegistro: obs.semanas,
    planejadoMin: plano.porSemana,
    /* quanto do necessário o ritmo atual cobre; acima de 1 está sobrando */
    razao: necMin ? obsMin / necMin : null,
    /* onde se chega mantendo o ritmo atual */
    alcance: obsMin && plano.itens.length
      ? Math.min(plano.total, plano.feitos + Math.floor(
          (obsMin * (semanas || 0)) / (minutosNecessarios / (pendentes || 1) || 1)))
      : null,
  };
}

/* ------------------------------------------------------------------
 * META DA SEMANA EM RAMOS — a agenda diz "quanto" (minutos) e "quais tópicos"; aqui, "quais RAMOS".
 * Só informa: não muda a fila do plano.
 *   · a semana é a de calendário (segunda a domingo) da data dada;
 *   · entram os ramos que já foram ESTUDADOS ou deixados PARCIAIS esta semana (do diário: "rm" / "rp") e os ramos
 *     PENDENTES (não pulados) dos tópicos da agenda desta semana (semana 1 do plano), pela relevância
 *     (peso do tópico × parte do ramo), gastando o orçamento da semana (minutos) — os já feitos entram sempre;
 *   · sem ramos no edital, n = 0 e a tela não mostra nada.
 * ------------------------------------------------------------------ */
function edSemanaCalendario(hoje) {
  const d = new Date(String(hoje) + "T00:00:00");
  const dow = (d.getDay() + 6) % 7;
  const f = (x) => x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0");
  const ini = new Date(d); ini.setDate(d.getDate() - dow);
  const fim = new Date(ini); fim.setDate(ini.getDate() + 6);
  return { ini: f(ini), fim: f(fim) };
}
/* { "tópico›ramo": "feito" | "parcial" } com o que o diário registrou entre ini e fim (datas ISO) */
function edRamosDaSemana(diario, sem) {
  const out = {};
  (diario || []).forEach((x) => {
    if (!x || !x.d || x.d === "?" || x.a === "pendente" || x.d < sem.ini || x.d > sem.fim) return;
    if (x.a === "feito") (x.rm || []).forEach((m) => { if (m && m.id && m.id !== "_topo") out[x.c + "›" + m.id] = "feito"; });
    (x.rp || []).forEach((m) => { if (m && m.id && !out[x.c + "›" + m.id]) out[x.c + "›" + m.id] = "parcial"; });
  });
  return out;
}
function edMetaDeRamos(plano, diario, opc) {
  const o = opc || {};
  const hoje = o.hoje || (typeof hojeISO === "function" ? hojeISO() : new Date().toISOString().slice(0, 10));
  const sem = edSemanaCalendario(hoje);
  const orcamento = o.minutos || (plano && plano.porSemana) || 0;
  const vazio = { ramos: [], n: 0, feitos: 0, parciais: 0, pendentes: 0, minutos: 0, minutosFeitos: 0, sobra: 0, orcamento, semana: sem, maxRamos: 0, cumprida: false };
  if (!plano || !plano.itens || !orcamento) return vazio;
  const feitosSem = edRamosDaSemana(diario, sem);
  const feitas = [], pend = [];
  let candidatosPend = 0;
  plano.itens.forEach((i) => {
    if (!i.ramos || !i.ramos.length) return;
    const daAgenda = i.semana === 1 || i.semana === null || i.semana === undefined;
    i.ramos.forEach((r) => {
      if (r.pulado) return;
      const e = feitosSem[i.chave + "›" + r.id];
      const linha = { item: i, topico: i.nome, topicoChave: i.chave, ramoId: r.id, nome: r.nome, minutos: r.minutos || 0,
        relevancia: (i.bruto || 0) * (r.share || 0), ord: (i.linha || 0) * 1000 + (r.linha || 0) };
      if (e) { linha.estado = e; feitas.push(linha); return; }
      if (!r.feito && daAgenda) { linha.estado = "pend"; pend.push(linha); candidatosPend++; }
    });
  });
  const ordena = (a, b) => b.relevancia - a.relevancia || a.ord - b.ord;
  feitas.sort(ordena); pend.sort(ordena);
  let resta = orcamento - feitas.reduce((a, x) => a + x.minutos, 0);
  let dentro = [];
  pend.forEach((x) => { if (x.minutos <= resta) { dentro.push(x); resta -= x.minutos; } });
  /* META EM RAMOS ESCOLHIDA ("quero 5 por semana"): o total da meta (estudados + parciais + pendentes) não passa dela; o
   * que sobra é o tempo que decide, como antes */
  const maxRamos = Math.max(0, Math.floor(Number(o.maxRamos) || 0));
  if (maxRamos) dentro = dentro.slice(0, Math.max(0, maxRamos - feitas.length));
  const ramos = feitas.concat(dentro).sort(ordena);
  const soma = (l) => l.reduce((a, x) => a + x.minutos, 0);
  return {
    ramos, n: ramos.length,
    feitos: feitas.filter((x) => x.estado === "feito").length,
    parciais: feitas.filter((x) => x.estado === "parcial").length,
    pendentes: dentro.length,
    minutos: soma(ramos), minutosFeitos: soma(feitas.filter((x) => x.estado === "feito")),
    sobra: candidatosPend - dentro.length, orcamento, semana: sem,
    maxRamos, cumprida: maxRamos > 0 && feitas.filter((x) => x.estado === "feito").length >= maxRamos,
  };
}

/* ------------------------------------------------------------------
 * AGENDA: dia e hora sugeridos
 * "1h" diz quanto, não quando — e "quando" é o que falta para virar
 * compromisso. Com os dias de estudo e o horário de início, cada tópico
 * da semana ganha um lugar no relógio.
 * ------------------------------------------------------------------ */
const DIAS_SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/* OS DIAS DA AGENDA, numa fonte só: segunda a sexta por padrão; sábado e domingo entram só quando a pessoa pede mais de
 * cinco dias. Devolve os índices de Date.getDay() (0 = domingo) na ordem em que a agenda os preenche. */
function edOrdemDiasEstudo(n) {
  /* (19.341.0) com os horários por dia, os dias de estudo são os que têm horário (n é a grade: ver horarios.js) */
  if (edEhGrade(n)) return [1, 2, 3, 4, 5, 6, 0].filter((k) => n.min[DIAS_SEMANA[k]] > 0);
  const dias = Math.max(1, Math.min(7, Number(n) || 5));
  return [1, 2, 3, 4, 5, 6, 0].slice(0, dias);
}
/* os mesmos dias, pelo nome ("seg", "ter"…), como cada linha da agenda traz em i.dia */
function edDiasDeEstudo(n) {
  return edOrdemDiasEstudo(n).map((k) => DIAS_SEMANA[k]);
}

/* (19.341.0) A GRADE: { min: { seg: 180, … }, faixas: { seg: [{ ini, fim, min }], … }, total }. Quem recebe "dias de estudo"
 * aceita o número de dias (dias iguais, como sempre foi) ou a grade (cada dia com o tempo que ele tem). */
function edEhGrade(x) { return !!(x && typeof x === "object" && x.min && x.total > 0); }
/* a parte da meta da semana que é de um dia, em minutos */
function edMetaDoDia(metaMin, dias, cod) {
  if (edEhGrade(dias)) return (metaMin * (dias.min[cod] || 0)) / dias.total;
  const l = edDiasDeEstudo(dias);
  return l.indexOf(cod) >= 0 ? metaMin / l.length : 0;
}

/* (v18.92.0) A PARTE DE UM TÓPICO COM RAMOS QUE CABE NO QUE SOBRA DA SEMANA: os ramos pendentes, na ordem, enquanto
 * couberem. null = não há parte (sem ramos pendentes, nada sobra, nem o primeiro ramo cabe, ou cabe o tópico inteiro). */
function edParteDaSemana(i, livre) {
  const pend = ((i && i.ramos) || []).filter((r) => !r.feito && !r.pulado);
  if (!pend.length || livre <= 0) return null;
  let soma = 0;
  const ids = [];
  for (const r of pend) { if (soma + (r.minutos || 0) > livre) break; soma += r.minutos || 0; ids.push(r.id); }
  if (!ids.length || soma >= i.minutos) return null;
  return { minutos: soma, ids };
}
/* (v18.92.0) o tempo do item NESTA semana: a parte dos ramos que coube, ou o item inteiro */
function edMinSemana(i) { return i && i.minutosSemana ? i.minutosSemana : ((i && i.minutos) || 0); }
function agendar(itens, cfg) {
  const dias = Math.max(1, Math.min(7, Number(cfg && cfg.dias) || 5));
  const inicio = (cfg && cfg.inicio) || "19:00";
  const [h0, m0] = inicio.split(":").map(Number);
  const porDia = Math.ceil(itens.reduce((a, i) => a + edMinSemana(i), 0) / dias);
  /* estuda-se de segunda a sexta por padrão; sábado e domingo entram só
     quando a pessoa pede mais de cinco dias */
  const ordemDias = edOrdemDiasEstudo(dias);
  let d = 0, usado = 0;
  itens.forEach((i) => {
    if (usado && usado + edMinSemana(i) > porDia && d < dias - 1) { d++; usado = 0; }
    const min = h0 * 60 + m0 + usado;
    i.dia = DIAS_SEMANA[ordemDias[d]];
    i.hora = String(Math.floor(min / 60) % 24).padStart(2, "0") + ":"
      + String(min % 60).padStart(2, "0");
    usado += edMinSemana(i);
  });
  return itens;
}

/* ------------------------------------------------------------------
 * A SEMANA DE ESTUDO — a mesma da agenda: segunda a domingo, e só os dias de estudo da agenda (seg–sex por padrão) são
 * "dias de meta". Um dia fora da agenda é FOLGA; se a pessoa estudar nele mesmo assim, o tempo aparece e conta (extra),
 * nunca some.
 *   previstoPorDia: { seg: minutos, ter: … } — o que a agenda pôs em cada dia (ver edPrevistoPorDia);
 *   metaMin: a meta da semana (por padrão, a soma do previsto).
 * Devolve cada dia ({cod, iso, estudo, estado: passado|hoje|futuro, previstoMin, feitoMin, registros}) e os totais
 * ({metaMin, feitoMin, pct, faltaMin, metaDiaMin, diasRestantes, restantes, porDiaNecessario}).
 * "pendente" (desmarcou) não é estudo. Pura: não lê a tela nem o relógio (hoje vem de fora).
 * ------------------------------------------------------------------ */
function edPrevistoPorDia(linhas) {
  const out = {};
  (linhas || []).forEach((i) => { if (i && i.dia) out[i.dia] = (out[i.dia] || 0) + (Number(edMinSemana(i)) || 0); });
  return out;
}
/* (19.119.0) A COTA DE CADA DIA, no lugar do "previsto" que saía do sorteio de dias.
 * A agenda tinha DOIS modelos brigando: a meta de horas da semana (um orçamento flexível: "faltam 22h50, 4h34 por dia
 * nos dias que restam") e um dia fixo em cada tópico ("seg · 30min"), que ninguém escolheu — saía de uma divisão — e
 * que ficava velho no dia seguinte (na quarta, a lista ainda dizia "seg"). O dia era invenção do app, como a hora de
 * início que já tinha saído. Fica um modelo só, o da meta:
 *   · dia de estudo que já passou: a parte dele na meta (meta ÷ dias de estudo) — é contra ela que o ✓ se mede;
 *   · hoje e os dias que restam: o que falta dividido por eles (o que não foi feito antes se redistribui sozinho).
 * Devolve { seg: minutos, … } no formato que edSemanaDeEstudo recebe. */
function edCotasDaSemana(hoje, diasDeEstudo, diario, metaMin) {
  const S = edSemanaDeEstudo(hoje, diasDeEstudo, diario, {}, metaMin);
  const estudo = S.dias.filter((d) => d.estudo);
  const out = {};
  if (!estudo.length || !S.metaMin) return out;
  /* (19.341.0) com horários por dia: cada dia leva pelo tempo que tem, e o que falta nunca passa do que ainda cabe neles */
  if (S.grade) {
    const antes = S.dias.filter((d) => d.iso < hoje).reduce((a, d) => a + d.feitoMin, 0);
    const cabe = estudo.filter((d) => d.iso >= hoje).reduce((a, d) => a + d.cabeMin, 0);
    const f = cabe ? Math.min(1, Math.max(0, S.metaMin - antes) / cabe) : 0;
    estudo.forEach((d) => {
      out[d.cod] = d.iso < hoje ? Math.round(edMetaDoDia(S.metaMin, S.grade, d.cod)) : Math.min(d.cabeMin, Math.ceil(d.cabeMin * f));
    });
    return out;
  }
  const parte = Math.round(S.metaMin / estudo.length);
  const feitoAntes = S.dias.filter((d) => d.iso < hoje).reduce((a, d) => a + d.feitoMin, 0);
  const restam = estudo.filter((d) => d.iso >= hoje);
  const cota = restam.length ? Math.ceil(Math.max(0, S.metaMin - feitoAntes) / restam.length) : 0;
  estudo.forEach((d) => { out[d.cod] = d.iso < hoje ? parte : cota; });
  return out;
}
/* quantos tópicos do começo da lista (que já vem na ordem de prioridade) cabem no que falta da cota de hoje: pelo menos
 * um quando há cota, e o seguinte só entra se couber (folga de 10 min) — ou se, sem ele, o dia ficaria com menos de 70%
 * da cota (um tópico grande começa hoje e continua amanhã, em vez de deixar horas da cota sem destino) */
function edCabemHoje(linhas, cotaMin) {
  if (!(cotaMin > 0)) return 0;
  let n = 0, soma = 0;
  for (const i of (linhas || [])) {
    const m = Number(edMinSemana(i)) || 0;
    if (n && soma + m > cotaMin + 10 && soma >= cotaMin * 0.7) break;
    soma += m; n++;
    if (soma >= cotaMin) break;
  }
  return n;
}
/* (19.311.0) A SEMANA REPARTIDA: a lista da agenda (na ordem de prioridade) posta nos dias que restam. Hoje leva os
 * nHoje primeiros (os mesmos da tela e do plano.agenda); cada dia de estudo seguinte leva, pela MESMA regra de hoje
 * (edCabemHoje), o que cabe na cota dele; folga não leva nada; o que não coube em dia nenhum fica para a próxima semana.
 * Nenhuma conta nova: as cotas são as dos sete dias lá de cima. Cada dia diz de que posição a que posição da lista. */
function edRepartirSemana(linhas, dias, nHoje, cotaHoje) {
  const L = linhas || [];
  const minDe = (a) => a.reduce((s, i) => s + (Number(edMinSemana(i)) || 0), 0);
  let k = Math.max(0, Math.min(L.length, Number(nHoje) || 0));
  const out = [];
  (dias || []).forEach((d) => {
    if (!d || d.estado === "passado") return;
    const ini = d.estado === "hoje" ? 0 : k;
    let fim = k;
    const cota = d.estado === "hoje" ? Math.max(0, Number(cotaHoje) || 0) : (d.estudo ? Math.max(0, Number(d.previstoMin) || 0) : 0);
    if (d.estado !== "hoje" && cota > 0) fim = k + edCabemHoje(L.slice(k), cota);
    out.push({ iso: d.iso, cod: d.cod, estado: d.estado, estudo: !!d.estudo, cotaMin: cota, ini, fim, n: fim - ini, min: minDe(L.slice(ini, fim)) });
    k = fim;
  });
  return { dias: out, sobraIni: k, sobra: L.length - k, sobraMin: minDe(L.slice(k)) };
}
/* (19.341.0) O DIA PELAS FAIXAS: com horários por dia, o tópico só entra numa faixa em que cabe.
 * dias: os de edSemanaDeEstudo com a grade (faixas, previstoMin, feitoMin). Para cada dia que resta, cada faixa recebe, na ordem
 * de prioridade, o primeiro tópico que cabe no que sobra dela, até completar a cota do dia (a mesma folga de edCabemHoje). O que
 * não cabe espera uma faixa maior, e o próximo passa na frente. Só se divide em mais de uma faixa:
 *   · o tópico com ramos, no fim de um ramo;
 *   · o já começado (em andamento);
 *   · o que é maior que todas as faixas que restam: senão ele nunca entraria;
 *   · o que ficaria para a outra semana com faixas inteiras vazias nesta, se couber todo nelas (40 min na quarta, 20 na quinta).
 * Devolve o mesmo que edRepartirSemana e a lista na ordem dos dias (linhas), com i.partes = [{ iso, min }] em quem foi dividido;
 * d.continua diz o que veio de um dia anterior. */
const ED_PARTE_MIN = 15;     /* menos que isto não vale começar */
function edEncaixarSemana(linhas, dias) {
  const L = (linhas || []).map((i) => {
    const min = Number(edMinSemana(i)) || 0;
    const so = i.ramosSemana ? new Set(i.ramosSemana) : null;
    const pend = (i.ramos || []).filter((r) => !r.feito && !r.pulado && (!so || so.has(r.id))).map((r) => Number(r.minutos) || 0);
    return { i, resta: min, ramos: pend.length > 1 && pend.reduce((a, m) => a + m, 0) === min ? pend : null, onde: [] };
  });
  const resto = (dias || []).filter((d) => d && d.estado !== "passado").map((d) => {
    /* o que já se estudou hoje gastou as primeiras faixas */
    let gasto = d.estado === "hoje" ? Number(d.feitoMin) || 0 : 0;
    const faixas = (d.faixas || []).map((f) => { const g = Math.min(gasto, f.min); gasto -= g; return f.min - g; }).filter((m) => m > 0);
    return { d, faixas, cota: Math.max(0, (Number(d.previstoMin) || 0) - (d.estado === "hoje" ? Number(d.feitoMin) || 0 : 0)), linhas: [], continua: [], min: 0 };
  });
  const vazias = [];
  const por = (dia, x, m) => {
    const ult = x.onde[x.onde.length - 1];
    if (ult && ult.iso === dia.d.iso) ult.min += m;
    else {
      (x.onde.length ? dia.continua : dia.linhas).push(x);
      x.onde.push({ iso: dia.d.iso, min: m });
    }
    x.resta -= m; dia.min += m;
  };
  resto.forEach((dia, n) => dia.faixas.forEach((faixa, j) => {
    let livre = faixa;
    const maior = Math.max(...dia.faixas.slice(j), ...resto.slice(n + 1).map((x) => Math.max(0, ...x.faixas)));
    /* quanto deste tópico entra agora (0 = espera outra faixa) */
    const entra = (x) => {
      if (x.resta <= livre) return x.resta;
      if (x.ramos) {
        let m = 0;
        for (const r of x.ramos) { if (m + r > livre) break; m += r; }
        if (m) return m;
      }
      if (x.i.andamento || (x.onde.length && !x.ramos)) return livre >= Math.min(ED_PARTE_MIN, faixa) ? livre : 0;
      return livre === faixa && (x.ramos ? x.ramos[0] : x.resta) > maior ? livre : 0;
    };
    while (livre > 0 && dia.min < dia.cota) {
      const x = L.filter((y) => y.resta > 0 && y.onde.length).concat(L.filter((y) => !y.onde.length)).find((y) => entra(y) > 0);
      if (!x) break;
      const m = entra(x);
      if (dia.min && dia.min + m > dia.cota + 10 && dia.min >= dia.cota * 0.7) break;
      if (x.ramos) {
        let g = m;
        while (g > 0 && x.ramos.length) { if (x.ramos[0] <= g) g -= x.ramos.shift(); else { x.ramos[0] -= g; g = 0; } }
      }
      por(dia, x, m); livre -= m;
    }
    if (livre === faixa && faixa >= ED_PARTE_MIN) vazias.push({ dia, livre });
  }));
  L.filter((x) => x.resta > 0 && !x.onde.length).forEach((x) => {
    const v = vazias.filter((f) => f.livre && f.dia.min < f.dia.cota);
    if (v.reduce((a, f) => a + f.livre, 0) < x.resta) return;
    v.forEach((f) => { if (x.resta > 0) { por(f.dia, x, Math.min(x.resta, f.livre)); f.livre = 0; } });
  });
  const ordem = [], out = [];
  resto.forEach((dia) => {
    const ini = ordem.length, d = dia.d;
    dia.linhas.forEach((x) => ordem.push(x));
    out.push({ iso: d.iso, cod: d.cod, estado: d.estado, estudo: !!d.estudo, cotaMin: dia.cota, ini, fim: ordem.length, n: ordem.length - ini, min: dia.min,
      faixas: d.faixas || [], continua: dia.continua.map((x) => ({ i: x.i, min: x.onde.find((o) => o.iso === d.iso).min })) });
  });
  const sobraIni = ordem.length;
  L.forEach((x) => {
    if (!x.onde.length) ordem.push(x);
    /* quem coube inteiro num dia só não leva marca nenhuma */
    if (x.onde.length > 1 || (x.onde.length && x.resta > 0)) x.i.partes = x.onde; else delete x.i.partes;
  });
  return { dias: out, linhas: ordem.map((x) => x.i), sobraIni, sobra: ordem.length - sobraIni, sobraMin: L.reduce((a, x) => a + x.resta, 0) };
}
function edSemanaDeEstudo(hoje, diasDeEstudo, diario, previstoPorDia, metaMin) {
  const grade = edEhGrade(diasDeEstudo) ? diasDeEstudo : null;
  const sem = edSemanaCalendario(hoje);
  const estudo = edDiasDeEstudo(diasDeEstudo);
  const prev = previstoPorDia || {};
  const ini = new Date(sem.ini + "T00:00:00");
  const iso = (x) => x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0");
  const porDia = {};
  (diario || []).forEach((x) => {
    if (!x || !x.d || x.d === "?" || x.a === "pendente" || x.d < sem.ini || x.d > sem.fim) return;
    const g = porDia[x.d] || (porDia[x.d] = { m: 0, n: 0 });
    g.m += Number(x.m) || 0; g.n++;
  });
  const dias = [];
  for (let k = 0; k < 7; k++) {
    const d = new Date(ini); d.setDate(ini.getDate() + k);
    const cod = DIAS_SEMANA[d.getDay()], dt = iso(d);
    const e = estudo.indexOf(cod) >= 0;
    dias.push({
      cod, iso: dt, estudo: e,
      estado: dt === hoje ? "hoje" : dt < hoje ? "passado" : "futuro",
      previstoMin: e ? (prev[cod] || 0) : 0,
      feitoMin: (porDia[dt] || { m: 0 }).m, registros: (porDia[dt] || { n: 0 }).n,
    });
    if (grade) Object.assign(dias[k], { cabeMin: grade.min[cod] || 0, faixas: grade.faixas[cod] || [] });
  }
  const previstoTotal = dias.reduce((a, d) => a + d.previstoMin, 0);
  const meta = metaMin === undefined || metaMin === null ? previstoTotal : Math.max(0, Number(metaMin) || 0);
  const feito = dias.reduce((a, d) => a + d.feitoMin, 0);
  const falta = Math.max(0, meta - feito);
  const restantes = dias.filter((d) => d.estudo && d.iso >= hoje).map((d) => d.cod);
  /* (19.341.0) o tempo que os horários ainda têm até domingo */
  const livreMin = grade ? dias.filter((d) => d.iso >= hoje).reduce((a, d) => a + Math.max(0, d.cabeMin - (d.iso === hoje ? d.feitoMin : 0)), 0) : null;
  return {
    grade, livreMin, naoCabeMin: grade ? Math.max(0, falta - livreMin) : 0,
    semana: sem, dias, diasDeEstudo: estudo, metaMin: meta, feitoMin: feito,
    pct: meta ? Math.round((feito / meta) * 100) : null,
    faltaMin: falta,
    metaDiaMin: estudo.length ? Math.round(meta / estudo.length) : 0,
    diasRestantes: restantes.length, restantes,
    /* quanto por dia, nos dias de estudo que ainda restam (hoje incluso), para fechar a meta */
    porDiaNecessario: falta > 0 && restantes.length ? Math.ceil(falta / restantes.length) : (falta > 0 ? null : 0),
  };
}

/* ------------------------------------------------------------------
 * O MAPA DE CALOR — as últimas N semanas (da mais recente para a mais antiga), uma linha por semana de segunda a
 * domingo, nos MESMOS dias de estudo da agenda. Cada dia tem o tempo feito e um nível de 0 a 4:
 *   · escala "meta": quanto do que a agenda pede POR DIA (meta da semana ÷ dias de estudo): 0 nada · 1 menos da metade ·
 *     2 até 99% · 3 bateu (100% a 124%) · 4 125% ou mais;
 *   · escala "relativa" (sem meta, ou quando se olha só um assunto): em relação ao melhor dia do período: até 25%, 50%,
 *     75% e acima.
 * Dia futuro não tem nível. Semanas passadas comparam com a meta de HOJE (não há histórico de metas). "pendente" não conta.
 * ------------------------------------------------------------------ */
function edNivelDeCalor(min, ref, relativa) {
  if (!min || min <= 0) return 0;
  if (!ref) return 1;
  const r = min / ref;
  if (relativa) return r <= 0.25 ? 1 : r <= 0.5 ? 2 : r <= 0.75 ? 3 : 4;
  return r < 0.5 ? 1 : r < 1 ? 2 : r < 1.25 ? 3 : 4;
}
/* (19.77.0) A COR PELAS HORAS. A cor media "quanto da meta do dia" — e com uma meta de 54h/semana (7h41 por dia) que
 * ninguém seguia, 49 de 53 dias ficavam nos dois tons mais escuros e os dois mais claros nunca apareciam: o mapa dizia
 * "fracasso" todo dia. Agora a cor é das horas (nada · <1h · 1–2h · 2–4h · 4h+), que não mudam de sentido quando a
 * meta muda; bater a meta vira um ✓ à parte, com a meta DAQUELA semana. */
function edNivelHoras(min) {
  if (!min || min <= 0) return 0;
  return min < 60 ? 1 : min < 120 ? 2 : min < 240 ? 3 : 4;
}
/* opc.metasSemana = { "AAAA-MM-DD" (segunda): minutos } — a meta que valia em cada semana passada (das fotos do plano).
 * Sem ela, a semana passada usa a meta de hoje e fica marcada "aproximada". */
function edMapaDeCalor(hoje, diasDeEstudo, diario, opc) {
  const o = opc || {};
  const n = Math.max(1, Math.min(52, Number(o.semanas) || 8));
  const estudo = edDiasDeEstudo(diasDeEstudo);
  const porDia = {}, porDiaDisc = {}, porDiaQ = {};
  (diario || []).forEach((x) => {
    if (!x || !x.d || x.d === "?" || x.a === "pendente") return;
    const m = Number(x.m) || 0;
    porDia[x.d] = (porDia[x.d] || 0) + m;
    if (m && x.disc) { const pd = porDiaDisc[x.d] || (porDiaDisc[x.d] = {}); pd[x.disc] = (pd[x.disc] || 0) + m; }
    if (x.q && x.q.feitas > 0) { const q = porDiaQ[x.d] || (porDiaQ[x.d] = { feitas: 0, certas: 0 }); q.feitas += Number(x.q.feitas) || 0; q.certas += Number(x.q.certas) || 0; }
  });
  const metaMin = Math.max(0, Number(o.metaMin) || 0);
  const metas = o.metasSemana || {};
  const metaDia = estudo.length ? metaMin / estudo.length : 0;
  const grade = edEhGrade(diasDeEstudo) ? diasDeEstudo : null;
  const relativa = !!o.relativa || !metaDia;
  const ini0 = new Date(edSemanaCalendario(hoje).ini + "T00:00:00");
  const iso = (x) => x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0");
  const semanas = [];
  let maxDia = 0;
  for (let k = 0; k < n; k++) {
    const ini = new Date(ini0); ini.setDate(ini0.getDate() - 7 * k);
    const dias = [];
    for (let j = 0; j < 7; j++) {
      const d = new Date(ini); d.setDate(ini.getDate() + j);
      const dt = iso(d), cod = DIAS_SEMANA[d.getDay()];
      const futuro = dt > hoje;
      const feito = futuro ? 0 : porDia[dt] || 0;
      if (feito > maxDia) maxDia = feito;
      dias.push({ cod, iso: dt, estudo: estudo.indexOf(cod) >= 0, feitoMin: feito, nivel: 0, nivelMeta: 0, hoje: dt === hoje, futuro,
        porDisc: futuro ? {} : porDiaDisc[dt] || {}, q: futuro ? null : porDiaQ[dt] || null, bateu: false, falta: false });
    }
    const fim = new Date(ini); fim.setDate(ini.getDate() + 6);
    semanas.push({ ini: iso(ini), fim: iso(fim), dias, totalMin: dias.reduce((a, d) => a + d.feitoMin, 0), pct: null, metaMin: null, metaAprox: false });
  }
  const ref = relativa ? maxDia : metaDia;
  semanas.forEach((s, k) => {
    const daEpoca = metas[s.ini];
    s.metaMin = o.relativa ? null : (daEpoca != null ? daEpoca : metaMin) || null;
    s.metaAprox = !!(s.metaMin && k > 0 && daEpoca == null);
    s.dias.forEach((d) => {
      const mD = d.metaMin = edMetaDoDia(s.metaMin || 0, diasDeEstudo, d.cod);
      d.nivel = d.futuro ? 0 : edNivelHoras(d.feitoMin);
      d.nivelMeta = d.futuro ? 0 : edNivelDeCalor(d.feitoMin, grade && !relativa ? edMetaDoDia(metaMin, grade, d.cod) : ref, relativa);
      d.bateu = !d.futuro && d.estudo && mD > 0 && d.feitoMin >= mD;
      d.falta = !d.futuro && d.estudo && !d.feitoMin;
    });
    s.pct = s.metaMin ? Math.round((s.totalMin / s.metaMin) * 100) : null;
    const qs = s.dias.filter((d) => d.q);
    s.q = qs.length ? { feitas: qs.reduce((a, d) => a + d.q.feitas, 0), certas: qs.reduce((a, d) => a + d.q.certas, 0) } : null;
  });
  return { semanas, escala: relativa ? "relativa" : "meta", metaMin: relativa ? 0 : metaMin, metaDiaMin: relativa ? 0 : Math.round(metaDia), maxDiaMin: maxDia, diasDeEstudo: estudo };
}

/* (19.77.0) a meta de cada semana passada, das fotos do plano: para cada edital, a última foto até o domingo daquela
 * semana; soma dos editais. Semana sem foto nenhuma fica de fora (o mapa usa a de hoje e diz "aproximada"). */
function edMetasDasSemanas(snaps, ids, inis) {
  const out = {};
  const lista = (snaps || []).filter((x) => x && x.d && x.porSemana > 0 && (!ids || ids.indexOf(x.ed) >= 0));
  (inis || []).forEach((ini) => {
    const f = new Date(ini + "T00:00:00"); f.setDate(f.getDate() + 6);
    const fim = f.getFullYear() + "-" + String(f.getMonth() + 1).padStart(2, "0") + "-" + String(f.getDate()).padStart(2, "0");
    const ult = {};
    lista.forEach((x) => { if (x.d <= fim && (!ult[x.ed] || x.d >= ult[x.ed].d)) ult[x.ed] = x; });
    const ks = Object.keys(ult);
    if (ks.length) out[ini] = Math.round(ks.reduce((a, k) => a + ult[k].porSemana, 0));
  });
  return out;
}

/* (19.77.0) A LEITURA DO MAPA, em números que viram frases: média das últimas semanas fechadas, dias com estudo, tendência,
 * o dia da semana mais forte e o mais fraco, o dia de estudo que mais fica zerado, e quantas semanas bateram a meta. */
function edMapaLeitura(M) {
  const fechadas = (M && M.semanas ? M.semanas.slice(1) : []);
  const ult4 = fechadas.slice(0, 4);
  const media = (xs, f) => (xs.length ? Math.round(xs.reduce((a, x) => a + f(x), 0) / xs.length) : 0);
  const out = { semanasN: ult4.length, media: media(ult4, (s) => s.totalMin), diasMedia: ult4.length ? Math.round(ult4.reduce((a, s) => a + s.dias.filter((d) => d.feitoMin > 0).length, 0) / ult4.length * 10) / 10 : 0,
    ult2: null, tendencia: null, forte: null, fraco: null, zerado: null, meta: null, porDow: {} };
  if (ult4.length >= 4) {
    const u = media(ult4.slice(0, 2), (s) => s.totalMin), a = media(ult4.slice(2, 4), (s) => s.totalMin);
    out.ult2 = u;
    out.tendencia = edTendencia(u, a, ult4[0].totalMin);
  }
  const ordem = M && M.semanas && M.semanas[0] ? M.semanas[0].dias.map((d) => d.cod) : [];
  ordem.forEach((c) => { out.porDow[c] = 0; });
  (M && M.semanas ? M.semanas : []).forEach((s) => s.dias.forEach((d) => { if (!d.futuro) out.porDow[d.cod] = (out.porDow[d.cod] || 0) + d.feitoMin; }));
  const comEstudo = ordem.filter((c) => (M.diasDeEstudo || []).indexOf(c) >= 0);
  const base = comEstudo.length ? comEstudo : ordem;
  if (base.length && fechadas.some((s) => s.totalMin > 0)) {
    const ord = base.slice().sort((x, y) => out.porDow[y] - out.porDow[x]);
    out.forte = { cod: ord[0], min: out.porDow[ord[0]] };
    out.fraco = { cod: ord[ord.length - 1], min: out.porDow[ord[ord.length - 1]] };
    let pior = null;
    base.forEach((c) => {
      /* só semanas em que houve estudo: as semanas antes de começar não dizem nada sobre o dia */
      const ativas = fechadas.filter((s) => s.totalMin > 0);
      const nz = ativas.filter((s) => s.dias.some((d) => d.cod === c && d.estudo && !d.feitoMin)).length;
      if (!pior || nz > pior.n) pior = { cod: c, n: nz, t: ativas.length };
    });
    if (pior && pior.n * 2 >= pior.t && pior.t >= 2) out.zerado = pior;
  }
  const comMeta = fechadas.filter((s) => s.pct !== null);
  if (comMeta.length) out.meta = { n: comMeta.filter((s) => s.pct >= 100).length, t: comMeta.length };
  return out;
}

/* ------------------------------------------------------------------
 * PANORAMA POR DISCIPLINA
 * A pergunta que o painel não respondia: "qual matéria pesada eu ainda não
 * toquei?". Progresso médio esconde isso — 40% do plano feito pode ser
 * 100% das leves e 0% da que vale 15% da prova.
 * ------------------------------------------------------------------ */
/* O PAINEL DOS RAMOS DE UMA DISCIPLINA. Uma linha por ramo de cada tópico da disciplina, em ordem de RELEVÂNCIA
 * ABSOLUTA: peso da disciplina × peso do tópico × parte do ramo no tópico (o quanto aquele pedaço vale na prova). Assim
 * um ramo de assunto pesado vem antes de assunto leve, mesmo que o assunto pesado tenha muitos ramos. O progresso é
 * PONDERADO pela relevância (estudar o ramo que mais vale conta mais), não pela contagem.
 * filtro: "todos" | "pendentes" (a estudar) | "pulados". (19.268.0) a revisão é do tópico: não há ramo "vencido". */
function edPainelRamos(plano, disciplina, filtro) {
  const itens = ((plano && plano.itens) || []).filter((i) => i.disciplina === disciplina);
  const totalBruto = itens.reduce((a, i) => a + (i.bruto || 0), 0) || 1;
  const todas = [];
  itens.filter((i) => i.ramos && i.ramos.length).forEach((i) => {
    i.ramos.forEach((r) => {
      const relevancia = (i.bruto || 0) * r.share;
      todas.push({
        topico: i.nome, topicoChave: i.chave, item: i, ramo: r, relevancia,
        relPct: Math.round((relevancia / totalBruto) * 1000) / 10,
        estado: r.pulado ? "pulado" : r.revisado ? "revisado" : r.feito ? "feito" : "pend",
        ordem: i.linha,
      });
    });
  });
  todas.sort((a, b) => b.relevancia - a.relevancia || a.ordem - b.ordem || a.ramo.linha - b.ramo.linha);
  const soma = (f) => todas.filter(f).reduce((a, x) => a + x.relevancia, 0);
  const totalRel = soma((x) => !x.ramo.pulado) || 1;
  const f = filtro || "todos";
  const linhas = todas.filter((x) => f === "pendentes" ? (!x.ramo.feito && !x.ramo.pulado) : f === "pulados" ? x.ramo.pulado : true);
  const topicos = [];
  itens.filter((i) => i.ramos && i.ramos.length).forEach((i) => topicos.push({
    nome: i.nome, total: i.ramosTotal, feitos: i.ramosFeitos, vencidos: i.ramosVencidos, chave: i.chave }));
  return {
    disciplina, linhas, topicos,
    total: todas.length,
    feitos: todas.filter((x) => x.ramo.feito).length,
    pendentes: todas.filter((x) => !x.ramo.feito && !x.ramo.pulado).length,
    pulados: todas.filter((x) => x.ramo.pulado).length,
    vencidos: todas.filter((x) => x.ramo.venceu).length,
    revisados: todas.filter((x) => x.ramo.revisado).length,
    pctFeito: Math.round((soma((x) => x.ramo.feito) / totalRel) * 100),
    pctRevisado: Math.round((soma((x) => x.ramo.revisado) / totalRel) * 100),
    proximo: todas.find((x) => !x.ramo.feito) || null,
  };
}

/* (19.71.0) O RISCO DE CORTE DA DISCURSIVA, para o painel de riscos e para o relatório do Raio-X.
 * Mede o que dá para medir: a COBERTURA das disciplinas em que ela cai (ponderada pela fatia delas), contra o mínimo; o
 * treino de escrita das últimas 4 semanas; e o "corrigida só para os N primeiros", que transforma a objetiva em disputa
 * de classificação. null = edital sem discursiva cadastrada. */
function edRiscoDiscursiva(plano, editalId) {
  const dc = plano && plano.discursivaCfg;
  if (!dc || !(dc.pontos > 0)) return null;
  const nomes = (dc.disciplinas || []).map((x) => String(x).toLowerCase());
  const pan = panoramaDisciplinas(plano).filter((d) => nomes.indexOf(d.nome.toLowerCase()) >= 0);
  const pesoT = pan.reduce((a, d) => a + (d.fatia || 0), 0);
  const cobertura = pan.length ? Math.round(pan.reduce((a, d) => a + d.pesoFeito * (d.fatia || 0), 0) / (pesoT || 1)) : 0;
  const minPct = dc.minimo ? (dc.minimo.tipo === "pct" ? dc.minimo.valor : null) : null;
  /* treino de escrita: semanas (segunda-feira ISO) marcadas como feitas, nas 4 últimas */
  let treinos = 0, semanasSem = null;
  try {
    const v = JSON.parse(localStorage.getItem("eac_disc_treino") || "{}") || {};
    const marc = Object.keys((v[editalId] || {})).filter((k) => v[editalId][k]).sort();
    if (typeof edSemanaCalendario === "function") {
      const hoje = new Date();
      const iniDe = (d) => edSemanaCalendario(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0")).ini;
      const ult4 = [0, 1, 2, 3].map((k) => { const d = new Date(hoje); d.setDate(d.getDate() - 7 * k); return iniDe(d); });
      treinos = ult4.filter((k) => marc.indexOf(k) >= 0).length;
      const ult = marc[marc.length - 1];
      semanasSem = ult ? ult4.indexOf(ult) : null;
      if (ult && semanasSem < 0) semanasSem = 4;
    }
  } catch (e) {}
  const abaixo = minPct !== null && cobertura < minPct;
  const apertado = !abaixo && minPct !== null && cobertura < minPct + 10;
  const share = plano.discursiva && plano.discursiva.s != null ? plano.discursiva.s : Math.round(dc.pontos / ((dc.objetiva || 0) + dc.pontos) * 100);
  return { pontos: dc.pontos, objetiva: dc.objetiva || null, share, minPct, minimo: dc.minimo || null, cobertura, disciplinas: pan.map((d) => d.nome),
    linhas: dc.linhas || null, corrigida: dc.corrigida || 0, treinos, semanasSem, abaixo, apertado, semTreino: treinos === 0 };
}

function panoramaDisciplinas(plano) {
  const porNome = new Map();
  plano.itens.forEach((i) => {
    if (!porNome.has(i.disciplina))
      porNome.set(i.disciplina, { nome: i.disciplina, peso: i.disciplinaPeso, itens: [] });
    porNome.get(i.disciplina).itens.push(i);
  });
  const totalBruto = plano.peso.total || 1;
  const lista = [...porNome.values()].map((d) => {
    const bruto = d.itens.reduce((a, i) => a + i.bruto, 0);
    const feitos = d.itens.filter((i) => i.feito);
    const revs = d.itens.filter((i) => i.revisado);
    const intocados = d.itens.filter((i) => !i.feito);
    /* o número que importa: quanto do PESO desta disciplina ainda não foi
       tocado. Contar tópicos empata "Ordem social" com "Lei de Responsabilidade
       Fiscal", e a prova não empata. */
    const pesoIntocado = intocados.reduce((a, i) => a + i.bruto, 0);
    return {
      nome: d.nome, peso: d.peso, itens: d.itens,
      total: d.itens.length, feitos: feitos.length, revisados: revs.length,
      intocados: intocados.length,
      altaIntocada: intocados.filter((i) => i.faixa === "alta").length,
      /* a fatia EXATA (questões do edital) quando o plano a tem — a mesma que a agenda usa em "vale N% da prova" */
      bruto, fatia: plano.fatiaExata && plano.fatia && plano.fatia[d.nome] != null ? plano.fatia[d.nome] : Math.round((bruto / totalBruto) * 100),
      pesoFeito: Math.round((d.itens.reduce((a, i) => a + i.bruto * edCredito(i), 0) / (bruto || 1)) * 100),
      pesoRevisado: Math.round((d.itens.reduce((a, i) => a + i.bruto * edCreditoRev(i), 0) / (bruto || 1)) * 100),
      /* lacuna = fatia da prova ainda não estudada. É a régua da ordenação:
         não adianta ordenar por fatia se a disciplina já está pronta. */
      /* (19.304.0) na MESMA régua da fatia: "vale 6% · falta 35%" não existe (a lacuna vinha do peso dos tópicos) */
      lacuna: Math.round((plano.fatiaFina && plano.fatiaFina[d.nome] != null ? plano.fatiaFina[d.nome] / 100 : bruto / totalBruto) * (pesoIntocado / (bruto || 1)) * 100),
    };
  });
  lista.sort((a, b) => (b.lacuna - a.lacuna) || (b.fatia - a.fatia));
  return lista;
}

/* Os tópicos de maior peso que continuam intocados, em qualquer disciplina.
 * É a lista que responde "o que eu não posso deixar de estudar". */
function lacunasCriticas(plano, n) {
  return plano.itens
    .filter((i) => !i.feito && i.faixa === "alta")
    .sort((a, b) => b.bruto - a.bruto)
    .slice(0, n || 8);
}

function semanaAtual(plano) {
  return (plano.fila || []).filter((i) => i.semana === 1);
}

function horasTexto(min) {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? h + "h" + (m ? String(m).padStart(2, "0") : "") : m + "min";
}

/* Semanas inteiras entre hoje e a prova. Conta para baixo: 6 dias que
 * sobram não viram "1 semana" no planejamento, viram folga. */
function semanasAte(prova, hoje) {
  if (!prova) return null;
  const fim = new Date(prova + "T00:00:00");
  if (isNaN(fim)) return null;
  /* mesma correção de edSituacao: dias de CALENDÁRIO. Sem zerar a hora,
   * uma prova daqui a 14 dias virava 13 depois do meio-dia — e 13 dias
   * são uma semana no planejamento, contra as duas que a pessoa contou.
   * O zeramento respeita o formato: "AAAA-MM-DD" é meia-noite LOCAL. */
  const ini = (typeof hoje === "string" && /^\d{4}-\d{2}-\d{2}$/.test(hoje))
    ? new Date(hoje + "T00:00:00")
    : (() => { const d = hoje ? new Date(hoje) : new Date();
               return new Date(d.getFullYear(), d.getMonth(), d.getDate()); })();
  const dias = Math.round((fim - ini) / 86400000);
  return { dias, semanas: Math.max(0, Math.floor(dias / 7)) };
}

/* ------------------------------------------------------------------
 * CORREÇÃO AUTOMÁTICA
 * Mesma regra da bancada de cartões: só o que é mecânico. Decidir o peso
 * de um tópico é juízo e fica com a IA ou com o usuário.
 * ------------------------------------------------------------------ */

/* "1.1 Princípios fundamentais" -> "Princípios fundamentais". A numeração
 * do edital serve ao edital; na lista ela só rouba espaço da tela e faz
 * dois tópicos iguais parecerem diferentes. */
const ED_NUM_RE = /^(\d+(?:\.\d+)*)[).\-–—]?\s+(?=\S)/;
function temNumeracaoEdital(raw) {
  return String(raw || "").split(/\r?\n/).some((l) => {
    const m = l.trim().match(ED_RAMO_RE) || l.trim().match(ED_TOP_RE) || l.trim().match(ED_DISC_RE);
    return !!m && ED_NUM_RE.test(m[1]);
  });
}
function tirarNumeracaoEdital(raw) {
  return String(raw || "").split(/\r?\n/).map((l) => {
    const s = l.trim();
    const mr = s.match(ED_RAMO_RE), mt = s.match(ED_TOP_RE), md = s.match(ED_DISC_RE);
    if (mr) return "++ " + mr[1].replace(ED_NUM_RE, "");
    if (mt) return "+ " + mt[1].replace(ED_NUM_RE, "");
    if (md) return "@ " + md[1].replace(ED_NUM_RE, "");
    return l;
  }).join("\n");
}

/* Marcador solto ("-", "*", "•") vira "+", que é a forma canônica. */
function temMarcadorTorto(raw) {
  return String(raw || "").split(/\r?\n/).some((l) => /^\s*[\-*·•]\s+\S/.test(l));
}
function normalizarMarcadores(raw) {
  return String(raw || "").split(/\r?\n/)
    .map((l) => l.replace(/^(\s*)[\-*·•](\s+)/, "$1+$2")).join("\n");
}

function temPesoFaltando(raw) {
  const r = lerEdital(raw);
  return r.disciplinas.some((d) => d.topicos.some((t) => t.herdado));
}

/* A IA usou o peso padrão em TODAS as disciplinas: foi o que aconteceu no
 * edital real (17 disciplinas, todas com 3). Como a prioridade é peso da
 * disciplina × peso do tópico, a disciplina sai da conta e a "priorização"
 * vira um empate geral. Formalmente válido, praticamente inútil — o mesmo
 * tipo de defeito do cartão preso à prova de origem. */
function temPesosIguais(raw) {
  const r = typeof raw === "string" ? lerEdital(raw) : raw;
  if (!r.disciplinas || r.disciplinas.length < 3) return false;
  const p = r.disciplinas[0].peso;
  return r.disciplinas.every((d) => d.peso === p);
}

function edDetectores(raw) {
  const acesos = [];
  if (temNumeracaoEdital(raw)) acesos.push("numeracao");
  if (temMarcadorTorto(raw)) acesos.push("marcador");
  if (temPesoFaltando(raw)) acesos.push("peso_faltando");
  if (temPesosIguais(raw)) acesos.push("pesos_iguais");
  return acesos;
}

const ED_CORRECOES = [
  [temMarcadorTorto, normalizarMarcadores],
  [temNumeracaoEdital, tirarNumeracaoEdital],
];

function edCorrecaoDeTudo(raw) {
  const aplicadas = [];
  let txt = raw;
  for (let volta = 0; volta < 3; volta++) {
    let mexeu = false;
    ED_CORRECOES.forEach(([detecta, corrige]) => {
      if (!detecta(txt)) return;
      const novo = corrige(txt);
      if (novo === txt) return;
      txt = novo; mexeu = true;
      if (!aplicadas.includes(corrige)) aplicadas.push(corrige);
    });
    if (!mexeu) break;
  }
  if (!aplicadas.length) return null;
  const tudo = (t0) => aplicadas.reduce((acc, f) => f(acc), t0);
  Object.defineProperty(tudo, "name",
    { value: aplicadas.map((f) => f.name).join(" + ") });
  return tudo;
}

/* ------------------------------------------------------------------
 * DIAGNÓSTICO DO PLANEJAMENTO
 *
 * Diferente do diagnóstico técnico: aqui não se procura defeito de FORMATO,
 * e sim impropriedade de PLANEJAMENTO. Um edital pode estar impecavelmente
 * escrito e ainda assim descrever um plano que não decide nada — foi o que
 * aconteceu com as 17 disciplinas empatadas em peso 3.
 *
 * O app aponta; quem corrige é a IA ou o usuário. Julgar que Auditoria vale
 * mais que Direito Civil exige conhecer o concurso, e isso o app não sabe.
 * ------------------------------------------------------------------ */
function diagnosticoPlano(r, plano) {
  const achados = [];
  const add = (id, grave, msg, dado) => achados.push({ id, grave, msg, dado });
  const discs = (r.disciplinas || []).filter((d) => !d.inativa);
  const itens = (plano && plano.itens) || [];
  const pesoTotal = (plano && plano.peso && plano.peso.total) || 1;
  /* OPTATIVA SEM ESCOLHA: as duas opções contam e o plano é provisório */
  edEscolhasPendentes(r).forEach((g) => add("escolha_pendente", false,
    '"' + g.nome + '" é de escolha (' + g.opcoes.join(" ou ") + ") e você ainda não escolheu: as " + g.opcoes.length
    + " estão contando juntas na fatia da prova e na agenda. Escolha uma para o plano deixar de ser provisório."));

  /* o texto é o prompt (ou tem nomes de exemplo dele): nada do que vem abaixo vale a pena calcular */
  const susp = edTextoSuspeito(null, r);
  if (susp && susp.tipo === "prompt") {
    add("texto_e_o_prompt", true, "O texto do edital é o PROMPT para a IA, não o edital nem a resposta dela. Os exemplos do prompt "
      + "(\"Nome da disciplina\", Português, Direito Financeiro…) não são do seu concurso. Apague o texto, copie o prompt, "
      + "cole-o numa IA junto com o edital e traga de volta só a resposta.");
    return achados;
  }
  if (susp && susp.tipo === "modelo")
    add("nome_de_modelo", true, "O plano tem nomes de EXEMPLO do prompt como se fossem do edital: " + susp.nomes.slice(0, 4).join(", ")
      + ". Isso não veio do seu concurso — troque ou apague essas linhas.");

  const qual = edQualidadeLeitura(r);
  ((r && r.achados) || []).filter((a) => a.tipo === "escolha_suspeita").forEach((a) => add("escolha_suspeita", false,
    '"| escolha: ' + a.txt + '" parece o nome de um bloco (ou tem opções demais), não uma escolha entre disciplinas: o app NÃO a '
    + "considerou e manteve todas as disciplinas desse grupo no plano. Se elas são obrigatórias, tire o \"| escolha:\" das linhas."));
  if (qual.rep.length)
    add("disciplina_repetida", true, "Disciplina(s) escrita(s) mais de uma vez: " + qual.rep.map((g) => g.nome + " (" + g.vezes + "×)").join(", ")
      + ". Cada bloco conta à parte: a fatia da prova sai inflada e os tópicos ficam divididos. Use \"Unir as repetidas\" na bancada.");
  if (qual.sem.length)
    add("sem_topico", false, "Disciplina(s) sem nenhum tópico: " + qual.sem.map((g) => g.nome).join(", ")
      + ". Sem tópicos ela não entra no plano — ou o conteúdo ficou de fora, ou a linha \"@\" sobrou.");

  if (!discs.length) return achados;

  if (temPesosIguais(r))
    add("pesos_iguais", true,
      "Todas as " + discs.length + " disciplinas estão com peso " + discs[0].peso
      + ". Como a prioridade é peso da disciplina × peso do tópico, a disciplina "
      + "sai da conta e a ordenação vira quase um empate.");

  /* fatia de cada disciplina na prova — é o número que o usuário não vê no
   * texto e que muda completamente a leitura do plano */
  const fatia = {};
  discs.forEach((d) => {
    const meus = itens.filter((i) => i.disciplina === d.nome);
    fatia[d.nome] = { pct: Math.round((meus.reduce((a, i) => a + i.bruto, 0)
      / pesoTotal) * 100), n: meus.length, peso: d.peso };
  });
  const dominante = Object.keys(fatia).filter((k) => fatia[k].pct >= 25);
  dominante.forEach((k) => add("dominante", false,
    '"' + k + '" sozinha representa ' + fatia[k].pct + "% do peso do plano, "
    + "com " + fatia[k].n + " tópicos. Confira se isso corresponde à prova ou se "
    + "a disciplina foi detalhada demais em relação às outras."));

  /* muitos tópicos com peso baixo, ou poucos com peso alto: sinal de que a
   * granularidade da divisão está desigual entre disciplinas */
  const media = discs.reduce((a, d) => a + d.topicos.length, 0) / discs.length;
  discs.forEach((d) => {
    if (d.topicos.length === 1)
      add("uma_linha", false, '"' + d.nome + '" tem um único tópico — '
        + "provavelmente o conteúdo dela não foi dividido.");
    else if (d.topicos.length > media * 2.5)
      add("granular", false, '"' + d.nome + '" tem ' + d.topicos.length
        + " tópicos, muito acima da média de " + Math.round(media)
        + ". Se os outros forem divididos no mesmo detalhe, a ordem muda.");
  });

  const semPeso = itens.filter((i) => {
    const d = discs.find((x) => x.nome === i.disciplina);
    const t0 = d && d.topicos.find((x) => x.nome === i.nome);
    return t0 && t0.herdado;
  });
  if (semPeso.length) add("sem_peso", true, semPeso.length
    + " tópico(s) entraram sem peso e valem 3 por padrão — um palpite "
    + "disfarçado de escolha.");

  /* O motivo GENÉRICO é pior que o motivo ausente: ele silencia o detector
   * de motivo faltando e passa a impressão de que a informação existe. E a
   * culpa é do prompt — a frase "não localizei em provas anteriores" foi
   * oferecida por ele como saída de emergência, e a IA a usou em 60% dos
   * casos do edital real. Quem oferece a saída fácil colhe a saída fácil. */
  /* Cuidado com abreviaturas curtas: a primeira versão trazia "n\/?a\b" e ele
   * casava com o "na" de "caiu NA última prova" — o detector acusava 21 de 21
   * onde o certo era 19. Padrão curto demais acha o que não existe. */
  const RE_MOTIVO_VAZIO = /n[ãa]o\s+(localizei|sei|encontrei|consta)|sem\s+informa[çc]|desconhec|^n\/a$|not\s+found/i;
  const genericos = itens.filter((i) => i.motivo && RE_MOTIVO_VAZIO.test(i.motivo));
  if (genericos.length && genericos.length >= itens.length * 0.3)
    add("motivo_generico", false, genericos.length + " de " + itens.length
      + ' tópicos repetem uma justificativa genérica ("' + genericos[0].motivo.slice(0, 40)
      + '..."). O campo está preenchido, mas não informa nada — e isso desliga o '
      + "aviso de motivo faltando. Vale pedir à IA só os que ela consegue justificar.");

  const semMotivo = itens.filter((i) => !i.motivo);
  if (semMotivo.length > itens.length * 0.5)
    add("sem_motivo", false, semMotivo.length + " de " + itens.length
      + " tópicos não dizem POR QUE têm aquele peso. Sem o motivo não dá para "
      + "conferir o julgamento nem revisá-lo depois.");

  /* nomes repetidos entre disciplinas: costuma ser o mesmo assunto contado
     duas vezes, o que infla artificialmente a fatia de uma delas */
  const vistos = {};
  itens.forEach((i) => {
    const k = i.nome.toLowerCase().trim();
    if (vistos[k] && vistos[k] !== i.disciplina)
      add("repetido", false, 'O tópico "' + i.nome + '" aparece em "'
        + vistos[k] + '" e em "' + i.disciplina + '".');
    else vistos[k] = i.disciplina;
  });

  /* Colisão de prioridade: um tópico que a banca cobrou, dentro de uma
   * disciplina de peso baixo, fica atrás de um tópico irrelevante de uma
   * disciplina de peso alto. É consequência de multiplicar os dois pesos, e
   * o app não pode decidir sozinho — mas pode mostrar o caso concreto. */
  const marcados = itens.filter((i) => i.motivo
    && /caiu|cobrad|cai em|toda prova/i.test(i.motivo));
  if (marcados.length) {
    const pior = marcados.reduce((m, i) => (i.bruto < m.bruto ? i : m), marcados[0]);
    const acimaDele = itens.filter((i) => i.bruto > pior.bruto
      && (!i.motivo || RE_MOTIVO_VAZIO.test(i.motivo))).length;
    if (acimaDele >= itens.length * 0.25)
      add("colisao", false, '"' + pior.nome.slice(0, 46) + '" caiu em prova mas está '
        + "atrás de " + acimaDele + " tópicos sem histórico conhecido, porque a "
        + 'disciplina dele ("' + pior.disciplina + '") tem peso baixo. Se o assunto '
        + "importa mais que a disciplina, suba o peso do tópico.");
  }

  const longos = itens.filter((i) => i.nome.length > 90);
  if (longos.length) add("longo", false, longos.length
    + " tópico(s) têm nome muito comprido — costumam ser vários assuntos numa "
    + "linha só, o que impede pesar cada um.");

  if (plano && plano.fora && plano.fora.length)
    add("nao_cabe", true, plano.fora.length + " de " + itens.length
      + " tópicos não cabem nas " + plano.semanas + " semanas até a prova. "
      + "Seriam necessárias cerca de " + plano.horasNecessarias + "h por semana "
      + "para cobrir tudo.");

  if (!r.cfg.prova) add("sem_data", true,
    "O plano não tem data de prova, então não há como saber o que cabe.");

  return achados;
}

/* =====================================================================
 * OS ACHADOS DA REVISÃO — uma fonte só (Y1)
 *
 * "Procurar erros no plano" e a lista abaixo do editor diziam coisas parecidas em dois lugares, com critérios e textos
 * próprios; a revisão com a IA, por sua vez, não sabia o que o app já tinha achado. Aqui o diagnóstico de PLANEJAMENTO
 * (diagnosticoPlano) e os problemas de LEITURA (linhas ignoradas, numeração, marcadores) viram uma lista só, e cada item diz
 * QUEM o resolve:
 *   "app"  — o app corrige sozinho (fix: numeracao | marcador | unir | tirar_prompt), com a confirmação de sempre;
 *   "voce" — depende de uma decisão da pessoa (data, horas, qual optativa, que tópico é de que disciplina…);
 *   "ia"   — é julgamento de peso/motivo: entra no pedido à IA.
 * Puro: não grava nada, não traduz (itens novos trazem chave+params; os do diagnóstico já vêm com a frase).
 * ===================================================================== */
const ED_ACHADO_QUEM = {
  texto_e_o_prompt: "app", disciplina_repetida: "app", numeracao: "app", marcador: "app", ramo_e_topico: "app",
  pesos_iguais: "ia", sem_peso: "ia", sem_motivo: "ia", motivo_generico: "ia", colisao: "ia",
};
const ED_ACHADO_FIX = { texto_e_o_prompt: "tirar_prompt", disciplina_repetida: "unir", numeracao: "numeracao", marcador: "marcador", ramo_e_topico: "tirar_ramo_topico" };
const ED_FIXES = {
  numeracao: tirarNumeracaoEdital, marcador: normalizarMarcadores, unir: edUnirRepetidas, tirar_prompt: edTirarPrompt,
  /* (19.264.0) ramo que repete outro tópico do edital (a função mora em ramos.js) */
  tirar_ramo_topico: function edTirarRamosQueSaoTopicos(raw) { return typeof edTirarRamosTopico === "function" ? edTirarRamosTopico(raw) : raw; },
};
function edFixDe(id) { return ED_FIXES[id] || null; }

function edAchadosDeRevisao(raw, r, plano) {
  const texto = raw === undefined || raw === null ? "" : String(raw);
  const lido = r || lerEdital(texto);
  const marca = (a, extra) => Object.assign({ chave: null, params: null, linha: null }, a,
    { quem: ED_ACHADO_QUEM[a.id] || "voce", fix: ED_ACHADO_FIX[a.id] || null }, extra || {});
  const base = diagnosticoPlano(lido, plano).map((a) => {
    const qual = a.id === "disciplina_repetida" || a.id === "sem_topico" ? edQualidadeLeitura(lido) : null;
    const linha = a.id === "disciplina_repetida" ? (qual.rep[0] && qual.rep[0].linhas[1]) || null
      : a.id === "sem_topico" ? (qual.sem[0] && qual.sem[0].linhas[0]) || null : null;
    return marca(a, { linha });
  });
  /* o texto É o prompt: nada mais vale a pena dizer (o diagnóstico já devolveu só isso) */
  if (base.some((a) => a.id === "texto_e_o_prompt")) return base;
  const extra = [];
  const ign = ((lido && lido.achados) || []).filter((a) => a.tipo === "linha_ignorada");
  if (ign.length) extra.push(marca({ id: "linha_ignorada", grave: true, msg: null, chave: "ed_crit_ignorada" },
    { params: { n: ign.length }, linha: ign[0].linha || null }));
  if (texto && temNumeracaoEdital(texto)) extra.push(marca({ id: "numeracao", grave: false, msg: null, chave: "ed_crit_numeracao" }));
  if (texto && temMarcadorTorto(texto)) extra.push(marca({ id: "marcador", grave: false, msg: null, chave: "ed_crit_marcador" }));
  /* (19.264.0) ramo que repete OUTRO tópico do edital (o assunto estudado e contado duas vezes): o app tira a linha "++";
   * o ramo com estudo marcado não é tirado sozinho — o aviso diz onde está, para a pessoa decidir no editor de ramos */
  if (typeof ramRamosQueSaoTopicos === "function") {
    let rt = [];
    try { rt = ramRamosQueSaoTopicos(lido, typeof edProgresso !== "undefined" ? edProgresso : null); } catch (e) { rt = []; }
    const sem = rt.filter((x) => !x.estudado), com = rt.filter((x) => x.estudado);
    if (sem.length) extra.push(marca({ id: "ramo_e_topico", grave: false, msg: null, chave: "ed_crit_ramo_topico" },
      { params: { n: sem.length, r: sem[0].ramo, t: sem[0].topico }, linha: sem[0].linha || null }));
    if (com.length) extra.push(marca({ id: "ramo_e_topico_estudado", grave: false, msg: null, chave: "ed_crit_ramo_topico_est" },
      { params: { n: com.length, r: com[0].ramo, t: com[0].topico, o: com[0].topicoDoRamo }, linha: com[0].linha || null }));
  }
  const ordem = { app: 0, voce: 1, ia: 2 };
  return extra.concat(base).map((a, i) => ({ a, i }))
    .sort((x, y) => (Number(y.a.grave) - Number(x.a.grave)) || (ordem[x.a.quem] - ordem[y.a.quem]) || (x.i - y.i))
    .map((x) => x.a);
}

/* O QUE VAI NO PEDIDO À IA (Y3): o que é julgamento de peso/motivo e o que é divisão de tópicos. Decisão da pessoa (data, horas,
 * qual optativa, nome de exemplo) e conserto mecânico do app NÃO vão: a IA não decide isso. */
const ED_ACHADO_IA_EXTRA = { uma_linha: 1, granular: 1, longo: 1, repetido: 1, dominante: 1, sem_topico: 1 };
function edAchadoParaIA(a) { return !!a && (a.quem === "ia" || !!ED_ACHADO_IA_EXTRA[a.id]); }
function edAchadosParaIA(lista) { return (lista || []).filter(edAchadoParaIA); }

/* o resumo de uma linha: quantos, quantos graves, e quantos de cada tipo de solução */
function edResumoAchados(lista) {
  const l = lista || [];
  const por = { app: 0, voce: 0, ia: 0 };
  l.forEach((a) => { por[a.quem] = (por[a.quem] || 0) + 1; });
  return { total: l.length, graves: l.filter((a) => a.grave).length, por };
}

/* Os ramos de um tópico, lidos do texto do edital ([] se não houver ou se o tópico não existir). */
function edRamosDoTopico(texto, disciplina, topico) {
  const r = lerEdital(texto);
  const d = r.disciplinas.find((x) => edNormalizar(x.nome) === edNormalizar(disciplina));
  const tp = d && d.topicos.find((x) => edNormalizar(x.nome) === edNormalizar(topico));
  return tp ? (tp.ramos || []).map((x) => Object.assign({}, x)) : [];
}

/* Troca TODOS os ramos de um tópico pela lista dada e devolve { texto, ramos, avisos } — ou null se o tópico
 * não existe. O resto do texto (cabeçalho, blocos, fase 2, comentários, outros tópicos) não é tocado.
 * ramos: [{ nome, peso?, nota? }] na ordem desejada; nome vazio sai; nome repetido sai (fica o primeiro);
 * peso 1..5 (ou "12q"); sem peso = igual aos irmãos. */
function edEditarRamos(texto, disciplina, topico, ramos) {
  const r = lerEdital(texto);
  const d = r.disciplinas.find((x) => edNormalizar(x.nome) === edNormalizar(disciplina));
  const tp = d && d.topicos.find((x) => edNormalizar(x.nome) === edNormalizar(topico));
  if (!tp) return null;
  const avisos = [];
  const vistos = new Set(), lista = [];
  (ramos || []).forEach((x) => {
    const nome = String((x && x.nome) || "").replace(/\s*::\s*/g, " - ").replace(/\s+/g, " ").trim();
    if (!nome) { avisos.push({ tipo: "sem_nome" }); return; }
    const id = edRamoId(nome);
    if (!id || vistos.has(id)) { avisos.push({ tipo: "repetido", nome }); return; }
    vistos.add(id);
    const bruto = x.peso === undefined || x.peso === null ? "" : String(x.peso).trim();
    const ach = [];
    const pr = bruto === "" ? { peso: 3, herdado: true } : edPeso(bruto, ach, 0);
    if (ach.length) avisos.push({ tipo: "peso", nome, txt: bruto });
    lista.push({ id, nome, peso: pr.peso, herdado: !!pr.herdado, abs: pr.abs || null, unidade: pr.unidade || "",
      nota: String((x && x.nota) || "").replace(/\s*::\s*/g, " - ").trim() });
  });
  const eol = /\r\n/.test(texto) ? "\r\n" : "\n";
  const linhas = String(texto).split(/\r?\n/);
  const i = tp.linha - 1;
  /* a região dos ramos: depois da linha do tópico, linhas em branco e "++" até a primeira outra coisa */
  let fim = i + 1;
  while (fim < linhas.length && (!linhas[fim].trim() || ED_RAMO_RE.test(linhas[fim].trim()))) fim++;
  const restoDaRegiao = linhas.slice(i + 1, fim).filter((l) => !ED_RAMO_RE.test(l.trim()));
  const novo = linhas.slice(0, i + 1).concat(edLinhasRamos({ ramos: lista }), restoDaRegiao, linhas.slice(fim));
  return { texto: novo.join(eol), ramos: lista, avisos };
}

/* As linhas "++" de um tópico, como foram lidas (peso só quando a pessoa o escreveu; sem peso nem nota, só o nome). */
function edLinhasRamos(tp) {
  return ((tp && tp.ramos) || []).map((rm) => {
    const partes = [rm.nome];
    const peso = rm.abs > 0 ? String(rm.abs) + (rm.unidade === "p" ? "p" : "q") : String(rm.peso);
    if (!rm.herdado || rm.nota) partes.push(rm.herdado ? "" : peso);
    if (rm.nota) partes.push(rm.nota);
    return "++ " + partes.join(" :: ");
  });
}

/* Devolve o texto canônico a partir da estrutura — é o que permite o
 * usuário mexer no peso pela tabela e o editor acompanhar. */
function edParaTexto(r) {
  const L = [];
  const c = r.cfg || {};
  const cab = [];
  if (c.concurso) cab.push(c.concurso);
  if (c.prova) cab.push("prova: " + c.prova);
  if (c.horas) cab.push("horas: " + c.horas);
  /* a ESCOLHA das optativas também volta para o texto (senão a primeira reescrita de rotina a apagaria) */
  if (edEscolhasTexto(c.escolhas)) cab.push("escolhas: " + edEscolhasTexto(c.escolhas));
  if (cab.length) { L.push("# " + cab.join(" | ")); }
  /* A SEGUNDA FASE TEM DE VOLTAR PARA O TEXTO.
   * Este arquivo é reescrito em operações de rotina — colar plano
   * corrigido, incluir disciplina à mão. Sem estas linhas, a data de
   * janeiro e todos os marcadores evaporavam na primeira delas, sem
   * aviso nenhum: o plano da discursiva simplesmente deixava de existir
   * e a pessoa só descobriria em dezembro. */
  if (c.fase2 && c.fase2.prova) {
    const c2 = ["fase 2: " + (c.fase2.nome || "2ª fase")];
    c2.push("prova: " + c.fase2.prova);
    if (c.fase2.horas) c2.push("horas: " + c.fase2.horas);
    L.push("# " + c2.join(" | "));
  }
  /* (19.56.0) a discursiva volta para o texto junto com o cabeçalho, como a fase 2 */
  if (c.discursiva) L.push(edLinhaDiscursiva(c.discursiva));
  /* (19.256.0) a ficha do concurso também volta (senão a primeira reescrita de rotina a apagaria) */
  if (c.ficha && typeof gcLinhaFicha === "function" && typeof gcFichaVazia === "function" && !gcFichaVazia(c.ficha)) L.push(gcLinhaFicha(c.ficha));
  if (cab.length) L.push("");

  /* OS BLOCOS COM MÍNIMO TAMBÉM TÊM DE VOLTAR.
   *
   * Mesmo defeito da fase 2, e descoberto do mesmo jeito: escrevendo um
   * edital de SEFAZ e mandando o texto ida e volta. As linhas "&"
   * sumiam na primeira reescrita de rotina — colar plano corrigido,
   * incluir disciplina — e com elas a nota mínima por bloco, que é a
   * informação que decide ELIMINAÇÃO. Um plano que perde o mínimo passa
   * a otimizar pontos totais num concurso onde dá para ser cortado com
   * nota alta.
   *
   * Cada bloco é escrito ANTES da primeira disciplina dele, que é onde
   * ele estava. */
  const blocoDe = {};
  (r.blocos || []).forEach((b) => {
    (b.disciplinas || []).forEach((nome) => {
      if (blocoDe[nome] === undefined) blocoDe[nome] = b;
    });
  });
  let blocoAberto = null;

  (r.disciplinas || []).forEach((d) => {
    const bl = blocoDe[d.nome];
    if (bl && bl !== blocoAberto) {
      blocoAberto = bl;
      const m = bl.minimo || {};
      const valor = m.tipo === "pct" ? m.valor + "%" : String(m.valor);
      L.push("& " + bl.nome + (m.valor != null ? " | minimo: " + valor : ""));
    }
    /* O PESO EM QUESTÕES é o número real da prova; o 1..5 é derivado
     * dele. Escrever o derivado apagava a fonte: "20q" virava "3", e a
     * fatia da prova voltava a ser estimativa — sem nada avisando que a
     * precisão tinha ido embora. */
    const peso = (d.abs > 0)
      ? (String(d.abs) + (d.unidade === "p" ? "p" : "q"))
      : d.peso;
    L.push("@ " + d.nome + " :: " + peso + (d.escolha ? " | escolha: " + d.escolha : ""));
    d.topicos.forEach((t) => {
      /* o marcador vai no FIM do terceiro campo, como foi lido. Um tópico
       * marcado sem motivo ganha o campo só para carregar a marca. */
      let m = t.motivo || "";
      if (t.fase2) {
        const p = (t.pesoF2 && t.pesoF2 !== t.peso) ? String(t.pesoF2) : "";
        m = (m ? m + " " : "") + "!d" + p;
      }
      L.push("+ " + t.nome + " :: " + t.peso + (m ? " :: " + m : ""));
      edLinhasRamos(t).forEach((x) => L.push(x));
    });
    L.push("");
  });
  return L.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

/* =====================================================================
 * O QUE MUDA AO COLAR UM PLANO CORRIGIDO
 *
 * Colar substitui o edital inteiro. A pergunta única de antes ("perdeu N
 * tópicos, continuar?") escondia o risco maior: o progresso é guardado por
 * "disciplina›tópico", então um tópico que só mudou de NOME leva junto a
 * marca de estudado — e a pessoa não vê isso acontecer. Meses de leitura
 * viram zero sem uma linha de aviso.
 *
 * Esta função não decide nada. Ela lista o que vai mudar, separando o que
 * é ajuste do que é perda.
 * ===================================================================== */
/* TRAZER DE VOLTA O QUE NÃO TEM HERDEIRO.
 *
 * Conserto mecânico, e só mecânico: cada tópico sem herdeiro volta para
 * a SUA disciplina, com o peso e o motivo que tinha. Não há juízo aqui —
 * decidir se um tópico merece existir é da pessoa ou da IA; recolocar uma
 * linha que se perdeu numa reescrita é aritmética de texto.
 *
 * Volta no FIM da disciplina, não na posição original: a ordem do texto
 * não é a ordem do estudo (quem ordena é o peso), e tentar adivinhar o
 * lugar certo produziria uma inserção errada com cara de acerto. No fim,
 * fica visível que aquilo foi recolocado. */
function edRecolocarPerdidos(txtNovo, perdidos, txtAntigo) {
  const faltam = (perdidos || []).filter((x) => x && x.semHerdeiro);
  if (!faltam.length) return { texto: txtNovo, postos: 0, semDisciplina: [] };

  /* o peso e o motivo originais, para a linha voltar inteira */
  const A = lerEdital(txtAntigo || "");
  const orig = {};
  A.disciplinas.forEach((d) => d.topicos.forEach((tp) => {
    orig[(d.nome + "›" + tp.nome).toLowerCase()] = tp;
  }));

  const porDisc = {};
  const semDisciplina = [];
  faltam.forEach((x) => { (porDisc[x.d] = porDisc[x.d] || []).push(x); });

  const linhas = String(txtNovo || "").split(/\r?\n/);
  const saida = [];
  let discAtual = "";
  let postos = 0;
  const despejar = () => {
    if (!discAtual || !porDisc[discAtual]) return;
    porDisc[discAtual].forEach((x) => {
      const tp = orig[(x.d + "›" + x.t).toLowerCase()] || {};
      const peso = tp.peso == null ? 3 : tp.peso;
      const motivo = String(tp.motivo || "").trim();
      saida.push("+ " + x.t + " :: " + peso + (motivo ? " :: " + motivo : ""));
      edLinhasRamos(tp).forEach((l) => saida.push(l));
      postos++;
    });
    delete porDisc[discAtual];
  };
  linhas.forEach((l) => {
    const eDisc = /^\s*@/.test(l);
    const eBloco = /^\s*&/.test(l);
    /* o despejo acontece ANTES da próxima disciplina ou bloco: pôr
     * depois jogaria o tópico na disciplina errada, que é exatamente o
     * tipo de erro silencioso que este conserto existe para evitar */
    if (eDisc || eBloco) despejar();
    if (eDisc) {
      const m = l.match(/^\s*@\s*(.+)$/);
      const nome = m ? m[1].split("::")[0].trim() : "";
      discAtual = nome;
    }
    saida.push(l);
  });
  despejar();

  /* disciplina que não existe mais no texto novo: o tópico não tem onde
   * voltar, e inventar a disciplina seria decidir por quem cola */
  Object.keys(porDisc).forEach((d) => {
    porDisc[d].forEach((x) => semDisciplina.push(x));
  });

  return { texto: saida.join("\n"), postos, semDisciplina };
}

/* ------------------------------------------------------------------
 * QUEM HERDOU O TÓPICO QUE SUMIU
 *
 * A conferência compara nomes exatos. Isso torna INVISÍVEL a diferença
 * entre as duas coisas mais diferentes que podem acontecer numa revisão
 * de plano:
 *
 *   · "Cassação, anulação, revogação e convalidação" virou quatro linhas
 *     — nada se perdeu, ao contrário: agora dá para pesar cada uma;
 *   · "Improbidade administrativa" simplesmente não está mais lá.
 *
 * As duas apareciam como "some", e a tela dizia só o número. Diante de
 * "107 tópicos somem" não há decisão possível: aceitar arrisca perder
 * conteúdo, recusar joga fora uma revisão inteira. O número sem a lista
 * transforma uma conferência em um impasse.
 *
 * Aqui cada sumiço procura um HERDEIRO na mesma disciplina, por três
 * regras, da mais forte para a mais fraca. Nenhuma delas decide nada —
 * o app continua só mostrando, e quem escolhe é quem estudou.
 * ------------------------------------------------------------------ */
function edNormalizar(s) {
  return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

/* palavras curtas e de ligação não contam para a semelhança: duas linhas
 * que só compartilham "de", "da" e "e" não têm nada em comum */
const ED_VAZIAS = new Set(["a", "as", "o", "os", "um", "uma", "de", "do", "da",
  "dos", "das", "em", "no", "na", "nos", "nas", "ao", "aos", "e", "ou", "que",
  "se", "por", "pelo", "pela", "para", "com", "sem", "seus", "suas", "sua"]);

/* PLURAL NÃO É OUTRA PALAVRA. "Taxas de juros nominal, efetiva..." virou
 * "Taxa de juros nominal", e sem tirar o "s" final as duas não têm
 * palavra nenhuma em comum na cabeça da frase. Corte grosseiro de
 * propósito: aqui basta aproximar, e um radicalizador de verdade erraria
 * em nomes próprios e siglas. */
function edRadical(w) {
  return w.length > 4 && /s$/.test(w) ? w.slice(0, -1) : w;
}

function edPalavras(s) {
  return edNormalizar(s).split(" ")
    .filter((w) => w.length > 2 && !ED_VAZIAS.has(w))
    .map(edRadical);
}

/* As PARTES de um nome composto. "Concessão, permissão e autorização"
 * são três itens de uma lista, e é como lista que a revisão os trata. */
function edPartesDoNome(s) {
  return edNormalizar(s).split(/,| e | ou |;|:/)
    .map((x) => x.trim()).filter(Boolean);
}

function edHerdeirosDe(nomeAntigo, candidatos) {
  const velho = edNormalizar(nomeAntigo);
  const pv = edPalavras(nomeAntigo);
  const achados = [];
  (candidatos || []).forEach((novo) => {
    const n = edNormalizar(novo);
    if (!n || !velho) return;
    /* 1. O NOVO COMEÇA COM O VELHO. "Conceito" → "Conceito de agente
     *    público": é o caso de quem desambiguou um nome genérico. */
    if (n.indexOf(velho + " ") === 0) {
      achados.push({ nome: novo, como: "prefixo", forca: 3 });
      return;
    }
    /* 2. O VELHO CONTÉM O NOVO. "Cassação, anulação, revogação e
     *    convalidação" → "Cassação": é a divisão de uma linha composta,
     *    o caso mais comum numa revisão. */
    if ((" " + velho + " ").indexOf(" " + n + " ") >= 0) {
      achados.push({ nome: novo, como: "parte", forca: 3 });
      return;
    }
    if (!pv.length) return;
    const pnLista = edPalavras(novo);
    const pn = new Set(pnLista);
    const svelho = new Set(pv);
    const juntas = pv.filter((w) => pn.has(w)).length;

    /* 3. O NOVO CABE DENTRO DO VELHO.
     *
     * Esta é a medida que faltava, e a que estava invertida. Contar
     * quanto do VELHO aparece no novo mede RENOMEAÇÃO; um pedaço de uma
     * lista de sete itens cobre um sétimo do nome antigo e some da
     * conta. O que identifica uma divisão é o contrário: quase toda
     * palavra do pedaço já estava no todo.
     *
     * "Taxa de juros nominal" tem três palavras, e as três estão em
     * "Taxas de juros nominal, efetiva, equivalente, real e aparente". */
    const dentro = pnLista.length
      ? pnLista.filter((w) => svelho.has(w)).length / pnLista.length : 0;
    if (dentro >= 0.5) {
      achados.push({ nome: novo, como: "parte", forca: 2 + dentro });
      return;
    }

    /* 4. O NOVO COMEÇA POR UM ITEM DA LISTA VELHA.
     *
     * "Concessão, permissão e autorização" virou "Concessão de serviço
     * público": só uma das três palavras do novo estava no velho, e
     * mesmo assim é claramente o mesmo assunto — porque a palavra é a
     * CABEÇA da frase e era um item da lista. */
    const cabeca = pnLista[0];
    if (cabeca && edPartesDoNome(nomeAntigo)
        .some((parte) => edPalavras(parte).indexOf(cabeca) === 0)) {
      achados.push({ nome: novo, como: "item", forca: 1.5 });
      return;
    }

    /* 5. PALAVRAS EM COMUM, para renomeações que não encaixam em nenhuma
     *    das anteriores. Metade das palavras do NOME ANTIGO é o limiar:
     *    abaixo disso vira coincidência. */
    if (juntas / pv.length >= 0.5) {
      achados.push({ nome: novo, como: "parecido", forca: juntas / pv.length });
    }
  });
  achados.sort((a, b) => b.forca - a.forca);

  /* SÓ OS QUE CHEGAM PERTO DO MELHOR.
   *
   * "Finanças públicas" achava três herdeiros: a linha certa e mais
   * "Advocacia pública" e "Defensoria Pública", que só compartilham a
   * palavra "públicas". O mesmo com "Distrito Federal" aparecendo como
   * parente de "Processo legislativo federal".
   *
   * O erro não era a regra e sim a tolerância: o ruído SEMPRE veio mais
   * fraco que o acerto (2,5 contra 3,0). Um candidato fraco ao lado de
   * um forte não é uma alternativa a considerar, é uma palavra comum
   * repetida — e mostrá-lo faz duvidar do que está certo ao lado.
   *
   * Quando não há nenhum forte, os fracos ficam: aí eles são a única
   * pista, e a tela diz "provavelmente". */
  const melhor = achados.length ? achados[0].forca : 0;
  return achados.filter((x) => x.forca >= melhor - 0.4).slice(0, 3);
}

/* =====================================================================
 * (19.58.0) CONSERTAR O TEXTO COLADO
 *
 * Dois jeitos de a resposta da IA chegar quebrada, os dois vistos no uso real:
 *  1. COPIADA DA TELA, não do texto: o chat desenha "#" como título (o sinal some), "+" como marcador ("* "), e as
 *     linhas "++", "@" e "&" grudam no fim da anterior. Lido assim, vira zero disciplinas.
 *  2. O MÍNIMO NA LINHA DA DISCIPLINA ("@ Português :: 10q | minimo: 10"): o app não lê — e perde até o "10q". O jeito
 *     certo é um bloco só dela ("& Português | minimo: 10"), que vai para o fim (senão as disciplinas seguintes cairiam
 *     dentro dele).
 * Só mexe no que reconhece; um texto já certo volta igual (a função é idempotente).
 * ===================================================================== */
function edConsertarColagem(txt) {
  const orig = String(txt || "");
  const out = { texto: orig, mudou: false, linhas: 0, cabecalho: 0, topicos: 0, semMais: 0, barras: 0, minimos: [] };
  if (!orig.trim()) return out;
  let L = orig.replace(/\r\n?/g, "\n").split("\n");
  /* (19.294.0) "\+ Tópico", "\# Concurso": a barra que alguns chats põem para o sinal não virar lista nem título */
  L = L.map((l) => {
    if (!/^\s*\\[#@&+=*\-]/.test(l)) return l;
    out.barras++;
    return l.replace(/^(\s*)\\(?=[#@&+=*\-])/, "$1").replace(/^(\s*\+)\\(?=\+)/, "$1");
  });
  const temMais = L.some((l) => /^\s*\+/.test(l));
  const renderizado = !temMais && L.some((l) => /^\s*[*•\-]\s+\S[^\n]*::/.test(l) || /\s(?:@|\+\+)\s+[^:\n]+::/.test(l));
  if (renderizado) {
    const N = [];
    /* separa "x @ Disc :: 4q" e "x ++ Ramo :: 5" e "x & Bloco | minimo: 30" — só quando o pedaço tem a cara da linha */
    const separar = (linha, re, cara) => {
      const pcs = linha.split(re), r = [];
      pcs.forEach((pc, i) => { if (i > 0 && cara(pc, r[r.length - 1])) r.push(pc); else if (r.length) r[r.length - 1] += " " + pc; else r.push(pc); });
      return r;
    };
    /* "& Conhecimentos Básicos" é bloco; "P & Q", "P & D" dentro de um motivo não (letra solta de um lado ou do outro) */
    const ehBloco = (pc, antes) => /^&\s+[A-ZÀ-Ý][A-Za-zÀ-ÿ]{2,}/.test(pc) && !/(?:^|\s)[A-Za-z]$/.test(antes || "")
      && !/::/.test(pc.replace(/\s@\s[\s\S]*$/, ""));
    L.forEach((l0) => {
      let l = l0.replace(/\*\*/g, "");
      let pcs = separar(l, /\s+(?=@\s)/, (pc) => /^@\s+[^:]+::/.test(pc));
      pcs = [].concat(...pcs.map((x) => separar(x, /\s+(?=&\s)/, ehBloco)));
      pcs = [].concat(...pcs.map((x) => separar(x, /\s+(?=\+\+\s)/, (pc) => /^\+\+\s+[^:]+::/.test(pc))));
      out.linhas += pcs.length - 1;
      pcs.forEach((pc) => {
        if (/^\s*[*•\-]\s+\S/.test(pc)) { out.topicos++; pc = pc.replace(/^\s*[*•\-]\s+/, "+ "); }
        N.push(pc.replace(/\s+$/, ""));
      });
    });
    /* as linhas em branco entre tópicos eram só o espaçamento da tela */
    L = N.filter((l, i) => l.trim() || (N[i + 1] !== undefined && /^\s*[#@&]/.test(N[i + 1])));
  } else if (L.some((l) => /^\s*[*•]\s+\S[^\n]*::/.test(l))) {
    /* (19.59.2) "*" no lugar do "+" com os "++" já certos (a IA trocou só o marcador do tópico). Antes, um "++" no texto
     * bastava para o conserto achar que estava tudo no formato — e o edital era gravado com 133 tópicos em "*" e uma
     * linha em branco entre cada um. */
    L = L.map((l) => { if (/^\s*[*•]\s+\S[^\n]*::/.test(l)) { out.topicos++; return l.replace(/^\s*[*•]\s+/, "+ "); } return l; });
    L = L.filter((l, i) => l.trim() || !(/^\s*\+/.test(L[i - 1] || "") && /^\s*\+/.test(L[i + 1] || "")));
  }
  /* (19.294.0) O TÓPICO SEM SINAL NENHUM. Copiado da tela, o "+ " vira marcador de lista e some de vez, enquanto "++", "@", "&"
   * e "=" ficam (não são lista): o edital da Receita chegou assim na virada e foi lido com 0 tópicos. Sem nenhum tópico com
   * sinal, a linha "Nome :: peso" que vem depois de uma "@" só pode ser tópico. */
  if (L.some((l) => /^\s*@/.test(l)) && !L.some((l) => /^\s*(?:\+(?!\+)|[\-*·•]\s)/.test(l))) {
    let dentro = false;
    L = L.map((l) => {
      if (/^\s*@/.test(l)) { dentro = true; return l; }
      if (!dentro || !/^\s*[^\s#@&+=*·•\-|][^\n]*?::\s*\d/.test(l)) return l;
      out.semMais++;
      return "+ " + l.trim();
    });
    if (out.semMais) L = L.filter((l, i) => l.trim() || !(/^\s*\+/.test(L[i - 1] || "") && /^\s*\+/.test(L[i + 1] || "")));
  }
  /* o cabeçalho sem "#": a primeira linha com "| prova:"/"| horas:", a "discursiva |", a "ficha |" e a "fase 2:" */
  if (!L.some((l) => /^\s*#/.test(l))) {
    let cab = false;
    L = L.map((l) => {
      if (!cab && /^[^@&+\s][^\n]*\|\s*(?:prova|previsto|horas)\s*:/i.test(l)) { cab = true; out.cabecalho++; return "# " + l.trim(); }
      if (/^\s*(?:discursiva\s*\||ficha\s*\||fase\s*2\s*:)/i.test(l)) { out.cabecalho++; return "# " + l.trim(); }
      return l;
    });
  }
  /* o mínimo na linha "@": vira um bloco só da disciplina, no fim */
  const pre = [], itens = [];
  let atual = null;
  L.forEach((l) => {
    if (/^\s*&/.test(l)) { atual = null; itens.push({ amp: true, linhas: [l] }); return; }
    if (/^\s*@/.test(l)) { atual = { linhas: [l] }; itens.push(atual); return; }
    if (atual) atual.linhas.push(l);
    else if (itens.length) itens[itens.length - 1].linhas.push(l);
    else pre.push(l);
  });
  const movidos = [];
  itens.forEach((it) => {
    if (it.amp) return;
    const m = it.linhas[0].match(/^(\s*@[^|]*?)\s*\|\s*m[ií]nimo\s*:\s*([^|]+?)\s*(\|.*)?$/i);
    if (!m) return;
    it.linhas[0] = m[1] + (m[3] ? " " + m[3].trim() : "");
    it.movido = true;
    const nome = (m[1].match(/^\s*@\s*(.+?)\s*(?:::|$)/) || [])[1] || "";
    movidos.push({ it, nome, min: m[2].trim() });
    out.minimos.push(nome);
  });
  if (movidos.length) {
    const fica = itens.filter((it) => !it.movido);
    /* um "&" que perdeu todas as disciplinas sai junto */
    const res = [];
    fica.forEach((it, i) => {
      if (it.amp) {
        let k = i + 1, tem = false;
        while (k < fica.length && !fica[k].amp) { tem = true; k++; }
        if (!tem) return;
      }
      res.push(...it.linhas);
    });
    movidos.forEach((x) => {
      while (res.length && !res[res.length - 1].trim()) res.pop();
      res.push("& " + x.nome + " | minimo: " + x.min, ...x.it.linhas);
    });
    L = pre.concat(res);
  }
  const texto = L.join("\n").replace(/\n{3,}/g, "\n\n");
  out.mudou = texto !== orig.replace(/\r\n?/g, "\n");
  out.texto = out.mudou ? texto : orig;
  return out;
}

/* a frase do que foi consertado (para o aviso); "" quando nada mudou */
function edConsertoTexto(c) {
  if (!c || !c.mudou) return "";
  const p = [];
  if (c.linhas) p.push(t("ed_conserto_linhas", { n: c.linhas }));
  if (c.topicos) p.push(t("ed_conserto_topicos", { n: c.topicos }));
  if (c.semMais) p.push(t("ed_conserto_mais", { n: c.semMais }));
  if (c.barras) p.push(t("ed_conserto_barras", { n: c.barras }));
  if (c.cabecalho) p.push(t("ed_conserto_cab"));
  if (c.minimos.length) p.push(t("ed_conserto_min", { d: c.minimos.join(", ") }));
  return t("ed_conserto_feito", { l: p.join("; ") });
}

function edCompararColagem(txtAntes, txtDepois, progresso) {
  const A = lerEdital(txtAntes || "");
  const D = lerEdital(txtDepois || "");
  const suspeito = edTextoSuspeito(null, D);
  const prog = progresso || {};

  const chaves = (r) => {
    const m = {};
    r.disciplinas.forEach((d) =>
      d.topicos.forEach((tp) => { m[(d.nome + "›" + tp.nome).toLowerCase()] = { d: d.nome, t: tp.nome }; }));
    return m;
  };
  const kA = chaves(A), kD = chaves(D);

  const somem = Object.keys(kA).filter((k) => !(k in kD));
  const surgem = Object.keys(kD).filter((k) => !(k in kA));

  /* CADA SUMIÇO PROCURA UM HERDEIRO, só entre os que SURGIRAM na mesma
   * disciplina: comparar com o plano novo inteiro acharia "herdeiro" em
   * tópicos que já existiam antes e não têm relação nenhuma com este. */
  const novosPorDisc = {};
  surgem.forEach((k) => {
    const x = kD[k];
    (novosPorDisc[x.d] = novosPorDisc[x.d] || []).push(x.t);
  });
  const somemDetalhe = somem.map((k) => {
    const x = kA[k];
    const herdeiros = edHerdeirosDe(x.t, novosPorDisc[x.d] || []);
    return { d: x.d, t: x.t, herdeiros,
             /* "orfao" aqui é no sentido de sem herdeiro — diferente do
              * "orfaos" abaixo, que é progresso marcado sem dono */
             semHerdeiro: herdeiros.length === 0,
             marcado: !!prog[k] };
  });
  const semHerdeiro = somemDetalhe.filter((x) => x.semHerdeiro);
  const herdados = somemDetalhe.filter((x) => !x.semHerdeiro);

  /* a linha que importa: progresso marcado que deixa de ter dono */
  const orfaos = somem.filter((k) => prog[k]).map((k) => kA[k]);

  const pesoA = {}, pesoD = {};
  A.disciplinas.forEach((d) => { pesoA[d.nome.toLowerCase()] = { n: d.nome, p: d.peso }; });
  D.disciplinas.forEach((d) => { pesoD[d.nome.toLowerCase()] = { n: d.nome, p: d.peso }; });
  const pesosMudam = Object.keys(pesoA)
    .filter((k) => k in pesoD && pesoA[k].p !== pesoD[k].p)
    .map((k) => ({ nome: pesoA[k].n, de: pesoA[k].p, para: pesoD[k].p }));

  const discSomem = A.disciplinas.filter((d) => !(d.nome.toLowerCase() in pesoD)).map((d) => d.nome);
  const discSurgem = D.disciplinas.filter((d) => !(d.nome.toLowerCase() in pesoA)).map((d) => d.nome);

  const ignoradas = D.achados.filter((a) => a.tipo === "linha_ignorada").length;

  return {
    topicosAntes: Object.keys(kA).length,
    topicosDepois: Object.keys(kD).length,
    discAntes: A.disciplinas.length,
    discDepois: D.disciplinas.length,
    somem: somem.map((k) => kA[k]),
    surgem: surgem.map((k) => kD[k]),
    /* a lista inteira, com o provável destino de cada um */
    somemDetalhe,
    /* os dois grupos que a tela precisa separar: o que virou outra coisa
     * e o que não tem para onde ter ido */
    herdados,
    semHerdeiro,
    orfaos,
    pesosMudam,
    discSomem,
    discSurgem,
    ignoradas,
    /* "grave" é o que não se desfaz colando de novo: progresso perdido.
     * Tópico a menos é uma escolha; marca de estudado sumindo é um dano. */
    grave: orfaos.length > 0,
    vazio: Object.keys(kD).length === 0,
    /* "prompt" | "modelo" | "cru" | null — o que o texto colado parece ser, quando não é uma resposta da IA */
    suspeito: suspeito ? suspeito.tipo : null,
  };
}

/* =====================================================================
 * ACOMPANHAMENTO — um bloco, três perguntas
 *
 * O painel antigo mostrava "PARA COBRIR TUDO: 163h30" como a barra maior e
 * mais colorida da tela. Esse número é só
 *
 *     minutos pendentes ÷ semanas até a prova
 *
 * e portanto descreve a DISTÂNCIA ATÉ A PROVA, não o seu estudo: o mesmo
 * edital pede 164 h/semana com a prova em 13 dias e 5 h/semana com a prova
 * em 6 meses. Ele aparecia três vezes (barra, rótulo e caixa de aviso),
 * enquanto a informação que decide — onde você chega no ritmo real — já
 * estava calculada e nunca era mostrada.
 *
 * Aqui as três perguntas ficam separadas e cada resposta aparece UMA vez:
 *   1. quanto da prova eu já cubro?      (por PESO, não por contagem)
 *   2. em que ritmo eu estou?            (fez × meta × o que a agenda pede)
 *   3. onde isso me leva no dia da prova? (projeção — a única acionável)
 * ===================================================================== */

/* Projeção honesta: gasta o orçamento de minutos percorrendo a FILA na
 * ordem de prioridade, que é como o plano realmente funciona. Somar peso
 * médio daria um número mais bonito e errado. */
function projetarCobertura(plano, minutosPorSemana) {
  if (!plano || !plano.semanas || !minutosPorSemana) return null;
  let orcamento = minutosPorSemana * plano.semanas;
  const pesoTotal = (plano.peso && plano.peso.total) || 0;
  if (!pesoTotal) return null;

  let pesoGanho = 0, topicos = 0;
  const pendentes = plano.itens
    .filter((i) => !i.feito)
    .slice()
    .sort((a, b) => b.bruto - a.bruto);
  for (const i of pendentes) {
    if (orcamento < i.minutos) break;
    orcamento -= i.minutos;
    pesoGanho += i.bruto;
    topicos++;
  }
  const jaFeito = (plano.peso && plano.peso.feito) || 0;
  return {
    topicos: plano.feitos + topicos,
    pesoPct: Math.round(((jaFeito + pesoGanho) / pesoTotal) * 100),
    sobra: pendentes.length - topicos,
    /* o menor peso que entrou e o maior que ficou de fora. Serve para o
     * teste provar que a fila de prioridade foi respeitada de verdade, em
     * vez de inferir isso de um limiar percentual — que e chute, e que me
     * deixou passar duas sabotagens. */
    menorDentro: topicos ? pendentes[topicos - 1].bruto : null,
    maiorFora: topicos < pendentes.length ? pendentes[topicos].bruto : null,
  };
}

function acompanhamento(plano, diario, metaMin) {
  const r = ritmoDoPlano(plano, diario);
  const peso = plano.peso || { total: 0, pctFeito: 0, pctRevisado: 0 };

  /* a agenda desta semana é o que o app de fato pede — é a meta real, e é
   * comparável com o que a pessoa fez */
  const agendaMin = plano.porSemana || 0;
  const meta = metaMin || agendaMin;

  return {
    /* 1. cobertura — sempre por peso, com a contagem como legenda */
    cobertura: {
      pesoEstudado: peso.pctFeito,
      pesoRevisado: peso.pctRevisado,
      topicosFeitos: plano.feitos,
      topicosTotal: plano.total,
      semanas: plano.semanas,
    },
    /* 2. ritmo */
    ritmo: {
      fezMin: r.observadoMin,
      semanasComRegistro: r.semanasComRegistro,
      metaMin: meta,
      agendaMin,
      /* Sem registro não se inventa média — e "média de 1 semana com 0min"
       * NÃO é registro. Enquanto a condição era só semanasComRegistro > 0,
       * a linha do ritmo anunciava "fez 0min/semana (média de 1 semana)"
       * enquanto a projeção logo abaixo dizia "sem registro de estudo".
       * Dois blocos da mesma tela discordando sobre o mesmo fato. */
      medivel: r.semanasComRegistro > 0 && r.observadoMin > 0,
    },
    /* 3. projeção — só existe com registro, senão é chute com cara de dado */
    projecao: (r.semanasComRegistro > 0 && r.observadoMin > 0)
      ? projetarCobertura(plano, r.observadoMin) : null,
    projecaoMeta: meta ? projetarCobertura(plano, meta) : null,
    /* 4. o alerta, no rodapé: é aviso, nunca meta */
    fora: {
      n: plano.fora.length,
      pesoPct: plano.peso && plano.peso.total
        ? Math.round((plano.fora.reduce((a, i) => a + i.bruto, 0) / plano.peso.total) * 100)
        : 0,
      horasParaTudo: r.necessarioMin ? Math.round(r.necessarioMin / 60) : null,
    },
  };
}

/* =====================================================================
 * INCLUIR E EXCLUIR DISCIPLINA À MÃO
 *
 * Tudo acontece NO TEXTO do edital, como o peso editável e as horas já
 * faziam. Estado que não está no texto é estado que diverge da tela — foi
 * o que aconteceu quando o campo de horas e o controle deslizante
 * brigavam, e não vou repetir isso guardando disciplina em outro lugar.
 * ===================================================================== */

/* "Direito Tributário :: 4 :: cai muito" → { nome, peso, motivo } */
function edLerLinhaTopico(linha) {
  const p = String(linha).replace(/^\s*[+\-*]\s*/, "").split("::").map((x) => x.trim());
  const nome = p[0] || "";
  const peso = p[1] !== undefined && p[1] !== "" ? Number(p[1]) : null;
  return {
    nome,
    peso: (peso && peso >= 1 && peso <= 5) ? peso : 3,
    motivo: p[2] || "",
  };
}

function edIncluirDisciplina(texto, nome, peso, linhasTopicos) {
  const limpo = String(nome || "").trim();
  if (!limpo) return { erro: "sem_nome" };

  const r = lerEdital(texto || "");
  if (r.disciplinas.some((d) => d.nome.toLowerCase() === limpo.toLowerCase()))
    return { erro: "repetida", nome: limpo };

  const tops = String(linhasTopicos || "").split("\n")
    .map((l) => l.trim()).filter(Boolean).map(edLerLinhaTopico)
    .filter((tp) => tp.nome);
  /* disciplina sem tópico não entra na agenda nem na conta do peso: seria
   * um item invisível que a pessoa jura ter cadastrado */
  if (!tops.length) return { erro: "sem_topicos" };

  const p = Math.max(1, Math.min(5, Number(peso) || 3));
  const bloco = ["@ " + limpo + " :: " + p]
    .concat(tops.map((tp) => "+ " + tp.nome + " :: " + tp.peso
      + (tp.motivo ? " :: " + tp.motivo : "")));

  const base = String(texto || "").replace(/\s*$/, "");
  const novo = (base ? base + "\n" : "") + bloco.join("\n") + "\n";
  return { texto: novo, nome: limpo, peso: p, topicos: tops.length };
}

/* Excluir tira a disciplina DO PLANO — e só do plano.
 *
 * O diário de estudos não é mexido: ele é o histórico do que você fez, e
 * histórico não se reescreve porque o plano mudou. As marcas de estudado
 * também ficam guardadas: a chave é "disciplina›tópico", então se a
 * disciplina voltar um dia, o que já estava marcado volta com ela. Apagar
 * seria destruir informação para não ganhar nada.
 *
 * A função devolve as contas para que a confirmação possa dizer o que
 * realmente acontece, em vez de um "tem certeza?" genérico. */
function edExcluirDisciplina(texto, nome, progresso) {
  const alvo = String(nome || "").trim().toLowerCase();
  if (!alvo) return { erro: "sem_nome" };

  const r = lerEdital(texto || "");
  const d = r.disciplinas.find((x) => x.nome.toLowerCase() === alvo);
  if (!d) return { erro: "nao_achou", nome };

  const prog = progresso || {};
  const chaves = d.topicos.map((tp) => (d.nome + "›" + tp.nome).toLowerCase());
  const marcados = chaves.filter((c) => prog[c]);

  /* recorta o bloco no texto: da linha "@ nome" até a próxima "@" */
  const linhas = String(texto || "").split("\n");
  const ini = linhas.findIndex((l) =>
    /^\s*@/.test(l) && l.replace(/^\s*@\s*/, "").split("::")[0].trim().toLowerCase() === alvo);
  if (ini < 0) return { erro: "nao_achou", nome };
  let fim = ini + 1;
  while (fim < linhas.length && !/^\s*@/.test(linhas[fim])) fim++;
  linhas.splice(ini, fim - ini);

  return {
    texto: linhas.join("\n"),
    nome: d.nome,
    topicos: d.topicos.length,
    marcados: marcados.length,
    chaves,
    peso: d.peso,
  };
}

/* (19.336.0) O PESO DE QUEM ACABOU DE ENTRAR.
 *
 * Incluir uma disciplina encolhe a fatia de todas as outras. A conta de antes subia o peso das OUTRAS para devolver a
 * fatia, mas a escala vai só até 5: a de peso 4 virava 5 e empatava com a mais importante, a de peso 5 não tinha para
 * onde subir, e a proporção entre elas se perdia. O que vale é a RAZÃO entre os pesos: baixar só o da que entrou dá o
 * mesmo efeito, com a proporção das outras intacta e sem tocar em peso que pode ter vindo do edital.
 *
 * Só compara e sugere; quem aplica é a pessoa. As fatias são as do plano (montarPlano), as mesmas que as telas mostram.
 * Devolve { nome, de, para, fatia, fatiaNova, outras: [{nome, antes, agora, novo}] } — as que mais encolhem primeiro —,
 * ou null quando não há o que oferecer:
 *  · o peso menor seria o mesmo (a disciplina é pequena) ou não mudaria a fatia;
 *  · não havia outra disciplina;
 *  · o edital traz o número de questões de TODAS: com uma sem número, a conta inteira vira estimativa, e comparar o antes
 *    com o depois culparia o peso por uma diferença que não é dele. */
function edRedistribuir(textoAntes, textoDepois, nome) {
  const k = (x) => String(x || "").trim().toLowerCase();
  const ler = (tx) => {
    const r = lerEdital(tx || ""), pl = montarPlano(r, {}) || {};
    return { r, f: pl.fatiaFina || {}, exata: !!pl.fatiaExata };
  };
  const A = ler(textoAntes), D = ler(textoDepois);
  const nova = D.r.disciplinas.find((d) => k(d.nome) === k(nome));
  if (!nova || nova.inativa || nova.abs > 0 || A.exata) return null;
  const fatia = D.f[nova.nome] || 0;
  const para = Math.max(1, Math.round(nova.peso * (1 - fatia / 100)));
  if (!(para < nova.peso)) return null;
  const N = ler(edTrocarPeso(textoDepois, nova.linha, para));
  const fatiaNova = N.f[nova.nome] || 0;
  if (!(fatiaNova < fatia - 0.5)) return null;
  const outras = Object.keys(A.f).filter((x) => k(x) !== k(nome))
    .map((x) => ({ nome: x, antes: A.f[x], agora: D.f[x] || 0, novo: N.f[x] || 0 }))
    .sort((a, b) => (b.antes - b.agora) - (a.antes - a.agora));
  if (!outras.length) return null;
  return { nome: nova.nome, de: nova.peso, para, fatia, fatiaNova, outras };
}
