
const SUPABASE_URL = "https://gmiwiorhkotptgjtyrmp.supabase.co";
const SUPABASE_KEY = "sb_publishable_WURwgOFhWX5dwRvOAD3pEw_jGK7kSHA";
const SITE = "https://ma-news-24.pages.dev";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[ch]);
}

function extractSource(description) {
  const lines = String(description || "").split(/\r?\n/);
  const sources = [], body = [];
  for (const line of lines) {
    const match = line.match(/^\s*Source:\s*(https?:\/\/\S+)\s*$/i);
    if (match) {
      try { const url = new URL(match[1]); if (["http:", "https:"].includes(url.protocol)) sources.push(url.href); else body.push(line); }
      catch { body.push(line); }
    } else body.push(line);
  }
  return { body: body.join("\n").trim(), sources };
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function statusResponse(asset, status, message) {
  const html = await asset.text();
  const safeMessage = escapeHtml(message);
  const detail = status === 404
    ? "This story may have been unpublished or the link is incorrect."
    : "Please try again shortly.";
  const body = html.replace(
    /<main\b(?=[^>]*\bid=["']article["'])[^>]*>[\s\S]*?<\/main>/i,
    '<main id="article" class="article"><h1>' + safeMessage + '</h1><p>' + detail + '</p><a href="/">Return to MA News 24</a></main>'
  );
  // Stop the static client loader from overwriting server-side 404/503 content.
  const cleanBody = body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  const headers = new Headers(asset.headers);
  headers.delete("content-length");
  headers.delete("content-encoding");
  headers.delete("etag");
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("cache-control", "no-store, max-age=0");
  if (status === 404) headers.set("x-robots-tag", "noindex");
  if (status === 503) headers.set("retry-after", "300");
  return new Response(cleanBody, {
    status,
    statusText: status === 404 ? "Not Found" : "Service Unavailable",
    headers
  });
}

function setMeta(html, attribute, name, content) {
  const safeName = escapeRegExp(name);
  const pattern = new RegExp(
    `<meta\\b(?=[^>]*\\b${attribute}\\s*=\\s*["']${safeName}["'])[^>]*>`,
    "i"
  );

  const tag = `<meta ${attribute}="${escapeHtml(name)}" content="${escapeHtml(content)}">`;

  if (pattern.test(html)) {
    return html.replace(pattern, tag);
  }

  return html.replace(/<\/head>/i, `  ${tag}\n</head>`);
}

export async function onRequestGet(context) {
const asset = await context.next();

  try {
    const url = new URL(context.request.url);
    const id = url.searchParams.get("id");

    if (!asset.ok) return asset;
    if (!id) return await statusResponse(asset, 404, "Article not found");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return await statusResponse(asset, 404, "Article not found");
    }

    const apiUrl = new URL(`${SUPABASE_URL}/rest/v1/news`);

    apiUrl.searchParams.set(
      "select",
      "id,title,description,image_url,created_at,category"
    );
    apiUrl.searchParams.set("id", `eq.${id}`);
    apiUrl.searchParams.set("status", "eq.published");
    apiUrl.searchParams.set("limit", "1");

    const response = await fetch(apiUrl.toString(), {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`
      }
    });

    if (!response.ok) return await statusResponse(asset, 503, "News temporarily unavailable");

    const stories = await response.json();
    const story = Array.isArray(stories) ? stories[0] : null;

    if (!story) return await statusResponse(asset, 404, "Article not found");

    const title = `${story.title || "Latest News"} | MA News 24`;

    const sourceInfo = extractSource(story.description);
    const description = String(
      sourceInfo.body || "Read the latest news on MA News 24."
    ).replace(/<[^>]*>/g, "").replace(/\s+/g, " ").slice(0, 160);

    const canonical =
      `${SITE}/news?id=${encodeURIComponent(story.id)}`;

    const imageUrl = story.image_url || "";

    const date = story.created_at
      ? new Date(story.created_at)
      : null;

    const validDate =
      date && !Number.isNaN(date.getTime())
        ? date.toISOString()
        : undefined;

    const schema = {
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      "mainEntityOfPage": {
        "@type": "WebPage",
        "@id": canonical
      },
      "headline": story.title || "Latest News",
      "description": description,
      "datePublished": validDate,
      "author": {
        "@type": "Organization",
        "name": "MA News 24 Editorial Desk",
        "url": `${SITE}/author.html`
      },
      "publisher": {
        "@type": "Organization",
        "@id": `${SITE}#organization`,
        "name": "MA News 24",
        "url": `${SITE}/about.html`,
        "contactPoint": {
          "@type": "ContactPoint",
          "contactType": "editorial contact",
          "email": "mujeeb.5444@gmail.com"
        }
      },
      "articleSection": story.category || "News",
      "breadcrumb": {"@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Home","item":SITE},{"@type":"ListItem","position":2,"name":story.category || "News"},{"@type":"ListItem","position":3,"name":story.title || "Latest News"}]},
      "image": imageUrl ? [{"@type":"ImageObject","url":imageUrl}] : undefined
    };

    const dateText = validDate
      ? new Date(validDate).toLocaleString("en-IN")
      : "MA News 24";

    // Fetch a few recent stories from the same category for internal discovery.
    let relatedStories = [];
    try {
      const relatedUrl = new URL(`${SUPABASE_URL}/rest/v1/news`);
      relatedUrl.searchParams.set("select", "id,title,category,created_at");
      relatedUrl.searchParams.set("status", "eq.published");
      relatedUrl.searchParams.set("id", `neq.${story.id}`);
      if (story.category) relatedUrl.searchParams.set("category", `eq.${story.category}`);
      relatedUrl.searchParams.set("order", "created_at.desc");
      relatedUrl.searchParams.set("limit", "3");
      const relatedResponse = await fetch(relatedUrl.toString(), {
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }
      });
      if (relatedResponse.ok) {
        const rows = await relatedResponse.json();
        if (Array.isArray(rows)) relatedStories = rows;
      }
    } catch (relatedError) {
      console.error("Related news lookup failed:", relatedError);
    }

    const relatedHtml = relatedStories.length
      ? `<section class="related-news"><h2>Related News</h2><ul>${relatedStories.map(item =>
          `<li><a href="/news?id=${encodeURIComponent(item.id)}">${escapeHtml(item.title || "Read this story")}</a><span>${escapeHtml(item.category || "News")}</span></li>`
        ).join("")}</ul></section>`
      : "";

    const readingMinutes = Math.max(1, Math.ceil(String(sourceInfo.body || "").trim().split(/\s+/).filter(Boolean).length / 200));
    const articleHtml = `
      <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">›</span><span>${escapeHtml(story.category || "News")}</span><span aria-hidden="true">›</span><span aria-current="page">${escapeHtml(story.title || "Latest News")}</span></nav>
      <div class="category">${escapeHtml(story.category || "News")}</div>
      <h1>${escapeHtml(story.title || "Latest News")}</h1>
      <div class="meta">By <a href="/author.html">MA News 24 Editorial Desk</a> · Published <time${validDate ? ` datetime="${escapeHtml(validDate)}"` : ""}>${escapeHtml(dateText)}</time> · ${readingMinutes} min read</div>
      ${imageUrl ? `<img class="hero" src="${escapeHtml(imageUrl)}" alt="${escapeHtml(story.title || "News image")}">` : ""}
      <div class="body">${escapeHtml(sourceInfo.body)}</div>
      ${sourceInfo.sources.length ? `<section class="sources"><strong>Sources &amp; References</strong><ul>${sourceInfo.sources.map((source, i) => `<li><a href="${escapeHtml(source)}" target="_blank" rel="noopener noreferrer">Source ${i + 1}</a></li>`).join("")}</ul></section>` : ""}
      ${relatedHtml}
      <div class="reaction-row" id="articleReactions" data-news-id="${escapeHtml(story.id)}">
        <button class="reaction-btn" type="button" data-reaction="like" aria-pressed="false">👍 Like <span id="articleLikes">0</span></button>
        <button class="reaction-btn" type="button" data-reaction="dislike" aria-pressed="false">👎 Dislike <span id="articleDislikes">0</span></button>
      </div>
      <div class="reaction-status" id="articleReactionStatus" role="status"></div>
      <div class="share">
        <a href="https://wa.me/?text=${encodeURIComponent((story.title || "News") + " - " + canonical)}" target="_blank" rel="noopener">Share on WhatsApp</a>
        <a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(canonical)}" target="_blank" rel="noopener">Share on Facebook</a>
      </div>
    `;

    let html = await asset.text();
    html = html.replace(
      /<main\b(?=[^>]*\bid=["']article["'])[^>]*>[\s\S]*?<\/main>/i,
      `<main id="article" class="article">${articleHtml}</main>`
    );

    html = html.replace(
      /<title>[\s\S]*?<\/title>/i,
      `<title>${escapeHtml(title)}</title>`
    );

    html = setMeta(html, "name", "description", description);
    html = setMeta(html, "property", "og:type", "article");
    html = setMeta(html, "property", "og:site_name", "MA News 24");
    html = setMeta(html, "property", "og:title", title);
    html = setMeta(html, "property", "og:description", description);
    html = setMeta(html, "property", "og:url", canonical);

    html = setMeta(
      html,
      "name",
      "twitter:card",
      "summary_large_image"
    );
    html = setMeta(html, "name", "twitter:title", title);
    html = setMeta(html, "name", "twitter:description", description);

    if (imageUrl) {
      html = setMeta(html, "property", "og:image", imageUrl);
      html = setMeta(html, "property", "og:image:alt", story.title || "MA News 24 news image");
      html = setMeta(html, "name", "twitter:image", imageUrl);
      html = setMeta(html, "name", "twitter:image:alt", story.title || "MA News 24 news image");
    }

    const canonicalTag =
      `<link rel="canonical" href="${escapeHtml(canonical)}">`;

    const canonicalPattern =
      /<link\b(?=[^>]*\brel\s*=\s*["']canonical["'])[^>]*>/i;

    if (canonicalPattern.test(html)) {
      html = html.replace(canonicalPattern, canonicalTag);
    } else {
      html = html.replace(
        /<\/head>/i,
        `  ${canonicalTag}\n</head>`
      );
    }

    // Add NewsArticle JSON-LD directly to server HTML.
    const schemaScript =
      `<script type="application/ld+json" id="ma-news-article-schema">` +
      JSON.stringify(schema).replace(/</g, "\\u003c") +
      `</script>`;

    html = html.replace(
      /<\/head>/i,
      `  ${schemaScript}\n</head>`
    );

    const headers = new Headers(asset.headers);
    headers.delete("content-length");
    headers.delete("content-encoding");
    headers.delete("etag");
    headers.set("content-type", "text/html; charset=utf-8");
    headers.set("cache-control", "no-store, max-age=0");

    return new Response(html, {
      status: asset.status,
      statusText: asset.statusText,
      headers
    });

  } catch (error) {
    console.error("MA News Article SEO Error:", error);
    return await statusResponse(asset, 503, "News temporarily unavailable");
  }
}
