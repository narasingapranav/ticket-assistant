// Dashboard card text, notice prefix, and published opening in IST (dashboard, 20 Dec 2026).
const Services = [
  ['Seva Electronic Dip', /^Srivari Arjitha Sevas Electronic DIP/i, '2026-12-19T10:00'],
  ['Arjitha Sevas', /^Srivari Arjitha Seva tickets quota/i, '2026-12-22T10:00'],
  ['Online Sevas (Virtual Participation)', /^(The )?Online Seva \(Virtual/i, '2026-12-22T15:00'],
  ['Angapradakshinam', /^Tirumala Angapradakshinam tokens/i, '2026-12-23T10:00'],
  ['Differently Abled/Sr.Citizen Darshan', /^Senior Citizens? *\/ *Physically/i, '2026-12-23T15:00'],
  ['Special Entry Darshan', /^Special Entry Darshan .*300/i, '2026-12-24T10:00'],
  ['Accommodation', /^Tirumala and Tirupati Accommodation/i, '2026-12-24T15:00'],
  ['Special Entry Darshan (Ammavari Temple)', /^Sri Padmavathi Ammavari Temple.*Special Entry Darshan/i, '2026-12-24T10:00'],
  ['Sri Srinivasa Divyanugraha Homam', /^Sri Srinivasa Divyanugraha .*Homam/i, '2026-12-25T10:00'],
  ['Sri PAT Virtual Seva (Online Participation)'],
  ['Sapthagiri Magazine'],
  ['Angapradakshinam (for Locals)'],
  ['Swamyvari (e-hundi)'],
  ['SV Pranadana Trust Donations - USSES (Udayasthamana Seva)'],
  ['Ammavari (e-hundi)'],
  ['Donor/USSES Privileges'],
  ['Kalyanavedika'],
  ['Panchagavya Products'],
  ['Kalyanamandapam'],
  ['TTD Temples', /^TTD - Local Temples Seva Quota/i, '2026-12-25T10:00'],
  ['Srivari Temple(Virtual), Tirumala'],
  ['Sri Padmavathi Ammavari Temple(Virtual), Tiruchanoor'],
  ['SRIVANI and Other Trust Donations'],
  ['Diaries/Calendars/Panchangam'],
  ['Lease and Rental Payments'],
  ['Demand Collection Balance']
];
const dashboardUrl = 'https://ttdevasthanams.ap.gov.in/home/dashboard';
const directoryUrl = 'https://ttdevasthanams.ap.gov.in/home/more-services';
function serviceUrl(i) {
  return (i >= 20 ? directoryUrl : dashboardUrl) + '#ticketassist-' + i;
}
function readNotice(text) {
  const i = Services.findIndex(([, pattern]) => pattern?.test(text));
  if (i < 0 || /cancelled|postponed|closed|results/i.test(text)) return;
  const m = text.match(/available.*?(?:w\.e\.f[.,]?|from)\s*(\d{1,2})[.-](\d{1,2})[.-](\d{4})(?:,|\s+at)?\s+(\d{1,2})[:.](\d{2})\s*(AM|PM)/i);
  if (!m || +m[4] > 12 || +m[4] < 1 || +m[5] > 59) return;
  const hour = +m[4] % 12 + (/pm/i.test(m[6]) ? 12 : 0);
  const date = new Date(Date.UTC(+m[3], +m[2]-1, +m[1], hour, +m[5]));
  if (date.getUTCDate() !== +m[1] || date.getUTCMonth() !== +m[2]-1) return;
  return [i, date.getTime() - 330 * 60000];
}
function openings(data, now = Date.now()) {
  return Services.map((service, i) => {
    const source = i === 20 ? 2 : i;
    const manual = data.manual?.[i];
    const time = manual > now ? manual : data.notices?.[source] ?? Date.parse(Services[source][2] + '+05:30');
    return time > now ? time : null;
  });
}
function ist(time) {
  return new Date(time).toLocaleString('en-IN', { timeZone:'Asia/Kolkata', day:'numeric', month:'short',
    year:'numeric', hour:'numeric', minute:'2-digit' }) + ' IST';
}
