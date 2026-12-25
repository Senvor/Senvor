import { readFile, writeFile, mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";

const SITE = "https://senvor.dev";
const FIVERR = "https://www.fiverr.com/senvor/build-a-responsive-website-for-your-business-or-portfolio";
const projects = JSON.parse(await readFile("projects.json", "utf8"));
// Windows checkouts use CRLF; normalise so the output is the same on every machine.
const template = (await readFile("project.template.html", "utf8")).replace(/\r\n/g, "\n");

// Escape text so a stray < or " can't break the HTML.
const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// Which animated pixel hero a project without a photo gets.
// A construction sign for projects that aren't done yet: no picture until there is something real to show.
const soon = (id) => `<svg class="soon-art" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><pattern id="soon-${id}" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="40" height="40" style="fill:var(--bg,#0f0f0f)"/><rect width="20" height="40" style="fill:var(--line,#2a2a2a)"/></pattern></defs><rect width="320" height="180" fill="url(#soon-${id})"/><text x="160" y="90" dominant-baseline="central" text-anchor="middle" font-family="'Bricolage Grotesque',Inter,system-ui,sans-serif" font-weight="800" font-size="84" letter-spacing="4" style="fill:var(--ink,#ededed);fill-opacity:.07">SOON</text></svg>`;
// Card picture: the project's own hero image (a render for hardware, a clean screenshot for software), or the sign.
const cardMedia = (q) => q.image
  ? `<img src="${esc(q.image)}" alt="${esc(q.title)}"${q.category === "Hardware" ? "" : ' class="shot"'} loading="lazy" decoding="async">`
  : `<span class="tile soon">${soon(esc(q.slug))}<b>Coming soon</b></span>`;
const has = (v) => Array.isArray(v) ? v.length > 0 : v && v.trim() && v.trim() !== "TODO";

await Promise.all(projects.map((p, i) => {
  const prev = projects[(i - 1 + projects.length) % projects.length];
  const next = projects[(i + 1) % projects.length];
  const actions = [
    p.live && `<a class="primary arrow up" href="${esc(p.live)}" target="_blank" rel="noopener">Open live site</a>`,
    `<a class="${p.live ? "" : "primary "}arrow up" href="https://github.com/Senvor/${esc(p.repo)}" target="_blank" rel="noopener">View repository</a>`,
  ].filter(Boolean).join("");
  const secs = [["Why I built it", p.why], ["What I built", p.built], ["Where I got stuck", p.stuck], ["What I learned", p.learned]].filter(([, v]) => has(v));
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
    // No picture yet: a construction sign. Designed (has a picture): show it, even if still in progress.
    hero: !p.image
      ? `<div class="pj-hero soon" role="img" aria-label="Coming soon: ${esc(p.title)} is still being built">${soon(esc(p.slug))}<b>Coming soon</b><small>${p.status === "up next" ? "Just an idea so far" : "Still being built"}</small></div>`
      : `<figure class="pj-hero"><img src="${esc(p.shot ?? p.image)}" alt="${esc(p.title)}" data-zoom></figure>`,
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
          `<span class="pic">${cardMedia(q)}</span>` +
          `<b>${esc(q.title)}</b><small>${esc(q.tagline)}</small></a>`).join("") + `</div></section>`;
    })(),
    sections: secs.map(([h, v], k) => `<section><h2><i>${String(k + 1).padStart(2, "0")}</i>${h}</h2>${Array.isArray(v) ? `<ul>${v.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p>${esc(v)}</p>`}</section>`).join("\n      "),
    gallery: p.gallery?.length
      ? `<section><h2>Gallery</h2><div class="pj-gallery" style="--n:${Math.min(p.gallery.length, 4)}">` +
        p.gallery.map(([src, cap]) => `<figure><img src="${esc(src)}" alt="${esc(cap)}" loading="lazy" data-zoom><figcaption>${esc(cap)}</figcaption></figure>`).join("") +
        `</div></section>`
      : "",
    stackBlock: p.stack.length
      ? `<dl><dt>Built with</dt><dd><ul class="chips">${p.stack.map((s) => `<li class="solid">${esc(s)}</li>`).join("")}</ul></dd></dl>`
      : "",
    hire: p.category === "Web"
      ? `<div class="pj-hire"><p>Want a fast, responsive site like this for your business?</p><a href="${FIVERR}" target="_blank" rel="noopener" class="arrow up">Hire me on Fiverr</a></div>`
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
// Each page's <lastmod> is the day its file last changed in git, so search engines
// only recrawl pages that actually changed. Uncommitted edits count as today.
const today = new Date().toISOString().slice(0, 10);
const git = (...args) => { try { return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; } };
const lastmodOf = (file) => {
  const seconds = git("log", "-1", "--format=%ct", "--", file);   // both days in UTC, so the time zone never shifts them
  return !seconds || git("diff", "--shortstat", "HEAD", "--", file) ? today : new Date(seconds * 1000).toISOString().slice(0, 10);
};
const pages = [
  { url: `${SITE}/`, file: "index.html" },
  ...projects.map((p) => ({ url: `${SITE}/projects/${p.slug}/`, file: `projects/${p.slug}/index.html` })),
];
await writeFile("sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  pages.map(({ url, file }) => `  <url><loc>${url}</loc><lastmod>${lastmodOf(file)}</lastmod></url>`).join("\n") + `\n</urlset>\n`);
console.log(`Built ${projects.length} project pages + sitemap.xml`);
