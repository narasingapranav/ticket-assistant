importScripts('services.js','dropdown-worker.js','timer-worker.js','reply-worker.js');

async function notify(title, message) {
  await chrome.notifications.create({ type:'basic', iconUrl:'icons/icon128.png', title, message });
}

async function schedule() {
  const data = await chrome.storage.local.get(['manual','notices','monthly','reminders']);
  const wanted = new Map();
  const times=openings(data);
  if (data.reminders) times.forEach((time, i) => {
    if (!time || (i === 20 && time === times[2])) return;
    for (const minutes of [30,15,5]) {
      const when = time - minutes * 60000;
      if (when > Date.now()) wanted.set(['ttd', i, time, minutes].join(':'), when);
    }
  });
  const next=Math.min(...times.filter(Boolean));
  if(data.reminders&&Number.isFinite(next))wanted.set('ttd:refresh:'+next,next+1000);
  for (const alarm of await chrome.alarms.getAll()) {
    if (!alarm.name.startsWith('ttd:')) continue;
    if (!wanted.delete(alarm.name)) await chrome.alarms.clear(alarm.name);
  }
  for (const [id, when] of wanted) await chrome.alarms.create(id, { when });
}
let pending = Promise.resolve();
function refresh() { return pending = pending.then(schedule).catch(console.error); }
chrome.runtime.onStartup.addListener(refresh);
chrome.runtime.onInstalled.addListener(refresh);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && ['manual','notices','monthly','reminders'].some(key => changes[key])) refresh();
});
chrome.alarms.onAlarm.addListener(async alarm => {
  if (!alarm.name.startsWith('ttd:')) return;
  if(alarm.name.startsWith('ttd:refresh:'))return refresh();
  const [,i,time] = alarm.name.split(':');
  const data = await chrome.storage.local.get(['manual','notices','monthly','reminders']);
  const entry=releaseSchedule(data)[i];
  if (data.reminders && entry?.time === +time && Date.now() - alarm.scheduledTime < 120000)
    await notify(serviceTitle(i), entry.label+' · ' + ist(+time) + '. Confirm on TTD.');
});
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.action !== 'testReminder') return;
  notify('TicketAssist test', 'Your TTD reminders are ready to display.').then(() => respond(true), () => respond(false));
  return true;
});

// Chrome supplies signed updates for store installs. Never force a reload during a visit.
async function applyWhenIdle() {
  if (!(await chrome.storage.local.get('pendingVersion')).pendingVersion) return;
  const tabs = await chrome.tabs.query({url: chrome.runtime.getManifest().host_permissions});
  if (!tabs.length) chrome.runtime.reload();
}
chrome.runtime.onUpdateAvailable.addListener(async ({version}) => {
  await chrome.storage.local.set({ pendingVersion: version });
  await applyWhenIdle();
});
chrome.runtime.onInstalled.addListener(() => chrome.storage.local.remove('pendingVersion'));
chrome.tabs.onRemoved.addListener(applyWhenIdle);
chrome.tabs.onUpdated.addListener((id, change) => { if (change.url) applyWhenIdle(); });
