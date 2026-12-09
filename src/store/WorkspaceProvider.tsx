import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { nowTimeDa } from '../data/selectors'
import { tidyName } from '../lib/names'
import { ApiError, api } from '../lib/api'
import type {
  Appointment,
  Business,
  ConversationHandler,
  Customer,
  MessageAuthor,
  OpeningHours,
  Service,
  StaffMember,
  TimeOff,
  WorkspaceData,
} from '../types'

export type NewCustomer = Pick<Customer, 'name' | 'phone' | 'email' | 'notes'>
export type NewAppointment = Omit<Appointment, 'id' | 'status'>
export type SignupInput = {
  salon: string
  name: string
  email: string
  password: string
  code: string
  acceptedTerms: boolean
}

type WorkspaceContextValue = {
  data: WorkspaceData
  logout: () => Promise<void>
  changePassword: (current: string, next: string) => Promise<void>
  addStaff: (input: Omit<StaffMember, 'id'>) => void
  updateStaff: (id: string, patch: Partial<Omit<StaffMember, 'id'>>) => void
  deleteStaff: (id: string) => void
  addCustomer: (input: NewCustomer) => string
  updateCustomer: (id: string, patch: Partial<NewCustomer>) => void
  deleteCustomer: (id: string) => void
  addAppointment: (input: NewAppointment) => string
  updateBusiness: (patch: Partial<Business>) => void
  updateOpeningHours: (next: OpeningHours[]) => void
  addService: (input: Omit<Service, 'id'>) => void
  updateService: (id: string, patch: Partial<Omit<Service, 'id'>>) => void
  deleteService: (id: string) => void
  updateAppointment: (id: string, patch: Partial<Omit<Appointment, 'id'>>) => void
  approveAppointment: (id: string) => void
  declineAppointment: (id: string) => void
  cancelAppointment: (id: string) => void
  addTimeOff: (input: Omit<TimeOff, 'id'>) => void
  deleteTimeOff: (id: string) => void
  sendMessage: (conversationId: string, body: string, author: MessageAuthor) => void
  setConversationHandler: (conversationId: string, handledBy: ConversationHandler) => void
}

type SessionState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: WorkspaceData }

type SessionContextValue = {
  state: SessionState
  login: (email: string, password: string) => Promise<void>
  signup: (input: SignupInput) => Promise<void>
  reload: () => Promise<void>
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null)
const SessionContext = createContext<SessionContextValue | null>(null)

function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

function setStatus(
  list: Appointment[],
  id: string,
  status: Appointment['status'],
): Appointment[] {
  return list.map((appointment) => (appointment.id === id ? { ...appointment, status } : appointment))
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading' })

  const reload = useCallback(async () => {
    try {
      const data = await api.get<WorkspaceData>('/api/workspace')
      setState({ status: 'ready', data })
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setState({ status: 'signed-out' })
      } else {
        setState({ status: 'error', message: 'Kunne ikke hente data. Tjek forbindelsen og prøv igen.' })
      }
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const login = useCallback(
    async (email: string, password: string) => {
      await api.post('/api/auth/login', { email, password })
      await reload()
    },
    [reload],
  )

  const signup = useCallback(
    async (input: SignupInput) => {
      await api.post('/api/auth/signup', input)
      await reload()
    },
    [reload],
  )

  const sessionValue = useMemo(
    () => ({ state, login, signup, reload }),
    [state, login, signup, reload],
  )

  // Ændringer vises med det samme og gemmes bagefter. Fejler gemningen,
  // hentes data forfra, så skærmen altid viser det, der faktisk er gemt.
  // Gemninger sendes én ad gangen i den rækkefølge, de sker (fx ny kunde før aftalen).
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const saveCount = useRef(0)
  const save = useCallback(
    (send: () => Promise<unknown>) => {
      saveCount.current += 1
      const request = queue.current.then(send)
      queue.current = request.catch(() => undefined)
      request.catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) {
          setState({ status: 'signed-out' })
          return
        }

        window.alert(
          error instanceof ApiError && error.message
            ? `Ændringen blev ikke gemt: ${error.message}`
            : 'Ændringen blev ikke gemt. Tjek forbindelsen og prøv igen.',
        )
        void reload()
      })
    },
    [reload],
  )

  // Henter nye bookinger fra bookingsiden i baggrunden, så kalenderen ikke skal genindlæses.
  // Venter til egne ændringer er gemt, og bruger kun svaret, hvis man ikke har ændret noget imens.
  const isReady = state.status === 'ready'
  useEffect(() => {
    if (!isReady) {
      return
    }

    let busy = false
    async function refresh() {
      if (busy || document.visibilityState !== 'visible') {
        return
      }
      busy = true
      try {
        await queue.current
        const before = saveCount.current
        const data = await api.get<WorkspaceData>('/api/workspace')
        if (saveCount.current === before) {
          setState((current) => (current.status === 'ready' ? { status: 'ready', data } : current))
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          setState({ status: 'signed-out' })
        }
        // Andre fejl (fx ingen net) ignoreres – vi prøver igen næste gang.
      } finally {
        busy = false
      }
    }

    const timer = window.setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [isReady])

  const update = useCallback((fn: (current: WorkspaceData) => WorkspaceData) => {
    setState((current) => (current.status === 'ready' ? { status: 'ready', data: fn(current.data) } : current))
  }, [])

  const workspaceValue = useMemo<WorkspaceContextValue | null>(() => {
    if (state.status !== 'ready') {
      return null
    }

    const data = state.data

    return {
      data,
      async logout() {
        await api.post('/api/auth/logout').catch(() => undefined)
        setState({ status: 'signed-out' })
      },
      async changePassword(current, next) {
        await api.post('/api/password', { current, next })
      },
      addStaff(input) {
        const member: StaffMember = { id: createId('stf'), name: input.name.trim(), role: input.role.trim() }
        update((current) => ({ ...current, staff: [...current.staff, member] }))
        save(() => api.post('/api/staff', member))
      },
      updateStaff(id, patch) {
        update((current) => ({
          ...current,
          staff: current.staff.map((member) =>
            member.id === id ? { ...member, ...patch, name: patch.name?.trim() || member.name } : member,
          ),
        }))
        save(() => api.patch(`/api/staff/${id}`, patch))
      },
      deleteStaff(id) {
        update((current) => ({ ...current, staff: current.staff.filter((member) => member.id !== id) }))
        save(() => api.delete(`/api/staff/${id}`))
      },
      addCustomer(input) {
        const customer: Customer = {
          id: createId('cus'),
          name: tidyName(input.name),
          phone: input.phone.trim(),
          email: input.email.trim(),
          notes: input.notes.trim(),
          lastVisit: '',
          customerSince: new Intl.DateTimeFormat('da-DK', { month: 'long', year: 'numeric' }).format(new Date()),
          preferredStaff: '',
        }
        update((current) => ({ ...current, customers: [...current.customers, customer] }))
        save(() => api.post('/api/customers', customer))
        return customer.id
      },
      updateCustomer(id, patch) {
        update((current) => ({
          ...current,
          customers: current.customers.map((customer) =>
            customer.id === id
              ? { ...customer, ...patch, name: patch.name?.trim() || customer.name }
              : customer,
          ),
        }))
        save(() => api.patch(`/api/customers/${id}`, patch))
      },
      deleteCustomer(id) {
        update((current) => {
          const conversationIds = new Set(
            current.conversations.filter((item) => item.customerId === id).map((item) => item.id),
          )
          return {
            ...current,
            customers: current.customers.filter((customer) => customer.id !== id),
            appointments: current.appointments.filter((appointment) => appointment.customerId !== id),
            conversations: current.conversations.filter((item) => !conversationIds.has(item.id)),
            messages: current.messages.filter((message) => !conversationIds.has(message.conversationId)),
          }
        })
        save(() => api.delete(`/api/customers/${id}`))
      },
      addAppointment(input) {
        const appointment: Appointment = {
          ...input,
          id: createId('apt'),
          status: 'confirmed',
          notes: input.notes?.trim() || undefined,
        }
        update((current) => ({ ...current, appointments: [...current.appointments, appointment] }))
        save(() => api.post('/api/appointments', appointment))
        return appointment.id
      },
      updateBusiness(patch) {
        update((current) => ({
          ...current,
          business: {
            ...current.business,
            ...patch,
            name: (patch.name ?? current.business.name).trim() || current.business.name,
          },
        }))
        save(() => api.patch('/api/business', patch))
      },
      updateOpeningHours(next) {
        update((current) => ({
          ...current,
          openingHours: next.map((item) => ({ ...item })),
        }))
        save(() => api.put('/api/opening-hours', next))
      },
      addService(input) {
        const service: Service = {
          id: createId('svc'),
          name: input.name.trim(),
          durationMinutes: input.durationMinutes,
          priceDkk: input.priceDkk,
        }
        update((current) => ({ ...current, services: [...current.services, service] }))
        save(() => api.post('/api/services', service))
      },
      updateService(id, patch) {
        update((current) => ({
          ...current,
          services: current.services.map((service) =>
            service.id === id
              ? { ...service, ...patch, name: patch.name?.trim() || service.name }
              : service,
          ),
        }))
        save(() => api.patch(`/api/services/${id}`, patch))
      },
      deleteService(id) {
        update((current) => ({
          ...current,
          services: current.services.filter((service) => service.id !== id),
        }))
        save(() => api.delete(`/api/services/${id}`))
      },
      updateAppointment(id, patch) {
        update((current) => ({
          ...current,
          appointments: current.appointments.map((appointment) =>
            appointment.id === id ? { ...appointment, ...patch } : appointment,
          ),
        }))
        save(() => api.patch(`/api/appointments/${id}`, { notes: null, ...patch }))
      },
      approveAppointment(id) {
        update((current) => ({ ...current, appointments: setStatus(current.appointments, id, 'confirmed') }))
        save(() => api.patch(`/api/appointments/${id}`, { status: 'confirmed' }))
      },
      declineAppointment(id) {
        update((current) => ({ ...current, appointments: setStatus(current.appointments, id, 'declined') }))
        save(() => api.patch(`/api/appointments/${id}`, { status: 'declined' }))
      },
      cancelAppointment(id) {
        update((current) => ({ ...current, appointments: setStatus(current.appointments, id, 'cancelled') }))
        save(() => api.patch(`/api/appointments/${id}`, { status: 'cancelled' }))
      },
      addTimeOff(input) {
        const item: TimeOff = { ...input, id: createId('off'), note: input.note.trim() }
        update((current) => ({ ...current, timeOff: [...current.timeOff, item] }))
        save(() => api.post('/api/time-off', item))
      },
      deleteTimeOff(id) {
        update((current) => ({
          ...current,
          timeOff: current.timeOff.filter((item) => item.id !== id),
        }))
        save(() => api.delete(`/api/time-off/${id}`))
      },
      sendMessage(conversationId, body, author) {
        const text = body.trim()
        if (!text) {
          return
        }

        const message = {
          id: createId('msg'),
          conversationId,
          sender: 'business' as const,
          author,
          body: text,
          sentAt: nowTimeDa(),
        }
        update((current) => ({
          ...current,
          conversations: current.conversations.map((conversation) =>
            conversation.id === conversationId
              ? {
                  ...conversation,
                  unread: false,
                  handledBy: author === 'owner' ? 'owner' : conversation.handledBy,
                }
              : conversation,
          ),
          messages: [...current.messages, message],
        }))
        save(() => api.post(`/api/conversations/${conversationId}/messages`, message))
      },
      setConversationHandler(conversationId, handledBy) {
        update((current) => ({
          ...current,
          conversations: current.conversations.map((conversation) =>
            conversation.id === conversationId ? { ...conversation, handledBy } : conversation,
          ),
        }))
        save(() => api.patch(`/api/conversations/${conversationId}`, { handledBy }))
      },
    }
  }, [state, save, update])

  return (
    <SessionContext.Provider value={sessionValue}>
      <WorkspaceContext.Provider value={workspaceValue}>{children}</WorkspaceContext.Provider>
    </SessionContext.Provider>
  )
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext)

  if (!context) {
    throw new Error('useSession skal bruges inde i WorkspaceProvider')
  }

  return context
}

export function useWorkspace(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext)

  if (!context) {
    throw new Error('useWorkspace kræver, at brugeren er logget ind og data er hentet')
  }

  return context
}
