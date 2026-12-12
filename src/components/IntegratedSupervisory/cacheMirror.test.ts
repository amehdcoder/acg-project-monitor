import { expect, it } from 'vitest';
import { smallCacheMirror } from './cacheMirror';
it('retains exact small cache data',()=>{
 const cache={count:2,results:[{_id:1,text:'a"b'},null]};
 expect(JSON.parse(smallCacheMirror(cache)!)).toEqual(cache);
 expect(JSON.parse(smallCacheMirror({results:[]})!)).toEqual({results:[]});
});
it('stops early without serializing the remaining large payload',()=>{
 const later={toJSON(){throw new Error('must not inspect this row');}};
 expect(smallCacheMirror({results:[{text:'x'.repeat(200)},later]},100)).toBeNull();
});

it('mirrors absent array values as JSON null without losing valid records',()=>{
 expect(JSON.parse(smallCacheMirror({results:[undefined,{_id:7}]})!)).toEqual({results:[null,{_id:7}]});
});
