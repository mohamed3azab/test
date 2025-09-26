```javascript
// app.js — Frontend logic (MQTT connection + UI)

// HiveMQ Cloud credentials (مضمّنة مؤقتًا لاختبارك — غيّرها لاحقًا لو استلزمت)
const HIVE_HOST = '93d36c18c9ea40e0b20c3af1ed0b7ec2.s1.eu.hivemq.cloud';
const HIVE_WSS = `wss://${HIVE_HOST}:8884/mqtt`;
const HIVE_USER = 'amdin';
const HIVE_PASS = 'wafbx8V6yvWb9Ge';

const TOPIC_WILDCARD = 'heart/+/data';

let paused = false;
let selectedDevice = 'auto';
const MAX_POINTS = 100;
const readings = []; // {device, hr, spo2, ts}

// UI elements
const statusText = document.getElementById('statusText');
const statusDot = document.getElementById('statusDot');
const deviceSelect = document.getElementById('deviceSelect');
const rawLog = document.getElementById('rawLog');

// Chart setup
const ctx = document.getElementById('mainChart').getContext('2d');
const mainChart = new Chart(ctx, {
  type:'line',
  data:{ labels:[], datasets:[ {label:'HR (BPM)', data:[], borderColor:'#ff6b78', backgroundColor:'rgba(255,107,120,0.12)', yAxisID:'y1', tension:0.3, pointRadius:0}, {label:'SpO₂ (%)', data:[], borderColor:'#66e0a3', backgroundColor:'rgba(102,224,163,0.08)', yAxisID:'y2', tension:0.3, pointRadius:0} ] },
  options:{ animation:false, responsive:true, maintainAspectRatio:false, scales:{ x:{display:true, grid:{display:false}}, y1:{type:'linear',position:'left',min:30,max:180}, y2:{type:'linear',position:'right',min:50,max:105,grid:{display:false}} }, plugins:{ legend:{position:'top'} } }
});

// SPO2 canvas
const spo2Canvas = document.getElementById('spo2Canvas');
const sctx = spo2Canvas.getContext('2d');
function drawSpo2(value){
  const v = Number(value) || 0; const p = Math.max(0,Math.min(100,v)); const start = -Math.PI/2; const end = start + (Math.PI*2)*(p/100);
  sctx.clearRect(0,0,spo2Canvas.width,spo2Canvas.height);
  sctx.lineWidth = 12;
  sctx.beginPath(); sctx.strokeStyle = 'rgba(255,255,255,0.06)'; sctx.arc(70,70,44,0,Math.PI*2); sctx.stroke();
  sctx.beginPath(); const g = sctx.createLinearGradient(0,0,140,0); g.addColorStop(0,'#66e0a3'); g.addColorStop(1,'#18b48f'); sctx.strokeStyle = g; sctx.arc(70,70,44,start,end); sctx.stroke();
  sctx.fillStyle = '#fff'; sctx.font = '20px Cairo'; sctx.textAlign = 'center'; sctx.textBaseline = 'middle'; sctx.fillText(p + '%',70,70);
}

// heart animation
const heartPath = document.getElementById('heartPath');
function animateHeart(hr){ if(!hr) return; const r = Math.max(40,Math.min(160,hr)); const scale = 0.95 + ((r-40)/120)*0.17; heartPath.style.transformOrigin='50% 50%'; heartPath.style.transform = `scale(${scale})`; }

// alerts
function pushAlert(text){ const alertsList = document.getElementById('alertsList'); const p = document.createElement('div'); p.className='small'; p.style.padding='8px'; p.style.borderRadius='8px'; p.style.background='rgba(255,60,70,0.08)'; p.style.marginBottom='8px'; p.innerText = text; alertsList.prepend(p); while(alertsList.children.length>12) alertsList.removeChild(alertsList.lastChild); }
function generateAlerts({device, hr, spo2, ts}){ let triggered=false; if(hr!==null&&hr!==undefined){ if(hr<45){ pushAlert(`⚠️ نبض منخفض جداً (${hr} BPM) — ${device} — ${new Date(ts).toLocaleTimeString()}`); triggered=true; } else if(hr>140){ pushAlert(`⚠️ نبض عالي جداً (${hr} BPM) — ${device} — ${new Date(ts).toLocaleTimeString()}`); triggered=true; } } if(spo2!==null&&spo2!==undefined){ if(spo2<90){ pushAlert(`⚠️ SpO₂ منخفض (${spo2}%) — ${device} — ${new Date(ts).toLocaleTimeString()}`); triggered=true; } } if(triggered){ heartPath.style.filter='drop-shadow(0 14px 28px rgba(255,75,92,0.35))'; setTimeout(()=>heartPath.style.filter='drop-shadow(0 12px 30px rgba(255,75,92,0.18))',1800); } }

// push reading to UI
function pushReading({device, hr, spo2, ts}){
  readings.push({device, hr, spo2, ts}); if(readings.length>MAX_POINTS) readings.shift();
  mainChart.data.labels = readings.map(r=>new Date(r.ts).toLocaleTimeString());
  mainChart.data.datasets[0].data = readings.map(r=>r.hr);
  mainChart.data.datasets[1].data = readings.map(r=>r.spo2||null);
  mainChart.update();
  document.getElementById('hrValue').textContent = hr?hr:'--'; document.getElementById('hrDetail').textContent = 'الجهاز: '+device; document.getElementById('lastTs').textContent = new Date(ts).toLocaleTimeString(); document.getElementById('statLast').textContent = hr?hr+' BPM':'--'; if(spo2!==null&&spo2!==undefined){ document.getElementById('spo2Value').textContent = spo2+'%'; drawSpo2(spo2); }
  const hrs = readings.map(r=>r.hr).filter(Boolean); const avg = (hrs.length?(hrs.reduce((a,b)=>a+b,0)/hrs.length).toFixed(1):'--'); const max = (hrs.length?Math.max(...hrs):'--'); const min = (hrs.length?Math.min(...hrs):'--'); document.getElementById('statAvg').textContent = avg; document.getElementById('statMax').textContent = max; document.getElementById('statMin').textContent = min; document.getElementById('avg1').textContent = avg; animateHeart(hr); generateAlerts({device,hr,spo2,ts}); }

// device select
function addDeviceOption(deviceId){ if([...deviceSelect.options].some(o=>o.value===deviceId)) return; const opt=document.createElement('option'); opt.value=deviceId; opt.text=deviceId; deviceSelect.appendChild(opt); }
deviceSelect.addEventListener('change',e=>selectedDevice=e.target.value);

// pause
document.getElementById('pauseBtn').addEventListener('click',()=>{ paused=!paused; document.getElementById('pauseBtn').textContent = paused?'استئناف':'إيقاف / استئناف'; });

function logRaw(text){ const d=document.createElement('div'); d.textContent='['+new Date().toLocaleTimeString()+'] '+text; rawLog.prepend(d); while(rawLog.children.length>80) rawLog.removeChild(rawLog.lastChild); }

// MQTT connection
const client = mqtt.connect(HIVE_WSS,{ username: HIVE_USER, password: HIVE_PASS, reconnectPeriod:2000, connectTimeout:10000 });
client.on('connect',()=>{ statusText.textContent='Connected'; statusDot.style.background='limegreen'; client.subscribe(TOPIC_WILDCARD); logRaw('[MQTT] connected & subscribed '+TOPIC_WILDCARD); });
client.on('reconnect',()=>{ statusText.textContent='Reconnecting...'; statusDot.style.background='orange'; logRaw('[MQTT] reconnecting'); });
client.on('error',err=>{ statusText.textContent='Error'; statusDot.style.background='red'; logRaw('[MQTT] error: '+err.message); });
client.on('offline',()=>{ statusText.textContent='Offline'; statusDot.style.background='gray'; });
client.on('message',(topic,msg)=>{ const s=msg.toString(); logRaw('[MSG] '+topic+' → '+s); try{ const payload=JSON.parse(s); const parts=topic.split('/'); const deviceId = payload.device_id || parts[1] || 'unknown'; addDeviceOption(deviceId); if(selectedDevice!=='auto' && selectedDevice!==deviceId) return; const hr = (payload.hr!==undefined)?Number(payload.hr):null; const spo2 = (payload.spo2!==undefined)?Number(payload.spo2):null; const ts = payload.timestamp || new Date().toISOString(); if(!paused){ if(hr!==null || spo2!==null) pushReading({device:deviceId, hr, spo2, ts}); } }catch(e){ logRaw('[ERR] JSON parse: '+e.message); } });

// Optional: local fake data for testing (uncomment if needed)
/*
setInterval(()=>{
  const fake = { device_id:'esp32_demo', hr:Math.round(60+Math.random()*45), spo2:Math.round(92+Math.random()*6), timestamp:new Date().toISOString() };
  pushReading({device:fake.device_id, hr:fake.hr, spo2:fake.spo2, ts:fake.timestamp});
},1800);
*/

// end of app.js
```

---