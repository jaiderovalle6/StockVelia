import { Router } from "express";
import {
  crearCategoria,
  obtenerCategorias,
  actualizarCategoria,
  eliminarCategoria,
} from "../controllers/categoriaController.js";
import { verificarToken } from "../middlewares/authMiddleware.js";
import { subirImagenCategoriaMiddleware } from "../middlewares/uploadImagen.js";

const router = Router();
router.use(verificarToken);

router.post("/", subirImagenCategoriaMiddleware, crearCategoria);
router.get("/", obtenerCategorias);
router.put("/:id", subirImagenCategoriaMiddleware, actualizarCategoria);
router.delete("/:id", eliminarCategoria);

export default router;