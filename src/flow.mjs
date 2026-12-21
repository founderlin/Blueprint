const xml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[char]);
const split = text => Array.from(text || '');
function arrange(nodes, edges) {
  const levels = new Map(nodes.map(node => [node.id,0]));
  const indegree = new Map(nodes.map(node => [node.id,0]));
  for (const edge of edges) if (edge.from !== edge.to) indegree.set(edge.to,(indegree.get(edge.to)||0)+1);
  const queue = nodes.filter(node => !indegree.get(node.id));
  const visited = new Set();
  for (const node of queue) {
    visited.add(node.id);
    for (const edge of edges.filter(edge => edge.from === node.id && edge.to !== node.id)) {
      levels.set(edge.to,Math.max(levels.get(edge.to),levels.get(node.id)+1));
      indegree.set(edge.to,indegree.get(edge.to)-1);
      if (indegree.get(edge.to) === 0) queue.push(nodes.find(item=>item.id===edge.to));
    }
  }
  for (const node of nodes) if (!visited.has(node.id)) levels.set(node.id,Math.min(18,levels.get(node.id)));
  const rows = new Map();
  for (const node of nodes) {
    const level = levels.get(node.id);
    if (!rows.has(level)) rows.set(level,[]);
    rows.get(level).push(node);
  }
  const widest = Math.max(1,...[...rows.values()].map(row=>Math.min(row.length,3)));
  const width = widest * 224 + 42;
  let y = 28;
  const positions = new Map();
  for (const [,row] of [...rows.entries()].sort(([a],[b])=>a-b)) {
    for (let start=0;start<row.length;start+=3) {
      const band=row.slice(start,start+3);
      for(const [index,node] of band.entries()) positions.set(node.id,{x:width/2+(index-(band.length-1)/2)*218,y});
      y+=119;
    }
  }
  return { positions,width,height:y-22 };
}

export function flowMarkup(nodes, links) {
  if (!nodes.length) return '';
  const ids = new Set(nodes.map(item=>item.id));
  const edges = links.filter(edge=>ids.has(edge.from)&&ids.has(edge.to));
  const {positions,width,height}=arrange(nodes,edges);
  const lines=edges.map(edge=>{
    const a=positions.get(edge.from),b=positions.get(edge.to);
    const down=b.y>a.y;
    const route=down ? 'M '+a.x+' '+(a.y+51)+' C '+a.x+' '+(a.y+89)+' '+b.x+' '+(b.y-36)+' '+b.x+' '+b.y
      : 'M '+(a.x+85)+' '+(a.y+26)+' C '+(Math.max(a.x,b.x)+110)+' '+(a.y+50)+' '+(Math.max(a.x,b.x)+110)+' '+(b.y-8)+' '+(b.x+80)+' '+b.y;
    return '<path d="'+route+'" fill="none" stroke="#9d8c84" stroke-width="1.7" marker-end="url(#arrow)"/>';
  }).join('');
  const blocks=nodes.map((item,index)=>{
    const {x,y}=positions.get(item.id),chars=split(item.title);
    const label=(chars.length>15?chars.slice(0,14).join('')+'…':item.title);
    return '<g data-node="'+xml(item.id)+'" role="button" tabindex="0" aria-label="'+xml(item.title)+'"><title>'+xml(item.title)+'</title><rect x="'+(x-86)+'" y="'+y+'" width="172" height="51" rx="8" fill="#fff" stroke="'+(item.human?'#af4337':'#d2c9c0')+'"/><text x="'+(x-76)+'" y="'+(y+19)+'" font-size="10" fill="#a04539">'+(index+1)+'</text><text x="'+x+'" y="'+(y+34)+'" text-anchor="middle" font-size="13" fill="#292825">'+xml(label)+'</text></g>';
  }).join('');
  return '<svg class="diagram" role="img" aria-label="方案流程图" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+height+'"><defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 1 1 L 9 5 L 1 9" fill="none" stroke="#9d8c84"/></marker></defs>'+lines+blocks+'</svg>';
}
