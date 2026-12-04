/* SCGSST - Interfaz Web Original con Vinculación Excel */
(function () {
  const g = new GestorSolicitudes(() => new Date(), window.localStorage);
  if (g.solicitudes.size === 0) g.reiniciarEjemplo();
  let handleArchivoExcel = null;

  const $ = (s, r = document) => r.querySelector(s);
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const p2 = (n) => String(n).padStart(2, '0');
  const fmt = (d) => (d ? `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}` : '—');
  const bPrio = (p) => `<span class="badge ${p ? 'b-' + p : 'b-sin'}">${p ? (p === 'Alta' ? '⚠ ' : '') + p : 'Sin prioridad'}</span>`;
  const bEst = (e) => `<span class="badge b-${e.replace(' ', '_')}">${e}</span>`;
  const opciones = (arr, sel, vacio) => (vacio !== undefined ? `<option value="">${vacio}</option>` : '') + arr.map((x) => `<option ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const aviso = (txt) => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = txt; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); };
  
  const PRIO = ['Alta', 'Media', 'Baja'];
  const ROLES = ['Administrador', 'Soporte', 'Solicitante'];
  const filtros = { texto: '', categoria: '', estado: '', prioridad: '', soloAlta: false, orden: 'prioridad' };
  let pagina = 1; const POR_PAG = 8;

  const usuario = () => JSON.parse(sessionStorage.getItem('scgsst_sesion') || 'null');
  const esAdmin = () => usuario() && usuario().rol === 'Administrador';
  const esSoporte = () => usuario() && usuario().rol !== 'Solicitante';

  async function sincronizarArchivoExcelDirecto() {
    if (!handleArchivoExcel || !window.XLSX) return;
    try {
      const wb = g.generarLibroExcel(window.XLSX);
      const buffer = window.XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const writable = await handleArchivoExcel.createWritable();
      await writable.write(buffer);
      await writable.close();
      aviso('✔ Guardado directo en Excel (.xlsx)');
    } catch (err) {
      console.warn('Sincronización Excel cancelada:', err);
    }
  }

  const guardarOriginal = g.guardar.bind(g);
  g.guardar = function () {
    guardarOriginal();
    sincronizarArchivoExcelDirecto();
  };

  const MENU = [
    ['inicio', '🏠', 'Inicio', () => true],
    ['registrar', '➕', 'Registrar solicitud', () => true],
    ['solicitudes', '📋', 'Solicitudes', () => true],
    ['historial', '🕘', 'Historial', esSoporte],
    ['categorias', '🗂️', 'Categorías', esSoporte],
    ['usuarios', '👥', 'Usuarios', esAdmin],
    ['respaldo', '💾', 'Respaldo', esAdmin]
  ];

  function sesion() {
    const u = usuario();
    $('#login').classList.toggle('oculto', !!u);
    $('#app').classList.toggle('oculto', !u);
    if (u) {
      $('#sNombre').textContent = u.nombre;
      $('#sRol').textContent = u.rol;
      $('#menu').innerHTML = MENU.filter((m) => m[3]()).map((m) => `<a href="#/${m[0]}" data-v="${m[0]}">${m[1]} ${m[0] === 'solicitudes' && u.rol === 'Solicitante' ? 'Mis solicitudes' : m[2]}</a>`).join('');
    }
    return !!u;
  }

  $('#verClave').onclick = () => { const i = $('#clave'); i.type = i.type === 'password' ? 'text' : 'password'; };

  $('#formLogin').addEventListener('submit', (e) => {
    e.preventDefault();
    const u = g.autenticar($('#usuario').value, $('#clave').value);
    if (u) {
      sessionStorage.setItem('scgsst_sesion', JSON.stringify({ usuario: u.usuario, nombre: u.nombre, rol: u.rol }));
      location.hash = '#/inicio';
      render();
    } else {
      const er = $('#errorLogin');
      er.textContent = 'Usuario o contraseña incorrectos, o usuario inactivo.';
      er.classList.remove('oculto');
    }
  });

  $('#salir').addEventListener('click', () => {
    sessionStorage.removeItem('scgsst_sesion');
    location.hash = '';
    $('#clave').value = '';
    sesion();
  });

  const visibles = (f) => {
    const l = g.listar(f);
    return usuario().rol === 'Solicitante' ? l.filter((s) => s.usuario === usuario().nombre) : l;
  };

  function tabla(lista, conAcc = true) {
    if (!lista.length) return '<p class="pie">No hay solicitudes que coincidan con los filtros.</p>';
    return `<table><thead><tr><th>Código</th><th>Solicitante</th><th>Categoría</th><th>Asunto</th><th>Prioridad</th><th>Estado</th><th>Recepción</th>${conAcc ? '<th>Acciones</th>' : ''}</tr></thead><tbody>` +
      lista.map((s) => `<tr class="${s.prioridad === 'Alta' && s.estado !== 'Atendida' ? 'fila-alta' : ''}"><td><b>${s.codigo}</b></td><td>${esc(s.usuario)}</td><td>${esc(s.categoria)}</td>
      <td>${esc(s.asunto)}${s.duplicadaDe ? ` <span class="badge b-sin">Duplicada de ${s.duplicadaDe}</span>` : ''}</td><td>${bPrio(s.prioridad)}</td><td>${bEst(s.estado)}</td><td>${fmt(s.fechaRecepcion)}</td>
      ${conAcc ? `<td><button class="btn-i" data-ver="${s.codigo}" title="Vista rápida">👁</button> <a href="#/solicitud/${s.codigo}" title="Abrir detalle">Detalle</a></td>` : ''}</tr>`).join('') + '</tbody></table>';
  }

  function ligarVer(raiz) { raiz.querySelectorAll('[data-ver]').forEach((b) => b.onclick = () => modal(b.dataset.ver)); }

  function ficha(s) {
    return `<dl class="ficha"><dt>Código</dt><dd><b>${s.codigo}</b></dd><dt>Solicitante</dt><dd>${esc(s.usuario)}</dd><dt>Correo</dt><dd>${esc(s.correo)}</dd><dt>Categoría</dt><dd>${esc(s.categoria)}</dd>
    <dt>Asunto</dt><dd>${esc(s.asunto)}</dd><dt>Descripción</dt><dd>${esc(s.descripcion)}</dd><dt>Prioridad</dt><dd>${bPrio(s.prioridad)}</dd><dt>Estado</dt><dd>${bEst(s.estado)}</dd>
    <dt>Fecha de recepción</dt><dd>${fmt(s.fechaRecepcion)}</dd>${s.fechaAtencion ? `<dt>Fecha de atención</dt><dd>${fmt(s.fechaAtencion)}</dd><dt>Solución aplicada</dt><dd>${esc(s.solucion)}</dd>` : ''}
    ${s.duplicadaDe ? `<dt>Duplicada de</dt><dd><a href="#/solicitud/${s.duplicadaDe}">${s.duplicadaDe}</a></dd>` : ''}</dl>`;
  }

  function modal(codigo) {
    const s = g.obtener(codigo), m = $('#modal'); m.classList.remove('oculto');
    m.innerHTML = `<div class="modal-caja"><h3>Detalle de la solicitud</h3>${ficha(s)}<div class="acciones" style="justify-content:flex-end"><a class="btn sec" style="text-decoration:none" href="#/solicitud/${s.codigo}" id="mDet">Abrir detalle completo</a><button class="btn" id="mCerrar">Cerrar</button></div></div>`;
    const cerrar = () => { m.classList.add('oculto'); m.innerHTML = ''; }; $('#mCerrar').onclick = cerrar; $('#mDet').onclick = cerrar; m.onclick = (e) => { if (e.target === m) cerrar(); };
  }

  const marcar = (id, msg) => { const el = $('#' + id), m = $('#e-' + id); if (el) el.classList.toggle('invalido', !!msg); if (m) m.textContent = msg || ''; return !msg; };

  // ---- 1. VISTA INICIO ----
  function vInicio() {
    const u = usuario(); const lista = visibles({ orden: 'reciente' }); const c = (e) => lista.filter((s) => s.estado === e).length;
    const altas = lista.filter((s) => s.prioridad === 'Alta' && s.estado !== 'Atendida');
    $('#vista').innerHTML = `<h1 class="titulo">Bienvenido, ${esc(u.nombre)}</h1><p class="sub">Sistema Centralizado de Gestión de Solicitudes de Soporte Técnico · Perfil: ${u.rol}</p>
    <div class="tarjetas"><div class="tarjeta"><b>${lista.length}</b><span>Total de solicitudes</span></div><div class="tarjeta"><b style="color:var(--media)">${c('Pendiente')}</b><span>Pendientes</span></div>
    <div class="tarjeta"><b style="color:var(--info)">${c('En proceso')}</b><span>En proceso</span></div><div class="tarjeta"><b style="color:var(--baja)">${c('Atendida')}</b><span>Atendidas</span></div></div>
    ${esSoporte() ? `<div class="panel"><h3>⚠ Solicitudes de alta prioridad sin atender (${altas.length})</h3>${tabla(altas)}</div>` : ''}
    <div class="panel"><h3>Últimas solicitudes</h3>${tabla(lista.slice(0, 5))}<p class="pie"><a href="#/solicitudes">Ver todas las solicitudes →</a></p></div>`;
    ligarVer($('#vista'));
  }

  // ---- 2. VISTA REGISTRAR ----
  function vRegistrar() {
    const u = usuario(); const cats = g.categorias.filter((c) => c.activo).map((c) => c.nombre);
    const fijo = u.rol === 'Solicitante';
    $('#vista').innerHTML = `<h1 class="titulo">Registrar solicitud de soporte técnico</h1><p class="sub">Los campos con <span class="req">*</span> son obligatorios. La fecha y hora se registran automáticamente.</p><div id="zonaAviso"></div>
    <form class="panel" id="formReg" novalidate><div class="cols"><div>
    <div class="campo"><label for="rUsuario">Solicitante <span class="req">*</span></label><select id="rUsuario" ${fijo ? 'disabled' : ''}>${fijo ? `<option>${esc(u.nombre)}</option>` : opciones(g.solicitantes().map((x) => x.nombre), '', 'Seleccione un solicitante')}</select><small class="msg" id="e-rUsuario"></small></div>
    <div class="campo"><label for="rCat">Categoría de incidencia <span class="req">*</span></label><select id="rCat">${opciones(cats, '', 'Seleccione una categoría')}</select><small class="msg" id="e-rCat"></small></div>
    <div class="campo"><label for="rPrio">Prioridad <span class="req">*</span></label><select id="rPrio">${opciones(PRIO, '', 'Seleccione prioridad')}</select><small class="msg" id="e-rPrio"></small></div></div>
    <div><div class="campo"><label for="rCorreo">Correo</label><input id="rCorreo" readonly placeholder="usuario@empresa.com" value="${fijo ? esc(g.usuarios.find((x) => x.usuario === u.usuario).correo) : ''}"><small class="msg"></small></div>
    <div class="campo"><label for="rAsunto">Asunto <span class="req">*</span></label><input id="rAsunto" placeholder="Ingrese el asunto"><small class="msg" id="e-rAsunto"></small></div>
    <div class="campo"><label>Fecha y hora de recepción (automática)</label><input readonly value="${fmt(new Date())}"></div></div></div>
    <div class="campo"><label for="rDesc">Descripción de la solicitud <span class="req">*</span></label><textarea id="rDesc" placeholder="Describa el problema o incidencia (mínimo 10 caracteres)..."></textarea><small class="msg" id="e-rDesc"></small></div>
    <div id="zonaDup"></div><div class="acciones"><button class="btn" type="submit">Guardar</button><a class="btn sec" href="#/solicitudes" style="text-decoration:none">Cancelar</a></div></form>`;
    $('#rUsuario').addEventListener('change', (e) => { const x = g.usuarios.find((y) => y.nombre === e.target.value); $('#rCorreo').value = x ? x.correo : ''; });
    $('#formReg').addEventListener('submit', (ev) => { ev.preventDefault(); intentarGuardar(); });
  }

  const datosForm = () => ({ usuario: $('#rUsuario').value, categoria: $('#rCat').value, prioridad: $('#rPrio').value, asunto: $('#rAsunto').value.trim(), descripcion: $('#rDesc').value.trim() });
  function validarForm(d) {
    const r = [marcar('rUsuario', d.usuario ? '' : 'Seleccione un solicitante'), marcar('rCat', d.categoria ? '' : 'Seleccione una categoría'), marcar('rPrio', d.prioridad ? '' : 'Seleccione la prioridad'),
      marcar('rAsunto', d.asunto ? '' : 'Ingrese el asunto'), marcar('rDesc', !d.descripcion ? 'Describa el problema' : d.descripcion.length < 10 ? 'La descripción debe tener al menos 10 caracteres' : '')];
    return r.every(Boolean);
  }
  function intentarGuardar() {
    const d = datosForm(); $('#zonaDup').innerHTML = '';
    if (!validarForm(d)) { $('#zonaDup').innerHTML = '<div class="error">Complete los campos obligatorios (*) antes de guardar.</div>'; return; }
    const dup = g.buscarDuplicado(d.usuario, d.descripcion);
    if (dup) {
      $('#zonaDup').innerHTML = `<div class="alerta dup"><b>⚠ Posible solicitud duplicada</b><p style="margin:6px 0">Ya existe una solicitud muy parecida del mismo solicitante. Compárelas y decida:</p>
      <table><thead><tr><th></th><th>Solicitud existente</th><th>Solicitud nueva</th></tr></thead><tbody>
      <tr><td><b>Código</b></td><td>${dup.codigo}</td><td>(se asignará al guardar)</td></tr><tr><td><b>Descripción</b></td><td>${esc(dup.descripcion)}</td><td>${esc(d.descripcion)}</td></tr>
      <tr><td><b>Estado / Prioridad</b></td><td>${dup.estado} · ${dup.prioridad || 'Sin prioridad'}</td><td>— · ${d.prioridad}</td></tr><tr><td><b>Recepción</b></td><td>${fmt(dup.fechaRecepcion)}</td><td>${fmt(new Date())}</td></tr></tbody></table>
      <p class="pie" style="margin:0">Las solicitudes no se eliminan automáticamente.</p><div class="acciones"><button type="button" class="btn" id="bDup">Es duplicada: registrar vinculada a ${dup.codigo}</button>
      <button type="button" class="btn sec" id="bNo">No es duplicada: registrar de todos modos</button></div></div>`;
      $('#bDup').onclick = () => guardar(d, dup.codigo); $('#bNo').onclick = () => guardar(d, null); $('#zonaDup').scrollIntoView({ block: 'center' }); return;
    }
    guardar(d, null);
  }
  function guardar(d, original) {
    try {
      const s = g.registrar(d.usuario, d.descripcion, d.categoria, { prioridad: d.prioridad, asunto: d.asunto });
      if (original) g.marcarDuplicada(s.codigo, original);
      vRegistrar(); $('#zonaAviso').innerHTML = `<div class="alerta ok"><b>✔ Solicitud registrada correctamente</b><p style="margin:6px 0">Código: <b>${s.codigo}</b> · Categoría: ${esc(s.categoria)} · Prioridad: ${bPrio(s.prioridad)} · Estado: ${bEst(s.estado)}<br>Fecha y hora de recepción: <b>${fmt(s.fechaRecepcion)}</b>
      ${original ? `<br>Vinculada como duplicada de <b>${original}</b>` : ''}</p><a href="#/solicitud/${s.codigo}">Ver detalle de la solicitud →</a></div>`; window.scrollTo(0, 0);
    } catch (e) { $('#zonaDup').innerHTML = `<div class="error">${esc(e.message)}</div>`; }
  }

  // ---- 3. VISTA SOLICITUDES ----
  function vSolicitudes() {
    const cats = g.categorias.map((c) => c.nombre);
    $('#vista').innerHTML = `<h1 class="titulo">${usuario().rol === 'Solicitante' ? 'Mis solicitudes' : 'Solicitudes de soporte técnico'}</h1><p class="sub">Consulta, filtros y orden por prioridad. Use 👁 para una vista rápida.</p>
    <div class="panel"><div class="barra"><div style="flex:2"><label>Buscar</label><input id="fTexto" placeholder="Código, solicitante o texto" value="${esc(filtros.texto)}"></div>
    <div><label>Categoría</label><select id="fCat">${opciones(cats, filtros.categoria, 'Todas')}</select></div><div><label>Estado</label><select id="fEst">${opciones(['Pendiente', 'En proceso', 'Atendida'], filtros.estado, 'Todos')}</select></div>
    <div><label>Prioridad</label><select id="fPri">${opciones(PRIO, filtros.prioridad, 'Todas')}</select></div>
    <div><label>Ordenar por</label><select id="fOrd"><option value="prioridad" ${filtros.orden === 'prioridad' ? 'selected' : ''}>Prioridad (mayor primero)</option><option value="reciente" ${filtros.orden === 'reciente' ? 'selected' : ''}>Recepción (más reciente)</option></select></div>
    <div style="align-self:flex-end"><button class="btn ${filtros.soloAlta ? 'peligro' : 'sec'}" id="bAlta">⚠ Solo alta prioridad</button></div></div>
    <div style="margin-top:12px"><button class="btn sec" id="bCsv">↓ Exportar a Excel (CSV)</button></div></div>
    <div class="panel" id="cajaTabla"></div>`;

    const rep = () => {
      const todos = visibles(filtros), tot = todos.length, maxP = Math.max(1, Math.ceil(tot / POR_PAG));
      if (pagina > maxP) pagina = maxP;
      const sub = todos.slice((pagina - 1) * POR_PAG, pagina * POR_PAG);
      $('#cajaTabla').innerHTML = tabla(sub) + (tot > 0 ? `<div class="pag"><button class="btn sec" id="pAnt" ${pagina === 1 ? 'disabled' : ''}>Anterior</button>
        <span>Mostrando ${(pagina - 1) * POR_PAG + 1}-${Math.min(pagina * POR_PAG, tot)} de ${tot} · Página ${pagina}/${maxP}</span>
        <button class="btn sec" id="pSig" ${pagina === maxP ? 'disabled' : ''}>Siguiente</button></div>` : '');
      ligarVer($('#cajaTabla'));
      if (tot > 0) {
        $('#pAnt').onclick = () => { pagina--; rep(); };
        $('#pSig').onclick = () => { pagina++; rep(); };
      }
    };
    $('#fTexto').oninput = (e) => { filtros.texto = e.target.value; pagina = 1; rep(); };
    $('#fCat').onchange = (e) => { filtros.categoria = e.target.value; pagina = 1; rep(); };
    $('#fEst').onchange = (e) => { filtros.estado = e.target.value; pagina = 1; rep(); };
    $('#fPri').onchange = (e) => { filtros.prioridad = e.target.value; pagina = 1; rep(); };
    $('#fOrd').onchange = (e) => { filtros.orden = e.target.value; pagina = 1; rep(); };
    $('#bAlta').onclick = () => { filtros.soloAlta = !filtros.soloAlta; $('#bAlta').className = `btn ${filtros.soloAlta ? 'peligro' : 'sec'}`; pagina = 1; rep(); };
    $('#bCsv').onclick = () => descargar('solicitudes_SCGSST.csv', g.solicitudesCSV(), 'text/csv;charset=utf-8');
    rep();
  }

  // ---- 4. VISTA DETALLE DETALLADO ----
  function vDetalle(codigo) {
    const s = g.obtener(codigo); if (!s) { $('#vista').innerHTML = '<div class="error">Solicitud no encontrada.</div>'; return; }
    const esPropia = usuario().rol === 'Solicitante' && s.usuario === usuario().nombre;
    const editable = esSoporte();
    $('#vista').innerHTML = `<h1 class="titulo">Solicitud ${s.codigo}</h1><p class="sub">Registrada el ${fmt(s.fechaRecepcion)} por ${esc(s.usuario)}</p><div id="dAv"></div>
    <div class="cols"><div><div class="panel"><h3>Información de la incidencia</h3>${ficha(s)}</div>
    <div class="panel"><h3>Historial de cambios</h3>${s.cambios.length === 0 ? '<p class="pie">Sin cambios registrados.</p>' : `<table><thead><tr><th>Fecha</th><th>Campo</th><th>Anterior</th><th>Nuevo</th></tr></thead><tbody>${s.cambios.map((c) => `<tr><td>${fmt(c.fecha)}</td><td>${c.campo}</td><td>${esc(c.anterior || '—')}</td><td><b>${esc(c.nuevo)}</b></td></tr>`).join('')}</tbody></table>`}</div></div>
    <div>${editable ? `<div class="panel"><h3>Acciones del personal de soporte</h3>
    <form id="fEst"><div class="campo"><label>Asignar prioridad</label><select id="dPrio">${opciones(PRIO, s.prioridad, 'Sin prioridad')}</select></div>
    <div class="campo"><label>Cambiar estado</label><select id="dEst">${opciones(['Pendiente', 'En proceso', 'Atendida'], s.estado)}</select></div>
    <div class="campo" id="cSol"><label>Solución aplicada ${s.estado === 'Atendida' ? '<span class="req">*</span>' : ''}</label><textarea id="dSol" placeholder="Describa la solución aplicada...">${esc(s.solucion)}</textarea></div>
    <button class="btn full" type="submit">Guardar cambios</button></form></div>` : ''}</div></div>`;

    if (editable) {
      $('#fEst').onsubmit = (ev) => {
        ev.preventDefault();
        try {
          const pr = $('#dPrio').value, est = $('#dEst').value, sol = $('#dSol').value;
          if (pr !== (s.prioridad || '')) g.asignarPrioridad(s.codigo, pr);
          if (est !== s.estado) g.actualizarEstado(s.codigo, est, sol);
          else if (est === 'Atendida' && sol !== s.solucion) { s.solucion = sol; g.guardar(); }
          aviso('Solicitud actualizada correctamente');
          vDetalle(codigo);
        } catch (e) { $('#dAv').innerHTML = `<div class="error">${esc(e.message)}</div>`; }
      };
    }
  }

  // ---- 5. VISTA HISTORIAL ----
  function vHistorial() {
    const lista = g.historialAtendidas();
    $('#vista').innerHTML = `<h1 class="titulo">Historial de solicitudes atendidas</h1><p class="sub">Problemas solucionados y acciones realizadas</p>
    <div class="panel">${lista.length === 0 ? '<p class="pie">No hay solicitudes atendidas.</p>' : `<table><thead><tr><th>Código</th><th>Solicitante</th><th>Categoría</th><th>Problema</th><th>Solución o acción realizada</th><th>Atendida el</th><th>Acciones</th></tr></thead><tbody>
    ${lista.map((s) => `<tr><td><b>${s.codigo}</b></td><td>${esc(s.usuario)}</td><td>${esc(s.categoria)}</td><td>${esc(s.asunto)}</td><td>${esc(s.solucion || '—')}</td><td>${fmt(s.fechaAtencion)}</td><td><a href="#/solicitud/${s.codigo}">Ver</a></td></tr>`).join('')}</tbody></table>`}</div>`;
  }

  // ---- 6. VISTA CATEGORÍAS ----
  function vCategorias() {
    $('#vista').innerHTML = `<h1 class="titulo">Gestión de categorías de incidencias</h1><p class="sub">Catálogo para clasificar las solicitudes</p>
    <div class="panel"><h3>Nueva categoría</h3><div class="barra"><div style="flex:1"><label>Nombre *</label><input id="cNom" placeholder="Nombre de la categoría"></div>
    <div style="flex:2"><label>Descripción</label><input id="cDes" placeholder="Descripción"></div><button class="btn" id="cAdd">+ Nueva categoría</button></div><div id="cErr"></div></div>
    <div class="panel"><table><thead><tr><th>ID</th><th>Categoría</th><th>Descripción</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>
    ${g.categorias.map((c) => `<tr><td><b>${c.id}</b></td><td>${esc(c.nombre)}</td><td>${esc(c.descripcion)}</td>
    <td><span class="badge ${c.activo ? 'b-Atendida' : 'b-sin'}">${c.activo ? 'Activo' : 'Inactivo'}</span></td>
    <td><button class="btn-i" data-cat="${c.id}" title="Pausar o activar">${c.activo ? '⏸' : '▶'}</button> <button class="btn-i" data-del="${c.id}" title="Eliminar">🗑</button></td></tr>`).join('')}
    </tbody></table></div><div style="margin-top:16px"><button class="btn peligro" id="cReset">Restablecer datos de ejemplo</button> <span class="sub" style="margin-left:10px">Los datos se guardan en este navegador (localStorage).</span></div>`;

    $('#cAdd').onclick = () => { try { g.agregarCategoria({ nombre: $('#cNom').value, descripcion: $('#cDes').value }); aviso('Categoría creada'); vCategorias(); } catch (e) { $('#cErr').innerHTML = `<div class="error">${esc(e.message)}</div>`; } };
    document.querySelectorAll('[data-cat]').forEach((b) => b.onclick = () => { g.alternarCategoria(b.dataset.cat); vCategorias(); });
    document.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => { g.eliminarCategoria(b.dataset.del); vCategorias(); });
    $('#cReset').onclick = () => { if (confirm('¿Restablecer solicitudes, usuarios y categorías de ejemplo?')) { g.reiniciarEjemplo(); aviso('Datos restablecidos'); vCategorias(); } };
  }

  // ---- 7. VISTA USUARIOS ----
  function vUsuarios() {
    $('#vista').innerHTML = `<h1 class="titulo">Gestión de usuarios</h1><p class="sub">Solo el Administrador administra las cuentas y sus roles</p>
    <div class="panel"><h3>Nuevo usuario</h3><div class="barra">
      <div><label>Usuario *</label><input id="uUsu" placeholder="usuario"></div>
      <div><label>Nombre completo *</label><input id="uNom" placeholder="Nombre y apellidos"></div>
      <div><label>Correo *</label><input id="uCor" placeholder="correo@empresa.com"></div>
      <div><label>Rol *</label><select id="uRol">${opciones(ROLES, 'Solicitante')}</select></div>
      <div><label>Contraseña *</label><input id="uCla" type="password" placeholder="mínimo 6 caracteres"></div>
      <button class="btn" id="uAdd">+ Agregar</button>
    </div><div id="uErr"></div></div>
    
    <div class="panel">
      <table>
        <thead><tr><th>Usuario</th><th>Nombre</th><th>Correo</th><th>Rol</th><th>Estado</th><th>Acciones</th></tr></thead>
        <tbody>${g.usuarios.map((u) => `<tr>
          <td><b>${esc(u.usuario)}</b></td><td>${esc(u.nombre)}</td><td>${esc(u.correo)}</td>
          <td><span class="badge b-En_proceso">${esc(u.rol)}</span></td>
          <td><span class="badge ${u.activo ? 'b-Atendida' : 'b-sin'}">${u.activo ? 'Activo' : 'Inactivo'}</span></td>
          <td>
            <button class="btn btn-sm sec btn-edit-u" data-user="${esc(u.usuario)}">✏️ Editar</button>
            ${u.usuario === usuario().usuario ? '' : `<button class="btn-i" data-u="${esc(u.usuario)}">${u.activo ? 'Desactivar' : 'Activar'}</button>`}
          </td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`;

    $('#uAdd').onclick = () => {
      try {
        g.agregarUsuario({ usuario: $('#uUsu').value, nombre: $('#uNom').value, correo: $('#uCor').value, rol: $('#uRol').value, clave: $('#uCla').value });
        aviso('Usuario agregado'); vUsuarios();
      } catch (e) { $('#uErr').innerHTML = `<div class="error">${esc(e.message)}</div>`; }
    };
    document.querySelectorAll('[data-u]').forEach((b) => b.onclick = () => { g.alternarUsuario(b.dataset.u); vUsuarios(); });
    document.querySelectorAll('.btn-edit-u').forEach((b) => b.onclick = () => abrirModalEditarUsuario(b.dataset.user));
  }

  function abrirModalEditarUsuario(username) {
    const u = g.usuarios.find((x) => x.usuario.toLowerCase() === username.toLowerCase());
    if (!u) return;

    const modalEl = $('#modal');
    modalEl.innerHTML = `
      <div class="modal-caja">
        <h3>Editar Usuario: ${esc(u.usuario)}</h3>
        <form id="formEditUser">
          <label>Nombre Completo:</label>
          <input id="mNom" value="${esc(u.nombre)}" required>
          <label>Correo Electrónico:</label>
          <input id="mCor" value="${esc(u.correo)}" required>
          <label>Rol Asignado:</label>
          <select id="mRol">${opciones(ROLES, u.rol)}</select>
          <label>Nueva Contraseña (dejar en blanco para conservar actual):</label>
          <input type="password" id="mCla" placeholder="Mínimo 6 caracteres">
          <div class="acciones" style="display:flex; justify-content:flex-end; gap:8px; margin-top:16px;">
            <button type="button" class="btn sec" id="mCerrar">Cancelar</button>
            <button type="submit" class="btn">Guardar Cambios</button>
          </div>
        </form>
      </div>
    `;
    modalEl.classList.remove('oculto');

    $('#mCerrar').onclick = () => modalEl.classList.add('oculto');
    $('#formEditUser').onsubmit = (e) => {
      e.preventDefault();
      try {
        g.actualizarUsuario(username, {
          nombre: $('#mNom').value,
          correo: $('#mCor').value,
          rol: $('#mRol').value,
          clave: $('#mCla').value
        });
        modalEl.classList.add('oculto');
        aviso('Usuario actualizado correctamente');
        vUsuarios();
      } catch (err) { alert(err.message); }
    };
  }

  function descargar(nombre, contenido, tipo) {
    const url = URL.createObjectURL(new Blob([contenido], { type: tipo })); const a = document.createElement('a');
    a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  // ---- 8. VISTA RESPALDO Y CONEXIÓN EXCEL ----
  function vRespaldo() {
    const l = [...g.solicitudes.values()];
    $('#vista').innerHTML = `<h1 class="titulo">Respaldo de datos</h1><p class="sub">Dónde se guardan los registros y cómo llevárselos</p>
    
    <div class="panel">
      <h3>🟢 Base de Datos Excel Directa (.xlsx)</h3>
      <p>Vincule su archivo Excel local para sincronizar todas las modificaciones en directo:</p>
      <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap; margin-top:10px;">
        <button id="btnVincularExcel" class="btn">📂 Vincular Archivo Excel Local (.xlsx)</button>
        <button id="btnDescargarExcel" class="btn sec">📊 Descargar Copia Excel (.xlsx)</button>
        <span id="lblEstadoExcel" style="font-weight:600; color:var(--mut);">
          ${handleArchivoExcel ? `Vinculado a (${handleArchivoExcel.name})` : 'Estado: No vinculado'}
        </span>
      </div>
    </div>

    <div class="panel"><h3>¿Dónde se guardan los datos localmente?</h3>
    <p>Las solicitudes, los usuarios y las categorías se guardan <b>dentro de este navegador</b> (almacenamiento local), en la clave <code>scgsst_datos_v2</code>. No se crea ningún archivo en la carpeta del proyecto.</p>
    <p>Para verlos: pulse <b>F12</b> → pestaña <b>Aplicación</b> (Application) → <b>Almacenamiento local</b> (Local Storage) → seleccione la dirección de esta página.</p>
    <div class="alerta"><b>Importante:</b> cada forma de abrir el sistema tiene su propio almacén. Si lo abre con doble clic (<code>file://</code>) y luego con Live Server (<code>localhost:5500</code>), verá datos distintos. Use siempre la misma. Si borra los datos del navegador, también se borran los registros.</div>
    <p class="pie">Ahora hay <b>${l.length}</b> solicitudes, <b>${g.usuarios.length}</b> usuarios y <b>${g.categorias.length}</b> categorías.</p></div>
    
    <div class="panel"><h3>Exportar</h3><div class="acciones"><button class="btn" id="eSol">↓ Solicitudes (Excel / CSV)</button>
    <button class="btn" id="eUsu">↓ Usuarios (Excel / CSV)</button><button class="btn" id="eJson">↓ Respaldo completo (.json)</button></div>
    <p class="pie">El CSV se abre con Excel. El respaldo .json contiene todo y sirve para restaurar los datos.</p></div>
    
    <div class="panel"><h3>Restaurar desde un respaldo</h3><div class="campo"><input type="file" id="fImp" accept=".json"></div><div id="impErr"></div>
    <p class="pie">Reemplaza todos los datos actuales por los del archivo.</p></div>`;

    $('#btnVincularExcel').onclick = async () => {
      if (!window.showOpenFilePicker) {
        alert('Para la vinculación automática al disco duro debe abrir el sistema mediante http://localhost (ej. con Live Server en VS Code). De lo contrario, utilice "Descargar Copia Excel".');
        return;
      }
      try {
        [handleArchivoExcel] = await window.showOpenFilePicker({
          types: [{
            description: 'Archivos de Excel',
            accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] }
          }]
        });
        $('#lblEstadoExcel').textContent = `Estado: Vinculado a (${handleArchivoExcel.name})`;
        $('#lblEstadoExcel').style.color = '#2e7d32';
        aviso('Archivo Excel vinculado correctamente');
        sincronizarArchivoExcelDirecto();
      } catch (e) { aviso('No se seleccionó archivo'); }
    };

    $('#btnDescargarExcel').onclick = () => {
      const wb = g.generarLibroExcel(window.XLSX);
      window.XLSX.writeFile(wb, `SCGSST_BaseDeDatos_${new Date().toISOString().slice(0, 10)}.xlsx`);
    };

    $('#eSol').onclick = () => descargar('solicitudes_SCGSST.csv', g.solicitudesCSV(), 'text/csv;charset=utf-8');
    $('#eUsu').onclick = () => descargar('usuarios_SCGSST.csv', g.usuariosCSV(), 'text/csv;charset=utf-8');
    $('#eJson').onclick = () => descargar(`respaldo_SCGSST_${new Date().toISOString().slice(0, 10)}.json`, g.exportarJSON(), 'application/json');
    $('#fImp').onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      const r = new FileReader(); r.onload = () => { try { g.importarJSON(r.result); aviso('Respaldo restaurado correctamente'); vRespaldo(); } catch (err) { $('#impErr').innerHTML = `<div class="error">${esc(err.message)}</div>`; } };
      r.readAsText(f);
    };
  }

  // ---- ENRUTADOR PRINCIPAL ----
  function render() {
    if (!sesion()) return;
    const hash = location.hash.replace('#/', '') || 'inicio';
    const menuEl = document.querySelectorAll('#menu a');
    menuEl.forEach((a) => a.classList.toggle('activo', a.dataset.v === hash));

    if (hash.startsWith('solicitud/')) vDetalle(hash.split('/')[1]);
    else if (hash === 'inicio') vInicio();
    else if (hash === 'registrar') vRegistrar();
    else if (hash === 'solicitudes') vSolicitudes();
    else if (hash === 'historial' && esSoporte()) vHistorial();
    else if (hash === 'categorias' && esSoporte()) vCategorias();
    else if (hash === 'usuarios' && esAdmin()) vUsuarios();
    else if (hash === 'respaldo' && esAdmin()) vRespaldo();
    else vInicio();
  }

  window.addEventListener('hashchange', render);
  window.addEventListener('load', () => { sesion(); render(); });
})();