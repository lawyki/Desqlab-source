# Run Desq on your own computer

Desq runs fully on your own computer: tasks are JSON files in a folder you choose. Back to the [README](../README.md).

## Requirements

- macOS or Linux (Windows works through WSL)
- [Node.js](https://nodejs.org) 18 or newer
- Python 3.10 or newer

On a Mac with Homebrew: `brew install node python`

## Install and start

```bash
git clone https://github.com/lawyki/Desqlab-source.git
cd Desqlab-source
./start.sh
```

The first start installs everything (about a minute) and opens Desq at <http://localhost:5180>. On a Mac you can also double-click `Desq.command` in Finder.

To stop it, press `Ctrl+C` in the terminal.

## Turn on grading (your own API key)

Step checking works without any key. Grading uses the Claude API, which you pay for yourself.

1. Go to <https://console.anthropic.com>, sign in, and add a payment method under **Billing**.
2. Open **API Keys**, click **Create Key**, and copy the key (it starts with `sk-ant-`). You only see it once.
3. Open the file `.env` in the Desq folder (it is created on the first start; on a Mac: `open -e .env`).
4. Paste the key after `ANTHROPIC_API_KEY=` with no spaces or quotes, and save:
   ```
   ANTHROPIC_API_KEY=sk-ant-...
   ```
5. Restart Desq. The note under the buttons changes from "Grading off" to "Grading with …".

Keep the key private: `.env` is in `.gitignore`, so it is never committed. Never paste it into a chat or a screenshot. If it leaks, delete it in the console and make a new one.

Other settings in `.env`:

| Setting | What it does |
|---|---|
| `CLAUDE_MODEL` | `claude-opus-5-6` (default) or `claude-sonnet-5-6` for cheaper grading |
| `GRADE_CHECK_MODEL` | Model for the second grader, who marks every answer separately (default: `claude-sonnet-5-6`, or `claude-opus-5-6` when `CLAUDE_MODEL` is Sonnet 5.6) |
| `TRANSLATE_MODEL` | Model for the Finnish copy of task statements (default: `CLAUDE_MODEL`) |
| `TYPESET_MODEL` | Model that lays an answer out as LaTeX in Typeset (default: `claude-opus-5-6`). Typeset compiles with `pdflatex` and draws the preview with `pdftoppm` (Debian: `texlive-latex-base texlive-latex-recommended texlive-fonts-recommended texlive-lang-european poppler-utils`; the cloud container has them). Slides also need `texlive-pictures texlive-latex-extra texlive-science` |
| `PORT` | Port Desq listens on (default 5180) |
| `BASE_PATH` | Extra path the app is also served under, for a URL like `https://example.com/desq/` (default `/desq`; empty to turn off) |
| `DATA_DIR` | Where your tasks are saved (default `./data`). Point it at a synced folder (Google Drive, iCloud, Dropbox) to back them up |

## Start automatically on a Mac (optional)

So you can just open <http://localhost:5180> any time, without starting anything:

```bash
./extras/install-macos-autostart.sh
```

It installs a LaunchAgent that starts Desq at login and restarts it if it stops. Logs go to `desq.log`. To remove it: `./extras/install-macos-autostart.sh --remove`.

## Using it from other devices (optional)

Desq only listens on `localhost`, and it has **no login of its own**. Anyone who can reach it can read your tasks and spend your API credit. To open it from a phone or another computer, put it behind a login with [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) and [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/policies/access/):

1. In Cloudflare Zero Trust, create a tunnel, run the install command it shows on the computer running Desq, and add a public hostname (for example `projects.example.com`) pointing to `http://localhost:5180`.
2. Add a self-hosted Access application for that hostname with a policy that allows only your own email.
3. Open `https://projects.example.com/desq/`.

Your API key stays in `.env` on your computer; the web version is the same Desq, so grading works. As a safety net, Desq refuses requests that arrive through Cloudflare without an Access login (set `ALLOW_PUBLIC=1` only if you really want it open). Do not open the port to the internet directly. Desq also refuses a browser that reaches its port under a public domain name (a web page elsewhere could otherwise point its own name at your computer); if you open it that way on purpose, list the name in `ALLOWED_HOSTS` in `.env`.
