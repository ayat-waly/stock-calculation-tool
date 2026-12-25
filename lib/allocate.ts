export interface StockInput {
  id: string
  name: string
  price: number
}

export interface StockAllocation {
  id: string
  name: string
  price: number
  shares: number
  commission: number
  /** إجمالي التكلفة شامل العمولة */
  cost: number
}

export interface AllocationResult {
  allocations: StockAllocation[]
  excluded: StockInput[]
  totalCommission: number
  /** إجمالي المصروف شامل العمولة */
  totalSpent: number
  remainder: number
  totalShares: number
  error?: string
}

const MIN_PER_STOCK = 1000

// هامش صغير لأخطاء تقريب الكسور العشرية
const EPSILON = 1e-6

/**
 * توزيع المبلغ على الأسهم:
 * 1- كل سهم لازم يتصرف عليه 1000 على الأقل قبل العمولة (أساس)
 * 2- المتبقي يتوزع بالتساوي على الأسهم مع مراعاة سعر كل سهم
 * 3- أي فَكّة متبقية تتصرف على أرخص الأسهم لتقليل الباقي لأقل من سعر أرخص سهم
 *
 * commissionPercent: نسبة عمولة السمسرة من قيمة الشراء، وبتتخصم من نفس المبلغ
 */
export function allocate(
  total: number,
  stocks: StockInput[],
  commissionPercent = 0,
): AllocationResult {
  const rate = Math.max(0, commissionPercent) / 100
  const valid = stocks.filter((s) => s.price > 0)

  if (valid.length === 0 || total <= 0) {
    return {
      allocations: [],
      excluded: [],
      totalCommission: 0,
      totalSpent: 0,
      remainder: total,
      totalShares: 0,
      error: 'أدخل المبلغ وأسعار الأسهم أولاً',
    }
  }

  // التكلفة الأساسية لكل سهم (أقل عدد يحقق 1000 على الأقل)
  const withBase = valid.map((s) => {
    const baseShares = Math.ceil(MIN_PER_STOCK / s.price)
    // السعر الفعلي للسهم بعد إضافة العمولة
    const unitCost = s.price * (1 + rate)
    return { ...s, unitCost, baseShares, baseCost: baseShares * unitCost }
  })

  // لتحديد أقصى عدد أسهم ممكن: نرتب بالأرخص أساسًا وندخل الأسهم واحدًا واحدًا
  const sortedByBase = [...withBase].sort((a, b) => a.baseCost - b.baseCost)
  const included: typeof withBase = []
  let baseTotal = 0
  for (const s of sortedByBase) {
    if (baseTotal + s.baseCost <= total + EPSILON) {
      included.push(s)
      baseTotal += s.baseCost
    }
  }

  const excluded = withBase
    .filter((s) => !included.some((i) => i.id === s.id))
    .map(({ id, name, price }) => ({ id, name, price }))

  if (included.length === 0) {
    return {
      allocations: [],
      excluded,
      totalCommission: 0,
      totalSpent: 0,
      remainder: total,
      totalShares: 0,
      error: `المبلغ لا يكفي للحد الأدنى (${MIN_PER_STOCK.toLocaleString()}) لأي سهم`,
    }
  }

  // خريطة عدد الأسهم لكل سهم
  const sharesMap = new Map<string, number>()
  for (const s of included) sharesMap.set(s.id, s.baseShares)

  let remaining = total - baseTotal

  // توزيع المتبقي بالتساوي على الأسهم مع مراعاة السعر
  const perStock = remaining / included.length
  for (const s of included) {
    const extra = Math.floor(perStock / s.unitCost)
    if (extra > 0) {
      sharesMap.set(s.id, (sharesMap.get(s.id) ?? 0) + extra)
      remaining -= extra * s.unitCost
    }
  }

  // صرف الفَكّة المتبقية على أرخص الأسهم (بالتناوب) حتى يقل الباقي عن أرخص سعر
  const byPrice = [...included].sort((a, b) => a.price - b.price)
  let bought = true
  while (bought) {
    bought = false
    for (const s of byPrice) {
      if (s.unitCost <= remaining + EPSILON) {
        sharesMap.set(s.id, (sharesMap.get(s.id) ?? 0) + 1)
        remaining -= s.unitCost
        bought = true
      }
    }
  }

  // بناء النتيجة بترتيب الإدخال الأصلي
  const allocations: StockAllocation[] = valid
    .filter((s) => sharesMap.has(s.id))
    .map((s) => {
      const shares = sharesMap.get(s.id) ?? 0
      const value = shares * s.price
      const commission = value * rate
      return {
        id: s.id,
        name: s.name,
        price: s.price,
        shares,
        commission,
        cost: value + commission,
      }
    })

  const totalSpent = allocations.reduce((sum, a) => sum + a.cost, 0)
  const totalCommission = allocations.reduce((sum, a) => sum + a.commission, 0)
  const totalShares = allocations.reduce((sum, a) => sum + a.shares, 0)

  return {
    allocations,
    excluded,
    totalCommission,
    totalSpent,
    remainder: Math.max(0, total - totalSpent),
    totalShares,
  }
}
