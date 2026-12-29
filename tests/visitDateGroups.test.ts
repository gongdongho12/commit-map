import assert from 'node:assert/strict';
import test from 'node:test';
import { getVisitDateDetail, getVisitDateKey, groupByVisitDate } from '../src/lib/visitDateGroups.ts';

test('stay ranges and date combinations join the group of their first day', () => {
  const locations = [
    { name: '공항', visitDate: '1/1' },
    { name: '호텔', visitDate: '1/1–1/3' },
    { name: '투어', visitDate: '1/2' },
    { name: '숙소', visitDate: '12/20~22' },
    { name: '환승', visitDate: '5/4·5/7' },
    { name: '미정' },
  ];
  const groups = groupByVisitDate(locations, '날짜 미정');
  assert.deepEqual(groups.map(g => [g.date, g.locations.map(l => l.name)]), [
    ['1/1', ['공항', '호텔']],
    ['1/2', ['투어']],
    ['12/20', ['숙소']],
    ['5/4', ['환승']],
    ['날짜 미정', ['미정']],
  ]);
});

test('only labels that differ from the group heading are shown on the card', () => {
  assert.equal(getVisitDateDetail('1/1', '날짜 미정'), undefined);
  assert.equal(getVisitDateDetail('1/1–1/3', '날짜 미정'), '1/1–1/3');
  assert.equal(getVisitDateDetail('5/5 오전', '날짜 미정'), '5/5 오전');
  assert.equal(getVisitDateDetail(undefined, '날짜 미정'), undefined);
  assert.equal(getVisitDateKey('2026-10-01', '날짜 미정'), '2026-10-01');
});

test('groups follow trip order across a year boundary and keep unparsed labels last', () => {
  const locations = [
    { name: 'a', visitDate: '1/2' },
    { name: 'b' },
    { name: 'c', visitDate: '12/31' },
    { name: 'd', visitDate: '1/1–1/3' },
  ];
  const groups = groupByVisitDate(locations, '날짜 미정', new Date(Date.UTC(2026, 11, 31)));
  assert.deepEqual(groups.map(g => g.date), ['12/31', '1/1', '1/2', '날짜 미정']);
});
