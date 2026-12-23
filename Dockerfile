FROM node:22-bookworm-slim AS stagehand-extension
WORKDIR /stagehand
RUN npm install --no-save --package-lock=false @browserbasehq/stagehand@4.5.0
RUN node --input-type=module -e 'import { writeFile } from "node:fs/promises"; import { getExtensionArchive } from "@browserbasehq/stagehand"; await writeFile("/stagehand-extension.zip", await getExtensionArchive());'

FROM node:22-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive \
    LANG=C.UTF-8 \
    LC_ALL=C.UTF-8

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates \
        curl \
        fontconfig \
        fonts-liberation \
        fonts-noto-cjk \
        fonts-noto-color-emoji \
        fonts-noto-core \
        gnupg \
        jq \
        novnc \
        openbox \
        procps \
        util-linux \
        websockify \
        x11-utils \
        x11vnc \
        xauth \
        unzip \
        xvfb \
    && curl -fsSL https://dl.google.com/linux/linux_signing_key.pub \
        | gpg --dearmor --yes -o /usr/share/keyrings/google-chrome.gpg \
    && printf '%s\n' \
        'deb [arch=amd64 signed-by=/usr/share/keyrings/google-chrome.gpg] https://dl.google.com/linux/chrome/deb/ stable main' \
        > /etc/apt/sources.list.d/google-chrome.list \
    && apt-get update \
    && apt-get install -y --no-install-recommends google-chrome-stable \
    && chrome_major="$(google-chrome --product-version | cut -d. -f1)" \
    && test "${chrome_major}" -ge 137 \
    && groupadd --system chrome \
    && useradd --system --gid chrome --create-home --home-dir /home/chrome --shell /usr/sbin/nologin chrome \
    && chown root:root /opt/google/chrome/chrome-sandbox \
    && chmod 4755 /opt/google/chrome/chrome-sandbox \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

COPY rootfs/ /
COPY --from=stagehand-extension /stagehand-extension.zip /usr/share/stagehand/extension.zip
COPY --from=stagehand-extension /stagehand/node_modules /usr/local/lib/node_modules
ENV NODE_PATH=/usr/local/lib/node_modules

RUN install -d -o root -g root -m 0755 /usr/share/stagehand/extension \
    && ln -s /usr/local/lib/node_modules /usr/local/bin/node_modules \
    && unzip -q /usr/share/stagehand/extension.zip -d /usr/share/stagehand/extension \
    && test -s /usr/share/stagehand/extension/manifest.json \
    && chmod -R a+rX /usr/share/stagehand

RUN chmod 0755 /usr/local/bin/start-addon /usr/local/bin/healthcheck /usr/local/bin/cdp-proxy.js /usr/local/bin/instance-config.js /usr/local/bin/instance-supervisor.js /usr/local/bin/chrome-supervisor.js

EXPOSE 5901/tcp 5902/tcp 5903/tcp 5904/tcp 5905/tcp 6081/tcp 6082/tcp 6083/tcp 6084/tcp 6085/tcp 9222/tcp 9223/tcp 9224/tcp 9225/tcp 9226/tcp

HEALTHCHECK --interval=30s --timeout=8s --start-period=60s --retries=3 \
    CMD ["/usr/local/bin/healthcheck"]

CMD ["/usr/local/bin/start-addon"]
