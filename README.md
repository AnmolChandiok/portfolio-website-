# Anmol Chandiok: video, motion and packaging design portfolio

**Live site: [anmol-portfolio-ivory.vercel.app](https://anmol-portfolio-ivory.vercel.app)**

Motion designer, video editor and packaging designer. The site shows landscape films and vertical reels, brand animation, packaging such as the Ortho Track labels and lid, and website case studies with the Figma design next to the live page.

## What's inside

| Page | What it shows |
|---|---|
| [`index.html`](index.html) | Home: intro, selected work, services, resume and contact |
| [`work.html`](work.html) | All video and motion work, by category |
| [`website.html`](website.html) | A website case study, built from `data/websites.json` |
| [`packaging/ortho-track/`](packaging/ortho-track) | Packaging case study: label and lid artwork |
| [`admin.html`](admin.html) | A small dashboard that edits the site's content without touching code |

## How it's built

- **Plain HTML, CSS and JavaScript.** No framework and no build step, so pages load fast and any static host can serve them.
- **Content as data.** Text, videos, resume, social links and case studies live in [`data/`](data) as JSON, so the site can change without editing the pages.
- **A dashboard that publishes through GitHub.** `admin.html` writes the JSON files and media straight to this repository with the GitHub API, using a fine-grained token that stays in the browser. Each change is a commit, and Vercel deploys it.
- **Contact form without a server.** [`cloudflare-worker.js`](cloudflare-worker.js) runs on Cloudflare Workers, takes the form and stores the message, so no token ever reaches a visitor's browser.
- **Hosting.** Vercel, with caching rules in [`vercel.json`](vercel.json).

## Run it on your computer

Open the folder and start any static server, for example:

```bash
npx serve .
```

On Windows, `START-LOCALHOST.bat` does the same.

## Contact

Use the contact form on the [live site](https://anmol-portfolio-ivory.vercel.app), or find me on [GitHub](https://github.com/AnmolChandiok).
