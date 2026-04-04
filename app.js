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
        tooltipBg: dark ? '#1a1d27' : '#ffffff',
        tooltipBorder: dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
        tooltipText: dark ? '#e2e8f0' : '#1c1917',
        tickMuted: dark ? '#64748b' : '#78716c',
        tickText: dark ? '#94a3b8' : '#44403c',
        gridZero: dark ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.30)',
        gridLine: dark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)',
        hinge: 'rgba(99,102,241,0.45)',
    };
}

// ── Hattie domain order & colors ────────────────────────────────────────────
// Maps each category to a band index on the scatter Y-axis
const DOMAIN_ORDER = ['Student', 'Home', 'School', 'Curricula', 'Classroom', 'Teacher', 'Teaching'];

// Visually distinct palette per domain
const DOMAIN_COLORS = {
    'Student': 'rgba(99,102,241,0.80)',    // indigo
    'Home': 'rgba(236,72,153,0.80)',    // pink
    'School': 'rgba(245,158,11,0.80)',    // amber
    'Curricula': 'rgba(20,184,166,0.80)',    // teal
    'Classroom': 'rgba(168,85,247,0.80)',    // violet
    'Teacher': 'rgba(239,68,68,0.80)',     // red
    'Teaching': 'rgba(34,197,94,0.80)',     // green
};
const DOMAIN_BORDER = {
    'Student': 'rgba(99,102,241,1)',
    'Home': 'rgba(236,72,153,1)',
    'School': 'rgba(245,158,11,1)',
    'Curricula': 'rgba(20,184,166,1)',
    'Classroom': 'rgba(168,85,247,1)',
    'Teacher': 'rgba(239,68,68,1)',
    'Teaching': 'rgba(34,197,94,1)',
};

function dotColor(category) {
    return DOMAIN_COLORS[category] || 'rgba(148,163,184,0.7)';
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
        const catOk = activeCategory === 'All' || d.category === activeCategory;
        const subOk = activeCategory !== 'Teaching' || activeSubCat === 'All' || d.subcategory === activeSubCat;
        const searchOk = !searchQuery || d.name.toLowerCase().includes(searchQuery);
        return catOk && subOk && searchOk;
    });

    filteredData.sort((a, b) => b.score - a.score);

    document.getElementById('countBadge').textContent =
        `${filteredData.length} influence${filteredData.length !== 1 ? 's' : ''}`;

    renderCharts();
}

// ── Bar color (effect-size based) ──────────────────────────────────────────
function barColor(score) {
    if (score >= 0.4) return 'rgba(34,197,94,0.75)';
    if (score >= 0) return 'rgba(234,179,8,0.65)';
    return 'rgba(239,68,68,0.75)';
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

    // Which domains are actually present in the current filtered set (preserve DOMAIN_ORDER)
    const presentDomains = DOMAIN_ORDER.filter(d => filteredData.some(item => item.category === d));
    const slotOf = Object.fromEntries(presentDomains.map((d, i) => [d, i]));
    const numSlots = presentDomains.length;

    // Seeded jitter: deterministic so dots don't jump on filter change
    const JITTER = 0.30;
    const points = filteredData.map((d, i) => {
        const slot = slotOf[d.category] ?? 0;
        const jitter = (((i * 137.508) % 10) / 10 - 0.5) * 2 * JITTER;
        return { x: d.score, y: slot + jitter };
    });

    const t = chartTheme();

    scatterChartInstance = new Chart(ctx, {
        type: 'scatter',
        data: {
            datasets: [{
                label: 'Influences',
                data: points,
                backgroundColor: filteredData.map(d => dotColor(d.category)),
                pointRadius: 5.5,
                hoverRadius: 8,
                pointHoverBorderColor: '#fff',
                pointHoverBorderWidth: 1.5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 300 },
            onClick: (e, elements) => {
                if (elements.length > 0) updatePanel(filteredData[elements[0].index]);
            },
            scales: {
                y: {
                    min: -0.55,
                    max: numSlots - 1 + 0.55,
                    ticks: {
                        stepSize: 1,
                        color: t.tickText,
                        font: { size: 10, weight: '500' },
                        callback: val => {
                            const r = Math.round(val);
                            return (r >= 0 && r < presentDomains.length) ? presentDomains[r] : '';
                        }
                    },
                    grid: {
                        color: ctx => {
                            const v = ctx.tick?.value;
                            if (Number.isInteger(v)) return t.gridLine;
                            return 'transparent';
                        }
                    },
                    border: { color: 'transparent' }
                },
                x: {
                    title: { display: true, text: 'Effect Size (d)', color: t.tickMuted, font: { size: 11 } },
                    grid: {
                        color: ctx => {
                            const v = ctx.tick?.value;
                            if (v === 0.4) return t.hinge;
                            if (v === 0) return t.gridZero;
                            return t.gridLine;
                        }
                    },
                    ticks: { color: t.tickMuted, font: { size: 11 } },
                    border: { color: 'transparent' }
                }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: t.tooltipBg,
                    borderColor: t.tooltipBorder,
                    bodyColor: t.tooltipText,
                    titleColor: t.tooltipText,
                    borderWidth: 1,
                    callbacks: {
                        title: ctx => filteredData[ctx[0].dataIndex].name,
                        label: ctx => {
                            const item = filteredData[ctx.dataIndex];
                            return `  ${item.category}  ·  d = ${item.score.toFixed(2)}`;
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
    canvas.width = canvas.parentElement.clientWidth - 2;
    canvas.height = filteredData.length * ROW_H;

    // Set explicit x-min so negative bars don't cause blank whitespace at top
    const minScore = filteredData.length ? Math.min(...filteredData.map(d => d.score)) : 0;
    const xMin = minScore < 0 ? Math.floor(minScore * 10) / 10 - 0.05 : undefined;

    const t = chartTheme();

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
            layout: {
                padding: { 
                    left: window.innerWidth < 600 ? 110 : 160, 
                    right: window.innerWidth < 600 ? 16 : 40 
                }
            },
            onClick: (e, elements) => {
                if (elements.length > 0) updatePanel(filteredData[elements[0].index]);
            },
            scales: {
                y: {
                    ticks: { display: false },
                    grid: { display: false },
                    border: { color: 'transparent' }
                },
                x: {
                    min: xMin,
                    ticks: { color: t.tickMuted, font: { size: 10 } },
                    grid: {
                        color: ctx => {
                            const v = ctx.tick?.value;
                            if (v === 0.4) return t.hinge;
                            if (v === 0) return t.gridZero;
                            return t.gridLine;
                        },
                        lineWidth: ctx => (ctx.tick?.value === 0 ? 1.5 : 1)
                    },
                    border: { color: 'transparent' }
                }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: t.tooltipBg,
                    borderColor: t.tooltipBorder,
                    bodyColor: t.tooltipText,
                    borderWidth: 1,
                    callbacks: {
                        label: ctx => {
                            const item = filteredData[ctx.dataIndex];
                            return `  d = ${item.score.toFixed(2)}  •  ${item.subcategory}`;
                        }
                    }
                }
            }
        },
        plugins: [{
            id: 'barLabels',
            afterDraw(chart) {
                const { ctx, scales: { x } } = chart;
                const t = chartTheme();

                ctx.save();
                ctx.font = '500 11px "DM Sans", sans-serif';
                ctx.textBaseline = 'middle';

                // Get the exact pixel of the '0' vertical line
                const zeroX = x.getPixelForValue(0);
                
                // Use DatasetMeta to get exact bounding boxes and positions of the drawn bars
                const meta = chart.getDatasetMeta(0);

                chart.data.datasets[0].data.forEach((val, i) => {
                    const name = chart.data.labels[i];
                    const yPos = meta.data[i].y; // Exact vertical center of the bar

                    // Logic Flip: 
                    // If Positive: Align RIGHT (text ends at ZeroX - padding)
                    // If Negative: Align LEFT (text starts at ZeroX + padding)
                    const isNeg = val < 0;
                    ctx.textAlign = isNeg ? 'left' : 'right';

                    // Force a visible color
                    ctx.fillStyle = t.tickText || (isDark() ? '#ffffff' : '#000000');

                    const padding = 10;
                    const xPos = isNeg ? (zeroX + padding) : (zeroX - padding);

                    // Only draw if we have a valid name and position
                    if (name && !isNaN(yPos)) {
                        // Dynamically calc max width to prevent text from exploding off canvas on tiny screens
                        const maxWidth = isNeg ? (chart.width - xPos - 5) : (xPos - 5);
                        ctx.fillText(name, xPos, yPos, maxWidth > 20 ? maxWidth : undefined);
                    }
                });
                ctx.restore();
            }
        }]

    });
}

// ── Side Panel ─────────────────────────────────────────────────────────────
function updatePanel(item) {
    selectedItem = item;
    const hinge = 0.4;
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

    const gaugePct = Math.max(0, Math.min(100, ((item.score + 1) / (maxRange + 1)) * 100));
    const gaugeColor = item.score >= hinge ? '#22c55e' : item.score >= 0 ? '#eab308' : '#ef4444';
    const domainColor = DOMAIN_BORDER[item.category] || '#6366f1';

    const descBlock = item.description
        ? `<div class="panel-description visible">${escapeHtml(item.description)}</div>`
        : '';

    document.getElementById('panelContent').innerHTML = `
        <div class="panel-label">Selected Influence</div>
        <div class="panel-name">${escapeHtml(item.name)}</div>
        <div class="panel-category">
            <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${domainColor};margin-right:5px;vertical-align:middle;flex-shrink:0"></span>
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
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// ── Go ─────────────────────────────────────────────────────────────────────
init();

// Re-render charts when theme changes so colors update immediately
document.addEventListener('click', e => {
    if (e.target.closest('#themeToggle')) {
        requestAnimationFrame(() => renderCharts());
    }
});
