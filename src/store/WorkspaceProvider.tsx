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
} from '../data/demo'
import { nowTimeDa } from '../data/selectors'
import type {
  Business,
  ConversationHandler,
  MessageAuthor,
  OpeningHours,
  Service,
  WorkspaceData,
} from '../types'

type WorkspaceContextValue = {
  data: WorkspaceData
  updateBusiness: (patch: Partial<Business>) => void
  updateOpeningHours: (next: OpeningHours[]) => void
  addService: (input: Omit<Service, 'id'>) => void
  updateService: (id: string, patch: Partial<Omit<Service, 'id'>>) => void
  deleteService: (id: string) => void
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
    conversations: conversations.map((item) => ({ ...item })),
    messages: messages.map((item) => ({ ...item })),
  }
}

function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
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
