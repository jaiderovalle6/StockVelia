
import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  obtenerReporteInventario,
  obtenerReporteMovimientos,
} from "../../services/reporteService";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";
import Swal from "sweetalert2";
import "../../styles/Reportes.css";

const cacheReportes = new Map();
const peticionesReportesEnCurso = new Map();

function obtenerUsuarioGuardado() {
  try {
    return JSON.parse(localStorage.getItem("usuario")) || {};
  } catch {
    return {};
  }
}

function Reportes() {
  const usuario = useMemo(() => obtenerUsuarioGuardado(), []);
  const idEmpresa = usuario?.id_empresa;

  const [tipoReporte, setTipoReporte] = useState("inventario");

  const claveCache = idEmpresa ? `${idEmpresa}_${tipoReporte}` : null;
  const cacheActual = claveCache ? cacheReportes.get(claveCache) : null;

  const [datos, setDatos] = useState(cacheActual?.datos || []);
  const [movimientosBase, setMovimientosBase] = useState(
    cacheActual?.movimientosBase || []
  );
  const [cargando, setCargando] = useState(!cacheActual);

  const [fechaInicio, setFechaInicio] = useState("");
  const [fechaFin, setFechaFin] = useState("");
  const [productoSeleccionado, setProductoSeleccionado] = useState("");
  const [usuarioSeleccionado, setUsuarioSeleccionado] = useState("");

  const cargarReporte = useCallback(
    async (silencioso = false, forzarRed = false) => {
      if (!idEmpresa) {
        setCargando(false);
        return;
      }

      const clave = `${idEmpresa}_${tipoReporte}`;
      const entradaCache = cacheReportes.get(clave);

      if (entradaCache && !forzarRed) {
        setDatos(entradaCache.datos);
        if (tipoReporte === "movimientos") {
          setMovimientosBase(entradaCache.movimientosBase || []);
        }
        setCargando(false);
        return;
      }

      if (!silencioso && !entradaCache) {
        setCargando(true);
      }

      try {
        let promesa = peticionesReportesEnCurso.get(clave);

        if (!promesa || forzarRed) {
          promesa = (async () => {
            if (tipoReporte === "inventario") {
              const res = await obtenerReporteInventario(idEmpresa);
              const lista = Array.isArray(res) ? res : [];
              return { datos: lista, movimientosBase: [] };
            } else {
              const res = await obtenerReporteMovimientos(idEmpresa);
              const lista = Array.isArray(res) ? res : [];
              return { datos: lista, movimientosBase: lista };
            }
          })().finally(() => {
            if (peticionesReportesEnCurso.get(clave) === promesa) {
              peticionesReportesEnCurso.delete(clave);
            }
          });

          peticionesReportesEnCurso.set(clave, promesa);
        }

        const resultado = await promesa;
        cacheReportes.set(clave, resultado);
        setDatos(resultado.datos);

        if (tipoReporte === "movimientos") {
          setMovimientosBase(resultado.movimientosBase);
        }
      } catch (error) {
        if (!silencioso) {
          console.error("Error al cargar reporte:", error);
          if (!entradaCache) {
            setDatos([]);
            if (tipoReporte === "movimientos") {
              setMovimientosBase([]);
            }
          }
        }
      } finally {
        if (!silencioso) {
          setCargando(false);
        }
      }
    },
    [idEmpresa, tipoReporte]
  );

  useEffect(() => {
    let activo = true;

    const ejecutar = async () => {
      if (!activo) return;
      await cargarReporte(false, false);
    };

    ejecutar();

    return () => {
      activo = false;
    };
  }, [cargarReporte]);

  const datosFiltrados = useMemo(() => {
    if (tipoReporte === "inventario") {
      return datos;
    }

    const inicioTs = fechaInicio
      ? new Date(`${fechaInicio}T00:00:00`).getTime()
      : null;

    const finTs = fechaFin
      ? new Date(`${fechaFin}T23:59:59.999`).getTime()
      : null;

    return datos.filter((item) => {
      if (inicioTs || finTs) {
        if (!item.fecha || Number.isNaN(new Date(item.fecha).getTime())) {
          return false;
        }

        const itemTs = new Date(item.fecha).getTime();

        if (inicioTs && itemTs < inicioTs) return false;
        if (finTs && itemTs > finTs) return false;
      }

      if (productoSeleccionado) {
        const nombreProd = String(item.producto_nombre || "").toLowerCase();
        if (nombreProd !== productoSeleccionado.toLowerCase()) {
          return false;
        }
      }

      if (usuarioSeleccionado) {
        const nombreUsr = String(item.usuario_nombre || "").toLowerCase();
        if (nombreUsr !== usuarioSeleccionado.toLowerCase()) {
          return false;
        }
      }

      return true;
    });
  }, [
    tipoReporte,
    datos,
    fechaInicio,
    fechaFin,
    productoSeleccionado,
    usuarioSeleccionado,
  ]);

  const resumenInventario = useMemo(() => {
    if (tipoReporte !== "inventario") {
      return { volumenTotal: 0, valorTotal: 0, porCategoria: [] };
    }

    let volumenTotal = 0;
    let valorTotal = 0;
    const mapaCategorias = new Map();

    datosFiltrados.forEach((item) => {
      const stock = Number(item.stock || 0);
      const precio = Number(item.precio || 0);
      const subtotal = stock * precio;
      const cat = item.categoria_nombre || "Sin categoría";

      volumenTotal += stock;
      valorTotal += subtotal;

      const actual = mapaCategorias.get(cat) || {
        categoria: cat,
        unidades: 0,
        valor: 0,
      };

      actual.unidades += stock;
      actual.valor += subtotal;
      mapaCategorias.set(cat, actual);
    });

    return {
      volumenTotal,
      valorTotal,
      porCategoria: Array.from(mapaCategorias.values()),
    };
  }, [tipoReporte, datosFiltrados]);

  const productosUnicos = useMemo(() => {
    const setNombres = new Set();

    movimientosBase.forEach((m) => {
      if (m.producto_nombre) setNombres.add(m.producto_nombre);
    });

    return Array.from(setNombres);
  }, [movimientosBase]);

  const usuariosUnicos = useMemo(() => {
    const setUsuarios = new Set();

    movimientosBase.forEach((m) => {
      if (m.usuario_nombre) setUsuarios.add(m.usuario_nombre);
    });

    return Array.from(setUsuarios);
  }, [movimientosBase]);

  // =====================================================
  // EXPORTAR PDF
  // =====================================================

  const descargarPDF = () => {
    if (datosFiltrados.length === 0) {
      Swal.fire({
        icon: "info",
        iconColor: "#5e059e",
        title: "Sin datos",
        text: "No hay datos para exportar con los filtros actuales.",
        confirmButtonColor: "#5e059e",
      });
      return;
    }

    const doc = new jsPDF();

    doc.setFontSize(16);
    doc.setTextColor(40, 40, 40);
    doc.text(
      `Reporte de ${
        tipoReporte === "inventario"
          ? "Inventario Actual"
          : "Historial de Movimientos y Actividad"
      }`,
      14,
      20
    );

    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text(
      `Empresa: ${usuario?.nombre_empresa || "StockVelia"} | Fecha: ${new Date().toLocaleDateString()}`,
      14,
      28
    );

    let columns = [];
    let body = [];

    if (tipoReporte === "inventario") {
      columns = [
        "Código",
        "Producto",
        "Categoría",
        "Stock",
        "Precio",
        "Valoración",
      ];

      body = datosFiltrados.map((item) => [
        item.codigo,
        item.nombre,
        item.categoria_nombre || "Sin categoría",
        item.stock,
        `$${Number(item.precio || 0).toLocaleString()}`,
        `$${(
          Number(item.stock || 0) * Number(item.precio || 0)
        ).toLocaleString()}`,
      ]);
    } else {
      columns = [
        "Fecha",
        "Acción",
        "Elemento",
        "Cantidad",
        "Resumen",
        "Usuario",
      ];

      body = datosFiltrados.map((item) => [
        item.fecha && !Number.isNaN(new Date(item.fecha).getTime())
          ? new Date(item.fecha).toLocaleDateString()
          : "Sin fecha",
        item.tipo,
        item.producto_nombre,
        item.cantidad ?? "—",
        item.motivo || "-",
        item.usuario_nombre,
      ]);
    }

    autoTable(doc, {
      startY: 35,
      head: [columns],
      body,
      theme: "grid",
      headStyles: { fillColor: [110, 31, 143] },
      styles: { fontSize: 9, cellPadding: 4 },
    });

    doc.save(
      `reporte_${tipoReporte}_${new Date().toISOString().slice(0, 10)}.pdf`
    );
  };

  // =====================================================
  // EXPORTAR EXCEL PROFESIONAL (.XLSX)
  // =====================================================

  const descargarExcel = async () => {
    if (datosFiltrados.length === 0) {
      Swal.fire({
        icon: "info",
        iconColor: "#5e059e",
        title: "Sin datos",
        text: "No hay datos para exportar con los filtros actuales.",
        confirmButtonColor: "#5e059e",
      });
      return;
    }

    try {
      const workbook = new ExcelJS.Workbook();

      workbook.creator = "StockVelia";
      workbook.subject = "Reporte de inventario";
      workbook.title = "Reporte StockVelia";
      workbook.created = new Date();

      const colores = {
        morado: "5E059E",
        moradoOscuro: "3B0764",
        moradoClaro: "F3E8FF",
        grisClaro: "F8F7FA",
        grisTexto: "4B5563",
        blanco: "FFFFFF",
        verde: "DCFCE7",
        verdeTexto: "15803D",
        rojo: "FEE2E2",
        rojoTexto: "B91C1C",
        borde: "E5E7EB",
      };

      const esInventario = tipoReporte === "inventario";
      const nombreEmpresa = usuario?.nombre_empresa || "StockVelia";
      const fechaActual = new Date();

      const formatoFecha = (fecha) => {
        if (!fecha || Number.isNaN(new Date(fecha).getTime())) {
          return "Sin fecha";
        }

        return new Date(fecha).toLocaleDateString("es-CO");
      };

      const numero = (valor) => {
        const resultado = Number(valor);
        return Number.isFinite(resultado) ? resultado : 0;
      };

      // =================================================
      // HOJA DE RESUMEN
      // =================================================

      const resumen = workbook.addWorksheet("Resumen");

      resumen.columns = [
        { width: 24 },
        { width: 20 },
        { width: 24 },
        { width: 20 },
        { width: 24 },
        { width: 20 },
      ];

      resumen.mergeCells("A1:F1");
      resumen.getCell("A1").value = "STOCKVELIA";
      resumen.getCell("A1").font = {
        name: "Arial",
        size: 24,
        bold: true,
        color: { argb: colores.blanco },
      };
      resumen.getCell("A1").fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: colores.moradoOscuro },
      };
      resumen.getCell("A1").alignment = {
        horizontal: "center",
        vertical: "middle",
      };
      resumen.getRow(1).height = 48;

      resumen.mergeCells("A2:F2");
      resumen.getCell("A2").value = esInventario
        ? "REPORTE GENERAL DE INVENTARIO"
        : "REPORTE HISTÓRICO DE MOVIMIENTOS";

      resumen.getCell("A2").font = {
        name: "Arial",
        size: 14,
        bold: true,
        color: { argb: colores.morado },
      };
      resumen.getCell("A2").alignment = {
        horizontal: "center",
        vertical: "middle",
      };
      resumen.getRow(2).height = 30;

      resumen.mergeCells("A3:F3");
      resumen.getCell("A3").value =
        `Empresa: ${nombreEmpresa} | Generado: ${fechaActual.toLocaleString("es-CO")}`;

      resumen.getCell("A3").font = {
        name: "Arial",
        size: 10,
        color: { argb: colores.grisTexto },
        italic: true,
      };
      resumen.getCell("A3").alignment = {
        horizontal: "center",
      };

      const crearIndicador = (rangoTitulo, rangoValor, titulo, valor) => {
        resumen.mergeCells(rangoTitulo);
        resumen.mergeCells(rangoValor);

        const celdaTitulo = rangoTitulo.split(":")[0];
        const celdaValor = rangoValor.split(":")[0];

        const tituloCell = resumen.getCell(celdaTitulo);
        const valorCell = resumen.getCell(celdaValor);

        tituloCell.value = titulo;
        tituloCell.font = {
          name: "Arial",
          size: 10,
          bold: true,
          color: { argb: colores.blanco },
        };
        tituloCell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: colores.morado },
        };
        tituloCell.alignment = {
          horizontal: "center",
          vertical: "middle",
        };

        valorCell.value = valor;
        valorCell.font = {
          name: "Arial",
          size: 18,
          bold: true,
          color: { argb: colores.moradoOscuro },
        };
        valorCell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: colores.moradoClaro },
        };
        valorCell.alignment = {
          horizontal: "center",
          vertical: "middle",
        };

        [celdaTitulo, celdaValor].forEach((celda) => {
          resumen.getCell(celda).border = {
            top: { style: "thin", color: { argb: colores.blanco } },
            bottom: { style: "thin", color: { argb: colores.blanco } },
            left: { style: "thin", color: { argb: colores.blanco } },
            right: { style: "thin", color: { argb: colores.blanco } },
          };
        });
      };

      if (esInventario) {
        const totalProductos = datosFiltrados.length;

        const totalUnidades = datosFiltrados.reduce(
          (total, item) => total + numero(item.stock),
          0
        );

        const valorTotal = datosFiltrados.reduce(
          (total, item) =>
            total + numero(item.stock) * numero(item.precio),
          0
        );

        const categorias = new Set(
          datosFiltrados.map(
            (item) => item.categoria_nombre || "Sin categoría"
          )
        );

        crearIndicador(
          "A5:B5",
          "A6:B6",
          "PRODUCTOS REGISTRADOS",
          totalProductos
        );

        crearIndicador(
          "C5:D5",
          "C6:D6",
          "UNIDADES EN INVENTARIO",
          totalUnidades
        );

        crearIndicador(
          "E5:F5",
          "E6:F6",
          "CATEGORÍAS",
          categorias.size
        );

        resumen.mergeCells("A8:F8");
        resumen.getCell("A8").value =
          "VALORACIÓN ECONÓMICA DEL INVENTARIO";
        resumen.getCell("A8").font = {
          bold: true,
          color: { argb: colores.blanco },
          size: 11,
        };
        resumen.getCell("A8").fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: colores.morado },
        };
        resumen.getCell("A8").alignment = {
          horizontal: "center",
        };

        resumen.mergeCells("A9:F9");
        resumen.getCell("A9").value = valorTotal;
        resumen.getCell("A9").numFmt = '"$"#,##0';
        resumen.getCell("A9").font = {
          bold: true,
          size: 20,
          color: { argb: colores.moradoOscuro },
        };
        resumen.getCell("A9").fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: colores.moradoClaro },
        };
        resumen.getCell("A9").alignment = {
          horizontal: "center",
        };
        resumen.getRow(9).height = 35;
      } else {
        const totalRegistros = datosFiltrados.length;

        const entradas = datosFiltrados.filter((item) =>
          String(item.tipo || "").toLowerCase().includes("entrada")
        );

        const salidas = datosFiltrados.filter((item) =>
          String(item.tipo || "").toLowerCase().includes("salida")
        );

        const unidadesEntradas = entradas.reduce(
          (total, item) => total + Math.abs(numero(item.cantidad)),
          0
        );

        const unidadesSalidas = salidas.reduce(
          (total, item) => total + Math.abs(numero(item.cantidad)),
          0
        );

        crearIndicador(
          "A5:B5",
          "A6:B6",
          "TOTAL DE REGISTROS",
          totalRegistros
        );

        crearIndicador(
          "C5:D5",
          "C6:D6",
          "ENTRADAS",
          entradas.length
        );

        crearIndicador(
          "E5:F5",
          "E6:F6",
          "SALIDAS",
          salidas.length
        );

        resumen.mergeCells("A8:C8");
        resumen.getCell("A8").value = "UNIDADES INGRESADAS";
        resumen.getCell("A8").font = {
          bold: true,
          color: { argb: colores.blanco },
        };
        resumen.getCell("A8").fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: colores.morado },
        };
        resumen.getCell("A8").alignment = {
          horizontal: "center",
        };

        resumen.mergeCells("D8:F8");
        resumen.getCell("D8").value = "UNIDADES RETIRADAS";
        resumen.getCell("D8").font = {
          bold: true,
          color: { argb: colores.blanco },
        };
        resumen.getCell("D8").fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: colores.morado },
        };
        resumen.getCell("D8").alignment = {
          horizontal: "center",
        };

        resumen.mergeCells("A9:C9");
        resumen.mergeCells("D9:F9");

        resumen.getCell("A9").value = unidadesEntradas;
        resumen.getCell("D9").value = unidadesSalidas;

        ["A9", "D9"].forEach((celda) => {
          resumen.getCell(celda).font = {
            size: 20,
            bold: true,
            color: { argb: colores.moradoOscuro },
          };
          resumen.getCell(celda).fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: colores.moradoClaro },
          };
          resumen.getCell(celda).alignment = {
            horizontal: "center",
          };
        });

        resumen.getRow(9).height = 35;
      }

      resumen.mergeCells("A12:F12");
      resumen.getCell("A12").value =
        "Reporte generado automáticamente por StockVelia.";

      resumen.getCell("A12").font = {
        italic: true,
        size: 9,
        color: { argb: colores.grisTexto },
      };
      resumen.getCell("A12").alignment = {
        horizontal: "center",
      };

      resumen.views = [{ showGridLines: false }];

      // =================================================
      // HOJA DE DETALLE
      // =================================================

      const detalle = workbook.addWorksheet(
        esInventario ? "Inventario" : "Movimientos"
      );

      const encabezados = esInventario
        ? [
            "Código",
            "Producto",
            "Categoría",
            "Stock",
            "Precio unitario",
            "Valor total",
          ]
        : [
            "Fecha",
            "Acción",
            "Elemento",
            "Cantidad",
            "Resumen",
            "Usuario",
          ];

      const filas = datosFiltrados.map((item) =>
        esInventario
          ? [
              item.codigo || "",
              item.nombre || "",
              item.categoria_nombre || "Sin categoría",
              numero(item.stock),
              numero(item.precio),
              numero(item.stock) * numero(item.precio),
            ]
          : [
              formatoFecha(item.fecha),
              item.tipo || "",
              item.producto_nombre || "",
              item.cantidad == null ? "—" : numero(item.cantidad),
              item.motivo || "-",
              item.usuario_nombre || "",
            ]
      );

      detalle.mergeCells("A1:F1");
      detalle.getCell("A1").value = esInventario
        ? "DETALLE DEL INVENTARIO"
        : "HISTORIAL DE MOVIMIENTOS";

      detalle.getCell("A1").font = {
        bold: true,
        size: 18,
        color: { argb: colores.blanco },
      };
      detalle.getCell("A1").fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: colores.moradoOscuro },
      };
      detalle.getCell("A1").alignment = {
        horizontal: "center",
        vertical: "middle",
      };
      detalle.getRow(1).height = 38;

      detalle.mergeCells("A2:F2");
      detalle.getCell("A2").value =
        `Empresa: ${nombreEmpresa} | Registros: ${filas.length} | Fecha: ${fechaActual.toLocaleDateString("es-CO")}`;

      detalle.getCell("A2").font = {
        italic: true,
        size: 10,
        color: { argb: colores.grisTexto },
      };

      const filaEncabezados = 4;
      const headerRow = detalle.getRow(filaEncabezados);

      encabezados.forEach((texto, index) => {
        headerRow.getCell(index + 1).value = texto;
      });

      headerRow.height = 30;

      headerRow.eachCell((cell) => {
        cell.font = {
          bold: true,
          color: { argb: colores.blanco },
          size: 10,
        };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: colores.morado },
        };
        cell.alignment = {
          horizontal: "center",
          vertical: "middle",
          wrapText: true,
        };
        cell.border = {
          bottom: {
            style: "medium",
            color: { argb: colores.moradoOscuro },
          },
        };
      });

      filas.forEach((fila, index) => {
        const row = detalle.addRow(fila);
        row.height = 24;

        row.eachCell((cell, colNumber) => {
          cell.font = {
            name: "Arial",
            size: 10,
            color: { argb: colores.grisTexto },
          };

          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: {
              argb: index % 2 === 0
                ? colores.blanco
                : colores.grisClaro,
            },
          };

          cell.alignment = {
            vertical: "middle",
            horizontal:
              esInventario && colNumber >= 4
                ? "right"
                : colNumber === 4 && !esInventario
                  ? "center"
                  : "left",
          };

          cell.border = {
            bottom: {
              style: "thin",
              color: { argb: colores.borde },
            },
          };
        });

        if (esInventario) {
          row.getCell(4).numFmt = "#,##0";
          row.getCell(5).numFmt = '"$"#,##0';
          row.getCell(6).numFmt = '"$"#,##0';
        }

        if (!esInventario) {
          const tipo = String(fila[1]).toLowerCase();

          if (tipo.includes("entrada")) {
            row.getCell(2).font = {
              bold: true,
              color: { argb: colores.verdeTexto },
            };
            row.getCell(2).fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: colores.verde },
            };
          } else if (tipo.includes("salida")) {
            row.getCell(2).font = {
              bold: true,
              color: { argb: colores.rojoTexto },
            };
            row.getCell(2).fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: colores.rojo },
            };
          }
        }
      });

      detalle.columns = esInventario
        ? [
            { width: 18 },
            { width: 30 },
            { width: 24 },
            { width: 14 },
            { width: 20 },
            { width: 20 },
          ]
        : [
            { width: 18 },
            { width: 18 },
            { width: 30 },
            { width: 14 },
            { width: 38 },
            { width: 25 },
          ];

      detalle.autoFilter = {
        from: "A4",
        to: `F${Math.max(4, detalle.rowCount)}`,
      };

      detalle.views = [
        {
          state: "frozen",
          xSplit: 0,
          ySplit: 4,
          showGridLines: false,
        },
      ];

      detalle.pageSetup = {
        orientation: "landscape",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        paperSize: 9,
      };

      // =================================================
      // DESCARGAR ARCHIVO
      // =================================================

      const buffer = await workbook.xlsx.writeBuffer();

      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download =
        `StockVelia_${tipoReporte}_${fechaActual.toISOString().slice(0, 10)}.xlsx`;

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setTimeout(() => URL.revokeObjectURL(url), 1000);

      Swal.fire({
        icon: "success",
        iconColor: "#5e059e",
        title: "Reporte generado",
        text: "El archivo Excel se descargó correctamente.",
        confirmButtonColor: "#5e059e",
      });
    } catch (error) {
      console.error("Error al generar Excel:", error);

      Swal.fire({
        icon: "error",
        title: "Error al exportar",
        text: "No fue posible generar el archivo Excel.",
        confirmButtonColor: "#5e059e",
      });
    }
  };

  // =====================================================
  // INTERFAZ
  // =====================================================

  return (
    <div className="reportes-container">
      <div className="reportes-header-top">
        <h2>Reportes del Sistema</h2>

        <div
          className="reportes-actions"
          style={{
            display: "flex",
            gap: "10px",
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <div className="reportes-tabs">
            <button
              type="button"
              className={`tab-btn ${
                tipoReporte === "inventario" ? "active" : ""
              }`}
              onClick={() => setTipoReporte("inventario")}
            >
              Inventario Actual
            </button>

            <button
              type="button"
              className={`tab-btn ${
                tipoReporte === "movimientos" ? "active" : ""
              }`}
              onClick={() => setTipoReporte("movimientos")}
            >
              Historial de Movimientos
            </button>
          </div>

          <button
            type="button"
            onClick={() => cargarReporte(false, true)}
            className="tab-btn"
            title="Actualizar datos desde el servidor"
          >
            🔄 Actualizar
          </button>

          <button
            type="button"
            onClick={descargarExcel}
            style={{
              backgroundColor: "#059669",
              color: "#fff",
              border: "none",
              padding: "8px 14px",
              borderRadius: "6px",
              cursor: "pointer",
              fontWeight: "600",
            }}
          >
            📊 Exportar Excel (.xlsx)
          </button>

          <button
            type="button"
            onClick={descargarPDF}
            className="btn-pdf"
            style={{
              backgroundColor: "#6e1f8f",
              color: "#fff",
              border: "none",
              padding: "8px 15px",
              borderRadius: "6px",
              cursor: "pointer",
              fontWeight: "600",
              display: "flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            📥 Descargar PDF
          </button>
        </div>
      </div>

      {tipoReporte === "movimientos" && (
        <div
          style={{
            display: "flex",
            gap: "12px",
            flexWrap: "wrap",
            alignItems: "center",
            marginBottom: "16px",
          }}
        >
          <label style={{ fontSize: "0.88rem" }}>
            Desde:{" "}
            <input
              type="date"
              value={fechaInicio}
              onChange={(e) => setFechaInicio(e.target.value)}
            />
          </label>

          <label style={{ fontSize: "0.88rem" }}>
            Hasta:{" "}
            <input
              type="date"
              value={fechaFin}
              onChange={(e) => setFechaFin(e.target.value)}
            />
          </label>

          <select
            value={usuarioSeleccionado}
            onChange={(e) => setUsuarioSeleccionado(e.target.value)}
            style={{ padding: "6px 10px", borderRadius: "6px" }}
          >
            <option value="">Todos los usuarios</option>
            {usuariosUnicos.map((nombreUsr) => (
              <option key={nombreUsr} value={nombreUsr}>
                Usuario: {nombreUsr}
              </option>
            ))}
          </select>

          <select
            value={productoSeleccionado}
            onChange={(e) => setProductoSeleccionado(e.target.value)}
            style={{ padding: "6px 10px", borderRadius: "6px" }}
          >
            <option value="">Todos los elementos</option>
            {productosUnicos.map((nombre) => (
              <option key={nombre} value={nombre}>
                Elemento: {nombre}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="tab-btn"
            onClick={() => {
              setFechaInicio("");
              setFechaFin("");
              setProductoSeleccionado("");
              setUsuarioSeleccionado("");
            }}
          >
            Limpiar filtros
          </button>
        </div>
      )}

      {tipoReporte === "inventario" && (
        <div style={{ marginBottom: "18px" }}>
          <div
            style={{
              display: "flex",
              gap: "20px",
              flexWrap: "wrap",
              marginBottom: "10px",
              fontWeight: "600",
            }}
          >
            <span>
              Volumen total de unidades: {resumenInventario.volumenTotal} un.
            </span>

            <span>
              Valoración económica total: $
              {resumenInventario.valorTotal.toLocaleString()}
            </span>
          </div>

          {resumenInventario.porCategoria.length > 0 && (
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              {resumenInventario.porCategoria.map((c) => (
                <span
                  key={c.categoria}
                  style={{
                    backgroundColor: "#f3e8ff",
                    color: "#4c1d95",
                    padding: "6px 10px",
                    borderRadius: "8px",
                    fontSize: "0.85rem",
                  }}
                >
                  <strong>{c.categoria}:</strong> {c.unidades} un. ($
                  {c.valor.toLocaleString()})
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="reportes-content-box">
        {cargando && datos.length === 0 ? (
          <p className="loading-text">Generando reporte...</p>
        ) : (
          <div className="table-responsive">
            <table className="reportes-table">
              <thead>
                {tipoReporte === "inventario" ? (
                  <tr>
                    <th>Código</th>
                    <th>Producto</th>
                    <th>Categoría</th>
                    <th>Stock</th>
                    <th>Precio</th>
                    <th>Valoración</th>
                  </tr>
                ) : (
                  <tr>
                    <th>Fecha</th>
                    <th>Acción</th>
                    <th>Elemento</th>
                    <th>Cantidad</th>
                    <th>Resumen</th>
                    <th>Usuario</th>
                  </tr>
                )}
              </thead>

              <tbody>
                {datosFiltrados.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="empty-table">
                      No hay datos para mostrar.
                    </td>
                  </tr>
                ) : (
                  datosFiltrados.map((item, index) =>
                    tipoReporte === "inventario" ? (
                      <tr key={item.id_producto ?? index}>
                        <td>{item.codigo}</td>
                        <td>{item.nombre}</td>
                        <td>{item.categoria_nombre || "Sin categoría"}</td>
                        <td>
                          <span
                            className={`stock-tag ${
                              Number(item.stock) <=
                              Number(item.stock_minimo ?? 5)
                                ? "low"
                                : ""
                            }`}
                          >
                            {item.stock}
                          </span>
                        </td>
                        <td>${Number(item.precio || 0).toLocaleString()}</td>
                        <td>
                          $
                          {(
                            Number(item.stock || 0) * Number(item.precio || 0)
                          ).toLocaleString()}
                        </td>
                      </tr>
                    ) : (
                      <tr key={item.id_movimiento ?? index}>
                        <td>
                          {item.fecha &&
                          !Number.isNaN(new Date(item.fecha).getTime())
                            ? new Date(item.fecha).toLocaleDateString()
                            : "Sin fecha"}
                        </td>
                        <td>
                          <span className={`mov-tag ${item.tipo}`}>
                            {item.tipo}
                          </span>
                        </td>
                        <td>{item.producto_nombre}</td>
                        <td>{item.cantidad ?? "—"}</td>
                        <td>{item.motivo || "-"}</td>
                        <td>{item.usuario_nombre}</td>
                      </tr>
                    )
                  )
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default Reportes;
