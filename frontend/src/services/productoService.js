import API from "./api";

function prepararPayloadProducto(datos) {
  if (datos instanceof FormData) {
    return datos;
  }
  if (datos?.archivoImagen instanceof File) {
    const formData = new FormData();
    Object.entries(datos).forEach(([clave, valor]) => {
      if (clave === "archivoImagen") {
        formData.append("imagen", valor);
      } else if (valor !== undefined && valor !== null) {
        formData.append(clave, String(valor));
      }
    });
    return formData;
  }
  return datos;
}

export const obtenerProductos = async () => {
  const response = await API.get("/productos");
  return response.data;
};

export const crearProducto = async (datos) => {
  const payload = prepararPayloadProducto(datos);
  const response = await API.post(
    "/productos",
    payload,
    payload instanceof FormData
      ? { headers: { "Content-Type": "multipart/form-data" } }
      : undefined
  );
  return response.data;
};

export const actualizarProducto = async (id, datos) => {
  const payload = prepararPayloadProducto(datos);
  const response = await API.put(
    `/productos/${id}`,
    payload,
    payload instanceof FormData
      ? { headers: { "Content-Type": "multipart/form-data" } }
      : undefined
  );
  return response.data;
};

export const eliminarProducto = async (id) => {
  const response = await API.delete(`/productos/${id}`);
  return response.data;
};