const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const ctx=vm.createContext({});
vm.runInContext(fs.readFileSync('services.js','utf8'),ctx);
const at=s=>Date.parse(s+'+05:30');
const release=(i,s,data={})=>ctx.releaseSchedule(data,at(s))[i];
const jan='2027-01-01T00:00';
for(const [i,day,hour] of [[0,19,10],[1,22,10],[2,22,15],[3,23,10],[4,23,15],[5,24,10],[6,24,15],[20,22,15],[22,23,11]]){
  const event=release(i,jan);
  assert.equal(event.time,at('2027-01-'+day+'T'+hour+':00'));
  assert.equal(event.label,'Monthly estimate');
}
assert.equal(release(3,'2026-12-23T09:59').label,'TTD notice');
assert.equal(release(3,'2026-12-23T10:00').time,at('2027-01-23T10:00'));
assert.equal(release(3,'2027-12-31T23:59').time,at('2028-01-23T10:00'));
assert.equal(release(10,jan).time,null);
const custom={monthly:{10:[31,'00:01']}};
assert.equal(release(10,'2028-02-01T00:00',custom).time,at('2028-03-31T00:01'));
assert.equal(release(10,'2028-03-31T00:00',custom).time,at('2028-03-31T00:01'));
const updates={monthly:{3:[25,'12:00']},notices:{3:at('2027-01-21T15:00')}};
assert.equal(release(3,jan,updates).label,'TTD notice');
assert.equal(release(3,'2027-01-22T10:00',updates).time,at('2027-02-25T12:00'));
updates.notices[3]=at('2027-01-27T11:00');
assert.equal(release(3,'2027-01-24T09:00',updates).time,updates.notices[3]);
updates.manual={3:at('2027-01-26T11:00')};
assert.equal(release(3,jan,updates).label,'Manual');
assert.equal(release(3,jan,updates).time,updates.manual[3]);
assert.equal(ctx.readNotice('Tirumala Angapradakshinam tokens will be released on 21-01-2027 at 3:00 PM')[1],at('2027-01-21T15:00'));
assert.equal(ctx.readNotice('Tirumala Angapradakshinam tokens will be released on 31-02-2027 at 3:00 PM'),undefined);
console.log('PASS recurring IST schedules, overrides, notices, missing days and year boundaries');
