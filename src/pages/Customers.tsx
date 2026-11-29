import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CustomerForm } from '../components/CustomerForm'
import { Modal, ModalHeader } from '../components/Modal'
import { getCustomerLastVisitDate } from '../data/selectors'
import { formatShortDateDa } from '../lib/dates'
import {
  DANISH_LETTERS,
  filterCustomers,
  groupCustomersByFirstLetter,
  nearestLetter,
} from '../lib/names'
import { useWorkspace } from '../store/WorkspaceProvider'

const SECTION_MARKER = 120

function sectionId(letter: string): string {
  return `kunde-bogstav-${letter}`
}

export function CustomersPage() {
  const { data, addCustomer } = useWorkspace()
  const navigate = useNavigate()
  const [adding, setAdding] = useState(false)
  const [query, setQuery] = useState('')
  const [activeLetter, setActiveLetter] = useState<string>('A')

  const filtered = useMemo(
    () => filterCustomers(data.customers, query),
    [data.customers, query],
  )
  const groups = useMemo(() => groupCustomersByFirstLetter(filtered), [filtered])
  const availableLetters = useMemo(() => groups.map((group) => group.letter), [groups])

  useEffect(() => {
    if (availableLetters.length === 0) {
      return
    }

    if (!availableLetters.includes(activeLetter)) {
      setActiveLetter(availableLetters[0])
    }
  }, [availableLetters, activeLetter])

  useEffect(() => {
    function updateActiveLetter() {
      if (groups.length === 0) {
        return
      }

      let current = groups[0].letter

      for (const group of groups) {
        const element = document.getElementById(sectionId(group.letter))
        if (!element) {
          continue
        }

        if (element.getBoundingClientRect().top <= SECTION_MARKER) {
          current = group.letter
        }
      }

      setActiveLetter(current)
    }

    updateActiveLetter()
    window.addEventListener('scroll', updateActiveLetter, { passive: true })
    return () => window.removeEventListener('scroll', updateActiveLetter)
  }, [groups])

  function jumpToLetter(letter: string) {
    const target = nearestLetter(letter, availableLetters)
    if (!target) {
      return
    }

    const element = document.getElementById(sectionId(target))
    if (!element) {
      return
    }

    const top = window.scrollY + element.getBoundingClientRect().top - 16
    window.scrollTo(0, Math.max(0, top))
    setActiveLetter(target)
  }

  return (
    <div className="stack">
      <header className="page-header page-header--split">
        <div>
        <p className="eyebrow">Kunder</p>
        <h1>
          {filtered.length === data.customers.length
            ? `${data.customers.length} kunder`
            : `${filtered.length} af ${data.customers.length} kunder`}
        </h1>
        </div>
        <button type="button" className="primary-button" onClick={() => setAdding(true)}>
          Ny kunde
        </button>
      </header>

      {adding ? (
        <Modal label="Ny kunde" onClose={() => setAdding(false)}>
          <ModalHeader title="Ny kunde" onClose={() => setAdding(false)} />
          <CustomerForm
            submitLabel="Opret kunde"
            onCancel={() => setAdding(false)}
            onSubmit={(value) => {
              const id = addCustomer(value)
              setAdding(false)
              navigate(`/kunder/${id}`)
            }}
          />
        </Modal>
      ) : null}

      <label className="search-field">
        <span className="sr-only">Søg kunder</span>
        <input
          type="search"
          value={query}
          placeholder="Søg"
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>

      <section className="panel contacts-panel">
        <div className="contacts-book">
          <div className="contacts-book__list">
            {groups.length === 0 ? (
              <p className="empty-panel">
                {data.customers.length === 0
                  ? 'Du har ingen kunder endnu. Tryk “Ny kunde” for at tilføje den første.'
                  : 'Ingen kunder matcher søgningen.'}
              </p>
            ) : (
              groups.map((group) => (
                <div
                  key={group.letter}
                  id={sectionId(group.letter)}
                  className="alpha-group"
                >
                  <h2 className="alpha-group__letter">{group.letter}</h2>
                  <ul className="list">
                    {group.customers.map((customer) => (
                      <li key={customer.id}>
                        <Link to={`/kunder/${customer.id}`} className="list-row">
                          <div className="list-row__body">
                            <p className="list-row__title">{customer.name}</p>
                            <p className="list-row__meta">
                              {[customer.phone, customer.email].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                          <span className="list-row__value">
                            Sidst {formatShortDateDa(getCustomerLastVisitDate(data, customer))}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>

          <nav className="contacts-index" aria-label="Alfabetisk indeks">
            {DANISH_LETTERS.map((letter) => {
              const hasCustomers = availableLetters.includes(letter)

              return (
                <button
                  key={letter}
                  type="button"
                  className={`contacts-index__letter${
                    activeLetter === letter ? ' is-active' : ''
                  }${hasCustomers ? '' : ' is-empty'}`}
                  aria-current={activeLetter === letter ? 'true' : undefined}
                  onClick={() => jumpToLetter(letter)}
                >
                  {letter}
                </button>
              )
            })}
          </nav>
        </div>
      </section>
    </div>
  )
}
