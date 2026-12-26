const el=id=>document.getElementById(id);
const statusLine=message=>el('status').textContent=message;
const portal='https://ttdevasthanams.ap.gov.in';
let session, selection=[], groups=[], release, audio, previous, loading=false;
const index=()=>Number(el('service').value);
const alertUser=message=>{
  chrome.notifications.create({type:'basic',iconUrl:'icons/icon128.png',title:'TicketAssist · Booking Mode',message}).catch(()=>{});
  if(audio&&el('sounds').checked){
    const wave=audio.createOscillator(), volume=audio.createGain();
    wave.frequency.value=820;
    volume.gain.setValueAtTime(.12,audio.currentTime);
    volume.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.38);
    wave.connect(volume).connect(audio.destination);
    wave.start();wave.stop(audio.currentTime+.4);
  }
};
function paintClock(){
  const queue=session?.queued;
  const remaining=release?.time?Math.max(0,Math.ceil((release.time-Date.now())/1000)):null;
  el('heading').textContent=queue?'TTD waiting timer':remaining===0?'Scheduled opening reached':'Next scheduled opening';
  el('clock').textContent=queue?BookingMode.clock(session.seconds):remaining===null?'No schedule':BookingMode.clock(remaining);
  el('release').textContent=queue?'Keep your TTD tab open':release?.label||'';
  if(session){
    const seconds=queue?session.seconds:remaining;
    const key=queue?'queue':'release';
    if(seconds!=null){
      const threshold=BookingMode.threshold(session[key],seconds);
      if(threshold)alertUser((queue?'Queue':'Scheduled opening')+' · '+seconds+' seconds remaining');
      session[key]=seconds;
    }
    if(!queue&&!session.opened&&remaining===0&&previous>0)
      alertUser(session.curtain?'Scheduled opening reached. Check the TTD holding page.':'Scheduled opening reached. Check TTD.');
  }
  previous=remaining;
}
async function prepare(keepOpening=false){
  if(session||loading)return;
  loading=true;
  el('start').disabled=true;
  try{
    const data=await ProfileStorage.loadSelection(['monthly']);
    const profiles=await ProfileStorage.getProfiles();
    const find=id=>profiles.find(p=>p.id===id);
    groups=(data.families||[]).filter(g=>g.ids.length&&g.ids.every(find));
    const old=el('family').value;
    el('family').replaceChildren(new Option('Current pilgrim selection',''));
    for(const g of groups)el('family').add(new Option(find(g.ids[0]).name+' ('+g.ids.length+')',g.id));
    el('family').value=groups.some(g=>g.id===old)?old:'';
    const group=groups.find(g=>g.id===el('family').value);
    const ids=group?.ids||data.selectedProfileIds||profiles.slice(0,1).map(p=>p.id);
    const family=group||groups.find(g=>data.activeFamilyId===undefined
      ?g.ids[0]===data.selfId&&JSON.stringify(g.ids)===JSON.stringify(ids)
      :g.id===data.activeFamilyId&&ids.every(id=>g.ids.includes(id)));
    const contact=find(group?ids[0]:data.selfId)||find(ids[0]);
    const now=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'});
    selection=ids.map(find).filter(Boolean).map(profile=>{
      const p={...profile};
      if(family?.gothram)p.gothram=family.gothram;
      if(p.dob)p.age=String(+now.slice(0,4)-Number(p.dob.slice(0,4))-(now.slice(5)<p.dob.slice(5)));
      if(!p.idType||/^a+dh?a+r(?:\s*card)?$/i.test(p.idType)){
        p.idType='Aadhaar';p.idNumber=String(p.idNumber||'').replace(/[\s-]/g,'');
      }
      if(family||profile.id===ids[0])for(const field of ['mobile','email','address','address2','city','state','country','pincode'])p[field]=contact?.[field]||p[field]||'';
      p.mobile=String(p.mobile||'').replace(/[()\s-]/g,'').replace(/^(?:\+?91|0)(?=\d{10}$)/,'');
      return p;
    });
    el('members').textContent=selection.map(p=>p.name).join(' · ');
    const missing=BookingMode.issues(selection,ProfileStorage.locked);
    el('advice').textContent=BookingMode.advice(selection);
    el('lock').hidden=!ProfileStorage.locked;
    el('check').textContent=missing.length?missing.join('\n'):selection.length+' ready · Basic fields complete';
    el('check').className=missing.length?'':'good';
    el('auto').disabled=!!missing.length||ProfileStorage.locked;
    if(el('auto').disabled)el('auto').checked=false;
    if(keepOpening!==true||!release?.time||Date.now()-release.time>3600000)release=releaseSchedule(data)[index()];
    paintClock();
    el('start').disabled=false;
  }catch{release=null;selection=[];el('auto').checked=false;statusLine('Could not load profiles. Reopen TicketAssist and check storage.');}
  finally{loading=false;}
}
function stop(message){
  session=null;
  ProfileStorage.lock();
  selection=[];
  el('auto').checked=false;
  el('setup').disabled=false;
  el('start').hidden=false;
  el('stop').hidden=true;
  el('open').disabled=el('focus').disabled=true;
  el('live').textContent='Stopped';
  el('login').textContent='Monitoring off';
  statusLine(message);
  prepare();
}
async function focusTab(s){
  const tab=await chrome.tabs.update(s.tab,{active:true});
  await chrome.windows.update(tab.windowId,{focused:true});
}
async function sample(s){
  if(s.busy||s.done||s.opening)return;
  if(Date.now()-s.started>=3600000)return stop('Session ended. Check your TTD window.');
  s.busy=true;
  try{
    const tab=await chrome.tabs.get(s.tab);
    if(session!==s)return;
    if(tab.url&&tab.url!=='about:blank'&&!tab.url.startsWith(portal+'/'))return stop('Left TTD. Monitoring stopped.');
    const state=await chrome.tabs.sendMessage(s.tab,{action:'bookingState',index:index(),watchCard:!!s.curtain});
    if(session!==s||s.opening||!state)return;
    el('login').textContent=state.login;
    const wasQueued=s.queued;
    s.queued=state.queued;s.seconds=state.seconds;
    paintClock();
    if(s.queued){
      if(s.curtain)alertUser('TTD has placed you in the queue. Keep the tab open.');
      s.curtain=false;
      s.candidate=null;
      s.waited=true;
      el('open').disabled=true;
      statusLine('In the TTD queue. Keep the page open.');
      return;
    }
    if(wasQueued)s.queue=null;
    if(/^\/curtain\/?$/i.test(state.path)){
      s.curtain=true;
      s.candidate=null;
      el('open').disabled=true;
      statusLine('TTD holding page. Queue entry unconfirmed. Follow TTD instructions. Watching for the service to return.');
      return;
    }
    if(s.curtain&&state.path===s.path){
      if(!state.cardReady){
        el('open').disabled=true;
        statusLine('Waiting for the TTD service card to appear.');
        return;
      }
      alertUser('TTD is showing the service again. Check availability and click Open service when ready.');
      s.curtain=false;
      s.opened=false;
    }
    if(s.curtain&&state.path!==s.path&&state.matches){
      s.curtain=false;
      alertUser('TTD opened the selected service. Check your TTD window.');
    }
    if(s.waited&&state.ready){
      s.waited=false;
      alertUser('The queue has ended. Check the TTD window.');
    }
    if(!s.opened&&state.path!==s.path&&state.matches){s.opened=true;s.auto=false;}
    if(!s.opened){
      el('open').disabled=state.path!==s.path;
      statusLine(state.login==='Sign in required'?'Complete sign-in on TTD.':'Open your service when ready. Check sign-in on TTD.');
      return;
    }
    if(state.path===s.path){
      if(s.route)s.auto=false;
      el('open').disabled=false;
      statusLine(state.login==='Sign in required'?'Sign in on TTD. Open the service again if needed.':
        s.route?'Back on dashboard. Restart to enable automatic fill.':'Ready to open your service.');
      return;
    }
    el('open').disabled=true;
    const route=state.path.split('/')[1];
    if(!s.route&&state.matches&&route&&route!=='home')s.route=route;
    if(s.route&&s.route!==route)s.auto=false;
    if(!state.matches){
      s.candidate=null;
      statusLine('Check the selected service on TTD. Auto-fill waits for a recognized page.');
      return;
    }
    if(state.login==='Sign in required'){statusLine('Complete sign-in in the TTD window.');return;}
    if(!state.count){s.candidate=null;statusLine('Watching for pilgrim details. Select your slot on TTD.');return;}
    if(!s.notified){alertUser('Pilgrim details are available. Check the TTD window.');s.notified=true;}
    if(!s.auto||!s.route){statusLine(state.count+' rows detected. Use Instant fill after checking the form.');return;}
    if(!BookingMode.safeForm(state,selection.length)){
      s.candidate=null;
      statusLine(!state.visible?'Show the TTD tab to continue.':state.count!==selection.length?
        'Waiting for '+selection.length+' rows. Found '+state.count+'.':'Waiting for a blank pilgrim form. Existing entries are preserved.');
      return;
    }
    if(s.candidate!==state.path){s.candidate=state.path;return;}
    s.auto=false;s.done=true;
    statusLine('Filling once…');
    const result=await chrome.tabs.sendMessage(s.tab,{action:'fillForm',bookingPath:state.path,index:index(),profiles:selection});
    if(session!==s)return;
    const message=result?.success?
      result.stats.filled+' fields filled. '+(result.stats.missingCount?'Review highlighted fields on TTD. '+result.stats.missingFields.join(', '):'Review before submitting.'):
      result?.error||'Check the form manually.';
    stop(message);
  }catch{
    if(session===s){
      if(s.done)stop('Check the TTD form. Automatic fill will not retry.');
      else statusLine('Waiting for the TTD page to load…');
    }
  }finally{s.busy=false;}
}
el('service').replaceChildren(...Services.map((_,i)=>new Option(serviceTitle(i),i)));
el('service').value='5';
el('service').onchange=el('family').onchange=prepare;
el('unlock').onclick=async()=>{
  try{await ProfileStorage.unlock(el('password').value);await prepare();statusLine('Unlocked. Start your session when ready.');}
  catch{statusLine('Could not unlock. Check your password.');}
  finally{el('password').value='';}
};
el('start').onclick=async()=>{
  if(session||loading)return;
  el('start').disabled=true;
  try{
    if(el('sounds').checked){
      audio??=new AudioContext();
      await audio.resume();
    }
    await prepare(true);
    if(!release)throw Error('No service selected');
    el('start').disabled=true;
    el('setup').disabled=true;
    const url=serviceUrl(index()).split('#')[0];
    const win=await chrome.windows.create({url,focused:false,type:'normal'});
    session={tab:win.tabs[0].id,path:new URL(url).pathname,started:Date.now(),auto:el('auto').checked};
    el('start').hidden=true;el('stop').hidden=false;
    el('focus').disabled=false;el('live').textContent='Monitoring';
    statusLine('Opening the TTD dashboard…');
    sample(session);
  }catch{stop('Unable to start. Check Chrome windows or turn off sound and retry.');}
};
el('stop').onclick=()=>stop('Stopped. The TTD window stays open.');
el('focus').onclick=()=>focusTab(session).catch(()=>stop('TTD tab closed.'));
el('open').onclick=async()=>{
  const s=session;
  if(!s)return;
  el('open').disabled=true;
  s.opening=true;
  try{
    await focusTab(s);
    if(session!==s)return;
    const result=await chrome.tabs.sendMessage(s.tab,{action:'bookingOpen',index:index()});
    if(session!==s)return;
    if(!result?.opened)throw Error();
    s.opened=true;s.route=null;s.candidate=null;s.notified=false;
    statusLine('Service opened. Follow the prompts in TTD.');
  }catch{if(session===s){el('open').disabled=false;statusLine('Service card unavailable. Check the TTD window.');}}
  finally{s.opening=false;}
};
// Recheck the monitored tab immediately on navigation or a newly rendered card.
chrome.tabs.onUpdated.addListener((id,change)=>{
  if(session?.tab===id&&(change.url||change.status==='complete'))sample(session);
});
chrome.runtime.onMessage.addListener((msg,sender)=>{
  if(session?.curtain&&msg.action==='bookingCardVisible'&&msg.index===index()&&
     sender.id===chrome.runtime.id&&sender.tab?.id===session.tab&&sender.frameId===0)sample(session);
});
chrome.tabs.onRemoved.addListener(id=>{if(session?.tab===id)stop('TTD tab closed.');});
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area!=='local')return;
  if(session&&(changes.vault||changes.profiles||changes.families))stop('Saved details changed. Restart to use them.');
  else if(!session&&['monthly','families','profiles','vault','selfId','selectedProfileIds','activeFamilyId'].some(k=>changes[k]))prepare();
});
setInterval(()=>{paintClock();if(session)sample(session);},1000);
prepare();
