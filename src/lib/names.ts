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
