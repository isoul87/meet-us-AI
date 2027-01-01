<div align="center">

<img src="assets/MeetUs_Logo.jpeg" alt="Meet Us AI Logo" width="140" />

# Meet Us AI

### Agen Keputusan & Tindak Lanjut Rapat Berbasis Human-in-the-Loop

Aplikasi web kolaborasi manusia dan agen AI untuk tim operasional perusahaan dan startup. Mengubah audio atau transkrip rapat menjadi keputusan terverifikasi, tugas Kanban beserta sub-tugas, pengingat otomatis, dan briefing Discord dengan kendali penuh manusia.

[![Live Demo](https://img.shields.io/badge/Live_Demo-meet--us--ai.vercel.app-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://meet-us-ai.vercel.app)
![Gemini Function Calling](https://img.shields.io/badge/Google_Gemini-7_Tools-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)
![Human in the Loop](https://img.shields.io/badge/Control-Human--in--the--Loop-10B981?style=for-the-badge)
![License](https://img.shields.io/badge/License-ISC-475569?style=for-the-badge)

**Tech League · GDGoC IPB University 2026 — Cabang Software Development**  
Tim **Mahasigma** · Universitas Wahidiyah, Kediri

</div>

---

## Key Features

- **Meeting Analyzer dengan 7 Deklarasi Gemini Function Calling**  
  Agen AI mencocokkan anggota workspace aktif melalui `lookup_workspace_members`, lalu memilah diskusi menjadi `MeetingDecision`, `AgentActionProposal`, dan `UnresolvedIssue` disertai kutipan transkrip langsung dan skor keyakinan.
- **Context Validator Anti-Asumsi**  
  Usulan tugas tanpa penanggung jawab atau tenggat eksplisit pada transkrip ditandai otomatis sebagai `NEEDS_CLARIFICATION` dan ditahan sebelum eksekusi.
- **Gerbang Kendali Human-in-the-Loop & Canvas Interaktif**  
  Workspace tiga panel menampilkan jejak penalaran terlipat serta Canvas HITL untuk aksi `Approve`, `Edit`, `Clarify`, dan `Reject` dengan penyimpanan `original_payload` dan audit trail peninjau.
- **Eksekusi Atomik Lintas Layanan & Asisten Chat Berbasis Database**  
  Setelah dikonfirmasi manusia, backend menjalankan `prisma.$transaction` untuk membuat `FollowUp`, `Task`, dependensi tugas, dan `Reminder`, sekaligus mengirim pembaruan real-time melalui Socket.IO serta briefing ke kanal Discord. Agen chat juga menjawab pertanyaan progres dari data operasional aktif.
- **Perekam Rapat Multikanal & Transkripsi Verbatim 2 Tahap**  
  Mendukung perekaman kanal suara Discord, integrasi Google Meet OAuth 2.0, alur pencatatan Zoom, serta unggah audio langsung dengan transkripsi verbatim Gemini dan perangkuman JSON ketat.
- **Manajemen Pegawai, RBAC & Dasbor Dampak Ekonomi**  
  CRUD pegawai disertai persetujuan akun oleh Admin, kontrol akses berbasis peran, serta kalkulasi otomatis penghematan jam kerja dan biaya operasional dari basis data aktual.

### Tangkapan Layar Aplikasi

|                        Dasbor Operasional & Dampak Ekonomi                         |                                     Workspace Agen AI & Canvas HITL                                     |
| :--------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------: |
| <img src="assets/screenshots/dashboard.png" alt="Dasbor Meet Us AI" width="440" /> | <img src="assets/screenshots/agent-hub-hitl.png" alt="Workspace Agen AI dan Canvas HITL" width="440" /> |

|                              Papan Kanban Follow-Up & Sub-Tugas                               |                                     Perekam Rapat Multikanal                                     |
| :-------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------: |
| <img src="assets/screenshots/followup-kanban.png" alt="Papan Kanban Follow-Up" width="440" /> | <img src="assets/screenshots/meeting-recorder.png" alt="Perekam Rapat Multikanal" width="440" /> |

|                                Manajemen Pegawai & RBAC Admin                                |
| :------------------------------------------------------------------------------------------: |
| <img src="assets/screenshots/users-rbac.png" alt="Manajemen Pegawai dan RBAC" width="520" /> |

---

## Architecture & Workflow

```mermaid
flowchart LR
    A[Audio atau Transkrip Rapat] --> B[Meeting Analyzer & 7 Gemini Tools]
    B --> C[Context Validator Anti-Asumsi]
    C --> D[Simpan Draf AgentRun]
    D --> E[Canvas Review HITL Manusia]
    E --> F[Eksekusi Atomik Prisma $transaction]
    F --> G[FollowUp, Kanban, Reminder, Socket.IO & Discord]
```

### Deklarasi Tool Calling Agen

| Nama Tool                     | Modul         | Peran Utama                                                            |
| :---------------------------- | :------------ | :--------------------------------------------------------------------- |
| `lookup_workspace_members`    | Meeting Agent | Mencocokkan nama pada transkrip ke tabel `users` aktif                 |
| `propose_decision`            | Meeting Agent | Menyusun draf keputusan rapat lengkap dengan kutipan sumber            |
| `propose_unresolved_issue`    | Meeting Agent | Mencatat topik menggantung agar tidak dianggap keputusan final         |
| `propose_follow_up_and_tasks` | Meeting Agent | Mengusulkan follow-up, sub-tugas, PIC, tenggat, dan dependensi         |
| `propose_reminder_schedule`   | Meeting Agent | Menyusun jadwal pengingat saat waktu disebut eksplisit                 |
| `draft_discord_briefing`      | Meeting Agent | Menyiapkan draf pesan briefing penugasan ke kanal Discord              |
| `propose_chat_action`         | Chat Agent    | Mengusulkan reminder atau follow-up baru dari chat dengan gerbang HITL |

---

## Tech Stack

| Lapisan                 | Teknologi & Pustaka                                                 | Versi                                           |
| :---------------------- | :------------------------------------------------------------------ | :---------------------------------------------- |
| **Frontend**            | React, React DOM, TypeScript, Vite                                  | `19.2.8` / `19.2.8` / `6.0.2` / `8.3.0`         |
| **UI & Realtime**       | Tailwind CSS, Lucide React, Socket.IO Client                        | `4.3.3` / `1.59.0` / `4.8.4`                    |
| **Backend API**         | Node.js, Express, Socket.IO, Node-Cron                              | `24 LTS` / `5.2.1` / `4.8.4` / `4.6.0`          |
| **Keamanan**            | Helmet, CORS, Express Rate Limit, Bcryptjs, JWT                     | `9.0.0` / `2.8.6` / `8.7.6` / `3.0.3` / `9.0.3` |
| **Basis Data & ORM**    | PostgreSQL Supabase, Prisma ORM, `@prisma/adapter-pg`               | `16` / `7.10.1` / `7.10.1`                      |
| **AI & Audio**          | Google GenAI SDK `@google/genai`, `ffmpeg-static`                   | `2.15.0` / `5.3.0`                              |
| **Integrasi Eksternal** | `discord.js`, `@discordjs/voice`, `googleapis`, `@google-apps/meet` | `14.27.0` / `0.19.2` / `191.0.0` / `0.12.0`     |

### Struktur Proyek

```text
meet-us-AI/
├── assets/                          # Logo, ilustrasi platform, dan tangkapan layar aplikasi
├── backend/
│   ├── app.js                       # Express 5, trust proxy, Helmet, CORS, Socket.IO, dan scheduler
│   ├── prisma/
│   │   ├── schema.prisma            # 15 tabel relasional termasuk AgentRun dan tabel HITL
│   │   ├── migrations/              # Riwayat migrasi Prisma PostgreSQL
│   │   └── seed-demo.js             # Seeder akun fiktif dan skenario demo lengkap
│   └── src/
│       ├── config/                  # Database, Gemini, Discord, Google Meet OAuth, Multer, Socket.IO
│       ├── controllers/             # Handler REST API v1 termasuk agent, auth, user, dan followUp
│       ├── middleware/              # Autentikasi JWT cookie, RBAC manager, rate limiter, error handler
│       ├── routes/                  # Modular router /api/v1/*
│       └── services/                # Meeting Agent, Chat Agent, HITL Executor, Metrics, Audio Verbatim
└── frontend/
    └── src/
        ├── context/                 # AuthContext dengan sesi cookie dan UserContext
        ├── components/screens/      # Dashboard, AgentHub, MeetingRecorder, FollowUp, UsersRbac, Auth
        └── services/api/            # Fetch API client bertipe dan modul endpoint domain
```

---

## System Prerequisites

- **Node.js** versi `20+` atau `24 LTS` beserta **npm**
- **PostgreSQL** versi `16+` lokal atau layanan terkelola seperti Supabase
- **Google Gemini API Key** wajib untuk orkestrasi agen AI dan transkripsi audio
- **Discord Bot Token** opsional untuk perekaman kanal suara dan pengiriman briefing Discord
- **Google Cloud OAuth Credentials** opsional untuk integrasi Google Meet

---

## Environment Variables

Salin [backend/.env.example](backend/.env.example) menjadi `backend/.env`. Jangan pernah menyimpan kunci rahasia asli ke dalam Git.

### Backend — `backend/.env`

```env
PORT=3000
NODE_ENV=development
CORS_ORIGIN="http://localhost:5173"
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/meetus_db?schema=public"

ACCESS_TOKEN=YOUR_JWT_ACCESS_SECRET
REFRESH_TOKEN=YOUR_JWT_REFRESH_SECRET
SECRET_COOKIE=YOUR_COOKIE_SIGNING_SECRET

GEMINI_API_KEY=YOUR_GEMINI_API_KEY
GEMINI_MODEL=gemini-3.1-flash-lite

ENABLE_DEMO_LOGIN=true
AGENT_HOURLY_RATE_IDR=75000
SEED_PASSWORD=YOUR_DEMO_SEED_PASSWORD
SEED_EMAIL_DOMAIN=gmail.com

DISCORD_TOKEN=YOUR_DISCORD_BOT_TOKEN
GUILD_ID=YOUR_DISCORD_GUILD_ID
VOICE_CHANNEL_ID=YOUR_DISCORD_VOICE_CHANNEL_ID
DISCORD_NOTIFICATION_CHANNEL_ID=YOUR_DISCORD_NOTIFICATION_CHANNEL_ID

GOOGLE_CLIENT_ID=YOUR_GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET=YOUR_GOOGLE_CLIENT_SECRET
GOOGLE_REDIRECT_URI=http://localhost:3000/api/v1/google-meet/auth/callback
GOOGLE_TOKEN_ENCRYPTION_KEY=YOUR_32_BYTE_BASE64_ENCRYPTION_KEY
```

### Frontend — `frontend/.env`

```env
# Kosongkan saat memakai Vite dev proxy lokal, isi URL backend saat deploy produksi
VITE_API_BASE_URL=
```

| Variabel                                         | Fungsi                                                                            |
| :----------------------------------------------- | :-------------------------------------------------------------------------------- |
| `PORT` & `CORS_ORIGIN`                           | Port server Express dan origin frontend yang diizinkan untuk cookie lintas domain |
| `DATABASE_URL`                                   | Koneksi PostgreSQL untuk Prisma ORM                                               |
| `ACCESS_TOKEN`, `REFRESH_TOKEN`, `SECRET_COOKIE` | Kunci penandatanganan JWT dan cookie HttpOnly                                     |
| `GEMINI_API_KEY` & `GEMINI_MODEL`                | Kunci API Google Gemini dan model utama dengan mekanisme fallback otomatis        |
| `ENABLE_DEMO_LOGIN`                              | Mengaktifkan tombol akses demo satu klik pada halaman masuk                       |
| `AGENT_HOURLY_RATE_IDR`                          | Acuan tarif per jam kerja untuk kalkulasi dasbor dampak ekonomi                   |
| `SEED_PASSWORD` & `SEED_EMAIL_DOMAIN`            | Kata sandi dan domain akun uji saat menjalankan `npm run seed:demo`               |
| `DISCORD_*`, `GUILD_ID`, `VOICE_CHANNEL_ID`      | Konfigurasi bot perekam suara dan kanal notifikasi Discord                        |
| `GOOGLE_*`                                       | Kredensial OAuth 2.0 dan kunci enkripsi AES-256-GCM untuk Google Meet             |
| `VITE_API_BASE_URL`                              | Base URL backend API untuk frontend produksi                                      |

---

## Getting Started

### 1. Clone Repositori

```bash
git clone https://github.com/isoul87/meet-us-AI.git
cd meet-us-AI
```

### 2. Instalasi & Jalankan Backend

```bash
cd backend
npm install
cp .env.example .env
```

Isi `DATABASE_URL`, `GEMINI_API_KEY`, secret JWT, dan `SEED_PASSWORD` pada `backend/.env`, lalu jalankan migrasi dan seeder:

```bash
npm run prisma:generate
npx prisma migrate deploy
npm run seed:demo
npm run dev
```

### 3. Instalasi & Jalankan Frontend

Buka terminal baru dari direktori utama proyek:

```bash
cd frontend
npm install
npm run dev
```

Buka `http://localhost:5173`. Secara bawaan Vite mem-proxy endpoint `/api`, `/discord`, dan `/summarize-meeting` ke `http://localhost:3000`.

---

## Usage Example

### Alur Pengujian End-to-End di Aplikasi Web

1. Buka [https://meet-us-ai.vercel.app](https://meet-us-ai.vercel.app), lalu klik **Demo PM** atau **Demo Admin** untuk langsung masuk tanpa registrasi.
2. Buka menu **Agen AI**, pilih salah satu skenario rapat siap uji, tempel transkrip, atau unggah rekaman audio untuk menjalankan `Meeting Analyzer`.
3. Periksa **Jejak Penalaran & Tool** untuk melihat hasil pemanggilan tool Gemini serta status `NEEDS_CLARIFICATION` otomatis pada tugas yang belum memiliki PIC atau tenggat.
4. Buka **Canvas Kontrol HITL**, tinjau bukti kutipan transkrip, lengkapi PIC dan tenggat pada item yang ditahan, pilih `Approve` atau `Reject`, lalu klik **Setujui & Jalankan**.
5. Buka **Follow-up & Task** dan **Dashboard** untuk memverifikasi tugas Kanban, sub-tugas, dan pembaruan metrik dampak ekonomi yang tereksekusi secara atomik.
6. Coba tab **Tanya Agen** untuk menanyakan status tugas, PIC aktif, atau mengusulkan pengingat baru langsung dari basis data.

### Contoh Alur API Agen

```bash
# 1. Mulai sesi demo dengan cookie HttpOnly
curl -i -c cookies.txt -X POST http://localhost:3000/api/v1/auth/demo-login \
  -H "Content-Type: application/json" \
  -d '{"role":"LEAD"}'

# 2. Jalankan simulasi Meeting Agent untuk menghasilkan draf keputusan dan aksi
curl -b cookies.txt -X POST http://localhost:3000/api/v1/agent/simulate \
  -H "Content-Type: application/json" \
  -d '{"scenarioId":"ambiguous-clarification"}'

# 3. Eksekusi proposal yang telah disetujui pada gerbang HITL secara atomik
curl -b cookies.txt -X POST http://localhost:3000/api/v1/agent/runs/<RUN_ID>/execute
```

---

## Demo Credentials

- **Aplikasi Produksi Aktif:** [https://meet-us-ai.vercel.app](https://meet-us-ai.vercel.app)
- **Akses Evaluasi Instan Juri:** Halaman masuk menyediakan tombol **Demo PM** dan **Demo Admin** satu klik tanpa perlu memasukkan kata sandi.
- **Akun Uji Lokal Hasil `npm run seed:demo`:**

| Peran           | Username | Email             | Hak Akses Utama                                                         |
| :-------------- | :------- | :---------------- | :---------------------------------------------------------------------- |
| Admin           | `admin`  | `admin@gmail.com` | Penuh termasuk CRUD pegawai, RBAC, persetujuan akun, dan eksekusi HITL  |
| Project Manager | `lead`   | `lead@gmail.com`  | Analisis rapat, tinjauan Canvas HITL, eksekusi tugas, dan metrik dampak |
| Employee        | `nadia`  | `nadia@gmail.com` | Melihat tugas, dokumen rapat, pengingat, dan bertanya ke asisten chat   |
| Employee        | `raka`   | `raka@gmail.com`  | Anggota workspace uji fiktif untuk pencocokan PIC oleh agen             |
| Employee        | `bima`   | `bima@gmail.com`  | Anggota workspace uji fiktif untuk pencocokan PIC oleh agen             |

Seluruh akun uji pada instalasi lokal menggunakan kata sandi yang diatur pada `SEED_PASSWORD` di `backend/.env`. Seluruh data pada lingkungan demo bersifat sintetis dan fiktif.

---

## License & Acknowledgments

### Lisensi

Proyek ini menggunakan lisensi **ISC** sesuai deklarasi pada `backend/package.json`.

### Tim Pengembang

Dikembangkan oleh **Tim Mahasigma**, Universitas Wahidiyah, Kediri, untuk **Tech League · GDGoC IPB University 2026**:

- **Muhamad Naufal Kuswandana** — Frontend, UI/UX & AI Experience Lead
- **Arjun Samudera Ahli Fikri** — Backend, Database & Integration Lead

### Deklarasi Orisinalitas & Kredit

- **Batas Kode Pra-Kompetisi:** Meet Us AI dikembangkan di atas fondasi repositori pribadi tim sebelum 7 Desember 2026 bernama `JunAI` yang semula hanya berupa perekam rapat dan perangkum teks statis. Seluruh arsitektur Agentic AI, 7 deklarasi Gemini Function Calling, Context Validator anti-asumsi, Canvas kendali HITL, eksekusi atomik Prisma, Chat Agent berbasis basis data, CRUD pegawai beserta persetujuan Admin, dasbor dampak ekonomi, serta deployment produksi Vercel, Railway, dan Supabase dikembangkan pada periode kompetisi 7 Desember 2026 hingga 6 Januari 2027.
- **Alat Bantu & Pustaka Terbuka:** Terima kasih kepada ekosistem Google Gemini API melalui `@google/genai`, React, Vite, Tailwind CSS, Express, Prisma ORM, Supabase PostgreSQL, Socket.IO, Discord.js, serta Google Developer Group on Campus IPB University.
