/* ============================================================
   Integración numérica · Regla del Trapecio
   Simple:     ∫ f ≈ (b - a)/2 · [f(a) + f(b)]
   Compuesta:  ∫ f ≈ h/2 · [f(x0) + 2 Σ f(xi) + f(xn)],  h = (b - a)/n
   ============================================================ */

const MAX_N = 1000;
const MAX_PUNTOS = 100;

const $ = (id) => document.getElementById(id);
const mensajeError = $("mensajeError");
const cuerpoEntrada = $("tablaEntrada").querySelector("tbody");

let modo = "funcion"; // "funcion" o "tabla"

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
  if (!isFinite(n)) return isNaN(n) ? "NaN" : n > 0 ? "∞" : "-∞";
  if (Math.abs(n) < 1e-12) return "0";
  return parseFloat(n.toFixed(dec)).toString();
}

function tex(n, dec = 6) {
  const s = fmt(n, dec);
  return n < 0 ? `(${s})` : s;
}

function fmtExp(n) {
  if (!isFinite(n)) return "∞";
  if (n === 0) return "0";
  return Math.abs(n) < 1e-4 ? n.toExponential(2) : fmt(n, 8);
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

// Escapa texto para mostrarlo dentro de HTML
function escaparHtml(s) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

/* ---------- Lector de funciones f(x) ----------
   Acepta texto escrito a mano (sqrt(x), exp(x), pi) o con el teclado matemático (√(x), e^(x), π, ×, ÷, x²).
   Gramática:
     expr    = termino (('+' | '-') termino)*
     termino = unario (('*' | '/') unario | unario implícito)*
     unario  = ('-' | '+') unario | potencia
     potencia= primario ('^' unario)?
     primario= número | constante | x | función ['('] expr [')'] | '(' expr ')'
   Se construye un árbol que sirve para evaluar f(x) y para escribirla en notación matemática (LaTeX).
*/

const FUNCIONES = {
  sin: { f: Math.sin, tex: "\\sin" }, sen: { f: Math.sin, tex: "\\sin" },
  cos: { f: Math.cos, tex: "\\cos" }, tan: { f: Math.tan, tex: "\\tan" }, tg: { f: Math.tan, tex: "\\tan" },
  asin: { f: Math.asin, tex: "\\arcsin" }, arcsin: { f: Math.asin, tex: "\\arcsin" }, arcsen: { f: Math.asin, tex: "\\arcsin" },
  acos: { f: Math.acos, tex: "\\arccos" }, arccos: { f: Math.acos, tex: "\\arccos" },
  atan: { f: Math.atan, tex: "\\arctan" }, arctan: { f: Math.atan, tex: "\\arctan" }, arctg: { f: Math.atan, tex: "\\arctan" },
  sinh: { f: Math.sinh, tex: "\\sinh" }, senh: { f: Math.sinh, tex: "\\sinh" },
  cosh: { f: Math.cosh, tex: "\\cosh" }, tanh: { f: Math.tanh, tex: "\\tanh" },
  exp: { f: Math.exp, tipo: "exp" },
  ln: { f: Math.log, tex: "\\ln" },
  log: { f: Math.log10, tex: "\\log_{10}" },
  sqrt: { f: Math.sqrt, tipo: "raiz" }, raiz: { f: Math.sqrt, tipo: "raiz" },
  cbrt: { f: Math.cbrt, tipo: "raiz3" },
  abs: { f: Math.abs, tipo: "abs" },
};
const CONSTANTES = { pi: { v: Math.PI, tex: "\\pi" }, e: { v: Math.E, tex: "e" } };
const NOMBRES = [...Object.keys(FUNCIONES), ...Object.keys(CONSTANTES), "x"].sort((a, b) => b.length - a.length);

// Pasa los símbolos del teclado matemático a su forma de texto
function normalizar(texto) {
  return texto
    .replace(/\*\*/g, "^")
    .replace(/√/g, "sqrt").replace(/∛/g, "cbrt")
    .replace(/π/g, "pi")
    .replace(/[×·⋅]/g, "*").replace(/÷/g, "/").replace(/[−–]/g, "-")
    .replace(/²/g, "^2").replace(/³/g, "^3")
    .replace(/,/g, ".")
    .toLowerCase();
}

// Separa palabras pegadas como "sinx" o "2pix" en nombres conocidos ("sin", "x"), ("pi", "x")
function separarPalabra(palabra) {
  const partes = [];
  let resto = palabra;
  while (resto.length) {
    const nombre = NOMBRES.find((n) => resto.startsWith(n));
    if (!nombre) return null;
    partes.push(nombre);
    resto = resto.slice(nombre.length);
  }
  return partes;
}

function tokenizar(texto) {
  const src = normalizar(texto);
  const tokens = [];
  const re = /\s*(?:(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?)|([a-z]+)|([+\-*/^()]))/y;
  let pos = 0;
  while (pos < src.length) {
    if (/^\s*$/.test(src.slice(pos))) break;
    re.lastIndex = pos;
    const m = re.exec(src);
    if (!m) throw new Error(`Carácter no válido en la función: "${src.slice(pos).trim()[0]}".`);
    if (m[1] !== undefined) tokens.push({ tipo: "num", valor: parseFloat(m[1]), texto: m[1] });
    else if (m[2] !== undefined) {
      const partes = separarPalabra(m[2]);
      if (!partes) throw new Error(`"${m[2]}" no es una función ni una variable válida. La variable debe ser x.`);
      partes.forEach((p) => tokens.push({ tipo: "id", valor: p }));
    } else tokens.push({ tipo: "op", valor: m[3] });
    pos = re.lastIndex;
  }
  return tokens;
}

function analizar(texto) {
  if (texto.trim() === "") throw new Error("Escribe la función f(x).");
  const tokens = tokenizar(texto);
  let p = 0;
  const ver = () => tokens[p];
  const esOp = (v) => ver() && ver().tipo === "op" && ver().valor === v;
  const esperar = (v) => {
    if (!esOp(v)) throw new Error(`Falta "${v}" en la función.`);
    p++;
  };

  function expr() {
    let izq = termino();
    while (esOp("+") || esOp("-")) {
      const op = tokens[p++].valor;
      izq = { t: op === "+" ? "suma" : "resta", a: izq, b: termino() };
    }
    return izq;
  }
  function termino() {
    let izq = unario();
    for (;;) {
      if (esOp("*") || esOp("/")) {
        const op = tokens[p++].valor;
        izq = { t: op === "*" ? "mult" : "div", a: izq, b: unario() };
      } else if (ver() && (ver().tipo === "num" || ver().tipo === "id" || esOp("("))) {
        izq = { t: "mult", a: izq, b: potencia(), implicita: true }; // 2x, 3sin(x), (x+1)(x-1)
      } else break;
    }
    return izq;
  }
  function unario() {
    if (esOp("-")) { p++; return { t: "neg", a: unario() }; }
    if (esOp("+")) { p++; return unario(); }
    return potencia();
  }
  function potencia() {
    const base = primario();
    if (esOp("^")) {
      p++;
      return { t: "pot", a: base, b: unario() };
    }
    return base;
  }
  function primario() {
    const tk = ver();
    if (!tk) throw new Error("La función está incompleta.");
    if (tk.tipo === "num") { p++; return { t: "num", v: tk.valor, texto: tk.texto }; }
    if (tk.tipo === "id") {
      p++;
      if (tk.valor === "x") return { t: "x" };
      if (tk.valor in CONSTANTES) return { t: "const", nombre: tk.valor };
      if (tk.valor in FUNCIONES) {
        let arg;
        if (esOp("(")) {
          p++;
          arg = expr();
          esperar(")");
        } else {
          if (!ver()) throw new Error(`Falta el argumento de "${tk.valor}", por ejemplo ${tk.valor}(x).`);
          arg = potencia(); // permite √x o sen x
        }
        return { t: "func", nombre: tk.valor, a: arg };
      }
    }
    if (esOp("(")) {
      p++;
      const e = expr();
      esperar(")");
      return { t: "paren", a: e };
    }
    throw new Error(`Hay un "${tk.valor}" fuera de lugar en la función.`);
  }

  const arbol = expr();
  if (p < tokens.length) throw new Error(`Sobra "${tokens[p].valor}" en la función.`);
  return arbol;
}

// Árbol → función evaluable
function aFuncion(n) {
  switch (n.t) {
    case "num": { const v = n.v; return () => v; }
    case "x": return (x) => x;
    case "const": { const v = CONSTANTES[n.nombre].v; return () => v; }
    case "paren": return aFuncion(n.a);
    case "neg": { const a = aFuncion(n.a); return (x) => -a(x); }
    case "suma": { const a = aFuncion(n.a), b = aFuncion(n.b); return (x) => a(x) + b(x); }
    case "resta": { const a = aFuncion(n.a), b = aFuncion(n.b); return (x) => a(x) - b(x); }
    case "mult": { const a = aFuncion(n.a), b = aFuncion(n.b); return (x) => a(x) * b(x); }
    case "div": { const a = aFuncion(n.a), b = aFuncion(n.b); return (x) => a(x) / b(x); }
    case "pot": { const a = aFuncion(n.a), b = aFuncion(n.b); return (x) => Math.pow(a(x), b(x)); }
    case "func": { const fn = FUNCIONES[n.nombre].f, a = aFuncion(n.a); return (x) => fn(a(x)); }
  }
  throw new Error("Expresión no válida.");
}

function usaVariable(n) {
  if (n.t === "x") return true;
  return ["a", "b"].some((k) => n[k] && usaVariable(n[k]));
}

// Árbol → LaTeX (para mostrar la función como en el cuaderno)
const PRECEDENCIA = { suma: 1, resta: 1, neg: 2, mult: 3, div: 3, pot: 5, num: 6, x: 6, const: 6, paren: 6, func: 6 };

function sinParentesis(n) {
  return n.t === "paren" ? sinParentesis(n.a) : n;
}

function aLatex(n) {
  const envolver = (m, minimo) => {
    const s = aLatex(m);
    return PRECEDENCIA[m.t] < minimo ? `\\left(${s}\\right)` : s;
  };
  switch (n.t) {
    case "num": return n.texto.replace(/^\./, "0.");
    case "x": return "x";
    case "const": return CONSTANTES[n.nombre].tex;
    case "paren": return `\\left(${aLatex(n.a)}\\right)`;
    case "neg": return `-${envolver(n.a, 3)}`;
    case "suma": return `${aLatex(n.a)} + ${envolver(n.b, 2)}`;
    case "resta": return `${aLatex(n.a)} - ${envolver(n.b, 3)}`;
    case "mult": {
      const izq = envolver(n.a, 3);
      const der = envolver(n.b, 4);
      const sep = /^[\d.]/.test(der) ? " \\cdot "
        : n.a.t === "func" || n.b.t === "func" || (n.b.t === "pot" && n.a.t !== "num") ? " \\, " : " ";
      return `${izq}${sep}${der}`;
    }
    case "div": return `\\frac{${aLatex(sinParentesis(n.a))}}{${aLatex(sinParentesis(n.b))}}`;
    case "pot": {
      const base = n.a.t === "const" && n.a.nombre === "e" ? "e" : envolver(n.a, 6);
      return `${base}^{${aLatex(sinParentesis(n.b))}}`;
    }
    case "func": {
      const info = FUNCIONES[n.nombre];
      const arg = aLatex(sinParentesis(n.a));
      if (info.tipo === "raiz") return `\\sqrt{${arg}}`;
      if (info.tipo === "raiz3") return `\\sqrt[3]{${arg}}`;
      if (info.tipo === "abs") return `\\left|${arg}\\right|`;
      if (info.tipo === "exp") return `e^{${arg}}`;
      return `${info.tex}\\left(${arg}\\right)`;
    }
  }
  return "";
}

// Devuelve { f, usaX, latex } donde f(x) evalúa la expresión.
function compilar(texto) {
  const arbol = analizar(texto);
  return { f: aFuncion(arbol), usaX: usaVariable(arbol), latex: aLatex(arbol) };
}

// Evalúa límites como "pi/2", "π/2" o "1.5"
function leerLimite(texto, nombre) {
  if (texto.trim() === "") throw new Error(`Escribe el límite ${nombre}.`);
  let r;
  try {
    r = compilar(texto);
  } catch (e) {
    throw new Error(`El límite ${nombre} no es válido: ${e.message}`);
  }
  if (r.usaX) throw new Error(`El límite ${nombre} no puede contener x.`);
  const v = r.f(0);
  if (!isFinite(v)) throw new Error(`El límite ${nombre} no es un número válido.`);
  return v;
}

/* ---------- Entrada en modo tabla ---------- */

function leerNumPuntos() {
  const n = parseInt($("numPuntos").value, 10);
  if (!Number.isInteger(n) || n < 1 || n > MAX_PUNTOS) return null;
  return n;
}

function generarTablaEntrada(valoresPrevios = null) {
  const n = leerNumPuntos();
  if (n === null) {
    mostrarError(`El número de subintervalos debe ser un entero entre 1 y ${MAX_PUNTOS}.`);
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
      <td>${i}</td>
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

function cambiarModo(nuevo) {
  modo = nuevo;
  $("modoFuncion").classList.toggle("activo", modo === "funcion");
  $("modoTabla").classList.toggle("activo", modo === "tabla");
  $("panelFuncion").hidden = modo !== "funcion";
  $("panelTabla").hidden = modo !== "tabla";
  $("resultados").hidden = true;
  ocultarError();
}

/* ---------- Lectura de datos ---------- */

function leerDatosFuncion() {
  const texto = $("funcion").value;
  const { f } = compilar(texto);
  const a = leerLimite($("limA").value, "inferior a");
  const b = leerLimite($("limB").value, "superior b");
  if (a === b) throw new Error("Los límites a y b deben ser distintos.");
  const n = parseInt($("numN").value, 10);
  if (!Number.isInteger(n) || n < 1 || n > MAX_N) throw new Error(`El número de subintervalos n debe ser un entero entre 1 y ${MAX_N}.`);

  const h = (b - a) / n;
  const xs = [];
  const ys = [];
  for (let i = 0; i <= n; i++) {
    const x = i === n ? b : a + i * h;
    const y = f(x);
    if (!isFinite(y)) throw new Error(`f(x) no está definida (o es infinita) en x${subindice(i)} = ${fmt(x)}. Revisa la función o el intervalo.`);
    xs.push(x);
    ys.push(y);
  }
  return { f, texto, a, b, n, xs, ys };
}

function leerDatosTabla() {
  const filas = [...cuerpoEntrada.querySelectorAll("tr")];
  const xs = [];
  const ys = [];
  filas.forEach((tr, i) => {
    const ins = tr.querySelectorAll("input");
    const x = leerNumero(ins[0].value);
    const y = leerNumero(ins[1].value);
    if (isNaN(x) || isNaN(y)) {
      throw new Error(`Revisa la fila i = ${i}: escribe valores numéricos válidos para x${subindice(i)} y f(x${subindice(i)}).`);
    }
    xs.push(x);
    ys.push(y);
  });
  for (let i = 1; i < xs.length; i++) {
    if (!(xs[i] > xs[i - 1])) {
      throw new Error(`Los valores de x deben ir en orden creciente y sin repetirse: revisa x${subindice(i - 1)} y x${subindice(i)}.`);
    }
  }
  return { xs, ys, n: xs.length - 1, a: xs[0], b: xs[xs.length - 1] };
}

/* ---------- Cálculo ---------- */

function esUniforme(xs) {
  const h0 = xs[1] - xs[0];
  for (let i = 2; i < xs.length; i++) {
    if (Math.abs(xs[i] - xs[i - 1] - h0) > 1e-9 * Math.max(1, Math.abs(h0))) return false;
  }
  return true;
}

// Trapecio compuesto con nodos equiespaciados
function trapecioCompuesto(ys, h) {
  const n = ys.length - 1;
  let interior = 0;
  for (let i = 1; i < n; i++) interior += ys[i];
  const S = ys[0] + 2 * interior + ys[n];
  return { interior, S, I: (h / 2) * S };
}

// Áreas de cada trapecio (sirve con cualquier espaciado)
function areasTrapecios(xs, ys) {
  const areas = [];
  for (let i = 1; i < xs.length; i++) areas.push(((xs[i] - xs[i - 1]) / 2) * (ys[i - 1] + ys[i]));
  return areas;
}

function trapecioConN(f, a, b, n) {
  const h = (b - a) / n;
  const ys = [];
  for (let i = 0; i <= n; i++) ys.push(f(i === n ? b : a + i * h));
  return trapecioCompuesto(ys, h).I;
}

// Simpson adaptativo: valor de referencia de alta precisión
function simpsonAdaptativo(f, a, b, eps = 1e-11) {
  let evaluaciones = 0;
  let fiable = true;
  const ev = (x) => { evaluaciones++; return f(x); };
  function rec(a, b, fa, fb, fc, S, eps, prof) {
    const c = (a + b) / 2;
    const d = (a + c) / 2;
    const e = (c + b) / 2;
    const fd = ev(d);
    const fe = ev(e);
    const Sl = ((c - a) / 6) * (fa + 4 * fd + fc);
    const Sr = ((b - c) / 6) * (fc + 4 * fe + fb);
    const dif = Sl + Sr - S;
    if (!isFinite(dif)) { fiable = false; return Sl + Sr; }
    if (prof <= 0 || evaluaciones > 200000) {
      if (Math.abs(dif) > 15 * eps) fiable = false;
      return Sl + Sr + dif / 15;
    }
    if (Math.abs(dif) <= 15 * eps) return Sl + Sr + dif / 15;
    const epsHijo = Math.max(eps / 2, epsMin); // evita exigir más precisión que la de la máquina
    return rec(a, c, fa, fc, fd, Sl, epsHijo, prof - 1) + rec(c, b, fc, fb, fe, Sr, epsHijo, prof - 1);
  }
  const fa = ev(a);
  const fb = ev(b);
  const fc = ev((a + b) / 2);
  const S = ((b - a) / 6) * (fa + 4 * fc + fb);
  const epsMin = 1e-15 * Math.max(1, Math.abs(S));
  const valor = rec(a, b, fa, fb, fc, S, eps, 40);
  return { valor, fiable: fiable && isFinite(valor) };
}

// Derivada numérica (diferencia central)
function derivada(f, x) {
  const d = 1e-5 * Math.max(1, Math.abs(x));
  return (f(x + d) - f(x - d)) / (2 * d);
}

/* ---------- Presentación ---------- */

// Lista abreviada de términos para LaTeX
function listaTex(terminos, max = 8) {
  if (terminos.length <= max) return terminos.join(" + ");
  return [...terminos.slice(0, 3), "\\cdots", ...terminos.slice(-2)].join(" + ");
}

function dibujarResumen(datos, uniforme) {
  const { xs, n, a, b } = datos;
  let html = "";
  if (modo === "funcion") {
    html += `<p>Función: \\(f(x) = ${compilar(datos.texto).latex}\\) &nbsp; Intervalo: \\([${fmt(a)},\\, ${fmt(b)}]\\) &nbsp; Subintervalos: \\(n = ${n}\\)</p>`;
  } else {
    html += `<p>Datos tabulados: ${n + 1} puntos, de \\(x_0 = ${fmt(a)}\\) a \\(x_{${n}} = ${fmt(b)}\\) (\\(n = ${n}\\) subintervalos).</p>`;
  }
  $("datosResumen").innerHTML = html;

  if (uniforme) {
    const h = (b - a) / n;
    $("calculoH").innerHTML = modo === "funcion"
      ? `\\[ h = \\frac{b-a}{n} = \\frac{${fmt(b)} - ${tex(a)}}{${n}} = \\mathbf{${fmt(h, 8)}} \\]\\[ x_i = a + i\\,h = ${fmt(a)} + ${fmt(h, 8)}\\,i, \\qquad i = 0, 1, \\dots, ${n} \\]`
      : `\\[ h = x_1 - x_0 = ${fmt(xs[1])} - ${tex(xs[0])} = \\mathbf{${fmt(h, 8)}} \\]\\[ \\text{Los puntos están igualmente espaciados: se usa la fórmula compuesta.} \\]`;
  } else {
    $("calculoH").innerHTML = `\\[ h_i = x_i - x_{i-1} \\quad \\text{(los puntos no están igualmente espaciados: cada trapecio tiene su propio ancho)} \\]`;
  }
}

function dibujarTablaValores(xs, ys, uniforme, h, calc, areas) {
  const n = xs.length - 1;
  let html = `<table class="tabla-res"><thead><tr><th>i</th><th>\\(x_i\\)</th><th>\\(f(x_i)\\)</th>`;
  if (uniforme) {
    html += `<th>Coeficiente \\(c_i\\)</th><th>\\(c_i \\cdot f(x_i)\\)</th></tr></thead><tbody>`;
    for (let i = 0; i <= n; i++) {
      const c = i === 0 || i === n ? 1 : 2;
      html += `<tr><td class="idx">${i}</td><td class="num">${fmt(xs[i], 8)}</td><td class="num">${fmt(ys[i], 8)}</td>` +
        `<td class="${c === 1 ? "final" : ""}">${c}</td><td class="num">${fmt(c * ys[i], 8)}</td></tr>`;
    }
    html += `</tbody><tfoot><tr><td colspan="4">Suma \\(S = f(x_0) + 2\\sum f(x_i) + f(x_n)\\)</td><td>${fmt(calc.S, 8)}</td></tr></tfoot></table>`;
    $("leyendaTabla").textContent = "Coeficiente 1 (resaltado): extremos x₀ y xₙ. Coeficiente 2: puntos interiores, que pertenecen a dos trapecios.";
  } else {
    html += `<th>\\(h_i = x_i - x_{i-1}\\)</th><th>\\(A_i = \\frac{h_i}{2}[f(x_{i-1}) + f(x_i)]\\)</th></tr></thead><tbody>`;
    for (let i = 0; i <= n; i++) {
      html += `<tr><td class="idx">${i}</td><td class="num">${fmt(xs[i], 8)}</td><td class="num">${fmt(ys[i], 8)}</td>` +
        `<td class="num">${i === 0 ? "—" : fmt(xs[i] - xs[i - 1], 8)}</td><td class="num">${i === 0 ? "—" : fmt(areas[i - 1], 8)}</td></tr>`;
    }
    const total = areas.reduce((s, v) => s + v, 0);
    html += `</tbody><tfoot><tr><td colspan="4">Suma de las áreas \\(\\sum A_i\\)</td><td>${fmt(total, 8)}</td></tr></tfoot></table>`;
    $("leyendaTabla").textContent = "Cada fila (desde i = 1) es el trapecio entre xᵢ₋₁ y xᵢ.";
  }
  $("tablaValores").innerHTML = html;
}

function dibujarProcedimiento(xs, ys, uniforme, h, calc, areas) {
  const n = xs.length - 1;
  let html = "";

  if (uniforme) {
    // Paso 1: extremos
    html += `<div class="grupo-paso"><div class="titulo">Paso 1: valores en los extremos (coeficiente 1)</div>` +
      `<div class="paso">\\[ f(x_0) = f(${fmt(xs[0])}) = ${fmt(ys[0], 8)}, \\qquad f(x_{${n}}) = f(${fmt(xs[n])}) = ${fmt(ys[n], 8)} \\]</div></div>`;

    // Paso 2: interiores
    html += `<div class="grupo-paso"><div class="titulo">Paso 2: suma de los puntos interiores (coeficiente 2)</div>`;
    if (n === 1) {
      html += `<div class="paso">\\[ n = 1 \\;\\Rightarrow\\; \\text{no hay puntos interiores: es la regla del trapecio simple.} \\]</div>`;
    } else {
      const simb = listaTex(Array.from({ length: n - 1 }, (_, k) => `f(x_{${k + 1}})`));
      const nums = listaTex(Array.from({ length: n - 1 }, (_, k) => tex(ys[k + 1], 8)));
      html += `<div class="paso">\\[ \\sum_{i=1}^{${n - 1}} f(x_i) = ${simb} \\]</div>` +
        `<div class="paso">\\[ \\sum_{i=1}^{${n - 1}} f(x_i) = ${nums} = \\mathbf{${fmt(calc.interior, 8)}} \\]</div>`;
    }
    html += `</div>`;

    // Paso 3: fórmula
    html += `<div class="grupo-paso"><div class="titulo">Paso 3: aplicar la fórmula del trapecio ${n === 1 ? "simple" : "compuesta"}</div>`;
    if (n === 1) {
      html += `<div class="paso">\\[ \\begin{aligned} I &\\approx \\frac{b-a}{2}\\big[f(a) + f(b)\\big] \\\\[4pt] ` +
        `&= \\frac{${fmt(xs[1])} - ${tex(xs[0])}}{2}\\big[${fmt(ys[0], 8)} + ${tex(ys[1], 8)}\\big] \\\\[4pt] ` +
        `&= ${fmt(h / 2, 8)} \\cdot ${tex(calc.S, 8)} = \\mathbf{${fmt(calc.I, 8)}} \\end{aligned} \\]</div>`;
    } else {
      html += `<div class="paso">\\[ \\begin{aligned} I &\\approx \\frac{h}{2}\\left[ f(x_0) + 2\\sum_{i=1}^{${n - 1}} f(x_i) + f(x_{${n}}) \\right] \\\\[4pt] ` +
        `&= \\frac{${fmt(h, 8)}}{2}\\big[ ${fmt(ys[0], 8)} + 2(${fmt(calc.interior, 8)}) + ${tex(ys[n], 8)} \\big] \\\\[4pt] ` +
        `&= ${fmt(h / 2, 8)} \\cdot \\big[ ${fmt(ys[0], 8)} + ${tex(2 * calc.interior, 8)} + ${tex(ys[n], 8)} \\big] \\\\[4pt] ` +
        `&= ${fmt(h / 2, 8)} \\cdot ${tex(calc.S, 8)} = \\mathbf{${fmt(calc.I, 8)}} \\end{aligned} \\]</div>`;
    }
    html += `</div>`;
  } else {
    html += `<div class="grupo-paso"><div class="titulo">Paso 1: área de cada trapecio \\(A_i = \\frac{h_i}{2}[f(x_{i-1}) + f(x_i)]\\)</div>`;
    for (let i = 1; i <= n; i++) {
      const hi = xs[i] - xs[i - 1];
      html += `<div class="paso">\\[ A_{${i}} = \\frac{${fmt(xs[i])} - ${tex(xs[i - 1])}}{2}\\big[${fmt(ys[i - 1], 8)} + ${tex(ys[i], 8)}\\big] = \\frac{${fmt(hi, 8)}}{2}\\cdot ${tex(ys[i - 1] + ys[i], 8)} = \\mathbf{${fmt(areas[i - 1], 8)}} \\]</div>`;
    }
    html += `</div>`;
    const total = areas.reduce((s, v) => s + v, 0);
    const nums = listaTex(areas.map((v) => tex(v, 8)));
    html += `<div class="grupo-paso"><div class="titulo">Paso 2: sumar las áreas</div>` +
      `<div class="paso">\\[ I \\approx \\sum_{i=1}^{${n}} A_i = ${nums} = \\mathbf{${fmt(total, 8)}} \\]</div></div>`;
  }
  $("procedimiento").innerHTML = html;
}

function dibujarResultado(a, b, I) {
  const integrando = modo === "funcion" ? "f(x)\\,dx" : "f(x)\\,dx";
  $("resultadoFinal").innerHTML = `\\[ \\int_{${fmt(a)}}^{${fmt(b)}} ${integrando} \\approx ${fmt(I, 8)} \\]`;
}

function dibujarComprobacion(datos, uniforme, I, areas) {
  let todoOk = true;
  const mensajes = [];
  const { xs, n } = datos;

  // Prueba 1: suma de trapecios individuales
  const total = areas.reduce((s, v) => s + v, 0);
  const max = 30;
  let h1 = `<table class="tabla-res"><thead><tr><th>i</th><th>Subintervalo \\([x_{i-1}, x_i]\\)</th><th>Área \\(A_i\\)</th></tr></thead><tbody>`;
  areas.forEach((A, k) => {
    if (areas.length > max && k >= 10 && k < areas.length - 5) {
      if (k === 10) h1 += `<tr><td colspan="3">⋯ (${areas.length - 15} trapecios más) ⋯</td></tr>`;
      return;
    }
    h1 += `<tr><td class="idx">${k + 1}</td><td>[${fmt(xs[k])}, ${fmt(xs[k + 1])}]</td><td class="num">${fmt(A, 8)}</td></tr>`;
  });
  const ok1 = Math.abs(total - I) <= 1e-9 * Math.max(1, Math.abs(I));
  if (!ok1) todoOk = false;
  h1 += `</tbody><tfoot><tr><td colspan="2">\\(\\sum A_i\\)</td><td>${fmt(total, 8)}</td></tr></tfoot></table>` +
    `<p class="ayuda">${uniforme ? "Fórmula compuesta" : "Resultado del procedimiento"}: ${fmt(I, 8)} · Suma de áreas: ${fmt(total, 8)} · ` +
    `Diferencia: ${Math.abs(total - I).toExponential(2)} → <strong class="${ok1 ? "texto-ok" : "texto-mal"}">${ok1 ? "✔ coinciden" : "✘ no coinciden"}</strong></p>`;
  $("pruebaAreas").innerHTML = h1;
  mensajes.push(ok1 ? "la suma de los trapecios individuales coincide con la fórmula" : "la suma de los trapecios no coincide con la fórmula");

  if (modo === "funcion") {
    const { f, a, b } = datos;
    const h = (b - a) / n;
    const ref = simpsonAdaptativo(f, a, b);

    if (!ref.fiable) {
      todoOk = false;
      $("pruebaReferencia").innerHTML = `<p class="nota">No se pudo obtener un valor de referencia confiable (la función puede tener una singularidad o variar demasiado en el intervalo).</p>`;
      $("pruebaConvergencia").innerHTML = "";
      mensajes.push("no se pudo obtener un valor de referencia confiable: es posible que la integral no exista (la función tiende a infinito dentro del intervalo)");
    } else {
      // Prueba 2
      const errReal = ref.valor - I;
      const errRel = Math.abs(ref.valor) > 1e-14 ? Math.abs(errReal / ref.valor) * 100 : null;
      const dfa = derivada(f, a);
      const dfb = derivada(f, b);
      const errEst = isFinite(dfa) && isFinite(dfb) ? -(h * h / 12) * (dfb - dfa) : NaN;
      $("pruebaReferencia").innerHTML =
        `<table class="tabla-res"><thead><tr><th>Concepto</th><th>Valor</th></tr></thead><tbody>` +
        `<tr><td class="idx">Regla del trapecio (\\(n = ${n}\\))</td><td class="num">${fmt(I, 10)}</td></tr>` +
        `<tr><td class="idx">Valor de referencia (Simpson adaptativo)</td><td class="num">${fmt(ref.valor, 10)}</td></tr>` +
        `<tr><td class="idx">Error real \\(E = I_{\\text{ref}} - I_{\\text{trap}}\\)</td><td class="num">${fmtExp(errReal)}</td></tr>` +
        `<tr><td class="idx">Error relativo</td><td class="num">${errRel === null ? "—" : fmtExp(errRel) + " %"}</td></tr>` +
        `<tr><td class="idx">Error estimado \\(E_T \\approx -\\frac{h^2}{12}[f'(b) - f'(a)]\\)</td><td class="num">${isFinite(errEst) ? fmtExp(errEst) : "—"}</td></tr>` +
        `</tbody></table>` +
        (isFinite(errEst) ? `<p class="ayuda">\\( f'(a) \\approx ${fmt(dfa)},\\; f'(b) \\approx ${fmt(dfb)} \\) (derivadas numéricas). La estimación teórica debe ser del mismo orden que el error real.</p>` : "");

      // Prueba 3: n, 2n, 4n, 8n
      const ns = [n, 2 * n, 4 * n, 8 * n];
      const errores = ns.map((m) => Math.abs(ref.valor - trapecioConN(f, a, b, m)));
      const umbral = 1e-11 * Math.max(1, Math.abs(ref.valor));
      let ok3 = true;
      let h3 = `<table class="tabla-res"><thead><tr><th>\\(n\\)</th><th>\\(h\\)</th><th>Trapecio \\(I_n\\)</th><th>Error \\(|I_{\\text{ref}} - I_n|\\)</th><th>Error anterior ÷ error actual</th></tr></thead><tbody>`;
      ns.forEach((m, k) => {
        let razon = "—";
        if (k > 0) {
          if (errores[k] <= umbral && errores[k - 1] <= umbral) razon = "exacto";
          else if (errores[k] <= umbral) razon = "→ 0";
          else {
            const r = errores[k - 1] / errores[k];
            razon = fmt(r, 3);
          }
          if (errores[k] > errores[k - 1] + umbral) ok3 = false;
        }
        h3 += `<tr><td class="idx">${m}</td><td class="num">${fmt((b - a) / m, 8)}</td><td class="num">${fmt(trapecioConN(f, a, b, m), 10)}</td><td class="num">${fmtExp(errores[k])}</td><td>${razon}</td></tr>`;
      });
      h3 += `</tbody></table><p class="ayuda">${errores[0] <= umbral
        ? "El error es prácticamente cero: la regla del trapecio es exacta para esta función (por ejemplo, una recta)."
        : "Al duplicar n la razón debe acercarse a 4, porque el error es proporcional a h²."}</p>`;
      $("pruebaConvergencia").innerHTML = h3;
      if (!ok3) todoOk = false;
      mensajes.push(`el error real respecto al valor de referencia es ${fmtExp(Math.abs(errReal))}`);
      mensajes.push(ok3 ? "el error disminuye al aumentar n" : "el error no disminuye al aumentar n");
    }
  }

  const v = $("veredicto");
  v.classList.toggle("mal", !todoOk);
  v.textContent = todoOk
    ? `✔ Comprobación correcta: ${mensajes.join("; ")}.`
    : `✘ Alguna prueba no se cumple: ${mensajes.join("; ")}. Revisa los datos ingresados.`;
}

/* ---------- Flujo principal ---------- */

function calcular() {
  ocultarError();
  try {
    const datos = modo === "funcion" ? leerDatosFuncion() : leerDatosTabla();
    const { xs, ys, n, a, b } = datos;
    const uniforme = modo === "funcion" || esUniforme(xs);
    const h = uniforme ? (b - a) / n : null;
    const areas = areasTrapecios(xs, ys);
    const calc = uniforme ? trapecioCompuesto(ys, h) : null;
    const I = uniforme ? calc.I : areas.reduce((s, v) => s + v, 0);

    dibujarResumen(datos, uniforme);
    dibujarTablaValores(xs, ys, uniforme, h, calc, areas);
    dibujarProcedimiento(xs, ys, uniforme, h, calc, areas);
    dibujarResultado(a, b, I);
    document.querySelectorAll("#comprobacion .solo-funcion").forEach((el) => (el.hidden = modo !== "funcion"));
    dibujarComprobacion(datos, uniforme, I, areas);

    $("resultados").hidden = false;
    typeset($("resultados"));
    $("resultados").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (e) {
    $("resultados").hidden = true;
    mostrarError(e.message);
  }
}

function cargarEjemplo() {
  if (modo === "funcion") {
    $("funcion").value = "exp(-x^2)";
    $("limA").value = "0";
    $("limB").value = "1";
    $("numN").value = 4;
  } else {
    $("numPuntos").value = 4;
    generarTablaEntrada([["0", "1"], ["0.25", "0.939413"], ["0.5", "0.778801"], ["0.75", "0.569783"], ["1", "0.367879"]]);
  }
  ocultarError();
}

function limpiar() {
  if (modo === "funcion") {
    ["funcion", "limA", "limB"].forEach((id) => ($(id).value = ""));
  } else {
    cuerpoEntrada.querySelectorAll("input").forEach((i) => (i.value = ""));
  }
  $("resultados").hidden = true;
  ocultarError();
}

/* ---------- Eventos ---------- */

$("modoFuncion").addEventListener("click", () => cambiarModo("funcion"));
$("modoTabla").addEventListener("click", () => cambiarModo("tabla"));
$("btnGenerar").addEventListener("click", () => generarTablaEntrada());
$("numPuntos").addEventListener("change", () => generarTablaEntrada());
$("btnCalcular").addEventListener("click", calcular);
$("btnEjemplo").addEventListener("click", cargarEjemplo);
$("btnLimpiar").addEventListener("click", limpiar);
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.tagName === "INPUT") calcular();
});

// Estado inicial
generarTablaEntrada();

/* ---------- Teclado matemático y vista previa ---------- */

const CAMPOS_TECLADO = { funcion: "f(x)", limA: "límite a", limB: "límite b" };
let campoActivo = $("funcion");

function marcarCampoActivo() {
  Object.keys(CAMPOS_TECLADO).forEach((id) => $(id).classList.toggle("campo-activo", $(id) === campoActivo));
  $("tecladoDestino").textContent = CAMPOS_TECLADO[campoActivo.id];
}

// El cuadro de la función crece a lo ancho con el texto y, al llegar al borde, baja a más líneas
function ajustarCampoFuncion() {
  const el = $("funcion");
  const lineaMasLarga = el.value.split("\n").reduce((m, l) => Math.max(m, l.length), 0);
  el.style.width = `${Math.max(18, lineaMasLarga + 3)}ch`;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight + 4}px`;
}

// Inserta texto en la posición del cursor. Si hay texto seleccionado y el botón abre paréntesis, lo envuelve.
function insertarEnCampo(texto, retroceso) {
  const el = campoActivo;
  const enfocado = document.activeElement === el;
  const ini = enfocado ? el.selectionStart : el.value.length;
  const fin = enfocado ? el.selectionEnd : el.value.length;
  const seleccion = el.value.slice(ini, fin);
  let nuevo = texto;
  let cursor;
  if (seleccion && retroceso > 0) {
    nuevo = texto.slice(0, texto.length - retroceso) + seleccion + texto.slice(texto.length - retroceso);
    cursor = ini + nuevo.length;
  } else {
    cursor = ini + texto.length - retroceso;
  }
  el.value = el.value.slice(0, ini) + nuevo + el.value.slice(fin);
  el.focus();
  el.setSelectionRange(cursor, cursor);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function accionTeclado(accion) {
  const el = campoActivo;
  const enfocado = document.activeElement === el;
  let ini = enfocado ? el.selectionStart : el.value.length;
  let fin = enfocado ? el.selectionEnd : el.value.length;
  if (accion === "borrar") {
    if (ini === fin && ini > 0) ini--;
    el.value = el.value.slice(0, ini) + el.value.slice(fin);
    fin = ini;
  } else if (accion === "izq") {
    ini = fin = Math.max(0, ini - 1);
  } else if (accion === "der") {
    ini = fin = Math.min(el.value.length, fin + 1);
  } else if (accion === "inicio") {
    ini = fin = 0;
  } else if (accion === "fin") {
    ini = fin = el.value.length;
  } else if (accion === "vaciar") {
    el.value = "";
    ini = fin = 0;
  }
  el.focus();
  el.setSelectionRange(ini, fin);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

let temporizadorVista = null;

function actualizarVistaPrevia() {
  ajustarCampoFuncion();
  const vista = $("vistaPrevia");
  const errorVista = $("vistaPreviaError");
  const textoF = $("funcion").value;
  const limite = (id, simbolo) => {
    const t = $(id).value.trim();
    if (t === "") return simbolo;
    try { return compilar(t).latex; } catch (e) { return simbolo; }
  };
  let latexF = "f(x)";
  errorVista.textContent = "";
  if (textoF.trim() !== "") {
    try {
      latexF = compilar(textoF).latex;
    } catch (e) {
      errorVista.textContent = "⚠ " + e.message;
    }
  }
  const html = `<div class="pantalla-linea">\\[ f(x) = ${latexF} \\]</div>` +
    `<div class="pantalla-linea pantalla-integral">\\[ \\int_{${limite("limA", "a")}}^{${limite("limB", "b")}} f(x)\\,dx \\]</div>`;
  clearTimeout(temporizadorVista);
  temporizadorVista = setTimeout(() => {
    if (window.MathJax && MathJax.typesetClear) MathJax.typesetClear([vista]);
    vista.innerHTML = html;
    typeset(vista);
  }, 150);
}

// Mostrar u ocultar el teclado
$("tecladoPlegar").addEventListener("click", () => {
  const contenido = $("tecladoContenido");
  contenido.hidden = !contenido.hidden;
  $("tecladoPlegar").textContent = contenido.hidden ? "Mostrar ▼" : "Ocultar ▲";
  $("tecladoPlegar").setAttribute("aria-expanded", String(!contenido.hidden));
});

document.querySelectorAll("#teclado [data-insertar]").forEach((btn) => {
  btn.addEventListener("mousedown", (e) => e.preventDefault()); // no quitar el foco del campo
  btn.addEventListener("click", () => insertarEnCampo(btn.dataset.insertar, parseInt(btn.dataset.retroceso || "0", 10)));
});
document.querySelectorAll("#teclado [data-accion]").forEach((btn) => {
  btn.addEventListener("mousedown", (e) => e.preventDefault());
  btn.addEventListener("click", () => accionTeclado(btn.dataset.accion));
});
Object.keys(CAMPOS_TECLADO).forEach((id) => {
  $(id).addEventListener("focus", () => { campoActivo = $(id); marcarCampoActivo(); });
  $(id).addEventListener("input", actualizarVistaPrevia);
});
// En el cuadro de la función, Enter calcula en vez de saltar de línea
$("funcion").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    calcular();
  }
});
$("btnEjemplo").addEventListener("click", actualizarVistaPrevia);
$("btnLimpiar").addEventListener("click", actualizarVistaPrevia);
window.addEventListener("resize", ajustarCampoFuncion);

marcarCampoActivo();
actualizarVistaPrevia();
