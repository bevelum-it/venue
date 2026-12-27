export interface PaymentLike {
  category: string;
  amount: number;
  reversesId: string | null; // set when this entry cancels an earlier one recorded by mistake
}

export interface LedgerSummary {
  totalRentPayable: number;
  rentPaid: number; // after refunds
  rentRefunded: number;
  rentDue: number;
  securityDepositRequired: number;
  depositCollected: number;
  depositRefunded: number;
  depositHeld: number;
  paymentStatus: "UNPAID" | "PARTIAL" | "PAID";
}

export function computeBookingLedger(
  totalRentPayable: number,
  securityDepositRequired: number,
  payments: PaymentLike[],
  status?: string // nothing is due on a cancelled or rejected booking
): LedgerSummary {
  let rentPaid = 0;
  let rentRefunded = 0;
  let depositCollected = 0;
  let depositRefunded = 0;

  for (const p of payments) {
    const amount = p.reversesId ? -p.amount : p.amount;
    if (
      p.category === "RENT_ADVANCE" ||
      p.category === "RENT_PARTIAL" ||
      p.category === "RENT_FINAL"
    ) {
      rentPaid += amount;
    } else if (p.category === "RENT_REFUND") {
      rentPaid -= amount;
      rentRefunded += amount;
    } else if (p.category === "SECURITY_DEPOSIT") {
      depositCollected += amount;
    } else if (p.category === "DEPOSIT_REFUND") {
      depositRefunded += amount;
    }
  }

  const closed = status === "CANCELLED" || status === "REJECTED";
  const rentDue = closed ? 0 : Math.max(0, totalRentPayable - rentPaid);
  const depositHeld = depositCollected - depositRefunded;
  const paymentStatus: "UNPAID" | "PARTIAL" | "PAID" =
    totalRentPayable <= 0 || rentDue === 0
      ? "PAID"
      : rentPaid > 0
        ? "PARTIAL"
        : "UNPAID";

  return {
    totalRentPayable,
    rentPaid,
    rentRefunded,
    rentDue,
    securityDepositRequired,
    depositCollected,
    depositRefunded,
    depositHeld,
    paymentStatus,
  };
}

export function generateReceiptNumber(): string {
  const year = new Date().getFullYear();
  const rand = Math.floor(100000 + Math.random() * 899999);
  return `RCP-${year}-${rand}`;
}

export const PAYMENT_METHOD_LABELS: Record<string, { en: string; bn: string }> = {
  CASH: { en: "Cash", bn: "নগদ" },
  BANK_TRANSFER: { en: "Bank Transfer", bn: "ব্যাংক ট্রান্সফার" },
  PAY_ORDER_CHEQUE: { en: "Pay Order / Cheque", bn: "পে-অর্ডার / চেক" },
  BKASH_DIRECT: { en: "Direct bKash", bn: "বিকাশ (ডাইরেক্ট)" },
  NAGAD_DIRECT: { en: "Direct Nagad", bn: "নগদ (মোবাইল)" },
};

export const PAYMENT_CATEGORY_LABELS: Record<string, { en: string; bn: string }> = {
  RENT_ADVANCE: { en: "Rent Advance", bn: "ভাড়ার অগ্রিম" },
  RENT_PARTIAL: { en: "Rent Partial Payment", bn: "আংশিক ভাড়া পরিশোধ" },
  RENT_FINAL: { en: "Final Rent Settlement", bn: "চূড়ান্ত ভাড়া পরিশোধ" },
  RENT_REFUND: { en: "Rent Refund", bn: "ভাড়া ফেরত" },
  SECURITY_DEPOSIT: { en: "Refundable Security Deposit", bn: "ফেরতযোগ্য সিকিউরিটি ডিপোজিট" },
  DEPOSIT_REFUND: { en: "Security Deposit Refund", bn: "সিকিউরিটি ডিপোজিট ফেরত" },
};
