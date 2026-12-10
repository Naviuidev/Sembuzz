# Phase 8 — Image, upload, and media optimization

## Summary

Public event/ad/blog uploads keep the **original file and stored URL** unchanged. After upload, the API queues **WebP variants** beside the original:

| Variant | Max width | Filename suffix |
|---------|-----------|-----------------|
| Thumb   | 320px     | `.thumb.webp`   |
| Feed    | 800px     | `.feed.webp`    |
| Detail  | 1200px    | `.detail.webp`  |

Clients prefer `.feed.webp` / `.detail.webp` in feed heroes and **fall back** to the original on load error so older media and in-flight processing stay compatible.

**Not processed:** PDFs, GIFs (animation preserved), registration/verification docs, query attachments, chat attachments, master admin docs.

## Backend

- **Module:** `backend/src/common/media/` (`MediaModule`, global)
- **Env (optional):**
  - `IMAGE_VARIANTS_ENABLED=true` (set `false` to disable generation)
  - `IMAGE_VARIANT_CONCURRENCY=1` (recommended on 1 vCPU VPS)
  - `IMAGE_VARIANT_WEBP_QUALITY=82`
- **Upload API:** Still returns `{ url }` as today; may also include optional `thumbUrl`, `feedUrl`, `detailUrl` (predictable paths).
- **Backfill (manual only):**
  ```bash
  cd backend
  npm run media:backfill-variants              # dry-run
  npm run media:backfill-variants -- --execute # write variants
  npm run media:backfill-variants -- --limit=50 --execute
  ```
  Do **not** run bulk backfill in deploy hooks.

## Clients

- **Web:** `imageSrcWithVariant(url, 'feed' | 'detail' | 'thumb')`; `PublicFeedImage` uses feed + `onError` fallback.
- **Mobile:** Same helpers in `mobile/src/utils/image.ts`; `CachedImage` supports `fallbackUri`.

DB fields remain original paths only; no migration required.

## Static delivery

### Nest (current)

`main.ts` applies `publicUploadCacheMiddleware` on `/uploads`:

- **Public allowlisted segments:** `Cache-Control: public, max-age=86400` (originals), `immutable` + 1y for `*.thumb|feed|detail.webp`
- **Protected segments** (`registration-docs`, `chat-attachments`, `query-attachments`, etc.): `private, no-store`

### Nginx (recommended production)

Serve **only allowlisted** public prefixes from disk; proxy protected paths to Nest (or deny).

```nginx
# Example — adjust root to your deploy path
map $uri $uploads_public {
  default 0;
  ~^/uploads/(school-admin-post-images|subcategory-admin-event-images|subcategory-admin-blog-images|external-admin-event-images|category-admin-sponsored-ads|category-admin-banner-ads|ads-admin-sponsored-ads|ads-admin-banner-ads|school-admin-upcoming-images|school-admin-club-icons)/ 1;
}

location /uploads/ {
  if ($uploads_public = 0) {
    proxy_pass http://127.0.0.1:3000;
    break;
  }
  alias /var/www/sembuzz/backend/uploads/;
  add_header Cache-Control "public, max-age=86400";
  location ~ \.(thumb|feed|detail)\.webp$ {
    add_header Cache-Control "public, max-age=31536000, immutable";
  }
}
```

Audit `backend/uploads/` before exposing any new prefix.

### Cloudflare CDN

- **OK:** Public image prefixes above, versioned/hashed variant filenames (suffix is stable per original).
- **Do not cache:** `registration-docs`, `profile-pics`, query/chat attachments, or any authenticated download.
- Use a separate cache rule or hostname for public media if needed.

## Related

- [PERFORMANCE_AUDIT.md](./PERFORMANCE_AUDIT.md) (MED-001 nginx uploads)
- [PUBLIC_WEB_OPTIMIZATION.md](./PUBLIC_WEB_OPTIMIZATION.md)
- [MOBILE_OPTIMIZATION.md](./MOBILE_OPTIMIZATION.md)