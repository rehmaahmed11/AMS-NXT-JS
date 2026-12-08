// Reset to a clean demo dataset between test runs.
import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
const tables = [
  "directSaleItem","directSale","grnAllocation","grnItem","grnCharge","grn",
  "bookingAllocation","bookingItem","booking","materialReturnItem","materialReturn",
  "accountTransaction","cashFlowEntry","supplierPayment","deliveryPersonPayment",
  "stockMovement","stockAdjustment","pendingBill","cementConversion","cementConversionLayer",
  "billCounter","cashDayDifference","cashDayAccountPosition","cashDayLock",
  "accountReconciliation","taskerEvent","taskerItem","taskerTask","taskerCleanupLog",
  "paymentPromiseEvent","paymentPromise","clientFollowupNote","clientFollowupEvent","followUpReminder",
  "auditLog","activityEvent","activitySession","session","directSaleDraft",
];
for (const t of tables) { try { await p[t].deleteMany(); } catch {} }
await p.$disconnect();
console.log("cleared operational tables");
