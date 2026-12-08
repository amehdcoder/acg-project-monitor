import { certificatePasses } from './quizCertificates.ts'

export function validCertificateEmail(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value)
}
export function certificateDeliveryAllowed(percentage: number, passMark: number, completed: boolean, isLatest: boolean, email: unknown): boolean {
  return isLatest && certificatePasses(percentage, passMark, completed) && validCertificateEmail(email)
}
export function certificateCallerAllowed(isAdmin: boolean, source: string, ownerId: string | null, callerId: string): boolean {
  return isAdmin || (source === 'In-app' && ownerId === callerId)
}
export function certificateEventKey(quizId: string, resultId: string, completedAt: string): string {
  return `quiz-certificate:${quizId}:${resultId}:${completedAt}`
}