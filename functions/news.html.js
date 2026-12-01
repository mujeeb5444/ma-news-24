// Keep the legacy article URL out of the index and consolidate it to /news.
export async function onRequestGet(context) {
  const requestUrl = new URL(context.request.url);
  const articleId = requestUrl.searchParams.get("id");

  if (!articleId) {
    return Response.redirect(new URL("/", requestUrl).toString(), 301);
  }

  const canonicalUrl = new URL("/news", requestUrl);
  canonicalUrl.searchParams.set("id", articleId);

  return Response.redirect(canonicalUrl.toString(), 301);
}
