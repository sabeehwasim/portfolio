import { Converter } from "@/features/invoices/components/Converter";

export default function InvoicesDemoPage() {
  return (
    <>
      <div className="max-w-2xl">
        <h1 className="text-[28px] leading-tight font-extrabold tracking-[-0.025em] text-balance sm:text-[34px]">
          Turn supplier invoices into one spreadsheet
        </h1>
        <p className="mt-3 text-[15px] text-pretty text-dw-muted">
          Upload PDF invoices, check what was read, download an Excel file. Nothing you upload is stored.
        </p>
      </div>
      <Converter />
    </>
  );
}
