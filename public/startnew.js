// v302: ONE-TIME "Erase QR & Orders view" button (Home → Administration, QR Labels, Orders view). Used on any page → gone on every page.
(function(){
  const host=window.__qoHost||document.getElementById("maker")||document.querySelector("main");if(!host)return;
  const st=document.createElement("style");
  st.textContent="#snCard{display:flex;align-items:center;gap:12px;background:#fde8e6;border:1.5px solid #efc1bd;border-radius:16px;padding:12px 14px;margin-bottom:14px;cursor:pointer;color:#14231e;font-family:inherit;width:100%;text-align:left}#snCard[hidden]{display:none}#snCard b{display:block;font-size:14.5px;color:#b3261e}#snCard span{font-size:12px;color:#6b4a47;line-height:1.4}#snCard i{font-style:normal;font-size:24px}"+
  "#snOv{position:fixed;inset:0;z-index:95;background:rgba(0,0,0,.6);display:none;align-items:center;justify-content:center;padding:18px}#snOv.on{display:flex}#snOv .bx{background:#fff;color:#14231e;border-radius:18px;padding:16px;max-width:420px;width:100%;max-height:90vh;overflow:auto}#snOv p{font-size:13.5px;line-height:1.5;margin:8px 0}#snOv input{width:100%;border:1.5px solid #e1e5eb;border-radius:12px;padding:11px 12px;font-size:16px;margin-top:6px;box-sizing:border-box}#snOv button{border:0;border-radius:12px;padding:12px;font-weight:700;font-size:14px;width:100%;margin-top:8px;font-family:inherit;cursor:pointer}#snOv .go{background:#b3261e;color:#fff}#snOv .go:disabled{opacity:.4}#snOv .no{background:#edf0f4;color:#0f3d30}";
  document.head.appendChild(st);
  const card=document.createElement("button");card.type="button";card.id="snCard";card.hidden=true;
  card.innerHTML="<i>🧹</i><div><b>Erase QR &amp; Orders view</b><span>One time only · erases all QR marks and all orders, then this button disappears.</span></div>";
  host.insertBefore(card,host.firstChild);
  const ov=document.createElement("div");ov.id="snOv";
  ov.innerHTML='<div class="bx"><b style="font-size:16px">🧹 Erase QR &amp; Orders view — one time only</b>'+
   '<p><b>Will be erased:</b> <b>every order</b> shown in Orders view, and <b>all QR Labels data</b> (printed / unprinted marks and label descriptions).</p>'+
   '<p><b>Not touched:</b> Customer ID list, First Greeting, Customer Rating, Weekly Story, products, stock, workshop, admins, Telegram groups.</p>'+
   '<p>A backup of the orders and QR data is saved first. After this the button is removed and cannot be used again.</p>'+
   '<p style="margin-bottom:0">Type <b>ERASE</b> to confirm:</p><input id="snTxt" autocomplete="off" autocapitalize="characters"><p id="snMsg" style="white-space:pre-wrap"></p>'+
   '<button class="go" id="snGo" type="button" disabled>🧹 Erase now</button><button class="no" id="snX" type="button">Cancel</button></div>';
  document.body.appendChild(ov);
  const $=id=>document.getElementById(id),tx=$("snTxt"),go=$("snGo"),msg=$("snMsg"),x=$("snX");let done=false;
  // always tell the admin WHY the button is not there (so it is never "missing" without a reason)
  const note=document.createElement("div");note.id="snNote";note.style.cssText="font-size:12px;color:#6b7680;margin:0 0 12px;line-height:1.4";note.hidden=true;host.insertBefore(note,card.nextSibling);
  const why=t=>{note.textContent="🧹 Erase QR & Orders view: "+t;note.hidden=false;};
  fetch("/api/erase-qr-orders/state",{cache:"no-store"}).then(async r=>{let d={};try{d=await r.json();}catch{}
    if(d&&d.ok&&d.available){card.hidden=false;note.hidden=true;}
    else if(d&&d.ok)why("already used"+(d.doneAt?" on "+String(d.doneAt).replace("T"," ").slice(0,16):"")+" — the button is gone.");
    else if(r.status===403)why("only the main admin can see this button.");
    else why("not available ("+(d&&d.error||("server "+r.status))+"). Make sure the new version is deployed, then reopen this page.");
  }).catch(()=>why("could not check — reopen this page."));
  card.onclick=()=>{tx.value="";tx.disabled=false;go.disabled=true;go.hidden=false;msg.textContent="";x.textContent="Cancel";ov.classList.add("on");};
  x.onclick=()=>{ov.classList.remove("on");if(done)location.reload();};
  tx.oninput=()=>{go.disabled=tx.value.trim().toUpperCase()!=="ERASE";};
  go.onclick=async()=>{go.disabled=true;tx.disabled=true;msg.textContent="Saving the backup and erasing… please wait.";
    try{const d=await (await fetch("/api/erase-qr-orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirm:"ERASE"})})).json();
      if(d.ok||d.used){done=true;card.hidden=true;msg.textContent=d.message||d.error;go.hidden=true;tx.hidden=true;x.textContent="Close";}
      else{msg.textContent=d.error||"Could not do it.";go.disabled=false;tx.disabled=false;}}
    catch(e){msg.textContent="Could not reach the server. Check Backups before trying again.";go.disabled=false;tx.disabled=false;}};
})();
