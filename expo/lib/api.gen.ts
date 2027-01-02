// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

// An enum value in a response that this build was not generated with reaches screens as this literal.
export const UNKNOWN_ENUM_VALUE = "__unknown__";

interface EnumShape {
  enum?: unknown[];
  props?: Record<string, EnumShape>;
  items?: EnumShape;
  anyOf?: Record<string, EnumShape>;
}

function _knownEnums(value: unknown, shape: EnumShape): unknown {
  if (shape.enum) return shape.enum.includes(value) ? value : UNKNOWN_ENUM_VALUE;
  if (shape.anyOf) {
    const branch = shape.anyOf[value === null ? "null" : Array.isArray(value) ? "array" : typeof value];
    return branch ? _knownEnums(value, branch) : value;
  }
  if (Array.isArray(value)) {
    const items = shape.items;
    return items ? value.map((item) => _knownEnums(item, items)) : value;
  }
  if (value !== null && typeof value === "object" && shape.props) {
    const record = value as Record<string, unknown>;
    for (const [key, prop] of Object.entries(shape.props)) {
      if (Object.prototype.hasOwnProperty.call(record, key)) record[key] = _knownEnums(record[key], prop);
    }
  }
  return value;
}

export interface AnswerChatEventInput {
  messageId: string;
  status: "going" | "maybe" | "no" | null;
}
export interface AnswerChatEventOutput {
  id: string;
  senderId: string;
  senderName: string;
  mine: boolean;
  text: string;
  label: string | null;
  imageUrl: string | null;
  reply: {
    senderName: string;
    text: string;
  } | null;
  edited: boolean;
  at: string;
  kind: "text" | "poll" | "location" | "event" | "system" | "__unknown__";
  replyToId: string | null;
  file: {
    url: string | null;
    name: string;
    mime: string;
    kind: "image" | "audio" | "video" | "file" | "__unknown__";
  } | null;
  poll: {
    question: string;
    multiple: boolean;
    voters: number;
    options: {
      text: string;
      votes: number;
      mine: boolean;
      faces: {
        name: string;
        avatarUrl: string | null;
      }[];
    }[];
  } | null;
  place: {
    lat: number;
    lng: number;
    label: string | null;
    address: string | null;
    accuracy: number | null;
    liveUntil: string | null;
    live: boolean;
    updatedAt: string | null;
  } | null;
  event: {
    name: string;
    description: string | null;
    startsAt: string;
    endsAt: string | null;
    location: string | null;
    going: number;
    maybe: number;
    no: number;
    mine: "going" | "maybe" | "no" | "__unknown__" | null;
    cancelled: boolean;
    faces: {
      name: string;
      avatarUrl: string | null;
    }[];
  } | null;
  reactions: {
    emoji: string;
    count: number;
    mine: boolean;
  }[];
  pinned: boolean;
  starred: boolean;
  forwarded: boolean;
  readBy: number;
}
/** Say whether the caller is going to an event, or take the answer back */
export function answerChatEvent(input: AnswerChatEventInput): Promise<AnswerChatEventOutput> {
  return api.put<AnswerChatEventOutput>(`/api/public/mobile/chat/vote`, input).then((data) => _knownEnums(data, {"props":{"kind":{"enum":["text","poll","location","event","system"]},"file":{"anyOf":{"object":{"props":{"kind":{"enum":["image","audio","video","file"]}}}}},"event":{"anyOf":{"object":{"props":{"mine":{"anyOf":{"string":{"enum":["going","maybe","no"]}}}}}}}}}) as AnswerChatEventOutput);
}

export interface AttachRecordPhotosInput {
  projectId: string;
  recordId: string;
  kind: "beneficiary" | "casesearch";
  /**
   * @minItems 1
   * @maxItems 2
   */
  paths: string[];
}
export interface AttachRecordPhotosOutput {
  attached: number;
}
/** Name the stored pictures on the registration or potential case they were taken for; sending the same again is safe */
export function attachRecordPhotos(input: AttachRecordPhotosInput): Promise<AttachRecordPhotosOutput> {
  return api.post<AttachRecordPhotosOutput>(`/api/public/mobile/photos/attach`, input);
}

export interface BlockChatMemberInput {
  userId: string;
}
export interface BlockChatMemberOutput {
  blocked: boolean;
}
/** Hide another person's chat messages from the caller */
export function blockChatMember(input: BlockChatMemberInput): Promise<BlockChatMemberOutput> {
  return api.post<BlockChatMemberOutput>(`/api/public/mobile/chat/block`, input);
}

export interface ChangeChatEventInput {
  messageId: string;
  event?: {
    name: string;
    description?: string;
    startsAt: string;
    endsAt?: string;
    location?: string;
  };
  cancelled?: boolean;
}
export interface ChangeChatEventOutput {
  id: string;
  senderId: string;
  senderName: string;
  mine: boolean;
  text: string;
  label: string | null;
  imageUrl: string | null;
  reply: {
    senderName: string;
    text: string;
  } | null;
  edited: boolean;
  at: string;
  kind: "text" | "poll" | "location" | "event" | "system" | "__unknown__";
  replyToId: string | null;
  file: {
    url: string | null;
    name: string;
    mime: string;
    kind: "image" | "audio" | "video" | "file" | "__unknown__";
  } | null;
  poll: {
    question: string;
    multiple: boolean;
    voters: number;
    options: {
      text: string;
      votes: number;
      mine: boolean;
      faces: {
        name: string;
        avatarUrl: string | null;
      }[];
    }[];
  } | null;
  place: {
    lat: number;
    lng: number;
    label: string | null;
    address: string | null;
    accuracy: number | null;
    liveUntil: string | null;
    live: boolean;
    updatedAt: string | null;
  } | null;
  event: {
    name: string;
    description: string | null;
    startsAt: string;
    endsAt: string | null;
    location: string | null;
    going: number;
    maybe: number;
    no: number;
    mine: "going" | "maybe" | "no" | "__unknown__" | null;
    cancelled: boolean;
    faces: {
      name: string;
      avatarUrl: string | null;
    }[];
  } | null;
  reactions: {
    emoji: string;
    count: number;
    mine: boolean;
  }[];
  pinned: boolean;
  starred: boolean;
  forwarded: boolean;
  readBy: number;
}
/** Change the caller's own event, or call it off; answers already given are kept */
export function changeChatEvent(input: ChangeChatEventInput): Promise<ChangeChatEventOutput> {
  return api.put<ChangeChatEventOutput>(`/api/public/mobile/chat/details`, input).then((data) => _knownEnums(data, {"props":{"kind":{"enum":["text","poll","location","event","system"]},"file":{"anyOf":{"object":{"props":{"kind":{"enum":["image","audio","video","file"]}}}}},"event":{"anyOf":{"object":{"props":{"mine":{"anyOf":{"string":{"enum":["going","maybe","no"]}}}}}}}}}) as ChangeChatEventOutput);
}

export interface DeleteChatMessageInput {
  messageId: string;
}
export interface DeleteChatMessageOutput {
  deleted: boolean;
}
/** Remove a message for everyone: the caller's own, or anyone's when the caller runs the chat */
export function deleteChatMessage(input: DeleteChatMessageInput): Promise<DeleteChatMessageOutput> {
  return api.delete<DeleteChatMessageOutput>(`/api/public/mobile/chat/message` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface EditChatMessageInput {
  messageId: string;
  text: string;
}
export interface EditChatMessageOutput {
  id: string;
  senderId: string;
  senderName: string;
  mine: boolean;
  text: string;
  label: string | null;
  imageUrl: string | null;
  reply: {
    senderName: string;
    text: string;
  } | null;
  edited: boolean;
  at: string;
  kind: "text" | "poll" | "location" | "event" | "system" | "__unknown__";
  replyToId: string | null;
  file: {
    url: string | null;
    name: string;
    mime: string;
    kind: "image" | "audio" | "video" | "file" | "__unknown__";
  } | null;
  poll: {
    question: string;
    multiple: boolean;
    voters: number;
    options: {
      text: string;
      votes: number;
      mine: boolean;
      faces: {
        name: string;
        avatarUrl: string | null;
      }[];
    }[];
  } | null;
  place: {
    lat: number;
    lng: number;
    label: string | null;
    address: string | null;
    accuracy: number | null;
    liveUntil: string | null;
    live: boolean;
    updatedAt: string | null;
  } | null;
  event: {
    name: string;
    description: string | null;
    startsAt: string;
    endsAt: string | null;
    location: string | null;
    going: number;
    maybe: number;
    no: number;
    mine: "going" | "maybe" | "no" | "__unknown__" | null;
    cancelled: boolean;
    faces: {
      name: string;
      avatarUrl: string | null;
    }[];
  } | null;
  reactions: {
    emoji: string;
    count: number;
    mine: boolean;
  }[];
  pinned: boolean;
  starred: boolean;
  forwarded: boolean;
  readBy: number;
}
/** Change the words of the caller's own message; it is then marked as edited */
export function editChatMessage(input: EditChatMessageInput): Promise<EditChatMessageOutput> {
  return api.patch<EditChatMessageOutput>(`/api/public/mobile/chat/message`, input).then((data) => _knownEnums(data, {"props":{"kind":{"enum":["text","poll","location","event","system"]},"file":{"anyOf":{"object":{"props":{"kind":{"enum":["image","audio","video","file"]}}}}},"event":{"anyOf":{"object":{"props":{"mine":{"anyOf":{"string":{"enum":["going","maybe","no"]}}}}}}}}}) as EditChatMessageOutput);
}

export interface EndChatCallInput {
  chatId: string;
  last?: boolean;
}
export interface EndChatCallOutput {
  ended: boolean;
}
/** End the call in a chat group: the caller's own call, or any call once the caller is the last person in it */
export function endChatCall(input: EndChatCallInput): Promise<EndChatCallOutput> {
  return api.delete<EndChatCallOutput>(`/api/public/mobile/chat/call` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface FindBeneficiaryByCaseInput {
  code: string;
  projectId?: string;
}
export interface FindBeneficiaryByCaseOutput {
  caseId: string;
  record: {
    id: string;
    caseId: string;
    fullName: string;
    status: string;
    riskLevel: string | null;
    place: string | null;
    nextFollowUpDate: string | null;
    updatedAt: string;
    projectId: string;
  } | null;
}
/** The beneficiary record a scanned patient card or a typed case number belongs to, if the caller may see it */
export function findBeneficiaryByCase(input: FindBeneficiaryByCaseInput): Promise<FindBeneficiaryByCaseOutput> {
  return api.get<FindBeneficiaryByCaseOutput>(`/api/public/mobile/records/lookup` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface FlagChatMessageInput {
  messageId: string;
  star?: boolean;
  pin?: boolean;
}
export interface FlagChatMessageOutput {
  id: string;
  senderId: string;
  senderName: string;
  mine: boolean;
  text: string;
  label: string | null;
  imageUrl: string | null;
  reply: {
    senderName: string;
    text: string;
  } | null;
  edited: boolean;
  at: string;
  kind: "text" | "poll" | "location" | "event" | "system" | "__unknown__";
  replyToId: string | null;
  file: {
    url: string | null;
    name: string;
    mime: string;
    kind: "image" | "audio" | "video" | "file" | "__unknown__";
  } | null;
  poll: {
    question: string;
    multiple: boolean;
    voters: number;
    options: {
      text: string;
      votes: number;
      mine: boolean;
      faces: {
        name: string;
        avatarUrl: string | null;
      }[];
    }[];
  } | null;
  place: {
    lat: number;
    lng: number;
    label: string | null;
    address: string | null;
    accuracy: number | null;
    liveUntil: string | null;
    live: boolean;
    updatedAt: string | null;
  } | null;
  event: {
    name: string;
    description: string | null;
    startsAt: string;
    endsAt: string | null;
    location: string | null;
    going: number;
    maybe: number;
    no: number;
    mine: "going" | "maybe" | "no" | "__unknown__" | null;
    cancelled: boolean;
    faces: {
      name: string;
      avatarUrl: string | null;
    }[];
  } | null;
  reactions: {
    emoji: string;
    count: number;
    mine: boolean;
  }[];
  pinned: boolean;
  starred: boolean;
  forwarded: boolean;
  readBy: number;
}
/** Star a message for the caller alone, or pin it for the whole chat (people who run the chat only) */
export function flagChatMessage(input: FlagChatMessageInput): Promise<FlagChatMessageOutput> {
  return api.put<FlagChatMessageOutput>(`/api/public/mobile/chat/message`, input).then((data) => _knownEnums(data, {"props":{"kind":{"enum":["text","poll","location","event","system"]},"file":{"anyOf":{"object":{"props":{"kind":{"enum":["image","audio","video","file"]}}}}},"event":{"anyOf":{"object":{"props":{"mine":{"anyOf":{"string":{"enum":["going","maybe","no"]}}}}}}}}}) as FlagChatMessageOutput);
}

export interface ForwardChatMessageInput {
  messageId: string;
  chatId: string;
  newId: string;
}
export interface ForwardChatMessageOutput {
  id: string;
  senderId: string;
  senderName: string;
  mine: boolean;
  text: string;
  label: string | null;
  imageUrl: string | null;
  reply: {
    senderName: string;
    text: string;
  } | null;
  edited: boolean;
  at: string;
  kind: "text" | "poll" | "location" | "event" | "system" | "__unknown__";
  replyToId: string | null;
  file: {
    url: string | null;
    name: string;
    mime: string;
    kind: "image" | "audio" | "video" | "file" | "__unknown__";
  } | null;
  poll: {
    question: string;
    multiple: boolean;
    voters: number;
    options: {
      text: string;
      votes: number;
      mine: boolean;
      faces: {
        name: string;
        avatarUrl: string | null;
      }[];
    }[];
  } | null;
  place: {
    lat: number;
    lng: number;
    label: string | null;
    address: string | null;
    accuracy: number | null;
    liveUntil: string | null;
    live: boolean;
    updatedAt: string | null;
  } | null;
  event: {
    name: string;
    description: string | null;
    startsAt: string;
    endsAt: string | null;
    location: string | null;
    going: number;
    maybe: number;
    no: number;
    mine: "going" | "maybe" | "no" | "__unknown__" | null;
    cancelled: boolean;
    faces: {
      name: string;
      avatarUrl: string | null;
    }[];
  } | null;
  reactions: {
    emoji: string;
    count: number;
    mine: boolean;
  }[];
  pinned: boolean;
  starred: boolean;
  forwarded: boolean;
  readBy: number;
}
/** Send a copy of a message the caller can see to another chat they belong to; the same new id twice sends it once */
export function forwardChatMessage(input: ForwardChatMessageInput): Promise<ForwardChatMessageOutput> {
  return api.post<ForwardChatMessageOutput>(`/api/public/mobile/chat/search`, input).then((data) => _knownEnums(data, {"props":{"kind":{"enum":["text","poll","location","event","system"]},"file":{"anyOf":{"object":{"props":{"kind":{"enum":["image","audio","video","file"]}}}}},"event":{"anyOf":{"object":{"props":{"mine":{"anyOf":{"string":{"enum":["going","maybe","no"]}}}}}}}}}) as ForwardChatMessageOutput);
}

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
  facilityId?: string | null;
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
  followUps?: {
    id: string;
    visitedOn: string | null;
    outcome: string | null;
    outcomeLabel: string;
    visitorName: string | null;
    nextAppointmentDate: string | null;
    notes: string | null;
    open: boolean;
    dueDate: string | null;
  }[];
}
/** One beneficiary record with its details, services and referrals */
export function getBeneficiary(input: GetBeneficiaryInput): Promise<GetBeneficiaryOutput> {
  const { id, ...rest } = input;
  return api.get<GetBeneficiaryOutput>(`/api/public/mobile/records/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetCaseSearchInput {
  projectId: string;
}
export interface GetCaseSearchOutput {
  facilities: {
    id: string;
    name: string;
  }[];
  cdds: {
    id: string;
    name: string;
    facilityId: string;
  }[];
  conditions: {
    value: string;
    label: string;
  }[];
  affectedSides: string[];
  cases: {
    id: string;
    fullName: string;
    condition: string;
    conditionLabel: string;
    status: string;
    statusLabel: string;
    searchDate: string;
    community: string | null;
    facilityName: string | null;
  }[];
}
/** What is needed to document CDD case search in one project, and the cases found most recently */
export function getCaseSearch(input: GetCaseSearchInput): Promise<GetCaseSearchOutput> {
  return api.get<GetCaseSearchOutput>(`/api/public/mobile/case-search` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetCddSetupInput {
  projectId: string;
}
export interface GetCddSetupOutput {
  facilities: {
    id: string;
    name: string;
    state: string | null;
    lga: string | null;
    ward: string | null;
  }[];
  sexes: string[];
  trainingStatuses: {
    value: string;
    label: string;
  }[];
}
/** What the CDD registration form offers in one project: the facilities a CDD may be registered under and the form's choices */
export function getCddSetup(input: GetCddSetupInput): Promise<GetCddSetupOutput> {
  return api.get<GetCddSetupOutput>(`/api/public/mobile/cdds` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetChatInput {
  id: string;
  before?: string;
}
export interface GetChatOutput {
  chat: {
    id: string;
    name: string;
    iconUrl: string | null;
    official: boolean;
    member: boolean;
    description: string | null;
    admin: boolean;
  };
  me: {
    id: string;
    name: string;
  };
  members: {
    id: string;
    name: string;
    avatarUrl: string | null;
    admin: boolean;
    me: boolean;
    blocked: boolean;
  }[];
  messages: {
    id: string;
    senderId: string;
    senderName: string;
    mine: boolean;
    text: string;
    label: string | null;
    imageUrl: string | null;
    reply: {
      senderName: string;
      text: string;
    } | null;
    edited: boolean;
    at: string;
    kind: "text" | "poll" | "location" | "event" | "system" | "__unknown__";
    replyToId: string | null;
    file: {
      url: string | null;
      name: string;
      mime: string;
      kind: "image" | "audio" | "video" | "file" | "__unknown__";
    } | null;
    poll: {
      question: string;
      multiple: boolean;
      voters: number;
      options: {
        text: string;
        votes: number;
        mine: boolean;
        faces: {
          name: string;
          avatarUrl: string | null;
        }[];
      }[];
    } | null;
    place: {
      lat: number;
      lng: number;
      label: string | null;
      address: string | null;
      accuracy: number | null;
      liveUntil: string | null;
      live: boolean;
      updatedAt: string | null;
    } | null;
    event: {
      name: string;
      description: string | null;
      startsAt: string;
      endsAt: string | null;
      location: string | null;
      going: number;
      maybe: number;
      no: number;
      mine: "going" | "maybe" | "no" | "__unknown__" | null;
      cancelled: boolean;
      faces: {
        name: string;
        avatarUrl: string | null;
      }[];
    } | null;
    reactions: {
      emoji: string;
      count: number;
      mine: boolean;
    }[];
    pinned: boolean;
    starred: boolean;
    forwarded: boolean;
    readBy: number;
  }[];
  more: boolean;
  call: {
    id: string;
    video: boolean;
    startedBy: string;
    startedByName: string;
    startedAt: string;
    mine: boolean;
  } | null;
  pinned: {
    id: string;
    senderId: string;
    senderName: string;
    mine: boolean;
    text: string;
    label: string | null;
    imageUrl: string | null;
    reply: {
      senderName: string;
      text: string;
    } | null;
    edited: boolean;
    at: string;
    kind: "text" | "poll" | "location" | "event" | "system" | "__unknown__";
    replyToId: string | null;
    file: {
      url: string | null;
      name: string;
      mime: string;
      kind: "image" | "audio" | "video" | "file" | "__unknown__";
    } | null;
    poll: {
      question: string;
      multiple: boolean;
      voters: number;
      options: {
        text: string;
        votes: number;
        mine: boolean;
        faces: {
          name: string;
          avatarUrl: string | null;
        }[];
      }[];
    } | null;
    place: {
      lat: number;
      lng: number;
      label: string | null;
      address: string | null;
      accuracy: number | null;
      liveUntil: string | null;
      live: boolean;
      updatedAt: string | null;
    } | null;
    event: {
      name: string;
      description: string | null;
      startsAt: string;
      endsAt: string | null;
      location: string | null;
      going: number;
      maybe: number;
      no: number;
      mine: "going" | "maybe" | "no" | "__unknown__" | null;
      cancelled: boolean;
      faces: {
        name: string;
        avatarUrl: string | null;
      }[];
    } | null;
    reactions: {
      emoji: string;
      count: number;
      mine: boolean;
    }[];
    pinned: boolean;
    starred: boolean;
    forwarded: boolean;
    readBy: number;
  }[];
}
/** One chat group with its members, a page of messages (newest page first, each page oldest to newest) and its running call */
export function getChat(input: GetChatInput): Promise<GetChatOutput> {
  const { id, ...rest } = input;
  return api.get<GetChatOutput>(`/api/public/mobile/chat/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"messages":{"items":{"props":{"kind":{"enum":["text","poll","location","event","system"]},"file":{"anyOf":{"object":{"props":{"kind":{"enum":["image","audio","video","file"]}}}}},"event":{"anyOf":{"object":{"props":{"mine":{"anyOf":{"string":{"enum":["going","maybe","no"]}}}}}}}}}},"pinned":{"items":{"props":{"kind":{"enum":["text","poll","location","event","system"]},"file":{"anyOf":{"object":{"props":{"kind":{"enum":["image","audio","video","file"]}}}}},"event":{"anyOf":{"object":{"props":{"mine":{"anyOf":{"string":{"enum":["going","maybe","no"]}}}}}}}}}}}}) as GetChatOutput);
}

export interface GetChatAnswersInput {
  messageId: string;
}
export interface GetChatAnswersOutput {
  poll:
    | {
        text: string;
        people: {
          name: string;
          avatarUrl: string | null;
          at: string;
        }[];
      }[]
    | null;
  event: {
    going: {
      name: string;
      avatarUrl: string | null;
      at: string;
    }[];
    maybe: {
      name: string;
      avatarUrl: string | null;
      at: string;
    }[];
    no: {
      name: string;
      avatarUrl: string | null;
      at: string;
    }[];
  } | null;
}
/** Who chose each option of a poll, or who is going, may go and cannot go to an event; latest first */
export function getChatAnswers(input: GetChatAnswersInput): Promise<GetChatAnswersOutput> {
  return api.get<GetChatAnswersOutput>(`/api/public/mobile/chat/details` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetChatCallInput {
  chatId: string;
}
export interface GetChatCallOutput {
  call: {
    id: string;
    video: boolean;
    startedBy: string;
    startedByName: string;
    startedAt: string;
    mine: boolean;
  } | null;
}
/** The call running in a chat group now, if any */
export function getChatCall(input: GetChatCallInput): Promise<GetChatCallOutput> {
  return api.get<GetChatCallOutput>(`/api/public/mobile/chat/call` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetChatMessageInfoInput {
  messageId: string;
}
export interface GetChatMessageInfoOutput {
  sentAt: string;
  readBy: {
    name: string;
    at: string;
  }[];
  waiting: string[];
  reactions: {
    emoji: string;
    name: string;
  }[];
}
/** Who has read one message and who reacted to it */
export function getChatMessageInfo(input: GetChatMessageInfoInput): Promise<GetChatMessageInfoOutput> {
  return api.get<GetChatMessageInfoOutput>(`/api/public/mobile/chat/message` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetChatTypingInput {
  chatId: string;
}
export interface GetChatTypingOutput {
  names: string[];
}
/** The first names of the other people writing in a chat right now */
export function getChatTyping(input: GetChatTypingInput): Promise<GetChatTypingOutput> {
  return api.get<GetChatTypingOutput>(`/api/public/mobile/chat/typing` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetDeviceSessionInput {
  token: string;
}
export interface GetDeviceSessionOutput {
  accessToken: string;
  expiresAt: string;
}
/** Short-lived access for a joined phone to its project's Records and Quizzes, as the project's collection account */
export function getDeviceSession(input: GetDeviceSessionInput): Promise<GetDeviceSessionOutput> {
  return api.post<GetDeviceSessionOutput>(`/api/public/mobile/device/session`, input);
}

export interface GetDeviceWorkspaceInput {
  token: string;
}
export interface GetDeviceWorkspaceOutput {
  project: {
    id: string;
    name: string;
  };
  label: string;
  access: {
    forms: boolean;
    cases: boolean;
    seeclear: boolean;
    microplanning: boolean;
    eyeReporting: boolean;
  };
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
          tone: string | null;
        }[];
        cascadeParentId: string | null;
        min: number | null;
        max: number | null;
        step: number | null;
        unit: string | null;
        wholeNumber: boolean;
        calculation: string | null;
        defaultToday: boolean;
        allowFuture: boolean;
        minDate: string | null;
        maxDate: string | null;
        pattern: string | null;
        message: string | null;
        constraintMessage: string | null;
        appearance: string | null;
        columns: number | null;
        tone: string | null;
        icon: string | null;
        widget: {
          kind: "table" | "stats" | "meter" | "bars" | "banner" | "heading" | "__unknown__";
          title: string | null;
          note: string | null;
          color: string | null;
          tint: string | null;
          icon: string | null;
          columns: {
            label: string;
            color: string | null;
          }[];
          rows: {
            label: string;
            cells: string[];
          }[];
          items: {
            label: string;
            color: string | null;
            target: number | null;
            measure: {
              kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
              ids: string[];
              over: string[];
              value: string | null;
              terms: {
                id: string;
                points: {
                  [k: string]: number | undefined;
                };
                steps: {
                  from: number;
                  points: number;
                }[];
                max: number;
                skip: string[];
              }[];
            };
          }[];
          measure: {
            kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
            ids: string[];
            over: string[];
            value: string | null;
            terms: {
              id: string;
              points: {
                [k: string]: number | undefined;
              };
              steps: {
                from: number;
                points: number;
              }[];
              max: number;
              skip: string[];
            }[];
          } | null;
          bands: {
            from: number;
            label: string;
            color: string;
          }[];
        } | null;
        initial: string | null;
        derive: {
          kind: string;
          sums: string[][];
          points: string[];
          note: string | null;
          locked: boolean;
        } | null;
        clears: string[];
        suggest: string | null;
        fills: string | null;
      }[];
      design: {
        icon: string | null;
        color: string | null;
        tint: string | null;
        badge: string | null;
        subtitle: string | null;
        style: "card" | "badge" | "panel" | "__unknown__";
        score: {
          kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
          ids: string[];
          over: string[];
          value: string | null;
          terms: {
            id: string;
            points: {
              [k: string]: number | undefined;
            };
            steps: {
              from: number;
              points: number;
            }[];
            max: number;
            skip: string[];
          }[];
        } | null;
        image: string | null;
      } | null;
    }[];
    theme: {
      density: "compact" | "comfortable" | "spacious" | "__unknown__";
      radius: number;
      light: {
        background: string;
        foreground: string;
        card: string;
        primary: string;
        accent: string;
        headerBg: string;
        headerText: string;
        border: string;
      };
      dark: {
        background: string;
        foreground: string;
        card: string;
        primary: string;
        accent: string;
        headerBg: string;
        headerText: string;
        border: string;
      };
    } | null;
    design: {
      header: {
        from: string;
        to: string;
        ink: string;
        accent: string;
        eyebrow: string | null;
        title: string;
        subtitle: string | null;
        caption: string | null;
        image: string | null;
        imageMode: "backdrop" | "card" | "__unknown__";
        leftLogo: string | null;
        rightLogo: string | null;
        icon: string | null;
      };
      stepper: {
        kind: "numbered" | "segments" | "chips" | "__unknown__";
        done: string;
        doneInk: string;
        active: string;
        activeInk: string;
        idle: string;
        idleInk: string;
        shape: string | null;
      };
      steps: {
        label: string;
        icon: string | null;
        groups: string[];
      }[];
      watermark: string | null;
      nextLabel: string;
      nextColor: string | null;
      finishColor: string | null;
      arms: {
        group: string;
        question: string;
        on: string;
        off: string;
        detail: string | null;
        label: string;
        hint: string;
        note: string;
        sides: {
          key: string;
          label: string;
          icon: string | null;
          color: string;
          groups: string[];
          count: {
            kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
            ids: string[];
            over: string[];
            value: string | null;
            terms: {
              id: string;
              points: {
                [k: string]: number | undefined;
              };
              steps: {
                from: number;
                points: number;
              }[];
              max: number;
              skip: string[];
            }[];
          } | null;
        }[];
      } | null;
      done: {
        title: string;
        message: string;
        again: string;
        color: string;
        tint: string;
        facts: string[];
        items: {
          label: string;
          color: string | null;
          measure: {
            kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
            ids: string[];
            over: string[];
            value: string | null;
            terms: {
              id: string;
              points: {
                [k: string]: number | undefined;
              };
              steps: {
                from: number;
                points: number;
              }[];
              max: number;
              skip: string[];
            }[];
          };
        }[];
      } | null;
      repeats: {
        count: string;
        template: {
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
              tone: string | null;
            }[];
            cascadeParentId: string | null;
            min: number | null;
            max: number | null;
            step: number | null;
            unit: string | null;
            wholeNumber: boolean;
            calculation: string | null;
            defaultToday: boolean;
            allowFuture: boolean;
            minDate: string | null;
            maxDate: string | null;
            pattern: string | null;
            message: string | null;
            constraintMessage: string | null;
            appearance: string | null;
            columns: number | null;
            tone: string | null;
            icon: string | null;
            widget: {
              kind: "table" | "stats" | "meter" | "bars" | "banner" | "heading" | "__unknown__";
              title: string | null;
              note: string | null;
              color: string | null;
              tint: string | null;
              icon: string | null;
              columns: {
                label: string;
                color: string | null;
              }[];
              rows: {
                label: string;
                cells: string[];
              }[];
              items: {
                label: string;
                color: string | null;
                target: number | null;
                measure: {
                  kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
                  ids: string[];
                  over: string[];
                  value: string | null;
                  terms: {
                    id: string;
                    points: {
                      [k: string]: number | undefined;
                    };
                    steps: {
                      from: number;
                      points: number;
                    }[];
                    max: number;
                    skip: string[];
                  }[];
                };
              }[];
              measure: {
                kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
                ids: string[];
                over: string[];
                value: string | null;
                terms: {
                  id: string;
                  points: {
                    [k: string]: number | undefined;
                  };
                  steps: {
                    from: number;
                    points: number;
                  }[];
                  max: number;
                  skip: string[];
                }[];
              } | null;
              bands: {
                from: number;
                label: string;
                color: string;
              }[];
            } | null;
            initial: string | null;
            derive: {
              kind: string;
              sums: string[][];
              points: string[];
              note: string | null;
              locked: boolean;
            } | null;
            clears: string[];
            suggest: string | null;
            fills: string | null;
          }[];
          design: {
            icon: string | null;
            color: string | null;
            tint: string | null;
            badge: string | null;
            subtitle: string | null;
            style: "card" | "badge" | "panel" | "__unknown__";
            score: {
              kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
              ids: string[];
              over: string[];
              value: string | null;
              terms: {
                id: string;
                points: {
                  [k: string]: number | undefined;
                };
                steps: {
                  from: number;
                  points: number;
                }[];
                max: number;
                skip: string[];
              }[];
            } | null;
            image: string | null;
          } | null;
        };
        slots: number;
        max: number;
        min: number;
        add: string;
        remove: string;
      }[];
    } | null;
  }[];
  microplan: {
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
          tone: string | null;
        }[];
        cascadeParentId: string | null;
        min: number | null;
        max: number | null;
        step: number | null;
        unit: string | null;
        wholeNumber: boolean;
        calculation: string | null;
        defaultToday: boolean;
        allowFuture: boolean;
        minDate: string | null;
        maxDate: string | null;
        pattern: string | null;
        message: string | null;
        constraintMessage: string | null;
        appearance: string | null;
        columns: number | null;
        tone: string | null;
        icon: string | null;
        widget: {
          kind: "table" | "stats" | "meter" | "bars" | "banner" | "heading" | "__unknown__";
          title: string | null;
          note: string | null;
          color: string | null;
          tint: string | null;
          icon: string | null;
          columns: {
            label: string;
            color: string | null;
          }[];
          rows: {
            label: string;
            cells: string[];
          }[];
          items: {
            label: string;
            color: string | null;
            target: number | null;
            measure: {
              kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
              ids: string[];
              over: string[];
              value: string | null;
              terms: {
                id: string;
                points: {
                  [k: string]: number | undefined;
                };
                steps: {
                  from: number;
                  points: number;
                }[];
                max: number;
                skip: string[];
              }[];
            };
          }[];
          measure: {
            kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
            ids: string[];
            over: string[];
            value: string | null;
            terms: {
              id: string;
              points: {
                [k: string]: number | undefined;
              };
              steps: {
                from: number;
                points: number;
              }[];
              max: number;
              skip: string[];
            }[];
          } | null;
          bands: {
            from: number;
            label: string;
            color: string;
          }[];
        } | null;
        initial: string | null;
        derive: {
          kind: string;
          sums: string[][];
          points: string[];
          note: string | null;
          locked: boolean;
        } | null;
        clears: string[];
        suggest: string | null;
        fills: string | null;
      }[];
      design: {
        icon: string | null;
        color: string | null;
        tint: string | null;
        badge: string | null;
        subtitle: string | null;
        style: "card" | "badge" | "panel" | "__unknown__";
        score: {
          kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
          ids: string[];
          over: string[];
          value: string | null;
          terms: {
            id: string;
            points: {
              [k: string]: number | undefined;
            };
            steps: {
              from: number;
              points: number;
            }[];
            max: number;
            skip: string[];
          }[];
        } | null;
        image: string | null;
      } | null;
    }[];
    theme: {
      density: "compact" | "comfortable" | "spacious" | "__unknown__";
      radius: number;
      light: {
        background: string;
        foreground: string;
        card: string;
        primary: string;
        accent: string;
        headerBg: string;
        headerText: string;
        border: string;
      };
      dark: {
        background: string;
        foreground: string;
        card: string;
        primary: string;
        accent: string;
        headerBg: string;
        headerText: string;
        border: string;
      };
    } | null;
    design: {
      header: {
        from: string;
        to: string;
        ink: string;
        accent: string;
        eyebrow: string | null;
        title: string;
        subtitle: string | null;
        caption: string | null;
        image: string | null;
        imageMode: "backdrop" | "card" | "__unknown__";
        leftLogo: string | null;
        rightLogo: string | null;
        icon: string | null;
      };
      stepper: {
        kind: "numbered" | "segments" | "chips" | "__unknown__";
        done: string;
        doneInk: string;
        active: string;
        activeInk: string;
        idle: string;
        idleInk: string;
        shape: string | null;
      };
      steps: {
        label: string;
        icon: string | null;
        groups: string[];
      }[];
      watermark: string | null;
      nextLabel: string;
      nextColor: string | null;
      finishColor: string | null;
      arms: {
        group: string;
        question: string;
        on: string;
        off: string;
        detail: string | null;
        label: string;
        hint: string;
        note: string;
        sides: {
          key: string;
          label: string;
          icon: string | null;
          color: string;
          groups: string[];
          count: {
            kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
            ids: string[];
            over: string[];
            value: string | null;
            terms: {
              id: string;
              points: {
                [k: string]: number | undefined;
              };
              steps: {
                from: number;
                points: number;
              }[];
              max: number;
              skip: string[];
            }[];
          } | null;
        }[];
      } | null;
      done: {
        title: string;
        message: string;
        again: string;
        color: string;
        tint: string;
        facts: string[];
        items: {
          label: string;
          color: string | null;
          measure: {
            kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
            ids: string[];
            over: string[];
            value: string | null;
            terms: {
              id: string;
              points: {
                [k: string]: number | undefined;
              };
              steps: {
                from: number;
                points: number;
              }[];
              max: number;
              skip: string[];
            }[];
          };
        }[];
      } | null;
      repeats: {
        count: string;
        template: {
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
              tone: string | null;
            }[];
            cascadeParentId: string | null;
            min: number | null;
            max: number | null;
            step: number | null;
            unit: string | null;
            wholeNumber: boolean;
            calculation: string | null;
            defaultToday: boolean;
            allowFuture: boolean;
            minDate: string | null;
            maxDate: string | null;
            pattern: string | null;
            message: string | null;
            constraintMessage: string | null;
            appearance: string | null;
            columns: number | null;
            tone: string | null;
            icon: string | null;
            widget: {
              kind: "table" | "stats" | "meter" | "bars" | "banner" | "heading" | "__unknown__";
              title: string | null;
              note: string | null;
              color: string | null;
              tint: string | null;
              icon: string | null;
              columns: {
                label: string;
                color: string | null;
              }[];
              rows: {
                label: string;
                cells: string[];
              }[];
              items: {
                label: string;
                color: string | null;
                target: number | null;
                measure: {
                  kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
                  ids: string[];
                  over: string[];
                  value: string | null;
                  terms: {
                    id: string;
                    points: {
                      [k: string]: number | undefined;
                    };
                    steps: {
                      from: number;
                      points: number;
                    }[];
                    max: number;
                    skip: string[];
                  }[];
                };
              }[];
              measure: {
                kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
                ids: string[];
                over: string[];
                value: string | null;
                terms: {
                  id: string;
                  points: {
                    [k: string]: number | undefined;
                  };
                  steps: {
                    from: number;
                    points: number;
                  }[];
                  max: number;
                  skip: string[];
                }[];
              } | null;
              bands: {
                from: number;
                label: string;
                color: string;
              }[];
            } | null;
            initial: string | null;
            derive: {
              kind: string;
              sums: string[][];
              points: string[];
              note: string | null;
              locked: boolean;
            } | null;
            clears: string[];
            suggest: string | null;
            fills: string | null;
          }[];
          design: {
            icon: string | null;
            color: string | null;
            tint: string | null;
            badge: string | null;
            subtitle: string | null;
            style: "card" | "badge" | "panel" | "__unknown__";
            score: {
              kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
              ids: string[];
              over: string[];
              value: string | null;
              terms: {
                id: string;
                points: {
                  [k: string]: number | undefined;
                };
                steps: {
                  from: number;
                  points: number;
                }[];
                max: number;
                skip: string[];
              }[];
            } | null;
            image: string | null;
          } | null;
        };
        slots: number;
        max: number;
        min: number;
        add: string;
        remove: string;
      }[];
    } | null;
    banks: string[];
  } | null;
  syncedAt: string;
}
/** The project a joined phone works in and every form it may fill in, as the project is set up now */
export function getDeviceWorkspace(input: GetDeviceWorkspaceInput): Promise<GetDeviceWorkspaceOutput> {
  return api.post<GetDeviceWorkspaceOutput>(`/api/public/mobile/device/workspace`, input).then((data) => _knownEnums(data, {"props":{"forms":{"items":{"props":{"groups":{"items":{"props":{"questions":{"items":{"props":{"widget":{"anyOf":{"object":{"props":{"kind":{"enum":["table","stats","meter","bars","banner","heading"]},"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}},"measure":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"design":{"anyOf":{"object":{"props":{"style":{"enum":["card","badge","panel"]},"score":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"theme":{"anyOf":{"object":{"props":{"density":{"enum":["compact","comfortable","spacious"]}}}}},"design":{"anyOf":{"object":{"props":{"header":{"props":{"imageMode":{"enum":["backdrop","card"]}}},"stepper":{"props":{"kind":{"enum":["numbered","segments","chips"]}}},"arms":{"anyOf":{"object":{"props":{"sides":{"items":{"props":{"count":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"done":{"anyOf":{"object":{"props":{"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}},"repeats":{"items":{"props":{"template":{"props":{"questions":{"items":{"props":{"widget":{"anyOf":{"object":{"props":{"kind":{"enum":["table","stats","meter","bars","banner","heading"]},"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}},"measure":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"design":{"anyOf":{"object":{"props":{"style":{"enum":["card","badge","panel"]},"score":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}}}}}}}}}}},"microplan":{"anyOf":{"object":{"props":{"groups":{"items":{"props":{"questions":{"items":{"props":{"widget":{"anyOf":{"object":{"props":{"kind":{"enum":["table","stats","meter","bars","banner","heading"]},"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}},"measure":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"design":{"anyOf":{"object":{"props":{"style":{"enum":["card","badge","panel"]},"score":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"theme":{"anyOf":{"object":{"props":{"density":{"enum":["compact","comfortable","spacious"]}}}}},"design":{"anyOf":{"object":{"props":{"header":{"props":{"imageMode":{"enum":["backdrop","card"]}}},"stepper":{"props":{"kind":{"enum":["numbered","segments","chips"]}}},"arms":{"anyOf":{"object":{"props":{"sides":{"items":{"props":{"count":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"done":{"anyOf":{"object":{"props":{"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}},"repeats":{"items":{"props":{"template":{"props":{"questions":{"items":{"props":{"widget":{"anyOf":{"object":{"props":{"kind":{"enum":["table","stats","meter","bars","banner","heading"]},"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}},"measure":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"design":{"anyOf":{"object":{"props":{"style":{"enum":["card","badge","panel"]},"score":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}}}}}}}}}}}}}}) as GetDeviceWorkspaceOutput);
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
        tone: string | null;
      }[];
      cascadeParentId: string | null;
      min: number | null;
      max: number | null;
      step: number | null;
      unit: string | null;
      wholeNumber: boolean;
      calculation: string | null;
      defaultToday: boolean;
      allowFuture: boolean;
      minDate: string | null;
      maxDate: string | null;
      pattern: string | null;
      message: string | null;
      constraintMessage: string | null;
      appearance: string | null;
      columns: number | null;
      tone: string | null;
      icon: string | null;
      widget: {
        kind: "table" | "stats" | "meter" | "bars" | "banner" | "heading" | "__unknown__";
        title: string | null;
        note: string | null;
        color: string | null;
        tint: string | null;
        icon: string | null;
        columns: {
          label: string;
          color: string | null;
        }[];
        rows: {
          label: string;
          cells: string[];
        }[];
        items: {
          label: string;
          color: string | null;
          target: number | null;
          measure: {
            kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
            ids: string[];
            over: string[];
            value: string | null;
            terms: {
              id: string;
              points: {
                [k: string]: number | undefined;
              };
              steps: {
                from: number;
                points: number;
              }[];
              max: number;
              skip: string[];
            }[];
          };
        }[];
        measure: {
          kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
          ids: string[];
          over: string[];
          value: string | null;
          terms: {
            id: string;
            points: {
              [k: string]: number | undefined;
            };
            steps: {
              from: number;
              points: number;
            }[];
            max: number;
            skip: string[];
          }[];
        } | null;
        bands: {
          from: number;
          label: string;
          color: string;
        }[];
      } | null;
      initial: string | null;
      derive: {
        kind: string;
        sums: string[][];
        points: string[];
        note: string | null;
        locked: boolean;
      } | null;
      clears: string[];
      suggest: string | null;
      fills: string | null;
    }[];
    design: {
      icon: string | null;
      color: string | null;
      tint: string | null;
      badge: string | null;
      subtitle: string | null;
      style: "card" | "badge" | "panel" | "__unknown__";
      score: {
        kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
        ids: string[];
        over: string[];
        value: string | null;
        terms: {
          id: string;
          points: {
            [k: string]: number | undefined;
          };
          steps: {
            from: number;
            points: number;
          }[];
          max: number;
          skip: string[];
        }[];
      } | null;
      image: string | null;
    } | null;
  }[];
  theme: {
    density: "compact" | "comfortable" | "spacious" | "__unknown__";
    radius: number;
    light: {
      background: string;
      foreground: string;
      card: string;
      primary: string;
      accent: string;
      headerBg: string;
      headerText: string;
      border: string;
    };
    dark: {
      background: string;
      foreground: string;
      card: string;
      primary: string;
      accent: string;
      headerBg: string;
      headerText: string;
      border: string;
    };
  } | null;
  design: {
    header: {
      from: string;
      to: string;
      ink: string;
      accent: string;
      eyebrow: string | null;
      title: string;
      subtitle: string | null;
      caption: string | null;
      image: string | null;
      imageMode: "backdrop" | "card" | "__unknown__";
      leftLogo: string | null;
      rightLogo: string | null;
      icon: string | null;
    };
    stepper: {
      kind: "numbered" | "segments" | "chips" | "__unknown__";
      done: string;
      doneInk: string;
      active: string;
      activeInk: string;
      idle: string;
      idleInk: string;
      shape: string | null;
    };
    steps: {
      label: string;
      icon: string | null;
      groups: string[];
    }[];
    watermark: string | null;
    nextLabel: string;
    nextColor: string | null;
    finishColor: string | null;
    arms: {
      group: string;
      question: string;
      on: string;
      off: string;
      detail: string | null;
      label: string;
      hint: string;
      note: string;
      sides: {
        key: string;
        label: string;
        icon: string | null;
        color: string;
        groups: string[];
        count: {
          kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
          ids: string[];
          over: string[];
          value: string | null;
          terms: {
            id: string;
            points: {
              [k: string]: number | undefined;
            };
            steps: {
              from: number;
              points: number;
            }[];
            max: number;
            skip: string[];
          }[];
        } | null;
      }[];
    } | null;
    done: {
      title: string;
      message: string;
      again: string;
      color: string;
      tint: string;
      facts: string[];
      items: {
        label: string;
        color: string | null;
        measure: {
          kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
          ids: string[];
          over: string[];
          value: string | null;
          terms: {
            id: string;
            points: {
              [k: string]: number | undefined;
            };
            steps: {
              from: number;
              points: number;
            }[];
            max: number;
            skip: string[];
          }[];
        };
      }[];
    } | null;
    repeats: {
      count: string;
      template: {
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
            tone: string | null;
          }[];
          cascadeParentId: string | null;
          min: number | null;
          max: number | null;
          step: number | null;
          unit: string | null;
          wholeNumber: boolean;
          calculation: string | null;
          defaultToday: boolean;
          allowFuture: boolean;
          minDate: string | null;
          maxDate: string | null;
          pattern: string | null;
          message: string | null;
          constraintMessage: string | null;
          appearance: string | null;
          columns: number | null;
          tone: string | null;
          icon: string | null;
          widget: {
            kind: "table" | "stats" | "meter" | "bars" | "banner" | "heading" | "__unknown__";
            title: string | null;
            note: string | null;
            color: string | null;
            tint: string | null;
            icon: string | null;
            columns: {
              label: string;
              color: string | null;
            }[];
            rows: {
              label: string;
              cells: string[];
            }[];
            items: {
              label: string;
              color: string | null;
              target: number | null;
              measure: {
                kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
                ids: string[];
                over: string[];
                value: string | null;
                terms: {
                  id: string;
                  points: {
                    [k: string]: number | undefined;
                  };
                  steps: {
                    from: number;
                    points: number;
                  }[];
                  max: number;
                  skip: string[];
                }[];
              };
            }[];
            measure: {
              kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
              ids: string[];
              over: string[];
              value: string | null;
              terms: {
                id: string;
                points: {
                  [k: string]: number | undefined;
                };
                steps: {
                  from: number;
                  points: number;
                }[];
                max: number;
                skip: string[];
              }[];
            } | null;
            bands: {
              from: number;
              label: string;
              color: string;
            }[];
          } | null;
          initial: string | null;
          derive: {
            kind: string;
            sums: string[][];
            points: string[];
            note: string | null;
            locked: boolean;
          } | null;
          clears: string[];
          suggest: string | null;
          fills: string | null;
        }[];
        design: {
          icon: string | null;
          color: string | null;
          tint: string | null;
          badge: string | null;
          subtitle: string | null;
          style: "card" | "badge" | "panel" | "__unknown__";
          score: {
            kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
            ids: string[];
            over: string[];
            value: string | null;
            terms: {
              id: string;
              points: {
                [k: string]: number | undefined;
              };
              steps: {
                from: number;
                points: number;
              }[];
              max: number;
              skip: string[];
            }[];
          } | null;
          image: string | null;
        } | null;
      };
      slots: number;
      max: number;
      min: number;
      add: string;
      remove: string;
    }[];
  } | null;
}
/** One form with its sections and questions */
export function getForm(input: GetFormInput): Promise<GetFormOutput> {
  const { id, ...rest } = input;
  return api.get<GetFormOutput>(`/api/public/mobile/forms/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"groups":{"items":{"props":{"questions":{"items":{"props":{"widget":{"anyOf":{"object":{"props":{"kind":{"enum":["table","stats","meter","bars","banner","heading"]},"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}},"measure":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"design":{"anyOf":{"object":{"props":{"style":{"enum":["card","badge","panel"]},"score":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"theme":{"anyOf":{"object":{"props":{"density":{"enum":["compact","comfortable","spacious"]}}}}},"design":{"anyOf":{"object":{"props":{"header":{"props":{"imageMode":{"enum":["backdrop","card"]}}},"stepper":{"props":{"kind":{"enum":["numbered","segments","chips"]}}},"arms":{"anyOf":{"object":{"props":{"sides":{"items":{"props":{"count":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"done":{"anyOf":{"object":{"props":{"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}},"repeats":{"items":{"props":{"template":{"props":{"questions":{"items":{"props":{"widget":{"anyOf":{"object":{"props":{"kind":{"enum":["table","stats","meter","bars","banner","heading"]},"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}},"measure":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"design":{"anyOf":{"object":{"props":{"style":{"enum":["card","badge","panel"]},"score":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}}}}}}}}}}) as GetFormOutput);
}

export interface GetKoboFormInput {
  id: string;
}
export interface GetKoboFormOutput {
  id: string;
  name: string;
  detail: string | null;
  questionCount: number;
  fillable: boolean;
  reason: string | null;
  updatedAt: string;
  rows: {
    kind: string;
    type: string;
    name: string | null;
    label: string | null;
    hint: string | null;
    required: string | null;
    requiredMessage: string | null;
    relevant: string | null;
    constraint: string | null;
    constraintMessage: string | null;
    calculation: string | null;
    choiceFilter: string | null;
    repeatCount: string | null;
    appearance: string | null;
    list: string | null;
    initial: string | null;
    readOnly: boolean;
  }[];
  lists: {
    [k: string]:
      | {
          name: string;
          label: string;
          filter: {
            [k: string]: string | undefined;
          } | null;
        }[]
      | undefined;
  };
  instanceName: string | null;
  unsupported: string[];
}
/** One connected KoboToolbox checklist form with its questions, rules and choice lists, as KoboCollect would download it */
export function getKoboForm(input: GetKoboFormInput): Promise<GetKoboFormOutput> {
  const { id, ...rest } = input;
  return api.get<GetKoboFormOutput>(`/api/public/mobile/kobo/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetLivelihoodPathwayInput {
  id: string;
}
export interface GetLivelihoodPathwayOutput {
  id: string;
  projectId: string;
  fullName: string;
  caseId: string;
  residence: {
    state: string;
    lga: string;
    ward: string;
    community: string;
  };
  status: string | null;
  reason: string | null;
  assessment: {
    id: string;
    assessedOn: string;
    vulnerability: number;
    readiness: number;
    band: string | null;
    bandLabel: string | null;
    package: string | null;
    answers: {
      [k: string]: string | undefined;
    };
  } | null;
  verification: {
    id: string;
    visitDate: string;
    findingLabel: string;
    recommendationLabel: string | null;
    observedScore: number | null;
    verifierName: string | null;
  } | null;
  predicted: number;
  stages: {
    stage: string;
    count: number;
    lastDate: string | null;
  }[];
  percent: number;
  nextStage: string | null;
  owed: string[];
}
/** One person's Graduation pathway: their step, latest assessment and home verification, and each delivery stage */
export function getLivelihoodPathway(input: GetLivelihoodPathwayInput): Promise<GetLivelihoodPathwayOutput> {
  const { id, ...rest } = input;
  return api.get<GetLivelihoodPathwayOutput>(`/api/public/mobile/livelihood/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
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
        tone: string | null;
      }[];
      cascadeParentId: string | null;
      min: number | null;
      max: number | null;
      step: number | null;
      unit: string | null;
      wholeNumber: boolean;
      calculation: string | null;
      defaultToday: boolean;
      allowFuture: boolean;
      minDate: string | null;
      maxDate: string | null;
      pattern: string | null;
      message: string | null;
      constraintMessage: string | null;
      appearance: string | null;
      columns: number | null;
      tone: string | null;
      icon: string | null;
      widget: {
        kind: "table" | "stats" | "meter" | "bars" | "banner" | "heading" | "__unknown__";
        title: string | null;
        note: string | null;
        color: string | null;
        tint: string | null;
        icon: string | null;
        columns: {
          label: string;
          color: string | null;
        }[];
        rows: {
          label: string;
          cells: string[];
        }[];
        items: {
          label: string;
          color: string | null;
          target: number | null;
          measure: {
            kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
            ids: string[];
            over: string[];
            value: string | null;
            terms: {
              id: string;
              points: {
                [k: string]: number | undefined;
              };
              steps: {
                from: number;
                points: number;
              }[];
              max: number;
              skip: string[];
            }[];
          };
        }[];
        measure: {
          kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
          ids: string[];
          over: string[];
          value: string | null;
          terms: {
            id: string;
            points: {
              [k: string]: number | undefined;
            };
            steps: {
              from: number;
              points: number;
            }[];
            max: number;
            skip: string[];
          }[];
        } | null;
        bands: {
          from: number;
          label: string;
          color: string;
        }[];
      } | null;
      initial: string | null;
      derive: {
        kind: string;
        sums: string[][];
        points: string[];
        note: string | null;
        locked: boolean;
      } | null;
      clears: string[];
      suggest: string | null;
      fills: string | null;
    }[];
    design: {
      icon: string | null;
      color: string | null;
      tint: string | null;
      badge: string | null;
      subtitle: string | null;
      style: "card" | "badge" | "panel" | "__unknown__";
      score: {
        kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
        ids: string[];
        over: string[];
        value: string | null;
        terms: {
          id: string;
          points: {
            [k: string]: number | undefined;
          };
          steps: {
            from: number;
            points: number;
          }[];
          max: number;
          skip: string[];
        }[];
      } | null;
      image: string | null;
    } | null;
  }[];
  theme: {
    density: "compact" | "comfortable" | "spacious" | "__unknown__";
    radius: number;
    light: {
      background: string;
      foreground: string;
      card: string;
      primary: string;
      accent: string;
      headerBg: string;
      headerText: string;
      border: string;
    };
    dark: {
      background: string;
      foreground: string;
      card: string;
      primary: string;
      accent: string;
      headerBg: string;
      headerText: string;
      border: string;
    };
  } | null;
  design: {
    header: {
      from: string;
      to: string;
      ink: string;
      accent: string;
      eyebrow: string | null;
      title: string;
      subtitle: string | null;
      caption: string | null;
      image: string | null;
      imageMode: "backdrop" | "card" | "__unknown__";
      leftLogo: string | null;
      rightLogo: string | null;
      icon: string | null;
    };
    stepper: {
      kind: "numbered" | "segments" | "chips" | "__unknown__";
      done: string;
      doneInk: string;
      active: string;
      activeInk: string;
      idle: string;
      idleInk: string;
      shape: string | null;
    };
    steps: {
      label: string;
      icon: string | null;
      groups: string[];
    }[];
    watermark: string | null;
    nextLabel: string;
    nextColor: string | null;
    finishColor: string | null;
    arms: {
      group: string;
      question: string;
      on: string;
      off: string;
      detail: string | null;
      label: string;
      hint: string;
      note: string;
      sides: {
        key: string;
        label: string;
        icon: string | null;
        color: string;
        groups: string[];
        count: {
          kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
          ids: string[];
          over: string[];
          value: string | null;
          terms: {
            id: string;
            points: {
              [k: string]: number | undefined;
            };
            steps: {
              from: number;
              points: number;
            }[];
            max: number;
            skip: string[];
          }[];
        } | null;
      }[];
    } | null;
    done: {
      title: string;
      message: string;
      again: string;
      color: string;
      tint: string;
      facts: string[];
      items: {
        label: string;
        color: string | null;
        measure: {
          kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
          ids: string[];
          over: string[];
          value: string | null;
          terms: {
            id: string;
            points: {
              [k: string]: number | undefined;
            };
            steps: {
              from: number;
              points: number;
            }[];
            max: number;
            skip: string[];
          }[];
        };
      }[];
    } | null;
    repeats: {
      count: string;
      template: {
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
            tone: string | null;
          }[];
          cascadeParentId: string | null;
          min: number | null;
          max: number | null;
          step: number | null;
          unit: string | null;
          wholeNumber: boolean;
          calculation: string | null;
          defaultToday: boolean;
          allowFuture: boolean;
          minDate: string | null;
          maxDate: string | null;
          pattern: string | null;
          message: string | null;
          constraintMessage: string | null;
          appearance: string | null;
          columns: number | null;
          tone: string | null;
          icon: string | null;
          widget: {
            kind: "table" | "stats" | "meter" | "bars" | "banner" | "heading" | "__unknown__";
            title: string | null;
            note: string | null;
            color: string | null;
            tint: string | null;
            icon: string | null;
            columns: {
              label: string;
              color: string | null;
            }[];
            rows: {
              label: string;
              cells: string[];
            }[];
            items: {
              label: string;
              color: string | null;
              target: number | null;
              measure: {
                kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
                ids: string[];
                over: string[];
                value: string | null;
                terms: {
                  id: string;
                  points: {
                    [k: string]: number | undefined;
                  };
                  steps: {
                    from: number;
                    points: number;
                  }[];
                  max: number;
                  skip: string[];
                }[];
              };
            }[];
            measure: {
              kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
              ids: string[];
              over: string[];
              value: string | null;
              terms: {
                id: string;
                points: {
                  [k: string]: number | undefined;
                };
                steps: {
                  from: number;
                  points: number;
                }[];
                max: number;
                skip: string[];
              }[];
            } | null;
            bands: {
              from: number;
              label: string;
              color: string;
            }[];
          } | null;
          initial: string | null;
          derive: {
            kind: string;
            sums: string[][];
            points: string[];
            note: string | null;
            locked: boolean;
          } | null;
          clears: string[];
          suggest: string | null;
          fills: string | null;
        }[];
        design: {
          icon: string | null;
          color: string | null;
          tint: string | null;
          badge: string | null;
          subtitle: string | null;
          style: "card" | "badge" | "panel" | "__unknown__";
          score: {
            kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
            ids: string[];
            over: string[];
            value: string | null;
            terms: {
              id: string;
              points: {
                [k: string]: number | undefined;
              };
              steps: {
                from: number;
                points: number;
              }[];
              max: number;
              skip: string[];
            }[];
          } | null;
          image: string | null;
        } | null;
      };
      slots: number;
      max: number;
      min: number;
      add: string;
      remove: string;
    }[];
  } | null;
  banks: string[];
}
/** The Geospatial Microplanning form for one project, with the places the project works in */
export function getMicroplanForm(input: GetMicroplanFormInput): Promise<GetMicroplanFormOutput> {
  const { projectId, ...rest } = input;
  return api.get<GetMicroplanFormOutput>(`/api/public/mobile/microplan/${encodeURIComponent(String(projectId))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"groups":{"items":{"props":{"questions":{"items":{"props":{"widget":{"anyOf":{"object":{"props":{"kind":{"enum":["table","stats","meter","bars","banner","heading"]},"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}},"measure":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"design":{"anyOf":{"object":{"props":{"style":{"enum":["card","badge","panel"]},"score":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"theme":{"anyOf":{"object":{"props":{"density":{"enum":["compact","comfortable","spacious"]}}}}},"design":{"anyOf":{"object":{"props":{"header":{"props":{"imageMode":{"enum":["backdrop","card"]}}},"stepper":{"props":{"kind":{"enum":["numbered","segments","chips"]}}},"arms":{"anyOf":{"object":{"props":{"sides":{"items":{"props":{"count":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"done":{"anyOf":{"object":{"props":{"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}},"repeats":{"items":{"props":{"template":{"props":{"questions":{"items":{"props":{"widget":{"anyOf":{"object":{"props":{"kind":{"enum":["table","stats","meter","bars","banner","heading"]},"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}},"measure":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"design":{"anyOf":{"object":{"props":{"style":{"enum":["card","badge","panel"]},"score":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}}}}}}}}}}) as GetMicroplanFormOutput);
}

export interface GetMicroplanWardPlacesInput {
  state: string;
  lga: string;
  ward: string;
}
export interface GetMicroplanWardPlacesOutput {
  facilities: {
    name: string;
    lat: number | null;
    lng: number | null;
  }[];
  settlements: {
    name: string;
    lat: number | null;
    lng: number | null;
  }[];
}
/** The facilities and settlements the national GRID3 lists hold for one ward, to pick from in the Geospatial Microplanning form */
export function getMicroplanWardPlaces(input: GetMicroplanWardPlacesInput): Promise<GetMicroplanWardPlacesOutput> {
  return api.get<GetMicroplanWardPlacesOutput>(`/api/public/mobile/microplan/places` + "?input=" + encodeURIComponent(JSON.stringify(input)));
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

export interface GetPlacesOutput {
  version: string;
  states: {
    [k: string]:
      | {
          [k: string]: string[] | undefined;
        }
      | undefined;
  };
}
/** The national State, LGA and Ward registry the web app uses, kept on the phone so place lists work without signal */
export function getPlaces(): Promise<GetPlacesOutput> {
  return api.get<GetPlacesOutput>(`/api/public/mobile/places`);
}

export interface GetQuizInput {
  id: string;
  device?: string;
}
export interface GetQuizOutput {
  id: string;
  title: string;
  description: string | null;
  projectId: string | null;
  projectName: string;
  kind: "app" | "kobo" | "__unknown__";
  questionCount: number;
  timeLimitMinutes: number | null;
  passingScore: number;
  test: "pre_test" | "post_test" | "__unknown__";
  state: "open" | "done" | "closed" | "unavailable" | "__unknown__";
  note: string | null;
  pre: {
    score: number;
    total: number;
    percentage: number;
    completedAt: string | null;
  } | null;
  post: {
    score: number;
    total: number;
    percentage: number;
    completedAt: string | null;
  } | null;
  questions: {
    id: string;
    text: string;
    section: string | null;
    kind: "one" | "many" | "number" | "__unknown__";
    options: {
      value: string;
      label: string;
    }[];
  }[];
  sections: {
    code: string;
    label: string;
    count: number;
  }[];
  participants: string[];
  participant: string | null;
  taken: string[];
  delivery: {
    pre_test: {
      kobo: "sent" | "waiting" | "__unknown__";
      note: string | null;
    } | null;
    post_test: {
      kobo: "sent" | "waiting" | "__unknown__";
      note: string | null;
    } | null;
  };
  result: {
    attemptId: string;
    test: "pre_test" | "post_test" | "__unknown__";
    score: number;
    total: number;
    percentage: number;
    passed: boolean;
    passingScore: number;
    message: string;
    completedAt: string | null;
    already: boolean;
    pre: {
      score: number;
      total: number;
      percentage: number;
      completedAt: string | null;
    } | null;
    post: {
      score: number;
      total: number;
      percentage: number;
      completedAt: string | null;
    } | null;
    kobo: "sent" | "waiting" | "__unknown__" | null;
    koboNote: string | null;
    training: {
      code: string;
      title: string;
      indicator: string;
      result: string | null;
      kind: "count" | "percent" | "points" | "narrative" | "__unknown__";
      value: number | null;
      valueText: string;
      label: string;
      targetText: string | null;
      progress: number | null;
      reached: boolean;
      story: string;
      yours: string;
      people: number;
      updatedAt: string | null;
    } | null;
  } | null;
}
/** One quiz with its questions and choices, never the correct answers, and the caller's own result when there is one */
export function getQuiz(input: GetQuizInput): Promise<GetQuizOutput> {
  const { id, ...rest } = input;
  return api.get<GetQuizOutput>(`/api/public/mobile/quizzes/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"kind":{"enum":["app","kobo"]},"test":{"enum":["pre_test","post_test"]},"state":{"enum":["open","done","closed","unavailable"]},"questions":{"items":{"props":{"kind":{"enum":["one","many","number"]}}}},"delivery":{"props":{"pre_test":{"anyOf":{"object":{"props":{"kobo":{"enum":["sent","waiting"]}}}}},"post_test":{"anyOf":{"object":{"props":{"kobo":{"enum":["sent","waiting"]}}}}}}},"result":{"anyOf":{"object":{"props":{"test":{"enum":["pre_test","post_test"]},"kobo":{"anyOf":{"string":{"enum":["sent","waiting"]}}},"training":{"anyOf":{"object":{"props":{"kind":{"enum":["count","percent","points","narrative"]}}}}}}}}}}}) as GetQuizOutput);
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
        tone: string | null;
      }[];
      cascadeParentId: string | null;
      min: number | null;
      max: number | null;
      step: number | null;
      unit: string | null;
      wholeNumber: boolean;
      calculation: string | null;
      defaultToday: boolean;
      allowFuture: boolean;
      minDate: string | null;
      maxDate: string | null;
      pattern: string | null;
      message: string | null;
      constraintMessage: string | null;
      appearance: string | null;
      columns: number | null;
      tone: string | null;
      icon: string | null;
      widget: {
        kind: "table" | "stats" | "meter" | "bars" | "banner" | "heading" | "__unknown__";
        title: string | null;
        note: string | null;
        color: string | null;
        tint: string | null;
        icon: string | null;
        columns: {
          label: string;
          color: string | null;
        }[];
        rows: {
          label: string;
          cells: string[];
        }[];
        items: {
          label: string;
          color: string | null;
          target: number | null;
          measure: {
            kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
            ids: string[];
            over: string[];
            value: string | null;
            terms: {
              id: string;
              points: {
                [k: string]: number | undefined;
              };
              steps: {
                from: number;
                points: number;
              }[];
              max: number;
              skip: string[];
            }[];
          };
        }[];
        measure: {
          kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
          ids: string[];
          over: string[];
          value: string | null;
          terms: {
            id: string;
            points: {
              [k: string]: number | undefined;
            };
            steps: {
              from: number;
              points: number;
            }[];
            max: number;
            skip: string[];
          }[];
        } | null;
        bands: {
          from: number;
          label: string;
          color: string;
        }[];
      } | null;
      initial: string | null;
      derive: {
        kind: string;
        sums: string[][];
        points: string[];
        note: string | null;
        locked: boolean;
      } | null;
      clears: string[];
      suggest: string | null;
      fills: string | null;
    }[];
    documents?: boolean;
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
        tone: string | null;
      }[];
      cascadeParentId: string | null;
      min: number | null;
      max: number | null;
      step: number | null;
      unit: string | null;
      wholeNumber: boolean;
      calculation: string | null;
      defaultToday: boolean;
      allowFuture: boolean;
      minDate: string | null;
      maxDate: string | null;
      pattern: string | null;
      message: string | null;
      constraintMessage: string | null;
      appearance: string | null;
      columns: number | null;
      tone: string | null;
      icon: string | null;
      widget: {
        kind: "table" | "stats" | "meter" | "bars" | "banner" | "heading" | "__unknown__";
        title: string | null;
        note: string | null;
        color: string | null;
        tint: string | null;
        icon: string | null;
        columns: {
          label: string;
          color: string | null;
        }[];
        rows: {
          label: string;
          cells: string[];
        }[];
        items: {
          label: string;
          color: string | null;
          target: number | null;
          measure: {
            kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
            ids: string[];
            over: string[];
            value: string | null;
            terms: {
              id: string;
              points: {
                [k: string]: number | undefined;
              };
              steps: {
                from: number;
                points: number;
              }[];
              max: number;
              skip: string[];
            }[];
          };
        }[];
        measure: {
          kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
          ids: string[];
          over: string[];
          value: string | null;
          terms: {
            id: string;
            points: {
              [k: string]: number | undefined;
            };
            steps: {
              from: number;
              points: number;
            }[];
            max: number;
            skip: string[];
          }[];
        } | null;
        bands: {
          from: number;
          label: string;
          color: string;
        }[];
      } | null;
      initial: string | null;
      derive: {
        kind: string;
        sums: string[][];
        points: string[];
        note: string | null;
        locked: boolean;
      } | null;
      clears: string[];
      suggest: string | null;
      fills: string | null;
    }[];
  }[];
  access?: {
    viewRecords: boolean;
    register: boolean;
    recordService: boolean;
    workLists: boolean;
    documentFollowUp: boolean;
    caseSearch: boolean;
    registerCdd?: boolean;
    refer?: boolean;
    assessLivelihood?: boolean;
    verifyLivelihood?: boolean;
    manageLivelihood?: boolean;
  };
  referral?: {
    reasons: string[];
    urgencies: {
      value: string;
      label: string;
    }[];
    facilities: {
      id: string;
      name: string;
      detail: string | null;
    }[];
    areas: {
      key: string;
      label: string;
    }[];
    areaRequired: boolean;
  };
  registration?: {
    facilities: {
      id: string;
      name: string;
    }[];
    facilityRequired: boolean;
  };
  livelihood?: {
    componentKey: string;
    componentLabel: string;
    access: {
      assess: boolean;
      verify: boolean;
      manage: boolean;
      recordStage: boolean;
    };
    stages: string[];
    sections: {
      title: string;
      intro: string;
      fields: {
        name: string;
        label: string;
        hint: string | null;
        type: string;
        options: {
          value: string;
          label: string;
        }[];
      }[];
    }[];
    observations: {
      name: string;
      label: string;
      hint: string | null;
      options: {
        value: string;
        label: string;
        weight: number;
      }[];
    }[];
    findings: {
      value: string;
      label: string;
    }[];
    recommendations: {
      value: string;
      label: string;
    }[];
    verifierRoles: {
      value: string;
      label: string;
    }[];
    minObservations: number;
  };
  documents?: {
    componentKey: string;
    services: string[];
    accept: {
      [k: string]: string[] | undefined;
    };
    attestations: {
      id: string;
      text: string;
    }[];
    statement: string;
    givers: {
      value: string;
      label: string;
    }[];
    modes: {
      value: string;
      label: string;
      witness: boolean;
    }[];
    maxFiles: number;
    maxFileBytes: number;
  };
}
/** How Beneficiary Records is set up for one project: registration sections, programme areas and statuses */
export function getRecordsSetup(input: GetRecordsSetupInput): Promise<GetRecordsSetupOutput> {
  return api.get<GetRecordsSetupOutput>(`/api/public/mobile/record-setup` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"components":{"items":{"props":{"questions":{"items":{"props":{"widget":{"anyOf":{"object":{"props":{"kind":{"enum":["table","stats","meter","bars","banner","heading"]},"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}},"measure":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}}}}},"sections":{"items":{"props":{"questions":{"items":{"props":{"widget":{"anyOf":{"object":{"props":{"kind":{"enum":["table","stats","meter","bars","banner","heading"]},"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}},"measure":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}}}}}}}) as GetRecordsSetupOutput);
}

export interface GetSpecialFormInput {
  id: string;
}
export interface GetSpecialFormOutput {
  id: string;
  code: string;
  projectId: string;
  projectName: string;
  name: string;
  description: string | null;
  questionCount: number;
  updatedAt: string;
  requireLocation: boolean;
  theme: {
    density: "compact" | "comfortable" | "spacious" | "__unknown__";
    radius: number;
    light: {
      background: string;
      foreground: string;
      card: string;
      primary: string;
      accent: string;
      headerBg: string;
      headerText: string;
      border: string;
    };
    dark: {
      background: string;
      foreground: string;
      card: string;
      primary: string;
      accent: string;
      headerBg: string;
      headerText: string;
      border: string;
    };
  } | null;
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
        tone: string | null;
      }[];
      cascadeParentId: string | null;
      min: number | null;
      max: number | null;
      step: number | null;
      unit: string | null;
      wholeNumber: boolean;
      calculation: string | null;
      defaultToday: boolean;
      allowFuture: boolean;
      minDate: string | null;
      maxDate: string | null;
      pattern: string | null;
      message: string | null;
      constraintMessage: string | null;
      appearance: string | null;
      columns: number | null;
      tone: string | null;
      icon: string | null;
      widget: {
        kind: "table" | "stats" | "meter" | "bars" | "banner" | "heading" | "__unknown__";
        title: string | null;
        note: string | null;
        color: string | null;
        tint: string | null;
        icon: string | null;
        columns: {
          label: string;
          color: string | null;
        }[];
        rows: {
          label: string;
          cells: string[];
        }[];
        items: {
          label: string;
          color: string | null;
          target: number | null;
          measure: {
            kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
            ids: string[];
            over: string[];
            value: string | null;
            terms: {
              id: string;
              points: {
                [k: string]: number | undefined;
              };
              steps: {
                from: number;
                points: number;
              }[];
              max: number;
              skip: string[];
            }[];
          };
        }[];
        measure: {
          kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
          ids: string[];
          over: string[];
          value: string | null;
          terms: {
            id: string;
            points: {
              [k: string]: number | undefined;
            };
            steps: {
              from: number;
              points: number;
            }[];
            max: number;
            skip: string[];
          }[];
        } | null;
        bands: {
          from: number;
          label: string;
          color: string;
        }[];
      } | null;
      initial: string | null;
      derive: {
        kind: string;
        sums: string[][];
        points: string[];
        note: string | null;
        locked: boolean;
      } | null;
      clears: string[];
      suggest: string | null;
      fills: string | null;
    }[];
    design: {
      icon: string | null;
      color: string | null;
      tint: string | null;
      badge: string | null;
      subtitle: string | null;
      style: "card" | "badge" | "panel" | "__unknown__";
      score: {
        kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
        ids: string[];
        over: string[];
        value: string | null;
        terms: {
          id: string;
          points: {
            [k: string]: number | undefined;
          };
          steps: {
            from: number;
            points: number;
          }[];
          max: number;
          skip: string[];
        }[];
      } | null;
      image: string | null;
    } | null;
  }[];
  design: {
    header: {
      from: string;
      to: string;
      ink: string;
      accent: string;
      eyebrow: string | null;
      title: string;
      subtitle: string | null;
      caption: string | null;
      image: string | null;
      imageMode: "backdrop" | "card" | "__unknown__";
      leftLogo: string | null;
      rightLogo: string | null;
      icon: string | null;
    };
    stepper: {
      kind: "numbered" | "segments" | "chips" | "__unknown__";
      done: string;
      doneInk: string;
      active: string;
      activeInk: string;
      idle: string;
      idleInk: string;
      shape: string | null;
    };
    steps: {
      label: string;
      icon: string | null;
      groups: string[];
    }[];
    watermark: string | null;
    nextLabel: string;
    nextColor: string | null;
    finishColor: string | null;
    arms: {
      group: string;
      question: string;
      on: string;
      off: string;
      detail: string | null;
      label: string;
      hint: string;
      note: string;
      sides: {
        key: string;
        label: string;
        icon: string | null;
        color: string;
        groups: string[];
        count: {
          kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
          ids: string[];
          over: string[];
          value: string | null;
          terms: {
            id: string;
            points: {
              [k: string]: number | undefined;
            };
            steps: {
              from: number;
              points: number;
            }[];
            max: number;
            skip: string[];
          }[];
        } | null;
      }[];
    } | null;
    done: {
      title: string;
      message: string;
      again: string;
      color: string;
      tint: string;
      facts: string[];
      items: {
        label: string;
        color: string | null;
        measure: {
          kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
          ids: string[];
          over: string[];
          value: string | null;
          terms: {
            id: string;
            points: {
              [k: string]: number | undefined;
            };
            steps: {
              from: number;
              points: number;
            }[];
            max: number;
            skip: string[];
          }[];
        };
      }[];
    } | null;
    repeats: {
      count: string;
      template: {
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
            tone: string | null;
          }[];
          cascadeParentId: string | null;
          min: number | null;
          max: number | null;
          step: number | null;
          unit: string | null;
          wholeNumber: boolean;
          calculation: string | null;
          defaultToday: boolean;
          allowFuture: boolean;
          minDate: string | null;
          maxDate: string | null;
          pattern: string | null;
          message: string | null;
          constraintMessage: string | null;
          appearance: string | null;
          columns: number | null;
          tone: string | null;
          icon: string | null;
          widget: {
            kind: "table" | "stats" | "meter" | "bars" | "banner" | "heading" | "__unknown__";
            title: string | null;
            note: string | null;
            color: string | null;
            tint: string | null;
            icon: string | null;
            columns: {
              label: string;
              color: string | null;
            }[];
            rows: {
              label: string;
              cells: string[];
            }[];
            items: {
              label: string;
              color: string | null;
              target: number | null;
              measure: {
                kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
                ids: string[];
                over: string[];
                value: string | null;
                terms: {
                  id: string;
                  points: {
                    [k: string]: number | undefined;
                  };
                  steps: {
                    from: number;
                    points: number;
                  }[];
                  max: number;
                  skip: string[];
                }[];
              };
            }[];
            measure: {
              kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
              ids: string[];
              over: string[];
              value: string | null;
              terms: {
                id: string;
                points: {
                  [k: string]: number | undefined;
                };
                steps: {
                  from: number;
                  points: number;
                }[];
                max: number;
                skip: string[];
              }[];
            } | null;
            bands: {
              from: number;
              label: string;
              color: string;
            }[];
          } | null;
          initial: string | null;
          derive: {
            kind: string;
            sums: string[][];
            points: string[];
            note: string | null;
            locked: boolean;
          } | null;
          clears: string[];
          suggest: string | null;
          fills: string | null;
        }[];
        design: {
          icon: string | null;
          color: string | null;
          tint: string | null;
          badge: string | null;
          subtitle: string | null;
          style: "card" | "badge" | "panel" | "__unknown__";
          score: {
            kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
            ids: string[];
            over: string[];
            value: string | null;
            terms: {
              id: string;
              points: {
                [k: string]: number | undefined;
              };
              steps: {
                from: number;
                points: number;
              }[];
              max: number;
              skip: string[];
            }[];
          } | null;
          image: string | null;
        } | null;
      };
      slots: number;
      max: number;
      min: number;
      add: string;
      remove: string;
    }[];
  } | null;
}
/** One purpose-built form with its questions and the choices this account may pick from */
export function getSpecialForm(input: GetSpecialFormInput): Promise<GetSpecialFormOutput> {
  const { id, ...rest } = input;
  return api.get<GetSpecialFormOutput>(`/api/public/mobile/special/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"theme":{"anyOf":{"object":{"props":{"density":{"enum":["compact","comfortable","spacious"]}}}}},"groups":{"items":{"props":{"questions":{"items":{"props":{"widget":{"anyOf":{"object":{"props":{"kind":{"enum":["table","stats","meter","bars","banner","heading"]},"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}},"measure":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"design":{"anyOf":{"object":{"props":{"style":{"enum":["card","badge","panel"]},"score":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"design":{"anyOf":{"object":{"props":{"header":{"props":{"imageMode":{"enum":["backdrop","card"]}}},"stepper":{"props":{"kind":{"enum":["numbered","segments","chips"]}}},"arms":{"anyOf":{"object":{"props":{"sides":{"items":{"props":{"count":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"done":{"anyOf":{"object":{"props":{"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}},"repeats":{"items":{"props":{"template":{"props":{"questions":{"items":{"props":{"widget":{"anyOf":{"object":{"props":{"kind":{"enum":["table","stats","meter","bars","banner","heading"]},"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}},"measure":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"design":{"anyOf":{"object":{"props":{"style":{"enum":["card","badge","panel"]},"score":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}}}}}}}}}}) as GetSpecialFormOutput);
}

export interface JoinProjectInput {
  code: string;
  pin?: string;
  label: string;
  deviceId: string;
}
export interface JoinProjectOutput {
  token: string;
  workspace: {
    project: {
      id: string;
      name: string;
    };
    label: string;
    access: {
      forms: boolean;
      cases: boolean;
      seeclear: boolean;
      microplanning: boolean;
      eyeReporting: boolean;
    };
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
            tone: string | null;
          }[];
          cascadeParentId: string | null;
          min: number | null;
          max: number | null;
          step: number | null;
          unit: string | null;
          wholeNumber: boolean;
          calculation: string | null;
          defaultToday: boolean;
          allowFuture: boolean;
          minDate: string | null;
          maxDate: string | null;
          pattern: string | null;
          message: string | null;
          constraintMessage: string | null;
          appearance: string | null;
          columns: number | null;
          tone: string | null;
          icon: string | null;
          widget: {
            kind: "table" | "stats" | "meter" | "bars" | "banner" | "heading" | "__unknown__";
            title: string | null;
            note: string | null;
            color: string | null;
            tint: string | null;
            icon: string | null;
            columns: {
              label: string;
              color: string | null;
            }[];
            rows: {
              label: string;
              cells: string[];
            }[];
            items: {
              label: string;
              color: string | null;
              target: number | null;
              measure: {
                kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
                ids: string[];
                over: string[];
                value: string | null;
                terms: {
                  id: string;
                  points: {
                    [k: string]: number | undefined;
                  };
                  steps: {
                    from: number;
                    points: number;
                  }[];
                  max: number;
                  skip: string[];
                }[];
              };
            }[];
            measure: {
              kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
              ids: string[];
              over: string[];
              value: string | null;
              terms: {
                id: string;
                points: {
                  [k: string]: number | undefined;
                };
                steps: {
                  from: number;
                  points: number;
                }[];
                max: number;
                skip: string[];
              }[];
            } | null;
            bands: {
              from: number;
              label: string;
              color: string;
            }[];
          } | null;
          initial: string | null;
          derive: {
            kind: string;
            sums: string[][];
            points: string[];
            note: string | null;
            locked: boolean;
          } | null;
          clears: string[];
          suggest: string | null;
          fills: string | null;
        }[];
        design: {
          icon: string | null;
          color: string | null;
          tint: string | null;
          badge: string | null;
          subtitle: string | null;
          style: "card" | "badge" | "panel" | "__unknown__";
          score: {
            kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
            ids: string[];
            over: string[];
            value: string | null;
            terms: {
              id: string;
              points: {
                [k: string]: number | undefined;
              };
              steps: {
                from: number;
                points: number;
              }[];
              max: number;
              skip: string[];
            }[];
          } | null;
          image: string | null;
        } | null;
      }[];
      theme: {
        density: "compact" | "comfortable" | "spacious" | "__unknown__";
        radius: number;
        light: {
          background: string;
          foreground: string;
          card: string;
          primary: string;
          accent: string;
          headerBg: string;
          headerText: string;
          border: string;
        };
        dark: {
          background: string;
          foreground: string;
          card: string;
          primary: string;
          accent: string;
          headerBg: string;
          headerText: string;
          border: string;
        };
      } | null;
      design: {
        header: {
          from: string;
          to: string;
          ink: string;
          accent: string;
          eyebrow: string | null;
          title: string;
          subtitle: string | null;
          caption: string | null;
          image: string | null;
          imageMode: "backdrop" | "card" | "__unknown__";
          leftLogo: string | null;
          rightLogo: string | null;
          icon: string | null;
        };
        stepper: {
          kind: "numbered" | "segments" | "chips" | "__unknown__";
          done: string;
          doneInk: string;
          active: string;
          activeInk: string;
          idle: string;
          idleInk: string;
          shape: string | null;
        };
        steps: {
          label: string;
          icon: string | null;
          groups: string[];
        }[];
        watermark: string | null;
        nextLabel: string;
        nextColor: string | null;
        finishColor: string | null;
        arms: {
          group: string;
          question: string;
          on: string;
          off: string;
          detail: string | null;
          label: string;
          hint: string;
          note: string;
          sides: {
            key: string;
            label: string;
            icon: string | null;
            color: string;
            groups: string[];
            count: {
              kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
              ids: string[];
              over: string[];
              value: string | null;
              terms: {
                id: string;
                points: {
                  [k: string]: number | undefined;
                };
                steps: {
                  from: number;
                  points: number;
                }[];
                max: number;
                skip: string[];
              }[];
            } | null;
          }[];
        } | null;
        done: {
          title: string;
          message: string;
          again: string;
          color: string;
          tint: string;
          facts: string[];
          items: {
            label: string;
            color: string | null;
            measure: {
              kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
              ids: string[];
              over: string[];
              value: string | null;
              terms: {
                id: string;
                points: {
                  [k: string]: number | undefined;
                };
                steps: {
                  from: number;
                  points: number;
                }[];
                max: number;
                skip: string[];
              }[];
            };
          }[];
        } | null;
        repeats: {
          count: string;
          template: {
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
                tone: string | null;
              }[];
              cascadeParentId: string | null;
              min: number | null;
              max: number | null;
              step: number | null;
              unit: string | null;
              wholeNumber: boolean;
              calculation: string | null;
              defaultToday: boolean;
              allowFuture: boolean;
              minDate: string | null;
              maxDate: string | null;
              pattern: string | null;
              message: string | null;
              constraintMessage: string | null;
              appearance: string | null;
              columns: number | null;
              tone: string | null;
              icon: string | null;
              widget: {
                kind: "table" | "stats" | "meter" | "bars" | "banner" | "heading" | "__unknown__";
                title: string | null;
                note: string | null;
                color: string | null;
                tint: string | null;
                icon: string | null;
                columns: {
                  label: string;
                  color: string | null;
                }[];
                rows: {
                  label: string;
                  cells: string[];
                }[];
                items: {
                  label: string;
                  color: string | null;
                  target: number | null;
                  measure: {
                    kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
                    ids: string[];
                    over: string[];
                    value: string | null;
                    terms: {
                      id: string;
                      points: {
                        [k: string]: number | undefined;
                      };
                      steps: {
                        from: number;
                        points: number;
                      }[];
                      max: number;
                      skip: string[];
                    }[];
                  };
                }[];
                measure: {
                  kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
                  ids: string[];
                  over: string[];
                  value: string | null;
                  terms: {
                    id: string;
                    points: {
                      [k: string]: number | undefined;
                    };
                    steps: {
                      from: number;
                      points: number;
                    }[];
                    max: number;
                    skip: string[];
                  }[];
                } | null;
                bands: {
                  from: number;
                  label: string;
                  color: string;
                }[];
              } | null;
              initial: string | null;
              derive: {
                kind: string;
                sums: string[][];
                points: string[];
                note: string | null;
                locked: boolean;
              } | null;
              clears: string[];
              suggest: string | null;
              fills: string | null;
            }[];
            design: {
              icon: string | null;
              color: string | null;
              tint: string | null;
              badge: string | null;
              subtitle: string | null;
              style: "card" | "badge" | "panel" | "__unknown__";
              score: {
                kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
                ids: string[];
                over: string[];
                value: string | null;
                terms: {
                  id: string;
                  points: {
                    [k: string]: number | undefined;
                  };
                  steps: {
                    from: number;
                    points: number;
                  }[];
                  max: number;
                  skip: string[];
                }[];
              } | null;
              image: string | null;
            } | null;
          };
          slots: number;
          max: number;
          min: number;
          add: string;
          remove: string;
        }[];
      } | null;
    }[];
    microplan: {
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
            tone: string | null;
          }[];
          cascadeParentId: string | null;
          min: number | null;
          max: number | null;
          step: number | null;
          unit: string | null;
          wholeNumber: boolean;
          calculation: string | null;
          defaultToday: boolean;
          allowFuture: boolean;
          minDate: string | null;
          maxDate: string | null;
          pattern: string | null;
          message: string | null;
          constraintMessage: string | null;
          appearance: string | null;
          columns: number | null;
          tone: string | null;
          icon: string | null;
          widget: {
            kind: "table" | "stats" | "meter" | "bars" | "banner" | "heading" | "__unknown__";
            title: string | null;
            note: string | null;
            color: string | null;
            tint: string | null;
            icon: string | null;
            columns: {
              label: string;
              color: string | null;
            }[];
            rows: {
              label: string;
              cells: string[];
            }[];
            items: {
              label: string;
              color: string | null;
              target: number | null;
              measure: {
                kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
                ids: string[];
                over: string[];
                value: string | null;
                terms: {
                  id: string;
                  points: {
                    [k: string]: number | undefined;
                  };
                  steps: {
                    from: number;
                    points: number;
                  }[];
                  max: number;
                  skip: string[];
                }[];
              };
            }[];
            measure: {
              kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
              ids: string[];
              over: string[];
              value: string | null;
              terms: {
                id: string;
                points: {
                  [k: string]: number | undefined;
                };
                steps: {
                  from: number;
                  points: number;
                }[];
                max: number;
                skip: string[];
              }[];
            } | null;
            bands: {
              from: number;
              label: string;
              color: string;
            }[];
          } | null;
          initial: string | null;
          derive: {
            kind: string;
            sums: string[][];
            points: string[];
            note: string | null;
            locked: boolean;
          } | null;
          clears: string[];
          suggest: string | null;
          fills: string | null;
        }[];
        design: {
          icon: string | null;
          color: string | null;
          tint: string | null;
          badge: string | null;
          subtitle: string | null;
          style: "card" | "badge" | "panel" | "__unknown__";
          score: {
            kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
            ids: string[];
            over: string[];
            value: string | null;
            terms: {
              id: string;
              points: {
                [k: string]: number | undefined;
              };
              steps: {
                from: number;
                points: number;
              }[];
              max: number;
              skip: string[];
            }[];
          } | null;
          image: string | null;
        } | null;
      }[];
      theme: {
        density: "compact" | "comfortable" | "spacious" | "__unknown__";
        radius: number;
        light: {
          background: string;
          foreground: string;
          card: string;
          primary: string;
          accent: string;
          headerBg: string;
          headerText: string;
          border: string;
        };
        dark: {
          background: string;
          foreground: string;
          card: string;
          primary: string;
          accent: string;
          headerBg: string;
          headerText: string;
          border: string;
        };
      } | null;
      design: {
        header: {
          from: string;
          to: string;
          ink: string;
          accent: string;
          eyebrow: string | null;
          title: string;
          subtitle: string | null;
          caption: string | null;
          image: string | null;
          imageMode: "backdrop" | "card" | "__unknown__";
          leftLogo: string | null;
          rightLogo: string | null;
          icon: string | null;
        };
        stepper: {
          kind: "numbered" | "segments" | "chips" | "__unknown__";
          done: string;
          doneInk: string;
          active: string;
          activeInk: string;
          idle: string;
          idleInk: string;
          shape: string | null;
        };
        steps: {
          label: string;
          icon: string | null;
          groups: string[];
        }[];
        watermark: string | null;
        nextLabel: string;
        nextColor: string | null;
        finishColor: string | null;
        arms: {
          group: string;
          question: string;
          on: string;
          off: string;
          detail: string | null;
          label: string;
          hint: string;
          note: string;
          sides: {
            key: string;
            label: string;
            icon: string | null;
            color: string;
            groups: string[];
            count: {
              kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
              ids: string[];
              over: string[];
              value: string | null;
              terms: {
                id: string;
                points: {
                  [k: string]: number | undefined;
                };
                steps: {
                  from: number;
                  points: number;
                }[];
                max: number;
                skip: string[];
              }[];
            } | null;
          }[];
        } | null;
        done: {
          title: string;
          message: string;
          again: string;
          color: string;
          tint: string;
          facts: string[];
          items: {
            label: string;
            color: string | null;
            measure: {
              kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
              ids: string[];
              over: string[];
              value: string | null;
              terms: {
                id: string;
                points: {
                  [k: string]: number | undefined;
                };
                steps: {
                  from: number;
                  points: number;
                }[];
                max: number;
                skip: string[];
              }[];
            };
          }[];
        } | null;
        repeats: {
          count: string;
          template: {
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
                tone: string | null;
              }[];
              cascadeParentId: string | null;
              min: number | null;
              max: number | null;
              step: number | null;
              unit: string | null;
              wholeNumber: boolean;
              calculation: string | null;
              defaultToday: boolean;
              allowFuture: boolean;
              minDate: string | null;
              maxDate: string | null;
              pattern: string | null;
              message: string | null;
              constraintMessage: string | null;
              appearance: string | null;
              columns: number | null;
              tone: string | null;
              icon: string | null;
              widget: {
                kind: "table" | "stats" | "meter" | "bars" | "banner" | "heading" | "__unknown__";
                title: string | null;
                note: string | null;
                color: string | null;
                tint: string | null;
                icon: string | null;
                columns: {
                  label: string;
                  color: string | null;
                }[];
                rows: {
                  label: string;
                  cells: string[];
                }[];
                items: {
                  label: string;
                  color: string | null;
                  target: number | null;
                  measure: {
                    kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
                    ids: string[];
                    over: string[];
                    value: string | null;
                    terms: {
                      id: string;
                      points: {
                        [k: string]: number | undefined;
                      };
                      steps: {
                        from: number;
                        points: number;
                      }[];
                      max: number;
                      skip: string[];
                    }[];
                  };
                }[];
                measure: {
                  kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
                  ids: string[];
                  over: string[];
                  value: string | null;
                  terms: {
                    id: string;
                    points: {
                      [k: string]: number | undefined;
                    };
                    steps: {
                      from: number;
                      points: number;
                    }[];
                    max: number;
                    skip: string[];
                  }[];
                } | null;
                bands: {
                  from: number;
                  label: string;
                  color: string;
                }[];
              } | null;
              initial: string | null;
              derive: {
                kind: string;
                sums: string[][];
                points: string[];
                note: string | null;
                locked: boolean;
              } | null;
              clears: string[];
              suggest: string | null;
              fills: string | null;
            }[];
            design: {
              icon: string | null;
              color: string | null;
              tint: string | null;
              badge: string | null;
              subtitle: string | null;
              style: "card" | "badge" | "panel" | "__unknown__";
              score: {
                kind: "sum" | "ratio" | "share" | "points" | "__unknown__";
                ids: string[];
                over: string[];
                value: string | null;
                terms: {
                  id: string;
                  points: {
                    [k: string]: number | undefined;
                  };
                  steps: {
                    from: number;
                    points: number;
                  }[];
                  max: number;
                  skip: string[];
                }[];
              } | null;
              image: string | null;
            } | null;
          };
          slots: number;
          max: number;
          min: number;
          add: string;
          remove: string;
        }[];
      } | null;
      banks: string[];
    } | null;
    syncedAt: string;
  };
}
/** Join one project without an account, with its project code (from the QR code or typed), its PIN when it has one, and a name for this phone */
export function joinProject(input: JoinProjectInput): Promise<JoinProjectOutput> {
  return api.post<JoinProjectOutput>(`/api/public/mobile/device/join`, input).then((data) => _knownEnums(data, {"props":{"workspace":{"props":{"forms":{"items":{"props":{"groups":{"items":{"props":{"questions":{"items":{"props":{"widget":{"anyOf":{"object":{"props":{"kind":{"enum":["table","stats","meter","bars","banner","heading"]},"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}},"measure":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"design":{"anyOf":{"object":{"props":{"style":{"enum":["card","badge","panel"]},"score":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"theme":{"anyOf":{"object":{"props":{"density":{"enum":["compact","comfortable","spacious"]}}}}},"design":{"anyOf":{"object":{"props":{"header":{"props":{"imageMode":{"enum":["backdrop","card"]}}},"stepper":{"props":{"kind":{"enum":["numbered","segments","chips"]}}},"arms":{"anyOf":{"object":{"props":{"sides":{"items":{"props":{"count":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"done":{"anyOf":{"object":{"props":{"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}},"repeats":{"items":{"props":{"template":{"props":{"questions":{"items":{"props":{"widget":{"anyOf":{"object":{"props":{"kind":{"enum":["table","stats","meter","bars","banner","heading"]},"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}},"measure":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"design":{"anyOf":{"object":{"props":{"style":{"enum":["card","badge","panel"]},"score":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}}}}}}}}}}},"microplan":{"anyOf":{"object":{"props":{"groups":{"items":{"props":{"questions":{"items":{"props":{"widget":{"anyOf":{"object":{"props":{"kind":{"enum":["table","stats","meter","bars","banner","heading"]},"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}},"measure":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"design":{"anyOf":{"object":{"props":{"style":{"enum":["card","badge","panel"]},"score":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"theme":{"anyOf":{"object":{"props":{"density":{"enum":["compact","comfortable","spacious"]}}}}},"design":{"anyOf":{"object":{"props":{"header":{"props":{"imageMode":{"enum":["backdrop","card"]}}},"stepper":{"props":{"kind":{"enum":["numbered","segments","chips"]}}},"arms":{"anyOf":{"object":{"props":{"sides":{"items":{"props":{"count":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"done":{"anyOf":{"object":{"props":{"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}},"repeats":{"items":{"props":{"template":{"props":{"questions":{"items":{"props":{"widget":{"anyOf":{"object":{"props":{"kind":{"enum":["table","stats","meter","bars","banner","heading"]},"items":{"items":{"props":{"measure":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}},"measure":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}},"design":{"anyOf":{"object":{"props":{"style":{"enum":["card","badge","panel"]},"score":{"anyOf":{"object":{"props":{"kind":{"enum":["sum","ratio","share","points"]}}}}}}}}}}}}}}}}}}}}}}}}}}) as JoinProjectOutput);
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

export interface ListChatsInput {
  projectId: string;
}
export interface ListChatsOutput {
  me: {
    id: string;
    name: string;
  };
  chats: {
    id: string;
    name: string;
    description: string | null;
    iconUrl: string | null;
    official: boolean;
    members: number;
    unread: number;
    last: {
      text: string;
      senderName: string;
      mine: boolean;
      at: string;
    } | null;
    call: {
      id: string;
      video: boolean;
      startedBy: string;
      startedByName: string;
      startedAt: string;
      mine: boolean;
    } | null;
  }[];
}
/** The chat groups of one project the caller can use, each with its latest message, unread count and running call */
export function listChats(input: ListChatsInput): Promise<ListChatsOutput> {
  return api.get<ListChatsOutput>(`/api/public/mobile/chat` + "?input=" + encodeURIComponent(JSON.stringify(input)));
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

export interface ListKoboFormsOutput {
  forms: {
    id: string;
    name: string;
    detail: string | null;
    questionCount: number;
    fillable: boolean;
    reason: string | null;
    updatedAt: string;
  }[];
}
/** The KoboToolbox supervisory checklist forms connected on the Integrated Supervisory Checklist page, for approved accounts */
export function listKoboForms(): Promise<ListKoboFormsOutput> {
  return api.get<ListKoboFormsOutput>(`/api/public/mobile/kobo`);
}

export interface ListLivelihoodWorkInput {
  projectId: string;
  list?: "assess" | "verify" | "stage";
  offset?: number;
}
export interface ListLivelihoodWorkOutput {
  records: {
    id: string;
    caseId: string;
    fullName: string;
    place: string | null;
    line: string;
    since: string | null;
    overdue: boolean;
  }[];
  nextOffset: number | null;
  counts: {
    assess: number;
    verify: number;
    stage: number;
  };
}
/** People on the Graduation pathway who are owed an assessment, a home verification, or a stage or repeating support, with the size of each list */
export function listLivelihoodWork(input: ListLivelihoodWorkInput): Promise<ListLivelihoodWorkOutput> {
  return api.get<ListLivelihoodWorkOutput>(`/api/public/mobile/livelihood/work` + "?input=" + encodeURIComponent(JSON.stringify(input)));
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

export interface ListQuizzesInput {
  device?: string;
}
export interface ListQuizzesOutput {
  quizzes: {
    id: string;
    title: string;
    description: string | null;
    projectId: string | null;
    projectName: string;
    kind: "app" | "kobo" | "__unknown__";
    questionCount: number;
    timeLimitMinutes: number | null;
    passingScore: number;
    test: "pre_test" | "post_test" | "__unknown__";
    state: "open" | "done" | "closed" | "unavailable" | "__unknown__";
    note: string | null;
    pre: {
      score: number;
      total: number;
      percentage: number;
      completedAt: string | null;
    } | null;
    post: {
      score: number;
      total: number;
      percentage: number;
      completedAt: string | null;
    } | null;
  }[];
}
/** The published quizzes of the caller's projects, with what the caller has already taken; never questions' answers or other people's results */
export function listQuizzes(input: ListQuizzesInput = {}): Promise<ListQuizzesOutput> {
  return api.get<ListQuizzesOutput>(`/api/public/mobile/quizzes` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"quizzes":{"items":{"props":{"kind":{"enum":["app","kobo"]},"test":{"enum":["pre_test","post_test"]},"state":{"enum":["open","done","closed","unavailable"]}}}}}}) as ListQuizzesOutput);
}

export interface ListRecordsWorkInput {
  projectId: string;
  list?: "due" | "lost" | "unserved";
  offset?: number;
}
export interface ListRecordsWorkOutput {
  records: {
    id: string;
    caseId: string;
    fullName: string;
    status: string;
    riskLevel: string | null;
    place: string | null;
    nextDue: string | null;
    lastContact: string | null;
    serviceCount: number;
  }[];
  nextOffset: number | null;
  counts: {
    due: number;
    lost: number;
    unserved: number;
  };
  lostAfterDays: number;
}
/** People to act on in one project: follow-ups due, lost to follow-up, or no services yet, with the size of each list */
export function listRecordsWork(input: ListRecordsWorkInput): Promise<ListRecordsWorkOutput> {
  return api.get<ListRecordsWorkOutput>(`/api/public/mobile/records/work` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListSpecialFormsOutput {
  forms: {
    id: string;
    code: string;
    projectId: string;
    projectName: string;
    name: string;
    description: string | null;
    questionCount: number;
    updatedAt: string;
  }[];
}
/** The purpose-built forms (Bloomberg, BMZ and See Clear Eye Health, SARMAAN) the caller may fill in, per project */
export function listSpecialForms(): Promise<ListSpecialFormsOutput> {
  return api.get<ListSpecialFormsOutput>(`/api/public/mobile/special`);
}

export interface MarkChatReadInput {
  chatId: string;
}
export interface MarkChatReadOutput {
  read: boolean;
}
/** Mark a chat group read up to its latest message, as opening it on the web does */
export function markChatRead(input: MarkChatReadInput): Promise<MarkChatReadOutput> {
  return api.post<MarkChatReadOutput>(`/api/public/mobile/chat/read`, input);
}

export interface MoveChatPlaceInput {
  messageId: string;
  lat?: number;
  lng?: number;
  accuracy?: number;
  stop?: boolean;
}
export interface MoveChatPlaceOutput {
  id: string;
  senderId: string;
  senderName: string;
  mine: boolean;
  text: string;
  label: string | null;
  imageUrl: string | null;
  reply: {
    senderName: string;
    text: string;
  } | null;
  edited: boolean;
  at: string;
  kind: "text" | "poll" | "location" | "event" | "system" | "__unknown__";
  replyToId: string | null;
  file: {
    url: string | null;
    name: string;
    mime: string;
    kind: "image" | "audio" | "video" | "file" | "__unknown__";
  } | null;
  poll: {
    question: string;
    multiple: boolean;
    voters: number;
    options: {
      text: string;
      votes: number;
      mine: boolean;
      faces: {
        name: string;
        avatarUrl: string | null;
      }[];
    }[];
  } | null;
  place: {
    lat: number;
    lng: number;
    label: string | null;
    address: string | null;
    accuracy: number | null;
    liveUntil: string | null;
    live: boolean;
    updatedAt: string | null;
  } | null;
  event: {
    name: string;
    description: string | null;
    startsAt: string;
    endsAt: string | null;
    location: string | null;
    going: number;
    maybe: number;
    no: number;
    mine: "going" | "maybe" | "no" | "__unknown__" | null;
    cancelled: boolean;
    faces: {
      name: string;
      avatarUrl: string | null;
    }[];
  } | null;
  reactions: {
    emoji: string;
    count: number;
    mine: boolean;
  }[];
  pinned: boolean;
  starred: boolean;
  forwarded: boolean;
  readBy: number;
}
/** Move the caller's own live location to where they are now, or stop sharing it */
export function moveChatPlace(input: MoveChatPlaceInput): Promise<MoveChatPlaceOutput> {
  return api.patch<MoveChatPlaceOutput>(`/api/public/mobile/chat/details`, input).then((data) => _knownEnums(data, {"props":{"kind":{"enum":["text","poll","location","event","system"]},"file":{"anyOf":{"object":{"props":{"kind":{"enum":["image","audio","video","file"]}}}}},"event":{"anyOf":{"object":{"props":{"mine":{"anyOf":{"string":{"enum":["going","maybe","no"]}}}}}}}}}) as MoveChatPlaceOutput);
}

export interface ReactToChatMessageInput {
  messageId: string;
  emoji: string | null;
}
export interface ReactToChatMessageOutput {
  id: string;
  senderId: string;
  senderName: string;
  mine: boolean;
  text: string;
  label: string | null;
  imageUrl: string | null;
  reply: {
    senderName: string;
    text: string;
  } | null;
  edited: boolean;
  at: string;
  kind: "text" | "poll" | "location" | "event" | "system" | "__unknown__";
  replyToId: string | null;
  file: {
    url: string | null;
    name: string;
    mime: string;
    kind: "image" | "audio" | "video" | "file" | "__unknown__";
  } | null;
  poll: {
    question: string;
    multiple: boolean;
    voters: number;
    options: {
      text: string;
      votes: number;
      mine: boolean;
      faces: {
        name: string;
        avatarUrl: string | null;
      }[];
    }[];
  } | null;
  place: {
    lat: number;
    lng: number;
    label: string | null;
    address: string | null;
    accuracy: number | null;
    liveUntil: string | null;
    live: boolean;
    updatedAt: string | null;
  } | null;
  event: {
    name: string;
    description: string | null;
    startsAt: string;
    endsAt: string | null;
    location: string | null;
    going: number;
    maybe: number;
    no: number;
    mine: "going" | "maybe" | "no" | "__unknown__" | null;
    cancelled: boolean;
    faces: {
      name: string;
      avatarUrl: string | null;
    }[];
  } | null;
  reactions: {
    emoji: string;
    count: number;
    mine: boolean;
  }[];
  pinned: boolean;
  starred: boolean;
  forwarded: boolean;
  readBy: number;
}
/** Put the caller's reaction on a message, or take it off; a person has one reaction per message */
export function reactToChatMessage(input: ReactToChatMessageInput): Promise<ReactToChatMessageOutput> {
  return api.post<ReactToChatMessageOutput>(`/api/public/mobile/chat/message`, input).then((data) => _knownEnums(data, {"props":{"kind":{"enum":["text","poll","location","event","system"]},"file":{"anyOf":{"object":{"props":{"kind":{"enum":["image","audio","video","file"]}}}}},"event":{"anyOf":{"object":{"props":{"mine":{"anyOf":{"string":{"enum":["going","maybe","no"]}}}}}}}}}) as ReactToChatMessageOutput);
}

export interface RecordDocumentInput {
  id: string;
  beneficiaryId: string;
  componentKey: string;
  serviceName: string;
  serviceDate: string;
  /**
   * @minItems 1
   * @maxItems 12
   */
  attachments: {
    path: string;
    name: string;
    mime: string;
    size: number;
    capturedAt: string;
  }[];
  consent: {
    givenBy: string;
    givenByName?: string | null;
    relationship?: string | null;
    language?: string | null;
    mode: string;
    witnessName?: string | null;
    /**
     * @maxItems 20
     */
    confirmed: string[];
    officerName: string;
    officerDesignation?: string | null;
    signature: string;
    signedAt: string;
  };
  notes?: string | null;
}
export interface RecordDocumentOutput {
  id: string;
  componentKey: string;
  componentLabel: string;
  serviceName: string | null;
  serviceDate: string;
  status: string;
  result: string | null;
}
/** Save a person's documents with the signed informed-consent acknowledgement, once their files are stored; sending the same id again is safe */
export function recordDocument(input: RecordDocumentInput): Promise<RecordDocumentOutput> {
  return api.post<RecordDocumentOutput>(`/api/public/mobile/documents`, input);
}

export interface RecordFollowUpInput {
  id: string;
  beneficiaryId: string;
  visitedOn: string;
  visitorRole: string;
  visitorName?: string | null;
  foundAtHome: boolean;
  outcome: string;
  nextAppointmentDate?: string | null;
  actionTaken?: string | null;
  notes?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}
export interface RecordFollowUpOutput {
  id: string;
  beneficiaryId: string;
  visitedOn: string;
  outcome: string;
  outcomeLabel: string;
  nextAppointmentDate: string | null;
  recordUpdated: boolean;
}
/** Document one follow-up visit to a beneficiary; sending the same id again is safe */
export function recordFollowUp(input: RecordFollowUpInput): Promise<RecordFollowUpOutput> {
  return api.post<RecordFollowUpOutput>(`/api/public/mobile/follow-ups`, input);
}

export interface RecordLivelihoodAssessmentInput {
  id: string;
  beneficiaryId: string;
  answers: {
    [k: string]: unknown | undefined;
  };
}
export interface RecordLivelihoodAssessmentOutput {
  id: string;
  vulnerability: number;
  readiness: number;
  band: string;
  bandLabel: string;
  package: string;
  completeness: number;
  status: string;
  reason: string | null;
}
/** Save a person's livelihood vulnerability assessment, score it and move their Graduation pathway; sending the same id again is safe */
export function recordLivelihoodAssessment(input: RecordLivelihoodAssessmentInput): Promise<RecordLivelihoodAssessmentOutput> {
  return api.post<RecordLivelihoodAssessmentOutput>(`/api/public/mobile/livelihood/assessments`, input);
}

export interface RecordLivelihoodVerificationInput {
  id: string;
  beneficiaryId: string;
  visitDate: string;
  verifierName?: string | null;
  verifierRole: string;
  finding: string;
  recommendation: string;
  observed: {
    [k: string]: unknown | undefined;
  };
  notes?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}
export interface RecordLivelihoodVerificationOutput {
  id: string;
  findingLabel: string;
  observedScore: number | null;
  predicted: number;
}
/** Record a home verification visit for a person on the Graduation pathway; sending the same id again is safe */
export function recordLivelihoodVerification(input: RecordLivelihoodVerificationInput): Promise<RecordLivelihoodVerificationOutput> {
  return api.post<RecordLivelihoodVerificationOutput>(`/api/public/mobile/livelihood/verifications`, input);
}

export interface RecordPotentialCaseInput {
  id: string;
  projectId: string;
  facilityId: string;
  cddId?: string | null;
  fullName: string;
  sex?: string | null;
  age?: number | null;
  phone?: string | null;
  community?: string | null;
  address?: string | null;
  condition: string;
  affectedSide?: string | null;
  durationYears?: number | null;
  acuteAttacksLastYear?: number | null;
  searchDate: string;
  notes?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}
export interface RecordPotentialCaseOutput {
  id: string;
  fullName: string;
  status: string;
  statusLabel: string;
}
/** Document one potential case found during case search; sending the same id again is safe */
export function recordPotentialCase(input: RecordPotentialCaseInput): Promise<RecordPotentialCaseOutput> {
  return api.post<RecordPotentialCaseOutput>(`/api/public/mobile/case-search`, input);
}

export interface RecordReferralInput {
  id: string;
  beneficiaryId: string;
  toFacilityId: string;
  urgency: string;
  reason?: string | null;
  clinicalSummary?: string | null;
  componentKey?: string | null;
  referralDate: string;
  notes?: string | null;
}
export interface RecordReferralOutput {
  id: string;
  referredTo: string;
  reason: string | null;
  referralDate: string;
  status: string;
  beneficiaryId: string;
}
/** Refer a beneficiary to another registered facility of the project; sending the same id again is safe */
export function recordReferral(input: RecordReferralInput): Promise<RecordReferralOutput> {
  return api.post<RecordReferralOutput>(`/api/public/mobile/referrals`, input);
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
  facilityId?: string | null;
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

export interface RegisterCddInput {
  id: string;
  projectId: string;
  facilityId: string;
  fullName: string;
  cddCode?: string | null;
  sex?: string | null;
  phone?: string | null;
  supervisorName?: string | null;
  state?: string | null;
  lga?: string | null;
  ward?: string | null;
  community?: string | null;
  trainingStatus: string;
  trainedOn?: string | null;
  notes?: string | null;
  isActive: boolean;
}
export interface RegisterCddOutput {
  id: string;
  fullName: string;
  facilityName: string;
}
/** Register a community-directed distributor under a health facility; sending the same id again is safe */
export function registerCdd(input: RegisterCddInput): Promise<RegisterCddOutput> {
  return api.post<RegisterCddOutput>(`/api/public/mobile/cdds`, input);
}

export interface ReportChatMessageInput {
  messageId: string;
  reason: string;
}
export interface ReportChatMessageOutput {
  reported: boolean;
}
/** Report a chat message to the administrators; reporting the same message again keeps the first report */
export function reportChatMessage(input: ReportChatMessageInput): Promise<ReportChatMessageOutput> {
  return api.post<ReportChatMessageOutput>(`/api/public/mobile/chat/report`, input);
}

export interface SearchChatInput {
  chatId: string;
  words?: string;
  starred?: boolean;
}
export interface SearchChatOutput {
  messages: {
    id: string;
    senderId: string;
    senderName: string;
    mine: boolean;
    text: string;
    label: string | null;
    imageUrl: string | null;
    reply: {
      senderName: string;
      text: string;
    } | null;
    edited: boolean;
    at: string;
    kind: "text" | "poll" | "location" | "event" | "system" | "__unknown__";
    replyToId: string | null;
    file: {
      url: string | null;
      name: string;
      mime: string;
      kind: "image" | "audio" | "video" | "file" | "__unknown__";
    } | null;
    poll: {
      question: string;
      multiple: boolean;
      voters: number;
      options: {
        text: string;
        votes: number;
        mine: boolean;
        faces: {
          name: string;
          avatarUrl: string | null;
        }[];
      }[];
    } | null;
    place: {
      lat: number;
      lng: number;
      label: string | null;
      address: string | null;
      accuracy: number | null;
      liveUntil: string | null;
      live: boolean;
      updatedAt: string | null;
    } | null;
    event: {
      name: string;
      description: string | null;
      startsAt: string;
      endsAt: string | null;
      location: string | null;
      going: number;
      maybe: number;
      no: number;
      mine: "going" | "maybe" | "no" | "__unknown__" | null;
      cancelled: boolean;
      faces: {
        name: string;
        avatarUrl: string | null;
      }[];
    } | null;
    reactions: {
      emoji: string;
      count: number;
      mine: boolean;
    }[];
    pinned: boolean;
    starred: boolean;
    forwarded: boolean;
    readBy: number;
  }[];
}
/** Messages of one chat that hold the words searched for, or the caller's starred messages there; newest first */
export function searchChat(input: SearchChatInput): Promise<SearchChatOutput> {
  return api.get<SearchChatOutput>(`/api/public/mobile/chat/search` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"messages":{"items":{"props":{"kind":{"enum":["text","poll","location","event","system"]},"file":{"anyOf":{"object":{"props":{"kind":{"enum":["image","audio","video","file"]}}}}},"event":{"anyOf":{"object":{"props":{"mine":{"anyOf":{"string":{"enum":["going","maybe","no"]}}}}}}}}}}}}) as SearchChatOutput);
}

export interface SendChatMessageInput {
  id: string;
  messageId: string;
  text?: string;
  replyToId?: string;
  attachment?: {
    path: string;
    mime: string;
    name: string;
  };
  poll?: {
    question: string;
    /**
     * @minItems 2
     * @maxItems 12
     */
    options: string[];
    multiple: boolean;
  };
  place?: {
    lat: number;
    lng: number;
    accuracy?: number;
    label?: string;
    liveMinutes?: number;
  };
  event?: {
    name: string;
    description?: string;
    startsAt: string;
    endsAt?: string;
    location?: string;
  };
}
export interface SendChatMessageOutput {
  id: string;
  senderId: string;
  senderName: string;
  mine: boolean;
  text: string;
  label: string | null;
  imageUrl: string | null;
  reply: {
    senderName: string;
    text: string;
  } | null;
  edited: boolean;
  at: string;
  kind: "text" | "poll" | "location" | "event" | "system" | "__unknown__";
  replyToId: string | null;
  file: {
    url: string | null;
    name: string;
    mime: string;
    kind: "image" | "audio" | "video" | "file" | "__unknown__";
  } | null;
  poll: {
    question: string;
    multiple: boolean;
    voters: number;
    options: {
      text: string;
      votes: number;
      mine: boolean;
      faces: {
        name: string;
        avatarUrl: string | null;
      }[];
    }[];
  } | null;
  place: {
    lat: number;
    lng: number;
    label: string | null;
    address: string | null;
    accuracy: number | null;
    liveUntil: string | null;
    live: boolean;
    updatedAt: string | null;
  } | null;
  event: {
    name: string;
    description: string | null;
    startsAt: string;
    endsAt: string | null;
    location: string | null;
    going: number;
    maybe: number;
    no: number;
    mine: "going" | "maybe" | "no" | "__unknown__" | null;
    cancelled: boolean;
    faces: {
      name: string;
      avatarUrl: string | null;
    }[];
  } | null;
  reactions: {
    emoji: string;
    count: number;
    mine: boolean;
  }[];
  pinned: boolean;
  starred: boolean;
  forwarded: boolean;
  readBy: number;
}
/** Send one message (words, a stored file, a poll, a place or an event) to a chat group the caller belongs to; sending the same message id again returns the message already kept */
export function sendChatMessage(input: SendChatMessageInput): Promise<SendChatMessageOutput> {
  const { id, ...rest } = input;
  return api.post<SendChatMessageOutput>(`/api/public/mobile/chat/${encodeURIComponent(String(id))}`, rest).then((data) => _knownEnums(data, {"props":{"kind":{"enum":["text","poll","location","event","system"]},"file":{"anyOf":{"object":{"props":{"kind":{"enum":["image","audio","video","file"]}}}}},"event":{"anyOf":{"object":{"props":{"mine":{"anyOf":{"string":{"enum":["going","maybe","no"]}}}}}}}}}) as SendChatMessageOutput);
}

export interface SendDeviceEntryInput {
  token: string;
  kind: "form" | "special" | "microplan";
  formId: string;
  entryId: string;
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
export interface SendDeviceEntryOutput {
  id: string;
  alreadySent: boolean;
}
/** Send one finished entry from a phone that joined a project without an account; sending the same entryId again is safe */
export function sendDeviceEntry(input: SendDeviceEntryInput): Promise<SendDeviceEntryOutput> {
  return api.post<SendDeviceEntryOutput>(`/api/public/mobile/device/entries`, input);
}

export interface SetChatTypingInput {
  chatId: string;
  typing: boolean;
}
export interface SetChatTypingOutput {
  typing: boolean;
}
/** Say that the caller is writing in a chat, or has stopped; the web app shows and sets the same mark */
export function setChatTyping(input: SetChatTypingInput): Promise<SetChatTypingOutput> {
  return api.post<SetChatTypingOutput>(`/api/public/mobile/chat/typing`, input);
}

export interface SetGraduationStepInput {
  id: string;
  beneficiaryId: string;
  status: "mapped" | "verified" | "not_selected";
  reason?: string | null;
}
export interface SetGraduationStepOutput {
  beneficiaryId: string;
  status: string;
}
/** Move a person along the Graduation pathway: mapped, verified, or not selected with the reason; sending it again is safe */
export function setGraduationStep(input: SetGraduationStepInput): Promise<SetGraduationStepOutput> {
  return api.post<SetGraduationStepOutput>(`/api/public/mobile/livelihood/steps`, input);
}

export interface StartChatCallInput {
  chatId: string;
  video: boolean;
}
export interface StartChatCallOutput {
  call: {
    id: string;
    video: boolean;
    startedBy: string;
    startedByName: string;
    startedAt: string;
    mine: boolean;
  };
  room: string;
  iceServers: {
    urls: string[];
    username?: string;
    credential?: string;
  }[];
  relay: boolean;
  me: {
    id: string;
    name: string;
  };
}
/** Join the call running in a chat group, or start one (which rings its members); returns the room and the servers the call connects through */
export function startChatCall(input: StartChatCallInput): Promise<StartChatCallOutput> {
  return api.post<StartChatCallOutput>(`/api/public/mobile/chat/call`, input);
}

export interface StartChatUploadInput {
  chatId: string;
  fileId: string;
  name: string;
  mime: string;
  size: number;
}
export interface StartChatUploadOutput {
  path: string;
  uploadUrl: string | null;
}
/** Where to send one picture, voice note or file for a chat message; asking again for the same file is safe */
export function startChatUpload(input: StartChatUploadInput): Promise<StartChatUploadOutput> {
  return api.post<StartChatUploadOutput>(`/api/public/mobile/chat/upload`, input);
}

export interface StartDocumentUploadInput {
  beneficiaryId: string;
  fileId: string;
  name: string;
  mime: string;
  size: number;
}
export interface StartDocumentUploadOutput {
  path: string;
  uploadUrl: string | null;
}
/** Where to send one file for a person's Documents record; asking again for the same file is safe */
export function startDocumentUpload(input: StartDocumentUploadInput): Promise<StartDocumentUploadOutput> {
  return api.post<StartDocumentUploadOutput>(`/api/public/mobile/documents/uploads`, input);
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

export interface SubmitKoboEntryInput {
  id: string;
  entryId: string;
  /**
   * @maxItems 6000
   */
  values: {
    path: string;
    value: string;
  }[];
  instanceName?: string | null;
}
export interface SubmitKoboEntryOutput {
  ok: boolean;
}
/** Put one filled-in checklist into its KoboToolbox form, pictures with it, and tell the Checklist Dashboard; sending the same entry again is safe */
export function submitKoboEntry(input: SubmitKoboEntryInput): Promise<SubmitKoboEntryOutput> {
  const { id, ...rest } = input;
  return api.post<SubmitKoboEntryOutput>(`/api/public/mobile/kobo/${encodeURIComponent(String(id))}`, rest);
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
/** Send one Geo Microplanning form (one entry, or its community and one per settlement); sending the same entryId again is safe */
export function submitMicroplanEntry(input: SubmitMicroplanEntryInput): Promise<SubmitMicroplanEntryOutput> {
  return api.post<SubmitMicroplanEntryOutput>(`/api/public/mobile/microplan`, input);
}

export interface SubmitQuizInput {
  attemptId: string;
  quizId: string;
  test: "pre_test" | "post_test";
  answers: {
    [k: string]: string | undefined;
  };
  startedAt: string;
  participant?: string | null;
  section?: string | null;
  device?: string;
}
export interface SubmitQuizOutput {
  attemptId: string;
  test: "pre_test" | "post_test" | "__unknown__";
  score: number;
  total: number;
  percentage: number;
  passed: boolean;
  passingScore: number;
  message: string;
  completedAt: string | null;
  already: boolean;
  pre: {
    score: number;
    total: number;
    percentage: number;
    completedAt: string | null;
  } | null;
  post: {
    score: number;
    total: number;
    percentage: number;
    completedAt: string | null;
  } | null;
  kobo: "sent" | "waiting" | "__unknown__" | null;
  koboNote: string | null;
  training: {
    code: string;
    title: string;
    indicator: string;
    result: string | null;
    kind: "count" | "percent" | "points" | "narrative" | "__unknown__";
    value: number | null;
    valueText: string;
    label: string;
    targetText: string | null;
    progress: number | null;
    reached: boolean;
    story: string;
    yours: string;
    people: number;
    updatedAt: string | null;
  } | null;
}
/** Score one quiz attempt on the server and keep it; sending the same attempt again returns the result already held */
export function submitQuiz(input: SubmitQuizInput): Promise<SubmitQuizOutput> {
  return api.post<SubmitQuizOutput>(`/api/public/mobile/quizzes`, input).then((data) => _knownEnums(data, {"props":{"test":{"enum":["pre_test","post_test"]},"kobo":{"anyOf":{"string":{"enum":["sent","waiting"]}}},"training":{"anyOf":{"object":{"props":{"kind":{"enum":["count","percent","points","narrative"]}}}}}}}) as SubmitQuizOutput);
}

export interface SubmitSpecialEntryInput {
  formId: string;
  entryId: string;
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
export interface SubmitSpecialEntryOutput {
  id: string;
  alreadySent: boolean;
}
/** Send one filled-in special form; sending the same entryId again is safe */
export function submitSpecialEntry(input: SubmitSpecialEntryInput): Promise<SubmitSpecialEntryOutput> {
  return api.post<SubmitSpecialEntryOutput>(`/api/public/mobile/special`, input);
}

export interface UnblockChatMemberInput {
  userId: string;
}
export interface UnblockChatMemberOutput {
  blocked: boolean;
}
/** Show a blocked person's chat messages to the caller again */
export function unblockChatMember(input: UnblockChatMemberInput): Promise<UnblockChatMemberOutput> {
  return api.delete<UnblockChatMemberOutput>(`/api/public/mobile/chat/block` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface UploadDevicePictureInput {
  token: string;
  entryId: string;
  photoId: string;
  image: string;
}
export interface UploadDevicePictureOutput {
  ref: string;
}
/** Keep one picture for a joined phone's entry before the entry itself is sent; sending the same picture again is safe */
export function uploadDevicePicture(input: UploadDevicePictureInput): Promise<UploadDevicePictureOutput> {
  return api.post<UploadDevicePictureOutput>(`/api/public/mobile/device/pictures`, input);
}

export interface UploadFormPictureInput {
  entryId: string;
  photoId: string;
  image: string;
}
export interface UploadFormPictureOutput {
  ref: string;
}
/** Keep one picture for a form, registration or service entry before the entry itself is sent; sending the same picture again is safe */
export function uploadFormPicture(input: UploadFormPictureInput): Promise<UploadFormPictureOutput> {
  return api.post<UploadFormPictureOutput>(`/api/public/mobile/forms/photos`, input);
}

export interface UploadRecordPhotoInput {
  projectId: string;
  recordId: string;
  photoId: string;
  image: string;
}
export interface UploadRecordPhotoOutput {
  path: string;
}
/** Keep one picture for a registration or a potential case once the record itself has been sent; sending the same picture again is safe */
export function uploadRecordPhoto(input: UploadRecordPhotoInput): Promise<UploadRecordPhotoOutput> {
  return api.post<UploadRecordPhotoOutput>(`/api/public/mobile/photos`, input);
}

export interface UploadSpecialPhotoInput {
  formId: string;
  entryId: string;
  photoId: string;
  image: string;
}
export interface UploadSpecialPhotoOutput {
  path: string;
}
/** Keep one picture for a special form entry before the entry itself is sent; sending the same picture again is safe */
export function uploadSpecialPhoto(input: UploadSpecialPhotoInput): Promise<UploadSpecialPhotoOutput> {
  return api.post<UploadSpecialPhotoOutput>(`/api/public/mobile/special/photos`, input);
}

export interface VoteChatPollInput {
  messageId: string;
  option: number;
  on: boolean;
}
export interface VoteChatPollOutput {
  id: string;
  senderId: string;
  senderName: string;
  mine: boolean;
  text: string;
  label: string | null;
  imageUrl: string | null;
  reply: {
    senderName: string;
    text: string;
  } | null;
  edited: boolean;
  at: string;
  kind: "text" | "poll" | "location" | "event" | "system" | "__unknown__";
  replyToId: string | null;
  file: {
    url: string | null;
    name: string;
    mime: string;
    kind: "image" | "audio" | "video" | "file" | "__unknown__";
  } | null;
  poll: {
    question: string;
    multiple: boolean;
    voters: number;
    options: {
      text: string;
      votes: number;
      mine: boolean;
      faces: {
        name: string;
        avatarUrl: string | null;
      }[];
    }[];
  } | null;
  place: {
    lat: number;
    lng: number;
    label: string | null;
    address: string | null;
    accuracy: number | null;
    liveUntil: string | null;
    live: boolean;
    updatedAt: string | null;
  } | null;
  event: {
    name: string;
    description: string | null;
    startsAt: string;
    endsAt: string | null;
    location: string | null;
    going: number;
    maybe: number;
    no: number;
    mine: "going" | "maybe" | "no" | "__unknown__" | null;
    cancelled: boolean;
    faces: {
      name: string;
      avatarUrl: string | null;
    }[];
  } | null;
  reactions: {
    emoji: string;
    count: number;
    mine: boolean;
  }[];
  pinned: boolean;
  starred: boolean;
  forwarded: boolean;
  readBy: number;
}
/** Choose or un-choose one option of a poll; a one-answer poll keeps only the latest choice, as on the web */
export function voteChatPoll(input: VoteChatPollInput): Promise<VoteChatPollOutput> {
  return api.post<VoteChatPollOutput>(`/api/public/mobile/chat/vote`, input).then((data) => _knownEnums(data, {"props":{"kind":{"enum":["text","poll","location","event","system"]},"file":{"anyOf":{"object":{"props":{"kind":{"enum":["image","audio","video","file"]}}}}},"event":{"anyOf":{"object":{"props":{"mine":{"anyOf":{"string":{"enum":["going","maybe","no"]}}}}}}}}}) as VoteChatPollOutput);
}
