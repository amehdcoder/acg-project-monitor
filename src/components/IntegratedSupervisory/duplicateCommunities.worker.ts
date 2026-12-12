import { analyseDuplicateCommunities, type CommunityVisit } from "@/lib/isc/duplicateCommunities";
self.onmessage = (event: MessageEvent<CommunityVisit[]>) => {
  try { self.postMessage({ report: analyseDuplicateCommunities(event.data) }); }
  catch { self.postMessage({ error: "Community matching could not finish. Please retry." }); }
};
