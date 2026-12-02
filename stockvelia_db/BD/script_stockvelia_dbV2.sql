-- ==========================================
-- STOCKVELIA - ESQUEMA COMPLETO OPTIMIZADO
-- ==========================================

-- 1. TABLAS NORMALIZADAS
CREATE TABLE IF NOT EXISTS public.empresa (
    id_empresa SERIAL PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL,
    correo VARCHAR(150) NOT NULL,
    color_tema VARCHAR(20) NOT NULL DEFAULT '#6D28D9',
    fecha_registro TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    estado BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.roles (
    id_rol SERIAL PRIMARY KEY,
    nombre VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS public.permisos (
    id_permiso SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL UNIQUE,
    descripcion TEXT
);

CREATE TABLE IF NOT EXISTS public.roles_permisos (
    id_rol INTEGER NOT NULL,
    id_permiso INTEGER NOT NULL,
    PRIMARY KEY (id_rol, id_permiso),
    CONSTRAINT fk_roles_permisos_rol
        FOREIGN KEY (id_rol) REFERENCES public.roles(id_rol) ON DELETE CASCADE,
    CONSTRAINT fk_roles_permisos_permiso
        FOREIGN KEY (id_permiso) REFERENCES public.permisos(id_permiso) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.usuario (
    id_usuario SERIAL PRIMARY KEY,
    id_empresa INTEGER,
    id_rol INTEGER NOT NULL,
    nombre VARCHAR(100) NOT NULL,
    correo VARCHAR(150) NOT NULL UNIQUE,
    telefono VARCHAR(30),
    foto_perfil TEXT,
    password TEXT NOT NULL,
    intentos_fallidos INTEGER NOT NULL DEFAULT 0 CHECK (intentos_fallidos >= 0),
    bloqueo_hasta TIMESTAMP WITHOUT TIME ZONE,
    estado VARCHAR(20) NOT NULL DEFAULT 'ACTIVO'
        CHECK (estado IN ('ACTIVO', 'INACTIVO', 'ELIMINADO')),
    fecha_creacion TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_usuario_empresa_principal
        FOREIGN KEY (id_empresa) REFERENCES public.empresa(id_empresa) ON DELETE SET NULL,
    CONSTRAINT fk_usuario_rol
        FOREIGN KEY (id_rol) REFERENCES public.roles(id_rol)
);

CREATE TABLE IF NOT EXISTS public.usuario_empresa (
    id_usuario INTEGER NOT NULL,
    id_empresa INTEGER NOT NULL,
    fecha_vinculacion TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_usuario, id_empresa),
    CONSTRAINT usuario_empresa_id_usuario_fkey
        FOREIGN KEY (id_usuario) REFERENCES public.usuario(id_usuario) ON DELETE CASCADE,
    CONSTRAINT usuario_empresa_id_empresa_fkey
        FOREIGN KEY (id_empresa) REFERENCES public.empresa(id_empresa) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.categorias (
    id_categoria SERIAL PRIMARY KEY,
    id_empresa INTEGER NOT NULL,
    nombre VARCHAR(100) NOT NULL,
    descripcion TEXT,
    CONSTRAINT uc_nombre_empresa UNIQUE (nombre, id_empresa),
    CONSTRAINT uq_categorias_empresa_id UNIQUE (id_empresa, id_categoria),
    CONSTRAINT fk_categorias_empresa
        FOREIGN KEY (id_empresa) REFERENCES public.empresa(id_empresa) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.productos (
    id_producto SERIAL PRIMARY KEY,
    id_empresa INTEGER NOT NULL,
    id_categoria INTEGER,
    codigo VARCHAR(50) NOT NULL,
    nombre VARCHAR(150) NOT NULL,
    descripcion TEXT,
    precio NUMERIC(12, 2) NOT NULL CHECK (precio >= 0),
    stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    stock_minimo INTEGER NOT NULL DEFAULT 5 CHECK (stock_minimo >= 0),
    estado VARCHAR(20) NOT NULL DEFAULT 'ACTIVO'
        CHECK (estado IN ('ACTIVO', 'INACTIVO')),
    imagen TEXT,
    fecha_creacion TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_actualizacion TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_empresa_producto
        FOREIGN KEY (id_empresa) REFERENCES public.empresa(id_empresa) ON DELETE CASCADE,
    CONSTRAINT fk_categoria_producto_empresa
        FOREIGN KEY (id_empresa, id_categoria)
        REFERENCES public.categorias (id_empresa, id_categoria)
        ON DELETE SET NULL
);

-- Permite reutilizar el mismo código (ej. ID001) una vez que el producto anterior esté INACTIVO
CREATE UNIQUE INDEX IF NOT EXISTS uq_productos_empresa_codigo_activo
    ON public.productos (id_empresa, LOWER(TRIM(codigo)))
    WHERE UPPER(estado) = 'ACTIVO';

CREATE TABLE IF NOT EXISTS public.movimientos_inventario (
    id_movimiento SERIAL PRIMARY KEY,
    id_empresa INTEGER NOT NULL,
    id_producto INTEGER,
    id_usuario INTEGER NOT NULL,
    codigo_producto VARCHAR(50),
    nombre_producto VARCHAR(150),
    tipo_movimiento VARCHAR(20) NOT NULL
        CHECK (tipo_movimiento IN ('ENTRADA', 'SALIDA', 'BAJA')),
    motivo VARCHAR(50) NOT NULL,
    cantidad INTEGER NOT NULL CHECK (cantidad > 0),
    justificacion TEXT,
    observacion TEXT,
    fecha TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_justificacion_baja CHECK (
        (
            (
                tipo_movimiento = 'BAJA'
                OR motivo IN ('Baja/Daño', 'DANO', 'OBSOLESCENCIA')
            )
            AND COALESCE(TRIM(justificacion), '') <> ''
        )
        OR (
            tipo_movimiento <> 'BAJA'
            AND motivo NOT IN ('Baja/Daño', 'DANO', 'OBSOLESCENCIA')
        )
    ),
    CONSTRAINT fk_empresa_mov
        FOREIGN KEY (id_empresa) REFERENCES public.empresa(id_empresa) ON DELETE CASCADE,
    CONSTRAINT fk_producto_mov
        FOREIGN KEY (id_producto) REFERENCES public.productos(id_producto) ON DELETE SET NULL,
    CONSTRAINT fk_usuario_mov
        FOREIGN KEY (id_usuario) REFERENCES public.usuario(id_usuario)
);

CREATE TABLE IF NOT EXISTS public.auditoria (
    id_auditoria SERIAL PRIMARY KEY,
    id_empresa INTEGER,
    id_usuario INTEGER NOT NULL,
    tabla_afectada VARCHAR(50) NOT NULL,
    accion VARCHAR(30) NOT NULL,
    registro_id INTEGER,
    descripcion TEXT,
    valores_anteriores JSONB,
    valores_nuevos JSONB,
    fecha TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_empresa_auditoria
        FOREIGN KEY (id_empresa) REFERENCES public.empresa(id_empresa) ON DELETE SET NULL,
    CONSTRAINT fk_usuario_auditoria
        FOREIGN KEY (id_usuario) REFERENCES public.usuario(id_usuario)
);

CREATE TABLE IF NOT EXISTS public.codigos_recuperacion (
    id SERIAL PRIMARY KEY,
    correo VARCHAR(255) NOT NULL,
    codigo VARCHAR(6) NOT NULL,
    expira_en TIMESTAMP WITHOUT TIME ZONE NOT NULL
);

CREATE TABLE IF NOT EXISTS public.tokens_blacklist (
    id_token SERIAL PRIMARY KEY,
    token TEXT NOT NULL,
    fecha_expiracion TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    fecha_registro TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ==========================================
-- 2. FUNCIONES Y TRIGGERS
-- ==========================================

-- 2.1 Respaldo histórico (snapshot) de código y nombre del producto en cada movimiento
CREATE OR REPLACE FUNCTION public.snapshot_movimiento_producto()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_codigo VARCHAR(50);
    v_nombre VARCHAR(150);
BEGIN
    IF NEW.id_producto IS NOT NULL THEN
        SELECT codigo, nombre
        INTO v_codigo, v_nombre
        FROM public.productos
        WHERE id_producto = NEW.id_producto
          AND id_empresa = NEW.id_empresa;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'El producto % no existe o no pertenece a la empresa %.',
                NEW.id_producto, NEW.id_empresa;
        END IF;

        NEW.codigo_producto := COALESCE(NULLIF(TRIM(NEW.codigo_producto), ''), v_codigo);
        NEW.nombre_producto := COALESCE(NULLIF(TRIM(NEW.nombre_producto), ''), v_nombre);
    END IF;

    RETURN NEW;
END;
$$;

-- 2.2 Actualización atómica y segura de stock en movimientos_inventario
CREATE OR REPLACE FUNCTION public.actualizar_stock()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_stock_actual INTEGER;
    v_nuevo_stock  INTEGER;
    v_estado_prod  VARCHAR(20);
BEGIN
    IF NEW.id_producto IS NULL THEN
        RAISE EXCEPTION 'Debe especificar un producto válido para el movimiento.';
    END IF;

    SELECT stock, estado
    INTO v_stock_actual, v_estado_prod
    FROM public.productos
    WHERE id_producto = NEW.id_producto
      AND id_empresa = NEW.id_empresa
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'El producto con ID % no existe en la empresa %.',
            NEW.id_producto, NEW.id_empresa;
    END IF;

    IF UPPER(COALESCE(v_estado_prod, 'ACTIVO')) <> 'ACTIVO' THEN
        RAISE EXCEPTION 'No se pueden registrar movimientos sobre el producto % porque está inactivo.',
            NEW.id_producto;
    END IF;

    IF NEW.cantidad IS NULL OR NEW.cantidad <= 0 THEN
        RAISE EXCEPTION 'La cantidad del movimiento debe ser mayor que cero.';
    END IF;

    IF UPPER(NEW.tipo_movimiento) = 'ENTRADA' THEN
        v_nuevo_stock := v_stock_actual + NEW.cantidad;
    ELSIF UPPER(NEW.tipo_movimiento) IN ('SALIDA', 'BAJA') THEN
        IF v_stock_actual < NEW.cantidad THEN
            RAISE EXCEPTION 'Stock insuficiente para el producto %. Stock actual: %, solicitado: %.',
                NEW.id_producto, v_stock_actual, NEW.cantidad;
        END IF;
        v_nuevo_stock := v_stock_actual - NEW.cantidad;
    ELSE
        RAISE EXCEPTION 'Tipo de movimiento no válido: %.', NEW.tipo_movimiento;
    END IF;

    UPDATE public.productos
    SET stock = v_nuevo_stock,
        fecha_actualizacion = CURRENT_TIMESTAMP
    WHERE id_producto = NEW.id_producto
      AND id_empresa = NEW.id_empresa;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_01_snapshot_movimiento ON public.movimientos_inventario;
CREATE TRIGGER trg_01_snapshot_movimiento
BEFORE INSERT ON public.movimientos_inventario
FOR EACH ROW
EXECUTE FUNCTION public.snapshot_movimiento_producto();

DROP TRIGGER IF EXISTS trg_actualizar_stock ON public.movimientos_inventario;
DROP TRIGGER IF EXISTS trg_02_actualizar_stock ON public.movimientos_inventario;
CREATE TRIGGER trg_02_actualizar_stock
BEFORE INSERT ON public.movimientos_inventario
FOR EACH ROW
EXECUTE FUNCTION public.actualizar_stock();

-- ==========================================
-- 3. ÍNDICES DE RENDIMIENTO
-- ==========================================
CREATE INDEX IF NOT EXISTS idx_productos_empresa_estado
    ON public.productos (id_empresa, estado);

CREATE INDEX IF NOT EXISTS idx_productos_empresa_categoria_estado
    ON public.productos (id_empresa, id_categoria, estado);

CREATE INDEX IF NOT EXISTS idx_productos_categoria
    ON public.productos (id_categoria);

CREATE INDEX IF NOT EXISTS idx_productos_nombre
    ON public.productos (nombre);

CREATE INDEX IF NOT EXISTS idx_movimientos_producto_fecha
    ON public.movimientos_inventario (id_producto, fecha DESC);

CREATE INDEX IF NOT EXISTS idx_movimientos_empresa_fecha
    ON public.movimientos_inventario (id_empresa, fecha DESC);

CREATE INDEX IF NOT EXISTS idx_auditoria_empresa_fecha
    ON public.auditoria (id_empresa, fecha DESC);

CREATE INDEX IF NOT EXISTS idx_tokens_blacklist_expiracion
    ON public.tokens_blacklist (fecha_expiracion);

-- ==========================================
-- 4. VISTAS Y DATOS INICIALES
-- ==========================================
CREATE OR REPLACE VIEW public.vista_usuarios AS
SELECT
    u.id_usuario,
    u.nombre,
    u.correo,
    u.telefono,
    r.nombre AS rol,
    u.estado,
    u.id_empresa
FROM
    public.usuario u
    JOIN public.roles r ON r.id_rol = u.id_rol;

INSERT INTO public.roles (id_rol, nombre)
VALUES
    (1, 'Propietario'),
    (2, 'Administrador Operativo'),
    (3, 'Empleado')
ON CONFLICT (id_rol) DO NOTHING;

SELECT setval(
    pg_get_serial_sequence('public.roles', 'id_rol'),
    COALESCE((SELECT MAX(id_rol) FROM public.roles), 1)
);