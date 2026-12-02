import pool from "./db.js";

export const registrarAuditoria = async (
  id_usuario,
  tabla_afectada,
  accion,
  registro_id,
  descripcion,
  id_empresa = null,
  valores_anteriores = null,
  valores_nuevos = null,
  db = pool
) => {
  try {
    const usuarioId = id_usuario ? Number(id_usuario) : null;
    const empresaId =
      id_empresa !== undefined && id_empresa !== null && !Number.isNaN(Number(id_empresa))
        ? Number(id_empresa)
        : null;
    const registroId =
      registro_id !== undefined && registro_id !== null && !Number.isNaN(Number(registro_id))
        ? Number(registro_id)
        : null;

    await db.query(
      `INSERT INTO public.auditoria
       (id_empresa, id_usuario, tabla_afectada, accion, registro_id, descripcion, valores_anteriores, valores_nuevos)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb)`,
      [
        empresaId,
        usuarioId,
        tabla_afectada,
        accion,
        registroId,
        descripcion,
        valores_anteriores ? JSON.stringify(valores_anteriores) : null,
        valores_nuevos ? JSON.stringify(valores_nuevos) : null,
      ]
    );
  } catch (error) {
    console.error("Error al guardar el registro de auditoría:", error.message);
  }
};