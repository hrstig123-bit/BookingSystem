import type { Customer } from '../types'

const collator = new Intl.Collator('da-DK', { sensitivity: 'base' })

export const DANISH_LETTERS = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
  'K',
  'L',
  'M',
  'N',
  'O',
  'P',
  'Q',
  'R',
  'S',
  'T',
  'U',
  'V',
  'W',
  'X',
  'Y',
  'Z',
  'Æ',
  'Ø',
  'Å',
] as const

export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName
}

export function lastName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/)
  return parts.slice(1).join(' ')
}

export function firstLetterDa(name: string): string {
  const letter = firstName(name).charAt(0)
  return letter ? letter.toLocaleUpperCase('da-DK') : '#'
}

export function sortCustomersByName(customers: Customer[]): Customer[] {
  return [...customers].sort((a, b) => {
    const byFirst = collator.compare(firstName(a.name), firstName(b.name))
    if (byFirst !== 0) {
      return byFirst
    }

    const byLast = collator.compare(lastName(a.name), lastName(b.name))
    if (byLast !== 0) {
      return byLast
    }

    return collator.compare(a.name, b.name)
  })
}

export function groupCustomersByFirstLetter(customers: Customer[]): Array<{
  letter: string
  customers: Customer[]
}> {
  const groups = new Map<string, Customer[]>()

  for (const customer of sortCustomersByName(customers)) {
    const letter = firstLetterDa(customer.name)
    const group = groups.get(letter)

    if (group) {
      group.push(customer)
    } else {
      groups.set(letter, [customer])
    }
  }

  return Array.from(groups.entries()).map(([letter, grouped]) => ({
    letter,
    customers: grouped,
  }))
}

export function nearestLetter(target: string, available: string[]): string | null {
  if (available.length === 0) {
    return null
  }

  if (available.includes(target)) {
    return target
  }

  const targetIndex = DANISH_LETTERS.indexOf(target as (typeof DANISH_LETTERS)[number])
  if (targetIndex < 0) {
    return available[0]
  }

  let best = available[0]
  let bestDistance = Infinity

  for (const letter of available) {
    const letterIndex = DANISH_LETTERS.indexOf(letter as (typeof DANISH_LETTERS)[number])
    const distance = Math.abs(letterIndex - targetIndex)

    if (
      distance < bestDistance ||
      (distance === bestDistance && letterIndex > DANISH_LETTERS.indexOf(best as (typeof DANISH_LETTERS)[number]))
    ) {
      best = letter
      bestDistance = distance
    }
  }

  return best
}

export function filterCustomers(customers: Customer[], query: string): Customer[] {
  const needle = query.trim().toLocaleLowerCase('da-DK')

  if (!needle) {
    return customers
  }

  const compact = needle.replace(/\s+/g, '')

  return customers.filter((customer) => {
    const name = customer.name.toLocaleLowerCase('da-DK')
    const email = customer.email.toLocaleLowerCase('da-DK')
    const phone = customer.phone.replace(/\s+/g, '')

    return name.includes(needle) || email.includes(needle) || phone.includes(compact)
  })
}

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/\s+/g, ' ').trim()
}

/** Antal bogstaver der skal ændres for at gå fra a til b. */
function editDistance(a: string, b: string): number {
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = previous[0]
    previous[0] = i
    for (let j = 1; j <= b.length; j += 1) {
      const above = previous[j]
      previous[j] = Math.min(
        previous[j] + 1,
        previous[j - 1] + 1,
        diagonal + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
      diagonal = above
    }
  }
  return previous[b.length]
}

function phoneKey(phone: string): string {
  return phone.replace(/\D/g, '').slice(-8)
}

/**
 * Kunder der sandsynligvis er den samme person: samme telefon/mail,
 * eller næsten samme navn (fx "Peter Bo", "peter bo", "Prter Bo").
 */
export function findPossibleDuplicates(customer: Customer, customers: Customer[]): Customer[] {
  const name = normalizeName(customer.name)
  const phone = phoneKey(customer.phone)
  const email = customer.email.trim().toLowerCase()

  return customers.filter((other) => {
    if (other.id === customer.id) {
      return false
    }
    if (phone.length === 8 && phoneKey(other.phone) === phone) {
      return true
    }
    if (email && other.email.trim().toLowerCase() === email) {
      return true
    }
    const otherName = normalizeName(other.name)
    const allowed = Math.min(name.length, otherName.length) <= 4 ? 1 : 2
    return editDistance(name, otherName) <= allowed
  })
}

/** "peter bo" og "PETER BO" bliver til "Peter Bo". Navne med blandede store/små bogstaver røres ikke. */
export function tidyName(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word) =>
      word === word.toLowerCase() || word === word.toUpperCase()
        ? word
            .toLowerCase()
            .replace(/(^|-)(\p{L})/gu, (_match, dash: string, letter: string) => dash + letter.toUpperCase())
        : word,
    )
    .join(' ')
}
