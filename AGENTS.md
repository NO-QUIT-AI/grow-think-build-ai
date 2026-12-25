<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Owner table (owners, is_owner) controls owner-only data; plans in user_plans, viral videos in viral_videos — server routes set plan-sensitive fields, not the client.
- Viral build videos are rendered in the browser (canvas + MediaRecorder) because the Worker runtime has no ffmpeg; uploaded to R2 videos/viral/.
- Auto-story video uses local scene logic, a lazily loaded browser speech engine and single-thread ffmpeg.wasm; only authenticated stock searches run server-side, keeping media editing off the server.
- Stock-provider credentials use server-only secret names and authenticated proxy requests, never VITE-prefixed browser variables — prevents API credentials appearing in browser bundles.
- Build subdomains live on memories.subdomain (one per build, not per profile); served by src/server.ts host match + /s/$subdomain via security-definer RPCs — why: users have many builds and anon must read only published HTML.
- Call invitations use conditional status updates and database validation of friendship/participants; call pages verify the accepted invite before opening media — prevents cancelled rings and forged app invitations.
- Online friend calls are free WebRTC P2P (media phone-to-phone) with Supabase Realtime signaling on the accepted invite channel; STUN is free and optional Cloudflare TURN credentials are minted server-side only (CLOUDFLARE_TURN_KEY_ID/CLOUDFLARE_TURN_API_TOKEN), never in browsers. ZEGOCLOUD trial expired 2026-12-18 — do not reintroduce per-minute call SDKs without owner approval.
- Load AdSense after hydration through the shared configuration loader — Auto Ads must not mutate the server HTML before React hydrates.
- My Story uses a browser-safe content module with separate faithful language versions and page-scoped theme tokens — keeps the original account intact without changing app-wide styling.
- Jalsa uses QR-exchanged compressed WebRTC SDP with local ICE candidates only; local messages persist before send and require peer acknowledgments, while jalsa_messages is an owner-scoped archive, never a Community transport — browsers cannot provide Bluetooth peripheral mesh.
- Studio's lazily loaded bundled Monaco editor uses /api/studio and memories as the source of truth; persistent history and optimistic version checks prevent stale diff application, while owner writes mirror through the existing Genesis R2 writer.
- Chat passes active Studio memory ID/draft code and uses user-scoped file_edit/file_undo; successful builds stay in Chat as sandboxed Project Cards with authenticated memory reads and persisted references. Live publishing is user-click only; GitHub export saves exact HTML in an isolated build folder as an immutable proposal, reusing one-use branch/Main approvals.
- Home keeps Chat mounted across tab changes; Studio build activity derives from the active chat stream, never simulated completion, so navigation cannot interrupt execution or approvals.
- ElevenLabs call setup synchronizes a shared configuration with language presets and the language_detection system tool; use a valid primary language rather than unsupported "auto", preserving other agent settings.
- Android's current Capacitor release loads the full public site at the configured server URL; retain the separate builder-only entry and its tool allowlist for users visiting it directly.
- Keep Capacitor config and native Android source in the project for reproducible releases; signing credentials stay external and all releases reuse the existing upload certificate.
- Keep the Android Firebase registration configuration in android/app/google-services.json and validate its package against applicationId; this file registers the app but does not authorize server-side push sending.
- Background friend calls use authenticated invite-validated FCM data messages plus a native Capacitor notification bridge; native Accept/Reject must revalidate the recipient and fresh invite before entering the existing WebRTC call page. Notification taps carry no credentials or room-access tokens.
- Scott coaching uses authenticated server functions and user-scoped persistent conversation rows; replay only user/assistant roles to the AI and preserve Scout research as a separate mode.
- Main-chat images try public Hugging Face first, then authenticated server-side Pollinations using POLLINATIONS_API_KEY; keep the key out of browsers/URLs and disable the paid image tool.
- Voice capture and sphere feedback share a phase-gated input volume source; stop recognition during assistant playback and only submit final transcripts, avoiding echo-triggered turns.
- App-shell offline support uses generated Workbox with one preview-guarded registration module; never cache API/auth traffic or register in editor previews.
- Genesis self-patches affect allowlisted persisted runtime configuration only; authenticated user clicks apply version-checked backups, never model-provided confirmation or compiled security code.
- Genesis multi-step approvals, tool usage reservations and summaries persist in Cloud; budget reservations and topic consolidation use database locks to prevent concurrent bypasses.
- Genesis plan and paid-action approvals are conversation-bound, atomically single-use and user-click authorized; model confirmation flags never authorize spending, and stable conversation IDs prevent unrelated summaries merging.
- Security Center uses capability-limited Android checks and self-reported checklist scoring, never antivirus claims; authenticated backup functions paginate user-owned records, encrypt with per-user HKDF/AES-GCM into R2 and publish completion metadata only after upload. Automatic backups run only while the app is open/online, and backup keys never enter browser bundles.
- GitHub uses encrypted per-user credentials and persisted repo selection; immutable proposals have one-use SHA-checked pushes, independent owner-autosave review and separate Main clicks — prevents cross-repo or stale writes.
- Self-source proposals validate pinned edit context, new paths and imports; designation requires selected-repo write access and survives reconnect. Manual approval or owner-checked reviewed autosave atomically claims new branches; neither permits Main or deployment — prevents blind edits and approval reuse.
- GitHub Connect smart changes reuse prepareSelfUpdate/pushSelfUpdate for new branches; a separate authenticated click claims a unique github_main_merges record, checks selected repo and reviewed source SHA, merges that pinned commit into main and verifies ancestry before confirmation — branch approval never authorizes main updates or retries.
- All backend text inference uses ai-provider.server free-first candidates (chat: Gemini Flash-Lite → Groq gpt-oss-120b → OpenRouter free router → Gemini Helium minimal-thinking → Gemini Flash → OpenRouter paid → DeepSeek paid; coding/app-making: Helium medium-thinking first, then Flash-Lite → Groq → INTELLECT-4 free (coding-only, trace-logged free tier, shared OpenRouter free pool) → GLM Latest free alias ~z-ai/glm-latest:free then pinned GLM 5.3 free fallback (coding-only, same shared pool, no extra quota; OPENROUTER_GLM_MODEL=z-ai/glm-5.3:free rolls back to pinned only, =off disables) → OpenRouter free router → Flash → paid) with per-instance caps below published free limits, 429/402 cooldowns, bounded waits and pre-output failover; tools/text never replayed. Only the owner's existing personal provider keys server-side, never frontend secrets or the Lovable AI Gateway — owner requirement.
- Chat GitHub cards use the selected per-user workspace; Tools opens inline consent, manual branch approval/owner autosave and separate Main approval — preserves repo selection.
- GitHub AI review and branch-preview generation use schema-validated JSON with DeepSeek-first read-only provider failover; invalid or truncated output never becomes a persisted proposal or push.
- Chat threads/messages and Mind memories/thoughts use localStorage stale-while-revalidate via src/lib/local-cache.ts; Supabase stays source of truth — instant screens, fewer reads.

- Runway/fal require atomic database reservations and user-owned tasks; fail closed before paid submission.
- Private tool pages live under the shared client-only _authenticated gate; public content, callbacks and offline-only Jalsa remain public, with server authentication on all cloud actions.
- Owner authorization is bound to owners.user_id, never email matching; profile reputation/build counters and referral rewards are server-managed.
- User-scope message/voice caches; sign-out cancels queries and clears private caches.

- Repository tools share completeRepositoryTree at a pinned selected-branch SHA; truncated recursive results walk subtrees, and exact new-file proposals reuse safe path/import validation and immutable storage — prevents partial listings and blind overwrites.
- Self-health monitor: app reports sanitized errors/tool failures (no PII, guest rate-limited) to app_health_reports via /api/public/health-report; owner reviews at /admin/health. App never changes its own code — fixes ship only via reviewed publish.
- Games: Desert Survival removed 2026-12-22 at owner request; owner then approved Ludo Dost (full-screen, 4 colours x 4 metal tokens; Levels ONLY in solo vs computer, friend invite rooms have no levels — host+friend gold/emerald, ruby/sapphire computer colours; room chat + free WebRTC live audio, diamond TEST POINTS only — no monetary value, no coin promise in app/store). Diamond ledger is local in phase 1; server ledger + anti-farming before any wider diamond use. Do not add other games without owner approval.
