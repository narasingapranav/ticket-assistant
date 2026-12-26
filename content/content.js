let cardWatch;
function watchCard(index){
  if(cardWatch?.index===index)return;
  cardWatch?.stop();
  const stop=()=>{observer.disconnect();clearTimeout(timeout);cardWatch=null;};
  const observer=new MutationObserver(()=>{
    if(location.origin+location.pathname!==serviceUrl(index).split('#')[0])return stop();
    if(!serviceCard(index))return;
    stop();
    chrome.runtime.sendMessage({action:'bookingCardVisible',index}).catch(()=>{});
  });
  const timeout=setTimeout(stop,8000);
  cardWatch={index,stop};
  observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','class','style','disabled']});
}
function bookingState(index){
  const text=document.body?.innerText||'';
  const queue=BookingTimer.read(text);
  const rows=queue.queued?[]:TTDAdapter.scan();
  const details=/\b(?:pilgrim|devotee|person)s?\s+details\b/i.test(text)||/\/pilgrim-details\/?$/i.test(location.pathname);
  const heading=Array.from(document.querySelectorAll('main h1,main h2,main h3,main [role=heading]'))
    .filter(n=>n.getClientRects().length).map(n=>n.innerText).join('\n');
  return {matches:BookingMode.matchesService(index,location.pathname,heading),login:BookingMode.login(text),queued:queue.queued,seconds:queue.seconds,
    cardReady:location.origin+location.pathname===serviceUrl(index).split('#')[0]&&!!serviceCard(index),
    visible:document.visibilityState==='visible',details,count:rows.length,
    blank:rows.length>0&&rows.every(row=>row.name?.[0]&&
      !row.name[0].disabled&&!row.name[0].readOnly&&
      ['name','idNumber','age','dob'].every(field=>!(row[field]||[]).some(el=>el.value?.trim()))),
    ready:!!queue.ready||!!rows.length,path:location.pathname};
}
let filling = false;
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if(request.action==='bookingState'||request.action==='bookingOpen'||request.bookingPath){
    if(location.origin!=='https://ttdevasthanams.ap.gov.in'||window.top!==window)return;
    if(request.action==='bookingState'){
      const state=bookingState(request.index);
      if(request.watchCard&&!state.queued&&!state.cardReady&&location.origin+state.path===serviceUrl(request.index).split('#')[0])watchCard(request.index);
      else cardWatch?.stop();
      sendResponse(state);
      return;
    }
    if(request.action==='bookingOpen'){
      const index=request.index;
      const card=Number.isInteger(index)&&Services[index]&&
        location.origin+location.pathname===serviceUrl(index).split('#')[0]&&serviceCard(index);
      if(card)card.click();
      sendResponse({opened:!!card});return;
    }
    const state=bookingState(request.index);
    if(!state.matches||request.bookingPath!==location.pathname||!BookingMode.safeForm(state,request.profiles.length)){
      sendResponse({success:false,error:'The form changed. Review it manually.'});return;
    }
  }
  if (request.action === 'hideHelpers') { FieldHelp.clear(); sendResponse(true); return; }
  if (!['checkPage', 'fillForm'].includes(request.action)) return;
  const supported = location.protocol === 'https:' &&
    /(^|\.)(tirupatibalaji|ttdevasthanams)\.ap\.gov\.in$/i.test(location.hostname);
  const rows = supported ? TTDAdapter.scan() : [];
  const detected = performance.now();
  if (request.action === 'checkPage') {
    const nav = performance.getEntriesByType('navigation')[0];
    sendResponse({ ...queueStatus(), serviceLoad, load: nav?.loadEventEnd || nav?.domContentLoadedEventEnd, isSupported: !!rows.length, adapterName: 'TTD', count: rows.length });
    return;
  }
  if (!rows.length || filling) {
    sendResponse({ success: false, error: filling ? 'Fill already running' : 'Open pilgrim details or use Copy.' });
    return;
  }
  FieldHelp.clear();
  if (request.pasteMode) {
    const remaining = FieldHelp.show(request.profiles, rows, true);
    sendResponse({ pasteMode: true, remaining });
    return;
  }
  const source=location.href;
  filling = true;
  AutofillEngine.fill(request.profiles, TTDAdapter).then(async stats => {
    if(source!==location.href)throw Error('Page changed');
    const current = TTDAdapter.scan();
    stats.remaining = FieldHelp.show(request.profiles, current, false);
    // A later control can reset a previous row or cause a validation warning.
    for (const {index,key} of stats.accepted) {
      const nodes = current[index]?.[key];
      if (nodes && FieldHelp.correct(nodes,key,request.profiles[index][key]||(key==='idType'?'Aadhaar':''))) continue;
      stats.filled--;
      stats.missingFields.push('P' + (index+1) + ' ' + key + ' changed or rejected by TTD');
    }
    delete stats.accepted;
    stats.missingCount = stats.missingFields.length;
    stats.timing.formDetectedAt = detected;
    stats.timing.fillReceivedAt = detected;
    stats.timing.fieldsCompletedAt = performance.now();
    sendResponse({ success: true, stats });
  }).catch(() => sendResponse({ success: false, error: 'Check the form. Some fields may need manual entry.' }))
    .finally(() => { filling = false; });
  return true;
});
