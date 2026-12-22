require("dotenv/config");
const bcrypt = require("bcryptjs");
const { PrismaClient } = require("../src/generated/prisma");
const { PrismaPg } = require("@prisma/adapter-pg");

const password = process.env.SEED_PASSWORD;
const domain = process.env.SEED_EMAIL_DOMAIN || "gmail.com";

if (!password) {
  console.error("SEED_PASSWORD belum diatur di .env");
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  const passwordHash = await bcrypt.hash(password, 10);

  const roles = {};
  for (const r of [
    { code: "ADMIN", name: "Admin" },
    { code: "LEAD", name: "Project Manager" },
    { code: "MEMBER", name: "Employee" },
    { code: "GUEST", name: "Guest" },
  ]) {
    roles[r.code] = await prisma.role.upsert({
      where: { code: r.code },
      update: { name: r.name, is_active: true },
      create: { code: r.code, name: r.name, is_active: true },
    });
  }

  const usersSpec = [
    {
      username: "admin",
      email: `admin@${domain}`,
      full_name: "Arjun Samudera",
      nickname: "Admin",
      discord_id: "1001001001",
      role_id: roles.ADMIN.id,
    },
    {
      username: "lead",
      email: `lead@${domain}`,
      full_name: "Siti Rahma",
      nickname: "Lead",
      discord_id: "1001001002",
      role_id: roles.LEAD.id,
    },
    {
      username: "raka",
      email: `raka@${domain}`,
      full_name: "Raka Pratama",
      nickname: "Raka",
      discord_id: "1001001003",
      role_id: roles.MEMBER.id,
    },
    {
      username: "nadia",
      email: `nadia@${domain}`,
      full_name: "Nadia Putri",
      nickname: "Nadia",
      discord_id: "1001001004",
      role_id: roles.MEMBER.id,
    },
    {
      username: "bima",
      email: `bima@${domain}`,
      full_name: "Bima Santoso",
      nickname: "Bima",
      discord_id: "1001001005",
      role_id: roles.MEMBER.id,
    },
  ];

  const userMap = {};
  for (const spec of usersSpec) {
    userMap[spec.username] = await prisma.user.upsert({
      where: { email: spec.email },
      update: {
        username: spec.username,
        full_name: spec.full_name,
        nickname: spec.nickname,
        discord_id: spec.discord_id,
        password_hash: passwordHash,
        role_id: spec.role_id,
        status: "ACTIVE",
        is_verified: true,
        deleted_at: null,
      },
      create: {
        ...spec,
        password_hash: passwordHash,
        status: "ACTIVE",
        is_verified: true,
      },
    });
  }

  let primaryDoc = await prisma.meetWise.findFirst({
    where: {
      name_document: "Sinkronisasi Katalog Kopi Nusantara & Promo Q1",
      is_deleted: false,
    },
  });

  if (!primaryDoc) {
    const docPayload = JSON.stringify({
      title: "Sinkronisasi Katalog Kopi Nusantara & Promo Q1",
      summary:
        "Tim menyepakati peluncuran paket bundling Kopi Nusantara 250g dan 500g untuk kanal marketplace dengan harga promo Rp89.000.",
      keyPoints: [
        {
          topic: "Kesiapan Stok & Kemasan",
          description: "Kemasan 250g dan 500g siap di gudang untuk batch pertama.",
        },
        {
          topic: "Landing Page & Marketplace",
          description: "Nadia menyiapkan visual banner dan halaman promo Q1.",
        },
      ],
      actionItems: [
        {
          task: "Siapkan halaman landing promo Kopi Nusantara",
          assignee: "Nadia Putri",
          deadline: "Besok 17:00",
          status: "Done",
        },
      ],
    });

    primaryDoc = await prisma.meetWise.create({
      data: {
        name_document: "Sinkronisasi Katalog Kopi Nusantara & Promo Q1",
        author_id: userMap.lead.id,
        text: docPayload,
        document_histories: { create: { text: docPayload } },
      },
    });
  }

  let pendingDoc = await prisma.meetWise.findFirst({
    where: {
      name_document: "Rapat Perencanaan Kampanye Ramadhan & Klarifikasi PIC",
      is_deleted: false,
    },
  });

  if (!pendingDoc) {
    const docPayload2 = JSON.stringify({
      title: "Rapat Perencanaan Kampanye Ramadhan & Klarifikasi PIC",
      summary:
        "Tim menyepakati tema warna hijau zaitun minimalis dan menugaskan Nadia menyusun banner. Tugas kontrak mikro-kreator masih memerlukan klarifikasi PIC dan tenggat.",
      keyPoints: [
        {
          topic: "Keputusan Tema Desain",
          description: "Tema desain kemasan Ramadhan memakai hijau zaitun minimalis.",
        },
        {
          topic: "Isu Terbuka Voucher Ongkir",
          description: "Menunggu data HPP dari tim keuangan sebelum mengunci subsidi ongkir.",
        },
      ],
      actionItems: [],
    });

    pendingDoc = await prisma.meetWise.create({
      data: {
        name_document: "Rapat Perencanaan Kampanye Ramadhan & Klarifikasi PIC",
        author_id: userMap.admin.id,
        text: docPayload2,
        document_histories: { create: { text: docPayload2 } },
      },
    });
  }

  const existingFollowUpCount = await prisma.followUp.count({
    where: { is_deleted: false },
  });

  if (existingFollowUpCount === 0) {
    await prisma.followUp.create({
      data: {
        title: "Finalisasi Halaman Promo & Banner Marketplace Q1",
        meeting_title: "Sinkronisasi Katalog Kopi Nusantara & Promo Q1",
        description: "Seluruh banner dan deskripsi SEO paket bundling siap ditayangkan.",
        priority: "HIGH",
        status: "DONE",
        due_date: new Date(Date.now() - 24 * 60 * 60 * 1000),
        assignee_id: userMap.nadia.id,
        created_by_id: userMap.lead.id,
        tasks: {
          create: [
            { title: "Foto 3 varian paket bundling Kopi Nusantara", is_completed: true },
            { title: "Unggah deskripsi SEO di etalase utama", is_completed: true },
          ],
        },
      },
    });
  }

  const hasMeetUsSeedRun = await prisma.agentRun.findFirst({
    where: { meeting_title: "Rapat Perencanaan Kampanye Ramadhan & Klarifikasi PIC" },
  });

  if (!hasMeetUsSeedRun) {
    const executedAt = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const originalPromoPayload = {
      title: "Finalisasi Halaman Promo Q1",
      meeting_title: "Sinkronisasi Katalog Kopi Nusantara & Promo Q1",
      description: "Laman promo paket bundling marketplace.",
      priority: "MEDIUM",
      assignee_id: userMap.nadia.id,
      assignee_name: "Nadia Putri",
      tasks: [
        "Foto 3 varian paket bundling Kopi Nusantara",
        "Unggah deskripsi SEO di etalase utama",
      ],
    };
    const editedPromoPayload = {
      ...originalPromoPayload,
      title: "Finalisasi Halaman Promo & Banner Marketplace Q1",
      priority: "HIGH",
    };

    await prisma.agentRun.create({
      data: {
        meetwise_id: primaryDoc.id,
        triggered_by_id: userMap.lead.id,
        meeting_title: "Sinkronisasi Katalog Kopi Nusantara & Promo Q1",
        source_type: "SIMULATION",
        model_used: "gemini-2.5-flash",
        status: "EXECUTED",
        executed_at: executedAt,
        reasoning_trace: [
          {
            step: 1,
            phase: "CONTEXT_SCAN",
            title: "Meeting Analyzer & Validasi Konteks",
            detail: "Memuat 5 anggota workspace aktif serta memisahkan keputusan, isu, dan tugas.",
            timestamp: executedAt.toISOString(),
          },
          {
            step: 2,
            phase: "HITL_HOLD",
            title: "Disetujui dengan Perubahan Manusia",
            detail: "Project Manager menaikkan prioritas menjadi HIGH dan menyempurnakan judul sebelum eksekusi.",
            timestamp: executedAt.toISOString(),
          },
        ],
        decisions: {
          create: [
            {
              title: "Kunci Harga Paket Bundling Kopi Nusantara Rp89.000",
              summary: "Tim sepakat meluncurkan paket bundling Kopi Nusantara 250g dan 500g di harga Rp89.000.",
              transcript_quote:
                "Project Manager Lead: Selamat pagi tim, kita sepakat hari ini mengunci paket bundling Kopi Nusantara Q1 untuk toko online dengan harga promo Rp89.000.",
              speaker_name: "Project Manager Lead",
              confidence_score: 0.96,
              decision: "APPROVED",
              review_comment: "Harga sudah sesuai margin Q1.",
              reviewed_by_id: userMap.lead.id,
              reviewed_at: executedAt,
            },
          ],
        },
        proposals: {
          create: [
            {
              action_type: "CREATE_FOLLOW_UP",
              tool_name: "propose_follow_up_and_tasks",
              original_payload: originalPromoPayload,
              payload: editedPromoPayload,
              transcript_quote:
                "Nadia Putri: Aku siapkan halaman landing promo beserta banner katalog Shopee dan Tokopedia paling lambat 2 hari lagi, prioritas tinggi.",
              confidence_score: 0.96,
              rationale: "Nadia Putri ditugaskan menyiapkan landing promo dan aset marketplace.",
              decision: "EDITED",
              review_comment: "Judul diperjelas dan prioritas disesuaikan menjadi HIGH.",
              is_executed: true,
              executed_at: executedAt,
              reviewed_by_id: userMap.lead.id,
              reviewed_at: executedAt,
            },
          ],
        },
      },
    });

    const twoDaysIso = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
    const clearActionPayload = {
      title: "Buat 4 Aset Banner Utama Kampanye Ramadhan",
      meeting_title: "Rapat Perencanaan Kampanye Ramadhan & Klarifikasi PIC",
      description: "Menyiapkan 4 variasi banner dan menjadwalkan unggah konten marketplace.",
      priority: "HIGH",
      due_date: twoDaysIso,
      assignee_id: userMap.nadia.id,
      assignee_name: "Nadia Putri",
      tasks: [
        "Desain 4 banner utama tema hijau zaitun minimalis",
        "Susun jadwal unggah konten kampanye Ramadhan",
      ],
    };
    const ambiguousActionPayload = {
      title: "Urus Kontrak Endorsement Mikro-Kreator & Revisi Copywriting",
      meeting_title: "Rapat Perencanaan Kampanye Ramadhan & Klarifikasi PIC",
      description: "Perlu penunjukan PIC dan penentuan tenggat sebelum tugas dijalankan.",
      priority: "MEDIUM",
      due_date: null,
      assignee_id: null,
      assignee_name: "Perlu Klarifikasi",
      depends_on_title: "Buat 4 Aset Banner Utama Kampanye Ramadhan",
      tasks: [
        "Tentukan penanggung jawab kontrak mikro-kreator",
        "Revisi naskah iklan video kampanye Ramadhan",
      ],
    };

    await prisma.agentRun.create({
      data: {
        meetwise_id: pendingDoc.id,
        triggered_by_id: userMap.admin.id,
        meeting_title: "Rapat Perencanaan Kampanye Ramadhan & Klarifikasi PIC",
        source_type: "SIMULATION",
        model_used: "gemini-2.5-flash",
        status: "PENDING_APPROVAL",
        reasoning_trace: [
          {
            step: 1,
            phase: "CONTEXT_SCAN",
            title: "Meeting Analyzer & Pemindaian Konteks",
            detail: "Memindai transkrip terhadap 5 anggota workspace aktif.",
            timestamp: new Date().toISOString(),
          },
          {
            step: 2,
            phase: "TOOL_CALL",
            title: "Eksekusi Decision Extractor & Unresolved Issue Extractor",
            detail: "Memisahkan 1 keputusan disepakati, 1 isu belum sepakat, dan 2 action item.",
            toolName: "propose_decision",
            timestamp: new Date().toISOString(),
          },
          {
            step: 3,
            phase: "DECOMPOSITION",
            title: "Context Validator Menandai Informasi Ambigu",
            detail: "Tugas kontrak mikro-kreator tidak menebak PIC maupun tenggat dan ditandai Perlu Klarifikasi.",
            toolName: "propose_follow_up_and_tasks",
            timestamp: new Date().toISOString(),
          },
          {
            step: 4,
            phase: "HITL_HOLD",
            title: "Gerbang Kendali Manusia",
            detail: "Menahan seluruh hasil untuk divalidasi, diklarifikasi, disetujui, atau ditolak.",
            timestamp: new Date().toISOString(),
          },
        ],
        decisions: {
          create: [
            {
              title: "Tema Desain Kampanye Ramadhan Hijau Zaitun Minimalis",
              summary: "Seluruh kemasan dan visual marketplace selama Ramadhan menggunakan tema warna hijau zaitun minimalis.",
              transcript_quote:
                "Project Manager Lead: Kita putuskan memakai tema desain kemasan Ramadhan berwarna hijau zaitun minimalis agar seragam di seluruh marketplace.",
              speaker_name: "Project Manager Lead",
              confidence_score: 0.95,
              decision: "PENDING",
            },
          ],
        },
        issues: {
          create: [
            {
              topic: "Skema Subsidi Voucher Gratis Ongkir",
              question: "Apakah voucher gratis ongkir ditanggung penuh atau subsidi 50 persen sambil menunggu data HPP dari bagian keuangan?",
              transcript_quote:
                "Bima Santoso: Terkait besaran voucher gratis ongkir apakah ditanggung penuh atau subsidi 50 persen, belum ada kata sepakat karena bagian keuangan belum mengirim data HPP terbaru.",
              speaker_name: "Bima Santoso",
              is_resolved: false,
            },
          ],
        },
        proposals: {
          create: [
            {
              action_type: "CREATE_FOLLOW_UP",
              tool_name: "propose_follow_up_and_tasks",
              original_payload: clearActionPayload,
              payload: clearActionPayload,
              transcript_quote:
                "Nadia Putri: Saya bertanggung jawab membuat 4 aset banner utama kampanye Ramadhan dan jadwal unggah konten sebelum 2 hari lagi dengan prioritas tinggi.",
              confidence_score: 0.96,
              rationale: "Nadia Putri secara eksplisit menyatakan kesanggupan dan tenggat 2 hari lagi.",
              decision: "PENDING",
            },
            {
              action_type: "CREATE_FOLLOW_UP",
              tool_name: "propose_follow_up_and_tasks",
              original_payload: ambiguousActionPayload,
              payload: ambiguousActionPayload,
              transcript_quote:
                "Raka Pratama: Oh iya, nanti ada yang perlu mengurus draf kontrak kerja sama mikro-kreator dan revisi naskah iklan video, tapi jujur di rapat ini kita belum menentukan siapa PIC-nya maupun tenggat pastinya.",
              clarification_note:
                "Penanggung jawab belum diputuskan dan Tenggat waktu belum disebutkan. Mohon lengkapi sebelum eksekusi.",
              confidence_score: 0.42,
              rationale: "Terdeteksi di transkrip tanpa penyebutan PIC dan tenggat sehingga ditahan untuk klarifikasi.",
              decision: "NEEDS_CLARIFICATION",
            },
          ],
        },
      },
    });
  }

  console.log("Seeder MeetUs Decision & Action Management selesai.");
}

main()
  .catch((err) => {
    console.error("Seeder dummy gagal:", err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
