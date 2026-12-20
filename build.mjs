import { readFile, writeFile, mkdir } from "node:fs/promises";

const SITE = "https://senvor.dev";
const FIVERR = "https://www.fiverr.com/senvor/build-a-responsive-website-for-your-business-or-portfolio";
const projects = JSON.parse(await readFile("projects.json", "utf8"));
const template = await readFile("project.template.html", "utf8");

// Escape text so a stray < or " can't break the HTML.
const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// Which animated pixel hero a project without a photo gets.
// A construction sign for projects that aren't done yet: no picture until there is something real to show.
const SOON = `<svg class="soon-art" viewBox="0 0 240 100" aria-hidden="true"><path d="M0 0h240v12H0z" fill="#ffc42e"/><path d="M8 0h14L10 12H-4zM38 0h14L40 12H26zM68 0h14L70 12H56zM98 0h14l-12 12H86zM128 0h14l-12 12h-14zM158 0h14l-12 12h-14zM188 0h14l-12 12h-14zM218 0h14l-12 12h-14z" fill="#171717"/><path d="M0 88h240v12H0z" fill="#ffc42e"/><path d="M8 88h14l-12 12H-4zM38 88h14l-12 12H26zM68 88h14l-12 12H56zM98 88h14l-12 12H86zM128 88h14l-12 12h-14zM158 88h14l-12 12h-14zM188 88h14l-12 12h-14zM218 88h14l-12 12h-14z" fill="#171717"/><g transform="translate(70 34)"><path d="M10 14v40M90 14v40" stroke="#8a8f99" stroke-width="4"/><rect x="0" y="10" width="100" height="16" rx="2" fill="#fff"/><path d="M8 10h12L8 26H-4zM32 10h12L32 26H20zM56 10h12L56 26H44zM80 10h12L80 26H68z" fill="#ff5a1f"/><rect x="0" y="10" width="100" height="16" rx="2" fill="none" stroke="#171717" stroke-width="1.5"/><path d="M2 54h16M82 54h16" stroke="#8a8f99" stroke-width="4" stroke-linecap="round"/><circle cx="10" cy="7" r="4" fill="#ffc42e" stroke="#171717" stroke-width="1.5"/><circle cx="90" cy="7" r="4" fill="#ffc42e" stroke="#171717" stroke-width="1.5"/></g><g fill="#ff5a1f" stroke="#171717" stroke-width="1.5" stroke-linejoin="round"><path d="M34 86l10-34h6l10 34z"/><path d="M180 86l10-34h6l10 34z"/></g><g fill="#fff"><path d="M41.5 62h11l1.6 6h-14.2zM38.6 72h16.8l1.6 6H37z"/><path d="M187.5 62h11l1.6 6h-14.2zM184.6 72h16.8l1.6 6H183z"/></g><path d="M30 86h34M176 86h34" stroke="#171717" stroke-width="3" stroke-linecap="round"/></svg>`;
// Card picture: the project's own hero image (a render for hardware, a clean screenshot for software), or the sign.
const cardMedia = (q) => q.image
  ? `<img src="${esc(q.image)}" alt="${esc(q.title)}"${q.category === "Hardware" ? "" : ' class="shot"'} loading="lazy" decoding="async">`
  : `<span class="tile soon">${SOON}<b>Coming soon</b></span>`;
const has = (v) => v && v.trim() && v.trim() !== "TODO";

await Promise.all(projects.map((p, i) => {
  const prev = projects[(i - 1 + projects.length) % projects.length];
  const next = projects[(i + 1) % projects.length];
  const actions = [
    p.live && `<a class="primary" href="${esc(p.live)}">Open live site ↗</a>`,
    `<a ${p.live ? "" : 'class="primary" '}href="https://github.com/Senvor/${esc(p.repo)}">View repository ↗</a>`,
  ].filter(Boolean).join("");
  const secs = [["What I built", p.built], ["Where I got stuck", p.stuck], ["What I learned", p.learned]].filter(([, v]) => has(v));
  const n = secs.length;
  const values = {
    title: esc(p.title),
    tagline: esc(p.tagline),
    category: esc(p.category ?? "Project"),
    // Done projects carry no status tag.
    statusPill: p.status ? `<span class="pill">${esc(p.status)}</span>` : "",
    repo: esc(p.repo),
    url: `${SITE}/projects/${p.slug}/`,
    ogImage: SITE + (p.og ?? p.image ?? "/assets/og.jpg"),
    actions,
    // Not done yet: a construction sign. Done: a clean picture of the project.
    hero: p.status || !p.image
      ? `<div class="pj-hero soon" role="img" aria-label="Coming soon: ${esc(p.title)} is still being built">${SOON}<b>Coming soon</b><small>${p.status === "up next" ? "Just an idea so far" : "Still being built"}</small></div>`
      : `<figure class="pj-hero"><img src="${esc(p.image)}" alt="${esc(p.title)}" data-zoom></figure>`,
    statusText: esc(p.status ? p.status[0].toUpperCase() + p.status.slice(1) : "Shipped"),
    toolCount: p.stack.length ? String(p.stack.length) : "—",
    demo: p.live
      ? `<section class="pj-demo"><h2><i>${String(n + 1).padStart(2, "0")}</i>Try it live</h2>` +
        `<div class="pj-frame" data-src="${esc(p.live)}"><button type="button">▶ Load the live demo</button><small>Runs ${esc(p.live.replace("https://", ""))} right here${p.slug === "sound-galaxy" ? ". Click inside it to turn on your mic" : ""}.</small></div></section>`
      : "",
    more: (() => {
      const same = projects.filter((q) => q.slug !== p.slug && q.category === p.category);
      const pool = [...same, ...projects.filter((q) => q.slug !== p.slug && q.category !== p.category)].slice(0, 3);
      return `<section class="pj-more"><h2>More ${same.length ? esc(p.category.toLowerCase()) + " " : ""}projects</h2><div class="pj-cards">` +
        pool.map((q) => `<a href="/projects/${q.slug}/">` +
          cardMedia(q) +
          `<b>${esc(q.title)}</b><small>${esc(q.tagline)}</small></a>`).join("") + `</div></section>`;
    })(),
    sections: secs.map(([h, v], k) => `<section><h2><i>${String(k + 1).padStart(2, "0")}</i>${h}</h2><p>${esc(v)}</p></section>`).join("\n      "),
    gallery: p.gallery?.length
      ? `<section><h2>Gallery</h2><div class="pj-gallery" style="--n:${Math.min(p.gallery.length, 4)}">` +
        p.gallery.map(([src, cap]) => `<figure><img src="${esc(src)}" alt="${esc(cap)}" loading="lazy" data-zoom><figcaption>${esc(cap)}</figcaption></figure>`).join("") +
        `</div></section>`
      : "",
    stackBlock: p.stack.length
      ? `<dl><dt>Built with</dt><dd><ul class="chips">${p.stack.map((s) => `<li class="solid">${esc(s)}</li>`).join("")}</ul></dd></dl>`
      : "",
    hire: p.category === "Web"
      ? `<div class="pj-hire"><p>Want a fast, responsive site like this for your business?</p><a href="${FIVERR}">Hire me on Fiverr ↗</a></div>`
      : "",
    prevNext:
      `<a rel="prev" href="/projects/${prev.slug}/"><small>← Previous</small><b>${esc(prev.title)}</b></a>` +
      `<a class="next" rel="next" href="/projects/${next.slug}/"><small>Next →</small><b>${esc(next.title)}</b></a>`,
  };

  let html = template;
  for (const [key, val] of Object.entries(values)) {
    // Function replacer on purpose: a plain string would treat "$&" or "$1" in the text as special patterns.
    html = html.replaceAll(`{{${key}}}`, () => val);
  }
  // Empty placeholders leave whitespace-only lines; tidy them so the output has no trailing spaces.
  html = html.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n");
  return mkdir(`projects/${p.slug}`, { recursive: true })
    .then(() => writeFile(`projects/${p.slug}/index.html`, html));
}));

// Sitemap for search engines.
const lastmod = new Date().toISOString().slice(0, 10);
const urls = [`${SITE}/`, ...projects.map((p) => `${SITE}/projects/${p.slug}/`)];
await writeFile("sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map((u) => `  <url><loc>${u}</loc><lastmod>${lastmod}</lastmod></url>`).join("\n") + `\n</urlset>\n`);
console.log(`Built ${projects.length} project pages + sitemap.xml`);
