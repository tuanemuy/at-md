import { sanitizeHtml } from "@/lib/markdown";
import { getLinkPreviews } from "@/lib/open-graph";
import { connection } from "next/server";
import { OGCard } from "./OGCard";

type Props = {
  html: string;
};

export async function LinkPreviews({ html }: Props) {
  // ビルド時に、すべてのノートのリンク先へ接続しないようにする
  await connection();
  const previews = await getLinkPreviews(sanitizeHtml(html));

  return <OGCard previews={previews} />;
}
