// A tab-scoped badge reflects TTD's clock, never an estimated queue position.
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.action !== 'bookingTimer' || sender.id !== chrome.runtime.id ||
      sender.frameId !== 0 || !Number.isInteger(sender.tab?.id) ||
      !/^https:\/\/(?:[\w-]+\.)*(?:ttdevasthanams|tirupatibalaji)\.ap\.gov\.in\//i.test(sender.url)) return;
  const {queued, seconds, alert} = message;
  const tabId = sender.tab.id;
  const clock = Number.isInteger(seconds) && seconds >= 0 && seconds < 60000;
  const text = !queued ? '' : !clock ? 'Q' : seconds < 60 ? seconds+'s' : Math.ceil(seconds/60)+'m';
  chrome.action.setBadgeText({tabId,text}).catch(()=>{});
  const ready = !queued && alert === 'ready';
  if (!ready && !(queued && clock && seconds > 0 && [5,10,30].includes(alert) && seconds <= alert)) return;
  chrome.storage.local.get('queueAlerts').then(({queueAlerts}) => {
    if (!queueAlerts) return;
    return notify('TicketAssist · TTD',ready ? 'Booking page available. Check the TTD tab.' :
      'Queue timer shows '+seconds+' seconds. Keep the TTD tab open.');
  }).catch(()=>{});
});
