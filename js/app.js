// Navegación por hash (#/ruta): funciona al abrir index.html sin servidor.
(function () {
  const { esc, icono, vacio, campo, dialogo, aviso } = App.ui;
  const raiz = document.getElementById("app");

  const menus = {
    estudiante: [["Materias", "#/estudiante", "libro"],
      ["Historial", "#/estudiante/historial", "reloj"], ["Estadísticas", "#/estudiante/estadisticas", "barras"]],
    admin: [["Inicio", "#/admin", "panel"], ["Usuarios", "#/admin/usuarios", "usuarios"], ["Progreso", "#/admin/progreso", "avance"], ["Estadísticas", "#/admin/estadisticas", "barras"],
      ["Avisos", "#/admin/avisos", "campana"],
      ["Vencimientos", "#/admin/vencimientos", "fecha"], ["Permisos", "#/admin/permisos", "llave"], ["Materias y preguntas", "#/admin/contenido", "libro"]],
  };

  // Pantallas que pertenecen a otra sección del menú
  const seccion = { "estudiante/materia": "estudiante", "estudiante/materias": "estudiante", "estudiante/cuestionario": "estudiante", "estudiante/resultados": "estudiante/historial", "admin/preguntas": "admin/contenido", "admin/resultados": "admin/progreso" };

  const casa = (sesion) => (sesion.rol === "administrador" ? "admin" : "estudiante");

  // Logo: la M y la H comparten un trazo.
  const logo = '<svg class="logo" viewBox="0 0 64 64" aria-hidden="true"><path class="h" d="M33 32H57M57 13V51"/><path d="M7 51V13L20 32 33 13V51"/></svg>';

  // No hay registro: las cuentas las crea el administrador.
  const entrada = (mensaje = "") => ({ titulo: "Entrar", html: `<main class="entrar" id="contenido"><p class="marca">${logo}${esc(App.config.nombre)}</p><h1 tabindex="-1">Entra a tu cuenta</h1>
      <form class="formulario" novalidate>${campo("Correo", '<input name="correo" type="email" autocomplete="username">')}${campo("Contraseña", '<input name="contrasena" type="password" autocomplete="current-password">')}
      <p class="error" role="alert">${esc(mensaje)}</p><button class="boton">Entrar</button><p class="nota">¿Olvidaste tu contraseña? Pide al administrador que te ponga una nueva.</p></form></main>`,
    montar(main) {
      const f = main.querySelector("form");
      f.onsubmit = async (e) => {
        e.preventDefault();
        const b = f.querySelector("button");
        b.disabled = true;
        try { await App.servicios.entrar(f.correo.value, f.contrasena.value); await pintar(); } catch (x) { f.querySelector(".error").textContent = x.message; b.disabled = false; }
      };
    } });

  // "estudiante/materias/:id" -> parámetros, o null si no coincide
  function coincide(patron, ruta) {
    const a = patron.split("/"); const b = ruta.split("/");
    if (a.length !== b.length) return null;
    const p = {};
    return a.every((x, i) => (x[0] === ":" ? ((p[x.slice(1)] = b[i]), true) : x === b[i])) ? p : null;
  }

  function marco(area, ruta, contenido, sesion) {
    const base = seccion[ruta.split("/").slice(0, 2).join("/")] || ruta;
    const activo = menus[area].map((m) => m[1].slice(2)).filter((h) => base === h || base.startsWith(h + "/")).sort((a, b) => b.length - a.length)[0];
    return `<a class="saltar" href="#contenido">Ir al contenido</a>
      <header class="barra-movil"><button class="solo-icono" data-menu aria-expanded="false" aria-controls="lateral" aria-label="Abrir menú">${icono("menu")}</button><a class="marca" href="#/">${logo}${esc(App.config.nombre)}</a></header>
      <aside id="lateral"><a class="marca" href="#/">${logo}${esc(App.config.nombre)}</a>
        <nav aria-label="Principal">${menus[area].map(([t, h, i]) => `<a href="${h}" ${h.slice(2) === activo ? 'aria-current="page"' : ""}>${icono(i)}${t}</a>`).join("")}</nav>
        <div class="cuenta"><strong>${esc(sesion.nombre)}</strong><span>${area === "admin" ? "Administrador" : "Estudiante"}</span><button class="enlace" data-mi-contrasena>Cambiar contraseña</button><button class="enlace" data-salir>Cerrar sesión</button></div></aside>
      <div class="velo" data-velo></div><main id="contenido">${contenido}</main>`;
  }

  const cambiarMiContrasena = () => dialogo({ titulo: "Cambiar mi contraseña", aceptar: "Cambiar contraseña",
    cuerpo: campo("Contraseña actual", '<input name="actual" type="password" autocomplete="current-password">')
      + campo("Contraseña nueva", '<input name="nueva" type="password" autocomplete="new-password">', "Al menos 8 caracteres.")
      + campo("Repite la contraseña nueva", '<input name="repetida" type="password" autocomplete="new-password">'),
    alGuardar: async (f) => { await App.servicios.cambiarMiContrasena(f.actual.value, f.nueva.value, f.repetida.value); aviso("Contraseña cambiada"); } });

  let turno = 0;
  let avisada = null; // Cuenta que ya avisó que entró
  async function pintar(mensaje) {
    const mio = ++turno;
    const ruta = decodeURIComponent(location.hash.replace(/^#\/?/, "")).replace(/\/$/, "");
    let area = ruta.split("/")[0];
    let sesion = null; let vista;
    try {
      sesion = await App.servicios.sesion();
      if (!sesion) vista = entrada(mensaje);
      else if (area !== casa(sesion)) { if (mio === turno) location.replace("#/" + casa(sesion)); return; } // Cada persona, en su área
      else {
        let params; let fabrica;
        for (const [patron, f] of Object.entries(App.vistas)) if ((params = coincide(patron, ruta))) { fabrica = f; break; }
        vista = fabrica ? await fabrica(params) : { titulo: "No encontrada", html: vacio("Esta página no existe.", `<a class="boton" href="#/${area}">Volver al inicio</a>`) };
      }
    } catch (e) {
      if (e.sinSesion) { sesion = null; vista = entrada(e.message); }
      else if (!sesion) vista = entrada(e.message);
      else vista = { titulo: "Aviso", html: vacio(e.message, `<a class="boton" href="#/${area}">Volver al inicio</a>`) };
    }
    if (mio !== turno) return; // Llegó otra navegación mientras tanto
    if (!sesion) area = null;
    document.querySelectorAll("dialog").forEach((d) => { d.close(); d.remove(); });
    document.title = `${vista.titulo} | ${App.config.nombre}`;
    raiz.className = area ? "con-marco" : "";
    raiz.innerHTML = area ? marco(area, ruta, vista.html, sesion) : vista.html;
    vista.montar?.(document.getElementById("contenido"));
    conectarMarco();
    App.rutaPintada = ruta;
    document.dispatchEvent(new CustomEvent("pintado"));
    if (avisada !== (sesion?.id ?? null)) { avisada = sesion?.id ?? null; vigilar(); }
  }

  function conectarMarco() {
    const boton = raiz.querySelector("[data-menu]");
    if (!boton) return;
    const menu = (abrir) => {
      raiz.classList.toggle("menu-abierto", abrir);
      boton.setAttribute("aria-expanded", abrir);
      if (abrir) raiz.querySelector("#lateral nav a").focus();
    };
    boton.onclick = () => menu(true);
    raiz.querySelector("[data-velo]").onclick = () => menu(false);
    raiz.onkeydown = (e) => { if (e.key === "Escape" && raiz.classList.contains("menu-abierto")) { menu(false); boton.focus(); } };
    raiz.querySelector(".saltar").onclick = (e) => { e.preventDefault(); raiz.querySelector("h1")?.focus(); };
    raiz.querySelector("[data-mi-contrasena]").onclick = () => { menu(false); cambiarMiContrasena(); };
    raiz.querySelector("[data-salir]").onclick = async () => { await App.servicios.salir(); location.hash = "#/"; await pintar(); };
  }

  // Si la sesión se cerró en el servidor, vuelve a la entrada aunque la persona no toque nada.
  async function vigilar() {
    if (document.hidden || !raiz.classList.contains("con-marco")) return;
    try { await App.servicios.comprobarSesion(); } catch (e) { if (e.sinSesion) await pintar(e.message); } // También avisa que sigue en línea
  }
  setInterval(vigilar, 60000);
  document.addEventListener("visibilitychange", vigilar);

  App.vigilar = vigilar;
  App.repintar = () => pintar();
  addEventListener("hashchange", async () => { await pintar(); scrollTo(0, 0); raiz.querySelector("h1")?.focus({ preventScroll: true }); });
  pintar();
})();
