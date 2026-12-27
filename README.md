# VYBE — Next-Generation 3D Communication, Study & Social Platform

VYBE is a full-stack, real-time 3D communication platform designed initially for educational & exam collaboration while supporting general-purpose messaging, audio/video calling, file sharing, virtual 3D rooms, and 10 live multiplayer mini-games.

---

## Key Modules Implemented

1. **Spatial 3D Social Experience (`React Three Fiber` + `Three.js`)**
   - Animated 3D hero hub on the dashboard & dedicated **3D Spaces** rooms (*Study Commons*, *Midnight Lounge*, *Neon Arcade*, *Silent Sanctuary*).
   - Floating customizable user avatars with real-time presence rings.
   - WebGL error boundary + explicit **2D Eco Performance Mode** toggle (auto-respects `prefers-reduced-motion`).

2. **Real-Time Chat & Genuine End-to-End Encryption**
   - 1:1 DMs, Groups, Communities, and Study Channels synced live over **Socket.IO**.
   - **Real Web Crypto API E2EE** for direct messages: `ECDH (NIST P-256)` key agreement + `HKDF-SHA256` + `AES-256-GCM` authenticated encryption with fresh random 96-bit IVs per message. Private keys stay solely in the browser. Includes safety-number fingerprint verification modal.
   - Features: emojis, reactions, stickers, GIFs, **voice message recorder**, **code snippets**, reply/thread previews, edit, delete, forward, pin, message search, typing indicators, read receipts, unread badges.

3. **File Sharing & Media Vault**
   - Drag-and-drop multi-file uploads with progress bars (`multer` + Axios upload progress).
   - Validates extension blocklist, heuristic magic-byte executable checks, and SHA-256 checksums.
   - Inline previews for images, videos, audio, and PDFs (`iframe`), plus download & study subject tagging.

4. **Real-Time Audio & Video Calling (`WebRTC` + `Socket.IO`)**
   - 1:1 and group audio/video calling with camera/mic toggles, screen sharing (`getDisplayMedia`), soft focus filter, Picture-in-Picture, incoming call screen, accept/reject, call timer, and persistent call history.
   - LiveKit SFU token readiness endpoint (`POST /api/calls/livekit-token`) documented for scaling large group classrooms.

5. **10 Playable Multiplayer Mini-Games**
   - **Ludo**, **Tic-Tac-Toe Arena**, **Chess** (`chess.js` legal move validation), **NOVA Cards** (UNO-style original implementation), **Truth or Dare**, **Would You Rather**, **Quick Quiz**, **Guess the Word**, **Pictionary** (real-time HTML5 Canvas sync), and **Rock Paper Scissors** (hidden commit/reveal).
   - Room creation, 6-character room codes, invite friends, live scoreboard, winner announcement, match history, and rematch.

6. **Exam & Study Mode**
   - Distraction-free Focus Sanctuary toggle.
   - 6 subject channels: *Data Structures*, *DBMS*, *Operating Systems*, *Computer Networks*, *Mathematics*, *Programming*.
   - Pomodoro focus timer logging study minutes to the backend, notes/PYQs library, announcements, and interactive quiz runner/creator.

7. **Privacy, Security & Account Controls**
   - Password hashing via Node `crypto.scrypt` + `timingSafeEqual`.
   - JWT access tokens + rotating HTTP-only refresh token cookies.
   - Email verification flow, session management & revoke, login history, password change, profile visibility, `whoCanMessage`/`whoCanCall`, block/report users, rate limiting, `helmet`, Zod input validation, GDPR JSON data export, and account deletion.

---

## Architecture Overview

```text
VYBE/
├── .env.example                 # Full environment variable template
├── package.json                 # Root scripts (dev, build, typecheck)
├── server/                      # Node.js + Express + TypeScript + Socket.IO
│   └── src/
│       ├── config/env.ts
│       ├── db/models.ts         # Production Mongoose schemas & indexes (MongoDB Atlas)
│       ├── db/store.ts          # Dual adapter: MongoDB Atlas OR local persistent JSON store
│       ├── middleware/          # JWT auth, rate limiters, Zod error handling
│       ├── routes/              # auth, users, friends, conversations, files, calls, games, study, spaces, notifications
│       ├── services/            # realtime emitter + authoritative gameEngine (10 games)
│       ├── socket/index.ts      # Authenticated Socket.IO events + WebRTC signaling
│       └── utils/crypto.ts      # scrypt hashing, JWT signing, SHA-256 checksums
└── client/                      # React 18 + TypeScript + Vite + Tailwind + Framer Motion + R3F
    └── src/
        ├── components/three/    # VybeScene (3D WebGL + 2D fallback)
        ├── components/calls/    # CallOverlay (WebRTC + signaling + screen share)
        ├── components/games/    # GameStage (all 10 interactive game UIs)
        ├── components/layout/   # Sidebar & RightPanel
        ├── components/modals/   # CreateGroupModal
        ├── lib/                 # api.ts, crypto.ts (Web Crypto E2EE), socket.ts
        ├── pages/               # Auth, Dashboard, Chat, Files, Study, Spaces, Games, Friends, Calls, Profile, Settings
        └── stores/              # Zustand auth & app stores
```

---

## Quick Start (Runs Locally With Zero Cloud Setup)

```bash
cd VYBE
npm run install:all
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API + Socket.IO: `http://localhost:5000`
- By default, VYBE persists data locally to `server/data/vybe-db.json` and uploads to `server/uploads/`.
- To test real-time E2EE chat, WebRTC calls, or multiplayer games immediately, open **two browser tabs** and sign in with two accounts (or register new ones). Seeded study peers for quick demo testing: `aarav`, `maya`, `rohan` (password: `VybeDemo!2026`).

---

## Optional Production Services (`.env`)

Copy `.env.example` into `server/.env` and `client/.env`:
- **Database**: `MONGODB_URI` (activates MongoDB Atlas + Mongoose schemas automatically)
- **Presence Cache**: `REDIS_URL`
- **File Storage**: `CLOUDINARY_*` or `S3_*`
- **Scalable Group Calls (SFU)**: `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`
- **Email Verification**: `SMTP_*`
- **Malware Scanning**: `CLAMAV_HOST`, `CLAMAV_PORT`

> **Note on Honest Implementation**: Real-time chat, file sharing, 10 games, E2EE (`ECDH + AES-256-GCM`), and WebRTC mesh signaling are live out of the box. External cloud providers (LiveKit SFU, Cloudinary, S3, SMTP, ClamAV) require their respective API credentials in `server/.env`.
