// `bun run db:seed` (prisma db seed). Idempotent: safe to run repeatedly.
import { prisma } from "../src/index";

const password = process.env.SEED_ADMIN_PASSWORD ?? "admin12345";
const day = 24 * 60 * 60 * 1000;
const now = Date.now();

async function main() {
  const admin = await prisma.user.upsert({
    where: { username: "admin" },
    update: { roles: ["admin", "user"], status: "active" },
    create: {
      username: "admin",
      displayUsername: "admin",
      email: "admin@coe-ctf.local",
      emailVerified: true,
      name: "ผู้ดูแลระบบ",
      firstName: "admin",
      lastName: "system",
      roles: ["admin", "user"],
    },
  });
  // Same hash function as apps/api/src/lib/auth.ts (Bun.password, argon2id).
  const hash = await Bun.password.hash(password);
  await prisma.account.upsert({
    where: { providerId_accountId: { providerId: "credential", accountId: admin.id } },
    update: {}, // never overwrite a password someone changed
    create: { providerId: "credential", accountId: admin.id, userId: admin.id, password: hash },
  });

  await prisma.levelConfig.upsert({
    where: { key: "level_config" },
    update: {},
    create: { levelExpTable: { "1": 100, "2": 200, "3": 300, "4": 400, "5": 500 } },
  });

  const audit = { createdById: admin.id, updatedById: admin.id };
  const category = await prisma.category.upsert({
    where: { name: "Web" },
    update: {},
    create: { name: "Web", ...audit },
  });

  const challenge =
    (await prisma.challenge.findFirst({ where: { name: "Robots ไม่ได้มีไว้กันคน" } })) ??
    (await prisma.challenge.create({
      data: {
        name: "Robots ไม่ได้มีไว้กันคน",
        description: "เว็บนี้ซ่อนหน้าแอดมินไว้ ลองดูว่าเว็บบอกบอตว่าอย่าเข้าไปที่ไหน",
        categoryId: category.id,
        hardLevel: "easy",
        hint: "ไฟล์มาตรฐานที่ทุกเว็บมีไว้คุยกับ crawler",
        answer: "r0b0ts_4re_n0t_4_s3cur1ty",
        answerType: "flag",
        ...audit,
      },
    }));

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
  await prisma.eventChallenge.upsert({
    where: { eventId_challengeId: { eventId: event.id, challengeId: challenge.id } },
    update: {},
    create: {
      eventId: event.id, challengeId: challenge.id,
      firstBloodScore: 150, successScore: 100, hintScore: -20, failScore: 0, ...audit,
    },
  });

  const courseType =
    (await prisma.courseType.findFirst({ where: { name: "พื้นฐานความปลอดภัย" } })) ??
    (await prisma.courseType.create({ data: { name: "พื้นฐานความปลอดภัย", ...audit } }));
  if (!(await prisma.course.findFirst({ where: { name: "เริ่มต้น CTF ใน 30 นาที" } }))) {
    await prisma.course.create({
      data: {
        name: "เริ่มต้น CTF ใน 30 นาที",
        description: "รู้จักรูปแบบโจทย์ วิธีส่ง flag และเครื่องมือพื้นฐานก่อนลงแข่งจริง",
        level: "beginner",
        ownerId: admin.id,
        typeId: courseType.id,
        ...audit,
        contents: {
          create: [
            { type: "section", position: 1, exp: 20, header: "Flag คืออะไร", content: "Flag คือข้อความลับรูปแบบ `CoECTF{...}` ที่ซ่อนอยู่ในโจทย์", ...audit },
            { type: "question", position: 2, exp: 50, header: "ลองหา flag แรก", questionChallengeId: challenge.id, ...audit },
          ],
        },
      },
    });
  }
  console.log(`seeded: admin / ${process.env.SEED_ADMIN_PASSWORD ? "$SEED_ADMIN_PASSWORD" : password}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
