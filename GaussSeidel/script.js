/* ============================================================
   Método de Gauss-Seidel
   Iteración 1 (Jacobi):
     x_i^(1) = ( b_i - Σ_{j≠i} a_ij x_j^(0) ) / a_ii
   Iteraciones k ≥ 2 (Gauss-Seidel):
     x_i^(k) = ( b_i - Σ_{j<i} a_ij x_j^(k) - Σ_{j>i} a_ij x_j^(k-1) ) / a_ii
   ============================================================ */

const MAX_N = 8;
const MAX_ITER_LIMITE = 500;
const LIMITE_DIVERGENCIA = 1e12;
const VERDE = "#00843d";

const $ = (id) => document.getElementById(id);
const inputN = $("tamano");
const cuerpoMatriz = $("tablaMatriz").querySelector("tbody");
const contIniciales = $("valoresIniciales");
const mensajeError = $("mensajeError");

let ultimo = null; // datos del último cálculo (para el procedimiento)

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
  if (!isFinite(n)) return n > 0 ? "\\infty" : n < 0 ? "-\\infty" : "\\text{NaN}";
  if (Math.abs(n) < 1e-12) return "0";
  return parseFloat(n.toFixed(dec)).toString();
}

function tex(n) {
  const s = fmt(n);
  return n < 0 ? `(${s})` : s;
}

// Versión de fmt para texto plano (tablas HTML)
function num(n, dec = 6) {
  if (!isFinite(n)) return isNaN(n) ? "NaN" : n > 0 ? "∞" : "-∞";
  return fmt(n, dec);
}

function fmtError(e) {
  if (e === null || e === undefined) return "—";
  if (e === 0) return "0";
  if (!isFinite(e)) return "∞";
  return e < 1e-4 ? e.toExponential(2) : fmt(e, 6);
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

function typeset(elemento) {
  if (window.MathJax && MathJax.typesetPromise) {
    MathJax.typesetPromise([elemento]).catch(() => {});
  }
}

function verde(s) {
  return `\\color{${VERDE}}{${s}}`;
}

/* ---------- Tablas de entrada ---------- */

function leerN() {
  const n = parseInt(inputN.value, 10);
  if (!Number.isInteger(n) || n < 2 || n > MAX_N) return null;
  return n;
}

function leerValoresActuales() {
  const filas = [...cuerpoMatriz.querySelectorAll("tr")];
  const A = [];
  const b = [];
  filas.forEach((tr) => {
    const ins = [...tr.querySelectorAll("input")];
    A.push(ins.slice(0, -1).map((i) => i.value));
    b.push(ins[ins.length - 1].value);
  });
  const x0 = [...contIniciales.querySelectorAll("input")].map((i) => i.value);
  return { A, b, x0 };
}

function generarTablas(previos = null) {
  const n = leerN();
  if (n === null) {
    mostrarError(`El número de ecuaciones debe ser un entero entre 2 y ${MAX_N}.`);
    return false;
  }
  ocultarError();

  const prev = previos || leerValoresActuales();

  let cab = `<tr><th>Ecuación</th>`;
  for (let j = 0; j < n; j++) cab += `<th>x<sub>${j + 1}</sub></th>`;
  cab += `<th>b</th></tr>`;
  $("cabeceraMatriz").innerHTML = cab;

  cuerpoMatriz.innerHTML = "";
  for (let i = 0; i < n; i++) {
    const tr = document.createElement("tr");
    let celdas = `<td>${i + 1}</td>`;
    for (let j = 0; j < n; j++) {
      celdas += `<td><input type="text" inputmode="decimal" placeholder="a${i + 1}${j + 1}"></td>`;
    }
    celdas += `<td><input type="text" inputmode="decimal" placeholder="b${i + 1}"></td>`;
    tr.innerHTML = celdas;
    const ins = tr.querySelectorAll("input");
    for (let j = 0; j < n; j++) {
      if (prev.A[i] && prev.A[i][j] !== undefined) ins[j].value = prev.A[i][j];
    }
    if (prev.b[i] !== undefined) ins[n].value = prev.b[i];
    cuerpoMatriz.appendChild(tr);
  }

  contIniciales.innerHTML = "";
  for (let i = 0; i < n; i++) {
    const div = document.createElement("div");
    div.className = "ini";
    div.innerHTML = `<span>x<sub>${i + 1}</sub><sup>(0)</sup> =</span><input type="text" inputmode="decimal">`;
    div.querySelector("input").value = prev.x0[i] !== undefined && prev.x0[i] !== "" ? prev.x0[i] : "0";
    contIniciales.appendChild(div);
  }

  const lista = Array.from({ length: n }, (_, i) => `x${subindice(i + 1)}`).join(", ");
  $("ayudaTamano").textContent = `Sistema de ${n}×${n}: incógnitas ${lista}`;
  return true;
}

function leerSistema() {
  const n = leerN();
  if (n === null) throw new Error(`El número de ecuaciones debe ser un entero entre 2 y ${MAX_N}.`);
  const filas = [...cuerpoMatriz.querySelectorAll("tr")];
  const A = [];
  const b = [];
  for (let i = 0; i < n; i++) {
    const ins = filas[i].querySelectorAll("input");
    const fila = [];
    for (let j = 0; j < n; j++) {
      const v = leerNumero(ins[j].value);
      if (isNaN(v)) throw new Error(`Revisa el coeficiente a${subindice(i + 1)}${subindice(j + 1)}: escribe un valor numérico.`);
      fila.push(v);
    }
    const bi = leerNumero(ins[n].value);
    if (isNaN(bi)) throw new Error(`Revisa el término independiente b${subindice(i + 1)}: escribe un valor numérico.`);
    A.push(fila);
    b.push(bi);
  }
  for (let i = 0; i < n; i++) {
    if (Math.abs(A[i][i]) < 1e-12) {
      throw new Error(`El elemento diagonal a${subindice(i + 1)}${subindice(i + 1)} es 0. Gauss-Seidel divide entre a${subindice(i + 1)}${subindice(i + 1)}: reordena las ecuaciones (intercambia filas) para que la diagonal no tenga ceros.`);
    }
  }
  const x0 = [];
  const campos = contIniciales.querySelectorAll("input");
  for (let i = 0; i < n; i++) {
    const v = leerNumero(campos[i].value);
    if (isNaN(v)) throw new Error(`Revisa la aproximación inicial x${subindice(i + 1)}⁽⁰⁾: escribe un valor numérico.`);
    x0.push(v);
  }
  const tol = leerNumero($("tol").value);
  if (isNaN(tol) || tol <= 0) throw new Error("La tolerancia debe ser un número positivo (por ejemplo 0.0001).");
  const maxIter = parseInt($("maxIter").value, 10);
  if (!Number.isInteger(maxIter) || maxIter < 1 || maxIter > MAX_ITER_LIMITE) {
    throw new Error(`El máximo de iteraciones debe ser un entero entre 1 y ${MAX_ITER_LIMITE}.`);
  }
  const tipo = $("tipoError").value;
  return { A, b, x0, tol, maxIter, tipo };
}

/* ---------- Cálculo ---------- */

function normaInf(v) {
  return v.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
}

function calcularErrores(xNuevo, xViejo, tipo) {
  return xNuevo.map((v, i) => {
    const d = Math.abs(v - xViejo[i]);
    if (tipo === "abs") return d;
    if (Math.abs(v) < 1e-12) return d === 0 ? 0 : Infinity;
    return (d / Math.abs(v)) * 100;
  });
}

// ¿Qué fórmula se usa en la iteración k?
function metodoDe(k) {
  return k === 1 ? "jacobi" : "gs";
}

// Para calcular x_i en la iteración k: ¿x_j se toma de la iteración k (nuevo) o k-1 (anterior)?
function usaNuevo(k, i, j) {
  return metodoDe(k) === "gs" && j < i;
}

// Iteración 1 con Jacobi; desde la 2 con Gauss-Seidel.
// soloJacobi = true resuelve todo con Jacobi (se usa en la comprobación).
function resolver(A, b, x0, tol, maxIter, tipo, soloJacobi = false) {
  const n = A.length;
  const iters = [{ k: 0, x: x0.slice(), errs: null, err: null }];
  let x = x0.slice();
  let estado = "maxiter";

  for (let k = 1; k <= maxIter; k++) {
    const gs = !soloJacobi && metodoDe(k) === "gs";
    const xn = x.slice();
    for (let i = 0; i < n; i++) {
      let s = b[i];
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const valor = gs && j < i ? xn[j] : x[j];
        s -= A[i][j] * valor;
      }
      xn[i] = s / A[i][i];
    }
    const errs = calcularErrores(xn, x, tipo);
    const err = Math.max(...errs);
    iters.push({ k, x: xn, errs, err });
    x = xn;

    if (!xn.every(isFinite) || normaInf(xn) > LIMITE_DIVERGENCIA) {
      estado = "diverge";
      break;
    }
    if (err < tol) {
      estado = "converge";
      break;
    }
  }
  return { iters, estado };
}

// Eliminación de Gauss con pivoteo parcial. Devuelve null si la matriz es singular.
function resolverGauss(A, b) {
  const n = A.length;
  const M = A.map((f, i) => [...f, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-12) return null;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j];
    x[i] = s / M[i][i];
  }
  return x;
}

/* ---------- LaTeX auxiliar ---------- */

function ecuacionTex(A, i) {
  let s = "";
  let primero = true;
  A[i].forEach((a, j) => {
    if (Math.abs(a) < 1e-12) return;
    const abs = Math.abs(a);
    const coef = Math.abs(abs - 1) < 1e-12 ? "" : fmt(abs);
    if (primero) s += `${a < 0 ? "-" : ""}${coef}x_{${j + 1}}`;
    else s += ` ${a < 0 ? "-" : "+"} ${coef}x_{${j + 1}}`;
    primero = false;
  });
  return s === "" ? "0" : s;
}

// Numerador simbólico b_i - Σ a_ij x_j^{(sup)}.
// sup(j) devuelve el superíndice (o null para no ponerlo); resaltar(j) indica si va en verde.
function numeradorSimb(A, b, i, sup, resaltar = () => false) {
  let s = fmt(b[i]);
  A[i].forEach((a, j) => {
    if (j === i || Math.abs(a) < 1e-12) return;
    const signo = a < 0 ? "+" : "-";
    const abs = Math.abs(a);
    const coef = Math.abs(abs - 1) < 1e-12 ? "" : fmt(abs);
    const sp = sup(j);
    let variable = sp === null ? `x_{${j + 1}}` : `x_{${j + 1}}^{(${sp})}`;
    if (resaltar(j)) variable = verde(variable);
    s += ` ${signo} ${coef}${variable}`;
  });
  return s;
}

// Numerador con los valores sustituidos.
function numeradorSust(A, b, i, valor, resaltar = () => false) {
  let s = fmt(b[i]);
  A[i].forEach((a, j) => {
    if (j === i || Math.abs(a) < 1e-12) return;
    const signo = a < 0 ? "+" : "-";
    const v = resaltar(j) ? verde(tex(valor(j))) : tex(valor(j));
    s += ` ${signo} ${fmt(Math.abs(a))}\\cdot${v}`;
  });
  return s;
}

/* ---------- Presentación ---------- */

function dibujarSistema(A, b) {
  const n = A.length;
  const lineas = [];
  for (let i = 0; i < n; i++) lineas.push(`${ecuacionTex(A, i)} &= ${fmt(b[i])}`);
  $("sistemaTex").innerHTML = `\\[ \\begin{aligned} ${lineas.join(" \\\\ ")} \\end{aligned} \\]`;

  let todas = true;
  let h = `<table class="tabla-res"><thead><tr><th>Fila</th><th>\\(|a_{ii}|\\)</th><th>\\(\\sum_{j\\ne i}|a_{ij}|\\)</th><th>¿\\(|a_{ii}| >\\sum\\)?</th></tr></thead><tbody>`;
  for (let i = 0; i < n; i++) {
    const diag = Math.abs(A[i][i]);
    const resto = A[i].reduce((s, a, j) => (j === i ? s : s + Math.abs(a)), 0);
    const ok = diag > resto;
    if (!ok) todas = false;
    h += `<tr><td class="idx">${i + 1}</td><td>${num(diag)}</td><td>${num(resto)}</td><td class="${ok ? "ok" : "mal"}">${ok ? "✔ Sí" : "✘ No"}</td></tr>`;
  }
  h += `</tbody></table>`;
  $("tablaDominancia").innerHTML = h;

  $("mensajeDominancia").innerHTML = todas
    ? `<div class="veredicto">✔ La matriz es estrictamente diagonal dominante: Gauss-Seidel converge para cualquier aproximación inicial.</div>`
    : `<p class="nota">La matriz <strong>no</strong> es estrictamente diagonal dominante. Esta condición es suficiente, no necesaria: el método puede converger de todas formas, pero no está garantizado. Si no converge, prueba reordenando las ecuaciones.</p>`;
}

function dibujarFormulas(A, b) {
  const n = A.length;
  const despeje = [];
  const jac = [];
  const gs = [];
  for (let i = 0; i < n; i++) {
    const den = fmt(A[i][i]);
    despeje.push(`x_{${i + 1}} &= \\dfrac{${numeradorSimb(A, b, i, () => null)}}{${den}}`);
    jac.push(`x_{${i + 1}}^{(1)} &= \\dfrac{${numeradorSimb(A, b, i, () => "0")}}{${den}}`);
    gs.push(`x_{${i + 1}}^{(k)} &= \\dfrac{${numeradorSimb(A, b, i, (j) => (j < i ? "k" : "k-1"), (j) => j < i)}}{${den}}`);
  }
  const bloque = (l) => `\\[ \\begin{aligned} ${l.join(" \\\\[6pt] ")} \\end{aligned} \\]`;
  $("despejeTex").innerHTML = bloque(despeje);
  $("formulaJacobiTex").innerHTML = bloque(jac);
  $("formulaGSTex").innerHTML = bloque(gs);
}

function dibujarIteraciones(iters, estado) {
  const n = iters[0].x.length;
  let h = `<table class="tabla-res"><thead><tr><th>k</th><th>Fórmula</th>`;
  for (let i = 0; i < n; i++) h += `<th>x<sub>${i + 1}</sub><sup>(k)</sup></th>`;
  for (let i = 0; i < n; i++) h += `<th>E<sub>${i + 1}</sub></th>`;
  h += `<th>E<sub>máx</sub></th></tr></thead><tbody>`;
  iters.forEach((it, idx) => {
    const ultima = idx === iters.length - 1 && estado === "converge";
    const clase = `num ${ultima ? "final" : ""}`;
    const formula = it.k === 0 ? "Inicial" : metodoDe(it.k) === "jacobi" ? "Jacobi" : "Gauss-Seidel";
    h += `<tr><td class="idx">${it.k}</td><td>${formula}</td>`;
    it.x.forEach((v) => (h += `<td class="${clase}">${num(v)}</td>`));
    for (let i = 0; i < n; i++) h += `<td class="${clase}">${it.errs ? fmtError(it.errs[i]) : "—"}</td>`;
    h += `<td class="${clase}">${it.errs ? fmtError(it.err) : "—"}</td></tr>`;
  });
  h += `</tbody></table>`;
  $("tablaIteraciones").innerHTML = h;
}

// Cálculo completo de la iteración k (HTML con LaTeX).
function detalleIteracion(k) {
  const { A, b, res, tipo, tol } = ultimo;
  const n = A.length;
  const prev = res.iters[k - 1].x;
  const nuevo = res.iters[k].x;
  const esGS = metodoDe(k) === "gs";

  let html = "";
  if (esGS) {
    html += `<p class="ayuda">Fórmula de <strong>Gauss-Seidel</strong>: cada incógnita usa los valores nuevos ya calculados en esta iteración ` +
      `(en verde) y los de la iteración ${k - 1} para las que faltan. Valores de la iteración ${k - 1}: ` +
      `\\( ${prev.map((v, i) => `x_{${i + 1}}^{(${k - 1})} = ${fmt(v)}`).join(",\\; ")} \\)</p>`;
  } else {
    html += `<p class="ayuda">Fórmula de <strong>Jacobi</strong>: todas las incógnitas se calculan con la aproximación inicial ` +
      `\\( ${prev.map((v, i) => `x_{${i + 1}}^{(0)} = ${fmt(v)}`).join(",\\; ")} \\)</p>`;
  }

  html += `<div class="grupo-paso"><div class="titulo">Cálculo de \\(\\mathbf{x}^{(${k})}\\)</div>`;
  for (let i = 0; i < n; i++) {
    const resaltar = (j) => usaNuevo(k, i, j);
    const sup = (j) => (resaltar(j) ? String(k) : String(k - 1));
    const valor = (j) => (resaltar(j) ? nuevo[j] : prev[j]);
    let numerador = b[i];
    for (let j = 0; j < n; j++) if (j !== i) numerador -= A[i][j] * valor(j);
    const den = fmt(A[i][i]);
    html += `<div class="paso">\\[ \\begin{aligned} x_{${i + 1}}^{(${k})} ` +
      `&= \\dfrac{${numeradorSimb(A, b, i, sup, resaltar)}}{${den}} \\\\[4pt] ` +
      `&= \\dfrac{${numeradorSust(A, b, i, valor, resaltar)}}{${den}} \\\\[4pt] ` +
      `&= \\dfrac{${fmt(numerador)}}{${den}} = \\mathbf{${fmt(nuevo[i])}} \\end{aligned} \\]</div>`;
  }
  html += `</div>`;

  const errs = res.iters[k].errs;
  const unidad = tipo === "rel" ? "\\,\\%" : "";
  html += `<div class="grupo-paso"><div class="titulo">Errores de la iteración ${k}</div>`;
  for (let i = 0; i < n; i++) {
    const dif = Math.abs(nuevo[i] - prev[i]);
    if (tipo === "abs") {
      html += `<div class="paso">\\[ E_{${i + 1}} = |x_{${i + 1}}^{(${k})} - x_{${i + 1}}^{(${k - 1})}| = |${fmt(nuevo[i])} - ${tex(prev[i])}| = \\mathbf{${fmtError(errs[i]).replace("∞", "\\infty")}} \\]</div>`;
    } else {
      html += `<div class="paso">\\[ E_{${i + 1}} = \\left|\\dfrac{x_{${i + 1}}^{(${k})} - x_{${i + 1}}^{(${k - 1})}}{x_{${i + 1}}^{(${k})}}\\right|\\cdot 100 = \\left|\\dfrac{${fmt(nuevo[i])} - ${tex(prev[i])}}{${fmt(nuevo[i])}}\\right|\\cdot 100 = \\dfrac{${fmt(dif)}}{${fmt(Math.abs(nuevo[i]))}}\\cdot 100 = \\mathbf{${fmtError(errs[i]).replace("∞", "\\infty")}${unidad}} \\]</div>`;
    }
  }
  const emax = res.iters[k].err;
  const eTex = fmtError(emax).replace("∞", "\\infty");
  const tolTexto = fmt(tol, 10);
  const decision = emax < tol
    ? `${eTex}${unidad} < ${tolTexto}${unidad} \\;\\Rightarrow\\; \\text{se detiene}`
    : `${eTex}${unidad} \\ge ${tolTexto}${unidad} \\;\\Rightarrow\\; \\text{continúa}`;
  html += `<div class="paso">\\[ E_{\\max} = \\max\\{${errs.map((_, i) => `E_{${i + 1}}`).join(", ")}\\} = ${decision} \\]</div></div>`;
  return html;
}

// Crea un bloque desplegable por iteración. El contenido se genera al abrirlo (más rápido con muchas iteraciones).
function dibujarProcedimiento(iters, estado) {
  const cont = $("procedimiento");
  cont.innerHTML = "";
  const total = iters.length - 1;
  for (let k = 1; k <= total; k++) {
    const det = document.createElement("details");
    det.className = "iteracion";
    const formula = metodoDe(k) === "jacobi" ? "fórmula de Jacobi" : "fórmula de Gauss-Seidel";
    const fin = k === total && estado === "converge" ? " · cumple la tolerancia ✔" : "";
    det.innerHTML = `<summary>Iteración ${k} <span class="tipo-formula">${formula}</span>${fin}</summary><div class="cuerpo-iteracion"></div>`;
    det.addEventListener("toggle", () => {
      if (det.open && !det.dataset.listo) llenarIteracion(det, k, true);
    });
    cont.appendChild(det);
  }
  // Abiertas al inicio: la 1 (Jacobi), la 2 (primera de Gauss-Seidel) y la última
  [1, 2, total].forEach((k) => {
    const det = cont.children[k - 1];
    if (det && !det.dataset.listo) {
      llenarIteracion(det, k, false);
      det.open = true;
    }
  });
}

function llenarIteracion(det, k, conTypeset) {
  const cuerpo = det.querySelector(".cuerpo-iteracion");
  cuerpo.innerHTML = detalleIteracion(k);
  det.dataset.listo = "1";
  if (conTypeset) typeset(cuerpo);
}

function dibujarSolucion(res, tol, tipo) {
  const { iters, estado } = res;
  const ult = iters[iters.length - 1];
  const unidad = tipo === "rel" ? " %" : "";

  let estadoHtml;
  if (estado === "converge") {
    estadoHtml = `<div class="veredicto">✔ Convergió en <strong>${ult.k}</strong> iteraciones (1 con Jacobi y ${ult.k - 1} con Gauss-Seidel). Error final (E<sub>máx</sub>): ${fmtError(ult.err)}${unidad} (tolerancia ${fmt(tol, 10)}${unidad}).</div>`;
  } else if (estado === "maxiter") {
    estadoHtml = `<p class="nota">Se alcanzó el máximo de iteraciones (${ult.k}) sin llegar a la tolerancia. Último error (E<sub>máx</sub>): ${fmtError(ult.err)}${unidad}. Puedes aumentar el máximo de iteraciones o revisar si el sistema converge. Lo que se muestra es la última aproximación, no la solución final.</p>`;
  } else {
    estadoHtml = `<p class="error">El método <strong>diverge</strong>: los valores crecen sin límite. Revisa el orden de las ecuaciones (la diagonal debería ser dominante) o los datos ingresados.</p>`;
  }
  $("solucionEstado").innerHTML = estadoHtml;

  const lineas = ult.x.map((v, i) => `x_{${i + 1}} &\\approx ${fmt(v, 6)}`);
  $("solucionTex").innerHTML = `\\[ \\begin{aligned} ${lineas.join(" \\\\ ")} \\end{aligned} \\]`;
  $("solucionTex").hidden = estado === "diverge";
}

function dibujarComprobacion(A, b, res, x0, tol, maxIter, tipo) {
  const n = A.length;
  const { iters, estado } = res;
  const x = iters[iters.length - 1].x;
  let todoOk = true;

  const tolAbs = tipo === "abs" ? tol : (tol / 100) * Math.max(normaInf(x), 1e-9);
  const umbralX = Math.max(100 * tolAbs, 1e-9);

  // Prueba 1: residuos
  let h1 = `<table class="tabla-res"><thead><tr><th>Ecuación</th><th>\\(\\sum a_{ij}x_j\\)</th><th>\\(b_i\\)</th><th>Residuo \\(|b_i - \\sum a_{ij}x_j|\\)</th><th>¿Cumple?</th></tr></thead><tbody>`;
  for (let i = 0; i < n; i++) {
    let lado = 0;
    for (let j = 0; j < n; j++) lado += A[i][j] * x[j];
    const resid = Math.abs(b[i] - lado);
    const sumaFila = A[i].reduce((s, a) => s + Math.abs(a), 0);
    const ok = isFinite(resid) && resid <= umbralX * sumaFila;
    if (!ok) todoOk = false;
    h1 += `<tr><td class="idx">${i + 1}</td><td>${num(lado, 8)}</td><td>${num(b[i], 8)}</td><td>${isFinite(resid) ? resid.toExponential(2) : "∞"}</td><td class="${ok ? "ok" : "mal"}">${ok ? "✔ Sí" : "✘ No"}</td></tr>`;
  }
  h1 += `</tbody></table>`;
  $("pruebaResiduo").innerHTML = h1;

  // Prueba 2: solución exacta con Gauss
  const exacta = resolverGauss(A, b);
  let h2;
  if (exacta === null) {
    h2 = `<p class="nota">La matriz es singular (determinante 0): el sistema no tiene solución única, así que no hay una solución exacta con la que comparar.</p>`;
    todoOk = false;
  } else {
    h2 = `<table class="tabla-res"><thead><tr><th>Incógnita</th><th>Gauss-Seidel</th><th>Exacta (Gauss)</th><th>Diferencia</th><th>¿Coincide?</th></tr></thead><tbody>`;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(x[i] - exacta[i]);
      const ok = isFinite(d) && d <= umbralX * Math.max(1, Math.abs(exacta[i]));
      if (!ok) todoOk = false;
      h2 += `<tr><td class="idx">x<sub>${i + 1}</sub></td><td>${num(x[i], 8)}</td><td>${num(exacta[i], 8)}</td><td>${isFinite(d) ? d.toExponential(2) : "∞"}</td><td class="${ok ? "ok" : "mal"}">${ok ? "✔ Sí" : "✘ No"}</td></tr>`;
    }
    h2 += `</tbody></table>`;
  }
  $("pruebaExacta").innerHTML = h2;

  // Prueba 3: mismo sistema solo con Jacobi
  const jac = resolver(A, b, x0, tol, maxIter, tipo, true);
  const xj = jac.iters[jac.iters.length - 1].x;
  const nombreEstado = (e) => (e === "converge" ? "Convergió" : e === "diverge" ? "Diverge" : "No llegó a la tolerancia");
  let h3 = `<table class="tabla-res"><thead><tr><th>Método</th><th>Iteraciones</th><th>Estado</th>`;
  for (let i = 0; i < n; i++) h3 += `<th>x<sub>${i + 1}</sub></th>`;
  h3 += `</tr></thead><tbody>`;
  [["Gauss-Seidel (iteración 1 con Jacobi)", res, x], ["Solo Jacobi", jac, xj]].forEach(([nombre, r, xs]) => {
    h3 += `<tr><td class="idx">${nombre}</td><td>${r.iters.length - 1}</td><td class="${r.estado === "converge" ? "ok" : "mal"}">${nombreEstado(r.estado)}</td>`;
    xs.forEach((v) => (h3 += `<td>${num(v, 6)}</td>`));
    h3 += `</tr>`;
  });
  h3 += `</tbody></table>`;
  if (estado === "converge" && jac.estado === "converge") {
    const dif = (jac.iters.length - 1) - (res.iters.length - 1);
    h3 += `<p class="ayuda">${dif > 0
      ? `Gauss-Seidel necesitó ${dif} iteración(es) menos que Jacobi para llegar a la misma tolerancia.`
      : dif === 0 ? "Ambos métodos necesitaron el mismo número de iteraciones." : `En este sistema Jacobi necesitó ${-dif} iteración(es) menos.`}</p>`;
  }
  $("pruebaJacobi").innerHTML = h3;

  const v = $("veredicto");
  if (estado !== "converge") {
    v.classList.add("mal");
    v.textContent = "✘ El método no convergió, por eso la última aproximación no satisface el sistema. Esta comprobación sirve justamente para detectarlo.";
  } else if (todoOk) {
    v.classList.remove("mal");
    v.textContent = "✔ Comprobación correcta: la solución satisface las ecuaciones (residuos mínimos) y coincide con la solución exacta dentro de la tolerancia.";
  } else {
    v.classList.add("mal");
    v.textContent = "✘ La solución no coincide con la exacta dentro de lo esperado. Prueba con una tolerancia menor o más iteraciones, o revisa los datos ingresados.";
  }
}

/* ---------- Flujo principal ---------- */

function calcular() {
  ocultarError();
  try {
    const { A, b, x0, tol, maxIter, tipo } = leerSistema();
    const res = resolver(A, b, x0, tol, maxIter, tipo);
    ultimo = { A, b, res, tipo, tol };

    dibujarSistema(A, b);
    dibujarFormulas(A, b);
    dibujarIteraciones(res.iters, res.estado);
    dibujarProcedimiento(res.iters, res.estado);
    dibujarSolucion(res, tol, tipo);
    dibujarComprobacion(A, b, res, x0, tol, maxIter, tipo);

    $("resultados").hidden = false;
    typeset($("resultados"));
    $("resultados").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (e) {
    $("resultados").hidden = true;
    mostrarError(e.message);
  }
}

function cargarEjemplo() {
  inputN.value = 3;
  generarTablas({
    A: [["4", "-1", "1"], ["4", "-8", "1"], ["-2", "1", "5"]],
    b: ["7", "-21", "15"],
    x0: ["0", "0", "0"],
  });
  $("tol").value = "0.0001";
  $("maxIter").value = 50;
  $("tipoError").value = "abs";
  ocultarError();
}

function limpiar() {
  cuerpoMatriz.querySelectorAll("input").forEach((i) => (i.value = ""));
  contIniciales.querySelectorAll("input").forEach((i) => (i.value = "0"));
  $("resultados").hidden = true;
  ocultarError();
}

function expandirTodas(abrir) {
  const pendientes = [];
  $("procedimiento").querySelectorAll("details").forEach((det, idx) => {
    if (abrir && !det.dataset.listo) {
      llenarIteracion(det, idx + 1, false);
      pendientes.push(det);
    }
    det.open = abrir;
  });
  if (pendientes.length) typeset($("procedimiento"));
}

/* ---------- Eventos ---------- */

$("btnGenerar").addEventListener("click", () => generarTablas());
inputN.addEventListener("input", () => { if (leerN() !== null) generarTablas(); });
$("btnCalcular").addEventListener("click", calcular);
$("btnEjemplo").addEventListener("click", cargarEjemplo);
$("btnLimpiar").addEventListener("click", limpiar);
$("btnExpandir").addEventListener("click", () => expandirTodas(true));
$("btnContraer").addEventListener("click", () => expandirTodas(false));
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.tagName === "INPUT") calcular();
});

// Estado inicial: sistema 3×3 (x₁, x₂, x₃)
generarTablas();
