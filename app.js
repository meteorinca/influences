// ── State ──────────────────────────────────────────────────────────────────
let allData        = [];
let filteredData   = [];
let barChartInstance     = null;
let scatterChartInstance = null;
let activeCategory = 'All';
let activeSubCat   = 'All';
let searchQuery    = '';
let selectedItem   = null;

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
        tooltipBg:     dark ? '#1a1d27'                   : '#ffffff',
        tooltipBorder: dark ? 'rgba(255,255,255,0.1)'     : 'rgba(0,0,0,0.1)',
        tooltipText:   dark ? '#e2e8f0'                   : '#1c1917',
        tickMuted:     dark ? '#64748b'                   : '#78716c',
        tickText:      dark ? '#94a3b8'                   : '#44403c',
        gridZero:      dark ? 'rgba(255,255,255,0.08)'    : 'rgba(0,0,0,0.10)',
        gridLine:      dark ? 'rgba(255,255,255,0.04)'    : 'rgba(0,0,0,0.05)',
        hinge:               'rgba(99,102,241,0.45)',
    };
}

// ── Hattie domain palette ───────────────────────────────────────────────────
// 7 curated, visually distinct colors (OKLCH-inspired, alpha 0.82)
const DOMAIN_COLORS = {
    'Student':   'rgba(99,102,241,0.82)',   // indigo
    'Home':      'rgba(236,72,153,0.82)',   // rose-pink
    'School':    'rgba(245,158,11,0.82)',   // amber
    'Curricula': 'rgba(20,184,166,0.82)',   // teal
    'Classroom': 'rgba(168,85,247,0.82)',   // violet
    'Teacher':   'rgba(239,68,68,0.82)',    // red
    'Teaching':  'rgba(34,197,94,0.82)',    // emerald
};
const DOMAIN_BORDER = {
    'Student':   'rgba(99,102,241,1)',
    'Home':      'rgba(236,72,153,1)',
    'School':    'rgba(245,158,11,1)',
    'Curricula': 'rgba(20,184,166,1)',
    'Classroom': 'rgba(168,85,247,1)',
    'Teacher':   'rgba(239,68,68,1)',
    'Teaching':  'rgba(34,197,94,1)',
};

function domainColor(category) {
    return DOMAIN_COLORS[category] || 'rgba(148,163,184,0.75)';
}
function domainBorder(category) {
    return DOMAIN_BORDER[category] || 'rgba(148,163,184,1)';
}

// ── Nonlinear radius scaling ────────────────────────────────────────────────
// Maps |effect size| → point radius using a power curve (exponent < 1)
// so small values still show clearly but large values really pop.
const MIN_R  = 4;    // minimum radius (px) for ~0 effect
const MAX_R  = 18;   // maximum radius for ~1.5 effect
const MAX_D  = 1.5;  // clip ceiling for mapping
const POWER  = 0.5;  // exponent < 1 → concave up (exaggerates mid-range)

function effectRadius(score) {
    const mag = Math.min(Math.abs(score), MAX_D);
    const t   = Math.pow(mag / MAX_D, POWER);
    return MIN_R + (MAX_R - MIN_R) * t;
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
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            activeCategory = btn.dataset.cat;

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

    document.getElementById('teachingSubCat').addEventListener('change', e => {
        activeSubCat = e.target.value;
        applyFilters();
    });

    document.getElementById('searchBox').addEventListener('input', e => {
        searchQuery = e.target.value.toLowerCase().trim();
        applyFilters();
    });
}

// ── Filtering ──────────────────────────────────────────────────────────────
function applyFilters() {
    filteredData = allData.filter(d => {
        const catOk    = activeCategory === 'All' || d.category === activeCategory;
        const subOk    = activeCategory !== 'Teaching' || activeSubCat === 'All' || d.subcategory === activeSubCat;
        const searchOk = !searchQuery || d.name.toLowerCase().includes(searchQuery);
        return catOk && subOk && searchOk;
    });

    filteredData.sort((a, b) => b.score - a.score);

    document.getElementById('countBadge').textContent =
        `${filteredData.length} influence${filteredData.length !== 1 ? 's' : ''}`;

    renderCharts();
}

// ── Chart rendering ────────────────────────────────────────────────────────
function renderCharts() {
    renderScatter();
    renderBar();
}

// ── Scatter ─────────────────────────────────────────────────────────────────
function renderScatter() {
    const canvas = document.getElementById('scatterChart');
    const ctx    = canvas.getContext('2d');
    if (scatterChartInstance) scatterChartInstance.destroy();

    // Golden-ratio jitter on Y — deterministic so dots don't jump on re-render
    const points = filteredData.map((d, i) => ({
        x: d.score,
        y: ((i * 137.508) % 10) - 5,   // range ≈ [-5, +5]
    }));

    const radii = filteredData.map(d => effectRadius(d.score));
    const t     = chartTheme();

    scatterChartInstance = new Chart(ctx, {
        type: 'bubble',
        data: {
            datasets: [{
                label: 'Influences',
                data: filteredData.map((d, i) => ({
                    x: d.score,
                    y: points[i].y,
                    r: radii[i],
                })),
                backgroundColor:      filteredData.map(d => domainColor(d.category)),
                borderColor:          filteredData.map(d => domainBorder(d.category)),
                borderWidth:          1,
                hoverBorderColor:     '#fff',
                hoverBorderWidth:     2,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 350 },
            onClick: (e, elements) => {
                if (elements.length > 0) updatePanel(filteredData[elements[0].index]);
            },
            scales: {
                y: { display: false },
                x: {
                    title: {
                        display: true,
                        text: 'Effect Size (d)',
                        color: t.tickMuted,
                        font: { size: 11 }
                    },
                    grid: {
                        color: ctx => {
                            const v = ctx.tick?.value;
                            if (v === 0.4) return t.hinge;
                            if (v === 0)   return t.gridZero;
                            return t.gridLine;
                        }
                    },
                    ticks:  { color: t.tickMuted, font: { size: 11 } },
                    border: { color: 'transparent' }
                }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: t.tooltipBg,
                    borderColor:     t.tooltipBorder,
                    bodyColor:       t.tooltipText,
                    titleColor:      t.tooltipText,
                    borderWidth: 1,
                    padding: 10,
                    callbacks: {
                        title: ctx  => filteredData[ctx[0].dataIndex].name,
                        label: ctx  => {
                            const item = filteredData[ctx.dataIndex];
                            return `  ${item.category}  ·  d = ${item.score.toFixed(2)}`;
                        }
                    }
                }
            }
        }
    });
}

// ── Bar ─────────────────────────────────────────────────────────────────────
function renderBar() {
    const canvas = document.getElementById('barChart');
    const ctx    = canvas.getContext('2d');
    if (barChartInstance) barChartInstance.destroy();

    const ROW_H = 28;
    canvas.width  = canvas.parentElement.clientWidth - 2;
    canvas.height = filteredData.length * ROW_H;

    // Explicit x-min so negative bars don't cause a blank gap at the chart top
    const minScore = filteredData.length ? Math.min(...filteredData.map(d => d.score)) : 0;
    const xMin = minScore < 0 ? Math.floor(minScore * 10) / 10 - 0.05 : undefined;

    const t = chartTheme();

    barChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: filteredData.map(d => d.name),
            datasets: [{
                label: 'Effect Size',
                data:            filteredData.map(d => d.score),
                backgroundColor: filteredData.map(d => domainColor(d.category)),
                borderColor:     filteredData.map(d => domainBorder(d.category)),
                borderWidth:     0,
                barThickness:    16,
                maxBarThickness: 18,
            }]
        },
        options: {
            responsive: false,
            maintainAspectRatio: false,
            indexAxis: 'y',
            animation: false,
            onClick: (e, elements) => {
                if (elements.length > 0) updatePanel(filteredData[elements[0].index]);
            },
            scales: {
                y: {
                    ticks: {
                        autoSkip: false,
                        font: { size: 11 },
                        color: t.tickText,
                        padding: 4
                    },
                    grid:   { display: false },
                    border: { color: 'transparent' }
                },
                x: {
                    min: xMin,
                    ticks:  { color: t.tickMuted, font: { size: 10 } },
                    grid: {
                        color: ctx => {
                            const v = ctx.tick?.value;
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
                    backgroundColor: t.tooltipBg,
                    borderColor:     t.tooltipBorder,
                    bodyColor:       t.tooltipText,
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
    const hinge    = 0.4;
    const maxRange = 1.6;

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

    const gaugePct   = Math.max(0, Math.min(100, ((item.score + 1) / (maxRange + 1)) * 100));
    const gaugeColor = item.score >= hinge ? '#22c55e' : item.score >= 0 ? '#eab308' : '#ef4444';
    const dotClr     = domainBorder(item.category);

    const descBlock = item.description
        ? `<div class="panel-description visible">${escapeHtml(item.description)}</div>`
        : '';

    document.getElementById('panelContent').innerHTML = `
        <div class="panel-label">Selected Influence</div>
        <div class="panel-name">${escapeHtml(item.name)}</div>
        <div class="panel-category">
            <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${dotClr};margin-right:5px;vertical-align:middle;flex-shrink:0"></span>
            ${escapeHtml(item.category)} › ${escapeHtml(item.subcategory)}
        </div>

        <div class="panel-label">Effect Size (Cohen's d)</div>
        <div class="score-row">
            <div class="score-big" style="color:${gaugeColor}">${item.score.toFixed(2)}</div>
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
        .replace(/&/g,  '&amp;')
        .replace(/</g,  '&lt;')
        .replace(/>/g,  '&gt;')
        .replace(/"/g,  '&quot;');
}

// ── Go ─────────────────────────────────────────────────────────────────────
init();

// Re-render when theme toggles so chart colors update instantly
document.addEventListener('click', e => {
    if (e.target.closest('#themeToggle')) {
        requestAnimationFrame(() => renderCharts());
    }
});
