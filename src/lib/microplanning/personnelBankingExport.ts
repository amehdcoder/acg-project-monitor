import bankNames from './nigeriaBanks.json';
import bankCodes from './nigeriaBankCodes.json';
import { nigerianAccountNumberError, cddDetailsFromLegacy } from './banking';
import { validateNubanForBank } from '../uprp/nubanBanks';

const text = (v: unknown) => String(v ?? '').trim();
const bankKey = (v: string) => v.toLowerCase().replace(/\b(of nigeria|nigeria|plc|limited|ltd)\b/g, '').replace(/[^a-z0-9]/g, '');
const aliases: Record<string, string> = {
  access: 'accessbank', gtbank: 'guarantytrustbank', gtb: 'guarantytrustbank',
  guarantytrustbankgtb: 'guarantytrustbank', uba: 'unitedbankforafrica',
  firstbank: 'firstbank', firstbankofnigeria: 'firstbank', fcmb: 'firstcitymonumentbank',
  firstcitymonumentbankfcmb: 'firstcitymonumentbank', wema: 'wemabank', zenith: 'zenithbank',
};
const canonical = (v: string) => aliases[bankKey(v)] || bankKey(v);

export interface ExportBank { name: string; code: string; checksumCode: string; source: string; key: string }
/** Exact normalized names/explicit aliases only: fuzzy bank selection could redirect payments. */
export function exportBankDirectory(captured: string[] = []): ExportBank[] {
  const codes = new Map<string, Set<string>>();
  for (const bank of bankCodes.banks) {
    const key = canonical(bank.name);
    const values = codes.get(key) || new Set<string>();
    values.add(bank.code); codes.set(key, values);
  }
  const names = [...new Set([...bankNames.names, ...bankCodes.banks.map(b => b.name), ...captured.map(text).filter(Boolean)])];
  return names.sort((a, b) => a.localeCompare(b)).map(name => {
    const candidates = [...(codes.get(canonical(name)) || [])];
    const code = candidates.length === 1 ? candidates[0]! : '';
    return { name, code, key: canonical(name), checksumCode: /^\d{3}$/.test(code) ? code : '', source: code ? `Public bank-code directory · ${bankCodes.retrievedAt}` : bankNames.names.includes(name) ? `CBN / public directory · ${bankNames.retrievedAt}` : 'Captured bank; independently confirm institution/code' };
  });
}

export interface PersonnelBankingRow {
  role: 'CDD' | 'Health worker / FLHF'; state: string; lga: string; ward: string;
  facility: string; community: string; settlement: string; person: string; phone: string;
  accountType: string; accountName: string; accountNumber: string; bank: string; sourceId: string;
}

/** Assignment rows retain evidence; never infer that a facility account belongs to its in-charge. */
export function personnelBankingRows(entries: Record<string, unknown>[]): PersonnelBankingRow[] {
  const out: PersonnelBankingRow[] = [];
  const facilities = new Set<string>();
  for (const e of entries) {
    const location = { state: text(e["state"]), lga: text(e["lga"]), ward: text(e["ward"]), facility: text(e["flhf_name"]), community: text(e["community_name"]), settlement: text(e["settlement_name"]), sourceId: text(e["id"]) };
    const details = cddDetailsFromLegacy(e);
    // Preserve orphan legacy bank evidence even where no CDD name was captured.
    if (!details.length && [e["cdd_bank"], e["cdd_account_name"], e["cdd_account_number"]].some(v => text(v))) details.push({ name: '', phone: text(e["cdd_phone_numbers"]), bank: text(e["cdd_bank"]), account_name: text(e["cdd_account_name"]), account_number: text(e["cdd_account_number"]) });
    for (const cdd of details) out.push({ ...location, role: 'CDD', person: text(cdd.name), phone: text(cdd.phone), accountType: 'CDD account (reported)', accountName: text(cdd.account_name), accountNumber: text(cdd.account_number), bank: text(cdd.bank) });
    const worker = { ...location, community: '', settlement: '', role: 'Health worker / FLHF' as const, person: text(e["flhf_incharge_name"]), phone: text(e["flhf_incharge_phone"]), accountType: 'Facility account (reported; not personal)', accountName: text(e["flhf_account_name"]), accountNumber: text(e["flhf_account_number"]), bank: text(e["flhf_bank"]) };
    if ([worker.facility, worker.person, worker.accountName, worker.accountNumber, worker.bank].some(Boolean)) {
      const key = JSON.stringify([e["project_id"], worker.state, worker.lga, worker.ward, worker.facility, worker.person, worker.phone, worker.accountName, worker.accountNumber, worker.bank]);
      if (!facilities.has(key)) { out.push(worker); facilities.add(key); }
    }
  }
  return out;
}

export function auditPersonnelBanking(rows: PersonnelBankingRow[], directory = exportBankDirectory(rows.map(r => r.bank))) {
  const banks = new Map(directory.map(b => [b.name, b]));
  const accounts = new Map<string, Set<string>>();
  const counts = new Map<string, number>();
  for (const r of rows) {
    if (!r.accountNumber || !r.bank) continue;
    const key = `${canonical(r.bank)}|${r.accountNumber}`;
    const names = accounts.get(key) || new Set<string>(); names.add(r.accountName.toLowerCase()); accounts.set(key, names);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return rows.map(r => {
    const bank = banks.get(r.bank);
    const key = `${canonical(r.bank)}|${r.accountNumber}`;
    const format = !r.accountNumber ? 'Missing' : nigerianAccountNumberError(r.accountNumber) ? 'Invalid' : 'Pass';
    const complete = !r.accountName || !r.bank || !r.accountNumber ? 'Incomplete' : r.accountName.length < 2 || r.accountName.length > 150 || !/[a-z]/i.test(r.accountName) || /^(n\/?a|none|unknown|test)$/i.test(r.accountName) ? 'Review account name' : 'Complete';
    const checksum = format !== 'Pass' ? 'Not checked' : !bank?.checksumCode ? 'Code unavailable / not supported' : validateNubanForBank(r.accountNumber, bank.checksumCode) ? 'Pass (checksum only)' : 'Bank / number mismatch';
    const duplicate = (accounts.get(key)?.size || 0) > 1 ? 'Conflicting account names' : (counts.get(key) || 0) > 1 ? 'Repeated assignment — review' : 'No repeat';
    const notes = [!r.person ? 'Person not recorded' : '', r.phone && !/^(?:0[789]\d{9}|\+?234[789]\d{9})$/.test(r.phone.replace(/[\s()-]/g, '')) ? 'Review Nigerian phone format' : '', /^(\d)\1{9}$/.test(r.accountNumber) ? 'Repeated-digit account — confirm with bank' : ''].filter(Boolean).join('; ');
    return { bank, format, complete, checksum, duplicate, notes };
  });
}