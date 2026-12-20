var k=`
:host { all: initial; font-family: Inter, system-ui, -apple-system, sans-serif; color-scheme: dark; }
.trigger {
  position: fixed; right: 20px; bottom: 20px; z-index: 2147483000;
  display: inline-flex; align-items: center; gap: 8px;
  padding: 10px 14px; border-radius: 999px;
  background: rgba(18, 18, 22, 0.92); color: #f6f4ef;
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.35);
  backdrop-filter: blur(12px); cursor: pointer; font-size: 13px; font-weight: 500;
}
.trigger:hover { border-color: rgba(255, 255, 255, 0.28); }
.dot { width: 8px; height: 8px; border-radius: 999px; background: #e06b3a; }
.kbd { font-size: 11px; opacity: 0.55; padding: 1px 5px; border-radius: 4px; border: 1px solid rgba(255,255,255,0.16); }
.panel {
  position: fixed; right: 20px; bottom: 20px; z-index: 2147483000;
  width: min(400px, calc(100vw - 24px)); height: min(580px, calc(100vh - 32px));
  display: flex; flex-direction: column; overflow: hidden;
  border-radius: 16px; background: #121215; color: #f6f4ef;
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.55);
}
.head {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 12px 14px; border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}
.title-wrap { display: flex; align-items: center; gap: 8px; min-width: 0; }
.title { font-size: 14px; font-weight: 600; }
.chip {
  font-size: 11px; color: #b9b5ad; background: rgba(255,255,255,0.06);
  padding: 2px 7px; border-radius: 999px; max-width: 170px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.close {
  background: transparent; border: 0; color: #b9b5ad; cursor: pointer;
  width: 28px; height: 28px; border-radius: 8px; font-size: 18px; line-height: 1;
}
.close:hover { background: rgba(255,255,255,0.08); color: #fff; }
.body { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 12px; }
.empty { color: #b9b5ad; font-size: 13px; line-height: 1.5; }
.starters { display: flex; flex-direction: column; gap: 6px; margin-top: 10px; }
.starter {
  text-align: left; background: rgba(255,255,255,0.04); color: #f6f4ef;
  border: 1px solid rgba(255,255,255,0.1); border-radius: 10px; padding: 9px 11px;
  cursor: pointer; font-size: 13px;
}
.starter:hover { background: rgba(255,255,255,0.08); }
.turn { display: flex; flex-direction: column; gap: 6px; }
.turn.user { align-items: flex-end; }
.bubble {
  max-width: 88%; padding: 9px 12px; border-radius: 12px; font-size: 13px; line-height: 1.5;
  white-space: pre-wrap; word-break: break-word;
}
.turn.user .bubble { background: #1e4273; color: #f6f8ff; }
.turn.assistant .bubble { background: rgba(255,255,255,0.05); color: #f6f4ef; }
.cards { display: flex; flex-direction: column; gap: 6px; width: 100%; }
.card {
  display: flex; flex-direction: column; gap: 2px; text-decoration: none;
  padding: 9px 11px; border-radius: 10px; background: rgba(224,107,58,0.10);
  border: 1px solid rgba(224,107,58,0.35); color: #f6f4ef;
}
.card:hover { background: rgba(224,107,58,0.18); }
.card-top { display: flex; justify-content: space-between; font-size: 13px; font-weight: 600; }
.card-reason { font-size: 12px; color: #c9c4bc; }
.meta { display: flex; align-items: center; gap: 8px; font-size: 11px; color: #9c978f; }
.escalate {
  background: transparent; border: 1px solid rgba(255,255,255,0.16); color: #f6f4ef;
  border-radius: 6px; padding: 2px 7px; font-size: 11px; cursor: pointer;
}
.escalate:hover { background: rgba(255,255,255,0.08); }
.form {
  display: flex; gap: 8px; padding: 10px 12px; border-top: 1px solid rgba(255,255,255,0.08);
  background: rgba(255,255,255,0.02);
}
.input {
  flex: 1; resize: none; background: rgba(255,255,255,0.05); color: #f6f4ef;
  border: 1px solid rgba(255,255,255,0.12); border-radius: 10px; padding: 8px 10px;
  font: inherit; font-size: 13px; outline: none;
}
.input:focus { border-color: #e06b3a; }
.send {
  background: #e06b3a; color: #fff; border: 0; border-radius: 10px; padding: 0 14px;
  font-size: 13px; font-weight: 600; cursor: pointer;
}
.send:disabled { opacity: 0.45; cursor: not-allowed; }
`;function v(y,s){let a=s.toLowerCase().split(/[^a-z0-9]+/).filter(e=>e.length>=2),d=typeof window<"u"?window.location.pathname:"";return y.filter(e=>e.href!==d).map(e=>{let r=[e.id,e.label,e.whenToUse,...e.keywords??[]].join(" ").toLowerCase(),o=a.reduce((l,i)=>l+(r.includes(i)?1:0),0);return{s:e,score:o}}).filter(e=>e.score>0).sort((e,r)=>r.score-e.score).slice(0,2).map(({s:e})=>({id:e.id,label:e.label,href:e.href,reason:e.whenToUse}))}var w=class extends HTMLElement{root;open=!1;busy=!1;turns=[];screens=[];constructor(){super(),this.root=this.attachShadow({mode:"open"})}connectedCallback(){let s=this.getAttribute("screens-url");s&&fetch(s).then(a=>a.ok?a.json():[]).then(a=>{Array.isArray(a)&&(this.screens=a)}).catch(()=>{}),window.addEventListener("keydown",this.onGlobalKey),this.render()}disconnectedCallback(){window.removeEventListener("keydown",this.onGlobalKey)}onGlobalKey=s=>{(s.metaKey||s.ctrlKey)&&s.key==="."?(s.preventDefault(),this.open=!this.open,this.render()):s.key==="Escape"&&this.open&&(this.open=!1,this.render())};pageSnapshot(){let s=document.querySelector("h1")?.textContent?.trim()||document.title;return{route:window.location.pathname,title:s,summary:document.querySelector('meta[name="description"]')?.getAttribute("content")??""}}async send(s,a=!1){let d=s.trim();if(!d||this.busy)return;this.busy=!0,a||this.turns.push({role:"user",content:d}),this.render();let e=this.getAttribute("endpoint")||"/api/chat";try{let r=await fetch(e,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:d,history:this.turns.slice(-12).map(i=>({role:i.role,content:i.content})),screen:this.pageSnapshot(),escalate:a})});if(!r.ok)throw new Error(`HTTP ${r.status}`);let o=await r.json(),l=o.suggestions&&o.suggestions.length>0?o.suggestions:v(this.screens,d);this.turns.push({role:"assistant",content:o.reply||o.content||"No answer returned.",suggestions:l,modelLabel:o.model,tier:o.tier})}catch{let r=v(this.screens,d);this.turns.push({role:"assistant",content:r.length>0?"The AI gateway is currently offline, but these pages match your question:":"The AI assistant is currently unreachable. Please try again in a moment.",suggestions:r})}finally{this.busy=!1,this.render()}}render(){let s=this.getAttribute("name")||"Assistant",a=(this.getAttribute("starters")||"").split("|").map(t=>t.trim()).filter(Boolean),d=this.pageSnapshot();this.root.innerHTML="";let e=document.createElement("style");if(e.textContent=k,this.root.appendChild(e),!this.open){let t=document.createElement("button");t.className="trigger",t.type="button",t.innerHTML=`<span class="dot"></span><span>Ask ${x(s)}</span><span class="kbd">Ctrl+.</span>`,t.onclick=()=>{this.open=!0,this.render()},this.root.appendChild(t);return}let r=document.createElement("aside");r.className="panel";let o=document.createElement("div");o.className="head",o.innerHTML=`<div class="title-wrap"><span class="title">${x(s)}</span><span class="chip">@${x(d.title||d.route)}</span></div>`;let l=document.createElement("button");l.className="close",l.type="button",l.textContent="\xD7",l.setAttribute("aria-label","Close"),l.onclick=()=>{this.open=!1,this.render()},o.appendChild(l),r.appendChild(o);let i=document.createElement("div");if(i.className="body",this.turns.length===0){let t=document.createElement("div");if(t.className="empty",t.textContent=`Ask anything about ${d.title||s} \u2014 I can also take you straight to the right page.`,i.appendChild(t),a.length>0){let n=document.createElement("div");n.className="starters";for(let h of a){let p=document.createElement("button");p.type="button",p.className="starter",p.textContent=h,p.onclick=()=>{this.send(h)},n.appendChild(p)}i.appendChild(n)}}else{let t=[...this.turns].reverse().find(n=>n.role==="user")?.content??"";for(let n of this.turns){let h=document.createElement("div");h.className=`turn ${n.role}`;let p=document.createElement("div");if(p.className="bubble",p.textContent=n.content,h.appendChild(p),n.suggestions&&n.suggestions.length>0){let b=document.createElement("div");b.className="cards";for(let g of n.suggestions){let c=document.createElement("a");c.className="card",c.href=g.href,c.innerHTML=`<span class="card-top"><span>${x(g.label)}</span><span>\u2192</span></span><span class="card-reason">${x(g.reason)}</span>`,b.appendChild(c)}h.appendChild(b)}if(n.role==="assistant"&&n.modelLabel){let b=document.createElement("div");b.className="meta";let g=document.createElement("span");if(g.textContent=n.modelLabel,b.appendChild(g),n.tier&&n.tier!=="frontier"&&t){let c=document.createElement("button");c.type="button",c.className="escalate",c.textContent="Try Frontier \u2197",c.onclick=()=>{this.send(t,!0)},b.appendChild(c)}h.appendChild(b)}i.appendChild(h)}if(this.busy){let n=document.createElement("div");n.className="empty",n.textContent="Thinking\u2026",i.appendChild(n)}}r.appendChild(i);let f=document.createElement("form");f.className="form";let u=document.createElement("textarea");u.className="input",u.rows=1,u.placeholder=`Ask ${s}\u2026`;let m=document.createElement("button");m.className="send",m.type="submit",m.textContent="Send",m.disabled=this.busy,u.onkeydown=t=>{t.key==="Enter"&&!t.shiftKey&&(t.preventDefault(),this.send(u.value))},f.onsubmit=t=>{t.preventDefault(),this.send(u.value)},f.appendChild(u),f.appendChild(m),r.appendChild(f),this.root.appendChild(r),i.scrollTop=i.scrollHeight,setTimeout(()=>u.focus(),10)}};function x(y){return y.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}typeof customElements<"u"&&!customElements.get("bitbaum-chat")&&customElements.define("bitbaum-chat",w);export{w as BitbaumChatElement};
