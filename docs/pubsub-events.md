# Pub/Sub: ข้อความใน topic `ctf-events`

> **ฉบับร่าง รอ Role B และ Role C ตกลง** ตอนนี้ api ยังไม่ส่งข้อความจริง และจะเริ่มเขียนโค้ดหลังทั้งสองฝ่ายตอบ[คำถามท้ายเอกสาร](#คำถามที่ต้องตอบ)แล้ว

- Topic: `projects/even-aloe-517103-q3/topics/ctf-events` (สร้างใน `infra/terraform/pubsub.tf`)
- ผู้ส่ง: service account `ctf-api`
- ผู้รับ: Role B ใช้ Cloud Function แจ้ง Discord (#32), Role C ใช้ pull worker ทำ live feed (#33) แต่ละฝ่ายสร้าง subscription ของตัวเองแยกกัน

## ส่งเมื่อไร

ส่ง 1 ข้อความต่อการส่ง flag ถูก 1 ครั้งที่ได้คะแนน ถ้าเป็น first blood จะได้ข้อความเดียวที่ `result` เป็น `first_blood` ไม่มีข้อความ `success` ตามมาอีก

ไม่ส่งเมื่อตอบผิด, admin ทดลองส่ง flag (preview), ข้อที่ผู้เล่นหรือทีมทำได้แล้ว (`already_solved`) หรือเปิดคำใบ้

## รูปแบบข้อความ

Message data เป็น JSON (UTF-8):

```json
{
  "id": "7b0c4a52-6a0e-4a3f-9d0b-2f6f1f0c9e11",
  "result": "first_blood",
  "occurredAt": "2026-12-23T07:15:30.123Z",
  "event": { "id": "0d9c1c1e-52a5-4a53-8a57-6d3b1f0a7c01", "name": "CoE CTF 2026" },
  "challenge": { "id": "c2f7e0b4-1d8e-4d0f-b1a6-93f0a5e4d202", "name": "Baby SQLi", "category": "Web" },
  "solver": { "type": "team", "id": "5e1a9d73-8b42-4c6e-a7f5-0c2d4b6e8f03", "name": "Null Pointers" },
  "score": 150
}
```

| Field | ความหมาย |
|---|---|
| `id` | id ของแถวใน `score_transactions` ใช้กันข้อความซ้ำ |
| `result` | `first_blood` หรือ `success` |
| `occurredAt` | เวลาที่บันทึกคะแนน (ISO 8601, UTC) |
| `event` | การแข่งขัน |
| `challenge` | โจทย์ในการแข่งขันนั้น `id` คือ `event_challenges.id` ส่วน `category` เป็น `null` ได้ |
| `solver` | เจ้าของคะแนน: `type` เป็น `team` หรือ `solo` ถ้าเป็น `solo` จะใช้ id และชื่อที่แสดงของผู้เล่น |
| `score` | คะแนนที่ได้จากข้อนี้ ถ้าเป็น first blood จะรวมโบนัสแล้ว ไม่ใช่คะแนนรวม |

- การเพิ่ม field ใหม่ทำได้เลย ผู้รับต้องข้าม field ที่ไม่รู้จัก แต่การลบหรือเปลี่ยนความหมายของ field ต้องตกลงกันก่อน
- ไม่มี Pub/Sub attributes เพราะ C ใช้ทุกข้อความ และ Pub/Sub trigger ของ Cloud Function กรองด้วย attributes ไม่ได้ ถ้า B ต้องการแค่ first blood ให้เช็ก `result` ในโค้ด

## ข้อมูลที่ห้ามส่ง

- Flag, คำตอบที่ผู้เล่นส่ง, คำใบ้, email, ชื่อจริง (`firstName`/`lastName`) และเบอร์โทร
- ชื่อทีมและชื่อที่แสดง (ถ้าผู้เล่นไม่ได้ตั้ง จะใช้ username) มีอยู่บน scoreboard สาธารณะแล้ว แต่ผู้เล่นตั้งเอง จึงอาจเป็นชื่อจริงหรือคำไม่เหมาะสม
- ในการแข่งขันแบบทีม ข้อความไม่บอกว่าสมาชิกคนไหนเป็นคนส่ง เพราะ scoreboard สาธารณะก็ไม่ได้บอก

## สิ่งที่ผู้รับต้องรองรับ

- **ข้อความซ้ำ:** Pub/Sub ส่งแบบ at-least-once ให้กันซ้ำด้วย `id` ใน JSON ไม่ใช่ `messageId` ของ Pub/Sub ซึ่งจะเปลี่ยนถ้า api ส่งซ้ำ
- **ลำดับ:** ไม่รับประกัน และไม่ใช้ ordering key ให้เรียงด้วย `occurredAt`
- **ข้อความหาย:** ถ้า Pub/Sub ล่มตอนส่ง ข้อความนั้นอาจหาย คะแนนที่ถูกต้องอยู่ที่ scoreboard เสมอ อย่ารวมคะแนนจากข้อความเอง
- **การแก้คะแนน:** ถ้า admin ลบรายการคะแนน จะไม่มีข้อความยกเลิก และโจทย์นั้นอาจมี `first_blood` ใหม่ที่ `id` ต่างจากเดิม

## ทดสอบก่อน api พร้อม

สร้าง subscription หรือ deploy function ก่อน เพราะ subscription ใหม่จะไม่ได้รับข้อความที่ส่งไปก่อนหน้า แล้วรัน:

```sh
gcloud pubsub topics publish ctf-events --project=even-aloe-517103-q3 --message='{"id":"7b0c4a52-6a0e-4a3f-9d0b-2f6f1f0c9e11","result":"first_blood","occurredAt":"2026-12-23T07:15:30.123Z","event":{"id":"0d9c1c1e-52a5-4a53-8a57-6d3b1f0a7c01","name":"[TEST] CoE CTF 2026"},"challenge":{"id":"c2f7e0b4-1d8e-4d0f-b1a6-93f0a5e4d202","name":"Baby SQLi","category":"Web"},"solver":{"type":"team","id":"5e1a9d73-8b42-4c6e-a7f5-0c2d4b6e8f03","name":"Null Pointers"},"score":150}'
```

- รันซ้ำด้วย `id` เดิมเพื่อทดสอบการกันซ้ำ และเปลี่ยน `id` เมื่อต้องการข้อความใหม่
- ทุก subscription ได้รับข้อความทดสอบนี้ บอกอีกฝ่ายก่อนส่ง
- คนที่รันต้องมีสิทธิ์ publish: C มีแล้วจาก `roles/pubsub.editor` ส่วน B ยังไม่มีสิทธิ์นี้ใน `infra/bootstrap.sh`

## สำหรับโค้ดใน api ภายหลัง

ส่งข้อความหลัง transaction ใน `submitFlag` commit แล้วเท่านั้น โดยรอผลแบบมี timeout สั้น ๆ ก่อนตอบ request ถ้า Pub/Sub ล้มเหลวให้ log ไว้ และผู้เล่นต้องได้ผลการส่ง flag ตามปกติ

## คำถามที่ต้องตอบ

**B และ C**

1. Field ข้างบนครบและใช้ชื่อนี้ได้ไหม
2. การแข่งขันที่ไม่อยู่ในช่วงเผยแพร่ (publish window) จะไม่ขึ้นบน scoreboard สาธารณะ แต่ผู้เล่นที่เข้าร่วมแล้วยังส่ง flag ได้ ควรส่งข้อความของการแข่งขันนั้นไหม (ข้อเสนอ: ไม่ส่ง)
3. ในการแข่งขันแบบเดี่ยว ส่งชื่อที่แสดงของผู้เล่นได้ไหม หรือให้ส่งแค่ `id` (ข้อเสนอ: ส่งชื่อ เพราะ scoreboard แสดงอยู่แล้ว)

**B (Discord)**

4. แจ้งเฉพาะ first blood หรือทุกครั้งที่ทำโจทย์ได้
5. ช่อง Discord เป็นสาธารณะหรือเฉพาะทีมงาน และส่งชื่อทีมหรือผู้เล่นออกไปที่ Discord ได้ไหม
6. จะเก็บ `id` ที่แจ้งไปแล้วไว้ที่ไหน หรือยอมให้แจ้งซ้ำได้บ้าง

**C (live feed)**

7. ใครเปิดดู live feed ได้ และจะเก็บข้อความไว้นานเท่าไร
8. ถ้า worker หยุดไป เมื่อกลับมาต้องแสดงข้อความย้อนหลังไหม และย้อนกี่ชั่วโมง (มีผลกับ message retention ของ subscription)
