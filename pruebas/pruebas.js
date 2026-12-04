/* SCGSST - 5 pruebas unitarias y 5 integradas del Sprint 2 */
(function (global) {
  const L = (typeof module !== 'undefined' && module.exports) ? require('../js/solicitudes.js') : global;
  const { GestorSolicitudes, ErrorValidacion, sonSimilares, ordenarPorPrioridad } = L;
  const PRUEBAS = [];
  const prueba = (id, tipo, hu, nombre, expone, fn) => PRUEBAS.push({ id, tipo, hu, nombre, expone, fn });

  // --- ayudas de verificación (guardan lo esperado y lo obtenido para mostrarlo) ---
  function igual(ctx, obtenido, esperado) {
    ctx.obtenido = JSON.stringify(obtenido); ctx.esperado = JSON.stringify(esperado);
    if (ctx.obtenido !== ctx.esperado) throw new Error('Se esperaba ' + ctx.esperado + ' y se obtuvo ' + ctx.obtenido);
  }
  function lanza(ctx, fn, Tipo) {
    try { fn(); } catch (e) { if (e instanceof Tipo) { ctx.obtenido = 'Error de validación'; ctx.esperado = 'Error de validación'; return; } throw e; }
    throw new Error('Se esperaba un error de validación y no ocurrió');
  }
  let t0 = 0;
  const reloj = () => { t0 += 1; return new Date(2026, 9, 12, 8, t0); };   // avanza 1 minuto por llamada
  const nuevo = () => { t0 = 0; return new GestorSolicitudes(reloj); };

  // ===================== UNITARIAS =====================
  prueba('CU01', 'Unitaria', 'HU07', 'Asigna una prioridad válida', false, (c) => {
    const g = nuevo(); const s = g.registrar('jperez', 'No abre el correo', 'Software');
    g.asignarPrioridad(s.codigo, 'Alta'); igual(c, g.obtener(s.codigo).prioridad, 'Alta');
  });
  prueba('CU02', 'Unitaria', 'HU07', 'Rechaza una prioridad inválida', false, (c) => {
    const g = nuevo(); const s = g.registrar('jperez', 'No abre el correo', 'Software');
    lanza(c, () => g.asignarPrioridad(s.codigo, 'Urgentísima'), ErrorValidacion);
    if (g.obtener(s.codigo).prioridad !== null) throw new Error('La prioridad no debía cambiar');
  });
  prueba('CU03', 'Unitaria', 'HU08', 'Identifica solo las de alta prioridad', false, (c) => {
    const g = nuevo(); const a = g.registrar('u1', 'Servidor caído', 'Red'); const b = g.registrar('u2', 'Cambiar mouse', 'Hardware');
    g.asignarPrioridad(a.codigo, 'Alta'); g.asignarPrioridad(b.codigo, 'Baja');
    igual(c, [g.esAltaPrioridad(a.codigo), g.esAltaPrioridad(b.codigo)], [true, false]);
  });
  prueba('CU04', 'Unitaria', 'HU05', 'Detecta descripciones similares', false, (c) => {
    igual(c, [sonSimilares('No puedo ingresar al sistema', 'no puedo ingresar al  sistema!'), sonSimilares('No puedo ingresar al sistema', 'La impresora no imprime')], [true, false]);
  });
  prueba('CU05', 'Unitaria', 'HU09', 'Ordena por prioridad y antigüedad', true, (c) => {
    const s = (cod, prio, h) => ({ codigo: cod, prioridad: prio, fechaRecepcion: new Date(2026, 9, 10, h) });
    const desordenadas = [s('C', 'Baja', 8), s('D', null, 7), s('B', 'Alta', 11), s('A', 'Alta', 9), s('E', 'Media', 10)];
    igual(c, ordenarPorPrioridad(desordenadas).map((x) => x.codigo), ['A', 'B', 'E', 'C', 'D']);
  });

  // ===================== INTEGRADAS =====================
  prueba('CI01', 'Integrada', 'HU01 + HU07', 'Registrar y priorizar se refleja al consultar', false, (c) => {
    const g = nuevo(); const s = g.registrar('mlopez', 'Falla la VPN', 'Red'); g.asignarPrioridad(s.codigo, 'Media');
    const o = g.obtener(s.codigo); igual(c, [o.codigo, o.prioridad, o.fechaRecepcion instanceof Date], ['SCGSST-001', 'Media', true]);
  });
  prueba('CI02', 'Integrada', 'HU07 + HU09', 'La lista sale ordenada según las prioridades', false, (c) => {
    const g = nuevo(); const baja = g.registrar('u1', 'Cambiar teclado', 'Hardware'); const alta = g.registrar('u2', 'Sistema de notas caído', 'Software'); const media = g.registrar('u3', 'Pantalla parpadea', 'Hardware');
    g.asignarPrioridad(baja.codigo, 'Baja'); g.asignarPrioridad(alta.codigo, 'Alta'); g.asignarPrioridad(media.codigo, 'Media');
    igual(c, g.solicitudesOrdenadas().map((x) => x.codigo), [alta.codigo, media.codigo, baja.codigo]);
  });
  prueba('CI03', 'Integrada', 'HU01 + HU05', 'Detecta un duplicado de solicitud ya registrada', false, (c) => {
    const g = nuevo(); const o = g.registrar('rdiaz', 'No puedo iniciar sesión en el aula virtual', 'Software');
    const dup = g.buscarDuplicado('rdiaz', 'No puedo iniciar sesion en el aula virtual'); const otro = g.buscarDuplicado('rdiaz', 'Se rompió el proyector del salón');
    igual(c, [dup && dup.codigo, otro], [o.codigo, null]);
  });
  prueba('CI04', 'Integrada', 'HU03 + HU07 + HU04', 'El historial guarda los cambios en orden', false, (c) => {
    const g = nuevo(); const s = g.registrar('kruiz', 'Impresora sin tinta', 'Hardware');
    g.asignarPrioridad(s.codigo, 'Media'); g.actualizarEstado(s.codigo, 'En proceso'); g.actualizarEstado(s.codigo, 'Atendida', 'Se cambió el cartucho de tinta');
    const h = g.historialUsuario('kruiz'); igual(c, [h.length, h[0].cambios.map((x) => [x.campo, x.anterior, x.nuevo])],
      [1, [['prioridad', null, 'Media'], ['estado', 'Pendiente', 'En proceso'], ['estado', 'En proceso', 'Atendida']]]);
  });
  prueba('CI05', 'Integrada', 'HU01 a HU09', 'Flujo completo del incremento', true, (c) => {
    const g = nuevo(); const a = g.registrar('ana', 'Sin acceso a la base de datos', 'Software'); const b = g.registrar('ana', 'Mouse defectuoso', 'Hardware'); const x = g.registrar('luis', 'Red sin internet en laboratorio', 'Red');
    g.asignarPrioridad(a.codigo, 'Alta'); g.asignarPrioridad(b.codigo, 'Baja'); g.asignarPrioridad(x.codigo, 'Alta');
    igual(c, [g.altasPrioridades().map((s) => s.codigo).sort(), g.solicitudesOrdenadas().map((s) => s.codigo), g.historialUsuario('ana').map((s) => s.codigo)],
      [[a.codigo, x.codigo], [a.codigo, x.codigo, b.codigo], [b.codigo, a.codigo]]);
  });

  function ejecutar() {
    return PRUEBAS.map((p) => { const ctx = {}; let ok = true, error = '';
      try { p.fn(ctx); } catch (e) { ok = false; error = e.message; }
      return { id: p.id, tipo: p.tipo, hu: p.hu, nombre: p.nombre, expone: p.expone, ok, error, esperado: ctx.esperado || '', obtenido: ctx.obtenido || '' }; });
  }
  const api = { ejecutar, PRUEBAS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else global.Pruebas = api;
})(typeof window !== 'undefined' ? window : globalThis);
