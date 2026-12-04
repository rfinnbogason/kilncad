import { readdir, readFile } from "node:fs/promises";
import { resolve as resolvePath } from "node:path";

// The in-editor Claude chat saves the pictures the user attached, numbered, in a folder it names in
// KILN_CHAT_PICTURES; chatPicture N stands for picture N's bytes, which Claude cannot pass itself.
const chatPictureTypes = { png: "png", jpg: "jpg", jpeg: "jpg", gif: "gif", webp: "webp" };

export async function withChatPicture(args, folder = process.env.KILN_CHAT_PICTURES) {
  if (args?.chatPicture === undefined) return args;
  const { chatPicture, ...rest } = args;
  if (!folder) throw new Error("chatPicture only works in the in-editor Claude chat");
  if (!Number.isInteger(chatPicture) || chatPicture < 1) throw new Error("chatPicture must be a picture number from the chat, 1 or more");
  const names = await readdir(folder).catch(() => []);
  const name = names.find((candidate) => candidate.startsWith(`picture-${chatPicture}.`) && chatPictureTypes[candidate.split(".").pop()]);
  if (!name) throw new Error(`The chat has no picture ${chatPicture}`);
  const bytes = await readFile(resolvePath(folder, name));
  return { ...rest, base64: bytes.toString("base64"), fileName: rest.fileName ?? name };
}
