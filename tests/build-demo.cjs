// Run from the repo root with node tests/build-demo.cjs <output.html>
const fs = require('node:fs');
const read = file => fs.readFileSync(file, 'utf8');
const script = file => '<script>' + read(file) + '</script>';
const popup = read('popup/popup.html')
  .replace(/<link rel="icon".*?>/, '')
  .replace('../icons/logo.svg', 'data:image/svg+xml;base64,' + fs.readFileSync('icons/logo.svg').toString('base64'))
  .replace(/<link rel="stylesheet".*?>/, () => '<style>' + read('popup/popup.css') + '</style>')
  .replace(/<script src="([^"]+)"><\/script>/g, (_, src) => script('popup/' + src))
  .replace(/async function localKey\(\) \{[\s\S]*?return deviceKey;\s*\}/, () => `
    async function localKey() {
      return deviceKey ||= crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    }`)
  .replace('<head>', () => `<head><script>
    const sample = ['Aruna Devi','Sai Kumar','Padma Lakshmi','Anand Rao'].map((name,i) => ({
      name, id:String(i), gender:i%2?'Male':'Female', age:['35','39','64','68'][i],
      idType:'Aadhaar', idNumber:['200000000009','200000000013','200000000021','200000000032'][i]
    }));
    const ids = sample.map(p=>p.id);
    const data = {profiles:sample,selectedProfileIds:ids,selfId:'0',activeFamilyId:'demo',
      families:[{id:'demo',ids,gothram:'Example',contact:{mobile:'9000000000',email:'demo@example.com'}}]};
    function offline(){ parent.note('Offline practice only. Links, sharing and bookings are disabled.'); }
    window.chrome = window.chrome || {};
    chrome.storage = {local:{get:async()=>structuredClone(data),set:async p=>Object.assign(data,structuredClone(p)),
      remove:async key=>delete data[key]},onChanged:{addListener(){}}};
    chrome.tabs = {query:async()=>[{id:1}],sendMessage:async(id,msg)=>parent.bridge(msg),create:offline,update:offline};
    chrome.runtime = {getManifest:()=>({host_permissions:[]}),sendMessage:async()=>({success:false,error:'Offline demo'})};
    window.open = offline;
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>offline()}});
    document.addEventListener('click',e=>{if(e.target.closest('a')){e.preventDefault();e.stopImmediatePropagation();offline()}},true);
  </script>`);

const row = `<section>
  <label>Name<input name="name"></label><label>Age<input name="age"></label>
  <label>Gender<select name="gender"><option value="">Select</option><option>Female</option><option>Male</option></select></label>
  <label>ID proof<select name="idType"><option value="">Select</option><option>Aadhaar</option></select></label>
  <label>Aadhaar number<input name="idNumber"></label>
</section>`;
const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; frame-src 'self' about:; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>TicketAssist · Family practice</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f8f4ee;color:#351e32;font:15px/1.4 'Segoe UI',sans-serif}
main{max-width:1170px;margin:auto;padding:32px 20px}header,aside{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
h1{font: bold 32px Georgia;margin:6px auto 12px 0}small{font-weight:700;letter-spacing:2px;color:#88522d}
button{border:1px solid #d6c5bd;border-radius:10px;padding:12px 20px;color:inherit;background:white;cursor:pointer;font:600 15px 'Segoe UI'}
#run{background:#812450;color:white;border-color:#812450}button:hover{filter:brightness(.92)}
article{display:grid;grid-template-columns:396px 1fr;gap:24px;margin:16px 0}
iframe,form{border:none;background:white;border-radius:16px;box-shadow:0 6px 26px #51234510;width:100%}
iframe{height:590px}form{padding:24px}h2{margin:0;font-size:21px}
section,aside{padding:14px 0;border-bottom:1px solid #eee5df}
section{display:grid;grid-template-columns:1.4fr .55fr 1fr 1fr 1.4fr;gap:8px}
label{min-width:0;font-size:13px;color:#624758;font-weight:600}
input,select{width:100%;margin-top:6px;padding:8px 6px;background:#fcfaf9;border:1px solid #dacfd4;border-radius:7px;height:38px;font:14px 'Segoe UI';color:#302232}
.done{background:#f1faf6;border-color:#86bb9f}output{display:block;margin-top:16px;color:#145b4d;background:#ecf7f3;border-radius:10px;padding:14px}
footer{color:#695562} @media(max-width:1040px){article{grid-template-columns:1fr}iframe{max-width:396px;margin:auto}}
@media(max-width:630px){section{grid-template-columns:1fr 1fr}main,form{padding:12px}}
</style><main><small>TICKETASSIST &nbsp; / &nbsp; OFFLINE DEMO</small>
<header><h1>Practice a family booking</h1><button onclick="location.reload()">Reset</button><button id="run">Run autofill</button></header>
<article><iframe title="Practice extension" id="app" sandbox="allow-scripts allow-same-origin allow-modals"></iframe>
<form autocomplete="off"><h2>Sample pilgrim form</h2>${row.repeat(4)}
<aside><label>Shared mobile<input name="mobile"></label><label>Family Gothram<input name="gothram"></label></aside>
<output aria-live="polite">Click Run autofill to fill four rows. You can also change the selection in Pilgrims.</output></form></article>
<footer>Use fictional details only. Reset clears demo changes. Live links, requests and bookings are disabled.</footer></main>
${script('adapters/ttd.js')}${script('content/autofill.js')}
<script>
const app=document.getElementById('app');
function note(text){document.querySelector('output').textContent=text}
async function bridge(msg){
  if(msg.action==='checkPage')return {isSupported:true,count:4};
  if(msg.action!=='fillForm'||msg.pasteMode)return {success:false,error:'Use Instant fill in this demo.'};
  note('Filling the selected pilgrims…');
  const start=performance.now();
  document.querySelector('form').reset();
  const stats=await AutofillEngine.fill(msg.profiles,TTDAdapter);
  Object.assign(stats.timing,{fillReceivedAt:start,formDetectedAt:start,fieldsCompletedAt:performance.now()});
  const fields=[...document.querySelectorAll('input,select')];
  fields.forEach(el=>el.classList.toggle('done',!!el.value));
  note(fields.filter(el=>el.value).length+' of 22 fields filled. Review each row before booking.');
  return {success:true,stats};
}
document.getElementById('run').onclick=()=>{
  const btn=app.contentDocument.getElementById('fillFormBtn');
  if(!btn||btn.disabled)return note('Select a pilgrim in the Pilgrims tab and try again.');
  btn.click();
};
app.srcdoc=${JSON.stringify(popup).replaceAll('<','\\u003c')};
</script></html>`;
if (process.argv[2]) {
  fs.writeFileSync(process.argv[2], html);
} else {
  const assert = require('node:assert/strict');
  assert.ok(popup.includes('function localKey()'));
  assert.ok(!popup.includes('indexedDB.open('));
  assert.ok(!popup.includes('<script src='));
  assert.ok(popup.includes('id="fillFormBtn"'));
  console.log('PASS self-contained demo build');
}
