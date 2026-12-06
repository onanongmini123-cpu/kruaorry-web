import { ACCESS_FILTER_OPTIONS } from "@/lib/resourceDiscovery";
import { ACCESS_TIER_LABEL_EN } from "@/lib/resourceAccess";
import { formatResourceGradesEn } from "@/lib/resourceGrades";
import { DELIVERY_TYPE_LABEL_EN, RESOURCE_TYPE_OPTIONS } from "@/lib/resourceMeta";
import { SITE_EN } from "@/lib/siteText";

/* The English names of the library filters (เว็บ 2 ภาษา), shared by /en/resources and /en/app. */

export const RESOURCE_TYPE_OPTIONS_EN: typeof RESOURCE_TYPE_OPTIONS = [
  { value: "all", label: SITE_EN.library.allTypes },
  { value: "online", label: DELIVERY_TYPE_LABEL_EN.web_app },
  { value: "template", label: DELIVERY_TYPE_LABEL_EN.google_template },
  { value: "form", label: DELIVERY_TYPE_LABEL_EN.google_form },
  { value: "file", label: DELIVERY_TYPE_LABEL_EN.file_download },
];

export const ACCESS_FILTER_OPTIONS_EN: typeof ACCESS_FILTER_OPTIONS = [
  { value: "all", label: SITE_EN.library.allAccess },
  { value: "free", label: ACCESS_TIER_LABEL_EN.free },
  { value: "member", label: ACCESS_TIER_LABEL_EN.member },
  { value: "pro", label: ACCESS_TIER_LABEL_EN.pro },
];

export function gradeOptionEn(value: string): string {
  return value === "vocational" ? SITE_EN.grades.vocational : formatResourceGradesEn([value]);
}
