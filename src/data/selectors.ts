import { toIsoDate } from '../lib/dates'
import { firstName } from '../lib/names'
import { isActiveAppointment } from '../lib/status'
import type {
  Appointment,
  Conversation,
  Customer,
  Message,
  Service,
  TimeOff,
  WorkspaceData,
} from '../types'

export function getCustomer(data: WorkspaceData, id: string): Customer | undefined {
  return data.customers.find((customer) => customer.id === id)
}

export function getService(data: WorkspaceData, id: string): Service | undefined {
  return data.services.find((service) => service.id === id)
}

export function getAppointment(data: WorkspaceData, id: string): Appointment | undefined {
  return data.appointments.find((appointment) => appointment.id === id)
}

export function getConversation(data: WorkspaceData, id: string): Conversation | undefined {
  return data.conversations.find((conversation) => conversation.id === id)
}

export function getTodaysAppointments(data: WorkspaceData): Appointment[] {
  const today = toIsoDate(new Date())
  return data.appointments
    .filter((appointment) => appointment.date === today && isActiveAppointment(appointment.status))
    .sort((a, b) => a.time.localeCompare(b.time))
}

export function getUpcomingAppointments(data: WorkspaceData): Appointment[] {
  const today = toIsoDate(new Date())
  return data.appointments
    .filter((appointment) => appointment.date > today && appointment.status === 'confirmed')
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
    .slice(0, 4)
}

export function getAppointmentsByDate(data: WorkspaceData, isoDate: string): Appointment[] {
  return data.appointments
    .filter((appointment) => appointment.date === isoDate && isActiveAppointment(appointment.status))
    .sort((a, b) => a.time.localeCompare(b.time))
}

export function getCustomerAppointments(data: WorkspaceData, customerId: string): Appointment[] {
  return data.appointments
    .filter((appointment) => appointment.customerId === customerId)
    .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time))
}

export function getCustomerLastVisitDate(data: WorkspaceData, customer: Customer): string {
  const today = toIsoDate(new Date())
  const past = getCustomerAppointments(data, customer.id).find(
    (appointment) => appointment.date <= today && isActiveAppointment(appointment.status),
  )

  return past?.date ?? customer.lastVisit
}

export function displayStaffName(data: WorkspaceData, name: string): string {
  const member = data.staff.find(
    (staff) => staff.name === name || firstName(staff.name) === name,
  )

  return member?.name ?? name
}

/** Summen af dagens godkendte aftaler (afventende bookinger tæller ikke med). */
export function getTodaysRevenue(data: WorkspaceData): number {
  return getTodaysAppointments(data)
    .filter((appointment) => appointment.status === 'confirmed' || appointment.status === 'completed')
    .reduce((total, appointment) => {
      const service = getService(data, appointment.serviceId)
      return total + (service?.priceDkk ?? 0)
    }, 0)
}

export function getUnreadMessageCount(data: WorkspaceData): number {
  return data.conversations.filter((conversation) => conversation.unread).length
}

export function getConversationMessages(data: WorkspaceData, conversationId: string): Message[] {
  return data.messages.filter((message) => message.conversationId === conversationId)
}

export function getLastMessage(data: WorkspaceData, conversationId: string): Message | undefined {
  const thread = getConversationMessages(data, conversationId)
  return thread[thread.length - 1]
}

export function getConversationByCustomer(
  data: WorkspaceData,
  customerId: string,
): Conversation | undefined {
  return data.conversations.find((conversation) => conversation.customerId === customerId)
}

export function nowTimeDa(): string {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

export function getPendingAppointments(data: WorkspaceData): Appointment[] {
  return data.appointments
    .filter((appointment) => appointment.status === 'pending')
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
}

export function getTimeOffByDate(data: WorkspaceData, isoDate: string): TimeOff[] {
  return data.timeOff
    .filter((item) => item.date === isoDate)
    .sort((a, b) => a.start.localeCompare(b.start))
}
