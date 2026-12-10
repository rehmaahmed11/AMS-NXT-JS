// Reset to a clean demo dataset between test runs.
import { createLocalClient } from "../lib/prisma-client.ts";
const p = createLocalClient();
const tables = [
  "directSaleItem","directSale","grnAllocation","grnItem","grnCharge","grn",
  "bookingAdvanceAllocation","bookingAllocation","bookingItem","booking","materialReturnItem","materialReturn",
  "supplierPaymentAllocation","driverPaymentAllocation","driverWaiveAllocation","driverWaiveOff","waiveOff",
  "accountTransfer","accountTransaction","cashFlowEntryAudit","cashFlowEntry","supplierPayment","deliveryPersonPayment","deliveryRent",
  "stockMovement","stockAdjustment","pendingBill","cementConversion","cementConversionLayer",
  "billCounter","cashDayDifference","cashDayAccountPosition","cashDayLock",
  "accountReconciliation","taskerEvent","taskerItem","taskerTask","taskerCleanupLog",
  "paymentPromiseEvent","paymentPromise","clientFollowupNote","clientFollowupEvent","followUpReminder",
  "auditLog","activityEvent","activitySession","session","directSaleDraft","requestReplay",
];
for (const t of tables) { try { await p[t].deleteMany(); } catch {} }
await p.$disconnect();
console.log("cleared operational tables");
