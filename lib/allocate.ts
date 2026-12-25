import { buyFees, type BrokerFees } from './fees'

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
  fees: number
  /** إجمالي التكلفة شامل الرسوم */
  cost: number
}

export interface AllocationResult {
  allocations: StockAllocation[]
  excluded: StockInput[]
  totalFees: number
  /** إجمالي المصروف شامل الرسوم */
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
 * 1- كل سهم لازم يتصرف عليه 1000 على الأقل قبل الرسوم (أساس)
 * 2- المتبقي يتوزع بالتساوي على الأسهم مع مراعاة سعر كل سهم
 * 3- أي فَكّة متبقية تتصرف على أرخص الأسهم لتقليل الباقي لأقل من تكلفة أرخص سهم
 *
 * رسوم الشراء بتتخصم من نفس المبلغ، وكل سهم بيتحسب كأمر شراء واحد
 */
export function allocate(
  total: number,
  stocks: StockInput[],
  broker: BrokerFees,
): AllocationResult {
  const costOf = (price: number, shares: number) => {
    const value = price * shares
    return value + buyFees(value, broker)
  }

  const valid = stocks.filter((s) => s.price > 0)

  if (valid.length === 0 || total <= 0) {
    return {
      allocations: [],
      excluded: [],
      totalFees: 0,
      totalSpent: 0,
      remainder: total,
      totalShares: 0,
      error: 'أدخل المبلغ وأسعار الأسهم أولاً',
    }
  }

  // التكلفة الأساسية لكل سهم (أقل عدد يحقق 1000 على الأقل)
  const withBase = valid.map((s) => {
    const baseShares = Math.ceil(MIN_PER_STOCK / s.price)
    return { ...s, baseShares, baseCost: costOf(s.price, baseShares) }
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
      totalFees: 0,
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
    // أكبر عدد أسهم تكلفته بالرسوم في حدود نصيب السهم
    const budget = s.baseCost + perStock + EPSILON
    let shares = s.baseShares
    let tooMany = Math.floor(budget / s.price) + 1
    while (tooMany - shares > 1) {
      const middle = Math.floor((shares + tooMany) / 2)
      if (costOf(s.price, middle) <= budget) shares = middle
      else tooMany = middle
    }
    sharesMap.set(s.id, shares)
    remaining -= costOf(s.price, shares) - s.baseCost
  }

  // صرف الفَكّة المتبقية على أرخص الأسهم (بالتناوب) حتى يقل الباقي عن تكلفة أرخص سهم
  const byPrice = [...included].sort((a, b) => a.price - b.price)
  let bought = true
  while (bought) {
    bought = false
    for (const s of byPrice) {
      const shares = sharesMap.get(s.id) ?? 0
      const nextCost = costOf(s.price, shares + 1) - costOf(s.price, shares)
      if (nextCost <= remaining + EPSILON) {
        sharesMap.set(s.id, shares + 1)
        remaining -= nextCost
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
      const fees = buyFees(value, broker)
      return {
        id: s.id,
        name: s.name,
        price: s.price,
        shares,
        fees,
        cost: value + fees,
      }
    })

  const totalSpent = allocations.reduce((sum, a) => sum + a.cost, 0)
  const totalFees = allocations.reduce((sum, a) => sum + a.fees, 0)
  const totalShares = allocations.reduce((sum, a) => sum + a.shares, 0)

  return {
    allocations,
    excluded,
    totalFees,
    totalSpent,
    remainder: Math.max(0, total - totalSpent),
    totalShares,
  }
}
