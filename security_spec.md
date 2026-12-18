# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Authentication & Verification**: All workspace, vehicle, driver, and trip reads and writes require a signed-in Firebase Auth user with `request.auth.token.email_verified == true`.
2. **Workspace Ownership & Membership**:
   - Every workspace has an immutable `ownerId` matching `request.auth.uid` at creation time.
   - `authorizedUids` is a bounded list (`1 <= size <= 10`) whose first element is always `ownerId`.
   - Only users in `authorizedUids` (or `ownerId`) may read, list, create, update, or delete records in that workspace.
3. **Referential Integrity**:
   - Every `Vehicle`, `Driver`, and `Trip` under `/workspaces/{workspaceId}/...` must have `workspaceId == workspaceId` and match a valid existing parent workspace document on creation.
   - `ownerId` and `workspaceId` are immutable after creation (`incoming().ownerId == existing().ownerId` and `incoming().workspaceId == existing().workspaceId`).
4. **Temporal Integrity**:
   - `createdAt` (on Workspace and Trip) must equal `request.time` on creation and remain immutable on update.
   - `updatedAt` must equal `request.time` on every create and update.
5. **Strict Bounds & Types**:
   - All document IDs (`workspaceId`, `vehicleId`, `driverId`, `tripId`) must match `^[a-zA-Z0-9_\-]+$` with length `1..128`.
   - All strings enforce explicit `.size()` upper bounds.
   - `Trip.tons` is a number in `[0, 10000]`.
   - `Trip.date` and `WeeklyTripRecord.date` match `^[0-9]{4}-[0-9]{2}-[0-9]{2}$` (`size() == 10`).
   - `WeeklyTripRecord` enforces non-empty bounded strings (`truckCode` 1..40, `driverName` 1..80, `distribution` 1..120), immutable `createdBy`/`createdAt`, and `updatedAt == request.time`.
   - `SavedDriverLicense` stores only compact metadata (`driverName` 1..100, `nationalId` <= 25, `vehiclePlate` <= 40, `trailerPlate` <= 40, `truckCode` <= 30, `company` in `['manasek', 'bustan']`, `notes` <= 160) and bounded ASCII photo hash fingerprints (`photoFingerprints` list `<= 8`, zero raw images in Firestore).
   - `ShiftVehicleState` binds `{vehicleId}` to `vehicleId`, validates `stage` in `['yard', 'loading', 'transit', 'unloading', 'maintenance']`, `shift` in `['morning', 'night']`, bounded text fields, non-negative numeric `stageStartedAtMs`, and `updatedAt == request.time`.
   - `FleetClient`, `DailyDistributionLedger`, `DistributionGroup`, `DistributionItem`, and `DistributionHistoryEntry` enforce workspace scoping (`workspaceId`, `ownerId`, bounded `authorizedUids`), strict field allowlists (including optional `DistributionGroup.cargoType` <= 100), valid date format `^[0-9]{4}-[0-9]{2}-[0-9]{2}$`, `DistributionStatus` enum (`loading_vessel`, `en_route`, `unloading`, `returning`), bounded strings/numbers, immutable `createdBy`/`createdAt`, and strictly append-only `distributionHistory` (no client deletion or mutation of historical entries).

## 2. The "Dirty Dozen" Adversarial Payloads
Every payload below MUST receive `PERMISSION_DENIED`:
1. **Unauthenticated Read/Write**: `request.auth == null` reading `/workspaces/ws1/trips`.
2. **Unverified Email Write**: `request.auth.token.email_verified == false` creating a vehicle.
3. **Ghost / Shadow Field Injection**: Creating a trip with extra field `isAdminApproved: true` (blocked by `keys().hasOnly(...)`).
4. **Cross-Tenant Ownership Spoof**: Creating a workspace with `ownerId: "victim-uid"` while signed in as `"attacker-uid"`.
5. **Cross-Tenant List Scraping**: Calling `list` on `/workspaces/ws1/trips` when `attacker-uid` is not in `resource.data.authorizedUids`.
6. **ID Poisoning**: Creating `/workspaces/ws1/vehicles/invalid$id..with..dots` or 500-char ID (blocked by `isValidId`).
7. **Unbounded Array Attack**: Setting `authorizedUids` to 11 UIDs (blocked by `authorizedUids.size() <= 10`).
8. **Client-Forged Timestamp**: Setting `createdAt` or `updatedAt` to a past timestamp instead of `request.time`.
9. **Immutable Field Tampering**: Updating a `Trip` and attempting to change `createdAt`, `createdBy`, `ownerId`, or `workspaceId`.
10. **Invalid Enum Injection**: Creating a `Vehicle` with `type: "helicopter"` or `status: "hijacked"`.
11. **Negative / Overflow Payload**: Creating a `Trip` with `tons: -50` or `tons: 999999` or `cargo` string > 100 chars.
12. **Orphan Subcollection Write**: Creating `/workspaces/nonexistent-ws/vehicles/v1` (blocked by `exists(/databases/$(database)/documents/workspaces/$(workspaceId))`).
