FROM node:22-alpine

WORKDIR /app

COPY package.json vicem.mjs README.md LICENSE ./
COPY src/ ./src/

ENTRYPOINT ["node", "/app/vicem.mjs", "mcp"]
