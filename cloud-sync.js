/* =========================================================================
   cloud-sync.js · Cierre Unificado (Sheets + Drive + Fotos + PDF a Telegram)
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
                const elapsed = Date.now() - start;
                const ready = window._lastPdfBlob && window._lastPdfBlob !== prevBlob && (!btn || !btn.disabled);
                if (ready) {
                    clearInterval(timer);
                    resolve({ blob: window._lastPdfBlob, name: window._lastPdfName || 'Informe_H2SO4.pdf' });
                } else if (elapsed > 400 && btn && !btn.disabled && window._lastPdfBlob === prevBlob) {
                    clearInterval(timer);
                    reject(new Error('No se pudo generar el PDF (verifica los datos o tu conexión).'));
                } else if (elapsed > 35000) {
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

    /* ==================== PRUEBA DE CONEXION ==================== */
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

    /* ==================== BOTON UNIFICADO DE CIERRE TOTAL ==================== */
    window.cloudCerrarYEnviarTodo = async function () {
        const btn = document.getElementById('btnCloudAll');
        const out = document.getElementById('cloudResultBox');
        if (!validarUrlGas(getGasUrl())) return;

        const payload = window.getReportPayload();
        const errs = (payload.calc && payload.calc.warnings)
            ? payload.calc.warnings.filter(w => w.lvl === 'err').length
            : 0;

        if (errs > 0) {
            const seguir = confirm(`Hay ${errs} error(es) en rojo en la Pre-validación.\n¿Deseas guardar en Sheets/Drive y enviar el PDF a Telegram de todas formas?`);
            if (!seguir) return;
        }

        btn.disabled = true;
        out.innerHTML = `<div class="val-item warn">⏳ Paso 1 de 3: Generando las 6 gráficas y armando el PDF...</div>`;

        try {
            // PASO 1: Generar el PDF actualizado con gráficas
            btn.textContent = '⏳ 1/3 Generando PDF...';
            const { blob, name } = await generarPdfEsperarBlob();

            // PASO 2: Guardar operación en Google Sheets + subir fotos y respaldo JSON a Drive
            btn.textContent = '⏳ 2/3 Guardando Sheets y fotos...';
            out.innerHTML = `<div class="val-item warn">⏳ Paso 2 de 3: Registrando en Google Sheets y subiendo fotos a Drive...</div>`;

            const cleanSettings = Object.assign({}, payload.settings);
            delete cleanSettings.logoDataUrl;

            const saveRes = await postGas({
                action: 'save_operation',
                fields: payload.fields,
                state: payload.state,
                settings: cleanSettings,
                calc: payload.calc
            });

            if (!saveRes || !saveRes.ok) {
                throw new Error('Falló el guardado en Sheets/Drive: ' + (saveRes && saveRes.error ? saveRes.error : 'Sin respuesta'));
            }

            // PASO 3: Guardar el PDF en la carpeta de Drive, vincularlo en Sheets y enviarlo a Telegram
            btn.textContent = '⏳ 3/3 Enviando PDF a Telegram...';
            out.innerHTML = `<div class="val-item warn">⏳ Paso 3 de 3: Archivando PDF en Drive y enviándolo a tu chat de Telegram...</div>`;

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
                throw new Error('Sheets y fotos se guardaron, pero falló el envío del PDF: ' + (pdfRes && pdfRes.error ? pdfRes.error : 'Sin respuesta'));
            }

            const tgOk = pdfRes.telegram && pdfRes.telegram.sent;
            const tgMsg = tgOk
                ? '📨 PDF enviado correctamente a tu chat de Telegram.'
                : `⚠️ PDF guardado en Drive, pero Telegram respondió: ${escHtml((pdfRes.telegram && (pdfRes.telegram.reason || pdfRes.telegram.body)) || 'Revisa Token y Chat ID')}`;

            out.innerHTML = `
        <div class="val-item ${tgOk ? 'ok' : 'warn'}" style="flex-direction:column; gap:5px;">
          <strong>${tgOk ? '✅ ¡Cierre completado con éxito!' : '⚠️ Guardado en nube (revisar Telegram)'}</strong>
          <span>• Google Sheets actualizado y ${saveRes.fotosGuardadas || 0} foto(s) subida(s) a Drive.</span>
          <span>• ${tgMsg}</span>
          <div style="display:flex; gap:14px; margin-top:3px; flex-wrap:wrap;">
            ${pdfRes.pdfUrl ? `<a href="${escHtml(pdfRes.pdfUrl)}" target="_blank" style="color:var(--blue);font-weight:700;">📄 Ver PDF en Drive</a>` : ''}
            ${pdfRes.folderUrl ? `<a href="${escHtml(pdfRes.folderUrl)}" target="_blank" style="color:var(--navy);font-weight:700;">📁 Abrir carpeta del buque</a>` : ''}
          </div>
        </div>`;

            showToast(tgOk ? '✅ Todo guardado y PDF enviado a Telegram' : '☁️ Guardado en Sheets y Drive');
        } catch (err) {
            out.innerHTML = `<div class="val-item err">❌ ${escHtml(err.message)}</div>`;
            showToast('❌ Error en el cierre: revisa el detalle');
        } finally {
            btn.disabled = false;
            btn.textContent = '🚀 Guardar Todo (Sheets + Fotos) y Enviar PDF a Telegram';
        }
    };

    /* ==================== HISTORIAL EN LA NUBE ==================== */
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

    /* ==================== INYECCION DE UI UNIFICADA ==================== */
    function injectCloudUI() {
        const s = getSettings();

        // 1. Configuración en ⚙️ Ajustes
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

        // 2. Un solo botón principal en 📊 Cierre/PDF -> 📄 PDF (ubicado justo debajo del validador)
        const subPdf = document.getElementById('sub-pdf');
        if (subPdf && !document.getElementById('cloudActionsCard')) {
            const card = document.createElement('div');
            card.className = 'card';
            card.id = 'cloudActionsCard';
            card.innerHTML = `
        <h2>🚀 Cierre Final de Operación</h2>
        <p class="hint" style="margin-top:0; margin-bottom:12px;">
          En un solo paso: genera el PDF con gráficas, registra la operación en <b>Google Sheets</b>, sube tus fotos y el PDF a <b>Google Drive</b> y te envía el informe directo a tu chat de <b>Telegram</b>.
        </p>
        <button id="btnCloudAll" class="btn btn-navy" style="padding:14px;" onclick="cloudCerrarYEnviarTodo()">
          🚀 Guardar Todo (Sheets + Fotos) y Enviar PDF a Telegram
        </button>
        <div id="cloudResultBox" style="margin-top:10px;"></div>
      `;
            // Insertar arriba de la tarjeta local para que sea la acción principal
            const cards = subPdf.querySelectorAll('.card');
            if (cards.length >= 2) {
                subPdf.insertBefore(card, cards[1]);
                // Ajustar el título de la tarjeta local para dejarla como opción de borrador
                const h2Local = cards[1].querySelector('h2');
                if (h2Local) h2Local.textContent = 'Vista Rápida / Borrador Local (sin nube)';
            } else {
                subPdf.appendChild(card);
            }
        }

        // 3. Historial en la nube en 🚢 General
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