"use client";
import { Plus, Trash } from "@phosphor-icons/react";
import { useState } from "react";
import { Button, Input, Table, TBody, Td, Th, THead, Tr, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { errorMessage, thresholdProblem } from "./logic";

export function LevelEditor({ initial }: { initial: number[] }) {
  const toast = useToast();
  const [rows, setRows] = useState(initial.map(String));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const values = rows.map((r) => (r.trim() === "" ? NaN : Number(r)));

  async function save() {
    const problem = thresholdProblem(values);
    setError(problem);
    if (problem) return;
    setBusy(true);
    const { data, error: err } = await api.admin.courses["level-config"].put({ thresholds: values });
    setBusy(false);
    if (err || !data) return setError(errorMessage(err));
    setRows(data.thresholds.map(String));
    toast("บันทึกตารางระดับแล้ว");
  }

  const bad = (i: number) => {
    const x = values[i]!;
    return !Number.isInteger(x) || x <= 0 || (i > 0 && x <= values[i - 1]!);
  };

  return (
    <div className="flex flex-col gap-4">
      <Table caption="EXP สะสมที่ต้องใช้ในแต่ละระดับ">
        <THead>
          <tr>
            <Th>ระดับ</Th>
            <Th>EXP สะสมที่ต้องใช้</Th>
            <Th><span className="sr-only">ลบ</span></Th>
          </tr>
        </THead>
        <TBody>
          <Tr>
            <Td className="tabular-nums">0</Td>
            <Td className="text-ink-2">เริ่มต้น (0 EXP)</Td>
            <Td />
          </Tr>
          {rows.map((r, i) => (
            <Tr key={i}>
              <Td className="font-medium tabular-nums">{i + 1}</Td>
              <Td>
                <Input
                  aria-label={`EXP สะสมของระดับ ${i + 1}`}
                  aria-invalid={error && bad(i) ? true : undefined}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={r}
                  onChange={(e) => setRows(rows.map((x, j) => (j === i ? e.target.value : x)))}
                  className="max-w-40 tabular-nums"
                />
              </Td>
              <Td className="text-right">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`ลบระดับ ${i + 1}`}
                  disabled={rows.length === 1}
                  onClick={() => setRows(rows.filter((_, j) => j !== i))}
                >
                  <Trash size={16} />
                </Button>
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          onClick={() => setRows([...rows, String((Number(rows.at(-1)) || 0) + 100)])}
        >
          <Plus size={16} /> เพิ่มระดับ
        </Button>
        <Button onClick={save} loading={busy}>บันทึกตารางระดับ</Button>
      </div>
    </div>
  );
}
