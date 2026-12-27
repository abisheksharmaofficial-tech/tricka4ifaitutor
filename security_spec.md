# Security Specification (Firestore Rules TDD)

## 1. Data Invariants
1. Only the connected Firebase owner email (`abishek.sharma.official@gmail.com`) with `email_verified == true` can read or write `/admins/{adminId}` (where `adminId == request.auth.uid`) and `/app_config/global_model`.
2. Any unverified or non-matching Google account must be denied access across all Firestore collections and paths.
3. No client may inject shadow fields (`hasOnly` enforced), forge timestamps (`request.time` enforced), mutate `createdAt` or `uid`, or list sensitive collections.

## 2. Adversarial Payloads ("Dirty Dozen")
1. Non-admin authenticated user attempts `get` on `/admins/{uid}`. -> `PERMISSION_DENIED`
2. Unverified email (`email_verified == false`) matching admin email attempts write on `/admins/{uid}`. -> `PERMISSION_DENIED`
3. Shadow field injection (`isSuperAdmin: true`) on `/admins/{uid}` create/update. -> `PERMISSION_DENIED`
4. Forged `uid` mismatch (`uid !== request.auth.uid`) on `/admins/{uid}`. -> `PERMISSION_DENIED`
5. Mutating immutable `createdAt` on `/admins/{uid}` update. -> `PERMISSION_DENIED`
6. `list` query on `/admins` or `/app_config`. -> `PERMISSION_DENIED`
7. Non-admin user attempts `get` or `write` on `/app_config/global_model`. -> `PERMISSION_DENIED`
8. Client attempts to write `/app_config/other_id` (wrong config ID). -> `PERMISSION_DENIED`
9. Client supplies forged timestamp instead of `request.time` on `updatedAt`. -> `PERMISSION_DENIED`
10. Oversized string (> 128 chars) in `filename` on `/app_config/global_model`. -> `PERMISSION_DENIED`
11. Unauthenticated read/write on `/test/connection`. -> `PERMISSION_DENIED`
12. Arbitrary collection write `/users/fake` caught by global deny-all gate. -> `PERMISSION_DENIED`
