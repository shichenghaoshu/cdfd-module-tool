"use strict";
// The editor uses store/access internally. Only the public XML uses directional edges.
function normalizeGraph(root) {
  const graph=root.cloneNode(true);
  const stores=new Set([...graph.children].filter(e=>["store","data-store"].includes(e.tagName)).map(e=>field(e,"id")));
  for(const e of [...graph.children]){
    if(e.tagName==="data-store"){
      const store=graph.ownerDocument.createElement("store");
      for(const a of e.attributes) store.setAttribute(a.name,a.value);
      e.replaceWith(store);
    }else if(e.tagName==="store-flow" || (e.tagName==="flow" && (stores.has(field(e,"from"))||stores.has(field(e,"to"))))){
      const from=field(e,"from"),to=field(e,"to"),read=stores.has(from);
      if(read===stores.has(to)||!from||!to||field(e,"kind")==="signal") throw Error("存储流须连接一个存储和一个过程，不能作为控制信号。");
      const mode=read?"rd":"wr";
      if(field(e,"mode") && field(e,"mode")!==mode) throw Error(from+" → "+to+" 的读写方向应为 "+mode);
      const access=graph.ownerDocument.createElement("access");
      access.setAttribute("process",read?to:from);
      access.setAttribute("store",read?from:to);
      access.setAttribute("mode",mode);
      e.replaceWith(access);
    }
  }
  return graph;
}
function publicGraph(m){
  const graph=parseXml(exportGraph(m));
  for(const e of [...graph.children]){
    if(!["store","access"].includes(e.tagName)) continue;
    const store=e.tagName==="store";
    const n=graph.ownerDocument.createElement(store?"data-store":"store-flow");
    if(store) for(const a of e.attributes) n.setAttribute(a.name,a.value);
    else{
      const read=field(e,"mode")==="rd";
      n.setAttribute("from",field(e,read?"store":"process"));
      n.setAttribute("to",field(e,read?"process":"store"));
      n.setAttribute("mode",field(e,"mode"));
    }
    e.replaceWith(n);
  }
  return graph;
}
function auditGraphs(models){
  const errors=[], warnings=[], notes=[], modules=new Map(),links=new Map();
  const unique=(list,msg)=>{if(!list.includes(msg))list.push(msg);};
  const add=(m,msg)=>unique(errors,m.moduleName+" · "+msg);
  const warn=(m,msg)=>unique(warnings,m.moduleName+" · "+msg);
  const signature=f=>[field(f.element,"kind")==="signal"?"控制":"数据",f.group.type.trim()];
  function check(m,name,x,y){
    if(x[0]!==y[0] || (x[1]&&y[1]&&x[1]!==y[1])) add(m,name+" 不一致（"+x.join(" ")+ " / "+y.join(" ")+ "）");
    else if(!x[1]||!y[1])warn(m,name+" 类型未完整声明，无法核对类型");
  }
  for(const m of models){
    if(modules.has(m.moduleName)) add(m,"模块名重复");
    modules.set(m.moduleName,m);
    const edges=new Set(),ports=new Map(),used=new Set();
    for(const f of m.flows){
      const a=field(f.element,"from"),b=field(f.element,"to");
      const k=JSON.stringify([a,b,f.name,f.inPort,f.outPort]);
      if(edges.has(k))add(m,"重复连线 "+f.name);
      edges.add(k);
      if(!f.group.type)warn(m,f.name+" 缺少类型");
      if(signature(f)[0]==="数据"&&f.group.type==="sign")warn(m,f.name+' 使用 sign，请确认是否应标 kind="signal"');
      for(const [dir,id] of [["输入",b],["输出",a]]){
        const n=m.nodes.get(id);
        if(n?.kind!=="process") continue;
        const key=JSON.stringify([id,dir,f.name]);
        if(ports.has(key))check(m,n.name+" "+dir+" "+f.name,ports.get(key),signature(f));
        ports.set(key,signature(f));
      }
    }
    // A consumer cannot assume simultaneous production across alternative output groups.
    const pairs=new Map();
    for(const f of m.flows){
      if(!f.inPort || !f.outPort) continue;
      const a=field(f.element,"from"),b=field(f.element,"to");
      const key=JSON.stringify([a,b,f.inPort]);
      const first=pairs.get(key);
      if(first && first.outPort!==f.outPort)warn(m,first.name+" 和 "+f.name+" 在 "+b+" 同组输入，但在 "+a+" 分属不同输出端口，请核对使能条件");
      else pairs.set(key,f);
    }
    const access=new Map();
    for(const e of m.root.children)if(e.tagName==="access"){
      const p=field(e,"process"),s=field(e,"store"),k=JSON.stringify([p,s]),mode=field(e,"mode");
      if(access.get(k)===mode)warn(m,p+" 与 "+s+" 重复声明 "+mode);
      access.set(k,mode);used.add(s);
      notes.push(m.moduleName+" · "+(mode==="rd"?s+" → "+p+"（rd 读取）":p+" → "+s+"（wr 写入）"));
    }
    for(const [id,n] of m.nodes){
      if(n.kind==="store"&&!used.has(id))warn(m,n.name+" 未连接任何过程");
      if(n.kind==="process"&&!n.inputs.size&&!n.outputs.size&&!n.stores.size)warn(m,n.name+" 是孤立过程");
    }
    for(const f of m.flows)if(signature(f)[0]==="控制")notes.push(m.moduleName+" · "+(field(f.element,"from")||"图外")+" → "+(field(f.element,"to")||"图外")+" · "+f.name+" (sign)");
  }
  for(const m of models)for(const [id,p] of m.nodes){
    const ref=field(p.element,"decomposes");
    if(!ref || p.kind!=="process")continue;
    const child=modules.get(ref);
    if(!child){add(m,p.name+" 缺少子图 "+ref);continue;}
    if(!links.has(m))links.set(m,[]);
    links.get(m).push(child);
    notes.push(m.moduleName+" / "+p.name+" → "+ref);
    for(const [dir,end,opposite] of [["输入","to","from"],["输出","from","to"]]){
      const expected=new Map(),actual=new Map();
      for(const f of m.flows)if(field(f.element,end)===id)expected.set(f.name,signature(f));
      for(const f of child.flows)if(child.nodes.get(field(f.element,opposite))?.kind!=="process"){
        if(actual.has(f.name))check(child,dir+" "+f.name,actual.get(f.name),signature(f));
        actual.set(f.name,signature(f));
      }
      for(const [name,sig] of expected)if(!actual.has(name))add(child,"缺少"+dir+" "+name);else check(child,dir+" "+name,sig,actual.get(name));
      for(const name of actual.keys())if(!expected.has(name))add(child,"多出"+dir+" "+name);
    }
    const external=child.stores.filter(s=>s.scope!=="local");
    for(const [name,mode] of p.stores){
      const s=external.find(x=>x.name===name);
      if(!s){add(child,"缺少外部存储 "+name);continue;}
      check(child,name,["存储",m.stores.find(x=>x.name===name).type],["存储",s.type]);
      const modes=child.processes.map(x=>x.stores.get(name));
      const actual=modes.includes("wr")?"wr":modes.includes("rd")?"rd":"未访问";
      if(actual!==mode)add(child,name+" 父过程 "+mode+"，子图 "+actual);
    }
    for(const s of external)if(!p.stores.has(s.name)&&s.scope!=="existing")add(child,"父过程未声明外部存储 "+s.name);
  }
  const stack=new Set(),done=new Set();
  function visit(m){
    if(stack.has(m)){add(m,"存在循环分解");return;}
    if(done.has(m))return;
    stack.add(m);for(const c of links.get(m)||[])visit(c);
    stack.delete(m);done.add(m);
  }
  models.forEach(visit);
  if(!links.size)notes.push("未找到有效分解关系，仅检查单图结构。");
  return {errors,warnings,notes};
}
function projectModels(root){
  const graphs=root.tagName==="cdfd-project"?[...root.children]:[root];
  if(!graphs.length || graphs.some(g=>g.tagName!=="cdfd")) throw Error("请提供 cdfd 或包含多张 cdfd 的 cdfd-project。");
  return graphs.map(g=>{
    try{return buildModel(normalizeGraph(g));}catch(e){throw Error((field(g,"module")||"CDFD")+" · "+e.message);}
  });
}

function setupAnalysis(){
  const panel=byId("audit-panel"),box=byId("audit-xml"),result=byId("audit-result"),select=byId("audit-page");
  const xml=g=>new XMLSerializer().serializeToString(g);
  let project=[],last="";
  function run(){
    project=[];select.replaceChildren();byId("audit-open").disabled=true;
    try{
      project=projectModels(parseXml(box.value));
      const {errors,warnings,notes}=auditGraphs(project);
      result.textContent=[project.length+" 张图 · "+errors.length+" 项错误 · "+warnings.length+" 项提示",...errors.map(x=>"错误　"+x),...warnings.map(x=>"提示　"+x),...notes].join("\n");
      result.style.color=errors.length?"#923913":"#175849";
      project.forEach(m=>select.append(new Option(m.moduleName)));
      byId("audit-open").disabled=false;
      last=box.value;
    }catch(e){result.textContent="解析失败 · "+e.message;result.style.color="#923913";}
  }
  function show(s){
    panel.open=true;box.value=s;run();
  }
  byId("audit-sample").onclick=()=>show(byId("hierarchy").textContent.trim());
  byId("audit-bad").onclick=()=>show(byId("hierarchy").textContent.trim().replace('from="records" to="find" mode="rd"','from="find" to="records" mode="wr"').replace('name="query_result" type="Student"','name="query_result" type="String"'));
  byId("audit-run").onclick=run;
  byId("audit-current").onclick=()=>{
    if(!model||rawMode){tellError("请先载入图并返回表单。");return;}
    show(xml(publicGraph(model)));
  };
  function tellError(s){result.textContent=s;result.style.color="#923913";}
  byId("audit-download").onclick=()=>{if(box.value.trim())download("cdfd-project.xml",box.value,"application/xml");else tellError("请先载入示例或输入 XML。");};
  box.oninput=()=>{byId("audit-open").disabled=true;result.textContent="内容已修改，请重新检查。";};
  byId("audit-open").onclick=()=>{
    if(last!==box.value||!project.length)return;
    const next=projectModels(parseXml(box.value))[select.selectedIndex];
    openModel(next,next.moduleName);
    if(model===next)panel.open=false;
  };
  return show;
}
