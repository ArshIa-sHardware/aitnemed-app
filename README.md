# AitneMed.AI

A prototype voice companion for people living with dementia. It speaks to the patient in a warm, familiar way using their life story, and alerts a caregiver when the patient may need water, medication, the bathroom or help.

> **All patient data in this repository is fictional.** The sample profile in `data/patientProfile.json` ("Mr. Wei Chen") is an invented example. Do not enter real patient information into this prototype. It is not a medical device.

## What it does

- The caregiver sets up a patient profile (life story, language, medications) and can clone a loved one's voice.
- The patient talks to the app. Speech is turned into text, an AI model replies using the life story, and the reply is spoken aloud.
- The caregiver screen shows alerts raised during the conversation.

## Stack

Next.js 14, TypeScript, Tailwind, Prisma with SQLite, NextAuth. External services: Groq (chat and speech to text), ElevenLabs (voice), optional Google Cloud speech to text. API keys go in `.env.local` (see `.env.example`); never commit them.

## Run it

```sh
npm ci
cp .env.example .env.local   # then fill in your own keys
npx prisma generate
npx prisma db push           # creates the local SQLite file, which is not committed
npm run dev
```

## Status and known limits

- Prototype. The login system and the older routes have not been security reviewed.
- Some routes (`/api/messages`, `/api/speak`, `/api/clone-voice`) do not check for a signed in user, so anyone who finds a deployed copy could spend your API credits. Do not deploy it publicly as is.
- `npm run build` currently stops on a TypeScript error in `app/page.tsx` (`SpeechRecognitionEvent` is not defined). `npm run dev` is unaffected.
- No automated tests.

## Contributors

From the git history: shina. 
