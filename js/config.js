// Datos generales y conexión con Supabase.
// La clave "publishable" es pública por diseño: la protección está en las reglas de la base de datos.
// La clave secreta (service_role o sb_secret) NUNCA debe escribirse aquí.
window.App = {
  config: {
    nombre: "MedHub",
    supabase: { url: "https://utpkfyvocxukmeixlqdv.supabase.co", clave: "sb_publishable_5AlkX4TiEqGhPE3U1EK7DA_BW5b2br0" },
  },
  vistas: {},
};
