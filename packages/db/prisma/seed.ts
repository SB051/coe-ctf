// `bun run db:seed` (prisma db seed). Idempotent: safe to run repeatedly; never overwrites edits.
// Demo data: admin + two players, an organization, categories, challenges, one live solo event and
// one course whose question uses its own challenge (not one that sits in an event).
import { prisma } from "../src/index";

const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "admin12345";
const playerPassword = "player12345";
const day = 24 * 60 * 60 * 1000;
const now = Date.now();

/** User + credential account. Same hash function as apps/api/src/lib/auth.ts (Bun.password, argon2id). */
async function ensureUser(u: { username: string; name: string; firstName: string; lastName: string; roles: ("admin" | "user")[]; password: string; organizationId?: string }) {
  const user = await prisma.user.upsert({
    where: { username: u.username },
    update: u.roles.includes("admin") ? { roles: u.roles, status: "active" } : {},
    create: {
      username: u.username,
      displayUsername: u.username,
      email: `${u.username}@coe-ctf.local`,
      emailVerified: true,
      name: u.name,
      firstName: u.firstName,
      lastName: u.lastName,
      roles: u.roles,
      organizationId: u.organizationId,
    },
  });
  await prisma.account.upsert({
    where: { providerId_accountId: { providerId: "credential", accountId: user.id } },
    update: {}, // never overwrite a password someone changed
    create: { providerId: "credential", accountId: user.id, userId: user.id, password: await Bun.password.hash(u.password) },
  });
  return user;
}

async function main() {
  const admin = await ensureUser({ username: "admin", name: "ผู้ดูแลระบบ", firstName: "admin", lastName: "system", roles: ["admin", "user"], password: adminPassword });
  const audit = { createdById: admin.id, updatedById: admin.id };

  const org =
    (await prisma.organization.findFirst({ where: { name: "มหาวิทยาลัยสงขลานครินทร์" } })) ??
    (await prisma.organization.create({ data: { name: "มหาวิทยาลัยสงขลานครินทร์", province: "สงขลา", description: "ภาควิชาวิศวกรรมคอมพิวเตอร์", ...audit } }));
  await ensureUser({ username: "somchai", name: "สมชาย", firstName: "สมชาย", lastName: "ใจดี", roles: ["user"], password: playerPassword, organizationId: org.id });
  await ensureUser({ username: "somying", name: "สมหญิง", firstName: "สมหญิง", lastName: "รักเรียน", roles: ["user"], password: playerPassword, organizationId: org.id });

  await prisma.levelConfig.upsert({
    where: { key: "level_config" },
    update: {},
    create: { levelExpTable: { "1": 100, "2": 200, "3": 300, "4": 400, "5": 500 } },
  });

  const categories = Object.fromEntries(
    await Promise.all(
      ["Crypto", "Forensics", "Web"].map(async (name) => [name, await prisma.category.upsert({ where: { name }, update: {}, create: { name, ...audit } })] as const),
    ),
  );

  const ensureChallenge = async (data: {
    name: string; description: string; category?: string; hardLevel: "easy" | "medium" | "hard"; hint: string; answer: string; answerType: "flag" | "plaintext";
  }) => {
    const { category, ...rest } = data;
    return (
      (await prisma.challenge.findFirst({ where: { name: data.name } })) ??
      (await prisma.challenge.create({ data: { ...rest, categoryId: category ? categories[category]!.id : null, ...audit } }))
    );
  };

  const eventChallenges = [
    await ensureChallenge({
      name: "Robots ไม่ได้มีไว้กันคน", category: "Web", hardLevel: "easy", answerType: "flag",
      description: "เว็บนี้ซ่อนหน้าแอดมินไว้ ลองดูว่าเว็บบอกบอตว่าอย่าเข้าไปที่ไหน",
      hint: "ไฟล์มาตรฐานที่ทุกเว็บมีไว้คุยกับ crawler", answer: "r0b0ts_4re_n0t_4_s3cur1ty",
    }),
    await ensureChallenge({
      name: "ถอดรหัสซีซาร์", category: "Crypto", hardLevel: "easy", answerType: "flag",
      description: "ข้อความนี้ถูกเลื่อนตัวอักษรไว้: ebg13_vf_a0g_pelcg0", hint: "ลองเลื่อนตัวอักษร 13 ตำแหน่ง", answer: "rot13_is_n0t_crypt0",
    }),
    await ensureChallenge({
      name: "รหัสลับ 42", category: "Forensics", hardLevel: "medium", answerType: "plaintext",
      description: "คำตอบของทุกสิ่งคืออะไร ตอบเป็นตัวเลข", hint: "", answer: "42",
    }),
  ];

  const event = await prisma.event.upsert({
    where: { code: "PRACTICE2026" },
    update: {},
    create: {
      code: "PRACTICE2026",
      name: "CoE CTF รอบฝึกซ้อม 2569",
      description: "รอบฝึกซ้อมเปิดให้ทุกคน ทำโจทย์ได้ไม่จำกัดจำนวนครั้ง",
      type: "solo",
      flagPrefix: "CoECTF",
      registerStartedAt: new Date(now - day),
      registerEndedAt: new Date(now + 30 * day),
      startedAt: new Date(now - day),
      endedAt: new Date(now + 30 * day),
      publishStartedAt: new Date(now - day),
      publishEndedAt: new Date(now + 60 * day),
      ...audit,
    },
  });
  for (const challenge of eventChallenges)
    await prisma.eventChallenge.upsert({
      where: { eventId_challengeId: { eventId: event.id, challengeId: challenge.id } },
      update: {},
      create: { eventId: event.id, challengeId: challenge.id, firstBloodScore: 50, successScore: 100, hintScore: -20, failScore: -5, ...audit },
    });

  // Course question: its own challenge, in no event, so solving it in the course never reveals a live flag.
  const courseQuestion = await ensureChallenge({
    name: "HTTP method ไหน", hardLevel: "easy", answerType: "plaintext",
    description: "ฟอร์มที่ส่งรหัสผ่านควรใช้ HTTP method ใด พิมพ์เป็นตัวพิมพ์ใหญ่", hint: "method ที่ส่งข้อมูลไปใน body ไม่ใช่ใน URL", answer: "POST",
  });
  const courseType =
    (await prisma.courseType.findFirst({ where: { name: "พื้นฐานความปลอดภัย" } })) ??
    (await prisma.courseType.create({ data: { name: "พื้นฐานความปลอดภัย", ...audit } }));
  if (!(await prisma.course.findFirst({ where: { name: "เริ่มต้น CTF ใน 30 นาที" } }))) {
    await prisma.course.create({
      data: {
        name: "เริ่มต้น CTF ใน 30 นาที",
        description: "รู้จักรูปแบบโจทย์ วิธีส่ง flag และพื้นฐานเว็บก่อนลงแข่งจริง",
        level: "beginner",
        ownerId: admin.id,
        typeId: courseType.id,
        ...audit,
        contents: {
          create: [
            {
              type: "section", position: 1, exp: 20, header: "Flag คืออะไร", headerDescription: "รูปแบบคำตอบในการแข่งขัน", ...audit,
              content: "<p>Flag คือข้อความลับรูปแบบ <code>CoECTF{...}</code> ที่ซ่อนอยู่ในโจทย์ หาให้เจอแล้วส่งในหน้าโจทย์</p>",
            },
            {
              type: "section", position: 2, exp: 30, header: "HTTP ทำงานอย่างไร", headerDescription: "คำขอ คำตอบ และ method", ...audit,
              content:
                "<h2>คำขอและคำตอบ</h2><p>เบราว์เซอร์ส่ง <strong>request</strong> ไปที่เซิร์ฟเวอร์ แล้วได้ <em>response</em> กลับมา</p>" +
                "<ul><li>GET ใช้อ่านข้อมูล</li><li>POST ใช้ส่งข้อมูล</li></ul>" +
                "<pre><code>GET /index.html HTTP/1.1\nHost: example.com</code></pre>" +
                '<p>อ่านเพิ่มที่ <a href="https://developer.mozilla.org/en-US/docs/Web/HTTP">MDN</a></p>',
            },
            { type: "question", position: 3, exp: 50, header: "เลือก method ให้ถูก", headerDescription: "ตอบให้ถูกเพื่อปลดล็อกหน้าถัดไป", questionChallengeId: courseQuestion.id, ...audit },
            { type: "section", position: 4, exp: 20, header: "สรุป", headerDescription: "พร้อมลงแข่งแล้ว", content: "<p>ยินดีด้วย คุณเรียนจบคอร์สนี้แล้ว</p>", ...audit },
          ],
        },
      },
    });
  }
  console.log(`seeded: admin / ${process.env.SEED_ADMIN_PASSWORD ? "$SEED_ADMIN_PASSWORD" : adminPassword}; players somchai, somying / ${playerPassword}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
