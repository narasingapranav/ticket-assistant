// Check encrypted envelopes only. No names, ID numbers or keys in notifications.
async function syncReplyAlarm(){
  const {familyInvites=[],replyAlerts}=await chrome.storage.local.get(['familyInvites','replyAlerts']);
  if(replyAlerts!==false&&familyInvites.some(i=>i.expires>Date.now())){
    if(!await chrome.alarms.get('family-replies'))await chrome.alarms.create('family-replies',{periodInMinutes:1});
  }else await chrome.alarms.clear('family-replies');
}
async function pollReplies(){
  const {familyInvites=[],replyReady=[],replyAlerts}=await chrome.storage.local.get(['familyInvites','replyReady','replyAlerts']);
  if(replyAlerts===false)return syncReplyAlarm();
  const active=familyInvites.filter(i=>i.expires>Date.now());
  const found=await Promise.all(active.map(async ({token,reader})=>{
    if(replyReady.includes(token))return token;
    try{
      const response=await fetch('https://ticketassist-family.felinescout512.chatgpt.site/read',{
        method:'POST',body:JSON.stringify({token,reader}),credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)});
      if(response.ok&&(await response.text()).length>350)return token;
    }catch{} // Retry at the next alarm.
  }));
  const latest=await chrome.storage.local.get(['familyInvites','replyAlerts']);
  if(latest.replyAlerts===false)return;
  const ready=found.filter(t=>t&&latest.familyInvites?.some(i=>i.token===t));
  const count=ready.filter(t=>!replyReady.includes(t)).length;
  if(count)await notify('TicketAssist · Family details',count===1?'A family reply is ready for review.':count+' new replies are ready for review.');
  await chrome.storage.local.set({replyReady:ready});
  await syncReplyAlarm();
}
chrome.runtime.onStartup.addListener(syncReplyAlarm);
chrome.runtime.onInstalled.addListener(syncReplyAlarm);
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local'&&(changes.familyInvites||changes.replyAlerts))syncReplyAlarm();
});
chrome.alarms.onAlarm.addListener(alarm=>{
  if(alarm.name==='family-replies')return pollReplies();
});
