import { PDFDownloadLink } from '@react-pdf/renderer';
import { NetWorthPDF } from '@/components/docs/netWorthPdf';
import { CSSAWorksheetPDF } from '@/components/docs/cssaWorksheetPdf';
import type { Asset, CaseData } from '@/components/docs/types';
import { FileDown } from 'lucide-react';
import { calculateNYChildSupport } from '@/utils/childSupport2026';

// Type assertion for PDFDownloadLink
const DownloadLink = PDFDownloadLink as any;

interface PdfLinksProps {
  caseData: CaseData;
  assets: Asset[];
}

export function PdfLinks({ caseData, assets }: PdfLinksProps) {
  // Prepare calculation for CSSA Worksheet
  const calculation = calculateNYChildSupport(
    caseData.custodial_income || 0,
    caseData.non_custodial_income || 0,
    caseData.children_count ?? 0
  );

  const hasChildSupportFigures = (caseData.children_count ?? 0) > 0
    && (caseData.custodial_income || 0) + (caseData.non_custodial_income || 0) > 0;

  return (
    <div className="space-y-3">
      <DownloadLink
        document={<NetWorthPDF caseData={caseData} assets={assets} />}
        fileName={`NetWorth_${caseData.case_number || "case"}.pdf`}
        className="w-full flex items-center justify-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-emerald-700 transition-colors"
      >
        {({ loading }: { loading: boolean }) => (
          <>
            <FileDown className="h-4 w-4" />
            {loading ? 'Preparing Net Worth Statement...' : 'Download Net Worth Statement'}
          </>
        )}
      </DownloadLink>

      {hasChildSupportFigures ? (
      <DownloadLink
        document={<CSSAWorksheetPDF 
          caseData={caseData} 
          calculation={calculation}
          custodialIncome={caseData.custodial_income || 0}
          nonCustodialIncome={caseData.non_custodial_income || 0}
          numChildren={caseData.children_count ?? 0}
        />}
        fileName={`CSSA_Worksheet_${caseData.case_number || "case"}.pdf`}
        className="w-full flex items-center justify-center gap-2 bg-slate-800 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-slate-900 transition-colors"
      >
        {({ loading }: { loading: boolean }) => (
          <>
            <FileDown className="h-4 w-4" />
            {loading ? 'Preparing CSSA Worksheet...' : 'Download CSSA Worksheet'}
          </>
        )}
      </DownloadLink>
      ) : (
        <p className="text-sm text-slate-500">
          The child support worksheet needs at least one child and an income on the case.
        </p>
      )}
    </div>
  );
}
