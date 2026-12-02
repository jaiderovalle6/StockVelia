import API from "./api";

function prepararPayloadCategoria(categoriaData) {
  if (categoriaData instanceof FormData) {
    return categoriaData;
  }
  if (categoriaData?.archivoImagen instanceof File) {
    const formData = new FormData();
    Object.entries(categoriaData).forEach(([clave, valor]) => {
      if (clave === "archivoImagen") {
        formData.append("imagen", valor);
      } else if (valor !== undefined && valor !== null) {
        formData.append(clave, String(valor));
      }
    });
    return formData;
  }
  return categoriaData;
}

export const obtenerCategorias = async () => {
  const response = await API.get("/categorias");
  return response.data;
};

export const crearCategoria = async (categoriaData) => {
  const payload = prepararPayloadCategoria(categoriaData);
  const response = await API.post(
    "/categorias",
    payload,
    payload instanceof FormData
      ? { headers: { "Content-Type": "multipart/form-data" } }
      : undefined
  );
  return response.data;
};

export const actualizarCategoria = async (id_categoria, categoriaData) => {
  const payload = prepararPayloadCategoria(categoriaData);
  const response = await API.put(
    `/categorias/${id_categoria}`,
    payload,
    payload instanceof FormData
      ? { headers: { "Content-Type": "multipart/form-data" } }
      : undefined
  );
  return response.data;
};

export const eliminarCategoria = async (id_categoria) => {
  const response = await API.delete(`/categorias/${id_categoria}`);
  return response.data;
};