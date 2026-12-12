const assert=require('assert');
const h=require('./hours.js');
function at(y,m,d,hh,mm){return new Date(y,m-1,d,hh,mm,0)}
function open(spec, date){const r=h.evalOpeningHours(spec, date); assert.strictEqual(r.parsed, true, spec); assert.strictEqual(r.open, true, spec+' '+date); }
function shut(spec, date){const r=h.evalOpeningHours(spec, date); assert.strictEqual(r.parsed, true, spec); assert.strictEqual(r.open, false, spec+' '+date); }
function raw(spec){const r=h.evalOpeningHours(spec, at(2026,12,12,12,0)); assert.strictEqual(r.parsed, false, spec); assert.strictEqual(r.open, null); }
const wed=at(2026,12,9,10,0), sat=at(2026,12,12,12,0), sun=at(2026,12,13,9,0), fri=at(2026,12,11,23,0), satEarly=at(2026,12,12,1,0), mon=at(2026,12,14,15,0), monLunch=at(2026,12,14,13,0), thu=at(2026,12,10,15,30);
open('Mo-Fr 09:00-17:00', wed);
shut('Mo-Fr 09:00-17:00', at(2026,12,9,17,0));
shut('Mo-Fr 09:00-17:00', at(2026,12,9,8,59));
shut('Mo-Fr 09:00-17:00', sat);
open('Su-Th 08:00-16:00', sun);
open('Su-Th 08:00-16:00', thu);
shut('Su-Th 08:00-16:00', at(2026,12,11,9,0));
open('24/7', sat);
shut('off', wed);
open('Mo-Sa 09:00-12:00, 14:00-17:00', mon);
shut('Mo-Sa 09:00-12:00, 14:00-17:00', monLunch);
shut('Mo-Sa 09:00-12:00, 14:00-17:00', sun);
open('Mo-Fr 09:00-17:00; Sa 09:00-13:00', at(2026,12,12,10,0));
shut('Mo-Fr 09:00-17:00; Sa 09:00-13:00', at(2026,12,12,14,0));
open('Fr 22:00-02:00', fri);
open('Fr 22:00-02:00', satEarly);
shut('Fr 22:00-02:00', at(2026,12,12,3,0));
open('Mo,We,Fr 09:00-17:00', wed);
shut('Mo,We,Fr 09:00-17:00', at(2026,12,10,10,0));
shut('Mo-Su 08:00-20:00; Sa off', at(2026,12,12,10,0));
open('Mo-Su 08:00-20:00; Sa off', wed);
open('09:00-17:00', at(2026,12,12,9,0));
raw('Mo-Fr 09:00-17:00; PH off');
raw('call ahead');
raw('Mo-Fr 09:00-17:00 open');
assert.strictEqual(h.hoursCardHtml({}).includes('שעות'), false);
const closed=h.hoursCardHtml({hours:'Mo-Fr 09:00-17:00'}, sat);
assert.ok(closed.includes('סגור כרגע')&&closed.includes('שעות פתיחה:')&&closed.includes('Mo-Fr 09:00-17:00'));
const unknown=h.hoursCardHtml({opening_hours:'PH off'}, sat);
assert.ok(unknown.includes('PH off')&&!unknown.includes('סגור')&&!unknown.includes('פתוח'));
assert.strictEqual(h.stationClosedNow({hours:'off'}, wed), true);
assert.strictEqual(h.stationClosedNow({hours:'sometimes'}, wed), false);
assert.strictEqual(h.stationClosedNow({}, wed), false);
console.log('hours ok');
