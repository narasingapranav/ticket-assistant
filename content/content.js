let filling = false;
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'hideHelpers') { FieldHelp.clear(); sendResponse(true); return; }
  if (!['checkPage', 'fillForm'].includes(request.action)) return;
  const supported = location.protocol === 'https:' &&
    /(^|\.)(tirupatibalaji|ttdevasthanams)\.ap\.gov\.in$/i.test(location.hostname);
  const rows = supported ? TTDAdapter.scan() : [];
  const detected = performance.now();
  if (request.action === 'checkPage') {
    const nav = performance.getEntriesByType('navigation')[0];
    const queued = !rows.length && /placed in a virtual queue/i.test(document.body.innerText);
    sendResponse({ queued, serviceLoad, load: nav?.loadEventEnd || nav?.domContentLoadedEventEnd, isSupported: !!rows.length, adapterName: 'TTD', count: rows.length });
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
  filling = true;
  AutofillEngine.fill(request.profiles, TTDAdapter).then(async stats => {
    await new Promise(resolve => setTimeout(resolve, 160));
    const current = TTDAdapter.scan();
    stats.remaining = FieldHelp.show(request.profiles, current, false);
    // A later control can reset a previous row or cause a validation warning.
    for (const {index,key} of stats.accepted) {
      const nodes = current[index]?.[key];
      if (nodes && FieldHelp.correct(nodes,key,request.profiles[index][key])) continue;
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
