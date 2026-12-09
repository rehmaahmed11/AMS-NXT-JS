-- Initial AMS schema for Cloudflare D1.
-- Generated from the repository SQLite schema (97 Prisma models).
PRAGMA foreign_keys = ON;

-- table: Account
CREATE TABLE "Account" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'CASH',
    "number" TEXT NOT NULL DEFAULT '',
    "categoryId" INTEGER,
    "openingBalancePaisa" INTEGER NOT NULL DEFAULT 0,
    "openingBalanceDate" DATETIME,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: AccountCategory
CREATE TABLE "AccountCategory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: AccountReconciliation
CREATE TABLE "AccountReconciliation" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "accountId" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "bookPaisa" INTEGER NOT NULL,
    "actualPaisa" INTEGER NOT NULL,
    "differencePaisa" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: AccountTransaction
CREATE TABLE "AccountTransaction" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "accountId" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "direction" TEXT NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'CASH',
    "partyType" TEXT NOT NULL DEFAULT '',
    "partyId" INTEGER,
    "sourceType" TEXT NOT NULL DEFAULT '',
    "sourceId" INTEGER,
    "reference" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "isVoid" BOOLEAN NOT NULL DEFAULT false,
    "voidedAt" DATETIME,
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccountTransaction_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- table: AccountingAuditLog
CREATE TABLE "AccountingAuditLog" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "action" TEXT NOT NULL,
    "module" TEXT NOT NULL DEFAULT '',
    "entityType" TEXT NOT NULL DEFAULT '',
    "entityId" INTEGER,
    "userId" INTEGER,
    "username" TEXT NOT NULL DEFAULT '',
    "detail" TEXT NOT NULL DEFAULT '{}'
);

-- table: ActivityEvent
CREATE TABLE "ActivityEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "occurredAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "username" TEXT NOT NULL DEFAULT '',
    "module" TEXT NOT NULL DEFAULT '',
    "action" TEXT NOT NULL DEFAULT '',
    "category" TEXT NOT NULL DEFAULT '',
    "entityType" TEXT NOT NULL DEFAULT '',
    "entityId" INTEGER,
    "result" TEXT NOT NULL DEFAULT 'OK',
    "ip" TEXT NOT NULL DEFAULT '',
    "requestId" TEXT NOT NULL DEFAULT '',
    "detail" TEXT NOT NULL DEFAULT '{}'
);

-- table: ActivitySession
CREATE TABLE "ActivitySession" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "activitySid" TEXT NOT NULL,
    "username" TEXT NOT NULL DEFAULT '',
    "userId" INTEGER,
    "ip" TEXT NOT NULL DEFAULT '',
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastHeartbeatAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" DATETIME
);

-- table: AuditLog
CREATE TABLE "AuditLog" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "timestamp" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "username" TEXT NOT NULL DEFAULT '',
    "module" TEXT NOT NULL DEFAULT '',
    "action" TEXT NOT NULL DEFAULT '',
    "entityType" TEXT NOT NULL DEFAULT '',
    "entityId" INTEGER,
    "detail" TEXT NOT NULL DEFAULT '{}',
    "ip" TEXT NOT NULL DEFAULT ''
);

-- table: BillCounter
CREATE TABLE "BillCounter" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "namespace" TEXT NOT NULL,
    "lastNo" INTEGER NOT NULL DEFAULT 0
);

-- table: Booking
CREATE TABLE "Booking" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "bookingNo" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "clientId" INTEGER NOT NULL,
    "subtotalPaisa" INTEGER NOT NULL DEFAULT 0,
    "discountPaisa" INTEGER NOT NULL DEFAULT 0,
    "totalPaisa" INTEGER NOT NULL DEFAULT 0,
    "advancePaisa" INTEGER NOT NULL DEFAULT 0,
    "deliveredPaisa" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: BookingAllocation
CREATE TABLE "BookingAllocation" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "bookingId" INTEGER NOT NULL,
    "bookingItemId" INTEGER NOT NULL,
    "saleId" INTEGER,
    "materialId" INTEGER NOT NULL,
    "qtyMicro" INTEGER NOT NULL,
    "costPaisa" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BookingAllocation_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- table: BookingAllocationRepairArchive
CREATE TABLE "BookingAllocationRepairArchive" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "originalAllocationId" INTEGER NOT NULL,
    "repairRunId" TEXT NOT NULL DEFAULT '',
    "payload" TEXT NOT NULL DEFAULT '{}',
    "archivedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: BookingItem
CREATE TABLE "BookingItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "bookingId" INTEGER NOT NULL,
    "materialId" INTEGER NOT NULL,
    "qtyMicro" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    "ratePaisa" INTEGER NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "allocatedMicro" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "BookingItem_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- table: CashDayAccountPosition
CREATE TABLE "CashDayAccountPosition" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "positionDate" DATETIME NOT NULL,
    "accountId" INTEGER NOT NULL,
    "openingPaisa" INTEGER NOT NULL DEFAULT 0,
    "inPaisa" INTEGER NOT NULL DEFAULT 0,
    "outPaisa" INTEGER NOT NULL DEFAULT 0,
    "expectedPaisa" INTEGER NOT NULL DEFAULT 0,
    "countedPaisa" INTEGER,
    "differencePaisa" INTEGER NOT NULL DEFAULT 0,
    "isLocked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: CashDayDifference
CREATE TABLE "CashDayDifference" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "positionDate" DATETIME NOT NULL,
    "accountId" INTEGER NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'SHORT',
    "amountPaisa" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "postedInTxId" INTEGER,
    "postedOutTxId" INTEGER,
    "resolutionInTxId" INTEGER,
    "resolutionOutTxId" INTEGER,
    "notes" TEXT NOT NULL DEFAULT '',
    "recordedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: CashDayLock
CREATE TABLE "CashDayLock" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "lockDate" DATETIME NOT NULL,
    "lockedBy" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: CashDayShiftClose
CREATE TABLE "CashDayShiftClose" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "closeDate" DATETIME NOT NULL,
    "closedBy" TEXT NOT NULL DEFAULT '',
    "totalInPaisa" INTEGER NOT NULL DEFAULT 0,
    "totalOutPaisa" INTEGER NOT NULL DEFAULT 0,
    "netPaisa" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT NOT NULL DEFAULT '',
    "closedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: CashDayShiftClosePosition
CREATE TABLE "CashDayShiftClosePosition" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "closeId" INTEGER NOT NULL,
    "accountId" INTEGER NOT NULL,
    "expectedPaisa" INTEGER NOT NULL DEFAULT 0,
    "countedPaisa" INTEGER NOT NULL DEFAULT 0,
    "differencePaisa" INTEGER NOT NULL DEFAULT 0
);

-- table: CashFlowCategory
CREATE TABLE "CashFlowCategory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "direction" TEXT NOT NULL DEFAULT 'OUT',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: CashFlowDifferenceAdjustment
CREATE TABLE "CashFlowDifferenceAdjustment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "adjustmentDate" DATETIME NOT NULL,
    "amountPaisa" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- table: CashFlowEntry
CREATE TABLE "CashFlowEntry" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "date" DATETIME NOT NULL,
    "categoryId" INTEGER,
    "subcategoryId" INTEGER,
    "partyId" INTEGER,
    "amountPaisa" INTEGER NOT NULL,
    "accountId" INTEGER,
    "method" TEXT NOT NULL DEFAULT 'CASH',
    "description" TEXT NOT NULL DEFAULT '',
    "txId" INTEGER,
    "isVoid" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: CashFlowEntryAudit
CREATE TABLE "CashFlowEntryAudit" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "entryId" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "before" TEXT NOT NULL DEFAULT '{}',
    "after" TEXT NOT NULL DEFAULT '{}',
    "username" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: CashFlowParty
CREATE TABLE "CashFlowParty" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "partyRole" TEXT NOT NULL DEFAULT 'PAYEE',
    "partyType" TEXT NOT NULL DEFAULT 'VENDOR',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isPayeeActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: CashFlowReconciliationAudit
CREATE TABLE "CashFlowReconciliationAudit" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "auditDate" DATETIME NOT NULL,
    "action" TEXT NOT NULL,
    "detail" TEXT NOT NULL DEFAULT '{}',
    "username" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: CashFlowSubcategory
CREATE TABLE "CashFlowSubcategory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "categoryId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: CementConversion
CREATE TABLE "CementConversion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "date" DATETIME NOT NULL,
    "bookingId" INTEGER,
    "materialId" INTEGER NOT NULL,
    "bagsInMicro" INTEGER NOT NULL,
    "kgOutMicro" INTEGER NOT NULL,
    "costInPaisa" INTEGER NOT NULL DEFAULT 0,
    "costOutPaisa" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: CementConversionLayer
CREATE TABLE "CementConversionLayer" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "conversionId" INTEGER NOT NULL,
    "materialId" INTEGER NOT NULL,
    "qtyRemainingMicro" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    "unitCostPaisa" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: Client
CREATE TABLE "Client" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "phone2" TEXT NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "categoryId" INTEGER,
    "openingBalancePaisa" INTEGER NOT NULL DEFAULT 0,
    "openingBalanceDate" DATETIME,
    "notes" TEXT NOT NULL DEFAULT '',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isOpenKhata" BOOLEAN NOT NULL DEFAULT false,
    "transferredToId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT NOT NULL DEFAULT ''
);

-- table: ClientCategory
CREATE TABLE "ClientCategory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: ClientFollowupEvent
CREATE TABLE "ClientFollowupEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "noteId" INTEGER,
    "tabId" INTEGER,
    "action" TEXT NOT NULL,
    "detail" TEXT NOT NULL DEFAULT '{}',
    "username" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: ClientFollowupNote
CREATE TABLE "ClientFollowupNote" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "tabId" INTEGER,
    "clientId" INTEGER,
    "clientName" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL,
    "outcome" TEXT NOT NULL DEFAULT '',
    "addedBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: ClientFollowupTab
CREATE TABLE "ClientFollowupTab" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isPrivate" BOOLEAN NOT NULL DEFAULT false,
    "allowlist" TEXT NOT NULL DEFAULT '[]',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: DailyDbBackupHistory
CREATE TABLE "DailyDbBackupHistory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "fileName" TEXT NOT NULL DEFAULT '',
    "sizeBytes" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'OK',
    "triggerType" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "message" TEXT NOT NULL DEFAULT ''
);

-- table: DailyDbBackupSettings
CREATE TABLE "DailyDbBackupSettings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "runHour" INTEGER NOT NULL DEFAULT 23,
    "retentionDays" INTEGER NOT NULL DEFAULT 14,
    "targetDir" TEXT NOT NULL DEFAULT './backups'
);

-- table: Delivery
CREATE TABLE "Delivery" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "deliveryNo" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "clientId" INTEGER,
    "saleId" INTEGER,
    "deliveryPersonId" INTEGER,
    "vehicleNo" TEXT NOT NULL DEFAULT '',
    "freightPaisa" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: DeliveryItem
CREATE TABLE "DeliveryItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "deliveryId" INTEGER NOT NULL,
    "materialId" INTEGER NOT NULL,
    "qtyMicro" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    CONSTRAINT "DeliveryItem_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "Delivery" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- table: DeliveryPerson
CREATE TABLE "DeliveryPerson" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "vehicleNo" TEXT NOT NULL DEFAULT '',
    "openingBalancePaisa" INTEGER NOT NULL DEFAULT 0,
    "openingBalanceDate" DATETIME,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: DeliveryPersonPayment
CREATE TABLE "DeliveryPersonPayment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "deliveryPersonId" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'CASH',
    "accountId" INTEGER,
    "notes" TEXT NOT NULL DEFAULT '',
    "txId" INTEGER,
    "isVoid" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: DeliveryRent
CREATE TABLE "DeliveryRent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "date" DATETIME NOT NULL,
    "deliveryPersonId" INTEGER NOT NULL,
    "clientId" INTEGER,
    "hirePaisa" INTEGER NOT NULL DEFAULT 0,
    "rentPaisa" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: DirectSale
CREATE TABLE "DirectSale" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "billNo" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'CASH',
    "clientId" INTEGER,
    "clientName" TEXT NOT NULL DEFAULT '',
    "clientPhone" TEXT NOT NULL DEFAULT '',
    "subtotalPaisa" INTEGER NOT NULL DEFAULT 0,
    "discountPaisa" INTEGER NOT NULL DEFAULT 0,
    "freightPaisa" INTEGER NOT NULL DEFAULT 0,
    "totalPaisa" INTEGER NOT NULL DEFAULT 0,
    "paidNowPaisa" INTEGER NOT NULL DEFAULT 0,
    "duePaisa" INTEGER NOT NULL DEFAULT 0,
    "costPaisa" INTEGER NOT NULL DEFAULT 0,
    "deliveryPersonId" INTEGER,
    "bookingId" INTEGER,
    "vehicleNo" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "isVoid" BOOLEAN NOT NULL DEFAULT false,
    "voidedAt" DATETIME,
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: DirectSaleDraft
CREATE TABLE "DirectSaleDraft" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "key" TEXT NOT NULL,
    "payload" TEXT NOT NULL DEFAULT '{}',
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- table: DirectSaleItem
CREATE TABLE "DirectSaleItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "saleId" INTEGER NOT NULL,
    "materialId" INTEGER NOT NULL,
    "qtyMicro" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    "ratePaisa" INTEGER NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "costPaisa" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "DirectSaleItem_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "DirectSale" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- table: FbmCashDrawerCategory
CREATE TABLE "FbmCashDrawerCategory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: FbmCashDrawerEntry
CREATE TABLE "FbmCashDrawerEntry" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "date" DATETIME NOT NULL,
    "categoryId" INTEGER,
    "entryType" TEXT NOT NULL DEFAULT 'OUT',
    "method" TEXT NOT NULL DEFAULT 'CASH',
    "amountPaisa" INTEGER NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "description" TEXT NOT NULL DEFAULT '',
    "isVoid" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: FbmClient
CREATE TABLE "FbmClient" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: FbmRental
CREATE TABLE "FbmRental" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "date" DATETIME NOT NULL,
    "clientId" INTEGER,
    "totalPaisa" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: FbmRentalItem
CREATE TABLE "FbmRentalItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "ratePaisa" INTEGER NOT NULL DEFAULT 0,
    "unit" TEXT NOT NULL DEFAULT 'DAY',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: FollowUpContact
CREATE TABLE "FollowUpContact" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "clientId" INTEGER,
    "clientName" TEXT NOT NULL DEFAULT '',
    "contactAt" DATETIME NOT NULL,
    "channel" TEXT NOT NULL DEFAULT 'PHONE',
    "summary" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: FollowUpReminder
CREATE TABLE "FollowUpReminder" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "clientId" INTEGER,
    "clientName" TEXT NOT NULL DEFAULT '',
    "dueAt" DATETIME NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: FutureAccountAuditLog
CREATE TABLE "FutureAccountAuditLog" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "action" TEXT NOT NULL DEFAULT '',
    "detail" TEXT NOT NULL DEFAULT '{}'
);

-- table: Grn
CREATE TABLE "Grn" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "grnNo" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "supplierId" INTEGER NOT NULL,
    "invoiceNo" TEXT NOT NULL DEFAULT '',
    "vehicleNo" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "subtotalPaisa" INTEGER NOT NULL DEFAULT 0,
    "landedPaisa" INTEGER NOT NULL DEFAULT 0,
    "expensePaisa" INTEGER NOT NULL DEFAULT 0,
    "totalPaisa" INTEGER NOT NULL DEFAULT 0,
    "isVoid" BOOLEAN NOT NULL DEFAULT false,
    "voidedAt" DATETIME,
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: GrnAllocation
CREATE TABLE "GrnAllocation" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "grnId" INTEGER NOT NULL,
    "grnItemId" INTEGER NOT NULL,
    "materialId" INTEGER NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'KG',
    "qtyInMicro" INTEGER NOT NULL,
    "qtyRemainingMicro" INTEGER NOT NULL,
    "unitCostPaisa" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: GrnCharge
CREATE TABLE "GrnCharge" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "grnId" INTEGER NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'LANDED',
    "label" TEXT NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "accountId" INTEGER,
    "paidNow" BOOLEAN NOT NULL DEFAULT false,
    "txId" INTEGER,
    CONSTRAINT "GrnCharge_grnId_fkey" FOREIGN KEY ("grnId") REFERENCES "Grn" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- table: GrnItem
CREATE TABLE "GrnItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "grnId" INTEGER NOT NULL,
    "materialId" INTEGER NOT NULL,
    "qtyMicro" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    "ratePaisa" INTEGER NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "landedUnitPaisa" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "GrnItem_grnId_fkey" FOREIGN KEY ("grnId") REFERENCES "Grn" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- table: ImportHistoryEntry
CREATE TABLE "ImportHistoryEntry" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "jobId" INTEGER,
    "rowNo" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'OK',
    "message" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: ImportJob
CREATE TABLE "ImportJob" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "uploadId" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "processed" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "message" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: ImportUpload
CREATE TABLE "ImportUpload" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "fileName" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'GENERIC',
    "rows" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'UPLOADED',
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: Invoice
CREATE TABLE "Invoice" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "number" TEXT NOT NULL,
    "saleId" INTEGER,
    "clientId" INTEGER,
    "date" DATETIME NOT NULL,
    "amountPaisa" INTEGER NOT NULL DEFAULT 0,
    "language" TEXT NOT NULL DEFAULT 'EN',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: LoanMovement
CREATE TABLE "LoanMovement" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "partyId" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "direction" TEXT NOT NULL,
    "accountId" INTEGER,
    "notes" TEXT NOT NULL DEFAULT '',
    "txId" INTEGER,
    "isVoid" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: LoanParty
CREATE TABLE "LoanParty" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "openingBalancePaisa" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: Material
CREATE TABLE "Material" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "categoryId" INTEGER,
    "unit" TEXT NOT NULL DEFAULT 'KG',
    "defaultRatePaisa" INTEGER NOT NULL DEFAULT 0,
    "isBagConvertible" BOOLEAN NOT NULL DEFAULT false,
    "kgPerBag" INTEGER NOT NULL DEFAULT 50,
    "minStockMicro" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: MaterialCategory
CREATE TABLE "MaterialCategory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: MaterialReturn
CREATE TABLE "MaterialReturn" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "returnNo" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "clientId" INTEGER,
    "saleId" INTEGER,
    "totalPaisa" INTEGER NOT NULL DEFAULT 0,
    "costPaisa" INTEGER NOT NULL DEFAULT 0,
    "reason" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "isVoid" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: MaterialReturnItem
CREATE TABLE "MaterialReturnItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "returnId" INTEGER NOT NULL,
    "materialId" INTEGER NOT NULL,
    "qtyMicro" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    "ratePaisa" INTEGER NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "costPaisa" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "MaterialReturnItem_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "MaterialReturn" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- table: MigrationMapping
CREATE TABLE "MigrationMapping" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "runId" INTEGER NOT NULL,
    "sourceField" TEXT NOT NULL,
    "targetField" TEXT NOT NULL,
    "transform" TEXT NOT NULL DEFAULT ''
);

-- table: MigrationRow
CREATE TABLE "MigrationRow" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "runId" INTEGER NOT NULL,
    "rowNo" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OK',
    "payload" TEXT NOT NULL DEFAULT '{}',
    "error" TEXT NOT NULL DEFAULT ''
);

-- table: MigrationRun
CREATE TABLE "MigrationRun" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "runKey" TEXT NOT NULL,
    "templateType" TEXT NOT NULL DEFAULT '',
    "sourceHash" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "rowsOk" INTEGER NOT NULL DEFAULT 0,
    "rowsFailed" INTEGER NOT NULL DEFAULT 0,
    "message" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: PaymentPromise
CREATE TABLE "PaymentPromise" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "clientId" INTEGER NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "dueAt" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" DATETIME
);

-- table: PaymentPromiseEvent
CREATE TABLE "PaymentPromiseEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "promiseId" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "detail" TEXT NOT NULL DEFAULT '{}',
    "username" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PaymentPromiseEvent_promiseId_fkey" FOREIGN KEY ("promiseId") REFERENCES "PaymentPromise" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- table: PendingBill
CREATE TABLE "PendingBill" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "entrySeq" INTEGER NOT NULL,
    "billKind" TEXT NOT NULL DEFAULT 'SALE',
    "sourceModule" TEXT NOT NULL,
    "sourceTable" TEXT NOT NULL,
    "sourceId" INTEGER NOT NULL,
    "sourceBillNo" TEXT NOT NULL DEFAULT '',
    "transactionType" TEXT NOT NULL DEFAULT '',
    "amountPaisa" INTEGER NOT NULL DEFAULT 0,
    "payload" TEXT NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: ReconBasket
CREATE TABLE "ReconBasket" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "label" TEXT NOT NULL DEFAULT '',
    "payload" TEXT NOT NULL DEFAULT '{}',
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: RootBackupEmailHistory
CREATE TABLE "RootBackupEmailHistory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "toAddress" TEXT NOT NULL DEFAULT '',
    "subject" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'SENT',
    "triggerType" TEXT NOT NULL DEFAULT 'MANUAL',
    "message" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: RootBackupSettings
CREATE TABLE "RootBackupSettings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "targetDir" TEXT NOT NULL DEFAULT './backups/root',
    "keepDays" INTEGER NOT NULL DEFAULT 30,
    "updatedAt" DATETIME NOT NULL
);

-- table: RootRecoveryCode
CREATE TABLE "RootRecoveryCode" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "username" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "usedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: SaleDeliveryPerson
CREATE TABLE "SaleDeliveryPerson" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "saleId" INTEGER NOT NULL,
    "deliveryPersonId" INTEGER NOT NULL,
    "freightPaisa" INTEGER NOT NULL DEFAULT 0
);

-- table: SchemaVersion
CREATE TABLE "SchemaVersion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "version" TEXT NOT NULL,
    "appliedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: Service
CREATE TABLE "Service" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "ratePaisa" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: Session
CREATE TABLE "Session" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sid" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "ip" TEXT,
    "userAgent" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" DATETIME,
    CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- table: Settings
CREATE TABLE "Settings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "companyName" TEXT NOT NULL DEFAULT 'Fazal Building Materials',
    "tagline" TEXT NOT NULL DEFAULT 'Building Materials Trading',
    "address" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "phone2" TEXT NOT NULL DEFAULT '',
    "ntn" TEXT NOT NULL DEFAULT '',
    "currency" TEXT NOT NULL DEFAULT 'PKR',
    "billTermsText" TEXT NOT NULL DEFAULT 'Goods once sold will not be taken back. Claims within 24 hours.',
    "showUrduBill" BOOLEAN NOT NULL DEFAULT true,
    "qrPublicBase" TEXT NOT NULL DEFAULT '',
    "requireCsrf" BOOLEAN NOT NULL DEFAULT true,
    "sessionHours" INTEGER NOT NULL DEFAULT 12,
    "allowNegativeStock" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" DATETIME NOT NULL
);

-- table: SidebarCategory
CREATE TABLE "SidebarCategory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0
);

-- table: SidebarItem
CREATE TABLE "SidebarItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "key" TEXT NOT NULL,
    "categoryKey" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "href" TEXT NOT NULL,
    "icon" TEXT NOT NULL DEFAULT 'dot',
    "perm" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true
);

-- table: StaffEmail
CREATE TABLE "StaffEmail" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "email" TEXT NOT NULL,
    "label" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: StockAdjustment
CREATE TABLE "StockAdjustment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "date" DATETIME NOT NULL,
    "materialId" INTEGER NOT NULL,
    "qtyMicro" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT NOT NULL DEFAULT '',
    "isVoid" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: StockMovement
CREATE TABLE "StockMovement" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "date" DATETIME NOT NULL,
    "materialId" INTEGER NOT NULL,
    "qtyMicro" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL DEFAULT '',
    "sourceId" INTEGER,
    "ratePaisa" INTEGER NOT NULL DEFAULT 0,
    "costPaisa" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: Supplier
CREATE TABLE "Supplier" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "openingBalancePaisa" INTEGER NOT NULL DEFAULT 0,
    "openingBalanceDate" DATETIME,
    "notes" TEXT NOT NULL DEFAULT '',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "transferredToId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT NOT NULL DEFAULT ''
);

-- table: SupplierPayment
CREATE TABLE "SupplierPayment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "supplierId" INTEGER NOT NULL,
    "grnId" INTEGER,
    "date" DATETIME NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'CASH',
    "accountId" INTEGER,
    "reference" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "txId" INTEGER,
    "isVoid" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: SystemLock
CREATE TABLE "SystemLock" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "owner" TEXT,
    "status" TEXT NOT NULL DEFAULT 'FREE',
    "acquiredAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: TaskerCleanupLog
CREATE TABLE "TaskerCleanupLog" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "taskId" INTEGER NOT NULL,
    "taskNo" TEXT NOT NULL DEFAULT '',
    "deletedBy" TEXT NOT NULL DEFAULT '',
    "deletedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: TaskerDeadlineReset
CREATE TABLE "TaskerDeadlineReset" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "taskId" INTEGER NOT NULL,
    "oldDeadline" DATETIME,
    "newDeadline" DATETIME,
    "reason" TEXT NOT NULL DEFAULT '',
    "username" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: TaskerEvent
CREATE TABLE "TaskerEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "taskId" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "fromStatus" TEXT NOT NULL DEFAULT '',
    "toStatus" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "username" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TaskerEvent_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "TaskerTask" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- table: TaskerItem
CREATE TABLE "TaskerItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "taskId" INTEGER NOT NULL,
    "materialId" INTEGER NOT NULL,
    "qtyMicro" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    CONSTRAINT "TaskerItem_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "TaskerTask" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- table: TaskerSetting
CREATE TABLE "TaskerSetting" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "autoCleanup" BOOLEAN NOT NULL DEFAULT false,
    "cleanupDays" INTEGER NOT NULL DEFAULT 30,
    "defaultNoteHours" INTEGER NOT NULL DEFAULT 24,
    "defaultDeliveryHours" INTEGER NOT NULL DEFAULT 48
);

-- table: TaskerTask
CREATE TABLE "TaskerTask" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "taskNo" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "clientId" INTEGER,
    "supplierId" INTEGER,
    "assignee" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "dueAt" DATETIME,
    "noteDeadlineAt" DATETIME,
    "deliveryDeadlineAt" DATETIME,
    "vehicleNo" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "cancelledAt" DATETIME
);

-- table: TenantWipeBackupHistory
CREATE TABLE "TenantWipeBackupHistory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "fileName" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'OK',
    "wipedBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: TermsAndConditions
CREATE TABLE "TermsAndConditions" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- table: User
CREATE TABLE "User" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'USER',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isReadOnly" BOOLEAN NOT NULL DEFAULT false,
    "perms" TEXT NOT NULL DEFAULT '{}',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLoginAt" DATETIME
);

-- table: WaiveOff
CREATE TABLE "WaiveOff" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "clientId" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "txId" INTEGER,
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- index: AccountCategory_name_key
CREATE UNIQUE INDEX "AccountCategory_name_key" ON "AccountCategory"("name");

-- index: AccountReconciliation_accountId_date_idx
CREATE INDEX "AccountReconciliation_accountId_date_idx" ON "AccountReconciliation"("accountId", "date");

-- index: AccountTransaction_accountId_date_idx
CREATE INDEX "AccountTransaction_accountId_date_idx" ON "AccountTransaction"("accountId", "date");

-- index: AccountTransaction_partyType_partyId_idx
CREATE INDEX "AccountTransaction_partyType_partyId_idx" ON "AccountTransaction"("partyType", "partyId");

-- index: AccountTransaction_sourceType_sourceId_idx
CREATE INDEX "AccountTransaction_sourceType_sourceId_idx" ON "AccountTransaction"("sourceType", "sourceId");

-- index: AccountingAuditLog_createdAt_idx
CREATE INDEX "AccountingAuditLog_createdAt_idx" ON "AccountingAuditLog"("createdAt");

-- index: ActivityEvent_occurredAt_idx
CREATE INDEX "ActivityEvent_occurredAt_idx" ON "ActivityEvent"("occurredAt");

-- index: ActivityEvent_username_idx
CREATE INDEX "ActivityEvent_username_idx" ON "ActivityEvent"("username");

-- index: ActivitySession_activitySid_key
CREATE UNIQUE INDEX "ActivitySession_activitySid_key" ON "ActivitySession"("activitySid");

-- index: AuditLog_module_idx
CREATE INDEX "AuditLog_module_idx" ON "AuditLog"("module");

-- index: AuditLog_timestamp_idx
CREATE INDEX "AuditLog_timestamp_idx" ON "AuditLog"("timestamp");

-- index: BillCounter_namespace_key
CREATE UNIQUE INDEX "BillCounter_namespace_key" ON "BillCounter"("namespace");

-- index: BookingAllocation_bookingId_idx
CREATE INDEX "BookingAllocation_bookingId_idx" ON "BookingAllocation"("bookingId");

-- index: BookingAllocation_bookingItemId_idx
CREATE INDEX "BookingAllocation_bookingItemId_idx" ON "BookingAllocation"("bookingItemId");

-- index: BookingItem_bookingId_idx
CREATE INDEX "BookingItem_bookingId_idx" ON "BookingItem"("bookingId");

-- index: Booking_bookingNo_key
CREATE UNIQUE INDEX "Booking_bookingNo_key" ON "Booking"("bookingNo");

-- index: Booking_clientId_idx
CREATE INDEX "Booking_clientId_idx" ON "Booking"("clientId");

-- index: Booking_date_idx
CREATE INDEX "Booking_date_idx" ON "Booking"("date");

-- index: CashDayAccountPosition_positionDate_accountId_key
CREATE UNIQUE INDEX "CashDayAccountPosition_positionDate_accountId_key" ON "CashDayAccountPosition"("positionDate", "accountId");

-- index: CashDayLock_lockDate_key
CREATE UNIQUE INDEX "CashDayLock_lockDate_key" ON "CashDayLock"("lockDate");

-- index: CashDayShiftClose_closeDate_key
CREATE UNIQUE INDEX "CashDayShiftClose_closeDate_key" ON "CashDayShiftClose"("closeDate");

-- index: CashFlowDifferenceAdjustment_adjustmentDate_key
CREATE UNIQUE INDEX "CashFlowDifferenceAdjustment_adjustmentDate_key" ON "CashFlowDifferenceAdjustment"("adjustmentDate");

-- index: CashFlowEntry_categoryId_idx
CREATE INDEX "CashFlowEntry_categoryId_idx" ON "CashFlowEntry"("categoryId");

-- index: CashFlowEntry_date_idx
CREATE INDEX "CashFlowEntry_date_idx" ON "CashFlowEntry"("date");

-- index: ClientCategory_name_key
CREATE UNIQUE INDEX "ClientCategory_name_key" ON "ClientCategory"("name");

-- index: ClientFollowupNote_clientId_idx
CREATE INDEX "ClientFollowupNote_clientId_idx" ON "ClientFollowupNote"("clientId");

-- index: ClientFollowupNote_tabId_idx
CREATE INDEX "ClientFollowupNote_tabId_idx" ON "ClientFollowupNote"("tabId");

-- index: ClientFollowupTab_nameKey_key
CREATE UNIQUE INDEX "ClientFollowupTab_nameKey_key" ON "ClientFollowupTab"("nameKey");

-- index: ClientFollowupTab_slug_key
CREATE UNIQUE INDEX "ClientFollowupTab_slug_key" ON "ClientFollowupTab"("slug");

-- index: Client_name_idx
CREATE INDEX "Client_name_idx" ON "Client"("name");

-- index: Client_phone_idx
CREATE INDEX "Client_phone_idx" ON "Client"("phone");

-- index: Delivery_date_idx
CREATE INDEX "Delivery_date_idx" ON "Delivery"("date");

-- index: Delivery_deliveryNo_key
CREATE UNIQUE INDEX "Delivery_deliveryNo_key" ON "Delivery"("deliveryNo");

-- index: DirectSaleDraft_key_key
CREATE UNIQUE INDEX "DirectSaleDraft_key_key" ON "DirectSaleDraft"("key");

-- index: DirectSaleItem_saleId_idx
CREATE INDEX "DirectSaleItem_saleId_idx" ON "DirectSaleItem"("saleId");

-- index: DirectSale_billNo_key
CREATE UNIQUE INDEX "DirectSale_billNo_key" ON "DirectSale"("billNo");

-- index: DirectSale_clientId_idx
CREATE INDEX "DirectSale_clientId_idx" ON "DirectSale"("clientId");

-- index: DirectSale_date_idx
CREATE INDEX "DirectSale_date_idx" ON "DirectSale"("date");

-- index: FbmCashDrawerEntry_date_idx
CREATE INDEX "FbmCashDrawerEntry_date_idx" ON "FbmCashDrawerEntry"("date");

-- index: FollowUpReminder_dueAt_idx
CREATE INDEX "FollowUpReminder_dueAt_idx" ON "FollowUpReminder"("dueAt");

-- index: GrnAllocation_grnId_idx
CREATE INDEX "GrnAllocation_grnId_idx" ON "GrnAllocation"("grnId");

-- index: GrnAllocation_materialId_createdAt_idx
CREATE INDEX "GrnAllocation_materialId_createdAt_idx" ON "GrnAllocation"("materialId", "createdAt");

-- index: GrnCharge_grnId_idx
CREATE INDEX "GrnCharge_grnId_idx" ON "GrnCharge"("grnId");

-- index: GrnItem_grnId_idx
CREATE INDEX "GrnItem_grnId_idx" ON "GrnItem"("grnId");

-- index: GrnItem_materialId_idx
CREATE INDEX "GrnItem_materialId_idx" ON "GrnItem"("materialId");

-- index: Grn_date_idx
CREATE INDEX "Grn_date_idx" ON "Grn"("date");

-- index: Grn_grnNo_key
CREATE UNIQUE INDEX "Grn_grnNo_key" ON "Grn"("grnNo");

-- index: Grn_supplierId_idx
CREATE INDEX "Grn_supplierId_idx" ON "Grn"("supplierId");

-- index: Invoice_number_key
CREATE UNIQUE INDEX "Invoice_number_key" ON "Invoice"("number");

-- index: LoanMovement_partyId_idx
CREATE INDEX "LoanMovement_partyId_idx" ON "LoanMovement"("partyId");

-- index: MaterialCategory_name_key
CREATE UNIQUE INDEX "MaterialCategory_name_key" ON "MaterialCategory"("name");

-- index: MaterialReturn_date_idx
CREATE INDEX "MaterialReturn_date_idx" ON "MaterialReturn"("date");

-- index: MaterialReturn_returnNo_key
CREATE UNIQUE INDEX "MaterialReturn_returnNo_key" ON "MaterialReturn"("returnNo");

-- index: Material_name_idx
CREATE INDEX "Material_name_idx" ON "Material"("name");

-- index: MigrationRun_runKey_key
CREATE UNIQUE INDEX "MigrationRun_runKey_key" ON "MigrationRun"("runKey");

-- index: PaymentPromise_clientId_idx
CREATE INDEX "PaymentPromise_clientId_idx" ON "PaymentPromise"("clientId");

-- index: PaymentPromise_dueAt_idx
CREATE INDEX "PaymentPromise_dueAt_idx" ON "PaymentPromise"("dueAt");

-- index: PendingBill_status_idx
CREATE INDEX "PendingBill_status_idx" ON "PendingBill"("status");

-- index: SaleDeliveryPerson_saleId_idx
CREATE INDEX "SaleDeliveryPerson_saleId_idx" ON "SaleDeliveryPerson"("saleId");

-- index: Session_sid_key
CREATE UNIQUE INDEX "Session_sid_key" ON "Session"("sid");

-- index: SidebarCategory_key_key
CREATE UNIQUE INDEX "SidebarCategory_key_key" ON "SidebarCategory"("key");

-- index: SidebarItem_key_key
CREATE UNIQUE INDEX "SidebarItem_key_key" ON "SidebarItem"("key");

-- index: StaffEmail_email_key
CREATE UNIQUE INDEX "StaffEmail_email_key" ON "StaffEmail"("email");

-- index: StockAdjustment_materialId_idx
CREATE INDEX "StockAdjustment_materialId_idx" ON "StockAdjustment"("materialId");

-- index: StockMovement_kind_idx
CREATE INDEX "StockMovement_kind_idx" ON "StockMovement"("kind");

-- index: StockMovement_materialId_date_idx
CREATE INDEX "StockMovement_materialId_date_idx" ON "StockMovement"("materialId", "date");

-- index: SupplierPayment_date_idx
CREATE INDEX "SupplierPayment_date_idx" ON "SupplierPayment"("date");

-- index: SupplierPayment_supplierId_idx
CREATE INDEX "SupplierPayment_supplierId_idx" ON "SupplierPayment"("supplierId");

-- index: Supplier_name_idx
CREATE INDEX "Supplier_name_idx" ON "Supplier"("name");

-- index: SystemLock_name_key
CREATE UNIQUE INDEX "SystemLock_name_key" ON "SystemLock"("name");

-- index: TaskerEvent_taskId_idx
CREATE INDEX "TaskerEvent_taskId_idx" ON "TaskerEvent"("taskId");

-- index: TaskerItem_taskId_idx
CREATE INDEX "TaskerItem_taskId_idx" ON "TaskerItem"("taskId");

-- index: TaskerTask_dueAt_idx
CREATE INDEX "TaskerTask_dueAt_idx" ON "TaskerTask"("dueAt");

-- index: TaskerTask_status_idx
CREATE INDEX "TaskerTask_status_idx" ON "TaskerTask"("status");

-- index: TaskerTask_taskNo_key
CREATE UNIQUE INDEX "TaskerTask_taskNo_key" ON "TaskerTask"("taskNo");

-- index: User_username_key
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");
