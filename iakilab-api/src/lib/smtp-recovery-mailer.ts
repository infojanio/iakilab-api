import nodemailer from 'nodemailer'
import { z } from 'zod'
import { AppError } from '../domain.js'
import type { RecoveryMailer } from '../use-cases/auth/recovery-mailer.js'

export function makeSmtpRecoveryMailer(origins: string[]): RecoveryMailer | undefined {
  if (!process.env.SMTP_HOST) return undefined

  const settings = z.object({
    SMTP_HOST: z.string().min(1),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535),
    SMTP_USER: z.string().min(1),
    SMTP_PASSWORD: z.string().min(1),
    SMTP_FROM: z.email(),
    PASSWORD_RESET_ORIGIN: z.url(),
  }).parse(process.env)
  const origin = new URL(settings.PASSWORD_RESET_ORIGIN)
  if (!origins.includes(origin.origin) || origin.origin !== settings.PASSWORD_RESET_ORIGIN) {
    throw new Error('PASSWORD_RESET_ORIGIN must be a configured WEB_ORIGINS origin')
  }

  const transporter = nodemailer.createTransport({
    host: settings.SMTP_HOST,
    port: settings.SMTP_PORT,
    secure: settings.SMTP_PORT === 465,
    requireTLS: settings.SMTP_PORT !== 465,
    auth: { user: settings.SMTP_USER, pass: settings.SMTP_PASSWORD },
    connectionTimeout: 10_000,
    socketTimeout: 15_000,
  })

  return {
    async sendRecovery(email, token) {
      const link = new URL('/definir-senha', origin)
      link.hash = new URLSearchParams({ token }).toString()
      try {
        await transporter.sendMail({
          from: settings.SMTP_FROM,
          to: email,
          subject: 'Defina sua senha no IAkiLab',
          text: 'Use este link para definir sua senha: ' + link.toString() +
            '\nO link expira em 15 minutos e pode ser usado uma vez.',
        })
      } catch {
        throw new AppError(503, 'RECOVERY_DELIVERY_FAILED')
      }
    },
  }
}
