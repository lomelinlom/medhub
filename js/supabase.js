// Comunicación con Supabase: sesión, tablas y funciones del servidor. Sin librerías.
(function () {
  const { url, clave } = App.config.supabase;
  const GUARDADO = App.config.supabase.guardado || "medhub-sesion";
  let sesion = null;
  let renovando = null;
  try { sesion = JSON.parse(localStorage.getItem(GUARDADO)); } catch { /* sesión ilegible: se pide entrar */ }

  // Copia en este dispositivo de las imágenes y los PDF ya abiertos, para no descargarlos otra vez.
  // Se borra al cerrar la sesión. Si el navegador no lo permite, todo se descarga como siempre.
  const COPIAS = GUARDADO + "-archivos";
  const copias = async () => { try { return await caches.open(COPIAS); } catch { return null; } };
  const borrarCopias = async () => { try { await caches.delete(COPIAS); } catch { /* este navegador no guarda copias */ } };

  function guardar(s) {
    sesion = s;
    if (s) { localStorage.setItem(GUARDADO, JSON.stringify(s)); return null; }
    localStorage.removeItem(GUARDADO);
    return borrarCopias();
  }

  async function pedir(ruta, opciones) {
    try { return await fetch(url + ruta, opciones); } catch { throw new Error("No se pudo conectar. Revisa tu conexión a internet."); }
  }

  async function pedirSesion(tipo, cuerpo) {
    const r = await pedir(`/auth/v1/token?grant_type=${tipo}`, { method: "POST", headers: { apikey: clave, "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
    const d = await r.json().catch(() => ({}));
    if (r.ok) { guardar({ acceso: d.access_token, renovacion: d.refresh_token, vence: Date.now() + d.expires_in * 1000, usuario: d.user.id }); return; }
    const e = new Error(r.status === 429 ? "Demasiados intentos. Espera unos minutos." : r.status < 500 ? "Correo o contraseña incorrectos." : "El servicio no responde. Inténtalo más tarde.");
    e.rechazada = r.status < 500 && r.status !== 429;
    throw e;
  }

  function terminar() {
    guardar(null);
    const e = new Error("Tu sesión terminó. Vuelve a entrar.");
    e.sinSesion = true;
    throw e;
  }

  async function acceso(forzar) {
    if (!sesion) terminar();
    if (forzar || sesion.vence - Date.now() < 60000) {
      renovando ||= pedirSesion("refresh_token", { refresh_token: sesion.renovacion }).finally(() => { renovando = null; });
      try { await renovando; } catch (e) { if (e.rechazada) terminar(); throw e; }
    }
    return sesion.acceso;
  }

  // Los avisos propios de la base de datos se muestran; los técnicos se traducen.
  function traducir(estado, d) {
    const propio = d.message && (d.code === "P0001" || (d.code === "42501" && !/^(permission denied|new row)/.test(d.message)));
    if (propio) return d.message;
    if (d.error_code === "weak_password") return "Esa contraseña es muy fácil de adivinar. Elige otra.";
    if (d.error_code === "same_password") return "La contraseña nueva debe ser distinta de la actual.";
    if (d.code === "42501" || estado === 403) return "Tu cuenta no tiene permiso para hacer esto.";
    if (estado >= 500) return "El servicio no responde. Inténtalo más tarde.";
    return "No se pudo completar la operación.";
  }

  async function datos(ruta, { metodo = "GET", cuerpo, cabeceras = {}, base = "/rest/v1/" } = {}, repetido = false) {
    const token = await acceso(repetido);
    const r = await pedir(base + ruta, { method: metodo,
      headers: { apikey: clave, Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...cabeceras },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
    if (r.status === 401) return repetido ? terminar() : datos(ruta, { metodo, cuerpo, cabeceras, base }, true);
    const texto = await r.text();
    let d = null;
    try { d = texto ? JSON.parse(texto) : null; } catch { d = {}; }
    if (!r.ok) { console.error("Supabase", r.status, d?.code, d?.message); throw new Error(traducir(r.status, d || {})); }
    return d;
  }

  // Archivo de un almacén privado: se pide con la sesión, no tiene enlace público.
  // Aunque haya copia, el servidor comprueba el permiso cada vez; si el archivo no cambió responde 304, sin volver a enviarlo.
  async function archivo(ruta, repetido = false) {
    const token = await acceso(repetido);
    const direccion = `/storage/v1/object/authenticated/${ruta}`;
    const caja = await copias();
    const copia = await caja?.match(url + direccion).catch(() => null);
    const fechaCopia = copia?.headers.get("Last-Modified");
    const r = await pedir(direccion, { cache: "no-store", headers: { apikey: clave, Authorization: `Bearer ${token}`, ...(fechaCopia && { "If-Modified-Since": fechaCopia }) } });
    if (r.status === 304 && copia) return copia.blob();
    if (r.status === 401 && !repetido) return archivo(ruta, true);
    if (!r.ok) {
      if (r.status < 500) await caja?.delete(url + direccion).catch(() => {}); // Ya no existe o ya no tiene permiso
      throw new Error("No se pudo cargar la imagen.");
    }
    const contenido = await r.blob();
    const fecha = r.headers.get("Last-Modified");
    if (caja && fecha && sesion) await caja.put(url + direccion, new Response(contenido, { headers: { "Content-Type": contenido.type, "Last-Modified": fecha } })).catch(() => {}); // Sin espacio: no se guarda
    return contenido;
  }

  App.supabase = {
    archivo,
    usuario: () => sesion?.usuario ?? null,
    entrar: (email, password) => pedirSesion("password", { email, password }),
    // Comprueba primero la contraseña actual. Al cambiarla, Supabase cierra las demás sesiones de la cuenta.
    async cambiarContrasena(email, actual, nueva) {
      try { await pedirSesion("password", { email, password: actual }); }
      catch (e) { throw e.rechazada ? new Error("La contraseña actual no es correcta.") : e; }
      await datos("user", { metodo: "PUT", cuerpo: { password: nueva }, base: "/auth/v1/" });
    },
    async salir() {
      const token = sesion?.acceso;
      await guardar(null);
      if (token) await pedir("/auth/v1/logout?scope=local", { method: "POST", headers: { apikey: clave, Authorization: `Bearer ${token}` } }).catch(() => {});
    },
    leer: (ruta) => datos(ruta),
    // El servidor entrega como máximo 1000 filas por petición
    async leerTodo(ruta) {
      const todo = [];
      for (;;) {
        const parte = await datos(`${ruta}&limit=1000&offset=${todo.length}`);
        todo.push(...parte);
        if (parte.length < 1000) return todo;
      }
    },
    async escribir(metodo, ruta, cuerpo) {
      const filas = await datos(ruta, { metodo, cuerpo, cabeceras: { Prefer: "return=representation" } });
      if (!filas?.length) throw new Error("No se guardó ningún cambio. Comprueba que el elemento todavía exista.");
      return filas;
    },
    // Funciones del servidor que usan la clave secreta sin mostrarla al navegador
    servidor: (nombre, cuerpo) => datos(nombre, { metodo: "POST", cuerpo, base: "/functions/v1/" }),
    funcion: (nombre, cuerpo = {}) => datos(`rpc/${nombre}`, { metodo: "POST", cuerpo }),
  };
})();
