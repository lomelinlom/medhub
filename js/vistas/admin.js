(function () {
  const { semestres, nombreSemestre, esc, icono, fecha, fechaCorta, aInput, deInput, dias, vigencia, plural, titulo, migas, cifras, vacio, estado, tipo, tabla, barras, columnas, aviso, dialogo, campo, plegable, porTema, pdfCompleto, conectarImagenes, conectarResumenes, botonesPlegar, conectarPlegar, cantidad, marcaClinica, explicacion, medidor, revision, hace, visto } = App.ui;
  const api = () => App.servicios;
  const delSemestre = (u, valor) => valor === "" || (u.semestre || 0) === +valor; // "0" = sin semestre
  const TODOS_SEMESTRES = () => `<option value="">Todos los semestres</option>${semestres()}<option value="0">Sin semestre</option>`;
  const v = App.vistas;
  const persona = (u) => `<span><a class="enlace" href="#/admin/usuarios/${esc(u.id)}">${esc(u.nombre)}</a><small>${esc(u.correo)}</small></span>`;
  const porVencer = (us) => us.filter((u) => u.activa && u.vence && dias(u.vence) <= 30).sort((a, b) => new Date(a.vence) - new Date(b.vence));
  // ---- Cálculos sobre los cuestionarios terminados ----
  const inicioDia = (atras = 0) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - atras); return d; };
  const entre = (is, desde, hasta) => is.filter((i) => new Date(i.fecha) >= desde && (!hasta || new Date(i.fecha) < hasta));
  const sumar = (l, k) => l.reduce((s, x) => s + x[k], 0);
  const promedio = (is) => (sumar(is, "total") ? Math.round((sumar(is, "aciertos") / sumar(is, "total")) * 100) : null);
  const porcentaje = (is) => (promedio(is) === null ? "–" : promedio(is) + "%");
  const grupos = (l, clave) => { const g = new Map(); l.forEach((x) => g.set(x[clave], [...(g.get(x[clave]) || []), x])); return [...g.values()]; };
  const dificiles = (is) => grupos(is, "unidadId").map((g) => ({ nombre: g[0].unidad, aciertos: sumar(g, "aciertos"), total: sumar(g, "total"), porcentaje: promedio(g) ?? 0 })).filter((x) => x.total && x.porcentaje < 100).sort((a, b) => a.porcentaje - b.porcentaje || b.total - a.total);
  const enColumnas = (datos) => columnas(datos.map((d) => ({ texto: d.valor || "\u00a0", ...d })), Math.max(1, ...datos.map((d) => d.valor)));
  const nCuestionarios = (n) => plural(n, "cuestionario", "cuestionarios");
  const porDia = (is, n) => enColumnas(Array.from({ length: n }, (_, k) => { const d = inicioDia(n - 1 - k); const valor = entre(is, d, inicioDia(n - 2 - k)).length; return { etiqueta: d.getDate(), valor, detalle: `${fecha(d)}: ${nCuestionarios(valor)}` }; }));
  const porSemana = (is, n) => enColumnas(Array.from({ length: n }, (_, k) => { const d = inicioDia((n - k) * 7 - 1); const valor = entre(is, d, inicioDia((n - k - 1) * 7 - 1)).length; return { etiqueta: fechaCorta(d), valor, detalle: `Semana desde el ${fecha(d)}: ${nCuestionarios(valor)}` }; }));

  const inicial = (nombre) => `<span class="inicial" aria-hidden="true">${esc([...String(nombre).trim()][0]?.toUpperCase() || "?")}</span>`;
  const indicadores = (l) => `<dl class="indicadores">${l.map(([t, n, nota]) => `<div><dt>${esc(t)}</dt><dd>${esc(n)}</dd><dd class="nota">${esc(nota)}</dd></div>`).join("")}</dl>`;
  // Suma 30 días al vencimiento; si ya venció, cuenta desde hoy
  const sumar30 = (u) => { const d = new Date(Math.max(new Date(), u.vence ? new Date(u.vence) : 0)); d.setDate(d.getDate() + 30); return deInput(aInput(d)); };

  // Cuenta Demo de un toque, que vence sola a los 2 días. Solo reconoce las que creó este botón (nombre, correo y número
  // deben coincidir) y solo borra las que ya vencieron, para no quitarle el acceso a quien aún la usa.
  const DIAS_DEMO = 2;
  const numeroDemo = (u) => { const n = /^Demo automática (\d+)$/.exec(u.nombre)?.[1]; return n && u.tipo !== "completa" && u.correo === `demo${n}@gmail.com` ? +n : 0; };
  async function nuevaDemo() {
    const us = await api().usuarios();
    const vencidas = us.filter((u) => numeroDemo(u) && u.estado === "vencida");
    let n = Math.max(0, ...us.map(numeroDemo)) + 1;
    while (us.some((u) => u.correo === `demo${n}@gmail.com`)) n += 1;
    const correo = `demo${n}@gmail.com`, contrasena = "Demo" + (1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000));
    await api().crearUsuario({ nombre: `Demo automática ${n}`, correo, contrasena, tipo: "demo", permanente: false, vence: new Date(Date.now() + DIAS_DEMO * 864e5).toISOString(), laminas: false });
    let sinBorrar = false; // La nueva ya sirve aunque falle el borrado; se reintenta la próxima vez
    for (const u of vencidas) try { await api().eliminarUsuario(u.id); } catch { sinBorrar = true; }
    return { sinBorrar, texto: `Página: ${location.origin}${location.pathname}\nCorreo: ${correo}\nContraseña: ${contrasena}` };
  }
  // El permiso para copiar se pide al tocar el botón; el texto llega cuando la cuenta está lista
  async function copiar(promesa) {
    try { await navigator.clipboard.write([new ClipboardItem({ "text/plain": promesa.then((t) => new Blob([t], { type: "text/plain" })) })]); return true; } catch { return false; }
  }
  async function demo(boton) {
    boton.disabled = true; boton.textContent = "Creando…";
    const cuenta = nuevaDemo(); const copiada = copiar(cuenta.then((x) => x.texto));
    try {
      const { texto, sinBorrar } = await cuenta; const lista = await copiada;
      await App.repintar();
      if (lista) aviso(sinBorrar ? "Cuenta Demo copiada. Una vencida no se pudo borrar" : `Cuenta Demo copiada. Vence en ${DIAS_DEMO} días`);
      else dialogo({ titulo: "Cuenta Demo lista", aceptar: "Copiar", cuerpo: `<textarea name="texto" readonly rows="4" aria-label="Datos de la cuenta Demo">${esc(texto)}</textarea>${sinBorrar ? "<p>Una cuenta Demo vencida no se pudo borrar.</p>" : ""}`,
        alGuardar: async (f) => { f.texto.select(); if (!(await copiar(Promise.resolve(texto)))) throw new Error("No se pudo copiar. Selecciona el texto y cópialo."); aviso("Cuenta Demo copiada"); } });
    } catch (x) { aviso(x.message); boton.disabled = false; boton.textContent = "Demo"; }
  }

  // Lo que conviene revisar hoy: cuentas por vencer, estudiantes que dejaron de entrar y promedios bajos
  function pendientes(us, is) {
    const mes = entre(is, inicioDia(29));
    const vigentes = us.filter((u) => u.estado === "activa" && !numeroDemo(u));
    const sinEntrar = (u) => (u.ultima ? -dias(u.ultima) : null);
    const avisos = [
      ...porVencer(us.filter((u) => !numeroDemo(u))).map((u) => ({ u, texto: vigencia(u), renovar: true })),
      ...vigentes.filter((u) => sinEntrar(u) >= 7).sort((a, b) => sinEntrar(b) - sinEntrar(a)).map((u) => ({ u, texto: `Lleva ${sinEntrar(u)} días sin entrar` })),
      ...vigentes.filter((u) => !u.ultima).map((u) => ({ u, texto: "Nunca ha entrado" })),
      ...vigentes.map((u) => ({ u, is: mes.filter((i) => i.usuarioId === u.id) })).filter((x) => x.is.length >= 3 && promedio(x.is) < 60).map((x) => ({ u: x.u, texto: `Va en ${promedio(x.is)}% de aciertos este mes` })),
    ];
    return [...new Set(avisos.map((x) => x.u))].map((u) => { const l = avisos.filter((x) => x.u === u); return { u, texto: l.map((x) => x.texto).join(". "), renovar: l.some((x) => x.renovar) }; });
  }

  v["admin"] = async () => {
    const [d, yo] = await Promise.all([api().tablero(), api().sesion()]);
    const { usuarios: us, intentos: is } = d;
    const semana = entre(is, inicioDia(6)), anterior = entre(is, inicioDia(13), inicioDia(6));
    const activas = us.filter((u) => u.estado === "activa").length;
    const estudiando = new Set(semana.map((i) => i.usuarioId)).size;
    const enLinea = us.filter((u) => u.enLinea);
    const cambio = semana.length - anterior.length;
    const nombres = new Map(us.map((u) => [u.id, u.nombre]));
    const p = pendientes(us, is), malas = dificiles(is).slice(0, 5);
    return { titulo: "Inicio", html: titulo(yo?.nombre && yo.nombre !== yo.correo?.split("@")[0] ? `Hola, ${yo.nombre.split(" ")[0]}` : "Hola", "Así va MedHub esta semana.", '<div class="acciones"><button class="boton sutil" data-demo title="Crea una cuenta Demo que vence en 2 días y copia sus datos">Demo</button><a class="boton" href="#/admin/usuarios/nuevo">Crear cuenta</a></div>')
      + indicadores([
        ["En línea ahora", enLinea.length, enLinea.length ? enLinea.slice(0, 2).map((u) => u.nombre.split(" ")[0]).join(", ") + (enLinea.length > 2 ? ` y ${enLinea.length - 2} más` : "") : "Nadie por ahora"],
        ["Estudiaron esta semana", estudiando, `de ${plural(activas, "cuenta activa", "cuentas activas")}`],
        ["Cuestionarios", semana.length, cambio === 0 ? "Igual que la semana pasada" : `${Math.abs(cambio)} ${cambio > 0 ? "más" : "menos"} que la semana pasada`],
        ["Aciertos", porcentaje(semana), is.length ? `${porcentaje(is)} desde el inicio` : "Sin datos todavía"]])
      + `<section><div class="encabezado"><h2>Para revisar</h2></div>${p.length ? `<ul class="lista atender">${p.slice(0, 6).map((x) => `<li><div class="fila">${inicial(x.u.nombre)}<span><a class="enlace" href="#/admin/progreso/${esc(x.u.id)}">${esc(x.u.nombre)}</a><small>${esc(x.texto)}</small></span>${x.renovar ? `<button class="boton sutil" data-mas="${esc(x.u.id)}" aria-label="Sumar 30 días a ${esc(x.u.nombre)}">+30 días</button>` : ""}</div></li>`).join("")}</ul>${p.length > 6 ? `<p class="nota pie-lista">Y ${p.length - 6} más en <a class="enlace" href="#/admin/progreso">Progreso</a> y <a class="enlace" href="#/admin/vencimientos">Vencimientos</a>.</p>` : ""}` : '<p class="nota">Todo en orden: ninguna cuenta vence pronto y todos han entrado en los últimos días.</p>'}</section>
      <div class="dos"><section><div class="encabezado"><h2>Últimos 14 días</h2><small>Cuestionarios terminados</small></div>${porDia(is, 14)}</section>
      <section><div class="encabezado"><h2>Donde más fallan</h2><a class="enlace" href="#/admin/estadisticas">Ver todo</a></div>${malas.length ? barras(malas) : '<p class="nota">Aparecerá cuando terminen cuestionarios.</p>'}</section></div>
      <section><div class="encabezado"><h2>Lo más reciente</h2><a class="enlace" href="#/admin/progreso">Ver progreso</a></div>${is.length ? `<ul class="lista">${is.slice(0, 6).map((i) => `<li><a class="fila" href="#/admin/resultados/${esc(i.id)}">${inicial(nombres.get(i.usuarioId) || "?")}<span><strong>${esc(nombres.get(i.usuarioId) || "Cuenta")}</strong><small>${esc(i.unidad)}, ${esc(i.capitulo)}</small></span><span class="marca-dato"><b>${i.porcentaje}%</b><small>${hace(i.fecha)}</small></span>${icono("flecha")}</a></li>`).join("")}</ul>` : '<p class="nota">Todavía no hay cuestionarios terminados.</p>'}</section>`,
      montar(raiz) {
        raiz.querySelector("[data-demo]").onclick = (e) => demo(e.currentTarget);
        raiz.querySelectorAll("[data-mas]").forEach((b) => { b.onclick = async () => {
          b.disabled = true;
          const u = us.find((x) => x.id === b.dataset.mas); const hasta = sumar30(u);
          let mensaje = `${u.nombre}: vence el ${fecha(hasta)}`;
          try { await api().cambiarVencimiento(u.id, hasta); } catch (x) { mensaje = x.message; }
          await App.repintar(); aviso(mensaje);
        }; });
      } };
  };

  const acciones = (u) => `<div class="acciones de-cuenta"><a class="enlace" href="#/admin/progreso/${esc(u.id)}" aria-label="Ver el progreso de ${esc(u.nombre)}">Ver progreso</a><a class="enlace" href="#/admin/usuarios/${esc(u.id)}" aria-label="Editar ${esc(u.nombre)}">Editar</a><a class="enlace" href="#/admin/usuarios/${esc(u.id)}/permisos" aria-label="Permisos de ${esc(u.nombre)}">Permisos (${u.permisos.length})</a><button class="enlace aparte" data-reiniciar="${esc(u.id)}" aria-label="Reiniciar progreso de ${esc(u.nombre)}">Reiniciar progreso</button><button class="enlace" data-eliminar="${esc(u.id)}" aria-label="Eliminar ${esc(u.nombre)}">Eliminar</button></div>`;
  const reiniciarProgreso = (u) => dialogo({ titulo: "¿Reiniciar el progreso?", aceptar: "Reiniciar progreso",
    cuerpo: `<p><strong>${esc(u.nombre)}</strong><br>${esc(u.correo)}</p><p>Se borrarán su historial, sus resultados y sus estadísticas, y empezará desde cero. No se puede deshacer.</p><p style="color:var(--suave)">La cuenta, su contraseña y sus permisos no cambian.</p>`,
    alGuardar: async () => { await api().reiniciarProgreso(u.id); aviso(`Progreso de ${u.nombre} reiniciado`); } });
  const eliminarCuenta = (u, alTerminar) => dialogo({ titulo: "¿Eliminar esta cuenta?", aceptar: "Eliminar cuenta",
    cuerpo: `<p><strong>${esc(u.nombre)}</strong><br>${esc(u.correo)}</p><p>Se borrarán también sus permisos, su historial y sus resultados. No se puede deshacer.</p><p style="color:var(--suave)">Si solo quieres quitarle el acceso por un tiempo, edítala y desmarca «Cuenta habilitada».</p>`,
    alGuardar: async () => { await api().eliminarUsuario(u.id); await alTerminar(); aviso("Cuenta eliminada"); } });

  const cambiarContrasena = (u) => dialogo({ titulo: `Cambiar contraseña de ${u.nombre}`, aceptar: "Cambiar contraseña",
    cuerpo: campo("Contraseña nueva", '<input name="contrasena" autocomplete="off" autocapitalize="none" spellcheck="false">', "Al menos 8 caracteres. Anótala para dársela al estudiante: no volverá a mostrarse. La anterior dejará de servir y se cerrará su sesión donde la tenga abierta."),
    alGuardar: async (f) => { await api().cambiarContrasena(u.id, f.contrasena.value); aviso("Contraseña cambiada"); } });

  // Permiso por materia desde la lista: marcada = toda la materia. Los permisos por capítulo o unidad se ajustan en «Permisos».
  const partesDe = (m) => new Set(["materia:" + m.id, ...m.capitulos.flatMap((c) => ["capitulo:" + c.id, ...c.unidades.map((x) => "unidad:" + x.id)])]);
  const casillasMateria = (u, ms) => (u.tipo === "demo" ? "<small>Solo lo marcado como Demo</small>" : `<span class="materias-cuenta">${ms.map((m) => {
    const toda = u.permisos.some((p) => p.ambito === "materia" && p.id === m.id); const partes = partesDe(m);
    return `<label class="marcar"><input type="checkbox" data-materia="${esc(m.id)}" data-cuenta="${esc(u.id)}" aria-label="${esc(u.nombre)} puede ver ${esc(m.nombre)}" ${toda ? "checked" : ""}><span>${esc(m.nombre)}${!toda && u.permisos.some((p) => partes.has(p.ambito + ":" + p.id)) ? "<small>Solo una parte</small>" : ""}</span></label>`;
  }).join("")}</span>`);
  async function cambiarMateria(u, m, ver) {
    const partes = partesDe(m);
    const resto = (await api().usuario(u.id)).permisos.filter((p) => !partes.has(p.ambito + ":" + p.id));
    u.permisos = ver ? [...resto, { ambito: "materia", id: m.id }] : resto;
    await api().guardarPermisos(u.id, u.permisos);
  }

  v["admin/usuarios"] = async () => {
    const [cuentas, contenido, primeras] = await Promise.all([api().usuarios(), api().contenido(), api().visitas()]);
    let visitas = primeras;
    const enLinea = (u) => !!visitas.get(u.id)?.enLinea;
    const us = [...cuentas].sort((a, b) => enLinea(b) - enLinea(a)); // Primero quienes están en línea
    const visita = (u) => `<small class="visita ${enLinea(u) ? "en-linea" : ""}" data-visita="${esc(u.id)}">${esc(visto(visitas.get(u.id)))}</small>`;
    const total = () => { const n = us.filter(enLinea).length; return n ? `${n} en línea ahora` : "Nadie en línea ahora"; };
    const ms = contenido.filter((m) => m.publicada);
    return { titulo: "Usuarios", html: titulo("Usuarios", "Solo el administrador crea cuentas.", '<a class="boton" href="#/admin/usuarios/nuevo">Crear cuenta</a>')
      + `<p class="visita ${us.some(enLinea) ? "en-linea" : ""}" data-en-linea>${total()}</p><div class="filtros de-cuatro"><input type="search" data-f="texto" aria-label="Buscar por nombre o correo" placeholder="Buscar por nombre o correo">
        <select data-f="tipo" aria-label="Tipo"><option value="">Todos los tipos</option><option value="demo">Demo</option><option value="completa">Completa</option></select>
        <select data-f="estado" aria-label="Estado"><option value="">Todos los estados</option><option value="activa">Activa</option><option value="vencida">Vencida</option><option value="suspendida">Suspendida</option><option value="sin-licencia">Sin licencia</option></select>
        <select data-f="semestre" aria-label="Semestre">${TODOS_SEMESTRES()}</select></div><div data-lista></div>`,
      montar(raiz) {
        const f = Object.fromEntries([...raiz.querySelectorAll("[data-f]")].map((x) => [x.dataset.f, x]));
        const pintar = () => {
          const t = f.texto.value.trim().toLowerCase();
          const r = us.filter((u) => (!t || `${u.nombre} ${u.correo}`.toLowerCase().includes(t)) && (!f.tipo.value || u.tipo === f.tipo.value) && (!f.estado.value || u.estado === f.estado.value) && delSemestre(u, f.semestre.value));
          raiz.querySelector("[data-lista]").innerHTML = r.length ? `<ul class="cuentas">${r.map((u) => `<li><div class="quien">${inicial(u.nombre)}<div>${persona(u)}${visita(u)}</div></div>
            <dl><div><dt>Estado</dt><dd>${estado(u.estado)}</dd></div><div><dt>Cuenta</dt><dd>${tipo(u.tipo)}</dd></div><div><dt>Vencimiento</dt><dd>${u.tipo ? fecha(u.vence) : "Sin licencia"}</dd></div><div><dt>Semestre</dt><dd><select data-semestre="${esc(u.id)}" aria-label="Semestre de ${esc(u.nombre)}"><option value="">–</option>${Array.from({ length: 12 }, (_, k) => `<option value="${k + 1}" ${u.semestre === k + 1 ? "selected" : ""}>${k + 1}.º</option>`).join("")}</select></dd></div></dl>
            <div class="puede-ver"><small>Puede ver</small>${casillasMateria(u, ms)}<label class="marcar"><input type="checkbox" data-laminas="${esc(u.id)}" aria-label="${esc(u.nombre)} puede ver las imágenes" ${u.laminas ? "checked" : ""}><span>Imágenes del libro</span></label></div>${acciones(u)}</li>`).join("")}</ul>` : vacio(us.length ? "Ninguna cuenta coincide con la búsqueda." : "Todavía no hay cuentas de estudiantes.");
        };
        const lista = raiz.querySelector("[data-lista]");
        lista.onchange = async (e) => {
          const c = e.target;
          if (c.dataset.semestre) {
            const q = us.find((x) => x.id === c.dataset.semestre); const nuevo = +c.value || null;
            c.disabled = true;
            try { await api().guardarSemestre(q.id, nuevo); q.semestre = nuevo; aviso(`${q.nombre}: ${nombreSemestre(nuevo).toLowerCase()}`); } catch (x) { aviso(x.message); }
            pintar();
            lista.querySelector(`[data-semestre="${CSS.escape(q.id)}"]`)?.focus({ preventScroll: true });
            return;
          }
          if (c.dataset.materia) {
            const q = us.find((x) => x.id === c.dataset.cuenta); const m = ms.find((x) => x.id === c.dataset.materia); const abrir = c.checked;
            c.disabled = true;
            try { await cambiarMateria(q, m, abrir); aviso(abrir ? `${q.nombre} ya puede ver ${m.nombre}` : `${q.nombre} ya no ve ${m.nombre}`); }
            catch (x) { q.permisos = await api().usuario(q.id).then((n) => n.permisos, () => q.permisos); aviso(x.message); }
            pintar();
            lista.querySelector(`[data-cuenta="${CSS.escape(q.id)}"][data-materia="${CSS.escape(m.id)}"]`)?.focus({ preventScroll: true });
            return;
          }
          const u = us.find((x) => x.id === c.dataset.laminas);
          if (!u) return;
          const ver = c.checked;
          c.disabled = true;
          try {
            await api().cambiarLaminas(u.id, ver);
            u.laminas = ver;
            aviso(ver ? `${u.nombre} ya puede ver las imágenes` : `${u.nombre} ya no ve las imágenes`);
          } catch (x) { aviso(x.message); }
          pintar();
          lista.querySelector(`[data-laminas="${CSS.escape(u.id)}"]`)?.focus({ preventScroll: true });
        };
        lista.onclick = (e) => {
          const r = e.target.closest("[data-reiniciar]");
          if (r) reiniciarProgreso(us.find((x) => x.id === r.dataset.reiniciar));
          const b = e.target.closest("[data-eliminar]");
          if (b) eliminarCuenta(us.find((x) => x.id === b.dataset.eliminar), App.repintar);
        };
        Object.values(f).forEach((x) => { x.oninput = pintar; });
        pintar();
        // Cada minuto se actualiza quién está en línea, sin mover la lista
        const reloj = setInterval(async () => {
          if (!lista.isConnected) { clearInterval(reloj); return; }
          if (document.hidden) return;
          try { visitas = await api().visitas(); } catch { return; } // Sin conexión: queda lo último que se supo
          lista.querySelectorAll("[data-visita]").forEach((x) => { const u = us.find((y) => y.id === x.dataset.visita); if (u) x.outerHTML = visita(u); });
          const t = raiz.querySelector("[data-en-linea]");
          t.textContent = total();
          t.classList.toggle("en-linea", us.some(enLinea));
        }, App.config.cadaMinuto || 60000);
      } };
  };

  const aciertos = (x) => (x.intentos ? x.promedio + "%" : "–");

  // Archivo que abre Excel. Un texto que empieza como fórmula se guarda como texto.
  const celda = (x) => { const t = String(x ?? ""); return `"${(/^[=+\-@\t\r]/.test(t) ? "'" + t : t).replace(/"/g, '""')}"`; };
  const aCsv = (filas) => "\ufeff" + filas.map((f) => f.map(celda).join(",")).join("\r\n");
  function descargar(nombre, filas) {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([aCsv(filas)], { type: "text/csv;charset=utf-8" })), download: nombre });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  v["admin/progreso"] = async () => {
    const us = await api().progresos();
    const ordenes = { reciente: () => 0, nombre: (a, b) => a.nombre.localeCompare(b.nombre, "es"), mejor: (a, b) => (b.intentos ? b.promedio : -1) - (a.intentos ? a.promedio : -1), menor: (a, b) => (a.intentos ? a.promedio : 101) - (b.intentos ? b.promedio : 101), avance: (a, b) => b.practicadas - a.practicadas };
    return { titulo: "Progreso", html: titulo("Progreso", "Elige una cuenta para ver todo lo que ha hecho.", us.length ? '<button class="boton sutil" data-descargar>Descargar para Excel</button>' : "")
      + (us.length ? `<div class="filtros"><input type="search" data-buscar aria-label="Buscar por nombre o correo" placeholder="Buscar por nombre o correo">
        <select data-semestre aria-label="Semestre">${TODOS_SEMESTRES()}</select>
        <select data-orden aria-label="Ordenar"><option value="reciente">Actividad más reciente</option><option value="avance">Más unidades practicadas</option><option value="mejor">Mejor promedio</option><option value="menor">Promedio más bajo</option><option value="nombre">Nombre</option></select></div><div data-lista></div>` : vacio("Todavía no hay cuentas de estudiantes.")),
      montar(raiz) {
        const b = raiz.querySelector("[data-buscar]"), o = raiz.querySelector("[data-orden]"), s = raiz.querySelector("[data-semestre]");
        if (!b) return;
        const pintar = () => {
          const t = b.value.trim().toLowerCase();
          const r = us.filter((u) => `${u.nombre} ${u.correo}`.toLowerCase().includes(t) && delSemestre(u, s.value)).sort(ordenes[o.value]);
          raiz.querySelector("[data-lista]").innerHTML = r.length ? tabla(["Cuenta", "Unidades practicadas", "Cuestionarios", "Aciertos", "Última actividad"], r.map((u) => [
            `<span class="con-inicial">${inicial(u.nombre)}<span><a class="enlace" href="#/admin/progreso/${esc(u.id)}">${esc(u.nombre)}</a><small>${esc(u.correo)}</small>${u.semestre ? `<small>${nombreSemestre(u.semestre)}</small>` : ""}</span></span>`,
            `<span class="con-medidor">${u.practicadas} de ${u.unidades}${medidor(u.practicadas, u.unidades)}</span>`,
            `<span>${u.intentos}${u.aMedias ? `<small>${plural(u.aMedias, "pregunta", "preguntas")} a medias</small>` : ""}</span>`, aciertos(u), hace(u.ultima)])) : vacio("Ninguna cuenta coincide con la búsqueda.");
        };
        b.oninput = pintar; o.onchange = pintar; s.onchange = pintar; pintar();
        raiz.querySelector("[data-descargar]").onclick = () => descargar(`medhub-progreso-${aInput(new Date())}.csv`, [["Nombre", "Correo", "Semestre", "Tipo", "Vencimiento", "Unidades practicadas", "Unidades disponibles", "Cuestionarios", "Preguntas respondidas", "Aciertos (%)", "Última actividad"],
          ...us.map((u) => [u.nombre, u.correo, u.semestre || "", tipo(u.tipo), u.tipo ? fecha(u.vence) : "Sin licencia", u.practicadas, u.unidades, u.intentos, u.respondidas, u.intentos ? u.promedio : "", u.ultima ? fecha(u.ultima) : "Nunca"])]);
      } };
  };

  const filaProgreso = (x) => `<li><div class="fila"><span><strong>${esc(x.nombre)}</strong><small>${x.intentos ? `${plural(x.intentos, "cuestionario", "cuestionarios")}. Último: ${x.ultimo.porcentaje}%, ${fecha(x.ultimo.fecha)}` : "Sin practicar"}${x.incluida ? "" : ". Ya no está incluida en su cuenta"}</small></span>${x.intentos ? `<span>Mejor: ${x.mejor}%</span><a class="enlace" href="#/admin/resultados/${esc(x.ultimo.id)}" aria-label="Revisar el último cuestionario de ${esc(x.nombre)}">Revisar</a>` : ""}</div></li>`;

  v["admin/progreso/:id"] = async (p) => {
    const [d, t] = await Promise.all([api().progreso(p.id), api().tablero()]);
    const u = d.cuenta;
    const general = promedio(t.intentos);
    const conDatos = d.capitulos.filter((c) => c.intentos).sort((a, b) => a.promedio - b.promedio);
    const mitad = Math.min(3, Math.floor(conDatos.length / 2));
    const lista = (cs) => `<ul class="lista">${cs.map((c) => `<li><div class="fila"><span>${esc(c.nombre)}</span><b>${c.promedio}%</b></div></li>`).join("")}</ul>`;
    const medias = d.capitulos.flatMap((c) => c.unidades.filter((x) => x.aMedias.length).map((x) => ({ ...x, capitulo: c.nombre })));
    return { titulo: `Progreso de ${u.nombre}`, html: migas([["Progreso", "#/admin/progreso"]])
      + titulo(u.nombre, `${u.semestre ? nombreSemestre(u.semestre) + ". " : ""}Cuenta ${tipo(u.tipo)}. ${d.ultimoAcceso ? `Último acceso: ${hace(d.ultimoAcceso).toLowerCase()}` : "Nunca ha entrado"}.`, `<a class="boton sutil" href="#/admin/usuarios/${esc(u.id)}">Editar cuenta</a>`)
      + cifras([["Unidades practicadas", `${d.practicadas} de ${d.unidades}`], ["Cuestionarios", d.intentos], ["Preguntas", d.respondidas], ["Aciertos", aciertos(d)]])
      + (d.intentos && t.usuarios.length > 1 ? `<p class="nota comparado">${d.promedio === general ? `Va igual que el promedio de todos (${general}%).` : `Va ${plural(Math.abs(d.promedio - general), "punto", "puntos")} ${d.promedio > general ? "arriba" : "abajo"} del promedio de todos (${general}%).`}</p>` : "")
      + (mitad ? `<div class="dos"><section><h2>Le cuesta más</h2>${lista(conDatos.slice(0, mitad))}</section><section><h2>Va mejor en</h2>${lista(conDatos.slice(-mitad).reverse())}</section></div>` : "")
      + (d.evolucion.length > 1 ? `<section><h2>Últimos cuestionarios</h2>${columnas(d.evolucion.map((i) => ({ etiqueta: fechaCorta(i.fecha), valor: i.porcentaje, texto: i.porcentaje + "%", detalle: `${i.unidad}, ${fecha(i.fecha)}: ${i.aciertos} de ${i.total}` })), 100)}</section>` : "")
      + (medias.length ? `<section><h2>Contestadas sin terminar</h2><p class="nota">Preguntas que ya respondió en cuestionarios que no ha terminado. Aún no cuentan en sus resultados.</p>${medias.map((x) => plegable(`medias/${u.id}/${x.id}`, x.nombre, `${esc(x.capitulo)}, ${plural(x.aMedias.length, "pregunta", "preguntas")}`, revision(x.aMedias, "Respondió"), "tema")).join("")}</section>` : "")
      + `<section><h2>Por capítulo</h2>${d.capitulos.length ? d.capitulos.map((c) => plegable(`progreso/${u.id}/${c.id}`, c.nombre, `${c.practicadas} de ${c.unidades.length} practicadas${c.intentos ? `, ${c.promedio}% de aciertos` : ""}`, `<ul class="lista">${c.unidades.map(filaProgreso).join("")}</ul>`, "tema")).join("") : '<p class="nota">Esta cuenta no tiene contenido asignado.</p>'}</section>
      <section><h2>Historial</h2>${d.historial.length ? tabla(["Unidad", "Fecha", "Aciertos", "Resultado", "Revisión"], d.historial.map((i) => [`<span>${esc(i.unidad)}<small>${esc(i.capitulo)}</small></span>`, fecha(i.fecha), `${i.aciertos} de ${i.total}`, `${i.porcentaje}%`,
        `<a class="enlace" href="#/admin/resultados/${esc(i.id)}" aria-label="Revisar ${esc(i.unidad)}, ${fecha(i.fecha)}">Revisar</a>`])) : '<p class="nota">Todavía no ha terminado ningún cuestionario.</p>'}</section>`, montar: conectarImagenes };
  };

  v["admin/resultados/:intento"] = async (p) => {
    const r = await api().resultadoDe(p.intento);
    return { titulo: `Resultado de ${r.cuenta.nombre}`, html: migas([["Progreso", "#/admin/progreso"], [r.cuenta.nombre, `#/admin/progreso/${r.cuenta.id}`]]) + titulo(r.unidad, `${r.capitulo}, ${fecha(r.fecha)}`)
      + `<p class="puntaje">${r.porcentaje}%</p><p style="margin-top:12px">${r.aciertos} de ${plural(r.total, "respuesta correcta", "respuestas correctas")}</p><section><h2>Sus respuestas</h2>${revision(r.detalle, "Respondió")}</section>`, montar: conectarImagenes };
  };

  const AYUDA_TIPO = "Demo abre solo las unidades marcadas como Demo. Completa abre lo que marques en sus permisos.";

  v["admin/usuarios/nuevo"] = async () => ({ titulo: "Crear cuenta", html: migas([["Usuarios", "#/admin/usuarios"]]) + titulo("Crear cuenta")
    + `<form class="formulario" novalidate autocomplete="off">${campo("Nombre", '<input name="nombre" autocomplete="off">')}${campo("Correo", '<input name="correo" type="email" autocomplete="off">')}
      ${campo("Contraseña temporal", '<input name="contrasena" autocomplete="off" autocapitalize="none" spellcheck="false">', "Al menos 8 caracteres. Anótala para dársela al estudiante: no volverá a mostrarse.")}
      ${campo("Tipo de cuenta", '<select name="tipo"><option value="demo">Demo</option><option value="completa">Completa</option></select>', AYUDA_TIPO)}
      ${campo("Semestre", `<select name="semestre"><option value="">Sin semestre</option>${semestres()}</select>`)}
      ${campo("Vencimiento", '<input name="vence" type="date">')}
      <label class="marcar"><input type="checkbox" name="permanente">Cuenta permanente, sin vencimiento</label>
      <label class="marcar"><input type="checkbox" name="laminas">Ver las imágenes del libro al responder</label><p class="error" role="alert"></p>
      <div class="acciones"><button class="boton">Crear cuenta</button><a class="boton sutil" href="#/admin/usuarios">Cancelar</a></div></form>`,
    montar(raiz) {
      const f = raiz.querySelector("form");
      f.permanente.onchange = () => { f.vence.disabled = f.permanente.checked; };
      f.onsubmit = async (e) => {
        e.preventDefault();
        const b = f.querySelector("button");
        b.disabled = true;
        try {
          const id = await api().crearUsuario({ nombre: f.nombre.value, correo: f.correo.value, contrasena: f.contrasena.value, tipo: f.tipo.value, permanente: f.permanente.checked, vence: deInput(f.vence.value), laminas: f.laminas.checked, semestre: +f.semestre.value || undefined });
          location.hash = f.tipo.value === "demo" ? "#/admin/usuarios" : `#/admin/usuarios/${id}/permisos`;
          aviso("Cuenta creada");
        } catch (x) { f.querySelector(".error").textContent = x.message; b.disabled = false; }
      };
    } });

  v["admin/usuarios/:id"] = async (p) => {
    const u = await api().usuario(p.id);
    const permanente = !!u.tipo && !u.vence;
    return { titulo: "Editar cuenta", html: migas([["Usuarios", "#/admin/usuarios"]]) + titulo(u.nombre, `${u.correo}, creada el ${fecha(u.creada)}`, `<div class="acciones"><a class="boton sutil" href="#/admin/progreso/${esc(u.id)}">Ver progreso</a><button class="boton sutil" data-contrasena>Cambiar contraseña</button><a class="boton sutil" href="#/admin/usuarios/${esc(u.id)}/permisos">Permisos</a></div>`)
      + `<form class="formulario" novalidate>${campo("Nombre", `<input name="nombre" autocomplete="off" value="${esc(u.nombre)}">`)}
        ${campo("Tipo de cuenta", `<select name="tipo"><option value="demo" ${u.tipo !== "completa" ? "selected" : ""}>Demo</option><option value="completa" ${u.tipo === "completa" ? "selected" : ""}>Completa</option></select>`, AYUDA_TIPO)}
        ${campo("Semestre", `<select name="semestre"><option value="">Sin semestre</option>${semestres(u.semestre)}</select>`)}
        ${campo("Vencimiento", `<input name="vence" type="date" value="${aInput(u.vence)}" ${permanente ? "disabled" : ""}>`)}
        <label class="marcar"><input type="checkbox" name="permanente" ${permanente ? "checked" : ""}>Cuenta permanente, sin vencimiento</label>
        <label class="marcar"><input type="checkbox" name="activa" ${u.activa ? "checked" : ""}>Cuenta habilitada</label>
        <label class="marcar"><input type="checkbox" name="laminas" ${u.laminas ? "checked" : ""}>Ver las imágenes del libro al responder</label><p class="error" role="alert"></p>
        <div class="acciones"><button class="boton">Guardar cambios</button><a class="boton sutil" href="#/admin/usuarios">Cancelar</a><button type="button" class="enlace" data-reiniciar>Reiniciar progreso</button><button type="button" class="enlace" data-eliminar>Eliminar cuenta</button></div></form>`,
      montar(raiz) {
        const f = raiz.querySelector("form");
        f.permanente.onchange = () => { f.vence.disabled = f.permanente.checked; };
        raiz.querySelector("[data-contrasena]").onclick = () => cambiarContrasena(u);
        f.querySelector("[data-reiniciar]").onclick = () => reiniciarProgreso(u);
        f.querySelector("[data-eliminar]").onclick = () => eliminarCuenta(u, () => { location.hash = "#/admin/usuarios"; });
        f.onsubmit = async (e) => {
          e.preventDefault();
          try {
            await api().guardarUsuario({ id: u.id, nombre: f.nombre.value, tipo: f.tipo.value, permanente: f.permanente.checked, vence: deInput(f.vence.value), activa: f.activa.checked, laminas: f.laminas.checked, semestre: +f.semestre.value || null });
            location.hash = u.permisos.length || f.tipo.value === "demo" ? "#/admin/usuarios" : `#/admin/usuarios/${u.id}/permisos`;
            aviso("Cambios guardados");
          } catch (x) { f.querySelector(".error").textContent = x.message; }
        };
      } };
  };

  v["admin/permisos"] = async () => {
    const [us, ms] = await Promise.all([api().usuarios(), api().contenido()]);
    const nombres = {};
    ms.forEach((m) => { nombres["materia:" + m.id] = m.nombre; m.capitulos.forEach((c) => { nombres["capitulo:" + c.id] = c.nombre; c.unidades.forEach((x) => { nombres["unidad:" + x.id] = x.nombre; }); }); });
    return { titulo: "Permisos", html: titulo("Permisos", "Elige una cuenta para definir qué contenido puede consultar.")
      + `<ul class="lista">${us.map((u) => `<li><a class="fila" href="#/admin/usuarios/${esc(u.id)}/permisos"><span><strong>${esc(u.nombre)}</strong><small>${u.permisos.length ? u.permisos.map((p) => esc(nombres[p.ambito + ":" + p.id])).join(", ") : "Sin contenido asignado"}</small></span><span>${tipo(u.tipo)}</span>${icono("flecha")}</a></li>`).join("")}</ul>` };
  };

  v["admin/usuarios/:id/permisos"] = async (p) => {
    const [u, ms] = await Promise.all([api().usuario(p.id), api().contenido()]);
    return { titulo: `Permisos de ${u.nombre}`, html: migas([["Usuarios", "#/admin/usuarios"], [u.nombre, `#/admin/usuarios/${u.id}`]])
      + titulo("Permisos", u.tipo ? `${u.nombre}, cuenta ${tipo(u.tipo)}. ${vigencia(u)}.` : `${u.nombre}. Sin licencia: no podrá ver contenido hasta que se la asignes.`)
      + `${u.tipo === "demo" ? `<p class="error" style="max-width:65ch;margin-bottom:12px">Esta cuenta es Demo: solo abre las unidades marcadas como Demo. Estos permisos se aplicarán si la cambias a Completa.</p>` : ""}<p style="color:var(--suave);max-width:65ch">Al marcar una materia o un capítulo se incluye todo lo que contiene. El vencimiento se define en la cuenta.</p><form><label class="marcar" style="margin:16px 0"><input type="checkbox" name="laminas" ${u.laminas ? "checked" : ""}>Ver las imágenes del libro al responder</label><div data-arbol></div><div class="acciones" style="margin-top:28px"><button class="boton">Guardar permisos</button><a class="boton sutil" href="#/admin/usuarios">Cancelar</a></div></form>`,
      montar(raiz) {
        const sel = new Set(u.permisos.map((x) => x.ambito + ":" + x.id));
        const zona = raiz.querySelector("[data-arbol]");
        const fila = (ambito, x, nivel, heredado) => {
          const k = `${ambito}:${x.id}`; const propio = sel.has(k);
          return `<div class="permiso n${nivel}"><label class="marcar"><input type="checkbox" data-k="${esc(k)}" ${propio || heredado ? "checked" : ""} ${heredado ? "disabled" : ""}>${esc(x.nombre)}${ambito === "materia" && !x.publicada ? " <small>(sin publicar)</small>" : ""}</label>
            ${heredado ? `<small>Incluido en ${heredado}</small>` : ""}</div>`;
        };
        const pintar = () => {
          zona.innerHTML = ms.map((m) => {
            const enM = sel.has("materia:" + m.id);
            return fila("materia", m, 0, "") + m.capitulos.map((c) => {
              const enC = sel.has("capitulo:" + c.id);
              return fila("capitulo", c, 1, enM ? "la materia" : "")
                + (c.unidades.length ? `<div class="permiso-unidades">${plegable(`permiso/${c.id}`, `Unidades de ${c.nombre}`, plural(c.unidades.length, "unidad", "unidades"), c.unidades.map((x) => fila("unidad", x, 2, enM ? "la materia" : enC ? "el capítulo" : "")).join(""), "tema")}</div>` : "");
            }).join("");
          }).join("");
        };
        // Al conceder un nivel superior se retiran los permisos inferiores, ya redundantes
        const quitarHijos = (k) => {
          const [a, id] = k.split(":");
          ms.forEach((m) => m.capitulos.forEach((c) => {
            if (a === "materia" && m.id === id) sel.delete("capitulo:" + c.id);
            if ((a === "materia" && m.id === id) || (a === "capitulo" && c.id === id)) c.unidades.forEach((x) => sel.delete("unidad:" + x.id));
          }));
        };
        zona.onchange = (e) => {
          const { k } = e.target.dataset;
          if (e.target.checked) { sel.add(k); quitarHijos(k); } else sel.delete(k);
          pintar();
          zona.querySelector(`[data-k="${CSS.escape(k)}"]`).focus({ preventScroll: true });
        };
        raiz.querySelector("form").onsubmit = async (e) => {
          e.preventDefault();
          try {
            await api().guardarPermisos(u.id, [...sel].map((k) => ({ ambito: k.split(":")[0], id: k.split(":")[1] })));
            const ver = e.target.laminas.checked;
            if (ver !== u.laminas) { await api().cambiarLaminas(u.id, ver); u.laminas = ver; }
            aviso("Permisos guardados");
          } catch (x) { aviso(x.message); }
        };
        pintar();
      } };
  };

  v["admin/vencimientos"] = async () => {
    const us = (await api().usuarios()).sort((a, b) => (a.vence ? new Date(a.vence) : Infinity) - (b.vence ? new Date(b.vence) : Infinity));
    return { titulo: "Vencimientos", html: titulo("Vencimientos", "Las cuentas que vencen antes aparecen primero.")
      + tabla(["Cuenta", "Estado", "Plazo", "Fecha", "Renovar"], us.map((u) => [persona(u), estado(u.estado), vigencia(u),
        !u.vence ? `<a class="enlace" href="#/admin/usuarios/${esc(u.id)}">Editar licencia</a>` : `<input type="date" data-id="${esc(u.id)}" aria-label="Vencimiento de ${esc(u.nombre)}" value="${aInput(u.vence)}" style="max-width:165px">`,
        !u.vence ? "" : `<button class="enlace" data-mas="${esc(u.id)}" aria-label="Sumar 30 días a ${esc(u.nombre)}">+30 días</button>`])),
      montar(raiz) {
        const guardar = async (id, f) => {
          let mensaje = "Vencimiento actualizado";
          try { await api().cambiarVencimiento(id, f); } catch (x) { mensaje = x.message; }
          await App.repintar();
          aviso(mensaje);
        };
        raiz.querySelectorAll("[data-id]").forEach((x) => { x.onchange = () => guardar(x.dataset.id, deInput(x.value)); });
        raiz.querySelectorAll("[data-mas]").forEach((b) => { b.onclick = () => {
          const u = us.find((x) => x.id === b.dataset.mas);
          guardar(u.id, sumar30(u));
        }; });
      } };
  };

  const editarNombre = (t, valor, guardar) => dialogo({ titulo: t, cuerpo: campo("Nombre", `<input name="nombre" value="${esc(valor)}">`),
    alGuardar: async (f) => { await guardar(f.nombre.value); await App.repintar(); aviso("Guardado"); } });

  const editarUnidad = (t, u, guardar) => dialogo({ titulo: t,
    cuerpo: campo("Nombre", `<input name="nombre" value="${esc(u.nombre)}">`) + campo("Tema", `<input name="tema" value="${esc(u.tema)}">`, "Agrupa las unidades del capítulo. Ejemplo: 1. Generalidades")
      + campo("Contenido", `<textarea name="detalle">${esc(u.detalle)}</textarea>`, "Opcional. Un punto por línea.") + `<label class="marcar"><input type="checkbox" name="demo" ${u.demo ? "checked" : ""}>Incluida en las cuentas Demo</label>`,
    alGuardar: async (f) => { await guardar({ nombre: f.nombre.value, tema: f.tema.value, detalle: f.detalle.value, demo: f.demo.checked }); await App.repintar(); aviso("Guardado"); } });

  const editarMateria = (m = { nombre: "", descripcion: "", publicada: false }) => dialogo({ titulo: m.id ? "Editar materia" : "Nueva materia",
    cuerpo: campo("Nombre", `<input name="nombre" value="${esc(m.nombre)}">`) + campo("Descripción", `<textarea name="descripcion">${esc(m.descripcion)}</textarea>`) + `<label class="marcar"><input type="checkbox" name="publicada" ${m.publicada ? "checked" : ""}>Publicada para estudiantes</label>`,
    alGuardar: async (f) => { await api().guardarMateria({ id: m.id, nombre: f.nombre.value, descripcion: f.descripcion.value, publicada: f.publicada.checked }); await App.repintar(); aviso("Materia guardada"); } });

  v["admin/contenido"] = async () => {
    const ms = await api().contenido();
    return { titulo: "Materias y preguntas", html: titulo("Materias y preguntas", "", '<button class="boton" data-nueva>Nueva materia</button>')
      + `<ul class="lista">${ms.map((m) => { const us = m.capitulos.flatMap((c) => c.unidades); return `<li><a class="fila" href="#/admin/contenido/${esc(m.id)}"><span><strong>${esc(m.nombre)}</strong><small>${plural(m.capitulos.length, "capítulo", "capítulos")}, ${plural(us.length, "unidad", "unidades")}, ${plural(us.reduce((s, x) => s + x.preguntas, 0), "pregunta", "preguntas")}</small></span><span>${m.publicada ? "Publicada" : "Sin publicar"}</span>${icono("flecha")}</a></li>`; }).join("")}</ul>`,
      montar(raiz) { raiz.querySelector("[data-nueva]").onclick = () => editarMateria(); } };
  };

  const filaContenido = (x) => `<li><div class="fila"><span><strong>${esc(x.nombre)}</strong><small>${cantidad(x)}${x.demo ? ", incluida en Demo" : ""}</small></span><button class="enlace" data-eu="${esc(x.id)}" aria-label="Editar ${esc(x.nombre)}">Editar</button><a class="enlace" href="#/admin/preguntas/${esc(x.id)}" aria-label="Preguntas de ${esc(x.nombre)}">Preguntas</a></div></li>`;

  v["admin/contenido/:materia"] = async (p) => {
    const [ms, rs] = await Promise.all([api().contenido(), api().resumenes()]);
    const m = ms.find((x) => x.id === p.materia);
    if (!m) throw new Error("No se encontró la materia.");
    return { titulo: m.nombre, html: migas([["Materias y preguntas", "#/admin/contenido"]])
      + titulo(m.nombre, `${m.publicada ? "Publicada" : "Sin publicar"}. ${m.descripcion}`, '<div class="acciones"><button class="boton sutil" data-editar>Editar materia</button><button class="boton" data-capitulo>Nuevo capítulo</button></div>')
      + (m.capitulos.length ? botonesPlegar + m.capitulos.map((c) => plegable(c.id, c.nombre, plural(c.unidades.length, "unidad", "unidades"),
        `<div class="acciones"><button class="enlace" data-ec="${esc(c.id)}" aria-label="Renombrar ${esc(c.nombre)}">Renombrar capítulo</button><button class="enlace" data-nu="${esc(c.id)}" aria-label="Agregar unidad a ${esc(c.nombre)}">Agregar unidad</button></div>`
        + (c.unidades.length ? porTema(c, filaContenido, (us) => plural(us.length, "unidad", "unidades"), rs) : vacio("Sin unidades todavía.")), "capitulo", pdfCompleto(c, rs))).join("") : vacio("Agrega el primer capítulo para empezar.")),
      montar(raiz) {
        const cada = (a, f) => raiz.querySelectorAll(`[data-${a}]`).forEach((b) => { b.onclick = () => f(b.dataset[a]); });
        const us = m.capitulos.flatMap((c) => c.unidades);
        cada("editar", () => editarMateria(m));
        cada("capitulo", () => editarNombre("Nuevo capítulo", "", (nombre) => api().guardarCapitulo({ materiaId: m.id, nombre })));
        cada("ec", (id) => editarNombre("Renombrar capítulo", m.capitulos.find((c) => c.id === id).nombre, (nombre) => api().guardarCapitulo({ id, nombre })));
        cada("nu", (id) => editarUnidad("Nueva unidad", { nombre: "", tema: "", detalle: "", demo: false }, (d) => api().guardarUnidad({ ...d, capituloId: id })));
        cada("eu", (id) => editarUnidad("Editar unidad", us.find((x) => x.id === id), (d) => api().guardarUnidad({ ...d, id })));
        conectarResumenes(raiz);
        if (m.capitulos.length) conectarPlegar(raiz);
      } };
  };

  function editarPregunta(unidadId, q = { enunciado: "", opciones: ["", "", "", "", ""], correcta: -1, explicacion: "", clinica: false }) {
    dialogo({ titulo: q.id ? "Editar pregunta" : "Nueva pregunta", aceptar: "Guardar pregunta",
      cuerpo: campo("Enunciado", `<textarea name="enunciado">${esc(q.enunciado)}</textarea>`)
        + `<fieldset><legend style="font-size:1rem;margin-bottom:10px">Opciones: marca la correcta</legend><div style="display:grid;gap:10px">${q.opciones.map((o, i) => `<div class="opcion-editar"><input type="radio" name="correcta" value="${i}" aria-label="Opción ${i + 1} es la correcta" ${q.correcta === i ? "checked" : ""}><input name="opcion" aria-label="Opción ${i + 1}" value="${esc(o)}"></div>`).join("")}</div></fieldset>`
        + campo("Explicación", `<textarea name="explicacion">${esc(q.explicacion)}</textarea>`, "Se muestra al responder. Escribe un paso por línea.")
        + `<label class="marcar"><input type="checkbox" name="clinica" ${q.clinica ? "checked" : ""}><span>Es una pregunta de clínica</span></label>`,
      alGuardar: async (f) => {
        const c = f.querySelector("[name=correcta]:checked");
        await api().guardarPregunta({ id: q.id, unidadId, enunciado: f.enunciado.value, explicacion: f.explicacion.value, clinica: f.clinica.checked, correcta: c ? +c.value : -1, opciones: [...f.querySelectorAll("[name=opcion]")].map((x) => x.value) });
        await App.repintar(); aviso("Pregunta guardada");
      } });
  }

  v["admin/preguntas/:unidad"] = async (p) => {
    const d = await api().preguntas(p.unidad);
    return { titulo: `Preguntas de ${d.unidad.nombre}`, html: migas([["Materias y preguntas", "#/admin/contenido"], [d.materia.nombre, `#/admin/contenido/${d.materia.id}`]])
      + titulo(d.unidad.nombre, `${d.capitulo.nombre}, ${cantidad({ preguntas: d.preguntas.length, clinicas: d.preguntas.filter((x) => x.clinica).length })}`, '<button class="boton" data-nueva>Nueva pregunta</button>')
      + (d.preguntas.length ? `<ol class="revision">${d.preguntas.map((q, i) => `<li>${marcaClinica(q.clinica)}<h3>${i + 1}. ${esc(App.ui.titular(q.enunciado))}</h3>${App.ui.apoyo(q.enunciado)}<p>Respuesta correcta: <strong>${esc(q.opciones[q.correcta])}</strong></p><p class="explica">Otras opciones: ${esc(q.opciones.filter((_, k) => k !== q.correcta).join("; "))}</p>${q.explicacion ? `<details class="explicar"><summary class="boton sutil">Explicar</summary>${explicacion(q.explicacion)}</details>` : ""}
        <div class="acciones"><button class="enlace" data-e="${esc(q.id)}" aria-label="Editar pregunta ${i + 1}">Editar</button><button class="enlace" data-x="${esc(q.id)}" aria-label="Eliminar pregunta ${i + 1}">Eliminar</button></div></li>`).join("")}</ol>` : vacio("Esta unidad todavía no tiene preguntas.")),
      montar(raiz) {
        conectarImagenes(raiz);
        const q = (id) => d.preguntas.find((x) => x.id === id);
        raiz.querySelector("[data-nueva]").onclick = () => editarPregunta(d.unidad.id);
        raiz.querySelectorAll("[data-e]").forEach((b) => { b.onclick = () => editarPregunta(d.unidad.id, q(b.dataset.e)); });
        raiz.querySelectorAll("[data-x]").forEach((b) => { b.onclick = () => dialogo({ titulo: "¿Eliminar esta pregunta?", aceptar: "Eliminar", cuerpo: `<p>${esc(App.ui.titular(q(b.dataset.x).enunciado))}</p>`,
          alGuardar: async () => { await api().eliminarPregunta(b.dataset.x); await App.repintar(); aviso("Pregunta eliminada"); } }); });
      } };
  };

  const DIAS_SEMANA = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
  v["admin/estadisticas"] = async () => {
    const [d, respuestas] = await Promise.all([api().tablero(), api().respuestasDadas()]);
    const cuerpo = (periodo, quien, semestre) => {
      const cuentas = d.usuarios.filter((u) => delSemestre(u, semestre)); const incluidas = new Set(cuentas.map((u) => u.id));
      const mio = (x) => incluidas.has(x.usuarioId) && (!quien || x.usuarioId === quien) && (!periodo || new Date(x.fecha) >= inicioDia(periodo - 1));
      const is = d.intentos.filter(mio);
      if (!is.length) return vacio("No hay cuestionarios terminados con estos filtros.");
      const horas = Array.from({ length: 8 }, (_, k) => is.filter((i) => Math.floor(new Date(i.fecha).getHours() / 3) === k).length);
      const semana = DIAS_SEMANA.map((_, k) => is.filter((i) => (new Date(i.fecha).getDay() + 6) % 7 === k).length);
      const falladas = grupos(respuestas.filter(mio), "clave").map((g) => ({ ...g[0], veces: g.length, fallos: g.filter((x) => !x.acierto).length })).filter((x) => x.fallos).sort((a, b) => b.fallos / b.veces * Math.min(b.fallos, 3) - a.fallos / a.veces * Math.min(a.fallos, 3) || b.fallos - a.fallos).slice(0, 10);
      const vistos = new Set(is.map((i) => i.capituloId));
      const sinTocar = d.materias.map((m) => ({ ...m, capitulos: m.capitulos.filter((c) => c.unidades && !vistos.has(c.id)) })).filter((m) => m.capitulos.length);
      const grupo = cuentas.map((u) => ({ u, is: is.filter((i) => i.usuarioId === u.id) })).sort((a, b) => b.is.length - a.is.length);
      const malas = dificiles(is).slice(0, 10);
      return indicadores([["Cuestionarios", is.length, `${sumar(is, "total")} preguntas`], ["Aciertos", porcentaje(is), `${sumar(is, "aciertos")} correctas`], ["Unidades distintas", new Set(is.map((i) => i.unidadId)).size, `de ${sumar(d.materias.flatMap((m) => m.capitulos), "unidades")} publicadas`],
        quien ? ["Días con estudio", new Set(is.map((i) => new Date(i.fecha).toDateString())).size, "con al menos un cuestionario"] : ["Estudiantes", grupo.filter((x) => x.is.length).length, `de ${plural(cuentas.length, "cuenta", "cuentas")}`]])
        + `<section><h2>Cuestionarios por ${periodo === 7 ? "día" : "semana"}</h2>${periodo === 7 ? porDia(is, 7) : porSemana(is, periodo === 30 ? 5 : 12)}</section>
        <div class="dos"><section><h2>Qué días estudian</h2>${enColumnas(semana.map((valor, k) => ({ etiqueta: DIAS_SEMANA[k], valor, detalle: `${DIAS_SEMANA[k]}: ${nCuestionarios(valor)}` })))}</section>
        <section><h2>A qué hora</h2>${enColumnas(horas.map((valor, k) => ({ etiqueta: `${k * 3} a ${k * 3 + 3}`, valor, detalle: `De ${k * 3} a ${k * 3 + 3} h: ${nCuestionarios(valor)}` })))}</section></div>
        <section><h2>Por materia</h2>${tabla(["Materia", "Unidades practicadas", "Cuestionarios", "Aciertos"], d.materias.map((m) => { const l = is.filter((i) => i.materiaId === m.id); const n = new Set(l.map((i) => i.unidadId)).size; const t = sumar(m.capitulos, "unidades"); return [`<strong>${esc(m.nombre)}</strong>`, `<span class="con-medidor">${n} de ${t}${medidor(n, t)}</span>`, l.length, porcentaje(l)]; }))}</section>`
        + (quien ? "" : `<section><h2>Comparación del grupo</h2>${tabla(["Estudiante", "Cuestionarios", "Preguntas", "Aciertos"], grupo.map(({ u, is: l }) => [`<span class="con-inicial">${inicial(u.nombre)}<a class="enlace" href="#/admin/progreso/${esc(u.id)}">${esc(u.nombre)}</a></span>`, l.length, sumar(l, "total"), porcentaje(l)]))}</section>`)
        + `<section><h2>Preguntas que más fallan</h2>${falladas.length ? falladas.map((x) => plegable(`falladas/${x.clave}`, App.ui.titular(x.enunciado), `Falló ${x.fallos} de ${plural(x.veces, "vez", "veces")}`, `<p>Respuesta correcta: <strong>${esc(x.correcta)}</strong></p><p class="nota">${esc(x.unidad)}, ${esc(x.capitulo)}</p><a class="enlace" href="#/admin/preguntas/${esc(x.unidadId)}">Ver las preguntas de esta unidad</a>`, "tema")).join("") : '<p class="nota">Ninguna por ahora.</p>'}</section>
        <section><h2>Unidades más difíciles</h2>${malas.length ? barras(malas) : '<p class="nota">Ninguna por ahora.</p>'}</section>
        <section><h2>Capítulos sin practicar</h2>${sinTocar.length ? sinTocar.map((m) => plegable(`sin-tocar/${m.id}`, m.nombre, plural(m.capitulos.length, "capítulo", "capítulos"), `<ul class="puntos">${m.capitulos.map((c) => `<li>${esc(c.nombre)}</li>`).join("")}</ul>`, "tema")).join("") : '<p class="nota">Ya se practicaron todos.</p>'}</section>`;
    };
    return { titulo: "Estadísticas generales", html: titulo("Estadísticas")
      + `<div class="filtros"><select data-quien aria-label="Estudiante"><option value="">Todos los estudiantes</option>${d.usuarios.map((u) => `<option value="${esc(u.id)}">${esc(u.nombre)}</option>`).join("")}</select>
        <select data-semestre aria-label="Semestre">${TODOS_SEMESTRES()}</select>
        <select data-periodo aria-label="Periodo"><option value="7">Últimos 7 días</option><option value="30">Últimos 30 días</option><option value="0" selected>Desde el inicio</option></select></div><div data-cuerpo></div>`,
      montar(raiz) {
        const q = raiz.querySelector("[data-quien]"), t = raiz.querySelector("[data-periodo]"), s = raiz.querySelector("[data-semestre]");
        const pintar = () => { raiz.querySelector("[data-cuerpo]").innerHTML = cuerpo(+t.value, q.value, s.value); };
        s.onchange = () => { q.value = ""; pintar(); };
        q.onchange = () => { if (q.value) s.value = ""; pintar(); }; t.onchange = pintar; pintar();
      } };
  };
})();
