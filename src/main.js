(function () {
  const DATA_DIR = "./data";
  const WORLD_MAP_PATH = `${DATA_DIR}/ne_110m_admin_0_countries.zip`;

  const state = {
    manifest: null,
    yearData: null,
    worldGeo: null,
    codsal: new Map(),
    filters: {
      year: null,
      codSal: "CTG",
      via: "ALL",
      modad: "ALL",
      chapters: []
    }
  };

  const els = {
    year: document.getElementById("yearSelect"),
    codSal: document.getElementById("codSalSelect"),
    via: document.getElementById("viaSelect"),
    modad: document.getElementById("modadSelect"),
    chapter: document.getElementById("chapterSelect"),
    metrics: document.getElementById("metrics"),
    chapters: document.getElementById("chapterList"),
    world: d3.select("#worldMap"),
    tooltip: document.getElementById("tooltip")
  };

  const fmtMoney = (value) => {
    const n = Number(value || 0);
    if (Math.abs(n) >= 1e9) return `${(n / 1e9).toLocaleString("es-CO", { maximumFractionDigits: 2 })} mil MM USD`;
    if (Math.abs(n) >= 1e6) return `${(n / 1e6).toLocaleString("es-CO", { maximumFractionDigits: 1 })} MM USD`;
    return `${n.toLocaleString("es-CO", { maximumFractionDigits: 0 })} USD`;
  };

  const fmtCount = (value) => Number(value || 0).toLocaleString("es-CO");

  async function loadJSON(path) {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`No se pudo cargar ${path}`);
    const text = await res.text();
    const cleaned = text
      .replace(/^\uFEFF/, "")
      .replace(/(^|[:,\[])\s*NaN(?=\s*[,}\]])/g, (_match, prefix) => `${prefix}null`)
      .replace(/(^|[:,\[])\s*Infinity(?=\s*[,}\]])/g, (_match, prefix) => `${prefix}null`)
      .replace(/(^|[:,\[])\s*-Infinity(?=\s*[,}\]])/g, (_match, prefix) => `${prefix}null`);
    return JSON.parse(cleaned);
  }

  async function init() {
    const [manifest, worldGeo, codsalJson] = await Promise.all([
      loadJSON(`${DATA_DIR}/manifest.json`),
      window.shp(WORLD_MAP_PATH),
      loadJSON(`${DATA_DIR}/codsal_locations.json`)
    ]);

    state.manifest = manifest;
    state.worldGeo = normalizeFeatureCollection(worldGeo);
    state.codsal = new Map(codsalJson.locations.map((item) => [item.COD_SAL, item]));
    state.filters.year = manifest.default_year || manifest.years[manifest.years.length - 1];

    populateYearSelect();
    wireControls();
    await loadYear(state.filters.year);
    render();
  }

  function normalizeFeatureCollection(obj) {
    if (obj?.type === "FeatureCollection") return obj;
    if (Array.isArray(obj)) return obj[0]?.type === "FeatureCollection" ? obj[0] : { type: "FeatureCollection", features: obj };
    return { type: "FeatureCollection", features: [] };
  }

  function populateYearSelect() {
    els.year.innerHTML = state.manifest.years
      .map((year) => `<option value="${year}">${year}</option>`)
      .join("");
    els.year.value = state.filters.year;
  }

  async function loadYear(year) {
    const item = state.manifest.files.find((file) => Number(file.year) === Number(year));
    if (!item) throw new Error(`Año no disponible: ${year}`);
    const path = item.path.replace("./data", DATA_DIR);
    state.yearData = await loadJSON(path);
    state.filters.year = Number(year);
    populateDataControls();
  }

  function populateDataControls() {
    const data = state.yearData;

    const codOptions = data.metrics.salida_totals
      .slice()
      .sort((a, b) => b.fob_usd - a.fob_usd)
      .map((item) => ({
        value: item.COD_SAL,
        label: `${humanCodSal(item.COD_SAL)} (${fmtMoney(item.fob_usd)})`
      }));
    fillSelect(els.codSal, codOptions, "Todos los puertos", state.filters.codSal);

    const viaOptions = data.filters.via.map((item) => ({
      value: item.VIA,
      label: `${item.VIA_DESC || item.VIA} (${fmtMoney(item.fob_usd)})`
    }));
    fillSelect(els.via, viaOptions, "Todas las vías", state.filters.via);

    const modadOptions = data.filters.modad.map((item) => ({
      value: item.MODAD,
      label: `${item.MODAD} - ${item.MODAD_DESC || "Modalidad"}`
    }));
    fillSelect(els.modad, modadOptions, "Todas las modalidades", state.filters.modad);

    const chapterOptions = data.filters.capitulo.map((item) => ({
      value: item.CAPITULO_SUBPARTIDA,
      label: item.CAPITULO_LABEL || item.CAPITULO_SUBPARTIDA
    }));
    fillChapterChecks(chapterOptions);
  }

  function fillSelect(el, options, allLabel, current) {
    const html = [`<option value="ALL">${allLabel}</option>`]
      .concat(options.map((item) => `<option value="${escapeHtml(item.value)}">${escapeHtml(item.label)}</option>`))
      .join("");
    el.innerHTML = html;
    el.value = [...el.options].some((option) => option.value === current) ? current : "ALL";
    if (el.id === "codSalSelect" && current === "CTG" && [...el.options].some((option) => option.value === "CTG")) {
      el.value = "CTG";
    }
  }

  function fillChapterChecks(options) {
    const validValues = new Set(options.map((item) => item.value));
    state.filters.chapters = state.filters.chapters.filter((value) => validValues.has(value));
    const selected = new Set(state.filters.chapters);
    const allChecked = selected.size === 0;
    const rows = [
      `<label class="check-row"><input type="checkbox" data-value="ALL" ${allChecked ? "checked" : ""}><span>Todos los capítulos</span></label>`,
      ...options.map((item) => `
        <label class="check-row">
          <input type="checkbox" data-value="${escapeHtml(item.value)}" ${selected.has(item.value) ? "checked" : ""}>
          <span>${escapeHtml(item.label)}</span>
        </label>
      `)
    ];
    els.chapter.innerHTML = rows.join("");
  }

  function wireControls() {
    els.year.addEventListener("change", async () => {
      await loadYear(Number(els.year.value));
      render();
    });

    [
      [els.codSal, "codSal"],
      [els.via, "via"],
      [els.modad, "modad"]
    ].forEach(([el, key]) => {
      el.addEventListener("change", () => {
        state.filters[key] = el.value;
        render();
      });
    });

    els.chapter.addEventListener("change", (event) => {
      const input = event.target.closest("input[type='checkbox']");
      if (!input) return;

      if (input.dataset.value === "ALL") {
        state.filters.chapters = [];
      } else {
        state.filters.chapters = [...els.chapter.querySelectorAll("input[type='checkbox']:checked")]
          .map((checkbox) => checkbox.dataset.value)
          .filter((value) => value !== "ALL");
      }

      fillChapterChecks(state.yearData.filters.capitulo.map((item) => ({
        value: item.CAPITULO_SUBPARTIDA,
        label: item.CAPITULO_LABEL || item.CAPITULO_SUBPARTIDA
      })));
      render();
    });

    window.addEventListener("resize", render);
  }

  function render() {
    if (!state.yearData) return;
    renderMetrics();
    renderChapters();
    renderWorldMap();
  }

  function activeRows(rows) {
    const filters = state.filters;
    return rows.filter((row) => {
      if (filters.codSal !== "ALL" && row.COD_SAL !== filters.codSal) return false;
      if (filters.via !== "ALL" && row.VIA !== filters.via) return false;
      if (filters.modad !== "ALL" && row.MODAD !== filters.modad) return false;
      if (!chapterMatches(row)) return false;
      return true;
    });
  }

  function chapterMatches(row) {
    return state.filters.chapters.length === 0 || state.filters.chapters.includes(row.CAPITULO_SUBPARTIDA);
  }

  function groupSum(rows, keyFn, base = () => ({})) {
    const grouped = new Map();
    for (const row of rows) {
      const key = keyFn(row);
      if (!grouped.has(key)) grouped.set(key, { ...base(row), fob_usd: 0, registros: 0 });
      const item = grouped.get(key);
      item.fob_usd += Number(row.FOBDOL_num || row.fob_usd || 0);
      item.registros += Number(row.registros || 0);
    }
    return [...grouped.values()].sort((a, b) => b.fob_usd - a.fob_usd);
  }

  function renderMetrics() {
    const data = state.yearData;
    const rows = activeRows(data.worlds.world_b_detail);
    const selectedTotal = sum(rows, "FOBDOL_num");
    const portTotals = groupSum(rows, (row) => row.COD_SAL, (row) => ({ COD_SAL: row.COD_SAL }));
    const destTotals = groupSum(rows, (row) => row.COD_PAI4, (row) => ({ COD_PAI4: row.COD_PAI4 }));
    const ports = portTotals.length;
    const destinos = destTotals.length;
    const label = state.filters.codSal === "ALL" ? "selección" : humanCodSal(state.filters.codSal);

    els.metrics.innerHTML = `
      <div class="metric"><span>Total Colombia ${data.year}</span><strong>${fmtMoney(data.summary.colombia_total_fob_usd_microdato)}</strong></div>
      <div class="metric"><span>FOBDOL ${escapeHtml(label)}</span><strong>${fmtMoney(selectedTotal)}</strong></div>
      <div class="metric"><span>Puertos activos</span><strong>${fmtCount(ports)}</strong></div>
      <div class="metric"><span>Países destino</span><strong>${fmtCount(destinos)}</strong></div>
      <div class="metric"><span>Principal destino</span><strong>${destTotals[0] ? escapeHtml(destTotals[0].COD_PAI4) : "n.d."}</strong></div>
    `;
  }

  function renderChapters() {
    const rows = state.yearData.metrics.chapter_metrics.filter((row) => {
      const filters = state.filters;
      if (filters.codSal !== "ALL" && row.COD_SAL !== filters.codSal) return false;
      if (filters.via !== "ALL" && row.VIA !== filters.via) return false;
      if (filters.modad !== "ALL" && row.MODAD !== filters.modad) return false;
      if (!chapterMatches(row)) return false;
      return true;
    });

    const grouped = groupSum(rows, (row) => row.CAPITULO_SUBPARTIDA, (row) => ({
      label: row.CAPITULO_LABEL || row.CAPITULO_SUBPARTIDA
    })).slice(0, 10);

    els.chapters.innerHTML = grouped.length
      ? grouped.map((item) => `
          <div class="rank-row">
            <div class="rank-name" title="${escapeHtml(item.label)}">${escapeHtml(item.label)}</div>
            <div class="rank-val">${fmtMoney(item.fob_usd)}</div>
          </div>
        `).join("")
      : `<div class="rank-row"><div class="rank-name">Sin datos para el filtro</div></div>`;
  }

  function renderWorldMap() {
    const svg = els.world;
    const node = svg.node();
    const width = node.clientWidth || 960;
    const height = node.clientHeight || 680;
    svg.selectAll("*").remove();
    svg.attr("viewBox", [0, 0, width, height]);

    const projection = d3.geoNaturalEarth1().fitExtent([[6, 6], [width - 6, height - 6]], state.worldGeo);
    const path = d3.geoPath(projection);
    const rows = activeRows(state.yearData.worlds.world_b_detail);
    const byDest = groupSum(rows, (row) => row.COD_PAI4, (row) => ({ COD_PAI4: row.COD_PAI4 }));
    const countryByCode = new Map(state.worldGeo.features.map((feature) => [countryCode(feature), feature]));
    const destValue = new Map(byDest.map((item) => [String(item.COD_PAI4), item]));
    const maxDest = d3.max(byDest, (item) => item.fob_usd) || 1;
    const color = d3.scaleSequentialSqrt([0, maxDest], d3.interpolatePuBuGn);

    svg.append("path")
      .datum(d3.geoGraticule10())
      .attr("d", path)
      .attr("fill", "none")
      .attr("stroke", "rgba(148, 163, 184, 0.14)")
      .attr("stroke-width", 0.6);

    svg.append("g")
      .selectAll("path")
      .data(state.worldGeo.features)
      .join("path")
      .attr("class", "country")
      .attr("d", path)
      .attr("fill", (feature) => {
        const code = countryCode(feature);
        const value = destValue.get(code)?.fob_usd || 0;
        return value ? color(value) : "var(--land)";
      })
      .on("mousemove", (event, feature) => {
        const code = countryCode(feature);
        const item = destValue.get(code);
        showTooltip(event, `<b>${escapeHtml(countryName(feature))}</b><br>Código destino: ${escapeHtml(code || "n.d.")}<br>FOB USD: ${fmtMoney(item?.fob_usd || 0)}`);
      })
      .on("mouseleave", hideTooltip);

    const flows = groupSum(rows, (row) => `${row.COD_SAL}|${row.COD_PAI4}`, (row) => ({
      COD_SAL: row.COD_SAL,
      COD_PAI4: row.COD_PAI4
    }))
      .filter((item) => state.codsal.has(item.COD_SAL) && countryByCode.has(item.COD_PAI4))
      .slice(0, state.filters.codSal === "ALL" ? 180 : 240);

    const maxFlow = d3.max(flows, (item) => item.fob_usd) || 1;
    const lineScale = d3.scaleSqrt([0, maxFlow], [0.7, 8]);

    svg.append("g")
      .selectAll("path")
      .data(flows)
      .join("path")
      .attr("class", "flow-line world-b")
      .attr("d", (item) => {
        const port = state.codsal.get(item.COD_SAL);
        const country = countryByCode.get(item.COD_PAI4);
        const p0 = projection([port.lon, port.lat]);
        const p1 = path.centroid(country);
        return curvePath(p0, p1, 0.32);
      })
      .attr("stroke-width", (item) => lineScale(item.fob_usd))
      .attr("stroke-opacity", 0.38)
      .on("mousemove", (event, item) => {
        const country = countryByCode.get(item.COD_PAI4);
        showTooltip(event, `<b>${escapeHtml(humanCodSal(item.COD_SAL))} -> ${escapeHtml(countryName(country))}</b><br>Código destino: ${escapeHtml(item.COD_PAI4)}<br>FOB USD: ${fmtMoney(item.fob_usd)}<br>Registros: ${fmtCount(item.registros)}`);
      })
      .on("mouseleave", hideTooltip);

    const destinationNodes = byDest
      .filter((item) => countryByCode.has(item.COD_PAI4))
      .slice(0, 60);

    svg.append("g")
      .selectAll("circle")
      .data(destinationNodes)
      .join("circle")
      .attr("class", "dest-node")
      .attr("cx", (item) => path.centroid(countryByCode.get(item.COD_PAI4))[0])
      .attr("cy", (item) => path.centroid(countryByCode.get(item.COD_PAI4))[1])
      .attr("r", 2.8)
      .on("mousemove", (event, item) => {
        const country = countryByCode.get(item.COD_PAI4);
        showTooltip(event, `<b>${escapeHtml(countryName(country))}</b><br>Código destino: ${escapeHtml(item.COD_PAI4)}<br>FOB USD: ${fmtMoney(item.fob_usd)}`);
      })
      .on("mouseleave", hideTooltip);

    const portTotals = groupSum(rows, (row) => row.COD_SAL, (row) => ({ COD_SAL: row.COD_SAL }))
      .filter((item) => state.codsal.has(item.COD_SAL))
      .slice(0, state.filters.codSal === "ALL" ? 12 : 1);

    const portGroup = svg.append("g");

    portGroup
      .selectAll("circle")
      .data(portTotals)
      .join("circle")
      .attr("class", "node")
      .attr("cx", (item) => projection([state.codsal.get(item.COD_SAL).lon, state.codsal.get(item.COD_SAL).lat])[0])
      .attr("cy", (item) => projection([state.codsal.get(item.COD_SAL).lon, state.codsal.get(item.COD_SAL).lat])[1])
      .attr("r", (item) => 4 + Math.sqrt(item.fob_usd / (d3.max(portTotals, (d) => d.fob_usd) || 1)) * 7)
      .on("mousemove", (event, item) => showTooltip(event, `<b>${escapeHtml(humanCodSal(item.COD_SAL))}</b><br>FOB USD: ${fmtMoney(item.fob_usd)}<br>Registros: ${fmtCount(item.registros)}`))
      .on("mouseleave", hideTooltip);

    portGroup
      .selectAll("text")
      .data(portTotals)
      .join("text")
      .attr("class", "map-label")
      .attr("x", (item) => projection([state.codsal.get(item.COD_SAL).lon, state.codsal.get(item.COD_SAL).lat])[0] + 9)
      .attr("y", (item) => projection([state.codsal.get(item.COD_SAL).lon, state.codsal.get(item.COD_SAL).lat])[1] - 8)
      .text((item) => item.COD_SAL);
  }

  function sum(rows, field) {
    return rows.reduce((acc, row) => acc + Number(row[field] || 0), 0);
  }

  function humanCodSal(code) {
    const item = state.codsal.get(code);
    return item ? `${item.COD_SAL} - ${item.label}` : code;
  }

  function curvePath(p0, p1, bend = 0.22) {
    const mx = (p0[0] + p1[0]) / 2;
    const my = (p0[1] + p1[1]) / 2;
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const cx = mx - dy * bend;
    const cy = my + dx * bend;
    return `M${p0[0]},${p0[1]} Q${cx},${cy} ${p1[0]},${p1[1]}`;
  }

  function countryCode(feature) {
    const props = feature?.properties || {};
    return String(feature?.id || props.a3 || props.iso_a3 || props.ISO_A3 || props.ADM0_A3 || props.gu_a3 || props.su_a3 || props.brk_a3 || props.id || "")
      .trim()
      .toUpperCase();
  }

  function countryName(feature) {
    const props = feature?.properties || {};
    return props.NAME_ES || props.name_es || props.NAME || props.name || props.ADMIN || props.admin || props.NAME_LONG || props.name_long || countryCode(feature);
  }

  function showTooltip(event, html) {
    els.tooltip.innerHTML = html;
    els.tooltip.classList.remove("hidden");
    els.tooltip.style.left = `${event.clientX + 14}px`;
    els.tooltip.style.top = `${event.clientY + 14}px`;
  }

  function hideTooltip() {
    els.tooltip.classList.add("hidden");
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  init().catch((err) => {
    console.error(err);
    document.body.innerHTML = `<pre style="color:#e5edf3;padding:24px;white-space:pre-wrap">${escapeHtml(err.stack || err.message)}</pre>`;
  });
})();
