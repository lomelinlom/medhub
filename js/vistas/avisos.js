// Avisos que el administrador envía y que cada estudiante ve al entrar.
(function () {
  const { esc, fecha, titulo, aviso, dialogo, campo, hace, semestres, nombreSemestre } = App.ui;
  const api = () => App.servicios;
  const v = App.vistas;

  v["admin/avisos"] = async () => {
    const [as, us] = await Promise.all([api().avisos(), api().usuarios()]);
    const nombres = new Map(us.map((u) => [u.id, u.nombre]));
    const reciben = (a) => us.filter((u) => new Date(u.creada) <= new Date(a.fecha) && (!a.usuarioId || a.usuarioId === u.id) && (!a.semestre || a.semestre === u.semestre));
    const para = (a) => (a.usuarioId ? nombres.get(a.usuarioId) || "Una cuenta" : a.semestre ? nombreSemestre(a.semestre) : "Todos");
    const lectura = (a) => { const r = reciben(a), n = r.filter((u) => a.leidos.includes(u.id)).length; return r.length ? `Lo vieron ${n} de ${r.length}` : "Nadie lo recibe todavía"; };
    return { titulo: "Avisos", html: titulo("Avisos", "Le aparecen a cada estudiante al entrar a MedHub, hasta que toca «Entendido».")
      + `<form class="formulario" novalidate>${campo("Aviso", '<textarea name="texto" rows="4" maxlength="1000"></textarea>')}
        ${campo("Para", `<select name="para"><option value="">Todos los estudiantes</option><optgroup label="Un semestre">${semestres().replace(/value="/g, 'value="s:')}</optgroup><optgroup label="Una persona">${us.map((u) => `<option value="u:${esc(u.id)}">${esc(u.nombre)}</option>`).join("")}</optgroup></select>`)}
        <p class="error" role="alert"></p><div class="acciones"><button class="boton">Enviar aviso</button></div></form>
      <section><div class="encabezado"><h2>Enviados</h2></div>${as.length ? `<ul class="lista">${as.map((a) => `<li><div class="fila"><span><p class="texto-aviso">${esc(a.texto)}</p><small>${esc(para(a))}, ${fecha(a.fecha)}. ${lectura(a)}</small></span><button class="enlace" data-borrar="${esc(a.id)}" aria-label="Borrar el aviso: ${esc(a.texto.slice(0, 40))}">Borrar</button></div></li>`).join("")}</ul>` : '<p class="nota">Todavía no has enviado avisos.</p>'}</section>`,
      montar(raiz) {
        const f = raiz.querySelector("form");
        f.onsubmit = async (e) => {
          e.preventDefault();
          const b = f.querySelector("button"); b.disabled = true;
          const [clase, valor] = f.para.value.split(/:(.*)/);
          try { await api().enviarAviso({ texto: f.texto.value, semestre: clase === "s" ? +valor : null, usuarioId: clase === "u" ? valor : null }); await App.repintar(); aviso("Aviso enviado"); }
          catch (x) { f.querySelector(".error").textContent = x.message; b.disabled = false; }
        };
        raiz.querySelectorAll("[data-borrar]").forEach((b) => { b.onclick = () => dialogo({ titulo: "¿Borrar este aviso?", aceptar: "Borrar aviso", cuerpo: "<p>Dejará de aparecerle a quien todavía no lo ha visto. No se puede deshacer.</p>",
          alGuardar: async () => { await api().borrarAviso(b.dataset.borrar); await App.repintar(); aviso("Aviso borrado"); } }); });
      } };
  };

  // En la portada del estudiante: lo que aún no ha marcado como visto
  App.avisosPendientes = {
    html: (as) => (as.length ? `<div class="avisos">${as.map((a) => `<div class="aviso-alumno" role="note"><div><small>Aviso, ${hace(a.fecha).toLowerCase()}</small><p class="texto-aviso">${esc(a.texto)}</p></div><button class="boton sutil" data-entendido="${esc(a.id)}">Entendido</button></div>`).join("")}</div>` : ""),
    montar(raiz) {
      raiz.querySelectorAll("[data-entendido]").forEach((b) => { b.onclick = async () => {
        b.disabled = true;
        try { await api().leerAviso(b.dataset.entendido); b.closest(".aviso-alumno").remove(); raiz.querySelector("h1")?.focus(); } catch (x) { aviso(x.message); b.disabled = false; }
      }; });
    },
  };
})();
