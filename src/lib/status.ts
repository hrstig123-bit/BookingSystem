import type { AppointmentStatus } from '../types'

export function formatAppointmentStatus(status: AppointmentStatus): string {
  switch (status) {
    case 'confirmed':
      return 'Bekræftet'
    case 'completed':
      return 'Gennemført'
    case 'cancelled':
      return 'Aflyst'
  }
}
