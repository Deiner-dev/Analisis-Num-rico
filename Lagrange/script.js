/* ============================================================
   Interpolación de Lagrange
   L_i(x) = Π_{k≠i} (x - x_k) / (x_i - x_k)
   P_n(x) = Σ f(x_i) L_i(x)
   ============================================================ */

const MAX_GRADO = 10;
const TOLERANCIA = 1e-8;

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

function coinciden(a, b) {
  return Math.abs(a - b) <= TOLERANCIA * Math.max(1, Math.abs(a), Math.abs(b));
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
  const textoX = $("xEval").value;
  let x = null;
  if (textoX.trim() !== "") {
    x = leerNumero(textoX);
    if (isNaN(x)) throw new Error("El valor de x para evaluar no es válido.");
  }
  return { xs, ys, x };
}

/* ---------- Álgebra de polinomios (coeficientes de menor a mayor grado) ---------- */

function polyMul(a, b) {
  const r = new Array(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++) r[i + j] += a[i] * b[j];
  return r;
}

function polyEval(c, x) {
  let r = 0;
  for (let k = c.length - 1; k >= 0; k--) r = r * x + c[k];
  return r;
}

function polyTex(c) {
  let s = "";
  let primero = true;
  for (let j = c.length - 1; j >= 0; j--) {
    if (Math.abs(c[j]) < 1e-9) continue;
    const cuerpo = j === 0 ? "" : j === 1 ? "x" : `x^{${j}}`;
    const abs = Math.abs(c[j]);
    const coef = cuerpo !== "" && Math.abs(abs - 1) < 1e-9 ? "" : fmt(abs);
    if (primero) s += `${c[j] < 0 ? "-" : ""}${coef}${cuerpo}`;
    else s += ` ${c[j] < 0 ? "-" : "+"} ${coef}${cuerpo}`;
    primero = false;
  }
  return primero ? "0" : s;
}

function factorX(xk) {
  if (xk === 0) return "x";
  return xk > 0 ? `(x - ${fmt(xk)})` : `(x + ${fmt(-xk)})`;
}

/* ---------- Cálculo ---------- */

// Para cada i: numerador (polinomio), denominador (número) y L_i(x) = num/den.
function polinomiosBase(xs) {
  const m = xs.length;
  const bases = [];
  for (let i = 0; i < m; i++) {
    let num = [1];
    let den = 1;
    const otros = [];
    for (let k = 0; k < m; k++) {
      if (k === i) continue;
      num = polyMul(num, [-xs[k], 1]);
      den *= xs[i] - xs[k];
      otros.push(k);
    }
    bases.push({ i, otros, num, den, coef: num.map((c) => c / den) });
  }
  return bases;
}

function evaluarLagrange(xs, ys, x) {
  let s = 0;
  for (let i = 0; i < xs.length; i++) {
    let L = 1;
    for (let k = 0; k < xs.length; k++) if (k !== i) L *= (x - xs[k]) / (xs[i] - xs[k]);
    s += ys[i] * L;
  }
  return s;
}

// Comparaciones
function newtonDD(xs, ys, x) {
  const m = xs.length;
  const c = ys.slice();
  for (let k = 1; k < m; k++)
    for (let i = m - 1; i >= k; i--) c[i] = (c[i] - c[i - 1]) / (xs[i] - xs[i - k]);
  let r = c[m - 1];
  for (let k = m - 2; k >= 0; k--) r = r * (x - xs[k]) + c[k];
  return r;
}

function neville(xs, ys, x) {
  let P = ys.slice();
  for (let k = 1; k < xs.length; k++) {
    const sig = [];
    for (let i = 0; i < xs.length - k; i++) {
      sig.push(((x - xs[i + k]) * P[i] - (x - xs[i]) * P[i + 1]) / (xs[i] - xs[i + k]));
    }
    P = sig;
  }
  return P[0];
}

/* ---------- Presentación ---------- */

function dibujarBases(xs, bases) {
  let html = "";
  bases.forEach((b) => {
    const i = b.i;
    const simbNum = b.otros.map((k) => `(x - x_{${k}})`).join("");
    const simbDen = b.otros.map((k) => `(x_{${i}} - x_{${k}})`).join("");
    const numNum = b.otros.map((k) => factorX(xs[k])).join("");
    const numDen = b.otros.map((k) => `(${fmt(xs[i])} - ${tex(xs[k])})`).join("");

    html += `<div class="grupo-paso"><div class="titulo">Polinomio base L<sub>${i}</sub>(x)</div>
      <div class="paso">\\[ L_{${i}}(x) = \\dfrac{${simbNum}}{${simbDen}} \\]</div>
      <div class="paso">\\[ L_{${i}}(x) = \\dfrac{${numNum}}{${numDen}} = \\dfrac{${polyTex(b.num)}}{${fmt(b.den)}} \\]</div>
      <div class="paso">\\[ L_{${i}}(x) = \\mathbf{${polyTex(b.coef)}} \\]</div>
    </div>`;
  });
  $("contenedorBases").innerHTML = html;
}

function dibujarPolinomio(xs, ys, bases) {
  const n = xs.length - 1;

  // Forma de Lagrange (simbólica y con números)
  const simb = bases.map((b) => `f(x_{${b.i}})L_{${b.i}}(x)`).join(" + ");
  let num = "";
  bases.forEach((b, idx) => {
    const factores = b.otros.map((k) => factorX(xs[k])).join("");
    const termino = `${tex(ys[b.i])}\\cdot\\dfrac{${factores}}{${fmt(b.den)}}`;
    num += idx === 0 ? termino : ` + ${termino}`;
  });
  $("polLagrange").innerHTML = `\\[ P_{${n}}(x) = ${simb} \\]\\[ P_{${n}}(x) = ${num} \\]`;

  // Forma expandida
  const coef = new Array(n + 1).fill(0);
  bases.forEach((b) => b.coef.forEach((c, j) => (coef[j] += ys[b.i] * c)));
  $("polExpandido").innerHTML = `\\[ P_{${n}}(x) = ${polyTex(coef)} \\]`;
  return coef;
}

function dibujarEvaluacion(xs, ys, bases, x, coef) {
  const bloque = $("bloqueEval");
  if (x === null) {
    bloque.hidden = true;
    return;
  }
  const n = xs.length - 1;
  const Ls = bases.map((b) => polyEval(b.coef, x));
  const terminos = bases.map((b, i) => `f(x_{${i}})L_{${i}}(${fmt(x)}) = ${tex(ys[i])}\\cdot${tex(Ls[i])} = ${fmt(ys[i] * Ls[i])}`);
  const suma = bases.reduce((s, b, i) => s + ys[i] * Ls[i], 0);

  $("evalPasos").innerHTML = `\\[ \\begin{aligned} ${terminos.join(" \\\\ ")} \\end{aligned} \\]`;
  $("evalResultado").innerHTML = `\\[ P_{${n}}(${fmt(x)}) = ${bases.map((b, i) => tex(ys[i] * Ls[i])).join(" + ")} = ${fmt(suma, 8)} \\]`;
  bloque.hidden = false;
}

function dibujarComprobacion(xs, ys, bases, coef, x) {
  const n = xs.length - 1;
  let todoOk = true;

  // Prueba 1: L_i(x_j) = delta_ij
  let h1 = `<table class="tabla-res"><thead><tr><th></th>`;
  xs.forEach((_, j) => (h1 += `<th>\\(x_{${j}}=${fmt(xs[j])}\\)</th>`));
  h1 += `</tr></thead><tbody>`;
  bases.forEach((b, i) => {
    h1 += `<tr><td class="idx">\\(L_{${i}}\\)</td>`;
    xs.forEach((xj, j) => {
      const v = polyEval(b.coef, xj);
      const esperado = i === j ? 1 : 0;
      const ok = coinciden(v, esperado);
      if (!ok) todoOk = false;
      h1 += `<td class="${ok ? "ok" : "mal"}">${fmt(v, 6)}</td>`;
    });
    h1 += `</tr>`;
  });
  h1 += `</tbody></table>`;
  $("pruebaBases").innerHTML = h1;

  // Prueba 2: suma de L_i en un punto
  const t = x !== null ? x : (xs[0] + xs[n]) / 2 + 0.5;
  const sumaL = bases.reduce((s, b) => s + polyEval(b.coef, t), 0);
  const okSuma = coinciden(sumaL, 1);
  if (!okSuma) todoOk = false;
  $("pruebaSuma").innerHTML =
    `\\[ \\sum_{i=0}^{${n}} L_i(${fmt(t)}) = ${bases.map((b) => tex(polyEval(b.coef, t))).join(" + ")} = ${fmt(sumaL, 8)} ` +
    `\\;${okSuma ? "\\checkmark" : "\\neq 1"} \\]`;

  // Prueba 3: el polinomio expandido pasa por los nodos
  let h3 = `<table class="tabla-res"><thead><tr><th>m</th><th>\\(x_m\\)</th><th>\\(f(x_m)\\) dado</th><th>\\(P_{${n}}(x_m)\\)</th><th>Diferencia</th><th>¿Coincide?</th></tr></thead><tbody>`;
  xs.forEach((xm, m) => {
    const v = polyEval(coef, xm);
    const ok = coinciden(v, ys[m]);
    if (!ok) todoOk = false;
    h3 += `<tr><td class="idx">${m}</td><td>${fmt(xm)}</td><td>${fmt(ys[m], 8)}</td><td>${fmt(v, 8)}</td>` +
          `<td>${Math.abs(v - ys[m]).toExponential(2)}</td><td class="${ok ? "ok" : "mal"}">${ok ? "✔ Sí" : "✘ No"}</td></tr>`;
  });
  h3 += `</tbody></table>`;
  $("pruebaNodos").innerHTML = h3;

  // Prueba 4: comparar con Newton y Neville
  const vL = polyEval(coef, t);
  const vN = newtonDD(xs, ys, t);
  const vV = neville(xs, ys, t);
  const filas = [
    ["Lagrange (polinomio expandido)", vL, null],
    ["Diferencias divididas de Newton", vN, coinciden(vL, vN)],
    ["Algoritmo de Neville", vV, coinciden(vL, vV)],
  ];
  let h4 = `<table class="tabla-res"><thead><tr><th>Método</th><th>Valor en \\(x = ${fmt(t)}\\)</th><th>Diferencia con Lagrange</th><th>¿Coincide?</th></tr></thead><tbody>`;
  filas.forEach(([nombre, v, ok]) => {
    if (ok === false) todoOk = false;
    h4 += `<tr><td class="idx">${nombre}</td><td>${fmt(v, 8)}</td>` +
          `<td>${ok === null ? "—" : Math.abs(v - vL).toExponential(2)}</td>` +
          `<td class="${ok === null ? "" : ok ? "ok" : "mal"}">${ok === null ? "Referencia" : ok ? "✔ Sí" : "✘ No"}</td></tr>`;
  });
  h4 += `</tbody></table>`;
  if (x === null) h4 += `<p class="ayuda">Como no indicaste un valor de x, la comparación se hizo en x = ${fmt(t)}.</p>`;
  $("pruebaMetodos").innerHTML = h4;

  const v = $("veredicto");
  v.classList.toggle("mal", !todoOk);
  v.textContent = todoOk
    ? `✔ Comprobación correcta: los polinomios base cumplen L_i(x_j) = δ_ij, suman 1, el polinomio de grado ${n} pasa por los ${n + 1} puntos y coincide con Newton y Neville.`
    : "✘ Alguna prueba no coincide. Revisa los datos ingresados (puede haber un error de digitación o de redondeo).";
}

/* ---------- Flujo principal ---------- */

function calcular() {
  ocultarError();
  try {
    const { xs, ys, x } = leerPuntos();
    const bases = polinomiosBase(xs);

    dibujarBases(xs, bases);
    const coef = dibujarPolinomio(xs, ys, bases);
    dibujarEvaluacion(xs, ys, bases, x, coef);
    dibujarComprobacion(xs, ys, bases, coef, x);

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