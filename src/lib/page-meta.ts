import { useLayoutEffect } from "react";
export function usePageMeta({
  title,
  noindex = false,
  language,
}: {
  title: string;
  noindex?: boolean;
  language?: string;
}) {
  useLayoutEffect(() => {
    document.title = `${title} · UZTA`;
    const element = document.head.querySelector("title");
    if (language !== undefined) element?.setAttribute("lang", language);
    const robots = noindex ? document.createElement("meta") : null;
    if (robots) {
      robots.name = "robots";
      robots.content = "noindex";
      document.head.append(robots);
    }
    return () => {
      document.title = "UZTA";
      robots?.remove();
      if (language !== undefined) element?.removeAttribute("lang");
    };
  }, [title, noindex, language]);
}
