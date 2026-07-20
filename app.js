const SUPABASE_URL = 'https://sohcfnompdphlkefwtzj.supabase.co';
const SUPABASE_KEY = 'sb_publishable_KGrfevUzjkxeHvUsNLLr3Q_C9R9cA4v';
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {auth: { persistSession: false }});
let selectedMode = 'normal';
function toast(message){const el=document.getElementById('toast');el.textContent=message;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),2200)}
function actionName(value){return {'all-platforms':'ทุกแพลตฟอร์ม',shopee:'Shopee',lazada:'Lazada',tiktok:'TikTok'}[value]||value}
function statusName(value){return {queued:'รอ Mac รับงาน',running:'กำลังทำงาน',completed:'เสร็จแล้ว',failed:'ไม่สำเร็จ'}[value]||value}
function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function platformName(value){return {shopee:'Shopee',lazada:'Lazada',tiktok:'TikTok'}[value]||value}
function money(value){return Number(value||0).toLocaleString('th-TH',{minimumFractionDigits:2,maximumFractionDigits:2})+' ฿'}

async function refresh(){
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
  const [{data:files},{data:snapshot}]=await Promise.all([
    db.from('order_manager_files').select('*').order('created_at',{ascending:false}),
    db.from('order_manager_snapshots').select('*').limit(1).maybeSingle()
  ]);
  document.getElementById('files').innerHTML=(files||[]).map(file=>`<div class="file-row"><span>${escapeHtml(file.filename)}<br><small class="muted">${(Number(file.size_bytes||0)/1048576).toFixed(1)} MB</small></span><a class="download" href="${escapeHtml(file.download_url)}" target="_blank" rel="noopener">ดาวน์โหลด</a></div>`).join('')||'<p class="muted">ยังไม่มีไฟล์จาก Mac</p>';
  const costMap=new Map((snapshot?.costs?.orders||[]).map(order=>[String(order.orderId),order]));
  const history=snapshot?.history||[];
  const total=history.reduce((sum,day)=>sum+Number(day.orders||0),0);
  document.getElementById('order-total').textContent=total+' ออเดอร์';
  document.getElementById('orders').innerHTML=history.map(day=>`<div class="order-day"><h3>${escapeHtml(day.date)} · ${day.orders} ออเดอร์ · ${day.items} ชิ้น</h3>${(day.rows||[]).map(order=>{const cost=costMap.get(String(order.order_id));const products=(order.products||[]).map(p=>`${escapeHtml(p.name||'ไม่ระบุสินค้า')} ×${p.qty||1}${p.sku?` · SKU ${escapeHtml(p.sku)}`:''}`).join('<br>');return `<div class="order-row"><div class="order-head"><span><span class="platform ${escapeHtml(order.platform)}">${platformName(order.platform)}</span>#${escapeHtml(order.order_id)}</span><span class="order-cost">${cost?.matched?money(cost.cost):'ยังไม่มีต้นทุน'}</span></div><div class="order-products">${products}</div></div>`}).join('')}</div>`).join('')||'<p class="muted">ยังไม่มีรายละเอียดที่ซิงก์จาก Mac</p>';
  return true;
}

async function sendCommand(action){
  document.querySelectorAll('.action').forEach(b=>b.disabled=true);
  const {error}=await db.rpc('queue_order_manager_command',{requested_action:action,requested_mode:selectedMode});
  document.querySelectorAll('.action').forEach(b=>b.disabled=false);
  if(error){toast('ส่งคำสั่งไม่สำเร็จ');return}
  toast('ส่งคำสั่งไปที่ Mac แล้ว');refresh();
}

document.getElementById('refresh-button').onclick=refresh;
document.querySelectorAll('.mode').forEach(button=>button.onclick=()=>{document.querySelectorAll('.mode').forEach(b=>b.classList.remove('active'));button.classList.add('active');selectedMode=button.dataset.mode});
document.querySelectorAll('.action').forEach(button=>button.onclick=()=>sendCommand(button.dataset.action));
refresh();
setInterval(refresh,5000);
