/* ============================================================
   Integración numérica · Método de Simpson 3/8
   Simple (n = 3):  ∫ f ≈ 3h/8 · [f(x0) + 3 f(x1) + 3 f(x2) + f(x3)]
   Compuesto:       ∫ f ≈ 3h/8 · [f(x0) + 3 Σ f(xi, i NO múltiplo de 3)
                                     + 2 Σ f(xi, i múltiplo de 3) + f(xn)]
                    h = (b - a)/n,  n MÚLTIPLO DE 3
   ============================================================ */

const MAX_N = 999;
const MAX_PUNTOS = 99;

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
  $("ayudaPuntos").textContent = `Se necesitan ${n + 1} puntos: ${lista}` + (n % 3 !== 0 ? " · ⚠ n debe ser múltiplo de 3 para Simpson 3/8" : "");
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


/* ---------- Cálculo ---------- */

function esUniforme(xs) {
  const h0 = xs[1] - xs[0];
  for (let i = 2; i < xs.length; i++) {
    if (Math.abs(xs[i] - xs[i - 1] - h0) > 1e-9 * Math.max(1, Math.abs(h0))) return false;
  }
  return true;
}

// Trapecio compuesto con nodos equiespaciados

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

// Tercera derivada numérica (diferencias centrales), para estimar el error
function derivada3(f, x) {
  const d = 1e-3 * Math.max(1, Math.abs(x));
  return (f(x + 2 * d) - 2 * f(x + d) + 2 * f(x - d) - f(x - 2 * d)) / (2 * d * d * d);
}

const MENSAJE_MULT3 = "Simpson 3/8 necesita que el número de subintervalos sea MÚLTIPLO DE 3 (n = 3, 6, 9, 12, …), porque cada polinomio cúbico abarca tres subintervalos.";

// Clasificación de cada punto interior según su índice
function esMultiplo3(i) {
  return i % 3 === 0;
}

// Simpson 3/8 compuesto con nodos equiespaciados (n múltiplo de 3)
//   I ≈ 3h/8 · [f(x0) + 3 Σ f(x_i, i NO múltiplo de 3) + 2 Σ f(x_i, i múltiplo de 3) + f(xn)]
function simpson38(ys, h) {
  const n = ys.length - 1;
  let noMultiplos = 0;
  let multiplos = 0;
  for (let i = 1; i < n; i++) {
    if (esMultiplo3(i)) multiplos += ys[i];
    else noMultiplos += ys[i];
  }
  const S = ys[0] + 3 * noMultiplos + 2 * multiplos + ys[n];
  return { noMultiplos, multiplos, S, I: ((3 * h) / 8) * S };
}

// Área bajo cada polinomio cúbico (uno por cada grupo de tres subintervalos)
function areasCubicas(xs, ys) {
  const areas = [];
  for (let i = 0; i + 3 < xs.length; i += 3) {
    const h = (xs[i + 3] - xs[i]) / 3;
    areas.push(((3 * h) / 8) * (ys[i] + 3 * ys[i + 1] + 3 * ys[i + 2] + ys[i + 3]));
  }
  return areas;
}

function valoresEn(f, a, b, n) {
  const h = (b - a) / n;
  const ys = [];
  for (let i = 0; i <= n; i++) ys.push(f(i === n ? b : a + i * h));
  return { h, ys };
}

function simpson38ConN(f, a, b, n) {
  const { h, ys } = valoresEn(f, a, b, n);
  return simpson38(ys, h).I;
}

function simpson13ConN(f, a, b, n) {
  const { h, ys } = valoresEn(f, a, b, n);
  let s = ys[0] + ys[n];
  for (let i = 1; i < n; i++) s += (i % 2 === 1 ? 4 : 2) * ys[i];
  return (h / 3) * s;
}

function trapecioConN(f, a, b, n) {
  const { h, ys } = valoresEn(f, a, b, n);
  let interior = 0;
  for (let i = 1; i < n; i++) interior += ys[i];
  return (h / 2) * (ys[0] + 2 * interior + ys[n]);
}

/* ---------- Lectura de datos ---------- */

function leerDatosFuncion() {
  const texto = $("funcion").value;
  const { f } = compilar(texto);
  const a = leerLimite($("limA").value, "inferior a");
  const b = leerLimite($("limB").value, "superior b");
  if (a === b) throw new Error("Los límites a y b deben ser distintos.");
  const n = parseInt($("numN").value, 10);
  if (!Number.isInteger(n) || n < 3 || n > MAX_N) throw new Error(`El número de subintervalos n debe ser un múltiplo de 3 entre 3 y ${MAX_N - (MAX_N % 3)}.`);
  if (n % 3 !== 0) {
    const abajo = n - (n % 3);
    const arriba = abajo + 3;
    throw new Error(`${MENSAJE_MULT3} Escribiste n = ${n}; prueba con n = ${abajo >= 3 ? abajo + " o n = " : ""}${arriba}.`);
  }

  const { h, ys } = valoresEn(f, a, b, n);
  const xs = ys.map((_, i) => (i === n ? b : a + i * h));
  ys.forEach((y, i) => {
    if (!isFinite(y)) throw new Error(`f(x) no está definida (o es infinita) en x${subindice(i)} = ${fmt(xs[i])}. Revisa la función o el intervalo.`);
  });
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
  const n = xs.length - 1;
  if (n % 3 !== 0) throw new Error(`${MENSAJE_MULT3} La tabla tiene n = ${n} subintervalos (${n + 1} puntos).`);
  for (let i = 1; i < xs.length; i++) {
    if (!(xs[i] > xs[i - 1])) {
      throw new Error(`Los valores de x deben ir en orden creciente y sin repetirse: revisa x${subindice(i - 1)} y x${subindice(i)}.`);
    }
  }
  if (!esUniformeTabla(xs)) {
    throw new Error("Para Simpson 3/8 los valores de x deben estar igualmente espaciados (misma distancia h entre puntos consecutivos). Si h es periódico, como 1/6, escríbelo como fracción.");
  }
  return { xs, ys, n, a: xs[0], b: xs[n] };
}

// En tablas se aceptan x redondeados (por ejemplo 0.166667 para 1/6)
function esUniformeTabla(xs) {
  const h = (xs[xs.length - 1] - xs[0]) / (xs.length - 1);
  return xs.every((x, i) => Math.abs(x - (xs[0] + i * h)) <= 1e-6 * Math.max(1, Math.abs(h)));
}

/* ---------- Presentación ---------- */

// Lista abreviada de términos para LaTeX
function listaTex(terminos, max = 8) {
  if (terminos.length <= max) return terminos.join(" + ");
  return [...terminos.slice(0, 3), "\\cdots", ...terminos.slice(-2)].join(" + ");
}

function indicesInteriores(n, multiplo) {
  const r = [];
  for (let i = 1; i < n; i++) if (esMultiplo3(i) === multiplo) r.push(i);
  return r;
}

function dibujarResumen(datos, h) {
  const { xs, n, a, b } = datos;
  $("datosResumen").innerHTML = modo === "funcion"
    ? `<p>Función: \\(f(x) = ${compilar(datos.texto).latex}\\) &nbsp; Intervalo: \\([${fmt(a)},\\, ${fmt(b)}]\\) &nbsp; Subintervalos: \\(n = ${n}\\)</p>`
    : `<p>Datos tabulados: ${n + 1} puntos igualmente espaciados, de \\(x_0 = ${fmt(a)}\\) a \\(x_{${n}} = ${fmt(b)}\\) (\\(n = ${n}\\) subintervalos).</p>`;

  const lineaH = modo === "funcion"
    ? `\\[ h = \\frac{b-a}{n} = \\frac{${fmt(b)} - ${tex(a)}}{${n}} = \\mathbf{${fmt(h, 8)}} \\]\\[ x_i = a + i\\,h = ${fmt(a)} + ${fmt(h, 8)}\\,i, \\qquad i = 0, 1, \\dots, ${n} \\]`
    : `\\[ h = \\frac{x_{${n}} - x_0}{n} = \\frac{${fmt(xs[n])} - ${tex(xs[0])}}{${n}} = \\mathbf{${fmt(h, 8)}} \\]`;
  const k = n / 3;
  $("calculoH").innerHTML = lineaH +
    `\\[ n = ${n} \\text{ es múltiplo de 3 } \\checkmark \\;\\Rightarrow\\; \\text{se forman } \\frac{n}{3} = ${k} \\text{ polinomio${k === 1 ? "" : "s"} cúbico${k === 1 ? "" : "s"}} \\]`;
}

function dibujarTablaValores(xs, ys, calc) {
  const n = xs.length - 1;
  let html = `<table class="tabla-res"><thead><tr><th>i</th><th>\\(x_i\\)</th><th>\\(f(x_i)\\)</th><th>Tipo de punto</th><th>Coeficiente \\(c_i\\)</th><th>\\(c_i \\cdot f(x_i)\\)</th></tr></thead><tbody>`;
  for (let i = 0; i <= n; i++) {
    const extremo = i === 0 || i === n;
    const mult = !extremo && esMultiplo3(i);
    const c = extremo ? 1 : mult ? 2 : 3;
    const tipo = extremo ? "Extremo" : mult ? "Múltiplo de 3" : "No múltiplo de 3";
    const clase = c === 1 ? "final" : c === 3 ? "coef3" : "";
    html += `<tr><td class="idx">${i}</td><td class="num">${fmt(xs[i], 8)}</td><td class="num">${fmt(ys[i], 8)}</td>` +
      `<td>${tipo}</td><td class="${clase}">${c}</td><td class="num">${fmt(c * ys[i], 8)}</td></tr>`;
  }
  html += `</tbody><tfoot><tr><td colspan="5">Suma \\(S = f(x_0) + 3\\sum_{i \\ne 3k} f(x_i) + 2\\sum_{i = 3k} f(x_i) + f(x_n)\\)</td><td>${fmt(calc.S, 8)}</td></tr></tfoot></table>`;
  $("tablaValores").innerHTML = html;
}

function dibujarProcedimiento(xs, ys, h, calc) {
  const n = xs.length - 1;
  const noMult = indicesInteriores(n, false);
  const mult = indicesInteriores(n, true);
  let html = "";

  html += `<div class="grupo-paso"><div class="titulo">Paso 1: valores en los extremos (coeficiente 1)</div>` +
    `<div class="paso">\\[ f(x_0) = f(${fmt(xs[0])}) = ${fmt(ys[0], 8)}, \\qquad f(x_{${n}}) = f(${fmt(xs[n])}) = ${fmt(ys[n], 8)} \\]</div></div>`;

  html += `<div class="grupo-paso"><div class="titulo">Paso 2: suma de los puntos cuyo índice NO es múltiplo de 3 (coeficiente 3)</div>` +
    `<div class="paso">\\[ i \\in \\{${noMult.join(", ")}\\} \\]</div>` +
    `<div class="paso">\\[ \\sum_{i \\ne 3k} f(x_i) = ${listaTex(noMult.map((i) => `f(x_{${i}})`))} \\]</div>` +
    `<div class="paso">\\[ \\sum_{i \\ne 3k} f(x_i) = ${listaTex(noMult.map((i) => tex(ys[i], 8)))} = \\mathbf{${fmt(calc.noMultiplos, 8)}} \\]</div></div>`;

  html += `<div class="grupo-paso"><div class="titulo">Paso 3: suma de los puntos interiores cuyo índice ES múltiplo de 3 (coeficiente 2)</div>`;
  if (mult.length === 0) {
    html += `<div class="paso">\\[ n = 3 \\;\\Rightarrow\\; \\text{no hay múltiplos de 3 interiores: es la regla de Simpson 3/8 simple.} \\]</div>`;
  } else {
    html += `<div class="paso">\\[ i \\in \\{${mult.join(", ")}\\} \\]</div>` +
      `<div class="paso">\\[ \\sum_{i = 3k} f(x_i) = ${listaTex(mult.map((i) => `f(x_{${i}})`))} \\]</div>` +
      `<div class="paso">\\[ \\sum_{i = 3k} f(x_i) = ${listaTex(mult.map((i) => tex(ys[i], 8)))} = \\mathbf{${fmt(calc.multiplos, 8)}} \\]</div>`;
  }
  html += `</div>`;

  html += `<div class="grupo-paso"><div class="titulo">Paso 4: aplicar la fórmula de Simpson 3/8 ${n === 3 ? "simple" : "compuesta"}</div>` +
    `<div class="paso">\\[ \\begin{aligned} I &\\approx \\frac{3h}{8}\\left[ f(x_0) + 3\\sum_{i \\ne 3k} f(x_i) + 2\\sum_{i = 3k} f(x_i) + f(x_{${n}}) \\right] \\\\[4pt] ` +
    `&= \\frac{3(${fmt(h, 8)})}{8}\\big[ ${fmt(ys[0], 8)} + 3(${fmt(calc.noMultiplos, 8)}) + 2(${fmt(calc.multiplos, 8)}) + ${tex(ys[n], 8)} \\big] \\\\[4pt] ` +
    `&= ${fmt((3 * h) / 8, 8)} \\cdot \\big[ ${fmt(ys[0], 8)} + ${tex(3 * calc.noMultiplos, 8)} + ${tex(2 * calc.multiplos, 8)} + ${tex(ys[n], 8)} \\big] \\\\[4pt] ` +
    `&= ${fmt((3 * h) / 8, 8)} \\cdot ${tex(calc.S, 8)} = \\mathbf{${fmt(calc.I, 8)}} \\end{aligned} \\]</div></div>`;

  $("procedimiento").innerHTML = html;
}

function dibujarResultado(a, b, I) {
  $("resultadoFinal").innerHTML = `\\[ \\int_{${fmt(a)}}^{${fmt(b)}} f(x)\\,dx \\approx ${fmt(I, 8)} \\]`;
}

function dibujarComprobacion(datos, h, I) {
  let todoOk = true;
  const mensajes = [];
  const { xs, ys, n } = datos;

  // Prueba 1: suma de los polinomios cúbicos individuales
  const areas = areasCubicas(xs, ys);
  const total = areas.reduce((s, v) => s + v, 0);
  const max = 30;
  let h1 = `<table class="tabla-res"><thead><tr><th>k</th><th>Subintervalo \\([x_{3k-3}, x_{3k}]\\)</th><th>Cálculo \\(\\frac{3h}{8}[f(x_{3k-3}) + 3f(x_{3k-2}) + 3f(x_{3k-1}) + f(x_{3k})]\\)</th><th>Área \\(A_k\\)</th></tr></thead><tbody>`;
  areas.forEach((A, k) => {
    if (areas.length > max && k >= 10 && k < areas.length - 5) {
      if (k === 10) h1 += `<tr><td colspan="4">⋯ (${areas.length - 15} polinomios más) ⋯</td></tr>`;
      return;
    }
    const i = 3 * k;
    h1 += `<tr><td class="idx">${k + 1}</td><td>[${fmt(xs[i])}, ${fmt(xs[i + 3])}]</td>` +
      `<td>${fmt((3 * h) / 8, 8)} · [${fmt(ys[i], 6)} + 3(${fmt(ys[i + 1], 6)}) + 3(${fmt(ys[i + 2], 6)}) + ${fmt(ys[i + 3], 6)}]</td><td class="num">${fmt(A, 8)}</td></tr>`;
  });
  const ok1 = Math.abs(total - I) <= 1e-9 * Math.max(1, Math.abs(I));
  if (!ok1) todoOk = false;
  h1 += `</tbody><tfoot><tr><td colspan="3">\\(\\sum A_k\\)</td><td>${fmt(total, 8)}</td></tr></tfoot></table>` +
    `<p class="ayuda">Fórmula compuesta: ${fmt(I, 8)} · Suma de los polinomios cúbicos: ${fmt(total, 8)} · Diferencia: ${Math.abs(total - I).toExponential(2)} → ` +
    `<strong class="${ok1 ? "texto-ok" : "texto-mal"}">${ok1 ? "✔ coinciden" : "✘ no coinciden"}</strong></p>`;
  $("pruebaAreas").innerHTML = h1;
  mensajes.push(ok1 ? "la suma de los polinomios cúbicos individuales coincide con la fórmula" : "la suma de los polinomios cúbicos no coincide con la fórmula");

  if (modo === "funcion") {
    const { f, a, b } = datos;
    const ref = simpsonAdaptativo(f, a, b);

    if (!ref.fiable) {
      todoOk = false;
      $("pruebaReferencia").innerHTML = `<p class="nota">No se pudo obtener un valor de referencia confiable (la función puede tener una singularidad o variar demasiado en el intervalo).</p>`;
      $("pruebaConvergencia").innerHTML = "";
      mensajes.push("no se pudo obtener un valor de referencia confiable: es posible que la integral no exista (la función tiende a infinito dentro del intervalo)");
    } else {
      // Prueba 2: valor de referencia, error estimado y comparación con otros métodos
      const errReal = ref.valor - I;
      const errRel = Math.abs(ref.valor) > 1e-14 ? Math.abs(errReal / ref.valor) * 100 : null;
      const d3a = derivada3(f, a);
      const d3b = derivada3(f, b);
      const errEst = isFinite(d3a) && isFinite(d3b) ? -(Math.pow(h, 4) / 80) * (d3b - d3a) : NaN;
      const trap = trapecioConN(f, a, b, n);
      const s13 = n % 2 === 0 ? simpson13ConN(f, a, b, n) : null;
      let filas =
        `<tr><td class="idx">Simpson 3/8 (\\(n = ${n}\\))</td><td class="num">${fmt(I, 10)}</td><td class="num">${fmtExp(Math.abs(errReal))}</td></tr>` +
        `<tr><td class="idx">Regla del trapecio (\\(n = ${n}\\))</td><td class="num">${fmt(trap, 10)}</td><td class="num">${fmtExp(Math.abs(ref.valor - trap))}</td></tr>`;
      if (s13 !== null) filas += `<tr><td class="idx">Simpson 1/3 (\\(n = ${n}\\))</td><td class="num">${fmt(s13, 10)}</td><td class="num">${fmtExp(Math.abs(ref.valor - s13))}</td></tr>`;
      $("pruebaReferencia").innerHTML =
        `<table class="tabla-res"><thead><tr><th>Concepto</th><th>Valor</th></tr></thead><tbody>` +
        `<tr><td class="idx">Simpson 3/8 (\\(n = ${n}\\))</td><td class="num">${fmt(I, 10)}</td></tr>` +
        `<tr><td class="idx">Valor de referencia (Simpson adaptativo)</td><td class="num">${fmt(ref.valor, 10)}</td></tr>` +
        `<tr><td class="idx">Error real \\(E = I_{\\text{ref}} - I_{3/8}\\)</td><td class="num">${fmtExp(errReal)}</td></tr>` +
        `<tr><td class="idx">Error relativo</td><td class="num">${errRel === null ? "—" : fmtExp(errRel) + " %"}</td></tr>` +
        `<tr><td class="idx">Error estimado \\(E \\approx -\\frac{h^4}{80}[f'''(b) - f'''(a)]\\)</td><td class="num">${isFinite(errEst) ? fmtExp(errEst) : "—"}</td></tr>` +
        `</tbody></table>` +
        (isFinite(errEst) ? `<p class="ayuda">\\( f'''(a) \\approx ${fmt(d3a)},\\; f'''(b) \\approx ${fmt(d3b)} \\) (derivadas numéricas). La estimación teórica debe ser del mismo orden que el error real.</p>` : "") +
        `<h4 class="subtitulo-prueba">Comparación con otros métodos usando los mismos ${n + 1} puntos</h4>` +
        `<table class="tabla-res"><thead><tr><th>Método</th><th>Valor</th><th>Error \\(|I_{\\text{ref}} - I|\\)</th></tr></thead><tbody>${filas}</tbody></table>` +
        (s13 === null ? `<p class="ayuda">Simpson 1/3 no se puede aplicar con n = ${n} porque no es par.</p>` : "");

      // Prueba 3: n, 2n, 4n, 8n → el error debe dividirse ~16
      const ns = [n, 2 * n, 4 * n, 8 * n];
      const valores = ns.map((m) => simpson38ConN(f, a, b, m));
      const errores = valores.map((v) => Math.abs(ref.valor - v));
      const umbral = 1e-11 * Math.max(1, Math.abs(ref.valor));
      let ok3 = true;
      let h3 = `<table class="tabla-res"><thead><tr><th>\\(n\\)</th><th>\\(h\\)</th><th>Simpson 3/8 \\(I_n\\)</th><th>Error \\(|I_{\\text{ref}} - I_n|\\)</th><th>Error anterior ÷ error actual</th></tr></thead><tbody>`;
      ns.forEach((m, k) => {
        let razon = "—";
        if (k > 0) {
          if (errores[k] <= umbral && errores[k - 1] <= umbral) razon = "≈ 0 (límite de precisión)";
          else if (errores[k] <= umbral) razon = "→ 0";
          else razon = fmt(errores[k - 1] / errores[k], 3);
          if (errores[k] > errores[k - 1] + umbral) ok3 = false;
        }
        h3 += `<tr><td class="idx">${m}</td><td class="num">${fmt((b - a) / m, 8)}</td><td class="num">${fmt(valores[k], 10)}</td><td class="num">${fmtExp(errores[k])}</td><td>${razon}</td></tr>`;
      });
      h3 += `</tbody></table><p class="ayuda">${errores[0] <= umbral
        ? "El error es prácticamente cero: Simpson 3/8 es exacto para polinomios de grado 3 o menor."
        : "Al duplicar n la razón debe acercarse a 16, porque el error es proporcional a h⁴ (2⁴ = 16). Cuando el error llega a ~10⁻¹¹ ya no baja más por el redondeo de la computadora."}</p>`;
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
    const h = (b - a) / n;
    const calc = simpson38(ys, h);

    dibujarResumen(datos, h);
    dibujarTablaValores(xs, ys, calc);
    dibujarProcedimiento(xs, ys, h, calc);
    dibujarResultado(a, b, calc.I);
    document.querySelectorAll("#comprobacion .solo-funcion").forEach((el) => (el.hidden = modo !== "funcion"));
    dibujarComprobacion(datos, h, calc.I);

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
    $("numN").value = 6;
  } else {
    $("numPuntos").value = 6;
    generarTablaEntrada([["0", "1"], ["1/6", "0.972604"], ["1/3", "0.894839"], ["1/2", "0.778801"], ["2/3", "0.641180"], ["5/6", "0.499352"], ["1", "0.367879"]]);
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
