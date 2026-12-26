import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
const mocks=vi.hoisted(()=>({exportCsv:vi.fn(),exportXlsx:vi.fn(),display:vi.fn(()=> '—')}));
vi.mock('@/hooks/useChecklistPermissions',()=>({useChecklistPermissions:()=>({canExport:true})}));
vi.mock('./useChecklistDataset',()=>({useChecklistDataset:()=>({dataset:{parents:[],respondents:Array.from({length:200},(_,i)=>({parent_id:i}))},loading:false,error:null})}));
vi.mock('./exportKoboData',()=>({exportCsv:mocks.exportCsv,exportXlsx:mocks.exportXlsx}));
vi.mock('./checklistSchema',async original=>({...await original<any>(),displayCell:mocks.display}));
import ChecklistDataTable from './ChecklistDataTable';
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('renders only the current page and prepares all export cells only after download',async()=>{
 render(<ChecklistDataTable cache={null}/>);
 const cellsAtOpen=mocks.display.mock.calls.length;
 expect(cellsAtOpen).toBeLessThan(200*20);
 expect(mocks.exportCsv).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:/^CSV$/}));
 await waitFor(()=>expect(mocks.exportCsv).toHaveBeenCalledOnce());
 expect(mocks.exportCsv.mock.calls[0]![0]).toHaveLength(200);
 expect(mocks.display.mock.calls.length).toBeGreaterThan(cellsAtOpen);
});
