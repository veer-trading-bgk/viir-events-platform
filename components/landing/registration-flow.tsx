"use client";

import { useRouter } from "next/navigation";
import { RegistrationPanel } from "./registration-panel";
import type { EventDetail, RegistrationConfirmation } from "@/types";

/** Navigates to the Thank You page once `RegistrationPanel` reports a confirmed registration —
 *  no `localStorage`, a single in-memory hand-off. All tracking (registration_success/
 *  duplicate_registration/registration_failed, the Meta Pixel CompleteRegistration mirror, and
 *  the CAPI call) happens inside `RegistrationPanel` itself, right where the API response and
 *  form field values are already in scope — see its docstring. This component's only job is
 *  "where to go next." */
export function RegistrationFlow({ event }: { event: EventDetail }) {
  const router = useRouter();

  function handleRegistered(confirmation: RegistrationConfirmation) {
    router.push(`/thank-you?event=${confirmation.event.slug}&rid=${confirmation.registrationId}`);
  }

  return <RegistrationPanel event={event} onRegistered={handleRegistered} />;
}
