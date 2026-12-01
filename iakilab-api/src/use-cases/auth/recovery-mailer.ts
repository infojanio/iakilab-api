export interface RecoveryMailer {
  sendRecovery(email: string, token: string): Promise<void>
}
