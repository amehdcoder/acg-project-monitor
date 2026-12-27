// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

export interface GetBeneficiaryInput {
  id: string;
}
export interface GetBeneficiaryOutput {
  id: string;
  caseId: string;
  fullName: string;
  status: string;
  riskLevel: string | null;
  place: string | null;
  nextFollowUpDate: string | null;
  updatedAt: string;
  projectId: string;
  details: {
    section: string;
    fields: {
      label: string;
      value: string;
    }[];
  }[];
  services: {
    id: string;
    componentKey: string;
    componentLabel: string;
    serviceName: string | null;
    serviceDate: string;
    status: string;
    result: string | null;
  }[];
  referrals: {
    id: string;
    referredTo: string;
    reason: string | null;
    referralDate: string;
    status: string;
  }[];
}
/** One beneficiary record with its details, services and referrals */
export function getBeneficiary(input: GetBeneficiaryInput): Promise<GetBeneficiaryOutput> {
  const { id, ...rest } = input;
  return api.get<GetBeneficiaryOutput>(`/api/public/mobile/records/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetFormInput {
  id: string;
}
export interface GetFormOutput {
  id: string;
  name: string;
  description: string | null;
  projectId: string;
  projectName: string;
  questionCount: number;
  fillable: boolean;
  requireLocation: boolean;
  updatedAt: string;
  groups: {
    id: string;
    label: string;
    relevant: string | null;
    repeat: boolean;
    questions: {
      id: string;
      name: string | null;
      type: string;
      label: string;
      hint: string | null;
      required: boolean;
      relevant: string | null;
      options: {
        label: string;
        value: string;
        parentValue: string | null;
      }[];
      cascadeParentId: string | null;
      min: number | null;
      max: number | null;
      step: number | null;
      unit: string | null;
      wholeNumber: boolean;
      calculation: string | null;
      defaultToday: boolean;
    }[];
  }[];
}
/** One form with its sections and questions */
export function getForm(input: GetFormInput): Promise<GetFormOutput> {
  const { id, ...rest } = input;
  return api.get<GetFormOutput>(`/api/public/mobile/forms/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetMicroplanFormInput {
  projectId: string;
}
export interface GetMicroplanFormOutput {
  projectId: string;
  projectName: string;
  name: string;
  questionCount: number;
  updatedAt: string;
  places: {
    [k: string]:
      | {
          [k: string]: string[] | undefined;
        }
      | undefined;
  };
  groups: {
    id: string;
    label: string;
    relevant: string | null;
    repeat: boolean;
    questions: {
      id: string;
      name: string | null;
      type: string;
      label: string;
      hint: string | null;
      required: boolean;
      relevant: string | null;
      options: {
        label: string;
        value: string;
        parentValue: string | null;
      }[];
      cascadeParentId: string | null;
      min: number | null;
      max: number | null;
      step: number | null;
      unit: string | null;
      wholeNumber: boolean;
      calculation: string | null;
      defaultToday: boolean;
    }[];
  }[];
}
/** The Geo Microplanning entry form for one project, with the places the project works in */
export function getMicroplanForm(input: GetMicroplanFormInput): Promise<GetMicroplanFormOutput> {
  const { projectId, ...rest } = input;
  return api.get<GetMicroplanFormOutput>(`/api/public/mobile/microplan/${encodeURIComponent(String(projectId))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetMobileHomeOutput {
  user: {
    name: string;
    email: string | null;
    active: boolean;
    approved: boolean;
  };
  projects: {
    id: string;
    name: string;
    formCount: number;
    recordsEnabled: boolean;
    recordsTitle: string | null;
  }[];
}
/** Who is signed in and which of their projects have forms and beneficiary records */
export function getMobileHome(): Promise<GetMobileHomeOutput> {
  return api.get<GetMobileHomeOutput>(`/api/public/mobile/home`);
}

export interface GetRecordsSetupInput {
  projectId: string;
}
export interface GetRecordsSetupOutput {
  moduleId: string;
  projectId: string;
  title: string;
  statuses: {
    value: string;
    label: string;
    tone: string;
  }[];
  serviceStatuses: {
    value: string;
    label: string;
    tone: string;
  }[];
  components: {
    key: string;
    label: string;
    color: string | null;
    services: string[];
    questions: {
      id: string;
      name: string | null;
      type: string;
      label: string;
      hint: string | null;
      required: boolean;
      relevant: string | null;
      options: {
        label: string;
        value: string;
        parentValue: string | null;
      }[];
      cascadeParentId: string | null;
      min: number | null;
      max: number | null;
      step: number | null;
      unit: string | null;
      wholeNumber: boolean;
      calculation: string | null;
      defaultToday: boolean;
    }[];
  }[];
  sections: {
    id: string;
    label: string;
    questions: {
      id: string;
      name: string | null;
      type: string;
      label: string;
      hint: string | null;
      required: boolean;
      relevant: string | null;
      options: {
        label: string;
        value: string;
        parentValue: string | null;
      }[];
      cascadeParentId: string | null;
      min: number | null;
      max: number | null;
      step: number | null;
      unit: string | null;
      wholeNumber: boolean;
      calculation: string | null;
      defaultToday: boolean;
    }[];
  }[];
}
/** How Beneficiary Records is set up for one project: registration sections, programme areas and statuses */
export function getRecordsSetup(input: GetRecordsSetupInput): Promise<GetRecordsSetupOutput> {
  return api.get<GetRecordsSetupOutput>(`/api/public/mobile/record-setup` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListBeneficiariesInput {
  projectId: string;
  search?: string;
  offset?: number;
}
export interface ListBeneficiariesOutput {
  records: {
    id: string;
    caseId: string;
    fullName: string;
    status: string;
    riskLevel: string | null;
    place: string | null;
    nextFollowUpDate: string | null;
    updatedAt: string;
  }[];
  nextOffset: number | null;
}
/** One page of a project's beneficiary records the caller may see, newest change first */
export function listBeneficiaries(input: ListBeneficiariesInput): Promise<ListBeneficiariesOutput> {
  return api.get<ListBeneficiariesOutput>(`/api/public/mobile/records` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListFormsOutput {
  forms: {
    id: string;
    name: string;
    description: string | null;
    projectId: string;
    projectName: string;
    questionCount: number;
    fillable: boolean;
    requireLocation: boolean;
    updatedAt: string;
  }[];
}
/** Active forms the caller may fill in, across their projects */
export function listForms(): Promise<ListFormsOutput> {
  return api.get<ListFormsOutput>(`/api/public/mobile/forms`);
}

export interface ListMicroplanFormsOutput {
  forms: {
    projectId: string;
    projectName: string;
    name: string;
    questionCount: number;
    updatedAt: string;
  }[];
}
/** The projects where the caller may add Geo Microplanning entries */
export function listMicroplanForms(): Promise<ListMicroplanFormsOutput> {
  return api.get<ListMicroplanFormsOutput>(`/api/public/mobile/microplan`);
}

export interface ListMySubmissionsOutput {
  submissions: {
    id: string;
    formId: string;
    formName: string;
    submittedAt: string;
  }[];
}
/** The caller's most recent sent forms */
export function listMySubmissions(): Promise<ListMySubmissionsOutput> {
  return api.get<ListMySubmissionsOutput>(`/api/public/mobile/submissions`);
}

export interface RecordServiceInput {
  id: string;
  beneficiaryId: string;
  componentKey: string;
  serviceName?: string | null;
  serviceDate: string;
  status: string;
  result?: string | null;
  answers?: {
    [k: string]: unknown | undefined;
  };
}
export interface RecordServiceOutput {
  id: string;
  componentKey: string;
  componentLabel: string;
  serviceName: string | null;
  serviceDate: string;
  status: string;
  result: string | null;
}
/** Record one service for a beneficiary; sending the same id again is safe */
export function recordService(input: RecordServiceInput): Promise<RecordServiceOutput> {
  return api.post<RecordServiceOutput>(`/api/public/mobile/services`, input);
}

export interface RegisterBeneficiaryInput {
  projectId: string;
  id: string;
  answers: {
    [k: string]: unknown | undefined;
  };
}
export interface RegisterBeneficiaryOutput {
  id: string;
  caseId: string;
  fullName: string;
  status: string;
  riskLevel: string | null;
  place: string | null;
  nextFollowUpDate: string | null;
  updatedAt: string;
}
/** Register one beneficiary; sending the same id again is safe */
export function registerBeneficiary(input: RegisterBeneficiaryInput): Promise<RegisterBeneficiaryOutput> {
  return api.post<RegisterBeneficiaryOutput>(`/api/public/mobile/records`, input);
}

export interface SubmitFormInput {
  formId: string;
  submissionId: string;
  answers: {
    [k: string]: unknown | undefined;
  };
  location?: {
    lat: number;
    lng: number;
    accuracy?: number | null;
  } | null;
  completedAt: string;
}
export interface SubmitFormOutput {
  id: string;
  alreadySent: boolean;
}
/** Send one completed form; sending the same submissionId again is safe */
export function submitForm(input: SubmitFormInput): Promise<SubmitFormOutput> {
  return api.post<SubmitFormOutput>(`/api/public/mobile/submissions`, input);
}

export interface SubmitMicroplanEntryInput {
  projectId: string;
  entryId: string;
  answers: {
    [k: string]: unknown | undefined;
  };
  completedAt: string;
}
export interface SubmitMicroplanEntryOutput {
  id: string;
  alreadySent: boolean;
}
/** Send one Geo Microplanning entry; sending the same entryId again is safe */
export function submitMicroplanEntry(input: SubmitMicroplanEntryInput): Promise<SubmitMicroplanEntryOutput> {
  return api.post<SubmitMicroplanEntryOutput>(`/api/public/mobile/microplan`, input);
}
