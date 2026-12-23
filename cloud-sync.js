/* =========================================================================
   cloud-sync.js · Conexión con Google Sheets, Google Drive y Bot Telegram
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

    function validarUrlGas(url) {
        if (!url) {
            showToast('⚠️ Pega tu URL /exec en ⚙️ Ajustes primero');
            return false;
        }
        if (!url.startsWith('https://script.google.com/') || !url.endsWith('/exec')) {
            showToast('⚠️ La URL debe iniciar con https://script.google.com/ y terminar en /exec');
            return false;
        }
        return true;
    }

    async function postGas(bodyObj) {
        const url = getGasUrl();
        if (!validarUrlGas(url)) return null;
        // text/plain evita el preflight CORS (OPTIONS) que Google Apps Script no soporta
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(bodyObj)
        });
        const txt = await res.text();
        try { return JSON.parse(txt); }
        catch (e) { throw new Error('Respuesta no JSON de Google Apps Script. Verifica permisos "Cualquier usuario".'); }
    }

    async function getGas(params) {
        const url = getGasUrl();
        if (!validarUrlGas(url)) return null;
        const qs = new URLSearchParams(params).toString();
        const res = await fetch(url + (url.includes('?') ? '&' : '?') + qs);
        const txt = await res.text();
        try { return JSON.parse(txt); }
        catch (e) { throw new Error('No se pudo leer JSON del servidor. Revisa tu URL /exec.'); }
    }

    function blobToDataUrl(blob) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error('No se pudo leer el PDF generado'));
            reader.readAsDataURL(blob);
        });
    }

    function generarPdfEsperarBlob() {
        return new Promise((resolve, reject) => {
            if (typeof window.ejecutarGeneracionPDF !== 'function') {
                return reject(new Error('No se encontró report-pdf.js'));
            }
            const prevBlob = window._lastPdfBlob || null;
            const btn = document.getElementById('btnGenPdf');
            window.ejecutarGeneracionPDF();

            const start = Date.now();
            const timer = setInterval(() => {
                const ready = window._lastPdfBlob && window._lastPdfBlob !== prevBlob && (!btn || !btn.disabled);
                if (ready) {
                    clearInterval(timer);
                    resolve({ blob: window._lastPdfBlob, name: window._lastPdfName || 'Informe_H2SO4.pdf' });
                } else if (Date.now() - start > 30000) {
                    clearInterval(timer);
                    if (window._lastPdfBlob) {
                        resolve({ blob: window._lastPdfBlob, name: window._lastPdfName || 'Informe_H2SO4.pdf' });
                    } else {
                        reject(new Error('Tiempo agotado al generar el PDF'));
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

    /* ==================== ACCIONES CLOUD ==================== */
    window.cloudProbarConexion = async function () {
        const urlInput = document.getElementById('gasUrlInput');
        const chatInput = document.getElementById('tgChatIdInput');
        const stBox = document.getElementById('cloudConnStatus');
        saveSettingsPatch({ gasUrl: urlInput.value.trim(), tgChatId: chatInput.value.trim() });

        if (!validarUrlGas(urlInput.value.trim())) return;
        stBox.innerHTML = `<div class="val-item warn">⏳ Probando conexión con Google Apps Script...</div>`;
        try {
            const res = await getGas({ action: 'ping' });
            if (res && res.ok) {
                stBox.innerHTML = `<div class="val-item ok">✅ Conectado: ${escHtml(res.msg || 'Servidor activo')}</div>`;
                showToast('✅ Conexión exitosa con Google');
            } else {
                stBox.innerHTML = `<div class="val-item err">❌ Respuesta con error: ${escHtml(res && res.error ? res.error : 'Desconocido')}</div>`;
            }
        } catch (err) {
            stBox.innerHTML = `<div class="val-item err">❌ Error de conexión: ${escHtml(err.message)}</div>`;
        }
    };

    window.cloudGuardarOperacion = async function () {
        const btn = document.getElementById('btnCloudSave');
        const out = document.getElementById('cloudResultBox');
        if (!validarUrlGas(getGasUrl())) return;

        btn.disabled = true;
        btn.textContent = '⏳ Guardando en Sheets y Drive...';
        out.innerHTML = '';

        try {
            const payload = window.getReportPayload();
            // No enviamos logoDataUrl al respaldo JSON de Drive para mantenerlo liviano
            const cleanSettings = Object.assign({}, payload.settings);
            delete cleanSettings.logoDataUrl;

            const res = await postGas({
                action: 'save_operation',
                fields: payload.fields,
                state: payload.state,
                settings: cleanSettings,
                calc: payload.calc
            });

            if (res && res.ok) {
                out.innerHTML = `
          <div class="val-item ok" style="flex-direction:column; gap:4px;">
            <strong>✅ Operación respaldada en Sheets y Drive</strong>
            <span>Fotos subidas: ${res.fotosGuardadas || 0}</span>
            ${res.folderUrl ? `<a href="${escHtml(res.folderUrl)}" target="_blank" style="color:var(--blue);font-weight:700;">📁 Abrir carpeta del buque en Drive</a>` : ''}
          </div>`;
                showToast('☁️ Guardado en Google Sheets y Drive');
            } else {
                out.innerHTML = `<div class="val-item err">❌ Error al guardar: ${escHtml(res && res.error ? res.error : 'Sin respuesta')}</div>`;
            }
        } catch (err) {
            out.innerHTML = `<div class="val-item err">❌ ${escHtml(err.message)}</div>`;
        } finally {
            btn.disabled = false;
            btn.textContent = '☁️ Guardar Operación y Fotos (Sheets + Drive)';
        }
    };

    window.cloudEnviarPdfTelegram = async function () {
        const btn = document.getElementById('btnCloudPdfTg');
        const out = document.getElementById('cloudResultBox');
        if (!validarUrlGas(getGasUrl())) return;

        btn.disabled = true;
        btn.textContent = '⏳ 1/2 Generando PDF actualizado...';
        out.innerHTML = '';

        try {
            const payload = window.getReportPayload();
            const { blob, name } = await generarPdfEsperarBlob();

            btn.textContent = '⏳ 2/2 Subiendo a Drive y enviando a Telegram...';
            const pdfBase64 = await blobToDataUrl(blob);

            const res = await postGas({
                action: 'save_and_send_pdf',
                fields: payload.fields,
                fileName: name,
                pdfBase64: pdfBase64,
                caption: buildCaption(payload),
                chatId: getTgChatId() || ''
            });

            if (res && res.ok) {
                const tgOk = res.telegram && res.telegram.sent;
                const tgMsg = tgOk
                    ? '📨 PDF enviado correctamente a tu chat de Telegram.'
                    : `⚠️ PDF guardado en Drive, pero Telegram falló: ${escHtml((res.telegram && (res.telegram.reason || res.telegram.body)) || 'Revisa Token y Chat ID en Apps Script')}`;

                out.innerHTML = `
          <div class="val-item ${tgOk ? 'ok' : 'warn'}" style="flex-direction:column; gap:5px;">
            <strong>${tgOk ? '✅ ¡PDF en Drive y en tu Telegram!' : '⚠️ Guardado en Drive (revisar Telegram)'}</strong>
            <span>${tgMsg}</span>
            <div style="display:flex; gap:12px; margin-top:2px;">
              ${res.pdfUrl ? `<a href="${escHtml(res.pdfUrl)}" target="_blank" style="color:var(--blue);font-weight:700;">📄 Ver PDF en Drive</a>` : ''}
              ${res.folderUrl ? `<a href="${escHtml(res.folderUrl)}" target="_blank" style="color:var(--navy);font-weight:700;">📁 Abrir carpeta</a>` : ''}
            </div>
          </div>`;
                showToast(tgOk ? '📨 PDF enviado a tu Telegram' : '☁️ PDF guardado en Drive');
            } else {
                out.innerHTML = `<div class="val-item err">❌ Error en servidor: ${escHtml(res && res.error ? res.error : 'Sin respuesta')}</div>`;
            }
        } catch (err) {
            out.innerHTML = `<div class="val-item err">❌ ${escHtml(err.message)}</div>`;
        } finally {
            btn.disabled = false;
            btn.textContent = '📨 Guardar PDF en Drive y Enviar a Telegram';
        }
    };

    window.cloudCargarHistorial = async function () {
        const listEl = document.getElementById('cloudHistoryList');
        if (!validarUrlGas(getGasUrl())) return;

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
        if (!confirm(`¿Cargar la Operación ${opNum || ''} desde Drive? Reemplazará el borrador actual en pantalla.`)) return;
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

    /* ==================== INYECCION DE TARJETAS EN LA UI ==================== */
    function injectCloudUI() {
        const s = getSettings();

        // 1. Tarjeta de configuración en ⚙️ Ajustes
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
            <label>Chat ID de Telegram (opcional · sobrescribe el del script)</label>
            <input id="tgChatIdInput" placeholder="Dejar vacío para usar el configurado en Apps Script" value="${escHtml(s.tgChatId || '')}" />
          </div>
        </div>
        <div style="margin-top:10px;">
          <button class="btn btn-navy" onclick="cloudProbarConexion()">🔌 Guardar y Probar Conexión</button>
        </div>
        <div id="cloudConnStatus" style="margin-top:8px;"></div>
        <p class="hint">Tu URL se guarda solo en este dispositivo (no se sube a GitHub).</p>
      `;
            tabAjustes.insertBefore(card, tabAjustes.firstChild);

            document.getElementById('gasUrlInput').addEventListener('change', (e) => {
                saveSettingsPatch({ gasUrl: e.target.value.trim() });
            });
            document.getElementById('tgChatIdInput').addEventListener('change', (e) => {
                saveSettingsPatch({ tgChatId: e.target.value.trim() });
            });
        }

        // 2. Tarjeta de Sync + Envío PDF a Telegram en 📊 Cierre/PDF -> 📄 PDF
        const subPdf = document.getElementById('sub-pdf');
        if (subPdf && !document.getElementById('cloudActionsCard')) {
            const card = document.createElement('div');
            card.className = 'card';
            card.id = 'cloudActionsCard';
            card.innerHTML = `
        <h2>☁️ Nube (Sheets + Drive) y Envío a Telegram</h2>
        <p class="hint" style="margin-top:0; margin-bottom:10px;">Guarda el registro en Google Sheets, sube tus fotos a la carpeta del buque en Drive o envía el PDF directo a tu chat de Telegram.</p>
        <div style="display:flex; flex-direction:column; gap:8px;">
          <button id="btnCloudSave" class="btn btn-primary" onclick="cloudGuardarOperacion()">☁️ Guardar Operación y Fotos (Sheets + Drive)</button>
          <button id="btnCloudPdfTg" class="btn btn-navy" onclick="cloudEnviarPdfTelegram()">📨 Guardar PDF en Drive y Enviar a Telegram</button>
        </div>
        <div id="cloudResultBox" style="margin-top:10px;"></div>
      `;
            subPdf.appendChild(card);
        }

        // 3. Tarjeta de Historial en la nube en 🚢 General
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
          <p class="hint" style="margin-top:0;">Toca <b>🔄 Actualizar</b> para ver las operaciones guardadas en Google Sheets y reabrir cualquiera para editarla o ver su PDF.</p>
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