FROM node:22-alpine
ENV NODE_ENV=production PORT=4173
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY public ./public
EXPOSE 4173
USER node
CMD ["node","src/server.js"]
