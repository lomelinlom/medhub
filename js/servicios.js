// ÚNICA puerta de las pantallas a los datos reales. La seguridad la aplica la base de datos:
// aquí solo se piden datos y se les da la forma que esperan las vistas.
(function () {
  const db = App.supabase;
  const e = encodeURIComponent;
  const fallo = (m) => { throw new Error(m); };
  const texto = (v, que) => String(v || "").trim() || fallo(`Completa el campo «${que}».`);
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const uno = (filas, que) => filas[0] || fallo(`No se encontró ${que}.`);
  const valido = (id, que) => (/^[0-9a-f-]{36}$/i.test(id) ? id : fallo(`No se encontró ${que}.`));
  const orden = "order=orden.asc,nombre.asc";
  const siguiente = (lista) => Math.max(-1, ...lista.map((x) => x.orden)) + 1;

  let perfil = null;
  const opcionesPorPregunta = new Map(); // id de pregunta -> ids de sus opciones, en el orden mostrado

  const laminas = new Map(); // archivo -> dirección temporal en este navegador

  const PERSONA = "select=id,nombre,correo,rol,suspendida,ve_laminas,semestre,creado_en,licencias(tipo,permanente,vence_en),permisos_acceso!permisos_acceso_usuario_id_fkey(materia_id,capitulo_id,unidad_id)";
  function persona(f) {
    const l = f.licencias;
    const vence = l?.vence_en ?? null;
    return {
      id: f.id, nombre: f.nombre || f.correo.split("@")[0], correo: f.correo, rol: f.rol, creada: f.creado_en,
      tipo: l?.tipo ?? null, vence, activa: !f.suspendida, laminas: f.ve_laminas, semestre: f.semestre ?? null,
      estado: f.suspendida ? "suspendida" : !l ? "sin-licencia" : vence && new Date(vence) < new Date() ? "vencida" : "activa",
      permisos: f.permisos_acceso.map((p) => (p.materia_id ? { ambito: "materia", id: p.materia_id } : p.capitulo_id ? { ambito: "capitulo", id: p.capitulo_id } : { ambito: "unidad", id: p.unidad_id })),
    };
  }
  const leerPersona = async (id) => persona(uno(await db.leer(`perfiles?id=eq.${valido(id, "la cuenta")}&${PERSONA}`), "la cuenta"));

  const CATALOGO = `select=id,nombre,descripcion,publicada,orden,capitulos(id,nombre,orden,unidades(id,nombre,orden,tema,detalle,demo))&${orden}&capitulos.${orden}&capitulos.unidades.${orden}`;
  async function arbolEstudiante() {
    const [ms, mias] = await Promise.all([db.leer(`materias?${CATALOGO}`), db.funcion("mis_unidades")]);
    const info = new Map(mias.map((x) => [x.unidad_id, x]));
    ms.forEach((m) => m.capitulos.forEach((c) => c.unidades.forEach((u) => {
      const i = info.get(u.id);
      Object.assign(u, { preguntas: i?.preguntas ?? 0, clinicas: i?.clinicas ?? 0, acceso: !!i?.acceso, mejor: i?.mejor ?? null });
    })));
    return ms;
  }

  // Solución de una pregunta, con posiciones en lugar de identificadores
  const solucion = (pregunta, f) => { const ids = opcionesPorPregunta.get(pregunta) || []; return { elegida: ids.indexOf(f.elegida), correcta: ids.indexOf(f.correcta), explicacion: f.explicacion, lamina: f.lamina ? { archivo: f.lamina, titulo: f.lamina_titulo } : null }; };

  const RUTA_UNIDAD = "select=id,nombre,tema,detalle,capitulos(id,nombre,materias(id,nombre))";
  async function ubicar(id) {
    const u = uno(await db.leer(`unidades?id=eq.${valido(id, "la unidad")}&${RUTA_UNIDAD}`), "la unidad");
    return { unidad: { id: u.id, nombre: u.nombre, tema: u.tema, detalle: u.detalle }, capitulo: { id: u.capitulos.id, nombre: u.capitulos.nombre }, materia: u.capitulos.materias };
  }

  const INTENTO = "select=id,unidad_id,aciertos,total,entregado_en,unidades(nombre,capitulos(nombre))";
  const intento = (i) => ({ id: i.id, fecha: i.entregado_en, unidadId: i.unidad_id, unidad: i.unidades?.nombre ?? "Unidad no disponible",
    capitulo: i.unidades?.capitulos?.nombre ?? "Capítulo no disponible", aciertos: i.aciertos, total: i.total, porcentaje: pct(i.aciertos, i.total) });
  const historialDe = async (id) => (await db.leerTodo(`intentos?usuario_id=eq.${id}&${INTENTO}&order=entregado_en.desc,id.asc`)).map(intento);
  const historial = () => historialDe(db.usuario());
  const REVISION = "respuestas_estudiante(orden,enunciado,opciones,elegida,correcta,explicacion,clinica)&respuestas_estudiante.order=orden.asc";

  // Lo que una cuenta puede abrir según su tipo y permisos (la base de datos es quien lo hace cumplir)
  const incluye = (u, m, c, x) => m.publicada && (u.tipo === "demo" ? x.demo : u.tipo === "completa" && u.permisos.some((p) => p.id === ({ materia: m.id, capitulo: c.id, unidad: x.id })[p.ambito]));
  const reciente = (a, b) => (!a || (b && new Date(b) > new Date(a)) ? b ?? null : a);
  const totales = (is) => ({ intentos: is.length, respondidas: suma(is, "total"), promedio: pct(suma(is, "aciertos"), suma(is, "total")) });

  function agrupar(lista, clave, id = clave) {
    const g = new Map();
    lista.forEach((i) => {
      const v = g.get(i[id]) || { nombre: i[clave], aciertos: 0, total: 0 };
      v.aciertos += i.aciertos;
      v.total += i.total;
      g.set(i[id], v);
    });
    return [...g.values()].map((v) => ({ ...v, porcentaje: pct(v.aciertos, v.total) }));
  }
  const suma = (lista, k) => lista.reduce((s, i) => s + i[k], 0);

  const guardarLicencia = (id, tipo, vence) => db.funcion("admin_guardar_licencia", { p_usuario: id, p_tipo: tipo, p_vence: vence });

  App.servicios = {
    // ---- Sesión ----
    async sesion() {
      if (!db.usuario()) { perfil = null; return null; }
      if (perfil?.id !== db.usuario()) perfil = await leerPersona(db.usuario());
      return perfil;
    },
    async entrar(correo, contrasena) {
      await db.entrar(texto(correo, "Correo"), contrasena || fallo("Completa el campo «Contraseña»."));
      perfil = null;
    },
    // Falla con `sinSesion` si la sesión se cerró en el servidor, por ejemplo al cambiar la contraseña.
    // En un estudiante sirve además como aviso de que tiene la página abierta.
    comprobarSesion: () => (!db.usuario() ? null : perfil?.id === db.usuario() && perfil.rol === "estudiante" ? db.funcion("estoy_aqui") : db.leer("roles?select=*&limit=1")),
    // Cada persona cambia la suya; el administrador cambia la de un estudiante con cambiarContrasena.
    async cambiarMiContrasena(actual, nueva, repetida) {
      if (!actual) fallo("Escribe tu contraseña actual.");
      if ((nueva || "").length < 8) fallo("La contraseña nueva debe tener al menos 8 caracteres.");
      if (new TextEncoder().encode(nueva).length > 72) fallo("La contraseña nueva es demasiado larga.");
      if (nueva !== repetida) fallo("Las contraseñas nuevas no coinciden.");
      if (nueva === actual) fallo("La contraseña nueva debe ser distinta de la actual.");
      await db.cambiarContrasena((await this.sesion()).correo, actual, nueva);
    },
    async salir() { perfil = null; laminas.forEach((x) => URL.revokeObjectURL(x)); laminas.clear(); opcionesPorPregunta.clear(); await db.salir(); },

    // ---- Estudiante ----
    estudianteActual: () => leerPersona(db.usuario()),
    materias: arbolEstudiante,
    async materia(id) { return (await arbolEstudiante()).find((m) => m.id === id) || fallo("No se encontró la materia."); },
    async cuestionario(unidadId) {
      const [lugar, mias, vistas] = await Promise.all([ubicar(unidadId), db.funcion("mis_unidades"), db.funcion("explicaciones_vistas", { p_unidad: unidadId })]);
      if (!mias.find((x) => x.unidad_id === unidadId)?.acceso) fallo("Esta unidad no está incluida en tu acceso.");
      const ps = await db.leerTodo(`preguntas?unidad_id=eq.${unidadId}&select=id,enunciado,clinica,opciones!opciones_pregunta_id_fkey(id,texto,orden)&order=orden.asc,creada_en.asc,id.asc&opciones.order=orden.asc`);
      ps.forEach((p) => opcionesPorPregunta.set(p.id, p.opciones.map((o) => o.id)));
      return { ...lugar, preguntas: ps.map((p) => ({ id: p.id, enunciado: p.enunciado, clinica: p.clinica, opciones: p.opciones.map((o) => o.texto) })),
        vistas: Object.fromEntries((vistas || []).map((x) => [x.pregunta_id, solucion(x.pregunta_id, x)])) };
    },
    // Pide la explicación de una pregunta ya respondida. El servidor deja fija esa respuesta.
    async explicar(preguntaId, posicion) {
      const f = await db.funcion("explicar_pregunta", { p_pregunta: preguntaId, p_opcion: opcionesPorPregunta.get(preguntaId)?.[posicion] ?? null });
      return solucion(preguntaId, uno(f, "la explicación"));
    },
    async lamina(archivo) {
      if (!laminas.has(archivo)) laminas.set(archivo, URL.createObjectURL(await db.archivo(`laminas/${e(archivo)}`)));
      return laminas.get(archivo);
    },
    // Resúmenes que esta cuenta puede abrir: "capítulo/tema" -> archivo. Prefiere la versión con figuras.
    async resumenes() {
      const filas = await db.leer("resumenes?select=archivo,capitulo_id,tema&order=con_figuras.asc");
      return Object.fromEntries(filas.map((r) => [`${r.capitulo_id}/${r.tema}`, r.archivo]));
    },
    async resumen(archivo) {
      if (!laminas.has(archivo)) laminas.set(archivo, URL.createObjectURL(await db.archivo(`resumenes/${e(archivo)}`)));
      return laminas.get(archivo);
    },
    // La calificación ocurre en el servidor. respuestas = { idPregunta: posición elegida }
    entregar: (unidadId, respuestas, clinica) => db.funcion("entregar_cuestionario", { p_unidad: unidadId, p_clinica: !!clinica,
      p_respuestas: Object.fromEntries(Object.entries(respuestas).map(([p, i]) => [p, opcionesPorPregunta.get(p)?.[i]])) }),
    async resultado(id) {
      const [filas, mias] = await Promise.all([
        db.leer(`intentos?id=eq.${valido(id, "el resultado")}&usuario_id=eq.${db.usuario()}&${INTENTO},${REVISION}`),
        db.funcion("mis_unidades")]);
      const i = uno(filas, "el resultado");
      return { ...intento(i), acceso: !!mias.find((x) => x.unidad_id === i.unidad_id)?.acceso, detalle: i.respuestas_estudiante };
    },
    historial,
    async estadisticasPersonales() {
      const h = await historial();
      return { ...totales(h),
        unidades: new Set(h.map((i) => i.unidadId)).size, evolucion: h.slice(0, 10).reverse(),
        porCapitulo: agrupar(h, "capitulo").sort((a, b) => b.porcentaje - a.porcentaje) };
    },

    // ---- Avisos ----
    async misAvisos() {
      const yo = db.usuario();
      const [as, ls] = await Promise.all([db.leer("avisos?select=id,texto,creado_en&order=creado_en.desc&limit=50"), db.leer(`avisos_leidos?usuario_id=eq.${yo}&select=aviso_id`)]);
      const vistos = new Set(ls.map((l) => l.aviso_id));
      return as.filter((a) => !vistos.has(a.id)).map((a) => ({ id: a.id, texto: a.texto, fecha: a.creado_en }));
    },
    leerAviso: (id) => db.funcion("leer_aviso", { p_aviso: id }),

    // ---- Administrador ----
    async avisos() {
      return (await db.leerTodo("avisos?select=id,texto,semestre,usuario_id,creado_en,avisos_leidos(usuario_id)&order=creado_en.desc,id.asc"))
        .map((a) => ({ id: a.id, texto: a.texto, semestre: a.semestre, usuarioId: a.usuario_id, fecha: a.creado_en, leidos: a.avisos_leidos.map((l) => l.usuario_id) }));
    },
    enviarAviso: (d) => db.funcion("admin_enviar_aviso", { p_texto: texto(d.texto, "Aviso"), p_semestre: d.semestre ?? null, p_usuario: d.usuarioId ?? null }),
    borrarAviso: (id) => db.funcion("admin_borrar_aviso", { p_aviso: id }),
    async usuarios() { return (await db.leerTodo(`perfiles?rol=eq.estudiante&${PERSONA}&order=creado_en.asc,id.asc`)).map(persona); },
    // Quién está en línea y cuándo entró cada estudiante por última vez: id -> { enLinea, ultima }
    async visitas() { return new Map((await db.funcion("admin_actividad")).map((a) => [a.usuario_id, { enLinea: !!a.en_linea, ultima: a.ultimo_acceso }])); },
    usuario: leerPersona,
    // Cuentas, materias publicadas y cuestionarios terminados, del más reciente al más antiguo. Las pantallas hacen los cálculos.
    async tablero() {
      const [us, vs, ms, filas] = await Promise.all([this.usuarios(), this.visitas(), db.leer(`materias?${CATALOGO}`),
        db.leerTodo("intentos?select=id,usuario_id,unidad_id,aciertos,total,entregado_en&order=entregado_en.desc,id.asc")]);
      const lugar = new Map(ms.flatMap((m) => m.capitulos.flatMap((c) => c.unidades.map((x) => [x.id, { unidad: x.nombre, capituloId: c.id, capitulo: c.nombre, materiaId: m.id, materia: m.nombre }]))));
      const suyos = new Set(us.map((u) => u.id));
      const intentos = filas.filter((f) => suyos.has(f.usuario_id)).map((f) => ({ id: f.id, usuarioId: f.usuario_id, unidadId: f.unidad_id, fecha: f.entregado_en, aciertos: f.aciertos, total: f.total, porcentaje: pct(f.aciertos, f.total),
        ...(lugar.get(f.unidad_id) ?? { unidad: "Unidad no disponible", capitulo: "Capítulo no disponible" }) }));
      const ultimo = new Map([...intentos].reverse().map((i) => [i.usuarioId, i.fecha]));
      return { intentos, usuarios: us.map((u) => ({ ...u, enLinea: !!vs.get(u.id)?.enLinea, ultima: reciente(vs.get(u.id)?.ultima, ultimo.get(u.id)) })),
        materias: ms.filter((m) => m.publicada).map((m) => ({ id: m.id, nombre: m.nombre, capitulos: m.capitulos.map((c) => ({ id: c.id, nombre: c.nombre, unidades: c.unidades.length })) })) };
    },
    // Cada respuesta contestada en cuestionarios terminados, para saber qué preguntas se fallan más
    async respuestasDadas() {
      const filas = await db.leerTodo("respuestas_estudiante?elegida=not.is.null&select=pregunta_id,enunciado,opciones,elegida,correcta,intentos(usuario_id,unidad_id,entregado_en,unidades(nombre,capitulos(nombre)))&order=id.asc");
      return filas.filter((f) => f.intentos).map((f) => ({ clave: f.pregunta_id || f.enunciado, enunciado: f.enunciado, correcta: f.opciones[f.correcta], acierto: f.elegida === f.correcta,
        usuarioId: f.intentos.usuario_id, unidadId: f.intentos.unidad_id, fecha: f.intentos.entregado_en, unidad: f.intentos.unidades?.nombre ?? "Unidad no disponible", capitulo: f.intentos.unidades?.capitulos?.nombre ?? "Capítulo no disponible" }));
    },
    // Una fila por cuenta: cuánto ha practicado y cuándo estuvo activa. Primero la más reciente.
    async progresos() {
      const [us, ms, filas, act] = await Promise.all([this.usuarios(), db.leer(`materias?${CATALOGO}`),
        db.leerTodo("intentos?select=id,usuario_id,unidad_id,aciertos,total,entregado_en&order=entregado_en.desc,id.asc"), db.funcion("admin_actividad")]);
      const info = new Map(act.map((a) => [a.usuario_id, a]));
      return us.map((u) => {
        const is = filas.filter((f) => f.usuario_id === u.id);
        const hechas = new Set(is.map((f) => f.unidad_id));
        const abiertas = ms.flatMap((m) => m.capitulos.flatMap((c) => c.unidades.filter((x) => incluye(u, m, c, x) || hechas.has(x.id))));
        const a = info.get(u.id);
        return { ...u, ...totales(is), practicadas: abiertas.filter((x) => hechas.has(x.id)).length, unidades: abiertas.length,
          aMedias: a?.a_medias ?? 0, ultima: reciente(a?.ultimo_acceso, is[0]?.entregado_en) };
      }).sort((a, b) => new Date(b.ultima || 0) - new Date(a.ultima || 0));
    },
    // Todo lo que ha hecho una cuenta, capítulo por capítulo
    async progreso(id) {
      const u = await leerPersona(id);
      const [ms, h, medias, act] = await Promise.all([db.leer(`materias?${CATALOGO}`), historialDe(id), db.funcion("admin_a_medias", { p_usuario: id }), db.funcion("admin_actividad")]);
      const capitulos = ms.flatMap((m) => m.capitulos.map((c) => {
        const unidades = c.unidades.map((x) => {
          const is = h.filter((i) => i.unidadId === x.id);
          return { id: x.id, nombre: x.nombre, incluida: incluye(u, m, c, x), intentos: is.length, mejor: is.length ? Math.max(...is.map((i) => i.porcentaje)) : null,
            ultimo: is[0] ?? null, aMedias: medias.filter((f) => f.unidad_id === x.id) };
        }).filter((x) => x.incluida || x.intentos || x.aMedias.length);
        return { id: c.id, nombre: c.nombre, unidades, practicadas: unidades.filter((x) => x.intentos).length, ...totales(h.filter((i) => c.unidades.some((x) => x.id === i.unidadId))) };
      })).filter((c) => c.unidades.length);
      return { cuenta: u, ...totales(h), capitulos, historial: h, evolucion: h.slice(0, 10).reverse(),
        practicadas: suma(capitulos, "practicadas"), unidades: capitulos.reduce((s, c) => s + c.unidades.length, 0),
        ultimoAcceso: act.find((a) => a.usuario_id === id)?.ultimo_acceso ?? null };
    },
    async resultadoDe(id) {
      const i = uno(await db.leer(`intentos?id=eq.${valido(id, "el resultado")}&${INTENTO},perfiles(id,nombre,correo),${REVISION}`), "el resultado");
      return { ...intento(i), cuenta: { id: i.perfiles.id, nombre: i.perfiles.nombre || i.perfiles.correo }, detalle: i.respuestas_estudiante };
    },
    // La cuenta se crea en el servidor; después se le asigna la licencia.
    async crearUsuario(d) {
      const nombre = texto(d.nombre, "Nombre");
      const correo = texto(d.correo, "Correo");
      if ((d.contrasena || "").length < 8) fallo("La contraseña debe tener al menos 8 caracteres.");
      if (!d.permanente && !d.vence) fallo("Elige una fecha de vencimiento o marca la cuenta como permanente.");
      const { id } = await db.servidor("crear-cuenta", { nombre, correo, contrasena: d.contrasena });
      await this.guardarUsuario({ ...d, id, activa: true });
      return id;
    },
    async guardarUsuario(d) {
      const nombre = texto(d.nombre, "Nombre");
      if (!["demo", "completa"].includes(d.tipo)) fallo("Elige un tipo de cuenta.");
      if (!d.permanente && !d.vence) fallo("Elige una fecha de vencimiento o marca la cuenta como permanente.");
      await db.funcion("admin_guardar_cuenta", { p_usuario: d.id, p_nombre: nombre, p_suspendida: !d.activa, p_laminas: d.laminas ?? null });
      await guardarLicencia(d.id, d.tipo, d.permanente ? null : d.vence);
      if (d.semestre !== undefined) await this.guardarSemestre(d.id, d.semestre);
    },
    guardarSemestre: (id, semestre) => db.funcion("admin_guardar_semestre", { p_usuario: id, p_semestre: semestre || null }),
    async cambiarLaminas(id, ver) {
      const u = await leerPersona(id);
      await db.funcion("admin_guardar_cuenta", { p_usuario: id, p_nombre: u.nombre, p_suspendida: !u.activa, p_laminas: !!ver });
    },
    async cambiarContrasena(id, contrasena) {
      if ((contrasena || "").length < 8) fallo("La contraseña debe tener al menos 8 caracteres.");
      await db.funcion("admin_cambiar_contrasena", { p_usuario: id, p_contrasena: contrasena });
    },
    reiniciarProgreso: (id) => db.funcion("admin_reiniciar_progreso", { p_usuario: id }),
    eliminarUsuario: (id) => db.funcion("admin_eliminar_cuenta", { p_usuario: id }),
    guardarPermisos: (id, permisos) => db.funcion("admin_guardar_permisos", { p_usuario: id, p_permisos: permisos }),
    async cambiarVencimiento(id, vence) {
      const u = await leerPersona(id);
      if (!u.tipo || !vence) fallo("Edita la cuenta para cambiar su licencia.");
      await guardarLicencia(id, u.tipo, vence);
    },
    async contenido() {
      const [ms, ps] = await Promise.all([db.leer(`materias?${CATALOGO}`), db.leerTodo("preguntas?select=id,unidad_id,clinica&order=id.asc")]);
      const n = {}; const nc = {};
      ps.forEach((p) => { n[p.unidad_id] = (n[p.unidad_id] || 0) + 1; if (p.clinica) nc[p.unidad_id] = (nc[p.unidad_id] || 0) + 1; });
      ms.forEach((m) => m.capitulos.forEach((c) => c.unidades.forEach((u) => Object.assign(u, { preguntas: n[u.id] || 0, clinicas: nc[u.id] || 0, acceso: true, mejor: null }))));
      return ms;
    },
    async guardarMateria(d) {
      const c = { nombre: texto(d.nombre, "Nombre"), descripcion: String(d.descripcion || "").trim(), publicada: !!d.publicada };
      if (d.id) return (await db.escribir("PATCH", `materias?id=eq.${d.id}`, c))[0].id;
      return (await db.escribir("POST", "materias", { ...c, orden: siguiente(await db.leer("materias?select=orden")) }))[0].id;
    },
    async guardarCapitulo(d) {
      const nombre = texto(d.nombre, "Nombre");
      if (d.id) return (await db.escribir("PATCH", `capitulos?id=eq.${d.id}`, { nombre }))[0].id;
      return (await db.escribir("POST", "capitulos", { nombre, materia_id: d.materiaId, orden: siguiente(await db.leer(`capitulos?materia_id=eq.${d.materiaId}&select=orden`)) }))[0].id;
    },
    async guardarUnidad(d) {
      const c = { nombre: texto(d.nombre, "Nombre"), tema: String(d.tema || "").trim(), detalle: String(d.detalle || "").trim(), demo: !!d.demo };
      if (d.id) return (await db.escribir("PATCH", `unidades?id=eq.${d.id}`, c))[0].id;
      return (await db.escribir("POST", "unidades", { ...c, capitulo_id: d.capituloId, orden: siguiente(await db.leer(`unidades?capitulo_id=eq.${d.capituloId}&select=orden`)) }))[0].id;
    },
    async preguntas(unidadId) {
      const [lugar, ps] = await Promise.all([ubicar(unidadId), db.leerTodo(`preguntas?unidad_id=eq.${e(unidadId)}&select=id,enunciado,clinica,opciones!opciones_pregunta_id_fkey(id,texto,orden),claves_respuesta!claves_respuesta_pregunta_id_fkey(opcion_id,explicacion)&order=orden.asc,creada_en.asc,id.asc&opciones.order=orden.asc`)]);
      return { ...lugar, preguntas: ps.map((p) => ({ id: p.id, unidadId, enunciado: p.enunciado, clinica: p.clinica, opciones: p.opciones.map((o) => o.texto),
        correcta: p.opciones.findIndex((o) => o.id === p.claves_respuesta?.opcion_id), explicacion: p.claves_respuesta?.explicacion ?? "" })) };
    },
    guardarPregunta(d) {
      return db.funcion("admin_guardar_pregunta", { p_id: d.id ?? null, p_unidad: d.unidadId, p_enunciado: texto(d.enunciado, "Enunciado"),
        p_opciones: d.opciones.map((o) => texto(o, "Opciones")), p_correcta: d.correcta, p_explicacion: d.explicacion || "", p_clinica: !!d.clinica });
    },
    async eliminarPregunta(id) { await db.escribir("DELETE", `preguntas?id=eq.${e(id)}`); },
    async estadisticasGenerales() {
      const [us, ps, filas] = await Promise.all([this.usuarios(), db.leerTodo("preguntas?select=id&order=id.asc"),
        db.leerTodo(`intentos?${INTENTO},perfiles(nombre,correo)&order=entregado_en.desc,id.asc`)]);
      const is = filas.map((f) => ({ ...intento(f), usuario: f.perfiles?.nombre || f.perfiles?.correo || "" }));
      const hoy = new Date();
      const cuenta = (f) => us.filter(f).length;
      return {
        usuarios: us.length, activas: cuenta((u) => u.estado === "activa"), demo: cuenta((u) => u.tipo === "demo"), completas: cuenta((u) => u.tipo === "completa"),
        preguntas: ps.length, intentos: is.length, promedio: pct(suma(is, "aciertos"), suma(is, "total")),
        semanas: Array.from({ length: 8 }, (_, k) => {
          const hasta = new Date(hoy - (7 - k) * 6048e5);
          const desde = new Date(hasta - 6048e5);
          return { fecha: hasta.toISOString(), valor: is.filter((i) => new Date(i.fecha) > desde && (k === 7 || new Date(i.fecha) <= hasta)).length };
        }),
        porUnidad: agrupar(is, "unidad", "unidadId").sort((a, b) => a.porcentaje - b.porcentaje), recientes: is.slice(0, 5),
      };
    },
  };
})();
