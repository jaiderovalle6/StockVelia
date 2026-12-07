
import pool from "../config/db.js";
import { registrarAuditoria } from "../config/auditoriaService.js";

const esIdValido = (id) =>
  /^\d+$/.test(String(id || "").trim()) && Number(id) > 0;

const validarCategoriaDeEmpresa = async (idCategoria, idEmpresa) => {
  const categoriaNum = Number(idCategoria);

  if (
    !categoriaNum ||
    Number.isNaN(categoriaNum) ||
    !Number.isInteger(categoriaNum)
  ) {
    return false;
  }

  const res = await pool.query(
    `SELECT 1
     FROM public.categorias
     WHERE id_categoria = $1
       AND id_empresa = $2
     LIMIT 1`,
    [categoriaNum, idEmpresa]
  );

  return res.rows.length > 0;
};

function resolverImagenProducto(req, imagenAnterior = null) {
  if (req.file) {
    return `/uploads/productos/${req.file.filename}`;
  }

  if (req.body?.imagen !== undefined) {
    const urlLimpia = String(req.body.imagen || "").trim();
    return urlLimpia || null;
  }

  return imagenAnterior;
}

export const crearProducto = async (req, res) => {
  const {
    id_categoria,
    codigo,
    nombre,
    descripcion,
    precio,
    stock,
    stock_minimo,
  } = req.body;

  const { id_empresa, id_usuario } = req.usuario;

  if (!id_empresa) {
    return res
      .status(400)
      .json({ error: "No se ha seleccionado una empresa activa." });
  }

  const categoriaNum = Number(id_categoria);
  const precioNum = Number(precio);
  const stockNum = Number(stock);

  const tieneStockMin =
    stock_minimo !== undefined &&
    stock_minimo !== null &&
    String(stock_minimo).trim() !== "";

  const stockMinNum = tieneStockMin ? Number(stock_minimo) : 5;

  if (
    !codigo ||
    !String(codigo).trim() ||
    !nombre ||
    !String(nombre).trim() ||
    !categoriaNum ||
    Number.isNaN(categoriaNum) ||
    !Number.isInteger(categoriaNum) ||
    Number.isNaN(precioNum) ||
    precioNum < 0 ||
    Number.isNaN(stockNum) ||
    stockNum < 0 ||
    !Number.isInteger(stockNum) ||
    Number.isNaN(stockMinNum) ||
    stockMinNum < 0 ||
    !Number.isInteger(stockMinNum)
  ) {
    return res.status(400).json({
      error:
        "Código, nombre, categoría, precio (>= 0), stock entero (>= 0) y stock mínimo entero (>= 0) son obligatorios.",
    });
  }

  const codigoLimpio = String(codigo).trim();
  const nombreLimpio = String(nombre).trim();
  const imagenFinal = resolverImagenProducto(req, null);

  try {
    const categoriaValida = await validarCategoriaDeEmpresa(
      categoriaNum,
      id_empresa
    );

    if (!categoriaValida) {
      return res.status(400).json({
        error:
          "La categoría seleccionada no existe o no pertenece a tu empresa.",
      });
    }

    const productoActivoExiste = await pool.query(
      `SELECT 1
       FROM public.productos
       WHERE LOWER(TRIM(codigo)) = LOWER($1)
         AND id_empresa = $2
         AND UPPER(COALESCE(estado, 'ACTIVO')) = 'ACTIVO'
       LIMIT 1`,
      [codigoLimpio, id_empresa]
    );

    if (productoActivoExiste.rows.length > 0) {
      return res.status(400).json({
        error:
          "El código de barras o SKU ya está en uso por un producto activo en tu empresa.",
      });
    }

    const nuevoProductoRes = await pool.query(
      `INSERT INTO public.productos
       (id_empresa, id_categoria, codigo, nombre, descripcion, precio, stock, stock_minimo, imagen, estado)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'ACTIVO')
       RETURNING *`,
      [
        id_empresa,
        categoriaNum,
        codigoLimpio,
        nombreLimpio,
        descripcion ? String(descripcion).trim() : null,
        precioNum,
        stockNum,
        stockMinNum,
        imagenFinal,
      ]
    );

    const productoCreado = nuevoProductoRes.rows[0];

    await registrarAuditoria(
      id_usuario,
      "productos",
      "CREAR",
      productoCreado.id_producto,
      `Producto creado: ${nombreLimpio} (${codigoLimpio}) con stock inicial de ${stockNum}`,
      id_empresa,
      null,
      productoCreado
    );

    return res.status(201).json({
      mensaje: "Producto registrado con éxito.",
      producto: productoCreado,
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(400).json({
        error:
          "El código de barras o SKU ya está en uso por un producto activo en tu empresa.",
      });
    }

    if (error.code === "22P02") {
      return res.status(400).json({ error: "Formato de datos inválido." });
    }

    console.error("Error al crear producto:", error.message);

    return res
      .status(500)
      .json({ error: "Error al registrar el producto." });
  }
};

export const obtenerProductos = async (req, res) => {
  const { id_empresa } = req.usuario;

  if (!id_empresa) {
    return res
      .status(400)
      .json({ error: "No se ha seleccionado una empresa activa." });
  }

  try {
    const resultado = await pool.query(
      `SELECT p.*, c.nombre AS nombre_categoria
       FROM public.productos p
       LEFT JOIN public.categorias c
         ON p.id_categoria = c.id_categoria
        AND p.id_empresa = c.id_empresa
       WHERE p.id_empresa = $1
         AND UPPER(COALESCE(p.estado, 'ACTIVO')) = 'ACTIVO'
       ORDER BY p.nombre ASC`,
      [id_empresa]
    );

    return res.json(resultado.rows);
  } catch (error) {
    console.error("Error al obtener productos:", error.message);

    return res.status(500).json({
      error: "Error al obtener los productos.",
    });
  }
};

export const actualizarProducto = async (req, res) => {
  const { id } = req.params;

  const {
    id_categoria,
    codigo,
    nombre,
    descripcion,
    precio,
    stock_minimo,
  } = req.body;

  const { id_usuario, id_empresa } = req.usuario;

  if (!id_empresa) {
    return res
      .status(400)
      .json({ error: "No se ha seleccionado una empresa activa." });
  }

  if (!esIdValido(id)) {
    return res.status(400).json({ error: "ID de producto no válido." });
  }

  const productoId = Number(id);
  const categoriaNum = Number(id_categoria);
  const precioNum = Number(precio);

  const tieneStockMin =
    stock_minimo !== undefined &&
    stock_minimo !== null &&
    String(stock_minimo).trim() !== "";

  const stockMinNum = tieneStockMin ? Number(stock_minimo) : 5;

  if (
    !codigo ||
    !String(codigo).trim() ||
    !nombre ||
    !String(nombre).trim() ||
    !categoriaNum ||
    Number.isNaN(categoriaNum) ||
    !Number.isInteger(categoriaNum) ||
    Number.isNaN(precioNum) ||
    precioNum < 0 ||
    Number.isNaN(stockMinNum) ||
    stockMinNum < 0 ||
    !Number.isInteger(stockMinNum)
  ) {
    return res.status(400).json({
      error:
        "Código, nombre, categoría, precio (>= 0) y stock mínimo entero (>= 0) son obligatorios.",
    });
  }

  const codigoLimpio = String(codigo).trim();
  const nombreLimpio = String(nombre).trim();

  try {
    const categoriaValida = await validarCategoriaDeEmpresa(
      categoriaNum,
      id_empresa
    );

    if (!categoriaValida) {
      return res.status(400).json({
        error:
          "La categoría seleccionada no existe o no pertenece a tu empresa.",
      });
    }

    const actualRes = await pool.query(
      `SELECT *
       FROM public.productos
       WHERE id_producto = $1
         AND id_empresa = $2
       LIMIT 1`,
      [productoId, id_empresa]
    );

    if (actualRes.rows.length === 0) {
      return res.status(404).json({
        error: "Producto no encontrado o no pertenece a tu empresa.",
      });
    }

    const anterior = actualRes.rows[0];

    const codigoDuplicado = await pool.query(
      `SELECT 1
       FROM public.productos
       WHERE LOWER(TRIM(codigo)) = LOWER($1)
         AND id_empresa = $2
         AND id_producto <> $3
         AND UPPER(COALESCE(estado, 'ACTIVO')) = 'ACTIVO'
       LIMIT 1`,
      [codigoLimpio, id_empresa, productoId]
    );

    if (codigoDuplicado.rows.length > 0) {
      return res.status(400).json({
        error:
          "El código de barras o SKU ya está registrado en otro producto activo de tu empresa.",
      });
    }

    const imagenFinal = resolverImagenProducto(
      req,
      anterior.imagen ?? null
    );

    const resultado = await pool.query(
      `UPDATE public.productos
       SET id_categoria = $1,
           codigo = $2,
           nombre = $3,
           descripcion = $4,
           precio = $5,
           stock_minimo = $6,
           imagen = $7,
           fecha_actualizacion = CURRENT_TIMESTAMP
       WHERE id_producto = $8
         AND id_empresa = $9
       RETURNING *`,
      [
        categoriaNum,
        codigoLimpio,
        nombreLimpio,
        descripcion ? String(descripcion).trim() : null,
        precioNum,
        stockMinNum,
        imagenFinal,
        productoId,
        id_empresa,
      ]
    );

    const actualizado = resultado.rows[0];

    await registrarAuditoria(
      id_usuario,
      "productos",
      "ACTUALIZAR",
      productoId,
      `Producto actualizado: ${nombreLimpio} (${codigoLimpio}). Precio: ${precioNum}`,
      id_empresa,
      anterior,
      actualizado
    );

    return res.json({
      mensaje: "Producto actualizado con éxito.",
      producto: actualizado,
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(400).json({
        error:
          "El código de barras o SKU ya está registrado en otro producto activo de tu empresa.",
      });
    }

    if (error.code === "22P02") {
      return res.status(400).json({ error: "Formato de datos inválido." });
    }

    console.error("Error al actualizar producto:", error.message);

    return res
      .status(500)
      .json({ error: "Error al actualizar el producto." });
  }
};

export const eliminarProductoLogico = async (req, res) => {
  const { id } = req.params;
  const { id_usuario, id_empresa } = req.usuario;

  if (!id_empresa) {
    return res
      .status(400)
      .json({ error: "No se ha seleccionado una empresa activa." });
  }

  if (!esIdValido(id)) {
    return res.status(400).json({ error: "ID de producto no válido." });
  }

  const productoId = Number(id);

  try {
    const anteriorRes = await pool.query(
      `SELECT *
       FROM public.productos
       WHERE id_producto = $1
         AND id_empresa = $2
       LIMIT 1`,
      [productoId, id_empresa]
    );

    if (anteriorRes.rows.length === 0) {
      return res.status(404).json({
        error: "Producto no encontrado o no pertenece a tu empresa.",
      });
    }

    const anterior = anteriorRes.rows[0];

    const resultado = await pool.query(
      `UPDATE public.productos
       SET estado = 'INACTIVO',
           fecha_actualizacion = CURRENT_TIMESTAMP
       WHERE id_producto = $1
         AND id_empresa = $2
       RETURNING *`,
      [productoId, id_empresa]
    );

    const inactivo = resultado.rows[0];

    await registrarAuditoria(
      id_usuario,
      "productos",
      "ELIMINAR_LOGICO",
      productoId,
      `Producto desactivado: ${inactivo.nombre} (${inactivo.codigo})`,
      id_empresa,
      anterior,
      inactivo
    );

    return res.json({
      mensaje: "Producto desactivado del inventario con éxito.",
    });
  } catch (error) {
    if (error.code === "22P02") {
      return res.status(400).json({ error: "ID de producto no válido." });
    }

    console.error("Error al eliminar producto:", error.message);

    return res
      .status(500)
      .json({ error: "Error al eliminar el producto." });
  }
};
