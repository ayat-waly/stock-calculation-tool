/** عمولة شركة السمسرة على كل أمر: رسم ثابت بالجنيه + نسبة من قيمة الأمر */
export interface BrokerFees {
  fixed: number
  percent: number
}

// رسوم ثاندر على أسهم مصر (15 ديسمبر 2026)
// https://support.thndr.app/en/articles/638558-thndr-order-fees
export const THNDR_FEES: BrokerFees = { fixed: 2, percent: 0.1 }

/**
 * رسوم الجهات الرسمية على أمر الشراء، ومش بتختلف من شركة للتانية.
 * رسم الرقابة المالية بيتحسب على كل عملية تنفيذ، وهنا بنفترض إن الأمر اتنفذ مرة واحدة.
 */
function officialFees(value: number): number {
  const egx = Math.min(value * 0.0001, 5000)
  const mcdr = Math.min(value * 0.0001, 5000)
  const riskInsurance = Math.min(value * 0.00005, 5000)
  const fra = Math.min(Math.max(value * 0.00005, 1), 250)
  const stampDuty = value * 0.0005
  return egx + mcdr + riskInsurance + fra + stampDuty
}

/** إجمالي الرسوم على أمر شراء بقيمة value */
export function buyFees(value: number, broker: BrokerFees): number {
  if (value <= 0) return 0
  return broker.fixed + (value * broker.percent) / 100 + officialFees(value)
}
