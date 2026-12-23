/** What the PDF templates need from a case. */
export interface CaseData {
  case_number: string;
  plaintiff_name: string;
  defendant_name: string;
  maintenance_guideline?: number;
  child_support_guideline?: number;
  custodial_income?: number;
  non_custodial_income?: number;
  children_count?: number;
  [key: string]: any;
}

export interface Asset {
  asset_type: string;
  estimated_value: number;
  description: string;
}
