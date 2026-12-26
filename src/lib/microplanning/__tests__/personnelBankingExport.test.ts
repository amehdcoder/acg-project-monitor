import { describe, it, expect } from 'vitest';
import { auditPersonnelBanking, exportBankDirectory, personnelBankingRows } from '../personnelBankingExport';
import { buildProjectDataWorkbook } from '../projectDataExcel';

const base = { id: 'record-one', project_id: 'project', state: 'Kano', lga: 'Ungogo', ward: 'Ward 1', flhf_name: 'Clinic', flhf_incharge_name: 'Aisha', flhf_account_name: 'Clinic', flhf_account_number: '0123456789', flhf_bank: 'Access Bank', community_name: 'A', cdd_details: [{ name: 'Musa', phone: '08031234567', account_name: 'Musa', account_number: '0123456789', bank: 'Access Bank' }] };
describe('complete-data personnel banking review', () => {
  it('keeps every individual CDD and separates reported facility accounts from personal accounts', () => {
    const rows = personnelBankingRows([base, { ...base, id: 'two', community_name: 'B' }]);
    expect(rows.filter(r => r.role === 'CDD')).toHaveLength(2);
    expect(rows.filter(r => r.role === 'Health worker / FLHF')).toHaveLength(1);
    expect(rows[0]!.accountNumber).toBe('0123456789');
    expect(rows[1]!.accountType).toBe('Facility account (reported; not personal)');
  });
  it('distinguishes bank subsidiaries and retains unsupported institution codes without guessing', () => {
    const banks = exportBankDirectory(['Access Bank', 'Access Bank (Diamond)', 'GTBank', 'Typed future bank']);
    expect(banks.find(b => b.name === 'Access Bank')?.checksumCode).toBe('044');
    expect(banks.find(b => b.name === 'Access Bank (Diamond)')?.checksumCode).toBe('063');
    expect(banks.find(b => b.name === 'GTBank')?.checksumCode).toBe('058');
    expect(banks.find(b => b.name === 'Kuda Bank')?.checksumCode).toBe('');
    expect(banks.find(b => b.name === 'Typed future bank')?.code).toBe('');
    expect(banks.length).toBeGreaterThanOrEqual(994);
  });
  it.each(['0000000000', '12345', '01234abc89', '12345678901'])('flags invalid Nigerian account %s', number => {
    const rows = personnelBankingRows([{ ...base, cdd_details: [{ ...base.cdd_details[0], account_number: number }] }]);
    expect(auditPersonnelBanking(rows)[0]!.format).toBe('Invalid');
  });
  it('flags missing information and conflicting names sharing a bank/account', () => {
    const rows = personnelBankingRows([base]);
    expect(auditPersonnelBanking(rows).map(r => r.duplicate)).toEqual(['Conflicting account names', 'Conflicting account names']);
    const missing = personnelBankingRows([{ ...base, cdd_details: [{ name: 'Musa' }] }]);
    expect(auditPersonnelBanking(missing)[0]).toMatchObject({ format: 'Missing', complete: 'Incomplete', checksum: 'Not checked' });
  });
  it('checks bank-specific NUBAN digits without calling the number an owned account', () => {
    const rows = personnelBankingRows([{ ...base, cdd_details: [{ ...base.cdd_details[0], account_number: '0123456784' }] }]);
    const audit = auditPersonnelBanking(rows);
    expect(audit[0]!.checksum).toBe('Pass (checksum only)');
    rows[0]!.accountNumber = '0123456781';
    expect(auditPersonnelBanking(rows)[0]!.checksum).toBe('Bank / number mismatch');
  });
  it('exports late appearing fields beyond row 1000 and preserves invalid source evidence', () => {
    const rows = Array.from({ length: 1001 }, (_, i) => ({ state: 'Kano', lga: 'Ungogo', ...(i === 1000 ? { future_field: 'Late evidence' } : {}) }));
    const wb = buildProjectDataWorkbook(rows, { project: 'Verification', scope: 'Project' });
    const ws = wb.getWorksheet('Complete Register');
    expect(ws?.getRow(4).values).toContain('Future Field');
    expect(ws?.getRow(1005).values).toContain('Late evidence');
  });
  it('keeps leading zero account text and exposes checks on every new export', () => {
    const wb = buildProjectDataWorkbook([base], { project: 'Verification', scope: 'Project' });
    const ws = wb.getWorksheet('CDDs & Health Workers');
    expect(ws?.getCell('M5').value).toBe('0123456789');
    expect(ws?.getCell('M5').dataValidation.type).toBe('custom');
    expect(ws?.getCell('T5').value).toBe('Not bank-verified');
    expect(ws?.getCell('S5').value).toMatchObject({ result: 'Conflicting account names' });
  });
  it('uses four Trachoma groups for workbook populations without adding overlapping cohorts', () => {
    const row = { ...base, estimated_total_population: 900, trachoma_0_5_months: 2, trachoma_6m_6y: 10, trachoma_7_14y: 8, trachoma_15_plus: 30, trachoma_1_9_male: 4, trachoma_1_9_female: 5 };
    const wb = buildProjectDataWorkbook([row], { project: 'Verification', scope: 'Project', ageMode: 'trachoma' });
    expect(wb.getWorksheet('LGA Summary')?.getCell('I5').value).toBe(50);
    expect(wb.getWorksheet('Age & Disability')?.getCell('E5').value).toBe(50);
  });
  it('handles empty projects without invalid ranges or missing register columns', async () => {
    const wb = buildProjectDataWorkbook([], { project: 'Empty', scope: 'Project' });
    expect(wb.getWorksheet('Banking Quality')?.getCell('B5').value).toMatchObject({ formula: '0' });
    expect((await wb.xlsx.writeBuffer()).byteLength).toBeGreaterThan(0);
  });
});