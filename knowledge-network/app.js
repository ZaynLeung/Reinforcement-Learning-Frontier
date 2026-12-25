(() => {
  'use strict';
  const { groups, types, nodes, edges } = globalThis.RL_GRAPH;
  const $ = id => document.getElementById(id);
  const svg = $('graph');
  const groupById = new Map(groups.map(item => [item.id, item]));
  const typeById = new Map(types.map(item => [item.id, item]));
  const nodeById = new Map(nodes.map(item => [item.id, item]));
  const W = 1000, H = 536, cardW = 170, cardH = 48;
  const positions = new Map();
  const nodeElements = new Map();
  const repo = 'https://github.com/ZaynLeung/Reinforcement-Learning-Frontier/blob/main/';
  let selected = null;
  let zoom = 1;
  let visible = new Set();

  function html(tag, text, className) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (className) el.className = className;
    return el;
  }

  function shape(tag, attrs = {}) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    return el;
  }

  function swatch(group) {
    const dot = html('i', '', 'swatch');
    dot.style.setProperty('--swatch', group.color);
    dot.setAttribute('aria-hidden', 'true');
    return dot;
  }

  function addOptions(select, items) {
    for (const item of items) select.add(new Option(item.label, item.id));
  }

  function marker(id, color) {
    const el = shape('marker', { id, viewBox:'0 0 10 10', refX:9, refY:5,
      markerWidth:6, markerHeight:6, orient:'auto' });
    el.append(shape('path', { d:'M0 0 L10 5 L0 10 z', fill:color }));
    return el;
  }

  function curve(edge, index) {
    const a = positions.get(edge.source), b = positions.get(edge.target);
    if (a.x === b.x) {
      const side = a.x > 800 ? -1 : 1;
      const x = a.x + side * cardW / 2;
      const bend = x + side * (22 + (index % 3) * 4);
      return `M${x},${a.y} C${bend},${a.y} ${bend},${b.y} ${x + side * 2},${b.y}`;
    }
    const dir = Math.sign(b.x - a.x);
    const x1 = a.x + dir * cardW / 2, x2 = b.x - dir * (cardW / 2 + 2);
    const step = Math.abs(b.x - a.x) < 220 ? 19 : Math.min(94, Math.abs(x2 - x1) / 3);
    const gap1 = x1 + dir * step, gap2 = x2 - dir * step;
    if (Math.abs(b.x - a.x) < 220) return `M${x1},${a.y} C${gap1},${a.y} ${gap2},${b.y} ${x2},${b.y}`;
    // Route cross-column edges between the cards rather than beneath their labels.
    const via = [30, 158, 270, 383, 507][index % 5];
    const mid1 = x1 + dir * 22, mid2 = x2 - dir * 22;
    return `M${x1},${a.y} Q${mid1},${a.y} ${mid1},${(a.y + via) / 2} T${mid1 + dir * 15},${via} H${mid2 - dir * 15} Q${mid2},${via} ${mid2},${(b.y + via) / 2} T${x2},${b.y}`;
  }

  function makeGraph() {
    const defs = shape('defs');
    defs.append(marker('arrow', '#78999d'), marker('active-arrow', '#9cf5cb'));
    const lanes = shape('g', { 'aria-hidden':'true' });
    const connectors = shape('g', { 'aria-hidden':'true' });
    const cards = shape('g');
    svg.append(defs, lanes, connectors, cards);
    groups.forEach((group, col) => {
      const x = 100 + col * 200;
      lanes.append(shape('rect', { class:'lane', x:x - 92, y:16, width:184, height:504, rx:14 }));
      const list = nodes.filter(node => node.group === group.id);
      list.forEach((node, row) => positions.set(node.id, { x, y:list.length === 1 ? H / 2 : 98 + row * (340 / (list.length - 1)) }));
    });
    const edgeElements = edges.map((edge, i) => {
      const el = shape('path', { class:'edge', d:curve(edge, i), 'marker-end':'url(#arrow)' });
      connectors.append(el);
      return el;
    });
    for (const node of nodes) {
      const p = positions.get(node.id);
      const el = shape('g', { class:'node', transform:`translate(${p.x} ${p.y})`, role:'button', tabindex:0,
        'aria-label':node.label, 'aria-pressed':'false', 'data-id':node.id });
      el.style.setProperty('--node-color', groupById.get(node.group).color);
      const label = shape('text', { x:-58, y:5 });
      label.textContent = node.label;
      const title = shape('title');
      title.textContent = [node.label, node.aliases[0]].filter(Boolean).join(' · ');
      el.append(title, shape('rect', { x:-cardW / 2, y:-cardH / 2, width:cardW, height:cardH, rx:10 }),
        shape('circle', { cx:-70, cy:0, r:3.5 }), label);
      el.addEventListener('click', () => select(node.id, 'map'));
      el.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          select(node.id, 'map');
        }
      });
      nodeElements.set(node.id, el);
      cards.append(el);
    }
    return edgeElements;
  }

  function renderDetails() {
    const details = $('details');
    const node = nodeById.get(selected);
    const kicker = html('p', '02 / INSPECTOR', 'eyebrow');
    const title = html('h2', node?.label || '探索技术主题');
    title.id = 'details-title';
    details.replaceChildren(kicker, title);
    if (!node) {
      details.append(html('p', '选择一个技术节点，查看主题说明、资源入口和带方向的关系。'));
      return;
    }
    const link = html('a', '查看主题资源 ↗');
    link.href = repo + node.section;
    details.append(html('p', node.description), link, html('h3', '相邻技术关系'));
    const related = edges.filter(edge => (edge.source === selected || edge.target === selected) &&
      (!$('relation').value || edge.type === $('relation').value));
    if (!related.length) {
      details.append(html('p', '当前关系类型下无相邻节点。'));
      return;
    }
    const list = html('ul');
    for (const edge of related) {
      const outgoing = edge.source === selected;
      const other = nodeById.get(outgoing ? edge.target : edge.source);
      const item = html('li');
      const button = html('button', other.label, 'detail-link');
      button.type = 'button';
      button.addEventListener('click', () => select(other.id, 'details'));
      item.append(html('span', `${outgoing ? '出边 →' : '入边 ←'} ${typeById.get(edge.type).label}`, 'direction'), button,
        html('p', edge.note, 'relation-note'));
      list.append(item);
    }
    details.append(list);
  }

  function select(id, source) {
    if (!visible.has(id)) {
      $('search').value = '';
      $('group').value = '';
    }
    selected = id;
    refresh();
    if (source === 'map') nodeElements.get(id).focus({ preventScroll:true });
    else if (source === 'details') {
      const title = $('details-title');
      title.tabIndex = -1;
      title.focus();
    } else $('topics').querySelector('[aria-pressed="true"]')?.focus();
  }

  function refresh() {
    const query = $('search').value.trim().toLowerCase();
    const group = $('group').value, type = $('relation').value;
    const matching = edges.filter(edge => !type || edge.type === type);
    const endpoints = new Set(matching.flatMap(edge => [edge.source, edge.target]));
    visible = new Set(nodes.filter(node => (!group || node.group === group) && (!type || endpoints.has(node.id)) &&
      (!query || [node.label, node.description, ...node.aliases].join(' ').toLowerCase().includes(query))).map(node => node.id));
    if (!visible.has(selected)) selected = null;
    const adjacent = new Set([selected]);
    let numEdges = 0;
    edges.forEach((edge, i) => {
      const seen = (!type || edge.type === type) && visible.has(edge.source) && visible.has(edge.target);
      const active = seen && (edge.source === selected || edge.target === selected);
      if (seen) numEdges++;
      if (active) { adjacent.add(edge.source); adjacent.add(edge.target); }
      const el = edgeElements[i];
      el.style.display = seen ? '' : 'none';
      el.classList.toggle('focus', active);
      el.classList.toggle('dim', Boolean(selected) && !active);
      el.setAttribute('marker-end', active ? 'url(#active-arrow)' : 'url(#arrow)');
    });
    const topics = $('topics');
    const list = document.createDocumentFragment();
    for (const node of nodes) {
      const el = nodeElements.get(node.id);
      const seen = visible.has(node.id);
      const active = node.id === selected;
      el.style.display = seen ? '' : 'none';
      el.classList.toggle('dim', Boolean(selected) && !adjacent.has(node.id));
      el.classList.toggle('selected', active);
      el.setAttribute('aria-pressed', active);
      if (!seen) continue;
      const item = html('li');
      const button = html('button', '', 'topic-button');
      button.type = 'button';
      button.setAttribute('aria-pressed', active);
      button.append(swatch(groupById.get(node.group)), node.label);
      button.addEventListener('click', () => select(node.id, 'list'));
      item.append(button);
      list.append(item);
    }
    if (!visible.size) list.append(html('li', '没有匹配的主题。请调整筛选条件。', 'empty'));
    topics.replaceChildren(list);
    $('visible-count').textContent = `${visible.size} 个主题 · ${numEdges} 条关系`;
    renderDetails();
  }

  function setZoom(value) {
    zoom = Math.min(2, Math.max(1, value));
    svg.style.width = `${zoom * 100}%`;
    svg.style.minWidth = `${zoom * 710}px`;
    $('zoom-out').disabled = zoom === 1;
    $('zoom-in').disabled = zoom === 2;
    if (zoom === 1) {
      svg.parentElement.scrollLeft = 0;
      svg.parentElement.scrollTop = 0;
    }
  }

  $('topic-total').textContent = nodes.length;
  $('relation-total').textContent = edges.length;
  addOptions($('group'), groups);
  addOptions($('relation'), types);
  for (const group of groups) {
    const el = html('span');
    el.append(swatch(group), group.label);
    $('legend').append(el);
  }
  const edgeElements = makeGraph();
  $('search').addEventListener('input', refresh);
  $('group').addEventListener('change', refresh);
  $('relation').addEventListener('change', refresh);
  $('reset').addEventListener('click', () => {
    for (const id of ['search', 'group', 'relation']) $(id).value = '';
    selected = null;
    setZoom(1);
    refresh();
  });
  $('fit').addEventListener('click', () => setZoom(1));
  $('zoom-in').addEventListener('click', () => setZoom(zoom + .25));
  $('zoom-out').addEventListener('click', () => setZoom(zoom - .25));
  setZoom(1);
  refresh();
})();
