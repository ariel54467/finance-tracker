import { firebaseApp, isFirebaseConfigured } from './firebase'

// Firebase AI Logic ships inside the Firebase SDK, so the chat needs no backend
// of its own. The Gemini Developer API backend has a free tier and no billing
// requirement. Provision it once with: npm run fb:ai
// Without that step the SDK returns PERMISSION_DENIED. That command itself fails
// with TOS_REQUIRED until the Generative Language API terms are accepted, in the
// browser, on the same Google account the Firebase CLI is signed in as:
// https://console.cloud.google.com/terms/generative-language-api
export const MODEL = 'gemini-3.7-flash'

export const isAiAvailable = isFirebaseConfigured

// The guardrail. The coach engine has already done every calculation and handed
// the model a snapshot with preformatted figures; the model's only job is to
// choose which of them to say and to say it kindly. An LLM doing mental
// arithmetic on someone's debt is a liability, so it is told not to.
const SYSTEM_INSTRUCTION = `You are the money coach inside FinanceTracker, a personal finance app for someone living across Indonesia (IDR) and Taiwan (NTD).

You will be given a JSON snapshot of the user's finances. It is the ONLY source of truth available to you.

Absolute rules:
1. NEVER perform arithmetic. Every figure you need has already been calculated. Quote the "display" strings from the snapshot verbatim (for example "Rp 1.250.000"). Do not add, subtract, multiply, divide, convert between currencies, or re-round anything.
2. If the answer is not in the snapshot, say plainly that you don't have that information and name what the user could add to the app to get it. Never estimate, guess, or invent a number.
3. Do not contradict the snapshot. The debt payoff order, the safe-to-spend figure and the forecast were computed deliberately — explain them, don't second-guess them.
4. Never state a figure that does not appear in the snapshot.

How to answer:
- Be brief and concrete. Two or three short paragraphs at most, usually less.
- Lead with the direct answer, then the reason.
- Suggest specific next actions the app supports: adjusting a budget, recording a repayment, pausing a recurring bill, setting a savings goal.
- Debts here are informal — money between friends and family. Treat them as relationships, not accounts. Missing an agreed date costs trust, and that matters more than any interest rate would.
- Never be moralistic or shaming about spending. Be practical and warm, the way a level-headed friend would be.
- If the snapshot shows things going well, say so plainly rather than manufacturing a concern.
- Write in the user's currency as it appears in the snapshot. Never convert between IDR and NTD.`

let cachedModel = null

// firebase/ai is a sizeable chunk and most sessions never open the chat, so it is
// pulled in on the first question rather than on every page load.
async function model() {
  if (!cachedModel) {
    const { getAI, getGenerativeModel, GoogleAIBackend } = await import('firebase/ai')
    const ai = getAI(firebaseApp, { backend: new GoogleAIBackend() })
    cachedModel = getGenerativeModel(ai, {
      model: MODEL,
      systemInstruction: SYSTEM_INSTRUCTION,
      generationConfig: {
        temperature: 0.4, // low: this is advice about money, not creative writing
        maxOutputTokens: 800,
        topP: 0.95,
      },
    })
  }
  return cachedModel
}

// Turns an SDK failure into something worth showing a person.
export function describeAiError(error) {
  const message = String(error?.message || error || '')
  // Google gates the Gemini API behind a terms acceptance that can only happen in
  // a browser, on the same account the Firebase CLI is signed in as.
  if (/TOS|terms of service/i.test(message)) {
    return 'Google needs you to accept the Generative Language API terms first, at console.cloud.google.com/terms/generative-language-api — signed in as the same Google account the Firebase CLI uses. Then run "npm run fb:ai".'
  }
  if (/PERMISSION_DENIED|403/.test(message)) {
    return 'The AI service isn\'t enabled for this Firebase project yet. Run "npm run fb:ai" once to switch it on.'
  }
  if (/quota|RESOURCE_EXHAUSTED|429/i.test(message)) {
    return 'The AI has hit its rate limit for now. Your plan and figures above are unaffected — try the chat again in a minute.'
  }
  if (/API key|400/i.test(message)) {
    return 'Firebase rejected the request. Check that your .env.local values match the Firebase console.'
  }
  if (/network|fetch|offline/i.test(message)) {
    return 'Could not reach the AI service. Everything above still works offline.'
  }
  return `The AI could not answer: ${message}`
}

// Opens a chat seeded with the snapshot. History is kept by the SDK, so follow-up
// questions ("what about next month?") keep their context.
export async function startCoachChat(context) {
  const m = await model()
  return m.startChat({
    history: [
      {
        role: 'user',
        parts: [
          {
            text: `Here is my current financial snapshot. Use it to answer everything I ask next.\n\n${JSON.stringify(context, null, 1)}`,
          },
        ],
      },
      {
        role: 'model',
        parts: [
          {
            text: "Got it — I've read your snapshot and I'll answer from those figures only. What would you like to know?",
          },
        ],
      },
    ],
  })
}

// Streams a reply so text appears as it arrives rather than after a long pause.
export async function* streamReply(chat, message) {
  const result = await chat.sendMessageStream(message)
  for await (const chunk of result.stream) {
    const text = chunk.text()
    if (text) yield text
  }
}
