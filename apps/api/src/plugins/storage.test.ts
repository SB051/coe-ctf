import { describe, expect, test } from "bun:test";
import { storage, storageKey } from "./storage";

describe("storage", () => {
  test("key convention", () => {
    const k = storageKey("challenges", "abc", "../../ไฟล์ โจทย์.zip");
    expect(k).toMatch(/^challenges\/abc\/[0-9a-f-]{36}-[\w.\-]+\.zip$/);
    expect(k).not.toContain("..//");
    expect(k.split("/")).toHaveLength(3);
  });

  test("put -> signed GET -> delete against MinIO", async () => {
    const key = storageKey("media", "test", "hello.txt");
    await storage.put(key, "สวัสดี", "text/plain; charset=utf-8");
    const res = await fetch(await storage.signedUrl(key));
    expect(await res.text()).toBe("สวัสดี");
    await storage.delete(key);
    expect((await fetch(await storage.signedUrl(key))).status).toBe(404);
  });
});
