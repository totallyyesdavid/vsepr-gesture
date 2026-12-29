# Pipeline: how the VSEPR 3D site is built and run

For the owner and for any AI assistant working on this project. Last updated December 29, 2026.

Items marked **(check)** were not seen being set up. Confirm them in the dashboard.

## Key facts

| Thing | Value |
|---|---|
| Live site | https://vsepr-gesture.pages.dev |
| Repository | https://github.com/totallyyesdavid/vsepr-gesture |
| Branch that goes live | `main` |
| AdSense publisher ID | `ca-pub-6174026085619322` |
| Formspree form | `https://formspree.io/f/xgayrrgw` (same form as the Moon site) |

## The pipeline, in order

1. **GitHub repository.** Holds all the code.
2. **GitHub Codespace.** Where the code is edited.
3. **Build the site.** Plain HTML, CSS and JavaScript. No framework or build step. Three.js and MediaPipe load from jsDelivr.
4. **Cloudflare Pages (check the settings).** Every push to `main` deploys automatically.
5. **Contact form.** Formspree, in `contact.html`.
6. **Comments.** Not set up. Needs a Disqus shortname.
7. **Statistics.** Not set up. Needs a Google Tag Manager ID and a Clarity project ID. Update `privacy.html` when added.
8. **Cookie consent.** A consent default sits in the `<head>` of each page that has AdSense. Publish the message in AdSense under Privacy & messaging **(check)**.
9. **AdSense.** Script in each page's `<head>` (not `404.html`), plus `ads.txt`. Check under AdSense > Sites whether this site has been submitted and approved **(check)**.
10. **Content for the review.** About, Contact, Privacy, a guide, three articles, `sitemap.xml`, `robots.txt`, `preview.png`.
11. **Google Search Console (not done).** Add property > **URL prefix** > verify with the HTML tag in `index.html` > Sitemaps > submit `sitemap.xml`.

## Files

| File | Purpose |
|---|---|
| `index.html`, `src/` | The 3D app |
| `guide.html` | VSEPR guide and article links |
| `polarity.html`, `lone-pairs.html`, `hybridization.html` | Articles |
| `about.html`, `contact.html`, `privacy.html`, `404.html` | Other pages |
| `page.css` | Styling for the text pages |

## Making a change

1. `git pull --rebase origin main`
2. Edit the files.
3. Preview: `python3 -m http.server 8000`
4. Commit and `git push origin main`.
5. Wait a minute or two, then check the live site.

## Adding an article

1. Copy an existing article. Change the title, description, canonical and `og:` tags.
2. Add it to the list in `guide.html` and to `sitemap.xml`.

## Rules for AI assistants

- The header, footer and `<head>` tags are copied into every page. A change to one usually belongs in all of them.
- Commit or push only when the owner asks. A push to `main` publishes to the live site.
- Everything here is public, including this file. Never add passwords, keys or personal details.
- Keep `ads.txt` and the AdSense code as they are.
- If you change what data the site collects, update `privacy.html`.
