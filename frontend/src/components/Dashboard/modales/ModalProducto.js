import React, { useState, useEffect } from "react";
import Swal from "sweetalert2";
import { obtenerUrlAvatar } from "../../../utils/temaEmpresa";
import "../../../styles/ModalProducto.css";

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

function ModalProducto({
  isOpen,
  onClose,
  onGuardar,
  productoAEditar,
  categorias,
}) {
  const [codigo, setCodigo] = useState("");
  const [nombre, setNombre] = useState("");
  const [idCategoria, setIdCategoria] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [modoImagen, setModoImagen] = useState("local");
  const [imagenUrl, setImagenUrl] = useState("");
  const [imagenActual, setImagenActual] = useState("");
  const [archivoImagen, setArchivoImagen] = useState(null);
  const [previewImagen, setPreviewImagen] = useState(null);
  const [errorPreview, setErrorPreview] = useState(false);
  const [precio, setPrecio] = useState("");
  const [stock, setStock] = useState("");
  const [stockMinimo, setStockMinimo] = useState("5");

  useEffect(() => {
    if (!isOpen) return;
    setArchivoImagen(null);
    setErrorPreview(false);
    setPreviewImagen((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    if (productoAEditar) {
      const imgPrev = productoAEditar.imagen || "";
      setCodigo(productoAEditar.codigo || "");
      setNombre(productoAEditar.nombre || "");
      setIdCategoria(productoAEditar.id_categoria ?? "");
      setDescripcion(productoAEditar.descripcion || "");
      setImagenActual(imgPrev);
      setImagenUrl(/^https?:\/\//i.test(imgPrev) ? imgPrev : "");
      setModoImagen(/^https?:\/\//i.test(imgPrev) ? "url" : "local");
      setPrecio(productoAEditar.precio ?? "");
      setStock(productoAEditar.stock ?? "");
      setStockMinimo(productoAEditar.stock_minimo ?? 5);
    } else {
      setCodigo("");
      setNombre("");
      setIdCategoria("");
      setDescripcion("");
      setImagenActual("");
      setImagenUrl("");
      setModoImagen("local");
      setPrecio("");
      setStock("");
      setStockMinimo("5");
    }
  }, [productoAEditar, isOpen]);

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
        text: "La imagen del producto no puede superar los 5 MB.",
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

  const handleSubmit = (e) => {
    e.preventDefault();
    const codigoLimpio = codigo.trim();
    const nombreLimpio = nombre.trim();
    const categoriaNum = parseInt(idCategoria, 10);
    const precioNum = Number(precio);
    const stockNum = Number(stock);
    const stockMinNum = Number(stockMinimo);

    if (
      !codigoLimpio ||
      !nombreLimpio ||
      Number.isNaN(categoriaNum) ||
      precio === "" ||
      stock === "" ||
      stockMinimo === ""
    ) {
      Swal.fire({
        icon: "warning",
        iconColor: "#5e059e",
        title: "Campos incompletos",
        text: "Completa código, nombre, categoría, precio, stock y stock mínimo.",
        confirmButtonColor: "#5e059e",
      });
      return;
    }

    if (
      Number.isNaN(precioNum) ||
      Number.isNaN(stockNum) ||
      Number.isNaN(stockMinNum) ||
      precioNum < 0 ||
      stockNum < 0 ||
      stockMinNum < 0
    ) {
      Swal.fire({
        icon: "error",
        iconColor: "#5e059e",
        title: "Valores inválidos",
        text: "El precio, el stock y el stock mínimo deben ser valores numéricos mayores o iguales a cero (>= 0).",
        confirmButtonColor: "#5e059e",
      });
      return;
    }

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

    onGuardar({
      codigo: codigoLimpio,
      nombre: nombreLimpio,
      id_categoria: categoriaNum,
      descripcion: descripcion.trim(),
      imagen: imagenFinal,
      archivoImagen: modoImagen === "local" ? archivoImagen : null,
      precio: precioNum,
      stock: Math.floor(stockNum),
      stock_minimo: Math.floor(stockMinNum),
    });
  };

  const vistaPrevia = resolverPreview(
    modoImagen === "url" ? imagenUrl : imagenActual,
    previewImagen
  );

  return (
    <div className="modal-overlay">
      <div className="modal-content animate-fade">
        <div className="modal-header">
          <h3>{productoAEditar ? "Editar Producto" : "Nuevo Producto"}</h3>
          <button type="button" className="modal-close-btn" onClick={onClose}>
            ×
          </button>
        </div>
        <form onSubmit={handleSubmit} className="modal-form">
          <div className="modal-grupo-input">
            <label>Código / Código de barras</label>
            <input
              type="text"
              placeholder="Ej. PRD-001"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              required
            />
          </div>
          <div className="modal-grupo-input">
            <label>Nombre del producto</label>
            <input
              type="text"
              placeholder="Ej. Camiseta Deportiva"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              required
            />
          </div>
          <div className="modal-grupo-input">
            <label>Categoría</label>
            <select
              value={idCategoria}
              onChange={(e) => setIdCategoria(e.target.value)}
              required
            >
              <option value="">Selecciona una categoría</option>
              {categorias.map((cat) => (
                <option key={cat.id_categoria} value={cat.id_categoria}>
                  {cat.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="modal-grupo-input">
            <label>Descripción (Opcional)</label>
            <input
              type="text"
              placeholder="Detalles del producto"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
            />
          </div>
          <div className="modal-grupo-input">
            <label>Origen de la imagen (Opcional)</label>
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
                placeholder="https://ejemplo.com/imagen.jpg"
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
                  alt="Vista previa del producto"
                  onError={() => setErrorPreview(true)}
                  style={{
                    width: "84px",
                    height: "84px",
                    objectFit: "cover",
                    borderRadius: "8px",
                    border: "1px solid #e5e7eb",
                  }}
                />
              </div>
            )}
          </div>
          <div className="modal-fila-doble">
            <div className="modal-grupo-input">
              <label>Precio ($)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                value={precio}
                onChange={(e) => setPrecio(e.target.value)}
                required
              />
            </div>
            <div className="modal-grupo-input">
              <label>Stock inicial</label>
              <input
                type="number"
                min="0"
                step="1"
                placeholder="0"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="modal-grupo-input">
            <label>Stock mínimo de alerta</label>
            <input
              type="number"
              min="0"
              step="1"
              placeholder="Ej. 5"
              value={stockMinimo}
              onChange={(e) => setStockMinimo(e.target.value)}
              required
            />
          </div>
          <div className="modal-botones">
            <button type="button" className="btn-cancelar" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn-guardar">
              {productoAEditar ? "Guardar cambios" : "Registrar producto"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default ModalProducto;