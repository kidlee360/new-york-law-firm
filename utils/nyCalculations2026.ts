// utils/nyCalculations2026.ts

const CAPS = {
  MAINTENANCE: 241000,
  CHILD_SUPPORT: 193000,
  SELF_SUPPORT_RESERVE: 21546 // 2026 Update
};

export interface MaintenanceCalculation {
  annual: number;
  monthly: number;
  isLowIncomeAdjustment: boolean;
}

/**
 * DRL §236(B)(6) uses two formulas. The lower one applies only when the payor will
 * also pay child support to the payee for children of the marriage.
 */
export const calculateMaintenance = (
  payorIncome: number,
  payeeIncome: number,
  payorPaysChildSupport: boolean,
): MaintenanceCalculation => {
  const cappedPayorIncome = Math.min(payorIncome, CAPS.MAINTENANCE);
  
  // Formula A: with child support, 20% of payor - 25% of payee.
  // Without it, 30% of payor - 20% of payee. Payor income counts up to the cap.
  const resultA = payorPaysChildSupport
    ? (cappedPayorIncome * 0.20) - (payeeIncome * 0.25)
    : (cappedPayorIncome * 0.30) - (payeeIncome * 0.20);
  
  // Formula B: 40% of combined income - payee income
  const resultB = ((cappedPayorIncome + payeeIncome) * 0.40) - payeeIncome;

  let annualGuideline = Math.max(0, Math.min(resultA, resultB));

  // Self-Support Reserve Check: Ensure payor isn't pushed below poverty line
  const isLowIncomeAdjustment = (payorIncome - annualGuideline) < CAPS.SELF_SUPPORT_RESERVE;
  if (isLowIncomeAdjustment) {
    annualGuideline = Math.max(0, payorIncome - CAPS.SELF_SUPPORT_RESERVE);
  }

  return {
    annual: annualGuideline,
    monthly: annualGuideline / 12,
    isLowIncomeAdjustment
  };
};