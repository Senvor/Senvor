# Hey there, I'm Senvor

Programming is one of my profound interests, and recently I heard about [Hack Club](https://hackclub.com/), a community for teens, by teens, where everyone gets to make cool projects.

It really inspired me to start making cool and useful things of my own. I'm still pretty new to this field, and I'm excited to keep learning, building, and seeing what I can create.

**My best project so far: [Nand Machine](https://nandmachine.senvor.dev)**, a 16-bit computer built from 3,621 NAND gates, on a 3D board in your browser. Play Snake on it, zoom in until you see single gates, or fry one and watch it break. ([code](https://github.com/Senvor/Nand-Machine))


[![Portfolio](https://img.shields.io/badge/portfolio-E0632B?style=for-the-badge)](https://senvor.dev/)
[![GitHub](https://img.shields.io/badge/github-0F130C?style=for-the-badge&logo=github&logoColor=EFE8D8)](https://github.com/Senvor)
[![Reddit](https://img.shields.io/badge/reddit-FF4500?style=for-the-badge&logo=reddit&logoColor=white)](https://reddit.com/user/senvor)
[![Discord](https://img.shields.io/badge/discord-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.com/users/1297888931169177653)
[![X](https://img.shields.io/badge/x-000000?style=for-the-badge&logo=x&logoColor=white)](https://x.com/s3nvor)
[![Instagram](https://img.shields.io/badge/instagram-E4405F?style=for-the-badge&logo=instagram&logoColor=white)](https://instagram.com/s3nvor)
[![Threads](https://img.shields.io/badge/threads-000000?style=for-the-badge&logo=threads&logoColor=white)](https://www.threads.com/@s3nvor)
[![YouTube](https://img.shields.io/badge/youtube-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://youtube.com/@senvorcodes)
[![Twitch](https://img.shields.io/badge/twitch-9146FF?style=for-the-badge&logo=twitch&logoColor=white)](https://www.twitch.tv/s3nvor)

---

# Coding

## `Hackatime`

![Hackatime Stats](https://github-readme-stats.hackclub.dev/api/wakatime?username=Senvor&api_domain=hackatime.hackclub.com&custom_title=Hackatime+Stats&layout=compact&cache_seconds=0&langs_count=8&theme=neon)

## `GitHub Activity`

[![GitHub Streak](https://streak-stats.demolab.com?user=Senvor&theme=highcontrast&timezone=Asia/Kolkata)](https://git.io/streak-stats)
<div align="center">

![snake](https://raw.githubusercontent.com/Senvor/Senvor/output/snake-dark.svg)

</div>

---

## `Site Files`

This repo also hosts [senvor.dev](https://senvor.dev/) on GitHub Pages. The button in the top right corner switches between four themes. Normal is the default, and the other three fetch their own files only when they are wanted.

| Theme | What it is | Files |
|---|---|---|
| Normal | the regular site, dark or light | `css/style.css`, `neo.css`, `motion.css`, `project.css` and `js/theme.js`, `script.js`, `home.js`, `extras.js`, `neo.js`, `motion.js`, `cmdk.js`, `github-status.js`, `project.js` |
| Bottomless (`deep`) | one text a page, as big as the screen, and no bottom | `css/deep.css`, `js/deep-pages.js`, `js/deep.js`, fonts Tinos and Cousine |
| Circuit board (`board`) | the whole site is one circuit board, and you are the electricity | `css/board.css`, `js/board-pages.js`, `js/board.js`, font Silk |
| Marble run (`marble`) | the whole site is one marble run on a wall | `css/marble.css`, `js/marble-pages.js`, `js/marble.js`, font Jost |

`js/switch.js` and `css/switch.css` are the theme button, on in every theme. `js/look.js` does the switching and remembers your pick. The three extra themes also use `js/deep-pages.js` to read their pages from the normal ones.

```
index.html               home page
404.html                 not-found page
project.template.html    template for project pages
projects.json            project data (order matches the home page)
build.mjs                node build.mjs → projects/*/index.html + sitemap.xml
projects/<slug>/         generated project pages (don't edit by hand)
css/                     styles for all four themes and the theme button
js/                      scripts for all four themes and the theme button
assets/                  favicon, touch icon, avatar, og.jpg
assets/fonts/            fonts for the extra themes (Tinos, Cousine, Silk, Jost)
assets/icons/            social and brand SVGs
assets/og/               link-preview images for the project pages
assets/projects/         project photos, renders and thumbnails
assets/pixel/            pixel-art set, made by scripts/pixel_art.py (not on the site right now)
scripts/pixel_art.py     makes the pixel-art set
.github/workflows/       snake.yml, draws the contribution snake above every day
CNAME, robots.txt, sitemap.xml, LICENSE
```
