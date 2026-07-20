const SUPABASE_URL = 'https://sohcfnompdphlkefwtzj.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYXNlIiwicmVmIjoic29oY2Zub21wZHBobGtlZnd0emoiLCJyb2xlIjoiYW5vbiIsImlhdCI6MTc4NDUxMzY5NiwiZXhwIjoyMTAwMDg5Njk2fQ.yFi6jCC1o05j-RPB7V4hz93a3hI8aMGAytKdvMfXrjo';
let pairCode = localStorage.getItem('order-manager-pair-code') || '';
let db;
let selectedMode = 'normal';

function clientFor(code) {
  return window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    global: { headers: { 'x-order-manager-key': code } },
    auth: { persistSession: false }
  });
}
function toast(message){const el=document.getElementById('toast');el.textContent=message;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),2200)}
function setPaired(yes){document.getElementById('pair-card').hidden=yes;document.getElementById('remote').hidden=!yes}
function actionName(value){return {'all-platforms':'ทุกแพลตฟอร์ม',shopee:'Shopee',lazada:'Lazada',tiktok:'TikTok'}[value]||value}
function statusName(value){return {queued:'รอ Mac รับงาน',running:'กำลังทำงาน',completed:'เสร็จแล้ว',failed:'ไม่สำเร็จ'}[value]||value}

async function refresh(){
  if(!pairCode)return;
  const {data:device,error:deviceError}=await db.from('order_manager_devices').select('id,name,last_seen_at,status_detail').limit(1).maybeSingle();
  if(deviceError||!device){
    document.getElementById('connection').textContent='ไม่พบ Mac';
    document.getElementById('connection').className='status offline';
    return false;
  }
  const last=device.last_seen_at?new Date(device.last_seen_at):null;
  const online=last && Date.now()-last.getTime()<20000;
  document.getElementById('connection').textContent=online?'Mac ออนไลน์':'Mac ออฟไลน์';
  document.getElementById('connection').className='status '+(online?'online':'offline');
  document.getElementById('mac-status').textContent=online?'พร้อมรับคำสั่ง':'ยังติดต่อ Mac ไม่ได้';
  document.getElementById('mac-detail').textContent=device.status_detail||(last?'ออนไลน์ล่าสุด '+last.toLocaleString('th-TH'):'ยังไม่เคยเชื่อมต่อ');
  const {data:jobs}=await db.from('order_manager_commands').select('*').order('created_at',{ascending:false}).limit(10);
  document.getElementById('jobs').innerHTML=(jobs||[]).map(j=>`<div class="job"><div class="job-top"><span>${actionName(j.action)}</span><span class="${j.status}">${statusName(j.status)}</span></div><small>${new Date(j.created_at).toLocaleString('th-TH')} · ${j.mode==='all'?'รวบรวมทั้งหมด':'ออเดอร์ใหม่'}</small>${j.message?`<div><small>${j.message}</small></div>`:''}</div>`).join('')||'<p class="muted">ยังไม่มีคำสั่ง</p>';
  return true;
}

async function pair(){
  const code=document.getElementById('pair-code').value.trim();
  if(!code)return;
  document.getElementById('pair-button').disabled=true;
  const test=clientFor(code);
  const {data,error}=await test.from('order_manager_devices').select('id').limit(1);
  document.getElementById('pair-button').disabled=false;
  if(error||!data?.length){document.getElementById('pair-error').textContent='รหัสไม่ถูกต้อง หรือ Mac ยังไม่ได้เปิดระบบควบคุม';return}
  pairCode=code;db=test;localStorage.setItem('order-manager-pair-code',code);setPaired(true);refresh();
}
async function sendCommand(action){
  document.querySelectorAll('.action').forEach(b=>b.disabled=true);
  const {error}=await db.rpc('queue_order_manager_command',{requested_action:action,requested_mode:selectedMode});
  document.querySelectorAll('.action').forEach(b=>b.disabled=false);
  if(error){toast('ส่งคำสั่งไม่สำเร็จ');return}
  toast('ส่งคำสั่งไปที่ Mac แล้ว');refresh();
}

document.getElementById('pair-button').onclick=pair;
document.getElementById('refresh-button').onclick=refresh;
document.getElementById('unpair-button').onclick=()=>{localStorage.removeItem('order-manager-pair-code');location.reload()};
document.querySelectorAll('.mode').forEach(button=>button.onclick=()=>{document.querySelectorAll('.mode').forEach(b=>b.classList.remove('active'));button.classList.add('active');selectedMode=button.dataset.mode});
document.querySelectorAll('.action').forEach(button=>button.onclick=()=>sendCommand(button.dataset.action));
if(pairCode){db=clientFor(pairCode);setPaired(true);refresh()}else setPaired(false);
setInterval(refresh,5000);
