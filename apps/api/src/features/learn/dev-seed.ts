// Slice-local demo data for trying the course player by hand (the shared seed has only one tiny course).
// Run: bun --env-file=../../.env src/features/learn/dev-seed.ts   (from apps/api; idempotent by course name)
import { prisma } from "@coe-ctf/db";

const NAME = "เว็บแอปพลิเคชันเบื้องต้น (ตัวอย่าง)";
const admin = await prisma.user.findUniqueOrThrow({ where: { username: "admin" } });
const audit = { createdById: admin.id, updatedById: admin.id };

if (await prisma.course.findFirst({ where: { name: NAME } })) {
  console.log("learn dev-seed: already present");
} else {
  const type =
    (await prisma.courseType.findFirst({ where: { name: "เว็บ" } })) ?? (await prisma.courseType.create({ data: { name: "เว็บ", ...audit } }));
  const challenge = await prisma.challenge.create({
    data: { name: "HTTP method ไหน", description: "ฟอร์มที่ส่งรหัสผ่านควรใช้ HTTP method ใด พิมพ์เป็นตัวพิมพ์ใหญ่", answer: "POST", answerType: "plaintext", hint: "method ที่ส่งข้อมูลไปใน body ไม่ใช่ใน URL", ...audit },
  });
  await prisma.course.create({
    data: {
      name: NAME,
      description: "ทำความรู้จัก HTTP คุกกี้ และช่องโหว่พื้นฐานของเว็บ ก่อนลองโจทย์หมวด Web ในการแข่งขัน",
      level: "beginner",
      ownerId: admin.id,
      typeId: type.id,
      ...audit,
      contents: {
        create: [
          {
            type: "section", position: 1, exp: 30, header: "HTTP ทำงานอย่างไร", headerDescription: "คำขอ คำตอบ และ method", ...audit,
            content:
              '<h2>คำขอและคำตอบ</h2><p>เบราว์เซอร์ส่ง <strong>request</strong> ไปที่เซิร์ฟเวอร์ แล้วได้ <em>response</em> กลับมา</p>' +
              '<ol><li data-list="bullet">GET ใช้อ่านข้อมูล</li><li data-list="bullet">POST ใช้ส่งข้อมูล</li></ol>' +
              '<pre class="ql-syntax" spellcheck="false">GET /index.html HTTP/1.1\nHost: example.com</pre>' +
              '<p>อ่านเพิ่มที่ <a href="https://developer.mozilla.org/en-US/docs/Web/HTTP">MDN</a></p><script>alert("xss")</script>' +
              '<p onclick="alert(1)"><img src="x" onerror="alert(1)" alt="รูปเสีย"></p>',
          },
          { type: "question", position: 2, exp: 50, header: "เลือก method ให้ถูก", headerDescription: "ตอบให้ถูกเพื่อปลดล็อกหน้าถัดไป", questionChallengeId: challenge.id, ...audit },
          { type: "section", position: 3, exp: 20, header: "คุกกี้และเซสชัน", headerDescription: "เว็บจำเราได้อย่างไร", content: "<p>คุกกี้คือข้อมูลเล็ก ๆ ที่เบราว์เซอร์ส่งกลับไปทุกคำขอ</p><blockquote>อย่าเก็บข้อมูลลับในคุกกี้แบบไม่เข้ารหัส</blockquote>", ...audit },
          { type: "section", position: 4, exp: 20, header: "สรุป", headerDescription: "พร้อมลงแข่งแล้ว", content: "<p>ยินดีด้วย คุณเรียนจบคอร์สนี้แล้ว</p>", ...audit },
        ],
      },
    },
  });
  console.log("learn dev-seed: created", NAME);
}
await prisma.$disconnect();
