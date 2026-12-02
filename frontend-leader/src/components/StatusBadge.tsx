import { useI18n, type TranslationKey } from "../i18n";
import { humanize } from "../workspace";
import { Badge } from "./ui/badge";

const statusMeta: Record<string, [TranslationKey, string]> = {
  DRAFT: ["statusDRAFT", "amber"],
  CONFIRMED: ["statusCONFIRMED", "sage"],
  COUNTER_OFFER_SENT: ["statusCOUNTER_OFFER_SENT", "amber"],
  NEGOTIATING: ["statusNEGOTIATING", "amber"],
  PRICING_APPROVED: ["statusPRICING_APPROVED", "sage"],
  ALLOCATION_PROPOSED: ["statusALLOCATION_PROPOSED", "lavender"],
  ALLOCATION_APPROVED: ["statusALLOCATION_APPROVED", "sage"],
  IN_PRODUCTION: ["statusIN_PRODUCTION", "rose"],
  QC_PENDING: ["statusQC_PENDING", "lavender"],
  QC_CLEARED: ["statusQC_CLEARED", "sage"],
  PAYOUT_PENDING: ["statusPAYOUT_PENDING", "amber"],
  PAYOUT_APPROVED: ["statusPAYOUT_APPROVED", "lavender"],
  DISPUTED: ["statusDISPUTED", "rose"],
  DECLINED: ["statusDECLINED", "rose"],
  DISBURSED: ["statusDISBURSED", "sage"],
};
export function StatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  const meta = statusMeta[status];
  const label = meta ? t(meta[0]) : humanize(status);
  const tone = meta ? meta[1] : "neutral";
  return (
    <Badge variant="secondary" className={`status-pill ${tone}`}>
      <i aria-hidden="true" />
      {label}
    </Badge>
  );
}
