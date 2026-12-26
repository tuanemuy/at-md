import { sanitizeHtml } from "@/lib/markdown";

type Props = {
  text: string;
};

export function Article({ text }: Props) {
  return (
    <article
      className="article"
      dangerouslySetInnerHTML={{
        __html: sanitizeHtml(text),
      }}
    />
  );
}
