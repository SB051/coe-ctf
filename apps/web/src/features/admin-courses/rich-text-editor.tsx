"use client";
import {
  Code, ImageSquare, LinkSimple, ListBullets, ListNumbers, Quotes, TextB, TextHOne, TextHTwo, TextItalic, TextStrikethrough,
  TextT, TextUnderline,
} from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";
import ImageExtension from "@tiptap/extension-image";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useRef, useState } from "react";
import { useToast } from "@/components/ui";
import { richContentClass } from "@/features/learn/rich-content";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { errorMessage, imageProblem } from "./logic";

// Tiptap (HTML output). The API sanitizes whatever HTML arrives (apps/api/src/lib/sanitize-html.ts),
// so the editor is a convenience, not a security boundary.

type Tool = { label: string; icon: Icon; run: (e: Editor) => void; active?: (e: Editor) => boolean };

const tools: Tool[] = [
  { label: "ย่อหน้าปกติ", icon: TextT, run: (e) => e.chain().focus().setParagraph().run(), active: (e) => e.isActive("paragraph") },
  { label: "หัวข้อใหญ่", icon: TextHOne, run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(), active: (e) => e.isActive("heading", { level: 2 }) },
  { label: "หัวข้อย่อย", icon: TextHTwo, run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run(), active: (e) => e.isActive("heading", { level: 3 }) },
  { label: "ตัวหนา", icon: TextB, run: (e) => e.chain().focus().toggleBold().run(), active: (e) => e.isActive("bold") },
  { label: "ตัวเอียง", icon: TextItalic, run: (e) => e.chain().focus().toggleItalic().run(), active: (e) => e.isActive("italic") },
  { label: "ขีดเส้นใต้", icon: TextUnderline, run: (e) => e.chain().focus().toggleUnderline().run(), active: (e) => e.isActive("underline") },
  { label: "ขีดฆ่า", icon: TextStrikethrough, run: (e) => e.chain().focus().toggleStrike().run(), active: (e) => e.isActive("strike") },
  { label: "รายการแบบจุด", icon: ListBullets, run: (e) => e.chain().focus().toggleBulletList().run(), active: (e) => e.isActive("bulletList") },
  { label: "รายการแบบตัวเลข", icon: ListNumbers, run: (e) => e.chain().focus().toggleOrderedList().run(), active: (e) => e.isActive("orderedList") },
  { label: "บล็อกโค้ด", icon: Code, run: (e) => e.chain().focus().toggleCodeBlock().run(), active: (e) => e.isActive("codeBlock") },
  { label: "ข้อความอ้างอิง", icon: Quotes, run: (e) => e.chain().focus().toggleBlockquote().run(), active: (e) => e.isActive("blockquote") },
];

const SAFE_HREF = /^(https?:\/\/|mailto:|\/)/i;

/** `flush`: no frame of its own, for use as a full-width section inside a card. */
export function RichTextEditor({ courseId, defaultValue, onChange, id, flush }: {
  courseId: string; defaultValue: string; onChange: (html: string) => void; id?: string; flush?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const toast = useToast();
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false, autolink: true, protocols: ["mailto"] } }),
      ImageExtension,
    ],
    content: defaultValue,
    immediatelyRender: false, // SSR: render after hydration
    shouldRerenderOnTransaction: true, // toolbar pressed states follow the selection
    editorProps: {
      attributes: {
        ...(id ? { id } : {}),
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": "เนื้อหา",
        // Same typography as the learner view, so the editor previews what learners see.
        // flush: no frame to light up on focus, so the editable area draws its own inset ring
        class: cn(
          flush ? "min-h-80 px-5 py-5 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:px-6" : "min-h-60 px-3.5 py-3 outline-none",
          richContentClass,
          "max-w-none",
        ),
      },
    },
    onUpdate: ({ editor: e }) => onChange(e.isEmpty ? "" : e.getHTML()),
  });

  function link(e: Editor) {
    const href = window.prompt("ใส่ URL ของลิงก์ (https://...) เว้นว่างเพื่อเอาลิงก์ออก", e.getAttributes("link").href ?? "");
    if (href === null) return;
    if (!href.trim()) return void e.chain().focus().extendMarkRange("link").unsetLink().run();
    if (!SAFE_HREF.test(href.trim())) return toast("ลิงก์ต้องขึ้นต้นด้วย https:// http:// mailto: หรือ /", "fault");
    e.chain().focus().extendMarkRange("link").setLink({ href: href.trim() }).run();
  }

  async function upload(file: File) {
    const problem = imageProblem(file);
    if (problem) return toast(problem, "fault");
    setUploading(true);
    const { data, error } = await api.admin.courses({ id: courseId }).images.post({ file });
    setUploading(false);
    if (error || !data) return toast(errorMessage(error, "อัปโหลดรูปไม่สำเร็จ ลองใหม่อีกครั้ง"), "fault");
    editor?.chain().focus().setImage({ src: data.url }).run();
  }

  const button = (label: string, Glyph: Icon, onClick: () => void, pressed?: boolean) => (
    <button
      key={label}
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      disabled={!editor || uploading}
      // keep the editor's selection (and stored marks such as bold) while clicking the toolbar
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="grid size-10 shrink-0 place-items-center rounded-lg text-ink-2 transition-colors duration-120 hover:bg-raised hover:text-ink disabled:opacity-50 aria-pressed:bg-raised aria-pressed:text-ink"
    >
      <Glyph size={18} />
    </button>
  );

  return (
    <div className={flush ? undefined : "rounded-control border border-line-strong bg-paper focus-within:border-accent"}>
      <div role="toolbar" aria-label="เครื่องมือจัดรูปแบบ" className="flex flex-wrap items-center gap-0.5 border-b border-line px-2 py-1.5">
        {tools.map((t) => button(t.label, t.icon, () => editor && t.run(editor), editor ? (t.active?.(editor) ?? false) : false))}
        {button("ใส่ลิงก์", LinkSimple, () => editor && link(editor), editor?.isActive("link") ?? false)}
        {button("แทรกรูปภาพ", ImageSquare, () => fileRef.current?.click())}
        {uploading && <span role="status" className="px-2 text-sm text-ink-2">กำลังอัปโหลดรูป...</span>}
      </div>
      <EditorContent editor={editor} />
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void upload(f);
        }}
      />
    </div>
  );
}
