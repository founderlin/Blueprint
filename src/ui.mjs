export const $ = id => document.getElementById(id);
export function el(tag, text, className) {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (className) n.className = className;
  return n;
}
export function btn(text, click, className) {
  const n = el('button', text, className);
  n.type = 'button';
  n.onclick = () => void perform(click);
  return n;
}
let timer;
export function status(text) {
  const n = $('notice');
  n.textContent = text;
  n.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { n.hidden = true; }, 8500);
}
export async function perform(callback) {
  try { await callback(); }
  catch (err) { status(err.message || String(err)); }
}
export async function api(path, data, method = 'POST') {
  const result = await fetch('/api/' + path, data === undefined ? {} : {
    method, body:JSON.stringify(data), headers:{ 'content-type':'application/json', 'Idempotency-Key':crypto.randomUUID() }
  });
  const json = await result.json();
  if (!result.ok) throw Object.assign(new Error(json.error || '操作未成功。'), { status:result.status });
  return json;
}
export function field(title, value, type = 'textarea') {
  const wrapper = el('label', title);
  const control = el(type);
  control.value = value ?? '';
  wrapper.append(control);
  return { wrapper, control };
}
export function modal(title, box, ...actions) {
  const dialog = $('dialog');
  dialog.close();
  const bar = el('div', null, 'dialog-actions');
  bar.append(btn('关闭', () => dialog.close()), ...actions);
  dialog.replaceChildren(el('h2', title), box, bar);
  dialog.showModal();
}
export const close = () => $('dialog').close();
export const escape = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
export function exportHtml(title, content) {
  const blob = new Blob(['<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>' + escape(title) +
    '</title><style>body{color:#242423;max-width:980px;margin:32px auto;padding:0 18px;font:16px/1.8 system-ui,sans-serif}h1{line-height:1.2}h2{margin-top:1.65em}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border-bottom:1px solid #ddd;text-align:left;padding:8px;vertical-align:top;overflow-wrap:anywhere}a{color:#234a90}li{margin:.6em 0}p{white-space:pre-wrap}@media print{tr{break-inside:avoid}}</style><main><h1>' + escape(title) + '</h1>' + content + '</main></html>'], { type:'text/html' });
  const link = el('a');
  link.href = URL.createObjectURL(blob);
  link.download = String(title).replace(/[\\/:*?"<>|]/g,' ').slice(0,100) + '.html';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
}
export function workbench(render) {
  let work, config, queue = Promise.resolve();
  const draw = next => { work = next; $('work-title').textContent = work.title; $('saved').textContent = '已保存 · 版本 ' + work.revision; render(work); };
  const open = next => { $('home').hidden = true; $('workspace').hidden = false; draw(next); window.scrollTo(0,0); };
  async function list() {
    const { items } = await api('works');
    $('recent').replaceChildren(...(items.length ? items.map(item =>
      btn(item.title, async () => open(await api('works/' + item.id)), 'recent-entry')) : [el('p','新作品会出现在这里。','recent-empty')]));
  }
  async function saveWith(base, draft) {
    $('saved').textContent = '正在保存';
    try { draw(await api('works/' + base.id, { baseRev:base.revision, draft }, 'PATCH')); }
    catch (error) {
      $('saved').textContent = '尚未同步';
      if (error.status === 409) modal('作品已有更新', el('p','可以打开新版本，或将这次编辑另存一份。'),
        btn('打开最新稿', async () => { draw(await api('works/' + base.id)); close(); }),
        btn('另存副本', async () => { const { id,revision,...copy } = draft; open(await api('works',copy)); close(); },'primary'));
      throw error;
    }
  }
  $('back').onclick = () => void perform(async () => { $('workspace').hidden = true; $('home').hidden = false; await list(); });
  $('history').onclick = () => void perform(async () => {
    const pane = el('div');
    for (const item of (await api('works/' + work.id + '/versions')).items.slice(0,60)) pane.append(btn('版本 ' + item.revision + ' · ' + new Date(item.changed).toLocaleString('zh-CN'), () =>
      modal('恢复版本 ' + item.revision, el('p','恢复将生成新版本，当前版本仍会保留。'),
        btn('恢复', async () => { draw(await api('works/' + work.id + '/restore',{ revision:item.revision,baseRev:work.revision })); close(); },'primary')), 'recent-entry'));
    modal('历史版本',pane);
  });
  $('settings').onclick = () => void perform(async () => {
    if (!config?.local) { modal('站点设置',el('p',config?.configured ? 'OpenAI 已配置。' : '请在私有 Sites 设置中配置 OPENAI_API_KEY。')); return; }
    const key = field('OpenAI API Key','','input');
    key.control.type = 'password';
    key.control.autocomplete = 'off';
    modal('本机设置',key.wrapper,btn('用于本次运行',async () => {
      const result = await api('config',{ key:key.control.value.trim() });
      config.configured = result.configured; key.control.value = ''; close(); status('OpenAI 已配置。');
    },'primary'));
  });
  void perform(async () => { config = await api('config'); $('storage').textContent = config.local ? '此电脑' : '私有云端'; await list(); });
  return {
    current: () => work,
    create: async value => open(await api('works',value)),
    save(transform,{ fresh = false } = {}) {
      const result = queue.catch(() => {}).then(async () => {
        const base = fresh ? await api('works/' + work.id) : work;
        if (base.id !== work.id) throw new Error('已经打开另一份作品。');
        await saveWith(base,transform(base));
      });
      queue = result;
      return result;
    },
    ensureKey() { if (!config?.configured) throw new Error('请先在「设置」配置 OpenAI API Key。'); },
  };
}
