/* =========================================================================
   report-pdf.js · Motor de Gráficas (Chart.js) y Dosier PDF (pdfmake)
   ========================================================================= */

const PDF_COLORS = {
    navy: '#0F273B',
    blue: '#2B6EA1',
    sky: '#5B9BD5',
    red: '#C93629',
    ok: '#15803D',
    okBg: '#DCFCE7',
    warn: '#B45309',
    warnBg: '#FEF3C7',
    errBg: '#FEE2E2',
    grayBg: '#F4F6F9',
    border: '#CBD5E1',
    muted: '#5A6B7C',
    text: '#1E293B'
};

// Plugin de fondo blanco para exportar gráficas nítidas al PDF
const whiteBgPlugin = {
    id: 'whiteBg',
    beforeDraw(chart) {
        const ctx = chart.ctx;
        ctx.save();
        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, chart.width, chart.height);
        ctx.restore();
    }
};

function fNum(v, d = 2) {
    const n = parseFloat(v);
    if (isNaN(n)) return '--';
    return n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}

function fUsd(v) {
    return '$' + fNum(v || 0, 2);
}

function fDate(dt) {
    if (!dt) return '--';
    if (dt.length === 10) {
        const [y, m, d] = dt.split('-');
        return `${d}/${m}/${y}`;
    }
    const [datePart, timePart] = dt.split('T');
    if (!datePart) return dt;
    const [y, m, d] = datePart.split('-');
    return `${d}/${m}/${y} ${(timePart || '').slice(0, 5)}`;
}

function diffHrsLocal(ini, fin) {
    if (!ini || !fin) return null;
    const a = new Date(ini).getTime(), b = new Date(fin).getTime();
    if (isNaN(a) || isNaN(b) || b < a) return null;
    return (b - a) / 3600000;
}

/* ---------- 1. CONFIGURACIONES DE LAS 6 GRAFICAS ---------- */
window.buildChartConfigs = function (payload, forPdf = false) {
    const { fields, settings, state, calc } = payload;
    const anim = forPdf ? false : { duration: 400 };
    const fontSz = forPdf ? 12 : 10;

    // 1. Distribución de Estadía
    const hAmarre = calc.amarre || 0;
    const hPreDesc = Math.max(0, (diffHrsLocal(fields.h_finAmarre, fields.h_iniDescarga) || 0));
    const hDescNeta = calc.hrsNetas || 0;
    const hParadas = calc.paradasDesc || 0;
    const hPostDesc = Math.max(0, (diffHrsLocal(fields.h_finDescarga, fields.h_iniDesamarre) || 0));
    const hDesam = (calc.desamarre || 0) + Math.max(0, (diffHrsLocal(fields.h_finDesamarre, fields.h_zarpe) || 0));

    const estadia = {
        type: 'bar',
        data: {
            labels: ['Amarre', 'Conex./Pruebas/Aduana', 'Descarga Neta', 'Paradas Desc.', 'Blowing/Descon.', 'Desamarre/Zarpe'],
            datasets: [{
                label: 'Horas',
                data: [+hAmarre.toFixed(2), +hPreDesc.toFixed(2), +hDescNeta.toFixed(2), +hParadas.toFixed(2), +hPostDesc.toFixed(2), +hDesam.toFixed(2)],
                backgroundColor: ['#2B6EA1', '#64748B', '#15803D', '#C93629', '#D97706', '#0F273B'],
                borderRadius: 5
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: !forPdf,
            maintainAspectRatio: false,
            animation: anim,
            plugins: { legend: { display: false } },
            scales: {
                x: { title: { display: true, text: 'Horas', font: { size: fontSz } }, ticks: { font: { size: fontSz } } },
                y: { ticks: { font: { size: fontSz } } }
            }
        },
        plugins: forPdf ? [whiteBgPlugin] : []
    };

    // 2. Tanques 502 / 503 / 504
    const tks = ['502', '503', '504'];
    const tanques = {
        type: 'bar',
        data: {
            labels: tks.map(id => `TK-${id} (${calc.tankDetails[id].finPct || '0'}%)`),
            datasets: [
                { label: 'Inicial (TM)', data: tks.map(id => +(parseFloat(calc.tankDetails[id].iniTon) || 0).toFixed(1)), backgroundColor: '#94A3B8', borderRadius: 4 },
                { label: 'Final (TM)', data: tks.map(id => +(parseFloat(calc.tankDetails[id].finTon) || 0).toFixed(1)), backgroundColor: '#2B6EA1', borderRadius: 4 }
            ]
        },
        options: {
            responsive: !forPdf,
            maintainAspectRatio: false,
            animation: anim,
            plugins: { legend: { position: 'bottom', labels: { font: { size: fontSz } } } },
            scales: {
                y: { beginAtZero: true, title: { display: true, text: 'TM', font: { size: fontSz } }, ticks: { font: { size: fontSz } } },
                x: { ticks: { font: { size: fontSz } } }
            }
        },
        plugins: forPdf ? [whiteBgPlugin] : []
    };

    // 3. Rendimiento de Flujo vs Metas
    const flujo = {
        type: 'bar',
        data: {
            labels: ['Meta Interna', 'Flujo Real', 'Ratio Contr. Real', 'Ratio Contrato'],
            datasets: [{
                label: 'Ton/h',
                data: [200, +(calc.flujo || 0).toFixed(2), +(calc.ratio || 0).toFixed(2), calc.ratioContrMeta || 345],
                backgroundColor: ['#94A3B8', (calc.flujo || 0) >= 200 ? '#15803D' : '#C93629', '#2B6EA1', '#0F273B'],
                borderRadius: 5
            }]
        },
        options: {
            responsive: !forPdf,
            maintainAspectRatio: false,
            animation: anim,
            plugins: { legend: { display: false } },
            scales: {
                y: { beginAtZero: true, title: { display: true, text: 'Ton/h', font: { size: fontSz } }, ticks: { font: { size: fontSz } } },
                x: { ticks: { font: { size: fontSz } } }
            }
        },
        plugins: forPdf ? [whiteBgPlugin] : []
    };

    // 4. Holgura de Boyas vs Límite 52 mm
    const bA = state.boyas.ANTES, bD = state.boyas.DESPUES;
    const maxBoya = (set, n) => {
        if (!set || set.estado === 'PENDIENTE') return 0;
        return Math.max(parseFloat(set.boyas[n].holgDer) || 0, parseFloat(set.boyas[n].holgIzq) || 0);
    };
    const boyas = {
        type: 'bar',
        data: {
            labels: ['Boya N.º 1', 'Boya N.º 2', 'Boya N.º 3', 'Boya N.º 4'],
            datasets: [
                { label: 'Máx. ANTES (mm)', data: ['1', '2', '3', '4'].map(n => maxBoya(bA, n)), backgroundColor: '#5B9BD5', borderRadius: 4 },
                { label: 'Máx. DESPUÉS (mm)', data: ['1', '2', '3', '4'].map(n => maxBoya(bD, n)), backgroundColor: '#0F273B', borderRadius: 4 },
                { type: 'line', label: 'Límite Crítico (52 mm)', data: [52, 52, 52, 52], borderColor: '#C93629', borderWidth: 2, borderDash: [6, 4], pointRadius: 0 }
            ]
        },
        options: {
            responsive: !forPdf,
            maintainAspectRatio: false,
            animation: anim,
            plugins: { legend: { position: 'bottom', labels: { font: { size: fontSz } } } },
            scales: {
                y: { beginAtZero: true, suggestedMax: 60, title: { display: true, text: 'mm', font: { size: fontSz } }, ticks: { font: { size: fontSz } } },
                x: { ticks: { font: { size: fontSz } } }
            }
        },
        plugins: forPdf ? [whiteBgPlugin] : []
    };

    // 5. Composición Financiera (USD)
    const finanzas = {
        type: 'bar',
        data: {
            labels: ['Reconocido SSPC', 'Directo MCB', 'Sobreestadía Final'],
            datasets: [{
                label: 'USD sin IGV',
                data: [
                    +(calc.liquidacion.totalSSPC || 0).toFixed(2),
                    +(calc.liquidacion.totalMCB || 0).toFixed(2),
                    +(calc.sobreestadia.pagoFinalUsd || 0).toFixed(2)
                ],
                backgroundColor: ['#0F273B', '#2B6EA1', '#C93629'],
                borderRadius: 5
            }]
        },
        options: {
            responsive: !forPdf,
            maintainAspectRatio: false,
            animation: anim,
            plugins: { legend: { display: false } },
            scales: {
                y: { beginAtZero: true, title: { display: true, text: 'USD', font: { size: fontSz } }, ticks: { font: { size: fontSz } } },
                x: { ticks: { font: { size: fontSz } } }
            }
        },
        plugins: forPdf ? [whiteBgPlugin] : []
    };

    // 6. Histórico Anual APN
    const apnArr = settings.apnData || [];
    const apn = {
        type: 'bar',
        data: {
            labels: apnArr.map(r => r.mes.slice(0, 3)),
            datasets: [
                { label: 'Granel Líquido (TM)', data: apnArr.map(r => +(parseFloat(r.tm) || 0).toFixed(0)), backgroundColor: '#2B6EA1', yAxisID: 'y', borderRadius: 3 },
                { type: 'line', label: 'N.º Naves', data: apnArr.map(r => parseInt(r.naves) || 0), borderColor: '#C93629', backgroundColor: '#C93629', borderWidth: 2, yAxisID: 'y1', tension: 0.25 }
            ]
        },
        options: {
            responsive: !forPdf,
            maintainAspectRatio: false,
            animation: anim,
            plugins: { legend: { position: 'bottom', labels: { font: { size: fontSz } } } },
            scales: {
                y: { beginAtZero: true, position: 'left', title: { display: true, text: 'TM', font: { size: fontSz } }, ticks: { font: { size: fontSz } } },
                y1: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false }, suggestedMax: 5, ticks: { stepSize: 1, font: { size: fontSz } } },
                x: { ticks: { font: { size: fontSz } } }
            }
        },
        plugins: forPdf ? [whiteBgPlugin] : []
    };

    return { estadia, tanques, flujo, boyas, finanzas, apn };
};

function renderChartToPng(config, width = 760, height = 320) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const ch = new Chart(ctx, config);
    const url = ch.toBase64Image('image/png', 1.0);
    ch.destroy();
    return url;
}

/* ---------- 2. CONSTRUCTOR DE TABLAS Y SECCIONES PDF ---------- */
function secTitle(numTxt, title) {
    return {
        margin: [0, 10, 0, 6],
        table: {
            widths: [24, '*'],
            body: [[
                { text: numTxt, color: '#FFFFFF', bold: true, fontSize: 9, alignment: 'center', fillColor: PDF_COLORS.red, margin: [0, 3, 0, 3] },
                { text: title.toUpperCase(), color: PDF_COLORS.navy, bold: true, fontSize: 10.5, fillColor: PDF_COLORS.grayBg, margin: [6, 3, 4, 3] }
            ]]
        },
        layout: 'noBorders'
    };
}

function kpiCard(label, value, sub, accent = PDF_COLORS.blue) {
    return {
        stack: [
            { text: label.toUpperCase(), fontSize: 7, bold: true, color: PDF_COLORS.muted },
            { text: value, fontSize: 13.5, bold: true, color: accent, margin: [0, 2, 0, 1] },
            { text: sub, fontSize: 7.2, color: PDF_COLORS.muted }
        ],
        fillColor: '#F8FAFC',
        margin: [6, 6, 6, 6]
    };
}

function cleanTableLayout() {
    return {
        hLineWidth: (i, node) => (i === 0 || i === 1 || i === node.table.body.length) ? 0.8 : 0.4,
        vLineWidth: () => 0,
        hLineColor: (i) => i <= 1 ? PDF_COLORS.navy : PDF_COLORS.border,
        paddingLeft: () => 5,
        paddingRight: () => 5,
        paddingTop: () => 4,
        paddingBottom: () => 4
    };
}

function th(text, align = 'left') {
    return { text, bold: true, fontSize: 8, color: '#FFFFFF', fillColor: PDF_COLORS.navy, alignment: align };
}
function td(text, align = 'left', bold = false, color = PDF_COLORS.text, fill = null) {
    const cell = { text: String(text === undefined || text === null ? '--' : text), fontSize: 8, alignment: align, bold, color };
    if (fill) cell.fillColor = fill;
    return cell;
}

function buildBoyaTableBlock(label, faseObj, criteriosDef) {
    if (!faseObj) return { text: '' };
    if (faseObj.estado === 'PENDIENTE') {
        return {
            margin: [0, 4, 0, 8],
            table: {
                widths: ['*'],
                body: [[{ text: `INSPECCIÓN "${label}": PENDIENTE DE MANTENIMIENTO MECÁNICO. ${faseObj.nota || ''}`, fontSize: 8.5, bold: true, color: PDF_COLORS.warn, fillColor: PDF_COLORS.warnBg, margin: [6, 5, 6, 5] }]]
            },
            layout: 'noBorders'
        };
    }

    const head = [th('Boya'), th('Holg. Der (mm)', 'center'), th('Holg. Izq (mm)', 'center'), th('Estado Criterios', 'center'), th('Observaciones / Acción Correctiva')];
    const rows = [head];
    ['1', '2', '3', '4'].forEach((n, idx) => {
        const b = faseObj.boyas[n];
        const obsList = [];
        b.criterios.forEach((st, ci) => { if (st === 'OBS' && criteriosDef[ci]) obsList.push(criteriosDef[ci].label); });
        const dVal = parseFloat(b.holgDer) || 0, iVal = parseFloat(b.holgIzq) || 0;
        const maxV = Math.max(dVal, iVal);
        const fill = idx % 2 === 1 ? PDF_COLORS.grayBg : null;
        const obsTxt = (b.obs ? b.obs : (obsList.length ? 'OBS en: ' + obsList.join(', ') : 'Sin observaciones.')) + (b.accion ? `\nAcción: ${b.accion}` : '');
        rows.push([
            td(`N.º ${n}`, 'center', true, PDF_COLORS.navy, fill),
            td(b.holgDer || '--', 'center', dVal >= 52, dVal >= 52 ? PDF_COLORS.red : PDF_COLORS.text, dVal >= 52 ? PDF_COLORS.errBg : fill),
            td(b.holgIzq || '--', 'center', iVal >= 52, iVal >= 52 ? PDF_COLORS.red : PDF_COLORS.text, iVal >= 52 ? PDF_COLORS.errBg : fill),
            td(obsList.length ? `${obsList.length} OBS` : '17/17 OK', 'center', true, obsList.length ? PDF_COLORS.warn : PDF_COLORS.ok, obsList.length ? PDF_COLORS.warnBg : PDF_COLORS.okBg),
            td(obsTxt, 'left', false, PDF_COLORS.text, fill)
        ]);
    });

    return {
        margin: [0, 4, 0, 8],
        stack: [
            { text: `INSPECCIÓN "${label}" · Fecha: ${fDate(faseObj.fecha)} (${faseObj.hora || '--'}) · Sup: ${faseObj.supervisor || '--'} · Apoyo MCB: ${faseObj.apoyo || '--'}${faseObj.estado === 'HEREDADA' ? ' [HEREDADA]' : ''}`, fontSize: 8, bold: true, color: PDF_COLORS.navy, margin: [0, 0, 0, 3] },
            faseObj.nota ? { text: `Nota: ${faseObj.nota}`, fontSize: 7.5, italics: true, color: PDF_COLORS.muted, margin: [0, 0, 0, 3] } : {},
            { table: { headerRows: 1, widths: [38, 56, 56, 62, '*'], body: rows }, layout: cleanTableLayout() }
        ]
    };
}

/* ---------- 3. GENERACION DEL DOCUMENTO COMPLETO ---------- */
window.ejecutarGeneracionPDF = function () {
    if (typeof pdfMake === 'undefined' || typeof Chart === 'undefined') {
        showToast('⚠️ Faltan librerías (verifica tu conexión a internet)');
        return;
    }
    const btn = document.getElementById('btnGenPdf');
    btn.disabled = true;
    btn.textContent = '⏳ Generando gráficas y PDF...';

    setTimeout(() => {
        try {
            const payload = window.getReportPayload();
            const { fields, settings, state, defs, calc } = payload;

            // Renderizar las 6 gráficas en PNG de alta resolución
            const cfgs = window.buildChartConfigs(payload, true);
            const imgs = {
                estadia: renderChartToPng(cfgs.estadia, 780, 290),
                tanques: renderChartToPng(cfgs.tanques, 520, 300),
                flujo: renderChartToPng(cfgs.flujo, 520, 300),
                boyas: renderChartToPng(cfgs.boyas, 780, 280),
                finanzas: renderChartToPng(cfgs.finanzas, 780, 270),
                apn: renderChartToPng(cfgs.apn, 780, 290)
            };

            const hasLogo = settings.logoDataUrl && settings.logoDataUrl.startsWith('data:image/');
            const buqueTxt = fields.buque || 'BUQUE TANQUE H2SO4';
            const opTxt = fields.opNumero || 'S/N';
            const estadoTxt = fields.estadoInforme || 'PRELIMINAR';

            // Cronograma consolidado
            const cronoRows = [[th('Cód.'), th('Actividad / Evento'), th('Inicio', 'center'), th('Término', 'center'), th('Duración', 'right')]];
            const pushGrp = (titulo, arr) => {
                cronoRows.push([{ text: titulo, colSpan: 5, bold: true, fontSize: 8, color: PDF_COLORS.blue, fillColor: '#E8F1F8' }, {}, {}, {}, {}]);
                arr.forEach((a, idx) => {
                    const v = state.actividades[a.id] || { ini: '', fin: '', estado: 'PENDIENTE' };
                    const h = diffHrsLocal(v.ini, v.fin);
                    const fill = idx % 2 === 1 ? PDF_COLORS.grayBg : null;
                    cronoRows.push([
                        td(a.cod, 'center', true, PDF_COLORS.navy, fill),
                        td(a.label, 'left', false, PDF_COLORS.text, fill),
                        td(v.estado === 'REALIZADO' ? fDate(v.ini) : v.estado, 'center', false, PDF_COLORS.text, fill),
                        td(v.estado === 'REALIZADO' ? fDate(v.fin) : '--', 'center', false, PDF_COLORS.text, fill),
                        td(h !== null ? h.toFixed(2) + ' h' : '--', 'right', true, PDF_COLORS.navy, fill)
                    ]);
                });
            };
            pushGrp('1. ACTIVIDADES PRE-OPERATIVAS', defs.ACTIVIDADES_DEF.pre);
            pushGrp('2. ACTIVIDADES OPERATIVAS', defs.ACTIVIDADES_DEF.op);
            if (state.pruebas.length) {
                cronoRows.push([{ text: 'PRUEBAS DE ESTANQUEIDAD', colSpan: 5, bold: true, fontSize: 8, color: PDF_COLORS.blue, fillColor: '#E8F1F8' }, {}, {}, {}, {}]);
                state.pruebas.forEach((p, i) => {
                    const h = diffHrsLocal(p.ini, p.fin);
                    cronoRows.push([
                        td(`P${i + 1}`, 'center', true),
                        td(`${p.tramo} (${p.presion} Bar · ${p.resultado})${p.obs ? ' — ' + p.obs : ''}`),
                        td(fDate(p.ini), 'center'),
                        td(fDate(p.fin), 'center'),
                        td(h !== null ? h.toFixed(2) + ' h' : '--', 'right', true, p.resultado === 'SATISFACTORIA' ? PDF_COLORS.ok : PDF_COLORS.red)
                    ]);
                });
            }
            if (state.paradas.length) {
                cronoRows.push([{ text: 'PARADAS Y DEMORAS REGISTRADAS', colSpan: 5, bold: true, fontSize: 8, color: PDF_COLORS.red, fillColor: PDF_COLORS.errBg }, {}, {}, {}, {}]);
                state.paradas.forEach((p, i) => {
                    const h = diffHrsLocal(p.ini, p.fin);
                    cronoRows.push([
                        td(`D${i + 1}`, 'center', true, PDF_COLORS.red),
                        td(`${p.motivo} [${p.tipo} · Imputable ${p.imputablePct}%]`),
                        td(fDate(p.ini), 'center'),
                        td(fDate(p.fin), 'center'),
                        td(h !== null ? h.toFixed(2) + ' h' : '--', 'right', true, PDF_COLORS.red)
                    ]);
                });
            }
            pushGrp('3. ACTIVIDADES POST-OPERATIVAS', defs.ACTIVIDADES_DEF.post);

            // Tanques tabla
            const tkRows = [[th('Tanque'), th('Inicial (TM)', 'right'), th('Inicial (%)', 'right'), th('Final (TM)', 'right'), th('Final (%)', 'right'), th('Recibido (TM)', 'right')]];
            ['502', '503', '504'].forEach((id, idx) => {
                const d = calc.tankDetails[id];
                const fill = idx % 2 === 1 ? PDF_COLORS.grayBg : null;
                tkRows.push([
                    td(`TANQUE ${id}`, 'left', true, PDF_COLORS.navy, fill),
                    td(d.iniTon ? fNum(d.iniTon, 3) : '--', 'right', false, PDF_COLORS.text, fill),
                    td(d.iniPct ? d.iniPct + '%' : '--', 'right', false, PDF_COLORS.text, fill),
                    td(d.finTon ? fNum(d.finTon, 3) : '--', 'right', false, PDF_COLORS.text, fill),
                    td(d.finPct ? d.finPct + '%' : '--', 'right', parseFloat(d.finPct) >= 98, parseFloat(d.finPct) >= 98 ? PDF_COLORS.warn : PDF_COLORS.text, fill),
                    td(fNum(d.rec, 3), 'right', true, PDF_COLORS.navy, fill)
                ]);
            });
            tkRows.push([td('Receptor 5552-501'), td('--', 'right'), td('--', 'right'), td('--', 'right'), td('--', 'right'), td(fNum(calc.auxRec, 3), 'right', true)]);
            tkRows.push([td('Enterrado 5500-501', 'left', false, PDF_COLORS.text, PDF_COLORS.grayBg), td('--', 'right', false, PDF_COLORS.text, PDF_COLORS.grayBg), td('--', 'right', false, PDF_COLORS.text, PDF_COLORS.grayBg), td('--', 'right', false, PDF_COLORS.text, PDF_COLORS.grayBg), td('--', 'right', false, PDF_COLORS.text, PDF_COLORS.grayBg), td(fNum(calc.auxEnt, 3), 'right', true, PDF_COLORS.text, PDF_COLORS.grayBg)]);
            tkRows.push([td('Tanque Desgasificador'), td('--', 'right'), td('--', 'right'), td('--', 'right'), td('--', 'right'), td(fNum(calc.auxDes, 3), 'right', true)]);
            tkRows.push([
                { text: 'TOTAL RECIBIDO TERMINAL', colSpan: 5, bold: true, fontSize: 8.5, color: '#FFFFFF', fillColor: PDF_COLORS.navy, alignment: 'right' },
                {}, {}, {}, {},
                { text: fNum(calc.totalRec, 3) + ' TM', bold: true, fontSize: 8.5, color: '#FFFFFF', fillColor: PDF_COLORS.navy, alignment: 'right' }
            ]);

            // Fotos Anexo 1 en cuadrícula 2 columnas
            const loadedFotos = state.fotos.filter(f => f.dataUrl && f.dataUrl.startsWith('data:image/'));
            const photoRows = [];
            for (let i = 0; i < loadedFotos.length; i += 2) {
                const pair = [loadedFotos[i], loadedFotos[i + 1]];
                photoRows.push(pair.map((f, offset) => {
                    if (!f) return { text: '' };
                    return {
                        margin: [4, 4, 4, 8],
                        stack: [
                            { image: f.dataUrl, fit: [242, 165], alignment: 'center' },
                            { text: `FIGURA ${i + offset + 1}. ${f.titulo}`, fontSize: 8, bold: true, color: PDF_COLORS.navy, alignment: 'center', margin: [0, 4, 0, 0] }
                        ]
                    };
                }));
            }

            // SSOMA checks tabla
            const ssomaRows = [[th('Control SSOMA / Operacional'), th('Estado', 'center')]];
            defs.SSOMA_ITEMS.forEach((it, idx) => {
                const ok = state.ssomaChecks[it.id] !== false;
                const fill = idx % 2 === 1 ? PDF_COLORS.grayBg : null;
                ssomaRows.push([td(it.label, 'left', false, PDF_COLORS.text, fill), td(ok ? 'CUMPLIDO' : 'PENDIENTE', 'center', true, ok ? PDF_COLORS.ok : PDF_COLORS.red, ok ? PDF_COLORS.okBg : PDF_COLORS.errBg)]);
            });

            // APN tabla
            const apnRows = [[th('Mes'), th('Total Naves', 'center'), th('Granel Líquido (TM)', 'right'), th('Total (TM)', 'right')]];
            let totApnNaves = 0, totApnTm = 0;
            (settings.apnData || []).forEach((r, idx) => {
                const n = parseInt(r.naves) || 0, t = parseFloat(r.tm) || 0;
                totApnNaves += n; totApnTm += t;
                const fill = idx % 2 === 1 ? PDF_COLORS.grayBg : null;
                apnRows.push([td(r.mes, 'left', true, PDF_COLORS.navy, fill), td(n, 'center', false, PDF_COLORS.text, fill), td(fNum(t, 3), 'right', false, PDF_COLORS.text, fill), td(fNum(t, 3), 'right', true, PDF_COLORS.navy, fill)]);
            });
            apnRows.push([
                { text: 'ACUMULADO ANUAL 2026', bold: true, fontSize: 8.5, color: '#FFFFFF', fillColor: PDF_COLORS.navy },
                { text: String(totApnNaves), bold: true, fontSize: 8.5, color: '#FFFFFF', fillColor: PDF_COLORS.navy, alignment: 'center' },
                { text: fNum(totApnTm, 3), bold: true, fontSize: 8.5, color: '#FFFFFF', fillColor: PDF_COLORS.navy, alignment: 'right' },
                { text: fNum(totApnTm, 3) + ' TM', bold: true, fontSize: 8.5, color: '#FFFFFF', fillColor: PDF_COLORS.navy, alignment: 'right' }
            ]);

            // Sobreestadía y Liquidación tablas
            const s = calc.sobreestadia, l = calc.liquidacion;
            const sobRows = [
                [th('Concepto de Sobreestadía (' + (fields.contrato || 'CONTRATO') + ')'), th('Referencia / Detalle'), th('Valor', 'right')],
                [td('Operación Bruta (Desconexión − NOR)'), td(`${fDate(fields.h_nor)} → ${fDate(fields.h_desconexion)}`), td(`${s.opBrutaDias.toFixed(2)} días`, 'right', true)],
                [td('Descuento Pre-descarga', 'left', false, PDF_COLORS.text, PDF_COLORS.grayBg), td(fields.f_descuentoTipo, 'left', false, PDF_COLORS.text, PDF_COLORS.grayBg), td(`-${s.descPreDias.toFixed(2)} días`, 'right', true, PDF_COLORS.text, PDF_COLORS.grayBg)],
                [td('Operación Neta (6)'), td('Operación Bruta − Descuento'), td(`${s.opNetaDias.toFixed(2)} días`, 'right', true)],
                [td('Días Plancha Contratados · LD (7)', 'left', false, PDF_COLORS.text, PDF_COLORS.grayBg), td(`BL ${fNum(calc.tonBL, 3)} / (${calc.ratioContrMeta} × 24)`, 'left', false, PDF_COLORS.text, PDF_COLORS.grayBg), td(`${s.ldDias.toFixed(2)} días`, 'right', true, PDF_COLORS.text, PDF_COLORS.grayBg)],
                [td('Sobreestadía Bruta (8)'), td(`Tarifa contractual: ${fUsd(s.tarifaSob)}/día`), td(`${s.sobDias.toFixed(2)} d · ${fUsd(s.sobBrutoUsd)}`, 'right', true, PDF_COLORS.navy)],
                [td('Descuentos Imputables a Nave', 'left', false, PDF_COLORS.text, PDF_COLORS.grayBg), td(`${s.paradasCalc.length} evento(s) registrados`, 'left', false, PDF_COLORS.text, PDF_COLORS.grayBg), td(`-${s.impDias.toFixed(2)} d · -${fUsd(s.impUsd)}`, 'right', true, PDF_COLORS.ok, PDF_COLORS.grayBg)],
                [
                    { text: 'PAGO FINAL SOBREESTADÍA', colSpan: 2, bold: true, fontSize: 9, color: '#FFFFFF', fillColor: PDF_COLORS.red },
                    {},
                    { text: fUsd(s.pagoFinalUsd) + ' USD', bold: true, fontSize: 9.5, color: '#FFFFFF', fillColor: PDF_COLORS.red, alignment: 'right' }
                ]
            ];

            const liqRows = [
                [th('Servicio Portuario'), th('Recurso / Referencia'), th('Cant./Tiempo', 'center'), th('Subtotal USD', 'right')],
                [{ text: 'RECONOCIDO POR SSPC (SIN IGV)', colSpan: 4, bold: true, fontSize: 8, color: PDF_COLORS.blue, fillColor: '#E8F1F8' }, {}, {}, {}],
                [td('Remolcador amarre y desamarre'), td(fields.f_remRec || 'Remolcador'), td(`${fields.f_remCant || 0} man.`, 'center'), td(fUsd(l.subRem), 'right', true)],
                [td('Gavieros + lancha amarre/desam.'), td('2da adenda'), td(`${fields.f_gavCant || 0} man.`, 'center'), td(fUsd(l.subGav), 'right', true)],
                [td('Practicaje + lancha'), td(fields.f_pracRec || 'Práctico'), td(`${fields.f_pracCant || 0} man.`, 'center'), td(fUsd(l.subPrac), 'right', true)],
                [td('Stand-by Remolcador'), td(`${fDate(fields.f_sbIni)} → ${fDate(fields.f_sbFin)}`), td(`${fields.f_sbRemDias || 0} d`, 'center'), td(fUsd(l.subSbRem), 'right', true)],
                [td('Stand-by Práctico'), td(`${fDate(fields.f_sbIni)} → ${fDate(fields.f_sbFin)}`), td(`${fields.f_sbPracDias || 0} d`, 'center'), td(fUsd(l.subSbPrac), 'right', true)],
                [td('Lancha Operación (Alhena)'), td(`${fDate(fields.f_lanIni)} → ${fDate(fields.f_lanFin)}`), td(`${fields.f_lanDias || 0} d / ${fields.f_lanExc || 0} h`, 'center'), td(fUsd(l.subLancha), 'right', true)],
                [{ text: 'SUBTOTAL RECONOCIDO SSPC', colSpan: 3, bold: true, fontSize: 8, alignment: 'right', fillColor: PDF_COLORS.grayBg }, {}, {}, td(fUsd(l.totalSSPC), 'right', true, PDF_COLORS.navy, PDF_COLORS.grayBg)],
                [{ text: 'SERVICIO DIRECTO MCB (SIN IGV)', colSpan: 4, bold: true, fontSize: 8, color: PDF_COLORS.blue, fillColor: '#E8F1F8' }, {}, {}, {}],
                [td('Despliegue y enrollado + lancha'), td('3ra adenda'), td(`${fields.f_despCant || 0} man.`, 'center'), td(fUsd(l.subDesp), 'right', true)],
                [td('Conexión y desconexión'), td('Cuadrilla maniobristas'), td(`${fields.f_conCant || 0} man.`, 'center'), td(fUsd(l.subCon), 'right', true)],
                [td('Maniobristas operación (2 pers.)'), td(`${fDate(fields.f_manIni)} → ${fDate(fields.f_manFin)}`), td(`${l.manHrs.toFixed(2)} h`, 'center'), td(fUsd(l.subMan), 'right', true)],
                [{ text: 'SUBTOTAL DIRECTO MCB', colSpan: 3, bold: true, fontSize: 8, alignment: 'right', fillColor: PDF_COLORS.grayBg }, {}, {}, td(fUsd(l.totalMCB), 'right', true, PDF_COLORS.navy, PDF_COLORS.grayBg)],
                [
                    { text: 'TOTAL LIQUIDACIÓN PORTUARIA (SIN IGV)', colSpan: 3, bold: true, fontSize: 9, color: '#FFFFFF', fillColor: PDF_COLORS.navy, alignment: 'right' },
                    {}, {},
                    { text: fUsd(l.totalPuerto) + ' USD', bold: true, fontSize: 9.5, color: '#FFFFFF', fillColor: PDF_COLORS.navy, alignment: 'right' }
                ]
            ];

            const docDefinition = {
                pageSize: 'A4',
                pageMargins: [32, 52, 32, 42],
                header: (currentPage) => {
                    if (currentPage === 1) return null;
                    return {
                        margin: [32, 14, 32, 0],
                        columns: [
                            hasLogo ? { image: settings.logoDataUrl, fit: [85, 22] } : { text: 'MARCOBRE · MINA JUSTA', bold: true, fontSize: 9, color: PDF_COLORS.navy },
                            { text: `INFORME DE OPERACIÓN N.º ${opTxt} · ${buqueTxt}`, alignment: 'right', fontSize: 8, color: PDF_COLORS.muted, margin: [0, 5, 0, 0] }
                        ]
                    };
                },
                footer: (currentPage, pageCount) => ({
                    margin: [32, 10, 32, 0],
                    columns: [
                        { text: 'Terminal Portuario Multiboyas Mina Justa · San Juan de Marcona', fontSize: 7.5, color: PDF_COLORS.muted },
                        { text: `Página ${currentPage} de ${pageCount}`, alignment: 'right', fontSize: 7.5, bold: true, color: PDF_COLORS.navy }
                    ]
                }),
                content: [
                    // ==================== PAGINA 1: PORTADA EJECUTIVA ====================
                    {
                        table: {
                            widths: ['*'],
                            body: [[{
                                fillColor: PDF_COLORS.navy,
                                margin: [14, 14, 14, 14],
                                columns: [
                                    {
                                        width: '*',
                                        stack: [
                                            { text: 'TERMINAL PORTUARIO MULTIBOYAS · MINA JUSTA', fontSize: 8, bold: true, color: '#93C5FD', characterSpacing: 1 },
                                            { text: 'INFORME DE OPERACIÓN DE DESCARGA H₂SO₄', fontSize: 16, bold: true, color: '#FFFFFF', margin: [0, 4, 0, 3] },
                                            { text: `${buqueTxt}   ·   OPERACIÓN N.º ${opTxt}   ·   [${estadoTxt}]`, fontSize: 10, bold: true, color: '#FDE68A' }
                                        ]
                                    },
                                    hasLogo ? { width: 110, alignment: 'right', stack: [{ image: settings.logoDataUrl, fit: [105, 42], alignment: 'right' }], fillColor: '#FFFFFF', margin: [6, 4, 6, 4] } : { width: 1, text: '' }
                                ]
                            }]]
                        },
                        layout: 'noBorders'
                    },
                    { canvas: [{ type: 'rect', x: 0, y: 0, w: 531, h: 3, color: PDF_COLORS.red }], margin: [0, 0, 0, 12] },

                    {
                        table: {
                            widths: [95, '*', 85, 130],
                            body: [
                                [td('DESTINATARIOS (A:)', 'left', true, PDF_COLORS.navy, PDF_COLORS.grayBg), { text: fields.destinatarios || '--', fontSize: 8, colSpan: 3 }, {}, {}],
                                [td('SUPERVISOR (DE:)', 'left', true, PDF_COLORS.navy, PDF_COLORS.grayBg), td(fields.supervisores || '--', 'left', true), td('FECHA INFORME:', 'left', true, PDF_COLORS.navy, PDF_COLORS.grayBg), td(fDate(fields.fechaInforme))],
                                [td('TIPO / CONTRATO:', 'left', true, PDF_COLORS.navy, PDF_COLORS.grayBg), td(`${fields.tipoOperacion} · ${fields.contrato}`), td('ORIGEN:', 'left', true, PDF_COLORS.navy, PDF_COLORS.grayBg), td(fields.puertoOrigen || '--')],
                                [td('MANIFIESTO APN:', 'left', true, PDF_COLORS.navy, PDF_COLORS.grayBg), td(fields.manifiesto || '--'), td('ATENCIÓN:', 'left', true, PDF_COLORS.navy, PDF_COLORS.grayBg), td(`${fDate(fields.h_nor).slice(0, 10)} al ${fDate(fields.h_zarpe).slice(0, 10)}`)]
                            ]
                        },
                        layout: cleanTableLayout(),
                        margin: [0, 0, 0, 12]
                    },

                    { text: 'RESUMEN EJECUTIVO DE INDICADORES CLAVE', fontSize: 9, bold: true, color: PDF_COLORS.navy, margin: [0, 2, 0, 6] },
                    {
                        table: {
                            widths: ['*', '*', '*'],
                            body: [
                                [
                                    kpiCard('Total Recibido Terminal', `${fNum(calc.totalRec, 3)} TM`, `BL: ${fNum(calc.tonBL, 3)} TM (${calc.difPct !== null ? (calc.difPct >= 0 ? '+' : '') + calc.difPct.toFixed(2) + '%' : '--'})`, PDF_COLORS.navy),
                                    kpiCard('Estadía en Puerto', calc.estadia !== null ? `${calc.estadia.toFixed(2)} h` : '--', `Descarga neta: ${calc.hrsNetas !== null ? calc.hrsNetas.toFixed(2) + ' h' : '--'}`, PDF_COLORS.blue),
                                    kpiCard('Flujo de Descarga', calc.flujo !== null ? `${calc.flujo.toFixed(2)} Ton/h` : '--', `Meta ≥ 200 · Ratio: ${calc.ratio !== null ? calc.ratio.toFixed(2) : '--'}`, (calc.flujo || 0) >= 200 ? PDF_COLORS.ok : PDF_COLORS.red)
                                ],
                                [
                                    kpiCard('Sobreestadía Final', fUsd(s.pagoFinalUsd), `${s.sobDias.toFixed(2)} d brutos · -${s.impDias.toFixed(2)} d nave`, PDF_COLORS.red),
                                    kpiCard('Liquidación Portuaria', fUsd(l.totalPuerto), `SSPC: ${fUsd(l.totalSSPC)} · MCB: ${fUsd(l.totalMCB)}`, PDF_COLORS.navy),
                                    kpiCard('Seguridad y Calidad', fields.s_incidente === 'NINGUNO' ? '0 Incidentes' : 'Con Evento', `Encuesta: ${fields.s_encuesta || '--'} · Práctico: ${fields.s_practico}`, fields.s_incidente === 'NINGUNO' ? PDF_COLORS.ok : PDF_COLORS.red)
                                ]
                            ]
                        },
                        layout: { hLineColor: () => '#FFFFFF', vLineColor: () => '#FFFFFF', hLineWidth: () => 4, vLineWidth: () => 4 },
                        margin: [0, 0, 0, 12]
                    },

                    { text: 'CONTENIDO DEL INFORME', fontSize: 9, bold: true, color: PDF_COLORS.navy, margin: [0, 4, 0, 4] },
                    {
                        ul: [
                            '1. Hitos Marítimos, Línea de Tiempo y Cronograma de Actividades (Pre, Operativas, Pruebas, Paradas y Post)',
                            '2. Balance de Tanques de Almacenamiento, Conciliación Bureau Veritas (BL) e Indicadores de Proceso',
                            '3. Mantenimiento (PSVs), Seguridad y Medio Ambiente (SSOMA) y Ajuste SAP (si aplica)',
                            '4. Anexo 1: Registro Fotográfico de la Operación',
                            '5. Anexo 2: Inspección de Boyas y Ganchos de Amarre (Formato JU-INP-PRO-028.F20) y Gráfica de Holguras',
                            '6. Resumen Financiero: Cálculo de Sobreestadía y Liquidación de Gastos Portuarios',
                            '7. Anexo 3: Reporte Estadístico Anual APN (RAD 037-2012)'
                        ],
                        fontSize: 8.5, color: PDF_COLORS.text, margin: [6, 0, 0, 0]
                    },

                    // ==================== PAGINA 2: HITOS Y CRONOGRAMA ====================
                    { text: '', pageBreak: 'before' },
                    secTitle('01', 'Hitos Marítimos y Distribución de Estadía'),
                    {
                        table: {
                            widths: ['*', '*', '*', '*'],
                            body: [
                                [th('NOR / Arribo', 'center'), th('Libre Plática (LP)', 'center'), th('POB', 'center'), th('Amarre (Ini → Fin)', 'center')],
                                [td(fDate(fields.h_nor), 'center', true), td(fDate(fields.h_lp), 'center'), td(fDate(fields.h_pob), 'center'), td(`${fDate(fields.h_iniAmarre).slice(11)} → ${fDate(fields.h_finAmarre).slice(11)} (${calc.amarre !== null ? calc.amarre.toFixed(2) + ' h' : '--'})`, 'center')],
                                [th('Descarga (Ini → Fin)', 'center'), th('Desconexión', 'center'), th('Desamarre (Ini → Fin)', 'center'), th('Zarpe Terminal', 'center')],
                                [td(`${fDate(fields.h_iniDescarga)} → ${fDate(fields.h_finDescarga)}`, 'center'), td(fDate(fields.h_desconexion), 'center'), td(`${fDate(fields.h_iniDesamarre).slice(11)} → ${fDate(fields.h_finDesamarre).slice(11)} (${calc.desamarre !== null ? calc.desamarre.toFixed(2) + ' h' : '--'})`, 'center'), td(fDate(fields.h_zarpe), 'center', true)]
                            ]
                        },
                        layout: cleanTableLayout(),
                        margin: [0, 0, 0, 8]
                    },
                    { image: imgs.estadia, width: 525, alignment: 'center', margin: [0, 0, 0, 8] },
                    { table: { headerRows: 1, widths: [28, '*', 84, 84, 48], body: cronoRows }, layout: cleanTableLayout() },

                    // ==================== PAGINA 3: TANQUES Y KPIS ====================
                    { text: '', pageBreak: 'before' },
                    secTitle('02', 'Balance de Tanques, Conciliación BV e Indicadores'),
                    {
                        columns: [
                            { width: '50%', stack: [{ text: 'Nivel Inicial vs. Final (TM)', fontSize: 8.5, bold: true, color: PDF_COLORS.navy, alignment: 'center', margin: [0, 0, 0, 3] }, { image: imgs.tanques, width: 256 }] },
                            { width: '50%', stack: [{ text: 'Flujo Real vs. Metas (Ton/h)', fontSize: 8.5, bold: true, color: PDF_COLORS.navy, alignment: 'center', margin: [0, 0, 0, 3] }, { image: imgs.flujo, width: 256 }] }
                        ],
                        margin: [0, 2, 0, 10]
                    },
                    { table: { headerRows: 1, widths: ['*', 68, 52, 68, 52, 78], body: tkRows }, layout: cleanTableLayout(), margin: [0, 0, 0, 10] },

                    {
                        columns: [
                            {
                                width: '48%',
                                stack: [
                                    { text: 'CONCILIACIÓN BUREAU VERITAS (BL)', fontSize: 8.5, bold: true, color: PDF_COLORS.navy, margin: [0, 0, 0, 4] },
                                    {
                                        table: {
                                            widths: ['*', 85],
                                            body: [
                                                [td('Tonelaje BL (MT)'), td(fNum(calc.tonBL, 3) + ' MT', 'right', true)],
                                                [td('Recibido Terminal (MT)', 'left', false, PDF_COLORS.text, PDF_COLORS.grayBg), td(fNum(calc.totalRec, 3) + ' MT', 'right', true, PDF_COLORS.navy, PDF_COLORS.grayBg)],
                                                [td('Diferencia (MT)'), td(calc.difBL !== null ? `${calc.difBL >= 0 ? '+' : ''}${calc.difBL.toFixed(3)} MT` : '--', 'right', true)],
                                                [td('Variación (%)', 'left', false, PDF_COLORS.text, PDF_COLORS.grayBg), td(calc.difPct !== null ? `${calc.difPct >= 0 ? '+' : ''}${calc.difPct.toFixed(2)}%` : '--', 'right', true, PDF_COLORS.blue, PDF_COLORS.grayBg)]
                                            ]
                                        },
                                        layout: cleanTableLayout()
                                    }
                                ]
                            },
                            { width: '4%', text: '' },
                            {
                                width: '48%',
                                stack: [
                                    { text: 'INDICADORES DEL PROCESO', fontSize: 8.5, bold: true, color: PDF_COLORS.navy, margin: [0, 0, 0, 4] },
                                    {
                                        table: {
                                            widths: ['*', 62, 52],
                                            body: [
                                                [th('Indicador'), th('Resultado', 'right'), th('Cumple', 'center')],
                                                [td('Flujo Descarga (≥200)'), td(calc.flujo !== null ? calc.flujo.toFixed(2) : '--', 'right', true), td((calc.flujo || 0) >= 200 ? 'SÍ' : 'NO', 'center', true, (calc.flujo || 0) >= 200 ? PDF_COLORS.ok : PDF_COLORS.red, (calc.flujo || 0) >= 200 ? PDF_COLORS.okBg : PDF_COLORS.errBg)],
                                                [td(`Ratio Contr. (${calc.ratioContrMeta})`), td(calc.ratio !== null ? calc.ratio.toFixed(2) : '--', 'right', true), td('REF', 'center', true, PDF_COLORS.blue, '#E8F1F8')],
                                                [td(`Encuesta (Meta ${calc.metaEncuesta})`), td(fields.s_encuesta || '--', 'right', true), td(parseFloat(fields.s_encuesta) >= calc.metaEncuesta ? 'SÍ' : 'OBS', 'center', true, parseFloat(fields.s_encuesta) >= calc.metaEncuesta ? PDF_COLORS.ok : PDF_COLORS.warn)],
                                                [td('Maniobra Práctico'), td(fields.s_practico, 'right'), td(fields.s_practico === 'SIN INCIDENTES' ? 'SÍ' : 'OBS', 'center', true, fields.s_practico === 'SIN INCIDENTES' ? PDF_COLORS.ok : PDF_COLORS.warn)]
                                            ]
                                        },
                                        layout: cleanTableLayout()
                                    }
                                ]
                            }
                        ]
                    },
                    { text: `Nota de cálculo: Base aplicada = ${calc.base === 'BL' ? 'Tonelaje BL (Inicio Desamarre − LP)' : 'Recibido Terminal (Término Desamarre − LP)'}.`, fontSize: 7.5, italics: true, color: PDF_COLORS.muted, margin: [0, 6, 0, 0] },

                    // ==================== PAGINA 4: MANTENIMIENTO, SSOMA Y SAP ====================
                    { text: '', pageBreak: 'before' },
                    secTitle('03', 'Mantenimiento, Seguridad y Medio Ambiente (SSOMA)'),
                    {
                        table: {
                            widths: [130, '*'],
                            body: [
                                [td('Válvulas de Alivio (PSVs)', 'left', true, PDF_COLORS.navy, PDF_COLORS.grayBg), td(fields.s_psvEstado === 'ACTIVADA' ? `ACTIVACIÓN REGISTRADA: ${fields.s_psvDetalle || 'Ver detalle operativo.'}` : 'Inspeccionadas sin liqueos entre bridas ni incremento de nivel en colectores por activación de PSVs.', 'left', false, fields.s_psvEstado === 'ACTIVADA' ? PDF_COLORS.red : PDF_COLORS.text)],
                                [td('Inspección Emergencias', 'left', true, PDF_COLORS.navy, PDF_COLORS.grayBg), td(`Equipos de emergencia y materiales de contingencia inspeccionados el ${fDate(fields.s_inspEmerg)}.`)],
                                [td('Vigencia Anphoterol', 'left', true, PDF_COLORS.navy, PDF_COLORS.grayBg), td(`Anphoterol personal: vence ${fields.s_anphPersonal || '--'}   ·   Anphoterol 5 L: vence ${fields.s_anph5L || '--'}.`)],
                                [td('Eventos / Incidentes', 'left', true, PDF_COLORS.navy, PDF_COLORS.grayBg), td(`Salud/Ambiente: ${fields.s_incidente}. Eventos operacionales: ${fields.s_eventoOp}.${fields.s_notas ? '\nDetalle: ' + fields.s_notas : ''}`)]
                            ]
                        },
                        layout: cleanTableLayout(),
                        margin: [0, 0, 0, 10]
                    },
                    { table: { headerRows: 1, widths: ['*', 85], body: ssomaRows }, layout: cleanTableLayout(), margin: [0, 0, 0, 10] },

                    ...(state.sapActivo ? [
                        secTitle('SAP', 'Constancia de Ajuste en SAP'),
                        {
                            table: {
                                widths: ['*', '*', '*', '*'],
                                body: [
                                    [th('Doc. Material'), th('Movimiento'), th('Fecha Doc.'), th('Fecha Contab.')],
                                    [td(fields.sap_doc || '--', 'left', true), td(fields.sap_mov || '551'), td(fDate(fields.sap_fechaDoc)), td(fDate(fields.sap_fechaContab))]
                                ]
                            },
                            layout: cleanTableLayout(),
                            margin: [0, 0, 0, 6]
                        },
                        fields.sap_desc ? { text: `Detalle: ${fields.sap_desc}`, fontSize: 8, color: PDF_COLORS.muted, margin: [0, 0, 0, 6] } : {},
                        (state.sapImg && state.sapImg.startsWith('data:image/')) ? { image: state.sapImg, fit: [480, 210], alignment: 'center' } : {}
                    ] : []),

                    // ==================== PAGINA 5: ANEXO 1 FOTOS ====================
                    { text: '', pageBreak: 'before' },
                    secTitle('A1', 'Anexo 1 · Registro Fotográfico de la Operación'),
                    photoRows.length
                        ? { table: { widths: ['50%', '50%'], body: photoRows }, layout: 'noBorders' }
                        : { text: 'No se adjuntaron fotografías en este informe.', fontSize: 9, italics: true, color: PDF_COLORS.muted, margin: [0, 12, 0, 0] },

                    // ==================== PAGINA 6: ANEXO 2 BOYAS Y GANCHOS ====================
                    { text: '', pageBreak: 'before' },
                    secTitle('A2', 'Anexo 2 · Inspección de Boyas y Ganchos (JU-INP-PRO-028.F20)'),
                    { image: imgs.boyas, width: 525, alignment: 'center', margin: [0, 2, 0, 8] },
                    buildBoyaTableBlock('ANTES', state.boyas.ANTES, defs.CRITERIOS_BOYAS),
                    buildBoyaTableBlock('DESPUÉS', state.boyas.DESPUES, defs.CRITERIOS_BOYAS),

                    // ==================== PAGINA 7: SOBREESTADIA Y LIQUIDACION ====================
                    { text: '', pageBreak: 'before' },
                    secTitle('04', 'Resumen Financiero · Sobreestadía y Liquidación Portuaria'),
                    { table: { headerRows: 1, widths: [175, '*', 125], body: sobRows }, layout: cleanTableLayout(), margin: [0, 0, 0, 10] },
                    { table: { headerRows: 1, widths: [155, '*', 74, 86], body: liqRows }, layout: cleanTableLayout(), margin: [0, 0, 0, 10] },
                    { image: imgs.finanzas, width: 470, alignment: 'center' },

                    // ==================== PAGINA 8: ANEXO 3 APN ====================
                    { text: '', pageBreak: 'before' },
                    secTitle('A3', 'Anexo 3 · Reporte Estadístico APN (RAD 037-2012)'),
                    { image: imgs.apn, width: 525, alignment: 'center', margin: [0, 2, 0, 10] },
                    { table: { headerRows: 1, widths: ['*', 80, 125, 125], body: apnRows }, layout: cleanTableLayout(), margin: [0, 0, 0, 10] },
                    {
                        table: {
                            widths: ['*', '*', '*', '*'],
                            body: [
                                [th('Formato 5 · Registro Operación Actual', 'left'), th('Manifiesto / Tipo', 'center'), th('Origen → Destino', 'center'), th('Descarga (TM)', 'right')],
                                [td('ÁCIDO SULFÚRICO (IMO Clase 8 · Granel Líq.)'), td(`${fields.manifiesto || '--'} (${fields.tipoOperacion})`, 'center'), td(`${fields.puertoOrigen || '--'} → SAN JUAN-PERU`, 'center'), td(fNum(calc.totalRec, 3) + ' TM', 'right', true, PDF_COLORS.navy)]
                            ]
                        },
                        layout: cleanTableLayout()
                    }
                ],
                defaultStyle: { fontSize: 8.5, color: PDF_COLORS.text }
            };

            const opClean = opTxt.replace(/[^a-zA-Z0-9_-]/g, '_');
            const buqueClean = buqueTxt.replace(/[^a-zA-Z0-9_-]/g, '_');
            const fileName = `Informe_Op_${opClean}_${buqueClean}.pdf`;

            pdfMake.createPdf(docDefinition).getBlob((blob) => {
                if (window._lastPdfUrl) URL.revokeObjectURL(window._lastPdfUrl);
                window._lastPdfBlob = blob;
                window._lastPdfName = fileName;
                window._lastPdfUrl = URL.createObjectURL(blob);

                document.getElementById('pdfSizeTxt').textContent = (blob.size / 1024).toFixed(0) + ' KB';
                document.getElementById('pdfReadyBox').style.display = 'block';

                // Intento de descarga directa (PC / Android)
                const a = document.createElement('a');
                a.href = window._lastPdfUrl;
                a.download = fileName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);

                btn.disabled = false;
                btn.textContent = '📄 Generar Informe PDF Estilizado';
                showToast('✅ PDF generado correctamente');
            });
        } catch (err) {
            console.error(err);
            btn.disabled = false;
            btn.textContent = '📄 Generar Informe PDF Estilizado';
            showToast('❌ Error al generar PDF: ' + err.message);
        }
    }, 80);
};

window.compartirPdfNativo = async function () {
    if (!window._lastPdfBlob) return;
    try {
        const file = new File([window._lastPdfBlob], window._lastPdfName, { type: 'application/pdf' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: window._lastPdfName });
            return;
        }
    } catch (e) {
        if (e && e.name === 'AbortError') return;
    }
    window.abrirPdfVentana();
};

window.abrirPdfVentana = function () {
    if (!window._lastPdfUrl) return;
    window.open(window._lastPdfUrl, '_blank');
};