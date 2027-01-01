# Container for the cloud version (see wrangler.jsonc): the Desq server plus the SymPy checker, and pdflatex for
# Typeset (server/texcompile.js): the base LaTeX packages, amsmath/mathtools/microtype/booktabs and the Palatino fonts
# (about 100 MB), Finnish hyphenation (texlive-lang-european, 25 MB), poppler-utils for the preview pictures. Slides
# (server/slidescompile.js) need TikZ and pgfplots, which Beamer is built on (texlive-pictures, 80 MB), and the
# packages that AI-written decks load most: tcolorbox, cancel, multirow (-latex-extra, 80 MB), siunitx, physics
# (-science, 20 MB). Their typeface, Inter, is in server/tex/inter.
FROM node:22-bookworm-slim
# Each RUN is one piece of the image, and an upload to Cloudflare gives up when the registry needs more than 30 seconds
# for a piece. One that held all of LaTeX (308 MB) did from 26 Dec 2026: the pages went live without the server that
# belongs to them. So LaTeX comes in several, none over about 50 MB: a big package gets a line of its own (the gate's
# container check measures them). "add" also takes out what no document here can use: the manuals, the formats of the
# other TeX programs, which every line would bring again, and the Greek text fonts that texlive-science asks for.
RUN printf '%s\n' '#!/bin/sh' 'set -e' 'apt-get update' 'apt-get install -y --no-install-recommends "$@"' \
     'rm -rf /var/lib/apt/lists/* /var/cache/apt/*.bin /usr/share/doc/texlive* /usr/share/texlive/texmf-dist/doc' \
     'rm -rf /var/lib/texmf/web2c/lua* /var/lib/texmf/web2c/*/*-dev.* /usr/share/texlive/texmf-dist/fonts/type1/public/cbfonts' > /usr/local/bin/add && chmod +x /usr/local/bin/add
RUN add python3 python3-venv poppler-utils
RUN add perl libicu72
RUN add texlive-base
RUN add texlive-latex-base texlive-latex-recommended texlive-fonts-recommended
RUN add texlive-lang-european
RUN add texlive-pictures texlive-science
RUN add texlive-latex-extra
# One person's compile must not look into another's: pdfTeX can put any file into a PDF, and /proc/<number>/cwd leads
# into the folder of a compile that runs at the same time. Linux closes that door for a program its user may run but not
# read, so these are made so. The container check of the gate asks for it (tests/container/check.mjs).
RUN chmod 711 "$(readlink -f /usr/bin/pdftex)" "$(readlink -f /usr/bin/pdftocairo)" "$(readlink -f /usr/bin/pdftoppm)"
WORKDIR /app
COPY requirements.txt ./
RUN python3 -m venv .venv && .venv/bin/pip install --no-cache-dir -r requirements.txt
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && rm -rf /root/.npm
COPY server ./server
COPY checker ./checker
COPY public ./public
ENV PORT=8080 HOST=0.0.0.0 NODE_ENV=production
EXPOSE 8080
# Run as the image's unprivileged user (not root): it only reads its own files and writes /tmp (the data dir and
# pdflatex's scratch), so it needs no root. One more wall around pdflatex and SymPy, which process untrusted input.
USER node
CMD ["node", "server/index.js"]
