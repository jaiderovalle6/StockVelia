import { Router } from "express";
import {
    crearProducto,
    obtenerProductos,
    actualizarProducto,
    eliminarProductoLogico,
} from "../controllers/productoController.js";
import { verificarToken, verificarRol } from "../middlewares/authMiddleware.js";
import { subirImagenProductoMiddleware } from "../middlewares/uploadImagen.js";

const router = Router();
router.use(verificarToken);

router.get("/", obtenerProductos);
router.post("/", subirImagenProductoMiddleware, crearProducto);
router.put(
    "/:id",
    verificarRol(1, 2),
    subirImagenProductoMiddleware,
    actualizarProducto
);
router.delete("/:id", verificarRol(1, 2), eliminarProductoLogico);

export default router;