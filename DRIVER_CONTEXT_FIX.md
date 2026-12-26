# DriverContext Query Error Fix

## Issue
During driver registration, users encountered the following database error:

```
ERROR  [DriverContext] Query error: Cannot coerce the result to a single JSON object
ERROR  [DriverContext] Refresh failed: {"code": "PGRST116", "details": "The result contains 0 rows", "hint": null, "message": "Cannot coerce the result to a single JSON object"}
LOG  [Error: This vehicle is no longer available.]
```

## Root Cause
The error occurred in [DriverContext.js](/src/state/DriverContext.js) at the `refresh` function, which queries the database for a driver record using the `.single()` method.

**Problem:** The `.single()` Supabase method throws an error (PGRST116) when the query returns 0 rows. This happens immediately after a new user completes the registration flow:

1. User completes signup and verification steps
2. `finalizeAuthAccount` creates the Auth user
3. `finalizeDriverRegistration` inserts the driver record
4. DriverContext mounts and tries to load driver data
5. If the driver record hasn't been fully persisted yet, the query returns 0 rows
6. `.single()` throws PGRST116 instead of gracefully handling the empty result

## Solution
Changed from `.single()` to `.maybeSingle()` in the DriverContext query.

### Why This Works
- **`.single()`**: Expects exactly 1 row; throws an error if 0 or >1 rows are returned
- **`.maybeSingle()`**: Expects 0 or 1 row; returns `null` data if 0 rows, throws if >1 row

The existing code already handles the `null` data case gracefully (lines 24-28), setting the driver state to `null` and logging a warning. The error was only thrown because `.single()` refused to return an empty result.

### Changed Files
- **src/state/DriverContext.js** (line 20): `.single()` → `.maybeSingle()`

## Verification
The fix ensures that:
1. During initial registration when no driver record exists yet, the query returns `null` data gracefully
2. The DriverContext continues to function normally once the driver record is created
3. Real-time subscription updates (line 48) still work correctly
4. No other code paths are affected, as the existing error handler was designed for this scenario

## Testing
To verify the fix works:
1. Complete a full driver registration flow
2. Check the console for `[DriverContext] No driver data found for userid: <id>` warning (instead of the PGRST116 error)
3. Once the driver record is persisted, the next refresh should load the data successfully
4. Navigate through Contracts page to confirm driver data loads without errors
