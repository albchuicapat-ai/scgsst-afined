/* SCGSST - Lógica de Negocio y Base de Datos */
(function (global) {
  const PRIORIDADES = ['Alta', 'Media', 'Baja',];
  const ESTADOS = ['Pendiente', 'En proceso', 'Atendida', 'No Procede'];
  const ROLES = ['Administrador', 'Soporte', 'Solicitante'];
  const UMBRAL_DUPLICADO = 0.85;
  const CLAVE = 'scgsst_datos_v2';

  class ErrorValidacion extends Error {}

  function normalizar(texto) {
    return String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
  }

  function distancia(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 0; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++)
      for (let j = 1; j <= b.length; j++)
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }

  function sonSimilares(a, b, umbral = UMBRAL_DUPLICADO) {
    const x = normalizar(a), y = normalizar(b), largo = Math.max(x.length, y.length);
    return largo === 0 ? true : 1 - distancia(x, y) / largo >= umbral;
  }

  function ordenarPorPrioridad(solicitudes) {
    const rango = (p) => { const i = PRIORIDADES.indexOf(p); return i === -1 ? PRIORIDADES.length : i; };
    return [...solicitudes].sort((a, b) => rango(a.prioridad) - rango(b.prioridad) || a.fechaRecepcion - b.fechaRecepcion);
  }

  const CATEGORIAS_BASE = [
    { id: 'CAT-01', nombre: 'Hardware', descripcion: 'Problemas con equipos físicos (computadoras, impresoras, etc.)', activo: true },
    { id: 'CAT-02', nombre: 'Software', descripcion: 'Errores en aplicaciones o sistemas', activo: true },
    { id: 'CAT-03', nombre: 'Red', descripcion: 'Conectividad y acceso a internet', activo: true },
    { id: 'CAT-04', nombre: 'Accesos', descripcion: 'Problemas de cuentas y permisos', activo: true },
    { id: 'CAT-05', nombre: 'Otros', descripcion: 'Otros tipos de incidencias', activo: true }
  ];

  const slug = (n) => normalizar(n).replace(/\s+/g, '.');
  const USUARIOS_BASE = [
    { usuario: 'admin', clave: 'admin2026', nombre: 'Administrador del Sistema', correo: 'admin@empresa.com', rol: 'Administrador', activo: true },
    { usuario: 'coordinador', clave: 'soporte2026', nombre: 'Coordinador de Soporte', correo: 'soporte@empresa.com', rol: 'Soporte', activo: true },
    ...['Juan Pérez', 'María López', 'Carlos Ruiz', 'Ana Torres', 'Luis García'].map((n) =>
      ({ usuario: slug(n), clave: 'usuario2026', nombre: n, correo: slug(n) + '@empresa.com', rol: 'Solicitante', activo: true }))
  ];

  const emailValido = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

  class GestorSolicitudes {
    constructor(reloj = () => new Date(), almacen = null) {
      this.reloj = reloj;
      this.almacen = almacen;
      this.solicitudes = new Map();
      this.contador = 0;
      this.categorias = CATEGORIAS_BASE.map((c) => ({ ...c }));
      this.usuarios = USUARIOS_BASE.map((u) => ({ ...u }));
      if (almacen) this.cargar();
    }

    guardar() {
      if (!this.almacen) return;
      this.almacen.setItem(CLAVE, JSON.stringify({
        contador: this.contador,
        categorias: this.categorias,
        usuarios: this.usuarios,
        solicitudes: [...this.solicitudes.values()]
      }));
    }

    cargar() {
      try {
        const txt = this.almacen.getItem(CLAVE);
        if (!txt) { this.reiniciarEjemplo(); return false; }
        this.aplicar(JSON.parse(txt));
        return true;
      } catch (e) {
        this.reiniciarEjemplo();
        return false;
      }
    }

    aplicar(d) {
      const f = (x) => (x ? new Date(x) : null);
      this.contador = d.contador || 0;
      this.categorias = d.categorias && d.categorias.length ? d.categorias : CATEGORIAS_BASE.map(c => ({...c}));
      this.usuarios = d.usuarios && d.usuarios.length ? d.usuarios : USUARIOS_BASE.map(u => ({...u}));
      
      if (!this.usuarios.some(u => u.usuario.toLowerCase() === 'admin')) {
        this.usuarios.unshift(USUARIOS_BASE[0]);
      }

      this.solicitudes = new Map();
      (d.solicitudes || []).forEach((s) => {
        s.fechaRecepcion = f(s.fechaRecepcion);
        s.fechaAtencion = f(s.fechaAtencion);
        s.cambios = (s.cambios || []).map((c) => ({ ...c, fecha: f(c.fecha) }));
        this.solicitudes.set(s.codigo, s);
      });
    }

    autenticar(usuarioInput, claveInput) {
      const uClean = String(usuarioInput || '').trim().toLowerCase();
      const cClean = String(claveInput || '').trim();
      return this.usuarios.find(
        (u) => u.activo && u.usuario.toLowerCase() === uClean && u.clave.trim() === cClean
      ) || null;
    }

    // ---- Categorías ----
    agregarCategoria({ nombre, descripcion }) {
      if (!nombre || !nombre.trim()) throw new ErrorValidacion('El nombre de la categoría es obligatorio');
      if (this.categorias.some((c) => c.nombre.toLowerCase() === nombre.trim().toLowerCase())) throw new ErrorValidacion('La categoría ya existe');
      const id = 'CAT-' + String(this.categorias.length + 1).padStart(2, '0');
      const nueva = { id, nombre: nombre.trim(), descripcion: (descripcion || '').trim(), activo: true };
      this.categorias.push(nueva);
      this.guardar();
      return nueva;
    }
    alternarCategoria(id) {
      const c = this.categorias.find((x) => x.id === id);
      if (c) { c.activo = !c.activo; this.guardar(); }
      return c;
    }
    eliminarCategoria(id) {
      this.categorias = this.categorias.filter((x) => x.id !== id);
      this.guardar();
    }

    // ---- Usuarios ----
    agregarUsuario({ usuario, nombre, correo, rol, clave }) {
      if (![usuario, nombre, correo, rol, clave].every((x) => x && String(x).trim())) throw new ErrorValidacion('Complete todos los campos obligatorios');
      if (!emailValido(correo)) throw new ErrorValidacion('El correo no tiene un formato válido');
      if (!ROLES.includes(rol)) throw new ErrorValidacion('Rol no válido');
      if (String(clave).length < 6) throw new ErrorValidacion('La contraseña debe tener al menos 6 caracteres');
      const uClean = String(usuario).trim().toLowerCase();
      if (this.usuarios.some((u) => u.usuario.toLowerCase() === uClean)) throw new ErrorValidacion('El nombre de usuario ya existe');

      const nuevo = { usuario: uClean, nombre: String(nombre).trim(), correo: String(correo).trim(), rol, clave: String(clave).trim(), activo: true };
      this.usuarios.push(nuevo);
      this.guardar();
      return nuevo;
    }

    actualizarUsuario(usuarioTarget, { rol, clave, nombre, correo }) {
      const u = this.usuarios.find((x) => x.usuario.toLowerCase() === String(usuarioTarget).toLowerCase());
      if (!u) throw new ErrorValidacion('El usuario no existe.');
      if (rol) u.rol = rol;
      if (clave && String(clave).trim()) u.clave = String(clave).trim();
      if (nombre && String(nombre).trim()) u.nombre = String(nombre).trim();
      if (correo && String(correo).trim()) u.correo = String(correo).trim();
      this.guardar();
      return u;
    }

    alternarUsuario(usuarioTarget) {
      const u = this.usuarios.find((x) => x.usuario.toLowerCase() === String(usuarioTarget).toLowerCase());
      if (u) { u.activo = !u.activo; this.guardar(); }
      return u;
    }

    solicitantes() { return this.usuarios.filter((u) => u.rol === 'Solicitante' && u.activo); }

    // ---- Solicitudes ----
    registrar(usuario, descripcion, categoria, extras = {}) {
      if (!usuario || !descripcion || !String(descripcion).trim() || !categoria) throw new ErrorValidacion('Solicitante, descripción y categoría son obligatorios');
      if (String(descripcion).trim().length < 10) throw new ErrorValidacion('La descripción debe tener al menos 10 caracteres');
      this.contador += 1;
      const codigo = 'SCGSST-' + String(this.contador).padStart(3, '0');
      const u = this.usuarios.find((x) => x.nombre === usuario);
      const sol = {
        codigo, usuario, correo: extras.correo || (u ? u.correo : ''), categoria,
        asunto: extras.asunto || String(descripcion).trim().slice(0, 60),
        descripcion: String(descripcion).trim(), prioridad: extras.prioridad || null,
        estado: 'Pendiente', fechaRecepcion: this.reloj(), fechaAtencion: null,
        solucion: '', duplicadaDe: null, cambios: []
      };
      this.solicitudes.set(codigo, sol);
      this.guardar();
      return sol;
    }

    obtener(codigo) { return this.solicitudes.get(codigo); }

    actualizarEstado(codigo, nuevoEstado, solucion = '') {
      if (!ESTADOS.includes(nuevoEstado)) throw new ErrorValidacion('Estado no válido: ' + nuevoEstado);
      const s = this.obtener(codigo);
      if (!s) throw new ErrorValidacion('Solicitud no encontrada');
      const ahora = this.reloj();
      s.cambios.push({ campo: 'estado', anterior: s.estado, nuevo: nuevoEstado, fecha: ahora });
      s.estado = nuevoEstado;
      if (nuevoEstado === 'Atendida') {
        s.solucion = String(solucion).trim();
        s.fechaAtencion = ahora;
      }
      this.guardar();
      return s;
    }

    asignarPrioridad(codigo, prioridad) {
      if (!PRIORIDADES.includes(prioridad)) throw new ErrorValidacion('Prioridad no válida: ' + prioridad);
      const s = this.obtener(codigo);
      if (!s) throw new ErrorValidacion('Solicitud no encontrada');
      s.cambios.push({ campo: 'prioridad', anterior: s.prioridad, nuevo: prioridad, fecha: this.reloj() });
      s.prioridad = prioridad;
      this.guardar();
      return s;
    }

    marcarDuplicada(codigo, original) {
      const s = this.obtener(codigo);
      if (s) { s.duplicadaDe = original; this.guardar(); }
      return s;
    }

    buscarDuplicado(usuario, descripcion) {
      return [...this.solicitudes.values()].find((s) => s.usuario === usuario && sonSimilares(s.descripcion, descripcion)) || null;
    }

    listar(f = {}) {
      const t = f.texto ? normalizar(f.texto) : '';
      let r = [...this.solicitudes.values()].filter((s) =>
        (!t || normalizar([s.codigo, s.usuario, s.asunto, s.descripcion].join(' ')).includes(t)) &&
        (!f.categoria || s.categoria === f.categoria) &&
        (!f.estado || s.estado === f.estado) &&
        (!f.prioridad || s.prioridad === f.prioridad) &&
        (!f.soloAlta || s.prioridad === 'Alta')
      );

      if (f.orden === 'reciente') {
        r.sort((a, b) => b.fechaRecepcion - a.fechaRecepcion);
      } else {
        r = ordenarPorPrioridad(r);
      }
      return r;
    }
    esAltaPrioridad(codigo) {
      const s = this.obtener(codigo);
      return Boolean(s && s.prioridad === 'Alta');
    }

    altasPrioridades() {
      return this.listar({ soloAlta: true });
    }

    solicitudesOrdenadas() {
      return this.listar();
    }

    historialUsuario(usuario) {
      return [...this.solicitudes.values()]
        .filter((s) => s.usuario === usuario)
        .sort((a, b) => b.fechaRecepcion - a.fechaRecepcion);
    }
    historialAtendidas() {
      return [...this.solicitudes.values()].filter((s) => s.estado === 'Atendida')
        .sort((a, b) => (b.fechaAtencion || 0) - (a.fechaAtencion || 0));
    }

    // ---- Exportación Excel / CSV / JSON ----
    exportarJSON() {
      return JSON.stringify({
        sistema: 'SCGSST', version: 2, exportado: new Date().toISOString(),
        contador: this.contador, categorias: this.categorias, usuarios: this.usuarios,
        solicitudes: [...this.solicitudes.values()]
      }, null, 2);
    }

    importarJSON(texto) {
      let d; try { d = JSON.parse(texto); } catch (e) { throw new ErrorValidacion('El archivo no es un respaldo válido'); }
      if (d.sistema !== 'SCGSST' || !Array.isArray(d.solicitudes)) throw new ErrorValidacion('El archivo no es un respaldo del SCGSST');
      this.aplicar(d);
      this.guardar();
    }

    generarLibroExcel(XLSX) {
      const wb = XLSX.utils.book_new();

      const dataSol = [...this.solicitudes.values()].map((s) => ({
        'Código': s.codigo, 'Solicitante': s.usuario, 'Correo': s.correo,
        'Categoría': s.categoria, 'Asunto': s.asunto, 'Descripción': s.descripcion,
        'Prioridad': s.prioridad || 'Sin prioridad', 'Estado': s.estado,
        'Fecha Recepción': s.fechaRecepcion ? s.fechaRecepcion.toISOString().replace('T', ' ').slice(0, 19) : '',
        'Fecha Atención': s.fechaAtencion ? s.fechaAtencion.toISOString().replace('T', ' ').slice(0, 19) : '',
        'Solución': s.solucion || '', 'Duplicada De': s.duplicadaDe || ''
      }));

      const dataHist = [];
      let cId = 1;
      this.solicitudes.forEach((s) => {
        (s.cambios || []).forEach((c) => {
          dataHist.push({
            'ID Cambio': `HIST-${String(cId++).padStart(4, '0')}`,
            'Código Solicitud': s.codigo,
            'Fecha y Hora': c.fecha ? c.fecha.toISOString().replace('T', ' ').slice(0, 19) : '',
            'Campo Modificado': c.campo,
            'Valor Anterior': c.anterior || '—',
            'Valor Nuevo': c.nuevo
          });
        });
      });

      const dataUsr = this.usuarios.map((u) => ({
        'Usuario': u.usuario, 'Nombre Completo': u.nombre, 'Correo Electrónico': u.correo,
        'Rol': u.rol, 'Contraseña': u.clave, 'Estado': u.activo ? 'Activo' : 'Inactivo'
      }));

      const dataCat = this.categorias.map((c) => ({
        'ID Categoría': c.id, 'Nombre': c.nombre, 'Descripción': c.descripcion,
        'Estado': c.activo ? 'Activa' : 'Inactiva'
      }));

      const dataDV = [
        { 'Estados': 'Pendiente', 'Prioridades': 'Alta', 'Roles': 'Administrador' },
        { 'Estados': 'En proceso', 'Prioridades': 'Media', 'Roles': 'Soporte' },
        { 'Estados': 'Atendida', 'Prioridades': 'Baja', 'Roles': 'Solicitante' }
      ];

      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dataSol), 'Solicitudes');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dataHist), 'Historial_Cambios');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dataUsr), 'Usuarios');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dataCat), 'Categorias');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dataDV), 'Listas_DV');

      return wb;
    }

    reiniciarEjemplo() {
      const d = (dia, mes, h, mi) => new Date(2026, mes - 1, dia, h, mi);
      const mk = (n, usuario, categoria, prioridad, estado, desc, fecha, extra = {}) => {
        const u = USUARIOS_BASE.find((x) => x.nombre === usuario) || USUARIOS_BASE[0];
        return {
          codigo: 'SCGSST-' + String(n).padStart(3, '0'), usuario, correo: u.correo,
          categoria, asunto: desc.slice(0, 60), descripcion: desc, prioridad, estado,
          fechaRecepcion: fecha, fechaAtencion: null, solucion: '', duplicadaDe: null, cambios: [], ...extra
        };
      };
      const lista = [
        mk(1, 'Juan Pérez', 'Hardware', 'Alta', 'En proceso', 'La impresora no funciona correctamente y muestra un error', d(22, 9, 9, 15), { cambios: [{ campo: 'estado', anterior: 'Pendiente', nuevo: 'En proceso', fecha: d(22, 9, 11, 0) }] }),
        mk(2, 'María López', 'Accesos', 'Media', 'Pendiente', 'No puedo ingresar al sistema académico con mi usuario', d(22, 9, 10, 30)),
        mk(3, 'Carlos Ruiz', 'Red', 'Alta', 'Atendida', 'Sin conexión a internet en el laboratorio 3', d(23, 9, 11, 20), { solucion: 'Se reinició el switch y se verificó la conectividad.', fechaAtencion: d(23, 9, 12, 40), cambios: [{ campo: 'estado', anterior: 'Pendiente', nuevo: 'En proceso', fecha: d(23, 9, 11, 45) }, { campo: 'estado', anterior: 'En proceso', nuevo: 'Atendida', fecha: d(23, 9, 12, 40) }] }),
        mk(4, 'Ana Torres', 'Accesos', 'Media', 'En proceso', 'Mi cuenta de correo institucional está bloqueada', d(24, 9, 14, 5), { cambios: [{ campo: 'estado', anterior: 'Pendiente', nuevo: 'En proceso', fecha: d(24, 9, 15, 0) }] }),
        mk(5, 'Luis García', 'Software', 'Baja', 'Atendida', 'El programa de ofimática no abre documentos', d(25, 9, 16, 40), { solucion: 'Se reinstaló el paquete de oficina.', fechaAtencion: d(26, 9, 9, 30), cambios: [{ campo: 'estado', anterior: 'Pendiente', nuevo: 'Atendida', fecha: d(26, 9, 9, 30) }] }),
        mk(6, 'Juan Pérez', 'Software', 'Media', 'Pendiente', 'Se requiere instalar el antivirus actualizado', d(28, 9, 8, 50)),
        mk(7, 'María López', 'Red', 'Alta', 'Pendiente', 'El servidor de archivos no responde', d(29, 9, 9, 10)),
        mk(8, 'Ana Torres', 'Hardware', 'Baja', 'Pendiente', 'El mouse del equipo 12 no responde', d(30, 9, 10, 25)),
        mk(9, 'María López', 'Hardware', 'Alta', 'Atendida', 'problema con pc', d(3, 11, 19, 55), { solucion: 'Se cambio fuente de poder', fechaAtencion: d(3, 11, 19, 55) })
      ];
      this.solicitudes = new Map(lista.map((s) => [s.codigo, s]));
      this.contador = lista.length;
      this.categorias = CATEGORIAS_BASE.map((c) => ({ ...c }));
      this.usuarios = USUARIOS_BASE.map((u) => ({ ...u }));
      this.guardar();
    }
  }

  const api = { GestorSolicitudes, ErrorValidacion, sonSimilares, ordenarPorPrioridad, PRIORIDADES, ESTADOS, ROLES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else Object.assign(global, api);
})(typeof window !== 'undefined' ? window : globalThis);
