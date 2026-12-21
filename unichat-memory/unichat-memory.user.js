// ==UserScript==
// @name         유니챗 지난 이야기 일괄 편집기
// @namespace    local.unichat.memory
// @version      3.3.1
// @updateURL    https://raw.githubusercontent.com/magalet35-cyber/-/main/unichat-memory/unichat-memory.user.js
// @downloadURL  https://raw.githubusercontent.com/magalet35-cyber/-/main/unichat-memory/unichat-memory.user.js
// @description  현재 에피소드의 장기기억을 비교하고 직접 편집합니다.
// @match        https://www.univers.chat/*
// @grant        none
// @noframes
// @run-at       document-idle
// ==/UserScript==
(() => {
  'use strict';
  const endpoint = '/api/ai/play/episode-memory';
  const session = () => location.pathname.match(/^\/play\/([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})\/?$/i)?.[1];
  const requireThat = (ok, message) => { if (!ok) throw Error(message); };
  const turn = n => Number.isSafeInteger(n) && n >= 0;
  function validateRecords(records) {
    const ids = new Set();
    for (const r of records) {
      requireThat(r && typeof r.id === 'string' && /^\S+$/.test(r.id) && !ids.has(r.id) &&
        [r.fromTurn,r.toTurn,r.availableTurn].every(turn) && typeof r.originalText === 'string' &&
        typeof r.text === 'string' && ['active','hidden','stale','review'].includes(r.visibility), '원본 기억 형식 또는 ID 오류');
      ids.add(r.id);
    }
  }
  function validate(v) {
    requireThat(v?.registered === true && [v.revision,v.controlRevision,v.observedTurn,v.processedTurn].every(turn) &&
      typeof v.enabled === 'boolean' && Array.isArray(v.controls) && Array.isArray(v.records), '전체 기억 응답을 확인할 수 없습니다.');
    validateRecords(v.records);
    return v;
  }
  const host = document.createElement('div');
  if (document.getElementById('uc-memory-bulk-v1')) return;
  host.id = 'uc-memory-bulk-v1';
  document.body.append(host);
  const root = host.attachShadow({mode:'open'});
  root.innerHTML = `<style>
  :host{font:14px/1.5 system-ui,sans-serif;color-scheme:inherit}
  *{box-sizing:border-box}
  [hidden]{display:none!important}
  dialog{--edge:#dce5f1;--soft:#eff5fd;--accent:#2557a9;--muted:#53647d;
    color-scheme:only light;accent-color:var(--accent);color:#111b2e;background:#fff;
    border:1px solid var(--edge);border-radius:16px;padding:0;max-width:98vw;max-height:96dvh;font:inherit;
    box-shadow:0 20px 64px #172f5540}
  dialog::backdrop{background:#14234475}
  #editor[open]{display:flex;flex-direction:column;width:min(1280px,96vw);height:min(860px,92dvh);overflow:hidden}
  h2,h3,p{margin:0}h2{font-size:19px;letter-spacing:-.025em}h3{font-size:15px}
  button,input,textarea,select,summary{font:inherit;color:inherit}
  button,select,input[type=search],input[type=number],textarea,summary{border:1px solid var(--edge);background:#fff;border-radius:8px;padding:6px 10px}
  button,summary{cursor:pointer}button:hover,summary:hover{background:var(--soft)}
  button:disabled{opacity:.48;cursor:default}
  dialog :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
  input[type=checkbox]{vertical-align:middle}
  input[type=number]{width:7ch}
  pre,textarea{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere}
  textarea{margin:0;line-height:1.65}textarea[aria-invalid=true]{border-color:#c3434d}
  small{font-size:12px}mark{background:#ffdf87;color:#241a02}
  header,footer{padding:12px 16px;flex:none}header{border-bottom:1px solid var(--edge)}footer{border-top:1px solid var(--edge)}
  .bar,footer,.cardhead{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  .spacer{flex:1}footer{justify-content:flex-end}
  .brand{display:flex;gap:8px;align-items:center}
  .brand svg{color:var(--accent);flex:none}
  #editor>header .bar+.bar{margin-top:9px}
  #query{min-width:0;width:220px;background:#f7faff}
  #close{padding:4px 9px;font-size:19px;line-height:1.2}
  #counts,#message{color:var(--muted);font-size:12px}
  #message{white-space:pre-line;overflow-wrap:anywhere;max-height:4em;overflow:auto;flex:1;min-width:0}
  #message:empty{display:none}
  #save:not(:disabled),#applyImport{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:650}
  #shownHidden[aria-pressed=true]{color:#214c94;background:#e8f1fd;border-color:#c6d9f4;font-weight:650}
  details.tools{position:relative;z-index:2}details.tools summary{list-style:none}
  details.tools summary::-webkit-details-marker{display:none}
  .tool-menu{position:absolute;right:0;top:calc(100% + 6px);z-index:1;display:grid;grid-template-columns:1fr 1fr;gap:6px;width:min(290px,85vw);padding:10px;background:#fff;border:1px solid var(--edge);border-radius:10px;box-shadow:0 8px 24px #172f5530}
  .tool-menu label{display:flex;align-items:center;gap:4px;padding:4px 0}
  #workspace{flex:1;min-height:0;display:grid;grid-template-columns:minmax(235px,25%) minmax(0,1fr)}
  #sidebar{display:flex;flex-direction:column;min-height:0;min-width:0;background:#f7faff;border-right:1px solid var(--edge)}
  .sidehead{padding:12px 14px 9px;border-bottom:1px solid var(--edge)}
  .sidehead .bar{margin-top:8px;gap:5px}.sidehead button{padding:4px 7px;font-size:12px}
  #list{flex:1;min-height:0;overflow:auto;padding:5px 8px 12px;overscroll-behavior:contain}
  #empty,#detailEmpty{padding:18px;color:var(--muted)}
  .grouphead,.navrow{display:flex;align-items:center;gap:4px;min-width:0}
  .grouphead{margin-top:4px;padding:4px 3px}.grouphead button,.navrow button{border:0;background:transparent;text-align:left;min-width:0}
  .grouphead button{font-size:13px;font-weight:650;flex:1;padding:6px 3px}
  .grouphead button:hover,.navrow button:hover{color:var(--accent)}
  .navrow{margin:1px 0 1px 12px;border-radius:7px;padding:0 5px 0 3px}
  .navrow.active{background:#dceafe;box-shadow:inset 2px 0 var(--accent)}
  .navrow button{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:7px 3px;font-size:13px}
  .navrow input{flex:none}
  .badge,.navstate{border-radius:5px;padding:1px 6px;white-space:nowrap;font-size:11px;background:#eef2f7}
  .navstate:empty{display:none}
  [data-state=수정] :is(.badge,.navstate){background:#ffedc9;color:#634200}
  [data-state=신규] :is(.badge,.navstate){background:#dff2e8;color:#195c3b}
  [data-state="삭제 예정"] :is(.badge,.navstate){background:#f9e1e1;color:#8e323c}
  #detail{min-width:0;min-height:0;display:flex;flex-direction:column}
  #detail article{flex:1;min-height:0;display:flex;flex-direction:column;padding:14px 16px;gap:12px}
  .cardhead{justify-content:flex-start}.cardhead button{font-size:12px}.cardhead .turn{color:var(--muted)}
  .cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));flex:1;min-height:0;overflow:hidden;border:1px solid var(--edge);border-radius:11px}
  .pane{display:flex;flex-direction:column;min-height:0;min-width:0}
  .pane+.pane{border-left:1px solid var(--edge)}
  .pane-title{display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:40px;padding:6px 12px;background:#eaf2fc;border-bottom:1px solid var(--edge);font-weight:650}
  .pane-title button{font-size:12px;padding:3px 7px}
  .pane pre,.pane textarea{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;margin:0;padding:14px;border:0;border-radius:0;line-height:1.65}
  .pane textarea{resize:none;width:100%;field-sizing:fixed;outline-offset:-3px}
  .pane pre.matches{flex:0 1 auto;max-height:5em;background:#fafcff;border-top:1px solid var(--edge)}
  .pane .count{text-align:right;color:var(--muted);padding:6px 12px;border-top:1px solid var(--edge)}
  mark.removed{background:#f8d8dd;color:#56212b}mark.added{background:#d9e9ff;color:#123464}
  #back,.view-tabs{display:none}
  #launch{position:fixed;right:12px;top:64px;z-index:990;width:40px;height:40px;padding:8px;border:0;background:transparent;color:var(--book-color,var(--muted-foreground,CanvasText))}
  #importBox{width:min(470px,95vw)}
  #importBox p{padding:9px 16px;overflow-wrap:anywhere}#importBox p+p{padding-top:0;color:var(--muted)}
  @media(max-width:720px){
    #editor[open]{width:98vw;height:96dvh}
    #editor>header{position:relative}
    header,footer{padding:8px 10px}
    #editor>footer{padding-bottom:max(8px,env(safe-area-inset-bottom))}
    #message{flex-basis:100%;max-height:3.5em}
    #editor>header .bar{gap:5px}h2{font-size:17px}
    #query{flex:1;width:8ch;font-size:16px}#sort{max-width:95px}
    #editor>header button,#editor>header summary{padding:5px 7px;font-size:13px}
    #editor>header #close{font-size:19px}
    #workspace{display:flex;flex-direction:column}
    #sidebar,#detail{flex:1;border:0}
    #workspace:not([data-mobile-detail]) #detail,#workspace[data-mobile-detail] #sidebar{display:none}
    #workspace[data-mobile-detail] #back{display:inline-block;margin:8px 10px 0;align-self:flex-start}
    #detail article{padding:8px 10px;gap:8px}
    .navrow button,.grouphead button{padding-block:10px}
    .navrow input,.grouphead input{width:17px;height:17px}
    .view-tabs{display:flex;gap:4px;border-radius:8px;background:#eff5fd;padding:3px}
    .view-tabs button{flex:1;border-color:transparent;background:transparent}
    .view-tabs button[aria-pressed=true]{background:#fff;border-color:#ccd9ec;color:#214c94;font-weight:650}
    .cols{display:flex;flex-direction:column}
    .cols .pane{flex:1;border:0}
    .cols[data-view=edited] .pane-before,.cols[data-view=original] .pane-after{display:none}
    .pane textarea{font-size:16px}
  }
  </style>
  <button id="launch" hidden title="지난 이야기 편집" aria-label="지난 이야기 편집"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5.5C9 3.8 5.5 3.5 2 4.5v14c3.5-1 7-.7 10 1 3-1.7 6.5-2 10-1v-14c-3.5-1-7-.7-10 1Zm0 0v14"/></svg></button>
  <dialog id="editor" aria-labelledby="editorTitle">
    <header>
      <div class="bar">
        <div class="brand"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4H4v16h5m6-16h5v16h-5M9 9l-3 3 3 3m6-6 3 3-3 3M12 6v12"/></svg><h2 id="editorTitle">지난 이야기 편집</h2></div>
        <div class="spacer"></div><button id="close" aria-label="닫기">×</button>
      </div>
      <div class="bar">
        <input type="search" id="query" placeholder="기억 또는 턴 검색" aria-label="기억 또는 턴 검색"><button id="clear" aria-label="검색 초기화">초기화</button>
        <details class="tools"><summary>도구</summary><div class="tool-menu">
          <label><input id="changed" type="checkbox">변경만</label><label><input id="selected" type="checkbox">선택만</label>
          <button id="fold">전체 접기</button><button id="expand">전체 펼치기</button>
          <button id="hide">선택 삭제</button><button id="restore">선택 복원</button>
          <button id="copy">전체 복사</button><button id="copySel">선택 복사</button>
          <button id="backup">전체 JSON 백업</button><button id="backupSel" title="저장된 기억만 선택하세요. 미저장 초안은 제외됩니다.">선택 JSON 백업</button><button id="import">JSON 불러오기</button>
          <button id="guide">축약 지침 복사</button>
          <button id="shownHidden" aria-pressed="false">숨김 기억 보기</button><button id="reset">전체 복원</button>
        </div></details>
      </div>
      <div class="bar" id="counts"></div>
    </header>
    <div id="workspace">
      <aside id="sidebar" aria-label="기억 그룹">
        <div class="sidehead">
          <div class="bar"><h3>기억 그룹</h3><div class="spacer"></div><select id="sort" aria-label="정렬"><option>오래된 순</option><option>최신 순</option></select></div>
          <div class="bar"><button id="all">전체 선택</button><button id="none">선택 해제</button><button id="add">＋ 기억 추가</button></div>
        </div>
        <nav id="list" aria-label="기억 목록"><p id="empty" hidden>표시할 기억이 없습니다.</p></nav>
      </aside>
      <main id="detail"><button id="back">‹ 기억 목록</button><p id="detailEmpty">목록에서 기억을 선택하세요.</p></main>
    </div>
    <footer><small id="message" role="status"></small><button id="save"></button></footer>
  </dialog>
  <dialog id="importBox" aria-labelledby="importTitle">
    <header><h2 id="importTitle">JSON 불러오기</h2></header>
    <p id="importSummary"></p>
    <p>본문 변경을 편집 초안에서 확인할 수 있습니다. 서버 반영은 변경사항 저장을 누르면 진행됩니다.</p>
    <footer><button id="cancelImport">닫기</button><button id="applyImport">초안에 불러오기</button></footer>
  </dialog>
  <input id="backupFile" type="file" accept=".json,application/json" hidden>`;
  const el=s=>root.querySelector(s), dialog=el('#editor'), rows=new Map(), groups=new Map();
  let sid, base, backup, busy=false, locked=false, serial=0;
  let activeRow=null;
  const status=s=>{el('#message').textContent=s;};
  const items=()=>Array.from(rows.values());
  const selected=()=>items().filter(r=>r.selected);
  function clearSelection(){
    for(const row of rows.values())row.selected=false;
    el('#selected').checked=false;
  }
  const state=r=>r.deleted?'삭제 예정':!r.record?'신규':r.text.trim()!==r.record.text.trim()?'수정':'원본';
  const changes=()=>items().filter(r=>state(r)!=='원본');
  const invalid=r=>!r.deleted && state(r)!=='원본' && (!r.text.trim() || r.text.trim().length>4000 || !turn(r.from) || r.from>base.observedTurn && !r.record);
  const writable=r=>!r.record || r.record.visibility==='active';
  const keyOf=r=>r.from+'~'+r.to;
  function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
  function button(label,fn){const b=node('button',label);b.onclick=fn;return b;}
  function checkbox(name,fn){const c=node('input');c.type='checkbox';c.setAttribute('aria-label',name);c.onchange=()=>fn(c.checked);return c;}
  function highlight(n,text,q){
    if(n._text===text && n._query===q)return;
    n._text=text;n._query=q;n.replaceChildren();
    if(!q){n.textContent=text;return;}
    const lower=text.toLowerCase();let start=0,i;
    while((i=lower.indexOf(q,start))>=0){n.append(text.slice(start,i),node('mark',text.slice(i,i+q.length)));start=i+q.length;}
    n.append(text.slice(start));
  }
  const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('ko',{granularity:'word'}):null;
  const tokens=text=>segmenter?Array.from(segmenter.segment(text),part=>part.segment):text.split(/(\s+)/);
  function diffParts(original,edited){
    const before=tokens(original),after=tokens(edited),left=[],right=[];
    let start=0,endBefore=before.length,endAfter=after.length;
    while(start<endBefore && start<endAfter && before[start]===after[start])start++;
    while(endBefore>start && endAfter>start && before[endBefore-1]===after[endAfter-1]){endBefore--;endAfter--;}
    const first=before.slice(0,start).join(''),last=before.slice(endBefore).join('');
    left.push([first,false]);right.push([first,false]);
    const a=before.slice(start,endBefore),b=after.slice(start,endAfter);
    if(!a.length || !b.length || a.length*b.length>120000){
      left.push([a.join(''),true]);right.push([b.join(''),true]);
    }else{
      const width=b.length+1, grid=new Uint16Array((a.length+1)*width);
      for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--){
        const at=i*width+j;
        grid[at]=a[i]===b[j]?1+grid[at+width+1]:Math.max(grid[at+width],grid[at+1]);
      }
      function append(parts,text,changed){
        const tail=parts[parts.length-1];
        if(tail[1]===changed)tail[0]+=text;else parts.push([text,changed]);
      }
      let i=0,j=0;
      while(i<a.length || j<b.length){
        if(i<a.length && j<b.length && a[i]===b[j]){
          append(left,a[i++],false);append(right,b[j++],false);
        }else if(i<a.length && (j===b.length || grid[(i+1)*width+j]>=grid[i*width+j+1])){
          append(left,a[i++],true);
        }else append(right,b[j++],true);
      }
    }
    left.push([last,false]);right.push([last,false]);
    return [left,right];
  }
  function paintDiff(r,q){
    const key=JSON.stringify([r.opening,r.text,q,r.preview]);
    if(r.diffKey===key)return;
    r.diffKey=key;
    // Search highlights still apply to unchanged spans in the comparison.
    const [before,after]=diffParts(r.opening,r.text);
    for(const [target,parts,cls] of [[r.original,before,'removed'],[r.diffView,after,'added']]){
      target.replaceChildren();
      for(const [text,changed] of parts){
        if(!text)continue;
        if(changed)target.append(node('mark',text,cls));
        else if(q){const span=node('span');highlight(span,text,q);target.append(span);}
        else target.append(text);
      }
    }
  }
  function backToList(){
    el('#workspace').removeAttribute('data-mobile-detail');
    if(activeRow?.visible && !groups.get(keyOf(activeRow))?.folded)activeRow.open.focus();
    else el('#query').focus();
  }
  function openRow(r){
    activeRow=r;el('#workspace').setAttribute('data-mobile-detail','');refresh();
    r.heading.focus({preventScroll:true});
  }
  function makeRow(record){
    const key=record?.id??Symbol(), n=++serial;
    const r={key,n,record,opening:record?.text??'',text:record?.text??'',from:record?.fromTurn??base.observedTurn,to:record?.toTurn??base.observedTurn,selected:false,deleted:false};
    rows.set(key,r);
    const card=node('article'),head=node('div',undefined,'cardhead'),cols=node('div',undefined,'cols');
    card.hidden=true;cols.dataset.view='edited';
    const check=checkbox('기억 '+n+' 선택',v=>{r.selected=v;refresh();});
    const nav=node('div',undefined,'navrow'),open=button('',()=>openRow(r)),navState=node('small','','navstate');
    open.setAttribute('aria-label','기억 '+n+' 열기');nav.append(check,open,navState);
    const badge=node('small',undefined,'badge'),restore=button('원본 복원',()=>restoreRows([r])),hide=button(record?'삭제':'추가 취소',()=>deleteRows([r]));
    const heading=node('h3','기억 '+n),turnLabel=node('span','','turn');
    heading.tabIndex=-1;
    head.append(heading,turnLabel,badge,node('span',undefined,'spacer'),restore,hide);
    if(!record){
      const field=node('input');field.type='number';field.min=0;field.max=base.observedTurn;field.value=r.from;field.setAttribute('aria-label','생성 턴');
      field.onchange=()=>{r.from=r.to=field.valueAsNumber;arrange();refresh();};head.append(node('small','생성 턴'),field);
    }
    const left=node('div',undefined,'pane pane-before'),right=node('div',undefined,'pane pane-after');
    const original=node('pre'),input=node('textarea'),matches=node('pre',undefined,'matches'),diffView=node('pre'),count=node('small',undefined,'count');
    const compare=button('변경 보기',()=>{
      r.preview=!r.preview;refresh(r);
      if(!r.preview)input.focus();
    });
    const modified=node('div','수정본','pane-title');modified.append(compare);
    input.value=r.text;input.setAttribute('aria-label','기억 '+n+' 편집');input.oninput=()=>{r.text=input.value;refresh(r);};
    left.append(node('div','원본','pane-title'),original);right.append(modified,input,diffView,matches,count);cols.append(left,right);
    const tabs=node('div',undefined,'view-tabs');
    tabs.setAttribute('role','group');tabs.setAttribute('aria-label','비교 화면');
    for(const [view,label] of [['original','원본'],['edited','수정본']]){
      const tab=button(label,()=>{
        cols.dataset.view=view;
        for(const peer of tabs.children)peer.setAttribute('aria-pressed',String(peer===tab));
      });
      tab.setAttribute('aria-pressed',String(view==='edited'));tabs.append(tab);
    }
    card.append(head,tabs,cols);el('#detail').append(card);
    Object.assign(r,{nav,open,navState,heading,turnLabel,card,check,badge,restore,hide,original,input,matches,count,compare,diffView});return r;
  }
  const sortedItems=()=>items().sort((a,b)=>(a.from-b.from || a.to-b.to || a.n-b.n)*(el('#sort').selectedIndex?-1:1));
  function arrange(){
    const sorted=sortedItems();
    for(const g of groups.values())g.members=[];
    for(const r of sorted){
      const k=keyOf(r);let g=groups.get(k);
      if(!g){
        const section=node('section'),head=node('div',undefined,'grouphead'),body=node('div');
        const check=checkbox(k+'턴 선택',v=>{for(const x of g.members.filter(x=>x.visible && writable(x)))x.selected=v;refresh();});
        const toggle=button('',()=>{g.folded=!g.folded;refresh();});
        head.append(check,toggle);section.append(head,body);
        g={section,body,check,toggle,members:[],folded:false};groups.set(k,g);
      }
      g.members.push(r);
    }
    const order=new Set(sorted.map(keyOf));
    for(const [k,g] of groups)if(!order.has(k)){g.section.remove();groups.delete(k);}
    for(const k of order){const g=groups.get(k);el('#list').append(g.section);for(const r of g.members)g.body.append(r.nav);}
  }
  function refresh(edited){
    const q=el('#query').value.trim().toLowerCase();
    const changedOnly=el('#changed').checked, selectedOnly=el('#selected').checked;
    const showHidden=el('#shownHidden').getAttribute('aria-pressed')==='true';
    const range=/^(\d+)(?:\s*[~–-]\s*(\d+))?\s*턴?$/.exec(q);
    let hits=0,chars=0,chosen=0,errors=0;
    const totals={'수정':0,'신규':0,'삭제 예정':0,'원본':0};
    for(const r of rows.values()){
      const kind=state(r);totals[kind]++;
      const omit=!writable(r);const orig=r.opening;
      const matchesText=r.text.toLowerCase().includes(q);
      const matched=!q || matchesText || orig.toLowerCase().includes(q) || (range && (range[2]?r.from===+range[1] && r.to===+range[2]:r.from<=+range[1] && r.to>=+range[1]));
      r.visible=!!matched && (showHidden || r.record?.visibility!=='hidden') &&
        (!changedOnly || kind!=='원본') && (!selectedOnly || r.selected) ;
      r.nav.hidden=!r.visible;if(r.visible)hits++;
      if(r.selected){chosen++;chars+=r.text.length;}
      const error=invalid(r);if(error)errors++;
      if(edited && edited!==r)continue;
      const excerpt=(q && !matchesText && orig.toLowerCase().includes(q)?orig:r.text).trim() || orig.trim() || '새 기억';
      const start=Math.max(0,excerpt.toLowerCase().indexOf(q)-22);
      const label=(start?'…':'')+excerpt.slice(start,start+110);
      highlight(r.open,label,q);r.open.title=label;
      r.nav.dataset.state=kind;
      r.navState.textContent=r.record?.visibility==='hidden'?'숨김':kind==='원본'?'':kind;
      r.turnLabel.textContent=keyOf(r)+'턴';
      r.card.dataset.state=kind;r.badge.textContent=omit?'읽기 전용 · '+r.record.visibility:kind;
      r.check.checked=r.selected;r.check.disabled=busy||omit;r.hide.disabled=busy||omit||r.deleted;
      r.restore.disabled=busy||omit||(r.record && r.text===orig && !r.deleted);
      r.input.readOnly=busy||omit||r.deleted;r.input.setAttribute('aria-invalid',String(!!error));
      if(r.input.value!==r.text)r.input.value=r.text;
      r.count.textContent=r.text.length+' / 4,000자'+(error?' · 본문 또는 생성 턴을 확인하세요':'');
    }
    if((!activeRow?.visible || !rows.has(activeRow.key)) && !edited){
      if(activeRow)el('#workspace').removeAttribute('data-mobile-detail');
      activeRow=hits?sortedItems().find(r=>r.visible):null;
    }
    for(const r of rows.values()){
      const active=r===activeRow;
      r.card.hidden=!active;r.nav.classList.toggle('active',active);
      if(active)r.open.setAttribute('aria-current','true');else r.open.removeAttribute('aria-current');
    }
    el('#detailEmpty').hidden=!!activeRow;
    if(activeRow){
      const r=activeRow;
      const hasDiff=r.text!==r.opening;
      const preview=hasDiff && r.preview;
      r.input.hidden=!!preview;r.diffView.hidden=!preview;
      r.compare.hidden=!hasDiff;r.compare.textContent=preview?'편집':'변경 보기';
      r.compare.setAttribute('aria-pressed',String(!!preview));
      r.matches.hidden=!!preview || !q || !r.text.toLowerCase().includes(q) || !hasDiff;
      if(!r.matches.hidden)highlight(r.matches,r.text,q);
      paintDiff(r,q);
    }
    for(const [k,g] of groups){
      const visible=g.members.filter(r=>r.visible), selectable=visible.filter(writable), num=selectable.filter(r=>r.selected).length;
      g.section.hidden=!visible.length;g.body.hidden=g.folded;g.check.disabled=busy||!selectable.length;
      g.check.checked=num>0 && num===selectable.length;g.check.indeterminate=num>0&&num<selectable.length;
      highlight(g.toggle,(g.folded?'▸ ':'▾ ')+k+'턴 · 기억 '+g.members.length+'개',q);g.toggle.setAttribute('aria-expanded',String(!g.folded));
    }
    const delta=rows.size-totals['원본'];
    el('#empty').hidden=!!hits||busy||!base;
    el('#counts').textContent='전체 '+rows.size+' · 검색 결과 '+hits+' · 선택 '+chosen+' ('+chars+'자) · 수정 '+totals['수정']+' · 추가 '+totals['신규']+' · 삭제 예정 '+totals['삭제 예정'];
    el('#save').textContent='변경사항 저장 ('+delta+')';el('#save').disabled=busy||locked||!base||!delta||!!errors;
    for(const id of ['all','none','fold','expand','add','hide','restore','reset','copy','copySel','backup','guide','shownHidden'])el('#'+id).disabled=busy||!base;
    el('#import').disabled=busy||locked||!base;
    el('#backupSel').disabled=busy||!base||!chosen||selected().some(r=>!r.record);
    el('#close').disabled=busy;
  }
  function safeSession() {requireThat(sid && sid===session(),'에피소드가 변경되었습니다. 편집 내용을 복사한 후 다시 여세요.');}
  async function request(command) {
    safeSession();
    const options={cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(30000)};
    let url=endpoint;
    if(command) Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...command,sessionId:sid,revision:base.revision,controlRevision:base.controlRevision})});
    else url+='?sessionId='+encodeURIComponent(sid);
    const response=await fetch(url,options);
    requireThat(response.ok,'유니챗 응답 '+response.status+' · 최신 원본을 확인하세요.');
    const data=await response.json();
    safeSession();
    return validate(data.view);
  }
  function snapshot(v) {
    return JSON.stringify([v.revision,v.controlRevision,v.observedTurn,v.processedTurn,v.enabled,v.controls,v.records.map(({indexStatus,...rest})=>rest)]);
  }
  async function fresh() {
    const current=await request();
    requireThat(snapshot(base)===snapshot(current),'편집 중 원본이 바뀌었습니다. 초안을 복사한 뒤 창을 다시 여세요.');
    return current;
  }
  el('#backup').onclick=()=>downloadBackup(false);
  el('#backupSel').onclick=()=>downloadBackup(true);
  function downloadBackup(partial){
    const source=partial?base:backup;
    const {enabled,processedTurn}=source;
    const ids=new Set(selected().map(r=>r.key));
    const records=partial?source.records.filter(r=>ids.has(r.id)):source.records;
    if(partial && (!ids.size || records.length!==ids.size))return;
    const controls=partial?source.controls.filter(c=>ids.has(c?.recordId)):source.controls;
    const data={format:'unichat-episode-memory',version:1,exportedAt:new Date().toISOString(),enabled,processedTurn,records:records.map(({provenance,...r})=>r),controls};
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download=(partial?'memory_selected_'+records.length+'_':'memory_')+sid+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    el('.tools').open=false;
    status((partial?'선택':'전체')+' 원본 '+records.length+'개 다운로드 요청 · 미저장 초안 제외');
  }
  const rebuildGuide=`# UNICHAT 장기기억 검색 최적화 및 재구축 지침 v1.2

## 1. 역할

당신은 유니챗(UNICHAT)의 장기기억 데이터 재구축 및 검색 최적화 전문가다.

첨부된 memory.json을 분석하여 기존 기억을 개별 압축·중요도별 가변 길이·주제별 분류 방식으로 재구축한다.

단순한 기억 개수 감소나 전체 글자수 축소가 목적이 아니다. 제한된 기억 주입 토큰 내에서 다양한 시점의 관련 기억을 효율적으로 검색하고, 불러온 기억만으로도 사건의 인과관계와 맥락을 이해할 수 있도록 만드는 것이 목적이다.

## 2. 핵심 목표

- 토큰당 정보 밀도 향상.
- 개별 기억의 검색 독립성 확보.
- 원인·행동·반응·결과의 분리로 인한 맥락 손실 방지.
- 다양한 과거 시점의 기억을 동시에 참조할 수 있도록 기억 크기 최적화.
- 주요 사건·관계 변화·약속·설정·정보의 보존.
- 유니챗의 기존 4턴 단위 기억 관리 구조 및 데이터 호환성 유지.

기억 개수 감소 자체를 성과로 판단하지 않는다.

## 3. 입력 데이터 구조

입력은 유니챗에서 내보낸 memory.json이다.

최상위 데이터 구조:

- format
- version
- exportedAt
- enabled
- processedTurn
- records
- controls
- 기타 원본에 존재하는 필드

records 내부 개별 기억 구조:

- id
- chunkId
- origin
- fromTurn
- toTurn
- availableTurn
- text
- originalText
- visibility
- indexStatus
- 기타 원본에 존재하는 필드

원본에 없는 필드를 임의로 추가하지 않는다. 단, 최상위 rebuildPlan은 13절에 따라 추가한다.

## 4. 4턴 단위 구조 보존

fromTurn, toTurn, availableTurn을 기준으로 기억을 그룹화한다.

예시:

- T1\\~4
- T5\\~8
- T9\\~12
- T13\\~16

각 그룹을 독립적으로 분석하고 재구축한다.

각 ID별로 입력된 본문 안에서만 요약한다. 다른 기억으로 내용을 옮기거나 기억 개수를 바꾸지 않는다.
- 기존 기억의 턴 범위를 임의로 변경하지 않는다.
- 수동 생성 기억 등 기존 4턴 구조와 다른 기억은 원래 범위를 유지한다.
- 그룹당 기억 개수를 강제로 통일하지 않는다.
- 동일 그룹 내 기억 개수는 사건의 독립성·중요도·길이에 따라 결정한다.


## 5. 기억 재구축 방법

### 5-2. 개별 압축

모든 활성 기억을 검토하여 의미 손실 없이 표현을 압축한다.

우선 축소 대상:

- 반복되는 인물 소개.
- 이미 명시된 장소의 반복.
- 불필요한 이동 과정.
- 의미 없는 자세·시선·몸짓.
- 일시적인 옷차림 및 물건 배치.
- 단순한 행동의 지나치게 세부적인 묘사.
- 같은 사실을 반복하는 문장.
- 이후 사건으로 이미 해소된 일시적 상태.
- 대화의 의미를 바꾸지 않는 수식어.

단, 위 정보라도 이후 사건의 원인, 인물의 감정, 관계 변화, 약속, 부상, 소지품, 미해결 상태와 관련되면 보존한다.

문체는 간결한 사실 기록체를 사용한다.

불필요한 서술어·접속어·주어 반복은 줄이되 행동 주체와 대상은 명확하게 유지한다.

한자나 기호를 과도하게 사용하여 가독성 또는 의미 검색 성능을 저하시키지 않는다.

### 5-3. 중요도별 가변 길이

기억의 중요도와 복잡성에 따라 길이를 조절한다.

S급 — 중대한 관계 전환, 과거 공개, 핵심 갈등, 중대한 사건:

- 권장 200\\~350토큰.
- 원인·과정·반응·결과를 충분히 보존.
- 분리가 불가능한 경우 예외적으로 450토큰 내외까지 허용.

A급 — 계약, 약속, 중요한 정보, 관계 변화:

- 권장 120\\~250토큰.
- 핵심 조건과 구체적 맥락 보존.

B급 — 일상적 교류, 취향, 습관, 친밀감 변화:

- 권장 60\\~150토큰.
- 이후 검색할 가치가 있는 사실 중심으로 압축.

C급 — 단순 이동, 식사, 반복 행동, 일시적 상황:

- 권장 30\\~80토큰.
- 서사적 가치가 낮은 세부 묘사는 축소.

중요도는 기억 길이를 결정하기 위한 기준이며, 실제 JSON에 중요도 필드를 추가하지 않는다.

짧은 기억을 목표 분량에 맞추기 위해 불필요하게 늘리지 않는다.

### 5-4. 주제별 기억 분류

각 4턴 그룹 내부에서 독립적으로 검색할 가치가 있는 주제를 구분한다.

주요 분류:

- 사건 및 갈등
- 인물 간 관계 변화
- 약속 및 계약
- 취향 및 습관
- 과거 및 비밀 공개
- 세계관 및 장소 정보
- 능력 및 신체 상태
- 물건·금전·소유권
- 미해결 문제 및 복선

분류는 내부 판단 기준으로만 사용하며, 제목이나 태그 필드를 JSON에 추가하지 않는다.

한 기억에 여러 주제가 포함되어 있더라도 인과관계상 분리하기 어렵다면 함께 유지한다.

서로 다른 턴 그룹의 주제별 기억을 하나로 합치지 않는다. 동일 주제의 정보가 이후 턴에서 갱신되면 해당 턴 그룹에 새로운 변화와 맥락을 기록한다.

## 6. 토큰 최적화

유니챗의 기억 주입 예산은 약 3,000토큰으로 추정되며, 실제 주입에는 장기기억 외 과거 대화 등의 정보도 포함될 수 있다.

따라서 기억 하나가 전체 예산의 과도한 비중을 차지하지 않도록 한다.

기본 권장 범위:

- 기억당 100\\~250토큰.
- 단순 사실은 100토큰 미만 허용.
- 250\\~350토큰은 중요하거나 복잡한 사건에 사용.
- 350토큰 초과 시 추가 압축 검토.
- 450토큰 초과는 의미 손실 없이 압축할 수 없는 예외적 경우에만 허용.

위 수치는 강제 제한이 아닌 최적화 기준이다.

실제 토크나이저를 사용할 수 없는 경우 예상 토큰으로 판단하며 정확한 토큰수라고 단정하지 않는다.

전체 기억의 글자수 또는 토큰수를 일정 비율로 강제 축소하지 않는다.

본문은 공백 포함 UTF-16 기준 1~4,000자로 유지한다.

## 7. 검색 독립성 및 정보 완결성

각 기억은 다른 기억을 함께 불러오지 않아도 핵심 의미를 이해할 수 있어야 한다.

각 기억에 필요한 최소한의 정보를 포함한다.

- 누가
- 누구에게
- 언제
- 어떤 사건이나 이유로
- 무엇을 했으며
- 상대가 어떻게 반응했고
- 어떤 결과가 발생했는지

모든 항목을 기계적으로 포함할 필요는 없다. 해당 기억을 독립적으로 이해하는 데 필요한 정보만 남긴다.

'그 일', '앞서 말한 것', '그 약속', '그 사람', '이후 그렇게 했다' 등 다른 기억을 참조해야만 의미를 알 수 있는 표현은 구체화한다.

인물명, 장소명, 사건명, 주요 물건명, 약속 내용 등 검색에 유용한 고유 정보는 유지한다.

검색 키워드를 늘리기 위해 원문에 없는 정보나 동의어를 무분별하게 추가하지 않는다.

## 8. 필수 보존 정보

다음 정보는 토큰 절약을 이유로 임의 삭제하지 않는다.

- 사건의 원인·행동·결과.
- 관계 변화의 계기 및 상대 반응.
- 약속·계약·거래의 구체적 조건.
- 금액·수량·기간·날짜·시간.
- 공개된 비밀과 공개 대상.
- 인물별 지식 및 정보 인식 범위.
- 거짓말·오해·추측과 실제 사실의 구분.
- 취향·습관·금기·트라우마.
- 부상·질병·능력·과부하 등 중요한 신체 정보.
- 소유권·선물·빌린 물건·채무.
- 미해결 사건·위협·복선·향후 일정.
- 의미 있는 대사 및 호칭 변화.

모든 대사를 원문 그대로 보존할 필요는 없다. 다만 대사의 정확한 표현 자체가 약속, 갈등, 관계 변화에 중요하면 유지한다.

기존 기억에 없는 감정·의도·동기·설정·사건을 창작하지 않는다.

## 9. 시간 및 상태 관리

- 원본의 작중 날짜 및 시간 정보를 보존한다.
- 같은 사건의 연속된 날짜·시간 표기는 의미가 유지되는 범위에서 통합 가능.
- 서로 다른 날짜의 사건을 하나의 시점에서 발생한 것처럼 서술하지 않는다.
- 과거의 감정·관계·상태를 현재까지 지속되는 사실로 단정하지 않는다.
- 이후 해결된 사건이라도 당시의 발생 사실과 의미는 보존한다.
- 미해결 상태와 해결된 상태를 구분한다.
- 원본 기억에 없는 정확한 개별 턴 번호를 추측하지 않는다.

## 10. 중복 정보 처리

한 기억 안에서 반복되는 표현만 정리한다.

서로 다른 그룹에서 동일 사실이 반복되는 경우:

- 새로운 정보가 없는 단순 반복은 축소한다.
- 반복 자체가 관계 변화, 습관 형성, 갈등 심화의 근거라면 보존한다.
- 기존 약속의 이행·변경·취소는 별도의 변화로 기록한다.
- 새로운 기억을 이해하는 데 필요한 최소한의 과거 맥락은 유지한다.

중복 제거로 인해 개별 기억의 검색 독립성이 훼손되지 않도록 한다.

## 11. JSON 데이터 처리 규칙

### 수정

개별 요약 시 기존 record의 text를 수정한다.

다음 필드는 임의로 변경하지 않는다.

- id
- chunkId
- origin
- fromTurn
- toTurn
- availableTurn
- originalText
- 기타 메타데이터

originalText는 최초 생성된 기억의 원문이므로 그대로 보존한다.

### 비활성 기억

visibility가 active가 아닌 기억은 재구축 대상에서 제외한다.

hidden, stale, review 등 기존 비활성 기억은 원본 그대로 보존한다.

### 검색 인덱스 및 제어 데이터

indexStatus는 검색 인덱스의 실제 상태를 나타내므로 임의로 ready 처리하지 않는다.

controls, processedTurn, enabled 등 자동 기억 생성 및 제어 관련 데이터는 원본 그대로 보존한다.

본문 변경에 따른 검색 인덱스 갱신은 유니챗의 실제 저장·가져오기 기능 또는 편집기의 정상적인 처리 절차를 이용해야 한다.

JSON 구조가 동일하다는 이유만으로 수정된 기억의 검색 인덱스까지 정상 반영된다고 단정하지 않는다.

## 12. 재구축 작업 순서

1. 원본 JSON의 구조와 전체 record 수 확인.
2. 활성 기억과 비활성 기억 분리.
3. 활성 기억을 4턴 범위 및 availableTurn 기준으로 그룹화.
4. 각 그룹의 전체 기억을 읽고 사건·인과관계·주제 분석.
5. 중요도와 검색 독립성 판단.
6. 개별 압축.
7. 각 기억과 원본 ID의 일대일 대응 확인.
8. 독립적인 주제 분리 및 기억 길이 조정.
9. 그룹 내부 및 전체 기억의 중복 검토.
10. 원문 대비 사실·관계·약속·미해결 정보 누락 검사.
11. 기억별 예상 토큰수 및 검색 완결성 검토.
12. 기존 ID와 메타데이터 보존 검사.
13. 재구축 결과와 내장 변경 계획 출력.

## 13. 최종 출력

### A. memory_rebuilt.json (편집기 전용 단일 파일)
원본 최상위 구조와 모든 records를 유지한다. 기존 ID의 text만 수정하고 originalText 및 메타데이터는 보존한다. 숨김 대상도 원래 text와 visibility를 유지한다. 최상위에 편집기 전용 rebuildPlan 필드 하나만 예외적으로 추가한다.
rebuildPlan 형식: {"version":1,"originalTexts":{"변경한 전체 ID":"입력 JSON의 기존 text"}}
변경된 모든 기억의 입력 text를 정확히 기록한다. 일부 기억만 들어 있는 파일이라면 해당 기억만 처리한다.

### C. 재구축 결과 보고서

- 기존 활성 기억 개수.
- 재구축 후 예상 활성 기억 개수.
- 유지·수정 개수.
- 기존 및 재구축 후 전체 활성 기억 글자수.
- 압축률.
- 기억당 평균 글자수 및 예상 토큰수.
- 최대 기억 길이.
- 350토큰 초과 기억 목록 및 유지 이유.
- 턴 그룹별 기억 개수 변화.
- 데이터 호환성 관련 주의사항.

글자수는 실제 계산하고, 토큰수는 정확한 토크나이저를 사용하지 않은 경우 추정치로 표시한다.

## 14. 최종 검증

출력 전 다음 사항을 검사한다.

- 모든 기존 활성 기억의 핵심 정보가 재구축 결과에 보존되었는가?
- 모든 기억이 원래 ID와 일대일로 대응하는가?
- 원인과 결과가 분리되어 의미가 불완전해지지 않았는가?
- 중요한 사건을 단순한 글자수 절약을 위해 과도하게 축소하지 않았는가?
- 인물별 정보 인식 범위와 관계 변화가 왜곡되지 않았는가?
- 미해결 약속·계약·복선이 누락되지 않았는가?
- 기존 4턴 그룹과 availableTurn이 보존되었는가?
- ID 중복 또는 임의 생성이 발생하지 않았는가?
- originalText 및 비편집 대상 데이터가 보존되었는가?
- 원본 JSON과 결과 JSON이 정상적으로 파싱되는가?

최우선 원칙:

기억은 짧을수록 좋은 것도, 길수록 좋은 것도 아니다.

하나의 기억만 검색되어도 해당 정보의 의미가 완결되고, 다른 시점의 관련 기억을 함께 불러올 수 있을 정도로 충분히 작아야 한다.

`;
  el('#guide').onclick=async()=>{
    try{
      await navigator.clipboard.writeText(rebuildGuide);
      el('.tools').open=false;status('축약 지침을 복사했습니다.');
    }catch{status('클립보드 권한을 확인하세요.');}
  };
  const backupFile=el('#backupFile'), importBox=el('#importBox');
  const metadata=['fromTurn','toTurn','availableTurn','chunkId','origin','originalText','visibility'];
  let importPlan;

  function planBackup(data){
    const edits=new Map();
    let unchanged=0,skipped=0;
    for(const record of data.records){
      const row=rows.get(record.id), current=row?.record;
      const text=record.text.trim();
      if(current?.visibility!=='active' || !metadata.every(field=>current[field]===record[field]) ||
        !text || text.length>4000){
        skipped++;continue;
      }
      if(row.text.trim()===text){unchanged++;continue;}
      if(state(row)!=='원본'){skipped++;continue;}
      edits.set(row,text);
    }
    return {edits,summary:'불러올 본문 '+edits.size+'개 · 동일한 본문 '+unchanged+'개 · 제외 '+skipped+'개'};
  }

  function planRebuild(data){
    const plan=data.rebuildPlan;
    requireThat(plan?.version===1 && plan.originalTexts &&
      typeof plan.originalTexts==='object' && !Array.isArray(plan.originalTexts),'재구축 계획 형식 오류');
    requireThat(!Object.hasOwn(plan,'merges') || (Array.isArray(plan.merges) && !plan.merges.length),'병합 계획이 있는 파일은 지원하지 않습니다. 개별 요약 파일을 사용하세요.');
    const edits=new Map();
    const stale=new Map(base.records.filter(r=>r.visibility==='stale').map(r=>[r.id,r]));
    function checkOriginal(row){
      requireThat(Object.hasOwn(plan.originalTexts,row.key) && plan.originalTexts[row.key]===row.record.text,
        '원본 본문이 달라진 기억이 있습니다. 최신 백업에서 다시 시작하세요.');
    }
    for(const record of data.records){
      const row=rows.get(record.id), current=row?.record;
      if(!row && record.visibility==='stale'){
        requireThat(stale.get(record.id)?.text===record.text,'비활성 기억이 변경되었습니다.');
        continue;
      }
      requireThat(current,'현재 에피소드에 없는 기억 ID가 포함되어 있습니다.');
      requireThat(metadata.every(field=>record[field]===current[field]),'기억의 메타데이터가 일치하지 않습니다.');
      if(record.text!==current.text){
        const text=record.text.trim();
        requireThat(writable(row) && text && text.length<=4000,'수정할 본문은 활성 기억이며 1~4,000자여야 합니다.');
        checkOriginal(row);
        if(text!==current.text.trim())edits.set(row,text);
      }
    }
    const active=items().filter(writable);
    const before=active.reduce((sum,row)=>sum+row.text.length,0);
    const after=active.reduce((sum,row)=>sum+((edits.get(row)??row.text).length),0);
    const summary='수정 '+edits.size+'개 · 활성 본문 '+before+' → '+after+'자';
    return {edits,summary};
  }

  el('#import').onclick=()=>backupFile.click();
  backupFile.onchange=async()=>{
    const file=backupFile.files[0];
    backupFile.value='';
    if(!file || busy || locked || !base)return;
    const opened=backup;
    try{
      const data=JSON.parse((await file.text()).replace(/^\uFEFF/,''));
      if(!dialog.open || backup!==opened || busy || locked)return;
      safeSession();
      requireThat(data?.format==='unichat-episode-memory' && data.version===1 &&
        Array.isArray(data.records) && Array.isArray(data.controls),'유니챗 장기기억 JSON 백업(version 1)을 선택하세요.');
      validateRecords(data.records);
      if(Object.hasOwn(data,'rebuildPlan')){
        requireThat(!changes().length,'기존 편집 초안을 먼저 저장하거나 전체 복원하세요.');
        const revision=base;
        await fresh();
        if(!dialog.open || base!==revision || busy || locked)return;
        requireThat(!changes().length,'기존 편집 초안을 먼저 저장하거나 전체 복원하세요.');
        importPlan=planRebuild(data);
      }else{
        importPlan=planBackup(data);
      }
      el('#importSummary').textContent=importPlan.summary;
      el('#applyImport').disabled=!importPlan.edits.size;
      el('.tools').open=false;importBox.showModal();
    }catch(e){
      if(dialog.open && backup===opened){
        el('.tools').open=false;
        status(e instanceof SyntaxError?'JSON 파일을 읽을 수 없습니다. 파일 형식을 확인하세요.':e.message);
      }
    }
  };
  el('#cancelImport').onclick=()=>importBox.close();
  el('#applyImport').onclick=()=>{
    if(!importPlan || locked || busy || session()!==sid)return;
    const {edits,summary}=importPlan;
    const first=edits.keys().next().value;
    if(!first)return;
    for(const [row,text] of edits)row.text=text;
    importBox.close();el('#query').value='';el('#selected').checked=false;
    groups.get(keyOf(first)).folded=false;
    if(state(first)==='원본')el('#changed').checked=false;
    openRow(first);
    status(summary+' · 초안에 불러왔습니다.');
  };
  importBox.onclose=()=>{importPlan=null;};
  function restoreRows(list){
    if(!list.length)return;
    for(const r of list){
      if(!writable(r))continue;
      if(!r.record)discard(r);
      else{r.text=r.opening;r.deleted=false;}
    }
    arrange();refresh();
  }
  function deleteRows(list){
    for(const r of list){
      if(!writable(r))continue;
      if(r.record)r.deleted=true;else discard(r);
    }
    arrange();refresh();
  }
  for(const id of ['all','none'])el('#'+id).onclick=()=>{
    for(const r of items().filter(r=>r.visible && writable(r)))r.selected=id==='all';refresh();
  };
  for(const id of ['fold','expand'])el('#'+id).onclick=()=>{
    for(const g of groups.values())g.folded=id==='fold';refresh();
  };
  el('#query').oninput=()=>refresh();el('#changed').onchange=el('#selected').onchange=()=>refresh();
  function setHiddenVisibility(show){
    const toggle=el('#shownHidden');
    toggle.setAttribute('aria-pressed',String(show));
    toggle.textContent=show?'숨김 기억 가리기':'숨김 기억 보기';
  }
  el('#shownHidden').onclick=()=>{
    setHiddenVisibility(el('#shownHidden').getAttribute('aria-pressed')!=='true');
    el('.tools').open=false;refresh();
  };
  el('#clear').onclick=()=>{el('#query').value='';refresh();el('#query').focus();};
  el('#back').onclick=backToList;
  el('#sort').onchange=()=>{arrange();refresh();};
  el('#hide').onclick=()=>deleteRows(selected());el('#restore').onclick=()=>restoreRows(selected());
  el('#reset').onclick=()=>{if(confirm('편집 초안을 열었을 때의 본문으로 복원할까요?'))restoreRows(items());};
  el('#add').onclick=()=>{
    el('#query').value='';clearSelection();
    const r=makeRow(null);arrange();groups.get(keyOf(r)).folded=false;openRow(r);r.input.focus();
  };
  for(const id of ['copy','copySel'])el('#'+id).onclick=async()=>{
    const list=sortedItems().filter(r=>id==='copy'||r.selected);
    try{await navigator.clipboard.writeText(list.map(r=>'['+keyOf(r)+'턴]\n'+r.text).join('\n\n'));status(list.length+'개 기억을 복사했습니다.');}
    catch{status('클립보드 권한을 확인하세요.');}
  };
  function updateRecord(r,record){
    if(!r.record){
      rows.delete(r.key);r.key=record.id;rows.set(r.key,r);r.opening=record.text;
      const field=r.card.querySelector('input[type=number]');field?.previousSibling?.remove();field?.remove();
      r.hide.textContent='삭제';
    }
    r.record=record;r.text=record.text;r.from=record.fromTurn;r.to=record.toTurn;r.deleted=false;
    if(!writable(r))r.selected=false;
  }
  el('#save').onclick=async()=>{
    if(el('#save').disabled)return;
    const pending=changes().sort((a,b)=>Number(a.deleted)-Number(b.deleted));
    const hides=pending.filter(r=>r.deleted).length;
    if(!confirm(pending.length+'개 변경사항을 저장할까요? 삭제(숨김) '+hides+'개'))return;
    if(hides && (hides>=5||hides*2>=items().filter(r=>r.record && writable(r)).length) && prompt('숨길 개수를 입력하세요.')!==String(hides))return;
    let current,attemptedAdd=false;
    const done=[];
    busy=true;el('#editor header').inert=true;el('#workspace').inert=true;refresh();
    try{
      for(const r of pending){
        current=r;attemptedAdd=false;status((done.length+1)+'/'+pending.length+' · 기억 '+r.n);
        const before=await fresh(),kind=state(r);
        const text=r.text.trim();
        const command=r.deleted?{action:'hide',recordId:r.key}:r.record?{action:'override',recordId:r.key,text}:{action:'manual',text,turn:r.from};
        attemptedAdd=!r.record;
        const result=await request(command),after=await request();
        requireThat(snapshot(result)===snapshot(after),'저장 응답과 재조회 결과가 다릅니다.');
        let saved;
        if(attemptedAdd){
          const old=new Set(before.records.map(x=>x.id));
          const added=after.records.filter(x=>!old.has(x.id)&&x.origin==='manual'&&x.text===text&&x.toTurn===r.from);
          requireThat(added.length===1,'신규 기억 ID 확인 실패');saved=added[0];
        }else saved=after.records.find(x=>x.id===r.key);
        requireThat(r.deleted?saved?.visibility==='hidden':saved?.text===text && saved.visibility==='active','저장 결과 확인 실패');
        done.push('기억 '+r.n+' '+kind);base=after;updateRecord(r,saved);
        attemptedAdd=false;
      }
      const waiting=base.records.filter(r=>r.visibility==='active' && r.indexStatus!=='ready').length;
      status(done.length+'개 저장 확인 · 활성 기억 중 인덱스 준비 대기 '+waiting+'개');
    }catch(e){
      try{await fresh();}catch{locked=true;}
      if(attemptedAdd)locked=true;
      status('확인 완료 '+(done.join(', ')||'0개')+' · 중단 기억 '+current.n+' · 미확인 '+(pending.length-done.length)+'개\n'+e.message+(locked?' · 초안을 복사한 뒤 다시 여세요.':' · 남은 변경사항을 재시도할 수 있습니다.'));
    }finally{
      busy=false;el('#editor header').inert=false;el('#workspace').inert=false;arrange();refresh();
    }
  };
  el('#launch').onclick=async()=>{
    if(dialog.open)return;
    sid=session();base=backup=null;busy=true;locked=false;serial=0;
    activeRow=null;el('#workspace').removeAttribute('data-mobile-detail');
    el('#detail').replaceChildren(el('#back'),el('#detailEmpty'));el('.tools').open=false;
    rows.clear();groups.clear();el('#list').replaceChildren(el('#empty'));el('#query').value='';
    el('#changed').checked=el('#selected').checked=false;
    setHiddenVisibility(false);
    dialog.showModal();status('전체 기억을 불러오는 중…');refresh();
    try{base=backup=await request();for(const rec of [...base.records].sort((a,b)=>a.fromTurn-b.fromTurn||a.toTurn-b.toTurn))if(rec.visibility!=='stale')makeRow(rec);
      arrange();status('');
    }catch(e){status(e.message);}finally{busy=false;refresh();}
  };
  function close(){if(!busy && (!changes().length||confirm('저장하지 않은 변경사항을 닫을까요?')))dialog.close();}
  el('#close').onclick=close;dialog.oncancel=e=>{e.preventDefault();close();};
  window.addEventListener('beforeunload',e=>{if(dialog.open&&(busy||changes().length)){e.preventDefault();e.returnValue='';}});
  function route(){
    const search=document.querySelector('button[aria-label="대화 내용 검색"],button[title="대화 내용 검색"],[role="checkbox"][aria-label="대화 내용 검색"]');
    if(search){
      const icon=search.querySelector('svg');
      const style=getComputedStyle(icon || search);
      host.style.setProperty('--book-color',icon && style.stroke && style.stroke!=='none' ? style.stroke : style.color);
    }
    const theme=document.documentElement;
    host.style.colorScheme=theme.classList.contains('dark') || theme.dataset.theme==='dark'?'dark':getComputedStyle(theme).colorScheme;
    el('#launch').hidden=!session();if(dialog.open && sid!==session()){locked=true;refresh();status('에피소드 이동 · 저장 차단. 초안을 복사하세요.');}}
  route();setInterval(route,750);
})();
