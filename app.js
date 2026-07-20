const SUPABASE_URL = 'https://sohcfnompdphlkefwtzj.supabase.co';
const SUPABASE_KEY = 'sb_publishable_KGrfevUzjkxeHvUsNLLr3Q_C9R9cA4v';
const POLL_MS = 5000;

function toast(message){const el=document.getElementById('toast');el.textContent=message;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),2200)}
function actionName(value){return {'all-platforms':'ทุกแพลตฟอร์ม',shopee:'Shopee',lazada:'Lazada',tiktok:'TikTok'}[value]||value}
function statusName(value){return {queued:'รอ Mac รับงาน',running:'กำลังทำงาน',completed:'เสร็จแล้ว',failed:'ไม่สำเร็จ'}[value]||value}
function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function platformName(value){return {shopee:'Shopee',lazada:'Lazada',tiktok:'TikTok'}[value]||value}
function money(value){return Number(value||0).toLocaleString('th-TH',{minimumFractionDigits:2,maximumFractionDigits:2})+' ฿'}
function statusClass(value){return ['queued','running','completed','failed'].includes(value)?value:''}
function localTime(value){const d=value?new Date(value):null;return d&&!isNaN(d)?d.toLocaleString('th-TH'):'-'}

// เขียน DOM เฉพาะตอนเนื้อหาเปลี่ยนจริง กันหน้าจอกระพริบ/เสียตำแหน่ง scroll ตอน poll ทุก 5 วิ
function setHtml(id,html){const el=document.getElementById(id);if(el&&el.innerHTML!==html)el.innerHTML=html}
function setText(id,text){const el=document.getElementById(id);if(el&&el.textContent!==text)el.textContent=text}
function setConnection(text,online){setText('connection',text);document.getElementById('connection').className='status '+(online?'online':'offline')}

// สลับแท็บ — ผูกไว้ก่อนเช็ค Supabase เพื่อให้เมนูยังกดได้แม้โหลดข้อมูลไม่สำเร็จ
function selectTab(name){
  document.querySelectorAll('.tab').forEach(t=>{const on=t.dataset.tab===name;t.classList.toggle('active',on);t.setAttribute('aria-selected',on?'true':'false')});
  document.querySelectorAll('.panel').forEach(p=>p.classList.toggle('active',p.id==='panel-'+name));
  try{localStorage.setItem('om-tab',name)}catch(e){}
}
document.querySelectorAll('.tab').forEach(tab=>tab.onclick=()=>selectTab(tab.dataset.tab));
try{const saved=localStorage.getItem('om-tab');if(saved&&document.getElementById('panel-'+saved))selectTab(saved)}catch(e){}

if(!window.supabase||!window.supabase.createClient){
  setConnection('โหลดไม่สำเร็จ',false);
  setText('mac-status','เปิดหน้านี้ไม่สำเร็จ');
  setText('mac-detail','โหลดไลบรารีจากอินเทอร์เน็ตไม่ได้ ตรวจสอบสัญญาณแล้วรีเฟรชหน้าใหม่');
  throw new Error('supabase-js failed to load');
}

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {auth: { persistSession: false }});
let selectedMode = 'normal';
let sending = false;        // กันกดปุ่มซ้ำระหว่างส่งคำสั่ง
let refreshing = false;     // กัน refresh ซ้อนกันตอนเน็ตช้า
let refreshSeq = 0;         // กันผลลัพธ์รอบเก่ากลับมาทับข้อมูลใหม่
let timer = null;

function setActionsDisabled(disabled){document.querySelectorAll('.action').forEach(b=>b.disabled=disabled)}

function renderJobs(jobs){
  return (jobs||[]).map(j=>`<div class="job"><div class="job-top"><span>${escapeHtml(actionName(j.action))}</span><span class="${statusClass(j.status)}">${escapeHtml(statusName(j.status))}</span></div><small>${escapeHtml(localTime(j.created_at))} · ${j.mode==='all'?'รวบรวมทั้งหมด':'ออเดอร์ใหม่'}</small>${j.message?`<div><small>${escapeHtml(j.message)}</small></div>`:''}</div>`).join('')||'<p class="muted">ยังไม่มีคำสั่ง</p>';
}

function renderFiles(files){
  return (files||[]).map(file=>`<div class="file-row"><span>${escapeHtml(file.filename)}<br><small class="muted">${(Number(file.size_bytes||0)/1048576).toFixed(1)} MB</small></span><a class="download" href="${escapeHtml(file.download_url)}" target="_blank" rel="noopener">ดาวน์โหลด</a></div>`).join('')||'<p class="muted">ยังไม่มีไฟล์จาก Mac</p>';
}

function renderOrders(history,costMap){
  return history.map(day=>`<div class="order-day"><h3>${escapeHtml(day.date)} · ${escapeHtml(day.orders)} ออเดอร์ · ${escapeHtml(day.items)} ชิ้น</h3>${(day.rows||[]).map(order=>{
    const cost=costMap.get(String(order.order_id));
    const products=(order.products||[]).map(p=>`${escapeHtml(p.name||'ไม่ระบุสินค้า')} ×${escapeHtml(p.qty||1)}${p.sku?` · SKU ${escapeHtml(p.sku)}`:''}`).join('<br>');
    return `<div class="order-row"><div class="order-head"><span><span class="platform ${escapeHtml(order.platform)}">${escapeHtml(platformName(order.platform))}</span>#${escapeHtml(order.order_id)}</span><span class="order-cost">${cost?.matched?escapeHtml(money(cost.cost)):'ยังไม่มีต้นทุน'}</span></div><div class="order-products">${products}</div></div>`;
  }).join('')}</div>`).join('')||'<p class="muted">ยังไม่มีรายละเอียดที่ซิงก์จาก Mac</p>';
}

async function refresh(){
  if(refreshing) return false;
  refreshing = true;
  const seq = ++refreshSeq;
  const stale = () => seq !== refreshSeq;
  try{
    const {data:device,error:deviceError}=await db.from('order_manager_devices').select('id,name,last_seen_at,status_detail').limit(1).maybeSingle();
    if(stale()) return false;
    if(deviceError||!device){
      setConnection('ไม่พบ Mac',false);
      setText('mac-status','ยังติดต่อ Mac ไม่ได้');
      setText('mac-detail',deviceError?'เชื่อมต่อฐานข้อมูลไม่สำเร็จ':'ยังไม่เคยเชื่อมต่อ');
      return false;
    }
    const last=device.last_seen_at?new Date(device.last_seen_at):null;
    const online=!!last && !isNaN(last) && Date.now()-last.getTime()<20000;
    setConnection(online?'Mac ออนไลน์':'Mac ออฟไลน์',online);
    setText('mac-status',online?'พร้อมรับคำสั่ง':'ยังติดต่อ Mac ไม่ได้');
    setText('mac-detail',device.status_detail||(last?'ออนไลน์ล่าสุด '+localTime(device.last_seen_at):'ยังไม่เคยเชื่อมต่อ'));

    const [{data:jobs},{data:files},{data:snapshot}]=await Promise.all([
      db.from('order_manager_commands').select('*').order('created_at',{ascending:false}).limit(10),
      db.from('order_manager_files').select('*').order('created_at',{ascending:false}),
      db.from('order_manager_snapshots').select('*').limit(1).maybeSingle()
    ]);
    if(stale()) return false;

    setHtml('jobs',renderJobs(jobs));
    setHtml('files',renderFiles(files));
    const costMap=new Map((snapshot?.costs?.orders||[]).map(order=>[String(order.orderId),order]));
    const history=Array.isArray(snapshot?.history)?snapshot.history:[];
    setText('order-total',history.reduce((sum,day)=>sum+Number(day.orders||0),0)+' ออเดอร์');
    setHtml('orders',renderOrders(history,costMap));
    return true;
  }catch(err){
    console.error('refresh failed',err);
    if(!stale()){
      setConnection('เชื่อมต่อไม่ได้',false);
      setText('mac-detail','เน็ตหลุดหรือเซิร์ฟเวอร์ไม่ตอบ กำลังลองใหม่…');
    }
    return false;
  }finally{
    refreshing = false;
  }
}

async function sendCommand(action){
  if(sending) return;
  sending = true;
  setActionsDisabled(true);
  try{
    const {error}=await db.rpc('queue_order_manager_command',{requested_action:action,requested_mode:selectedMode});
    if(error){toast('ส่งคำสั่งไม่สำเร็จ');return}
    toast('ส่งคำสั่งไปที่ Mac แล้ว');
    await refresh();
  }catch(err){
    console.error('sendCommand failed',err);
    toast('ส่งคำสั่งไม่สำเร็จ');
  }finally{
    sending = false;
    setActionsDisabled(false);
  }
}

function startPolling(){if(!timer)timer=setInterval(refresh,POLL_MS)}
function stopPolling(){clearInterval(timer);timer=null}

document.getElementById('refresh-button').onclick=refresh;
document.querySelectorAll('.mode').forEach(button=>button.onclick=()=>{document.querySelectorAll('.mode').forEach(b=>b.classList.remove('active'));button.classList.add('active');selectedMode=button.dataset.mode});
document.querySelectorAll('.action').forEach(button=>button.onclick=()=>sendCommand(button.dataset.action));

// หยุด poll ตอนสลับไปแอปอื่น แล้วดึงข้อมูลใหม่ทันทีเมื่อกลับมา
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){stopPolling()}
  else{refresh();startPolling()}
});
window.addEventListener('online',refresh);

refresh();
startPolling();
