import "server-only";
import type { PortalDelegate } from "@/lib/delegate/session";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/**
 * Certificates open at the end of the last conference day (Karachi time),
 * because they say the delegate has taken part.
 */
const CERTIFICATE_OPENS_AT = "2027-01-03T18:00:00+05:00";
const CERTIFICATE_OPENS_LABEL = "3 January 2027, 6:00 pm";

export type CertificateState = { ready: true } | { ready: false; reason: string };

export function certificateState(delegate: PortalDelegate): CertificateState {
  if (delegate.paymentStatus !== "confirmed") {
    return { ready: false, reason: "Your certificate opens once your payment is confirmed." };
  }
  // The demo has no real delegates, so the certificate can be tried any time.
  if (isSupabaseConfigured() && Date.now() < Date.parse(CERTIFICATE_OPENS_AT)) {
    return {
      ready: false,
      reason: `Your certificate opens here when the conference closes, ${CERTIFICATE_OPENS_LABEL}.`,
    };
  }
  return { ready: true };
}
