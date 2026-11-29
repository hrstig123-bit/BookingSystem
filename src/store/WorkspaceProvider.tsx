import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import {
  appointments,
  business,
  conversations,
  customers,
  messages,
  openingHours,
  services,
  staff,
  timeOff,
} from '../data/demo'
import { nowTimeDa } from '../data/selectors'
import type {
  Appointment,
  Business,
  ConversationHandler,
  MessageAuthor,
  OpeningHours,
  Service,
  TimeOff,
  WorkspaceData,
} from '../types'

type WorkspaceContextValue = {
  data: WorkspaceData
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

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null)

function cloneWorkspace(): WorkspaceData {
  return {
    business: { ...business },
    openingHours: openingHours.map((item) => ({ ...item })),
    staff: staff.map((item) => ({ ...item })),
    services: services.map((item) => ({ ...item })),
    customers: customers.map((item) => ({ ...item })),
    appointments: appointments.map((item) => ({ ...item })),
    timeOff: timeOff.map((item) => ({ ...item })),
    conversations: conversations.map((item) => ({ ...item })),
    messages: messages.map((item) => ({ ...item })),
  }
}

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
  const [data, setData] = useState<WorkspaceData>(cloneWorkspace)

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      data,
      updateBusiness(patch) {
        setData((current) => ({
          ...current,
          business: {
            ...current.business,
            ...patch,
            name: (patch.name ?? current.business.name).trim() || current.business.name,
          },
        }))
      },
      updateOpeningHours(next) {
        setData((current) => ({
          ...current,
          openingHours: next.map((item) => ({ ...item })),
        }))
      },
      addService(input) {
        setData((current) => ({
          ...current,
          services: [
            ...current.services,
            {
              id: createId('svc'),
              name: input.name.trim(),
              durationMinutes: input.durationMinutes,
              priceDkk: input.priceDkk,
            },
          ],
        }))
      },
      updateService(id, patch) {
        setData((current) => ({
          ...current,
          services: current.services.map((service) =>
            service.id === id
              ? {
                  ...service,
                  ...patch,
                  name: patch.name?.trim() || service.name,
                }
              : service,
          ),
        }))
      },
      deleteService(id) {
        setData((current) => ({
          ...current,
          services: current.services.filter((service) => service.id !== id),
        }))
      },
      updateAppointment(id, patch) {
        setData((current) => ({
          ...current,
          appointments: current.appointments.map((appointment) =>
            appointment.id === id ? { ...appointment, ...patch } : appointment,
          ),
        }))
      },
      approveAppointment(id) {
        setData((current) => ({
          ...current,
          appointments: setStatus(current.appointments, id, 'confirmed'),
        }))
      },
      declineAppointment(id) {
        setData((current) => ({
          ...current,
          appointments: setStatus(current.appointments, id, 'declined'),
        }))
      },
      cancelAppointment(id) {
        setData((current) => ({
          ...current,
          appointments: setStatus(current.appointments, id, 'cancelled'),
        }))
      },
      addTimeOff(input) {
        setData((current) => ({
          ...current,
          timeOff: [
            ...current.timeOff,
            { ...input, id: createId('off'), note: input.note.trim() },
          ],
        }))
      },
      deleteTimeOff(id) {
        setData((current) => ({
          ...current,
          timeOff: current.timeOff.filter((item) => item.id !== id),
        }))
      },
      sendMessage(conversationId, body, author) {
        const text = body.trim()
        if (!text) {
          return
        }

        setData((current) => ({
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
          messages: [
            ...current.messages,
            {
              id: createId('msg'),
              conversationId,
              sender: 'business',
              author,
              body: text,
              sentAt: nowTimeDa(),
            },
          ],
        }))
      },
      setConversationHandler(conversationId, handledBy) {
        setData((current) => ({
          ...current,
          conversations: current.conversations.map((conversation) =>
            conversation.id === conversationId ? { ...conversation, handledBy } : conversation,
          ),
        }))
      },
    }),
    [data],
  )

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

export function useWorkspace(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext)

  if (!context) {
    throw new Error('useWorkspace skal bruges inde i WorkspaceProvider')
  }

  return context
}
