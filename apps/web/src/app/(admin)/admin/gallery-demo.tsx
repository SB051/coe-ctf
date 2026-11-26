"use client";
import { useState } from "react";
import { Button, Dialog, FormField, Input, Select, Tabs, Textarea, useToast } from "@/components/ui";

/** Interactive half of the admin demo page: form errors, dialog, toast, tabs. */
export function GalleryDemo() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  return (
    <Tabs
      tabs={[
        {
          id: "form",
          label: "ฟอร์ม",
          content: (
            <form
              noValidate
              className="grid max-w-2xl gap-4 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const next: Record<string, string> = {};
                if (!String(f.get("name")).trim()) next.name = "กรอกชื่อโจทย์";
                if (!/^\w+$/.test(String(f.get("prefix")))) next.prefix = "ใช้ตัวอักษรอังกฤษ ตัวเลข หรือ _ เท่านั้น";
                setErrors(next);
                if (!Object.keys(next).length) toast("บันทึกโจทย์แล้ว");
              }}
            >
              <FormField label="ชื่อโจทย์" error={errors.name} required>
                <Input name="name" placeholder="เช่น แพ็กเก็ตหลงทาง" />
              </FormField>
              <FormField label="รูปแบบ flag" hint="ผู้เล่นต้องส่งในรูป PREFIX{...}" error={errors.prefix} required>
                <Input name="prefix" defaultValue="CoECTF" className="font-mono" />
              </FormField>
              <FormField label="ระดับความยาก">
                <Select name="level" defaultValue="easy">
                  <option value="easy">ง่าย</option>
                  <option value="medium">ปานกลาง</option>
                  <option value="hard">ยาก</option>
                </Select>
              </FormField>
              <FormField label="คำใบ้" hint="ผู้เล่นเปิดดูแล้วจะถูกหักคะแนนตามที่ตั้งไว้">
                <Textarea name="hint" rows={3} />
              </FormField>
              <div className="flex gap-2 sm:col-span-2">
                <Button type="submit">บันทึกโจทย์</Button>
                <Button variant="ghost" type="reset" onClick={() => setErrors({})}>
                  ล้างฟอร์ม
                </Button>
              </div>
            </form>
          ),
        },
        {
          id: "overlays",
          label: "กล่องยืนยันและข้อความแจ้ง",
          content: (
            <div className="flex flex-wrap gap-2">
              <Button variant="danger" onClick={() => setOpen(true)}>
                ลบโจทย์
              </Button>
              <Button variant="secondary" onClick={() => toast("ส่งคำตอบแล้ว")}>
                แสดงข้อความสำเร็จ
              </Button>
              <Button variant="secondary" onClick={() => toast("ส่งคำตอบไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองใหม่", "fault")}>
                แสดงข้อความผิดพลาด
              </Button>
              <Dialog
                open={open}
                onClose={() => setOpen(false)}
                title="ลบโจทย์ “แพ็กเก็ตหลงทาง”?"
                description="โจทย์จะหายจากทุกการแข่งขันที่ยังไม่เริ่ม คะแนนที่ผู้เล่นได้ไปแล้วยังอยู่"
                actions={
                  <>
                    <Button variant="ghost" onClick={() => setOpen(false)}>
                      ยกเลิก
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => {
                        setOpen(false);
                        toast("ลบโจทย์แล้ว");
                      }}
                    >
                      ลบโจทย์
                    </Button>
                  </>
                }
              />
            </div>
          ),
        },
      ]}
    />
  );
}
