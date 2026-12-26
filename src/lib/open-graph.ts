import { unstable_cache } from "next/cache";
import ogs from "open-graph-scraper";

export type OpenGraph = {
  title: string;
  description: string;
  imageUrl: string;
};

const timeoutSeconds = 5;
const cacheSeconds = 60 * 60;
const maxLinks = 50;

// 社内向けなどの公開されていないアドレスは、名前解決の後とリダイレクト先も含めてopen-graph-scraperが拒否する
// 取得の失敗はキャッシュせずに次の表示で取り直すので、ここでは例外を捕まえない
const getOpenGraph = unstable_cache(
  async (url: string): Promise<OpenGraph | null> => {
    const { result } = await withTimeout(ogs({ url, timeout: timeoutSeconds }));
    const imageUrl = result.ogImage?.at(0)?.url;
    return imageUrl
      ? {
          title: result.ogTitle || "",
          description: result.ogDescription || "",
          imageUrl,
        }
      : null;
  },
  ["open-graph"],
  { revalidate: cacheSeconds },
);

// open-graph-scraperのtimeoutは、名前解決と接続を閉じるまでの時間を含まない
async function withTimeout<T>(promise: Promise<T>) {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Timed out to fetch open graph")),
          timeoutSeconds * 1000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 前後に文字のないリンクのプレビューを、リンク先のURLごとに取得する
 */
export async function getLinkPreviews(sanitizedHtml: string) {
  const urls = findStandaloneUrls(sanitizedHtml).slice(0, maxLinks);
  const previews = await Promise.all(
    urls.map(
      async (url) =>
        [url, await getOpenGraph(url).catch(() => null)] as const,
    ),
  );

  return new Map(
    previews.filter((entry): entry is [string, OpenGraph] => entry[1] !== null),
  );
}

function findStandaloneUrls(sanitizedHtml: string) {
  const urls = new Set<string>();
  // 偶数番目が文字、奇数番目がタグになる
  const tokens = sanitizedHtml.split(/(<[^<>]*>)/);
  let href: string | undefined;

  for (let i = 1; i < tokens.length; i += 2) {
    if (/^<a\s/i.test(tokens[i])) {
      href = tokens[i - 1].trim()
        ? undefined
        : tokens[i].match(/\shref="([^"]*)"/)?.[1];
    } else if (/^<\/a>/i.test(tokens[i])) {
      const url = !tokens[i + 1].trim() && href && decodeAttribute(href);
      if (url && /^https?:\/\//i.test(url)) {
        urls.add(url);
      }
      href = undefined;
    }
  }

  return [...urls];
}

function decodeAttribute(value: string) {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}
