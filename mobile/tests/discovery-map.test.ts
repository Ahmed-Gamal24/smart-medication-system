import test from 'node:test';
import assert from 'node:assert/strict';
import { mapDocument, mapMessage } from '../src/features/discovery/map/document.ts';
const pins = [
  { id: 'clinic-one', label: '</script><script>alert(1)</script>', latitude: 30, longitude: 31 },
];
test('map bridge accepts only known branch selections and bounded coordinates', () => {
  assert.deepEqual(mapMessage('{"type":"select","id":"clinic-one"}', pins), {
    type: 'select',
    id: 'clinic-one',
  });
  assert.equal(mapMessage('{"type":"select","id":"someone-else"}', pins), null);
  assert.equal(mapMessage('{"type":"pick","latitude":91,"longitude":31}', pins), null);
  assert.equal(mapMessage('null', pins), null);
  assert.equal(mapMessage('not-json', pins), null);
  assert.deepEqual(mapMessage('{"type":"pick","latitude":0,"longitude":0}', pins), {
    type: 'pick',
    latitude: 0,
    longitude: 0,
  });
});
test('map renderer escapes external labels, bundles its scripts and restricts remote content', () => {
  const html = mapDocument(pins, 'clinic-one');
  assert.equal(html.includes(pins[0].label), false);
  assert.match(html, /default-src 'none'/);
  assert.match(html, /https:\/\/tile.openstreetmap.org/);
  assert.match(html, /textContent=p.label/);
  assert.equal(/<script\s+src=/.test(html), false);
  assert.match(html, /OpenStreetMap contributors/);
});
