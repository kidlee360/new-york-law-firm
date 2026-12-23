/** What the PDF templates need from a case. */
export interface CaseData {
  case_number: string;
  plaintiff_name: string;
  defendant_name: string;
  client_role?: "plaintiff" | "defendant";
  court_index_number?: string | null;
  custodial_income?: number | null;
  non_custodial_income?: number | null;
  children_count?: number | null;
}

export interface Asset {
  asset_type: string;
  estimated_value: number;
  description: string;
}
