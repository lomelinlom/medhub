(function () {
  const { esc, icono, fecha, fechaCorta, vigencia, aviso, plural, titulo, migas, cifras, vacio, tipo, tabla, barras, columnas, dialogo, plegable, porTema, pdfCompleto, conectarImagenes, conectarResumenes, botonesPlegar, conectarPlegar, puntos, cantidad, marcaClinica, explicacion, medidor, revision, conClinica, interruptorClinica, conectarClinica } = App.ui;
  const api = () => App.servicios; // Se lee al usarse, para poder sustituir el servicio
  const v = App.vistas;
  const unidadesDe = (m) => m.capitulos.flatMap((c) => c.unidades);
  const avance = (us) => `${us.filter((u) => u.mejor !== null).length} de ${plural(us.length, "unidad practicada", "unidades practicadas")}`;

  const filaIntento = (i) => `<li><a class="fila" href="#/estudiante/resultados/${esc(i.id)}"><span><strong>${esc(i.unidad)}</strong><small>${esc(i.capitulo)}, ${fecha(i.fecha)}</small></span><span>${i.aciertos}/${i.total}</span>${icono("flecha")}</a></li>`;

  // Capítulos de una materia, con sus temas y subtemas dentro: primero los que la cuenta puede abrir
  function capitulos(m, rs) {
    const abiertas = (c) => c.unidades.filter((x) => x.acceso);
    const orden = [...m.capitulos].sort((a, b) => !abiertas(a).length - !abiertas(b).length);
    return orden.map((c) => {
      const n = abiertas(c).filter((x) => x.mejor !== null).length;
      return plegable(c.id, c.nombre, notaAcceso(c.unidades) + (n ? `, ${plural(n, "practicado", "practicados")}` : ""), temas(c, rs), "capitulo", pdfCompleto(c, rs));
    }).join("");
  }

  // Dibujos de las materias. Una materia sin dibujo propio muestra un libro.
  const costillas = [0, 1, 2, 3, 4, 5].map((k) => { const y = 34 + k * 17; const w = 46 + k * 9 - (k > 4 ? 6 : 0);
    return [1, -1].map((s) => `<path d="M${200 + s * 7} ${y}C${200 + s * w} ${y - 20} ${200 + s * (w + 34)} ${y + 16} ${200 + s * (w - 4)} ${y + 30}"/>`).join(""); }).join("");
  const celulas = Array.from({ length: 11 }, (_, k) => { const x = k * 38 - 9;
    return `<path d="M${x} 48v74h38V48"/><ellipse cx="${x + 19}" cy="${k % 2 ? 96 : 90}" rx="8" ry="14" class="relleno"/>${[5, 12, 19, 26, 33].map((d) => `<path d="M${x + d} 48V36"/>`).join("")}`; }).join("");
  // Del óvulo fecundado al blastocisto
  const bola = (x, y, r, c = "") => `<circle cx="${x}" cy="${y}" r="${r}" ${c}/>`;
  const etapas = [40, 118, 198, 278, 356].map((x) => bola(x, 85, 34, 'class="tenue"')).join("") + bola(40, 85, 26) + bola(40, 85, 8, 'class="relleno"')
    + [[106, 85], [130, 85]].map(([x, y]) => bola(x, y, 13) + bola(x, y, 4, 'class="relleno"')).join("")
    + [[186, 73], [210, 73], [186, 97], [210, 97]].map(([x, y]) => bola(x, y, 12) + bola(x, y, 3.5, 'class="relleno"')).join("")
    + [[278, 85], [278, 66], [295, 75], [295, 95], [278, 104], [261, 95], [261, 75]].map(([x, y]) => bola(x, y, 9.5)).join("")
    + bola(356, 85, 25) + [[344, 70], [357, 68], [350, 80], [363, 78]].map(([x, y]) => bola(x, y, 6.5, 'class="relleno"')).join("");
  const DIBUJOS = {
    embriologia: etapas,
    geneticaembriologia: etapas,
    anatomia: `<path d="M200 14v128" stroke-width="9" class="tenue"/>${costillas}<path d="M194 24h12l-2 74-4 10-4-10z" class="relleno"/><path d="M190 22C160 8 128 14 106 26M210 22c30-14 62-8 84 4"/>`,
    histologia: `${celulas}<path d="M0 48h400"/><path d="M0 125h400" stroke-width="5" class="tenue"/><path d="M0 142c50-14 90 12 140 0s90-10 140 2 80 4 120-4M0 158c60 8 110-10 170-2s150 8 230-4"/><ellipse cx="92" cy="150" rx="13" ry="4" class="relleno"/><ellipse cx="262" cy="151" rx="13" ry="4" class="relleno"/>`,
  };
  const dibujo = (nombre) => {
    const limpio = nombre.normalize("NFD").replace(/[^A-Za-z]/g, "").toLowerCase();
    const d = DIBUJOS[Object.keys(DIBUJOS).find((k) => limpio.startsWith(k))]; // «Anatomía Humana» usa el de anatomía
    return `<span class="dibujo">${d ? `<svg viewBox="0 0 400 170" preserveAspectRatio="xMidYMid slice" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>` : icono("libro")}</span>`;
  };

  const avisoDe = (u) => (u.estado === "suspendida" ? "Tu cuenta está suspendida. Consulta al administrador."
    : u.estado === "vencida" ? "Tu acceso venció. Consulta al administrador para renovarlo."
    : u.estado === "sin-licencia" ? "Tu cuenta todavía no tiene una licencia. Consulta al administrador." : "");

  // Al entrar se elige la materia. Las que no están publicadas se ven bloqueadas.
  function tarjetaMateria(m, avisoCuenta) {
    const cuerpo = (pie) => `${dibujo(m.nombre)}<span class="texto"><strong>${esc(m.nombre)}</strong><small>${esc(m.descripcion)}</small>${pie}</span>`;
    if (!m.publicada) return `<li><div class="materia proxima">${cuerpo("")}<span class="sello">${icono("candado")}Próximamente</span></div></li>`;
    const us = unidadesDe(m).filter((x) => x.acceso); const n = us.filter((x) => x.mejor !== null).length;
    return `<li><a class="materia" href="#/estudiante/materia/${esc(m.id)}">${cuerpo(avisoCuenta ? "" : `<span class="pie"><small>${!us.length ? "No incluida en tu cuenta" : n ? `${n} de ${plural(us.length, "unidad practicada", "unidades practicadas")}` : "Sin empezar"}</small>${us.length ? medidor(n, us.length) : ""}</span>`)}</a></li>`;
  }

  v["estudiante"] = async () => {
    const [u, ms, avisos] = await Promise.all([api().estudianteActual(), api().materias(), api().misAvisos().catch(() => [])]); // Sin avisos, la portada abre igual
    const avisoCuenta = avisoDe(u);
    const orden = [...ms].sort((a, b) => !a.publicada - !b.publicada);
    return { titulo: "Materias", html: titulo(`Hola, ${u.nombre.split(" ")[0]}`, u.tipo ? `Cuenta ${tipo(u.tipo)}. ${vigencia(u)}.` : "")
      + App.avisosPendientes.html(avisos)
      + (avisoCuenta ? `<p class="error">${avisoCuenta}</p>` : "")
      + (orden.length ? `<section><h2>Elige tu materia</h2><ul class="materias">${orden.map((m) => tarjetaMateria(m, avisoCuenta)).join("")}</ul></section>` : vacio("Todavía no hay materias.")), montar: App.avisosPendientes.montar };
  };
  v["estudiante/materias"] = v["estudiante"]; // Enlaces guardados de antes

  // Portada de una materia: qué sigue, capítulos y actividad
  v["estudiante/materia/:materia"] = async (p) => {
    const [u, m, historial, rs] = await Promise.all([api().estudianteActual(), materiaPublicada(p.materia), api().historial(), api().resumenes()]);
    const propias = new Set(unidadesDe(m).map((x) => x.id));
    const hist = historial.filter((i) => propias.has(i.unidadId));
    const suma = (k) => hist.reduce((s, i) => s + i[k], 0);
    const abiertas = unidadesDe(m).filter((x) => x.acceso);
    const disponibles = abiertas.filter((x) => x.preguntas);
    // Prioriza lo que falta practicar y después la puntuación más baja
    const siguiente = [...disponibles].sort((a, b) => (a.mejor ?? -1) - (b.mejor ?? -1))[0];
    const avisoCuenta = avisoDe(u);
    const capituloDe = (x) => m.capitulos.find((c) => c.unidades.includes(x));
    const hechas = disponibles.filter((x) => x.mejor !== null).length;
    return { titulo: m.nombre, html: migas([["Materias", "#/estudiante"]]) + titulo(m.nombre, m.descripcion)
      + (avisoCuenta ? `<p class="error">${avisoCuenta}</p>` : siguiente
        ? `<div class="destacado"><div><small>${hechas ? "Sigue con" : "Empieza por"}</small><h2>${esc(siguiente.nombre)}</h2><p>${esc(capituloDe(siguiente).nombre)}. ${siguiente.mejor === null ? "Aún no la has practicado" : `Tu mejor resultado: ${siguiente.mejor}%`}.</p><a class="boton" href="#/estudiante/cuestionario/${esc(siguiente.id)}">Practicar</a></div>
          <dl class="resumen"><div><dt>Unidades practicadas</dt><dd>${hechas}<small> de ${disponibles.length}</small></dd>${medidor(hechas, disponibles.length)}</div>
            <div><dt>Cuestionarios</dt><dd>${hist.length}</dd></div><div><dt>Aciertos</dt><dd>${suma("total") ? Math.round((suma("aciertos") / suma("total")) * 100) + "%" : "–"}</dd></div></dl></div>`
        : abiertas.length ? vacio("Tu temario ya está disponible. Las preguntas se agregarán pronto.", `<a class="boton" href="#/estudiante/materias/${esc(m.id)}">Ver temario</a>`)
        : vacio("Todavía no tienes unidades asignadas."))
      + (avisoCuenta || !m.capitulos.length ? "" : `<section><div class="encabezado"><h2>Capítulos</h2><a class="enlace" href="#/estudiante/materias/${esc(m.id)}">Ver todo el temario</a></div>${botonesPlegar}${capitulos(m, rs)}</section>`)
      + `<section><div class="encabezado"><h2>Actividad reciente</h2>${hist.length ? '<a class="enlace" href="#/estudiante/historial">Ver historial</a>' : ""}</div>${hist.length ? `<ul class="lista">${hist.slice(0, 3).map(filaIntento).join("")}</ul>` : '<p class="nota">Aquí verás tus cuestionarios terminados.</p>'}</section>`,
      montar(raiz) { if (raiz.querySelector("[data-abrir]")) conectarPlegar(raiz); conectarResumenes(raiz); } };
  };

  const filaUnidad = (u) => {
    if (!u.acceso) return `<li><div class="fila bloqueada"><span><strong>${esc(u.nombre)}</strong></span><span>Bloqueada</span>${icono("candado")}</div></li>`;
    if (!u.preguntas) return `<li><a class="fila" href="#/estudiante/cuestionario/${esc(u.id)}"><span><strong>${esc(u.nombre)}</strong><small>Sin preguntas todavía</small></span>${icono("flecha")}</a></li>`;
    return `<li><a class="fila" href="#/estudiante/cuestionario/${esc(u.id)}"><span><strong>${esc(u.nombre)}</strong><small>${cantidad(u)}</small></span><span>${u.mejor === null ? "Sin practicar" : `Mejor: ${u.mejor}%`}</span>${icono("flecha")}</a></li>`;
  };

  const notaAcceso = (us) => { const n = us.filter((u) => u.acceso).length; return n === us.length ? plural(n, "subtema", "subtemas") : n ? `${n} de ${us.length} disponibles` : "Bloqueado"; };
  const temas = (c, rs) => (c.unidades.length ? porTema(c, filaUnidad, notaAcceso, rs, true) : vacio("Este capítulo aún no tiene unidades."));

  async function materiaPublicada(id) {
    const m = await api().materia(id);
    if (!m.publicada) throw new Error("Esta materia todavía no está disponible.");
    return m;
  }

  v["estudiante/materias/:materia"] = async (p) => {
    const [m, rs] = await Promise.all([materiaPublicada(p.materia), api().resumenes()]);
    return { titulo: `Temario de ${m.nombre}`, html: migas([["Materias", "#/estudiante"], [m.nombre, `#/estudiante/materia/${m.id}`]]) + titulo("Temario", m.nombre)
      + (m.capitulos.length ? interruptorClinica() + botonesPlegar + m.capitulos.map((c) => plegable(c.id, c.nombre, notaAcceso(c.unidades), temas(c, rs), "capitulo", pdfCompleto(c, rs))).join("") : vacio("Esta materia aún no tiene capítulos.")),
      montar(raiz) { if (m.capitulos.length) { conectarPlegar(raiz); conectarClinica(raiz); conectarResumenes(raiz); } } };
  };

  v["estudiante/materias/:materia/:capitulo"] = async (p) => {
    const [m, rs] = await Promise.all([materiaPublicada(p.materia), api().resumenes()]);
    const c = m.capitulos.find((x) => x.id === p.capitulo);
    if (!c) throw new Error("No se encontró el capítulo.");
    return { titulo: c.nombre, html: migas([["Materias", "#/estudiante"], [m.nombre, `#/estudiante/materia/${m.id}`]]) + titulo(c.nombre, avance(c.unidades), pdfCompleto(c, rs))
      + temas(c, rs), montar: conectarResumenes };
  };

  // Figura a la derecha de la respuesta; al tocarla se abre en grande
  const lamina = (l) => `<figure class="lamina"><button type="button" aria-label="Ver en grande: ${esc(l.titulo)}" disabled><img alt="${esc(l.titulo)}" hidden><span>Cargando imagen…</span></button><figcaption>${esc(l.titulo)}</figcaption></figure>`;
  async function conectarLamina(zona, l) {
    const b = zona.querySelector(".lamina button");
    const [img, nota] = b.children;
    try {
      img.src = await api().lamina(l.archivo);
      img.hidden = false; nota.remove(); b.disabled = false;
    } catch (x) { nota.textContent = x.message; return; }
    b.onclick = () => {
      const d = document.createElement("dialog");
      d.className = "lamina-grande";
      d.setAttribute("aria-label", l.titulo);
      d.innerHTML = `<button type="button" class="boton sutil">Cerrar</button><div><img src="${esc(img.src)}" alt="${esc(l.titulo)}"></div>`;
      d.addEventListener("close", () => d.remove());
      d.onclick = (e) => { if (e.target === d) d.close(); };
      d.querySelector("button").onclick = () => d.close();
      document.body.append(d);
      d.showModal();
    };
  }

  // Libro del que salen las preguntas. Un capítulo o tema que no está aquí no muestra fuente.
  const FUENTES = [
    { capitulo: "Cabeza", temas: ["1.", "2.", "3.", "4.", "6."], libro: "Moore, 9.ª edición (figuras: 8.ª)" },
    { capitulo: "Cabeza", temas: ["5."], libro: "Snell, 8.ª edición" },
    { capitulo: "Cabeza", temas: ["Datos"], libro: "Moore y Snell, 8.ª edición" },
    { capitulo: "Cuello", temas: [""], libro: "Moore, 8.ª edición" },
    { capitulo: "Tórax", temas: [""], libro: "Moore, 8.ª edición" },
    { capitulo: "Miembro superior", temas: [""], libro: "Moore, 8.ª edición" },
    { capitulo: "Abdomen", temas: [""], libro: "Moore, 8.ª edición" },
    { capitulo: "Pelvis y periné", temas: [""], libro: "Moore, 8.ª edición" },
    { capitulo: "Miembro inferior", temas: [""], libro: "Moore, 8.ª edición" },
    { capitulo: "Genética ", temas: [""], libro: "Thompson, 8.ª edición" },
    { materia: "Embriología", capitulo: "Capítulo ", temas: [""], libro: "Arteaga, 3.ª edición" }, // «Genética & Embriología»
    { capitulo: "Capítulo ", temas: [""], libro: "Ross, 8.ª edición" }, // Histología: «Capítulo 4: …»
  ];
  App.fuenteDe = (capitulo, tema, materia) => FUENTES.find((f) => (!f.materia || (materia || "").includes(f.materia)) && (capitulo || "").startsWith(f.capitulo) && f.temas.some((t) => (tema || "").startsWith(t)))?.libro ?? "";

  v["estudiante/cuestionario/:unidad"] = async (p) => {
    const q = await api().cuestionario(p.unidad);
    const volver = `#/estudiante/materias/${q.materia.id}`;
    const cabecera = migas([[q.materia.nombre, `#/estudiante/materia/${q.materia.id}`], [q.capitulo.nombre, `${volver}/${q.capitulo.id}`]]);
    if (!q.preguntas.length) return { titulo: q.unidad.nombre, html: cabecera + titulo(q.unidad.nombre, q.unidad.tema)
      + (q.unidad.detalle ? `<section><h2>Contenido</h2>${puntos(q.unidad.detalle)}</section>` : "") + vacio("Esta unidad todavía no tiene preguntas.", `<a class="boton sutil" href="${esc(volver)}">Volver al temario</a>`) };

    const fuente = App.fuenteDe(q.capitulo.nombre, q.unidad.tema, q.materia.nombre);
    return { titulo: q.unidad.nombre, html: `<div class="cuestionario">${cabecera}<h1 tabindex="-1">${esc(q.unidad.nombre)}</h1>${q.preguntas.some((x) => x.clinica) ? interruptorClinica() : ""}<div data-zona></div></div>`,
      montar(raiz) {
        const zona = raiz.querySelector("[data-zona]");
        const vistas = { ...q.vistas }; // Preguntas ya explicadas: su respuesta no se puede cambiar
        const respuestas = Object.fromEntries(Object.entries(vistas).map(([id, s]) => [id, s.elegida]));
        const elegir = () => q.preguntas.filter((x) => conClinica() || !x.clinica);
        let lista = elegir();
        let n = 0;

        const terminar = async () => {
          const id = await api().entregar(q.unidad.id, Object.fromEntries(lista.filter((x) => x.id in respuestas).map((x) => [x.id, respuestas[x.id]])), conClinica());
          location.hash = `#/estudiante/resultados/${id}`;
        };
        const terminarDirecto = async (boton) => {
          boton.disabled = true;
          try { await terminar(); } catch (x) { aviso(x.message); boton.disabled = false; }
        };
        const intentarTerminar = (boton) => {
          const faltan = lista.filter((x) => !(x.id in respuestas)).length;
          if (!faltan) return terminarDirecto(boton);
          dialogo({ titulo: "¿Terminar el cuestionario?", aceptar: "Terminar", alGuardar: terminar,
            cuerpo: `<p>${faltan === 1 ? "Queda 1 pregunta sin responder y contará" : `Quedan ${faltan} preguntas sin responder y contarán`} como incorrecta${faltan === 1 ? "" : "s"}.</p>` });
        };
        const numeros = () => lista.map((x, i) => `<button type="button" data-ir="${i}" class="${x.id in respuestas ? "respondida" : ""}" ${i === n ? 'aria-current="step"' : ""} aria-label="Pregunta ${i + 1}${x.id in respuestas ? ", respondida" : ""}">${i + 1}</button>`).join("");
        const conectarNumeros = () => zona.querySelectorAll("[data-ir]").forEach((b) => { b.onclick = () => { n = +b.dataset.ir; pintar(true); }; });

        function pintar(enfocar) {
          const total = lista.length;
          if (!total) { zona.innerHTML = vacio("Este apartado solo tiene preguntas de clínica. Enciende «Clínica» para verlas."); return; }
          const x = lista[n];
          const s = vistas[x.id];
          const clase = (i) => (s ? (i === s.correcta ? "acierto" : i === s.elegida ? "fallo" : "") : "");
          const nota = (i) => (!s ? "" : i === s.correcta ? "<small>Correcta</small>" : i === s.elegida ? "<small>Tu respuesta</small>" : "");
          zona.innerHTML = `<p class="avance"><span>Pregunta ${n + 1} de ${total} ${marcaClinica(x.clinica)}</span>${fuente ? `<small>Fuente: ${esc(fuente)}</small>` : ""}</p><div class="progreso"><i style="width:${((n + 1) / total) * 100}%"></i></div>
            <div class="pregunta ${s?.lamina ? "con-lamina" : ""}"><div><fieldset><legend tabindex="-1">${esc(App.ui.titular(x.enunciado))}</legend>${App.ui.apoyo(x.enunciado)}${x.opciones.map((o, i) => `<button type="button" class="respuesta ${clase(i)}" data-opcion="${i}" ${s ? "disabled" : ""}><span>${esc(o)}</span>${nota(i)}</button>`).join("")}</fieldset>
            <div class="explicar">${s ? `<h2 tabindex="-1" class="marca-resultado ${s.elegida === s.correcta ? "correcta" : "incorrecta"}">${icono(s.elegida === s.correcta ? "si" : "cerrar")}${s.elegida === s.correcta ? "Correcta" : "Incorrecta"}</h2>${explicacion(s.explicacion)}` : ""}</div></div>${s?.lamina ? lamina(s.lamina) : ""}</div>
            <div class="acciones"><button class="boton sutil" data-antes ${n ? "" : "disabled"}>Anterior</button><button class="boton" data-despues>${n === total - 1 ? "Terminar" : "Siguiente"}</button></div>
            <nav class="numeros" aria-label="Preguntas">${numeros()}</nav>`;
          raiz.querySelector(".cuestionario").classList.toggle("ancho", !!s?.lamina);
          if (s?.lamina) conectarLamina(zona, s.lamina);
          App.ui.conectarImagenes(zona);
          // Al elegir, el servidor deja fija la respuesta y devuelve la solución
          const opciones = zona.querySelectorAll("[data-opcion]");
          opciones.forEach((b) => { b.onclick = async () => {
            opciones.forEach((o) => { o.disabled = true; });
            b.classList.add("elegida");
            try {
              vistas[x.id] = await api().explicar(x.id, +b.dataset.opcion);
              respuestas[x.id] = vistas[x.id].elegida;
              if (lista[n] === x) { pintar(); zona.querySelector(".explicar h2").focus({ preventScroll: true }); zona.querySelector(".explicar").scrollIntoView({ block: "nearest" }); }
              else { zona.querySelector(".numeros").innerHTML = numeros(); conectarNumeros(); }
            } catch (y) { aviso(y.message); if (lista[n] === x) pintar(); }
          }; });
          zona.querySelector("[data-antes]").onclick = () => { n--; pintar(true); };
          zona.querySelector("[data-despues]").onclick = (e) => { if (n === total - 1) intentarTerminar(e.currentTarget); else { n++; pintar(true); } };
          conectarNumeros();
          if (enfocar) zona.querySelector("legend").focus();
        }
        if (raiz.querySelector("[data-clinica]")) conectarClinica(raiz, () => { const actual = lista[n]; lista = elegir(); n = Math.max(0, lista.indexOf(actual)); pintar(); });
        pintar();
      } };
  };

  v["estudiante/resultados/:id"] = async (p) => {
    const r = await api().resultado(p.id);
    return { titulo: "Resultado", html: migas([["Historial", "#/estudiante/historial"]]) + titulo(r.unidad, `${r.capitulo}, ${fecha(r.fecha)}`)
      + `<p class="puntaje">${r.porcentaje}%</p><p style="margin:12px 0 24px">${r.aciertos} de ${plural(r.total, "respuesta correcta", "respuestas correctas")}</p>
      <div class="acciones">${r.acceso ? `<a class="boton" href="#/estudiante/cuestionario/${esc(r.unidadId)}">Repetir</a>` : ""}<a class="boton sutil" href="#/estudiante">Ver materias</a></div>
      <section><h2>Revisión</h2>${r.detalle.length ? "" : vacio("La revisión solo está disponible mientras tu cuenta esté vigente.")}${revision(r.detalle)}</section>`, montar: conectarImagenes };
  };

  v["estudiante/historial"] = async () => {
    const h = await api().historial();
    return { titulo: "Historial", html: titulo("Historial", plural(h.length, "cuestionario terminado", "cuestionarios terminados"))
      + (h.length ? tabla(["Unidad", "Fecha", "Aciertos", "Resultado", "Revisión"], h.map((i) => [`<span>${esc(i.unidad)}<small>${esc(i.capitulo)}</small></span>`, fecha(i.fecha), `${i.aciertos} de ${i.total}`, `${i.porcentaje}%`,
        `<a class="enlace" href="#/estudiante/resultados/${esc(i.id)}" aria-label="Revisar ${esc(i.unidad)}, ${fecha(i.fecha)}">Revisar</a>`]))
        : vacio("Cuando termines un cuestionario aparecerá aquí.", '<a class="boton" href="#/estudiante">Ver materias</a>')) };
  };

  // Anillo con el porcentaje global de aciertos
  const anillo = (n) => `<div class="anillo"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/><circle class="lleno" cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="${n} 100"/></svg><p><b>${n}%</b><small>de aciertos</small></p></div>`;
  // Línea con los últimos cuestionarios; cada punto lleva a su revisión
  function linea(is) {
    const x = (k) => ((k + 0.5) / is.length) * 100;
    const mejor = is.findIndex((i) => i.porcentaje === Math.max(...is.map((j) => j.porcentaje)));
    const pts = is.map((i, k) => `${x(k)},${100 - i.porcentaje}`).join(" ");
    return `<div class="linea"><div class="escala" aria-hidden="true"><span>100%</span><span>50%</span><span>0%</span></div><div class="trazo">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${is.length > 1 ? `<polygon points="${x(0)},100 ${pts} ${x(is.length - 1)},100"/><polyline points="${pts}"/>` : ""}</svg>
      <ol>${is.map((i, k) => `<li><a href="#/estudiante/resultados/${esc(i.id)}" style="--y:${i.porcentaje}%" class="${k === mejor || k === is.length - 1 ? "con-valor" : ""}" aria-label="${esc(`${i.unidad}, ${fecha(i.fecha)}: ${i.porcentaje}%, ${i.aciertos} de ${i.total}`)}"><i></i><b>${i.porcentaje}%</b><span class="globo"><strong>${esc(i.unidad)}</strong>${i.aciertos} de ${i.total} correctas<br>${fecha(i.fecha)}</span></a></li>`).join("")}</ol></div>
      <p class="fechas"><span>${fechaCorta(is[0].fecha)}</span>${is.length > 1 ? `<span>${fechaCorta(is.at(-1).fecha)}</span>` : ""}</p></div>`;
  }
  const pctDe = (is) => Math.round((is.reduce((s, i) => s + i.aciertos, 0) / is.reduce((s, i) => s + i.total, 0)) * 100);
  function tendencia(is) {
    if (is.length < 5) return "";
    const ahora = pctDe(is.slice(-3)); const d = ahora - pctDe(is.slice(0, -3));
    return `En tus últimos 3 llevas ${ahora}%: ${d ? `${plural(Math.abs(d), "punto", "puntos")} ${d > 0 ? "más" : "menos"} que en los anteriores` : "igual que en los anteriores"}.`;
  }

  v["estudiante/estadisticas"] = async () => {
    const e = await api().estadisticasPersonales();
    if (!e.intentos) return { titulo: "Estadísticas", html: titulo("Estadísticas", "Tu rendimiento en los cuestionarios terminados.") + vacio("Termina tu primer cuestionario para ver tus estadísticas.", '<a class="boton" href="#/estudiante">Ver materias</a>') };
    const mejor = e.porCapitulo[0];
    return { titulo: "Estadísticas", html: titulo("Estadísticas", "Tu rendimiento en los cuestionarios terminados.")
      + `<section class="rendimiento">${anillo(e.promedio)}<div><h2>${e.promedio >= 80 ? "Vas muy bien" : e.promedio >= 60 ? "Vas por buen camino" : "Sigue practicando"}</h2>
          <p>${tendencia(e.evolucion) || "Cada cuestionario que terminas se suma aquí."}</p>
          ${cifras([["Preguntas", e.respondidas], ["Cuestionarios", e.intentos], ["Subtemas", e.unidades]])}</div></section>
        <section class="tarjeta"><div class="encabezado"><h2>${e.evolucion.length > 1 ? `Tus últimos ${e.evolucion.length} cuestionarios` : "Tu primer cuestionario"}</h2><a class="enlace" href="#/estudiante/historial">Ver historial</a></div>${linea(e.evolucion)}</section>
        ${e.porCapitulo.length > 1 && mejor.porcentaje ? `<section class="ficha"><small>Tu capítulo más fuerte</small><b>${esc(mejor.nombre)}</b><span>${mejor.porcentaje}% de aciertos, ${mejor.aciertos} de ${mejor.total}</span></section>` : ""}
        <section class="tarjeta"><h2>Aciertos por capítulo</h2>${barras(e.porCapitulo)}</section>` };
  };
})();
