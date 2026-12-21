import { $,el,btn,status,perform,api,field,modal,close,escape,exportHtml,workbench } from './ui.mjs';
import { diagram, mergeDiagram, newId, resolveChange, sample } from './diagram.mjs';
import { flowMarkup } from './flow.mjs';

const book = workbench(render);
function render(work) {
  const flow = el('div',null,'flow-panel');
  const graph = el('div',null,'graph');
  graph.innerHTML = flowMarkup(work.nodes,work.edges);
  for (const item of graph.querySelectorAll('[data-node]')) {
    const open = () => edit(work.nodes.find(node=>node.id===item.dataset.node));
    item.addEventListener('click',open);
    item.addEventListener('keydown',event=>{if (event.key === 'Enter' || event.key === ' ') { event.preventDefault();open(); }});
  }
  const edges = el('div',null,'edges');
  for (const [index,item] of work.nodes.entries()) {
    const card = btn(item.title,() => edit(item),'node-card');
    card.prepend(el('span',String(index+1).padStart(2,'0'),'node-number'));
    if (item.internal || item.human) card.append(el('small',item.internal ? '内部' : '人工'));
    flow.append(card);
  }
  for (const edge of work.edges) {
    const start = work.nodes.find(item => item.id === edge.from);
    const end = work.nodes.find(item => item.id === edge.to);
    if (start && end) edges.append(el('div',start.title + ' → ' + end.title + (edge.label ? ' · ' + edge.label : '')));
  }
  $('visual').replaceChildren(graph,flow,edges);
  $('notes').replaceChildren(...work.nodes.map(item => {
    const section = el('div',null,'pair');
    section.append(el('h3',item.title),el('p',item.detail),btn('编辑',() => edit(item),'link'));
    const conflict = work.conflicts?.find(change => change.id === item.id);
    if (conflict) {
      const cue = el('div',null,'proposal');
      cue.append(el('strong','涉及人工修改'),el('p',conflict.candidate ? conflict.candidate.title + ' · ' + conflict.candidate.detail : 'AI 建议删除此节点及相关连线。'),
        btn('保留我的修改',() => book.save(current => resolveChange(current,conflict,false))),
        btn('采用建议',() => book.save(current => resolveChange(current,conflict,true)),'primary'));
      section.append(cue);
    }
    return section;
  }));
}
function edit(item = { title:'',detail:'',id:newId() }) {
  const chosen = book.current();
  const pane = el('div');
  const title = field('节点名称',item.title,'input');
  const details = field('对应说明',item.detail);
  const internal = el('input');
  internal.type = 'checkbox'; internal.checked = !!item.internal;
  const toggle = el('label','内部内容（外发时隐藏）');
  toggle.prepend(internal); toggle.className = 'inline-check';
  pane.append(title.wrapper,details.wrapper,toggle);
  const actions = [btn('保存节点',async () => {
    const updated = { id:item.id,title:title.control.value.trim(),detail:details.control.value.trim(),internal:internal.checked,human:true };
    if (!updated.title) throw new Error('请填写节点名称。');
    await book.save(work => ({...work,nodes:work.nodes.some(node => node.id === item.id) ? work.nodes.map(node => node.id === item.id ? updated : node) : [...work.nodes,updated]}));
    close();
  },'primary')];
  if (chosen.nodes.some(node => node.id === item.id)) {
    actions.unshift(btn('AI 改此节点',() => revise(item.id)),btn('删除节点',() => {
      modal('删除节点及相关连线',el('p',item.title),btn('删除',async () => {
        await book.save(work => ({...work,nodes:work.nodes.filter(node => node.id !== item.id),edges:work.edges.filter(edge => edge.from !== item.id && edge.to !== item.id),deleted:[...(work.deleted||[]),item.id],conflicts:(work.conflicts||[]).filter(change => change.id !== item.id)}));
        close();
      }));
    }));
  }
  modal('图文节点',pane,...actions);
}
function connections() {
  const work = book.current(), pane = el('div');
  const fields = ['从节点','到节点'].map(label => {
    const wrapper = el('label',label), select = el('select');
    for (const item of work.nodes) { const option = el('option',item.title); option.value = item.id; select.append(option); }
    wrapper.append(select); pane.append(wrapper); return select;
  });
  const label = field('条件或备注','','input');
  pane.append(label.wrapper);
  for (const [index,edge] of work.edges.entries()) {
    const from = work.nodes.find(item => item.id === edge.from)?.title;
    const to = work.nodes.find(item => item.id === edge.to)?.title;
    pane.append(btn('移除　' + from + ' → ' + to,async () => {
      await book.save(current => ({...current,edges:current.edges.filter((item,i) => i !== index || item.from !== edge.from || item.to !== edge.to)}));
      connections();
    },'recent-entry'));
  }
  modal('编辑连线',pane,btn('添加连线',async () => {
    const [from,to] = fields.map(item => item.value);
    if (!from || !to) throw new Error('先创建节点。');
    await book.save(current => ({...current,edges:[...current.edges,{from,to,label:label.control.value.trim()}]}));
    close();
  },'primary'));
}
function revise(target) {
  const request = field('希望怎么改？','');
  modal('更新图文方案',request.wrapper,btn('生成修改',async () => {
    book.ensureKey();
    const base = book.current();
    const visible = base.nodes.filter(node => !node.internal);
    const allowed = new Set(visible.map(node => node.id));
    close();
    $('saved').textContent = 'AI 正在更新方案';
    let proposal;
    try {
      proposal = await api('draw',{ instruction:request.control.value.trim(),target,nodes:visible.map(({human,internal,...node}) => node),edges:base.edges.filter(edge => allowed.has(edge.from)&&allowed.has(edge.to)) });
      if (book.current().id !== base.id) return;
      await book.save(work => ({...work,...mergeDiagram(work,proposal)}),{fresh:true});
    } finally { if (book.current().id === base.id) $('saved').textContent = '版本 ' + book.current().revision; }
  },'primary'));
}
function exportPlan() {
  const work = book.current();
  const nodes = work.nodes.filter(node => !node.internal), ids = new Set(nodes.map(node => node.id));
  const notes = nodes.map(node => '<h2>' + escape(node.title) + '</h2><p>' + escape(node.detail) + '</p>').join('');
  const edges = work.edges.filter(edge => ids.has(edge.from)&&ids.has(edge.to)).map(edge => '<li>' + escape(nodes.find(node=>node.id===edge.from).title) + ' → ' + escape(nodes.find(node=>node.id===edge.to).title) + (edge.label?' · '+escape(edge.label):'') + '</li>').join('');
  modal('外发预览',el('p',nodes.length + ' 个可见节点 · ' + (work.nodes.length - nodes.length) + ' 个内部节点已隐藏。'),btn('下载 HTML',() => { exportHtml(work.title,'<h2>流程</h2><div style="max-width:720px">'+flowMarkup(nodes,work.edges)+'</div><ol>'+edges+'</ol>'+notes); close(); },'primary'));
}
$('entry').onsubmit = event => {
  event.preventDefault();
  void perform(async () => {
    book.ensureKey();
    const button = event.submitter;
    button.disabled = true;
    button.textContent = '整理讨论中…';
    try { const result = await api('draw',{instruction:$('source').value.trim()}); await book.create({...result,conflicts:[]}); }
    finally { button.disabled = false; button.textContent = '画出方案'; }
  });
};
$('sample').onclick = () => void perform(() => book.create(sample()));
$('blank').onclick = () => void perform(() => book.create({ title:'未命名方案',nodes:[],edges:[],conflicts:[] }));
$('import').onclick = () => $('file').click();
$('file').onchange = () => void perform(async () => {
  const chosen = $('file').files[0];
  $('file').value = '';
  if (!chosen) return;
  if (chosen.size > 1_200_000) throw new Error('请先减少工程大小或分章导入。');
  const raw = await chosen.text();
  if (/\.json$/i.test(chosen.name)) {
    const data = JSON.parse(raw);
    if (data.app === 'Tujie1') {
      const p = data.file?.p;
      const sections = p?.doc?.sections || p?.doc || p?.sections || p?.arranged || p?.blocks;
      if (!Array.isArray(sections)) throw new Error('此旧工程格式尚未识别。请导出可读稿后粘贴。');
      const edges = [];
      const nodes = sections.flatMap((section,index) => {
        if (!section.steps?.length) return [{id:section.id||newId(),title:section.title||'章节 '+(index+1),detail:section.text||section.body||'',internal:!!section.internal,human:true}];
        return section.steps.map((step,i) => {
          if (i > 0) edges.push({from:section.steps[i-1].id,to:step.id,label:step.condition||''});
          return {id:step.id,title:step.action||step.actor||'流程步骤',detail:[step.actor,step.system,step.condition,step.result,step.branch].filter(Boolean).join(' · '),internal:!!section.internal,human:true};
        });
      });
      await book.create({title:p.title||chosen.name,...diagram({nodes,edges}),conflicts:[]});
    } else await book.create({title:data.title||chosen.name,...diagram(data),conflicts:[]});
    return;
  }
  $('source').value = raw;
  $('source').focus();
});
$('add').onclick = () => edit();
$('connect').onclick = connections;
$('revise').onclick = () => revise();
$('export').onclick = exportPlan;
