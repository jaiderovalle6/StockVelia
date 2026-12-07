import pool from "../config/db.js";

function construirResumenEvento(row) {
  const accion = String(row.accion || "").toUpperCase();
  const tabla = String(row.tabla_afectada || "").toLowerCase();
  const ant = row.valores_anteriores || {};
  const nue = row.valores_nuevos || {};
  const actor = row.usuario_nombre || "Usuario del sistema";

  if (tabla === "productos") {
    const nombreProd =
      nue.nombre || ant.nombre || `Producto #${row.registro_id || ""}`;
    const codProd = nue.codigo || ant.codigo || "N/A";

    if (accion === "CREAR") {
      return `${actor} creó el producto "${nombreProd}" (${codProd}) con stock inicial de ${Number(nue.stock ?? 0)} un.`;
    }

    if (accion === "ACTUALIZAR") {
      const cambios = [];

      if (ant.nombre !== nue.nombre && nue.nombre) {
        cambios.push(`nombre "${ant.nombre || "-"}" -> "${nue.nombre}"`);
      }

      if (Number(ant.precio) !== Number(nue.precio)) {
        cambios.push(
          `precio $${Number(ant.precio || 0).toLocaleString()} -> $${Number(nue.precio || 0).toLocaleString()}`
        );
      }

      if (Number(ant.stock_minimo) !== Number(nue.stock_minimo)) {
        cambios.push(
          `stock mín. ${ant.stock_minimo ?? "-"} -> ${nue.stock_minimo ?? "-"}`
        );
      }

      return cambios.length > 0
        ? `${actor} editó "${nombreProd}" (${codProd}): ${cambios.join(", ")}`
        : `${actor} editó el producto "${nombreProd}" (${codProd})`;
    }

    if (accion === "ELIMINAR_LOGICO") {
      return `${actor} dio de baja el producto "${nombreProd}" (${codProd})`;
    }
  }

  if (tabla === "categorias") {
    const nombreCat =
      nue.nombre || ant.nombre || `Categoría #${row.registro_id || ""}`;

    if (accion === "CREAR") {
      return `${actor} creó la categoría "${nombreCat}"`;
    }

    if (accion === "ACTUALIZAR") {
      return ant.nombre && ant.nombre !== nombreCat
        ? `${actor} renombró categoría "${ant.nombre}" -> "${nombreCat}"`
        : `${actor} editó la categoría "${nombreCat}"`;
    }

    if (accion === "ELIMINAR") {
      return `${actor} eliminó la categoría "${nombreCat}"`;
    }
  }

  if (tabla === "usuario") {
    const refUsr =
      nue.nombre ||
      ant.nombre ||
      nue.correo ||
      ant.correo ||
      `Usuario #${row.registro_id || ""}`;

    if (accion === "CREAR_USUARIO") {
      return `${actor} registró al usuario "${refUsr}"`;
    }

    if (accion === "EDITAR_USUARIO") {
      return `${actor} editó al usuario "${refUsr}"`;
    }

    if (accion.startsWith("ESTADO_")) {
      const estadoNuevo = nue.estado || accion.replace("ESTADO_", "");
      return `${actor} cambió a ${refUsr} a estado ${estadoNuevo}`;
    }
  }

  return row.descripcion
    ? `${actor}: ${row.descripcion}`
    : `${actor} realizó ${accion || "EVENTO"} en ${tabla || "sistema"}`;
}

export const obtenerReporteInventario = async (req, res) => {
  try {
    const idEmpresaToken = Number(req.usuario.id_empresa);
    const idEmpresaParam = req.params.idEmpresa
      ? Number(req.params.idEmpresa)
      : idEmpresaToken;

    if (
      !idEmpresaToken ||
      Number.isNaN(idEmpresaParam) ||
      idEmpresaParam !== idEmpresaToken
    ) {
      return res.status(403).json({
        error: "No tienes permiso para consultar el reporte de esta empresa.",
      });
    }

    const { rows } = await pool.query(
      `SELECT
         p.id_producto,
         p.codigo,
         p.nombre,
         COALESCE(c.nombre, 'Sin categoría') AS categoria_nombre,
         p.stock,
         p.stock_minimo,
         p.precio
       FROM public.productos p
       LEFT JOIN public.categorias c
         ON p.id_categoria = c.id_categoria
        AND p.id_empresa = c.id_empresa
       WHERE p.id_empresa = $1
         AND UPPER(COALESCE(p.estado, 'ACTIVO')) = 'ACTIVO'
       ORDER BY p.nombre ASC`,
      [idEmpresaToken]
    );

    return res.json(rows);
  } catch (error) {
    console.error("Error al obtener reporte de inventario:", error.message);

    return res
      .status(500)
      .json({ error: "Error al obtener reporte de inventario" });
  }
};

export const obtenerReporteMovimientos = async (req, res) => {
  try {
    const idEmpresaToken = Number(req.usuario.id_empresa);
    const idEmpresaParam = req.params.idEmpresa
      ? Number(req.params.idEmpresa)
      : idEmpresaToken;

    if (
      !idEmpresaToken ||
      Number.isNaN(idEmpresaParam) ||
      idEmpresaParam !== idEmpresaToken
    ) {
      return res.status(403).json({
        error:
          "No tienes permiso para consultar los movimientos de esta empresa.",
      });
    }

    const movimientosRes = await pool.query(
      `SELECT
         m.id_movimiento,
         m.fecha,
         m.tipo_movimiento AS tipo,
         COALESCE(m.codigo_producto, p.codigo, 'N/A') AS codigo_producto,
         COALESCE(m.nombre_producto, p.nombre, 'Producto eliminado') AS producto_nombre,
         m.motivo,
         m.cantidad,
         m.observacion,
         m.justificacion,
         COALESCE(u.nombre, 'Usuario del sistema') AS usuario_nombre
       FROM public.movimientos_inventario m
       LEFT JOIN public.productos p ON m.id_producto = p.id_producto
       LEFT JOIN public.usuario u ON m.id_usuario = u.id_usuario
       WHERE m.id_empresa = $1
       ORDER BY m.fecha DESC, m.id_movimiento DESC`,
      [idEmpresaToken]
    );

    const filasMovimientos = movimientosRes.rows.map((m) => ({
      ...m,
      cantidad: Number(m.cantidad || 0),
      cantidad_formateada: `${Number(m.cantidad || 0)} un.`,
      motivo: `${m.usuario_nombre || "Usuario del sistema"} registró ${String(
        m.tipo || ""
      ).toLowerCase()} de ${Number(m.cantidad || 0)} un. en "${
        m.producto_nombre
      }" (${m.motivo || "Movimiento"})`,
    }));

    let eventosAuditoria = [];

    try {
      const auditoriaRes = await pool.query(
        `SELECT
           a.id_auditoria,
           a.fecha,
           a.tabla_afectada,
           a.accion,
           a.registro_id,
           a.descripcion,
           a.valores_anteriores,
           a.valores_nuevos,
           COALESCE(u.nombre, 'Usuario del sistema') AS usuario_nombre
         FROM public.auditoria a
         LEFT JOIN public.usuario u ON a.id_usuario = u.id_usuario
         WHERE a.id_empresa = $1
           AND LOWER(a.tabla_afectada) IN ('productos', 'categorias', 'usuario')
         ORDER BY a.id_auditoria DESC`,
        [idEmpresaToken]
      );

      eventosAuditoria = auditoriaRes.rows.map((row) => {
        const tabla = String(row.tabla_afectada || "").toLowerCase();
        const nue = row.valores_nuevos || {};
        const ant = row.valores_anteriores || {};

        let elemento = `Registro #${row.registro_id || ""}`;

        if (tabla === "productos") {
          elemento =
            nue.nombre || ant.nombre || `Producto #${row.registro_id || ""}`;
        } else if (tabla === "categorias") {
          elemento =
            nue.nombre || ant.nombre || `Categoría #${row.registro_id || ""}`;
        } else if (tabla === "usuario") {
          elemento =
            nue.nombre ||
            ant.nombre ||
            nue.correo ||
            ant.correo ||
            `Usuario #${row.registro_id || ""}`;
        }

        const etiquetaTipo =
          tabla === "categorias"
            ? `CAT_${row.accion || "EVENTO"}`
            : tabla === "productos"
              ? `PROD_${row.accion || "EVENTO"}`
              : row.accion || "AUDITORIA";

        return {
          id_movimiento: `aud-${row.id_auditoria}`,
          fecha: row.fecha,
          tipo: etiquetaTipo,
          codigo_producto:
            tabla === "productos"
              ? nue.codigo || ant.codigo || "N/A"
              : tabla === "categorias"
                ? "CAT"
                : "USR",
          producto_nombre: elemento,
          motivo: construirResumenEvento(row),
          cantidad: null,
          cantidad_formateada: "—",
          observacion: row.descripcion || "",
          justificacion: null,
          usuario_nombre: row.usuario_nombre || "Usuario del sistema",
        };
      });
    } catch (audError) {
      console.warn(
        "No se pudieron cargar eventos de auditoría:",
        audError.message
      );
    }

    const historialCompleto = [...filasMovimientos, ...eventosAuditoria];

    historialCompleto.sort(
      (a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime()
    );

    return res.json(historialCompleto);
  } catch (error) {
    console.error("Error al obtener historial de movimientos:", error.message);

    return res
      .status(500)
      .json({ error: "Error al obtener historial de movimientos" });
  }
};
