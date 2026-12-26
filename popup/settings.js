const byId = id => document.getElementById(id);

async function serviceSettings() {
  const data = await chrome.storage.local.get(['monthly','reminders','pendingVersion']);
  byId('reminders').checked = !!data.reminders;
  byId('pending').textContent = data.pendingVersion ? 'Update waiting for TTD tabs to close.' : '';
  const entries=releaseSchedule(data);
  showCountdown(entries);
  byId('services').replaceChildren();
  Services.forEach(([title],i) => {
    const link = document.createElement('a');
    link.textContent = serviceTitle(i);
    link.href = serviceUrl(i);
    link.target = '_blank';
    link.rel = 'noopener';
    const when = document.createElement('small');
    when.textContent=entries[i].label;
    link.append(when);
    byId('services').append(link);
  });
  byId('search').oninput();
}

function lockDisplay() {
  const {enabled,locked} = ProfileStorage;
  byId('security').textContent = 'Photo ID lock · ' + (locked ? 'Locked' : enabled ? 'Unlocked' : 'Device encryption');
  byId('lockAction').textContent = locked ? 'Unlock' : enabled ? 'Lock now' : 'Set password';
  byId('password').hidden = enabled && !locked;
  byId('confirmPassword').hidden = enabled;
  byId('disableLock').hidden = !enabled || locked;
}

function bindSettings(refreshProfiles) {
  Services.forEach(([title],i) => byId('serviceChoice').add(new Option(serviceTitle(i),i)));
  serviceSettings();
  const serviceIndex=()=>Number(byId('serviceChoice').value);
  async function displayRule(){
    const data=await chrome.storage.local.get(['monthly']);
    const rule=monthlyRule(data,serviceIndex());
    byId('monthDay').value=rule?.[0]||'';
    byId('monthTime').value=rule?.[1]||'';
  }
  async function changeRule(reset){
    const i=serviceIndex()===20?2:serviceIndex();
    const day=byId('monthDay'), clock=byId('monthTime');
    if(!reset&&(!day.reportValidity()||!clock.reportValidity()))return;
    const {monthly={}}=await chrome.storage.local.get(['monthly']);
    if(reset)delete monthly[i];
    else monthly[i]=[day.valueAsNumber,clock.value];
    await chrome.storage.local.set({monthly});
    await displayRule();
    await serviceSettings();
    byId('notice').textContent=reset?'Default schedule restored.':'Monthly schedule saved.';
  }
  byId('saveMonth').onclick=()=>changeRule(false);
  byId('resetMonth').onclick=()=>changeRule(true);
  byId('serviceChoice').onchange=displayRule;
  displayRule();
  bindBackup(refreshProfiles);
  const alerts = byId('queueAlerts');
  chrome.storage.local.get('queueAlerts').then(data=>{ alerts.checked = !!data.queueAlerts; });
  alerts.onchange = () => chrome.storage.local.set({queueAlerts:alerts.checked});
  byId('reminders').onchange = async e => {
    await chrome.storage.local.set({reminders:e.target.checked});
    byId('notice').textContent = e.target.checked ? 'Reminders on. Keep Chrome running.' : 'Reminders off.';
  };
  byId('testReminder').onclick = async () => {
    const ok = await chrome.runtime.sendMessage({action:'testReminder'}).catch(() => false);
    byId('notice').textContent = ok ? 'Sent. If hidden, check system notification settings.' : 'Check Chrome notification permissions.';
  };
  lockDisplay();
  async function changeLock(remove) {
    const message = byId('lockStatus');
    const password = byId('password').value;
    const store = ProfileStorage;
    byId('lockAction').disabled = byId('disableLock').disabled = true;
    try {
      if((remove||!store.enabled)&&(await chrome.storage.local.get('recovery')).recovery?.length&&
        !confirm('Changing the ID lock clears local recovery points. Download a backup first if you need one. Continue?'))return;
      if (remove) {
        if (!confirm('Remove the password requirement and keep device encryption?')) return;
        await store.disable();
      } else if (store.locked) await store.unlock(password);
      else if (store.enabled) store.lock();
      else {
        if (password !== byId('confirmPassword').value || password.length < 10) {
          message.textContent = 'Enter matching passwords of at least 10 characters.';
          return;
        }
        await store.enable(password);
      }
      byId('pidNumber').value = '';
      if (store.enabled) {
        const tabs = await chrome.tabs.query({url:chrome.runtime.getManifest().host_permissions});
        await Promise.allSettled(tabs.map(t => chrome.tabs.sendMessage(t.id,{action:'hideHelpers'})));
      }
      await refreshProfiles();
      lockDisplay();
      message.textContent = byId('security').textContent;
    } catch {
      message.textContent = 'Unable to change lock. Check password and local storage.';
    } finally {
      byId('password').value = byId('confirmPassword').value = '';
      byId('lockAction').disabled = byId('disableLock').disabled = false;
    }
  }
  byId('lockAction').onclick = () => changeLock(false);
  byId('disableLock').onclick = () => changeLock(true);
}
let countdownTimer;
function showCountdown(entries){
  clearInterval(countdownTimer);
  const times=entries.map(e=>e.time);
  function tick(){
    const time=Math.min(...times.filter(Boolean));
    byId('countdown').hidden=!Number.isFinite(time);
    if(!Number.isFinite(time))return;
    if(time<=Date.now()){clearInterval(countdownTimer);serviceSettings();return;}
    const index=times.indexOf(time);
    const seconds=Math.max(0,Math.ceil((time-Date.now())/1000));
    const clock=[Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60]
      .map(n=>String(n).padStart(2,'0')).join(':');
    byId('nextService').textContent=serviceTitle(index);
    byId('timeLeft').textContent=(seconds>=86400?Math.floor(seconds/86400)+'d ':'')+clock;
    byId('nextDate').textContent=entries[index].label;
  }
  countdownTimer=setInterval(tick,1000);
  tick();
}
function bindBackup(refresh){
  const toggle=byId('autoBackup'),list=byId('recoveryList'),message=byId('recoveryStatus');
  async function recoveryDisplay(){
    const {autoBackup=false,recovery=[]}=await chrome.storage.local.get(['autoBackup','recovery']);
    toggle.checked=autoBackup;
    byId('recoveryPanel').hidden=!autoBackup||!recovery.length;
    list.replaceChildren(...recovery.map((item,i)=>new Option(
      (i+1)+'. '+new Date(item.at).toLocaleString()+' · '+item.people+' pilgrims · '+item.groups+' families',item.id)));
    message.textContent=autoBackup&&!recovery.length?'Your next edit will create the first recovery point.':'';
  }
  byId('backups').ontoggle=()=>{if(byId('backups').open)recoveryDisplay();};
  recoveryDisplay();
  toggle.onchange=async()=>{
    const enabled=toggle.checked;
    if(!enabled&&list.options.length&&!confirm('Turn off automatic backups and discard local recovery points? Downloaded files are unaffected.')){
      toggle.checked=true;
      return;
    }
    try{
      await chrome.storage.local.set(enabled?{autoBackup:true}:{autoBackup:false,recovery:[]});
      await recoveryDisplay();
    }catch{toggle.checked=!enabled;message.textContent='Unable to update local backup settings.';}
  };
  byId('restoreSnapshot').onclick=async()=>{
    if(ProfileStorage.locked){message.textContent='Unlock IDs first.';return;}
    if(!list.value||!confirm('Replace saved pilgrims and families with the selected version? This also clears family Undo.'))return;
    byId('restoreSnapshot').disabled=true;
    try{
      await ProfileStorage.restoreSnapshot(list.value);
      await refresh();
      await recoveryDisplay();
      message.textContent='Restored pilgrims and families.';
    }catch{message.textContent='Could not restore this version. Check your ID lock and local storage.';}
    finally{byId('restoreSnapshot').disabled=false;}
  };
  const status=byId('backupStatus'), password=byId('backupPassword'), repeat=byId('backupRepeat');
  async function run(restore){
    const file=byId('backupFile').files[0];
    if(ProfileStorage.locked){status.textContent='Unlock IDs before using backups.';return;}
    if(password.value.length<10||(!restore&&password.value!==repeat.value)){
      status.textContent='Use at least ten characters. Repeat the password for export.';return;
    }
    if(restore&&(!file||file.size>25000000)){status.textContent='Choose a backup under 25 MB.';return;}
    if(restore&&!confirm('Add saved pilgrims and families from this file? Existing profiles will be kept.'))return;
    byId('importBackup').disabled=byId('exportBackup').disabled=true;
    try{
      if(restore){
        const count=await ProfileStorage.restore(await file.text(),password.value);
        await refresh();
        status.textContent='Imported '+count+' new pilgrims. Existing profiles were kept.';
      }else{
        const json=await ProfileStorage.backup(password.value);
        const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));
        const link=document.createElement('a');
        link.href=url;link.download='TicketAssist-'+new Date().toISOString().slice(0,10)+'.json';
        link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
        status.textContent='Encrypted backup prepared. Check Downloads.';
      }
    }catch(e){
      status.textContent=/^(Duplicate Aadhaar|Profile conflict)/.test(e.message)?e.message:'Check your backup password, file and local storage.';
    }finally{
      password.value=repeat.value='';
      byId('importBackup').disabled=byId('exportBackup').disabled=false;
    }
  }
  byId('importBackup').onclick=()=>run(true);
  byId('exportBackup').onclick=()=>run(false);
}
