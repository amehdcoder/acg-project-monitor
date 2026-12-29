import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { MobileComponent, MobileSection, MobileStatusOption } from "@/lib/api-schemas/mobile";
import { DocumentsSetup, documentsSetup } from "@/lib/api-schemas/mobile-documents";
import { isDocumentsComponent } from "@/lib/programmeModule/documentsDefinition";
import { isLivelihoodComponent, LivelihoodSetup, livelihoodSetup } from "@/lib/api-schemas/mobile-livelihood";
import { RecordsAccess, REFERRAL_URGENCIES, ReferralSetup, RegistrationSetup } from "@/lib/api-schemas/mobile-records";
import { loadRecordsAccess, loadRecordsSetup, referralAreas, referralFacilities, registrationFacilities } from "@/lib/api-schemas/mobile-records.server";

export const Route = createFileRoute("/api/public/mobile/record-setup")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getRecordsSetup",
        summary: "How Beneficiary Records is set up for one project: registration sections, programme areas and statuses",
        input: z.object({ projectId: z.uuid() }),
        output: z.object({
          moduleId: z.uuid(),
          projectId: z.uuid(),
          title: z.string(),
          statuses: z.array(MobileStatusOption),
          serviceStatuses: z.array(MobileStatusOption),
          components: z.array(MobileComponent),
          sections: z.array(MobileSection),
          /** What this person may see and record here. Absent from older servers, where everything was offered. */
          access: RecordsAccess.optional(),
          /** What the referral form offers; only for people who may refer. Absent from older servers. */
          referral: ReferralSetup.optional(),
          /** Where a new registration may be placed; only for people who may register. Absent from older servers. */
          registration: RegistrationSetup.optional(),
          /** The Livelihood pathway, for projects with a livelihood programme area this person may work in. Absent from older servers. */
          livelihood: LivelihoodSetup.optional(),
          /** The Documents form, for projects with a Documents area this person may record in. Absent from older servers. */
          documents: DocumentsSetup.optional(),
        }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const [setup, facts] = await Promise.all([loadRecordsSetup(supabase, input.projectId), loadRecordsAccess(supabase, userId, input.projectId)]);
          const allowed = facts.components;
          const referral = facts.access.refer
            ? {
                reasons: setup.referralReasons,
                urgencies: REFERRAL_URGENCIES.map((item) => ({ ...item })),
                facilities: await referralFacilities(supabase, setup.projectId),
                ...(await referralAreas(supabase, setup.components, facts)),
              }
            : undefined;
          const area = setup.components.find((component) => isLivelihoodComponent(component) && (!allowed || allowed.includes(component.key)));
          const pathway = {
            assess: facts.access.assessLivelihood === true,
            verify: facts.access.verifyLivelihood === true,
            manage: facts.access.manageLivelihood === true,
            recordStage: facts.access.recordService && !facts.facilityStaff,
          };
          const livelihood = area && facts.access.viewRecords && Object.values(pathway).some(Boolean) ? livelihoodSetup(area, pathway) : undefined;
          const papers = facts.access.recordService ? setup.components.find((component) => isDocumentsComponent(component) && (!allowed || allowed.includes(component.key))) : undefined;
          const registration = facts.access.register ? registrationFacilities(facts) : undefined;
          return {
            ...setup,
            ...(referral ? { referral } : {}),
            ...(registration ? { registration } : {}),
            ...(livelihood ? { livelihood } : {}),
            ...(papers ? { documents: documentsSetup(papers) } : {}),
            // A member limited to some programme areas records services for those only.
            components: (allowed ? setup.components.filter((component) => allowed.includes(component.key)) : setup.components).map((component) =>
              isDocumentsComponent(component) ? { ...component, documents: true } : component,
            ),
            access: facts.access,
          };
        },
      }),
    ),
  },
});
