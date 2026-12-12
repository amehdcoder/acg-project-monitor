import {describe,it,expect} from 'vitest';
import {buildOfferTimeline,interviewDate,timelineCsv} from './householdOfferTimeline';
const r=(date:string,offer='Not_offered_any_required_1',patch={})=>({_submission_time:date,State:'Kano',LGA:'Dala',Ward:'A',FLHF:'PHC',Were_you_OFFERED_the_medicine_s:offer,...patch});
describe('offer gaps over time',()=>{
 it('compares weighted answered-question rates, including zero-gap periods',()=>{
  const t=buildOfferTimeline([r('2026-01-10'),r('2026-02-10'),r('2026-02-11','Offered_all_required_1'),r('2026-02-12',''),r('2026-03-10','Offered_all_required_1')],'month','FLHF');
  expect(t.rows.map(g=>g.percent)).toEqual([100,50,0]);expect(t.rows.map(g=>g.change)).toEqual([null,-50,-50]);expect(t.rows[1].unknown).toBe(1);
 });
 it('does not compare across missing calendar periods or unrelated areas',()=>{
  const t=buildOfferTimeline([r('2026-01-01'),r('2026-03-01'),r('2026-02-01','Not_offered_any_required_1',{FLHF:'Other'})],'month','FLHF');
  expect(t.rows.every(g=>g.change===null)).toBe(true);
 });
 it('excludes missing and invalid dates without fabricating zeros',()=>{
  const t=buildOfferTimeline([r(''),r('2026-02-30'),r('2026-02-01','')],'day','LGA');
  expect(t.undated).toBe(2);expect(t.rows[0].percent).toBeNull();expect(interviewDate(r('invalid'))).toBeNull();
 });
 it('groups by chosen administrative level and compares consecutive days across year boundaries',()=>{
  const t=buildOfferTimeline([r('2025-12-31'),r('2026-01-01','Offered_all_required_1',{Ward:'B'})],'day','LGA');
  expect(t.rows[1].change).toBe(-100);expect(t.rows[0].scope).toEqual(['Kano','Dala']);
  expect(buildOfferTimeline([r('2026-01-01'),r('2026-01-01','Not_offered_any_required_1',{Ward:'B'})],'month','Ward').rows).toHaveLength(2);
 });
 it('exports exact trends and explicit missing-comparison values with safe cells',()=>{
  const t=buildOfferTimeline([r('2026-01-01','Not_offered_any_required_1',{FLHF:'=unsafe'})],'month','FLHF');
  const csv=timelineCsv(t.rows,'month','FLHF',3);expect(csv).toContain('"\'=unsafe"');expect(csv).toContain('"100.0","","","month","3"');
 });
});
