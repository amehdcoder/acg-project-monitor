import { describe, expect, it } from 'vitest';
import { sortChecklistRows } from './tableSortValues';
describe('Checklist table sorting', () => {
  it('compares real numbers across the full selection before paging', () => {
    const rows = Array.from({length:150},(_,i)=>({n:i}));
    expect(sortChecklistRows(rows,r=>r.n,'desc').slice(0,20).map(r=>r.n)).toEqual(Array.from({length:20},(_,i)=>149-i));
    expect(rows[0]!.n).toBe(0);
  });
  it('keeps missing evidence last in either direction without converting it to zero', () => {
    const rows=[{n:null},{n:0},{n:100},{n:NaN}];
    expect(sortChecklistRows(rows,r=>r.n,'asc').map(r=>r.n)).toEqual([0,100,null,NaN]);
    expect(sortChecklistRows(rows,r=>r.n,'desc').map(r=>r.n)).toEqual([100,0,null,NaN]);
  });
  it('sorts names naturally and preserves ties', () => {
    const rows=[{name:'Village 10',id:1},{name:'Village 2',id:2},{name:'village 2',id:3},{name:'',id:4}];
    expect(sortChecklistRows(rows,r=>r.name,'asc').map(r=>r.id)).toEqual([2,3,1,4]);
    expect(sortChecklistRows(rows,r=>r.name,'desc').map(r=>r.id)).toEqual([1,2,3,4]);
  });
});
