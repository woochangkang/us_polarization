(function () {
  var rows = window.POLAR.rows;
  var NS = "http://www.w3.org/2000/svg";
  var CH = { House: "하원", Senate: "상원" };
  var tip = document.getElementById("tooltip");

  function by(chamber) {
    return rows.filter(function (r) { return r.chamber === chamber; })
      .sort(function (a, b) { return a.start_year - b.start_year; });
  }
  var house = by("House"), senate = by("Senate");
  var years = house.map(function (r) { return r.start_year; });
  var xMin = years[0], xMax = years[years.length - 1];
  function fmt(v) { return v.toFixed(2); }
  function span(r) { return r.start_year + "–" + (r.start_year + 2); }

  function el(name, attrs, parent) {
    var n = document.createElementNS(NS, name);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  // Line chart with recessive grid, direct end labels, crosshair + tooltip.
  // opts: {series:[{label,color,get}], data(year)->row lookup, yMin,yMax,yStep, zero, tipRows(year)}
  function lineChart(host, opts) {
    // Draw at the rendered width so 12px text stays 12px on phones.
    var W = host.clientWidth || 760, narrow = W < 500;
    var H = narrow ? 260 : (opts.height || 340);
    var xStep = narrow ? 40 : (opts.xStep || 20);
    var m = { t: 12, r: opts.right || 64, b: 28, l: 40 };
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": opts.aria }, host);
    var x = function (v) { return m.l + (v - xMin) / (xMax - xMin) * (W - m.l - m.r); };
    var y = function (v) { return m.t + (opts.yMax - v) / (opts.yMax - opts.yMin) * (H - m.t - m.b); };

    var g = el("g", { class: "grid" }, svg);
    for (var v = opts.yMin; v <= opts.yMax + 1e-9; v += opts.yStep) {
      var vv = Math.round(v * 100) / 100;
      el("line", { x1: m.l, x2: W - m.r, y1: y(vv), y2: y(vv) }, g);
      el("text", { x: m.l - 6, y: y(vv) + 4, "text-anchor": "end" }, svg).textContent = vv.toFixed(1);
    }
    if (opts.zero) el("line", { class: "zero", x1: m.l, x2: W - m.r, y1: y(0), y2: y(0) }, svg);
    for (var t = 1860; t <= xMax; t += xStep) {
      el("text", { x: x(t), y: H - 8, "text-anchor": "middle" }, svg).textContent = t;
    }

    var ends = [];
    opts.series.forEach(function (s) {
      var pts = s.rows.map(function (r) { return x(r.start_year) + "," + y(s.get(r)); }).join(" ");
      el("polyline", { class: "series", points: pts, stroke: s.color }, svg);
      var last = s.rows[s.rows.length - 1];
      ends.push({ s: s, y: y(s.get(last)), x: x(last.start_year) });
    });
    // Direct labels at line ends; nudge apart if they collide.
    ends.sort(function (a, b) { return a.y - b.y; });
    for (var i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;
    ends.forEach(function (e) {
      el("text", { class: "end-label", x: e.x + 6, y: e.y + 4 }, svg).textContent = e.s.label;
    });

    var cross = el("line", { class: "cross", y1: m.t, y2: H - m.b, visibility: "hidden" }, svg);
    var dots = opts.series.map(function (s) {
      return el("circle", { class: "dot", r: 4.5, fill: s.color, visibility: "hidden" }, svg);
    });
    var hit = el("rect", { x: m.l, y: 0, width: W - m.l - m.r + 8, height: H, fill: "transparent" }, svg);

    function hide() {
      cross.setAttribute("visibility", "hidden");
      dots.forEach(function (d) { d.setAttribute("visibility", "hidden"); });
      tip.style.opacity = 0;
    }
    function move(ev) {
      var p = svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY;
      var sp = p.matrixTransform(svg.getScreenCTM().inverse());
      var yr = xMin + (sp.x - m.l) / (W - m.l - m.r) * (xMax - xMin);
      var idx = Math.max(0, Math.min(years.length - 1, Math.round((yr - xMin) / 2)));
      var year = years[idx];
      cross.setAttribute("x1", x(year)); cross.setAttribute("x2", x(year));
      cross.setAttribute("visibility", "visible");
      opts.series.forEach(function (s, k) {
        var r = s.rows[idx];
        dots[k].setAttribute("cx", x(r.start_year)); dots[k].setAttribute("cy", y(s.get(r)));
        dots[k].setAttribute("visibility", "visible");
      });
      tip.innerHTML = opts.tip(idx);
      tip.style.opacity = 1;
      var tx = ev.clientX + 14, ty = ev.clientY + 14, w = tip.offsetWidth, h = tip.offsetHeight;
      if (tx + w > window.innerWidth - 8) tx = ev.clientX - w - 14;
      if (ty + h > window.innerHeight - 8) ty = ev.clientY - h - 14;
      tip.style.left = Math.max(8, tx) + "px"; tip.style.top = Math.max(8, ty) + "px";
    }
    hit.addEventListener("pointermove", move);
    hit.addEventListener("pointerdown", move);
    hit.addEventListener("pointerleave", hide);
  }

  function row(color, label, value) {
    return '<div class="t-row"><span><i style="background:' + color + '"></i>' + label + "</span><b>" + value + "</b></div>";
  }
  function legend(id, items) {
    document.getElementById(id).innerHTML = items.map(function (it) {
      return '<span><i style="background:' + it[1] + '"></i>' + it[0] + "</span>";
    }).join("");
  }
  function c(v) { return "var(" + v + ")"; }

  // Chart 1: distance by chamber
  legend("legend-dist", [["하원", c("--house")], ["상원", c("--senate")]]);
  lineChart(document.getElementById("chart-dist"), {
    aria: "하원과 상원의 정당 간 이념 거리 추이, 1857–2025",
    yMin: 0.4, yMax: 1.0, yStep: 0.1,
    series: [
      { label: "하원", color: c("--house"), rows: house, get: function (r) { return r.distance; } },
      { label: "상원", color: c("--senate"), rows: senate, get: function (r) { return r.distance; } }
    ],
    tip: function (i) {
      return '<div class="t-head">' + house[i].congress + "대 의회 (" + span(house[i]) + ")</div>" +
        row(c("--house"), "하원", fmt(house[i].distance)) + row(c("--senate"), "상원", fmt(senate[i].distance));
    }
  });

  // Chart 2: party means, small multiples sharing one y-scale
  legend("legend-party", [["민주당 평균", c("--dem")], ["공화당 평균", c("--rep")]]);
  [["chart-house", house, "House"], ["chart-senate", senate, "Senate"]].forEach(function (cfg) {
    var d = cfg[1];
    lineChart(document.getElementById(cfg[0]), {
      aria: CH[cfg[2]] + " 민주당·공화당 평균 이념 위치 추이",
      height: 300, right: 54, xStep: 40,
      yMin: -0.6, yMax: 0.6, yStep: 0.2, zero: true,
      series: [
        { label: "민주", color: c("--dem"), rows: d, get: function (r) { return r.mean_dim1_dem; } },
        { label: "공화", color: c("--rep"), rows: d, get: function (r) { return r.mean_dim1_rep; } }
      ],
      tip: function (i) {
        var r = d[i];
        return '<div class="t-head">' + CH[cfg[2]] + " · " + r.congress + "대 (" + span(r) + ")</div>" +
          row(c("--rep"), "공화당 (" + r.n_rep + "명)", fmt(r.mean_dim1_rep)) +
          row(c("--dem"), "민주당 (" + r.n_dem + "명)", fmt(r.mean_dim1_dem)) +
          '<div class="t-row"><span>거리</span><b>' + fmt(r.distance) + "</b></div>";
      }
    });
  });

  // Summary tiles, computed from the data so they stay true after a refresh.
  function stat(d, name) {
    var last = d[d.length - 1];
    var max = d.reduce(function (a, b) { return b.distance > a.distance ? b : a; });
    var min = d.reduce(function (a, b) { return b.distance < a.distance ? b : a; });
    var note = (max === last ? "1857년 이후 최고치" : "최고치 " + fmt(max.distance) + " (" + max.start_year + ")") +
      " · 최저 " + fmt(min.distance) + " (" + min.start_year + ")";
    return '<div class="stat"><div class="label">' + name + " 정당 간 거리, " + last.congress + "대 (" + span(last) +
      ')</div><div class="value">' + fmt(last.distance) + '</div><div class="note">' + note + "</div></div>";
  }
  document.getElementById("stats").innerHTML = stat(house, "하원") + stat(senate, "상원");

  // Table view
  var html = "<thead><tr><th>의회</th><th>시작 연도</th><th>원</th><th>민주당 평균</th><th>공화당 평균</th><th>거리</th><th>민주당 의원</th><th>공화당 의원</th></tr></thead><tbody>";
  rows.slice().sort(function (a, b) { return b.start_year - a.start_year || (a.chamber < b.chamber ? -1 : 1); })
    .forEach(function (r) {
      html += "<tr><td>" + r.congress + "대</td><td>" + r.start_year + "</td><td>" + CH[r.chamber] + "</td><td>" +
        fmt(r.mean_dim1_dem) + "</td><td>" + fmt(r.mean_dim1_rep) + "</td><td>" + fmt(r.distance) + "</td><td>" +
        r.n_dem + "</td><td>" + r.n_rep + "</td></tr>";
    });
  document.getElementById("table").innerHTML = html + "</tbody>";
  document.getElementById("updated").textContent = window.POLAR.updated;
  const [y, m, d] = window.POLAR.updated.split("-").map(Number), asof = `${y}년 ${m}월 ${d}일 기준`;
  document.getElementById("asof").innerHTML = `<b>${asof}</b> Voteview 자료`;
  document.getElementById("asof2").textContent = asof;
})();
