# Kindra Supabase Setup - Runtime Diagnostics

**Date**: 2026-12-01  
**Status**: ⚠️ **PARTIAL ERROR** - App runs but auth session route has issues  
**Running on**: http://localhost:3001

---

## ✅ What's Working

| Check | Status | Details |
|-------|--------|---------|
| **Build** | ✅ Pass | `npm run build` completed successfully |
| **Dev Server** | ✅ Running | Next.js 15.5.29 started on port 3001 (3000 was in use) |
| **Environment** | ✅ Loaded | `.env.local` with Supabase keys, Entra ID, and auth secret |
| **Supabase Config** | ✅ Detected | `config.dataMode === "supabase"` confirmed |
| **Middleware** | ✅ Active | Auth middleware redirects to `/signin` correctly |
| **API Routes** | ✅ Compiled | All 10 API routes compiled successfully |
| **Static Pages** | ✅ Built | All 10 pages (dashboard, cases, alerts, audit, etc.) compiled |
| **Signin Page** | ✅ Renders | `/signin` returns 200 OK and displays form |

---

## ⚠️ Issues Detected

### **Issue 1: JSON Parse Error in Auth Session Route (BLOCKING)**

**Where**: `/api/auth/session`

**Error**:
```
⨯ SyntaxError: Unexpected end of JSON input
    at JSON.parse (<anonymous>)
  page: '/api/auth/session'

GET /api/auth/session 500 in 5210ms
```

**Impact**: The `/api/auth/session` endpoint hangs for 5+ seconds then returns a 500 error. This breaks:
- Client-side session checks in Next.js
- NextAuth's ability to verify authentication state
- Any route that calls `getSession()` or `useSession()`

**Root Cause**: Most likely one of:
1. NextAuth trying to parse an invalid JWT or cookie
2. The Supabase client initialization during auth route execution
3. Missing or malformed response from Entra ID during token exchange
4. Session strategy mismatch (JWT is configured but something expects a different format)

**Suggested Fix**:
1. Check if the issue occurs during the first request (startup) or consistently
2. Add logging to `auth.ts` to see which provider callback is failing
3. Test with a simple session endpoint that doesn't involve Supabase/database
4. Verify `AUTH_SECRET` is a valid, randomly-generated string (not truncated in .env)

---

### **Issue 2: Potential Supabase Connection Delay**

**Status**: Not confirmed yet, but suspicious

**Details**: The Supabase client is instantiated lazily (line 10 of `lib/store/supabase.ts`):
```typescript
const db = () =>
  (client ??= createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  }));
```

If the first database call happens during auth route execution, the Supabase connection might be slow on first connect, causing the 5+ second hang.

**Suggested Fix**:
- Pre-initialize the Supabase client on server startup
- Or ensure database calls are not on the critical path of `/api/auth/session`

---

## Detailed Test Results

### Test 1: Server Health
```
$ curl -s -I http://localhost:3001/signin
HTTP/1.1 200 OK
```
✅ Server responds

### Test 2: Auth Redirect
```
$ curl -s -i http://localhost:3001/
location: /signin?callbackUrl=%2F
```
✅ Middleware active, redirects to auth

### Test 3: Signin Page
```
$ curl -s http://localhost:3001/signin | head -50
<!DOCTYPE html><html lang="en">...</html>
(HTML renders correctly with Kindra layout and signin form)
```
✅ Page loads

### Test 4: Session Check (TIMEOUT)
```
$ curl -s http://localhost:3001/api/auth/session
(hangs for 5 seconds, returns HTTP 500)
```
❌ **Blocking issue**

### Test 5: API Auth Requirement
```
$ curl -s -X POST http://localhost:3001/api/draft \
  -H "Content-Type: application/json" \
  -d '{"paragraphs":["test"],"mentions":[]}'
{"error":"Sign in required."}
```
✅ Auth middleware enforces 401 on API routes

---

## Configuration Verified

| Variable | Value | Status |
|----------|-------|--------|
| `SUPABASE_URL` | `https://mfcunumwehulk...supabase.co` | ✅ Set |
| `SUPABASE_SERVICE_ROLE_KEY` | `eyJ...` (redacted) | ✅ Set |
| `AUTH_SECRET` | `7fHXCt...kY0=` (redacted) | ✅ Set |
| `ENTRA_TENANT_ID` | `aeb745e6...` (redacted) | ✅ Set |
| `ENTRA_CLIENT_ID` | `5d5bcce8...` (redacted) | ✅ Set |
| `ENTRA_CLIENT_SECRET` | `dpt8Q~...` (redacted) | ✅ Set |
| `KINDRA_USER_EMAILS` | `adviser-a=jamesi@...,counselor=...` | ✅ Set |
| `DATABASE_URL` | (empty) | ✅ Correct (uses Supabase) |

---

## Next Steps to Resolve

### Immediate (this session):
1. **Add console logging to auth.ts** to trace which callback is hanging:
   ```typescript
   console.log("Auth init starting...");
   export const { handlers, auth, signIn, signOut } = NextAuth({
     // ...
     callbacks: {
       signIn: ({ user }) => {
         console.log("signIn callback:", user.email);
         return Boolean(userIdForEmail(user.email));
       },
     },
   });
   console.log("Auth init complete");
   ```

2. **Test without Supabase initialization** by moving database calls out of the critical path.

3. **Verify AUTH_SECRET** is not truncated:
   ```bash
   cd C:/Users/Admin/Desktop/kindra
   grep "AUTH_SECRET" .env.local
   # Should be a long random string like: 7fHXCt+8vK...kY0=
   ```

4. **Check if the issue is Entra-specific** by temporarily disabling the provider:
   ```typescript
   providers: [
     // MicrosoftEntraID({ ... }),  // Comment this out temporarily
   ]
   ```

### Short-term (after fixing auth):
- Test signing in with a real Entra ID account
- Verify Supabase schema seeding (should auto-seed demo data on first run)
- Test a full case creation workflow end-to-end

---

## Files Involved

| File | Purpose | Status |
|------|---------|--------|
| `auth.ts` | NextAuth config (Entra ID provider) | ✅ Correct syntax, may hang on init |
| `app/api/auth/[...nextauth]/route.ts` | Auth route handler | ✅ Correct |
| `middleware.ts` | Auth middleware (redirects to signin) | ✅ Working |
| `lib/userDirectory.ts` | Entra → Kindra user mapping | ✅ Exists, configured |
| `lib/store/supabase.ts` | Supabase client + queries | ✅ Looks correct |
| `lib/config.ts` | Environment mode detection | ✅ Supabase detected |
| `.env.local` | All secrets configured | ✅ Present |

---

## Summary

**🟡 App is running but not fully functional**

- ✅ Supabase credentials are correctly set and detected
- ✅ Build passes, dev server running
- ✅ Pages compile and load
- ⚠️ Auth session endpoint hangs (500 error after 5 seconds)
- ❌ Cannot sign in without fixing the session route

**Priority**: Fix the JSON parse error in `/api/auth/session` before testing sign-in.
