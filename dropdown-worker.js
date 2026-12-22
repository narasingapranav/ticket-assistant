// Only perform two pointer clicks for a dropdown resolved by the extension's
// top-frame content script. No page evaluation, traffic or data collection.
const busyTabs = new Set();
const dropdownKeys = new Set(['gender','idType','state','country','language']);

async function selectOnTab(request, sender) {
  const tabId = sender.tab?.id;
  // The script sender can retain the dashboard URL across same-document routing.
  // Pin both clicks to the live form URL and the originating document.
  const portal = /^https:\/\/ttdevasthanams\.ap\.gov\.in\//;
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !sender.documentId ||
      !Number.isInteger(tabId) || !dropdownKeys.has(request.key) || busyTabs.has(tabId) ||
      !portal.test(sender.url) || !portal.test(request.url)) return false;
  const target = {tabId};
  const active = async () => {
    const tab = await chrome.tabs.get(tabId);
    return tab.active && tab.url === request.url && !tab.pendingUrl;
  };
  busyTabs.add(tabId);
  let attached = false;
  try {
    if (!await active()) return false;
    await chrome.debugger.attach(target,'1.3');
    attached = true;
    for (const step of ['field','option']) {
      const point = await chrome.tabs.sendMessage(tabId, {
        action:'resolveDropdown', token:request.token, key:request.key, step
      }, {documentId:sender.documentId});
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) || !await active()) return false;
      for (const type of ['mousePressed','mouseReleased']) {
        await chrome.debugger.sendCommand(target,'Input.dispatchMouseEvent',{
          type, x:point.x, y:point.y, button:'left', buttons:type === 'mousePressed' ? 1 : 0, clickCount:1
        });
      }
    }
    return true;
  } finally {
    if (attached) await chrome.debugger.detach(target).catch(()=>{});
    busyTabs.delete(tabId);
  }
}
chrome.runtime.onMessage.addListener((request,sender,respond) => {
  if (request.action !== 'selectDropdown') return;
  selectOnTab(request,sender).then(respond,()=>respond(false));
  return true;
});
