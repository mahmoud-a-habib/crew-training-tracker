/* =========================================================
   رسوم بيانية SVG خفيفة — بدون أي مكتبات خارجية
   ========================================================= */
const Charts = (function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var uid = 0;

  function make(tag, attrs) {
    var el = document.createElementNS(NS, tag);
    if (attrs) {
      for (var k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k)) el.setAttribute(k, attrs[k]);
      }
    }
    return el;
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function niceMax(v) {
    if (!v || v <= 0) return 1;
    var pow = Math.pow(10, Math.floor(Math.log10(v)));
    var n = v / pow;
    var step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return step * pow;
  }

  /* يعيد رسم الرسمة لما عرض الحاوية يتغير */
  function mount(container, draw) {
    if (!container) return;
    var lastW = -1;

    function run() {
      var rect = container.getBoundingClientRect();
      var w = Math.round(rect.width);
      if (!w || Math.abs(w - lastW) < 2) return;
      lastW = w;
      draw(w, Math.round(rect.height) || 280);
    }

    run();
    if (window.ResizeObserver) {
      new ResizeObserver(function () { run(); }).observe(container);
    } else {
      window.addEventListener('resize', run);
    }
  }

  function smooth(pts, tension) {
    tension = tension == null ? 0.16 : tension;
    if (!pts.length) return '';
    if (pts.length < 3) {
      return pts.map(function (p, i) {
        return (i ? 'L' : 'M') + p.x.toFixed(2) + ' ' + p.y.toFixed(2);
      }).join(' ');
    }
    var d = 'M ' + pts[0].x.toFixed(2) + ' ' + pts[0].y.toFixed(2);
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i];
      var p1 = pts[i];
      var p2 = pts[i + 1];
      var p3 = pts[i + 2] || p2;
      var c1x = p1.x + (p2.x - p0.x) * tension;
      var c1y = p1.y + (p2.y - p0.y) * tension;
      var c2x = p2.x - (p3.x - p1.x) * tension;
      var c2y = p2.y - (p3.y - p1.y) * tension;
      d += ' C ' + c1x.toFixed(2) + ' ' + c1y.toFixed(2) + ' ' +
        c2x.toFixed(2) + ' ' + c2y.toFixed(2) + ' ' +
        p2.x.toFixed(2) + ' ' + p2.y.toFixed(2);
    }
    return d;
  }

  /* ---------- رسم خطي بمساحة ملوّنة ---------- */
  function area(container, points, opts) {
    opts = opts || {};
    var color = opts.color || '#ff2e88';
    var format = opts.format || function (v) { return String(v); };
    var axisFormat = opts.axisFormat || format;

    mount(container, function (W, H) {
      container.innerHTML = '';
      var pad = { t: 16, r: 18, b: 30, l: 58 };
      var iw = Math.max(10, W - pad.l - pad.r);
      var ih = Math.max(10, H - pad.t - pad.b);
      var n = points.length;
      if (!n) return;

      var maxV = Math.max.apply(null, points.map(function (p) { return p.value; }));
      var top = niceMax(maxV);
      var x = function (i) { return pad.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw); };
      var y = function (v) { return pad.t + ih - (v / top) * ih; };

      var svg = make('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, class: 'chart-svg' });
      var gid = 'areaGrad' + (uid++);

      var defs = make('defs');
      var grad = make('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 });
      grad.appendChild(make('stop', { offset: '0%', 'stop-color': color, 'stop-opacity': 0.32 }));
      grad.appendChild(make('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': 0 }));
      defs.appendChild(grad);
      svg.appendChild(defs);

      var steps = 4;
      for (var s = 0; s <= steps; s++) {
        var gy = pad.t + (ih / steps) * s;
        svg.appendChild(make('line', {
          x1: pad.l, y1: gy, x2: pad.l + iw, y2: gy, class: 'grid-line'
        }));
        var lab = make('text', { x: pad.l - 10, y: gy + 4, 'text-anchor': 'end', class: 'axis-label' });
        lab.textContent = axisFormat(top - (top / steps) * s);
        svg.appendChild(lab);
      }

      var pts = points.map(function (p, i) { return { x: x(i), y: y(p.value) }; });
      var line = smooth(pts);
      var baseY = pad.t + ih;

      svg.appendChild(make('path', {
        d: line + ' L ' + pts[n - 1].x.toFixed(2) + ' ' + baseY.toFixed(2) +
          ' L ' + pts[0].x.toFixed(2) + ' ' + baseY.toFixed(2) + ' Z',
        fill: 'url(#' + gid + ')', stroke: 'none'
      }));
      svg.appendChild(make('path', {
        d: line, fill: 'none', stroke: color, 'stroke-width': 2.4,
        'stroke-linecap': 'round', 'stroke-linejoin': 'round'
      }));

      // علامة آخر نقطة
      svg.appendChild(make('circle', {
        cx: pts[n - 1].x, cy: pts[n - 1].y, r: 4.5, fill: color, class: 'marker'
      }));

      // تسميات المحور الأفقي
      var every = Math.max(1, Math.ceil(n / 6));
      var shown = {};
      for (var i = 0; i < n; i++) {
        if (i % every !== 0 && i !== n - 1) continue;
        if (shown[i - every]) continue;
        shown[i] = true;
        var tx = make('text', { x: x(i), y: H - 8, 'text-anchor': 'middle', class: 'axis-label' });
        tx.textContent = points[i].label;
        svg.appendChild(tx);
      }

      var cross = make('line', { class: 'crosshair', y1: pad.t, y2: baseY, x1: 0, x2: 0, opacity: 0 });
      var marker = make('circle', { r: 5, fill: color, class: 'marker', opacity: 0 });
      svg.appendChild(cross);
      svg.appendChild(marker);

      var tip = document.createElement('div');
      tip.className = 'chart-tip';

      svg.addEventListener('pointermove', function (ev) {
        var r = svg.getBoundingClientRect();
        var rel = (ev.clientX - r.left) * (W / r.width);
        var idx = clamp(Math.round(((rel - pad.l) / iw) * (n - 1)), 0, n - 1);
        var px = x(idx), py = y(points[idx].value);

        cross.setAttribute('x1', px); cross.setAttribute('x2', px);
        cross.setAttribute('opacity', 1);
        marker.setAttribute('cx', px); marker.setAttribute('cy', py);
        marker.setAttribute('opacity', 1);

        tip.innerHTML = '<span class="muted small">' + points[idx].label + '</span><strong>' +
          format(points[idx].value) + '</strong>';
        tip.classList.add('show');

        var left = (px / W) * r.width;
        var top = (py / H) * r.height;
        tip.style.left = clamp(left, 62, r.width - 62) + 'px';
        tip.style.top = top + 'px';
      });

      svg.addEventListener('pointerleave', function () {
        cross.setAttribute('opacity', 0);
        marker.setAttribute('opacity', 0);
        tip.classList.remove('show');
      });

      container.appendChild(svg);
      container.appendChild(tip);
    });
  }

  /* ---------- رسم أعمدة ---------- */
  function bars(container, items, opts) {
    opts = opts || {};
    var color = opts.color || '#ff7ab8';
    var format = opts.format || function (v) { return String(v); };

    mount(container, function (W, H) {
      container.innerHTML = '';
      var pad = { t: 26, r: 10, b: 30, l: 10 };
      var iw = Math.max(10, W - pad.l - pad.r);
      var ih = Math.max(10, H - pad.t - pad.b);
      if (!items.length) return;

      var maxV = Math.max.apply(null, items.map(function (i) { return i.value; }));
      var top = niceMax(maxV);
      var slot = iw / items.length;
      var bw = Math.min(46, slot * 0.5);

      var svg = make('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, class: 'chart-svg' });

      svg.appendChild(make('line', {
        x1: pad.l, y1: pad.t + ih, x2: pad.l + iw, y2: pad.t + ih, class: 'grid-line'
      }));

      items.forEach(function (it, i) {
        var h = Math.max(3, (it.value / top) * ih);
        var bx = pad.l + slot * i + (slot - bw) / 2;
        var by = pad.t + ih - h;

        var rect = make('rect', {
          x: bx, y: by, width: bw, height: h,
          rx: Math.min(8, bw / 3), fill: color, class: 'bar'
        });
        rect.style.animationDelay = (i * 45) + 'ms';
        var title = make('title');
        title.textContent = it.label + ': ' + format(it.value);
        rect.appendChild(title);
        svg.appendChild(rect);

        var val = make('text', { x: bx + bw / 2, y: by - 8, 'text-anchor': 'middle', class: 'bar-value' });
        val.textContent = it.value;
        svg.appendChild(val);

        var lab = make('text', { x: bx + bw / 2, y: pad.t + ih + 20, 'text-anchor': 'middle', class: 'axis-label' });
        lab.textContent = it.label;
        svg.appendChild(lab);
      });

      container.appendChild(svg);
    });
  }

  /* ---------- رسم دائري (Donut) + مفتاح ---------- */
  function donut(container, items, opts) {
    opts = opts || {};
    var format = opts.format || function (v) { return String(v); };
    var total = items.reduce(function (s, i) { return s + i.value; }, 0) || 1;

    mount(container, function (W) {
      container.innerHTML = '';
      var size = Math.min(Math.max(W, 160), 230);
      var stroke = Math.max(14, Math.round(size * 0.1));
      var r = size / 2 - stroke / 2 - 2;
      var c = 2 * Math.PI * r;
      var center = size / 2;

      var svg = make('svg', { width: size, height: size, viewBox: '0 0 ' + size + ' ' + size, class: 'donut-svg' });
      var g = make('g', { transform: 'rotate(-90 ' + center + ' ' + center + ')' });

      var acc = 0;
      items.forEach(function (it) {
        var frac = it.value / total;
        var seg = make('circle', {
          cx: center, cy: center, r: r,
          fill: 'none', stroke: it.color, 'stroke-width': stroke,
          'stroke-dasharray': (frac * c) + ' ' + c,
          'stroke-dashoffset': -(acc * c),
          class: 'donut-seg'
        });
        var t = make('title');
        t.textContent = it.label + ': ' + format(it.value);
        seg.appendChild(t);
        g.appendChild(seg);
        acc += frac;
      });
      svg.appendChild(g);

      var v1 = make('text', { x: center, y: center - 1, 'text-anchor': 'middle', class: 'donut-value' });
      v1.textContent = opts.centerTitle || format(total);
      var v2 = make('text', { x: center, y: center + 19, 'text-anchor': 'middle', class: 'donut-sub' });
      v2.textContent = opts.centerSub || 'Total';
      svg.appendChild(v1);
      svg.appendChild(v2);

      var wrap = document.createElement('div');
      wrap.className = 'donut-wrap';
      wrap.appendChild(svg);

      var legend = document.createElement('ul');
      legend.className = 'donut-legend';
      items.forEach(function (it) {
        var li = document.createElement('li');
        li.innerHTML = '<i class="dot" style="background:' + it.color + '"></i>' +
          '<span>' + it.label + '</span>' +
          '<strong>' + Math.round((it.value / total) * 100) + '%</strong>';
        legend.appendChild(li);
      });
      wrap.appendChild(legend);
      container.appendChild(wrap);
    });
  }

  /* ---------- خط مصغّر (Sparkline) ---------- */
  function sparkline(container, values, color) {
    if (!values || values.length < 2) return;
    color = color || '#ff2e88';

    mount(container, function (W, H) {
      container.innerHTML = '';
      var h = H || 46;
      var max = Math.max.apply(null, values);
      var min = Math.min.apply(null, values);
      var span = max - min || 1;
      var pts = values.map(function (v, i) {
        return {
          x: (i / (values.length - 1)) * W,
          y: h - 4 - ((v - min) / span) * (h - 8)
        };
      });

      var svg = make('svg', { width: W, height: h, viewBox: '0 0 ' + W + ' ' + h, class: 'spark-svg', preserveAspectRatio: 'none' });
      var gid = 'sparkGrad' + (uid++);
      var defs = make('defs');
      var grad = make('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 });
      grad.appendChild(make('stop', { offset: '0%', 'stop-color': color, 'stop-opacity': 0.3 }));
      grad.appendChild(make('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': 0 }));
      defs.appendChild(grad);
      svg.appendChild(defs);

      var line = smooth(pts, 0.14);
      svg.appendChild(make('path', {
        d: line + ' L ' + W + ' ' + h + ' L 0 ' + h + ' Z',
        fill: 'url(#' + gid + ')', stroke: 'none'
      }));
      svg.appendChild(make('path', {
        d: line, fill: 'none', stroke: color, 'stroke-width': 2,
        'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke'
      }));

      container.appendChild(svg);
    });
  }

  return {
    area: area,
    bars: bars,
    donut: donut,
    sparkline: sparkline
  };
})();
