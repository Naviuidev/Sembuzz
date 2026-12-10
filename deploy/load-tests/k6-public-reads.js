/**
 * Staging-only read workload for Phase 11 acceptance.
 *
 * k6 run deploy/load-tests/k6-public-reads.js \
 *   -e API_URL=https://staging-api.example \
 *   -e VUS=5 -e DURATION=60s
 *
 * Stop if http_req_failed rate > 1% or VPS CPU pegged.
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

const API_URL = (__ENV.API_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const VUS = Number(__ENV.VUS || 5);
const DURATION = __ENV.DURATION || '60s';

export const options = {
  vus: VUS,
  duration: DURATION,
  thresholds: {
    http_req_failed: ['rate<0.01'],
    // Server processing target — tune after staging baseline (excludes network if k6 runs on VPS)
    http_req_duration: ['p(95)<800'],
  },
};

const paths = [
  '/health',
  '/events/approved?limit=50',
  '/events/school-filter-settings?schoolId=guest',
  '/events/banner-ads',
  '/events/sponsored-ads',
  '/public/blogs?limit=10',
];

export default function () {
  for (const path of paths) {
    const res = http.get(`${API_URL}${path}`, {
      tags: { name: path.split('?')[0] },
    });
    check(res, {
      'status 2xx': (r) => r.status >= 200 && r.status < 300,
    });
    sleep(0.3);
  }
  sleep(1);
}