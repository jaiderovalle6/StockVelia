
import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
    IconCamera,
    IconPalette,
    IconLock,
    IconUser,
    IconLink,
} from "@tabler/icons-react";
import Swal from "sweetalert2";
import api from "../../services/api";
import {
    aplicarColorTemaEmpresa,
    obtenerUrlAvatar,
} from "../../utils/temaEmpresa";
import "../../styles/MiPerfil.css";

const cachePerfilPorClave = new Map();
const peticionesPerfilEnCurso = new Map();

const PALETA_COLORES = [
    { nombre: "Morado StockVelia", hex: "#5e059e" },
    { nombre: "Ámbar / Dorado", hex: "#d97706" },
    { nombre: "Esmeralda", hex: "#059669" },
    { nombre: "Azul Corporativo", hex: "#2563eb" },
    { nombre: "Carmesí", hex: "#dc2626" },
    { nombre: "Índigo Profundo", hex: "#4338ca" },
];

const FORMATOS_PERMITIDOS = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
];

const TAMANO_MAX_BYTES = 5 * 1024 * 1024;
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{6,}$/;

function obtenerUsuarioGuardado() {
    try {
        return JSON.parse(localStorage.getItem("usuario")) || {};
    } catch {
        return {};
    }
}

function MiPerfil({ onUsuarioActualizado }) {
    const usuarioBase = useMemo(() => obtenerUsuarioGuardado(), []);

    const clavePerfil =
        usuarioBase?.id_usuario || usuarioBase?.id_empresa
            ? `${usuarioBase?.id_usuario || "u"}_${usuarioBase?.id_empresa || "e"}`
            : null;

    const cacheInicial = clavePerfil
        ? cachePerfilPorClave.get(clavePerfil)
        : null;

    const [perfil, setPerfil] = useState(cacheInicial || null);
    const [nombre, setNombre] = useState(cacheInicial?.nombre || "");
    const [telefono, setTelefono] = useState(cacheInicial?.telefono || "");

    const [passwordActual, setPasswordActual] = useState("");
    const [nuevaPassword, setNuevaPassword] = useState("");
    const [confirmarPassword, setConfirmarPassword] = useState("");

    const [modoFoto, setModoFoto] = useState("local");
    const [fotoUrl, setFotoUrl] = useState("");
    const [archivoFoto, setArchivoFoto] = useState(null);
    const [previewFoto, setPreviewFoto] = useState(null);
    const [errorPreviewFoto, setErrorPreviewFoto] = useState(false);

    const [colorTema, setColorTema] = useState(
        cacheInicial?.color_tema || "#5e059e"
    );

    const [guardandoPerfil, setGuardandoPerfil] = useState(false);
    const [guardandoFoto, setGuardandoFoto] = useState(false);
    const [guardandoColor, setGuardandoColor] = useState(false);

    const sincronizarEstadoPerfil = useCallback((data) => {
        const colorActual = data.color_tema || "#5e059e";
        const fotoActual = data.foto_perfil || "";

        setPerfil(data);
        setNombre(data.nombre || "");
        setTelefono(data.telefono || "");
        setFotoUrl(/^https?:\/\//i.test(fotoActual) ? fotoActual : "");
        setModoFoto(/^https?:\/\//i.test(fotoActual) ? "url" : "local");
        setColorTema(colorActual);

        aplicarColorTemaEmpresa(colorActual);

        const actual = obtenerUsuarioGuardado();

        const clave =
            data?.id_usuario ||
            data?.id_empresa ||
            actual?.id_usuario ||
            actual?.id_empresa
                ? `${data?.id_usuario || actual?.id_usuario || "u"}_${
                      data?.id_empresa || actual?.id_empresa || "e"
                  }`
                : null;

        if (clave) {
            cachePerfilPorClave.set(clave, data);
        }
    }, []);

    const cargarPerfil = useCallback(
        async (silencioso = false, forzarRed = false) => {
            const actual = obtenerUsuarioGuardado();

            const clave =
                actual?.id_usuario || actual?.id_empresa
                    ? `${actual?.id_usuario || "u"}_${
                          actual?.id_empresa || "e"
                      }`
                    : "default";

            const entradaCache = cachePerfilPorClave.get(clave);

            if (entradaCache && !forzarRed) {
                sincronizarEstadoPerfil(entradaCache);
                return;
            }

            try {
                let promesa = peticionesPerfilEnCurso.get(clave);

                if (!promesa || forzarRed) {
                    promesa = api
                        .get("/usuarios/perfil")
                        .then((res) => res.data)
                        .finally(() => {
                            peticionesPerfilEnCurso.delete(clave);
                        });

                    peticionesPerfilEnCurso.set(clave, promesa);
                }

                const data = await promesa;
                sincronizarEstadoPerfil(data);
            } catch (error) {
                if (!silencioso) {
                    Swal.fire({
                        icon: "error",
                        iconColor: "#5e059e",
                        title: "Error",
                        text:
                            error.response?.data?.error ||
                            "No se pudo cargar tu perfil.",
                        confirmButtonColor: "#5e059e",
                    });
                }
            }
        },
        [sincronizarEstadoPerfil]
    );

    useEffect(() => {
        let activo = true;

        const ejecutar = async () => {
            if (!activo) return;
            await cargarPerfil(false, false);
        };

        ejecutar();

        return () => {
            activo = false;
        };
    }, [cargarPerfil]);

    useEffect(() => {
        return () => {
            if (previewFoto) {
                URL.revokeObjectURL(previewFoto);
            }
        };
    }, [previewFoto]);

    const manejarErrorPeticion = (error, mensajeDefecto) => {
        const status = error.response?.status;
        const mensaje = error.response?.data?.error || mensajeDefecto;

        Swal.fire({
            icon: "error",
            iconColor: "#5e059e",
            title: status === 403 ? "Acceso restringido" : "Error",
            text: mensaje,
            confirmButtonColor: "#5e059e",
        });
    };

    const limpiarSeleccionFoto = () => {
        if (previewFoto) {
            URL.revokeObjectURL(previewFoto);
        }

        setArchivoFoto(null);
        setPreviewFoto(null);
        setErrorPreviewFoto(false);
    };

    const handleCambiarModoFoto = (nuevoModo) => {
        setErrorPreviewFoto(false);
        setModoFoto(nuevoModo);

        if (nuevoModo === "url") {
            if (previewFoto) {
                URL.revokeObjectURL(previewFoto);
            }

            setArchivoFoto(null);
            setPreviewFoto(null);
        } else {
            setFotoUrl("");
        }
    };

    const handleSeleccionFoto = (e) => {
        const archivo = e.target.files?.[0];

        if (!archivo) return;

        if (!FORMATOS_PERMITIDOS.includes(archivo.type)) {
            Swal.fire({
                icon: "warning",
                iconColor: "#5e059e",
                title: "Formato no permitido",
                text: "Solo se permiten imágenes JPG, PNG o WEBP.",
                confirmButtonColor: "#5e059e",
            });

            e.target.value = "";
            return;
        }

        if (archivo.size > TAMANO_MAX_BYTES) {
            Swal.fire({
                icon: "warning",
                iconColor: "#5e059e",
                title: "Archivo muy pesado",
                text: "La fotografía de perfil no puede superar los 5 MB.",
                confirmButtonColor: "#5e059e",
            });

            e.target.value = "";
            return;
        }

        setErrorPreviewFoto(false);

        if (previewFoto) {
            URL.revokeObjectURL(previewFoto);
        }

        setArchivoFoto(archivo);
        setPreviewFoto(URL.createObjectURL(archivo));
    };

    const handleSubirFoto = async (e) => {
        e.preventDefault();

        const urlLimpia = fotoUrl.trim();

        if (modoFoto === "local" && !archivoFoto) {
            Swal.fire({
                icon: "warning",
                iconColor: "#5e059e",
                title: "Sin archivo",
                text: "Selecciona una imagen desde tu equipo para guardar.",
                confirmButtonColor: "#5e059e",
            });

            return;
        }

        if (
            modoFoto === "url" &&
            (!urlLimpia || !/^https?:\/\//i.test(urlLimpia))
        ) {
            Swal.fire({
                icon: "warning",
                iconColor: "#5e059e",
                title: "URL inválida",
                text: "Ingresa una URL válida que comience con http:// o https://.",
                confirmButtonColor: "#5e059e",
            });

            return;
        }

        setGuardandoFoto(true);

        try {
            let response;

            if (modoFoto === "local" && archivoFoto) {
                const formData = new FormData();
                formData.append("foto_perfil", archivoFoto);

                response = await api.post(
                    "/usuarios/perfil/foto",
                    formData,
                    {
                        headers: {
                            "Content-Type": "multipart/form-data",
                        },
                    }
                );
            } else {
                response = await api.post("/usuarios/perfil/foto", {
                    foto_perfil: urlLimpia,
                });
            }

            const { data } = response;

            const usuarioGuardado = obtenerUsuarioGuardado();

            const usuarioActualizado = {
                ...usuarioGuardado,
                foto_perfil: data.foto_perfil,
            };

            localStorage.setItem(
                "usuario",
                JSON.stringify(usuarioActualizado)
            );

            onUsuarioActualizado?.(usuarioActualizado);

            setPerfil((prev) => {
                const actualizado = prev
                    ? { ...prev, foto_perfil: data.foto_perfil }
                    : prev;

                if (actualizado && clavePerfil) {
                    cachePerfilPorClave.set(clavePerfil, actualizado);
                }

                return actualizado;
            });

            limpiarSeleccionFoto();

            Swal.fire({
                icon: "success",
                iconColor: colorTema || "#5e059e",
                title: "¡Foto actualizada!",
                text: data.mensaje,
                timer: 1500,
                showConfirmButton: false,
            });
        } catch (error) {
            manejarErrorPeticion(
                error,
                "No se pudo actualizar la foto de perfil."
            );
        } finally {
            setGuardandoFoto(false);
        }
    };

    const handleGuardarDatos = async (e) => {
        e.preventDefault();

        if (!nombre.trim()) {
            Swal.fire({
                icon: "warning",
                iconColor: "#5e059e",
                title: "Nombre requerido",
                text: "El nombre completo no puede estar vacío.",
                confirmButtonColor: "#5e059e",
            });

            return;
        }

        const intentaCambiarPassword = Boolean(
            passwordActual || nuevaPassword || confirmarPassword
        );

        if (intentaCambiarPassword) {
            if (!passwordActual || !nuevaPassword || !confirmarPassword) {
                Swal.fire({
                    icon: "warning",
                    iconColor: "#5e059e",
                    title: "Campos incompletos",
                    text:
                        "Completa tu contraseña actual, la nueva contraseña y su confirmación.",
                    confirmButtonColor: "#5e059e",
                });

                return;
            }

            if (!PASSWORD_REGEX.test(nuevaPassword)) {
                Swal.fire({
                    icon: "warning",
                    iconColor: "#5e059e",
                    title: "Contraseña insegura",
                    text:
                        "La nueva contraseña debe tener al menos 6 caracteres, una mayúscula, una minúscula y un número.",
                    confirmButtonColor: "#5e059e",
                });

                return;
            }

            if (nuevaPassword !== confirmarPassword) {
                Swal.fire({
                    icon: "error",
                    iconColor: "#5e059e",
                    title: "Contraseñas distintas",
                    text:
                        "La nueva contraseña y su confirmación no coinciden.",
                    confirmButtonColor: "#5e059e",
                });

                return;
            }
        }

        setGuardandoPerfil(true);

        try {
            const payload = {
                nombre: nombre.trim(),
                telefono: telefono.trim(),
            };

            if (intentaCambiarPassword) {
                payload.passwordActual = passwordActual;
                payload.nuevaPassword = nuevaPassword;
            }

            const { data } = await api.put("/usuarios/perfil", payload);

            const usuarioGuardado = obtenerUsuarioGuardado();

            const usuarioActualizado = {
                ...usuarioGuardado,
                nombre: data.usuario.nombre,
                telefono: data.usuario.telefono,
            };

            localStorage.setItem(
                "usuario",
                JSON.stringify(usuarioActualizado)
            );

            onUsuarioActualizado?.(usuarioActualizado);

            setPasswordActual("");
            setNuevaPassword("");
            setConfirmarPassword("");

            await cargarPerfil(true, true);

            Swal.fire({
                icon: "success",
                iconColor: colorTema || "#5e059e",
                title: "¡Perfil guardado!",
                text: data.mensaje,
                timer: 1500,
                showConfirmButton: false,
            });
        } catch (error) {
            manejarErrorPeticion(
                error,
                "No se pudieron guardar los cambios."
            );
        } finally {
            setGuardandoPerfil(false);
        }
    };

    const handleGuardarColor = async (e) => {
        e.preventDefault();
        setGuardandoColor(true);

        try {
            const { data } = await api.put("/usuarios/empresa/color", {
                color_tema: colorTema,
            });

            const nuevoColor = data.empresa.color_tema;
            const usuarioGuardado = obtenerUsuarioGuardado();

            const empresasActualizadas = (
                usuarioGuardado.empresasDisponibles || []
            ).map((emp) =>
                Number(emp.id_empresa) === Number(data.empresa.id_empresa)
                    ? { ...emp, color_tema: nuevoColor }
                    : emp
            );

            const usuarioActualizado = {
                ...usuarioGuardado,
                color_tema: nuevoColor,
                empresasDisponibles: empresasActualizadas,
            };

            localStorage.setItem(
                "usuario",
                JSON.stringify(usuarioActualizado)
            );

            setPerfil((prev) => {
                const actualizado = prev
                    ? { ...prev, color_tema: nuevoColor }
                    : prev;

                if (actualizado && clavePerfil) {
                    cachePerfilPorClave.set(clavePerfil, actualizado);
                }

                return actualizado;
            });

            aplicarColorTemaEmpresa(nuevoColor);
            onUsuarioActualizado?.(usuarioActualizado);

            Swal.fire({
                icon: "success",
                iconColor: nuevoColor,
                title: "¡Color actualizado!",
                text: data.mensaje,
                timer: 1500,
                showConfirmButton: false,
            });
        } catch (error) {
            manejarErrorPeticion(
                error,
                "No se pudo actualizar el color de la empresa."
            );
        } finally {
            setGuardandoColor(false);
        }
    };

    if (!perfil) {
        return (
            <div className="mi-perfil-container">
                Cargando perfil...
            </div>
        );
    }

    const avatarMostrado = errorPreviewFoto
        ? null
        : previewFoto ||
          (modoFoto === "url" && fotoUrl.trim()
              ? obtenerUrlAvatar(fotoUrl.trim())
              : obtenerUrlAvatar(perfil.foto_perfil));

    return (
        <div className="mi-perfil-container">
            <h2>Mi Perfil Personal</h2>

            <div className="perfil-card">
                <div className="perfil-avatar-bloque">
                    {avatarMostrado ? (
                        <img
                            src={avatarMostrado}
                            alt="Foto de perfil"
                            className="perfil-foto-img"
                            onError={() => setErrorPreviewFoto(true)}
                        />
                    ) : (
                        <div className="perfil-foto-placeholder">
                            {perfil.nombre?.charAt(0).toUpperCase() || (
                                <IconUser size={36} />
                            )}
                        </div>
                    )}

                    <form
                        onSubmit={handleSubirFoto}
                        className="perfil-foto-controles"
                    >
                        <div className="perfil-foto-botones">
                            <label
                                className={`btn-secundario ${
                                    modoFoto === "local"
                                        ? "btn-modo-foto--activo"
                                        : ""
                                }`}
                                onClick={() =>
                                    handleCambiarModoFoto("local")
                                }
                            >
                                <IconCamera size={18} />
                                <span>
                                    {archivoFoto
                                        ? archivoFoto.name
                                        : "Elegir foto"}
                                </span>

                                <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={handleSeleccionFoto}
                                    hidden
                                />
                            </label>

                            <button
                                type="button"
                                className={`btn-modo-foto ${
                                    modoFoto === "url"
                                        ? "btn-modo-foto--activo"
                                        : ""
                                }`}
                                onClick={() =>
                                    handleCambiarModoFoto("url")
                                }
                            >
                                <IconLink size={16} />
                                <span>URL</span>
                            </button>

                            <button
                                type="submit"
                                className="btn-guardar"
                                disabled={
                                    guardandoFoto ||
                                    (modoFoto === "local"
                                        ? !archivoFoto
                                        : !fotoUrl.trim())
                                }
                            >
                                {guardandoFoto
                                    ? "Guardando..."
                                    : "Guardar foto"}
                            </button>
                        </div>

                        {modoFoto === "url" && (
                            <input
                                type="text"
                                className="perfil-foto-url-input"
                                placeholder="https://ejemplo.com/avatar.jpg"
                                value={fotoUrl}
                                onChange={(e) => {
                                    setErrorPreviewFoto(false);
                                    setFotoUrl(e.target.value);
                                }}
                            />
                        )}
                    </form>
                </div>

                <div className="perfil-solo-lectura">
                    <p>
                        <strong>Correo electrónico:</strong>{" "}
                        {perfil.correo}
                    </p>

                    <p>
                        <strong>Rol asignado:</strong>{" "}
                        {perfil.nombre_rol} (Solo lectura)
                    </p>

                    <p>
                        <strong>Empresa activa:</strong>{" "}
                        {perfil.nombre_empresa} (Solo lectura)
                    </p>
                </div>
            </div>

            <form
                onSubmit={handleGuardarDatos}
                className="perfil-card"
            >
                <h3>
                    <IconUser size={18} /> Datos personales y seguridad
                </h3>

                <div className="perfil-grid-campos">
                    <div className="form-group">
                        <label>Nombre completo</label>
                        <input
                            type="text"
                            value={nombre}
                            onChange={(e) => setNombre(e.target.value)}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label>Teléfono</label>
                        <input
                            type="text"
                            placeholder="Ej: +57 300 123 4567"
                            value={telefono}
                            onChange={(e) =>
                                setTelefono(e.target.value)
                            }
                        />
                    </div>
                </div>

                <div className="perfil-grid-campos">
                    <div className="form-group">
                        <label>
                            <IconLock size={15} /> Contraseña actual
                            (solo si deseas cambiarla)
                        </label>

                        <input
                            type="password"
                            value={passwordActual}
                            onChange={(e) =>
                                setPasswordActual(e.target.value)
                            }
                        />
                    </div>

                    <div className="form-group">
                        <label>Nueva contraseña</label>
                        <input
                            type="password"
                            placeholder="Mín. 6 caracteres, mayúscula, minúscula y número"
                            value={nuevaPassword}
                            onChange={(e) =>
                                setNuevaPassword(e.target.value)
                            }
                        />
                    </div>

                    <div className="form-group">
                        <label>Confirmar nueva contraseña</label>
                        <input
                            type="password"
                            value={confirmarPassword}
                            onChange={(e) =>
                                setConfirmarPassword(e.target.value)
                            }
                        />
                    </div>
                </div>

                <button
                    type="submit"
                    className="btn-guardar"
                    disabled={guardandoPerfil}
                >
                    {guardandoPerfil
                        ? "Guardando..."
                        : "Guardar cambios"}
                </button>
            </form>

            {perfil.id_rol === 1 && (
                <form
                    onSubmit={handleGuardarColor}
                    className="perfil-card"
                >
                    <h3>
                        <IconPalette size={18} /> Color de tema de{" "}
                        {perfil.nombre_empresa}
                    </h3>

                    <div className="paleta-colores">
                        {PALETA_COLORES.map((item) => (
                            <button
                                key={item.hex}
                                type="button"
                                className={`muestra-color ${
                                    colorTema.toLowerCase() ===
                                    item.hex.toLowerCase()
                                        ? "activo"
                                        : ""
                                }`}
                                style={{
                                    backgroundColor: item.hex,
                                }}
                                onClick={() =>
                                    setColorTema(item.hex)
                                }
                                title={item.nombre}
                            />
                        ))}

                        <input
                            type="color"
                            value={colorTema}
                            onChange={(e) =>
                                setColorTema(e.target.value)
                            }
                            aria-label="Color personalizado"
                        />

                        <span className="codigo-color-preview">
                            {colorTema.toUpperCase()}
                        </span>
                    </div>

                    <button
                        type="submit"
                        className="btn-guardar"
                        disabled={guardandoColor}
                    >
                        {guardandoColor
                            ? "Aplicando..."
                            : "Aplicar color de empresa"}
                    </button>
                </form>
            )}
        </div>
    );
}

export default MiPerfil;