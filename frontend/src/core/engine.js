/* ---- core/engine.js ---- */
/*
 * Engine giao diện: biến template `.dc.html` (với {{ biểu thức }}, <sc-for>, onClick, ...) thành DOM
 * và cập nhật tại chỗ mỗi khi setState(), nên con trỏ nhập liệu, cuộn và animation không bị mất.
 */
(function () {
  var BIND = /\{\{\s*([^{}]+?)\s*\}\}/g;
  var BOOLS = { checked: 1, disabled: 1, selected: 1, hidden: 1, readonly: 1, autofocus: 1 };
  function lookup(scope, path) { var v = scope, ks = path.split('.'); for (var i = 0; i < ks.length; i++) { if (v == null) return undefined; v = v[ks[i]]; } return v; }
  function fmt(v) { return v == null ? '' : String(v); }
  function single(str) { var m = /^\s*\{\{\s*([^{}]+?)\s*\}\}\s*$/.exec(str); return m ? m[1] : null; }
  function camel(s) { return s.replace(/-([a-z])/g, function (m, c) { return c.toUpperCase(); }); }

  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = {}; this.__dead = false; this.__q = false; }
    setState(p) {
      Object.assign(this.state, typeof p === 'function' ? p(this.state) : p);
      if (this.__q || this.__dead) return;
      this.__q = true;
      var self = this;
      Promise.resolve().then(function () { self.__q = false; if (!self.__dead && self.__render) self.__render(); });
    }
  }
  window.DCLogic = DCLogic;

  function walk(node, ups) {
    if (node.nodeType === 3) {
      if (node.data.indexOf('{{') < 0) return;
      var t = node.data;
      ups.push(function (scope) { var s = t.replace(BIND, function (m, p) { return fmt(lookup(scope, p)); }); if (node.data !== s) node.data = s; });
      return;
    }
    if (node.nodeType !== 1 || node.tagName === 'SC-FOR') return;
    var el = node;
    Array.prototype.slice.call(el.attributes).forEach(function (a) {
      var name = a.name, val = a.value, path = single(val);
      var isEv = /^on[a-z]+$/.test(name) || name.indexOf('sc-camel-on-') === 0;
      if (isEv && path) {
        var ev = name.replace(/^sc-camel-on-/, '').replace(/^on/, '').replace(/-/g, '').toLowerCase();
        el.removeAttribute(name);
        var h = { fn: null };
        var evs = (ev === 'change' && el.tagName === 'INPUT' && el.type === 'range') ? ['change', 'input'] : [ev];
        evs.forEach(function (e2) { el.addEventListener(e2, function (e) { if (h.fn) h.fn(e); }); });
        ups.push(function (scope) { h.fn = lookup(scope, path); });
        return;
      }
      var real = name;
      if (name.indexOf('sc-camel-') === 0) { real = camel(name.slice(9)); el.removeAttribute(name); if (val.indexOf('{{') < 0) { el.setAttribute(real, val); return; } }
      if (val.indexOf('{{') < 0) return;
      if (real === name) el.removeAttribute(name);
      var last;
      ups.push(function (scope) {
        var v = path ? lookup(scope, path) : val.replace(BIND, function (m, p) { return fmt(lookup(scope, p)); });
        if (real === 'value' && 'value' in el) { var s = fmt(v); if (el.value !== s) el.value = s; return; }
        if (BOOLS[real]) { el[real] = !!v; return; }
        var s2 = (path && v == null) ? '' : String(v);
        if (s2 !== last) { last = s2; el.setAttribute(real, s2); }
      });
    });
    Array.prototype.slice.call(el.childNodes).forEach(function (k) {
      if (k.nodeType === 1 && k.tagName === 'SC-FOR') forBlock(k, el, ups); else walk(k, ups);
    });
  }

  function forBlock(tpl, parent, ups) {
    var anchor = document.createComment('for');
    parent.replaceChild(anchor, tpl);
    var listPath = single(tpl.getAttribute('list')), as = tpl.getAttribute('as'), insts = [];
    function make() {
      var holder = document.createElement('div'), iu = [];
      Array.prototype.slice.call(tpl.childNodes).forEach(function (c) { holder.appendChild(c.cloneNode(true)); });
      Array.prototype.slice.call(holder.childNodes).forEach(function (k) {
        if (k.nodeType === 1 && k.tagName === 'SC-FOR') forBlock(k, holder, iu); else walk(k, iu);
      });
      return { nodes: Array.prototype.slice.call(holder.childNodes), ups: iu };
    }
    ups.push(function (scope) {
      var arr = lookup(scope, listPath) || [];
      while (insts.length < arr.length) { var inst = make(); inst.nodes.forEach(function (n) { anchor.parentNode.insertBefore(n, anchor); }); insts.push(inst); }
      while (insts.length > arr.length) { var r = insts.pop(); r.nodes.forEach(function (n) { n.parentNode && n.parentNode.removeChild(n); }); }
      arr.forEach(function (item, i) { var s = Object.create(scope); s[as] = item; insts[i].ups.forEach(function (u) { u(s); }); });
    });
  }

  /* Gắn một trang vào container, trả về instance (có __dead để dừng cập nhật khi rời trang). */
  SB.mountPage = function (name, container) {
    var inst = new (SB.screens[name] || SB.Screen)(arguments[2] || {});
    var frag = new DOMParser().parseFromString('<body>' + SB.templates[name] + '</body>', 'text/html').body, ups = [];
    SB.localize(frag);
    Array.prototype.slice.call(frag.childNodes).forEach(function (k) {
      if (k.nodeType === 1 && k.tagName === 'SC-FOR') forBlock(k, frag, ups); else walk(k, ups);
    });
    while (frag.firstChild) container.appendChild(frag.firstChild);
    inst.__render = function () { var vals = inst.renderVals() || {}; ups.forEach(function (u) { u(vals); }); };
    inst.__render();
    return inst;
  };
})();

