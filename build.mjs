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
const SOON = `<svg class="soon-art" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><pattern id="ucDot" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".8" fill="#fff" fill-opacity=".09"/></pattern><pattern id="ucStr" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" fill="#0d0d0d"/><rect width="7" height="14" fill="#f2f2f2"/></pattern></defs><rect width="320" height="180" fill="#0d0d0d"/><rect width="320" height="180" fill="url(#ucDot)"/><path d="M24 118H296" stroke="#f2f2f2" stroke-opacity=".35" stroke-width="1.5" stroke-dasharray="2 6" stroke-linecap="round"/><g stroke="#f2f2f2" stroke-width="3" stroke-linecap="round" fill="none"><path d="M116 60V118M204 60V118M116 118l-9 0M116 118l9 0M204 118l-9 0M204 118l9 0"/></g><rect x="98" y="62" width="124" height="15" rx="2" fill="url(#ucStr)" stroke="#f2f2f2" stroke-width="2"/><rect x="98" y="86" width="124" height="15" rx="2" fill="url(#ucStr)" stroke="#f2f2f2" stroke-width="2"/><circle cx="116" cy="56" r="4" fill="#f2f2f2"/><circle cx="204" cy="56" r="4" fill="#f2f2f2"/><g><path d="M54 116L63 70H71L80 116Z" fill="#f2f2f2"/><path d="M59.6 88H74.4L76.4 98H57.6Z" fill="#0d0d0d"/><path d="M62.2 76H71.8L73 82H61Z" fill="#0d0d0d"/><rect x="46" y="114" width="42" height="5" rx="1.5" fill="#f2f2f2"/></g><g><rect x="256" y="78" width="4" height="40" fill="#f2f2f2"/><path d="M258 30L284 56L258 82L232 56Z" fill="#f2f2f2"/><path d="M258 36L278 56L258 76L238 56Z" fill="none" stroke="#0d0d0d" stroke-width="1.5"/><g fill="#0d0d0d" stroke="#0d0d0d" stroke-linecap="round" stroke-linejoin="round"><circle cx="252" cy="47" r="3" stroke="none"/><path d="M252 51L255 61M255 61L251 69M255 61L259 68M253 54L262 57" stroke-width="2.4" fill="none"/><path d="M262 51L265 66" stroke-width="1.6" fill="none"/><path d="M262 67l6-1-1 4z" stroke-width="1"/><path d="M264 71Q268 66 272 71Z" stroke="none"/></g></g><text x="160" y="148" text-anchor="middle" font-family="'Bricolage Grotesque',Inter,system-ui,sans-serif" font-weight="700" font-size="22" fill="#f2f2f2">Coming soon</text><rect x="118" y="158" width="84" height="7" rx="3.5" fill="url(#ucStr)" stroke="#f2f2f2" stroke-width="1"/></svg>`;
// Card picture: the project's own hero image (a render for hardware, a clean screenshot for software), or the sign.
const cardMedia = (q) => q.image
  ? `<img src="${esc(q.image)}" alt="${esc(q.title)}"${q.category === "Hardware" ? "" : ' class="shot"'} loading="lazy" decoding="async">`
  : `<span class="tile soon">${SOON}<b>Coming soon</b></span>`;
const has = (v) => v && v.trim() && v.trim() !== "TODO";

await Promise.all(projects.map((p, i) => {
  const prev = projects[(i - 1 + projects.length) % projects.length];
  const next = projects[(i + 1) % projects.length];
  const actions = [
    p.live && `<a class="primary" href="${esc(p.live)}" target="_blank" rel="noopener">Open live site ↗</a>`,
    `<a ${p.live ? "" : 'class="primary" '}href="https://github.com/Senvor/${esc(p.repo)}" target="_blank" rel="noopener">View repository ↗</a>`,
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
      ? `<div class="pj-hire"><p>Want a fast, responsive site like this for your business?</p><a href="${FIVERR}" target="_blank" rel="noopener">Hire me on Fiverr ↗</a></div>`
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
