# linkedin-mcp

An MCP server that reads and acts on LinkedIn through **your own signed-in
browser session**. It never touches your password: you sign in once in a
real browser window, and the server reuses that session's cookies for
later tool calls.

> Independent project. Not affiliated with or endorsed by LinkedIn.
> Automating actions on LinkedIn (scraping, bulk connecting, messaging)
> can violate LinkedIn's Terms of Service and risk the account used. Use
> this for your own account, understand that risk, and keep usage light
> and human-paced — this is not a bulk-outreach tool.

## What it does

A focused core set of tools, each read-only unless noted:

| Tool | Description |
|---|---|
| `get_session_status` | Check whether a login is saved, without opening a browser. |
| `start_login` | Opens a visible browser window to sign in; saves the session. |
| `get_my_profile` | Read your own profile (headline, location, about, experience, education, skills). |
| `get_person_profile` | Read someone else's profile by URL or handle. |
| `search_people` | Find people by keyword, with links to their profiles. |
| `get_company_profile` | Read a company's page (name, tagline, about). |
| `search_companies` | Find companies by keyword, with links to their pages. |
| `search_jobs` | Find job postings by keyword and optional location. |
| `get_job_details` | Read a job posting's title, company, location, description. |
| `get_feed` | Read recent post snippets from your home feed. |
| `send_message` *(write)* | Message a profile — always previews (`confirm:false`) before sending (`confirm:true`). |
| `close_session` *(write)* | Close the shared browser without deleting the saved login. |

## How scraping works

LinkedIn's internal markup and class names change often. Rather than
hardcode brittle CSS selectors, the server walks each page by its
**heading structure**: every heading starts a new section, and the text
under it becomes that section's content (see `src/dom/extract.ts`). This
is coarser than a hand-tuned scraper, but far more resilient to page
redesigns — expect occasional odd grouping rather than a hard failure.

## Setup

```bash
npm install
cp .env.example .env # optional: tweak state dir / headless / timeout
npm run login        # opens a browser window — sign in to LinkedIn once
```

By default this drives your already-installed **Google Chrome** (no extra
download). If you'd rather use a separately managed Chromium build
instead, run `npm run install-browser` and set `LINKEDIN_MCP_BROWSER_CHANNEL=`
(empty) in `.env`.

This uses [Patchright](https://github.com/Kaliiiiiiiiii-Vinyzu/patchright), a
drop-in, patched build of Playwright that avoids several automation tells
(e.g. `navigator.webdriver`) sites use to flag and authwall scripted
browsers — plain Playwright reliably gets this treatment from LinkedIn even
with a valid, freshly-saved login.

> **"...does not support chromium on mac&lt;N&gt;" / "Executable doesn't
> exist"**: this means the managed Chromium build refuses your macOS version
> (it periodically raises the minimum). You don't need that build — just
> make sure you have a normal Google Chrome installed and use the default
> `chrome` channel above.

Add to your MCP client's config:

```json
{
  "mcpServers": {
    "linkedin-mcp": {
      "command": "node",
      "args": ["/absolute/path/to/linkedin-mcp/dist/index.js"]
    }
  }
}
```

(or `"command": "npx", "args": ["tsx", "/absolute/path/to/linkedin-mcp/src/index.ts"]` for local dev without building first.)

## Commands

```bash
npm run build       # tsc -> dist/
npm run dev          # local dev over stdio (tsx)
npm run login        # sign in to LinkedIn (opens a browser window)
npm run typecheck    # tsc --noEmit
npm test             # vitest (pure functions only; no browser, no network)
```

## Layout

```
src/
  config.ts              env parsing (zod)
  dom/extract.ts          generic heading-based page -> sections (pure, tested)
  browser/session.ts      browser context lifecycle (Patchright), login, URL builders
  browser/serialize.ts     in-page DOM walker + link collector (runs via page.evaluate)
  linkedin/client.ts      ties browser session + extraction into one LinkedIn API
  linkedin/profile.ts     sections -> ProfilePayload (pure, tested)
  linkedin/results.ts     link de-duplication + classification (pure, tested)
  tools/*.ts              one MCP tool per file: zod schema + handler + Markdown report
  server.ts               createServer(), tool registration + error mapping
  index.ts                stdio entrypoint, --login flag
test/                     vitest specs for every pure function above
```

## Limitations

- Single shared browser session per server process (no multi-account support).
- Selectors are heuristic, not pixel-perfect — some pages may return partial
  or oddly-grouped sections when LinkedIn changes its layout.
- No delete/bulk-action tools. `send_message` is the only tool that changes
  anything on LinkedIn, and it always previews before sending.
