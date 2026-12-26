import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { Article } from "../Article";
import { OGCard } from "../OGCard";

afterEach(cleanup);

const url = "https://example.com/?a=1&b=2";
const previews = new Map([
  [
    url,
    {
      title: "Title",
      description: "Description",
      imageUrl: "https://example.com/image.png",
    },
  ],
]);

function renderNote(html: string) {
  return render(
    <article>
      <Article text={html} />
      <OGCard previews={previews} />
    </article>,
  );
}

test("リンクだけの段落の場合に表示すると段落の直後にカードを出すこと", async () => {
  const { unmount } = renderNote(
    `<p id="x"><a href="${url}">link</a></p><p>next</p>`,
  );

  const title = await screen.findByRole("heading", { name: "Title" });
  const card = title.closest(".atmd-opengraph-card");
  expect(card?.previousElementSibling?.textContent).toBe("link");
  expect(card?.nextElementSibling?.textContent).toBe("next");
  expect(card?.querySelector("a")?.getAttribute("href")).toBe(url);
  expect(card?.querySelector("img")?.getAttribute("src")).toBe(
    "https://example.com/image.png",
  );

  unmount();
  expect(document.querySelector(".atmd-opengraph-card")).toBeNull();
});

test.each([
  ["文中のリンク", `<p>See <a href="${url}">link</a></p>`],
  ["プレビューのないリンク", '<p><a href="constructor">link</a></p>'],
])("%sの場合に表示するとカードを出さないこと", (_, html) => {
  renderNote(html);

  expect(document.querySelector(".atmd-opengraph-card")).toBeNull();
});
