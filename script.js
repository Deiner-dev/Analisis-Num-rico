/* ============================================================
   Método de Diferencias Divididas de Newton
   ============================================================ */

const MAX_GRADO = 10;

const $ = (id) => document.getElementById(id);
const inputGrado = $("grado");
const cuerpoEntrada = $("tablaEntrada").querySelector("tbody");
const mensajeError = $("mensajeError");

/* ---------- Utilidades ---------- */

// Convierte texto ("2.5", "5/2", "-1,5") a número. Devuelve NaN si no es válido.
function leerNumero(texto) {
  if (texto === null || texto === undefined) return NaN;
  let t = String(texto).trim().replace(",", ".");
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

// Redondea a 6 decimales y quita ceros sobrantes.
function fmt(n) {
  if (Math.abs(n) < 1e-12) return "0";
  return parseFloat(n.toFixed(6)).toString();
}

// Número para LaTeX; los negativos van entre paréntesis.
function tex(n) {
  const s = fmt(n);
  return n < 0 ? `(${s})` : s;
}

// Subíndice LaTeX de nodos: [x_0, x_1, ..., x_k]
function nodos(desde, hasta) {
  const lista = [];
  for (let j = desde; j <= hasta; j++) lista.push(`x_{${j}}`);
  return lista.join(", ");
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

  // Conservar lo que el usuario ya escribió
  const previos = valoresPrevios || [...cuerpoEntrada.querySelectorAll("tr")].map((tr) => {
    const ins = tr.querySelectorAll("input");
    return [ins[0].value, ins[1].value];
  });

  cuerpoEntrada.innerHTML = "";
  for (let i = 0; i <= n; i++) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>x<sub>${i}</sub></td>
      <td><input type="text" inputmode="decimal" data-tipo="x" placeholder="x${i}"></td>
      <td><input type="text" inputmode="decimal" data-tipo="y" placeholder="f(x${i})"></td>`;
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

function subindice(i) {
  const sub = "₀₁₂₃₄₅₆₇₈₉";
  return String(i).split("").map((d) => sub[d]).join("");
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
  return { xs, ys };
}

/* ---------- Cálculo ---------- */

// Devuelve tabla[k][i] = f[x_i, ..., x_{i+k}] y los pasos detallados.
function diferenciasDivididas(xs, ys) {
  const m = xs.length;
  const tabla = [ys.slice()];
  const pasos = [];

  for (let k = 1; k < m; k++) {
    tabla[k] = [];
    const grupo = { orden: k, items: [] };
    for (let i = 0; i < m - k; i++) {
      const sup = tabla[k - 1][i + 1];
      const inf = tabla[k - 1][i];
      const den = xs[i + k] - xs[i];
      const valor = (sup - inf) / den;
      tabla[k][i] = valor;

      grupo.items.push({
        i, k, valor,
        latex:
          `f[${nodos(i, i + k)}] = \\dfrac{f[${nodos(i + 1, i + k)}] - f[${nodos(i, i + k - 1)}]}{x_{${i + k}} - x_{${i}}}` +
          ` = \\dfrac{${tex(sup)} - ${tex(inf)}}{${tex(xs[i + k])} - ${tex(xs[i])}}` +
          ` = \\dfrac{${tex(sup - inf)}}{${tex(den)}} = \\mathbf{${fmt(valor)}}`,
      });
    }
    pasos.push(grupo);
  }
  return { tabla, pasos };
}

// Coeficientes de Newton: c_k = f[x_0, ..., x_k]
function coeficientes(tabla) {
  return tabla.map((col) => col[0]);
}

// Expande el polinomio de Newton a forma estándar (Horner). Devuelve a[0..n] con P = Σ a_j x^j
function expandir(xs, c) {
  const n = c.length - 1;
  let poly = [c[n]];
  for (let k = n - 1; k >= 0; k--) {
    // poly = poly * (x - x_k) + c_k
    const nuevo = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      nuevo[j + 1] += poly[j];
      nuevo[j] -= poly[j] * xs[k];
    }
    nuevo[0] += c[k];
    poly = nuevo;
  }
  return poly;
}

function evaluarNewton(xs, c, x) {
  let r = c[c.length - 1];
  for (let k = c.length - 2; k >= 0; k--) r = r * (x - xs[k]) + c[k];
  return r;
}

/* ---------- Presentación ---------- */

function factorProducto(xs, k) {
  // (x - x_0)(x - x_1)...(x - x_{k-1}) con valores numéricos
  let t = "";
  for (let j = 0; j < k; j++) {
    const xj = xs[j];
    t += xj === 0 ? "x" : xj > 0 ? `(x - ${fmt(xj)})` : `(x + ${fmt(-xj)})`;
    if (xj === 0) t = t; // x simple
  }
  return t;
}

function signoTermino(valor, cuerpo, esPrimero) {
  const abs = Math.abs(valor);
  const signo = valor < 0 ? "-" : "+";
  const coef = cuerpo !== "" && abs === 1 ? "" : fmt(abs);
  if (esPrimero) return `${valor < 0 ? "-" : ""}${coef}${cuerpo}`;
  return ` ${signo} ${coef}${cuerpo}`;
}

function dibujarTabla(xs, tabla) {
  const m = xs.length;
  let html = `<table class="tabla-dd"><thead><tr><th>i</th><th>\\(x_i\\)</th><th>\\(f[x_i]\\)</th>`;
  for (let k = 1; k < m; k++) {
    const rotulo = k === 1 ? "f[x_i, x_{i+1}]" : k === 2 ? "f[x_i, x_{i+1}, x_{i+2}]" : `f[x_i, \\dots, x_{i+${k}}]`;
    html += `<th>\\(${rotulo}\\)</th>`;
  }
  html += `</tr></thead><tbody>`;
  for (let i = 0; i < m; i++) {
    html += `<tr><td class="idx">${i}</td><td>${fmt(xs[i])}</td>`;
    for (let k = 0; k < m; k++) {
      if (i <= m - 1 - k) {
        const esCoef = i === 0;
        html += `<td class="${esCoef ? "coef" : ""}">${fmt(tabla[k][i])}</td>`;
      } else if (k > 0) {
        html += `<td></td>`;
      }
    }
    html += `</tr>`;
  }
  html += `</tbody></table>
    <p class="leyenda"><span></span>Los valores resaltados (primera fila) son los coeficientes del polinomio: \\(f[x_0], f[x_0,x_1], \\dots, f[x_0,\\dots,x_n]\\).</p>`;
  $("contenedorTabla").innerHTML = html;
}

function dibujarPasos(pasos) {
  let html = "";
  pasos.forEach((g) => {
    const nombre = g.orden === 1 ? "primeras" : g.orden === 2 ? "segundas" : `de orden ${g.orden}`;
    html += `<div class="grupo-paso"><div class="titulo">Diferencias divididas ${nombre} (orden ${g.orden})</div>`;
    g.items.forEach((it) => {
      html += `<div class="paso">\\[ ${it.latex} \\]</div>`;
    });
    html += `</div>`;
  });
  $("contenedorPasos").innerHTML = html;
}

function dibujarPolinomio(xs, c) {
  const n = c.length - 1;

  // Forma de Newton con coeficientes simbólicos y numéricos
  let simb = `P_{${n}}(x) = f[x_0]`;
  for (let k = 1; k <= n; k++) {
    simb += ` + f[${nodos(0, k)}]`;
    for (let j = 0; j < k; j++) simb += `(x - x_{${j}})`;
  }

  let num = `P_{${n}}(x) = ${fmt(c[0])}`;
  for (let k = 1; k <= n; k++) {
    const factores = factorProducto(xs, k);
    num += c[k] < 0 ? ` - ${fmt(-c[k])}` : ` + ${fmt(c[k])}`;
    num += `\\,${factores}`;
  }
  $("polNewton").innerHTML = `\\[ ${simb} \\]\\[ ${num} \\]`;

  // Forma expandida
  const a = expandir(xs, c);
  let exp = `P_{${n}}(x) = `;
  let primero = true;
  for (let j = a.length - 1; j >= 0; j--) {
    if (Math.abs(a[j]) < 1e-9) continue;
    const cuerpo = j === 0 ? "" : j === 1 ? "x" : `x^{${j}}`;
    exp += signoTermino(a[j], cuerpo, primero);
    primero = false;
  }
  if (primero) exp += "0";
  $("polExpandido").innerHTML = `\\[ ${exp} \\]`;
  return a;
}

function dibujarEvaluacion(xs, c, texto) {
  const bloque = $("bloqueEval");
  if (texto.trim() === "") {
    bloque.hidden = true;
    return;
  }
  const x = leerNumero(texto);
  if (isNaN(x)) {
    throw new Error("El valor de x para evaluar no es válido.");
  }
  const n = c.length - 1;
  const r = evaluarNewton(xs, c, x);
  $("evalResultado").innerHTML = `\\[ P_{${n}}(${fmt(x)}) = ${fmt(r)} \\]`;
  bloque.hidden = false;
}

/* ---------- Flujo principal ---------- */

function calcular() {
  ocultarError();
  try {
    const { xs, ys } = leerPuntos();
    const { tabla, pasos } = diferenciasDivididas(xs, ys);
    const c = coeficientes(tabla);

    dibujarTabla(xs, tabla);
    dibujarPasos(pasos);
    dibujarPolinomio(xs, c);
    dibujarEvaluacion(xs, c, $("xEval").value);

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