import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeDiagram,sample } from '../src/diagram.mjs';
import { flowMarkup } from '../src/flow.mjs';

test('an AI deletion of the hand-edited review retains its original node and connections',() => {
  const original=sample();
  const suggestion={nodes:original.nodes.filter(node=>node.id!=='review'),edges:original.edges.filter(edge=>edge.from!=='review'&&edge.to!=='review')};
  const merged=mergeDiagram(original,suggestion);
  assert.ok(merged.nodes.find(node=>node.id==='review')?.detail.includes('首件'));
  assert.deepEqual(merged.edges.filter(edge=>edge.from==='review'||edge.to==='review'),original.edges.filter(edge=>edge.from==='review'||edge.to==='review'));
  assert.ok(merged.conflicts.some(conflict=>conflict.id==='review'));
});
test('flow export escapes input and omits edges to hidden nodes',() => {
  const html=flowMarkup([{id:'a',title:'<script>private</script>'}],[{from:'a',to:'hidden'}]);
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('hidden'));
});
