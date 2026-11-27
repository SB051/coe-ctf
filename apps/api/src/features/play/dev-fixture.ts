// Slice-local dev data for manual play-testing (not the shared seed).
//   bun --env-file=../../.env src/features/play/dev-fixture.ts          create events PLAYTEAM / PLAYSOLO
//   bun --env-file=../../.env src/features/play/dev-fixture.ts start    start PLAYTEAM now (locks teams)
import { prisma } from "@coe-ctf/db";
import { storage, storageKey } from "../../plugins/storage";

const H = 3_600_000;
const now = Date.now();
const at = (h: number) => new Date(now + h * H);

if (process.argv[2] === "start") {
  await prisma.event.update({ where: { code: "PLAYTEAM" }, data: { startedAt: new Date() } });
  console.log("PLAYTEAM started");
  process.exit(0);
}

const cats = await Promise.all(["Crypto", "Web"].map((name) => prisma.category.upsert({ where: { name }, update: {}, create: { name } })));
const specs = [
  { name: "ถอดรหัสซีซาร์", cat: 0, answer: "rot13_is_n0t_crypt0", hint: "ลองเลื่อนตัวอักษร 13 ตำแหน่ง", hardLevel: "easy" as const, file: true },
  { name: "คุกกี้ของแอดมิน", cat: 1, answer: "c00kie_m0nster", hint: "ดูค่า cookie ใน DevTools", hardLevel: "medium" as const },
  { name: "รหัสลับ 42", cat: 1, answer: "42", hint: "", hardLevel: "hard" as const, plaintext: true },
];
const challenges = [];
for (const s of specs) {
  const c =
    (await prisma.challenge.findFirst({ where: { name: s.name } })) ??
    (await prisma.challenge.create({
      data: {
        name: s.name, categoryId: cats[s.cat]!.id, answer: s.answer, hint: s.hint, hardLevel: s.hardLevel,
        answerType: s.plaintext ? "plaintext" : "flag", description: `โจทย์ทดสอบ: ${s.name}\nคำตอบอยู่ในไฟล์หรือในหน้าเว็บ`,
      },
    }));
  if (s.file && !(await prisma.challengeResource.findFirst({ where: { challengeId: c.id } }))) {
    const key = storageKey("challenges", c.id, "cipher.txt");
    await storage.put(key, "ebg13_vf_a0g_pelcg0\n", "text/plain");
    await prisma.challengeResource.create({ data: { challengeId: c.id, fileKey: key, fileName: "cipher.txt", contentType: "text/plain", size: 20 } });
  }
  challenges.push(c);
}

for (const [code, type, start] of [["PLAYTEAM", "team", 2], ["PLAYSOLO", "solo", -1]] as const) {
  const dates = { registerStartedAt: at(-2), registerEndedAt: at(24), startedAt: at(start), endedAt: at(48), publishStartedAt: at(-2), publishEndedAt: at(96) };
  const ev = await prisma.event.upsert({
    where: { code },
    update: dates,
    create: { code, type, name: type === "team" ? "ทดสอบแข่งทีม 2569" : "ทดสอบแข่งเดี่ยว 2569", flagPrefix: "CoE", description: "การแข่งขันสำหรับทดสอบระบบ", ...dates },
  });
  for (const c of challenges)
    await prisma.eventChallenge.upsert({
      where: { eventId_challengeId: { eventId: ev.id, challengeId: c.id } },
      update: {},
      create: { eventId: ev.id, challengeId: c.id, firstBloodScore: 50, successScore: 100, hintScore: -20, failScore: -5 },
    });
  console.log(code, ev.id);
}
process.exit(0);
