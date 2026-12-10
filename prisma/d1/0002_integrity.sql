-- Integrity, immutable FIFO evidence, idempotency and lifecycle safeguards.
PRAGMA foreign_keys = ON;

ALTER TABLE "Session" ADD COLUMN "expiresAt" DATETIME;
ALTER TABLE "Account" ADD COLUMN "role" TEXT NOT NULL DEFAULT 'OPERATING';
ALTER TABLE "Material" ADD COLUMN "isService" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Material" ADD COLUMN "sourceMaterialId" INTEGER;
ALTER TABLE "GrnCharge" ADD COLUMN "supplierBilled" BOOLEAN NOT NULL DEFAULT true;
UPDATE "GrnCharge" SET "supplierBilled" = false WHERE "kind" = 'EXPENSE' AND "paidNow" = true;
ALTER TABLE "DirectSale" ADD COLUMN "returnCreditPaisa" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "DirectSale" ADD COLUMN "advanceAppliedPaisa" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "DirectSaleItem" ADD COLUMN "discountPaisa" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "DirectSaleItem" ADD COLUMN "costKnown" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "DirectSaleItem" ADD COLUMN "description" TEXT NOT NULL DEFAULT '';
ALTER TABLE "DirectSaleItem" ADD COLUMN "serviceId" INTEGER;
ALTER TABLE "DirectSaleItem" ADD COLUMN "bookingItemId" INTEGER;
ALTER TABLE "MaterialReturn" ADD COLUMN "refundPaisa" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "MaterialReturn" ADD COLUMN "discountReversedPaisa" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "MaterialReturnItem" ADD COLUMN "discountReversedPaisa" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "MaterialReturnItem" ADD COLUMN "costKnown" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "MaterialReturnItem" ADD COLUMN "originalSaleItemId" INTEGER;
ALTER TABLE "MaterialReturnItem" ADD COLUMN "saleId" INTEGER;
ALTER TABLE "BookingItem" ADD COLUMN "discountPaisa" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "BookingItem" ADD COLUMN "description" TEXT NOT NULL DEFAULT '';
ALTER TABLE "BookingItem" ADD COLUMN "isService" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "BookingAllocation" ADD COLUMN "unit" TEXT NOT NULL DEFAULT '';
ALTER TABLE "BookingAllocation" ADD COLUMN "revenuePaisa" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "GrnAllocation" ADD COLUMN "costAdjustmentPaisa" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "GrnAllocation" ADD COLUMN "costKnown" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "GrnAllocation" ADD COLUMN "sourceType" TEXT NOT NULL DEFAULT '';
ALTER TABLE "GrnAllocation" ADD COLUMN "sourceId" INTEGER;
ALTER TABLE "StockMovement" ADD COLUMN "sourceItemId" INTEGER;
ALTER TABLE "StockMovement" ADD COLUMN "costKnown" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "SupplierPayment" ADD COLUMN "isAdvance" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CementConversion" ADD COLUMN "outputMaterialId" INTEGER;
ALTER TABLE "DeliveryRent" ADD COLUMN "isVoid" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "DeliveryRent" ADD COLUMN "voidedAt" DATETIME;
ALTER TABLE "DeliveryRent" ADD COLUMN "createdBy" TEXT NOT NULL DEFAULT '';
ALTER TABLE "DeliveryPersonPayment" ADD COLUMN "voidedAt" DATETIME;
ALTER TABLE "DeliveryPersonPayment" ADD COLUMN "createdBy" TEXT NOT NULL DEFAULT '';

CREATE TABLE "LoginAttempt" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "windowStart" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedUntil" DATETIME,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "LoginAttempt_key_key" ON "LoginAttempt"("key");

CREATE TABLE "RequestReplay" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "username" TEXT NOT NULL DEFAULT '',
    "scope" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "resultType" TEXT NOT NULL,
    "resultId" INTEGER NOT NULL,
    "response" TEXT NOT NULL DEFAULT '{}',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "RequestReplay_username_scope_payloadHash_key" ON "RequestReplay"("username", "scope", "payloadHash");
CREATE INDEX "RequestReplay_createdAt_idx" ON "RequestReplay"("createdAt");

-- A pending bill is a derived row: at most one live row may represent a source.
DELETE FROM "PendingBill" WHERE "id" NOT IN (
    SELECT MIN("id") FROM "PendingBill" GROUP BY "sourceModule", "sourceId"
);
CREATE UNIQUE INDEX "PendingBill_sourceModule_sourceId_key" ON "PendingBill"("sourceModule", "sourceId");
DROP INDEX "DirectSaleDraft_key_key";
CREATE UNIQUE INDEX "DirectSaleDraft_createdBy_key_key" ON "DirectSaleDraft"("createdBy", "key");

CREATE TABLE "BookingAdvanceAllocation" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "bookingId" INTEGER NOT NULL,
    "saleId" INTEGER NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "reversedPaisa" INTEGER NOT NULL DEFAULT 0,
    "date" DATETIME NOT NULL,
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BookingAdvanceAllocation_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "BookingAdvanceAllocation_saleId_key" ON "BookingAdvanceAllocation"("saleId");
CREATE INDEX "BookingAdvanceAllocation_bookingId_idx" ON "BookingAdvanceAllocation"("bookingId");

CREATE TABLE "AccountTransfer" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "fromAccountId" INTEGER NOT NULL,
    "toAccountId" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "reference" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "outTxId" INTEGER,
    "inTxId" INTEGER,
    "isVoid" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "AccountTransfer_date_idx" ON "AccountTransfer"("date");

CREATE TABLE "StockIssueAllocation" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "layerId" INTEGER NOT NULL,
    "materialId" INTEGER NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" INTEGER NOT NULL,
    "sourceItemId" INTEGER,
    "qtyMicro" INTEGER NOT NULL,
    "issueQtyMicro" INTEGER NOT NULL,
    "issueUnit" TEXT NOT NULL,
    "costPaisa" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "StockIssueAllocation_sourceType_sourceId_idx" ON "StockIssueAllocation"("sourceType", "sourceId");
CREATE INDEX "StockIssueAllocation_layerId_idx" ON "StockIssueAllocation"("layerId");

CREATE TABLE "StockRestoreAllocation" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "issueAllocationId" INTEGER NOT NULL,
    "layerId" INTEGER NOT NULL,
    "materialId" INTEGER NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" INTEGER NOT NULL,
    "sourceItemId" INTEGER,
    "qtyMicro" INTEGER NOT NULL,
    "issueQtyMicro" INTEGER NOT NULL,
    "issueUnit" TEXT NOT NULL,
    "costPaisa" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "StockRestoreAllocation_issueAllocationId_idx" ON "StockRestoreAllocation"("issueAllocationId");
CREATE INDEX "StockRestoreAllocation_sourceType_sourceId_idx" ON "StockRestoreAllocation"("sourceType", "sourceId");

CREATE TABLE "SupplierPaymentAllocation" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "paymentId" INTEGER NOT NULL,
    "grnId" INTEGER NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SupplierPaymentAllocation_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "SupplierPayment"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "SupplierPaymentAllocation_paymentId_idx" ON "SupplierPaymentAllocation"("paymentId");
CREATE INDEX "SupplierPaymentAllocation_grnId_idx" ON "SupplierPaymentAllocation"("grnId");


CREATE TABLE "DriverPaymentAllocation" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "paymentId" INTEGER NOT NULL,
    "rentId" INTEGER,
    "amountPaisa" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "DriverPaymentAllocation_paymentId_idx" ON "DriverPaymentAllocation"("paymentId");
CREATE INDEX "DriverPaymentAllocation_rentId_idx" ON "DriverPaymentAllocation"("rentId");

CREATE TABLE "DriverWaiveOff" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "deliveryPersonId" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "isVoid" BOOLEAN NOT NULL DEFAULT false,
    "voidedAt" DATETIME,
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "DriverWaiveOff_deliveryPersonId_idx" ON "DriverWaiveOff"("deliveryPersonId");

CREATE TABLE "DriverWaiveAllocation" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "waiveOffId" INTEGER NOT NULL,
    "rentId" INTEGER,
    "amountPaisa" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "DriverWaiveAllocation_waiveOffId_idx" ON "DriverWaiveAllocation"("waiveOffId");
CREATE INDEX "DriverWaiveAllocation_rentId_idx" ON "DriverWaiveAllocation"("rentId");
