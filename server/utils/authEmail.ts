export type EmailTransport = {
  apiKey: string
  from: string
  mode: 'email' | 'unavailable' | 'console'
}

export async function sendAuthEmail(
  transport: EmailTransport,
  message: { to: string, subject: string, text: string }
) {
  if (transport.mode === 'unavailable') throw new Error('Auth email transport is unavailable')

  if (transport.mode === 'console') {
    console.info(`[Development] ${message.subject} untuk ${message.to}\n${message.text}`)
    return
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${transport.apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ from: transport.from, ...message }),
    signal: AbortSignal.timeout(8000)
  })

  if (!response.ok) {
    throw new Error(`Auth email provider returned HTTP ${response.status}`)
  }
}
