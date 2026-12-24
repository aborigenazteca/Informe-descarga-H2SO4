/* =========================================================================
   cloud-sync.js · Cierre Unificado v4 (Fix móvil: omit cookies + sin a.click)
   ========================================================================= */

(function initCloudSync() {
    const CLOUD_SETTINGS_KEY = 'h2so4_settings_v1';
    const CLOUD_OP_KEY = 'h2so4_op_actual_v2';

    function getSettings() {
        try { return JSON.parse(localStorage.getItem(CLOUD_SETTINGS_KEY) || '{}'); }
        catch (e) { return {}; }
    }
    function saveSettingsPatch(patch) {
        const cur = getSettings();
        const next = Object.assign({}, cur, patch);
        localStorage.setItem(CLOUD_SETTINGS_KEY, JSON.stringify(next));
        return next;
    }
    function getGasUrl() {
        return (getSettings().gasUrl || '').trim();
    }
    function getTgChatId() {
        return (getSettings().tgChatId || '').trim();
    }
    function escHtml(s) {
        return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function validarUrlGas(url, targetBoxId) {
        const box = targetBoxId ? document.getElementById(targetBoxId) : null;
        if (!url) {
            if (box) {
                box.innerHTML = `
          <div class="val-item err" style="flex-direction:column; gap:6px;">
            <span>❌ Falta pegar tu URL <b>/exec</b> en ⚙️ Ajustes en este celular.</span>
            <button class="btn btn-outline btn-sm" onclick="openTab('ajustes', null)">⚙️ Ir a Ajustes ahora</button>
          </div>`;
            }
            showToast('⚠️ Pega tu URL /exec en ⚙️ Ajustes');
            return false;
        }
        if (!url.startsWith('https://script.google.com/') || !url.endsWith('/exec')) {
            if (box) {
                box.innerHTML = `<div class="val-item err">❌ La URL en Ajustes debe empezar con https://script.google.com/ y terminar exacto en <b>/exec</b>.</div>`;
            }
            showToast('⚠️ La URL debe terminar en /exec');
            return false;
        }
        return true;
    }

    async function postGas(bodyObj) {
        const url = getGasUrl();
        if (!validarUrlGas(url, 'cloudResultBox')) return null;
        const res = await fetch(url, {
            method: 'POST',
            credentials: 'omit',
            redirect: 'follow',
            cache: 'no-store',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(bodyObj)
        });
        const txt = await res.text();
        let parsed;
        try { parsed = JSON.parse(txt); }
        catch (e) { throw new Error('Google devolvió respuesta no JSON (HTTP ' + res.status + ').'); }

        if (parsed && parsed.msg === 'Backend H2SO4 activo' && !parsed.telegram && !parsed.folderUrl) {
            throw new Error('El navegador convirtió POST en GET (entró a doGet). Verifica la URL /exec o prueba abrir en Safari/Chrome.');
        }
        return parsed;
    }

    async function getGas(params) {
        const url = getGasUrl();
        if (!validarUrlGas(url, 'cloudConnStatus')) return null;
        const qs = new URLSearchParams(params).toString();
        const res = await fetch(url + (url.includes('?') ? '&' : '?') + qs, {
            credentials: 'omit',
            redirect: 'follow',
            cache: 'no-store'
        });
        const txt = await res.text();
        try { return JSON.parse(txt); }
        catch (e) { throw new Error('No se pudo leer JSON del servidor (HTTP ' + res.status + ').'); }
    }

    function blobToDataUrl(blob) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error('No se pudo codificar el PDF en Base64'));
            reader.readAsDataURL(blob);
        });
    }

    function generarPdfEsperarBlob() {
        return new Promise((resolve, reject) => {
            if (typeof window.ejecutarGeneracionPDF !== 'function') {
                return reject(new Error('No se cargó report-pdf.js'));
            }
            const prevBlob = window._lastPdfBlob || null;
            const btn = document.getElementById('btnGenPdf');

            // Bloquea temporalmente la descarga local (a.click) para no cortar el WebView de Telegram
            const origAnchorClick = HTMLAnchorElement.prototype.click;
            let restored = false;
            const restoreClick = () => {
                if (!restored) {
                    HTMLAnchorElement.prototype.click = origAnchorClick;
                    restored = true;
                }
            };
            HTMLAnchorElement.prototype.click = function () {
                if (this.download && String(this.href || '').startsWith('blob:')) return;
                return origAnchorClick.apply(this, arguments);
            };

            try {
                window.ejecutarGeneracionPDF();
            } catch (e) {
                restoreClick();
                return reject(e);
            }

            const start = Date.now();
            const timer = setInterval(() => {
                const elapsed = Date.now() - start;
                const ready = window._lastPdfBlob && window._lastPdfBlob !== prevBlob && (!btn || !btn.disabled);
                if (ready) {
                    clearInterval(timer);
                    restoreClick();
                    resolve({ blob: window._lastPdfBlob, name: window._lastPdfName || 'Informe_H2SO4.pdf' });
                } else if (elapsed > 1500 && btn && !btn.disabled && window._lastPdfBlob === prevBlob) {
                    clearInterval(timer);
                    restoreClick();
                    reject(new Error('La generación local del PDF falló antes de enviarse.'));
                } else if (elapsed > 35000) {
                    clearInterval(timer);
                    restoreClick();
                    if (window._lastPdfBlob) {
                        resolve({ blob: window._lastPdfBlob, name: window._lastPdfName || 'Informe_H2SO4.pdf' });
                    } else {
                        reject(new Error('Tiempo agotado al armar el PDF.'));
                    }
                }
            }, 250);
        });
    }

    function buildCaption(payload) {
        const f = payload.fields || {};
        const c = payload.calc || {};
        const s = c.sobreestadia || {};
        const l = c.liquidacion || {};
        const rec = (c.totalRec || 0).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
        const dif = c.difPct !== null && c.difPct !== undefined ? `${c.difPct >= 0 ? '+' : ''}${c.difPct.toFixed(2)}%` : '--';
        const est = c.estadia !== null && c.estadia !== undefined ? `${c.estadia.toFixed(2)} h` : '--';
        const flu = c.flujo !== null && c.flujo !== undefined ? `${c.flujo.toFixed(2)} Ton/h` : '--';
        const sob = '$' + (s.pagoFinalUsd || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const pto = '$' + (l.totalPuerto || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

        return [
            `📄 Informe Op. ${f.opNumero || 'S/N'} · ${f.buque || 'Nave'} [${f.estadoInforme || 'PRELIMINAR'}]`,
            `• Recibido: ${rec} TM (BL: ${dif})`,
            `• Estadía: ${est} | Flujo: ${flu}`,
            `• Sobreestadía: ${sob} | Puerto: ${pto}`
        ].join('\n');
    }

    /* ==================== PRUEBA DE CONEXION ==================== */
    window.cloudProbarConexion = async function () {
        const urlInput = document.getElementById('gasUrlInput');
        const chatInput = document.getElementById('tgChatIdInput');
        const stBox = document.getElementById('cloudConnStatus');
        saveSettingsPatch({ gasUrl: urlInput.value.trim(), tgChatId: chatInput.value.trim() });

        if (!validarUrlGas(urlInput.value.trim(), 'cloudConnStatus')) return;
        stBox.innerHTML = `<div class="val-item warn">⏳ Probando conexión con Google Apps Script...</div>`;
        try {
            const res = await getGas({ action: 'ping' });
            if (res && res.ok) {
                stBox.innerHTML = `<div class="val-item ok">✅ Conectado: ${escHtml(res.msg || 'Servidor activo')}</div>`;
                showToast('✅ Conexión exitosa con Google');
            } else {
                stBox.innerHTML = `<div class="val-item err">❌ Error: ${escHtml(res && res.error ? res.error : 'Sin respuesta')}</div>`;
            }
        } catch (err) {
            stBox.innerHTML = `<div class="val-item err">❌ ${escHtml(err.message)}</div>`;
        }
    };

    /* ==================== BOTON UNIFICADO DE CIERRE TOTAL ==================== */
    window.cloudCerrarYEnviarTodo = async function () {
        const btn = document.getElementById('btnCloudAll');
        const out = document.getElementById('cloudResultBox');
        if (!validarUrlGas(getGasUrl(), 'cloudResultBox')) return;

        const payload = window.getReportPayload();
        const pasos = [];
        const pintarLog = (tipo, titulo) => {
            out.innerHTML = `
        <div class="val-item ${tipo}" style="flex-direction:column; gap:4px;">
          <strong>${titulo}</strong>
          ${pasos.map(p => `<span>${p}</span>`).join('')}
        </div>`;
        };

        btn.disabled = true;
        btn.textContent = '⏳ 1/3 Generando gráficas y PDF...';
        pasos.push('⏳ 1/3 Armando gráficas y PDF (sin descarga local)...');
        pintarLog('warn', 'Procesando cierre de operación...');

        try {
            const { blob, name } = await generarPdfEsperarBlob();
            const kb = (blob.size / 1024).toFixed(0);
            pasos[0] = `✅ 1/3 PDF generado (${kb} KB).`;

            btn.textContent = '⏳ 2/3 Guardando Sheets y fotos...';
            pasos.push('⏳ 2/3 Enviando datos y fotos (POST) a Sheets/Drive...');
            pintarLog('warn', 'Subiendo respaldo a Google...');

            try {
                const cleanSettings = Object.assign({}, payload.settings);
                delete cleanSettings.logoDataUrl;

                const saveRes = await postGas({
                    action: 'save_operation',
                    fields: payload.fields,
                    state: payload.state,
                    settings: cleanSettings,
                    calc: payload.calc
                });
                if (saveRes && saveRes.ok) {
                    pasos[1] = `✅ 2/3 Sheets actualizado y ${saveRes.fotosGuardadas || 0} foto(s) en Drive.`;
                } else {
                    pasos[1] = `⚠️ 2/3 Aviso en Sheets/fotos: ${escHtml(saveRes && saveRes.error ? saveRes.error : 'Sin respuesta')}.`;
                }
            } catch (saveErr) {
                pasos[1] = `⚠️ 2/3 Error en Sheets/fotos: ${escHtml(saveErr.message)}.`;
            }

            btn.textContent = '⏳ 3/3 Enviando PDF a Telegram...';
            pasos.push(`⏳ 3/3 Enviando PDF (${kb} KB) por POST a Drive y Telegram...`);
            pintarLog('warn', 'Enviando PDF a tu chat...');

            const pdfBase64 = await blobToDataUrl(blob);
            const pdfRes = await postGas({
                action: 'save_and_send_pdf',
                fields: payload.fields,
                fileName: name,
                pdfBase64: pdfBase64,
                caption: buildCaption(payload),
                chatId: getTgChatId() || ''
            });

            if (!pdfRes || !pdfRes.ok) {
                throw new Error('Error en servidor al enviar PDF: ' + (pdfRes && pdfRes.error ? pdfRes.error : 'Sin respuesta'));
            }

            const tgOk = pdfRes.telegram && pdfRes.telegram.sent;
            if (tgOk) {
                pasos[2] = '✅ 3/3 PDF enviado correctamente a tu chat de Telegram.';
            } else {
                const detalleTg = (pdfRes.telegram && (pdfRes.telegram.body || pdfRes.telegram.reason)) || 'Sin detalle';
                pasos[2] = `❌ 3/3 Telegram rechazó el envío (código ${pdfRes.telegram ? pdfRes.telegram.code : '--'}): ${escHtml(detalleTg)}`;
            }

            const links = [
                pdfRes.pdfUrl ? `<a href="${escHtml(pdfRes.pdfUrl)}" target="_blank" style="color:var(--blue);font-weight:700;">📄 Ver PDF en Drive</a>` : '',
                pdfRes.folderUrl ? `<a href="${escHtml(pdfRes.folderUrl)}" target="_blank" style="color:var(--navy);font-weight:700;">📁 Abrir carpeta</a>` : ''
            ].filter(Boolean).join(' &nbsp;·&nbsp; ');

            if (links) pasos.push(links);
            pintarLog(tgOk ? 'ok' : 'err', tgOk ? '✅ ¡Cierre completado y PDF en tu Telegram!' : '⚠️ Proceso terminado con alerta');
            showToast(tgOk ? '📨 PDF enviado a tu Telegram' : '⚠️ Revisa el aviso en pantalla');
        } catch (err) {
            pasos.push(`❌ Error: ${escHtml(err.message)}`);
            pintarLog('err', '❌ No se pudo completar el envío');
            showToast('❌ Error en el envío: revisa el detalle');
        } finally {
            btn.disabled = false;
            btn.textContent = '🚀 Generar PDF, Guardar en Sheets/Drive y Enviar a Telegram';
        }
    };

    /* ==================== HISTORIAL EN LA NUBE ==================== */
    window.cloudCargarHistorial = async function () {
        const listEl = document.getElementById('cloudHistoryList');
        if (!validarUrlGas(getGasUrl(), null)) return;

        listEl.innerHTML = `<p class="hint">⏳ Consultando Google Sheets...</p>`;
        try {
            const res = await getGas({ action: 'list' });
            if (!res || !res.ok) {
                listEl.innerHTML = `<div class="val-item err">❌ ${escHtml(res && res.error ? res.error : 'Error al consultar')}</div>`;
                return;
            }
            if (!res.items || !res.items.length) {
                listEl.innerHTML = `<p class="hint">Aún no hay operaciones guardadas en la nube.</p>`;
                return;
            }
            listEl.innerHTML = res.items.slice(0, 20).map(it => `
        <div class="item-box">
          <div class="item-head">
            <div class="item-title">Op. ${escHtml(it.opNumero || 'S/N')} · ${escHtml(it.buque || 'Nave')}</div>
            <span class="pill ${it.estado === 'FINAL' ? 'ok' : 'warn'}">${escHtml(it.estado || 'PRELIMINAR')}</span>
          </div>
          <div class="hint" style="margin:0 0 8px 0;">
            ${escHtml(it.tipo || '')} · ${Number(it.recibidoTM || 0).toLocaleString('en-US', { minimumFractionDigits: 3 })} TM · Sync: ${escHtml(it.fechaSync || '')}
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${it.jsonFileId ? `<button class="btn btn-primary btn-sm" onclick="cloudRestaurarOp('${escHtml(it.jsonFileId)}','${escHtml(it.opNumero)}')">📥 Cargar</button>` : ''}
            ${it.folderUrl ? `<a class="btn btn-outline btn-sm" style="text-decoration:none;" href="${escHtml(it.folderUrl)}" target="_blank">📁 Drive</a>` : ''}
            ${it.pdfUrl ? `<a class="btn btn-outline btn-sm" style="text-decoration:none;" href="${escHtml(it.pdfUrl)}" target="_blank">📄 PDF</a>` : ''}
          </div>
        </div>
      `).join('');
        } catch (err) {
            listEl.innerHTML = `<div class="val-item err">❌ ${escHtml(err.message)}</div>`;
        }
    };

    window.cloudRestaurarOp = async function (fileId, opNum) {
        showToast('⏳ Descargando operación desde Drive...');
        try {
            const res = await getGas({ action: 'load', fileId: fileId });
            if (!res || !res.ok || !res.data) {
                showToast('❌ No se pudo cargar el respaldo');
                return;
            }
            localStorage.setItem(CLOUD_OP_KEY, JSON.stringify({
                fields: res.data.fields || {},
                state: res.data.state || {}
            }));
            if (res.data.settings && Array.isArray(res.data.settings.apnData)) {
                saveSettingsPatch({ apnData: res.data.settings.apnData });
            }
            if (typeof cargarTodo === 'function') cargarTodo();
            showToast(`✅ Op. ${opNum || ''} cargada correctamente`);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (err) {
            showToast('❌ Error: ' + err.message);
        }
    };

    /* ==================== INYECCION DE UI UNIFICADA ==================== */
    function injectCloudUI() {
        const s = getSettings();

        const tabAjustes = document.getElementById('tab-ajustes');
        if (tabAjustes && !document.getElementById('cloudSettingsCard')) {
            const card = document.createElement('div');
            card.className = 'card';
            card.id = 'cloudSettingsCard';
            card.innerHTML = `
        <h2>☁️ Conexión Google Sheets / Drive / Telegram</h2>
        <div class="grid">
          <div class="full">
            <label>URL de Google Apps Script (/exec)</label>
            <input id="gasUrlInput" type="url" placeholder="https://script.google.com/macros/s/.../exec" value="${escHtml(s.gasUrl || '')}" />
          </div>
          <div class="full">
            <label>Chat ID de Telegram (dejar vacío para usar 1784517682)</label>
            <input id="tgChatIdInput" placeholder="Dejar vacío" value="${escHtml(s.tgChatId || '')}" />
          </div>
        </div>
        <div style="margin-top:10px;">
          <button class="btn btn-navy" onclick="cloudProbarConexion()">🔌 Guardar y Probar Conexión</button>
        </div>
        <div id="cloudConnStatus" style="margin-top:8px;"></div>
      `;
            tabAjustes.insertBefore(card, tabAjustes.firstChild);

            document.getElementById('gasUrlInput').addEventListener('change', (e) => {
                saveSettingsPatch({ gasUrl: e.target.value.trim() });
            });
            document.getElementById('tgChatIdInput').addEventListener('change', (e) => {
                saveSettingsPatch({ tgChatId: e.target.value.trim() });
            });
        }

        const subPdf = document.getElementById('sub-pdf');
        if (subPdf && !document.getElementById('cloudActionsCard')) {
            const card = document.createElement('div');
            card.className = 'card';
            card.id = 'cloudActionsCard';
            card.innerHTML = `
        <h2>🚀 Emitir Informe Final (v4)</h2>
        <p class="hint" style="margin-top:0; margin-bottom:12px;">
          Genera el PDF con las 6 gráficas, actualiza <b>Google Sheets</b>, archiva fotos y PDF en <b>Google Drive</b> y te envía el PDF directo a tu chat de <b>Telegram</b>.
        </p>
        <button id="btnCloudAll" class="btn btn-red" style="padding:14px;" onclick="cloudCerrarYEnviarTodo()">
          🚀 Generar PDF, Guardar en Sheets/Drive y Enviar a Telegram
        </button>
        <div id="cloudResultBox" style="margin-top:10px;"></div>
      `;

            const cards = subPdf.querySelectorAll('.card');
            if (cards.length >= 2) {
                const localCard = cards[1];
                subPdf.insertBefore(card, localCard);

                const details = document.createElement('details');
                details.style.marginBottom = '12px';
                details.innerHTML = `<summary style="font-size:12px;color:var(--muted);cursor:pointer;padding:6px 4px;font-weight:600;">▸ Opción local sin nube (solo borrador en el celular)</summary>`;
                localCard.parentNode.insertBefore(details, localCard);
                details.appendChild(localCard);
            } else {
                subPdf.appendChild(card);
            }
        }

        const tabGen = document.getElementById('tab-general');
        if (tabGen && !document.getElementById('cloudHistoryCard')) {
            const card = document.createElement('div');
            card.className = 'card';
            card.id = 'cloudHistoryCard';
            card.innerHTML = `
        <h2>
          <span>📂 Historial en la Nube (Sheets)</span>
          <button class="btn btn-outline btn-sm" onclick="cloudCargarHistorial()">🔄 Actualizar</button>
        </h2>
        <div id="cloudHistoryList">
          <p class="hint" style="margin-top:0;">Toca <b>🔄 Actualizar</b> para ver y recargar operaciones guardadas en Google Sheets.</p>
        </div>
      `;
            tabGen.appendChild(card);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', injectCloudUI);
    } else {
        injectCloudUI();
    }
})();
