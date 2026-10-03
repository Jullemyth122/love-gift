import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeGift,decodeGift,validateGift} from '../lib/gift.ts';
const gift={version:1,gift:'roses',mood:'Just because',to:'Alex',from:'Jamie',message:'Mahal kita 🌸 — 今日もありがとう'};
test('a Unicode message survives a share link round trip',()=>assert.deepEqual(decodeGift(encodeGift(gift)),gift));
test('unsupported gift types and missing fields fail',()=>{assert.throws(()=>validateGift({...gift,gift:'money'}));assert.throws(()=>validateGift({...gift,to:' '}));assert.throws(()=>validateGift({...gift,message:'x'.repeat(501)}));});
test('damaged and oversized links fail safely',()=>{for(const bad of ['!','a','a'.repeat(6001),'eyJ2ZXJzaW9uIjoyfQ'])assert.throws(()=>decodeGift(bad));});
test('normalization strips unknown fields and trims names',()=>assert.deepEqual(validateGift({...gift,to:' Alex ',extra:'ignored'}),gift));
test('all gift types survive a round trip',()=>{for(const type of ['roses','surprise','stars'])assert.equal(decodeGift(encodeGift({...gift,gift:type})).gift,type);});
