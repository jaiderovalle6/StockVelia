
import pool from "../config/db.js";
import { registrarAuditoria } from "../config/auditoriaService.js";

const esIdValido = (id) =>
  /^\d+$/.test(String(id || "").trim()) && Number(id) > 0;

function resolverImagenCategoria(req, imagenAnterior = null) {
  if (req.file) {
    return `/uploads/categorias/${req.file.filename}`;
  }

  if (req.body?.imagen !== undefined) {
    const urlLimpia = String(req.body.imagen || "").trim();
    return urlLimpia || null;
  }

  return imagenAnterior;
}

export const crearCategoria = async (req, res) => {
  const { nombre, descripcion } = req.body;
  const { id_usuario, id_empresa } = req.usuario;

  if (!id_empresa) {
    return res
      .status(400)
      .json({ error: "No se ha seleccionado una empresa activa." });
  }

  if (!nombre || !String(nombre).trim()) {
    return res
      .status(400)
      .json({ error: "El nombre de la categoría es obligatorio." });
  }

  const nombreLimpio = String(nombre).trim();
  const imagenFinal = resolverImagenCategoria(req, null);

  try {
    const categoriaExiste = await pool.query(
      `SELECT 1
       FROM public.categorias
       WHERE LOWER(TRIM(nombre)) = LOWER($1)
         AND id_empresa = $2
       LIMIT 1`,
      [nombreLimpio, id_empresa]
    );

    if (categoriaExiste.rows.length > 0) {
      return res.status(400).json({
        error: "La categoría ya existe en el sistema para esta empresa.",
      });
    }

    const nuevaCategoriaRes = await pool.query(
      `INSERT INTO public.categorias
       (nombre, descripcion, imagen, id_empresa)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [
        nombreLimpio,
        descripcion ? String(descripcion).trim() : null,
        imagenFinal,
        id_empresa,
      ]
    );

    const creada = nuevaCategoriaRes.rows[0];

    await registrarAuditoria(
      id_usuario,
      "categorias",
      "CREAR",
      creada.id_categoria,
      `Categoría creada: ${nombreLimpio}`,
      id_empresa,
      null,
      creada
    );

    return res.status(201).json({
      mensaje: "Categoría creada con éxito.",
      categoria: creada,
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(400).json({
        error: "La categoría ya existe en el sistema para esta empresa.",
      });
    }

    if (error.code === "22P02") {
      return res.status(400).json({ error: "Formato de datos inválido." });
    }

    console.error("Error al crear categoría:", error.message);
    return res.status(500).json({ error: "Error al crear la categoría." });
  }
};

export const obtenerCategorias = async (req, res) => {
  try {
    const id_empresa = req.usuario?.id_empresa;

    if (!id_empresa) {
      return res
        .status(400)
        .json({ error: "No se ha seleccionado una empresa activa." });
    }

    const resultado = await pool.query(
      `SELECT *
       FROM public.categorias
       WHERE id_empresa = $1
       ORDER BY nombre ASC`,
      [id_empresa]
    );

    return res.json(resultado.rows);
  } catch (error) {
    console.error("Error al obtener categorías:", error.message);
    return res.status(500).json({ error: "Error al obtener las categorías." });
  }
};

export const actualizarCategoria = async (req, res) => {
  const { id } = req.params;
  const { nombre, descripcion } = req.body;
  const { id_usuario, id_empresa } = req.usuario;

  if (!id_empresa) {
    return res
      .status(400)
      .json({ error: "No se ha seleccionado una empresa activa." });
  }

  if (!esIdValido(id)) {
    return res.status(400).json({ error: "ID de categoría no válido." });
  }

  const categoriaId = Number(id);

  if (!nombre || !String(nombre).trim()) {
    return res
      .status(400)
      .json({ error: "El nombre de la categoría es obligatorio." });
  }

  const nombreLimpio = String(nombre).trim();

  try {
    const anteriorRes = await pool.query(
      `SELECT *
       FROM public.categorias
       WHERE id_categoria = $1
         AND id_empresa = $2
       LIMIT 1`,
      [categoriaId, id_empresa]
    );

    if (anteriorRes.rows.length === 0) {
      return res.status(404).json({
        error: "Categoría no encontrada o no pertenece a tu empresa.",
      });
    }

    const anterior = anteriorRes.rows[0];

    const duplicada = await pool.query(
      `SELECT 1
       FROM public.categorias
       WHERE LOWER(TRIM(nombre)) = LOWER($1)
         AND id_empresa = $2
         AND id_categoria <> $3
       LIMIT 1`,
      [nombreLimpio, id_empresa, categoriaId]
    );

    if (duplicada.rows.length > 0) {
      return res.status(400).json({
        error: "Ya existe otra categoría con ese nombre en tu empresa.",
      });
    }

    const imagenFinal = resolverImagenCategoria(
      req,
      anterior.imagen ?? null
    );

    const resultado = await pool.query(
      `UPDATE public.categorias
       SET nombre = $1,
           descripcion = $2,
           imagen = $3
       WHERE id_categoria = $4
         AND id_empresa = $5
       RETURNING *`,
      [
        nombreLimpio,
        descripcion ? String(descripcion).trim() : null,
        imagenFinal,
        categoriaId,
        id_empresa,
      ]
    );

    const actualizada = resultado.rows[0];

    await registrarAuditoria(
      id_usuario,
      "categorias",
      "ACTUALIZAR",
      actualizada.id_categoria,
      `Categoría actualizada: ${nombreLimpio}`,
      id_empresa,
      anterior,
      actualizada
    );

    return res.json({
      mensaje: "Categoría actualizada con éxito.",
      categoria: actualizada,
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(400).json({
        error: "Ya existe otra categoría con ese nombre en tu empresa.",
      });
    }

    if (error.code === "22P02") {
      return res.status(400).json({ error: "ID o datos inválidos." });
    }

    console.error("Error al actualizar categoría:", error.message);
    return res.status(500).json({ error: "Error al actualizar la categoría." });
  }
};

export const eliminarCategoria = async (req, res) => {
  const { id } = req.params;
  const { id_usuario, id_empresa } = req.usuario;

  if (!id_empresa) {
    return res
      .status(400)
      .json({ error: "No se ha seleccionado una empresa activa." });
  }

  if (!esIdValido(id)) {
    return res.status(400).json({ error: "ID de categoría no válido." });
  }

  const categoriaId = Number(id);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const productosActivos = await client.query(
      `SELECT 1
       FROM public.productos
       WHERE id_categoria = $1
         AND id_empresa = $2
         AND UPPER(COALESCE(estado, 'ACTIVO')) = 'ACTIVO'
       LIMIT 1`,
      [categoriaId, id_empresa]
    );

    if (productosActivos.rows.length > 0) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        error:
          "No puedes eliminar esta categoría porque tiene productos activos asociados. Dales de baja o reasígnalos primero.",
      });
    }

    await client.query(
      `UPDATE public.productos
       SET id_categoria = NULL
       WHERE id_categoria = $1
         AND id_empresa = $2
         AND UPPER(COALESCE(estado, 'ACTIVO')) <> 'ACTIVO'`,
      [categoriaId, id_empresa]
    );

    const eliminada = await client.query(
      `DELETE FROM public.categorias
       WHERE id_categoria = $1
         AND id_empresa = $2
       RETURNING id_categoria, nombre, descripcion`,
      [categoriaId, id_empresa]
    );

    if (eliminada.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        error: "Categoría no encontrada o no pertenece a tu empresa.",
      });
    }

    await registrarAuditoria(
      id_usuario,
      "categorias",
      "ELIMINAR",
      eliminada.rows[0].id_categoria,
      `Categoría eliminada: ${eliminada.rows[0].nombre}`,
      id_empresa,
      eliminada.rows[0],
      null,
      client
    );

    await client.query("COMMIT");

    return res.json({ mensaje: "Categoría eliminada con éxito." });
  } catch (error) {
    await client.query("ROLLBACK");

    if (error.code === "23502" || error.code === "23503") {
      return res.status(400).json({
        error:
          "No puedes eliminar esta categoría porque tiene registros asociados en el historial o inventario.",
      });
    }

    if (error.code === "22P02") {
      return res.status(400).json({ error: "ID de categoría no válido." });
    }

    console.error("Error al eliminar categoría:", error.message);
    return res.status(500).json({ error: "Error al eliminar la categoría." });
  } finally {
    client.release();
  }
};