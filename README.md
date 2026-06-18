# 69Labs Voiceover Generator

A simple web app that generates AI voiceovers using the [69labs TTS API](https://69labs.vip/api-docs).

## Setup

1. Copy `.env.example` to `.env.local` and add your API key (`vk_*`):

   ```bash
   cp .env.example .env.local
   ```

2. Install dependencies and start the dev server:

   ```bash
   npm install
   npm run dev
   ```

3. Open [http://localhost:3000](http://localhost:3000)

## How it works

The app proxies requests through Next.js API routes so your API key never reaches the browser:

```
Browser → /api/tts/generate → 69labs /api/v1/tts/generate
        → /api/tts/status/:id → 69labs /api/v1/tts/status/:id
        → /api/tts/download/:id → 69labs /api/v1/tts/download/:id
```

TTS is **async**: submit a job, poll until `COMPLETED`, then download/play the MP3.

## API reference

- Docs: https://69labs.vip/api-docs
- OpenAPI: https://69labs.vip/api/docs/openapi.yaml
