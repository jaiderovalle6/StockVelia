import React, { useState, useEffect } from "react";
import { IconX } from "@tabler/icons-react";
import Swal from "sweetalert2";
import { obtenerUrlAvatar } from "../../../utils/temaEmpresa";
import "../../../styles/ModalCategoria.css";

const FORMATOS_PERMITIDOS = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
];
const TAMANO_MAX_BYTES = 5 * 1024 * 1024; // 5 MB máximo

function resolverPreview(valor, previewLocal) {
  if (previewLocal) return previewLocal;
  const limpio = String(valor || "").trim();
  if (!limpio) return "";
  if (/^https?:\/\//i.test(limpio)) return limpio;
  return obtenerUrlAvatar(limpio) || "";
}

function ModalCategoria({
  isOpen,
  onClose,
  categoriaAEditar,
  onCategoriaExitososa,
}) {
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [modoImagen, setModoImagen] = useState("local");
  const [imagenUrl, setImagenUrl] = useState("");
  const [imagenActual, setImagenActual] = useState("");
  const [archivoImagen, setArchivoImagen] = useState(null);
  const [previewImagen, setPreviewImagen] = useState(null);
  const [errorPreview, setErrorPreview] = useState(false);
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setArchivoImagen(null);
    setErrorPreview(false);
    setPreviewImagen((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    if (categoriaAEditar) {
      const imgPrev = categoriaAEditar.imagen || "";
      setNombre(categoriaAEditar.nombre || "");
      setDescripcion(categoriaAEditar.descripcion || "");
      setImagenActual(imgPrev);
      setImagenUrl(/^https?:\/\//i.test(imgPrev) ? imgPrev : "");
      setModoImagen(/^https?:\/\//i.test(imgPrev) ? "url" : "local");
    } else {
      setNombre("");
      setDescripcion("");
      setImagenActual("");
      setImagenUrl("");
      setModoImagen("local");
    }
  }, [categoriaAEditar, isOpen]);

  useEffect(() => {
    return () => {
      if (previewImagen) URL.revokeObjectURL(previewImagen);
    };
  }, [previewImagen]);

  if (!isOpen) return null;

  const handleCambiarModo = (nuevoModo) => {
    setErrorPreview(false);
    setModoImagen(nuevoModo);
    if (nuevoModo === "url") {
      if (previewImagen) URL.revokeObjectURL(previewImagen);
      setArchivoImagen(null);
      setPreviewImagen(null);
    } else {
      setImagenUrl("");
    }
  };

  const handleSeleccionArchivo = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!FORMATOS_PERMITIDOS.includes(file.type)) {
      Swal.fire({
        icon: "warning",
        iconColor: "#5e059e",
        title: "Formato no permitido",
        text: "Solo se aceptan imágenes JPG, PNG o WEBP.",
        confirmButtonColor: "#5e059e",
      });
      e.target.value = "";
      return;
    }
    if (file.size > TAMANO_MAX_BYTES) {
      Swal.fire({
        icon: "warning",
        iconColor: "#5e059e",
        title: "Archivo muy pesado",
        text: "La imagen de la categoría no puede superar los 5 MB.",
        confirmButtonColor: "#5e059e",
      });
      e.target.value = "";
      return;
    }
    setErrorPreview(false);
    if (previewImagen) URL.revokeObjectURL(previewImagen);
    setArchivoImagen(file);
    setPreviewImagen(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (cargando) return;
    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) return;

    const urlLimpia = imagenUrl.trim();
    if (modoImagen === "url" && urlLimpia && !/^https?:\/\//i.test(urlLimpia)) {
      Swal.fire({
        icon: "warning",
        iconColor: "#5e059e",
        title: "URL inválida",
        text: "La URL de la imagen debe comenzar con http:// o https://.",
        confirmButtonColor: "#5e059e",
      });
      return;
    }

    const imagenFinal =
      modoImagen === "url"
        ? urlLimpia
        : archivoImagen
          ? ""
          : imagenActual;

    setCargando(true);
    try {
      const guardadoOk = await onCategoriaExitososa({
        nombre: nombreLimpio,
        descripcion: descripcion.trim(),
        imagen: imagenFinal,
        archivoImagen: modoImagen === "local" ? archivoImagen : null,
        id_categoria: categoriaAEditar ? categoriaAEditar.id_categoria : null,
      });
      if (guardadoOk) {
        onClose();
      }
    } catch (error) {
      console.error(error);
    } finally {
      setCargando(false);
    }
  };

  const vistaPrevia = resolverPreview(
    modoImagen === "url" ? imagenUrl : imagenActual,
    previewImagen
  );

  return (
    <div className="modal-overlay">
      <div className="modal-content">
        <div className="modal-header">
          <h3>{categoriaAEditar ? "Editar Categoría" : "Nueva Categoría"}</h3>
          <button
            type="button"
            className="btn-cerrar"
            onClick={onClose}
            disabled={cargando}
          >
            <IconX size={20} />
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Nombre de la categoría</label>
            <input
              type="text"
              placeholder="Ej. Medicamentos, Aseo..."
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label>Descripción (Opcional)</label>
            <textarea
              rows="3"
              placeholder="Detalles adicionales..."
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label>Imagen de la categoría (Opcional)</label>
            <div style={{ display: "flex", gap: "8px", marginBottom: "8px" }}>
              <button
                type="button"
                className="btn-action"
                onClick={() => handleCambiarModo("local")}
                style={{
                  borderColor: modoImagen === "local" ? "#5e059e" : "#d1d5db",
                  backgroundColor: modoImagen === "local" ? "#f3e8ff" : "#fff",
                  color: modoImagen === "local" ? "#5e059e" : "#374151",
                  fontWeight: modoImagen === "local" ? 600 : 400,
                }}
              >
                📁 Subir archivo local
              </button>
              <button
                type="button"
                className="btn-action"
                onClick={() => handleCambiarModo("url")}
                style={{
                  borderColor: modoImagen === "url" ? "#5e059e" : "#d1d5db",
                  backgroundColor: modoImagen === "url" ? "#f3e8ff" : "#fff",
                  color: modoImagen === "url" ? "#5e059e" : "#374151",
                  fontWeight: modoImagen === "url" ? 600 : 400,
                }}
              >
                🔗 Usar URL
              </button>
            </div>
            {modoImagen === "local" ? (
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleSeleccionArchivo}
              />
            ) : (
              <input
                type="text"
                placeholder="https://ejemplo.com/categoria.jpg"
                value={imagenUrl}
                onChange={(e) => {
                  setErrorPreview(false);
                  setImagenUrl(e.target.value);
                }}
              />
            )}
            {vistaPrevia && !errorPreview && (
              <div style={{ marginTop: "8px" }}>
                <img
                  src={vistaPrevia}
                  alt="Vista previa de la categoría"
                  onError={() => setErrorPreview(true)}
                  style={{
                    width: "80px",
                    height: "80px",
                    objectFit: "cover",
                    borderRadius: "8px",
                    border: "1px solid #e5e7eb",
                  }}
                />
              </div>
            )}
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn-cancelar"
              onClick={onClose}
              disabled={cargando}
            >
              Cancelar
            </button>
            <button type="submit" className="btn-guardar" disabled={cargando}>
              {cargando
                ? "Guardando..."
                : categoriaAEditar
                  ? "Actualizar"
                  : "Guardar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default ModalCategoria;