/* Point Card — configure SUPABASE_URL and SUPABASE_ANON_KEY below. */
const SUPABASE_URL = "https://ukrizezxtcbhkzapbrov.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_xaIFwZcwCJ335thU7i--VQ_BvjBcbrX";
const configured = SUPABASE_URL.startsWith("https://") && !SUPABASE_URL.includes("YOUR_") && !SUPABASE_ANON_KEY.includes("YOUR_");
const db = configured && window.supabase ? window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY) : null;
const $ = id => document.getElementById(id);
const businessNames = {rest_in_art:"REST IN ART",art_and_adda:"ART & ADDA"};
let activeToken=null, activeBusiness=null, activeCustomer=null, installPrompt=null, stream=null;
function show(view){["homeView","customerView","staffView"].forEach(id=>$(id).classList.toggle("hidden",id!==view));}
function toast(msg){$("toast").textContent=msg;$("toast").classList.remove("hidden");setTimeout(()=>$("toast").classList.add("hidden"),2600);}
function setStatus(id,msg){$(id).textContent=msg||"";}
function requireConfig(){if(!db){alert("The app needs your Supabase project URL and anon key. Follow SETUP.md first.");return false;}return true;}
function tokenFromUrl(){return new URLSearchParams(location.hash.slice(1)).get("card");}
function cardUrl(token){return location.origin+location.pathname+"#card="+encodeURIComponent(token);}
function makeQr(target,token,size=82){target.innerHTML="";if(window.QRCode)new QRCode(target,{text:cardUrl(token),width:size,height:size,correctLevel:QRCode.CorrectLevel.M});}
async function rpc(name,args){if(!requireConfig())throw new Error("App not configured");const {data,error}=await db.rpc(name,args);if(error)throw error;return data;}
async function openCustomer(token){
  try{const data=await rpc("pc_get_card",{p_token:token});if(!data)throw new Error("Card not found");activeToken=token;activeBusiness=data.business;activeCustomer=data;show("customerView");
    $("businessLabel").textContent=businessNames[data.business]||data.business;$("customerName").textContent=data.customer_name;$("pointsCount").innerHTML=`${data.points} <small>/ 8 POINTS</small>`;
    $("stamps").innerHTML=Array.from({length:8},(_,i)=>`<div class="stamp ${i<data.points?"filled":""}">${i<data.points?"✓":String(i+1).padStart(2,"0")}</div>`).join("");
    $("rewardText").textContent=data.business==="art_and_adda"?"At 8 points: enjoy a free item of your choice.": "At 8 points: REST IN ART reward to be announced.";
    makeQr($("customerQr"),token,82);
  }catch(e){show("customerView");$("customerCard").innerHTML=`<h2>Card unavailable</h2><p>${escapeHtml(e.message||"Please check your link or ask staff.")}</p>`;}
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
document.querySelectorAll("[data-business]").forEach(b=>b.addEventListener("click",()=>{const business=b.dataset.business;const token=tokenFromUrl();if(token)openCustomer(token);else{show("customerView");$("customerCard").innerHTML=`<h2>${businessNames[business]}</h2><p>Ask the team to create your personal Point Card.</p>`;}}));
document.querySelectorAll("[data-back]").forEach(b=>b.addEventListener("click",()=>{if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}show("homeView");}));
$("staffEntry").onclick=()=>show("staffView");
$("loginBtn").onclick=async()=>{if(!requireConfig())return;setStatus("loginMessage","Signing in…");const {error}=await db.auth.signInWithPassword({email:$("staffEmail").value,password:$("staffPassword").value});if(error){setStatus("loginMessage",error.message);return;}await showDashboard();};
async function showDashboard(){ $("loginPanel").classList.add("hidden");$("dashboard").classList.remove("hidden");await refreshRecent();}
$("logoutBtn").onclick=async()=>{await db.auth.signOut();$("dashboard").classList.add("hidden");$("loginPanel").classList.remove("hidden");activeToken=null;};
async function loadStaffCard(token){try{const d=await rpc("pc_staff_get_card",{p_token:token});activeToken=token;activeCustomer=d;$("activeCardPanel").classList.remove("hidden");$("activeName").textContent=d.customer_name;$("activeBusiness").textContent=businessNames[d.business];$("activePoints").textContent=`${d.points} / 8 points`;$("redeemBtn").disabled=d.points<8 || (d.business==="rest_in_art");setStatus("staffMessage","Card loaded.");}catch(e){setStatus("staffMessage",e.message);$("activeCardPanel").classList.add("hidden");}}
$("loadCardBtn").onclick=()=>loadStaffCard($("tokenInput").value.trim());
$("addPointBtn").onclick=async()=>{try{const r=await rpc("pc_add_point",{p_token:activeToken,p_note:"Staff-awarded visit"});toast("Point added.");await loadStaffCard(activeToken);await refreshRecent();}catch(e){toast(e.message);}};
$("redeemBtn").onclick=async()=>{if(!activeCustomer||activeCustomer.business!=="art_and_adda"){toast("REST IN ART reward is not configured yet.");return;}if(!confirm("Redeem the customer's free item of choice and reset this card to 0?"))return;try{await rpc("pc_redeem",{p_token:activeToken});toast("Reward redeemed.");await loadStaffCard(activeToken);await refreshRecent();}catch(e){toast(e.message);}};
$("createBtn").onclick=async()=>{try{const name=$("newName").value.trim();if(!name)throw new Error("Enter the customer's name.");const token=crypto.randomUUID();const d=await rpc("pc_create_card",{p_name:name,p_phone:$("newPhone").value.trim()||null,p_business:$("newBusiness").value,p_token:token});const url=cardUrl(token);$("newCardUrl").value=url;$("newCardResult").classList.remove("hidden");makeQr($("newCardQr"),token,120);setStatus("createMessage","Card created.");$("newName").value="";$("newPhone").value="";await refreshRecent();}catch(e){setStatus("createMessage",e.message);}};
$("copyLinkBtn").onclick=async()=>{await navigator.clipboard.writeText($("newCardUrl").value);toast("Link copied.");};
async function refreshRecent(){try{const rows=await rpc("pc_recent_cards",{});$("recentCards").innerHTML=(rows||[]).map(r=>`<div class="recent-item"><span><b>${escapeHtml(r.customer_name)}</b><br><small>${businessNames[r.business]} · ${r.points}/8 points</small></span><button class="text-button" data-token="${r.token}">Open</button></div>`).join("")||"<p class='muted'>No cards yet.</p>";$("recentCards").querySelectorAll("button").forEach(b=>b.onclick=()=>{$("tokenInput").value=b.dataset.token;loadStaffCard(b.dataset.token);});}catch(e){$("recentCards").innerHTML=`<p class="muted">${escapeHtml(e.message)}</p>`;}}
$("refreshBtn").onclick=refreshRecent;
$("scanBtn").onclick=async()=>{if(!("BarcodeDetector"in window)){setStatus("staffMessage","QR camera scan is not supported in this browser. Paste the card token instead.");return;}try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"}});const v=$("scanner");v.srcObject=stream;v.classList.remove("hidden");await v.play();const detector=new BarcodeDetector({formats:["qr_code"]});const scan=async()=>{if(!stream)return;try{const codes=await detector.detect(v);if(codes.length){const url=new URL(codes[0].rawValue);const token=new URLSearchParams(url.hash.slice(1)).get("card");if(token){$("tokenInput").value=token;stream.getTracks().forEach(t=>t.stop());stream=null;v.classList.add("hidden");loadStaffCard(token);return;}}}catch(e){}requestAnimationFrame(scan);};scan();}catch(e){setStatus("staffMessage","Camera access failed. Check browser permission or paste the token.");}};
window.addEventListener("hashchange",()=>{const token=tokenFromUrl();if(token)openCustomer(token);else show("homeView");});
if(tokenFromUrl())openCustomer(tokenFromUrl());
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;$("installBtn").classList.remove("hidden");});
$("installBtn").onclick=async()=>{if(installPrompt){installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$("installBtn").classList.add("hidden");}else toast("Use your browser menu and choose Add to Home Screen.");};
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
if(db)db.auth.getSession().then(({data})=>{if(data.session)showDashboard();});
