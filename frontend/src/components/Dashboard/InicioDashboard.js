import React, { useEffect, useState, useCallback, useMemo } from "react";
import { obtenerProductos } from "../../services/productoService";
import { obtenerCategorias } from "../../services/categoriaService";
import { obtenerReporteMovimientos } from "../../services/reporteService";
import "../../styles/inicioDashboard.css";

const cacheDashboardPorEmpresa = new Map();

function calcularClasificacionABC(productos) {
  if (!Array.isArray(productos) || productos.length === 0) {
    return { claseA: 0, claseB: 0, claseC: 0 };
  }

  const conValor = productos.map((p) => ({
    ...p,
    valorTotal: Number(p.precio || 0) * Number(p.stock || 0),
  }));

  const granTotal = conValor.reduce((acc, item) => acc + item.valorTotal, 0);

  if (granTotal <= 0) {
    return { claseA: 0, claseB: 0, claseC: productos.length };
  }

  const ordenados = [...conValor].sort((a, b) => b.valorTotal - a.valorTotal);

  let acumulado = 0;
  let claseA = 0;
  let claseB = 0;
  let claseC = 0;

  ordenados.forEach((item) => {
    const porcentajeAnterior = (acumulado / granTotal) * 100;
    acumulado += item.valorTotal;

    if (porcentajeAnterior < 80) {
      claseA += 1;
    } else if (porcentajeAnterior < 95) {
      claseB += 1;
    } else {
      claseC += 1;
    }
  });

  return { claseA, claseB, claseC };
}

function construirSerieValorInventario(productos, movimientos, valorActual) {
  const listaMovs = Array.isArray(movimientos) ? movimientos : [];

  const mapaProductos = new Map(
    (productos || []).map((p) => [
      String(p.nombre || "")
        .trim()
        .toLowerCase(),
      Number(p.precio || 0),
    ]),
  );

  const movsFisicos = listaMovs
    .filter((m) => {
      const cant = Number(m.cantidad);
      return (
        !Number.isNaN(cant) &&
        cant > 0 &&
        m.fecha &&
        !Number.isNaN(new Date(m.fecha).getTime())
      );
    })
    .sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime());

  if (movsFisicos.length === 0) {
    return [
      { etiqueta: "Inicio", valor: 0 },
      { etiqueta: "Actual", valor: Math.max(0, Number(valorActual || 0)) },
    ];
  }

  const deltasPorFecha = new Map();

  movsFisicos.forEach((m) => {
    const fechaObj = new Date(m.fecha);
    const etiqueta = fechaObj.toLocaleDateString("es-CO", {
      day: "2-digit",
      month: "2-digit",
    });

    const precioUnit =
      mapaProductos.get(
        String(m.producto_nombre || "")
          .trim()
          .toLowerCase(),
      ) || 0;

    const tipoLower = String(m.tipo || m.tipo_movimiento || "").toLowerCase();

    const esEntrada = tipoLower.includes("entrada");
    const delta = (esEntrada ? 1 : -1) * Number(m.cantidad) * precioUnit;

    deltasPorFecha.set(etiqueta, (deltasPorFecha.get(etiqueta) || 0) + delta);
  });

  const entradas = Array.from(deltasPorFecha.entries()).slice(-5);
  const sumaDeltas = entradas.reduce((acc, [, d]) => acc + d, 0);

  let corriente = Math.max(0, Number(valorActual || 0) - sumaDeltas);

  const puntos = entradas.map(([etiqueta, delta]) => {
    corriente = Math.max(0, corriente + delta);
    return { etiqueta, valor: Math.round(corriente) };
  });

  puntos.push({
    etiqueta: "Hoy",
    valor: Math.max(0, Math.round(Number(valorActual || 0))),
  });

  return puntos;
}

function GraficaValorInventario({ puntos }) {
  const width = 520;
  const height = 190;
  const padLeft = 56;
  const padRight = 20;
  const padTop = 18;
  const padBottom = 32;

  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxValorRaw = Math.max(...puntos.map((p) => Number(p.valor || 0)), 100);

  const maxValor = Math.ceil(maxValorRaw / 1000) * 1000 || maxValorRaw;

  const ticksY = [
    0,
    maxValor * 0.25,
    maxValor * 0.5,
    maxValor * 0.75,
    maxValor,
  ];

  const coords = puntos.map((p, idx) => {
    const x =
      puntos.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (puntos.length - 1)) * plotW;

    const ratio = maxValor > 0 ? Number(p.valor || 0) / maxValor : 0;

    const y = padTop + plotH - Math.min(Math.max(ratio, 0), 1) * plotH;

    return { ...p, x, y };
  });

  const lineaPath = coords
    .map(
      (pt, idx) =>
        `${idx === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`,
    )
    .join(" ");

  return (
    <div className="grafica-svg-wrapper">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="grafica-valor-svg"
        role="img"
        aria-label="Gráfica de Valor del Inventario"
      >
        {ticksY.map((val, i) => {
          const y = padTop + plotH - (val / maxValor) * plotH;

          return (
            <g key={i}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#e5e7eb"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="10"
                fill="#64748b"
              >
                {Math.round(val).toLocaleString()}
              </text>
            </g>
          );
        })}

        <line
          x1={padLeft}
          y1={padTop}
          x2={padLeft}
          y2={padTop + plotH}
          stroke="#475569"
          strokeWidth="1.2"
        />

        <line
          x1={padLeft}
          y1={padTop + plotH}
          x2={width - padRight}
          y2={padTop + plotH}
          stroke="#475569"
          strokeWidth="1.2"
        />

        {coords.length > 1 && (
          <path
            d={lineaPath}
            fill="none"
            stroke="#5e059e"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {coords.map((pt, idx) => (
          <g key={idx}>
            <circle
              cx={pt.x}
              cy={pt.y}
              r="4"
              fill="#1e293b"
              stroke="#ffffff"
              strokeWidth="1.5"
            />
            <text
              x={pt.x}
              y={height - 10}
              textAnchor="middle"
              fontSize="10"
              fill="#475569"
            >
              {pt.etiqueta}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function InicioDashboard() {
  const usuario = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("usuario")) || {};
    } catch {
      return {};
    }
  }, []);

  const idEmpresa = usuario?.id_empresa;
  const cacheInicial = idEmpresa
    ? cacheDashboardPorEmpresa.get(idEmpresa)
    : null;

  const [stats, setStats] = useState(
    cacheInicial?.stats || {
      totalProductos: 0,
      totalCategorias: 0,
      stockBajo: 0,
      valorInventario: 0,
    },
  );

  const [productosBajos, setProductosBajos] = useState(
    cacheInicial?.productosBajos || [],
  );

  const [serieValor, setSerieValor] = useState(cacheInicial?.serieValor || []);

  const [abc, setAbc] = useState(
    cacheInicial?.abc || { claseA: 0, claseB: 0, claseC: 0 },
  );

  const [cargando, setCargando] = useState(!cacheInicial);

  const cargarResumen = useCallback(
    async (silencioso = false) => {
      try {
        if (!idEmpresa) {
          setCargando(false);
          return;
        }

        const tieneCache = cacheDashboardPorEmpresa.has(idEmpresa);

        if (!silencioso && !tieneCache) {
          setCargando(true);
        }

        const [productosRes, categoriasRes, movimientosRes] = await Promise.all(
          [
            obtenerProductos(),
            obtenerCategorias(),
            obtenerReporteMovimientos(idEmpresa).catch(() => []),
          ],
        );

        const productos = (
          Array.isArray(productosRes) ? productosRes : []
        ).filter(
          (p) =>
            p.estado !== false &&
            String(p.estado_producto || p.estado || "").toLowerCase() !==
              "inactivo" &&
            String(p.estado_producto || p.estado || "").toLowerCase() !==
              "eliminado",
        );

        const categorias = Array.isArray(categoriasRes) ? categoriasRes : [];

        const filtradosBajos = productos.filter(
          (p) => Number(p.stock ?? 0) <= Number(p.stock_minimo ?? 5),
        );

        const valorTotal = productos.reduce(
          (acc, p) => acc + Number(p.precio || 0) * Number(p.stock || 0),
          0,
        );

        const nuevasStats = {
          totalProductos: productos.length,
          totalCategorias: categorias.length,
          stockBajo: filtradosBajos.length,
          valorInventario: valorTotal,
        };

        const nuevaAbc = calcularClasificacionABC(productos);

        const nuevaSerie = construirSerieValorInventario(
          productos,
          movimientosRes,
          valorTotal,
        );

        setStats(nuevasStats);
        setProductosBajos(filtradosBajos);
        setAbc(nuevaAbc);
        setSerieValor(nuevaSerie);

        cacheDashboardPorEmpresa.set(idEmpresa, {
          stats: nuevasStats,
          productosBajos: filtradosBajos,
          abc: nuevaAbc,
          serieValor: nuevaSerie,
        });
      } catch (error) {
        if (!silencioso) {
          console.error("Error al cargar el resumen del dashboard:", error);
        }
      } finally {
        if (!silencioso) {
          setCargando(false);
        }
      }
    },
    [idEmpresa],
  );

  useEffect(() => {
    let activo = true;

    const ejecutar = async (silencioso) => {
      if (!activo) return;
      await cargarResumen(silencioso);
    };

    ejecutar(false);

    const intervalo = setInterval(() => {
      ejecutar(true);
    }, 30000);

    return () => {
      activo = false;
      clearInterval(intervalo);
    };
  }, [cargarResumen]);

  const formatoMoneda = (valor) => `$${Number(valor || 0).toLocaleString()}`;

  return (
    <div className="dashboard-container dashboard-modern">
      <div className="dashboard-header-top">
        <div>
          <h2>Panel Principal</h2>
          <p className="dashboard-welcome">
            Bienvenido de nuevo, <strong>{usuario?.nombre || "Usuario"}</strong>
            . Aquí tienes el estado actual de tu inventario.
          </p>
        </div>
      </div>

      <div className="dashboard-cards-grid">
        <div className="dash-card card-purple">
          <div className="dash-card-info">
            <span className="dash-card-title">Productos Totales</span>
            <p className="dash-card-number">
              {cargando ? "..." : stats.totalProductos}
            </p>
          </div>
          <div className="dash-icon-box purple-box">📦</div>
        </div>

        <div className="dash-card card-blue">
          <div className="dash-card-info">
            <span className="dash-card-title">Categorías</span>
            <p className="dash-card-number">
              {cargando ? "..." : stats.totalCategorias}
            </p>
          </div>
          <div className="dash-icon-box blue-box">🏷️</div>
        </div>

        <div className="dash-card card-amber">
          <div className="dash-card-info">
            <span className="dash-card-title">Stock Bajo / Crítico</span>
            <p className="dash-card-number low">
              {cargando ? "..." : stats.stockBajo}
            </p>
          </div>
          <div className="dash-icon-box amber-box">⚠️</div>
        </div>

        <div className="dash-card card-emerald">
          <div className="dash-card-info">
            <span className="dash-card-title">Valor del Inventario</span>
            <p className="dash-card-number inventory-highlight">
              {cargando ? "..." : formatoMoneda(stats.valorInventario)}
            </p>
          </div>
          <div className="dash-icon-box emerald-box">💰</div>
        </div>
      </div>

      <div className="dashboard-section" style={{ marginBottom: "1.5rem" }}>
        <h3 className="section-title">🔔 Alertas de Stock Crítico</h3>

        {cargando && productosBajos.length === 0 ? (
          <div className="dashboard-empty">
            <p>Cargando alertas de stock...</p>
          </div>
        ) : productosBajos.length === 0 ? (
          <div className="dashboard-empty">
            <span className="empty-icon">✅</span>
            <p>
              ¡Excelente! No hay productos por debajo o en su stock mínimo en
              este momento.
            </p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Producto</th>
                  <th>Stock Actual</th>
                  <th>Mínimo</th>
                  <th>Precio</th>
                </tr>
              </thead>
              <tbody>
                {productosBajos.map((p) => (
                  <tr key={p.id_producto}>
                    <td>{p.codigo}</td>
                    <td className="font-weight-medium">{p.nombre}</td>
                    <td>
                      <span
                        className={
                          Number(p.stock) <= Number(p.stock_minimo ?? 5) / 2
                            ? "badge-danger"
                            : "badge-low"
                        }
                      >
                        {Number(p.stock) <= Number(p.stock_minimo ?? 5) / 2
                          ? `🔴 ${p.stock} unidades`
                          : `🟡 ${p.stock} unidades`}
                      </span>
                    </td>
                    <td>{p.stock_minimo ?? 5} un.</td>
                    <td>{formatoMoneda(p.precio)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="dashboard-charts-grid">
        <div className="dashboard-section chart-card-box">
          <div className="chart-card-header">
            <span className="chart-mini-badge emerald-badge">📈</span>
            <div>
              <h3 className="section-title" style={{ margin: 0 }}>
                Valor del Inventario
              </h3>
              <p className="chart-subtitle">
                Evolución estimada según valoración y movimientos registrados
              </p>
            </div>
          </div>

          <GraficaValorInventario puntos={serieValor} />
        </div>

        <div className="dashboard-section chart-card-box">
          <div className="chart-card-header">
            <span className="chart-mini-badge amber-badge">📊</span>
            <div>
              <h3 className="section-title" style={{ margin: 0 }}>
                Clasificación ABC
              </h3>
              <p className="chart-subtitle">
                Productos por impacto en valor de inventario (Pareto 80/20)
              </p>
            </div>
          </div>

          <div className="abc-modern">
            <div className="abc-stat-card">
              <div className="abc-card-header">
                <span>Clase A</span>
                <strong>{abc.claseA}</strong>
              </div>

              <div className="abc-bar">
                <div
                  className="abc-fill abc-fill-a"
                  style={{
                    width: `${
                      (abc.claseA /
                        Math.max(abc.claseA + abc.claseB + abc.claseC, 1)) *
                      100
                    }%`,
                  }}
                />
              </div>

              <small>Productos de mayor impacto</small>
            </div>

            <div className="abc-stat-card">
              <div className="abc-card-header">
                <span>Clase B</span>
                <strong>{abc.claseB}</strong>
              </div>

              <div className="abc-bar">
                <div
                  className="abc-fill abc-fill-b"
                  style={{
                    width: `${
                      (abc.claseB /
                        Math.max(abc.claseA + abc.claseB + abc.claseC, 1)) *
                      100
                    }%`,
                  }}
                />
              </div>

              <small>Productos de importancia media</small>
            </div>

            <div className="abc-stat-card">
              <div className="abc-card-header">
                <span>Clase C</span>
                <strong>{abc.claseC}</strong>
              </div>

              <div className="abc-bar">
                <div
                  className="abc-fill abc-fill-c"
                  style={{
                    width: `${
                      (abc.claseC /
                        Math.max(abc.claseA + abc.claseB + abc.claseC, 1)) *
                      100
                    }%`,
                  }}
                />
              </div>

              <small>Productos de menor impacto</small>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default InicioDashboard;
