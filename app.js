"use strict";

// ----------------------------------------------------------------------------
// utilidades
// ----------------------------------------------------------------------------
const $ = (s, e = document) => e.querySelector(s);
const $$ = (s, e = document) => [...e.querySelectorAll(s)];
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v;
    else if (k === "html") n.innerHTML = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined) n.setAttribute(k, v);
  }
  for (const kid of kids.flat()) {
    if (kid == null) continue;
    n.appendChild(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return n;
};
const fmtNum = (v) => (v == null || v === "" ? "" : (typeof v === "number"
  ? v.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : v));
const moeda = (v) => (v == null || v === "" ? "" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));

function toast(msg, tipo = "") {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast " + tipo;
  setTimeout(() => t.classList.add("oculto"), 3800);
}

async function getJSON(url) { const r = await fetch(url); return r.json(); }

// ----------------------------------------------------------------------------
// MesPicker — grade visual de meses com seleção múltipla
// Clique simples = seleciona só esse mês  |  Ctrl+clique = adiciona/remove
// ----------------------------------------------------------------------------
const _MESES_ABREV = ["", "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
                       "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

class MesPicker {
  constructor(container, onChange) {
    this._onChange = onChange;
    this._selected = new Set(); // "ano-mes" strings
    this._meses = [];
    this._open = false;
    this._internalClick = false; // flag: clique veio de dentro do picker

    this._btn = el("button", { class: "mes-picker-btn", type: "button" }, "Todos");
    this._panel = el("div", { class: "mes-picker-panel oculto" });
    const wrap = el("div", { class: "mes-picker" }, this._btn, this._panel);
    container.appendChild(wrap);

    this._btn.addEventListener("click", (e) => {
      e.stopPropagation();
      this._open = !this._open;
      this._panel.classList.toggle("oculto", !this._open);
      if (this._open) this._positionPanel();
    });
    // Impede que cliques no painel borbulhem até o <label> pai,
    // que sintetizaria um clique no botão e fecharia o picker.
    this._panel.addEventListener("click", (e) => e.stopPropagation());
    document.addEventListener("click", () => {
      if (!this._open) return;
      this._open = false;
      this._panel.classList.add("oculto");
    });
  }

  setMeses(meses) {
    this._meses = meses;
    this._renderPanel();
  }

  getMesesParam() {
    if (!this._selected.size) return "";
    // Keep in chronological order
    return this._meses
      .filter(m => this._selected.has(`${m.ano}-${m.mes}`))
      .map(m => `${m.ano}-${m.mes}`)
      .join(",");
  }

  _positionPanel() {
    const btnRect = this._btn.getBoundingClientRect();
    const panelH = this._panel.offsetHeight || 220;
    const spaceBelow = window.innerHeight - btnRect.bottom;
    this._panel.style.position = "fixed";
    this._panel.style.left = btnRect.left + "px";
    this._panel.style.width = Math.max(200, btnRect.width) + "px";
    if (spaceBelow < panelH + 8 && btnRect.top > panelH + 8) {
      this._panel.style.top = (btnRect.top - panelH - 6) + "px";
      this._panel.style.bottom = "auto";
    } else {
      this._panel.style.top = (btnRect.bottom + 6) + "px";
      this._panel.style.bottom = "auto";
    }
  }

  _select(key, ctrlKey) {
    if (ctrlKey) {
      // Ctrl+clique: toggle individual
      if (this._selected.has(key)) this._selected.delete(key);
      else this._selected.add(key);
    } else {
      // Clique simples: seleciona só esse (ou limpa se já era o único)
      if (this._selected.size === 1 && this._selected.has(key)) {
        this._selected.clear();
      } else {
        this._selected.clear();
        this._selected.add(key);
      }
    }
    this._renderPanel();
    this._updateBtn();
    this._onChange();
  }

  _clearAll() {
    this._selected.clear();
    this._renderPanel();
    this._updateBtn();
    this._onChange();
  }

  _renderPanel() {
    this._panel.innerHTML = "";

    // Chip "Todos"
    const todosBtn = el("button", {
      type: "button",
      class: "mes-picker-todos" + (this._selected.size === 0 ? " ativo" : ""),
    }, "Todos os períodos");
    todosBtn.addEventListener("click", () => { this._internalClick = true; this._clearAll(); });
    this._panel.appendChild(todosBtn);

    // Agrupa por ano
    const porAno = new Map();
    for (const m of this._meses) {
      if (!porAno.has(m.ano)) porAno.set(m.ano, []);
      porAno.get(m.ano).push(m);
    }

    for (const [ano, mesesAno] of [...porAno.entries()].sort((a, b) => a[0] - b[0])) {
      mesesAno.sort((a, b) => a.mes - b.mes);
      const anoLbl = el("div", { class: "mes-picker-ano" }, String(ano));
      this._panel.appendChild(anoLbl);

      const grid = el("div", { class: "mes-picker-grid" });
      mesesAno.forEach((m) => {
        const key = `${m.ano}-${m.mes}`;
        const isSel = this._selected.has(key);
        const chip = el("div", {
          class: "mes-picker-chip" + (isSel ? " selecionado" : ""),
          title: `${_MESES_ABREV[m.mes]}/${m.ano} — Ctrl+clique para adicionar à seleção`,
        }, _MESES_ABREV[m.mes]);
        chip.addEventListener("click", (e) => { this._internalClick = true; this._select(key, e.ctrlKey || e.metaKey); });
        grid.appendChild(chip);
      });
      this._panel.appendChild(grid);
    }

    // Dica de teclado
    if (this._meses.length > 1) {
      this._panel.appendChild(el("div", { class: "mes-picker-hint" },
        "Ctrl+clique para múltiplos"));
    }
  }

  _updateBtn() {
    const n = this._selected.size;
    if (n === 0) {
      this._btn.textContent = "Todos";
    } else if (n === 1) {
      const key = [...this._selected][0];
      const [ano, mes] = key.split("-");
      this._btn.textContent = `${_MESES_ABREV[+mes]}/${ano}`;
    } else {
      this._btn.textContent = `${n} meses`;
    }
    this._btn.classList.toggle("mes-picker-active", n > 0);
  }
}

let _combMesPicker = null;
let _kmMesPicker = null;

// ----------------------------------------------------------------------------
// Botão reiniciar servidor
// ----------------------------------------------------------------------------
$("#btn-reiniciar").addEventListener("click", async () => {
  const btn = $("#btn-reiniciar");
  if (btn.classList.contains("reiniciando")) return;
  btn.classList.add("reiniciando");

  // Manda o pedido (pode falhar se o processo morrer antes de responder)
  try { await fetch("/api/reiniciar", { method: "POST" }); } catch (_) {}

  // Polling: começa logo e tenta a cada 500ms por até 15s
  let tentativas = 0;
  const MAX = 30; // 30 × 500ms = 15s
  const tick = setInterval(async () => {
    tentativas++;
    btn.textContent = `↺ Reiniciando… ${tentativas}s`;
    if (tentativas > MAX) {
      clearInterval(tick);
      btn.classList.remove("reiniciando");
      btn.textContent = "↺ Reiniciar";
      toast("Servidor não respondeu após 15s. Tente manualmente.", "err");
      return;
    }
    try {
      const r = await fetch("/api/tipos", { cache: "no-store" });
      if (r.ok) { clearInterval(tick); location.reload(); }
    } catch (_) { /* ainda reiniciando */ }
  }, 500);
});
async function postJSON(url, body) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return r.json();
}

function tabela(headers, linhas) {
  const t = el("table");
  t.appendChild(el("thead", {}, el("tr", {}, ...headers.map((h) => el("th", {}, h)))));
  const tb = el("tbody");
  if (!linhas.length) {
    tb.appendChild(el("tr", {}, el("td", { colspan: headers.length },
      el("div", { class: "vazio" }, "Nenhum registro."))));
  }
  for (const linha of linhas) tb.appendChild(el("tr", {}, ...linha));
  t.appendChild(tb);
  return t;
}

// Baixa um arquivo gerado por uma rota POST (retorna .xlsx como blob).
async function baixarPost(url, body, tipoErro = "Falha ao exportar") {
  try {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) {
      let msg = tipoErro;
      try { msg = (await r.json()).erro || msg; } catch (e) { /* binário */ }
      toast(msg, "err");
      return;
    }
    const blob = await r.blob();
    const nome = (r.headers.get("Content-Disposition") || "").match(/filename="?([^";]+)"?/)?.[1]?.trim() || "export.xlsx";
    const a = el("a", { href: URL.createObjectURL(blob), download: nome });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("Excel gerado.", "ok");
  } catch (e) {
    toast(tipoErro + ": " + e.message, "err");
  }
}

// ----------------------------------------------------------------------------
// navegação de abas
// ----------------------------------------------------------------------------
$$(".tab").forEach((b) => b.addEventListener("click", () => {
  $$(".tab").forEach((x) => x.classList.remove("active"));
  $$(".panel").forEach((x) => x.classList.remove("active"));
  b.classList.add("active");
  $("#" + b.dataset.tab).classList.add("active");
  if (b.dataset.tab === "inventario") carregarFiltrosInventario();
  if (b.dataset.tab === "comparar") carregarComparar();
  if (b.dataset.tab === "continuidade") carregarContinuidade();
  if (b.dataset.tab === "resumo") carregarResumo();
  if (b.dataset.tab === "verificar") carregarVerificar();
  if (b.dataset.tab === "importar")   carregarStatusImportacoes();
  if (b.dataset.tab === "auditoria")  carregarUltimaDataSaida();
  if (b.dataset.tab === "stress")     carregarStress();
  if (b.dataset.tab === "telemetria") carregarTelemInfo();
  if (b.dataset.tab === "km-mensal") carregarKmMensal();
  if (b.dataset.tab === "combustivel") carregarCombustivel();
  if (b.dataset.tab === "antt") carregarAntt();
  if (b.dataset.tab === "ginfo") carregarGinfoInfo();
  if (b.dataset.tab === "frotalegal") carregarFrotaLegal();
  if (b.dataset.tab === "xadrez") xadrezInit();
}));

// Sub-abas (Auditoria)
$$(".subtab").forEach((b) => b.addEventListener("click", () => {
  const pai = b.closest(".panel");
  pai.querySelectorAll(".subtab").forEach((x) => x.classList.remove("active"));
  pai.querySelectorAll(".subpanel").forEach((x) => x.classList.remove("active"));
  b.classList.add("active");
  $("#" + b.dataset.sub).classList.add("active");
}));

// carrega histórico e status ao abrir a página (aba Importar está ativa por padrão)
carregarHistorico();
carregarStatusImportacoes();

// ----------------------------------------------------------------------------
// IMPORTAR
// ----------------------------------------------------------------------------
const dz = $("#dropzone");
const fileInput = $("#file-input");
["dragenter", "dragover"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add("drag"); }));
["dragleave", "drop"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove("drag"); }));
dz.addEventListener("drop", (e) => { if (e.dataTransfer.files.length) enviarArquivos(e.dataTransfer.files); });
fileInput.addEventListener("change", () => { if (fileInput.files.length) enviarArquivos(fileInput.files); });

async function enviarArquivos(files) {
  const fd = new FormData();
  [...files].forEach((f) => fd.append("arquivos", f));
  $("#import-status").innerHTML = `<p><span class="spinner"></span> Importando ${files.length} arquivo(s)…</p>`;
  $("#import-resultado").innerHTML = "";
  try {
    const r = await fetch("/api/importar", { method: "POST", body: fd });
    const data = await r.json();
    renderImportResultado(data);
    $("#import-status").innerHTML = "";
    toast("Importação concluída.", "ok");
    carregarHistorico();
  } catch (e) {
    $("#import-status").innerHTML = "";
    toast("Erro na importação: " + e.message, "err");
  }
  fileInput.value = "";
}

function renderImportResultado(data) {
  const cont = $("#import-resultado");
  cont.innerHTML = "";
  for (const res of data.resultados || []) {
    const titulo = el("h3", {}, res.arquivo);
    cont.appendChild(titulo);
    if (res.erro) {
      cont.appendChild(el("div", { class: "imp-grupo" },
        el("span", { class: "badge red" }, "ERRO"), el("span", {}, res.erro)));
      continue;
    }
    if (!res.grupos.length) {
      cont.appendChild(el("div", { class: "info" }, "Nenhum período reconhecido neste arquivo."));
      continue;
    }
    for (const g of res.grupos) {
      cont.appendChild(el("div", { class: "imp-grupo" },
        el("span", { class: "tipo" }, g.tipo),
        el("span", { class: "badge gray" }, g.vigencia),
        el("span", {}, `${g.linhas} registros`),
        g.substituiu
          ? el("span", { class: "badge amber" }, `substituiu ${g.antigos_removidos} antigos`)
          : el("span", { class: "badge green" }, "novo")));
    }
  }
}

// ----------------------------------------------------------------------------
// IMPORTAR — Checklist de saídas T2 (Caminhão / Van / AS)
// ----------------------------------------------------------------------------
const saidaFileInput = $("#saida-file");
const saidaNomeSpan  = $("#saida-file-nome");
saidaFileInput.addEventListener("change", () => {
  const count = saidaFileInput.files.length;
  saidaNomeSpan.textContent = count
    ? `📋 ${count} arquivo(s) selecionado(s)`
    : "📋 Selecionar planilha(s) de saída";
});

$("#saida-import-btn").addEventListener("click", async () => {
  if (!saidaFileInput.files.length) { toast("Selecione ao menos um arquivo.", "err"); return; }
  const fd = new FormData();
  [...saidaFileInput.files].forEach((f) => fd.append("arquivos", f));
  const statusEl = $("#saida-import-status");
  statusEl.innerHTML = `<span class="spinner"></span> Importando…`;
  try {
    const r = await fetch("/api/importar/saidas", { method: "POST", body: fd });
    const d = await r.json();
    if (d.erro) { statusEl.textContent = "Erro: " + d.erro; return; }
    statusEl.innerHTML =
      `<span class="badge green">${d.novas} novos</span> ` +
      `<span class="badge gray">${d.ignoradas} duplicatas ignoradas</span> ` +
      `— total no banco: <strong>${d.total_db}</strong> registros` +
      (d.ultima_data ? ` · última data: <strong>${d.ultima_data}</strong>` : "");
    saidaFileInput.value = "";
    saidaNomeSpan.textContent = "📋 Selecionar planilha(s) de saída";
    toast("Saídas T2 importadas.", "ok");
    carregarUltimaDataSaida();
  } catch (e) {
    statusEl.textContent = "Erro: " + e.message;
    toast("Erro ao importar saídas.", "err");
  }
});

// ----------------------------------------------------------------------------
// IMPORTAR — Checklist de saídas T1 (Cavalo / Carreta)
// ----------------------------------------------------------------------------
const saidaT1FileInput = $("#saida-t1-file");
const saidaT1NomeSpan  = $("#saida-t1-file-nome");
saidaT1FileInput.addEventListener("change", () => {
  const count = saidaT1FileInput.files.length;
  saidaT1NomeSpan.textContent = count
    ? `📋 ${count} arquivo(s) selecionado(s)`
    : "📋 Selecionar CSV Unidocs";
});

$("#saida-t1-import-btn").addEventListener("click", async () => {
  if (!saidaT1FileInput.files.length) { toast("Selecione ao menos um arquivo.", "err"); return; }
  const fd = new FormData();
  [...saidaT1FileInput.files].forEach((f) => fd.append("arquivos", f));
  const statusEl = $("#saida-t1-import-status");
  statusEl.innerHTML = `<span class="spinner"></span> Importando…`;
  try {
    const r = await fetch("/api/importar/unidocs", { method: "POST", body: fd });
    const d = await r.json();
    if (d.erro) { statusEl.textContent = "Erro: " + d.erro; return; }
    statusEl.innerHTML =
      `<span class="badge green">${d.novas} novos</span> ` +
      `<span class="badge gray">${d.ignoradas} duplicatas ignoradas</span> ` +
      `— total no banco: <strong>${d.total_db}</strong> registros` +
      (d.ultima_data ? ` · última data: <strong>${d.ultima_data}</strong>` : "");
    saidaT1FileInput.value = "";
    saidaT1NomeSpan.textContent = "📋 Selecionar CSV Unidocs";
    toast("Unidocs importado com sucesso.", "ok");
  } catch (e) {
    statusEl.textContent = "Erro: " + e.message;
    toast("Erro ao importar Unidocs.", "err");
  }
});

// ----------------------------------------------------------------------------
// IMPORTAR — Botões de download com filtro de data
// ----------------------------------------------------------------------------
function _dlUrl(base, iniId, fimId) {
  const ini = $("#" + iniId)?.value || "";
  const fim = $("#" + fimId)?.value || "";
  const p = new URLSearchParams();
  if (ini) p.set("data_ini", ini);
  if (fim) p.set("data_fim", fim);
  return base + (p.toString() ? "?" + p.toString() : "");
}

$("#pub-btn").addEventListener("click", async () => {
  const btn = $("#pub-btn"), bar = $("#pub-status");
  btn.disabled = true;
  bar.className = "imp-status";
  bar.textContent = "Publicando…";
  try {
    const r = await fetch("/api/publicar", { method: "POST" });
    let d;
    try { d = await r.json(); } catch (_) { d = { erro: `Servidor retornou erro HTTP ${r.status}` }; }
    if (d.ok) {
      bar.className = "imp-status ok";
      bar.textContent = "Publicado com sucesso — GitHub Pages atualiza em ~30s";
    } else {
      bar.className = "imp-status err";
      bar.textContent = d.erro || "Erro desconhecido";
    }
  } catch (e) {
    bar.className = "imp-status err";
    bar.textContent = "Erro: " + e.message;
  } finally {
    btn.disabled = false;
  }
});

$("#ft-dl-btn").addEventListener("click", () => {
  window.location.href = _dlUrl("/api/download/ft", "ft-dl-ini", "ft-dl-fim");
});
$("#checklist-dl-btn").addEventListener("click", () => {
  window.location.href = _dlUrl("/api/download/checklist", "checklist-dl-ini", "checklist-dl-fim");
});
$("#unidocs-dl-btn").addEventListener("click", () => {
  window.location.href = _dlUrl("/api/download/unidocs", "unidocs-dl-ini", "unidocs-dl-fim");
});

// ----------------------------------------------------------------------------
// IMPORTAR — Análise de lacunas
// ----------------------------------------------------------------------------
let gapTiposDisponiveis = [];

async function carregarTiposGap() {
  if (gapTiposDisponiveis.length) return;
  try {
    const tipos = await getJSON("/api/tipos");
    const sel = $("#gap-tipo");
    tipos.forEach((t) => sel.appendChild(el("option", { value: t.tipo }, t.tipo)));
    gapTiposDisponiveis = tipos.map((t) => t.tipo);
  } catch (e) { /* ignora */ }
}
carregarTiposGap();

(function _initGapDatas() {
  const hoje = new Date();
  const primeiroAno  = hoje.getFullYear();
  const primeiraMes  = String(hoje.getMonth() + 1).padStart(2, "0");
  // De: 6 meses atrás, Q1
  const de = new Date(hoje.getFullYear(), hoje.getMonth() - 5, 1);
  const deAno  = de.getFullYear();
  const deMes  = String(de.getMonth() + 1).padStart(2, "0");
  $("#gap-de-mes").value  = `${deAno}-${deMes}`;
  $("#gap-de-q").value    = "1";
  $("#gap-ate-mes").value = `${primeiroAno}-${primeiraMes}`;
  // Ate Q: selecionamos a quinzena correta com base no dia atual
  $("#gap-ate-q").value   = hoje.getDate() <= 15 ? "1" : "2";
})();

$("#gap-analisar").addEventListener("click", async () => {
  const deMes = $("#gap-de-mes").value;
  const deQ   = $("#gap-de-q").value;
  const ateMes = $("#gap-ate-mes").value;
  const ateQ   = $("#gap-ate-q").value;
  const tipo   = $("#gap-tipo").value;
  if (!deMes || !ateMes) { toast("Selecione o intervalo.", "err"); return; }
  const [deAno, deM]  = deMes.split("-");
  const [ateAno, ateM] = ateMes.split("-");
  const deChave  = `${deAno}-${deM}-${deQ}`;
  const ateChave = `${ateAno}-${ateM}-${ateQ}`;
  const res = $("#gap-resultado");
  res.innerHTML = `<span class="spinner"></span> Analisando…`;
  try {
    const url = `/api/gaps?de=${deChave}&ate=${ateChave}${tipo ? "&tipo=" + encodeURIComponent(tipo) : ""}`;
    const d = await getJSON(url);
    if (d.erro) { res.textContent = "Erro: " + d.erro; return; }
    _renderGaps(d, res);
  } catch (e) {
    res.textContent = "Erro: " + e.message;
  }
});

function _renderGaps(data, container) {
  container.innerHTML = "";
  const periodos  = data.periodos || [];
  const tipos     = data.tipos || [];
  const mensais   = new Set(data.tipos_mensais || []);
  if (!periodos.length) {
    container.appendChild(el("div", { class: "info" }, "Nenhum período no intervalo selecionado."));
    return;
  }
  const total    = periodos.length;
  const ok       = periodos.filter((p) => p.importado).length;
  const parcial  = periodos.filter((p) => !p.importado && (p.tipos_com || []).length > 0).length;
  const faltando = total - ok - parcial;

  // Sumário
  const sum = el("div", { class: "gap-sum" },
    el("span", {}, ["Total esperados: ", el("b", {}, String(total))]),
    ok      ? el("span", {}, [el("b", { style: "color:var(--green)" }, String(ok)),      " completos"]) : null,
    parcial ? el("span", {}, [el("b", { style: "color:var(--amber)" }, String(parcial)), " parciais"])  : null,
    faltando? el("span", {}, [el("b", { style: "color:var(--red)" },   String(faltando))," faltando"])  : null,
  );
  container.appendChild(sum);

  // Nota sobre tipos mensais
  if (mensais.size) {
    const nota = el("p", { class: "hint", style: "margin:8px 0 4px" },
      `Tipos mensais (sem 2ª quinzena): ${[...mensais].join(", ")}.`);
    container.appendChild(nota);
  }

  // Tabela
  const wrap = el("div", { class: "gap-table-wrap" });
  const colTipos = tipos.length > 1 ? tipos : [];
  const headers  = colTipos.length ? ["Período", ...colTipos] : ["Período", "Status"];
  const t = el("table", { class: "gap-table" });
  t.appendChild(el("thead", {}, el("tr", {}, ...headers.map((h) => el("th", {}, h)))));
  const tbody = el("tbody");

  // Determina se é linha Q2 via label (contém "Q2") ou chave (termina em -2)
  const isQ2 = (p) => p.chave.endsWith("-2");

  for (const p of periodos) {
    const tiposNa  = new Set(p.tipos_na  || []);
    const tiposSem = p.tipos_sem || [];
    const tiposCom = p.tipos_com || [];
    const isMiss    = !p.importado && tiposSem.length > 0;
    const isPartial = !p.importado && tiposCom.length > 0 && tiposSem.length > 0;
    const cls = p.importado ? "gap-ok" : (isPartial ? "gap-partial" : "gap-miss");
    const cells = [el("td", {}, p.label)];
    if (colTipos.length) {
      for (const tipo of colTipos) {
        if (tiposNa.has(tipo)) {
          cells.push(el("td", {}, el("span", { class: "badge gray", title: "Tipo mensal — 2ª quinzena não existe" }, "—")));
        } else if (tiposCom.includes(tipo)) {
          cells.push(el("td", {}, el("span", { class: "badge green" }, "✓")));
        } else {
          cells.push(el("td", {}, el("span", { class: "badge red" }, "✗")));
        }
      }
    } else {
      // Tipo único ou view simplificada
      cells.push(el("td", {},
        p.importado
          ? el("span", { class: "badge green" }, "✓ importado")
          : el("span", { class: "badge red" }, "✗ faltando")
      ));
    }
    tbody.appendChild(el("tr", { class: cls }, ...cells));
  }
  t.appendChild(tbody);
  wrap.appendChild(t);
  container.appendChild(wrap);
}

// ----------------------------------------------------------------------------
// INVENTÁRIO
// ----------------------------------------------------------------------------
let invFiltrosCarregados = false;
async function carregarFiltrosInventario() {
  if (invFiltrosCarregados) return;
  invFiltrosCarregados = true;
  const [tipos, unidades, periodos] = await Promise.all([
    getJSON("/api/tipos"), getJSON("/api/unidades"), getJSON("/api/periodos_global"),
  ]);
  const selT = $("#inv-tipo");
  tipos.forEach((t) => selT.appendChild(el("option", { value: t.tipo }, `${t.tipo} (${t.n})`)));
  const selU = $("#inv-unidade");
  unidades.forEach((u) => selU.appendChild(el("option", { value: u }, u)));
  const selP = $("#inv-periodo");
  periodos.forEach((p) => selP.appendChild(el("option", { value: p.chave }, p.label)));
  buscarInventario();
}

function _invParams() {
  const p = new URLSearchParams();
  const chave = $("#inv-periodo").value;
  if (chave) {
    const [ano, mes, periodo] = chave.split("-");
    p.set("ano", ano); p.set("mes", mes); p.set("periodo", periodo);
  }
  if ($("#inv-tipo").value) p.set("tipo", $("#inv-tipo").value);
  if ($("#inv-unidade").value) p.set("unidade", $("#inv-unidade").value);
  if ($("#inv-busca").value) p.set("busca", $("#inv-busca").value);
  return p;
}

let invDados = [];
async function buscarInventario() {
  const p = _invParams();
  $("#inv-info").innerHTML = `<span class="spinner"></span> Carregando…`;
  const data = await getJSON("/api/inventario?" + p.toString());
  invDados = data.registros;
  $("#inv-info").textContent = `${data.total} registro(s).`;
  const headers = ["", "Tipo", "Placa", "Chassi", "Unidade", "Modelo", "Montadora", "Locadora", "Custo aluguel", "Ativo", "Período"];
  const linhas = invDados.map((r) => [
    el("td", {}, el("span", { class: "linkish", onclick: () => verDetalhe(r.id) }, "🔍")),
    el("td", {}, r.tipo || ""),
    el("td", {}, placaBadge(r.placa, r.placa_formato)),
    el("td", {}, r.chassi || ""),
    el("td", {}, r.unidade || ""),
    el("td", {}, r.modelo || ""),
    el("td", {}, r.montadora || ""),
    el("td", {}, r.empresa_locadora || ""),
    el("td", { class: "num" }, moeda(r.custo_aluguel)),
    el("td", {}, r.ativo || ""),
    el("td", {}, periodoCurto(r)),
  ]);
  $("#inv-tabela").replaceWith(Object.assign(tabela(headers, linhas), { id: "inv-tabela" }));
}
function periodoCurto(r) {
  const meses = ["", "jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  return `${meses[r.mes] || r.mes}/${r.ano} Q${r.periodo}`;
}
function placaBadge(placa, formato) {
  if (!placa) return document.createTextNode("");
  const span = el("span", {}, placa + " ");
  if (formato === "mercosul") span.appendChild(el("span", { class: "badge purple" }, "MS"));
  return span;
}
$("#inv-buscar").addEventListener("click", buscarInventario);
$("#inv-busca").addEventListener("keydown", (e) => { if (e.key === "Enter") buscarInventario(); });
$("#inv-tipo").addEventListener("change", buscarInventario);
$("#inv-unidade").addEventListener("change", buscarInventario);
$("#inv-periodo").addEventListener("change", buscarInventario);
$("#inv-export").addEventListener("click", () => {
  window.location.href = "/api/exportar/inventario?" + _invParams().toString();
});

async function verDetalhe(id) {
  const d = await getJSON("/api/registro/" + id);
  $("#modal-titulo").textContent = `${d.tipo} · ${d.placa || d.chassi || ""}`;
  const linhas = Object.entries(d.raw || {}).map(([k, v]) =>
    el("tr", {}, el("td", { class: "mud" }, el("b", {}, k)), el("td", {}, String(v ?? ""))));
  const t = el("table", {}, el("tbody", {}, ...linhas));
  $("#modal-corpo").innerHTML = "";
  $("#modal-corpo").appendChild(t);
  $("#modal").classList.remove("oculto");
}
$("#modal-close").addEventListener("click", () => $("#modal").classList.add("oculto"));
$("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") $("#modal").classList.add("oculto"); });

// ----------------------------------------------------------------------------
// COMPARAR
// ----------------------------------------------------------------------------
let cmpInit = false;
async function carregarComparar() {
  if (cmpInit) return;
  cmpInit = true;
  const tipos = await getJSON("/api/tipos");
  const selT = $("#cmp-tipo");
  selT.innerHTML = "";
  selT.appendChild(el("option", { value: "" }, "Todos"));
  tipos.forEach((t) => selT.appendChild(el("option", { value: t.tipo }, t.tipo)));
  selT.addEventListener("change", carregarPeriodosComparar);
  if (tipos.length) carregarPeriodosComparar();
}
async function carregarPeriodosComparar() {
  const tipo = $("#cmp-tipo").value;
  const periodos = await getJSON("/api/periodos?tipo=" + encodeURIComponent(tipo));
  const opts = periodos.map((p) => el("option", { value: JSON.stringify({ ano: p.ano, mes: p.mes, periodo: p.periodo }) }, p.label));
  const selA = $("#cmp-a"), selB = $("#cmp-b");
  selA.innerHTML = ""; selB.innerHTML = "";
  periodos.forEach((p, i) => {
    selA.appendChild(el("option", { value: JSON.stringify({ ano: p.ano, mes: p.mes, periodo: p.periodo }) }, p.label));
    selB.appendChild(el("option", { value: JSON.stringify({ ano: p.ano, mes: p.mes, periodo: p.periodo }) }, p.label));
  });
  // padrão: A = segundo mais recente, B = mais recente
  if (periodos.length >= 2) { selA.selectedIndex = 1; selB.selectedIndex = 0; }
}
let cmpUltimo = null;
$("#cmp-run").addEventListener("click", async () => {
  const tipo = $("#cmp-tipo").value;
  const a = JSON.parse($("#cmp-a").value || "null");
  const b = JSON.parse($("#cmp-b").value || "null");
  if (!a || !b) { toast("Selecione os dois períodos.", "err"); return; }
  $("#cmp-cards").innerHTML = `<p><span class="spinner"></span> Comparando…</p>`;
  $("#cmp-resultado").innerHTML = "";
  const r = await postJSON("/api/comparar", { tipo, a, b });
  cmpUltimo = { tipo, a, b };
  $("#cmp-export").disabled = false;
  renderComparacao(r);
});
$("#cmp-export").addEventListener("click", () => {
  if (!cmpUltimo) { toast("Faça uma comparação primeiro.", "err"); return; }
  baixarPost("/api/exportar/comparacao", cmpUltimo);
});

function card(valor, rotulo, cls) {
  return el("div", { class: "card " + cls }, el("div", { class: "v" }, String(valor)), el("div", { class: "l" }, rotulo));
}

function renderComparacao(r) {
  const c = r.contagem;
  $("#cmp-cards").innerHTML = "";
  $("#cmp-cards").append(
    card(r.total_a, `${r.label_a} (total)`, "accent"),
    card(r.total_b, `${r.label_b} (total)`, "accent"),
    card(c.entradas, "Entradas", "green"),
    card(c.saidas, "Saídas", "red"),
    card(c.alteracoes, "Alterações", "amber"),
    card(c.mercosul, "→ Mercosul", "purple"),
    card(c.placa_trocada, "Placa trocada", "purple"),
    card(c.trocou_cdd || 0, "Transferência CDD", "accent"),
    card(c.inalterados, "Sem mudança", "gray"),
  );

  const cont = $("#cmp-resultado");
  cont.innerHTML = "";

  cont.appendChild(blocoSimples("Entradas (novos no período B)", "green", r.entradas, "entradas"));
  cont.appendChild(blocoSimples("Saídas (sumiram no período B)", "red", r.saidas, "saidas"));
  cont.appendChild(blocoMercosul("Placa alterada para Mercosul", r.mercosul));
  cont.appendChild(blocoMercosul("Placa trocada (mesmo chassi)", r.placa_trocada));
  cont.appendChild(blocoTransferencia("Transferências de CDD", r.transferencias_cdd || []));
  cont.appendChild(blocoAlteracoes("Alterações de campos", r.alteracoes));
}

function blocoSimples(titulo, cls, itens, nomeCsv) {
  const b = el("div", { class: "bloco" });
  const h = el("h3", {}, `${titulo} `);
  h.appendChild(el("span", { class: "badge " + cls }, String(itens.length)));
  b.appendChild(h);
  const headers = ["Placa", "Chassi", "Unidade", "Modelo", "Montadora", "Locadora", "Custo", "Ativo"];
  const linhas = itens.map((r) => [
    el("td", {}, r.placa || ""), el("td", {}, r.chassi || ""), el("td", {}, r.unidade || ""),
    el("td", {}, r.modelo || ""), el("td", {}, r.montadora || ""), el("td", {}, r.empresa_locadora || ""),
    el("td", { class: "num" }, moeda(r.custo_aluguel)), el("td", {}, r.ativo || ""),
  ]);
  b.appendChild(el("div", { class: "tabela-wrap" }, tabela(headers, linhas)));
  return b;
}

function blocoMercosul(titulo, itens) {
  const b = el("div", { class: "bloco" });
  const h = el("h3", {}, `${titulo} `);
  h.appendChild(el("span", { class: "badge purple" }, String(itens.length)));
  b.appendChild(h);
  const headers = ["Placa anterior", "→", "Placa nova", "Chassi", "Unidade", "Outras mudanças"];
  const linhas = itens.map((r) => [
    el("td", {}, el("span", { class: "de" }, r.placa_a || "")),
    el("td", {}, "→"),
    el("td", {}, el("span", { class: "para" }, r.placa_b || "")),
    el("td", {}, r.chassi || ""), el("td", {}, r.unidade || ""),
    el("td", {}, descMudancas((r.mudancas || []).filter((m) => m.campo !== "Placa"))),
  ]);
  b.appendChild(el("div", { class: "tabela-wrap" }, tabela(headers, linhas)));
  return b;
}

function blocoAlteracoes(titulo, itens) {
  const b = el("div", { class: "bloco" });
  const h = el("h3", {}, `${titulo} `);
  h.appendChild(el("span", { class: "badge amber" }, String(itens.length)));
  b.appendChild(h);
  const headers = ["Placa", "Chassi", "Unidade", "Mudanças"];
  const linhas = itens.map((r) => [
    el("td", {}, placaBadgeFlags(r)), el("td", {}, r.chassi || ""), el("td", {}, r.unidade || ""),
    el("td", {}, descMudancas(r.mudancas || [])),
  ]);
  b.appendChild(el("div", { class: "tabela-wrap" }, tabela(headers, linhas)));
  return b;
}
function blocoTransferencia(titulo, itens) {
  const b = el("div", { class: "bloco" });
  const h = el("h3", {}, `${titulo} `);
  h.appendChild(el("span", { class: "badge blue" }, String(itens.length)));
  b.appendChild(h);
  const headers = ["Placa", "Chassi", "Modelo", "Veio de", "→", "Foi para"];
  const linhas = itens.map((r) => [
    el("td", {}, r.placa || ""), el("td", {}, r.chassi || ""), el("td", {}, r.modelo || ""),
    el("td", {}, el("span", { class: "de" }, r.de || "")),
    el("td", {}, "→"),
    el("td", {}, el("span", { class: "para" }, r.para || "")),
  ]);
  b.appendChild(el("div", { class: "tabela-wrap" }, tabela(headers, linhas)));
  return b;
}
function placaBadgeFlags(r) {
  const span = el("span", {}, (r.placa || "") + " ");
  if ((r.flags || []).includes("chassi_corrigido")) span.appendChild(el("span", { class: "badge amber" }, "chassi"));
  if ((r.flags || []).includes("trocou_cdd")) span.appendChild(el("span", { class: "badge blue" }, "CDD"));
  return span;
}
function descMudancas(muds) {
  const span = el("span", { class: "mud" });
  muds.forEach((m, i) => {
    if (i) span.appendChild(el("br"));
    span.appendChild(el("b", {}, m.campo + ": "));
    span.appendChild(el("span", { class: "de" }, String(m.de ?? "—")));
    span.appendChild(document.createTextNode(" → "));
    span.appendChild(el("span", { class: "para" }, String(m.para ?? "—")));
  });
  return span;
}
// ----------------------------------------------------------------------------
// CONTINUIDADE (matriz vigência × placa)
// ----------------------------------------------------------------------------
const FLAG_INFO = {
  entrou:      { label: "entrou",      cls: "green"  },
  saiu:        { label: "saiu",        cls: "red"    },
  intermitente:{ label: "intermitente",cls: "amber"  },
  trocou_cdd:  { label: "trocou CDD", cls: "blue"   },
  mercosul:    { label: "Mercosul",    cls: "purple" },
  trocou_tipo: { label: "trocou tipo", cls: "orange" },
};

let contInit = false;
async function carregarContinuidade() {
  if (!contInit) {
    contInit = true;
    const [tipos, unidades] = await Promise.all([getJSON("/api/tipos"), getJSON("/api/unidades")]);
    const selT = $("#cont-tipo");
    selT.innerHTML = "";
    selT.appendChild(el("option", { value: "" }, "Todos"));
    tipos.forEach((t) => selT.appendChild(el("option", { value: t.tipo }, t.tipo)));
    const selU = $("#cont-unidade");
    unidades.forEach((u) => selU.appendChild(el("option", { value: u }, u)));
    selT.addEventListener("change", recarregarPeriodos);
    ["#cont-de", "#cont-ate", "#cont-unidade", "#cont-ordenar"].forEach((s) => $(s).addEventListener("change", buscarContinuidade));
    $("#cont-somente").addEventListener("change", buscarContinuidade);
    $("#cont-buscar").addEventListener("click", recarregarPeriodos);
    $("#cont-busca").addEventListener("keydown", (e) => { if (e.key === "Enter") recarregarPeriodos(); });
    $("#cont-export").addEventListener("click", () => { window.location.href = "/api/exportar/continuidade?" + contQuery(); });
  }
  await recarregarPeriodos();
}

function contQuery() {
  const p = new URLSearchParams();
  if ($("#cont-tipo").value) p.set("tipo", $("#cont-tipo").value);
  if ($("#cont-de").value) p.set("de", $("#cont-de").value);
  if ($("#cont-ate").value) p.set("ate", $("#cont-ate").value);
  if ($("#cont-unidade").value) p.set("unidade", $("#cont-unidade").value);
  if ($("#cont-busca").value) p.set("busca", $("#cont-busca").value);
  if ($("#cont-ordenar").value) p.set("ordenar", $("#cont-ordenar").value);
  if ($("#cont-somente").checked) p.set("somente", "1");
  return p.toString();
}

let contReq = 0;  // token para descartar respostas fora de ordem

// Repopula De/Até a partir dos períodos disponíveis do tipo e renderiza (faixa cheia).
async function recarregarPeriodos() {
  const token = ++contReq;
  $("#cont-info").innerHTML = `<span class="spinner"></span> Carregando…`;
  const p = new URLSearchParams();
  p.set("tipo", $("#cont-tipo").value);
  if ($("#cont-busca").value) p.set("busca", $("#cont-busca").value);
  if ($("#cont-unidade").value) p.set("unidade", $("#cont-unidade").value);
  if ($("#cont-ordenar").value) p.set("ordenar", $("#cont-ordenar").value);
  if ($("#cont-somente").checked) p.set("somente", "1");
  const d = await getJSON("/api/continuidade?" + p.toString());
  if (token !== contReq) return;  // chegou uma resposta mais nova
  const selDe = $("#cont-de"), selAte = $("#cont-ate");
  selDe.innerHTML = ""; selAte.innerHTML = "";
  // periodos_disponiveis vem antigo→recente do backend; inverte para exibir recente→antigo
  const periInv = [...(d.periodos_disponiveis || [])].reverse();
  periInv.forEach((per) => {
    selDe.appendChild(el("option", { value: per.chave }, per.label));
    selAte.appendChild(el("option", { value: per.chave }, per.label));
  });
  if (periInv.length) {
    // De = mais antigo (último item na lista invertida), Até = mais recente (primeiro)
    selDe.selectedIndex = periInv.length - 1;
    selAte.selectedIndex = 0;
  }
  renderContResposta(d);  // sem De/Até = faixa cheia
}

async function buscarContinuidade() {
  const token = ++contReq;
  $("#cont-info").innerHTML = `<span class="spinner"></span> Carregando…`;
  const d = await getJSON("/api/continuidade?" + contQuery());
  if (token !== contReq) return;
  renderContResposta(d);
}

function renderContResposta(d) {
  $("#cont-info").innerHTML =
    `${d.n_linhas} placa(s) × ${d.n_colunas} período(s).` +
    (d.n_linhas ? ` <span class="badge amber">${d.n_com_alteracao} com alteração</span>` : "");
  renderMatriz(d);
}

function sinaisCelula(r) {
  const box = el("div", { class: "sinais-inline" });
  r.flags.forEach((f) => {
    const info = FLAG_INFO[f] || { label: f, cls: "gray" };
    box.appendChild(el("span", { class: "badge " + info.cls }, info.label));
  });
  if (r.cdd_origem) {
    box.appendChild(el("span", { class: "veio" }, "← veio de " + r.cdd_origem));
  }
  // Indica direção da troca de tipo
  if (r.tipo_destino && r.tipo_destino.length) {
    box.appendChild(el("span", { class: "veio" }, "→ foi para: " + r.tipo_destino.join(", ")));
  }
  if (r.tipo_origem && r.tipo_origem.length) {
    box.appendChild(el("span", { class: "veio" }, "← veio de: " + r.tipo_origem.join(", ")));
  }
  return box;
}

function renderMatriz(d) {
  const t = el("table", { class: "matriz", id: "cont-tabela" });
  const trh = el("tr", {}, el("th", { class: "sticky-col" }, "Placa · sinalizações"));
  d.colunas.forEach((c) => trh.appendChild(el("th", {}, c.label)));
  t.appendChild(el("thead", {}, trh));

  const tb = el("tbody");
  if (!d.linhas.length) {
    tb.appendChild(el("tr", {}, el("td", { class: "sticky-col" }, "—"),
      el("td", { colspan: d.colunas.length || 1 }, el("div", { class: "vazio" }, "Nenhuma placa para os filtros."))));
  }
  for (const r of d.linhas) {
    const tr = el("tr", {});
    const ident = el("td", { class: "sticky-col" },
      el("div", { class: "pl" }, r.placa || r.chassi || r.id),
      el("div", { class: "ch" }, [r.placa ? (r.chassi || "") : "", r.unidade ? " · " + r.unidade : ""].join("")),
      sinaisCelula(r));
    tr.appendChild(ident);
    const changeSet = new Set(r.cdd_change_idx || []);
    r.seq.forEach((x, i) => {
      let cls = "cel";
      let title = d.colunas[i].label;
      const cdd = (r.unid_seq || [])[i];
      if (x) { cls += " presente"; if (cdd) title += " · CDD: " + cdd; }
      else if (i > r.first && i < r.last) { cls += " lacuna"; title += " — ausente (voltou depois)"; }
      else if (i === r.seq.length - 1 && !x && r.total > 0) { cls += " saiu"; title += " — ausente (saiu)"; }
      if (changeSet.has(i)) { cls += " cdd-change"; title += " — trocou de CDD aqui"; }
      tr.appendChild(el("td", { class: cls, title }, (x && !changeSet.has(i)) ? el("span", { class: "dot" }) : ""));
    });
    tb.appendChild(tr);
  }
  t.appendChild(tb);

  if (d.linhas.length) {
    const trt = el("tr", { class: "linha-total" }, el("td", { class: "sticky-col" }, "Total"));
    d.totais.forEach((v) => trt.appendChild(el("td", { class: "matriz-total" }, String(v))));
    t.appendChild(el("tfoot", {}, trt));
  }
  $("#cont-tabela").replaceWith(t);
}

// ----------------------------------------------------------------------------
// VERIFICAR BASE
// ----------------------------------------------------------------------------
let verifResultados = [];
let verifInit = false;

async function carregarVerificar() {
  if (verifInit) return;
  verifInit = true;
  try {
    const periodos = await getJSON("/api/periodos_global");
    // já vem recente→antigo do backend
    [$("#verif-de"), $("#verif-ate")].forEach((sel) => {
      periodos.forEach((p) => sel.appendChild(el("option", { value: p.chave }, p.label)));
    });
  } catch (_) { /* servidor ainda não reiniciado — ignora */ }
}

function _verifAusencia(r) {
  if (!r.encontrado || r.dias_ausente == null) return el("td", {});
  const d = r.dias_ausente;
  if (d <= 20) return el("td", {}, el("span", { class: "badge green", title: `Última aparição há ${d} dia(s)` }, `${d} dias`));
  if (d <= 45) return el("td", {}, el("span", { class: "badge amber", title: `Fora da base há ${d} dia(s)` }, `${d} dias`));
  return el("td", {}, el("span", { class: "badge red", title: `Fora da base há ${d} dia(s)` }, `${d} dias`));
}

function _verifTrocaCdd(r) {
  const hist = r.historico_unidade || [];
  if (!hist.length) return el("td", {}, "");
  if (hist.length === 1) {
    return el("td", {},
      el("span", { class: "de" }, hist[0].de || ""),
      document.createTextNode(" → "),
      el("span", { class: "para" }, hist[0].para || ""));
  }
  return el("td", {},
    el("span", { class: "linkish", onclick: () => verPeriodos(r) },
      el("span", { class: "badge blue" }, `${hist.length} trocas`)));
}

$("#verif-file").addEventListener("change", (e) => {
  const f = e.target.files[0];
  if (f) { $("#verif-file").dataset.nome = f.name; toast("Planilha selecionada: " + f.name); }
});

$("#verif-run").addEventListener("click", async () => {
  const fd = new FormData();
  const texto = $("#verif-texto").value.trim();
  if (texto) fd.append("itens", texto);
  const f = $("#verif-file").files[0];
  if (f) fd.append("arquivo", f);
  if (!texto && !f) { toast("Cole placas/chassis ou envie uma planilha.", "err"); return; }
  const de = $("#verif-de").value;
  const ate = $("#verif-ate").value;
  if (de) fd.append("de", de);
  if (ate) fd.append("ate", ate);
  $("#verif-info").innerHTML = `<span class="spinner"></span> Verificando…`;
  const r = await fetch("/api/verificar", { method: "POST", body: fd });
  const data = await r.json();
  if (data.erro) { $("#verif-info").textContent = data.erro; return; }
  verifResultados = data.resultados;
  $("#verif-info").innerHTML =
    `<span class="badge green">${data.encontrados} encontrados</span>  <span class="badge red">${data.nao_encontrados} não encontrados</span>  de ${data.total}.`;
  const headers = ["Consulta", "Situação", "Critério", "Tipo", "Placa", "Chassi",
                   "Unidade", "Troca CDD", "Data ref.", "Ausência", "Períodos", "Primeiro", "Último"];
  const linhas = data.resultados.map((r) => [
    el("td", {}, r.consulta),
    el("td", {}, r.encontrado ? el("span", { class: "badge green" }, "na base") : el("span", { class: "badge red" }, "ausente")),
    el("td", {}, r.criterio || ""),
    el("td", {}, r.tipo || ""),
    el("td", {}, r.placa || ""),
    el("td", {}, r.chassi || ""),
    el("td", {}, r.unidade_atual || ""),
    _verifTrocaCdd(r),
    el("td", {}, r.data_referencia || ""),
    _verifAusencia(r),
    el("td", {}, r.encontrado ? el("span", { class: "linkish", onclick: () => verPeriodos(r) }, `${r.n_periodos} ▸`) : ""),
    el("td", {}, r.primeiro_periodo || ""),
    el("td", {}, r.ultimo_periodo || ""),
  ]);
  $("#verif-tabela").replaceWith(Object.assign(tabela(headers, linhas), { id: "verif-tabela" }));
});

function verPeriodos(r) {
  $("#modal-titulo").textContent = `Períodos · ${r.placa || r.chassi || r.consulta}`;
  const headers = ["Tipo", "Período", "Unidade"];
  const linhas = (r.periodos || []).map((p) => el("tr", {},
    el("td", {}, p.tipo), el("td", {}, p.periodo), el("td", {}, p.unidade || "")));
  $("#modal-corpo").innerHTML = "";
  $("#modal-corpo").appendChild(el("table", {},
    el("thead", {}, el("tr", {}, ...headers.map((h) => el("th", {}, h)))),
    el("tbody", {}, ...linhas)));
  $("#modal").classList.remove("oculto");
}

$("#verif-export").addEventListener("click", () => {
  if (!verifResultados.length) { toast("Faça uma verificação primeiro.", "err"); return; }
  const itens = verifResultados.map((r) => r.consulta);
  const de = $("#verif-de").value || null;
  const ate = $("#verif-ate").value || null;
  baixarPost("/api/exportar/verificacao", { itens, de, ate });
});

// ----------------------------------------------------------------------------
// HISTÓRICO DE IMPORTAÇÕES (aba Importar)
// ----------------------------------------------------------------------------
async function carregarHistorico() {
  try {
    const data = await getJSON("/api/historico");
    if (!Array.isArray(data)) throw new Error(data.erro || "resposta inesperada");
    const h2 = ["Arquivo", "Tipo", "Vigência", "Linhas", "Substituiu", "Quando"];
    const l2 = data.map((h) => [
      el("td", {}, h.arquivo || ""), el("td", {}, h.tipo || ""), el("td", {}, h.vigencia || ""),
      el("td", { class: "num" }, fmtNum(h.n_linhas)),
      el("td", {}, h.substituiu ? "sim" : "não"),
      el("td", {}, (h.imported_at || "").replace("T", " ")),
    ]);
    $("#hist-tabela").replaceWith(Object.assign(tabela(h2, l2), { id: "hist-tabela" }));
  } catch (e) {
    toast("Histórico: " + e.message + " — reinicie o servidor", "err");
  }
}

// ----------------------------------------------------------------------------
// RESUMO
// ----------------------------------------------------------------------------
let resumoInit = false;

const DIM_CONFIG = {
  locadora:         { colunas: ["empresa_locadora"], headers: ["Locadora"] },
  tipo:             { colunas: ["tipo"],             headers: ["Tipo de equipamento"] },
  unidade:          { colunas: ["unidade"],          headers: ["Operação (CDD)"] },
  locadora_tipo:    { colunas: ["empresa_locadora", "tipo"],    headers: ["Locadora", "Tipo"] },
  locadora_unidade: { colunas: ["empresa_locadora", "unidade"], headers: ["Locadora", "Operação"] },
  tipo_unidade:     { colunas: ["tipo", "unidade"],             headers: ["Tipo", "Operação"] },
};

async function carregarResumo() {
  const p = new URLSearchParams();
  if ($("#res-periodo").value)  p.set("pchave",   $("#res-periodo").value);
  if ($("#res-unidade").value)  p.set("unidade",  $("#res-unidade").value);
  if ($("#res-tipo").value)     p.set("tipo",      $("#res-tipo").value);

  const data = await getJSON("/api/resumo?" + p.toString());

  if (!resumoInit) {
    resumoInit = true;
    const selU = $("#res-unidade");
    (data.unidades || []).forEach((u) => selU.appendChild(el("option", { value: u }, u)));

    const selP = $("#res-periodo");
    (data.periodos || []).forEach((pr) =>
      selP.appendChild(el("option", { value: pr.chave }, pr.label)));

    const selT = $("#res-tipo");
    (data.todos_tipos || data.tipos || []).forEach((t) => {
      const nome = typeof t === "string" ? t : t.tipo;
      selT.appendChild(el("option", { value: nome }, nome));
    });

    [selU, selP, selT].forEach((s) => s.addEventListener("change", carregarResumo));
    $("#res-dimensao").addEventListener("change", renderCustos);
    $("#res-limpar").addEventListener("click", () => {
      selU.value = ""; selP.value = ""; selT.value = "";
      carregarResumo();
    });
  }

  const cont = $("#resumo-tipos");
  cont.innerHTML = "";
  (data.tipos || []).forEach((t) => cont.appendChild(card(t.n, t.tipo, "accent")));

  await renderCustos();
}

async function renderCustos() {
  const dim = $("#res-dimensao").value || "locadora";
  const cfg = DIM_CONFIG[dim] || DIM_CONFIG.locadora;
  const p = new URLSearchParams();
  p.set("dimensao", dim);
  if ($("#res-periodo").value)  p.set("pchave",  $("#res-periodo").value);
  if ($("#res-unidade").value)  p.set("unidade", $("#res-unidade").value);
  if ($("#res-tipo").value)     p.set("tipo",    $("#res-tipo").value);
  try {
    const data = await getJSON("/api/custos?" + p.toString());
    if (!Array.isArray(data)) throw new Error(data.erro || "resposta inesperada");

    // totalizadores
    const totEq       = data.reduce((s, r) => s + r.n, 0);
    const totComCusto = data.reduce((s, r) => s + r.n_com_custo, 0);
    const totCusto    = data.reduce((s, r) => s + (r.custo_total || 0), 0);
    const cc = $("#custo-cards");
    cc.innerHTML = "";
    cc.append(
      card(fmtNum(totEq),       "Total equipamentos",      "accent"),
      card(fmtNum(totComCusto), "Com custo registrado",    "amber"),
      card(moeda(totCusto),     "Custo total do período",  "green"),
    );

    // tabela dinâmica
    const headers = [...cfg.headers, "Qtd", "Com custo", "Custo total", "Custo médio/unid."];
    const linhas = data.map((r) => [
      ...cfg.colunas.map((c) => el("td", {}, r[c] || "—")),
      el("td", { class: "num" }, fmtNum(r.n)),
      el("td", { class: "num" }, fmtNum(r.n_com_custo)),
      el("td", { class: "num" }, moeda(r.custo_total)),
      el("td", { class: "num" }, moeda(r.custo_medio)),
    ]);
    $("#custo-tabela").replaceWith(Object.assign(tabela(headers, linhas), { id: "custo-tabela" }));
  } catch (e) {
    toast("Análise de custos: " + e.message + " — reinicie o servidor", "err");
  }
}

// ----------------------------------------------------------------------------
// AUDITORIA — helpers compartilhados
// ----------------------------------------------------------------------------
function _statusBadge(status) {
  if (status === "DEVIDA")     return el("span", { class: "badge devida" }, "DEVIDA");
  if (status === "NÃO DEVIDA") return el("span", { class: "badge ndevida" }, "NÃO DEVIDA");
  if (status === "VERIFICAR")  return el("span", { class: "badge verificar" }, "VERIFICAR");
  return el("span", {}, status || "");
}

function _nomeArquivo(inputEl, spanEl) {
  inputEl.addEventListener("change", () => {
    const f = inputEl.files[0];
    spanEl.textContent = f ? ("📄 " + f.name) : spanEl.dataset.orig;
  });
}

// ----------------------------------------------------------------------------
// AUDITORIA — MULTAS
// ----------------------------------------------------------------------------
let mulResultados = null;
let mulHeaders = [];

_nomeArquivo($("#mul-arquivo"), $("#mul-arq-nome"));
$("#mul-arq-nome").dataset.orig = "📄 Planilha de multas";

async function carregarUltimaDataSaida() {
  const bar = $("#aud-saida-info");
  if (!bar) return;
  try {
    const d = await getJSON("/api/ultima_data_saida");
    if (d.ultima_data) {
      bar.innerHTML = "";
      bar.appendChild(el("span", { class: "si-label" }, "Checklist de saídas:"));
      bar.appendChild(el("span", { class: "si-date" }, d.ultima_data));
      bar.appendChild(el("span", { class: "si-label" }, `— ${d.total} registros`));
    } else {
      bar.innerHTML = "";
      bar.appendChild(el("span", { class: "si-none" }, "⚠ Nenhum checklist de saídas importado. Vá à aba Importar para adicionar."));
    }
  } catch (e) { /* ignora */ }

  const barU = $("#aud-unidocs-info");
  if (!barU) return;
  try {
    const u = await getJSON("/api/ultima_data_unidocs");
    if (u.ultima_data) {
      barU.innerHTML = "";
      barU.appendChild(el("span", { class: "si-label" }, "Unidocs (CT-e):"));
      barU.appendChild(el("span", { class: "si-date" }, u.ultima_data));
      barU.appendChild(el("span", { class: "si-label" }, `— ${u.total} registros`));
    } else {
      barU.innerHTML = "";
      barU.appendChild(el("span", { class: "si-none" }, "⚠ Nenhum CT-e do Unidocs importado. Vá à aba Importar para adicionar."));
    }
  } catch (e) { /* ignora */ }
}

$("#mul-run").addEventListener("click", async () => {
  const arq = $("#mul-arquivo").files[0];
  if (!arq) { toast("Selecione a planilha de multas.", "err"); return; }
  const fd = new FormData();
  fd.append("arquivo", arq);
  $("#mul-info").innerHTML = `<span class="spinner"></span> Verificando…`;
  $("#mul-export").disabled = true;
  mulResultados = null;
  try {
    const r = await fetch("/api/auditoria/multas", { method: "POST", body: fd });
    const data = await r.json();
    if (data.erro) { $("#mul-info").textContent = "Erro: " + data.erro; return; }
    mulResultados = data.resultados;
    mulHeaders = data.headers || [];
    $("#mul-info").innerHTML =
      `<span class="badge devida">${data.devidas} devidas</span>  ` +
      `<span class="badge ndevida">${data.nao_devidas} não devidas</span>  ` +
      `<span class="badge verificar">${data.verificar} verificar</span>  ` +
      `de ${data.total}.`;
    _renderMultas(mulHeaders, data.resultados);
    $("#mul-export").disabled = false;
  } catch (e) {
    $("#mul-info").textContent = "Erro: " + e.message;
  }
});

function _renderMultas(headers, resultados) {
  const hdrs = [...headers,
    "Campo encontrado", "No banco?", "Período coincide?",
    "Unidade na data", "No checklist?", "Data próxima (saída)", "Unidade na data próxima",
    "No Unidocs?", "Data próxima (Unidocs)", "Placa parceira próxima", "STATUS"];
  const linhas = resultados.map((r) => [
    ...headers.map((h) => el("td", {}, String(r[h] ?? ""))),
    el("td", { class: "center" }, r._campo_match || ""),
    el("td", { class: "center" }, r._encontrado_banco === "SIM"
      ? el("span", { class: "badge green" }, "SIM")
      : el("span", { class: "badge gray" }, "NÃO")),
    el("td", { class: "center" }, r._periodo_coincide || ""),
    el("td", {}, r._unidade_momento || ""),
    el("td", { class: "center" }, r._encontrado_saida === "SIM"
      ? el("span", { class: "badge green" }, r._filial_saida || "SIM") : "—"),
    el("td", { class: "center" }, r._saida_data_proxima || "—"),
    el("td", {}, r._saida_filial_proxima || "—"),
    el("td", { class: "center" }, r._encontrado_unidocs === "SIM"
      ? el("span", { class: "badge green" }, r._unidocs_parceira || "SIM")
      : el("span", { class: "badge gray" }, "NÃO")),
    el("td", { class: "center" }, r._unidocs_data_proxima || "—"),
    el("td", {}, r._unidocs_parceira_proxima || "—"),
    el("td", { class: "center" }, _statusBadge(r._status)),
  ]);
  $("#mul-tabela").replaceWith(Object.assign(tabela(hdrs, linhas), { id: "mul-tabela" }));
}

$("#mul-export").addEventListener("click", () => {
  if (!mulResultados) { toast("Faça uma verificação primeiro.", "err"); return; }
  baixarPost("/api/exportar/auditoria/multas", { headers: mulHeaders, resultados: mulResultados });
});

// ----------------------------------------------------------------------------
// AUDITORIA — LOCAÇÃO
// ----------------------------------------------------------------------------
let locResultados = null;
let locHeaders = [];

_nomeArquivo($("#loc-arquivo"), $("#loc-arq-nome"));
$("#loc-arq-nome").dataset.orig = "📄 Planilha de locação";

$("#loc-run").addEventListener("click", async () => {
  const arq = $("#loc-arquivo").files[0];
  if (!arq) { toast("Selecione a planilha de locação.", "err"); return; }
  const fd = new FormData();
  fd.append("arquivo", arq);
  $("#loc-info").innerHTML = `<span class="spinner"></span> Verificando…`;
  $("#loc-export").disabled = true;
  locResultados = null;
  try {
    const r = await fetch("/api/auditoria/locacao", { method: "POST", body: fd });
    const data = await r.json();
    if (data.erro) { $("#loc-info").textContent = "Erro: " + data.erro; return; }
    locResultados = data.resultados;
    locHeaders = data.headers || [];
    $("#loc-info").innerHTML =
      `<span class="badge devida">${data.devidas} devidas</span>  ` +
      `<span class="badge ndevida">${data.nao_devidas} não devidas</span>  ` +
      `<span class="badge verificar">${data.verificar} verificar</span>  ` +
      `de ${data.total}.`;
    _renderLocacao(locHeaders, data.resultados);
    $("#loc-export").disabled = false;
  } catch (e) {
    $("#loc-info").textContent = "Erro: " + e.message;
  }
});

function _renderLocacao(headers, resultados) {
  const hdrs = [...headers,
    "Campo encontrado", "No banco?", "Período coincide?",
    "Períodos coincidentes", "Unidade",
    "Valor cobrado", "Valor recebido (FT)", "Diferença %",
    "Quinzenas sem pagamento FT", "STATUS"];
  const linhas = resultados.map((r) => {
    const dif = r._dif_raw;
    const difCls = dif == null ? "" : dif < 0 ? "telem-sem-telem" : "telem-ok";
    const faltantes = r._quinzenas_faltantes || "";
    const faltanteNode = faltantes
      ? el("span", { class: "badge amber", title: faltantes }, "⚠ " + faltantes)
      : document.createTextNode("—");
    return [
      ...headers.map((h) => el("td", {}, String(r[h] ?? ""))),
      el("td", { class: "center" }, r._campo_match || ""),
      el("td", { class: "center" }, r._encontrado_banco === "SIM"
        ? el("span", { class: "badge green" }, "SIM")
        : el("span", { class: "badge gray" }, "NÃO")),
      el("td", { class: "center" }, r._periodo_coincide || ""),
      el("td", {}, r._periodos_coincidentes || ""),
      el("td", {}, r._unidade || ""),
      el("td", { class: "center" }, r._valor_cobrado || "—"),
      el("td", { class: "center" }, r._valor_recebido || "—"),
      el("td", { class: `center ${difCls}` }, r._dif_percentual || "—"),
      el("td", {}, faltanteNode),
      el("td", { class: "center" }, _statusBadge(r._status)),
    ];
  });
  $("#loc-tabela").replaceWith(Object.assign(tabela(hdrs, linhas), { id: "loc-tabela" }));
}

$("#loc-export").addEventListener("click", () => {
  if (!locResultados) { toast("Faça uma verificação primeiro.", "err"); return; }
  baixarPost("/api/exportar/auditoria/locacao", { headers: locHeaders, resultados: locResultados });
});

// ----------------------------------------------------------------------------
// STRESS TEST
// ----------------------------------------------------------------------------
let stDados = [];
let stUnidadesFiltro = new Set();
let stSortCol = null;
let stSortDir = "asc";

function carregarStress() {
  // pré-preenche mês atual se vazio
  if (!$("#st-mes").value) {
    const hoje = new Date();
    $("#st-mes").value = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`;
  }
}

$("#st-run").addEventListener("click", rodarStressTest);
$("#st-mes").addEventListener("keydown", (e) => { if (e.key === "Enter") rodarStressTest(); });

async function rodarStressTest() {
  const mesVal = $("#st-mes").value;
  if (!mesVal) { toast("Selecione o mês.", "err"); return; }
  const [ano, mes] = mesVal.split("-");
  $("#st-info").innerHTML = `<span class="spinner"></span> Analisando…`;
  $("#st-cards").innerHTML = "";
  try {
    stDados = await getJSON(`/api/stress_test?ano=${ano}&mes=${mes}`);
    _popularUnidadesMS(stDados);
    stSortCol = null; stSortDir = "asc";
    _renderStress(stDados);
  } catch (e) {
    $("#st-info").textContent = "Erro: " + e.message;
  }
}

$("#st-somente-problemas").addEventListener("change", () => { if (stDados.length) _renderStress(stDados); });

// Chips de unidade
function _popularUnidadesMS(dados) {
  const unidades = [...new Set(dados.map((r) => r.unidade || "").filter(Boolean))].sort();
  const wrap = $("#st-unidade-chips");
  wrap.innerHTML = "";
  stUnidadesFiltro.clear();
  unidades.forEach((u) => {
    const btn = el("button", { type: "button", class: "chip" }, u);
    btn.addEventListener("click", () => {
      if (stUnidadesFiltro.has(u)) { stUnidadesFiltro.delete(u); btn.classList.remove("ativo"); }
      else { stUnidadesFiltro.add(u); btn.classList.add("ativo"); }
      if (stDados.length) _renderStress(stDados);
    });
    wrap.appendChild(btn);
  });
}

// Extratores de valor para ordenação (por índice de coluna)
const _ST_SORT_KEY = [
  (r) => r.tipo || "",
  (r) => r.placa || "",
  (r) => r.unidade || "",
  (r) => r.n_saidas ?? 0,
  (r) => { // Último checklist DD/MM/YYYY → YYYYMMDD para comparação
    const d = r.ultima_saida;
    if (!d) return "00000000";
    const [dd, mm, aa] = d.split("/");
    return `${aa}${mm}${dd}`;
  },
  (r) => r.dias_sem_saida ?? 99999,
  (r) => Object.entries(r.por_filial || {}).map(([f, n]) => `${f}:${n}`).join(","),
  (r) => { // Status: sem_saida=0, divergente=1, sem_checklist=2, ok=3
    if (!r.tem_checklist) return 2;
    if (r.sem_saida) return 0;
    if (r.filial_divergente) return 1;
    return 3;
  },
];

function _renderStress(dados) {
  if (!dados.length) {
    $("#st-info").textContent = "Nenhuma placa encontrada para o mês selecionado.";
    $("#st-tabela").replaceWith(Object.assign(document.createElement("table"), { id: "st-tabela" }));
    return;
  }

  // Filtra por unidade selecionada (multi-select)
  const base = stUnidadesFiltro.size > 0
    ? dados.filter((r) => stUnidadesFiltro.has(r.unidade || ""))
    : dados;

  // Cards e resumo usam `base` (com filtro de unidade, sem o checkbox "só problemas")
  const total      = base.length;
  const semSaida   = base.filter((r) => r.sem_saida && r.tem_checklist).length;
  const divergente = base.filter((r) => r.filial_divergente).length;
  const semDados   = base.filter((r) => !r.tem_checklist).length;
  const ok         = total - semSaida - divergente - semDados;

  const cardsEl = $("#st-cards");
  cardsEl.innerHTML = "";
  cardsEl.appendChild(card(total,      "Total de placas",        ""));
  cardsEl.appendChild(card(ok,         "Com saída OK",           "green"));
  cardsEl.appendChild(card(semSaida,   "Sem saída no mês",       semSaida   ? "red"    : ""));
  cardsEl.appendChild(card(divergente, "Filial divergente",      divergente ? "orange" : ""));
  if (semDados) cardsEl.appendChild(card(semDados, "Sem checklist (T1)", "gray"));

  // Resumo por filial — agrupado sobre `base` (respeita filtro de unidade)
  const porFilialMap = {};
  for (const r of base) {
    const f = r.unidade || "(sem unidade)";
    if (!porFilialMap[f]) porFilialMap[f] = { total: 0, ok: 0, sem_saida: 0, divergente: 0, sem_checklist: 0 };
    porFilialMap[f].total++;
    if (!r.tem_checklist)         porFilialMap[f].sem_checklist++;
    else if (r.sem_saida)         porFilialMap[f].sem_saida++;
    else if (r.filial_divergente) porFilialMap[f].divergente++;
    else                          porFilialMap[f].ok++;
  }
  const filiaisOrdenadas = Object.keys(porFilialMap).sort();
  const hdrsF = ["Filial / Unidade", "Total", "OK", "Sem saída", "Filial divergente", "Sem checklist"];
  const linhasF = filiaisOrdenadas.map((f) => {
    const g = porFilialMap[f];
    const temProblema = g.sem_saida > 0 || g.divergente > 0;
    return [
      el("td", { class: temProblema ? "st-filial-nome problema" : "st-filial-nome" }, f),
      el("td", { class: "num" }, String(g.total)),
      el("td", { class: "num" }, g.ok            ? el("span", { class: "badge green"  }, String(g.ok))            : document.createTextNode("—")),
      el("td", { class: "num" }, g.sem_saida     ? el("span", { class: "badge red"    }, String(g.sem_saida))     : document.createTextNode("—")),
      el("td", { class: "num" }, g.divergente    ? el("span", { class: "badge orange" }, String(g.divergente))    : document.createTextNode("—")),
      el("td", { class: "num" }, g.sem_checklist ? el("span", { class: "badge gray"   }, String(g.sem_checklist)) : document.createTextNode("—")),
    ];
  });
  const tblFilial = tabela(hdrsF, linhasF);
  tblFilial.classList.add("st-resumo-filial");
  const resumoFilialEl = document.getElementById("st-resumo-filial") || el("div", { id: "st-resumo-filial", class: "st-resumo-wrap" });
  resumoFilialEl.innerHTML = "<h3 class='st-sub'>Resumo por filial</h3>";
  resumoFilialEl.appendChild(tblFilial);
  const stTabela0 = document.getElementById("st-tabela");
  if (!document.getElementById("st-resumo-filial")) stTabela0.before(resumoFilialEl);

  // Aplica checkbox "só problemas" sobre `base`
  const somente = $("#st-somente-problemas").checked;
  let visiveis = somente ? base.filter((r) => (r.sem_saida && r.tem_checklist) || r.filial_divergente) : base;

  $("#st-info").textContent = somente
    ? `${visiveis.length} com problema(s) de ${total} placa(s) analisada(s).`
    : `${total} placa(s) analisada(s).`;

  // Ordenação
  if (stSortCol !== null) {
    const key = _ST_SORT_KEY[stSortCol];
    visiveis = [...visiveis].sort((a, b) => {
      const va = key(a), vb = key(b);
      if (va < vb) return stSortDir === "asc" ? -1 : 1;
      if (va > vb) return stSortDir === "asc" ? 1 : -1;
      return 0;
    });
  }

  // Tabela de placas
  const hdrs = ["Tipo", "Placa", "Unidade", "Qtd saídas", "Último checklist", "Dias sem saída", "Por filial", "Status"];
  const linhas = visiveis.map((r) => {
    const porFilialTxt = Object.entries(r.por_filial || {})
      .map(([f, n]) => `${f}: ${n}`)
      .join(" · ") || "—";

    let statusNode;
    if (!r.tem_checklist) {
      statusNode = el("span", { class: "badge gray" }, "sem checklist");
    } else if (r.sem_saida) {
      statusNode = el("span", { class: "badge red" }, "sem saída");
    } else if (r.filial_divergente) {
      statusNode = el("span", { class: "badge orange" }, "filial divergente");
    } else {
      statusNode = el("span", { class: "badge green" }, "ok");
    }

    let diasNode;
    if (r.dias_sem_saida === null) {
      diasNode = el("span", { class: "dias-sem-saida" }, "nunca");
    } else if (r.dias_sem_saida > 0) {
      diasNode = el("span", { class: "dias-sem-saida" }, `${r.dias_sem_saida}d`);
    } else {
      diasNode = document.createTextNode("—");
    }

    return [
      el("td", { class: "center" }, r.tipo || ""),
      el("td", {}, placaBadge(r.placa, null)),
      el("td", {}, r.unidade || ""),
      el("td", { class: "center" }, String(r.n_saidas)),
      el("td", { class: "center st-data" }, r.ultima_saida || "—"),
      el("td", { class: "center" }, diasNode),
      el("td", { class: "st-filial" }, porFilialTxt),
      el("td", { class: "center" }, statusNode),
    ];
  });

  const novaTabela = Object.assign(tabela(hdrs, linhas), { id: "st-tabela" });

  // Cabeçalhos clicáveis para ordenação
  novaTabela.querySelectorAll("th").forEach((th, i) => {
    th.classList.add("th-sort");
    const icon = el("span", { class: stSortCol === i ? "sort-icon th-sorted" : "sort-icon" },
      stSortCol === i ? (stSortDir === "asc" ? " ▲" : " ▼") : " ⇅");
    th.appendChild(icon);
    th.addEventListener("click", () => {
      if (stSortCol === i) stSortDir = stSortDir === "asc" ? "desc" : "asc";
      else { stSortCol = i; stSortDir = "asc"; }
      _renderStress(stDados);
    });
  });

  document.getElementById("st-tabela").replaceWith(novaTabela);
}

$("#st-export").addEventListener("click", () => {
  if (!stDados.length) { toast("Faça uma análise primeiro.", "err"); return; }
  const mesVal = $("#st-mes").value || "";
  const [ano, mes] = mesVal.split("-");
  window.location.href = `/api/exportar/stress_test?ano=${ano}&mes=${mes}`;
});

// ============================================================================
// TELEMETRIA
// ============================================================================
let telemDados = [];

// --- Status central de importações ---
async function carregarStatusImportacoes() {
  // FT: última importação do histórico
  try {
    const hist = await getJSON("/api/historico");
    const bar = $("#ft-status-bar");
    if (bar) {
      if (hist.length) {
        const last = hist[0];
        bar.className = "imp-status ok";
        bar.textContent = `✓ Última importação: ${last.imported_at} · ${last.arquivo}`;
      } else {
        bar.className = "imp-status";
        bar.textContent = "Nenhuma importação registrada.";
      }
    }
  } catch (_) {}

  // Checklist T2
  try {
    const d = await getJSON("/api/ultima_data_saida");
    const bar = $("#checklist-status-bar");
    if (bar) {
      if (d.total > 0) {
        bar.className = "imp-status ok";
        bar.textContent = `✓ ${d.total.toLocaleString("pt-BR")} registros · última data: ${d.ultima_data}`;
      } else {
        bar.className = "imp-status";
        bar.textContent = "Nenhum registro importado.";
      }
    }
  } catch (_) {}

  // Unidocs T1
  try {
    const d = await getJSON("/api/ultima_data_unidocs");
    const bar = $("#unidocs-status-bar");
    if (bar) {
      if (d.total > 0) {
        bar.className = "imp-status ok";
        bar.textContent = `✓ ${d.total.toLocaleString("pt-BR")} registros · última data: ${d.ultima_data}`;
      } else {
        bar.className = "imp-status";
        bar.textContent = "Nenhum registro importado.";
      }
    }
  } catch (_) {}

  // Geotab + Trimble
  try {
    const d = await getJSON("/api/telemetria/info");
    const geoEl = $("#geo-status");
    if (geoEl) {
      if (d.geotab.total > 0) {
        geoEl.className = "imp-status ok";
        geoEl.textContent = `✓ ${d.geotab.total.toLocaleString("pt-BR")} placas · ${d.geotab.importado_em}`;
      } else {
        geoEl.className = "imp-status";
        geoEl.textContent = "Nenhuma placa importada.";
      }
    }
    const triEl = $("#tri-status");
    if (triEl) {
      if (d.trimble.total > 0) {
        triEl.className = "imp-status ok";
        triEl.textContent = `✓ ${d.trimble.total.toLocaleString("pt-BR")} placas · ${d.trimble.importado_em}`;
      } else {
        triEl.className = "imp-status";
        triEl.textContent = "Nenhuma placa importada.";
      }
    }
  } catch (_) {}

  // KM Geotab + KM Veltec
  try {
    const d = await getJSON("/api/km-mensal/info");
    const kmGeoEl = $("#kmgeo-status");
    if (kmGeoEl) {
      kmGeoEl.className = d.geotab.total ? "imp-status ok" : "imp-status";
      kmGeoEl.textContent = d.geotab.total
        ? `✓ ${d.geotab.total.toLocaleString("pt-BR")} registros · ${d.geotab.meses} mês(es) · ${d.geotab.importado_em}`
        : "Nenhum mês importado.";
    }
    const kmVelEl = $("#kmvel-status");
    if (kmVelEl) {
      kmVelEl.className = d.veltec.total ? "imp-status ok" : "imp-status";
      kmVelEl.textContent = d.veltec.total
        ? `✓ ${d.veltec.total.toLocaleString("pt-BR")} registros · ${d.veltec.meses} mês(es) · ${d.veltec.importado_em}`
        : "Nenhum mês importado.";
    }
  } catch (_) {}

  // Combustível
  try {
    const d = await getJSON("/api/combustivel/info");
    const combEl = $("#comb-status");
    if (combEl) {
      combEl.className = d.total ? "imp-status ok" : "imp-status";
      combEl.textContent = d.total
        ? `✓ ${d.total.toLocaleString("pt-BR")} abastecimentos · ${d.meses} mês(es) · ${d.importado_em}`
        : "Nenhum mês importado.";
    }
  } catch (_) {}

  // GINFO
  try {
    const d = await getJSON("/api/ginfo/info");
    const bar = $("#ginfo-status-bar");
    if (bar) {
      bar.className = d.total ? "imp-status ok" : "imp-status";
      bar.textContent = d.total
        ? `✓ ${d.total.toLocaleString("pt-BR")} placas · importado em ${d.importado_em}`
        : "Nenhuma importação registrada.";
    }
  } catch (_) {}
}

// --- Importação Geotab ---
const geoFile = $("#geo-file");
const geoNome = $("#geo-file-nome");
geoFile.addEventListener("change", () => {
  geoNome.textContent = geoFile.files.length ? `📡 ${geoFile.files[0].name}` : "📡 Selecionar arquivo Geotab";
});
$("#geo-import-btn").addEventListener("click", async () => {
  if (!geoFile.files.length) { toast("Selecione o arquivo Geotab.", "err"); return; }
  const fd = new FormData();
  fd.append("arquivo", geoFile.files[0]);
  const statusEl = $("#geo-status");
  statusEl.className = "imp-status";
  statusEl.innerHTML = `<span class="spinner"></span> Importando…`;
  try {
    const d = await fetch("/api/importar/geotab", { method: "POST", body: fd }).then(r => r.json());
    if (d.erro) { statusEl.className = "imp-status err"; statusEl.textContent = "Erro: " + d.erro; return; }
    statusEl.className = "imp-status ok";
    statusEl.textContent = `✓ ${d.total} placas importadas — ${d.importado_em}`;
    geoFile.value = ""; geoNome.textContent = "📡 Selecionar arquivo Geotab";
    toast("Geotab importado.", "ok");
    carregarStatusImportacoes();
  } catch (e) {
    statusEl.className = "imp-status err";
    statusEl.textContent = "Erro: " + e.message;
  }
});

// --- Importação Trimble ---
const triFile = $("#tri-file");
const triNome = $("#tri-file-nome");
triFile.addEventListener("change", () => {
  triNome.textContent = triFile.files.length ? `📡 ${triFile.files[0].name}` : "📡 Selecionar arquivo Trimble";
});
$("#tri-import-btn").addEventListener("click", async () => {
  if (!triFile.files.length) { toast("Selecione o arquivo Trimble.", "err"); return; }
  const fd = new FormData();
  fd.append("arquivo", triFile.files[0]);
  const statusEl = $("#tri-status");
  statusEl.className = "imp-status";
  statusEl.innerHTML = `<span class="spinner"></span> Importando…`;
  try {
    const d = await fetch("/api/importar/trimble", { method: "POST", body: fd }).then(r => r.json());
    if (d.erro) { statusEl.className = "imp-status err"; statusEl.textContent = "Erro: " + d.erro; return; }
    statusEl.className = "imp-status ok";
    statusEl.textContent = `✓ ${d.total} placas importadas — ${d.importado_em}`;
    triFile.value = ""; triNome.textContent = "📡 Selecionar arquivo Trimble";
    toast("Trimble importado.", "ok");
    carregarStatusImportacoes();
  } catch (e) {
    statusEl.className = "imp-status err";
    statusEl.textContent = "Erro: " + e.message;
  }
});

// --- Info inicial (placas já importadas) ---
async function carregarTelemInfo() {
  try {
    const d = await getJSON("/api/telemetria/info");
    const geoEl = $("#geo-status");
    const triEl = $("#tri-status");
    if (d.geotab.total > 0) {
      geoEl.className = "imp-status ok";
      geoEl.textContent = `✓ ${d.geotab.total} placas no banco — ${d.geotab.importado_em}`;
    }
    if (d.trimble.total > 0) {
      triEl.className = "imp-status ok";
      triEl.textContent = `✓ ${d.trimble.total} placas no banco — ${d.trimble.importado_em}`;
    }
  } catch (_) {}
}

// --- Cruzamento ---
const STATUS_LABEL = {
  ok:                  "OK",
  sem_monitoramento:   "Sem monitoramento",
  fora_ft:             "Fora do FT",
  ajuste_placa:        "Ajuste de placa",
  divergencia_unidade: "Divergência de unidade",
};
const STATUS_CLASS = {
  ok:                  "telem-ok",
  sem_monitoramento:   "telem-sem-telem",
  fora_ft:             "telem-sem-cad",
  ajuste_placa:        "telem-divergente",
  divergencia_unidade: "telem-div-unid",
};

let telemStatusFiltro = new Set();
let telemSortCol = null;
let telemSortDir = "asc";

const _TELEM_SORT_KEY = [
  (r) => r.placa || "",
  (r) => r.tipo  || "",
  (r) => r.unidade_db || "",
  (r) => r.em_geotab  ? 1 : 0,
  (r) => r.em_trimble ? 1 : 0,
  (r) => r.unidade_telem || "",
  (r) => r.status || "",
];

function _renderTelemetria(dados) {
  // Chips de status (reconstrói se mudou de análise)
  const chipWrap = $("#telem-chip-status");
  chipWrap.innerHTML = "";
  const ordens = ["fora_ft", "sem_monitoramento", "divergencia_unidade", "ajuste_placa", "ok"];
  ordens.forEach((s) => {
    const b = el("button", { type: "button", class: "chip" + (telemStatusFiltro.has(s) ? " ativo" : "") }, STATUS_LABEL[s]);
    b.dataset.status = s;
    b.addEventListener("click", () => {
      if (telemStatusFiltro.has(s)) { telemStatusFiltro.delete(s); b.classList.remove("ativo"); }
      else { telemStatusFiltro.add(s); b.classList.add("ativo"); }
      _renderTelemetria(telemDados);
    });
    chipWrap.appendChild(b);
  });

  const soProblemas = $("#telem-so-problemas").checked;
  const PROBLEMAS = new Set(["sem_monitoramento", "fora_ft", "ajuste_placa", "divergencia_unidade"]);

  let visiveis = dados.resultados;
  if (telemStatusFiltro.size > 0) visiveis = visiveis.filter(r => telemStatusFiltro.has(r.status));
  if (soProblemas) visiveis = visiveis.filter(r => PROBLEMAS.has(r.status));

  if (telemSortCol !== null) {
    const key = _TELEM_SORT_KEY[telemSortCol];
    visiveis = [...visiveis].sort((a, b) => {
      const va = key(a), vb = key(b);
      if (va < vb) return telemSortDir === "asc" ? -1 : 1;
      if (va > vb) return telemSortDir === "asc" ? 1 : -1;
      return 0;
    });
  }

  // Cards
  const t = dados.totais;
  const cardsEl = $("#telem-cards");
  cardsEl.innerHTML = "";
  cardsEl.appendChild(card(t.total,               "Total analisado",        ""));
  cardsEl.appendChild(card(t.ok,                  "OK",                     t.ok > 0 ? "green" : ""));
  cardsEl.appendChild(card(t.fora_ft,             "Fora do FT",             t.fora_ft > 0 ? "red" : ""));
  cardsEl.appendChild(card(t.sem_monitoramento,   "Sem monitoramento",      t.sem_monitoramento > 0 ? "red" : ""));
  cardsEl.appendChild(card(t.divergencia_unidade, "Divergência de unidade", (t.divergencia_unidade || 0) > 0 ? "purple" : ""));
  cardsEl.appendChild(card(t.ajuste_placa,        "Ajuste de placa",        t.ajuste_placa > 0 ? "orange" : ""));

  $("#telem-info").textContent =
    `BD: ${dados.db_placas} placas · Geotab: ${dados.geo_placas} · Trimble: ${dados.tri_placas} · Exibindo ${visiveis.length} registro(s).`;

  // --- Tabela resumo por unidade canônica (usa todos os resultados, sem filtro de status) ---
  const GRUPO_LABEL = {
    LONDRINA:      "CDD LONDRINA",
    SAO_CRISTOVAO: "CDD SAO CRISTOVAO",
    FCO_BELTRAO:   "CDS FCO BELTRAO",
    DIADEMA:       "CDD DIADEMA",
    FOZ_IGUACU:    "CDD FOZ DO IGUACU",
    PONTA_GROSSA:  "PONTA GROSSA",
    CASCAVEL:      "CDD CASCAVEL",
    PRAIA_GRANDE:  "CDD PRAIA GRANDE",
    PETROPOLIS:    "CDD PETROPOLIS",
    ARACAJU:       "CDD ARACAJU",
    SALVADOR:      "CDD SALVADOR",
    ESTANCIA:      "ESTANCIA",
    CAMACARI:      "CDL CAMAÇARI-INTERNALIZAÇÃO",
  };
  const resumoMap = {};
  for (const r of dados.resultados) {
    const g = r.grupo || "—";
    if (!resumoMap[g]) resumoMap[g] = { total: 0, ok: 0, fora_ft: 0, sem_monitoramento: 0, divergencia_unidade: 0, ajuste_placa: 0 };
    resumoMap[g].total++;
    if (resumoMap[g][r.status] !== undefined) resumoMap[g][r.status]++;
  }
  const _n = (v) => v || "—";
  const resumoLinhas = Object.entries(resumoMap)
    .sort(([a], [b]) => (GRUPO_LABEL[a] || a).localeCompare(GRUPO_LABEL[b] || b, "pt-BR"))
    .map(([gid, c]) => [
      el("td", {}, GRUPO_LABEL[gid] || gid),
      el("td", { style: "text-align:center" }, c.total),
      el("td", { class: "telem-ok",         style: "text-align:center" }, _n(c.ok)),
      el("td", { class: "telem-sem-cad",    style: "text-align:center" }, _n(c.fora_ft)),
      el("td", { class: "telem-sem-telem",  style: "text-align:center" }, _n(c.sem_monitoramento)),
      el("td", { class: "telem-div-unid",   style: "text-align:center" }, _n(c.divergencia_unidade)),
      el("td", { class: "telem-divergente", style: "text-align:center" }, _n(c.ajuste_placa)),
    ]);
  const tot = dados.totais;
  const b6 = "font-weight:600";
  resumoLinhas.push([
    el("td", { style: b6 }, "TOTAL"),
    el("td", { style: `text-align:center;${b6}` }, tot.total),
    el("td", { class: "telem-ok",         style: `text-align:center;${b6}` }, _n(tot.ok)),
    el("td", { class: "telem-sem-cad",    style: `text-align:center;${b6}` }, _n(tot.fora_ft)),
    el("td", { class: "telem-sem-telem",  style: `text-align:center;${b6}` }, _n(tot.sem_monitoramento)),
    el("td", { class: "telem-div-unid",   style: `text-align:center;${b6}` }, _n(tot.divergencia_unidade || 0)),
    el("td", { class: "telem-divergente", style: `text-align:center;${b6}` }, _n(tot.ajuste_placa)),
  ]);
  const resumoHdrs = ["Unidade", "Total", "OK", "Fora do FT", "Sem monitoramento", "Div. Unidade", "Ajuste de placa"];
  const resumoTabela = tabela(resumoHdrs, resumoLinhas);
  resumoTabela.id = "telem-resumo";
  const resumoWrap = $("#telem-resumo-wrap");
  resumoWrap.innerHTML = "";
  resumoWrap.appendChild(resumoTabela);

  const hdrs = ["Placa", "Tipo", "Unidade (FT)", "Geotab", "Trimble", "Unidade Telemetria", "Status"];
  const linhas = visiveis.map((r) => {
    const cls = STATUS_CLASS[r.status] || "";

    // Coluna Geotab: mostra placa original da telemetria quando difere do registro
    const geoTxt = r.em_geotab
      ? (r.placa_geotab && r.placa_geotab !== r.placa
          ? el("span", {}, [el("span", { class: "badge green" }, "Sim"), document.createTextNode(" " + r.placa_geotab)])
          : el("span", { class: "badge green" }, "Sim"))
      : el("span", { class: "badge gray" }, "Não");

    const triTxt = r.em_trimble
      ? (r.placa_trimble && r.placa_trimble !== r.placa
          ? el("span", {}, [el("span", { class: "badge green" }, "Sim"), document.createTextNode(" " + r.placa_trimble)])
          : el("span", { class: "badge green" }, "Sim"))
      : el("span", { class: "badge gray" }, "Não");

    // Coluna Unidade Telemetria: destaca em roxo quando diverge do FT
    const isDivUnid = r.status === "divergencia_unidade";
    let unidTelemTxt;
    if (!r.unidade_telem) {
      unidTelemTxt = "—";
    } else if (isDivUnid) {
      const warn = el("span", { class: "telem-div-unid", title: `FT: ${r.unidade_db}` }, "⚠ " + r.unidade_telem);
      if (r.ultima_filial_checklist) {
        const _d = r.ultima_data_checklist;
        const dataChk = _d ? " · " + _d.slice(8,10) + "/" + _d.slice(5,7) + "/" + _d.slice(2,4) : "";
        const chkEl = el("small", { style: "display:block;opacity:.7;margin-top:3px" },
          "📋 " + r.ultima_filial_checklist + dataChk);
        const wrap = el("div", {});
        wrap.appendChild(warn);
        wrap.appendChild(chkEl);
        unidTelemTxt = wrap;
      } else {
        unidTelemTxt = warn;
      }
    } else {
      unidTelemTxt = r.unidade_telem;
    }

    return [
      el("td", {}, placaBadge(r.placa, null)),
      el("td", { class: "center" }, r.tipo || "—"),
      el("td", {}, r.unidade_db || "—"),
      el("td", { class: "center" }, geoTxt),
      el("td", { class: "center" }, triTxt),
      el("td", {}, unidTelemTxt),
      el("td", { class: "center" }, el("span", { class: cls }, STATUS_LABEL[r.status] || r.status)),
    ];
  });

  const novaTabela = tabela(hdrs, linhas);
  novaTabela.id = "telem-tabela";
  novaTabela.querySelectorAll("th").forEach((th, i) => {
    th.classList.add("th-sort");
    const icon = el("span", { class: telemSortCol === i ? "sort-icon th-sorted" : "sort-icon" },
      telemSortCol === i ? (telemSortDir === "asc" ? " ▲" : " ▼") : " ⇅");
    th.appendChild(icon);
    th.addEventListener("click", () => {
      if (telemSortCol === i) telemSortDir = telemSortDir === "asc" ? "desc" : "asc";
      else { telemSortCol = i; telemSortDir = "asc"; }
      _renderTelemetria(telemDados);
    });
  });
  $("#telem-tabela").replaceWith(novaTabela);
}

$("#telem-run").addEventListener("click", async () => {
  $("#telem-info").innerHTML = `<span class="spinner"></span> Cruzando…`;
  $("#telem-cards").innerHTML = "";
  try {
    telemDados = await getJSON("/api/telemetria/cruzamento");
    telemSortCol = null; telemSortDir = "asc";
    _renderTelemetria(telemDados);
  } catch (e) {
    $("#telem-info").textContent = "Erro: " + e.message;
  }
});

$("#telem-so-problemas").addEventListener("change", () => {
  if (telemDados.resultados) _renderTelemetria(telemDados);
});

$("#telem-export").addEventListener("click", () => {
  if (!telemDados.resultados) { toast("Faça o cruzamento primeiro.", "err"); return; }
  window.location.href = "/api/exportar/telemetria";
});

// ----------------------------------------------------------------------------
// KM MENSAL
// ----------------------------------------------------------------------------
const MESES_ABREV = ["", "Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const mesLabel = (ano, mes) => `${MESES_ABREV[mes] || mes}/${ano}`;

let kmMesesCarregados = false;
let kmCarregado = false;

// Importação (cartões na aba "Importar" — mesmo padrão do Geotab/Trimble de Telemetria)
async function importarKmArquivos(fileInput, statusEl, nomeSpan, nomeDefault) {
  if (!fileInput.files.length) { toast("Selecione ao menos um arquivo.", "err"); return; }
  const fd = new FormData();
  [...fileInput.files].forEach((f) => fd.append("arquivos", f));
  statusEl.className = "imp-status";
  statusEl.innerHTML = `<span class="spinner"></span> Importando…`;
  try {
    const r = await fetch("/api/km-mensal/importar", { method: "POST", body: fd });
    const d = await r.json();
    const resultados = d.resultados || [];
    const erros = resultados.filter((x) => x.erro);
    const ok = resultados.filter((x) => !x.erro);
    if (ok.length === 0 && erros.length > 0) {
      statusEl.className = "imp-status err";
      statusEl.textContent = "Erro: " + erros.map((e) => e.erro).join(" · ");
    } else {
      const totalRegs = ok.reduce((s, x) => s + (x.total || 0), 0);
      statusEl.className = "imp-status ok";
      statusEl.textContent = `✓ ${ok.length} arquivo(s) importado(s) — ${totalRegs.toLocaleString("pt-BR")} registro(s)`
        + (erros.length ? ` · ${erros.length} com erro` : "");
      toast("Importação concluída.", "ok");
    }
    kmMesesCarregados = false; // força recarregar filtros/dados na próxima vez que abrir a aba KM Mensal
  } catch (e) {
    statusEl.className = "imp-status err";
    statusEl.textContent = "Erro: " + e.message;
  }
  fileInput.value = "";
  nomeSpan.textContent = nomeDefault;
}

const kmGeoFile = $("#kmgeo-file");
const kmGeoNome = $("#kmgeo-file-nome");
const KMGEO_NOME_PADRAO = "📡 Selecionar arquivo(s) Geotab";
kmGeoFile.addEventListener("change", () => {
  kmGeoNome.textContent = kmGeoFile.files.length ? `📡 ${kmGeoFile.files.length} arquivo(s) selecionado(s)` : KMGEO_NOME_PADRAO;
});
$("#kmgeo-import-btn").addEventListener("click", () =>
  importarKmArquivos(kmGeoFile, $("#kmgeo-status"), kmGeoNome, KMGEO_NOME_PADRAO));

const kmVelFile = $("#kmvel-file");
const kmVelNome = $("#kmvel-file-nome");
const KMVEL_NOME_PADRAO = "📡 Selecionar arquivo(s) Veltec";
kmVelFile.addEventListener("change", () => {
  kmVelNome.textContent = kmVelFile.files.length ? `📡 ${kmVelFile.files.length} arquivo(s) selecionado(s)` : KMVEL_NOME_PADRAO;
});
$("#kmvel-import-btn").addEventListener("click", () =>
  importarKmArquivos(kmVelFile, $("#kmvel-status"), kmVelNome, KMVEL_NOME_PADRAO));

// Importação — Combustível
async function importarCombustivelArquivos(fileInput, statusEl, nomeSpan, nomeDefault) {
  if (!fileInput.files.length) { toast("Selecione ao menos um arquivo.", "err"); return; }
  const fd = new FormData();
  [...fileInput.files].forEach((f) => fd.append("arquivos", f));
  statusEl.className = "imp-status";
  statusEl.innerHTML = `<span class="spinner"></span> Importando…`;
  try {
    const r = await fetch("/api/combustivel/importar", { method: "POST", body: fd });
    const d = await r.json();
    const resultados = d.resultados || [];
    const erros = resultados.filter((x) => x.erro);
    const ok = resultados.filter((x) => !x.erro);
    if (ok.length === 0 && erros.length > 0) {
      statusEl.className = "imp-status err";
      statusEl.textContent = "Erro: " + erros.map((e) => e.erro).join(" · ");
    } else {
      const novos = ok.reduce((s, x) => s + (x.novos || 0), 0);
      const atualizados = ok.reduce((s, x) => s + (x.atualizados || 0), 0);
      const diesel = ok.reduce((s, x) => s + (x.diesel || 0), 0);
      statusEl.className = "imp-status ok";
      statusEl.textContent = `✓ ${ok.length} arquivo(s) — ${diesel.toLocaleString("pt-BR")} linhas de diesel, `
        + `${novos.toLocaleString("pt-BR")} novo(s), ${atualizados.toLocaleString("pt-BR")} atualizado(s)`
        + (erros.length ? ` · ${erros.length} com erro` : "");
      toast("Importação concluída.", "ok");
    }
    combMesesCarregados = false; // força recarregar filtros/dados na próxima vez que abrir a aba Combustível
  } catch (e) {
    statusEl.className = "imp-status err";
    statusEl.textContent = "Erro: " + e.message;
  }
  fileInput.value = "";
  nomeSpan.textContent = nomeDefault;
}

const combFile = $("#comb-file");
const combNome = $("#comb-file-nome");
const COMB_NOME_PADRAO = "⛽ Selecionar arquivo(s) de abastecimento";
combFile.addEventListener("change", () => {
  combNome.textContent = combFile.files.length ? `⛽ ${combFile.files.length} arquivo(s) selecionado(s)` : COMB_NOME_PADRAO;
});
$("#comb-import-btn").addEventListener("click", () =>
  importarCombustivelArquivos(combFile, $("#comb-status"), combNome, COMB_NOME_PADRAO));

async function carregarFiltrosKm() {
  if (kmMesesCarregados) return;
  kmMesesCarregados = true;
  try {
    const [meses, totaisTodos] = await Promise.all([
      getJSON("/api/km-mensal/meses"),
      getJSON("/api/km-mensal/totais"),
    ]);
    if (!_kmMesPicker) {
      _kmMesPicker = new MesPicker($("#km-mes-picker"), atualizarKmTabelas);
    }
    _kmMesPicker.setMeses(meses);

    // Unidades já vêm consolidadas do servidor (grupo canônico de CDD).
    const unidades = new Set(totaisTodos.map((t) => t.unidade));
    const selUnid = $("#km-filtro-unidade");
    selUnid.innerHTML = '<option value="">Todas</option>';
    [...unidades].sort((a, b) => a.localeCompare(b, "pt-BR"))
      .forEach((u) => selUnid.appendChild(el("option", { value: u }, u)));
  } catch (_) {}
}

function kmFiltros() {
  const params = new URLSearchParams();
  if (_kmMesPicker) {
    const mp = _kmMesPicker.getMesesParam();
    if (mp) params.set("meses", mp);
  }
  const unidade = $("#km-filtro-unidade").value;
  if (unidade) params.set("unidade", unidade);
  const fonte = $("#km-filtro-fonte").value;
  if (fonte) params.set("fonte", fonte);
  return params;
}

// ── Gestão de importações (KM e Combustível) ─────────────────────────────
const MESES_NOME = ["","Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

function renderImportacaoLista(lista, containerEl, onExcluir) {
  containerEl.innerHTML = "";
  if (!lista || lista.length === 0) {
    containerEl.textContent = "Nenhuma importação registrada.";
    return;
  }
  const tbl = el("table", { style: "width:100%;border-collapse:collapse;font-size:13px" });
  const thead = el("thead");
  thead.appendChild(el("tr", {},
    el("th", { style: "text-align:left;padding:4px 8px" }, "Fonte"),
    el("th", { style: "text-align:left;padding:4px 8px" }, "Mês"),
    el("th", { style: "text-align:right;padding:4px 8px" }, "Registros"),
    el("th", { style: "text-align:right;padding:4px 8px" }, "Diários"),
    el("th", { style: "text-align:left;padding:4px 8px" }, "Importado em"),
    el("th", { style: "padding:4px 8px" }, ""),
  ));
  tbl.appendChild(thead);
  const tbody = el("tbody");
  lista.forEach(imp => {
    const tr = el("tr");
    const badge = imp.fonte === "geotab" ? "amber" : imp.fonte === "veltec" ? "blue" : "green";
    tr.appendChild(el("td", { style: "padding:4px 8px" }, el("span", { class: `badge ${badge}` }, imp.fonte)));
    tr.appendChild(el("td", { style: "padding:4px 8px" }, `${MESES_NOME[imp.mes]}/${imp.ano}`));
    tr.appendChild(el("td", { style: "text-align:right;padding:4px 8px" }, fmtNum(imp.n_mensal)));
    tr.appendChild(el("td", { style: "text-align:right;padding:4px 8px" }, imp.n_diario > 0 ? fmtNum(imp.n_diario) : "—"));
    const dt = imp.importado_em ? imp.importado_em.replace("T", " ").slice(0, 16) : "—";
    tr.appendChild(el("td", { style: "padding:4px 8px;color:var(--text-muted)" }, dt));
    const btnExc = el("button", { class: "btn btn-sm", style: "color:#e55;border-color:#e55;padding:2px 8px;font-size:12px" }, "✕ Excluir");
    btnExc.addEventListener("click", () => onExcluir(imp, tr, btnExc));
    tr.appendChild(el("td", { style: "padding:4px 8px" }, btnExc));
    tbody.appendChild(tr);
  });
  tbl.appendChild(tbody);
  containerEl.appendChild(tbl);
}

// ── Toggle "Ver importações" em cada card da aba Importar ──────────────────

function _impExcluirKm(imp, tr, btn) {
  const label = `${imp.fonte.toUpperCase()} ${MESES_NOME[imp.mes]}/${imp.ano}`;
  if (!confirm(`Excluir importação ${label}?\n\nIsso removerá ${imp.n_mensal} registros mensais e ${imp.n_diario} registros diários.`)) return;
  btn.disabled = true; btn.textContent = "…";
  fetch(`/api/km-mensal/excluir-importacao?fonte=${imp.fonte}&ano=${imp.ano}&mes=${imp.mes}`, { method: "DELETE" })
    .then(r => r.json()).then(d => {
      if (d.erro) { alert("Erro: " + d.erro); btn.disabled = false; btn.textContent = "✕ Excluir"; return; }
      tr.style.opacity = "0.3"; tr.style.textDecoration = "line-through"; btn.textContent = "Excluído";
      if (typeof carregarFiltrosKm === "function") carregarFiltrosKm();
    }).catch(() => { alert("Erro ao excluir."); btn.disabled = false; btn.textContent = "✕ Excluir"; });
}

function _impExcluirComb(imp, tr, btn) {
  if (!confirm(`Excluir Combustível ${MESES_NOME[imp.mes]}/${imp.ano}?\n\nIsso removerá ${imp.n_mensal} abastecimentos.`)) return;
  btn.disabled = true; btn.textContent = "…";
  fetch(`/api/combustivel/excluir-importacao?ano=${imp.ano}&mes=${imp.mes}`, { method: "DELETE" })
    .then(r => r.json()).then(d => {
      if (d.erro) { alert("Erro: " + d.erro); btn.disabled = false; btn.textContent = "✕ Excluir"; return; }
      tr.style.opacity = "0.3"; tr.style.textDecoration = "line-through"; btn.textContent = "Excluído";
      if (typeof carregarFiltrosCombustivel === "function") carregarFiltrosCombustivel();
    }).catch(() => { alert("Erro ao excluir."); btn.disabled = false; btn.textContent = "✕ Excluir"; });
}

function _impExcluirChecklist(imp, tr, btn) {
  if (!confirm(`Excluir Checklist ${MESES_NOME[imp.mes]}/${imp.ano}?\n\nIsso removerá ${imp.n_mensal} registros.`)) return;
  btn.disabled = true; btn.textContent = "…";
  fetch(`/api/checklist/excluir-importacao?ano=${imp.ano}&mes=${imp.mes}`, { method: "DELETE" })
    .then(r => r.json()).then(d => {
      if (d.erro) { alert("Erro: " + d.erro); btn.disabled = false; btn.textContent = "✕ Excluir"; return; }
      tr.style.opacity = "0.3"; tr.style.textDecoration = "line-through"; btn.textContent = "Excluído";
    }).catch(() => { alert("Erro ao excluir."); btn.disabled = false; btn.textContent = "✕ Excluir"; });
}

function _impExcluirUnidocs(imp, tr, btn) {
  if (!confirm(`Excluir Unidocs ${MESES_NOME[imp.mes]}/${imp.ano}?\n\nIsso removerá ${imp.n_mensal} registros.`)) return;
  btn.disabled = true; btn.textContent = "…";
  fetch(`/api/unidocs/excluir-importacao?ano=${imp.ano}&mes=${imp.mes}`, { method: "DELETE" })
    .then(r => r.json()).then(d => {
      if (d.erro) { alert("Erro: " + d.erro); btn.disabled = false; btn.textContent = "✕ Excluir"; return; }
      tr.style.opacity = "0.3"; tr.style.textDecoration = "line-through"; btn.textContent = "Excluído";
    }).catch(() => { alert("Erro ao excluir."); btn.disabled = false; btn.textContent = "✕ Excluir"; });
}

async function _impExcluirAntt(r, tr, btn) {
  if (!confirm(`Excluir extrato ANTT de ${r.data_extrato} (${r.total} veículos)?`)) return;
  btn.disabled = true; btn.textContent = "…";
  fetch(`/api/antt/excluir-importacao?data_extrato=${encodeURIComponent(r.data_extrato)}`, { method: "DELETE" })
    .then(async res => { if (!res.ok) throw new Error((await res.json()).erro || "Erro"); return res.json(); })
    .then(() => { tr.style.opacity = "0.3"; tr.style.textDecoration = "line-through"; btn.textContent = "Excluído"; })
    .catch(() => { alert("Erro ao excluir."); btn.disabled = false; btn.textContent = "✕ Excluir"; });
}

const _impCfg = {
  "kmgeo-imp-panel":     { fetch: async () => { const l = await getJSON("/api/km-mensal/listar-importacoes"); return l.filter(r => r.fonte === "geotab"); }, excluir: _impExcluirKm },
  "kmvel-imp-panel":     { fetch: async () => { const l = await getJSON("/api/km-mensal/listar-importacoes"); return l.filter(r => r.fonte === "veltec"); }, excluir: _impExcluirKm },
  "comb-imp-panel":      { fetch: () => getJSON("/api/combustivel/listar-importacoes"), excluir: _impExcluirComb },
  "checklist-imp-panel": { fetch: () => getJSON("/api/checklist/listar-importacoes"),   excluir: _impExcluirChecklist },
  "unidocs-imp-panel":   { fetch: () => getJSON("/api/unidocs/listar-importacoes"),     excluir: _impExcluirUnidocs },
  "antt-imp-panel":      { fetch: async () => {
    const lista = await getJSON("/api/antt/listar-importacoes");
    return lista.map(e => {
      const [y, m] = (e.data_extrato || "").split("-");
      return { fonte: "antt", ano: parseInt(y)||0, mes: parseInt(m)||0,
               n_mensal: e.total, n_diario: 0, importado_em: e.importado_em,
               data_extrato: e.data_extrato };
    });
  }, excluir: _impExcluirAntt },
};

async function _toggleImpPanel(panelId, btn) {
  const panel = document.getElementById(panelId);
  if (!panel) return;
  if (!panel.classList.contains("oculto")) {
    panel.classList.add("oculto");
    btn.textContent = "📋 Importações";
    return;
  }
  panel.classList.remove("oculto");
  btn.textContent = "📋 Fechar";
  panel.innerHTML = `<span class="spinner"></span> Carregando…`;
  try {
    const lista = await _impCfg[panelId].fetch();
    panel.innerHTML = "";
    renderImportacaoLista(lista, panel, _impCfg[panelId].excluir);
  } catch (e) { panel.textContent = "Erro ao carregar importações."; }
}

document.querySelectorAll(".imp-toggle-btn").forEach(btn => {
  btn.addEventListener("click", () => _toggleImpPanel(btn.dataset.panel, btn));
});

async function carregarKmMensal() {
  await carregarFiltrosKm();
  await atualizarKmTabelas();
  kmCarregado = true;
}

// ── Busca de KM por placa/dia ────────────────────────────────────────────
function fmtDataBR(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function renderKmBuscaLinha(res) {
  const linhas = [
    ["KM inicial", res.km_inicial == null ? "—" : fmtNum(res.km_inicial)],
    ["KM final", res.km_final == null ? "—" : fmtNum(res.km_final)],
    ["KM rodado no dia", fmtNum(res.km_rodado)],
    ["Média (inicial/final)", res.km_medio == null ? "—" : fmtNum(res.km_medio)],
    ["Unidade na telemetria", res.unidade_telemetria || "—"],
    ["Unidade no FT", (res.unidade_ft || "—") + (res.unidade_ft && !res.unidade_ft_exata ? " (histórico)" : "")],
    ["Tipo no FT", res.tipo_ft || "—"],
  ];
  const box = el("div", { class: "card km-busca-card" });
  box.appendChild(el("div", { class: "km-busca-hdr" },
    el("strong", {}, res.placa),
    el("span", { class: "badge amber" }, res.fonte === "geotab" ? "Geotab" : "Veltec"),
    el("span", { class: "hint" }, fmtDataBR(res.data)),
  ));
  const tbl = el("table", { class: "km-busca-tabela" });
  const tbody = el("tbody");
  linhas.forEach(([label, valor]) => {
    tbody.appendChild(el("tr", {}, el("td", {}, label), el("td", {}, valor)));
  });
  tbl.appendChild(tbody);
  box.appendChild(tbl);
  return box;
}

async function buscarKmDia() {
  const placa = $("#km-busca-placa").value.trim().toUpperCase();
  const data = $("#km-busca-data").value;
  const cont = $("#km-busca-resultado");
  if (!placa || !data) { toast("Informe placa e data.", "err"); return; }

  cont.innerHTML = `<span class="spinner"></span> Buscando…`;
  try {
    const r = await fetch(`/api/km-mensal/buscar-dia?placa=${encodeURIComponent(placa)}&data=${data}`);
    const d = await r.json();
    if (d.erro) { cont.innerHTML = `<div class="inline-err" style="display:block">${d.erro}</div>`; return; }

    cont.innerHTML = "";

    if (!d.exato) {
      cont.appendChild(el("div", { class: "info" }, `Sem dado exato para ${placa} em ${fmtDataBR(data)}.`));
      if (d.data_anterior || d.data_posterior) {
        const linha = el("div", { class: "filtros", style: "margin-top:6px;margin-bottom:0" });
        linha.appendChild(el("span", { class: "hint" }, "Usar a data mais próxima:"));
        if (d.data_anterior) {
          const btn = el("button", { class: "btn" }, `⟵ ${fmtDataBR(d.data_anterior)} (anterior)`);
          btn.addEventListener("click", () => { $("#km-busca-data").value = d.data_anterior; buscarKmDia(); });
          linha.appendChild(btn);
        }
        if (d.data_posterior) {
          const btn2 = el("button", { class: "btn" }, `${fmtDataBR(d.data_posterior)} (posterior) ⟶`);
          btn2.addEventListener("click", () => { $("#km-busca-data").value = d.data_posterior; buscarKmDia(); });
          linha.appendChild(btn2);
        }
        cont.appendChild(linha);
      } else {
        cont.appendChild(el("div", { class: "hint" }, "Essa placa não tem nenhum dia de telemetria importado."));
      }
      return;
    }

    d.resultados.forEach((res) => cont.appendChild(renderKmBuscaLinha(res)));
  } catch (e) {
    cont.innerHTML = `<div class="inline-err" style="display:block">Erro: ${e.message}</div>`;
  }
}

$("#km-busca-btn").addEventListener("click", buscarKmDia);
$("#km-busca-placa").addEventListener("keydown", (e) => { if (e.key === "Enter") buscarKmDia(); });
$("#km-busca-data").addEventListener("keydown", (e) => { if (e.key === "Enter") buscarKmDia(); });

function kmFiltrosRanking() {
  // Ranking por placa sempre olha o histórico completo — ignora o filtro de mês.
  const params = new URLSearchParams();
  const unidade = $("#km-filtro-unidade").value;
  if (unidade) params.set("unidade", unidade);
  const fonte = $("#km-filtro-fonte").value;
  if (fonte) params.set("fonte", fonte);
  return params;
}

async function atualizarKmTabelas() {
  const params = kmFiltros();
  const modo = $("#km-fonte-km").value || "telemetria";
  $("#km-info").innerHTML = `<span class="spinner"></span> Carregando…`;
  try {
    if (modo === "telemetria") {
      const [totais, detalhe, ranking] = await Promise.all([
        getJSON("/api/km-mensal/totais?" + params.toString()),
        getJSON("/api/km-mensal/resumo?" + params.toString()),
        getJSON("/api/km-mensal/ranking?" + kmFiltrosRanking().toString()),
      ]);
      renderKmChart(totais, null);
      renderKmTotais(totais);
      renderKmRanking(ranking);
      renderKmDetalhe(detalhe, null);
      const kmSoma = detalhe.reduce((s, r) => s + (r.km || 0), 0);
      $("#km-info").textContent = `${detalhe.length} registro(s) · ${Math.round(kmSoma).toLocaleString("pt-BR")} km (telemetria).`;

    } else if (modo === "combustivel") {
      const [combRes, totaisComb, ranking] = await Promise.all([
        getJSON("/api/km-mensal/combustivel?" + params.toString()),
        getJSON("/api/km-mensal/totais-combustivel?" + params.toString()),
        getJSON("/api/km-mensal/ranking?" + kmFiltrosRanking().toString()),
      ]);
      renderKmChart(null, totaisComb);
      renderKmTotaisComb(totaisComb);
      renderKmRanking(ranking);
      renderKmDetalhe(combRes.linhas, null, true);
      const kmSoma = combRes.linhas.reduce((s, r) => s + (r.km || 0), 0);
      let info = `${combRes.linhas.length} placas · ${Math.round(kmSoma).toLocaleString("pt-BR")} km (combustível)`;
      if (combRes.total_outliers) info += ` · <span style="color:#ff8c00">${combRes.total_outliers} outlier(s) removido(s)</span>`;
      $("#km-info").innerHTML = info;

    } else { // comparar
      const [totais, detalhe, ranking, combRes, totaisComb] = await Promise.all([
        getJSON("/api/km-mensal/totais?" + params.toString()),
        getJSON("/api/km-mensal/resumo?" + params.toString()),
        getJSON("/api/km-mensal/ranking?" + kmFiltrosRanking().toString()),
        getJSON("/api/km-mensal/combustivel?" + params.toString()),
        getJSON("/api/km-mensal/totais-combustivel?" + params.toString()),
      ]);
      // Mapa combustível: placa_norm+ano+mes → km
      const combMap = {};
      (combRes.linhas || []).forEach(r => { combMap[r.placa_norm + "_" + r.ano + "_" + r.mes] = r.km; });
      renderKmChart(totais, totaisComb);
      renderKmTotais(totais);
      renderKmRanking(ranking);
      renderKmDetalhe(detalhe, combMap, false);
      const kmSoma = detalhe.reduce((s, r) => s + (r.km || 0), 0);
      const kmSomaComb = combRes.linhas.reduce((s, r) => s + (r.km || 0), 0);
      let info = `Telem.: ${detalhe.length} reg. / ${Math.round(kmSoma).toLocaleString("pt-BR")} km`;
      info += ` · Comb.: ${combRes.linhas.length} placas / ${Math.round(kmSomaComb).toLocaleString("pt-BR")} km`;
      if (combRes.total_outliers) info += ` · <span style="color:#ff8c00">${combRes.total_outliers} outlier(s) removido(s)</span>`;
      $("#km-info").innerHTML = info;
    }
  } catch (e) {
    $("#km-info").textContent = "Erro: " + e.message;
  }
}

// ── Tabelas ordenáveis (clique no cabeçalho) ────────────────────────────────
const _kmSortState = {};

function renderTabelaOrdenavel(id, hdrs, dados, sortKeys, rowBuilder) {
  if (!_kmSortState[id]) _kmSortState[id] = { col: null, dir: "asc" };
  const st = _kmSortState[id];

  let visiveis = dados;
  if (st.col !== null) {
    const key = sortKeys[st.col];
    visiveis = [...dados].sort((a, b) => {
      const va = key(a), vb = key(b);
      if (va < vb) return st.dir === "asc" ? -1 : 1;
      if (va > vb) return st.dir === "asc" ? 1 : -1;
      return 0;
    });
  }

  const linhas = visiveis.map(rowBuilder);
  const t = tabela(hdrs, linhas);
  t.id = id;
  t.querySelectorAll("th").forEach((th, i) => {
    th.classList.add("th-sort");
    const icon = el("span", { class: st.col === i ? "sort-icon th-sorted" : "sort-icon" },
      st.col === i ? (st.dir === "asc" ? " ▲" : " ▼") : " ⇅");
    th.appendChild(icon);
    th.addEventListener("click", () => {
      if (st.col === i) st.dir = st.dir === "asc" ? "desc" : "asc";
      else { st.col = i; st.dir = "asc"; }
      renderTabelaOrdenavel(id, hdrs, dados, sortKeys, rowBuilder);
    });
  });
  $("#" + id).replaceWith(t);
}

const SVGNS = "http://www.w3.org/2000/svg";
function _svg(tag, attrs = {}) {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
}

function _kmAgregarPorMes(totais, campoKm) {
  const porMes = {};
  (totais || []).forEach((r) => {
    const chave = `${r.ano}-${String(r.mes).padStart(2, "0")}`;
    porMes[chave] = (porMes[chave] || 0) + (r[campoKm] || 0);
  });
  return porMes;
}

function renderKmChart(totaisTelem, totaisComb) {
  const wrap = $("#km-chart");
  wrap.innerHTML = "";

  const isCompare = totaisTelem && totaisComb;
  const porMesTelem = _kmAgregarPorMes(totaisTelem, "km_total");
  const porMesComb  = _kmAgregarPorMes(totaisComb, "km_total");
  const todasChaves = [...new Set([...Object.keys(porMesTelem), ...Object.keys(porMesComb)])].sort();

  if (!todasChaves.length) {
    wrap.appendChild(el("div", { class: "vazio", style: "padding:24px" }, "Sem dados para exibir."));
    return;
  }

  const dados = todasChaves.map((chave) => {
    const [ano, mes] = chave.split("-").map(Number);
    return { ano, mes, kmT: porMesTelem[chave] || 0, kmC: porMesComb[chave] || 0 };
  });

  const H = 280, padL = 64, padR = isCompare ? 110 : 16, padT = 20, padB = 34;
  const W = Math.max(560, dados.length * (isCompare ? 112 : 84));
  const areaW = W - padL - padR, areaH = H - padT - padB;
  const maxKm = Math.max(...dados.map((d) => Math.max(d.kmT, d.kmC)), 1);
  const gap = areaW / dados.length;
  const barW = isCompare ? Math.min(26, gap * 0.38) : Math.min(46, gap * 0.55);

  const svg = _svg("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H });

  const NGRID = 4;
  for (let i = 0; i <= NGRID; i++) {
    const y = padT + areaH * (1 - i / NGRID);
    svg.appendChild(_svg("line", { x1: padL, x2: W - padR, y1: y, y2: y, style: "stroke:var(--line);stroke-width:1" }));
    const txt = _svg("text", { x: padL - 8, y: y + 4, "text-anchor": "end", style: "fill:var(--txt-dim);font-size:11px" });
    txt.textContent = Math.round(maxKm * i / NGRID).toLocaleString("pt-BR");
    svg.appendChild(txt);
  }

  dados.forEach((d, i) => {
    const cx = padL + i * gap + gap / 2;
    if (isCompare) {
      // Duas barras lado a lado
      [[d.kmT, "var(--accent)", "Telem."], [d.kmC, "#FF8C00", "Comb."]].forEach(([km, cor, lbl], j) => {
        const x = cx - barW - 2 + j * (barW + 4);
        const h = areaH * (km / maxKm);
        const y = padT + areaH - h;
        const rect = _svg("rect", { x, y, width: barW, height: Math.max(h, 1), rx: 2, style: `fill:${cor};opacity:0.85` });
        rect.appendChild(_svg("title")).textContent = `${mesLabel(d.ano, d.mes)} ${lbl}: ${Math.round(km).toLocaleString("pt-BR")} km`;
        svg.appendChild(rect);
        if (km > maxKm * 0.05) {
          const vt = _svg("text", { x: x + barW / 2, y: y - 4, "text-anchor": "middle", style: `fill:${cor};font-size:10px` });
          vt.textContent = Math.round(km / 1000) + "k";
          svg.appendChild(vt);
        }
      });
    } else {
      const km = d.kmT || d.kmC;
      const cor = d.kmT ? "var(--accent)" : "#FF8C00";
      const x = cx - barW / 2;
      const h = areaH * (km / maxKm);
      const y = padT + areaH - h;
      const rect = _svg("rect", { x, y, width: barW, height: Math.max(h, 1), rx: 3, style: `fill:${cor}` });
      rect.appendChild(_svg("title")).textContent = `${mesLabel(d.ano, d.mes)}: ${Math.round(km).toLocaleString("pt-BR")} km`;
      svg.appendChild(rect);
      const vt = _svg("text", { x: cx, y: y - 6, "text-anchor": "middle", style: "fill:var(--txt);font-size:11px" });
      vt.textContent = fmtNum(Math.round(km / 1000)) + "k";
      svg.appendChild(vt);
    }
    const lbl = _svg("text", { x: cx, y: padT + areaH + 18, "text-anchor": "middle", style: "fill:var(--txt-dim);font-size:11px" });
    lbl.textContent = mesLabel(d.ano, d.mes);
    svg.appendChild(lbl);
  });

  if (isCompare) {
    // Legenda no canto superior direito
    const lx = W - padR + 8, ly = padT + 10;
    [[  "var(--accent)", "Telem."], ["#FF8C00", "Comb."]].forEach(([cor, label], i) => {
      const rect = _svg("rect", { x: lx, y: ly + i * 20, width: 12, height: 12, rx: 2, style: `fill:${cor}` });
      svg.appendChild(rect);
      const txt = _svg("text", { x: lx + 16, y: ly + i * 20 + 10, style: "fill:var(--txt);font-size:11px" });
      txt.textContent = label;
      svg.appendChild(txt);
    });
  }

  wrap.appendChild(svg);
}

const _KM_TOTAIS_HDRS = [
  "Unidade", "Mês", "Veículos c/ telemetria", "KM total", "KM médio (telemetria)",
  "Veículos c/ match FT", "KM médio (match FT)",
  "Frotas ativas (méd. quinz.)", "KM médio por frota ativa",
];
const _KM_TOTAIS_SORT = [
  (r) => r.unidade || "",
  (r) => r.ano * 100 + r.mes,
  (r) => r.veiculos,
  (r) => r.km_total,
  (r) => r.km_medio,
  (r) => r.veiculos_match,
  (r) => r.km_medio_match,
  (r) => r.frotas_ativas_media,
  (r) => r.km_medio_frota_ativa,
];
function renderKmTotais(totais) {
  renderTabelaOrdenavel("km-tabela-totais", _KM_TOTAIS_HDRS, totais, _KM_TOTAIS_SORT, (r) => [
    el("td", {}, r.unidade),
    el("td", { class: "center" }, mesLabel(r.ano, r.mes)),
    el("td", { class: "center" }, r.veiculos),
    el("td", { class: "center" }, fmtNum(r.km_total)),
    el("td", { class: "center" }, fmtNum(r.km_medio)),
    el("td", { class: "center" }, r.veiculos_match),
    el("td", { class: "center" }, r.veiculos_match ? fmtNum(r.km_medio_match) : "—"),
    el("td", { class: "center" }, fmtNum(r.frotas_ativas_media)),
    el("td", { class: "center" }, r.frotas_ativas_media ? fmtNum(r.km_medio_frota_ativa) : "—"),
  ]);
}

// Tipo/unidade podem vir do cadastro do mês exato ou, quando a placa não
// está no FT naquele mês, do cadastro mais próximo no tempo (tipo_estimado).
// Mostra um "~" discreto nesse segundo caso, em vez de deixar em branco.
function tipoCell(r) {
  if (!r.tipo) return "—";
  return r.tipo_estimado
    ? el("span", { title: "Inferido do cadastro FT mais próximo no tempo (placa sem registro no mês exato)" },
        "~ " + r.tipo)
    : r.tipo;
}

function renderKmDetalhe(detalhe, combMap, isCombOnly) {
  // combMap: {placa_norm_ano_mes: km_comb} para modo comparar; null para outros modos
  // isCombOnly: true quando exibindo só dados combustível
  if (isCombOnly) {
    const hdrs = ["Placa", "Unidade", "No FT", "Tipo", "Mês", "KM Combustível", "Nº Abast."];
    const sort = [
      (r) => r.placa || "", (r) => r.unidade || "", (r) => (r.no_ft ? 1 : 0),
      (r) => r.tipo || "", (r) => r.ano * 100 + r.mes, (r) => r.km || 0, (r) => r.n_abast || 0,
    ];
    renderTabelaOrdenavel("km-tabela-detalhe", hdrs, detalhe, sort, (r) => [
      el("td", {}, placaBadge(r.placa, null)),
      el("td", {}, r.unidade || "—"),
      el("td", { class: "center" }, r.no_ft ? el("span", { class: "badge green" }, "Sim") : el("span", { class: "badge gray" }, "Não")),
      el("td", { class: "center" }, tipoCell(r)),
      el("td", { class: "center" }, mesLabel(r.ano, r.mes)),
      el("td", { class: "center" }, fmtNum(r.km)),
      el("td", { class: "center" }, r.n_abast || "—"),
    ]);
  } else if (combMap) {
    // Modo comparar: exibe coluna extra KM Combustível
    const hdrs = ["Placa", "Unidade", "No FT", "Tipo", "Fonte", "Mês", "KM Telem.", "KM Comb.", "Dif."];
    const sort = [
      (r) => r.placa || "", (r) => r.unidade || "", (r) => (r.no_ft ? 1 : 0),
      (r) => r.tipo || "", (r) => r.fonte || "", (r) => r.ano * 100 + r.mes,
      (r) => r.km || 0,
      (r) => combMap[r.placa_norm + "_" + r.ano + "_" + r.mes] || 0,
      (r) => { const c = combMap[r.placa_norm + "_" + r.ano + "_" + r.mes]; return c ? (r.km || 0) - c : 0; },
    ];
    renderTabelaOrdenavel("km-tabela-detalhe", hdrs, detalhe, sort, (r) => {
      const kmC = combMap[r.placa_norm + "_" + r.ano + "_" + r.mes];
      const diff = kmC != null ? (r.km || 0) - kmC : null;
      const diffPct = kmC ? Math.round(diff / kmC * 100) : null;
      const diffStr = diff == null ? "—"
        : `${diff > 0 ? "+" : ""}${fmtNum(Math.round(diff))}${diffPct != null ? " (" + diffPct + "%)" : ""}`;
      const diffColor = diff == null ? "" : (Math.abs(diffPct || 0) > 20 ? "color:#e55" : "color:var(--text-muted)");
      return [
        el("td", {}, placaBadge(r.placa, null)),
        el("td", {}, r.unidade || "—"),
        el("td", { class: "center" }, r.no_ft ? el("span", { class: "badge green" }, "Sim") : el("span", { class: "badge gray" }, "Não")),
        el("td", { class: "center" }, tipoCell(r)),
        el("td", { class: "center" }, r.fonte === "geotab" ? "Geotab" : "Veltec"),
        el("td", { class: "center" }, mesLabel(r.ano, r.mes)),
        el("td", { class: "center" }, fmtNum(r.km)),
        el("td", { class: "center" }, kmC != null ? fmtNum(kmC) : "—"),
        el("td", { class: "center", style: diffColor }, diffStr),
      ];
    });
  } else {
    const hdrs = ["Placa", "Unidade", "No FT", "Tipo", "Fonte", "Mês", "KM"];
    const sort = [
      (r) => r.placa || "", (r) => r.unidade || "", (r) => (r.no_ft ? 1 : 0),
      (r) => r.tipo || "", (r) => r.fonte || "", (r) => r.ano * 100 + r.mes, (r) => r.km || 0,
    ];
    renderTabelaOrdenavel("km-tabela-detalhe", hdrs, detalhe, sort, (r) => [
      el("td", {}, placaBadge(r.placa, null)),
      el("td", {}, r.unidade || "—"),
      el("td", { class: "center" }, r.no_ft ? el("span", { class: "badge green" }, "Sim") : el("span", { class: "badge gray" }, "Não")),
      el("td", { class: "center" }, tipoCell(r)),
      el("td", { class: "center" }, r.fonte === "geotab" ? "Geotab" : "Veltec"),
      el("td", { class: "center" }, mesLabel(r.ano, r.mes)),
      el("td", { class: "center" }, fmtNum(r.km)),
    ]);
  }
}

const _KM_RANKING_HDRS = ["Placa", "Unidade", "Tipo", "Fonte", "Meses", "KM total", "KM médio/mês", "KM mín (mês)", "KM máx (mês)"];
const _KM_RANKING_SORT = [
  (r) => r.placa || "",
  (r) => r.unidade || "",
  (r) => r.tipo || "",
  (r) => r.fonte || "",
  (r) => r.meses,
  (r) => r.km_total,
  (r) => r.km_medio_mensal,
  (r) => r.km_min,
  (r) => r.km_max,
];
function renderKmRanking(ranking) {
  renderTabelaOrdenavel("km-tabela-ranking", _KM_RANKING_HDRS, ranking, _KM_RANKING_SORT, (r) => [
    el("td", {}, placaBadge(r.placa, null)),
    el("td", {}, r.unidade || "—"),
    el("td", { class: "center" }, tipoCell(r)),
    el("td", { class: "center" }, r.fonte === "geotab" ? "Geotab" : "Veltec"),
    el("td", { class: "center" }, r.meses),
    el("td", { class: "center" }, fmtNum(r.km_total)),
    el("td", { class: "center" }, fmtNum(r.km_medio_mensal)),
    el("td", { class: "center" }, fmtNum(r.km_min)),
    el("td", { class: "center" }, fmtNum(r.km_max)),
  ]);
}

function renderKmTotaisComb(totaisComb) {
  const hdrs = ["Unidade", "Mês", "Veículos", "KM total (comb.)", "KM médio (comb.)"];
  const sort = [
    (r) => r.unidade || "", (r) => r.ano * 100 + r.mes,
    (r) => r.veiculos, (r) => r.km_total, (r) => r.km_medio,
  ];
  renderTabelaOrdenavel("km-tabela-totais", hdrs, totaisComb, sort, (r) => [
    el("td", {}, r.unidade),
    el("td", { class: "center" }, mesLabel(r.ano, r.mes)),
    el("td", { class: "center" }, r.veiculos),
    el("td", { class: "center" }, fmtNum(r.km_total)),
    el("td", { class: "center" }, fmtNum(r.km_medio)),
  ]);
}

$("#km-atualizar").addEventListener("click", atualizarKmTabelas);
$("#km-filtro-unidade").addEventListener("change", atualizarKmTabelas);
$("#km-filtro-fonte").addEventListener("change", atualizarKmTabelas);
$("#km-fonte-km").addEventListener("change", atualizarKmTabelas);
$("#km-export").addEventListener("click", () => {
  window.location.href = "/api/exportar/km-mensal";
});

// ----------------------------------------------------------------------------
// COMBUSTÍVEL
// ----------------------------------------------------------------------------
let combMesesCarregados = false;

async function carregarFiltrosCombustivel() {
  if (combMesesCarregados) return;
  combMesesCarregados = true;
  try {
    const [meses, medias] = await Promise.all([
      getJSON("/api/combustivel/meses"),
      getJSON("/api/combustivel/medias-cdd-tipo"),
    ]);
    if (!_combMesPicker) {
      _combMesPicker = new MesPicker($("#comb-mes-picker"), atualizarCombustivelTabelas);
    }
    _combMesPicker.setMeses(meses);

    const unidades = new Set(medias.map((m) => m.unidade));
    const selUnid = $("#comb-filtro-unidade");
    selUnid.innerHTML = '<option value="">Todas</option>';
    [...unidades].sort((a, b) => a.localeCompare(b, "pt-BR"))
      .forEach((u) => selUnid.appendChild(el("option", { value: u }, u)));
  } catch (_) {}
}

function combFiltros() {
  const params = new URLSearchParams();
  if (_combMesPicker) {
    const mp = _combMesPicker.getMesesParam();
    if (mp) params.set("meses", mp);
  }
  const unidade = $("#comb-filtro-unidade").value;
  if (unidade) params.set("unidade", unidade);
  const tipo = $("#comb-filtro-tipo").value;
  if (tipo) params.set("tipo", tipo);
  return params;
}

async function carregarCombustivel() {
  await carregarFiltrosCombustivel();
  await atualizarCombustivelTabelas();
  await atualizarCorrecao();
}

async function atualizarCombustivelTabelas() {
  const params = combFiltros();
  $("#comb-info").innerHTML = `<span class="spinner"></span> Carregando…`;
  try {
    const { detalhe, medias, alertas, alertas_historico, ranking, mensal } =
      await getJSON("/api/combustivel/dashboard?" + params.toString());
    renderCombCards(detalhe);
    renderCombChart(mensal);
    renderCombMedias(medias);
    renderCombAlertas(alertas);
    renderCombAlertasHistorico(alertas_historico);
    renderCombRanking(ranking);
    renderCombDetalhe(detalhe);
    $("#comb-info").textContent = `${detalhe.length} registro(s) de placa/mês.`;
  } catch (e) {
    $("#comb-info").textContent = "Erro: " + e.message;
  }
}

function renderCombCards(detalhe) {
  const litros = detalhe.reduce((s, r) => s + (r.litros || 0), 0);
  const valor = detalhe.reduce((s, r) => s + (r.valor_pago || 0), 0);
  const kmRodado = detalhe.reduce((s, r) => s + (r.km_rodado_combustivel || 0), 0);
  const kmLitroGeral = kmRodado ? kmRodado / litros : 0;
  const precoMedio = litros ? valor / litros : 0;
  const veiculos = new Set(detalhe.map((r) => r.placa_norm)).size;

  const cardsEl = $("#comb-cards");
  cardsEl.innerHTML = "";
  cardsEl.appendChild(card(veiculos, "Veículos com abastecimento", "accent"));
  cardsEl.appendChild(card(fmtNum(Math.round(litros)), "Litros de diesel", ""));
  cardsEl.appendChild(card(moeda(valor), "Valor gasto", "amber"));
  cardsEl.appendChild(card(moeda(precoMedio), "Preço médio/litro", ""));
  cardsEl.appendChild(card(fmtNum(kmLitroGeral.toFixed(2)), "KM/L médio geral", "green"));
}

function renderCombChart(mensal) {
  const wrap = $("#comb-chart");
  wrap.innerHTML = "";

  if (!mensal.length) {
    wrap.appendChild(el("div", { class: "vazio", style: "padding:24px" }, "Sem dados para exibir."));
    return;
  }

  const H = 260, padL = 76, padR = 16, padT = 20, padB = 34;
  const W = Math.max(560, mensal.length * 84);
  const areaW = W - padL - padR, areaH = H - padT - padB;
  const maxVal = Math.max(...mensal.map((d) => d.valor_pago), 1);
  const gap = areaW / mensal.length;
  const barW = Math.min(46, gap * 0.55);

  const svg = _svg("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H });

  const NGRID = 4;
  for (let i = 0; i <= NGRID; i++) {
    const y = padT + areaH * (1 - i / NGRID);
    svg.appendChild(_svg("line", {
      x1: padL, x2: W - padR, y1: y, y2: y,
      style: "stroke:var(--line);stroke-width:1",
    }));
    const txt = _svg("text", {
      x: padL - 8, y: y + 4, "text-anchor": "end",
      style: "fill:var(--txt-dim);font-size:11px",
    });
    txt.textContent = moeda(maxVal * i / NGRID);
    svg.appendChild(txt);
  }

  mensal.forEach((d, i) => {
    const x = padL + i * gap + (gap - barW) / 2;
    const h = areaH * (d.valor_pago / maxVal);
    const y = padT + areaH - h;

    const rect = _svg("rect", { x, y, width: barW, height: Math.max(h, 1), rx: 3, style: "fill:var(--amber)" });
    rect.appendChild(_svg("title")).textContent = `${mesLabel(d.ano, d.mes)}: ${moeda(d.valor_pago)} (${fmtNum(d.litros)} L)`;
    svg.appendChild(rect);

    const valTxt = _svg("text", {
      x: x + barW / 2, y: y - 6, "text-anchor": "middle",
      style: "fill:var(--txt);font-size:11px",
    });
    valTxt.textContent = "R$ " + fmtNum(Math.round(d.valor_pago / 1000)) + "k";
    svg.appendChild(valTxt);

    const lbl = _svg("text", {
      x: x + barW / 2, y: padT + areaH + 18, "text-anchor": "middle",
      style: "fill:var(--txt-dim);font-size:11px",
    });
    lbl.textContent = mesLabel(d.ano, d.mes);
    svg.appendChild(lbl);
  });

  wrap.appendChild(svg);
}

const _COMB_MEDIAS_HDRS = ["Unidade", "Tipo", "Veículos", "Litros", "KM rodado", "KM/L médio", "Valor pago", "Custo/KM"];
const _COMB_MEDIAS_SORT = [
  (r) => r.unidade || "",
  (r) => r.tipo || "",
  (r) => r.veiculos,
  (r) => r.litros,
  (r) => r.km_rodado,
  (r) => r.km_litro_medio,
  (r) => r.valor_pago,
  (r) => r.custo_por_km,
];
function renderCombMedias(medias) {
  renderTabelaOrdenavel("comb-tabela-medias", _COMB_MEDIAS_HDRS, medias, _COMB_MEDIAS_SORT, (r) => [
    el("td", {}, r.unidade),
    el("td", { class: "center" }, r.tipo),
    el("td", { class: "center" }, r.veiculos),
    el("td", { class: "center" }, fmtNum(r.litros)),
    el("td", { class: "center" }, fmtNum(r.km_rodado)),
    el("td", { class: "center" }, fmtNum(r.km_litro_medio)),
    el("td", { class: "center" }, moeda(r.valor_pago)),
    el("td", { class: "center" }, moeda(r.custo_por_km)),
  ]);
}

const _COMB_ALERTAS_HDRS = ["Placa", "Unidade", "Tipo", "Mês", "KM/L", "KM/L médio do tipo", "Desvio %"];
const _COMB_ALERTAS_SORT = [
  (r) => r.placa || "",
  (r) => r.unidade || "",
  (r) => r.tipo || "",
  (r) => r.ano * 100 + r.mes,
  (r) => r.km_litro,
  (r) => r.km_litro_medio_tipo,
  (r) => r.desvio_pct,
];
function renderCombAlertas(alertas) {
  renderTabelaOrdenavel("comb-tabela-alertas", _COMB_ALERTAS_HDRS, alertas, _COMB_ALERTAS_SORT, (r) => [
    el("td", {}, placaBadge(r.placa, null)),
    el("td", {}, r.unidade || "—"),
    el("td", { class: "center" }, tipoCell(r)),
    el("td", { class: "center" }, mesLabel(r.ano, r.mes)),
    el("td", { class: "center" }, fmtNum(r.km_litro)),
    el("td", { class: "center" }, fmtNum(r.km_litro_medio_tipo)),
    el("td", { class: "center" }, el("span", { class: r.desvio_pct < 0 ? "badge red" : "badge purple" },
      (r.desvio_pct > 0 ? "+" : "") + fmtNum(r.desvio_pct) + "%")),
  ]);
}

const _COMB_ALERTAS_HIST_HDRS = ["Placa", "Unidade", "Tipo", "Mês", "KM/L do mês", "KM/L médio da placa",
  "Meses histórico", "Desvio %", "Nº Abastecimento suspeito", "Data", "Km rodado", "Litros"];
const _COMB_ALERTAS_HIST_SORT = [
  (r) => r.placa || "",
  (r) => r.unidade || "",
  (r) => r.tipo || "",
  (r) => r.ano * 100 + r.mes,
  (r) => r.km_litro,
  (r) => r.km_litro_medio_placa,
  (r) => r.meses_historico,
  (r) => r.desvio_pct,
  (r) => r.abastecimento_suspeito || 0,
  (r) => r.abastecimento_data || "",
  (r) => r.abastecimento_km_rodado || 0,
  (r) => r.abastecimento_litros || 0,
];
function renderCombAlertasHistorico(alertas) {
  renderTabelaOrdenavel("comb-tabela-alertas-historico", _COMB_ALERTAS_HIST_HDRS, alertas, _COMB_ALERTAS_HIST_SORT, (r) => [
    el("td", {}, placaBadge(r.placa, null)),
    el("td", {}, r.unidade || "—"),
    el("td", { class: "center" }, tipoCell(r)),
    el("td", { class: "center" }, mesLabel(r.ano, r.mes)),
    el("td", { class: "center" }, fmtNum(r.km_litro)),
    el("td", { class: "center" }, fmtNum(r.km_litro_medio_placa)),
    el("td", { class: "center" }, r.meses_historico),
    el("td", { class: "center" }, el("span", { class: r.desvio_pct < 0 ? "badge red" : "badge purple" },
      (r.desvio_pct > 0 ? "+" : "") + fmtNum(r.desvio_pct) + "%")),
    el("td", { class: "center" }, r.abastecimento_suspeito
      ? el("span", { class: "badge amber", title: "Corrija esse Nº Abastecimento na origem e reimporte — a reimportação substitui a linha" },
          String(r.abastecimento_suspeito))
      : "—"),
    el("td", { class: "center" }, r.abastecimento_data || "—"),
    el("td", { class: "center" }, r.abastecimento_km_rodado == null ? "—" : fmtNum(r.abastecimento_km_rodado)),
    el("td", { class: "center" }, r.abastecimento_litros == null ? "—" : fmtNum(r.abastecimento_litros)),
  ]);
}

const _COMB_RANKING_HDRS = ["Placa", "Unidade", "Tipo", "Meses", "Litros", "Litros/mês", "KM rodado", "KM/L médio", "Valor pago", "Custo/KM"];
const _COMB_RANKING_SORT = [
  (r) => r.placa || "",
  (r) => r.unidade || "",
  (r) => r.tipo || "",
  (r) => r.meses,
  (r) => r.litros,
  (r) => r.litros_medio_mes,
  (r) => r.km_rodado,
  (r) => r.km_litro_medio,
  (r) => r.valor_pago,
  (r) => r.custo_por_km,
];
function renderCombRanking(ranking) {
  renderTabelaOrdenavel("comb-tabela-ranking", _COMB_RANKING_HDRS, ranking, _COMB_RANKING_SORT, (r) => [
    el("td", {}, placaBadge(r.placa, null)),
    el("td", {}, r.unidade || "—"),
    el("td", { class: "center" }, tipoCell(r)),
    el("td", { class: "center" }, r.meses),
    el("td", { class: "center" }, fmtNum(r.litros)),
    el("td", { class: "center" }, fmtNum(r.litros_medio_mes)),
    el("td", { class: "center" }, fmtNum(r.km_rodado)),
    el("td", { class: "center" }, fmtNum(r.km_litro_medio)),
    el("td", { class: "center" }, moeda(r.valor_pago)),
    el("td", { class: "center" }, moeda(r.custo_por_km)),
  ]);
}

const _COMB_DETALHE_HDRS = ["Placa", "Unidade", "No FT", "Tipo", "Mês", "Abast.", "Litros",
  "KM combustível", "KM telemetria", "Delta KM %", "KM/L", "Valor pago", "Custo/KM"];
const _COMB_DETALHE_SORT = [
  (r) => r.placa || "",
  (r) => r.unidade || "",
  (r) => (r.no_ft ? 1 : 0),
  (r) => r.tipo || "",
  (r) => r.ano * 100 + r.mes,
  (r) => r.abastecimentos,
  (r) => r.litros,
  (r) => r.km_rodado_combustivel,
  (r) => (r.km_telemetria == null ? -1 : r.km_telemetria),
  (r) => (r.delta_km_pct == null ? -Infinity : r.delta_km_pct),
  (r) => r.km_litro,
  (r) => r.valor_pago,
  (r) => r.custo_por_km,
];
function renderCombDetalhe(detalhe) {
  renderTabelaOrdenavel("comb-tabela-detalhe", _COMB_DETALHE_HDRS, detalhe, _COMB_DETALHE_SORT, (r) => [
    el("td", {}, placaBadge(r.placa, null)),
    el("td", {}, r.unidade || "—"),
    el("td", { class: "center" }, r.no_ft
      ? el("span", { class: "badge green" }, "Sim")
      : el("span", { class: "badge gray" }, "Não")),
    el("td", { class: "center" }, tipoCell(r)),
    el("td", { class: "center" }, mesLabel(r.ano, r.mes)),
    el("td", { class: "center" }, r.abastecimentos),
    el("td", { class: "center" }, fmtNum(r.litros)),
    el("td", { class: "center" }, fmtNum(r.km_rodado_combustivel)),
    el("td", { class: "center" }, r.km_telemetria == null ? "—" : fmtNum(r.km_telemetria)),
    el("td", { class: "center" }, r.delta_km_pct == null ? "—" : el("span",
      { class: Math.abs(r.delta_km_pct) >= 20 ? "badge purple" : "" },
      (r.delta_km_pct > 0 ? "+" : "") + fmtNum(r.delta_km_pct) + "%")),
    el("td", { class: "center" }, fmtNum(r.km_litro)),
    el("td", { class: "center" }, moeda(r.valor_pago)),
    el("td", { class: "center" }, moeda(r.custo_por_km)),
  ]);
}

$("#comb-atualizar").addEventListener("click", atualizarCombustivelTabelas);
$("#comb-filtro-unidade").addEventListener("change", atualizarCombustivelTabelas);
$("#comb-filtro-tipo").addEventListener("change", atualizarCombustivelTabelas);
$("#comb-export").addEventListener("click", () => {
  window.location.href = "/api/exportar/combustivel?" + combFiltros().toString();
});

// ── Relatório de correção de KM (comparação diária) ─────────────────────────
function corrFiltros() {
  const params = new URLSearchParams();
  if (_combMesPicker) {
    const mp = _combMesPicker.getMesesParam();
    if (mp) params.set("meses", mp);
  }
  params.set("desvio_min", $("#corr-desvio-min").value || 20);
  params.set("diferenca_km_min", $("#corr-diferenca-min").value || 50);
  return params;
}

const _COMB_CORRECAO_HDRS = ["Nº Abastecimento", "Placa", "Data", "Data abast. anterior",
  "Km rodado informado", "Km telemetria (período)", "Diferença (km)", "Desvio %",
  "Quilometragem informada", "Quilometragem sugerida", "Litros"];
const _COMB_CORRECAO_SORT = [
  (r) => r.nro_abastecimento,
  (r) => r.placa || "",
  (r) => r.data || "",
  (r) => r.data_abastecimento_anterior || "",
  (r) => r.km_rodado_informado,
  (r) => r.km_telemetria_periodo,
  (r) => r.diferenca_km,
  (r) => r.desvio_pct,
  (r) => r.quilometragem_informada || 0,
  (r) => r.quilometragem_sugerida || 0,
  (r) => r.litros || 0,
];
function renderCombCorrecao(dados) {
  renderTabelaOrdenavel("comb-tabela-correcao", _COMB_CORRECAO_HDRS, dados, _COMB_CORRECAO_SORT, (r) => [
    el("td", {}, el("span", { class: "badge amber" }, String(r.nro_abastecimento))),
    el("td", {}, placaBadge(r.placa, null)),
    el("td", { class: "center" }, r.data),
    el("td", { class: "center" }, r.data_abastecimento_anterior),
    el("td", { class: "center" }, fmtNum(r.km_rodado_informado)),
    el("td", { class: "center" }, fmtNum(r.km_telemetria_periodo)),
    el("td", { class: "center" }, fmtNum(r.diferenca_km)),
    el("td", { class: "center" }, el("span", { class: r.desvio_pct < 0 ? "badge red" : "badge purple" },
      (r.desvio_pct > 0 ? "+" : "") + fmtNum(r.desvio_pct) + "%")),
    el("td", { class: "center" }, r.quilometragem_informada == null ? "—" : fmtNum(r.quilometragem_informada)),
    el("td", { class: "center" }, r.quilometragem_sugerida == null ? "—" : fmtNum(r.quilometragem_sugerida)),
    el("td", { class: "center" }, fmtNum(r.litros)),
  ]);
}

async function atualizarCorrecao() {
  $("#corr-info").innerHTML = `<span class="spinner"></span> Carregando…`;
  try {
    const dados = await getJSON("/api/combustivel/correcao?" + corrFiltros().toString());
    renderCombCorrecao(dados);
    $("#corr-info").textContent = `${dados.length} abastecimento(s) sinalizado(s) para correção.`;
  } catch (e) {
    $("#corr-info").textContent = "Erro: " + e.message;
  }
}

$("#corr-atualizar").addEventListener("click", atualizarCorrecao);
$("#corr-export").addEventListener("click", () => {
  window.location.href = "/api/exportar/correcao-km";
});

// =============================================================================
// ANTT / RNTRC
// =============================================================================
(function() {
  const fileInput = $("#antt-file");
  const fileNome  = $("#antt-file-nome");
  const importBtn = $("#antt-import-btn");
  const statusEl  = $("#antt-status");

  if (fileInput) {
    fileInput.addEventListener("change", () => {
      fileNome.textContent = fileInput.files[0]?.name || "📄 Selecionar extrato RNTRC (PDF)";
    });
  }

  if (importBtn) {
    importBtn.addEventListener("click", async () => {
      const f = fileInput?.files[0];
      if (!f) { alert("Selecione o PDF do extrato RNTRC."); return; }
      importBtn.disabled = true;
      statusEl.innerHTML = `<span class="spinner"></span> Importando…`;
      const fd = new FormData();
      fd.append("arquivo", f);
      try {
        const res = await fetch("/api/antt/importar", { method: "POST", body: fd });
        const data = await res.json();
        if (!res.ok || data.erro) throw new Error(data.erro || "Erro");
        statusEl.innerHTML = `<span class="ok">Extrato ${data.data_extrato} importado — ${data.total} veículos (${data.novos} novos, ${data.atualizados} atualizados).</span>`;
        fileNome.textContent = "📄 Selecionar extrato RNTRC (PDF)";
        fileInput.value = "";
      } catch (e) {
        statusEl.innerHTML = `<span class="erro">${e.message}</span>`;
      } finally {
        importBtn.disabled = false;
      }
    });
  }
})();

let _anttCarregado = false;
let _anttDados = null;
let _anttSortCol = null;
let _anttSortDir = "asc";

function _renderAnttTable() {
  const resultadoEl = $("#antt-resultado");
  if (!_anttDados || !_anttDados.placas) return;

  const _stBadge = s => {
    if (s === "OK")       return el("span", { class: "badge green" }, "OK");
    if (s === "SUSPENSO") return el("span", { class: "badge amber" }, "SUSPENSO");
    return el("span", { class: "badge red" }, "AUSENTE");
  };

  // Sort keys aligned to column index
  const SORT_KEYS = ["unidade", "placa", "empresa_locadora", "tipo_ft", "status_antt", "tipo_antt", "descricao_antt"];
  let placas = [..._anttDados.placas];
  if (_anttSortCol !== null) {
    const key = SORT_KEYS[_anttSortCol];
    placas.sort((a, b) => {
      const va = (a[key] || "").toString().toLowerCase();
      const vb = (b[key] || "").toString().toLowerCase();
      return _anttSortDir === "asc" ? va.localeCompare(vb, "pt-BR") : vb.localeCompare(va, "pt-BR");
    });
  }

  const hdrs = ["Unidade", "Placa", "Locadora", "Tipo FT", "Status ANTT", "Tipo ANTT", "Descrição ANTT"];
  const linhas = placas.map(p => [
    el("td", {}, p.unidade),
    el("td", {}, el("strong", {}, p.placa)),
    el("td", { class: "center" }, p.empresa_locadora || "—"),
    el("td", { class: "center" }, p.tipo_ft),
    el("td", { class: "center" }, _stBadge(p.status_antt)),
    el("td", { class: "center" }, p.tipo_antt || "—"),
    el("td", {}, p.descricao_antt || "—"),
  ]);

  const tbl = tabela(hdrs, linhas);

  // Add sortable click handlers on headers
  tbl.querySelectorAll("th").forEach((th, i) => {
    th.style.cursor = "pointer";
    th.title = "Clique para ordenar";
    if (_anttSortCol === i) th.textContent += _anttSortDir === "asc" ? " ▲" : " ▼";
    th.addEventListener("click", () => {
      if (_anttSortCol === i) _anttSortDir = _anttSortDir === "asc" ? "desc" : "asc";
      else { _anttSortCol = i; _anttSortDir = "asc"; }
      _renderAnttTable();
    });
  });

  const wrap = el("div", { class: "tabela-wrap" });
  wrap.appendChild(tbl);
  resultadoEl.innerHTML = "";
  resultadoEl.appendChild(wrap);
}

async function carregarAntt() {
  if (_anttCarregado) return;
  _anttCarregado = true;

  // Carregar selects de extrato e unidade
  try {
    const [extratos, unidades] = await Promise.all([
      getJSON("/api/antt/listar-importacoes"),
      getJSON("/api/antt/unidades"),
    ]);
    const selExtrato = $("#antt-filtro-extrato");
    extratos.forEach(e => {
      const opt = document.createElement("option");
      opt.value = e.data_extrato;
      opt.textContent = `${e.data_extrato} (${e.total} veículos)`;
      selExtrato.appendChild(opt);
    });
    const selUnidade = $("#antt-filtro-unidade");
    unidades.forEach(u => {
      const opt = document.createElement("option");
      opt.value = u;
      opt.textContent = u;
      selUnidade.appendChild(opt);
    });
  } catch (e) { /* ignore */ }

  await atualizarAntt();
}

async function atualizarAntt() {
  const params = new URLSearchParams();
  const extrato   = $("#antt-filtro-extrato")?.value;
  const unidade   = $("#antt-filtro-unidade")?.value;
  const tipo      = $("#antt-filtro-tipo")?.value;
  const situacao  = $("#antt-filtro-situacao")?.value || "problemas";
  if (extrato)  params.set("data_extrato", extrato);
  if (unidade)  params.set("unidade", unidade);
  if (tipo)     params.set("tipo", tipo);
  params.set("situacao", situacao);

  // Update export link
  const expLink = $("#antt-exportar");
  if (expLink) expLink.href = "/api/exportar/antt?" + params.toString();

  const resumoEl    = $("#antt-resumo");
  const resultadoEl = $("#antt-resultado");
  resultadoEl.innerHTML = `<span class="spinner"></span> Carregando…`;
  resumoEl.innerHTML = "";

  try {
    const dados = await getJSON("/api/antt/nao-conformidades?" + params.toString());
    if (dados.erro) {
      resultadoEl.innerHTML = `<p class="hint erro">${dados.erro}</p>`;
      return;
    }

    // Resumo — cards em linha (stats-row é flex)
    const per    = dados.periodo ? `${MESES_NOME[dados.periodo.mes]||dados.periodo.mes}/${dados.periodo.ano}` : "";
    const extStr = dados.data_extrato ? ` · Extrato: ${dados.data_extrato}` : "";
    resumoEl.innerHTML = `
      <div class="card" style="flex:1;min-width:200px">
        <div class="v">${dados.total_ft ?? 0}</div>
        <div class="l">Placas FT (${per})${extStr}</div>
      </div>
      <div class="card red" style="flex:1;min-width:140px">
        <div class="v">${dados.total_nao_conformes ?? 0}</div>
        <div class="l">Com problemas</div>
      </div>
      <div class="card green" style="flex:1;min-width:140px">
        <div class="v">${dados.total_ok ?? 0}</div>
        <div class="l">OK / conformes</div>
      </div>
    `;

    if (!dados.placas || dados.placas.length === 0) {
      resultadoEl.innerHTML = `<p class="hint" style="color:var(--ok)">Nenhum resultado para os filtros selecionados.</p>`;
      return;
    }

    _anttDados = dados;
    _anttSortCol = null;
    _anttSortDir = "asc";
    _renderAnttTable();
  } catch (e) {
    resultadoEl.innerHTML = `<p class="erro">Erro: ${e.message}</p>`;
  }
}

$("#antt-buscar")?.addEventListener("click", atualizarAntt);
["antt-filtro-extrato", "antt-filtro-unidade", "antt-filtro-tipo", "antt-filtro-situacao"].forEach(id => {
  $("#" + id)?.addEventListener("change", atualizarAntt);
});

// ============================================================================
// GINFO — Cruzamento de Frota
// ============================================================================

const GINFO_STATUS_LABEL = {
  ok:              "OK",
  sem_telem:       "Sem telemetria",
  falta_ginfo:     "Falta no GINFO",
  diverge_unidade: "Divergência de unidade",
  diverge_telem:   "Divergência telemetria",
};
const GINFO_STATUS_CLASS = {
  ok:              "telem-ok",
  sem_telem:       "telem-sem-telem",
  falta_ginfo:     "telem-sem-cad",
  diverge_unidade: "telem-div-unid",
  diverge_telem:   "telem-div-unid",
};
const GINFO_STATUS_COR = {
  ok:              "#38c172",
  sem_telem:       "#ff8c00",
  falta_ginfo:     "#ef5b6a",
  diverge_unidade: "#9d7bff",
  diverge_telem:   "#e67e22",
};

let _ginfoDados = null;
let _ginfoFiltroStatus = new Set();
let _ginfoSortCol = null;
let _ginfoSortDir = "asc";
let _ginfoFiltroplaca = "";

const _GINFO_SORT_KEY = [
  (r) => r.placa || "",
  (r) => r.tipo_ginfo || r.tipo_ft || "",
  (r) => r.filial_ginfo || "",
  (r) => r.unidade_ft || "",
  (r) => r.unidade_telem || "",
  (r) => r.ultima_saida_data || "",
  (r) => GINFO_STATUS_LABEL[r.status] || r.status || "",
];

function _fmtDataGinfo(d) {
  if (!d) return "";
  // "2026-10-21" → "21/10/26"
  return d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(2, 4);
}

function _renderGinfoTable() {
  if (!_ginfoDados) return;
  const tbl = $("#ginfo-tabela");
  if (!tbl) return;

  let rows = [..._ginfoDados.resultados];

  // Filtro por placa
  if (_ginfoFiltroplaca) {
    const q = _ginfoFiltroplaca.toUpperCase().replace(/[^A-Z0-9]/g, "");
    rows = rows.filter((r) => (r.placa || "").toUpperCase().replace(/[^A-Z0-9]/g, "").includes(q));
  }
  // Filtro por status
  if (_ginfoFiltroStatus.size > 0) {
    rows = rows.filter((r) => {
      if (_ginfoFiltroStatus.has(r.status)) return true;
      // diverge_telem filtra por telem_div (cobre placas com status principal diferente)
      if (_ginfoFiltroStatus.has("diverge_telem") && r.telem_div) return true;
      return false;
    });
  }
  // Filtro "só divergências"
  if ($("#ginfo-so-divergencias")?.checked) {
    rows = rows.filter((r) => r.status !== "ok");
  }

  // Ordenação
  if (_ginfoSortCol !== null) {
    const fn = _GINFO_SORT_KEY[_ginfoSortCol];
    rows.sort((a, b) => {
      const va = fn(a), vb = fn(b);
      return (va < vb ? -1 : va > vb ? 1 : 0) * (_ginfoSortDir === "asc" ? 1 : -1);
    });
  }

  const headers = ["Placa", "Tipo", "Filial GINFO", "Unidade FT", "Telemetria", "Última saída", "Status"];
  const thead = el("thead");
  const trh = el("tr");
  headers.forEach((h, i) => {
    const th = el("th", { style: "cursor:pointer;user-select:none" }, h);
    if (_ginfoSortCol === i) th.textContent = h + (_ginfoSortDir === "asc" ? " ▲" : " ▼");
    th.addEventListener("click", () => {
      if (_ginfoSortCol === i) _ginfoSortDir = _ginfoSortDir === "asc" ? "desc" : "asc";
      else { _ginfoSortCol = i; _ginfoSortDir = "asc"; }
      _renderGinfoTable();
    });
    trh.appendChild(th);
  });
  thead.appendChild(trh);

  const tbody = el("tbody");
  if (!rows.length) {
    tbody.appendChild(el("tr", {}, el("td", { colspan: headers.length },
      el("div", { class: "vazio" }, "Nenhum registro."))));
  }

  for (const r of rows) {
    const statusLbl = GINFO_STATUS_LABEL[r.status] || r.status;
    const statusCls = GINFO_STATUS_CLASS[r.status] || "";

    // Tipo: usar GINFO ou FT
    const _tipoG = {
      "CAVALO MECANICO": "Cavalo", "SEMI-REBOQUE": "Carreta",
      "VAN": "Van", "CAMINHÃO": "Caminhão", "CAMINHAO": "Caminhão",
      "TRUCK": "Caminhão", "TOCO": "Caminhão", "VUC": "Caminhão",
      "TRUCK ELÉTRICO": "Caminhão", "TOCO ELÉTRICO": "Caminhão", "VUC ELÉTRICO": "Caminhão",
      "BI-TRUCK": "Caminhão", "BONGO": "Caminhão", "FURGAO": "Caminhão", "FURGÃO": "Caminhão",
      "CAMINHÃO 3/4": "Caminhão", "RODOTREM": "Caminhão",
    };
    const tipoTxt = r.tipo_ginfo ? (_tipoG[r.tipo_ginfo] || r.tipo_ginfo) : (r.tipo_ft || "—");

    // Última saída: "CDD LOCAL · dd/mm/aa (T2)" ou "dd/mm/aa (T1)"
    let ultimaSaidaEl;
    if (r.ultima_saida_data) {
      const dataFmt = _fmtDataGinfo(r.ultima_saida_data);
      const fonte = r.ultima_saida_fonte ? ` (${r.ultima_saida_fonte})` : "";
      if (r.ultima_saida_filial) {
        ultimaSaidaEl = el("span", {}, r.ultima_saida_filial + " · " + dataFmt + fonte);
      } else {
        ultimaSaidaEl = el("span", {}, dataFmt + fonte);
      }
    } else {
      ultimaSaidaEl = el("span", { style: "opacity:.4" }, "—");
    }

    // Unidade telemetria: só para não-carreta
    const isCarreta = (r.tipo_ginfo === "SEMI-REBOQUE" || r.tipo_ft === "Carreta");
    const telemTxt = isCarreta ? el("span", { style: "opacity:.4" }, "N/A") : (r.unidade_telem || "—");

    // Badge de divergência telemetria: aparece mesmo quando status principal é outro
    const statusCell = el("td", {}, el("span", { class: "badge " + statusCls }, statusLbl));
    if (r.telem_div && r.status !== "diverge_telem") {
      statusCell.appendChild(el("span", {
        class: "badge",
        style: "margin-left:4px;background:color-mix(in srgb,#e67e22 20%,transparent);color:#e67e22;border:1px solid #e67e22"
      }, "⚡ div. telem"));
    }

    tbody.appendChild(el("tr", {},
      el("td", { class: "mono" }, r.placa),
      el("td", {}, tipoTxt),
      el("td", {}, r.filial_ginfo || (r.em_ginfo ? "—" : el("span", { style: "opacity:.4" }, "—"))),
      el("td", {}, r.unidade_ft || (r.em_ft ? "—" : el("span", { style: "opacity:.4" }, "—"))),
      el("td", {}, telemTxt),
      el("td", {}, ultimaSaidaEl),
      statusCell,
    ));
  }

  tbl.innerHTML = "";
  tbl.appendChild(thead);
  tbl.appendChild(tbody);

  const infoEl = $("#ginfo-info");
  if (infoEl) infoEl.textContent = `${rows.length.toLocaleString("pt-BR")} placa(s) exibida(s)`;
}

function _renderGinfoCards(dados) {
  const cont = $("#ginfo-cards");
  if (!cont) return;
  const t = dados.totais;

  const chips = $("#ginfo-chip-status");
  if (chips) {
    chips.innerHTML = "";
    const statusList = [
      { k: "ok",              lbl: `✓ OK · ${t.ok}`,                        cor: GINFO_STATUS_COR.ok },
      { k: "sem_telem",       lbl: `Sem telem. · ${t.sem_telem}`,            cor: GINFO_STATUS_COR.sem_telem },
      { k: "falta_ginfo",     lbl: `Falta GINFO · ${t.falta_ginfo}`,         cor: GINFO_STATUS_COR.falta_ginfo },
      { k: "diverge_unidade", lbl: `Div. unidade · ${t.diverge_unidade}`,    cor: GINFO_STATUS_COR.diverge_unidade },
      { k: "diverge_telem",   lbl: `Div. telemetria · ${t.diverge_telem||0}`,cor: GINFO_STATUS_COR.diverge_telem },
    ];
    for (const s of statusList) {
      const chip = el("button", {
        class: "chip chip-status" + (_ginfoFiltroStatus.has(s.k) ? " ativo" : ""),
        style: `--chip-color:${s.cor}`,
      }, s.lbl);
      chip.addEventListener("click", () => {
        if (_ginfoFiltroStatus.has(s.k)) _ginfoFiltroStatus.delete(s.k);
        else _ginfoFiltroStatus.add(s.k);
        chip.classList.toggle("ativo");
        _renderGinfoTable();
      });
      chips.appendChild(chip);
    }
  }

  const dt = dados.g_importado
    ? dados.g_importado.slice(0, 10).split("-").reverse().join("/")
    : "—";

  cont.innerHTML = `
    <div class="card" style="flex:1;min-width:140px">
      <div class="v">${(t.total || 0).toLocaleString("pt-BR")}</div>
      <div class="l">Total FT (Van·Caminhão·Cavalo·Carreta·AS)</div>
    </div>
    <div class="card green" style="flex:1;min-width:140px">
      <div class="v">${(t.ok || 0).toLocaleString("pt-BR")}</div>
      <div class="l">OK em todas as fontes</div>
    </div>
    <div class="card amber" style="flex:1;min-width:140px">
      <div class="v">${(t.sem_telem || 0).toLocaleString("pt-BR")}</div>
      <div class="l">Sem telemetria (Van+Caminhão+Cavalo)</div>
    </div>
    <div class="card red" style="flex:1;min-width:140px">
      <div class="v">${(t.falta_ginfo || 0).toLocaleString("pt-BR")}</div>
      <div class="l">Falta no GINFO</div>
    </div>
    <div class="card" style="flex:1;min-width:140px;background:color-mix(in srgb,#9d7bff 18%,var(--card))">
      <div class="v" style="color:#9d7bff">${(t.diverge_unidade || 0).toLocaleString("pt-BR")}</div>
      <div class="l">Divergência de unidade</div>
    </div>
    <div class="card" style="flex:1;min-width:140px;background:color-mix(in srgb,#e67e22 18%,var(--card))">
      <div class="v" style="color:#e67e22">${(t.diverge_telem || 0).toLocaleString("pt-BR")}</div>
      <div class="l">Divergência telemetria</div>
    </div>
    <div class="card" style="flex:1;min-width:140px">
      <div class="v" style="font-size:.9rem">${dt}</div>
      <div class="l">GINFO importado em</div>
    </div>
  `;
}

async function carregarGinfoInfo() {
  try {
    const d = await getJSON("/api/ginfo/info");
    const bar = $("#ginfo-status-bar");
    if (bar) {
      bar.className = d.total ? "imp-status ok" : "imp-status";
      bar.textContent = d.total
        ? `✓ ${d.total.toLocaleString("pt-BR")} placas · importado em ${d.importado_em}`
        : "Nenhuma importação registrada.";
    }
  } catch (_) {}
}

async function cruzarGinfo() {
  const infoEl = $("#ginfo-info");
  const tbl    = $("#ginfo-tabela");
  if (infoEl) infoEl.textContent = "Cruzando…";
  if (tbl) tbl.innerHTML = "";

  try {
    const dados = await getJSON("/api/ginfo/cruzamento");
    _ginfoDados = dados;
    _ginfoFiltroStatus.clear();
    _ginfoSortCol = null;
    _ginfoSortDir = "asc";
    _ginfoFiltroplaca = "";
    const buscaEl = $("#ginfo-busca-placa");
    if (buscaEl) buscaEl.value = "";
    _renderGinfoCards(dados);
    _renderGinfoTable();
  } catch (e) {
    if (infoEl) infoEl.innerHTML = `<span class="erro">Erro: ${e.message}</span>`;
  }
}

// --- Importação GINFO ---
const ginfoFile = $("#ginfo-file");
const ginfoNome = $("#ginfo-file-nome");
if (ginfoFile) {
  ginfoFile.addEventListener("change", () => {
    ginfoNome.textContent = ginfoFile.files.length
      ? `🗂 ${ginfoFile.files[0].name}`
      : "🗂 Selecionar planilha GINFO";
  });
}
$("#ginfo-import-btn")?.addEventListener("click", async () => {
  if (!ginfoFile?.files.length) { toast("Selecione o arquivo GINFO.", "err"); return; }
  const fd = new FormData();
  fd.append("arquivo", ginfoFile.files[0]);
  const statusEl = $("#ginfo-import-status");
  if (statusEl) { statusEl.className = "imp-status"; statusEl.innerHTML = `<span class="spinner"></span> Importando…`; }
  try {
    const d = await fetch("/api/ginfo/importar", { method: "POST", body: fd }).then(r => r.json());
    if (d.erro) {
      if (statusEl) { statusEl.className = "imp-status err"; statusEl.textContent = "Erro: " + d.erro; }
      toast("Erro na importação GINFO.", "err");
      return;
    }
    if (statusEl) {
      statusEl.className = "imp-status ok";
      let msg = `✓ ${d.total} placas importadas — ${d.importado_em}`;
      const ign = d.ignorados_tipo || {};
      const ignEntries = Object.entries(ign).filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]);
      if (ignEntries.length) {
        msg += `<br><small style="color:#ff8c00">Tipos ignorados: ${ignEntries.map(([t,n])=>`${t} (${n})`).join(", ")}</small>`;
      }
      statusEl.innerHTML = msg;
    }
    ginfoFile.value = "";
    ginfoNome.textContent = "🗂 Selecionar planilha GINFO";
    toast("GINFO importado.", "ok");
    carregarStatusImportacoes();
  } catch (e) {
    if (statusEl) { statusEl.className = "imp-status err"; statusEl.textContent = "Erro: " + e.message; }
  }
});

// --- Botões da aba GINFO ---
$("#ginfo-run")?.addEventListener("click", cruzarGinfo);
$("#ginfo-so-divergencias")?.addEventListener("change", _renderGinfoTable);
$("#ginfo-busca-placa")?.addEventListener("input", (e) => {
  _ginfoFiltroplaca = e.target.value.trim();
  _renderGinfoTable();
});

$("#ginfo-export-btn")?.addEventListener("click", async () => {
  try {
    const r = await fetch("/api/exportar/ginfo");
    if (!r.ok) { toast("Falha ao exportar.", "err"); return; }
    const blob = await r.blob();
    const nome = "ginfo_cruzamento.xlsx";
    const a = el("a", { href: URL.createObjectURL(blob), download: nome });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("Excel gerado.", "ok");
  } catch (e) {
    toast("Erro ao exportar: " + e.message, "err");
  }
});

// ============================================================================
// FROTA LEGAL — Consistência de Cadastro
// ============================================================================

const FL_STATUS_LABEL = {
  nao_cadastrado:    "Não cadastrado no FL",
  inativo:           "Inativo no FL",
  unidade_incorreta: "Unidade incorreta",
  ok:                "OK",
};
const FL_STATUS_COR = {
  nao_cadastrado:    "#ef5b6a",
  inativo:           "#ff8c00",
  unidade_incorreta: "#9d7bff",
  ok:                "#38c172",
};

let _flDados = null;
let _flSortCol = null;
let _flSortDir = "asc";
let _flFiltroPlaca = "";
let _flFiltroUnidade = "";

const _FL_SORT_KEY = [
  (r) => r.unidade_ft || "",
  (r) => r.placa || "",
  (r) => r.negocio_ft || "",
  (r) => r.tipo_ft || "",
  (r) => FL_STATUS_LABEL[r.status] || r.status || "",
];

function _flPopularFiltroUnidade(resultados) {
  const sel = $("#fl-filtro-unidade");
  if (!sel) return;
  const unidades = [...new Set(resultados.map((r) => r.unidade_ft).filter(Boolean))].sort();
  const atual = sel.value;
  sel.innerHTML = `<option value="">Todas</option>`;
  for (const u of unidades) {
    const opt = document.createElement("option");
    opt.value = u;
    opt.textContent = u;
    if (u === atual) opt.selected = true;
    sel.appendChild(opt);
  }
}

function _renderFlTable() {
  if (!_flDados) return;
  const tbl = $("#fl-tabela");
  if (!tbl) return;

  let rows = [..._flDados.resultados];

  // Filtro por unidade
  if (_flFiltroUnidade) {
    rows = rows.filter((r) => r.unidade_ft === _flFiltroUnidade);
  }
  // Filtro por placa
  if (_flFiltroPlaca) {
    const q = _flFiltroPlaca.toUpperCase().replace(/[^A-Z0-9]/g, "");
    rows = rows.filter((r) => (r.placa || "").toUpperCase().replace(/[^A-Z0-9]/g, "").includes(q));
  }
  // Filtro só inconsistências
  if ($("#fl-so-inconsistencias")?.checked) {
    rows = rows.filter((r) => r.status !== "ok");
  }

  // Ordenação
  if (_flSortCol !== null) {
    const fn = _FL_SORT_KEY[_flSortCol];
    rows.sort((a, b) => {
      const va = fn(a), vb = fn(b);
      return (va < vb ? -1 : va > vb ? 1 : 0) * (_flSortDir === "asc" ? 1 : -1);
    });
  } else {
    // Ordem padrão: unidade → placa
    rows.sort((a, b) => {
      const ua = a.unidade_ft || "", ub = b.unidade_ft || "";
      if (ua !== ub) return ua < ub ? -1 : 1;
      return (a.placa || "") < (b.placa || "") ? -1 : 1;
    });
  }

  const headers = ["Unidade FT", "Placa", "Negócio", "Tipo FT", "Situação Frota Legal"];
  const thead = el("thead");
  const trh = el("tr");
  headers.forEach((h, i) => {
    const th = el("th", { style: "cursor:pointer;user-select:none" }, h);
    if (_flSortCol === i) th.textContent = h + (_flSortDir === "asc" ? " ▲" : " ▼");
    th.addEventListener("click", () => {
      if (_flSortCol === i) _flSortDir = _flSortDir === "asc" ? "desc" : "asc";
      else { _flSortCol = i; _flSortDir = "asc"; }
      _renderFlTable();
    });
    trh.appendChild(th);
  });
  thead.appendChild(trh);

  const tbody = el("tbody");
  if (!rows.length) {
    tbody.appendChild(el("tr", {}, el("td", { colspan: headers.length },
      el("div", { class: "vazio" }, "Nenhum registro encontrado."))));
  }

  for (const r of rows) {
    const cor = FL_STATUS_COR[r.status] || "#aaa";

    // Célula de situação FL: label + unidade FL se incorreta
    let situacaoEl;
    if (r.status === "unidade_incorreta") {
      situacaoEl = el("span", {},
        el("span", {
          style: `display:inline-block;padding:2px 7px;border-radius:4px;font-size:.78rem;font-weight:600;background:color-mix(in srgb,${cor} 22%,transparent);color:${cor};margin-bottom:2px`
        }, "Unidade incorreta"),
        el("br"),
        el("small", { style: "color:var(--txt-dim);font-size:.75rem" }, `FL: ${r.fl_unidade || "—"}`)
      );
    } else {
      situacaoEl = el("span", {
        style: `display:inline-block;padding:2px 7px;border-radius:4px;font-size:.78rem;font-weight:600;background:color-mix(in srgb,${cor} 22%,transparent);color:${cor}`
      }, FL_STATUS_LABEL[r.status] || r.status);
    }

    tbody.appendChild(el("tr", {},
      el("td", {}, r.unidade_ft || "—"),
      el("td", { class: "mono" }, r.placa),
      el("td", {}, r.negocio_ft || "—"),
      el("td", {}, r.tipo_ft || "—"),
      el("td", {}, situacaoEl),
    ));
  }

  tbl.innerHTML = "";
  tbl.appendChild(thead);
  tbl.appendChild(tbody);

  const infoEl = $("#fl-info");
  if (infoEl) infoEl.textContent = `${rows.length.toLocaleString("pt-BR")} placa(s) exibida(s)`;
}

function _renderFlCards(dados) {
  const cont = $("#fl-cards");
  if (!cont) return;
  const t = dados.totais;

  const dtFt = dados.ft_importado
    ? dados.ft_importado.slice(0, 10).split("-").reverse().join("/") : "—";
  const dtFl = dados.fl_importado
    ? dados.fl_importado.slice(0, 10).split("-").reverse().join("/") : "—";

  cont.innerHTML = `
    <div class="card" style="flex:1;min-width:140px">
      <div class="v">${(t.total_ft || 0).toLocaleString("pt-BR")}</div>
      <div class="l">Total no FT</div>
    </div>
    <div class="card green" style="flex:1;min-width:140px">
      <div class="v">${(t.ok || 0).toLocaleString("pt-BR")}</div>
      <div class="l">OK no Frota Legal</div>
    </div>
    <div class="card red" style="flex:1;min-width:140px">
      <div class="v">${(t.nao_cadastrado || 0).toLocaleString("pt-BR")}</div>
      <div class="l">Não cadastrado no FL</div>
    </div>
    <div class="card amber" style="flex:1;min-width:140px">
      <div class="v">${(t.inativo || 0).toLocaleString("pt-BR")}</div>
      <div class="l">Inativo no FL</div>
    </div>
    <div class="card" style="flex:1;min-width:140px;background:color-mix(in srgb,#9d7bff 18%,var(--card))">
      <div class="v" style="color:#9d7bff">${(t.unidade_incorreta || 0).toLocaleString("pt-BR")}</div>
      <div class="l">Unidade incorreta</div>
    </div>
    <div class="card" style="flex:1;min-width:140px">
      <div class="v" style="font-size:.9rem">${dtFl}</div>
      <div class="l">FL importado em</div>
    </div>
    <div class="card" style="flex:1;min-width:140px">
      <div class="v" style="font-size:.9rem">${dtFt}</div>
      <div class="l">FT importado em</div>
    </div>
  `;
}

async function carregarFrotaLegal() {
  try {
    const d = await getJSON("/api/frotalegal/info");
    const infoEl = $("#fl-info");
    if (infoEl && d.total) {
      infoEl.textContent = `Frota Legal: ${d.total.toLocaleString("pt-BR")} equipamentos · importado em ${d.importado_em}`;
    }
  } catch (_) {}
}

async function analisarFrotaLegal() {
  const infoEl = $("#fl-info");
  const tbl    = $("#fl-tabela");
  if (infoEl) infoEl.textContent = "Analisando…";
  if (tbl) tbl.innerHTML = "";

  try {
    const dados = await getJSON("/api/frotalegal/analise");
    _flDados = dados;
    _flSortCol = null;
    _flSortDir = "asc";
    _flFiltroPlaca = "";
    _flFiltroUnidade = "";
    const buscaEl = $("#fl-busca-placa");
    if (buscaEl) buscaEl.value = "";
    const selUnid = $("#fl-filtro-unidade");
    if (selUnid) selUnid.value = "";
    _flPopularFiltroUnidade(dados.resultados);
    _renderFlCards(dados);
    _renderFlTable();
  } catch (e) {
    if (infoEl) infoEl.innerHTML = `<span class="erro">Erro: ${e.message}</span>`;
  }
}

// --- Importar Frota Legal (botão na tela de Importações) ---
const flArquivo = $("#fl-arquivo");
const flNomeEl = $("#fl-arquivo-nome");
$("#fl-import-btn")?.addEventListener("click", () => flArquivo?.click());
flArquivo?.addEventListener("change", () => {
  if (flNomeEl && flArquivo.files.length)
    flNomeEl.textContent = flArquivo.files[0].name;
});
flArquivo?.addEventListener("change", async () => {
  if (!flArquivo.files.length) return;
  const fd = new FormData();
  fd.append("arquivo", flArquivo.files[0]);
  const statusBar = $("#fl-status-bar");
  const statusDiv = $("#fl-import-status");
  const infoEl    = $("#fl-info");
  const spin = `<span class="spinner"></span> Importando…`;
  if (statusBar) statusBar.innerHTML = spin;
  if (statusDiv) statusDiv.innerHTML = spin;
  if (infoEl) { infoEl.className = "info"; infoEl.innerHTML = spin; }
  try {
    const d = await fetch("/api/frotalegal/importar", { method: "POST", body: fd }).then(r => r.json());
    if (d.erro) {
      const msg = `<span class="erro">Erro: ${d.erro}</span>`;
      if (statusBar) statusBar.innerHTML = msg;
      if (statusDiv) statusDiv.innerHTML = msg;
      if (infoEl) infoEl.innerHTML = msg;
      toast("Erro na importação FL.", "err");
      return;
    }
    const ok = `✓ ${d.total.toLocaleString("pt-BR")} equipamentos importados · substituição completa`;
    if (statusBar) statusBar.innerHTML = `<span style="color:var(--ok,#38c172)">${ok}</span>`;
    if (statusDiv) statusDiv.innerHTML = `<span style="color:var(--ok,#38c172)">${ok}</span>`;
    if (infoEl) { infoEl.className = "info"; infoEl.textContent = ok; }
    flArquivo.value = "";
    toast("Frota Legal importado.", "ok");
  } catch (e) {
    const msg = `<span class="erro">Erro: ${e.message}</span>`;
    if (statusBar) statusBar.innerHTML = msg;
    if (statusDiv) statusDiv.innerHTML = msg;
    if (infoEl) infoEl.innerHTML = msg;
  }
});

// --- Botões ---
$("#fl-run")?.addEventListener("click", analisarFrotaLegal);
$("#fl-so-inconsistencias")?.addEventListener("change", _renderFlTable);
$("#fl-busca-placa")?.addEventListener("input", (e) => {
  _flFiltroPlaca = e.target.value.trim();
  _renderFlTable();
});
$("#fl-filtro-unidade")?.addEventListener("change", (e) => {
  _flFiltroUnidade = e.target.value;
  _renderFlTable();
});
$("#fl-export-btn")?.addEventListener("click", async () => {
  try {
    const r = await fetch("/api/exportar/frotalegal");
    if (!r.ok) { toast("Falha ao exportar.", "err"); return; }
    const blob = await r.blob();
    const a = el("a", { href: URL.createObjectURL(blob), download: "frotalegal_inconsistencias.xlsx" });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("Excel gerado.", "ok");
  } catch (e) {
    toast("Erro ao exportar: " + e.message, "err");
  }
});

// =============================================================================
// XADREZ DE FROTA
// =============================================================================

function _xadDialog(titulo, campos, confirmLabel) {
  confirmLabel = confirmLabel || "OK";
  return new Promise(function(resolve) {
    const overlay = el("div", {
      style: "position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9000;display:flex;align-items:center;justify-content:center"
    });
    const box = el("div", {
      style: "background:var(--surface,#1e1e2e);border:1px solid var(--border,#333);border-radius:10px;padding:24px;min-width:340px;max-width:480px;width:90%"
    });
    box.appendChild(el("h3", { style: "margin:0 0 16px;font-size:1rem" }, titulo));
    const inputs = {};
    for (const f of campos) {
      const lbl = el("label", { style: "display:block;margin-bottom:12px;font-size:.85rem;color:var(--txt-dim)" });
      lbl.appendChild(document.createTextNode(f.label));
      const inp = f.type === "textarea"
        ? el("textarea", { style: "width:100%;margin-top:4px;padding:6px 8px;border-radius:5px;border:1px solid var(--border);background:var(--input-bg,#111);color:inherit;font-size:.85rem;resize:vertical;min-height:60px", rows: 3 })
        : el("input", { type: f.type || "text", style: "width:100%;margin-top:4px;padding:6px 8px;border-radius:5px;border:1px solid var(--border);background:var(--input-bg,#111);color:inherit;font-size:.85rem" });
      inp.placeholder = f.placeholder || "";
      if (f.def) inp.value = f.def;
      lbl.appendChild(inp);
      box.appendChild(lbl);
      inputs[f.key] = inp;
    }
    const btns = el("div", { style: "display:flex;justify-content:flex-end;gap:8px;margin-top:4px" });
    const btnCancel = el("button", { class: "btn", style: "font-size:.85rem" }, "Cancelar");
    const btnOk = el("button", { class: "btn primary", style: "font-size:.85rem" }, confirmLabel);
    btnCancel.onclick = () => { document.body.removeChild(overlay); resolve(null); };
    btnOk.onclick = () => {
      const vals = {};
      for (const [k, inp] of Object.entries(inputs)) vals[k] = inp.value.trim();
      document.body.removeChild(overlay);
      resolve(vals);
    };
    btns.appendChild(btnCancel);
    btns.appendChild(btnOk);
    box.appendChild(btns);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    Object.values(inputs)[0]?.focus();
    overlay.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target.tagName !== "TEXTAREA") btnOk.click();
      if (e.key === "Escape") btnCancel.click();
    });
  });
}

function _xadConfirm(msg, confirmLabel) {
  confirmLabel = confirmLabel || "Confirmar";
  return new Promise(function(resolve) {
    const overlay = el("div", {
      style: "position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9000;display:flex;align-items:center;justify-content:center"
    });
    const box = el("div", {
      style: "background:var(--surface,#1e1e2e);border:1px solid var(--border,#333);border-radius:10px;padding:24px;min-width:300px;max-width:420px;width:90%"
    });
    box.appendChild(el("p", { style: "margin:0 0 16px;font-size:.9rem" }, msg));
    const btns = el("div", { style: "display:flex;justify-content:flex-end;gap:8px" });
    const no  = el("button", { class: "btn" }, "Cancelar");
    const yes = el("button", { class: "btn primary" }, confirmLabel);
    no.onclick  = () => { document.body.removeChild(overlay); resolve(false); };
    yes.onclick = () => { document.body.removeChild(overlay); resolve(true);  };
    btns.appendChild(no); btns.appendChild(yes);
    box.appendChild(btns);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    yes.focus();
    overlay.addEventListener("keydown", (e) => {
      if (e.key === "Enter") yes.click();
      if (e.key === "Escape") no.click();
    });
  });
}

let _xadEvento = null;
let _xadDados  = [];
let _xadFiltroPlaca   = "";
let _xadStatusFiltro  = "ativo";
let _xadHistoricoVis  = false;
const _xadCardsAtivos = new Set();   // cards clicados (filtros combináveis)
const _xadDestinos    = new Set();   // unidades destino selecionadas
const _xadOrigens     = new Set();   // unidades origem selecionadas
const _xadTpOrigens   = new Set();   // TP origem selecionados
const _xadTpDestinos  = new Set();   // TP destino selecionados
const _XAD_FILTROS_UNI = [
  { id: "xad-destino-filtro", campo: "operacao_destino", rot: "Unidade destino", set: _xadDestinos, busca: "" },
  { id: "xad-origem-filtro",  campo: "operacao_origem",  rot: "Unidade origem",  set: _xadOrigens,  busca: "" },
  { id: "xad-tporigem-filtro", campo: "tp_origem",    rot: "TP origem",       set: _xadTpOrigens, busca: "" },
  { id: "xad-tpdestino-filtro", campo: "tp_destino",  rot: "TP destino",      set: _xadTpDestinos, busca: "" },
];

const _XAD_SENTIDO_COR = { chegando: "#38c172", saindo: "#ef5b6a" };
const _XAD_SENTIDO_LABEL = { chegando: "Chegando", saindo: "Saindo" };

const _XAD_RUIDO = new Set(["CDD", "CD", "CDS", "CDE", "LOG20", "LOG", "DE", "DA", "DO", "DOS", "DAS", "E", "LATA"]);

// nomes diferentes para a mesma unidade: CD LITORAL = CDD PRAIA GRANDE
const _XAD_SINONIMOS = { LITORAL: ["PRAIA", "GRANDE"] };

function _xadTokens(s) {
  return (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase()
    .split(/[^A-Z0-9]+/).filter(t => t && !_XAD_RUIDO.has(t))
    .flatMap(t => _XAD_SINONIMOS[t] || [t]);
}

function _xadMesmoLocal(a, b) {
  const ta = _xadTokens(a), tb = _xadTokens(b);
  if (!ta.length || !tb.length) return false;
  const abrev = (c, l) => {
    if (c.length < 3 || c.length >= l.length || c[0] !== l[0]) return false;
    let i = 0;
    for (const ch of l) if (ch === c[i]) i++;
    return i === c.length;
  };
  const bate = (x, y) => x === y || (Math.min(x.length, y.length) >= 3 &&
    (x.startsWith(y) || y.startsWith(x) || abrev(x, y) || abrev(y, x)));
  const [menor, maior] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  return menor.every(t => maior.some(u => bate(t, u)));
}

function _xadBadge(val, tipo, destino) {
  if (!val) return el("span", { style: "color:var(--txt-dim);font-size:.75rem" }, "—");
  const short = val.length > 20 ? val.slice(0, 18) + "…" : val;
  let cor = { ft: "#4f9cf9", ginfo: "#a78bfa", telem: "#f59e0b", fl: "#38c172", frete: "#10b981" }[tipo] || "#aaa";
  if (destino) cor = _xadMesmoLocal(val, destino) ? "#38c172" : "#ef5b6a";
  return el("span", {
    title: val,
    style: "display:inline-block;padding:1px 6px;border-radius:4px;font-size:.72rem;font-weight:600;" +
           "background:color-mix(in srgb," + cor + " 18%,transparent);color:" + cor
  }, short);
}

function _xadFreteCell(r) {
  if (r.frete_interno) {
    const obs = r.frete_interno_obs || "Frete interno";
    return el("span", { style: "color:#10b981;font-size:.78rem" }, "Frete: " + obs);
  }
  if (r.frete_data) {
    const d = String(r.frete_data).slice(0, 10).split("-").reverse().join("/");
    const f = r.frete_info;
    const linhas = f ? [
      "Planilha de frete" + (f.cte ? " — " + f.cte : ""),
      f.tipo ? "Tipo: " + f.tipo : "",
      (f.origem || f.destino) ? "Rota: " + (f.origem || "—") + " → " + (f.destino || "—") : "",
      f.fornecedor ? "Fornecedor: " + f.fornecedor : "",
      f.valor ? "Valor: " + f.valor : "",
      f.qtd > 1 ? f.qtd + " lançamentos para esta placa; usada a data mais próxima da entrada no Xadrez" : "",
    ].filter(Boolean) : ["Frete encontrado no Unidocs"];
    return el("span", { title: linhas.join("\n"), style: "color:#10b981;font-size:.78rem;cursor:help" }, "✓ " + d);
  }
  return el("span", { style: "color:var(--txt-dim);font-size:.75rem" }, "—");
}

async function xadrezFreteBar(forcar) {
  const bar = $("#xad-frete-bar");
  if (!bar) return;
  let st;
  try {
    st = forcar
      ? await fetch("/api/xadrez/frete/atualizar", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).then(r => r.json())
      : await fetch("/api/xadrez/frete/status").then(r => r.json());
  } catch (e) { return; }
  bar.classList.remove("oculto");
  bar.innerHTML = "";
  const quando = st.sincronizado_em ? st.sincronizado_em.slice(8, 10) + "/" + st.sincronizado_em.slice(5, 7) + " " + st.sincronizado_em.slice(11, 16) : "nunca";
  bar.appendChild(el("span", {}, "Frete: planilha Google · " + (st.lancamentos || 0) + " lançamentos · atualizada " + quando));
  if (st.erro) bar.appendChild(el("span", { style: "color:#ef5b6a" }, "⚠ " + st.erro));
  const btnAtu = el("button", { class: "btn", style: "font-size:.75rem;padding:2px 8px" }, "↻ Atualizar agora");
  btnAtu.onclick = async () => {
    btnAtu.disabled = true; btnAtu.textContent = "Atualizando...";
    await xadrezFreteBar(true);
    await xadrezCarregarMovimentos();
  };
  const btnLink = el("button", { class: "btn", style: "font-size:.75rem;padding:2px 8px" }, "Alterar link");
  btnLink.onclick = async () => {
    const v = await _xadDialog("Planilha de frete", [
      { key: "url", label: "Link do Google Sheets (compartilhado como 'qualquer pessoa com o link')", def: st.url }], "Salvar e atualizar");
    if (!v || !v.url) return;
    const d = await fetch("/api/xadrez/frete/atualizar", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: v.url }) }).then(r => r.json());
    if (d.erro) toast("Erro ao ler a planilha: " + d.erro, "err"); else toast("Planilha de frete atualizada.", "ok");
    await xadrezFreteBar(false);
    await xadrezCarregarMovimentos();
  };
  bar.appendChild(btnAtu);
  bar.appendChild(btnLink);
}

async function xadrezCarregarEventos() {
  const lista = $("#xad-lista");
  if (!lista) return;
  try {
    const eventos = await fetch("/api/xadrez/eventos").then(r => r.json());
    lista.innerHTML = "";
    const filtrados = eventos.filter(e => e.status === _xadStatusFiltro);
    if (!filtrados.length) {
      lista.innerHTML = '<span style="color:var(--txt-dim);font-size:.82rem">Nenhum xadrez ' + _xadStatusFiltro + '.</span>';
      return;
    }
    for (const ev of filtrados) {
      const ativo = _xadEvento?.id === ev.id;
      const inativo = ev.status !== "ativo";
      const btn = el("button", {
        class: "imp-card",
        style: "text-align:left;width:100%;padding:8px 10px;cursor:pointer;border:1px solid " +
               (inativo ? "#ef5b6a" : ativo ? "var(--accent)" : "var(--border)") + ";border-radius:6px;background:" +
               (inativo ? "color-mix(in srgb,#ef5b6a " + (ativo ? 22 : 9) + "%,transparent)" : ativo ? "color-mix(in srgb,var(--accent) 12%,transparent)" : "transparent") +
               ";font-size:.85rem;color:inherit"
      },
        el("div", { style: "font-weight:600;margin-bottom:2px" + (inativo ? ";color:#ef5b6a" : "") }, ev.nome),
        el("div", { style: "color:var(--txt-dim);font-size:.75rem" },
          (ev.total || 0) + " mov · ↑" + (ev.saindo || 0) + " ↓" + (ev.chegando || 0))
      );
      btn.onclick = () => xadrezSelecionarEvento(ev);
      lista.appendChild(btn);
    }
  } catch (e) {
    if (lista) lista.innerHTML = '<span class="erro">Erro: ' + e.message + '</span>';
  }
}

async function xadrezSelecionarEvento(ev) {
  _xadEvento = ev;
  _xadHistoricoVis = false;
  const header    = $("#xad-header");
  const vazio     = $("#xad-vazio");
  const importArea = $("#xad-import-area");
  const cards     = $("#xad-cards");
  const filtros   = $("#xad-filtros");
  const histArea  = $("#xad-historico-area");
  if (header)     header.classList.remove("oculto");
  if (vazio)      vazio.style.display = "none";
  if (importArea) importArea.style.display = "none";
  const impBtn = $("#xad-importar-toggle");
  if (impBtn) impBtn.textContent = "⬆ Importar dados";
  if (cards)      cards.classList.remove("oculto");
  if (filtros)    filtros.classList.remove("oculto");
  if (histArea)   histArea.classList.add("oculto");
  const tituloEl   = $("#xad-titulo");
  const statusBadge = $("#xad-status-badge");
  const descEl     = $("#xad-desc");
  const toggleBtn  = $("#xad-toggle-status-btn");
  if (tituloEl)    tituloEl.textContent = ev.nome;
  if (descEl)      descEl.textContent = ev.descricao || "";
  if (statusBadge) {
    statusBadge.textContent = ev.status === "ativo" ? "ATIVO" : "FINALIZADO";
    statusBadge.className = "badge " + (ev.status === "ativo" ? "green" : "red");
    if (tituloEl) tituloEl.style.color = ev.status === "ativo" ? "" : "#ef5b6a";
  }
  if (toggleBtn)   toggleBtn.textContent = ev.status === "ativo" ? "Desativar" : "Reativar";
  await xadrezCarregarMovimentos();
  xadrezFreteBar(false);
  xadrezCarregarEventos();
}

async function xadrezCarregarMovimentos() {
  const infoEl = $("#xad-info");
  if (!_xadEvento) return;
  if (infoEl) infoEl.innerHTML = '<span class="spinner"></span> Carregando…';
  try {
    _xadDados = await fetch("/api/xadrez/movimentos/" + _xadEvento.id + "?cancelados=1").then(r => r.json());
    const destinos = new Set(_xadDados.map(r => r.operacao_destino));
    for (const d of [..._xadDestinos]) if (!destinos.has(d)) _xadDestinos.delete(d);
    const tpd = new Set(_xadDados.map(r => r.tp_destino));
    for (const d of [..._xadTpDestinos]) if (!tpd.has(d)) _xadTpDestinos.delete(d);
    const tps = new Set(_xadDados.map(r => r.tp_origem));
    for (const d of [..._xadTpOrigens]) if (!tps.has(d)) _xadTpOrigens.delete(d);
    const origens = new Set(_xadDados.map(r => r.operacao_origem));
    for (const d of [..._xadOrigens]) if (!origens.has(d)) _xadOrigens.delete(d);
    _xadRenderDestinoFiltro();
    _xadRenderCards();
    _xadRenderTabela();
    _xadPainelAtualizar();
    if (infoEl) infoEl.textContent = "";
  } catch (e) {
    if (infoEl) infoEl.innerHTML = '<span class="erro">Erro: ' + e.message + '</span>';
  }
}

const _XAD_CARDS = [
  { k: "total",      rot: "Total LOG20",     cor: "#9aa4b8" },
  { k: "chegando",   rot: "Chegando LOG20",  cor: "#38c172" },
  { k: "saindo",     rot: "Saindo LOG20",    cor: "#ef5b6a" },
  { k: "interno",    rot: "Xadrez interno",  cor: "#a78bfa" },
  { k: "pendente",   rot: "Pendentes",       cor: "#f59e0b" },
  { k: "chegou",     rot: "Pode concluir",   cor: "#22d3ee" },
  { k: "concluido",  rot: "Concluídos",      cor: "#38c172" },
  { k: "mudanca",    rot: "Com mudança",     cor: "#38bdf8" },
  { k: "cancelados", rot: "Cancelados",      cor: "#8b8fa3" },
];

// "interno" tem prioridade sobre o sentido: a linha aparece como Xadrez interno
function _xadTipo(r) { return r.interno ? "interno" : r.sentido; }
function _xadEhLog20(r) { return r.sentido === "chegando" || r.sentido === "saindo"; }

// base dos cards: LOG20 + filtros de unidade destino e busca de placa
function _xadBase() {
  const busca = (_xadFiltroPlaca || "").toUpperCase();
  return _xadDados.filter(r => _xadEhLog20(r)
    && (!_xadDestinos.size || _xadDestinos.has(r.operacao_destino))
    && (!_xadOrigens.size || _xadOrigens.has(r.operacao_origem))
    && (!_xadTpOrigens.size || _xadTpOrigens.has(r.tp_origem))
    && (!_xadTpDestinos.size || _xadTpDestinos.has(r.tp_destino))
    && (!busca || (r.placa || "").toUpperCase().includes(busca)));
}

// grupos: tipo (chegando/saindo/interno) soma entre si; status (pendente/concluido) soma entre si;
// grupos diferentes se combinam (E)
function _xadPassaCards(r) {
  const f = _xadCardsAtivos;
  if (f.has("cancelados")) { if (r.ativo) return false; } else if (!r.ativo) return false;
  const tipos = ["chegando", "saindo", "interno"].filter(k => f.has(k));
  if (tipos.length && !tipos.includes(_xadTipo(r))) return false;
  const p = f.has("pendente"), c = f.has("concluido");
  if (p && !c && r.concluido) return false;
  if (c && !p && !r.concluido) return false;
  if (f.has("chegou") && !_xadChegou(r)) return false;
  if (f.has("mudanca") && !(r.destaque && !r.concluido)) return false;
  return true;
}

function _xadRenderCards() {
  const cont = $("#xad-cards");
  if (!cont) return;
  _xadRenderResumo();
  const base = _xadBase();
  const ativos = base.filter(r => r.ativo);
  const cont_ = {
    total: ativos.length,
    chegando: ativos.filter(r => _xadTipo(r) === "chegando").length,
    saindo: ativos.filter(r => _xadTipo(r) === "saindo").length,
    interno: ativos.filter(r => r.interno).length,
    pendente: ativos.filter(r => !r.concluido).length,
    chegou: ativos.filter(_xadChegou).length,
    concluido: ativos.filter(r => r.concluido).length,
    mudanca: ativos.filter(r => r.destaque && !r.concluido).length,
    cancelados: base.filter(r => !r.ativo).length,
  };
  cont.innerHTML = "";
  const nCards = _XAD_CARDS.filter(c => c.k !== "cancelados" || cont_.cancelados || _xadCardsAtivos.has("cancelados")).length;
  cont.style.cssText = "display:grid;grid-template-columns:repeat(" + nCards + ",minmax(84px,1fr));gap:8px;overflow-x:auto;padding-bottom:4px";
  for (const c of _XAD_CARDS) {
    if (c.k === "cancelados" && !cont_.cancelados && !_xadCardsAtivos.has("cancelados")) continue;
    const ligado = c.k === "total" ? _xadCardsAtivos.size === 0 : _xadCardsAtivos.has(c.k);
    const card = el("div", {
      class: "card",
      title: c.k === "total" ? "Limpar filtros dos cards" : "Clique para filtrar (pode combinar vários)",
      style: "padding:10px;cursor:pointer;user-select:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-color:" + (ligado ? c.cor : "var(--border)") +
             (ligado ? ";background:color-mix(in srgb," + c.cor + " 14%,transparent);box-shadow:0 0 0 1px " + c.cor : "")
    },
      el("div", { class: "v", style: "color:" + (c.k === "total" ? "inherit" : c.cor) }, String(cont_[c.k])),
      el("div", { class: "l" }, c.rot));
    card.onclick = () => {
      if (c.k === "total") _xadCardsAtivos.clear();
      else if (_xadCardsAtivos.has(c.k)) _xadCardsAtivos.delete(c.k);
      else _xadCardsAtivos.add(c.k);
      _xadRenderCards();
      _xadRenderTabela();
    };
    cont.appendChild(card);
  }
  const limpar = $("#xad-limpar-filtros");
  if (limpar) limpar.classList.toggle("oculto", !_xadCardsAtivos.size && !_xadDestinos.size && !_xadOrigens.size && !_xadTpOrigens.size && !_xadTpDestinos.size);
}

// filtro de unidade destino: lista suspensa com seleção múltipla (selecionadas ficam com fundo mais escuro)
function _xadRenderDestinoFiltro() { _XAD_FILTROS_UNI.forEach(_xadRenderFiltroUni); }

function _xadRenderFiltroUni(F) {
  const box = $("#" + F.id);
  if (!box) return;
  const aberto = box.querySelector("[data-painel]")?.style.display === "block";
  box.innerHTML = "";
  const cont = {};
  for (const r of _xadDados) if (_xadEhLog20(r) && r.ativo) cont[r[F.campo]] = (cont[r[F.campo]] || 0) + 1;
  const nomes = Object.keys(cont).filter(Boolean).sort((a, b) => a.localeCompare(b, "pt-BR"));
  const sel = [...F.set];
  const txt = sel.length === 0 ? "Todas as unidades"
    : sel.length <= 2 ? sel.join(", ") : sel.length + " unidades";

  box.appendChild(el("div", { style: "font-size:.75rem;color:var(--txt-dim);margin-bottom:3px" }, F.rot));
  const btn = el("button", {
    style: "display:flex;justify-content:space-between;align-items:center;gap:10px;width:100%;height:36px;box-sizing:border-box;" +
           "padding:0 12px;border:1px solid var(--border);border-radius:4px;background:var(--input-bg,var(--card));" +
           "color:inherit;font-size:.85rem;cursor:pointer;text-align:left"
  }, el("span", { style: "overflow:hidden;text-overflow:ellipsis;white-space:nowrap" + (sel.length ? ";font-weight:600" : "") }, txt),
     el("span", { style: "color:var(--txt-dim);font-size:.7rem" }, "▾"));
  box.appendChild(btn);

  const painel = el("div", {
    "data-painel": "1",
    style: "position:absolute;z-index:8000;top:100%;left:0;margin-top:2px;min-width:100%;width:max-content;max-width:380px;" +
           "max-height:320px;overflow:auto;border-radius:6px;background:var(--surface,#1e1e2e);" +
           "border:1px solid var(--border,#444);box-shadow:0 8px 24px rgba(0,0,0,.5);display:" + (aberto ? "block" : "none")
  });
  const topo = el("div", { style: "display:flex;gap:6px;align-items:center;padding:6px;border-bottom:1px solid var(--border,#333);position:sticky;top:0;background:var(--surface,#1e1e2e)" });
  const busca = el("input", { type: "search", placeholder: "Buscar…",
    style: "flex:1;min-width:0;padding:3px 8px;border:1px solid var(--border);border-radius:4px;background:var(--input-bg,#111);color:inherit;font-size:.8rem" });
  topo.appendChild(busca);
  if (sel.length) {
    const limpa = el("button", { style: "border:none;background:none;color:var(--txt-dim);cursor:pointer;font-size:.75rem;text-decoration:underline" }, "limpar");
    limpa.onclick = () => { F.set.clear(); _xadRenderFiltroUni(F); _xadRenderCards(); _xadRenderTabela(); };
    topo.appendChild(limpa);
  }
  painel.appendChild(topo);

  const lista = el("div");
  const linhas = nomes.map(n => {
    const marcado = F.set.has(n);
    const lin = el("div", {
      style: "display:flex;justify-content:space-between;gap:16px;padding:6px 12px;font-size:.84rem;cursor:pointer;" +
             (marcado ? "background:rgba(0,0,0,.5);font-weight:600;box-shadow:inset 3px 0 0 #4f9cf9" : "")
    }, el("span", {}, n), el("span", { style: "color:var(--txt-dim);font-size:.75rem" }, String(cont[n])));
    lin.dataset.nome = n.toUpperCase();
    if (!marcado) {
      lin.onmouseenter = () => { lin.style.background = "rgba(255,255,255,.06)"; };
      lin.onmouseleave = () => { lin.style.background = ""; };
    }
    lin.onclick = () => {
      if (F.set.has(n)) F.set.delete(n); else F.set.add(n);
      _xadRenderFiltroUni(F);
      _xadRenderCards();
      _xadRenderTabela();
    };
    lista.appendChild(lin);
    return lin;
  });
  const filtrarLista = () => {
    const q = busca.value.trim().toUpperCase();
    F.busca = busca.value;
    linhas.forEach(l => { l.style.display = !q || l.dataset.nome.includes(q) ? "flex" : "none"; });
  };
  busca.value = F.busca;
  busca.oninput = filtrarLista;
  filtrarLista();
  if (!nomes.length) lista.appendChild(el("div", { style: "color:var(--txt-dim);font-size:.8rem;padding:8px 12px" }, "Sem unidades."));
  painel.appendChild(lista);
  box.appendChild(painel);

  btn.onclick = (e) => { e.stopPropagation(); document.querySelectorAll("[data-painel]").forEach(x => { if (x !== painel) x.style.display = "none"; }); painel.style.display = painel.style.display === "none" ? "block" : "none"; };
  painel.onclick = (e) => e.stopPropagation();
}


document.addEventListener("click", () => {
  const p = document.querySelectorAll("#xad-filtros [data-painel]");
  p.forEach(x => { x.style.display = "none"; });
});

async function _xadToggleConcluido(r) {
  if (window.XAD_RO) return;
  const novoVal = r.concluido ? 0 : 1;
  try {
    await fetch("/api/xadrez/movimentos/" + r.id, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ concluido: novoVal }),
    });
    r.concluido = novoVal;
    _xadRenderCards();
    _xadRenderTabela();
  } catch (e) { toast("Erro: " + e.message, "err"); }
}

const _XAD_ROT = { operacao_origem: "Origem", operacao_destino: "Destino", tp_origem: "TP origem",
  tp_destino: "TP destino", geo_origem: "GEO origem", geo_destino: "GEO destino",
  operador: "Operador", perfil: "Perfil", canal: "Canal", status_ambev: "Status", sentido: "Sentido" };

function _xadDataHora(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s || "");
  return m ? m[3] + "/" + m[2] + " às " + m[4] + ":" + m[5] : (s || "");
}

function _xadTextoMudanca(m) {
  const quando = _xadDataHora(m.em);
  const rota = (m.origem || "—") + " → " + (m.destino || "—");
  if (m.op === "criado")    return "Placa nova entrou em " + quando + " (" + rota + ")";
  if (m.op === "cancelado") return "Saiu da planilha (cancelado) em " + quando;
  if (m.op === "reativado") return "Voltou para a planilha em " + quando;
  const det = Object.entries(m.det || {}).map(([k, v]) =>
    (_XAD_ROT[k] || k) + ": " + (v.antes || "—") + " → " + (v.depois || "—")).join("; ");
  return "Alterado em " + quando + (det ? " — trocou " + det : "");
}

let _xadTip = null;

function _xadTipHide() {
  if (_xadTip) { _xadTip.remove(); _xadTip = null; }
  document.querySelectorAll("[data-xad-tip]").forEach(n => n.remove());
}

function _xadAtivarTooltip(tr, r) {
  const cores = { criado: "#38bdf8", alterado: "#f59e0b", cancelado: "#ef5b6a", reativado: "#a78bfa" };
  _xadTooltip(tr, "Histórico da placa " + (r.placa || ""),
    r.mudancas.map(m => ({ cor: cores[m.op] || "#aaa", texto: _xadTextoMudanca(m) })));
}

function _xadTooltip(tr, titulo, itens) {
  const mover = (e) => {
    if (!_xadTip) return;
    if (!tr.isConnected) { _xadTipHide(); return; }
    const tip = _xadTip;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let x = e.clientX + 14, y = e.clientY + 14;
    if (x + w > window.innerWidth - 8) x = e.clientX - w - 14;
    if (y + h > window.innerHeight - 8) y = e.clientY - h - 14;
    tip.style.left = Math.max(8, x) + "px";
    tip.style.top = Math.max(8, y) + "px";
  };
  tr.addEventListener("mouseenter", (e) => {
    _xadTipHide();
    const tip = el("div", {
      "data-xad-tip": "1",
      style: "position:fixed;z-index:9500;max-width:380px;pointer-events:none;padding:10px 12px;border-radius:8px;" +
             "background:var(--surface,#1e1e2e);border:1px solid var(--border,#444);box-shadow:0 6px 20px rgba(0,0,0,.5);" +
             "font-size:.78rem;line-height:1.4"
    });
    tip.appendChild(el("div", { style: "font-weight:700;margin-bottom:6px" }, titulo));
    for (const it of itens) {
      tip.appendChild(el("div", { style: "margin-top:4px;padding-left:8px;border-left:3px solid " + it.cor }, it.texto));
    }
    document.body.appendChild(tip);
    _xadTip = tip;
    mover(e);
  });
  tr.addEventListener("mousemove", mover);
  tr.addEventListener("mouseleave", _xadTipHide);
}

window.addEventListener("scroll", () => _xadTipHide(), true);

// ---------------------------------------------------------------------------
// Ordenação, seleção em lote, dias parado, alerta "pode concluir", painel da placa
// ---------------------------------------------------------------------------
let _xadSort = { k: "", dir: 1 };
const _xadSel = new Set();
let _xadPainelId = null;

function _xadDiasParado(r) {
  const s = (r.entrada_em || "").replace(" ", "T");
  const t = Date.parse(s);
  if (isNaN(t)) return null;
  return Math.max(0, Math.floor((Date.now() - t) / 86400000));
}

// FT ou telemetria já apontam para o destino, mas a linha ainda está pendente
function _xadChegou(r) {
  if (!r.ativo || r.concluido) return false;
  return _xadMesmoLocal(r.ft, r.operacao_destino) || _xadMesmoLocal(r.telemetria, r.operacao_destino);
}

const _XAD_COLS = [
  { k: "sel" },
  { k: "concl",    rot: "✓",          v: r => r.concluido ? 1 : 0 },
  { k: "sentido",  rot: "Sentido",    v: r => _xadTipo(r) },
  { k: "operador", rot: "Operador",   v: r => r.operador, opt: true },
  { k: "placa",    rot: "Placa",      v: r => r.placa },
  { k: "perfil",   rot: "Perfil",     v: r => parseFloat(r.perfil) || r.perfil, num: true, opt: true },
  { k: "orig",     rot: "Op. Origem", v: r => r.operacao_origem },
  { k: "tporig",   rot: "TP Origem",  v: r => r.tp_origem, opt: true },
  { k: "dest",     rot: "Op. Destino", v: r => r.operacao_destino },
  { k: "tpdest",   rot: "TP Destino", v: r => r.tp_destino, opt: true },
  { k: "ft",       rot: "FT",         v: r => r.ft },
  { k: "ginfo",    rot: "GINFO",      v: r => r.ginfo },
  { k: "telem",    rot: "Telem.",     v: r => r.telemetria },
  { k: "fl",       rot: "Frota Legal", v: r => r.fl_unidade, opt: true, off: true },
  { k: "antt",     rot: "ANTT",       v: r => r.antt, opt: true, off: true },
  { k: "frete",    rot: "Frete",      v: r => r.frete_data, opt: true },
  { k: "dias",     rot: "Dias",       v: r => _xadDiasParado(r), num: true, opt: true },
  { k: "obs",      rot: "Obs",        v: r => r.observacao, opt: true },
];

// colunas opcionais (FT, GINFO e Telemetria são obrigatórias)
let _xadColsOff = (() => {
  try { const s = JSON.parse(localStorage.getItem("xadColsOff")); if (Array.isArray(s)) return new Set(s); } catch (e) {}
  return new Set(_XAD_COLS.filter(c => c.off).map(c => c.k));
})();
function _xadColsVisiveis() { return _XAD_COLS.filter(c => !c.opt || !_xadColsOff.has(c.k)); }

function _xadMenuColunas() {
  const box = $("#xad-colunas");
  if (!box) return;
  const aberto = box.querySelector("[data-painel]")?.style.display === "block";
  box.innerHTML = "";
  const opc = _XAD_COLS.filter(c => c.opt);
  const nVis = opc.filter(c => !_xadColsOff.has(c.k)).length;
  box.appendChild(el("div", { style: "font-size:.75rem;color:var(--txt-dim);margin-bottom:3px" }, "Colunas"));
  const btn = el("button", {
    style: "display:flex;justify-content:space-between;align-items:center;gap:10px;width:100%;height:36px;box-sizing:border-box;" +
           "padding:0 12px;border:1px solid var(--border);border-radius:4px;background:var(--input-bg,var(--card));" +
           "color:inherit;font-size:.85rem;cursor:pointer;text-align:left"
  }, el("span", { style: "overflow:hidden;text-overflow:ellipsis;white-space:nowrap" }, nVis === opc.length ? "Todas" : nVis + " de " + opc.length + " opcionais"),
     el("span", { style: "color:var(--txt-dim);font-size:.7rem" }, "▾"));
  const painel = el("div", {
    "data-painel": "1",
    style: "position:absolute;z-index:8000;top:100%;right:0;margin-top:2px;min-width:100%;width:max-content;max-width:300px;" +
           "max-height:340px;overflow:auto;border-radius:6px;background:var(--surface,#1e1e2e);" +
           "border:1px solid var(--border,#444);box-shadow:0 8px 24px rgba(0,0,0,.5);display:" + (aberto ? "block" : "none")
  });
  painel.appendChild(el("div", { style: "padding:7px 12px;font-size:.72rem;color:var(--txt-dim);border-bottom:1px solid var(--border,#333)" },
    "FT, GINFO e Telemetria são sempre exibidas"));
  for (const c of opc) {
    const marcado = !_xadColsOff.has(c.k);
    const lin = el("div", {
      style: "padding:6px 12px;font-size:.84rem;cursor:pointer;" +
             (marcado ? "background:rgba(0,0,0,.5);font-weight:600;box-shadow:inset 3px 0 0 #4f9cf9" : "color:var(--txt-dim)")
    }, c.rot);
    if (!marcado) {
      lin.onmouseenter = () => { lin.style.background = "rgba(255,255,255,.06)"; };
      lin.onmouseleave = () => { lin.style.background = ""; };
    }
    lin.onclick = () => {
      if (marcado) _xadColsOff.add(c.k); else _xadColsOff.delete(c.k);
      localStorage.setItem("xadColsOff", JSON.stringify([..._xadColsOff]));
      _xadRenderTabela();
    };
    painel.appendChild(lin);
  }
  box.appendChild(btn); box.appendChild(painel);
  btn.onclick = (e) => { e.stopPropagation(); const a = painel.style.display === "none"; document.querySelectorAll("[data-painel]").forEach(x => x.style.display = "none"); painel.style.display = a ? "block" : "none"; };
  painel.onclick = (e) => e.stopPropagation();
}

function _xadLinhas() {
  const baseIds = new Set(_xadBase().map(r => r.id));
  const rows = _xadDados.filter(r => baseIds.has(r.id) && _xadPassaCards(r));
  const col = _XAD_COLS.find(c => c.k === _xadSort.k);
  if (col && col.v) {
    const vazio = (x) => x === null || x === undefined || x === "" || (typeof x === "number" && isNaN(x));
    rows.sort((a, b) => {
      const x = col.v(a), y = col.v(b);
      if (vazio(x) && vazio(y)) return 0;
      if (vazio(x)) return 1;            // vazios sempre no fim
      if (vazio(y)) return -1;
      const c = (typeof x === "number" && typeof y === "number") ? x - y
        : String(x).localeCompare(String(y), "pt-BR", { numeric: true });
      return c * _xadSort.dir;
    });
  }
  return rows;
}

function _xadAtualizarBulk(rows) {
  const bar = $("#xad-bulk");
  if (!bar) return;
  const visiveis = new Set(rows.map(r => r.id));
  for (const id of [..._xadSel]) if (!visiveis.has(id)) _xadSel.delete(id);
  bar.innerHTML = "";
  if (!_xadSel.size) { bar.style.display = "none"; return; }
  bar.style.display = "flex";
  const btn = (txt, fn, cls) => { const b = el("button", { class: "btn" + (cls ? " " + cls : ""), style: "font-size:.8rem;height:30px;padding:0 12px" }, txt); b.onclick = fn; return b; };
  bar.appendChild(el("strong", { style: "font-size:.85rem" }, _xadSel.size + " selecionada(s)"));
  bar.appendChild(btn("✓ Concluir", () => _xadBulkConcluido(1), "primary"));
  bar.appendChild(btn("○ Reabrir", () => _xadBulkConcluido(0)));
  bar.appendChild(btn("✎ Observação", _xadBulkObs));
  bar.appendChild(btn("Limpar seleção", () => { _xadSel.clear(); _xadRenderTabela(); }));
}

async function _xadBulkConcluido(val) {
  const ids = [..._xadSel];
  try {
    await Promise.all(ids.map(id => fetch("/api/xadrez/movimentos/" + id, {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ concluido: val })
    })));
    _xadDados.forEach(r => { if (_xadSel.has(r.id)) r.concluido = val; });
    _xadSel.clear();
    _xadRenderCards(); _xadRenderTabela(); _xadPainelAtualizar();
    toast(ids.length + " placa(s) " + (val ? "concluída(s)" : "reaberta(s)") + ".", "ok");
  } catch (e) { toast("Erro: " + e.message, "err"); }
}

async function _xadBulkObs() {
  const ids = [..._xadSel];
  const vals = await _xadDialog("Observação para " + ids.length + " placa(s)", [
    { key: "obs", label: "Nova observação (entra no histórico de cada placa)", type: "textarea", def: "", placeholder: "Ex.: aguardando o frete..." }
  ], "Salvar");
  if (vals === null) return;
  const texto = (vals.obs || "").trim();
  if (!texto) return;
  try {
    await Promise.all(ids.map(id => fetch("/api/xadrez/movimentos/" + id, {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ observacao: texto })
    })));
    _xadSel.clear();
    await xadrezCarregarMovimentos();
    toast("Observação salva em " + ids.length + " placa(s).", "ok");
  } catch (e) { toast("Erro: " + e.message, "err"); }
}

async function _xadExportar(somenteFiltro) {
  if (!_xadEvento) return;
  try {
    const opts = somenteFiltro ? {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: _xadLinhas().map(r => r.id) })
    } : {};
    const resp = await fetch("/api/xadrez/exportar/" + _xadEvento.id, opts);
    if (!resp.ok) throw new Error("HTTP " + resp.status);
    const nome = /filename=([^;]+)/.exec(resp.headers.get("content-disposition") || "")?.[1] || "xadrez.xlsx";
    const url = URL.createObjectURL(await resp.blob());
    const a = el("a", { href: url, download: nome });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } catch (e) { toast("Erro ao exportar: " + e.message, "err"); }
}

function _xadRenderResumo() {
  const box = $("#xad-resumo");
  if (!box) return;
  const ativos = _xadDados.filter(r => r.ativo && _xadEhLog20(r));
  const concl = ativos.filter(r => r.concluido).length;
  const pct = ativos.length ? Math.round(concl * 100 / ativos.length) : 0;
  const pode = ativos.filter(_xadChegou).length;
  let ult = "";
  for (const r of _xadDados) {
    for (const t of [r.importado_em, (r.mudancas || [])[0]?.em]) if (t && t > ult) ult = t;
  }
  const dt = ult ? _xadDataHora(ult.replace("T", " ")).replace(" às ", " ") : "—";
  const dataLonga = ult ? ult.slice(0, 10).split("-").reverse().join("/") + " " + ult.slice(11, 16) : "—";
  box.innerHTML = "";
  box.style.display = "flex";
  box.appendChild(el("div", { style: "font-size:.9rem;white-space:nowrap" },
    el("strong", {}, ativos.length + " placas"), " · ", el("strong", { style: "color:#38c172" }, concl + " concluídas (" + pct + "%)"),
    pode ? [" · ", el("span", { style: "color:#22d3ee;font-weight:600" }, pode + " podem ser concluídas")] : ""));
  box.appendChild(el("div", { style: "flex:1;min-width:120px;height:8px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden" },
    el("div", { style: "height:100%;width:" + pct + "%;background:#38c172;border-radius:99px;transition:width .3s" })));
  box.appendChild(el("div", { style: "font-size:.78rem;color:var(--txt-dim);white-space:nowrap" }, "Última importação: " + dataLonga));
  if (window.XAD_RO) {
    const t = window.XAD_SNAPSHOT_EM || "";
    box.appendChild(el("div", { style: "width:100%;font-size:.76rem;color:#f59e0b" },
      "Somente consulta" + (t ? " — dados de " + t.slice(8, 10) + "/" + t.slice(5, 7) + "/" + t.slice(0, 4) + " " + t.slice(11, 16) : "") + ". Alterações são feitas no sistema local."));
  }
}

// ----- painel lateral da placa -----
function _xadPainelFechar() {
  _xadPainelId = null;
  document.querySelectorAll("[data-xad-painel]").forEach(n => n.remove());
}

function _xadPainelAtualizar() {
  if (_xadPainelId !== null) _xadAbrirPainel(_xadPainelId);
}

function _xadAbrirPainel(id) {
  const r = _xadDados.find(x => x.id === id);
  document.querySelectorAll("[data-xad-painel]").forEach(n => n.remove());
  if (!r) { _xadPainelId = null; return; }
  _xadPainelId = id;
  _xadTipHide();
  const fundo = el("div", { "data-xad-painel": "1", style: "position:fixed;inset:0;z-index:9100;background:rgba(0,0,0,.35)" });
  fundo.onclick = _xadPainelFechar;
  const p = el("aside", {
    "data-xad-painel": "1",
    style: "position:fixed;top:0;right:0;bottom:0;width:min(440px,100vw);z-index:9200;overflow-y:auto;padding:18px 20px;" +
           "background:var(--surface,#1e1e2e);border-left:1px solid var(--border,#444);box-shadow:-10px 0 30px rgba(0,0,0,.5)"
  });
  const sec = (t) => el("div", { style: "margin:18px 0 6px;font-size:.72rem;letter-spacing:.06em;text-transform:uppercase;color:var(--txt-dim);font-weight:700" }, t);
  const fechar = el("button", { class: "btn", style: "margin-left:auto;padding:2px 10px" }, "✕");
  fechar.onclick = _xadPainelFechar;
  const tipo = _xadTipo(r);
  const sentTxt = r.interno ? "Xadrez interno" : (_XAD_SENTIDO_LABEL[r.sentido] || r.sentido);
  const sentCor = r.interno ? "#a78bfa" : (_XAD_SENTIDO_COR[r.sentido] || "#aaa");
  p.appendChild(el("div", { style: "display:flex;align-items:center;gap:10px" },
    el("h3", { class: "mono", style: "margin:0;font-size:1.3rem" }, r.placa || "—"),
    el("span", { style: "padding:2px 8px;border-radius:4px;font-size:.72rem;font-weight:700;background:color-mix(in srgb," + sentCor + " 18%,transparent);color:" + sentCor }, sentTxt),
    !r.ativo ? el("span", { style: "padding:2px 8px;border-radius:4px;font-size:.72rem;font-weight:700;background:rgba(239,91,106,.18);color:#ef5b6a" }, "CANCELADO") : null,
    fechar));
  p.appendChild(el("div", { style: "margin-top:8px;font-size:.88rem" },
    (r.operacao_origem || "—") + " → ", el("strong", {}, r.operacao_destino || "—")));
  p.appendChild(el("div", { style: "font-size:.78rem;color:var(--txt-dim);margin-top:2px" },
    [r.operador, r.perfil ? "perfil " + r.perfil : "", (r.tp_origem || "—") + " → " + (r.tp_destino || "—")].filter(Boolean).join(" · ")));
  const dias = _xadDiasParado(r);
  p.appendChild(el("div", { style: "font-size:.78rem;color:var(--txt-dim);margin-top:2px" },
    "No Xadrez desde " + _xadDataHora((r.entrada_em || "").replace("T", " ")) + (dias !== null ? " (" + dias + " dia(s))" : "")));

  // ação principal
  const acoes = el("div", { style: "display:flex;gap:8px;margin-top:12px;flex-wrap:wrap" });
  const bConc = el("button", { class: "btn " + (r.concluido ? "" : "primary"), style: "height:32px;padding:0 14px" },
    r.concluido ? "○ Reabrir" : "✓ Marcar como concluído");
  bConc.onclick = async () => { await _xadToggleConcluido(r); _xadPainelAtualizar(); };
  acoes.appendChild(bConc);
  if (!window.XAD_RO) p.appendChild(acoes);
  if (_xadChegou(r)) {
    p.appendChild(el("div", { style: "margin-top:10px;padding:8px 10px;border-radius:6px;font-size:.8rem;background:rgba(34,211,238,.12);border:1px solid #22d3ee;color:#22d3ee" },
      "⚑ " + (_xadMesmoLocal(r.ft, r.operacao_destino) ? "O FT" : "A telemetria") + " já aponta para o destino — pode ser concluída."));
  }

  // onde a placa está
  p.appendChild(sec("Onde a placa está agora"));
  const pos = [["FT", r.ft], ["GINFO", r.ginfo], ["Telemetria", r.telemetria],
               ["Frota Legal", r.fl_unidade ? r.fl_unidade + (r.fl_situacao && r.fl_situacao.toLowerCase() !== "ativo" ? " (" + r.fl_situacao + ")" : "") : ""]];
  for (const [rot, val] of pos) {
    p.appendChild(el("div", { style: "display:flex;justify-content:space-between;align-items:center;padding:4px 0;border-bottom:1px solid rgba(255,255,255,.05);font-size:.84rem" },
      el("span", { style: "color:var(--txt-dim)" }, rot), _xadBadge(val, "x", r.operacao_destino)));
  }

  p.appendChild(sec("Frete"));
  p.appendChild(el("div", { style: "font-size:.84rem" }, _xadFreteCell(r)));
  if (r.frete_info) {
    const f = r.frete_info;
    const l = [f.cte ? "CT-e " + f.cte : "", f.tipo, (f.origem || f.destino) ? (f.origem || "—") + " → " + (f.destino || "—") : "", f.fornecedor, f.valor ? "R$ " + f.valor : ""].filter(Boolean);
    if (l.length) p.appendChild(el("div", { style: "font-size:.76rem;color:var(--txt-dim);margin-top:4px" }, l.join(" · ")));
  }

  // observações
  p.appendChild(sec("Observações"));
  const area = el("textarea", { rows: "2", placeholder: "Nova observação…",
    style: "width:100%;box-sizing:border-box;padding:8px;border:1px solid var(--border);border-radius:6px;background:var(--input-bg,var(--card));color:inherit;font-size:.82rem;resize:vertical" });
  const salvar = el("button", { class: "btn primary", style: "margin-top:6px;height:30px;padding:0 12px;font-size:.8rem" }, "Salvar observação");
  salvar.onclick = async () => {
    const t = area.value.trim();
    if (!t) return;
    await fetch("/api/xadrez/movimentos/" + r.id, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ observacao: t }) });
    await xadrezCarregarMovimentos();
  };
  if (!window.XAD_RO) { p.appendChild(area); p.appendChild(salvar); }
  const oh = r.obs_hist || [];
  if (!oh.length) p.appendChild(el("div", { style: "font-size:.8rem;color:var(--txt-dim);margin-top:8px" }, "Nenhuma observação."));
  for (const o of oh) {
    const caixa = el("div", { style: "margin-top:8px;padding-left:8px;border-left:3px solid #4f9cf9;font-size:.8rem" });
    const mostrar = () => {
      caixa.innerHTML = "";
      const topo = el("div", { style: "color:var(--txt-dim);font-size:.72rem;display:flex;gap:8px;align-items:center" },
        _xadDataHora(o.em), o.editada ? el("span", { style: "font-style:italic" }, "(corrigida)") : null);
      if (!window.XAD_RO && o.id) {
        const ed = el("button", { title: "Corrigir este texto", style: "border:none;background:none;color:#4f9cf9;cursor:pointer;font-size:.72rem;padding:0;margin-left:auto" }, "✎ corrigir");
        ed.onclick = editar;
        topo.appendChild(ed);
      }
      caixa.appendChild(topo);
      caixa.appendChild(el("div", {}, o.texto));
    };
    const editar = () => {
      caixa.innerHTML = "";
      const ta = el("textarea", { rows: "3", style: "width:100%;box-sizing:border-box;padding:6px;border:1px solid var(--border);border-radius:6px;background:var(--input-bg,var(--card));color:inherit;font-size:.8rem;resize:vertical" });
      ta.value = o.texto;
      const ok = el("button", { class: "btn primary", style: "height:28px;padding:0 12px;font-size:.78rem" }, "Salvar correção");
      const cancelar = el("button", { class: "btn", style: "height:28px;padding:0 12px;font-size:.78rem" }, "Cancelar");
      cancelar.onclick = mostrar;
      ok.onclick = async () => {
        const t = ta.value.trim();
        if (!t) { toast("A observação não pode ficar vazia.", "err"); return; }
        if (t === o.texto) { mostrar(); return; }
        const resp = await fetch("/api/xadrez/obs/" + o.id, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto: t }) });
        if (!resp.ok) { toast("Erro ao corrigir a observação.", "err"); return; }
        toast("Observação corrigida.", "ok");
        await xadrezCarregarMovimentos();
      };
      caixa.appendChild(el("div", { style: "color:var(--txt-dim);font-size:.72rem;margin-bottom:4px" }, _xadDataHora(o.em) + " — a data original é mantida"));
      caixa.appendChild(ta);
      caixa.appendChild(el("div", { style: "display:flex;gap:6px;margin-top:6px" }, ok, cancelar));
      ta.focus();
    };
    mostrar();
    p.appendChild(caixa);
  }

  // mudanças
  p.appendChild(sec("Histórico de mudanças"));
  const cores = { criado: "#38bdf8", alterado: "#f59e0b", cancelado: "#ef5b6a", reativado: "#a78bfa" };
  const ms = r.mudancas || [];
  if (!ms.length) p.appendChild(el("div", { style: "font-size:.8rem;color:var(--txt-dim)" }, "Sem mudanças desde a carga inicial."));
  for (const m of ms) {
    p.appendChild(el("div", { style: "margin-top:6px;padding-left:8px;border-left:3px solid " + (cores[m.op] || "#aaa") + ";font-size:.8rem" }, _xadTextoMudanca(m)));
  }
  document.body.appendChild(fundo);
  document.body.appendChild(p);
}

document.addEventListener("keydown", (e) => { if (e.key === "Escape") _xadPainelFechar(); });

function _xadRenderTabela() {
  _xadTipHide();
  const tbl = $("#xad-tabela");
  const infoEl = $("#xad-info");
  if (!tbl) return;
  const rows = _xadLinhas();
  if (infoEl) infoEl.textContent = rows.length.toLocaleString("pt-BR") + " placa(s) exibida(s)";
  tbl.innerHTML = "";

  const thead = el("thead");
  const trh = el("tr");
  const cols = _xadColsVisiveis();
  for (const c of cols) {
    if (c.k === "sel") {
      const all = el("input", { type: "checkbox", title: "Selecionar todas as linhas exibidas" });
      all.checked = rows.length > 0 && rows.every(r => _xadSel.has(r.id));
      all.onchange = () => { rows.forEach(r => all.checked ? _xadSel.add(r.id) : _xadSel.delete(r.id)); _xadRenderTabela(); };
      trh.appendChild(el("th", { style: "width:28px;text-align:center" }, all));
      continue;
    }
    const ativa = _xadSort.k === c.k;
    const th = el("th", { title: "Clique para ordenar", style: "cursor:pointer;user-select:none" },
      c.rot, ativa ? el("span", { style: "margin-left:4px;color:var(--accent)" }, _xadSort.dir === 1 ? "▲" : "▼") : null);
    th.onclick = () => {
      if (_xadSort.k === c.k) { if (_xadSort.dir === 1) _xadSort.dir = -1; else _xadSort = { k: "", dir: 1 }; }
      else _xadSort = { k: c.k, dir: 1 };
      _xadRenderTabela();
    };
    trh.appendChild(th);
  }
  thead.appendChild(trh);
  tbl.appendChild(thead);

  const tbody = el("tbody");
  for (const r of rows) {
    const cor = _XAD_SENTIDO_COR[r.sentido] || "#aaa";
    const sentidoBadge = el("span", {
      style: "display:inline-block;padding:2px 7px;border-radius:4px;font-size:.72rem;font-weight:700;" +
             "background:color-mix(in srgb," + cor + " 18%,transparent);color:" + cor
    }, _XAD_SENTIDO_LABEL[r.sentido] || r.sentido);
    const internoTag = r.interno ? el("span", {
      title: "Movimentacao entre operacoes LOG20",
      style: "display:inline-block;padding:2px 7px;border-radius:4px;font-size:.72rem;" +
             "font-weight:700;background:rgba(139,92,246,.18);color:#a78bfa;white-space:nowrap"
    }, "Xadrez interno") : null;

    const conclBtn = el("button", {
      title: r.concluido ? "Concluido — clique para desmarcar" : "Marcar como concluido",
      style: "border:none;background:none;cursor:pointer;font-size:1rem;padding:0 2px;line-height:1;color:" +
             (r.concluido ? "#38c172" : "var(--txt-dim)")
    }, r.concluido ? "✓" : "○");
    conclBtn.onclick = () => _xadToggleConcluido(r);
    const chegou = _xadChegou(r);
    const flag = chegou ? el("span", {
      title: "O FT/telemetria já aponta para o destino — pode ser concluída",
      style: "color:#22d3ee;font-size:.85rem;margin-left:2px;cursor:help"
    }, "⚑") : null;

    const selCb = el("input", { type: "checkbox" });
    selCb.checked = _xadSel.has(r.id);
    selCb.onchange = () => { if (selCb.checked) _xadSel.add(r.id); else _xadSel.delete(r.id); _xadAtualizarBulk(rows); tr.style.outline = selCb.checked ? "1px solid rgba(79,156,249,.5)" : ""; };

    const obsHist = r.obs_hist || [];
    const obsEl = el("span", {
      title: obsHist.length ? "" : "Clique para adicionar observacao",
      style: "cursor:pointer;font-size:.78rem;" + (r.observacao ? "" : "color:var(--txt-dim)")
    }, r.observacao ? [r.observacao, obsHist.length ? el("span", { style: "color:var(--txt-dim);font-size:.7rem;margin-left:6px;white-space:nowrap" },
        _xadDataHora(obsHist[0].em).split(" às")[0] + (obsHist.length > 1 ? " · +" + (obsHist.length - 1) : "")) : ""] : "✎");
    obsEl.onclick = () => _xadEditarObs(r);
    if (obsHist.length) {
      _xadTooltip(obsEl, "Observações da placa " + (r.placa || ""),
        obsHist.map(o => ({ cor: "#4f9cf9", texto: _xadDataHora(o.em) + " — " + o.texto + (o.editada ? " (corrigida)" : "") })));
    }

    const freteToggle = el("button", {
      title: r.frete_interno ? "Frete interno (clique para desmarcar)" : "Marcar como frete interno",
      style: "border:none;background:none;cursor:pointer;font-size:.8rem;padding:0 2px;color:" +
             (r.frete_interno ? "#10b981" : "var(--txt-dim)")
    }, r.frete_interno ? "[FI]" : "□");
    freteToggle.onclick = () => _xadToggleFreteInterno(r);

    const destacar = r.ativo && !r.concluido && r.destaque;
    const corDest = r.destaque === "criado" ? "#38bdf8" : "#f59e0b";
    const rowStyle = !r.ativo
      ? "opacity:.4;text-decoration:line-through"
      : r.concluido
        ? "opacity:.65;background:color-mix(in srgb,#38c172 6%,transparent)"
        : "";
    const placaEl = el("span", {
      title: "Clique para abrir o cartão da placa",
      style: "display:inline-block;padding:0 8px;border-radius:999px;cursor:pointer;" +
             (destacar ? "border:1.5px solid " + corDest + ";background:color-mix(in srgb," + corDest + " 10%,transparent)"
                       : "border:1.5px solid transparent")
    }, r.placa || "—");
    placaEl.onclick = () => _xadAbrirPainel(r.id);

    const dias = _xadDiasParado(r);
    const diasCor = r.concluido || !r.ativo ? "var(--txt-dim)" : dias >= 7 ? "#ef5b6a" : dias >= 3 ? "#f59e0b" : "inherit";
    const diasEl = el("span", {
      title: "No Xadrez desde " + _xadDataHora((r.entrada_em || "").replace("T", " ")),
      style: "font-size:.78rem;font-weight:" + (dias >= 3 && !r.concluido ? "700" : "400") + ";color:" + diasCor
    }, dias === null ? "—" : dias + "d");

    const anttCor = { "ATIVO": "#38c172", "SUSPENSO": "#ef5b6a", "NÃO CONSTA": "#f59e0b" };
    const anttEl = r.antt ? el("span", {
      style: "display:inline-block;padding:1px 6px;border-radius:4px;font-size:.72rem;font-weight:600;" +
             "background:color-mix(in srgb," + (anttCor[r.antt] || "#aaa") + " 18%,transparent);color:" + (anttCor[r.antt] || "#aaa")
    }, r.antt.charAt(0) + r.antt.slice(1).toLowerCase()) : el("span", { style: "color:var(--txt-dim);font-size:.75rem" }, "—");
    const cel = {
      sel:      el("td", { style: "text-align:center" }, selCb),
      concl:    el("td", { style: "text-align:center;white-space:nowrap" }, conclBtn, flag),
      sentido:  el("td", { style: "white-space:nowrap" }, r.interno ? null : sentidoBadge, internoTag),
      operador: el("td", { style: "font-size:.78rem" }, r.operador || "—"),
      placa:    el("td", { class: "mono", style: "font-weight:600;white-space:nowrap" }, placaEl),
      perfil:   el("td", { style: "font-size:.78rem" }, r.perfil || "—"),
      orig:     el("td", { style: "font-size:.78rem" }, r.operacao_origem || "—"),
      tporig:   el("td", { style: "font-size:.78rem;color:var(--txt-dim)" }, r.tp_origem || "—"),
      dest:     el("td", { style: "font-size:.78rem" }, r.operacao_destino || "—"),
      tpdest:   el("td", { style: "font-size:.78rem;color:var(--txt-dim)" }, r.tp_destino || "—"),
      ft:       el("td", {}, _xadBadge(r.ft, "ft", r.operacao_destino)),
      ginfo:    el("td", {}, _xadBadge(r.ginfo, "ginfo", r.operacao_destino)),
      telem:    el("td", {}, _xadBadge(r.telemetria, "telem", r.operacao_destino)),
      fl:       el("td", {}, r.fl_unidade ? _xadBadge(
                  r.fl_unidade + (r.fl_situacao && r.fl_situacao.toLowerCase() !== "ativo" ? " !" : ""), "fl", r.operacao_destino
                ) : el("span", { style: "color:var(--txt-dim);font-size:.75rem" }, "—")),
      antt:     el("td", {}, anttEl),
      frete:    el("td", {}, _xadFreteCell(r), freteToggle),
      dias:     el("td", { style: "text-align:center" }, diasEl),
      obs:      el("td", {}, obsEl),
    };
    const tr = el("tr", { style: rowStyle }, ...cols.map(c => cel[c.k]));
    if (_xadSel.has(r.id)) tr.style.outline = "1px solid rgba(79,156,249,.5)";
    tbody.appendChild(tr);
  }
  if (!rows.length) {
    const tr = el("tr");
    tr.appendChild(el("td", { colspan: String(cols.length), style: "text-align:center;color:var(--txt-dim);padding:20px" }, "Nenhum movimento encontrado."));
    tbody.appendChild(tr);
  }
  tbl.appendChild(tbody);
  _xadMenuColunas();
  _xadAtualizarBulk(rows);
}

async function _xadEditarObs(r) {
  if (window.XAD_RO) return;
  const vals = await _xadDialog("Observacao - " + r.placa, [
    { key: "obs", label: "Nova observação (as anteriores ficam no histórico" +
        ((r.obs_hist || []).length ? "; última: " + r.observacao : "") + ")",
      type: "textarea", def: "", placeholder: "Ex.: destravou, aguardando o frete..." }
  ], "Salvar");
  if (vals === null) return;
  const texto = (vals.obs || "").trim();
  if (!texto) return;
  try {
    await fetch("/api/xadrez/movimentos/" + r.id, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ observacao: texto }),
    });
    await xadrezCarregarMovimentos();
    toast("Observacao salva.", "ok");
  } catch (e) { toast("Erro: " + e.message, "err"); }
}

async function _xadToggleFreteInterno(r) {
  if (window.XAD_RO) return;
  const novoVal = r.frete_interno ? 0 : 1;
  let obsVal = r.frete_interno_obs || "";
  if (novoVal === 1) {
    const vals = await _xadDialog("Frete interno - " + r.placa, [
      { key: "obs", label: "Descricao (ex: NF 1234, motorista)", def: obsVal, placeholder: "NF, motorista, etc..." }
    ], "Marcar");
    if (vals === null) return;
    obsVal = vals.obs;
  }
  try {
    await fetch("/api/xadrez/movimentos/" + r.id, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ frete_interno: novoVal, frete_interno_obs: obsVal }),
    });
    r.frete_interno = novoVal;
    r.frete_interno_obs = obsVal;
    _xadRenderTabela();
    toast(novoVal ? "Frete interno marcado." : "Frete interno desmarcado.", "ok");
  } catch (e) { toast("Erro: " + e.message, "err"); }
}

// Tela de revisão: o usuário confirma/ajusta qual campo cada coluna da planilha representa.
function _xadRevisarColunas(prev) {
  return new Promise(function(resolve) {
    const overlay = el("div", {
      style: "position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9000;display:flex;align-items:center;justify-content:center"
    });
    const box = el("div", {
      style: "background:var(--surface,#1e1e2e);border:1px solid var(--border,#333);border-radius:10px;padding:22px;" +
             "width:94%;max-width:860px;max-height:88vh;overflow:auto"
    });
    box.appendChild(el("h3", { style: "margin:0 0 6px;font-size:1rem" }, "Revisar colunas da planilha"));
    const falt = (prev.faltando || []).length
      ? " Faltam campos obrigatórios: " + prev.faltando.join(", ") + "."
      : "";
    box.appendChild(el("p", { class: "hint", style: "margin:0 0 12px" },
      "Confira o que cada coluna representa. Linhas marcadas como sugestão foram deduzidas pelo conteúdo " +
      "(ex.: coluna \"GEO/REG destino\" com valores LOG20 é o TP destino). O ajuste fica memorizado para as próximas importações." + falt));

    const selStyle = "padding:4px 6px;border-radius:5px;border:1px solid var(--border);background:var(--input-bg,#111);color:inherit;font-size:.82rem;width:100%";
    const tbl = el("table", { style: "width:100%;font-size:.82rem;border-collapse:collapse" });
    tbl.appendChild(el("thead", {}, el("tr", {},
      el("th", { style: "text-align:left;padding:4px 8px" }, "Cabeçalho na planilha"),
      el("th", { style: "text-align:left;padding:4px 8px" }, "Exemplos de valores"),
      el("th", { style: "text-align:left;padding:4px 8px;min-width:200px" }, "Esta coluna é…"))));
    const tb = el("tbody");
    const selects = [];
    for (const c of prev.colunas) {
      const sel = el("select", { style: selStyle });
      sel.appendChild(el("option", { value: "" }, "— ignorar —"));
      for (const [campo, rot] of prev.campos) sel.appendChild(el("option", { value: campo }, rot));
      sel.value = c.sugestao || c.campo || "";
      selects.push([c.idx, sel]);
      tb.appendChild(el("tr", { style: "border-top:1px solid var(--border)" },
        el("td", { style: "padding:5px 8px;font-weight:600;white-space:nowrap" }, c.cabecalho || "(sem título)"),
        el("td", { style: "padding:5px 8px;color:var(--txt-dim)" }, c.amostra.join(" · ") || "—"),
        el("td", { style: "padding:5px 8px" }, sel,
          c.sugestao ? el("div", { style: "color:#f59e0b;font-size:.72rem;margin-top:2px" }, "sugestão pelo conteúdo") : null)));
    }
    tbl.appendChild(tb);
    box.appendChild(tbl);

    const aviso = el("div", { style: "color:#ef5b6a;font-size:.8rem;margin-top:8px;min-height:1em" });
    box.appendChild(aviso);
    const btns = el("div", { style: "display:flex;justify-content:flex-end;gap:8px;margin-top:10px" });
    const btnCancel = el("button", { class: "btn", style: "font-size:.85rem" }, "Cancelar");
    const btnOk = el("button", { class: "btn primary", style: "font-size:.85rem" }, "Importar com estas colunas");
    btnCancel.onclick = () => { document.body.removeChild(overlay); resolve(null); };
    btnOk.onclick = () => {
      const mapa = {}, usados = {};
      for (const [idx, sel] of selects) {
        mapa[idx] = sel.value;
        if (sel.value) usados[sel.value] = (usados[sel.value] || 0) + 1;
      }
      const dup = Object.keys(usados).find(k => usados[k] > 1);
      if (dup) {
        const rot = prev.campos.find(x => x[0] === dup);
        aviso.textContent = "O campo \"" + (rot ? rot[1] : dup) + "\" foi escolhido em mais de uma coluna.";
        return;
      }
      const falta = ["placa", "operacao_origem", "operacao_destino"].filter(k => !usados[k]);
      if (falta.length) { aviso.textContent = "Escolha uma coluna para: " + falta.join(", ") + "."; return; }
      document.body.removeChild(overlay);
      resolve(mapa);
    };
    btns.appendChild(btnCancel);
    btns.appendChild(btnOk);
    box.appendChild(btns);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    overlay.addEventListener("keydown", (e) => { if (e.key === "Escape") btnCancel.click(); });
  });
}

// fonte: { texto } ou { arquivo: File }
async function _xadImportar(fonte) {
  if (!_xadEvento) return false;
  const statusEl = $("#xad-import-status");
  if (statusEl) statusEl.innerHTML = '<span class="spinner"></span> Processando...';
  const enviar = (url, mapa) => {
    if (fonte.arquivo) {
      const fd = new FormData();
      fd.append("arquivo", fonte.arquivo);
      if (mapa) fd.append("mapa", JSON.stringify(mapa));
      return fetch(url, { method: "POST", body: fd }).then(r => r.json());
    }
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texto: fonte.texto, mapa: mapa || undefined }),
    }).then(r => r.json());
  };
  try {
    const prev = await enviar("/api/xadrez/preview");
    if (prev.erro) {
      if (statusEl) statusEl.innerHTML = '<span class="erro">Erro: ' + prev.erro + '</span>';
      return false;
    }
    let mapa = null;
    if (prev.revisar || $("#xad-revisar-cols")?.checked) {
      mapa = await _xadRevisarColunas(prev);
      if (!mapa) { if (statusEl) statusEl.textContent = "Importação cancelada."; return false; }
    }
    const d = await enviar("/api/xadrez/importar/" + _xadEvento.id, mapa);
    if (d.erro) {
      if (statusEl) statusEl.innerHTML = '<span class="erro">Erro: ' + d.erro + '</span>';
      return false;
    }
    _xadMostrarResultadoImport(d, statusEl);
    await xadrezCarregarMovimentos();
    xadrezCarregarEventos();
    return true;
  } catch (e) {
    if (statusEl) statusEl.innerHTML = '<span class="erro">Erro: ' + e.message + '</span>';
    return false;
  }
}

async function xadrezProcessarPaste() {
  if (!_xadEvento) return;
  const txt = ($("#xad-paste-input")?.value || "").trim();
  if (!txt) { toast("Cole os dados primeiro.", "err"); return; }
  if (await _xadImportar({ texto: txt }) && $("#xad-paste-input")) $("#xad-paste-input").value = "";
}

async function xadrezImportarArquivo() {
  if (!_xadEvento) return;
  const inp = $("#xad-arquivo-input");
  if (!inp?.files.length) { toast("Selecione um arquivo.", "err"); return; }
  if (await _xadImportar({ arquivo: inp.files[0] })) {
    inp.value = "";
    const nomeEl = $("#xad-arquivo-nome");
    if (nomeEl) nomeEl.textContent = "Selecionar planilha";
  }
}

function _xadMostrarResultadoImport(d, statusEl) {
  const partes = [
    d.criados    ? '<span style="color:#38c172">+' + d.criados    + ' criados</span>'    : "",
    d.alterados  ? '<span style="color:#f59e0b">~' + d.alterados  + ' alterados</span>'  : "",
    d.cancelados ? '<span style="color:#ef5b6a">-' + d.cancelados + ' cancelados</span>' : "",
    d.sem_mudanca ? d.sem_mudanca + " sem mudanca" : "",
  ].filter(Boolean);
  const avisos = (d.avisos || []).length
    ? '<br><span style="color:var(--txt-dim);font-size:.78rem">Avisos: ' + (d.avisos || []).join("; ") + '</span>'
    : "";
  if (statusEl) statusEl.innerHTML = "Formato detectado: <strong>" + d.formato + "</strong> &middot; " + partes.join(" &middot; ") + avisos;
  toast("Importado: " + d.total_paste + " linhas processadas.", "ok");
}

async function xadrezCarregarHistorico() {
  if (!_xadEvento) return;
  _xadHistoricoVis = !_xadHistoricoVis;
  const area = $("#xad-historico-area");
  if (!area) return;
  area.classList.toggle("oculto", !_xadHistoricoVis);
  if (!_xadHistoricoVis) return;
  const tbl = $("#xad-hist-tabela");
  if (tbl) tbl.innerHTML = '<tbody><tr><td><span class="spinner"></span> Carregando...</td></tr></tbody>';
  try {
    const hist = await fetch("/api/xadrez/historico/" + _xadEvento.id).then(r => r.json());
    if (!tbl) return;
    tbl.innerHTML = "";
    const thead = el("thead");
    thead.appendChild(el("tr", {},
      ...["Data", "Placa", "Origem > Destino", "TP Orig", "TP Dest", "Operacao", "Detalhe"].map(h => el("th", {}, h))
    ));
    tbl.appendChild(thead);
    const tbody = el("tbody");
    const OP_COR = { criado: "#38bdf8", alterado: "#f59e0b", cancelado: "#ef5b6a", reativado: "#a78bfa" };
    const OP_ROT = { criado: "nova", alterado: "alterado", cancelado: "cancelado", reativado: "reativado" };
    for (const h of hist) {
      const cor = OP_COR[h.operacao] || "#aaa";
      let detalhe = "";
      try {
        const d = JSON.parse(h.detalhe || "{}");
        detalhe = Object.entries(d).map(([k, v]) =>
          (_XAD_ROT[k] || k) + ": " + (v.antes || "—") + " → " + (v.depois || "—")).join("; ");
      } catch {}
      if (!detalhe) {
        detalhe = { criado: "Placa nova entrou na planilha", cancelado: "Saiu da planilha",
                    reativado: "Voltou para a planilha" }[h.operacao] || "";
      }
      tbody.appendChild(el("tr", {},
        el("td", { style: "font-size:.75rem;color:var(--txt-dim)" }, (h.registrado_em || "").slice(0, 16).replace("T", " ")),
        el("td", { class: "mono" }, h.placa || "—"),
        el("td", { style: "font-size:.78rem" }, (h.operacao_origem || "—") + " > " + (h.operacao_destino || "—")),
        el("td", { style: "font-size:.78rem;color:var(--txt-dim)" }, h.tp_origem || "—"),
        el("td", { style: "font-size:.78rem;color:var(--txt-dim)" }, h.tp_destino || "—"),
        el("td", {}, el("span", {
          style: "display:inline-block;padding:1px 6px;border-radius:4px;font-size:.72rem;font-weight:700;" +
                 "background:color-mix(in srgb," + cor + " 18%,transparent);color:" + cor
        }, OP_ROT[h.operacao] || h.operacao || "—")),
        el("td", { style: "font-size:.78rem;color:var(--txt);min-width:220px" }, detalhe || "—")
      ));
    }
    tbl.appendChild(tbody);
    if (!tbody.children.length) tbody.innerHTML = '<tr><td colspan="7" style="color:var(--txt-dim);text-align:center">Sem historico ainda.</td></tr>';
  } catch (e) {
    if (tbl) tbl.innerHTML = '<tbody><tr><td class="erro">Erro: ' + e.message + '</td></tr></tbody>';
  }
}

async function xadrezNovoEvento() {
  const vals = await _xadDialog("Novo Xadrez de Frota", [
    { key: "nome", label: "Nome (ex: Plano Verao, Carnaval NE)", placeholder: "Xadrez Plano Verao..." },
    { key: "desc", label: "Descricao (opcional)", type: "textarea", placeholder: "Descricao..." }
  ], "Criar");
  if (!vals || !vals.nome) return;
  try {
    const ev = await fetch("/api/xadrez/eventos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: vals.nome, descricao: vals.desc }),
    }).then(r => r.json());
    if (ev.erro) { toast("Erro: " + ev.erro, "err"); return; }
    toast('Xadrez "' + vals.nome + '" criado.', "ok");
    await xadrezCarregarEventos();
    xadrezSelecionarEvento(Object.assign({ status: "ativo", total: 0, chegando: 0, saindo: 0 }, ev));
  } catch (e) { toast("Erro: " + e.message, "err"); }
}

async function xadrezRenomear() {
  if (!_xadEvento) return;
  const vals = await _xadDialog("Renomear Xadrez", [
    { key: "nome", label: "Novo nome", def: _xadEvento.nome }
  ], "Salvar");
  if (!vals || !vals.nome || vals.nome === _xadEvento.nome) return;
  try {
    await fetch("/api/xadrez/eventos/" + _xadEvento.id, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: vals.nome }),
    });
    _xadEvento.nome = vals.nome;
    if ($("#xad-titulo")) $("#xad-titulo").textContent = vals.nome;
    xadrezCarregarEventos();
    toast("Renomeado.", "ok");
  } catch (e) { toast("Erro: " + e.message, "err"); }
}

async function xadrezToggleStatus() {
  if (!_xadEvento) return;
  const novoStatus = _xadEvento.status === "ativo" ? "inativo" : "ativo";
  const msg = novoStatus === "inativo"
    ? 'Desativar "' + _xadEvento.nome + '"? Ele ficara na lista de inativos.'
    : 'Reativar "' + _xadEvento.nome + '"?';
  const ok = await _xadConfirm(msg, novoStatus === "inativo" ? "Desativar" : "Reativar");
  if (!ok) return;
  try {
    await fetch("/api/xadrez/eventos/" + _xadEvento.id, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: novoStatus }),
    });
    _xadEvento.status = novoStatus;
    _xadStatusFiltro = novoStatus;
    const badge = $("#xad-status-badge");
    const btn   = $("#xad-toggle-status-btn");
    if (badge) { badge.textContent = novoStatus === "ativo" ? "ATIVO" : "FINALIZADO"; badge.className = "badge " + (novoStatus === "ativo" ? "green" : "red"); const t = $("#xad-titulo"); if (t) t.style.color = novoStatus === "ativo" ? "" : "#ef5b6a"; }
    if (btn)   btn.textContent = novoStatus === "ativo" ? "Desativar" : "Reativar";
    $$(".chip[data-xad-status]").forEach(c => c.classList.toggle("active", c.dataset.xadStatus === novoStatus));
    xadrezCarregarEventos();
    toast("Xadrez " + novoStatus + ".", "ok");
  } catch (e) { toast("Erro: " + e.message, "err"); }
}

async function xadrezExcluir() {
  if (!_xadEvento || window.XAD_RO) return;
  const ev = _xadEvento;
  const n = _xadDados.length;
  const ok = await _xadConfirm(
    'Excluir "' + ev.nome + '" por completo? Serão apagados ' + n + " movimento(s), todo o histórico de mudanças e as observações. " +
    "Isso não pode ser desfeito.", "Excluir");
  if (!ok) return;
  try {
    const r = await fetch("/api/xadrez/eventos/" + ev.id, { method: "DELETE" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    _xadEvento = null; _xadDados = [];
    _xadCardsAtivos.clear(); _xadSel.clear();
    _XAD_FILTROS_UNI.forEach(f => f.set.clear());
    _xadPainelFechar();
    ["#xad-header", "#xad-cards", "#xad-filtros", "#xad-historico-area"].forEach(s => $(s)?.classList.add("oculto"));
    ["#xad-resumo", "#xad-import-area", "#xad-bulk", "#xad-frete-bar"].forEach(s => { const e = $(s); if (e) e.style.display = "none"; });
    const tb = $("#xad-tabela"); if (tb) tb.innerHTML = "";
    const info = $("#xad-info"); if (info) info.textContent = "";
    const vazio = $("#xad-vazio"); if (vazio) vazio.style.display = "";
    await xadrezCarregarEventos();
    toast('Xadrez "' + ev.nome + '" excluído.', "ok");
  } catch (e) { toast("Erro ao excluir: " + e.message, "err"); }
}

function xadrezInit() {
  xadrezCarregarEventos();
}

(function _xadListeners() {
  const novoBtn = $("#xad-novo-btn");
  if (novoBtn) novoBtn.addEventListener("click", xadrezNovoEvento);
  const renomearBtn = $("#xad-renomear-btn");
  if (renomearBtn) renomearBtn.addEventListener("click", xadrezRenomear);
  const excluirBtn = $("#xad-excluir-btn");
  if (excluirBtn) excluirBtn.addEventListener("click", xadrezExcluir);
  const toggleStatusBtn = $("#xad-toggle-status-btn");
  if (toggleStatusBtn) toggleStatusBtn.addEventListener("click", xadrezToggleStatus);
  const pasteBtn = $("#xad-paste-btn");
  if (pasteBtn) pasteBtn.addEventListener("click", xadrezProcessarPaste);
  const arquivoBtn = $("#xad-arquivo-btn");
  if (arquivoBtn) arquivoBtn.addEventListener("click", xadrezImportarArquivo);
  const histBtn = $("#xad-historico-btn");
  if (histBtn) histBtn.addEventListener("click", xadrezCarregarHistorico);
  const tabColar = $("#xad-tab-colar");
  if (tabColar) tabColar.addEventListener("click", () => {
    $("#xad-paste-area")?.classList.remove("oculto");
    $("#xad-arquivo-area")?.classList.add("oculto");
    tabColar.classList.add("active");
    const tf = $("#xad-tab-arquivo"); if (tf) tf.classList.remove("active");
  });
  const tabArquivo = $("#xad-tab-arquivo");
  if (tabArquivo) tabArquivo.addEventListener("click", () => {
    $("#xad-arquivo-area")?.classList.remove("oculto");
    $("#xad-paste-area")?.classList.add("oculto");
    tabArquivo.classList.add("active");
    const tc = $("#xad-tab-colar"); if (tc) tc.classList.remove("active");
  });
  $$(".chip[data-xad-status]").forEach(chip => {
    chip.addEventListener("click", () => {
      _xadStatusFiltro = chip.dataset.xadStatus;
      $$(".chip[data-xad-status]").forEach(c => c.classList.toggle("active", c === chip));
      xadrezCarregarEventos();
    });
  });
  const impToggle = $("#xad-importar-toggle");
  if (impToggle) impToggle.addEventListener("click", () => {
    const area = $("#xad-import-area");
    const abrir = area.style.display === "none";
    area.style.display = abrir ? "block" : "none";
    impToggle.textContent = abrir ? "✕ Fechar importação" : "⬆ Importar dados";
  });
  const buscaPlaca = $("#xad-busca-placa");
  if (buscaPlaca) buscaPlaca.addEventListener("input", (e) => {
    _xadFiltroPlaca = e.target.value.trim();
    _xadRenderDestinoFiltro();
    _xadRenderCards();
    _xadRenderTabela();
  });
  const expTudo = $("#xad-exportar-btn");
  if (expTudo) expTudo.addEventListener("click", () => _xadExportar(false));
  const expFiltro = $("#xad-exportar-filtro");
  if (expFiltro) expFiltro.addEventListener("click", () => _xadExportar(true));
  const limparFiltros = $("#xad-limpar-filtros");
  if (limparFiltros) limparFiltros.addEventListener("click", () => {
    _xadCardsAtivos.clear();
    _xadDestinos.clear();
    _xadOrigens.clear();
    _xadTpOrigens.clear();
    _xadTpDestinos.clear();
    _xadRenderDestinoFiltro();
    _xadRenderCards();
    _xadRenderTabela();
  });
  const arquivoInput = $("#xad-arquivo-input");
  if (arquivoInput) arquivoInput.addEventListener("change", (e) => {
    if (e.target.files.length) {
      const nomeEl = $("#xad-arquivo-nome");
      if (nomeEl) nomeEl.textContent = e.target.files[0].name;
    }
  });
})();

