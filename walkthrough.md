# Security Summary

**Reviewed Files**: 37
**Issues Resolved**: 8

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Cross-Site Proxy Forgery | `functions/api/[[path]].ts` | 84 | The Cloudflare Pages proxy unconditionally overwrote the incoming `Origin` header with the backend origin before forwarding session cookies, neutralizing backend cross-origin checks. | High | Fixed | Added `checkEdgeCsrf` (`validateBackendBase` + edge `Origin`/`Referer` verification against the Pages origin) before proxying and stripped `Domain=` from upstream `Set-Cookie` headers; also restricted `functions/model.glb.ts` to `GET`/`HEAD` over HTTPS. |
| Header-Spoofed Origin Bypass | `server.ts` | 1836 | `enforceSameOriginCsrf` trusted a client-supplied `X-Forwarded-Host` header when matching `Origin`, allowing a crafted header to match an untrusted `Origin`. | High | Fixed | Removed `x-forwarded-host` from host comparison in `enforceSameOriginCsrf` so `Origin` and `Referer` are verified strictly against the server `Host` and configured allowed origins. |
| Unbounded SSRF Port & IP Targets | `server.ts` | 533 | Custom provider URL validation blocked private IPv4/ULA/link-local ranges but allowed non-443 ports and missed NAT64 (`64:ff9b::/96`), 6to4 relay, and benchmarking IP ranges. | Medium | Fixed | Restricted `validateExternalHttpsUrl` strictly to port `443` and added IPv6 NAT64 (`64:ff9b::/96`), `192.88.99.0/24`, and `198.18.0.0/15` blocks in `isDisallowedIp`. |
| Unbounded Outbound Probe Loops & Storage | `server.ts` | 4888 | API key inspection, live testing, and bulk imports lacked per-user rate limits and upper list bounds, enabling outbound probe amplification and oversized student progress files. | Medium | Fixed | Added `enforceUserActionRateLimit` on provider probes (`24/min`), bulk imports (`4/min`, batch max 50), AI chat/quiz (`45/min`), and TTS (`40/min`), plus a 250-key limit (`MAX_PERSONAL_PROVIDERS`) and single-pass progress reads in `/api/admin/users`. |
| TTS Header & SSML Input Validation | `server.ts` | 6460 | `POST /api/tts` placed raw `voice` and `lang` request values directly into HTTP response headers (`X-TTS-Voice`, `X-TTS-Lang`) and SSML before normalizing input length. | Medium | Fixed | Enforced strict allowlist regex patterns on `voice` and `lang` with safe auto-detected defaults, capped input text immediately, and capped in-memory TTS buffers (`MAX_TTS_AUDIO_BYTES`, 5 MB). |
| Unbounded External JSON/Stream Reads | `server.ts` | 2938 | Upstream AI and model-discovery HTTP responses were parsed without a byte limit, allowing a malicious external HTTPS server to exhaust process memory. | Medium | Fixed | Added `readResponseJsonBounded` and stream byte tracking (`MAX_UPSTREAM_JSON_BYTES`, 2 MB) across model discovery, non-streaming invocations, and SSE streaming reads. |
| Legacy Identity Header Fallback | `server.ts` | 2145 | `extractStudentIdentity` retained a fallback path reading `X-Student-Id` and body `studentId` whenever `req.authUser` was absent. | Medium | Fixed | Removed the untrusted client header/body fallback so `extractStudentIdentity` exclusively requires verified `req.authUser` context from `requireAuth`. |
| Unbounded Persisted Progress Lists | `server.ts` | 1094 | `messages`, `quizHistory`, `reviews`, and `savedFiles` arrays in student progress JSON had no upper bounds, risking disk and memory bloat over extended use. | Low | Fixed | Enforced rolling caps in `loadLessonProgress`, `saveLessonProgress`, and write routes (`200` messages, `100` quizzes, `50` reviews, `100` saved HTML files) and clamped `lessonStep`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Access Control & Roles | `firestore.rules` | Default-deny rules restrict admin profile access to verified email ownership (`abishek.sharma.official@gmail.com`) with `hasOnly` field allowlists, immutable `uid`/`createdAt`, and server timestamp checks. |
| Password & Session Security | `server.ts` | Passwords use 16-byte random salts with `scryptSync` and `timingSafeEqual`; sessions use HMAC-SHA256 tokens (`HttpOnly`, `SameSite`, device `jti` limits, `tokenVersion` revocation) kept out of browser `localStorage`. |
| Payload & Path Containment | `server.ts` | Rejects prototype-pollution keys (`__proto__`, `constructor`, `prototype`), null bytes, deep nesting, SQL/script injection patterns on auth/admin payloads, and enforces `SAFE_FILENAME_RE` + root containment (`saved_lessons/<studentId>/`). |
| Sandboxed HTML5 Execution | `src/components/CodeLab.tsx` | User HTML5 code renders inside `<iframe sandbox="allow-scripts" srcDoc={...}>` without `allow-same-origin` and verifies `event.source` on console messages. |
| Safe Rendering & External Links | `src/App.tsx` | Chat text renders via React JSX without raw HTML injection, and external source links pass through `safeExternalHref` (`http:`/`https:` only). |
| Package Dependencies | `bun.lock` | `bun audit` checked all 519 locked dependencies with 0 known vulnerabilities. |

## PoC Verification

### Cross-Site Mutation Blocked at Cloudflare Proxy Edge
#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Origin Request Forgery via Proxy Origin Overwrite |
| Impact | High |
| Affected File | `functions/api/[[path]].ts:24-115` |
| Test Scenario | `POST /api/progress/reset` from `Origin: https://evil.example` carrying a browser `tricka4if_session` cookie to `https://student-portal.pages.dev/api/progress/reset`. |

#### How It Was Fixed
Added `validateBackendBase` and `checkEdgeCsrf` in `functions/api/[[path]].ts` so every non-read mutation without a `Bearer` token must present an `Origin` and `Referer` matching `incomingUrl.origin` before headers are constructed or forwarded upstream.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `onRequest` parses `backendUrl` via `validateBackendBase` and calls `checkEdgeCsrf(context.request, incomingUrl)` at `functions/api/[[path]].ts:101`. | Request enters edge CSRF check |
| 2 | `validateSourceOrigin` compares `https://evil.example` against `incomingUrl.origin` (`https://student-portal.pages.dev`) at `functions/api/[[path]].ts:35-48`, returning `false`. | Origin mismatch detected |
| 3 | `checkEdgeCsrf` immediately returns HTTP `403` JSON (`CSRF_ORIGIN_MISMATCH`) without issuing any `fetch` to the Vercel origin. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Cross-origin cookie mutations through the Cloudflare Pages proxy are rejected at the edge before any `Origin` rewriting occurs.

---

### Spoofed Forwarded Host Rejected in Origin Enforcement
#### Summary
| Field | Value |
|---|---|
| Issue Type | Header-Spoofed Cross-Origin Bypass |
| Impact | High |
| Affected File | `server.ts:1836-1870` |
| Test Scenario | `POST /api/auth/logout` carrying a session cookie with `Origin: https://evil.example` and forged `X-Forwarded-Host: evil.example`. |

#### How It Was Fixed
Updated `enforceSameOriginCsrf` in `server.ts` to derive `rawHost` strictly from `req.header('host')` rather than trusting `req.header('x-forwarded-host')`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/auth/logout` enters global middleware `enforceSameOriginCsrf` at `server.ts:1836`. | Mutation enters origin guard |
| 2 | `rawHost` resolves strictly from `req.header('host')` (`127.0.0.1:3000`) at `server.ts:1853`, ignoring `X-Forwarded-Host: evil.example`. | Spoofed header ignored |
| 3 | `checkSourceUrl("https://evil.example")` fails both `ALLOWED_CORS_ORIGINS` and `srcHost === rawHost` (`server.ts:1860-1868`), returning HTTP `403` (`CSRF_ORIGIN_MISMATCH`). | **Handled Safely** |

#### Conclusion
**Fix Verified** - A forged `X-Forwarded-Host` header can no longer trick same-origin verification into accepting an untrusted `Origin`.

---

### Non-443 Port Scan Blocked in Provider URL Validation
#### Summary
| Field | Value |
|---|---|
| Issue Type | Outbound Port Probing via Provider URL |
| Impact | Medium |
| Affected File | `server.ts:533-577` |
| Test Scenario | Authenticated `POST /api/providers/inspect` with `baseUrl: "https://example.com:8443/v1/models"` or `baseUrl: "https://[64:ff9b::7f00:1]/v1/models"`. |

#### How It Was Fixed
Added an explicit port check (`parsed.port && parsed.port !== '443'`) inside `validateExternalHttpsUrl` and NAT64 IPv6 prefix blocking (`firstHextet === 0x0064`) inside `isDisallowedIp`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/providers/inspect` enforces `enforceUserActionRateLimit` (`server.ts:4770`) and forwards `baseUrl` into `discoverModelsForEndpoint` -> `validateExternalHttpsUrl`. | Input enters URL validator |
| 2 | Port check at `server.ts:547-549` rejects `:8443` with `'Only standard HTTPS port 443 is permitted'`; NAT64 address check at `server.ts:518` rejects `64:ff9b::7f00:1`. | Disallowed port/IP blocked |
| 3 | Route catches error and returns HTTP `400` without making any network socket or `fetch` call. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Custom provider URLs cannot probe non-443 ports or NAT64-mapped internal addresses.

---

### Control-Character Header Injection Prevented on TTS Endpoint
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated Header Value & Oversized Buffer Handling |
| Impact | Medium |
| Affected File | `server.ts:6460-6498` |
| Test Scenario | Authenticated `POST /api/tts` with `{ "text": "হ্যালো", "voice": "bad\r\nX-Injected: 1", "lang": "<script>" }`. |

#### How It Was Fixed
Restricted `selectedVoice` (`/^[A-Za-z0-9-]{2,64}$/`) and `selectedLang` (`/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}$/`) to strict format allowlists falling back to auto-detected defaults, capped incoming text to `MAX_CHAT_LEN` early, and enforced `MAX_TTS_AUDIO_BYTES` in the synthesis engines.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/tts` enforces `enforceUserActionRateLimit('tts', 40)` (`server.ts:6461`) and strips control characters from `text` (`server.ts:6462`). | Input sanitized early |
| 2 | Allowlist checks (`server.ts:6470-6474`) reject `"bad\r\nX-Injected: 1"` and `"<script>"`, safely falling back to `detected.voice` (`bn-BD-NabanitaNeural`) and `detected.lang` (`bn-BD`). | Safe defaults applied |
| 3 | Clean `X-TTS-Voice` / `X-TTS-Lang` headers and bounded MP3 audio are returned without throwing header character errors. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Malformed `voice` and `lang` inputs can no longer reach `res.setHeader` or Edge SSML XML attributes.

---

# Walkthrough — TRICK A4IF CYBER TEAM (থ্রিডি এইচটিএমএল ফাইভ এআই টিউটর)

## Completed Upgrades (A-to-Z Production & Hosting Ready)
1. **GitHub Secret Protection (`.gitignore`)**: Added `.session_secret`, `api_config.json`, `auth_store.json`, `lesson_progress.json`, `leaderboard.json`, `student_progress/`, `uploads/`, `saved_lessons/`, `.vercel/`, `.wrangler/`, and `.firebase/` so no credentials or student records are ever pushed to GitHub.
2. **Firebase Config & Links (`/src/firebase.ts`, `firebase-applet-config.json`)**: Pre-connected to project `plexiform-motif-jl37k`, added optional `VITE_FIREBASE_*` and `VITE_ALLOWED_ADMIN_EMAIL` overrides, and exposed direct clickable Firebase Console links (Overview, Google Sign-In Providers, Authorized Domains, Firestore Data, Firestore Rules).
3. **Vercel + Cloudflare Pages Dual Hosting**:
   - Cleaned `/vercel.json` (`includeFiles: "{firebase-applet-config.json,metadata.json}"`) and `/api/index.ts`.
   - Enhanced `/functions/api/[[path]].ts` and `/functions/model.glb.ts` to validate backend origins, enforce edge CSRF protection, and strip proxied `Set-Cookie` domains cleanly.
   - Enhanced `/server.ts` with lazy dev Vite loading, auto-allowed Vercel/Cloudflare origin env URLs, hardened HTTPS detection, `GET /api/health`, and JSON `404` for unmatched `/api/*` routes.
4. **In-App Hosting Center & `README.md`**: Upgraded the Admin Hosting Modal (`AdminDashboard.tsx`) and added `/README.md` + `/.env.example` with every Firebase, GitHub, Vercel, Cloudflare, and AI Studio link plus copyable environment variable templates.
5. **Previous Phase Preserved**: Mobile responsiveness, hidden 5-click Admin Firebase Google Sign-In, Admin global `.GLB`/`.GLTF` lock, "থ্রিডি এইচটিএমএল ফাইভ এআই টিউটর" identity & Level 0 basic HTML5 start, Admin Classroom mode, and fullscreen 3D Chat Side Switch.
