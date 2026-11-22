export type Business = {
  name: string
  city: string
  address: string
  phone: string
  email: string
  cvr: string
  website: string
  bookingIntervalMinutes: number
  reminderHours: number
}

export type Service = {
  id: string
  name: string
  durationMinutes: number
  priceDkk: number
}

export type Customer = {
  id: string
  name: string
  phone: string
  email: string
  lastVisit: string
  customerSince: string
  preferredStaff: string
  notes: string
}

export type AppointmentStatus = 'confirmed' | 'completed' | 'cancelled'

export type Appointment = {
  id: string
  customerId: string
  serviceId: string
  staffName: string
  date: string
  time: string
  status: AppointmentStatus
  notes?: string
}

export type StaffMember = {
  id: string
  name: string
  role: string
}

export type OpeningHours = {
  day: string
  closed: boolean
  open: string
  close: string
}

export type ConversationHandler = 'ai' | 'owner'

export type Conversation = {
  id: string
  customerId: string
  unread: boolean
  handledBy: ConversationHandler
}

export type MessageSender = 'customer' | 'business'
export type MessageAuthor = 'customer' | 'ai' | 'owner'

export type Message = {
  id: string
  conversationId: string
  sender: MessageSender
  author: MessageAuthor
  body: string
  sentAt: string
}

export type WorkspaceData = {
  business: Business
  openingHours: OpeningHours[]
  staff: StaffMember[]
  services: Service[]
  customers: Customer[]
  appointments: Appointment[]
  conversations: Conversation[]
  messages: Message[]
}
