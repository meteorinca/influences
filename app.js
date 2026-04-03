// ── State ──────────────────────────────────────────────────────────────────
let allData = [];
let filteredData = [];
let barChartInstance = null;
let scatterChartInstance = null;
let activeCategory = 'All';
let activeSubCat = 'All';
let searchQuery = '';
let selectedItem = null;

// ── Theme helpers ───────────────────────────────────────────────────────────
function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
function isDark() {
    return document.documentElement.classList.contains('dark');
}
function chartTheme() {
    const dark = isDark();
    return {
        tooltipBg:     dark ? '#1a1d27' : '#ffffff',
        tooltipBorder: dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
        tooltipText:   dark ? '#e2e8f0' : '#1c1917',
        tickMuted:     dark ? '#64748b' : '#78716c',
        tickText:      dark ? '#94a3b8' : '#44403c',
        gridZero:      dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.10)',
        gridLine:      dark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)',
        hinge:                'rgba(99,102,241,0.45)',
    };
}

// ── Boot ───────────────────────────────────────────────────────────────────
async function init() {
    const res = await fetch('influences.json');
    allData = await res.json();
    applyFilters();
    bindControls();
}

// ── Controls ───────────────────────────────────────────────────────────────
function bindControls() {
    // category filter buttons
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            activeCategory = btn.dataset.cat;

            // show/hide Teaching subcategory dropdown
            const subSel = document.getElementById('teachingSubCat');
            if (activeCategory === 'Teaching') {
                subSel.classList.add('visible');
            } else {
                subSel.classList.remove('visible');
                activeSubCat = 'All';
                subSel.value = 'All';
            }
            applyFilters();
        });
    });

    // teaching sub-category dropdown
    document.getElementById('teachingSubCat').addEventListener('change', e => {
        activeSubCat = e.target.value;
        applyFilters();
    });

    // search
    document.getElementById('searchBox').addEventListener('input', e => {
        searchQuery = e.target.value.toLowerCase().trim();
        applyFilters();
    });
}

// ── Filtering ──────────────────────────────────────────────────────────────
function applyFilters() {
    filteredData = allData.filter(d => {
        const catOk = activeCategory === 'All' || d.category === activeCategory;
        const subOk = activeCategory !== 'Teaching' || activeSubCat === 'All' || d.subcategory === activeSubCat;
        const searchOk = !searchQuery || d.name.toLowerCase().includes(searchQuery);
        return catOk && subOk && searchOk;
    });

    // sort by score descending
    filteredData.sort((a, b) => b.score - a.score);

    document.getElementById('countBadge').textContent =
        `${filteredData.length} influence${filteredData.length !== 1 ? 's' : ''}`;

    renderCharts();
}

// ── Color helpers ──────────────────────────────────────────────────────────
function barColor(score) {
    if (score >= 0.4)  return 'rgba(34,197,94,0.75)';
    if (score >= 0)    return 'rgba(234,179,8,0.65)';
    return 'rgba(239,68,68,0.75)';
}
function dotColor(score) {
    if (score >= 0.4)  return 'rgba(34,197,94,0.7)';
    if (score >= 0)    return 'rgba(234,179,8,0.6)';
    return 'rgba(239,68,68,0.7)';
}

// ── Chart rendering ────────────────────────────────────────────────────────
function renderCharts() {
    renderScatter();
    renderBar();
}

function renderScatter() {
    const canvas = document.getElementById('scatterChart');
    const ctx = canvas.getContext('2d');

    if (scatterChartInstance) scatterChartInstance.destroy();

    // Deterministic jitter so dots don't jump on re-render
    const points = filteredData.map((d, i) => ({
        x: d.score,
        y: ((i * 137.508) % 10) - 5   // golden-ratio jitter, stable
    }));

    scatterChartInstance = new Chart(ctx, {
        type: 'scatter',
        data: {
            datasets: [{
                label: 'Influences',
                data: points,
                backgroundColor: filteredData.map(d => dotColor(d.score)),
                pointRadius: 6,
                hoverRadius: 9,
                pointHoverBorderColor: '#fff',
                pointHoverBorderWidth: 1.5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 300 },
            onClick: (e, elements) => {
                if (elements.length > 0) {
                    updatePanel(filteredData[elements[0].index]);
                }
            },
            scales: {
                y: { display: false },
                x: {
                    title: { display: true, text: 'Effect Size (d)', color: chartTheme().tickMuted, font: { size: 11 } },
                    grid: {
                        color: ctx => {
                            const v = ctx.tick?.value;
                            const t = chartTheme();
                            if (v === 0.4) return t.hinge;
                            if (v === 0)   return t.gridZero;
                            return t.gridLine;
                        }
                    },
                    ticks: { color: chartTheme().tickMuted, font: { size: 11 } },
                    border: { color: 'transparent' }
                }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: chartTheme().tooltipBg,
                    borderColor: chartTheme().tooltipBorder,
                    bodyColor: chartTheme().tooltipText,
                    borderWidth: 1,
                    callbacks: {
                        label: ctx => {
                            const item = filteredData[ctx.dataIndex];
                            return `  ${item.name}  →  d = ${item.score.toFixed(2)}`;
                        }
                    }
                }
            }
        }
    });
}

function renderBar() {
    const canvas = document.getElementById('barChart');
    const ctx = canvas.getContext('2d');

    if (barChartInstance) barChartInstance.destroy();

    const ROW_H = 28;
    canvas.width  = canvas.parentElement.clientWidth - 2;
    canvas.height = filteredData.length * ROW_H;

    barChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: filteredData.map(d => d.name),
            datasets: [{
                label: 'Effect Size',
                data: filteredData.map(d => d.score),
                backgroundColor: filteredData.map(d => barColor(d.score)),
                borderWidth: 0,
                barThickness: 16,
                maxBarThickness: 18,
            }]
        },
        options: {
            responsive: false,
            maintainAspectRatio: false,
            indexAxis: 'y',
            animation: false,
            onClick: (e, elements) => {
                if (elements.length > 0) {
                    updatePanel(filteredData[elements[0].index]);
                }
            },
            scales: {
                y: {
                    ticks: {
                        autoSkip: false,
                        font: { size: 11 },
                        color: chartTheme().tickText,
                        padding: 4
                    },
                    grid: { display: false },
                    border: { color: 'transparent' }
                },
                x: {
                    ticks: { color: chartTheme().tickMuted, font: { size: 10 } },
                    grid: {
                        color: ctx => {
                            const v = ctx.tick?.value;
                            const t = chartTheme();
                            if (v === 0.4) return t.hinge;
                            if (v === 0)   return t.gridZero;
                            return t.gridLine;
                        }
                    },
                    border: { color: 'transparent' }
                }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: chartTheme().tooltipBg,
                    borderColor: chartTheme().tooltipBorder,
                    bodyColor: chartTheme().tooltipText,
                    borderWidth: 1,
                    callbacks: {
                        label: ctx => {
                            const item = filteredData[ctx.dataIndex];
                            return `  d = ${item.score.toFixed(2)}  •  ${item.subcategory}`;
                        }
                    }
                }
            }
        }
    });
}

// ── Side Panel ─────────────────────────────────────────────────────────────
function updatePanel(item) {
    selectedItem = item;
    const hinge = 0.4;
    const maxRange = 1.6; // for gauge width calc

    let zone, zoneClass, comparisonText;
    if (item.score >= hinge) {
        const mult = (item.score / hinge).toFixed(1);
        zone = 'Zone of Desired Effects';
        zoneClass = 'desired';
        comparisonText = `This is <strong>${mult}×</strong> more powerful than the average educational intervention.`;
    } else if (item.score >= 0) {
        const pct = Math.round((item.score / hinge) * 100);
        zone = 'Typical / Developmental Effect';
        zoneClass = 'typical';
        comparisonText = `Provides roughly <strong>${pct}%</strong> of the impact expected from a high-leverage intervention. Below the hinge point.`;
    } else {
        zone = 'Negative Effect';
        zoneClass = 'negative';
        comparisonText = `This factor is associated with <strong>reduced</strong> student achievement. Avoid or mitigate.`;
    }

    // Gauge fill: 0% at d=-1, 100% at d=1.6, hinge at 43%
    const gaugePct = Math.max(0, Math.min(100, ((item.score + 1) / (maxRange + 1)) * 100));
    const gaugeColor = item.score >= hinge ? '#22c55e' : item.score >= 0 ? '#eab308' : '#ef4444';
    const scoreColor = gaugeColor;

    const descBlock = item.description
        ? `<div class="panel-description visible">${escapeHtml(item.description)}</div>`
        : '';

    document.getElementById('panelContent').innerHTML = `
        <div class="panel-label">Selected Influence</div>
        <div class="panel-name">${escapeHtml(item.name)}</div>
        <div class="panel-category">${escapeHtml(item.category)} › ${escapeHtml(item.subcategory)}</div>

        <div class="panel-label">Effect Size (Cohen's d)</div>
        <div class="score-row">
            <div class="score-big" style="color:${scoreColor}">${item.score.toFixed(2)}</div>
            <div class="score-label">Cohen's d<br><span style="font-size:0.7rem;opacity:.6">hinge = 0.40</span></div>
        </div>

        <div class="gauge-track">
            <div class="gauge-fill" style="width:${gaugePct}%; background:${gaugeColor}"></div>
        </div>

        <span class="zone-badge ${zoneClass}">${zone}</span>

        <p class="panel-comparison" style="margin-top:12px">${comparisonText}</p>
        ${descBlock}
    `;
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g,'&amp;')
        .replace(/</g,'&lt;')
        .replace(/>/g,'&gt;')
        .replace(/"/g,'&quot;');
}

// ── Go ─────────────────────────────────────────────────────────────────────
init();

// Re-render charts when theme changes so colors update immediately
document.addEventListener('click', e => {
    if (e.target.closest('#themeToggle')) {
        // Wait one frame for CSS variables to update
        requestAnimationFrame(() => renderCharts());
    }
});
