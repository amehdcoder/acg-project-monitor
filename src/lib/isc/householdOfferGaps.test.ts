import { describe, expect, it } from 'vitest';
import { buildHouseholdOfferGaps, offerStatus, gapBand, householdOfferGapCsv } from './householdOfferGaps';
const row = (answer: string, patch = {}) => ({State:'Kano', LGA:'Dala', Ward:'A', FLHF:'PHC', COMMUNITIES:'Village', Were_you_OFFERED_the_medicine_s:answer, ...patch});
describe('household medicine offer gaps', () => {
  it('counts explicit not-offered interviews only, not partial offers or missing answers', () => {
    const g=buildHouseholdOfferGaps([row('Not_offered_any_required_1'),row('Offered_(but_not_all_required)'),row('Offered_all_required_1'),row(''),row('unexpected')])[0];
    expect(g!.rows).toHaveLength(1); expect(g!.total).toBe(5); expect(g!.answered).toBe(3); expect(g!.unknown).toBe(2); expect(g!.percent).toBeCloseTo(100/3);
  });
  it('keeps identical community names in different administrative areas/facilities separate', () => {
    const rows=[row('Not_offered_any_required_1'),...['State','LGA','Ward','FLHF'].map(k=>row('Not_offered_any_required_1',{[k]:'Other'}))];
    expect(buildHouseholdOfferGaps(rows)).toHaveLength(5);
  });
  it('shows missing geography explicitly and omits communities without not-offered evidence', () => {
    const g=buildHouseholdOfferGaps([row('Not offered any required',{Ward:''}),row('Offered all required',{COMMUNITIES:'Other'})]);
    expect(g).toHaveLength(1); expect(g[0]!.scope[2]).toBe('Not recorded'); expect(g[0]!.percent).toBe(100);
  });
  it('does not merge repeated interviews into invented unique households', () => {
    expect(buildHouseholdOfferGaps([row('Not offered any required'),row('Not offered any required')])[0]!.rows).toHaveLength(2);
    expect(offerStatus('no')).toBe('unknown');
  });
  it('places communities with the highest not-offered count first, not the highest percentage', () => {
    const groups=buildHouseholdOfferGaps([row('Not offered any required',{COMMUNITIES:'A'}),...Array.from({length:3},()=>row('Not offered any required',{COMMUNITIES:'Z'})),...Array.from({length:7},()=>row('Offered all required',{COMMUNITIES:'Z'}))]);
    expect(groups.map(g=>g.scope[4])).toEqual(['Z','A']);
    expect(groups.map(g=>g.rows.length)).toEqual([3,1]);
    expect(groups.map(g=>g.percent)).toEqual([30,100]);
  });
  it('uses explicit display bands at 25 and 50 percent', () => {
    expect(gapBand(24.9)).toBe('Lower gap'); expect(gapBand(25)).toBe('Moderate gap'); expect(gapBand(50)).toBe('Higher gap');
  });
});

describe('community gap report', () => {
  it('exports every supplied community in administrative order with exact counts, excluding household identities', () => {
    const groups=buildHouseholdOfferGaps([row('Not offered any required',{COMMUNITIES:'Z',Name_of_Respondent:'Private name'}), row('Not offered any required',{COMMUNITIES:'A'}),row('',{COMMUNITIES:'A'})]);
    const csv=householdOfferGapCsv(groups.reverse());
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines=csv.split('\r\n'); expect(lines).toHaveLength(3);
    expect(lines[1]).toContain('"A","1","1","2","1","100.0"');
    expect(lines[2]).toContain('"Z","1","1","1","0","100.0"');
    expect(csv).not.toContain('Private name');
    expect(householdOfferGapCsv(groups.filter(g=>g.scope[4]==='Z')).split('\r\n')).toHaveLength(2);
  });
  it('quotes punctuation and neutralises spreadsheet formulas', () => {
    const csv=householdOfferGapCsv(buildHouseholdOfferGaps([row('Not offered any required',{COMMUNITIES:'=HYPERLINK("unsafe")',FLHF:'Clinic, A'})]));
    expect(csv).toContain('"Clinic, A"'); expect(csv).toContain('"\'=HYPERLINK(""unsafe"")"');
  });
});
