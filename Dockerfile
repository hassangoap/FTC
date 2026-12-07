FROM node:24-bookworm-slim
ENV NODE_ENV=production PORT=3000 FTC_DATA_DIR=/data
WORKDIR /app
COPY --chown=node:node package.json ./
COPY --chown=node:node app ./app
COPY --chown=node:node server ./server
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "const u=new URL(process.env.PUBLIC_ORIGIN);fetch('http://127.0.0.1:'+process.env.PORT+'/healthz',{headers:{Host:u.host}}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server/index.cjs"]
