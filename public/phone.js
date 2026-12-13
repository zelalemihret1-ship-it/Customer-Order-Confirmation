// Tap any phone number → choose Call or Text.
(function(){
  var RE=/(?<![\d+])(?:\+251|251|0)[ -]?[79](?:[ -]?\d){8}(?!\d)/g, SKIP="a,button,input,textarea,select,option,script,style,svg,[contenteditable]";
  function wrap(root){
    if(!root||(root.nodeType===1&&root.closest(SKIP)))return;
    var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),list=[],n;
    if(root.nodeType===3)list.push(root);else while((n=w.nextNode()))list.push(n);
    list.forEach(function(t){
      var s=t.nodeValue,p=t.parentElement;RE.lastIndex=0;
      if(!p||p.closest(SKIP+",.amb-ph")||!RE.test(s))return;
      var f=document.createDocumentFragment(),last=0,m;RE.lastIndex=0;
      while((m=RE.exec(s))){f.appendChild(document.createTextNode(s.slice(last,m.index)));
        var e=document.createElement("span");e.className="amb-ph";e.setAttribute("role","button");e.textContent=m[0];e.style.cssText="text-decoration:underline;cursor:pointer;padding:4px 0";f.appendChild(e);last=m.index+m[0].length;}
      f.appendChild(document.createTextNode(s.slice(last)));p.replaceChild(f,t);
    });
  }
  function choose(num){
    var n=num.replace(/[^\d+]/g,""),bg=document.createElement("div");
    bg.style.cssText="position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center";
    var b="display:block;margin-top:10px;padding:15px;border-radius:14px;text-align:center;font:700 17px system-ui;text-decoration:none;";
    bg.innerHTML='<div style="width:100%;max-width:480px;background:#fff;color:#14231e;border-radius:18px 18px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px))"><div style="text-align:center;font:600 16px system-ui">'+n+'</div><a data-m="tel" href="tel:'+n+'" style="'+b+'background:#0f3d30;color:#fff">📞 Call</a><a data-m="sms" href="sms:'+n+'" style="'+b+'background:#0f3d30;color:#fff">💬 Text</a><a data-copy="1" style="'+b+'background:#eef0f3;color:#14231e">📋 Copy number</a><a data-x="1" style="'+b+'background:#eef0f3;color:#14231e">Cancel</a></div>';
    bg.addEventListener("click",function(e){e.stopPropagation();
      var c=e.target.closest("[data-copy]");if(c){try{navigator.clipboard.writeText(n).then(function(){c.textContent="✅ Copied";},function(){c.textContent=n;});}catch(x){c.textContent=n;}return;}
      var a=e.target.closest("[data-m]"),W=window.Telegram&&window.Telegram.WebApp;
      // Telegram ignores tel: / sms: inside a mini app, so the phone's browser has to start the call or text
      if(a&&W&&W.initData){e.preventDefault();W.openLink(location.origin+"/contact.html#m="+a.getAttribute("data-m")+"&n="+encodeURIComponent(n));}if(e.target===bg||e.target.closest("a"))setTimeout(function(){bg.remove();},300);});
    document.body.appendChild(bg);
  }
  window.addEventListener("click",function(e){
    var el=e.target.closest&&e.target.closest(".amb-ph,[data-phone]");if(!el)return;
    e.preventDefault();e.stopPropagation();choose(el.getAttribute("data-phone")||el.textContent);
  },true);
  function start(){wrap(document.body);new MutationObserver(function(ms){ms.forEach(function(m){m.addedNodes.forEach(wrap);});}).observe(document.body,{childList:true,subtree:true});}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
})();
