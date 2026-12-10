# Load tests (staging only)

**Do not** run high concurrency against production.

## k6 — public read mix

```bash
k6 run deploy/load-tests/k6-public-reads.js \
  -e API_URL=https://YOUR_STAGING_API \
  -e VUS=5 \
  -e DURATION=60s
```

Best results for **server P95** acceptance: run k6 **on the VPS** against `http://127.0.0.1:3000` to exclude Boston↔India RTT.

Increase `VUS` in steps (5 → 10 → 20). Stop if:

- `http_req_failed` &gt; 1%
- `pm2 monit` shows sustained CPU ~100%
- swap usage appears (`free -h`)

Record outcomes in `docs/performance/PERFORMANCE_TEST_REPORT.md`.