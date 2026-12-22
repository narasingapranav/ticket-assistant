const byId = id => document.getElementById(id);

async function serviceSettings() {
  const data = await chrome.storage.local.get(['manual','notices','reminders','pendingVersion']);
  byId('reminders').checked = !!data.reminders;
  byId('pending').textContent = data.pendingVersion ? 'Update waiting for TTD tabs to close.' : '';
  const times = openings(data);
  byId('services').replaceChildren();
  Services.forEach(([title],i) => {
    const link = document.createElement('a');
    link.textContent = title;
    link.href = serviceUrl(i);
    link.target = '_blank';
    link.rel = 'noopener';
    const when = document.createElement('small');
    when.textContent = times[i] ? ist(times[i]) + (data.manual?.[i] ? ' · manual' : ' · tentative') : 'Check TTD for availability';
    link.append(when);
    byId('services').append(link);
  });
  byId('search').oninput();
}

function lockDisplay() {
  const {enabled,locked} = ProfileStorage;
  byId('security').textContent = 'Photo ID lock · ' + (locked ? 'Locked' : enabled ? 'Unlocked' : 'Off');
  byId('lockAction').textContent = locked ? 'Unlock' : enabled ? 'Lock now' : 'Enable encryption';
  byId('password').hidden = enabled && !locked;
  byId('confirmPassword').hidden = enabled;
  byId('disableLock').hidden = !enabled || locked;
}

function bindSettings(refreshProfiles) {
  Services.forEach(([title],i) => byId('serviceChoice').add(new Option(title,i)));
  serviceSettings();
  const alerts = byId('queueAlerts');
  chrome.storage.local.get('queueAlerts').then(data=>{ alerts.checked = !!data.queueAlerts; });
  alerts.onchange = () => chrome.storage.local.set({queueAlerts:alerts.checked});
  chrome.storage.onChanged?.addListener(changes => { if (changes.notices) serviceSettings(); });
  byId('reminders').onchange = async e => {
    await chrome.storage.local.set({reminders:e.target.checked});
    byId('notice').textContent = e.target.checked ? 'Reminders on. Keep Chrome running.' : 'Reminders off.';
  };
  byId('testReminder').onclick = async () => {
    const ok = await chrome.runtime.sendMessage({action:'testReminder'}).catch(() => false);
    byId('notice').textContent = ok ? 'Sent. If hidden, check system notification settings.' : 'Check Chrome notification permissions.';
  };
  async function changeTime(clear) {
    const {manual = {}} = await chrome.storage.local.get('manual');
    const i = byId('serviceChoice').value;
    const time = Date.parse(byId('opening').value + '+05:30');
    if (clear) delete manual[i];
    else if (time > Date.now()) manual[i] = time;
    else { byId('notice').textContent = 'Enter a future time in India.'; return; }
    await chrome.storage.local.set({manual});
    byId('opening').value = '';
    byId('notice').textContent = clear ? 'Restored published time.' : 'Saved ' + ist(time);
    await serviceSettings();
  }
  byId('clearTime').onclick = () => changeTime(true);
  byId('setTime').onclick = () => changeTime(false);

  lockDisplay();
  async function changeLock(remove) {
    const message = byId('lockStatus');
    const password = byId('password').value;
    const store = ProfileStorage;
    byId('lockAction').disabled = byId('disableLock').disabled = true;
    try {
      if (remove) {
        if (!confirm('Store ID numbers without encryption on this device?')) return;
        await store.disable();
      } else if (store.locked) await store.unlock(password);
      else if (store.enabled) store.lock();
      else {
        if (password !== byId('confirmPassword').value || password.length < 10) {
          message.textContent = 'Enter matching passwords of at least 10 characters.';
          return;
        }
        await store.enable(password);
      }
      byId('pidNumber').value = '';
      if (store.enabled) {
        const tabs = await chrome.tabs.query({url:chrome.runtime.getManifest().host_permissions});
        await Promise.allSettled(tabs.map(t => chrome.tabs.sendMessage(t.id,{action:'hideHelpers'})));
      }
      await refreshProfiles();
      lockDisplay();
      message.textContent = byId('security').textContent;
    } catch {
      message.textContent = 'Unable to change lock. Check password and local storage.';
    } finally {
      byId('password').value = byId('confirmPassword').value = '';
      byId('lockAction').disabled = byId('disableLock').disabled = false;
    }
  }
  byId('lockAction').onclick = () => changeLock(false);
  byId('disableLock').onclick = () => changeLock(true);
}
