// Kenya SAM Policy Simulator.
// Same equations as the GAMS model (github.com/wnwamalwa/macroeconomic-observatory-kenya):
//   A = column shares of the SAM;  Y = (I - A_nn)^-1 z  for endogenous accounts;
//   leakages (taxes, savings, imports) = A_exogenous,n * Y, and they sum to the injection.
(function () {
  "use strict";

  function inverse(m) {
    var n = m.length, a = m.map(function (r, i) {
      return r.concat(r.map(function (_, j) { return i === j ? 1 : 0; }));
    });
    for (var c = 0; c < n; c++) {
      var p = c;
      for (var r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
      var t = a[c]; a[c] = a[p]; a[p] = t;
      var d = a[c][c];
      if (Math.abs(d) < 1e-12) throw new Error("singular matrix");
      for (var j = 0; j < 2 * n; j++) a[c][j] /= d;
      for (r = 0; r < n; r++) if (r !== c) {
        var f = a[r][c];
        if (f) for (j = 0; j < 2 * n; j++) a[r][j] -= f * a[c][j];
      }
    }
    return a.map(function (r) { return r.slice(n); });
  }

  function model(K) {
    var acc = K.accounts, ix = {};
    acc.forEach(function (a, i) { ix[a] = i; });
    var col = acc.map(function (_, j) { return K.sam.reduce(function (s, r) { return s + r[j]; }, 0); });
    var A = K.sam.map(function (r) { return r.map(function (v, j) { return col[j] ? v / col[j] : 0; }); });
    var en = K.endogenous, se = K.sectors;
    var sub = function (rows, cols) {
      return rows.map(function (a, i) {
        return cols.map(function (b, j) { return (i === j ? 1 : 0) - A[ix[a]][ix[b]]; });
      });
    };
    var M = inverse(sub(en, en)), L = inverse(sub(se, se));
    var pos = {}; en.forEach(function (a, i) { pos[a] = i; });

    function run(budget, shares) {
      var z = en.map(function (a) { return budget * (shares[a] || 0); });
      var Y = M.map(function (r) { return r.reduce(function (s, v, j) { return s + v * z[j]; }, 0); });
      var leak = function (k) { return en.reduce(function (s, a) { return s + A[ix[k]][ix[a]] * Y[pos[a]]; }, 0); };
      var bySector = {}; se.forEach(function (a) { bySector[a] = Y[pos[a]]; });
      return {
        bySector: bySector,
        output: se.reduce(function (s, a) { return s + Y[pos[a]]; }, 0),
        gdp: Y[pos.lab] + Y[pos.cap],
        labour: Y[pos.lab],
        hh: Y[pos.hh],
        tax: leak("gov"), savings: leak("si"), imports: leak("row")
      };
    }

    var mult = se.map(function (a, j) {
      var o = se.reduce(function (s, b) { return s + M[pos[b]][pos[a]]; }, 0);
      var io = L.reduce(function (s, r) { return s + r[j]; }, 0);
      return { id: a, output: o, io: io, gdp: M[pos.lab][pos[a]] + M[pos.cap][pos[a]], hh: M[pos.hh][pos[a]] };
    });
    return { run: run, mult: mult };
  }

  var root = typeof window !== "undefined" ? window : globalThis;
  root.KSAMcore = { inverse: inverse, model: model };
  if (typeof document === "undefined" || typeof KSAM === "undefined") return;

  var esc = function (s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  };
  var f1 = function (x) { return Number(x).toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 }); };
  var f2 = function (x) { return Number(x).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var M = null, ready = false;

  function bars(rows, max, fmt) {
    return '<div class="ks-bars">' + rows.map(function (r) {
      return '<div class="ks-row"><span class="ks-lab">' + esc(r.label) + '</span><span class="ks-track">' +
        r.parts.map(function (p) {
          return '<i class="' + p.cls + '" style="width:' + Math.max(0, 100 * p.v / max).toFixed(2) + '%" title="' + esc(p.t || "") + '"></i>';
        }).join("") + '</span><span class="ks-val mono">' + fmt(r.v) + "</span></div>";
    }).join("") + "</div>";
  }

  function renderMult() {
    var max = Math.max.apply(null, M.mult.map(function (m) { return m.output; }));
    document.getElementById("ksMult").innerHTML = bars(M.mult.map(function (m) {
      return { label: KSAM.names[m.id], v: m.output, parts: [
        { cls: "io", v: m.io, t: "Production linkages only (Type I): " + f2(m.io) },
        { cls: "ind", v: m.output - m.io, t: "Added by household income and spending: " + f2(m.output - m.io) }] };
    }), max, f2);
    document.getElementById("ksMultT").innerHTML = "<tr><th>Sector</th><th>Output (SAM)</th><th>Output (Type I)</th><th>GDP</th><th>Household income</th></tr>" +
      M.mult.map(function (m) {
        return "<tr><td>" + esc(KSAM.names[m.id]) + '</td><td class="mono">' + f2(m.output) + '</td><td class="mono">' + f2(m.io) +
          '</td><td class="mono">' + f2(m.gdp) + '</td><td class="mono">' + f2(m.hh) + "</td></tr>";
      }).join("");
  }

  function renderSim() {
    var key = document.getElementById("ksPreset").value;
    var budget = Number(document.getElementById("ksAmt").value);
    document.getElementById("ksAmtV").textContent = "KSh " + budget + " bn";
    var r = M.run(budget, KSAM.presets[key].shares);
    var k = function (lab, v, d) {
      return '<div class="kpi"><span class="k">' + lab + '</span><span class="v">' + f1(v) + '</span><span class="d">' + d + "</span></div>";
    };
    document.getElementById("ksKpi").innerHTML =
      k("Total output", r.output, "KSh bn across all sectors") +
      k("GDP (value added)", r.gdp, "KSh bn, " + f2(r.gdp / budget) + "× the spending") +
      k("Household income", r.hh, "KSh bn, of which wages " + f1(r.labour)) +
      k("Tax revenue", r.tax, "KSh bn returned to government");
    var max = Math.max.apply(null, KSAM.sectors.map(function (a) { return r.bySector[a]; }));
    document.getElementById("ksSec").innerHTML = bars(KSAM.sectors.map(function (a) {
      return { label: KSAM.names[a], v: r.bySector[a], parts: [{ cls: "io", v: r.bySector[a] }] };
    }), max, f1);
    var tot = r.tax + r.savings + r.imports;
    document.getElementById("ksLeak").innerHTML =
      '<div class="ks-stack"><i class="t" style="width:' + (100 * r.tax / tot) + '%"></i><i class="s" style="width:' + (100 * r.savings / tot) +
      '%"></i><i class="m" style="width:' + (100 * r.imports / tot) + '%"></i></div>' +
      '<p class="note"><span class="ks-key t"></span>Taxes ' + f1(r.tax) + ' · <span class="ks-key s"></span>Savings ' + f1(r.savings) +
      ' · <span class="ks-key m"></span>Imports ' + f1(r.imports) + " = KSh " + f1(tot) + " bn, the full amount spent. Every shilling is accounted for.</p>";
  }

  root.renderKSAM = function () {
    if (!ready) {
      M = model(KSAM);
      var sel = document.getElementById("ksPreset");
      sel.innerHTML = Object.keys(KSAM.presets).map(function (k) {
        return '<option value="' + k + '">' + esc(KSAM.presets[k].label) + "</option>";
      }).join("");
      sel.addEventListener("change", renderSim);
      document.getElementById("ksAmt").addEventListener("input", renderSim);
      renderMult();
      ready = true;
    }
    renderSim();
  };
})();
