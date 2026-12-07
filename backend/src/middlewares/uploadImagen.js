import fs from "fs";
import path from "path";
import multer from "multer";

const TIPOS_PERMITIDOS = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
];
const TAMANO_MAX_BYTES = 5 * 1024 * 1024; // 5 MB

function crearUploader(subcarpeta, prefijo) {
    const destino = path.resolve("uploads", subcarpeta);
    if (!fs.existsSync(destino)) {
        fs.mkdirSync(destino, { recursive: true });
    }

    const storage = multer.diskStorage({
        destination: (_req, _file, cb) => {
            cb(null, destino);
        },
        filename: (req, file, cb) => {
            const ext = path.extname(file.originalname).toLowerCase() || ".png";
            const idRef = req.usuario?.id_empresa || req.usuario?.id_usuario || "item";
            cb(null, `${prefijo}_${idRef}_${Date.now()}${ext}`);
        },
    });

    const fileFilter = (_req, file, cb) => {
        if (!TIPOS_PERMITIDOS.includes(file.mimetype)) {
            return cb(
                new Error(
                    "Formato no permitido. Solo se aceptan imágenes JPG, PNG o WEBP."
                ),
                false
            );
        }
        cb(null, true);
    };

    const upload = multer({
        storage,
        fileFilter,
        limits: { fileSize: TAMANO_MAX_BYTES },
    });

    return (req, res, next) => {
        upload.single("imagen")(req, res, (err) => {
            if (err instanceof multer.MulterError) {
                if (err.code === "LIMIT_FILE_SIZE") {
                    return res.status(400).json({
                        error: "La imagen supera el tamaño máximo permitido de 5 MB.",
                    });
                }
                return res
                    .status(400)
                    .json({ error: `Error al subir archivo: ${err.message}` });
            }
            if (err) {
                return res.status(400).json({ error: err.message });
            }
            next();
        });
    };
}

export const subirImagenProductoMiddleware = crearUploader(
    "productos",
    "prod"
);
export const subirImagenCategoriaMiddleware = crearUploader(
    "categorias",
    "cat"
);