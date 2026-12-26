const FieldHelp = (() => {
  let stop = () => {};
  function expected(el, key, value) {
    if (key === 'dob' && el.type !== 'date' && /dd[/-]mm[/-]yyyy/i.test(el.placeholder)) {
      return value.split('-').reverse().join(el.placeholder.includes('/') ? '/' : '-');
    }
    return String(value);
  }
  function correct(nodes, key, value) {
    const el = nodes[0];
    if (!el.isConnected || TTDAdapter.hasError(el)) return false;
    const same = text => AutofillEngine.normalize(key,text) === AutofillEngine.normalize(key,value);
    if (el.type === 'radio') return nodes.some(n => n.checked &&
      (same(n.value) || Array.from(n.labels || []).some(l => same(l.textContent))));
    if (el.tagName === 'SELECT') return same(el.selectedOptions[0]?.text) || same(el.value);
    if (el.readOnly || el.matches('[role=combobox],[aria-haspopup=listbox]')) {
      if (['gender','idType','country','state','language'].includes(key)) return same(el.value || el.textContent);
    }
    return el.value === expected(el,key,value);
  }

  function show(profiles, rows, pasteMode) {
    stop();
    const source = location.href;
    const controller = new AbortController();
    const {signal} = controller;
    const host = document.createElement('div');
    const shadow = host.attachShadow({mode:'closed'});
    shadow.innerHTML = `<style>
      button {font:600 12px "Segoe UI",sans-serif;padding:4px 8px;position:fixed;z-index:2147483647;
        color:white;background:#732e51;border:1px solid white;border-radius:6px;cursor:pointer;box-shadow:0 1px 5px #0003}
      .outline{position:fixed;z-index:2147483646;border:2px solid #b42318;border-radius:6px;pointer-events:none;box-sizing:border-box}
      .ok{background:#087548}.bad{background:#b42318}#close{bottom:12px;right:12px;background:#401c38}
    </style><button id="close">Hide TicketAssist · Esc</button>`;
    const items = [];
    let armed;
    let highlight;
    const removeHighlight = () => {
      if (highlight) {
        highlight.node.style.outline = highlight.outline;
        highlight = null;
      }
    };
    function guide(el, key, value) {
      removeHighlight();
      const norm = text => AutofillEngine.normalize(key,text);
      const choices = Array.from(document.querySelectorAll('li[class*="listItem" i],[role="option"]'))
        .filter(n => n.getClientRects().length && !n.closest('nav,a,button') && norm(n.textContent) === norm(value));
      if (choices.length !== 1 || !el.isConnected || signal.aborted) return;
      const node = choices[0];
      highlight = {node,outline:node.style.outline};
      node.style.outline = '3px solid #087548';
      node.scrollIntoView({block:'nearest'});
    }
    profiles.forEach((profile,i) => {
      const row = rows[i];
      if (!row || !profile.name || (row.name[0].value && row.name[0].value.trim().toLowerCase() !== profile.name.trim().toLowerCase())) return;
      for (const [key,nodes] of Object.entries(row)) {
        const el = nodes[0], value = profile[key];
        if (!value || el.matches(':disabled,[aria-disabled=true]')) continue;
        const pick = el.readOnly || el.matches('select,[type=radio],[role=combobox],[aria-haspopup=listbox]');
        const digitAge = key === 'age' && !pick && TTDAdapter.isSpecialEntry();
        const button = document.createElement('button');
        const title = 'Pilgrim ' + (i+1) + ' · ' + key;
        const outline=document.createElement('div');
        outline.className='outline';
        outline.hidden=true;
        shadow.append(outline);
        const item = {el, button,outline, nodes, key, value, pick, digitAge, title, failed:!pasteMode};
        const allowed = () => !signal.aborted && location.href === source && el.isConnected &&
          (!row.name[0].value || row.name[0].value.trim().toLowerCase() === profile.name.trim().toLowerCase()) &&
          (key !== 'idNumber' || !row.idType || (profile.idType && correct(row.idType,'idType',profile.idType)));
        if (pick) el.addEventListener('click', () => {
          setTimeout(() => guide(el,key,value),100);
        }, {signal});
        button.onclick = async event => {
          if (!event.isTrusted || !allowed() || correct(nodes,key,value)) return;
          armed = null;
          if (digitAge && el.value) return;
          if (pick || digitAge) {
            item.failed = !await AutofillEngine.write(nodes,key,String(value));
          } else {
            try {
              await navigator.clipboard.writeText(expected(el,key,value));
              if (!allowed()) return;
              el.focus();
              el.select?.();
              armed = item;
            } catch {
              item.failed = !await AutofillEngine.write(nodes,key,String(value));
            }
          }
          update();
        };
        el.addEventListener('paste', event => {
          if (!event.isTrusted || armed !== item || !allowed()) return;
          armed = null;
          if (event.clipboardData?.getData('text/plain') !== expected(el,key,value)) return;
          setTimeout(async () => {
            if (!allowed() || correct(nodes,key,value)) return;
            item.failed = !await AutofillEngine.write(nodes,key,String(value));
            update();
          }, 160);
        }, {signal});
        item.allowed = allowed;
        items.push(item);
        shadow.append(button);
      }
    });
    if (!items.length) { controller.abort(); return 0; }
    document.documentElement.append(host);
    function update() {
      if (signal.aborted) return;
      if (location.href !== source || !items.some(item => item.el.isConnected)) return stop();
      for (const item of items) {
        const {button,el,nodes,key,value,pick,digitAge,title} = item;
        const rect = el.getBoundingClientRect();
        button.hidden = !rect.width || rect.bottom < 0 || rect.top > innerHeight;
        item.outline.hidden=true;
        if (button.hidden||!el.isConnected)continue;
        const ok = correct(nodes,key,value);
        const reviewAge = digitAge && !ok && !!el.value;
        const blocked = reviewAge || !item.allowed();
        button.disabled = blocked || ok;
        button.style.pointerEvents = pick && (item.failed || ok) && el.readOnly ? 'none' : 'auto';
        const rejected = !ok && !!el.value && TTDAdapter.hasError(el);
        if(!ok&&(!pasteMode||rejected)){
          item.outline.hidden=false;
          Object.assign(item.outline.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});
        }
        button.className = ok ? 'ok' : blocked || item.failed || rejected ? 'bad' : '';
        const caption = ok ? '✓' : blocked || rejected ? 'Check' : digitAge ? 'Fill age' : armed === item ? 'Ctrl/⌘+V' : pick ? (item.failed ? 'Choose ' + String(value).slice(0,24) : 'Select') : 'Paste';
        if (button.textContent !== caption) button.textContent = caption;
        const description = title + (reviewAge ? ' · Review existing age' : rejected ? ' · Check TTD validation message' : blocked ? ' · Check name and ID type first' : ok ? ' · Matched' :
          digitAge ? ' · Enter saved age one digit at a time' : pick ? (item.failed ? ' · Choose the matching option in the TTD menu' : ' · Select saved option') : ' · Click to copy, then press Ctrl+V or Cmd+V');
        if (button.title !== description) button.title = description;
        button.style.top = Math.max(0,rect.top + (rect.height-25)/2) + 'px';
        button.style.left = Math.max(0, Math.min(innerWidth-button.offsetWidth-4,rect.right-button.offsetWidth-5)) + 'px';
      }
    }
    const timer = setInterval(update,350);
    const expiry = setTimeout(() => stop(), 10*60*1000);
    stop = () => {
      clearInterval(timer);
      clearTimeout(expiry);
      controller.abort();
      removeHighlight();
      host.remove();
      stop = () => {};
    };
    shadow.querySelector('#close').onclick = () => stop();
    window.addEventListener('keydown', e => { if (e.key === 'Escape') stop(); }, {signal});
    window.addEventListener('scroll', update, {capture:true,signal});
    window.addEventListener('pagehide', () => stop(), {signal});
    update();
    return items.filter(item => !correct(item.nodes,item.key,item.value)).length;
  }
  return {show, correct, clear: () => stop()};
})();
