"use strict";
(() => {
  const toggle = byId("connect"), undo = byId("undo-link"), hint = byId("connection-hint");
  const formLink = byId("link-form"), name = byId("flow-name"), type = byId("flow-type");
  const kind=byId("flow-kind");
  if(kind) kind.onchange=()=>{type.disabled=kind.value==="signal";type.value=type.disabled?"sign":"";};
  let active = false, source, target, drag, history = [];
  const nodes = () => [...diagram.querySelectorAll(".diagram-node")];
  const tell = message => { hint.textContent = message; };
  const idle = "依次点击起点和终点，或从起点拖到终点。过程 → 存储为写，存储 → 过程为读。";
  function reset(on = false, message = "") {
    clearGuide();
    active = on;
    source = target = drag = null;
    formLink.hidden = true;
    toggle.setAttribute("aria-pressed", String(on));
    toggle.textContent = on ? "退出连线" : "连接节点";
    diagram.classList.toggle("connecting", on);
    for (const g of nodes()) {
      g.classList.remove("origin","destination");
      if (!g.dataset.section) {
        g.setAttribute("tabindex", on ? "0" : "-1");
        g.setAttribute("role", on ? "button" : "group");
      }
    }
    undo.disabled = rawMode || !history.length;
    tell(message || (on ? idle : "点击过程填写规格 · I 输入 · O 输出 · 空心圆表示图外端点"));
  }
  function endpoint(el) {
    const g = el?.closest?.(".diagram-node");
    if (!g || !diagram.contains(g)) return null;
    const id = g.dataset.nodeId;
    const port = el.closest(".diagram-port");
    return {g,id,node:model.nodes.get(id),input:port?.classList.contains("inputs"),
      output:port?.classList.contains("outputs"), port:port?.dataset.port};
  }
  function choose(p) {
    if (!p || rawMode || !active) return;
    if (!source || target) {
      reset(true);
      if (p.input) return tell("请从输出端口 O 或节点主体开始。");
      source = p;
      p.g.classList.add("origin");
      return tell(p.node.name + " → 请选择终点");
    }
    if (p.output) return tell("请选择输入端口 I 或终点主体。");
    if (p.id === source.id) return reset(true);
    if (![source,p].some(e => e.node.kind === "process")) return tell("连线至少一端须为过程，请重选终点。");
    target = p;
    p.g.classList.add("destination");
    const access = [source,p].some(e => e.node.kind === "store");
    byId("flow-fields").hidden = access;
    name.required = !access;
    name.value = type.value = "";
    if(kind){kind.value="data";kind.onchange();}
    formLink.hidden = false;
    tell(source.node.name + " → " + p.node.name + (access ? (p.node.kind === "store" ? " · 写入 wr" : " · 读取 rd") : ""));
    (access ? byId("link-submit") : name).focus({preventScroll:true});
  }
  // Work on a normalized XML copy so explicit ports and edits survive a round trip.
  function nextGraph(a,b) {
    const root = new DOMParser().parseFromString(exportGraph(model),"application/xml").documentElement;
    const entries = [...root.children];
    const store = [a,b].find(e => e.node.kind === "store");
    if (store) {
      const process = a === store ? b : a;
      if (process.node.stores.has(store.node.name)) throw Error("该过程已有此存储的访问关系。");
      cdfdElement(root,"access",{process:process.id,store:store.id,mode:a===store?"rd":"wr"});
    } else {
      const label = identifier(name.value.trim(),"数据流名称");
      if (model.flows.some(f=>f.name===label)) throw Error("流名已存在，请换一个名称。");
      const attrs = {from:a.id,to:b.id,name:label,kind:kind?.value==="signal"?"signal":"data",type:type.value.trim()};
      for (const [p,dir,key] of [[a,"output-port","out-port"],[b,"input-port","in-port"]]) {
        if (p.node.kind !== "process") continue;
        const el = entries.find(e=>e.tagName==="process" && field(e,"id")===p.id);
        if (p.port) { attrs[key]=p.port; continue; }
        const ids = new Set([...el.children].filter(e=>e.tagName===dir).map(e=>field(e,"id")));
        let id = (p===a?"O":"I")+(ids.size+1);
        while(ids.has(id)) id+="_";
        cdfdElement(el,dir,{id});
        attrs[key]=id;
      }
      cdfdElement(root,"flow",attrs);
    }
    const next = buildModel(root);
    if (model.drawing) {
      const routes = new Map();
      [...model.root.children].forEach((el,i)=>{
        if (model.drawing.routes.has(el)) routes.set(entries[i],model.drawing.routes.get(el));
      });
      next.drawing={...model.drawing,routes};
    }
    return next;
  }
  function switchGraph(next,message) {
    for(const k of ["moduleName","behavior","constants","parentModule","typeDeclarations","invariant","functions","includeInit","initialization"]) next[k]=model[k];
    for(const [id,n] of next.nodes) {
      const old=model.nodes.get(id);
      for(const k of ["pre","post","comment","type","scope"]) n[k]=old[k];
    }
    next.flows.forEach((f,i)=>{if(model.flows[i]) f.group.type=model.flows[i].group.type;});
    model=next;
    formDirty=true;
    diagramSize=drawDiagram(diagram,model,selectProcess);
    resizeDiagram();
    renderSections();
    showSection(currentSection);
    reset(false,message);
    setStatus(message+" · "+model.flows.length+" 条数据流 · 请导出图结构 XML 保存连线");
  }
  formLink.addEventListener("submit",e=>{
    e.preventDefault();
    if (!target || rawMode) return;
    let next;
    try { next=nextGraph(source,target); } catch(err) { tell(err.message);return; }
    history.push(model);
    if(history.length>30) history.shift();
    switchGraph(next,"已连接 "+source.node.name+" → "+target.node.name);
  });
  undo.onclick=()=>{if(!rawMode && history.length) switchGraph(history.pop(),"已撤销上次连线");};
  toggle.onclick=()=>reset(!active);
  byId("link-cancel").onclick=()=>reset(true);
  document.addEventListener("keydown",e=>{if(active && e.key==="Escape") reset();});
  diagram.addEventListener("keydown",e=>{
    if(active && ["Enter"," "].includes(e.key)){e.preventDefault();e.stopPropagation();choose(endpoint(e.target));}
  },true);
  diagram.addEventListener("pointerdown",e=>{
    if(rawMode || e.button!==0) return;
    const p=endpoint(e.target);
    if(!p) return;
    if(!active && p.output) reset(true);
    drag=p;
  });
  let guide;
  function clearGuide() { guide?.remove(); guide=null; }
  diagram.addEventListener("pointermove",e=>{
    if(!drag || !(e.buttons & 1)) return;
    if(!guide) {
      const start = (drag.port ? e.target.closest(".diagram-port")?.querySelector("circle") : null) || drag.g.querySelector("rect");
      const box=start.getBBox();
      guide=diagramElement("line",{x1:box.x+box.width/2,y1:box.y+box.height/2,stroke:"#008370","stroke-width":3,"stroke-dasharray":"7 4","pointer-events":"none"});
      diagram.append(guide);
    }
    const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(diagram.getScreenCTM().inverse());
    guide.setAttribute("x2",pt.x);guide.setAttribute("y2",pt.y);
  });
  diagram.addEventListener("pointercancel",()=>{drag=null;clearGuide();});
  window.addEventListener("pointerup",e=>{
    clearGuide();
    const a=drag;
    drag=null;
    if(!a || rawMode) return;
    const b=endpoint(document.elementFromPoint(e.clientX,e.clientY));
    if(!b) return;
    if(a.id!==b.id) {
      reset(true);
      if(a.input && b.output){choose(b);choose(a);}
      else {choose(a);if(source) choose(b);}
    } else if(active) choose(b);
  });
  diagram.addEventListener("click",e=>{if(active)e.stopPropagation();},true);
  window.connectionState = (fresh=false)=>{
    if(fresh) history=[];
    toggle.disabled=rawMode;
    reset();
  };
})();
