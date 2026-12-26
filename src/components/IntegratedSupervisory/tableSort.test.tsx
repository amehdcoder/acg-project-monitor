import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useTableSort } from './tableSort';
import { TablePagination, usePagedRows } from './tablePagination';
const rows=Array.from({length:25},(_,i)=>({n:i+1}));
function Example({id='example'}:{id?:string | undefined}) {
 const sort=useTableSort(rows,[{key:'n',label:'Count',value:r=>r.n}],id,'n','desc');
 const page=usePagedRows(sort.rows,10);
 return <section>{sort.controls}<p data-testid={id}>{page.pageRows.map(r=>r.n).join(',')}</p><TablePagination page={page.page} total={25} pageSize={10} onPage={page.setPage}/></section>;
}
beforeEach(()=>window.history.replaceState(null,'','/'));
afterEach(cleanup);
it('sorts all rows before paging, preserves a selected page and resets when order changes',()=>{
 render(<Example/>);
 expect(screen.getByTestId('example').textContent).toBe('25,24,23,22,21,20,19,18,17,16');
 fireEvent.click(screen.getByRole('button',{name:'Next table page'}));
 expect(screen.getByTestId('example').textContent).toBe('15,14,13,12,11,10,9,8,7,6');
 fireEvent.change(screen.getByLabelText('Sort example direction'),{target:{value:'asc'}});
 expect(screen.getByTestId('example').textContent).toBe('1,2,3,4,5,6,7,8,9,10');
 expect(window.location.search).toContain('isc-sort-example=n%3Aasc');
 fireEvent.click(screen.getByRole('button',{name:'Reset example sorting'}));
 expect(screen.getByTestId('example').textContent).toBe('25,24,23,22,21,20,19,18,17,16');
 expect(window.location.search).toBe('');
});
it('keeps table choices independent and restores them after remount',()=>{
 const view=render(<><Example/><Example id="other"/></>);
 fireEvent.change(screen.getByLabelText('Sort example direction'),{target:{value:'asc'}});
 expect(screen.getByTestId('other').textContent).toBe('25,24,23,22,21,20,19,18,17,16');
 view.unmount();render(<Example/>);
 expect(screen.getByTestId('example').textContent).toBe('1,2,3,4,5,6,7,8,9,10');
});

it('does not rerender an unrelated table when another sort changes',()=>{
 const draws=vi.fn();
 function Other(){draws();const sort=useTableSort(rows,[{key:'n',label:'Count',value:r=>r.n}],'untouched');return <>{sort.controls}</>;}
 render(<><Example/><Other/></>);const before=draws.mock.calls.length;
 fireEvent.change(screen.getByLabelText('Sort example direction'),{target:{value:'asc'}});
 expect(draws.mock.calls.length).toBe(before);
});
