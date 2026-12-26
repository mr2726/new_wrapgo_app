# Vehicle Information Settings Error Fix

## Problem
When accessing the Vehicle Information section in Settings, the app was throwing a Supabase PostgREST error:

```
ERROR  Error fetching vehicle data: {"code": "PGRST116", "details": "Results contain 2 rows, application/vnd.pgrst.object+json requires 1 row", "hint": null, "message": "JSON object requested, multiple (or no) rows returned"}
```

### Root Cause
The `getMyVehicle()` function was using `.maybeSingle()` which expects exactly 0 or 1 row in the result set. When a user had multiple vehicles assigned to their email in the `vehicles` table, the query returned 2+ rows, causing the PGRST116 error.

## Solution
Modified the `getMyVehicle()` function in `src/components/service/service.js` to:

1. **Add `.order('created_at', {ascending: false})`** - Sort by most recent first
2. **Add `.limit(1)`** - Restrict results to exactly 1 row

This ensures that even if a user has multiple vehicles, only the most recent one is returned, making `.maybeSingle()` work correctly.

### Code Changes

**File:** `src/components/service/service.js`

**Before:**
```javascript
export async function getMyVehicle() {
    const {data: {user}, error: authError} = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user?.email) throw new Error('Please sign in again to view your vehicle.');
    const {data, error} = await supabase.from('vehicles')
        .select('mark, model, year, plate, invite_code').eq('signeddriveremail', user.email).maybeSingle();
    if (error) throw error;
    return data;
}
```

**After:**
```javascript
export async function getMyVehicle() {
    const {data: {user}, error: authError} = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user?.email) throw new Error('Please sign in again to view your vehicle.');
    const {data, error} = await supabase.from('vehicles')
        .select('mark, model, year, plate, invite_code').eq('signeddriveremail', user.email)
        .order('created_at', {ascending: false}).limit(1).maybeSingle();
    if (error) throw error;
    return data;
}
```

## Test Updates
Updated `tests/vehicleInformation.test.cjs` to mock the `.order()` and `.limit()` methods in the query object to match the new implementation.

## Verification
✅ All existing tests pass:
- assigned vehicle lookup requests the plate for the authenticated driver
- settings displays the assigned vehicle license plate
- invite lookup stores a numeric vehicle year as text
- registration year input also displays a numeric existing value as text

## Impact
- **Backwards compatible:** Returns the same data for users with 0 or 1 vehicle
- **Handles edge case:** Users with multiple vehicles now see the most recent one instead of an error
- **Future-proof:** If multi-vehicle support is needed later, the data layer is already handling it correctly
