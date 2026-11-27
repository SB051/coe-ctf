"use client";
import {
  Code, ImageSquare, LinkSimple, ListBullets, ListNumbers, Quotes, TextB, TextHOne, TextHTwo, TextItalic, TextStrikethrough,
  TextT, TextUnderline,
} from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { errorMessage, imageProblem } from "./logic";

// shortcut: contentEditable + execCommand stand-in, waiting on FOUNDATION REQUEST (Tiptap deps in
// apps/web/package.json). Swap the internals for Tiptap's EditorContent and keep these props; the API
// sanitizes whatever HTML arrives, so the stand-in cannot store unsafe markup.

/** Shared look for edited and rendered course HTML (headings, lists, code, images). */
export const richTextClass =
  "max-w-prose leading-relaxed [&_h1]:font-display [&_h1]:text-2xl [&_h1]:font-semibold [&_h2]:font-display [&_h2]:text-xl " +
  "[&_h2]:font-semibold [&_h3]:font-display [&_h3]:text-lg [&_h3]:font-semibold [&_:is(h1,h2,h3,p,ul,ol,pre,blockquote)]:my-2 " +
  "[&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_a]:text-ch4 [&_a]:underline " +
  "[&_pre]:overflow-x-auto [&_pre]:rounded-control [&_pre]:bg-paper [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-sm " +
  "[&_code]:font-mono [&_blockquote]:border-l-4 [&_blockquote]:border-line-strong [&_blockquote]:pl-3 [&_blockquote]:text-ink-2 " +
  "[&_img]:my-2 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-control";

type Tool = { label: string; icon: Icon; cmd: string; arg?: string };

const tools: Tool[] = [
  { label: "ย่อหน้าปกติ", icon: TextT, cmd: "formatBlock", arg: "p" },
  { label: "หัวข้อใหญ่", icon: TextHOne, cmd: "formatBlock", arg: "h2" },
  { label: "หัวข้อย่อย", icon: TextHTwo, cmd: "formatBlock", arg: "h3" },
  { label: "ตัวหนา", icon: TextB, cmd: "bold" },
  { label: "ตัวเอียง", icon: TextItalic, cmd: "italic" },
  { label: "ขีดเส้นใต้", icon: TextUnderline, cmd: "underline" },
  { label: "ขีดฆ่า", icon: TextStrikethrough, cmd: "strikeThrough" },
  { label: "รายการแบบจุด", icon: ListBullets, cmd: "insertUnorderedList" },
  { label: "รายการแบบตัวเลข", icon: ListNumbers, cmd: "insertOrderedList" },
  { label: "บล็อกโค้ด", icon: Code, cmd: "formatBlock", arg: "pre" },
  { label: "ข้อความอ้างอิง", icon: Quotes, cmd: "formatBlock", arg: "blockquote" },
  { label: "ใส่ลิงก์", icon: LinkSimple, cmd: "link" },
  { label: "แทรกรูปภาพ", icon: ImageSquare, cmd: "image" },
];

export function RichTextEditor({ courseId, defaultValue, onChange, id }: {
  courseId: string; defaultValue: string; onChange: (html: string) => void; id?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (ref.current) ref.current.innerHTML = defaultValue;
    // Uncontrolled after mount: resetting innerHTML on every keystroke would lose the caret.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emit = () => onChange(ref.current?.innerHTML ?? "");
  const exec = (cmd: string, arg?: string) => {
    ref.current?.focus();
    document.execCommand(cmd, false, arg);
    emit();
  };

  function run(t: Tool) {
    if (t.cmd === "link") {
      const href = window.prompt("ใส่ URL ของลิงก์ (https://...)");
      if (href && /^(https?:\/\/|mailto:|\/)/i.test(href.trim())) exec("createLink", href.trim());
      else if (href) toast("ลิงก์ต้องขึ้นต้นด้วย https:// http:// mailto: หรือ /", "fault");
    } else if (t.cmd === "image") fileRef.current?.click();
    else exec(t.cmd, t.arg);
  }

  async function upload(file: File) {
    const problem = imageProblem(file);
    if (problem) return toast(problem, "fault");
    setUploading(true);
    const { data, error } = await api.admin.courses({ id: courseId }).images.post({ file });
    setUploading(false);
    if (error || !data) return toast(errorMessage(error, "อัปโหลดรูปไม่สำเร็จ ลองใหม่อีกครั้ง"), "fault");
    exec("insertImage", data.url);
  }

  return (
    <div className="rounded-control border border-line-strong bg-surface focus-within:border-ink">
      <div role="toolbar" aria-label="เครื่องมือจัดรูปแบบ" className="flex flex-wrap gap-0.5 border-b border-line p-1">
        {tools.map((t) => (
          <button
            key={t.label}
            type="button"
            title={t.label}
            aria-label={t.label}
            disabled={uploading}
            // keep the selection inside the editor while clicking the toolbar
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => run(t)}
            className="grid size-10 place-items-center rounded-control text-ink-2 hover:bg-ink/6 hover:text-ink disabled:opacity-50"
          >
            <t.icon size={18} />
          </button>
        ))}
        {uploading && <span className="self-center px-2 text-xs text-ink-2">กำลังอัปโหลดรูป...</span>}
      </div>
      <div
        ref={ref}
        id={id}
        role="textbox"
        aria-multiline="true"
        aria-label="เนื้อหา"
        contentEditable
        suppressContentEditableWarning
        onInput={emit}
        onBlur={emit}
        className={cn("min-h-60 px-3 py-2 outline-none", richTextClass, "max-w-none")}
      />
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
