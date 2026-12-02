FROM node:20-bookworm-slim
WORKDIR /app
COPY services/fhir-mock/server.mjs ./server.mjs
USER node
EXPOSE 4100
CMD ["node", "server.mjs"]
