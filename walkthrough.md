# Security Summary

**Reviewed Files**: 22  
**Issues Resolved**: 11  

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unauthenticated AI Endpoints | `server.ts` | 109, 231 | `POST /api/ai/*` endpoints processed requests without bearer token authentication, rate limits, or origin checks, risking unauthorized Gemini API quota consumption. | High | Fixed | Added fail-closed `requireAiAccessAuth` (constant-time `sha256` + `crypto.timingSafeEqual` against `AI_ACCESS_SECRET`), `enforceSameOriginForApi`, and a 20 req/15 min sliding-window rate limiter; declared `AI_ACCESS_SECRET` in `.env.example`. |
| Prompt Injection & Input Bounds | `server.ts` | 11, 262, 426, 552 | User-supplied strings and nested arrays were interpolated directly into AI prompts without control-character stripping, array caps, or explicit data boundaries. | Medium | Fixed | Added `clampText` control-character/whitespace stripping, `clampFiniteNumber`, array slicing (`<= 30` packages/stages), and `<untrusted_data>` XML delimiters with system-instruction isolation. |
| Server Error & Fingerprinting Leak | `server.ts` | 46, 209, 233 | `/api/health` exposed the internal `MODEL_NAME`, Express emitted `X-Powered-By`, and AI error handlers forwarded raw upstream `err.message` strings to clients. | Low | Fixed | Disabled `x-powered-by`, added `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, iframe-compatible `Content-Security-Policy`, `Cache-Control: no-store` on `/api/*`, removed `model` from `/api/health`, and returned generic messages in `sendAiError`. |
| PDF Content Spoofing & Script Rendering | `src/components/ModalPdfViewer.tsx` | 17 | `dataUrlToViewerUrl` constructed a `Blob` using the attacker-controlled MIME prefix inside `dataUrl` and passed unknown strings directly into `<iframe src>`. | High | Fixed | Replaced with `decodeAndVerifyPdfDataUrl` (`src/utils/pdfValidation.ts`), requiring `data:application/pdf;base64,...` plus `%PDF-` magic bytes, always constructing the `Blob` with `type: 'application/pdf'`, and sanitizing download filenames via `sanitizeDownloadFilename`. |
| Missing PDF Magic-Byte Validation | `src/components/ModalSuratMasuk.tsx`, `src/components/ModalUploadSuratKeluar.tsx`, `src/services/firestoreService.ts` | 165 | Uploads only checked filename extension/size, allowing renamed HTML/SVG files to be encoded and stored in Firestore or ZIP archives. | Medium | Fixed | Enforced `validatePdfFileMetadata`, `%PDF-` magic-byte verification on `FileReader` output and `decodeDataUrlToBytes` (`backupArchive.ts`), forced `tipe: 'application/pdf'`, and validated `dataUrl` / `chunked://` pointers before Firestore persistence. |
| Spreadsheet Formula Injection in CSV Exports | `src/utils/backupArchive.ts`, `src/utils/rekapLogic.ts`, `src/utils/pekerjaanLogic.ts` | 77 | CSV export functions quoted strings without prefixing formula triggers (`=`, `+`, `-`, `@`, tab, CR), allowing malicious cell text to run spreadsheet formulas on open. | Medium | Fixed | Centralized CSV cell formatting on `formatEscapedCsvCell` (`src/utils/pdfValidation.ts`), prefixing formula-leading strings with `'` while preserving valid signed numbers. |
| Weak Password Hashing & Fallback Salt | `src/utils/authLogic.ts` | 115, 165 | Passwords used single-round salted SHA-256 with a non-cryptographic `Math.random()` fallback when `crypto.getRandomValues` was unavailable, and accepted 4-character passwords. | High | Fixed | Upgraded `hashPassword` to Web Crypto `PBKDF2-HMAC-SHA256` (100,000 iterations, 16-byte CSPRNG salt, fail-closed if Web Crypto is missing) while preserving legacy salted SHA-256 verification and `constantTimeEqual` comparisons; raised `MIN_PASSWORD_LENGTH` to 8 and disallowed resetting to `'wasdal'`. |
| Missing Login Brute-Force Throttling | `src/components/LoginPage.tsx`, `src/utils/authLogic.ts` | 111, 223 | Unlimited consecutive wrong password attempts were permitted without cooldown or lockout. | Medium | Fixed | Added `MAX_LOGIN_ATTEMPTS_BEFORE_LOCK = 5` and `getLoginLockoutDurationMs` with escalating 30s -> 60s -> 120s cooldown stored in `sessionStorage` (`sipantau_login_guard`). |
| Persistent Sensitive Storage (`localStorage`) | `src/App.tsx`, `src/services/firestoreService.ts` | 134, 196 | Active account ID/idle timestamp and decoded PDF binaries were persisted in `localStorage`, surviving browser restarts and remaining accessible across sessions. | Medium | Fixed | Moved active account ID and idle timestamps to `sessionStorage`, purged legacy `localStorage` auth keys on boot/logout, and replaced `localStorage` PDF caching with a bounded in-memory LRU cache (`pdfMemoryCache`) cleared on logout/account removal. |
| Internal Error Details Exposed in UI | `src/components/ErrorBoundary.tsx` | 18 | Uncaught Firestore JSON payloads containing `operationType` and internal `path` were rendered directly in the error screen. | Low | Fixed | Mapped parsed and unexpected errors to generic user-facing Indonesian notices while keeping diagnostic details in console logs only. |
| Permissive Attachment & Hash Schemas in Rules | `firestore.rules` | 110, 144, 154 | Firestore rules allowed arbitrary MIME strings on `fileSuratMasuk`/`fileSuratKeluar`, arbitrary chunk-0 prefixes, and any 16–200 char string in `akunKredensial.passwordHash`. | Medium | Fixed | Tightened `firestore.rules` to enforce `tipe == 'application/pdf'`, valid `data:application/pdf;base64,` or `chunked://` pointers, PDF chunk-0 prefix, and PBKDF2/legacy SHA-256 regexes on `passwordHash`; deployed rules to Firestore. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server.ts`, `.env.example` | `GEMINI_API_KEY` and `AI_ACCESS_SECRET` are read strictly from server `process.env` and never bundled into Vite client code. |
| HTML / XSS Escaping | `src/utils/backupArchive.ts`, `src/utils/xlsxReports.ts` | All dynamic fields in generated HTML summaries and OOXML worksheets pass through `escapeHtml` / XML entity escaping before assembly. |
| Path Traversal Prevention | `src/utils/backupArchive.ts`, `src/components/ModalPdfViewer.tsx` | Exported ZIP entries and downloaded filenames strip `..`, slashes, and control characters via `sanitizeFileNameSegment` and `sanitizeDownloadFilename`. |
| Firestore Rules Validation | `firestore.rules` | Strict key allowlists (`hasOnly`), immutable `ownerId` / `createdAt` / author metadata, `request.time` timestamp enforcement, terminal state locks, and default deny catch-all. |
| Dependency Audit (`bun audit`) | `package.json`, `bun.lock` | Read-only `bun audit` reported 11 transitive advisories (`cross-spawn@7.0.6`, `minimatch@11.0.9` under dev-only `eslint`; `@grpc/grpc-js@1.9.16` and `websocket-driver@0.8.0` under `firebase` subpackages unused by browser Firestore WebChannel). None are reachable in the production web/server paths (`Status`: `Needs Follow-Up` when upstream `@firebase/*` / `eslint` majors align). |

### Architectural Trust Boundary Note
- **Internal Shared Workspace Mode**: By product design (see `security_spec.md`), SIPANTAU-WASDAL operates under a shared `ownerId == 'internal_wasdal'` workspace so internal team members can load workspace personnel and login account metadata before Firebase Authentication is enabled. Consequently, `firestore.rules` enforces structural, volumetric, MIME, and state-transition invariants without requiring `request.auth != null`. For multi-tenant or public-internet deployment beyond a trusted network, migrating login from `akunKredensial` to Firebase Authentication and enforcing `request.auth != null` in `firestore.rules` is recommended.

---

## PoC Verification

### Unauthenticated Access & Cross-Origin Abuse on `/api/ai/*`

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Route Authentication & Origin Protection |
| Impact | High |
| Affected File | `server.ts:71-131` |
| Test Scenario | Direct unauthenticated `POST /api/ai/executive-briefing` request without bearer token or with `Sec-Fetch-Site: cross-site` |

#### How It Was Fixed
Every `/api/ai` route now passes sequentially through `enforceSameOriginForApi`, `createSlidingWindowRateLimiter(20, 15 * 60 * 1000)`, and `requireAiAccessAuth` before reaching route handlers or `getGeminiClient()`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request enters `app.use('/api/ai', enforceSameOriginForApi, aiRateLimiter, requireAiAccessAuth)` at `server.ts:231` | Cross-site `Origin` or `Sec-Fetch-Site: cross-site` immediately gets HTTP `403 FORBIDDEN_ORIGIN` |
| 2 | Rate limiter evaluates IP sliding window (`server.ts:136`) | Requests above 20/15m get HTTP `429 RATE_LIMITED` |
| 3 | `requireAiAccessAuth` checks `AI_ACCESS_SECRET` and `Authorization: Bearer <token>` via `constantTimeTokenMatch` (`server.ts:109-130`) | Missing server secret returns HTTP `503 AI_ROUTE_DISABLED`; missing/invalid token returns HTTP `401 UNAUTHORIZED` |

#### Conclusion
**Fix Verified** - Unauthenticated or cross-site requests cannot reach Gemini API handlers or consume upstream quota.

---

### Spoofed HTML/SVG Payload Rendered as PDF (`ModalPdfViewer` & `backupArchive`)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unrestricted MIME `Blob` Rendering / Content Spoofing |
| Impact | High |
| Affected File | `src/components/ModalPdfViewer.tsx:17-24`, `src/utils/pdfValidation.ts:43-61` |
| Test Scenario | `data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==` or `data:application/pdf;base64,PGh0bWw+PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0PjwvaHRtbD4=` (HTML disguised with `application/pdf` header) |

#### How It Was Fixed
`decodeAndVerifyPdfDataUrl` enforces both the `data:application/pdf;base64,...` header and `%PDF-` (`0x25 0x50 0x44 0x46 0x2d`) magic bytes before `ModalPdfViewer` creates a `Blob` hardcoded to `type: 'application/pdf'`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Spoofed `dataUrl` enters `dataUrlToViewerUrl` (`ModalPdfViewer.tsx:17`) or `decodeDataUrlToBytes` (`backupArchive.ts:64`) | Forwarded to `decodeAndVerifyPdfDataUrl` |
| 2 | `PDF_DATA_URL_REGEX` (`pdfValidation.ts:8-9`) rejects `data:text/html` immediately; for disguised `data:application/pdf`, decoded bytes fail `hasPdfMagicBytes` (`pdfValidation.ts:11-20`) | Returns `null` |
| 3 | `ModalPdfViewer` (`ModalPdfViewer.tsx:46-50`) refuses to set `viewerUrl` and displays validation error | **Handled Safely** (tested in `src/utils/pdfValidation.test.ts` & `src/utils/backupArchive.test.ts`) |

#### Conclusion
**Fix Verified** - Neither arbitrary MIME types nor renamed HTML/SVG payloads can render in the viewer `<iframe src>` or enter backup PDF files.

---

### Spreadsheet Formula Injection in Exported CSV Reports

#### Summary
| Field | Value |
|---|---|
| Issue Type | CSV Formula Injection |
| Impact | Medium |
| Affected File | `src/utils/pdfValidation.ts:108-133`, `src/utils/backupArchive.ts:77`, `src/utils/rekapLogic.ts`, `src/utils/pekerjaanLogic.ts` |
| Test Scenario | Letter/activity record containing `nomorSurat: '=CMD("calc")'`, `asalSurat: '+1+1'`, `perihal: '@SUM(1,2)'`, `instruksiDisposisi: '-2*3'`, and signed numeric `'-500'` |

#### How It Was Fixed
All three CSV exporters route string and number fields through `formatEscapedCsvCell` (`sanitizeCsvValue`), which prefixes formula-initiating characters (`=`, `+`, `-`, `@`, `\t`, `\r`) with `'` while preserving plain numeric values.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Record fields enter `buildBackupCsvSummary` / `buildRekapCsvContent` / `buildPekerjaanCsvContent` | Passed to `formatEscapedCsvCell` (`pdfValidation.ts:130`) |
| 2 | `sanitizeCsvValue` checks `PLAIN_SIGNED_NUMBER_REGEX` (`-500` stays numeric) and `CSV_FORMULA_PREFIX_REGEX` (`=`, `+`, `-`, `@`, `\t`, `\r`) | Formula strings prefixed with `'` and double-quoted (`"'=CMD(""calc"")"`) |
| 3 | Output verified in `backupArchive.test.ts` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Formula payloads exported to `.csv` are rendered as literal text instead of executing spreadsheet commands.

---

### Weak Password Hashing, Short Passwords, and Unlimited Login Retries

#### Summary
| Field | Value |
|---|---|
| Issue Type | Weak Key Derivation & Missing Brute-Force Rate Limiting |
| Impact | High |
| Affected File | `src/utils/authLogic.ts:115-274`, `src/components/LoginPage.tsx:111-165` |
| Test Scenario | Updating password to 7-char `'baru123'` or `'wasdal'`; hashing a password without Web Crypto; 5+ consecutive invalid password guesses |

#### How It Was Fixed
Password hashing now requires Web Crypto `PBKDF2-HMAC-SHA256` (100,000 iterations, 16-byte CSPRNG salt), `validatePasswordChange` enforces `MIN_PASSWORD_LENGTH = 8` and blocks `'wasdal'`, `verifyAccountPassword` uses `constantTimeEqual`, and `LoginPage` applies escalating 30s/60s/120s lockouts after 5 failures.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Password change test submits `'baru123'` or `'wasdal'` to `validatePasswordChange` (`authLogic.ts:233`) | Rejected at lines `250-259` (`valid: false`) |
| 2 | `hashPassword('Rahasia2026!')` calls `generateSaltHex(16)` + `derivePbkdf2Hex` (`authLogic.ts:165-173`) | Emits `pbkdf2_sha256$100000$<32hex>$<64hex>` (verified in `authLogic.test.ts`) |
| 3 | 5th failed login attempt in `LoginPage.handleSubmit` (`LoginPage.tsx:138-153`) triggers `getLoginLockoutDurationMs(5)` | Sets 30s lockout in `sessionStorage` and disables further password checks until timer expires |

#### Conclusion
**Fix Verified** - Password storage, length/complexity checks, and login retry throttling are enforced across unit tests and UI state.

---

### Firestore Schema Tampering on Attachments & Credential Hashes

#### Summary
| Field | Value |
|---|---|
| Issue Type | Insufficient Schema Validation in Security Rules |
| Impact | Medium |
| Affected File | `firestore.rules:107-161` |
| Test Scenario | Creating `suratMasuk` with `fileSuratMasuk.tipe: 'text/html'`, `fileSuratKeluar.dataUrl: 'data:text/html;base64,...'`, chunk 0 with non-PDF prefix, or `akunKredensial.passwordHash: 'plaintext_password_123'` |

#### How It Was Fixed
Updated `isValidSuratMasuk`, `isValidBerkasChunk`, and `isValidAkunKredensial` in `firestore.rules` with exact `application/pdf` MIME equality, regex validation for inline/chunked PDF data URLs, and strict regex matching for PBKDF2 / legacy salted SHA-256 hashes, then deployed the updated ruleset.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Malicious attachment or plaintext credential hits Firestore write rule (`firestore.rules:282, 317, 350`) | Evaluated by entity validator functions |
| 2 | `tipe == 'application/pdf'`, `dataUrl.matches(...)`, chunk-0 PDF prefix, or `passwordHash.matches(...)` fails | Rule evaluates to `false` -> `PERMISSION_DENIED` |
| 3 | Validated by `eslint firestore.rules`, `firestore.rules.test.ts`, and `DeployRules` RPC | **Handled Safely** |

#### Conclusion
**Fix Verified** - Deployed Firestore rules reject spoofed attachment MIME/payloads and malformed password hashes server-side.
