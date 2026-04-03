// ── State ──────────────────────────────────────────────────────────────────
let allData = [];
let filteredData = [];
let barChartInstance = null;
let scatterChartInstance = null;
let activeCategory = 'All';
let activeSubCat = 'All';
let searchQuery = '';
let selectedItem = null;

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

    // theme toggle
    document.getElementById('themeToggle').addEventListener('click', () => {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        if (isDark) {
            document.documentElement.removeAttribute('data-theme');
        } else {
            document.documentElement.setAttribute('data-theme', 'dark');
        }
        renderCharts();
        if (selectedItem) updatePanel(selectedItem);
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
function isDarkTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
}
function barColor(score) {
    if (score >= 0.4)  return isDarkTheme() ? 'rgba(34,197,94,0.75)' : 'rgba(16,185,129,0.85)';
    if (score >= 0)    return isDarkTheme() ? 'rgba(234,179,8,0.65)' : 'rgba(245,158,11,0.85)';
    return isDarkTheme() ? 'rgba(239,68,68,0.75)' : 'rgba(244,63,94,0.85)';
}
function dotColor(score) {
    if (score >= 0.4)  return isDarkTheme() ? 'rgba(34,197,94,0.7)' : 'rgba(16,185,129,0.8)';
    if (score >= 0)    return isDarkTheme() ? 'rgba(234,179,8,0.6)' : 'rgba(245,158,11,0.8)';
    return isDarkTheme() ? 'rgba(239,68,68,0.7)' : 'rgba(244,63,94,0.8)';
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
            animation: { duration: 1000, easing: 'easeOutQuart' },
            onClick: (e, elements) => {
                if (elements.length > 0) {
                    updatePanel(filteredData[elements[0].index]);
                }
            },
            scales: {
                y: { display: false },
                x: {
                    title: { display: true, text: 'Effect Size (d)', color: '#6b7280', font: { size: 11 } },
                    grid: {
                        color: ctx => {
                            const v = ctx.tick?.value;
                            const alpha1 = isDarkTheme() ? '0.08' : '0.08';
                            const alpha2 = isDarkTheme() ? '0.04' : '0.04';
                            const baseC = isDarkTheme() ? '255,255,255' : '0,0,0';
                            if (v === 0.4) return isDarkTheme() ? 'rgba(99,102,241,0.5)' : 'rgba(79,70,229,0.3)';
                            if (v === 0)   return `rgba(${baseC},${alpha1})`;
                            return `rgba(${baseC},${alpha2})`;
                        }
                    },
                    ticks: { color: '#6b7280', font: { size: 11 } },
                    border: { color: 'transparent' }
                }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: isDarkTheme() ? '#1a1d27' : '#ffffff',
                    titleColor: isDarkTheme() ? '#e2e8f0' : '#1f2937',
                    bodyColor: isDarkTheme() ? '#e2e8f0' : '#1f2937',
                    borderColor: isDarkTheme() ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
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
            animation: { duration: 1000, easing: 'easeOutQuart' },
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
                        color: '#6b7280',
                        padding: 4
                    },
                    grid: { display: false },
                    border: { color: 'transparent' }
                },
                x: {
                    ticks: { color: '#6b7280', font: { size: 10 } },
                    grid: {
                        color: ctx => {
                            const v = ctx.tick?.value;
                            const alpha1 = isDarkTheme() ? '0.08' : '0.08';
                            const alpha2 = isDarkTheme() ? '0.04' : '0.04';
                            const baseC = isDarkTheme() ? '255,255,255' : '0,0,0';
                            if (v === 0.4) return isDarkTheme() ? 'rgba(99,102,241,0.4)' : 'rgba(79,70,229,0.2)';
                            if (v === 0)   return `rgba(${baseC},${alpha1})`;
                            return `rgba(${baseC},${alpha2})`;
                        }
                    },
                    border: { color: 'transparent' }
                }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: isDarkTheme() ? '#1a1d27' : '#ffffff',
                    titleColor: isDarkTheme() ? '#e2e8f0' : '#1f2937',
                    bodyColor: isDarkTheme() ? '#e2e8f0' : '#1f2937',
                    borderColor: isDarkTheme() ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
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
    const gaugeColor = item.score >= hinge ? (isDarkTheme()?'#22c55e':'#10b981') : item.score >= 0 ? (isDarkTheme()?'#eab308':'#f59e0b') : (isDarkTheme()?'#ef4444':'#f43f5e');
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
