import type { AppointmentStatus } from '../types'

export function formatAppointmentStatus(status: AppointmentStatus): string {
  switch (status) {
    case 'pending':
      return 'Afventer godkendelse'
    case 'confirmed':
      return 'Bekræftet'
    case 'completed':
      return 'Gennemført'
    case 'cancelled':
      return 'Aflyst'
    case 'declined':
      return 'Afvist'
  }
}

export function isActiveAppointment(status: AppointmentStatus): boolean {
  return status !== 'cancelled' && status !== 'declined'
}
