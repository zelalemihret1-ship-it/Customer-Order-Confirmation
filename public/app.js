/* AMBAR — shared "real app" layer (v106). Loaded on every page. */
(function(){
  "use strict";
  var W=window.Telegram&&Telegram.WebApp, path=location.pathname.replace(/\/+$/,"")||"/";
  var isHome=path==="/"||path==="/home"||path==="/home.html";
  var q=new URLSearchParams(location.search);
  var hide=document.documentElement.getAttribute("data-notabs")!==null;
  function t(fn){try{return fn();}catch(e){}}

  // 1) Telegram window: full height, no swipe-down-to-close, colours that match the app (no white strip)
  t(function(){W.ready();W.expand();});
  t(function(){W.disableVerticalSwipes&&W.disableVerticalSwipes();});
  t(function(){W.setHeaderColor("#0f3d30");});
  t(function(){W.setBackgroundColor("#f2f4f8");});
  t(function(){W.setBottomBarColor("#ffffff");});

  // 2) Haptics: a tiny tick on every tap, like a native app
  var lastTick=0;
  function tick(kind){var n=Date.now();if(n-lastTick<70)return;lastTick=n;t(function(){var h=W.HapticFeedback;kind==="ok"?h.notificationOccurred("success"):kind==="bad"?h.notificationOccurred("error"):h.selectionChanged();});}
  window.AppHaptic=tick;
  document.addEventListener("click",function(e){var el=e.target.closest&&e.target.closest("a,button,[role=button],summary,label[for],select");if(el&&!el.disabled)tick();},true);

  // 3) Back stack: panels/viewers register a closer; Telegram's back arrow closes the top one, otherwise goes Home
  var stack=[];
  var homeUrl=function(){return "/home.html"+location.hash;};
  window.AppBack={
    push:function(fn){stack.push(fn);sync();},
    remove:function(fn){var i=stack.lastIndexOf(fn);if(i>-1)stack.splice(i,1);sync();},
    size:function(){return stack.length;}
  };
  function onBack(){
    if(stack.length){var fn=stack[stack.length-1];t(fn);return;}
    if(isHome)return;
    go(homeUrl());
  }
  function sync(){t(function(){var B=W.BackButton;if(isHome&&!stack.length)B.hide();else B.show();});}
  t(function(){W.BackButton.onClick(onBack);});
  sync();
  document.addEventListener("keydown",function(e){if(e.key==="Escape"&&stack.length){t(stack[stack.length-1]);}});

  // 4) Page-to-page transitions
  var leaving=false;
  function go(url){
    if(leaving)return;leaving=true;
    document.body.classList.add("amb-leave");
    location.href=url; // v231: no waiting before the next page opens
    setTimeout(function(){leaving=false;document.body.classList.remove("amb-leave");},2500); // never get stuck
  }
  window.AppGo=go;
  window.addEventListener("pageshow",function(e){if(e.persisted){leaving=false;document.body.classList.remove("amb-leave");}});
  document.addEventListener("click",function(e){
    if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey)return;
    var a=e.target.closest&&e.target.closest("a[href]");if(!a)return;
    var h=a.getAttribute("href")||"";
    if(!/^\/(?!\/)/.test(h)||a.target==="_blank"||a.hasAttribute("download"))return;
    e.preventDefault();e.stopPropagation();
    go(h.indexOf("#")>-1?h:h+location.hash); // keep Telegram's #hash so the identity survives
  },true);

  // 5) Bottom tab bar (the main areas, always one tap away)
  function tabs(){
    if(hide||document.getElementById("ambTabs")||q.get("open"))return;
    var I={
      home:'<svg viewBox="0 0 24 24"><path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/></svg>',
      order:'<svg viewBox="0 0 24 24"><rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4"/></svg>',
      users:'<svg viewBox="0 0 24 24"><circle cx="9" cy="8.5" r="3.5"/><path d="M2.8 20c.4-3.6 3-5.5 6.2-5.5s5.8 1.9 6.2 5.5"/><path d="M16 5.3a3.4 3.4 0 0 1 0 6.4M18 14.8c2 .6 3.1 2.4 3.4 5.2"/></svg>',
      story:'<svg viewBox="0 0 24 24"><rect x="3" y="6.5" width="18" height="13" rx="3"/><path d="M8 6.5 9.5 4h5L16 6.5"/><circle cx="12" cy="13" r="3.4"/></svg>'
    };
    var L=[["/home.html","Home",I.home,/^\/(home(\.html)?)?$/],["/orders.html","Orders",I.order,/^\/(orders|index)\.html$/],["/callers.html","Customers",I.users,/^\/(callers|customers)\.html$/],["/stories.html","Stories",I.story,/^\/stories\.html$/]];
    var bar=document.createElement("nav");bar.id="ambTabs";bar.setAttribute("aria-label","Main");
    var A=function(x){return '<a href="'+x[0]+'" class="'+(x[3].test(path)?"on":"")+'">'+x[2]+'<span>'+x[1]+'</span></a>';};
    var SLOT='<div class="dialSlot" id="ambDialSlot" hidden><button type="button" id="ambDial" aria-label="Google Sheet and QR Labels" aria-expanded="false">'
      +'<svg class="d1" viewBox="0 0 24 24"><rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/></svg>'
      +'<svg class="d2" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button><span>Quick</span></div>';
    bar.innerHTML='<div class="in">'+A(L[0])+A(L[1])+SLOT+A(L[2])+A(L[3])+'</div>';
    document.body.appendChild(bar);document.body.classList.add("amb-tabs");
    var setH=function(){document.documentElement.style.setProperty("--amb-tabs-h",bar.offsetHeight+"px");};setH();window.addEventListener("resize",setH);
    dial(bar);
    // the keyboard must never push the bar over a form
    document.addEventListener("focusin",function(e){if(/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))document.body.classList.add("amb-kb");});
    document.addEventListener("focusout",function(){setTimeout(function(){var a=document.activeElement;if(!a||!/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))document.body.classList.remove("amb-kb");},120);});
  }

  // 5b) One centre button in the bar: tap it and it splits into Google Sheet · QR Labels (· Connect Telegram when needed)
  function dial(bar){
    var slot=document.getElementById("ambDialSlot"),btn=document.getElementById("ambDial");if(!slot||!btn)return;
    var SV={
      sheet:'<svg viewBox="0 0 24 24"><rect x="4.5" y="3.5" width="15" height="17" rx="2.5"/><path d="M4.5 9.5h15M4.5 14.5h15M10 9.5v11"/></svg>',
      qr:'<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.4"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1.4"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1.4"/><path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM14 20.5v-.01M20.5 14v.01"/></svg>',
      tg:'<svg viewBox="0 0 24 24"><path d="M21 3 3 10.5l6 2.3 2.3 6.2 3.2-4.2 4.6 3.4z"/><path d="m9 12.8 11-8.6"/></svg>',
      ord:'<svg viewBox="0 0 24 24"><rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4"/></svg>',
      del:'<svg viewBox="0 0 24 24"><path d="M2.5 6.5h11v9.5h-11z"/><path d="M13.5 9.5h4l3 3.2V16h-7"/><circle cx="7" cy="17.5" r="2"/><circle cx="17" cy="17.5" r="2"/></svg>'
    };
    var ITEMS={
      sheet:{label:"Google Sheet",cls:"g",run:openSheet},
      qr:{label:"QR Labels",cls:"q",run:function(){nav("/qrlabels.html");}},
      tg:{label:"Connect Telegram",cls:"t",run:function(){nav("/orders.html?open=connect");}},
      del:{label:"Delivery",cls:"d",run:function(){nav("/delivery.html");}},
      ord:{label:"Orders",cls:"o",run:function(){nav("/orderview.html");}} // v250: view-only list of orders → tap one to see its details
    };
    var can={sheet:false,qr:false,tg:false,del:false,ord:false},isOpen=false,bg=null,els=[];
    function nav(u){go(u.indexOf("#")>-1?u:u+location.hash);}
    var sheetUrl="";
    function loadSheetUrl(){fetch("/api/sheets/status?quick=1").then(function(r){return r.json();}).then(function(st){if(st&&st.url)sheetUrl=st.url;}).catch(function(){});}
    setTimeout(loadSheetUrl,800);
    function openSheet(){
      var open=function(u){try{if(W&&W.openLink){W.openLink(u);return;}}catch(e){}window.open(u,"_blank","noopener");};
      if(sheetUrl){open(sheetUrl);return;}
      fetch("/api/sheets/status?quick=1").then(function(r){return r.json();}).then(function(st){
        if(st&&st.url)open(st.url);
        else if(st&&st.role==="owner")nav("/orders.html?open=sheet");
        else window.AppToast("The Google Sheet is not connected yet. Please ask the main admin.");
      }).catch(function(){window.AppToast("Could not reach the server. Try again.");});
    }
    function keys(){return ["sheet","ord","tg","del","qr"].filter(function(k){return can[k];});}
    function paint(){slot.hidden=!keys().length;if(slot.hidden&&isOpen)close();var setH=document.documentElement.style;setH.setProperty("--amb-tabs-h",bar.offsetHeight+"px");}
    function build(cx,cy){
      kill();
      bg=document.createElement("div");bg.id="ambDialBg";bg.addEventListener("click",close);document.body.appendChild(bg);
      var ks=keys(),pos={1:[[0,-96]],2:[[-92,-92],[92,-92]],3:[[-98,-72],[0,-124],[98,-72]],4:[[-128,-72],[-44,-134],[44,-134],[128,-72]],5:[[-130,-75],[-75,-132],[0,-152],[75,-132],[130,-75]]}[ks.length]||[];
      // v249: Google Sheet · (Connect Telegram, only until the admin's account is connected) · Delivery · QR Labels — fanned out from the Quick button
      var order=ks;
      els=order.map(function(k,i){
        var b=document.createElement("button");b.type="button";b.className="dItem "+ITEMS[k].cls;
        b.style.setProperty("--dx",pos[i][0]+"px");b.style.setProperty("--dy",pos[i][1]+"px");
        b.style.setProperty("--ix",Math.round(cx+pos[i][0]-48)+"px");b.style.setProperty("--iy",Math.round(cy+pos[i][1]-29)+"px");
        ["left:"+Math.round(cx+pos[i][0]-48),"top:"+Math.round(cy+pos[i][1]-29)].forEach(function(p){var a=p.split(":");b.style.setProperty(a[0],a[1]+"px","important");});
        b.style.setProperty("transform","none","important");b.style.setProperty("translate","none","important"); // inline !important: no page/browser style can move it
        b.innerHTML='<span class="dIn" style="transition-delay:'+(i*35)+'ms"><span class="c">'+SV[k]+'</span><span class="l">'+ITEMS[k].label+'</span></span>';
        b.addEventListener("mousedown",function(e){e.preventDefault();}); // no focus jump on PC
        b.addEventListener("click",function(e){e.stopPropagation();close();ITEMS[k].run();});
        document.body.appendChild(b);return b;});
    }
    function kill(){if(bg){bg.remove();bg=null;}els.forEach(function(e){e.remove();});els=[];}
    function open(){
      if(isOpen||!keys().length)return;
      var r=btn.getBoundingClientRect(),st=document.documentElement.style,cx=r.left+r.width/2,cy=r.top+r.height/2;
      build(cx,cy);st.setProperty("--cx",cx+"px");st.setProperty("--cy",cy+"px");
      isOpen=true;btn.setAttribute("aria-expanded","true");document.body.classList.add("amb-dial-open");
      void bg.offsetWidth; // let the start position paint, then split
      bg.classList.add("on");els.forEach(function(e){e.classList.add("on");});
      if(window.AppBack)AppBack.push(close);
    }
    function close(){
      if(!isOpen)return;isOpen=false;btn.setAttribute("aria-expanded","false");document.body.classList.remove("amb-dial-open");
      if(window.AppBack)AppBack.remove(close);
      if(bg)bg.classList.remove("on");els.forEach(function(e){e.classList.remove("on");});
      setTimeout(function(){if(!isOpen)kill();},260);
    }
    btn.addEventListener("click",function(e){e.preventDefault();isOpen?close():open();});
    window.addEventListener("pageshow",close);
    var lw=innerWidth,lh=innerHeight;window.addEventListener("resize",function(){if(Math.abs(innerWidth-lw)>2||Math.abs(innerHeight-lh)>2){lw=innerWidth;lh=innerHeight;close();}}); // PC: ignore resize events that change nothing
    // who may see what (same rules as before: Sheet by section access, QR Labels = main admins only, Telegram until connected)
    var C=null;try{C=JSON.parse(sessionStorage.getItem("ambDial")||"null");}catch(e){}
    if(C){can=C;paint();}
    fetch("/api/me").then(function(r){return r.json();}).then(function(m){
      if(!m||m.ok===false&&!m.role)return;
      var ok=m.role==="owner"||m.role==="admin"||m.enforced===false;
      var full=m.role==="owner"||m.enforced===false,have=m.perms||[];
      can.sheet=ok&&(full||have.indexOf("sheet")>-1);
      can.qr=ok&&full;
      can.del=ok&&(full||have.indexOf("driver")>-1);
      can.ord=ok&&(full||have.indexOf("orders")>-1);
      paint();
      try{sessionStorage.setItem("ambDial",JSON.stringify(can));}catch(e){}
      if(!ok)return;
      return fetch("/api/my-account").then(function(r){return r.json();}).then(function(a){
        can.tg=!!(a&&a.ok&&!a.connected);paint();
        try{sessionStorage.setItem("ambDial",JSON.stringify(can));}catch(e){}
      });
    }).catch(function(){});
  }

  // 5c) v248 — Swipe between the main pages: Home · Orders · Customers · Stories (and back the other way).
  //     The page follows your finger, then slides out; the next page slides in from the side. The tab bar stays still.
  //     (Only the page content is moved — never <body> — so fixed things like the tab bar and panels keep working.)
  var SW=["/home.html","/orders.html","/callers.html","/stories.html"],
      SWN=["Home","Orders","Customers","Stories"],
      SWR=[/^\/(home(\.html)?)?$/,/^\/(orders|index)\.html$/,/^\/(callers|customers)\.html$/,/^\/stories\.html$/],
      swIdx=-1,swEls=[],swBusy=false,swLast=0,
      EASE="cubic-bezier(.22,.8,.3,1)",
      reduceMotion=!!t(function(){return matchMedia("(prefers-reduced-motion: reduce)").matches;});
  for(var si=0;si<SWR.length;si++){if(SWR[si].test(path)){swIdx=si;break;}}
  var swOK=swIdx>-1&&!hide&&!q.get("open");
  function swMovers(){
    var out=[],c=document.body.children;
    for(var i=0;i<c.length;i++){
      var e=c[i];
      if(/^(SCRIPT|STYLE|LINK|TEMPLATE|NOSCRIPT)$/.test(e.tagName)||/^(ambTabs|ambToast|ambSplash|ambView|ambDialBg|ambSwHint)$/.test(e.id)||(e.classList&&e.classList.contains("dItem")))continue;
      var cs=getComputedStyle(e);if(cs.display==="none"||cs.position==="fixed")continue;
      out.push(e);
    }
    return out;
  }
  function swLock(on){document.documentElement.style.overflowX=on?"hidden":"";document.body.style.overflowX=on?"hidden":"";}
  function swPlace(els,x,ms){els.forEach(function(e){e.style.willChange="transform";e.style.transition=ms?"transform "+ms+"ms "+EASE:"none";e.style.transform="translate3d("+Math.round(x)+"px,0,0)";});}
  function swClear(els){els.forEach(function(e){e.style.transition="";e.style.transform="";e.style.willChange="";});swLock(false);}
  // the page we arrive on: slide in from the side we swiped towards
  function swEnter(){
    var de=document.documentElement,d=de.getAttribute("data-swipe-in");if(!d)return;
    var els=swMovers();swEls=els;
    if(reduceMotion||!els.length){de.removeAttribute("data-swipe-in");swClear(els);return;}
    swLock(true);swPlace(els,d==="R"?innerWidth:-innerWidth,0);
    de.removeAttribute("data-swipe-in");
    void document.body.offsetWidth; // paint the start position, then glide in
    swPlace(els,0,300);
    setTimeout(function(){swClear(els);},380);
  }
  function swHint(){
    var h=document.getElementById("ambSwHint");
    if(!h){h=document.createElement("div");h.id="ambSwHint";document.body.appendChild(h);}
    return h;
  }
  // v253 — swipe between the TABS / filter chips of ANY page (All → Pending → Confirmed …, and back). At the first / last tab a main page still goes to the next page.
  //   A group counts as tabs only when every button is a real tab (data-t / data-tab / data-ov / id="tab…") and exactly one is "on" — form choice chips are never touched.
  function tabGroup(){
    var gs=document.querySelectorAll(".tabs,.seg,.chips");
    for(var i=0;i<gs.length;i++){
      var g=gs[i];
      if(!g.getClientRects().length||g.closest("[data-noswipe],[hidden],.ov,.sheet"))continue;
      var all=[].filter.call(g.children,function(b){return b.tagName==="BUTTON"&&b.getClientRects().length;});
      var bs=all.filter(function(b){return !b.disabled&&(b.hasAttribute("data-t")||b.hasAttribute("data-tab")||b.hasAttribute("data-ov")||/^tab/.test(b.id));});
      if(bs.length<2||bs.length!==all.length)continue;
      var cur=-1,n=0;bs.forEach(function(b,k){if(/(^|\s)on(\s|$)/.test(b.className)){cur=k;n++;}});
      if(n===1)return{bs:bs,cur:cur};
    }
    return null;
  }
  var tabName=function(b){return (b.textContent||"").replace(/\s+/g," ").replace(/\s*[\d()]+\s*$/,"").trim().slice(0,24);};
  function swBind(){
    var st=null,lastTouch=0;
    function blocked(el,mouse){
      if(!el||(el===document.documentElement&&mouse))return true; // v253: a finger may swipe on the empty space under a short page
      for(var n=el;n&&n.nodeType===1&&n!==document.documentElement;n=n.parentElement){
        if(n.id==="ambTabs")return true;
        if(/^(CANVAS|VIDEO|AUDIO|IFRAME)$/.test(n.tagName)||n.isContentEditable)return true;
        // fields: a finger can swipe across a field you are not typing in; sliders, focused fields and any mouse drag in a field are left alone
        if(/^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName)&&(mouse||n===document.activeElement||n.type==="range"))return true;
        if(n.hasAttribute("data-noswipe")||(n.matches&&n.matches(".sel,pre,code")))return true;
        var cs=getComputedStyle(n);
        if(cs.position==="fixed")return true; // panels, viewers, popups
        if((cs.overflowX==="auto"||cs.overflowX==="scroll")&&n.scrollWidth>n.clientWidth+2)return true; // sideways-scrolling rows/tables
      }
      return false;
    }
    function start(x,y,tg,mouse){
      if(swBusy||leaving)return;
      if(window.AppBack&&AppBack.size())return;
      if(document.body.classList.contains("amb-kb")||document.body.classList.contains("amb-dial-open"))return;
      if(blocked(tg,mouse))return;
      var grp=tabGroup();
      if(!grp&&!swOK)return;
      st={x:x,y:y,mode:0,off:0,dx:0,v:0,px:x,pt:Date.now(),els:null,grp:grp};
    }
    function move(x,y,ev){
      if(!st)return;
      var dx=x-st.x,dy=y-st.y;
      if(st.mode===0){
        if(Math.abs(dx)<10&&Math.abs(dy)<10)return;
        if(Math.abs(dx)>Math.abs(dy)*1.4){st.mode=1;st.off=dx<0?-10:10;st.els=swMovers();if(st.grp)st.els=st.els.filter(function(e){return e.tagName!=="HEADER";});swEls=st.els;swLock(true);}
        else{st=null;return;} // mostly vertical = normal scrolling
      }
      if(ev&&ev.cancelable)ev.preventDefault();
      var eff=dx-st.off,dir=eff<0?1:-1,nxt=swIdx+dir,tn=st.grp&&st.grp.bs[st.grp.cur+dir],ok=!!tn||(swOK&&nxt>=0&&nxt<SW.length);
      swPlace(st.els,ok?eff:eff*0.22,0); // at the first/last page it only stretches a little, then springs back
      var n=Date.now();if(n-st.pt>=10){st.v=(x-st.px)/(n-st.pt);st.px=x;st.pt=n;}
      st.dx=eff;
      var h=swHint(),p=Math.min(1,Math.abs(eff)/(innerWidth*0.3));
      if(ok){var nm=tn?tabName(tn):SWN[nxt];h.textContent=dir>0?nm+"  ›":"‹  "+nm;h.className=dir>0?"r":"l";h.style.opacity=String(p);}
      else h.style.opacity="0";
    }
    function end(cancel){
      if(!st)return;var s=st;st=null;
      var h=document.getElementById("ambSwHint");if(h)h.style.opacity="0";
      if(s.mode!==1)return;
      var eff=s.dx,dir=eff<0?1:-1,nxt=swIdx+dir,tn=s.grp&&s.grp.bs[s.grp.cur+dir],ok=swOK&&nxt>=0&&nxt<SW.length,Wd=innerWidth;
      var fast=Math.abs(s.v)>0.5&&Math.abs(eff)>40&&(s.v<0)===(eff<0);
      if(!cancel&&tn&&(Math.abs(eff)>Wd*0.2||fast)){ // next / previous TAB on this page
        swBusy=true;tick();
        var go2=function(){
          swLast=0;tn.click();swLast=Date.now(); // the click must not be swallowed by the "drag is not a tap" guard
          t(function(){tn.scrollIntoView({inline:"center",block:"nearest",behavior:"smooth"});});
          swPlace(s.els,dir>0?Wd*0.3:-Wd*0.3,0);void document.body.offsetWidth;swPlace(s.els,0,reduceMotion?0:230);
          setTimeout(function(){swClear(s.els);swBusy=false;},reduceMotion?0:290);
        };
        swPlace(s.els,dir>0?-Wd*0.3:Wd*0.3,reduceMotion?0:110);
        setTimeout(go2,reduceMotion?0:110);
      }else if(!cancel&&ok&&(Math.abs(eff)>Wd*0.28||fast)){
        swBusy=true;swLast=Date.now();tick();
        t(function(){sessionStorage.setItem("ambSwipe",(dir>0?"R":"L")+":"+Date.now());});
        swPlace(s.els,dir>0?-Wd:Wd,reduceMotion?0:190);
        setTimeout(function(){location.href=SW[nxt]+location.hash;},reduceMotion?0:170);
        setTimeout(function(){if(swBusy){swBusy=false;swPlace(s.els,0,200);setTimeout(function(){swClear(s.els);},240);}},3000); // never get stuck if the page does not open
      }else{
        swLast=Date.now();
        swPlace(s.els,0,reduceMotion?0:240);
        setTimeout(function(){swClear(s.els);},300);
      }
    }
    // finger
    document.addEventListener("touchstart",function(e){lastTouch=Date.now();if(e.touches.length!==1){st=null;return;}var c=e.touches[0];start(c.clientX,c.clientY,e.target);},{passive:true});
    document.addEventListener("touchmove",function(e){if(!st)return;if(e.touches.length!==1){end(true);return;}var c=e.touches[0];move(c.clientX,c.clientY,e);},{passive:false});
    document.addEventListener("touchend",function(){end(false);},{passive:true});
    document.addEventListener("touchcancel",function(){end(true);},{passive:true});
    // mouse (Telegram on PC): press and drag sideways
    document.addEventListener("mousedown",function(e){if(e.button||Date.now()-lastTouch<700)return;start(e.clientX,e.clientY,e.target,true);});
    document.addEventListener("mousemove",function(e){if(st&&!e.buttons){end(true);return;}move(e.clientX,e.clientY,e);});
    document.addEventListener("mouseup",function(){end(false);});
    window.addEventListener("blur",function(){end(true);});
    document.addEventListener("click",function(e){if(Date.now()-swLast<350){e.preventDefault();e.stopPropagation();}},true); // a drag must never also "tap" a button
    // coming back with the browser's Back button: show the page normally
    window.addEventListener("pageshow",function(e){if(e.persisted){swBusy=false;swClear(swEls);}});
  }

  // 6) Toast + offline notice
  var tt;
  window.AppToast=function(m){var el=document.getElementById("ambToast");if(!el){el=document.createElement("div");el.id="ambToast";document.body.appendChild(el);}
    el.textContent=m;el.classList.add("on");clearTimeout(tt);tt=setTimeout(function(){el.classList.remove("on");},2600);};
  window.addEventListener("offline",function(){AppToast("📡 No connection");tick("bad");});
  window.addEventListener("online",function(){AppToast("✅ Back online");tick("ok");});

  // 7) Splash: once when the app is opened (not on every page)
  function splash(){
    var seen=false;try{seen=sessionStorage.getItem("ambSplash")==="1";sessionStorage.setItem("ambSplash","1");}catch(e){}
    if(seen||!isHome||q.get("edit"))return;
    var s=document.createElement("div");s.id="ambSplash";
    s.innerHTML='<div class="lg">A</div><div class="nm">Ambar Furniture</div><div class="sb">Admin</div>';
    document.body.appendChild(s);
    setTimeout(function(){s.classList.add("off");setTimeout(function(){s.remove();},120);},120); // v231: shorter splash
  }

  // 8) View-only admins (v118): they can look at everything but change nothing. The server refuses every write for them anyway
  //    (403 VIEW_ONLY); this layer only makes it friendly: a "View only" badge and a clear message instead of a technical error.
  (function(){
    var orig=window.fetch,isV=false,MSG="\uD83D\uDC41 You are a view-only admin: you can watch, but not change anything.";
    try{isV=sessionStorage.getItem("ambViewer")==="1";}catch(e){}
    window.fetch=function(u,o){
      if(isV&&typeof u==="string"&&u.indexOf("/api/")===0&&o&&o.method&&!/^(GET|HEAD|OPTIONS)$/i.test(o.method)){
        t(function(){window.AppToast(MSG);tick("bad");});
        return Promise.resolve(new Response(JSON.stringify({ok:false,code:"VIEW_ONLY",error:MSG}),{status:403,headers:{"Content-Type":"application/json"}}));
      }
      return orig.apply(this,arguments);
    };
    function show(v){
      isV=v;try{sessionStorage.setItem("ambViewer",v?"1":"0");}catch(e){}
      document.documentElement.classList.toggle("amb-viewer",v);
      var b=document.getElementById("ambView");
      if(v&&!b&&document.body){b=document.createElement("div");b.id="ambView";b.textContent="\uD83D\uDC41 View only";document.body.appendChild(b);}
      if(!v&&b)b.remove();
    }
    if(isV)show(true);
    var go1=function(){orig("/api/me").then(function(r){return r.json();}).then(function(m){if(m&&m.ok)show(!!m.viewer);}).catch(function(){});};
    if(document.body)go1();else document.addEventListener("DOMContentLoaded",go1);
  })();

  // v231 speed: on Home, load the main pages quietly in the background so they open at once when tapped (once every 10 minutes)
  function warm(){
    if(!isHome||!window.fetch)return;
    try{var last=+sessionStorage.getItem("ambWarm")||0;if(Date.now()-last<600000)return;sessionStorage.setItem("ambWarm",String(Date.now()));}catch(e){}
    var L=["/orders.html","/callers.html","/workshop.html","/products.html","/reports.html","/material.html","/driver.html","/delivery.html"],i=0;
    (function next(){if(i>=L.length)return;fetch(L[i++],{credentials:"same-origin"}).then(function(r){return r.text();}).catch(function(){}).then(function(){setTimeout(next,150);});})();
  }
  function init(){t(swEnter);tabs();splash();t(swBind);if("requestIdleCallback" in window)requestIdleCallback(warm,{timeout:2500});else setTimeout(warm,1500);}
  if(document.body)init();else document.addEventListener("DOMContentLoaded",init);
})();
