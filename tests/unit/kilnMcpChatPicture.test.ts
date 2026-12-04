import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
// @ts-expect-error - the bridge is plain JavaScript without types.
import { withChatPicture } from "../../scripts/kiln-mcp-chat-picture.mjs";

/* The in-editor Claude chat saves attached pictures as picture-N.ext; chatPicture N hands one to kiln_reference_image. */
describe("chat pictures for kiln_reference_image", () => {
  let folder = "";
  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), "chat-pictures-"));
    await writeFile(join(folder, "picture-1.png"), Buffer.from([1, 2, 3]));
    await writeFile(join(folder, "picture-12.jpg"), Buffer.from([4, 5]));
  });
  afterAll(() => rm(folder, { recursive: true, force: true }));

  it("passes arguments without chatPicture through untouched", async () => {
    const args = { base64: "AA==", width: 50 };
    expect(await withChatPicture(args, folder)).toBe(args);
  });

  it("replaces chatPicture with the picture's bytes and file name", async () => {
    expect(await withChatPicture({ chatPicture: 1, width: 80 }, folder)).toEqual({ width: 80, base64: "AQID", fileName: "picture-1.png" });
    expect((await withChatPicture({ chatPicture: 12 }, folder)).fileName).toBe("picture-12.jpg");
  });

  it("refuses a missing picture, a bad number and use outside the chat", async () => {
    await expect(withChatPicture({ chatPicture: 2 }, folder)).rejects.toThrow(/no picture 2/);
    await expect(withChatPicture({ chatPicture: 0 }, folder)).rejects.toThrow(/1 or more/);
    await expect(withChatPicture({ chatPicture: 1 }, "")).rejects.toThrow(/Claude chat/);
  });
});
