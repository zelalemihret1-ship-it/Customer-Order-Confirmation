// v300: "Start all new" button for QR Labels and Orders view. Same ONE-TIME erase as Home → Administration (same server route and same used/gone state):
// when it was used on any page the button is gone on every page.
(function(){
  const host=document.getElementById("maker")||document.querySelector("main");if(!host)return;
  const st=document.createElement("style");
  st.textContent="#snCard{display:flex;align-items:center;gap:12px;background:#fde8e6;border:1.5px solid #efc1bd;border-radius:16px;padding:12px 14px;margin-bottom:14px;cursor:pointer;color:#14231e;font-family:inherit;width:100%;text-align:left}#snCard[hidden]{display:none}#snCard b{display:block;font-size:14.5px;color:#b3261e}#snCard span{font-size:12px;color:#6b4a47;line-height:1.4}#snCard i{font-style:normal;font-size:24px}"+
  "#snOv{position:fixed;inset:0;z-index:95;background:rgba(0,0,0,.6);display:none;align-items:center;justify-content:center;padding:18px}#snOv.on{display:flex}#snOv .bx{background:#fff;color:#14231e;border-radius:18px;padding:16px;max-width:420px;width:100%;max-height:90vh;overflow:auto}#snOv p{font-size:13.5px;line-height:1.5;margin:8px 0}#snOv input{width:100%;border:1.5px solid #e1e5eb;border-radius:12px;padding:11px 12px;font-size:16px;margin-top:6px;box-sizing:border-box}#snOv button{border:0;border-radius:12px;padding:12px;font-weight:700;font-size:14px;width:100%;margin-top:8px;font-family:inherit;cursor:pointer}#snOv .go{background:#b3261e;color:#fff}#snOv .go:disabled{opacity:.4}#snOv .no{background:#edf0f4;color:#0f3d30}";
  document.head.appendChild(st);
  const card=document.createElement("button");card.type="button";card.id="snCard";card.hidden=true;
  card.innerHTML="<i>🧹</i><div><b>Start all new</b><span>One time only · erase everything and start from now. The button disappears after it is used.</span></div>";
  host.insertBefore(card,host.firstChild);
  const ov=document.createElement("div");ov.id="snOv";
  ov.innerHTML='<div class="bx"><b style="font-size:16px">🧹 Start all new — one time only</b>'+
   '<p><b>Will be erased:</b> every Product ID (numbering starts again), workshop products, stock and sold lists, Workshop models and the sent list, materials and movements, driver records, all Photo Collections, and the QR printed marks and descriptions of those products. Orders only lose their "sent to the workshop" link.</p>'+
   '<p><b>Not touched:</b> Customer ID, Customer Order Confirmation, First Greeting, Customer Rating, Weekly Story, admins, Telegram groups.</p>'+
   '<p>A backup is saved first (Backups &amp; restore). After this the button is removed and cannot be used again.</p>'+
   '<p style="margin-bottom:0">Type <b>START</b> to confirm:</p><input id="snTxt" autocomplete="off" autocapitalize="characters"><p id="snMsg" style="white-space:pre-wrap"></p>'+
   '<button class="go" id="snGo" type="button" disabled>🧹 Erase and start all new</button><button class="no" id="snX" type="button">Cancel</button></div>';
  document.body.appendChild(ov);
  const $=id=>document.getElementById(id),tx=$("snTxt"),go=$("snGo"),msg=$("snMsg"),x=$("snX");let done=false;
  fetch("/api/start-new/state").then(r=>r.json()).then(d=>{if(d&&d.ok&&d.available)card.hidden=false;}).catch(()=>{});
  card.onclick=()=>{tx.value="";tx.disabled=false;go.disabled=true;go.hidden=false;msg.textContent="";x.textContent="Cancel";ov.classList.add("on");};
  x.onclick=()=>{ov.classList.remove("on");if(done)location.reload();};
  tx.oninput=()=>{go.disabled=tx.value.trim().toUpperCase()!=="START";};
  go.onclick=async()=>{go.disabled=true;tx.disabled=true;msg.textContent="Saving the backup and starting new… please wait.";
    try{const d=await (await fetch("/api/start-new",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirm:"START"})})).json();
      if(d.ok||d.used){done=true;card.hidden=true;msg.textContent=d.message||d.error;go.hidden=true;tx.hidden=true;x.textContent="Close";}
      else{msg.textContent=d.error||"Could not do it.";go.disabled=false;tx.disabled=false;}}
    catch(e){msg.textContent="Could not reach the server. Check Backups before trying again.";go.disabled=false;tx.disabled=false;}};
})();
