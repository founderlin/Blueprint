export const newId = () => crypto.randomUUID();

export function diagram(input) {
  if (!Array.isArray(input.nodes) || !Array.isArray(input.edges) || input.nodes.length > 70 || input.edges.length > 120) throw new Error('流程结构无效或超过容量。');
  const seen = new Set();
  const nodes = input.nodes.map(item => {
    if (!item.id || seen.has(item.id) || !item.title?.trim()) throw new Error('流程节点必须有唯一标识和名称。');
    seen.add(item.id);
    return { id:item.id, title:item.title.slice(0,200), detail:(item.detail || '').slice(0,4500), internal:!!item.internal, human:!!item.human };
  });
  const edges = input.edges.filter(edge => seen.has(edge.from) && seen.has(edge.to))
    .map(edge => ({ from:edge.from, to:edge.to, label:(edge.label || '').slice(0,160) }));
  return { nodes, edges };
}

export function mergeDiagram(current, suggestion) {
  const target = diagram(suggestion);
  const proposed = new Map(target.nodes.map(item => [item.id,item]));
  const protectedIds = new Set(current.nodes.filter(item => item.human || item.internal).map(item => item.id));
  const removed = new Set(current.deleted || []);
  target.nodes = target.nodes.filter(item => !removed.has(item.id));
  target.edges = target.edges.filter(item => !removed.has(item.from) && !removed.has(item.to));
  const conflicts = [];
  for (const node of current.nodes.filter(item => protectedIds.has(item.id))) {
    const proposedNode = proposed.get(node.id);
    const index = target.nodes.findIndex(item => item.id === node.id);
    const inbound = current.edges.filter(edge => edge.from === node.id || edge.to === node.id);
    const newEdges = target.edges.filter(edge => edge.from === node.id || edge.to === node.id);
    const differs = inbound.some(edge => !newEdges.some(next => next.from === edge.from && next.to === edge.to && next.label === edge.label));
    if (!proposedNode || proposedNode.title !== node.title || proposedNode.detail !== node.detail || differs) {
      if (!node.internal) conflicts.push({ id:node.id, current:node, candidate:proposedNode || null, edges:newEdges });
      const neighbors = new Set(inbound.flatMap(e => [e.from,e.to]));
      for (const neighbor of neighbors) {
        if (neighbor !== node.id && !target.nodes.some(item => item.id === neighbor)) {
          const previous = current.nodes.find(item => item.id === neighbor);
          if (previous) target.nodes.push(previous);
        }
      }
      target.edges = target.edges.filter(edge => edge.from !== node.id && edge.to !== node.id).concat(inbound);
    }
    if (index === -1) target.nodes.push(node); else target.nodes[index] = node;
  }
  return { ...diagram(target), conflicts };
}

export function resolveChange(work, conflict, adopt) {
  if (!adopt) return { ...work, conflicts:work.conflicts.filter(item => item.id !== conflict.id) };
  const nodes = work.nodes.flatMap(item => item.id !== conflict.id ? [item] : conflict.candidate ? [{ ...conflict.candidate, human:true }] : []);
  const edges = work.edges.filter(edge => edge.from !== conflict.id && edge.to !== conflict.id).concat(conflict.edges);
  return { ...work, ...diagram({ nodes,edges }), conflicts:work.conflicts.filter(item => item.id !== conflict.id) };
}

export function sample() {
  return { title:'双工位外观检测方案', nodes:[
    { id:'feed',title:'共用上料',detail:'一台上料机为两条检测路径供料。供料能力待核实。' },
    { id:'left',title:'工位 A · 成像检测',detail:'采集图像并评估表面缺陷。' },
    { id:'right',title:'工位 B · 成像检测',detail:'与工位 A 并行，验收目标 ≤ 2 秒／件。',human:true },
    { id:'review',title:'人工复检',detail:'存疑件进行复检，每批留存首件原图。',human:true },
    { id:'release',title:'放行',detail:'确认合格后放行。' }
  ], edges:[
    {from:'feed',to:'left',label:'路径 A'},{from:'feed',to:'right',label:'路径 B'},
    {from:'left',to:'review',label:'存疑'},{from:'right',to:'review',label:'存疑'},
    {from:'left',to:'release',label:'合格'},{from:'right',to:'release',label:'合格'},
    {from:'review',to:'release',label:'复检通过'}
  ], conflicts:[], deleted:[] };
}
