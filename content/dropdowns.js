const TTDMenu = (() => {
  const pause = ms => new Promise(resolve => setTimeout(resolve,ms));
  const selector = 'li[class*="listItem" i],[role="option"],mat-option,[role="listbox"] li,[class*="__option"]';
  const visible = () => Array.from(document.querySelectorAll(selector)).filter(node =>
    node.getClientRects().length && !node.closest('nav,a,button,[aria-disabled=true],[hidden]'));
  let pending;

  async function resolve(request) {
    const job = pending;
    if (!job || job.token !== request.token || job.key !== request.key || job.step !== request.step) return null;
    const valid = () => job === pending && job.url === location.href && job.el.isConnected &&
      document.visibilityState === 'visible' && Date.now() < job.expires;
    if (!valid()) return null;
    let node = job.el;
    if (job.step === 'field') {
      if (!TTDAdapter.scan().some(row=>row?.[job.key]?.includes(node))) return null;
      job.step = 'option';
      await pause(120);
    } else {
      job.step = 'done';
      node = null;
      for (let i=0; i<30 && valid(); i++) {
        await pause(40);
        const matches = visible().filter(item=> !job.previous.has(item) && job.match(item.textContent));
        if (matches.length > 1) return null;
        if (matches.length === 1) { node=matches[0]; break; }
      }
    }
    if (!node || !valid()) return null;
    node.scrollIntoView({block:request.step === 'field' ? 'center' : 'nearest',behavior:'instant'});
    await pause(100);
    if (!valid() || !node.isConnected || node.closest('button,a,nav,[aria-disabled=true]')) return null;
    if (request.step === 'option' && !job.match(node.textContent)) return null;
    const rect=node.getBoundingClientRect();
    // A floating label or arrow can cover the centre of an empty field.
    for (const fraction of [0.5, 0.75, 0.25, 0.1, 0.85]) {
      const x=rect.left+rect.width*fraction, y=rect.top+rect.height/2;
      const hit=document.elementFromPoint(x,y);
      if (hit && node.contains(hit) && !hit.closest('a,button,[type=submit]')) return {x,y};
    }
    return null;
  }
  chrome.runtime.onMessage.addListener((request,sender,respond)=>{
    if(request.action!=='resolveDropdown' || sender.id!==chrome.runtime.id) return;
    resolve(request).then(respond,()=>respond(null));
    return true;
  });

  async function select(el,key,match) {
    if (pending || !el.matches('input[readonly]') || location.hostname!=='ttdevasthanams.ap.gov.in') return false;
    const job={token:crypto.randomUUID(),el,key,match,previous:new Set(visible()),url:location.href,
      step:'field',expires:Date.now()+4500};
    pending=job;
    try {
      const clicked = await chrome.runtime.sendMessage({action:'selectDropdown',token:job.token,key,url:job.url});
      if (clicked) {
        await pause(125);
        for (let i=0; i<8 && el.isConnected && !match(el.value); i++) await pause(50);
      }
      return !!clicked && el.isConnected && match(el.value);
    } catch { return false; }
    finally { pending=null; }
  }
  return {select};
})();
