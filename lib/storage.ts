import type { StockInput } from '@/lib/allocate'

export interface SavedInputs {
  total: string
  brokerFixed: string
  brokerPercent: string
  stocks: StockInput[]
}

const STORAGE_KEY = 'stock-calculator:inputs'

function isStock(value: unknown): value is StockInput {
  if (typeof value !== 'object' || value === null) return false
  const s = value as Record<string, unknown>
  return (
    typeof s.id === 'string' &&
    typeof s.name === 'string' &&
    typeof s.price === 'number'
  )
}

/** آخر مدخلات محفوظة على المتصفح، أو null لو مفيش أو لو البيانات تالفة */
export function loadInputs(): SavedInputs | null {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (
      typeof data?.total !== 'string' ||
      typeof data.brokerFixed !== 'string' ||
      typeof data.brokerPercent !== 'string' ||
      !Array.isArray(data.stocks) ||
      !data.stocks.every(isStock)
    ) {
      return null
    }
    return {
      total: data.total,
      brokerFixed: data.brokerFixed,
      brokerPercent: data.brokerPercent,
      stocks: data.stocks,
    }
  } catch {
    return null
  }
}

export function saveInputs(inputs: SavedInputs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(inputs))
  } catch {
    // التخزين ممنوع أو ممتلئ: الحاسبة تفضل شغالة من غير حفظ
  }
}
