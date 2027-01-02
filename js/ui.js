// Piezas de interfaz reutilizables. Todo texto variable pasa por esc().
(function () {
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const trazos = {
    libro: '<path d="M12 6c-2-2-5-2-9-2v14c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2zM12 6v14"/>',
    reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    barras: '<path d="M4 20V11M10 20V4M16 20v-6M21 20H3"/>',
    panel: '<path d="M4 4h7v9H4zM15 4h5v5h-5zM15 13h5v7h-5zM4 17h7v3H4z"/>',
    usuarios: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 010 8M18 15c3 .6 4 3 4 6"/>',
    llave: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>',
    fecha: '<path d="M4 5h16v16H4zM4 10h16M8 3v4M16 3v4"/>',
    candado: '<path d="M5 11h14v10H5zM8 11V7a4 4 0 018 0v4"/>',
    flecha: '<path d="M9 5l7 7-7 7"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    cerrar: '<path d="M6 6l12 12M18 6L6 18"/>',
    si: '<path d="M4 12l5 6L20 6"/>',
    documento: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
    avance: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
    campana: '<path d="M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4"/>',
    mas: '<path d="M12 5v14M5 12h14"/>',
  };
  const icono = (n) => `<svg class="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${trazos[n]}</svg>`;

  const fecha = (f) => (f ? new Intl.DateTimeFormat("es", { day: "numeric", month: "short", year: "numeric" }).format(new Date(f)) : "Permanente");
  const fechaCorta = (f) => new Intl.DateTimeFormat("es", { day: "numeric", month: "short" }).format(new Date(f));
  // <input type="date"> trabaja en hora local; una cuenta vence al final del día elegido.
  const aInput = (f) => {
    if (!f) return "";
    const d = new Date(f);
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  };
  const deInput = (v) => (v ? new Date(v + "T23:59:59").toISOString() : null);
  const dias = (f) => {
    const a = new Date(f); const b = new Date();
    a.setHours(0, 0, 0, 0); b.setHours(0, 0, 0, 0);
    return Math.round((a - b) / 864e5);
  };
  const plazo = (f) => {
    if (!f) return "Permanente";
    const n = dias(f);
    if (new Date(f) < new Date()) return n === 0 ? "Venció hoy" : `Venció hace ${-n} ${n === -1 ? "día" : "días"}`;
    return n === 0 ? "Vence hoy" : `${n === 1 ? "Queda 1 día" : `Quedan ${n} días`}`;
  };
  const hace = (f) => { if (!f) return "Nunca"; const n = -dias(f); return n <= 0 ? "Hoy" : n === 1 ? "Ayer" : n < 7 ? `Hace ${n} días` : fecha(f); };
  // Última visita con detalle de minutos y horas: "En línea", "Hace 20 min", "Hace 3 h", "Ayer"
  const visto = (x) => {
    if (x?.enLinea) return "En línea";
    if (!x?.ultima) return "Nunca ha entrado";
    const min = Math.max(1, Math.floor((Date.now() - new Date(x.ultima)) / 60000));
    return min < 60 ? `Hace ${min} min` : hace(x.ultima) === "Hoy" ? `Hace ${Math.floor(min / 60)} h` : hace(x.ultima);
  };
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

  const titulo = (t, detalle = "", accion = "") => `<header class="titulo"><div><h1 tabindex="-1">${esc(t)}</h1>${detalle ? `<p>${esc(detalle)}</p>` : ""}</div>${accion}</header>`;
  const migas = (lista) => `<nav class="migas" aria-label="Ruta">${lista.map(([t, h]) => `<a href="${esc(h)}">${esc(t)}</a>`).join("<span>/</span>")}</nav>`;
  const cifras = (lista) => `<dl class="cifras">${lista.map(([t, v]) => `<div><dt>${esc(t)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
  const vacio = (t, accion = "") => `<div class="vacio"><p>${esc(t)}</p>${accion}</div>`;
  const nombresEstado = { activa: "Activa", vencida: "Vencida", suspendida: "Suspendida", "sin-licencia": "Sin licencia" };
  const estado = (e) => `<span class="estado ${esc(e)}">${nombresEstado[e]}</span>`;
  const tipo = (t) => ({ demo: "Demo", completa: "Completa" })[t] || "Sin licencia";
  const vigencia = (u) => (u.tipo ? plazo(u.vence) : "Sin licencia");

  const tabla = (columnas, filas) => `<table class="tabla"><thead><tr>${columnas.map((c) => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead>
    <tbody>${filas.map((f) => `<tr>${f.map((c, i) => `<td data-col="${esc(columnas[i])}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

  const medidor = (n, total) => `<span class="medidor" aria-hidden="true"><i style="width:${total ? Math.round((n / total) * 100) : 0}%"></i></span>`;

  // Barras horizontales de porcentaje. Cada fila lleva su valor en texto.
  const barras = (datos) => `<ul class="barras">${datos.map((d) => `<li title="${esc(`${d.nombre}: ${d.aciertos} de ${d.total} correctas`)}">
    <span>${esc(d.nombre)}</span><span class="pista"><i style="width:${d.porcentaje}%"></i></span><b>${d.porcentaje}%</b></li>`).join("")}</ul>`;

  // Columnas de una sola serie: datos = [{ etiqueta, valor, texto, detalle }]
  const columnas = (datos, maximo) => `<ol class="columnas">${datos.map((d) => `<li title="${esc(d.detalle)}">
    <b>${esc(d.texto)}</b><span class="area"><i style="height:${maximo ? (d.valor / maximo) * 100 : 0}%"></i></span><span>${esc(d.etiqueta)}</span></li>`).join("")}</ol>`;

  let temporizador;
  function aviso(mensaje) {
    let a = document.getElementById("aviso");
    if (!a) {
      a = Object.assign(document.createElement("div"), { id: "aviso" });
      a.setAttribute("role", "status");
      document.body.append(a);
    }
    a.textContent = mensaje;
    a.classList.add("visible");
    clearTimeout(temporizador);
    temporizador = setTimeout(() => a.classList.remove("visible"), 3200);
  }

  // Diálogo con formulario. alGuardar(form) puede lanzar un Error: se muestra dentro.
  function dialogo({ titulo: t, cuerpo, aceptar = "Guardar", alGuardar, alAbrir }) {
    const d = document.createElement("dialog");
    d.setAttribute("aria-label", t);
    d.innerHTML = `<form novalidate><h2>${esc(t)}</h2>${cuerpo}<p class="error" role="alert"></p>
      <div class="acciones"><button type="button" class="boton sutil" data-cancelar>Cancelar</button><button class="boton">${esc(aceptar)}</button></div></form>`;
    document.body.append(d);
    d.addEventListener("close", () => d.remove()); // Tecla Escape
    const cerrar = () => { d.close(); d.remove(); };
    d.querySelector("[data-cancelar]").onclick = cerrar;
    const form = d.querySelector("form");
    form.onsubmit = async (e) => {
      e.preventDefault();
      const b = form.querySelector(".boton:not(.sutil)");
      b.disabled = true; // Evita enviarlo dos veces
      try { await alGuardar(form); cerrar(); } catch (x) { d.querySelector(".error").textContent = x.message; b.disabled = false; }
    };
    alAbrir?.(form);
    d.showModal();
  }

  const nombreSemestre = (n) => (n ? `${n}.º semestre` : "Sin semestre");
  const semestres = (elegido) => Array.from({ length: 12 }, (_, k) => `<option value="${k + 1}" ${+elegido === k + 1 ? "selected" : ""}>${nombreSemestre(k + 1)}</option>`).join("");

  const campo = (etiqueta, control, ayuda = "") => `<label class="campo"><span>${esc(etiqueta)}</span>${control}${ayuda ? `<small>${esc(ayuda)}</small>` : ""}</label>`;

  // Secciones que se abren y cierran. Recuerda las abiertas al ir y volver entre pantallas.
  // `cerrados` guarda las que salen abiertas de inicio y el usuario cerró.
  const abiertos = new Set(), cerrados = new Set();
  document.addEventListener("toggle", (e) => {
    const k = e.target.dataset?.plegable;
    if (!k) return;
    abiertos[e.target.open ? "add" : "delete"](k);
    cerrados[e.target.open ? "delete" : "add"](k);
  }, true);
  const plegable = (k, t, nota, cuerpo, clase = "", extra = "", abierto = false) => `<details class="plegable ${clase}" data-plegable="${esc(k)}" ${abiertos.has(k) || (abierto && !cerrados.has(k)) ? "open" : ""}>
    <summary>${icono("flecha")}<span>${esc(t)}</span><small>${nota}</small>${extra}</summary><div>${cuerpo}</div></details>`;
  // Unidades de un capítulo reunidas por tema; las que no tienen tema van sueltas.
  // `resumenes` relaciona "capítulo/tema" con su PDF.
  const botonPdf = (a, de, texto) => (a ? `<button type="button" class="resumen-pdf" data-resumen="${esc(a)}" aria-label="Abrir el resumen en PDF de ${esc(de)}">${icono("documento")}${texto}</button>` : "");
  // PDF con todos los temas del capítulo; va junto a su título. Lleva el mismo nombre de tema que en la base de datos.
  const pdfCompleto = (c, resumenes = {}) => botonPdf(resumenes[`${c.id}/Capítulo completo`], `todo el capítulo ${c.nombre}`, "PDF completo");
  // Un tema cuyo único subtema se llama igual se muestra directo, sin repetir el título.
  const igualNombre = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  function porTema(c, fila, nota, resumenes = {}, abierto = false) {
    const boton = (t) => botonPdf(resumenes[`${c.id}/${t}`], t, "Resumen");
    const temas = new Map();
    c.unidades.forEach((u) => temas.set(u.tema || "", [...(temas.get(u.tema || "") || []), u]));
    return [...temas].map(([t, us]) => { const lista = `<ul class="lista">${us.map(fila).join("")}</ul>`; if (us.length === 1 && igualNombre(t, us[0].nombre) && !boton(t)) return lista.replace('class="lista"', 'class="lista directo"'); return t ? plegable(`${c.id}/${t}`, t, nota(us), lista, "tema", boton(t), abierto) : lista; }).join("");
  }
  const botonesPlegar = '<div class="acciones plegar"><button class="enlace" type="button" data-abrir>Abrir todo</button><button class="enlace" type="button" data-cerrar>Cerrar todo</button></div>';
  function conectarPlegar(raiz) {
    const todos = (abrir) => raiz.querySelectorAll("details").forEach((d) => { d.open = abrir; });
    raiz.querySelector("[data-abrir]").onclick = () => todos(true);
    raiz.querySelector("[data-cerrar]").onclick = () => todos(false);
  }
  // Abre el PDF en otra pestaña. La pestaña se abre al tocar, para que el navegador no la bloquee.
  function conectarResumenes(raiz) {
    raiz.querySelectorAll("[data-resumen]").forEach((b) => { b.onclick = async (e) => {
      e.preventDefault(); // No abre ni cierra el tema
      const w = window.open("", "_blank");
      if (!w) { aviso("Tu navegador bloqueó la pestaña. Permite las ventanas de MedHub."); return; }
      try { w.document.title = "Resumen"; w.document.body.textContent = "Abriendo el resumen…"; } catch { /* solo es un aviso */ }
      b.disabled = true;
      try { w.location.replace(await App.servicios.resumen(b.dataset.resumen)); }
      catch (x) { w.close(); aviso(x.message); }
      b.disabled = false;
    }; });
  }
  const puntos = (detalle) => (detalle ? `<ul class="puntos">${detalle.split("\n").map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");

  // Cantidad de preguntas, separando las de clínica
  const cantidad = (u) => [plural(u.preguntas - u.clinicas, "pregunta", "preguntas"), ...(u.clinicas ? [`${u.clinicas} de clínica`] : [])].join(" y ");
  const marcaClinica = (si) => (si ? '<span class="etiqueta">Clínica</span>' : "");
  // Cada línea es un paso del esquema. Lo que va antes de los dos puntos se resalta.
  const explicacion = (t) => `<div class="esquema">${String(t || "Esta pregunta no tiene explicación.").split("\n").filter((l) => l.trim()).map((l) => {
    const m = l.match(/^([^:.→]{1,45}):(\s.+)?$/);
    return `<p${l.startsWith("Etimología") ? ' class="etimologia"' : ""}>${m ? `<strong>${esc(m[1])}:</strong>${esc(m[2] || "")}` : esc(l)}</p>`;
  }).join("")}</div>`;

  // Enunciado: el primer renglón es la pregunta. Debajo puede llevar una tabla (| a | b), una lista o una imagen (![archivo]).
  const titular = (t) => String(t).split("\n")[0];
  const apoyo = (t) => {
    const filas = String(t).split("\n").slice(1).filter((l) => l.trim());
    if (!filas.length) return "";
    let h = "", tabla = [];
    const cerrar = () => {
      if (!tabla.length) return;
      const [cabeza, ...cuerpo] = tabla.map((f) => f.slice(1).split("|").map((c) => esc(c.trim())));
      h += `<div class="tabla-pregunta"><table><thead><tr>${cabeza.map((c) => `<th scope="col">${c}</th>`).join("")}</tr></thead><tbody>${cuerpo.map((f) => `<tr>${f.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
      tabla = [];
    };
    filas.forEach((l) => {
      const imagen = l.match(/^!\[([a-z0-9-]+\.(?:jpg|png))\]$/);
      if (l.startsWith("|")) { tabla.push(l); return; }
      cerrar();
      h += imagen ? `<figure class="imagen-pregunta" data-imagen="${imagen[1]}"><span>Cargando imagen…</span></figure>` : `<p>${esc(l)}</p>`;
    });
    cerrar();
    return `<div class="apoyo">${h}</div>`;
  };
  const conectarImagenes = (raiz) => raiz.querySelectorAll("[data-imagen]").forEach(async (f) => {
    try {
      const img = document.createElement("img");
      img.alt = "Imagen de la pregunta";
      img.src = await App.servicios.lamina(f.dataset.imagen);
      f.replaceChildren(img);
    } catch { f.innerHTML = "<span>No se pudo mostrar la imagen. Tu cuenta quizá no tiene activadas las imágenes.</span>"; }
  });

  // Preguntas contestadas: qué eligió y cuál era la correcta. `eligio` es el texto que acompaña a la respuesta.
  const revision = (detalle, eligio = "Tu respuesta") => `<ol class="revision">${detalle.map((d, i) => {
    const bien = d.elegida === d.correcta;
    return `<li><p class="marca-resultado ${bien ? "correcta" : "incorrecta"}">${icono(bien ? "si" : "cerrar")}${bien ? "Correcta" : d.elegida === null ? "Sin responder" : "Incorrecta"}</p>
          ${marcaClinica(d.clinica)}<h3>${i + 1}. ${esc(titular(d.enunciado))}</h3>${apoyo(d.enunciado)}${bien || d.elegida === null ? "" : `<p>${esc(eligio)}: ${esc(d.opciones[d.elegida])}</p>`}
          <p>Respuesta correcta: <strong>${esc(d.opciones[d.correcta])}</strong></p>${d.explicacion ? `<details class="explicar"><summary class="boton sutil">Explicar</summary>${explicacion(d.explicacion)}</details>` : ""}</li>`;
  }).join("")}</ol>`;

  // Interruptor «Clínica»: una sola preferencia para todos los apartados, apagada al inicio.
  let clinica = false;
  try { clinica = localStorage.getItem("medhub-clinica") === "si"; } catch { /* sin almacenamiento: vale solo para esta visita */ }
  const conClinica = () => clinica;
  const interruptorClinica = () => `<label class="interruptor"><input type="checkbox" role="switch" data-clinica ${clinica ? "checked" : ""}><span>Clínica</span><small>${clinica ? "Encendida: se incluyen preguntas clínicas" : "Apagada: solo preguntas básicas"}</small><small class="consejo">No suele venir en los exámenes, pero conviene conocerla desde ahora.</small></label>`;
  function conectarClinica(raiz, alCambiar) {
    const i = raiz.querySelector("[data-clinica]");
    i.onchange = () => {
      clinica = i.checked;
      try { localStorage.setItem("medhub-clinica", clinica ? "si" : "no"); } catch { /* sin almacenamiento */ }
      i.parentElement.querySelector("small").textContent = clinica ? "Encendida: se incluyen preguntas clínicas" : "Apagada: solo preguntas básicas";
      alCambiar?.();
    };
  }

  App.ui = { semestres, nombreSemestre, titular, apoyo, conectarImagenes, hace, visto, medidor, revision, cantidad, marcaClinica, explicacion, conClinica, interruptorClinica, conectarClinica, plegable, porTema, pdfCompleto, conectarResumenes, botonesPlegar, conectarPlegar, puntos, esc, icono, fecha, fechaCorta, aInput, deInput, dias, plazo, plural, titulo, migas, cifras, vacio, estado, tipo, vigencia, tabla, barras, columnas, aviso, dialogo, campo };
})();
