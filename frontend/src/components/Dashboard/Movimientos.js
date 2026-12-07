
import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  IconArrowUpRight,
  IconArrowDownLeft,
  IconSearch,
  IconPlus,
} from "@tabler/icons-react";
import api from "../../services/api";
import ModalMovimiento from "./modales/ModalMovimiento";
import "../../styles/Movimientos.css";

// Caché y control de peticiones por empresa
const cacheMovimientosPorEmpresa = new Map();
const peticionesMovimientosEnCurso = new Map();

const obtenerUsuarioGuardado = () => {
  try {
    const usuario =
      localStorage.getItem("usuario") ||
      localStorage.getItem("user");

    return usuario ? JSON.parse(usuario) : null;
  } catch (error) {
    console.error("Error al obtener el usuario guardado:", error);
    return null;
  }
};

function Movimientos() {
  const usuario = useMemo(() => obtenerUsuarioGuardado(), []);
  const idEmpresa = usuario?.id_empresa;
  const claveCache = idEmpresa ?? "general";

  const [movimientos, setMovimientos] = useState(
    () => cacheMovimientosPorEmpresa.get(claveCache) || []
  );
  const [busqueda, setBusqueda] = useState("");
  const [cargando, setCargando] = useState(
    () => !cacheMovimientosPorEmpresa.has(claveCache)
  );
  const [modalAbierto, setModalAbierto] = useState(false);

  const cargarMovimientos = useCallback(
    async (silencioso = false, forzarRed = false) => {
      const cacheExistente = cacheMovimientosPorEmpresa.get(claveCache);

      if (!forzarRed && cacheExistente) {
        setMovimientos(cacheExistente);
        if (!silencioso) setCargando(false);
        return;
      }

      if (peticionesMovimientosEnCurso.has(claveCache)) {
        try {
          const datos = await peticionesMovimientosEnCurso.get(claveCache);
          setMovimientos(datos);
        } catch (error) {
          console.error("Error al obtener los movimientos:", error);
        } finally {
          if (!silencioso) setCargando(false);
        }
        return;
      }

      try {
        if (!silencioso) setCargando(true);

        const peticion = api
          .get("/movimientos")
          .then((respuesta) => {
            const datos = Array.isArray(respuesta.data)
              ? respuesta.data
              : [];

            cacheMovimientosPorEmpresa.set(claveCache, datos);
            return datos;
          });

        peticionesMovimientosEnCurso.set(claveCache, peticion);

        const datos = await peticion;
        setMovimientos(datos);
      } catch (error) {
        console.error(
          "Error al obtener el historial de movimientos:",
          error
        );

        if (!silencioso) setMovimientos([]);
      } finally {
        peticionesMovimientosEnCurso.delete(claveCache);
        if (!silencioso) setCargando(false);
      }
    },
    [claveCache]
  );

  useEffect(() => {
    let activo = true;

    const actualizar = async () => {
      if (activo) {
        await cargarMovimientos(false);
      }
    };

    actualizar();

    const intervalo = setInterval(() => {
      if (activo) {
        cargarMovimientos(true, true);
      }
    }, 30000);

    return () => {
      activo = false;
      clearInterval(intervalo);
    };
  }, [cargarMovimientos]);

  const movimientosFiltrados = movimientos.filter((m) => {
    const q = busqueda.trim().toLowerCase();

    if (!q) return true;

    return (
      m.nombre_producto?.toLowerCase().includes(q) ||
      m.codigo_producto?.toLowerCase().includes(q) ||
      m.motivo?.toLowerCase().includes(q) ||
      m.nombre_usuario?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="seccion-contenedor">
      <div className="seccion-header-flex">
        <div>
          <h2>Movimientos de Inventario</h2>
          <p>
            Historial en tiempo real de entradas, salidas y motivos registrados
          </p>
        </div>

        <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
          <div className="busqueda-contenedor">
            <IconSearch size={20} className="icono-busqueda" />
            <input
              type="text"
              placeholder="Buscar por producto, código, motivo o responsable..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>

          <button
            type="button"
            className="btn-guardar"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "10px 16px",
            }}
            onClick={() => setModalAbierto(true)}
          >
            <IconPlus size={18} /> Nuevo Movimiento
          </button>
        </div>
      </div>

      <div className="tabla-card">
        {cargando ? (
          <p className="cargando-texto">Cargando movimientos...</p>
        ) : movimientosFiltrados.length === 0 ? (
          <p className="cargando-texto">
            No se encontraron movimientos registrados.
          </p>
        ) : (
          <table className="tabla-datos">
            <thead>
              <tr>
                <th>Tipo</th>
                <th>Producto</th>
                <th>Motivo</th>
                <th>Cantidad</th>
                <th>Responsable</th>
                <th>Observación</th>
                <th>Fecha</th>
              </tr>
            </thead>

            <tbody>
              {movimientosFiltrados.map((m) => {
                const esEntrada =
                  m.tipo_movimiento?.toLowerCase() === "entrada";

                return (
                  <tr key={m.id_movimiento}>
                    <td>
                      <span
                        className={`badge-tipo ${
                          esEntrada ? "entrada" : "salida"
                        }`}
                      >
                        {esEntrada ? (
                          <IconArrowDownLeft size={16} />
                        ) : (
                          <IconArrowUpRight size={16} />
                        )}
                        {m.tipo_movimiento}
                      </span>
                    </td>

                    <td className="font-weight-600">
                      {m.nombre_producto || "Producto eliminado"}
                    </td>

                    <td>{m.motivo}</td>

                    <td>
                      {m.cantidad_formateada ??
                        (m.cantidad == null ? "—" : `${m.cantidad} un.`)}
                    </td>

                    <td>{m.nombre_usuario || "Usuario del sistema"}</td>

                    <td className="texto-observacion">
                      {m.observacion || "Sin observaciones"}
                    </td>

                    <td>{m.fecha_formateada || "N/A"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <ModalMovimiento
        isOpen={modalAbierto}
        onClose={() => setModalAbierto(false)}
        onMovimientoExitoso={() => cargarMovimientos(false, true)}
      />
    </div>
  );
}

export default Movimientos;
