// Only observe rendered queue text. Never navigate, request a slot or edit the page.
const BookingTimer = (() => {
  function read(text) {
    if (!/placed in a virtual queue/i.test(text)) {
      return {queued:false, ready:/\b(?:Seva Slots|Darshan Slots|Pilgrim Details)\b/i.test(text)};
    }
    const match = text.match(/^\s*(\d{1,3}):([0-5]\d)\s*$/m);
    return {queued:true, seconds:match ? Number(match[1])*60 + Number(match[2]) : null};
  }

  function createTracker() {
    let previous = null;
    let started = null;
    let route;
    let absent = 0;
    let lowest = Infinity;
    return (path, text, now) => {
      const state = read(text);
      const wasQueued = previous !== null;
      if (route !== path || (started !== null && now - started > 3600000)) {
        if (state.queued) previous = null;
        route = path;
        started = null;
        lowest = Infinity;
      }
      if (state.queued) {
        started ??= now;
        absent = 0;
        const seconds = state.seconds;
        if (seconds !== null) {
          const threshold = [5,10,30].find(n => seconds > 0 && seconds <= n && n < lowest);
          if (threshold) {
            lowest = threshold;
            state.alert = threshold;
          }
        }
      } else if (started !== null) {
        // A blank loading screen or an error is not evidence of admission.
        if (state.ready) {
          state.alert = 'ready';
        }
        if (state.ready || ++absent >= 15) {
          started = null;
          lowest = Infinity;
        }
      }
      state.changed = !!state.alert || (state.queued ? previous !== (state.seconds ?? -1) : wasQueued);
      previous = state.queued ? state.seconds ?? -1 : null;
      return state;
    };
  }

  function start() {
    const track = createTracker();
    let snapshot = {queued:false};
    function sample() {
      if (!chrome.runtime?.id) {
        clearInterval(interval);
        return;
      }
      const root = document.querySelector('main') || document.body;
      const relevant = /virtual queue|Seva Slots|Darshan Slots|Pilgrim Details/i.test(root?.textContent || '');
      const state = track(location.pathname,relevant ? root.innerText : '',Date.now());
      snapshot = {queued:state.queued, seconds:state.seconds};
      if (state.changed) chrome.runtime.sendMessage({
        action:'bookingTimer', queued:state.queued, seconds:state.seconds, alert:state.alert
      }).catch(()=>{});
    }
    const interval = setInterval(sample,1000);
    sample();
    return () => snapshot;
  }
  return {read,createTracker,start};
})();
const queueStatus = BookingTimer.start();
