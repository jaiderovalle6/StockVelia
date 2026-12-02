import API from "./api";

export const getUsuarios = async () => {
  const response = await API.get("/usuarios");
  return response.data;
};

export const crearUsuario = async (datos) => {
  const response = await API.post("/usuarios", datos);
  return response.data;
};

export const actualizarUsuario = async (id, datos) => {
  const response = await API.put(`/usuarios/${id}`, datos);
  return response.data;
};

export const cambiarEstadoUsuario = async (id, estado) => {
  const estadoNormalizado =
    typeof estado === "boolean"
      ? estado
        ? "ACTIVO"
        : "INACTIVO"
      : String(estado || "").trim().toUpperCase();
  const response = await API.patch(`/usuarios/${id}/estado`, {
    estado: estadoNormalizado,
  });
  return response.data;
};

export const eliminarUsuarioLogico = async (id) => {
  const response = await API.delete(`/usuarios/${id}`);
  return response.data;
};