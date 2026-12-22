// The portal routes several services through the same URL with different state.
// Use its own service cards so TTD sets the correct flow and login context.
function serviceCard(index) {
  return Array.from(document.querySelectorAll('main [class*="_label"]'))
    .find(el => el.getClientRects().length && el.textContent.trim() === Services[index]?.[0] &&
      el.closest('[class*="_iconList"]'));
}

async function dashboardTools() {
  const target = /^#ticketassist-(\d+)$/.exec(location.hash)?.[1];
  const original = location.href;
  if (![dashboardUrl,directoryUrl].includes(location.origin + location.pathname)) return;
  for (let attempt = 0; attempt < 40 && location.href === original; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 350));
    if (location.href !== original) return;

    const entries = Array.from(document.querySelectorAll('main p'), p => readNotice(p.textContent.trim()))
      .filter(pair => pair && pair[1] > Date.now());
    if (entries.length) {
      const {notices = {}} = await chrome.storage.local.get('notices');
      const updated = { ...notices };
      for (const [id,time] of entries.sort((a,b)=>b[1]-a[1])) updated[id] = time;
      if (JSON.stringify(notices) !== JSON.stringify(updated)) await chrome.storage.local.set({notices:updated});
    }
    if (target && Services[target] && location.href === original) {
      const card = serviceCard(target);
      if (!card) continue;
      history.replaceState(history.state, '', location.pathname + location.search);
      card.click();
      return;
    }
    if (entries.length) return;
  }
}
let serviceLoad = 0;
if (location.hostname === 'ttdevasthanams.ap.gov.in') {
  dashboardTools();
  // Measure client-side route changes through the first rendered service view.
  let started = 0;
  window.navigation?.addEventListener('navigate', () => {
    started = performance.now();
    serviceLoad = 0;
  });
  window.navigation?.addEventListener('currententrychange', () => {
    const route = location.href;
    if (!started) return;
    const start = started;
    started = 0;
    if (location.origin + location.pathname === dashboardUrl) dashboardTools();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (location.href === route) serviceLoad = performance.now() - start;
    }));
  });
}
