/* ============================================================
   Algoritmo de Neville
   P(i,i) = f(xi)
   P(i,j) = [ (x - xj) P(i,j-1) - (x - xi) P(i+1,j) ] / (xi - xj)
   ============================================================ */

const MAX_GRADO = 10;
const TOLERANCIA = 1e-9;

const $ = (id) => document.getElementById(id);
const inputGrado = $("grado");
const cuerpoEntrada = $("tablaEntrada").querySelector("tbody");
const mensajeError = $("mensajeError");

/* ---------- Utilidades ---------- */

function leerNumero(texto) {
  if (texto === null || texto === undefined) return NaN;
  const t = String(texto).trim().replace(",", ".");
  if (t === "") return NaN;
  if (t.includes("/")) {
    const partes = t.split("/");
    if (partes.length !== 2) return NaN;
    const a = Number(partes[0]);
    const b = Number(partes[1]);
    if (!isFinite(a) || !isFinite(b) || b === 0) return NaN;
    return a / b;
  }
  const n = Number(t);
  return isFinite(n) ? n : NaN;
}

function fmt(n, dec = 6) {
  if (Math.abs(n) < 1e-12) return "0";
  return parseFloat(n.toFixed(dec)).toString();
}

function tex(n) {
  const s = fmt(n);
  return n < 0 ? `(${s})` : s;
}

function subindice(i) {
  const sub = "₀₁₂₃₄₅₆₇₈₉";
  return String(i).split("").map((d) => sub[d]).join("");
}

function mostrarError(msg) {
  mensajeError.textContent = msg;
  mensajeError.hidden = false;
}
function ocultarError() {
  mensajeError.hidden = true;
}

/* ---------- Tabla de entrada ---------- */

function leerGrado() {
  const g = parseInt(inputGrado.value, 10);
  if (!Number.isInteger(g) || g < 1 || g > MAX_GRADO) return null;
  return g;
}

function generarTablaEntrada(valoresPrevios = null) {
  const n = leerGrado();
  if (n === null) {
    mostrarError(`El grado debe ser un entero entre 1 y ${MAX_GRADO}.`);
    return false;
  }
  ocultarError();

  const previos = valoresPrevios || [...cuerpoEntrada.querySelectorAll("tr")].map((tr) => {
    const ins = tr.querySelectorAll("input");
    return [ins[0].value, ins[1].value];
  });

  cuerpoEntrada.innerHTML = "";
  for (let i = 0; i <= n; i++) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>x<sub>${i}</sub></td>
      <td><input type="text" inputmode="decimal" placeholder="x${i}"></td>
      <td><input type="text" inputmode="decimal" placeholder="f(x${i})"></td>`;
    const ins = tr.querySelectorAll("input");
    if (previos[i]) {
      ins[0].value = previos[i][0];
      ins[1].value = previos[i][1];
    }
    cuerpoEntrada.appendChild(tr);
  }

  const lista = Array.from({ length: n + 1 }, (_, i) => `x${subindice(i)}`).join(", ");
  $("ayudaPuntos").textContent = `Se necesitan ${n + 1} puntos: ${lista}`;
  return true;
}

function leerPuntos() {
  const filas = [...cuerpoEntrada.querySelectorAll("tr")];
  const xs = [];
  const ys = [];
  for (let i = 0; i < filas.length; i++) {
    const ins = filas[i].querySelectorAll("input");
    const x = leerNumero(ins[0].value);
    const y = leerNumero(ins[1].value);
    if (isNaN(x) || isNaN(y)) {
      throw new Error(`Revisa la fila i = ${i}: escribe valores numéricos válidos para x${subindice(i)} y f(x${subindice(i)}).`);
    }
    xs.push(x);
    ys.push(y);
  }
  for (let i = 0; i < xs.length; i++) {
    for (let j = i + 1; j < xs.length; j++) {
      if (xs[i] === xs[j]) {
        throw new Error(`Los valores de x deben ser distintos: x${subindice(i)} y x${subindice(j)} son iguales.`);
      }
    }
  }
  const x = leerNumero($("xEval").value);
  if (isNaN(x)) {
    throw new Error("Escribe un valor numérico válido para el punto a interpolar x.");
  }
  return { xs, ys, x };
}

/* ---------- Algoritmos ---------- */

// Tabla de Neville: P[k][i] = P_{i,i+k}(x)  (k = orden). También devuelve los pasos.
function neville(xs, ys, x, conPasos = false) {
  const m = xs.length;
  const P = [ys.slice()];
  const pasos = [];

  for (let k = 1; k < m; k++) {
    P[k] = [];
    const grupo = { orden: k, items: [] };
    for (let i = 0; i < m - k; i++) {
      const j = i + k;
      const a = P[k - 1][i];       // P_{i,j-1}
      const b = P[k - 1][i + 1];   // P_{i+1,j}
      const num = (x - xs[j]) * a - (x - xs[i]) * b;
      const den = xs[i] - xs[j];
      const valor = num / den;
      P[k][i] = valor;

      if (conPasos) {
        grupo.items.push({
          latex:
            `P_{${i},${j}}(x) = \\dfrac{(x - x_{${j}})\\,P_{${i},${j - 1}} - (x - x_{${i}})\\,P_{${i + 1},${j}}}{x_{${i}} - x_{${j}}}` +
            ` = \\dfrac{(${fmt(x)} - ${tex(xs[j])})(${tex(a)}) - (${fmt(x)} - ${tex(xs[i])})(${tex(b)})}{${tex(xs[i])} - ${tex(xs[j])}}` +
            ` = \\dfrac{${tex(num)}}{${tex(den)}} = \\mathbf{${fmt(valor)}}`,
        });
      }
    }
    if (conPasos) pasos.push(grupo);
  }
  return { P, pasos, valor: P[m - 1][0] };
}

// Interpolación de Lagrange (para comprobar)
function lagrange(xs, ys, x) {
  let s = 0;
  for (let m = 0; m < xs.length; m++) {
    let L = 1;
    for (let k = 0; k < xs.length; k++) {
      if (k !== m) L *= (x - xs[k]) / (xs[m] - xs[k]);
    }
    s += ys[m] * L;
  }
  return s;
}

// Diferencias divididas de Newton (para comprobar)
function newtonDD(xs, ys, x) {
  const m = xs.length;
  const c = ys.slice();
  for (let k = 1; k < m; k++) {
    for (let i = m - 1; i >= k; i--) {
      c[i] = (c[i] - c[i - 1]) / (xs[i] - xs[i - k]);
    }
  }
  let r = c[m - 1];
  for (let k = m - 2; k >= 0; k--) r = r * (x - xs[k]) + c[k];
  return r;
}

function coinciden(a, b) {
  return Math.abs(a - b) <= TOLERANCIA * Math.max(1, Math.abs(a), Math.abs(b));
}

/* ---------- Presentación ---------- */

function dibujarTabla(xs, x, P) {
  const m = xs.length;
  let html = `<table class="tabla-res"><thead><tr><th>i</th><th>\\(x_i\\)</th><th>\\(x - x_i\\)</th><th>\\(P_{i,i}\\)</th>`;
  for (let k = 1; k < m; k++) html += `<th>\\(P_{i,i+${k}}\\)</th>`;
  html += `</tr></thead><tbody>`;
  for (let i = 0; i < m; i++) {
    html += `<tr><td class="idx">${i}</td><td>${fmt(xs[i])}</td><td>${fmt(x - xs[i])}</td>`;
    for (let k = 0; k < m; k++) {
      if (i <= m - 1 - k) {
        const esFinal = k === m - 1;
        html += `<td class="${esFinal ? "final" : ""}">${fmt(P[k][i])}</td>`;
      } else {
        html += `<td></td>`;
      }
    }
    html += `</tr>`;
  }
  html += `</tbody></table>
    <p class="leyenda"><span></span>La celda resaltada es \\(P_{0,${m - 1}}(x)\\), el valor interpolado.</p>`;
  $("contenedorTabla").innerHTML = html;
}

function dibujarPasos(pasos) {
  let html = "";
  pasos.forEach((g) => {
    html += `<div class="grupo-paso"><div class="titulo">Orden ${g.orden} (polinomios de grado ${g.orden})</div>`;
    g.items.forEach((it) => {
      html += `<div class="paso">\\[ ${it.latex} \\]</div>`;
    });
    html += `</div>`;
  });
  $("contenedorPasos").innerHTML = html;
}

function dibujarResultado(n, x, valor) {
  $("resultadoFinal").innerHTML = `\\[ P_{0,${n}}(${fmt(x)}) = f(${fmt(x)}) \\approx ${fmt(valor, 8)} \\]`;
}

function dibujarComprobacion(xs, ys, x, valor) {
  const n = xs.length - 1;

  // Prueba 1: Neville en cada nodo debe devolver f(x_m)
  let todoOk = true;
  let h1 = `<table class="tabla-res"><thead><tr><th>m</th><th>\\(x_m\\)</th><th>\\(f(x_m)\\) dado</th><th>Neville en \\(x_m\\)</th><th>Diferencia</th><th>¿Coincide?</th></tr></thead><tbody>`;
  for (let m = 0; m < xs.length; m++) {
    const v = neville(xs, ys, xs[m]).valor;
    const ok = coinciden(v, ys[m]);
    if (!ok) todoOk = false;
    h1 += `<tr><td class="idx">${m}</td><td>${fmt(xs[m])}</td><td>${fmt(ys[m], 8)}</td><td>${fmt(v, 8)}</td>` +
          `<td>${Math.abs(v - ys[m]).toExponential(2)}</td><td class="${ok ? "ok" : "mal"}">${ok ? "✔ Sí" : "✘ No"}</td></tr>`;
  }
  h1 += `</tbody></table>`;
  $("pruebaNodos").innerHTML = h1;

  // Prueba 2: comparación con Lagrange y Newton
  const vLag = lagrange(xs, ys, x);
  const vNew = newtonDD(xs, ys, x);
  const filas = [
    ["Neville", valor, null],
    ["Lagrange", vLag, coinciden(valor, vLag)],
    ["Diferencias divididas de Newton", vNew, coinciden(valor, vNew)],
  ];
  let h2 = `<table class="tabla-res"><thead><tr><th>Método</th><th>Valor en \\(x = ${fmt(x)}\\)</th><th>Diferencia con Neville</th><th>¿Coincide?</th></tr></thead><tbody>`;
  filas.forEach(([nombre, v, ok]) => {
    if (ok === false) todoOk = false;
    h2 += `<tr><td class="idx">${nombre}</td><td>${fmt(v, 8)}</td>` +
          `<td>${ok === null ? "—" : Math.abs(v - valor).toExponential(2)}</td>` +
          `<td class="${ok === null ? "" : ok ? "ok" : "mal"}">${ok === null ? "Referencia" : ok ? "✔ Sí" : "✘ No"}</td></tr>`;
  });
  h2 += `</tbody></table>`;
  $("pruebaMetodos").innerHTML = h2;

  const v = $("veredicto");
  v.classList.toggle("mal", !todoOk);
  v.textContent = todoOk
    ? `✔ Comprobación correcta: el polinomio de grado ${n} pasa por los ${n + 1} puntos y su valor en x = ${fmt(x)} coincide con Lagrange y con Newton.`
    : "✘ Alguna prueba no coincide. Revisa los datos ingresados (puede haber un error de digitación o de redondeo).";
}

/* ---------- Flujo principal ---------- */

function calcular() {
  ocultarError();
  try {
    const { xs, ys, x } = leerPuntos();
    const { P, pasos, valor } = neville(xs, ys, x, true);

    dibujarTabla(xs, x, P);
    dibujarPasos(pasos);
    dibujarResultado(xs.length - 1, x, valor);
    dibujarComprobacion(xs, ys, x, valor);

    $("resultados").hidden = false;
    if (window.MathJax && MathJax.typesetPromise) {
      MathJax.typesetPromise([$("resultados")]).catch(() => {});
    }
    $("resultados").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (e) {
    $("resultados").hidden = true;
    mostrarError(e.message);
  }
}

function cargarEjemplo() {
  inputGrado.value = 2;
  generarTablaEntrada([["1", "1"], ["2", "8"], ["4", "64"]]);
  $("xEval").value = "3";
  ocultarError();
}

function limpiar() {
  cuerpoEntrada.querySelectorAll("input").forEach((i) => (i.value = ""));
  $("xEval").value = "";
  $("resultados").hidden = true;
  ocultarError();
}

/* ---------- Eventos ---------- */

$("btnGenerar").addEventListener("click", () => generarTablaEntrada());
inputGrado.addEventListener("change", () => generarTablaEntrada());
$("btnCalcular").addEventListener("click", calcular);
$("btnEjemplo").addEventListener("click", cargarEjemplo);
$("btnLimpiar").addEventListener("click", limpiar);
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.tagName === "INPUT") calcular();
});

// Estado inicial: grado 2 (x₀, x₁, x₂)
generarTablaEntrada();